"""Compteurs : sur le flux DynamoDB, à chaque changement de statut d'une lettre,
- publie une métrique CloudWatch (AtelierPereNoel / Transitions, par statut) ;
- prévient les navigateurs connectés au suivi en direct (API Gateway WebSocket).
"""
import json
import os

import boto3
from botocore.exceptions import ClientError

import commun

cw = boto3.client("cloudwatch")
DIRECT = os.environ.get("DIRECT_ENDPOINT", "")      # https://<api>/<étape> de l'API WebSocket
TABLE_CONNEXIONS = os.environ.get("TABLE_CONNEXIONS", "atelier-connexions")


def lire_ddb(v):
    """Format DynamoDB brut du flux -> valeurs Python (S, N, BOOL, L, M, NULL)."""
    (t, x), = v.items()
    if t == "S": return x
    if t == "N": return int(x) if x.lstrip("-").isdigit() else float(x)
    if t == "BOOL": return x
    if t == "L": return [lire_ddb(e) for e in x]
    if t == "M": return {k: lire_ddb(e) for k, e in x.items()}
    return None


def handler(event, context):
    metriques, changements = [], []
    for r in event["Records"]:
        neuf = r["dynamodb"].get("NewImage", {})
        nouveau = neuf.get("statut", {}).get("S")
        ancien = r["dynamodb"].get("OldImage", {}).get("statut", {}).get("S")
        nouvelle_reponse = "reponse" in neuf and "reponse" not in r["dynamodb"].get("OldImage", {})
        if nouvelle_reponse:
            changements.append({k: lire_ddb(v) for k, v in neuf.items() if k in ("id", "prenom", "statut", "reponse", "reponse_source")})
        if nouveau and nouveau != ancien:
            metriques.append({"MetricName": "Transitions", "Dimensions": [{"Name": "Statut", "Value": nouveau}],
                              "Value": 1, "Unit": "Count"})
            item = {k: lire_ddb(v) for k, v in neuf.items() if k in ("id", "prenom", "statut", "historique", "cadeaux", "km", "reponse", "reponse_source")}
            changements.append(item)
    for i in range(0, len(metriques), 20):
        cw.put_metric_data(Namespace="AtelierPereNoel", MetricData=metriques[i:i + 20])
    envoyes = pousser(changements) if changements and DIRECT else 0
    return {"metriques": len(metriques), "messages": envoyes}


def pousser(changements):
    table = commun.ddb().Table(TABLE_CONNEXIONS)
    connexions = table.scan().get("Items", [])
    if not connexions:
        return 0
    api = boto3.client("apigatewaymanagementapi", endpoint_url=DIRECT)
    envoyes = 0
    for c in connexions:
        a_envoyer = [ch for ch in changements if c["lettre"] in ("*", ch["id"])]
        if not a_envoyer:
            continue
        try:
            api.post_to_connection(ConnectionId=c["id"], Data=commun.dumps({"changements": a_envoyer}).encode())
            envoyes += 1
        except ClientError as e:
            if e.response["Error"]["Code"] == "GoneException":   # navigateur parti
                table.delete_item(Key={"id": c["id"]})
            else:
                print("connexion", c["id"], e.response["Error"]["Code"])
        except Exception as e:
            print("connexion", c["id"], type(e).__name__, str(e)[:120])
    return envoyes
