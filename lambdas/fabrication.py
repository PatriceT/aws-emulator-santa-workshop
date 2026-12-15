"""Fabrication d'un cadeau (une itération de l'état Map de Step Functions).

Le stock est décrémenté par une écriture conditionnelle DynamoDB. En cas de rupture,
l'atelier fabrique le cadeau de remplacement prévu au catalogue.
"""
import json
import os

from botocore.exceptions import ClientError

import commun

CATALOGUE = {c["id"]: c for c in json.load(open(os.path.join(os.path.dirname(__file__), "catalogue.json"), encoding="utf-8"))}


def prendre(jouet_id) -> bool:
    try:
        commun.ddb().Table(commun.TABLE_STOCK).update_item(
            Key={"id": jouet_id}, UpdateExpression="SET quantite = quantite - :un, fabriques = if_not_exists(fabriques, :zero) + :un",
            ConditionExpression="quantite >= :un", ExpressionAttributeValues={":un": 1, ":zero": 0})
        return True
    except ClientError as e:
        if e.response["Error"]["Code"] == "ConditionalCheckFailedException":
            return False
        raise


def handler(event, context):
    lettre_id, jouet = event["id"], event["jouet"]
    table = commun.ddb().Table(commun.TABLE_LETTRES)
    try:  # la première fabrication fait passer la lettre de « lue » à « fabrication »
        commun.changer_statut(lettre_id, "fabrication", si_statut="lue")
    except ClientError as e:
        if e.response["Error"]["Code"] != "ConditionalCheckFailedException":
            raise

    cadeau = {"demande": jouet["nom"], "fabrique": None, "substitution": False}
    if prendre(jouet["id"]):
        cadeau["fabrique"] = jouet["nom"]
    else:
        sub = CATALOGUE.get(jouet["id"], {}).get("substitut")
        if sub and prendre(sub):
            cadeau.update(fabrique=CATALOGUE[sub]["nom"], substitution=True)
    table.update_item(Key={"id": lettre_id}, UpdateExpression="SET cadeaux = list_append(if_not_exists(cadeaux, :v), :c)",
                      ExpressionAttributeValues={":c": [cadeau], ":v": []})
    print(f"lettre {lettre_id} : {cadeau}")
    return cadeau
