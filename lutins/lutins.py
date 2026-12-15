"""Les lutins : workers d'activité Step Functions, hors Lambda.

- lutin-lecteur  : lit la lettre (Comprehend : langue, ton, phrases clés) et repère les vœux
                   dans le catalogue.
- lutin-traineau : situe la ville (Amazon Location, index de lieux) et calcule la tournée
                   depuis Rovaniemi (calculateur d'itinéraires).
- lutin-ecrivain : écrit la réponse du Père Noël (Amazon Bedrock), la lit à voix haute
                   (Amazon Polly) et la range dans S3. Sans modèle de langue (cas de
                   l'émulateur), il écrit la réponse à partir d'un modèle de lettre.

Pourquoi hors Lambda ? Dans AWS Emulator, le boto3 fourni aux fonctions Lambda ne connaît
ni Comprehend, ni Location, ni Bedrock, ni Polly, et Step Functions refuse les intégrations aws-sdk vers ces deux
services. Sur AWS, ce worker tournerait par exemple comme service ECS.

Usage : python3 lutins/lutins.py   (variables d'environnement de scripts/env.sh)
"""
import json
import os
import signal
import sys
import threading
import time
import traceback
import unicodedata
from pathlib import Path

import boto3
from botocore.config import Config
from botocore.exceptions import ClientError

ROOT = Path(__file__).resolve().parent.parent
CATALOGUE = json.load(open(ROOT / "data/catalogue.json", encoding="utf-8"))
VILLES = json.load(open(ROOT / "data/villes.json", encoding="utf-8"))
TABLE = os.environ.get("TABLE_LETTRES", "atelier-lettres")
ROUTES = os.environ.get("ROUTE_CALCULATOR", "atelier-traineau")
LIEUX = os.environ.get("PLACE_INDEX", "atelier-villes")
DEPART = VILLES["Rovaniemi"]

# Attente courte côté lutin : une pause demandée depuis l'atelier est prise en compte vite.
cfg = Config(read_timeout=70, retries={"max_attempts": 3})
sfn = boto3.client("stepfunctions", config=cfg)
comprehend = boto3.client("comprehend")
location = boto3.client("location")
bedrock = boto3.client("bedrock-runtime", config=Config(read_timeout=60, retries={"max_attempts": 2}))
polly = boto3.client("polly")
s3 = boto3.client("s3")
BUCKET = os.environ.get("BUCKET", "")
# Sur AWS, Claude Haiku 4.5 s'invoque par un profil d'inférence (eu., us., global.), pas par son ID seul.
EMULE = bool(os.environ.get("AWS_ENDPOINT_URL"))
MODELE = os.environ.get("MODELE_BEDROCK") or (
    "anthropic.claude-haiku-4-5-20251001-v1:0" if EMULE else "eu.anthropic.claude-haiku-4-5-20251001-v1:0")
VILLES_EN = json.load(open(ROOT / "data/villes-en.json", encoding="utf-8"))
NOM_EN = {c["nom"]: c.get("nom_en", c["nom"]) for c in CATALOGUE}
table = boto3.resource("dynamodb").Table(TABLE)
reglages = boto3.resource("dynamodb").Table(os.environ.get("TABLE_REGLAGES", "atelier-reglages"))
LANGUES_TON = {"fr", "en", "es", "de", "it", "pt", "ja"}


def norm(t):
    t = unicodedata.normalize("NFKD", t.lower())
    return "".join(c for c in t if not unicodedata.combining(c))


def reperer_voeux(texte):
    """Cherche les mots du catalogue, les plus longs d'abord, sans compter deux fois un passage."""
    t = norm(texte)
    trouves = []
    mots = sorted(((norm(m), c) for c in CATALOGUE for m in c["mots"]), key=lambda x: -len(x[0]))
    for mot, c in mots:
        i = t.find(mot)
        if i >= 0 and c["id"] not in {v["id"] for v in trouves}:
            trouves.append({"id": c["id"], "nom": c["nom"], "pos": i})
            t = t[:i] + "#" * len(mot) + t[i + len(mot):]
    return [{"id": v["id"], "nom": v["nom"]} for v in sorted(trouves, key=lambda v: v["pos"])]


def changer_statut(lettre_id, statut, **champs):
    t = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    noms = {"#s": "statut", "#m": "maj_le", "#h": "historique"}
    val = {":s": statut, ":m": t, ":h": [{"statut": statut, "t": t}], ":vide": []}
    expr = "SET #s = :s, #m = :m, #h = list_append(if_not_exists(#h, :vide), :h)"
    for i, (k, v) in enumerate(champs.items()):
        noms[f"#c{i}"], val[f":c{i}"] = k, v
        expr += f", #c{i} = :c{i}"
    table.update_item(Key={"id": lettre_id}, UpdateExpression=expr,
                      ExpressionAttributeNames=noms, ExpressionAttributeValues=val)


def lire(entree):
    texte = entree["texte"]
    langue = comprehend.detect_dominant_language(Text=texte)["Languages"][0]["LanguageCode"]
    ton = None
    if langue in LANGUES_TON:
        ton = comprehend.detect_sentiment(Text=texte, LanguageCode=langue)["Sentiment"]
    phrases = []
    try:
        kp = comprehend.detect_key_phrases(Text=texte, LanguageCode=langue)["KeyPhrases"]
        phrases = [p["Text"] for p in sorted(kp, key=lambda p: -p["Score"])[:6]]
    except ClientError as e:
        print("  phrases clés indisponibles :", e.response["Error"]["Code"])
    voeux = reperer_voeux(texte)
    changer_statut(entree["id"], "lue" if voeux else "sans_voeu", langue=langue, ton=ton or "inconnu",
                   phrases_cles=phrases, voeux=voeux)
    return {"langue": langue, "ton": ton, "voeux": voeux}


def tournee(entree):
    ville = entree["ville"]
    source = "index de lieux"
    r = location.search_place_index_for_text(IndexName=LIEUX, Text=ville, MaxResults=1)
    if r["Results"]:
        arrivee = r["Results"][0]["Place"]["Geometry"]["Point"]
    else:  # l'émulateur n'a pas de données cartographiques : table locale de coordonnées
        arrivee, source = VILLES[ville], "table locale"
    try:
        route = location.calculate_route(CalculatorName=ROUTES, DeparturePosition=DEPART,
                                         DestinationPosition=arrivee, TravelMode="Car")["Summary"]
        km, heures, mode = round(route["Distance"]), round(route["DurationSeconds"] / 3600, 1), "route"
    except ClientError as e:
        # Pas de route en voiture au-delà des océans : le traîneau vole, à vol d'oiseau, à 1 000 km/h.
        km = round(vol_oiseau(DEPART, arrivee))
        heures, mode = round(km / 1000, 1), "vol (" + e.response["Error"]["Code"] + ")"
    from decimal import Decimal
    changer_statut(entree["id"], "traineau", km=km, duree_h=Decimal(str(heures)), source_geo=source, mode_route=mode)
    return {"km": km, "duree_h": heures, "source_geo": source, "mode_route": mode}


def vol_oiseau(a, b):
    """Distance orthodromique en km entre deux points [lon, lat]."""
    import math
    lo1, la1, lo2, la2 = map(math.radians, (a[0], a[1], b[0], b[1]))
    h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 2 * 6371 * math.asin(math.sqrt(h))


def en_pause(role):
    """Un lutin mis en pause depuis l'atelier (table de réglages) ne prend plus de travail."""
    try:
        return bool(reglages.get_item(Key={"id": f"pause-{role}"}).get("Item", {}).get("pause"))
    except Exception:
        return False


# ---------------------------------------------------------------- la réponse du Père Noël
VOIX = {  # voix neuronales Polly, une par langue des lettres
    "fr": ("fr-FR", "Remi"), "en": ("en-GB", "Brian"), "es": ("es-ES", "Sergio"), "de": ("de-DE", "Daniel"),
    "it": ("it-IT", "Adriano"), "pt": ("pt-BR", "Thiago"), "ja": ("ja-JP", "Takumi"),
}
LANGUES = {"fr": "français", "en": "anglais", "es": "espagnol", "de": "allemand", "it": "italien", "pt": "portugais", "ja": "japonais"}


def liste(mots, et):
    return mots[0] if len(mots) == 1 else ", ".join(mots[:-1]) + f" {et} " + mots[-1]


def reponse_modele(e):
    """Réponse de secours, écrite à partir d'un modèle de lettre, dans la langue de l'enfant."""
    lg, p = e.get("langue") or "fr", e["prenom"]
    v_fr, v_en = e["ville"], VILLES_EN.get(e["ville"], e["ville"])
    cad = [c for c in (e.get("cadeaux") or []) if c.get("fabrique")]
    rempl = [c for c in cad if c.get("substitution")]
    triste = e.get("ton") == "NEGATIVE"
    km = e.get("km")
    if lg == "en":
        t = f"Dear {p},\n\nThank you for your lovely letter all the way from {v_en}. "
        if triste: t += "I could tell you have had a difficult year. The elves and I are thinking of you, and better days are coming. "
        if cad: t += f"Here is what the elves have made for you: {liste([NOM_EN.get(c['fabrique'], c['fabrique']) for c in cad], 'and')}. "
        if rempl: t += f"We ran out of “{NOM_EN.get(rempl[0]['demande'], rempl[0]['demande'])}”, so I chose “{NOM_EN.get(rempl[0]['fabrique'], rempl[0]['fabrique'])}” instead. I hope you like it. "
        if km: t += f"My sleigh will fly {km:,} km from Rovaniemi to reach you. "
        return t + "Be kind, sleep well on Christmas Eve, and leave a carrot for the reindeer!\n\nHo ho ho,\nSanta"
    courts = {
        "es": f"Querido/a {p}:\n\n¡Gracias por tu carta desde {v_fr}! Los elfos ya están preparando tus regalos. ¡Feliz Navidad!\n\nPapá Noel",
        "de": f"Liebe/r {p},\n\ndanke für deinen Brief aus {v_fr}! Die Wichtel packen schon deine Geschenke ein. Frohe Weihnachten!\n\nDein Weihnachtsmann",
        "it": f"Caro/a {p},\n\ngrazie per la tua letterina da {v_fr}! Gli elfi stanno già preparando i tuoi regali. Buon Natale!\n\nBabbo Natale",
        "pt": f"Querido/a {p},\n\nobrigado pela sua cartinha do {v_fr}! Os duendes já estão preparando seus presentes. Feliz Natal!\n\nPapai Noel",
        "ja": f"{p}さんへ\n\nお手紙をありがとう。こびとたちがプレゼントを用意しています。メリークリスマス！\n\nサンタクロースより",
    }
    if lg in courts:
        return courts[lg]
    t = f"Bonjour {p},\n\nMerci pour ta jolie lettre, arrivée de {v_fr}. "
    if triste: t += "J'ai bien compris que cette année n'a pas été facile. Les lutins et moi pensons fort à toi, et de meilleurs jours arrivent. "
    if cad: t += f"Voici ce que les lutins ont fabriqué pour toi : {liste([c['fabrique'] for c in cad], 'et')}. "
    if rempl: t += f"Il n'y avait plus de « {rempl[0]['demande']} » : j'ai choisi « {rempl[0]['fabrique']} » à la place, j'espère que ça te plaira. "
    if km: t += f"Mon traîneau fera {km:,} km depuis Rovaniemi pour arriver jusqu'à toi. ".replace(",", "\u202f")
    return t + "Sois sage, dors bien la nuit de Noël, et n'oublie pas une carotte pour les rennes !\n\nHo ho ho,\nLe Père Noël"


def demande_bedrock(e):
    lg = e.get("langue") or "fr"
    cad = [c["fabrique"] + (f" (à la place de : {c['demande']})" if c.get("substitution") else "") for c in (e.get("cadeaux") or []) if c.get("fabrique")]
    manque = [c["demande"] for c in (e.get("cadeaux") or []) if not c.get("fabrique")]
    consigne = (
        f"Tu es le Père Noël. Écris une courte réponse (90 mots au plus) à la lettre ci-dessous, en {LANGUES.get(lg, 'français')}, "
        "chaleureuse, simple, adaptée à l'âge de l'enfant. "
        "Règle stricte : ne promets que les cadeaux de la liste « Cadeaux fabriqués ». Pour ceux de la liste « En rupture », "
        "dis avec douceur que l'atelier n'a pas pu les fabriquer cette année, sans rien promettre à la place. "
        "Si l'enfant semble triste, réconforte-le avec délicatesse. Signe « Le Père Noël » dans la langue de la lettre.\n\n"
        f"Prénom : {e['prenom']}\nVille : {e['ville']}\nCadeaux fabriqués : {', '.join(cad) or 'aucun'}\n"
        f"En rupture : {', '.join(manque) or 'aucun'}\n"
        f"Distance en traîneau : {e.get('km', '?')} km\n\nLettre :\n{e.get('texte', '')[:1500]}")
    r = bedrock.converse(modelId=MODELE, messages=[{"role": "user", "content": [{"text": consigne}]}],
                         inferenceConfig={"maxTokens": 400, "temperature": 0.7})
    return r["output"]["message"]["content"][0]["text"].strip()


def ecrire(entree):
    lettre_id, lg = entree["id"], entree.get("langue") or "fr"
    source = "bedrock"
    try:
        texte = demande_bedrock(entree)
        if texte.startswith("No language model runs in this emulator"):
            texte, source = reponse_modele(entree), "modele"
    except ClientError as e:
        print("  Bedrock indisponible :", e.response["Error"]["Code"])
        texte, source = reponse_modele(entree), "modele"
    langue_voix, voix = VOIX.get(lg, VOIX["fr"])
    octets = 0
    try:
        audio = polly.synthesize_speech(Text=texte[:2900], VoiceId=voix, Engine="neural", LanguageCode=langue_voix,
                                        OutputFormat="mp3")["AudioStream"].read()
        s3.put_object(Bucket=BUCKET, Key=f"reponses/{lettre_id}.mp3", Body=audio, ContentType="audio/mpeg")
        octets = len(audio)
    except ClientError as e:
        print("  Polly indisponible :", e.response["Error"]["Code"])
    s3.put_object(Bucket=BUCKET, Key=f"reponses/{lettre_id}.txt", Body=texte.encode(), ContentType="text/plain; charset=utf-8")
    table.update_item(Key={"id": lettre_id},
                      UpdateExpression="SET reponse = :r, reponse_source = :s, reponse_voix = :v, reponse_audio_octets = :o, reponse_emulee = :e",
                      ExpressionAttributeValues={":r": texte, ":s": source, ":v": voix, ":o": octets, ":e": EMULE})
    return {"source": source, "voix": voix, "octets": octets}


# Arrêt propre : sur SIGTERM, chaque lutin finit son attente en cours (jusqu'à 60 s) et traite la tâche
# qu'elle lui apporte. Tuer un lutin en pleine attente fait perdre la tâche que Step Functions lui confie
# ensuite : elle reste « commencée » jusqu'au TimeoutSeconds de l'état (constaté sur AWS, déc. 2026).
ARRET = threading.Event()


def boucle(activite_arn, travail, nom, role):
    nom = f"{nom}-{os.getpid()}"  # distingue deux générations de lutins dans l'historique Step Functions
    while not ARRET.is_set():
        if en_pause(role):
            time.sleep(1)
            continue
        try:
            t = sfn.get_activity_task(activityArn=activite_arn, workerName=nom)
        except Exception as e:
            print(f"[{nom}] get_activity_task : {e}", file=sys.stderr)
            time.sleep(2)
            continue
        if not t.get("taskToken"):
            continue
        entree = json.loads(t["input"])
        while en_pause(role):          # tâche reçue juste avant la pause : on la garde en attente
            time.sleep(1)
        try:
            sortie = travail(entree)
            sfn.send_task_success(taskToken=t["taskToken"], output=json.dumps(sortie))
            print(f"[{nom}] {entree['id']} -> {sortie}", flush=True)
        except Exception as e:
            traceback.print_exc()
            sfn.send_task_failure(taskToken=t["taskToken"], error=type(e).__name__, cause=str(e)[:250])


def main():
    prefixe = os.environ.get("PREFIXE", "atelier")
    acts = {a["name"]: a["activityArn"] for a in sfn.list_activities()["activities"]}
    lecteurs = int(os.environ.get("LUTINS_LECTEURS", "3"))
    fils = [threading.Thread(target=boucle, args=(acts[f"{prefixe}-lutin-lecteur"], lire, f"lecteur-{i + 1}", "lecteur"), daemon=True)
            for i in range(lecteurs)]
    fils.append(threading.Thread(target=boucle, args=(acts[f"{prefixe}-lutin-traineau"], tournee, "traineau", "traineau"), daemon=True))
    fils.append(threading.Thread(target=boucle, args=(acts[f"{prefixe}-lutin-ecrivain"], ecrire, "ecrivain", "ecrivain"), daemon=True))
    signal.signal(signal.SIGTERM, lambda *_: (print("arrêt demandé, les lutins finissent leur tâche", flush=True), ARRET.set()))
    signal.signal(signal.SIGINT, lambda *_: ARRET.set())
    for f in fils:
        f.start()
    print(f"{len(fils)} lutins au travail (pid {os.getpid()})", flush=True)
    while any(f.is_alive() for f in fils):
        for f in fils:
            f.join(timeout=1)
    print("lutins arrêtés", flush=True)


if __name__ == "__main__":
    main()
