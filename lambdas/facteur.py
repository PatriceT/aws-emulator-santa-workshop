"""Facteur : sur l'événement « CadeauPret » (EventBridge), envoie aux parents par e-mail (SES)
la réponse du Père Noël, écrite par le lutin écrivain."""
import os

import boto3
from botocore.exceptions import ClientError

import commun

EXPEDITEUR = os.environ.get("EXPEDITEUR", "pere-noel@example.com")
PARENTS = os.environ.get("PARENTS", "parents@example.com")
ses = boto3.client("sesv2")


def handler(event, context):
    d = event["detail"]
    lettre = commun.ddb().Table(commun.TABLE_LETTRES).get_item(Key={"id": d["id"]}).get("Item", {})
    corps = f"Départ de Rovaniemi, {d.get('km', '?')} km jusqu'à {d['ville']}. Joyeux Noël !"
    if lettre.get("reponse"):
        corps = lettre["reponse"] + "\n\n-- \n" + corps
    try:
        ses.send_email(
            FromEmailAddress=EXPEDITEUR, Destination={"ToAddresses": [PARENTS]},
            Content={"Simple": {"Subject": {"Data": f"Le Père Noël a répondu à {d['prenom']}"},
                                "Body": {"Text": {"Data": corps}}}})
        prevenus, erreur = True, ""
    except ClientError as e:  # adresse non vérifiée (bac à sable SES), quota d'envoi atteint…
        prevenus, erreur = False, e.response["Error"]["Code"]
        print(f"SES refuse l'envoi pour {d['id']} : {erreur}")
    commun.ddb().Table(commun.TABLE_LETTRES).update_item(
        Key={"id": d["id"]}, UpdateExpression="SET parents_prevenus = :v, erreur_email = :e",
        ExpressionAttributeValues={":v": prevenus, ":e": erreur})
    return {"envoye": prevenus, "id": d["id"]}
