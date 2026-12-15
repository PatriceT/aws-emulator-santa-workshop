"""Tri du courrier : lit la file SQS, écarte les lettres illisibles, lance l'atelier.

Une lettre illisible est signalée en échec (ReportBatchItemFailures) : SQS la représente,
puis la range dans la file « lettres-illisibles » après deux tentatives.
"""
import json
import os

import boto3
from botocore.exceptions import ClientError

import commun

STATE_MACHINE_ARN = os.environ["STATE_MACHINE_ARN"]
BUCKET = os.environ["BUCKET"]
RYTHME = int(os.environ.get("RYTHME_SECONDES", "2"))

sfn = boto3.client("stepfunctions")
s3 = boto3.client("s3")


def handler(event, context):
    echecs = []
    for record in event["Records"]:
        lettre_id = json.loads(record["body"])["id"]
        lettre = json.loads(s3.get_object(Bucket=BUCKET, Key=f"lettres/{lettre_id}.json")["Body"].read())
        if commun.illisible(lettre["texte"]):
            print(f"lettre {lettre_id} illisible, tentative {record['attributes'].get('ApproximateReceiveCount')}")
            commun.changer_statut(lettre_id, "illisible")
            echecs.append({"itemIdentifier": record["messageId"]})
            continue
        try:
            # Le nom d'exécution est l'identifiant de la lettre : une lettre livrée deux
            # fois par SQS ne lance pas deux fois l'atelier.
            sfn.start_execution(stateMachineArn=STATE_MACHINE_ARN, name=lettre_id, input=json.dumps({
                "id": lettre_id, "prenom": lettre["prenom"], "ville": lettre["ville"],
                "texte": lettre["texte"], "rythme": RYTHME}))
        except ClientError as e:
            if e.response["Error"]["Code"] != "ExecutionAlreadyExists":
                raise
            print(f"lettre {lettre_id} déjà à l'atelier (livraison SQS en double)")
    return {"batchItemFailures": echecs}
