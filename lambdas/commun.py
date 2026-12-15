"""Outils partagés par les fonctions Lambda de l'atelier.

Le code AWS est celui d'une vraie application : boto3 sans aucun réglage propre à
l'émulateur. Les noms des ressources arrivent par variables d'environnement.
"""
import json
import os
import time
import unicodedata
from decimal import Decimal

import boto3

TABLE_LETTRES = os.environ.get("TABLE_LETTRES", "atelier-lettres")
TABLE_STOCK = os.environ.get("TABLE_STOCK", "atelier-stock")

_ddb = None


def ddb():
    global _ddb
    if _ddb is None:
        _ddb = boto3.resource("dynamodb")
    return _ddb


def maintenant() -> str:
    return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())


def changer_statut(lettre_id: str, statut: str, si_statut: str | None = None, **champs):
    """Passe la lettre à un nouveau statut et garde l'historique des étapes.

    si_statut : ne change rien si la lettre n'est pas dans ce statut (ConditionalCheckFailed).
    """
    t = maintenant()
    noms = {"#s": "statut", "#m": "maj_le", "#h": "historique"}
    valeurs = {":s": statut, ":m": t, ":h": [{"statut": statut, "t": t}], ":vide": []}
    expr = "SET #s = :s, #m = :m, #h = list_append(if_not_exists(#h, :vide), :h)"
    for i, (k, v) in enumerate(champs.items()):
        noms[f"#c{i}"] = k
        valeurs[f":c{i}"] = v
        expr += f", #c{i} = :c{i}"
    cond = {}
    if si_statut:
        cond["ConditionExpression"] = "#s = :avant"
        valeurs[":avant"] = si_statut
    ddb().Table(TABLE_LETTRES).update_item(
        Key={"id": lettre_id}, UpdateExpression=expr,
        ExpressionAttributeNames=noms, ExpressionAttributeValues=valeurs, **cond,
    )


def normaliser(texte: str) -> str:
    t = unicodedata.normalize("NFKD", texte.lower())
    return "".join(c for c in t if not unicodedata.combining(c))


def illisible(texte: str) -> bool:
    """Une lettre est illisible si elle contient trop peu de lettres de l'alphabet."""
    lettres = sum(c.isalpha() for c in texte)
    visibles = sum(not c.isspace() for c in texte) or 1
    return lettres < 15 or lettres / visibles < 0.5


def json_simple(o):
    if isinstance(o, Decimal):
        return int(o) if o == int(o) else float(o)
    raise TypeError(type(o))


def dumps(o) -> str:
    return json.dumps(o, default=json_simple, ensure_ascii=False)
