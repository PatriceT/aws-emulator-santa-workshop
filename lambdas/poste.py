"""API de l'atelier (API Gateway HTTP API, format 2.0).

Routes publiques  : POST /lettres, GET /suivi/{id}, GET /reponse/{id}/audio
Routes des lutins : GET /lettres, GET /lettres/{id}/dessin, GET /stats, GET /coulisses,
                    POST /illisibles/relancer, POST /reserve/reappro, POST /lutins/pause
                    (jeton Cognito vérifié par API Gateway)
"""
import base64
import hashlib
import json
import os
import time
from datetime import datetime, timedelta, timezone

import boto3
from botocore.exceptions import ClientError

import commun

BUCKET = os.environ["BUCKET"]
QUEUE_URL = os.environ["QUEUE_URL"]
DLQ_URL = os.environ["DLQ_URL"]
JOURNAL_URL = os.environ.get("JOURNAL_URL", "")
STATE_MACHINE_ARN = os.environ.get("STATE_MACHINE_ARN", "")
TABLE_REGLAGES = os.environ.get("TABLE_REGLAGES", "atelier-reglages")
TABLE_CONNEXIONS = os.environ.get("TABLE_CONNEXIONS", "atelier-connexions")
ROLES_LUTINS = {"lecteur", "traineau"}
VILLES = json.load(open(os.path.join(os.path.dirname(__file__), "villes.json"), encoding="utf-8"))

s3 = boto3.client("s3")
sqs = boto3.client("sqs")


def reponse(code, corps, **entetes):
    return {"statusCode": code, "headers": {"content-type": "application/json", **entetes},
            "body": commun.dumps(corps)}


def handler(event, context):
    route = event.get("routeKey", "")
    params = event.get("pathParameters") or {}
    try:
        if route == "POST /lettres":
            return poster(event)
        if route == "GET /suivi/{id}":
            return suivi(params["id"])
        if route == "GET /reponse/{id}/audio":
            return audio(params["id"])
        if route == "GET /lettres":
            return lister()
        if route == "GET /lettres/{id}/dessin":
            return dessin(params["id"])
        if route == "GET /stats":
            return stats()
        if route == "POST /illisibles/relancer":
            return relancer()
        if route == "GET /coulisses":
            return coulisses()
        if route == "POST /reserve/reappro":
            return reapprovisionner()
        if route == "POST /lutins/pause":
            return pause_lutin(event)
        return reponse(404, {"erreur": f"route inconnue : {route}"})
    except ClientError as e:
        print("ERREUR AWS", route, e)
        return reponse(502, {"erreur": e.response["Error"]["Code"], "detail": str(e)[:300]})


def poster(event):
    corps = event.get("body") or "{}"
    if event.get("isBase64Encoded"):
        corps = base64.b64decode(corps).decode()
    d = json.loads(corps)
    prenom, ville, texte = (d.get("prenom") or "").strip(), d.get("ville") or "", (d.get("texte") or "").strip()
    try:
        age = int(d.get("age") or 0)
    except ValueError:
        age = 0
    if not prenom or len(prenom) > 40 or not texte or len(texte) > 3000 or ville not in VILLES or ville == "Rovaniemi":
        return reponse(400, {"erreur": "prénom, ville et texte sont obligatoires"})

    # Même enfant, même ville, même texte : c'est la même lettre (postée deux fois).
    # « tournee » (facultatif) distingue deux envois volontaires du même jeu de lettres de démo.
    tournee = str(d.get("tournee") or "")[:40]
    lettre_id = hashlib.sha256(f"{prenom}|{ville}|{texte}|{tournee}".encode()).hexdigest()[:10]
    t = commun.maintenant()
    item = {"id": lettre_id, "prenom": prenom, "age": age, "ville": ville, "extrait": texte[:280],
            "statut": "recue", "recue_le": t, "maj_le": t, "historique": [{"statut": "recue", "t": t}],
            "cadeaux": [], "dessin": bool(d.get("dessin"))}
    try:
        commun.ddb().Table(commun.TABLE_LETTRES).put_item(
            Item=item, ConditionExpression="attribute_not_exists(id)")
    except ClientError as e:
        if e.response["Error"]["Code"] == "ConditionalCheckFailedException":
            return reponse(200, {"id": lettre_id, "deja_recue": True})
        raise

    s3.put_object(Bucket=BUCKET, Key=f"lettres/{lettre_id}.json", ContentType="application/json",
                  Body=commun.dumps({**item, "texte": texte}).encode())
    if d.get("dessin"):
        entete, _, donnees = d["dessin"].partition(",")
        brut = base64.b64decode(donnees)
        if len(brut) > 1_500_000:
            return reponse(413, {"erreur": "dessin trop lourd (1,5 Mo maximum)"})
        type_mime = entete[5:].split(";")[0] if entete.startswith("data:") else "image/png"
        s3.put_object(Bucket=BUCKET, Key=f"dessins/{lettre_id}", Body=brut, ContentType=type_mime)
    sqs.send_message(QueueUrl=QUEUE_URL, MessageBody=json.dumps({"id": lettre_id}))
    return reponse(201, {"id": lettre_id, "deja_recue": False})


def suivi(lettre_id):
    item = commun.ddb().Table(commun.TABLE_LETTRES).get_item(Key={"id": lettre_id}).get("Item")
    if not item:
        return reponse(404, {"erreur": "lettre inconnue"})
    return reponse(200, {k: item.get(k) for k in ("id", "prenom", "ville", "statut", "historique", "cadeaux", "km",
                                                  "reponse", "reponse_source", "reponse_voix", "reponse_audio_octets", "reponse_emulee")})


def audio(lettre_id):
    """La réponse du Père Noël lue par Amazon Polly (MP3 rangé dans S3 par le lutin écrivain)."""
    try:
        o = s3.get_object(Bucket=BUCKET, Key=f"reponses/{lettre_id[:20]}.mp3")
    except ClientError:
        return reponse(404, {"erreur": "pas encore de réponse"})
    return {"statusCode": 200, "headers": {"content-type": "audio/mpeg", "cache-control": "max-age=3600"},
            "isBase64Encoded": True, "body": base64.b64encode(o["Body"].read()).decode()}


def _scan(table):
    t = commun.ddb().Table(table)
    r = t.scan()
    items = r["Items"]
    while "LastEvaluatedKey" in r:
        r = t.scan(ExclusiveStartKey=r["LastEvaluatedKey"])
        items += r["Items"]
    return items


def lister():
    items = sorted(_scan(commun.TABLE_LETTRES), key=lambda i: i.get("recue_le", ""), reverse=True)
    return reponse(200, {"lettres": items})


def dessin(lettre_id):
    try:
        o = s3.get_object(Bucket=BUCKET, Key=f"dessins/{lettre_id}")
    except ClientError:
        return reponse(404, {"erreur": "pas de dessin"})
    return {"statusCode": 200, "headers": {"content-type": o.get("ContentType", "image/png")},
            "isBase64Encoded": True, "body": base64.b64encode(o["Body"].read()).decode()}


def stats():
    lettres = _scan(commun.TABLE_LETTRES)
    par_statut = {}
    for l in lettres:
        par_statut[l["statut"]] = par_statut.get(l["statut"], 0) + 1
    attrs = sqs.get_queue_attributes(QueueUrl=DLQ_URL, AttributeNames=["ApproximateNumberOfMessages"])
    stock = sorted(_scan(commun.TABLE_STOCK), key=lambda s: s["id"])
    return reponse(200, {"total": len(lettres), "par_statut": par_statut,
                         "file_illisibles": int(attrs["Attributes"]["ApproximateNumberOfMessages"]),
                         "stock": stock, "lutins": etat_lutins()})


def etat_lutins():
    """Rôles de lutins en pause (table de réglages lue aussi par les lutins)."""
    t = commun.ddb().Table(TABLE_REGLAGES)
    return {r: bool(t.get_item(Key={"id": f"pause-{r}"}).get("Item", {}).get("pause")) for r in sorted(ROLES_LUTINS)}


def pause_lutin(event):
    d = json.loads(event.get("body") or "{}")
    if d.get("role") not in ROLES_LUTINS:
        return reponse(400, {"erreur": "role : lecteur ou traineau"})
    commun.ddb().Table(TABLE_REGLAGES).put_item(Item={"id": f"pause-{d['role']}", "pause": bool(d.get("pause")),
                                                      "maj_le": commun.maintenant()})
    return reponse(200, {"lutins": etat_lutins()})


def reapprovisionner():
    t = commun.ddb().Table(commun.TABLE_STOCK)
    n = 0
    for s in _scan(commun.TABLE_STOCK):
        t.update_item(Key={"id": s["id"]}, UpdateExpression="SET quantite = initial")
        n += 1
    return reponse(200, {"reapprovisionnes": n})


def coulisses():
    """Chiffres lus en direct dans les services AWS, pour le mode « coulisses » de l'atelier."""
    res, erreurs = {}, {}

    def lire(nom, f):
        try:
            res[nom] = f()
        except Exception as e:  # un service mal émulé ne doit pas masquer les autres
            erreurs[nom] = f"{type(e).__name__}: {str(e)[:160]}"

    def file(url):
        a = sqs.get_queue_attributes(QueueUrl=url, AttributeNames=["ApproximateNumberOfMessages", "ApproximateNumberOfMessagesNotVisible"])["Attributes"]
        return {"visibles": int(a["ApproximateNumberOfMessages"]), "en_cours": int(a["ApproximateNumberOfMessagesNotVisible"])}

    lire("sqs_boite", lambda: file(QUEUE_URL))
    lire("sqs_illisibles", lambda: file(DLQ_URL))
    if JOURNAL_URL:
        lire("sqs_journal", lambda: file(JOURNAL_URL))
    if STATE_MACHINE_ARN:
        sfn = boto3.client("stepfunctions")
        lire("sfn_en_cours", lambda: len(sfn.list_executions(stateMachineArn=STATE_MACHINE_ARN, statusFilter="RUNNING", maxResults=1000)["executions"]))
        lire("sfn_reussies", lambda: len(sfn.list_executions(stateMachineArn=STATE_MACHINE_ARN, statusFilter="SUCCEEDED", maxResults=1000)["executions"]))
    lire("ses_envoyes_24h", lambda: float(boto3.client("sesv2").get_account()["SendQuota"]["SentLast24Hours"]))

    def metriques():
        fin = datetime.now(timezone.utc)
        statuts = ["recue", "lue", "fabrication", "emballee", "traineau"]
        r = boto3.client("cloudwatch").get_metric_data(
            StartTime=fin - timedelta(minutes=5), EndTime=fin + timedelta(minutes=1),
            MetricDataQueries=[{"Id": f"m{i}", "MetricStat": {"Metric": {"Namespace": "AtelierPereNoel", "MetricName": "Transitions",
                                "Dimensions": [{"Name": "Statut", "Value": s}]}, "Period": 360, "Stat": "Sum"}} for i, s in enumerate(statuts)])
        return {statuts[int(m["Id"][1:])]: sum(m["Values"]) for m in r["MetricDataResults"]}
    lire("cloudwatch_5min", metriques)
    lire("connexions_direct", lambda: len(_scan(TABLE_CONNEXIONS)))
    return reponse(200, {"lu_le": commun.maintenant(), "mesures": res, "erreurs": erreurs})


def relancer():
    """Renvoie les lettres illisibles dans la boîte aux lettres (redrive SQS)."""
    dlq_arn = sqs.get_queue_attributes(QueueUrl=DLQ_URL, AttributeNames=["QueueArn"])["Attributes"]["QueueArn"]
    r = sqs.start_message_move_task(SourceArn=dlq_arn)
    return reponse(202, {"tache": r["TaskHandle"]})
