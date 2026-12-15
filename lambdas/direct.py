"""Suivi en direct (API Gateway WebSocket) : enregistre et oublie les connexions.

Le navigateur se connecte avec ?lettre=<id> (suivi d'une lettre) ou ?atelier=1 (tableau des
lutins). Les messages sont poussés par la fonction « compteurs » à chaque changement de statut.
"""
import os
import time

import commun

TABLE_CONNEXIONS = os.environ.get("TABLE_CONNEXIONS", "atelier-connexions")


def handler(event, context):
    rc = event["requestContext"]
    table = commun.ddb().Table(TABLE_CONNEXIONS)
    if rc["routeKey"] == "$connect":
        q = event.get("queryStringParameters") or {}
        table.put_item(Item={"id": rc["connectionId"], "lettre": (q.get("lettre") or "")[:20] or "*",
                             "ouverte_le": commun.maintenant(), "expire": int(time.time()) + 7200})
    elif rc["routeKey"] == "$disconnect":
        table.delete_item(Key={"id": rc["connectionId"]})
    return {"statusCode": 200}
