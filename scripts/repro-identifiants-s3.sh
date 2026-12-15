#!/usr/bin/env bash
# Reproduction minimale : après suppression puis recréation d'une fonction Lambda ET de son
# rôle IAM sous les mêmes noms, S3 refuse les identifiants de la fonction (InvalidAccessKeyId)
# alors que DynamoDB les accepte. Constaté sur AWS Emulator 1.0.1241 (15 décembre 2026).
#
# Usage : aws-emulator -t off &   puis   ./scripts/repro-identifiants-s3.sh
set -u
cd "$(dirname "$0")/.."
source scripts/env.sh
W="$(mktemp -d)"
cat > "$W/f.py" <<'PY'
import boto3
def handler(e, c):
    r = {}
    for nom, appel in {"s3": lambda: boto3.client("s3").put_object(Bucket="repro-identifiants", Key="k", Body=b"x"),
                       "dynamodb": lambda: boto3.client("dynamodb").list_tables()}.items():
        try: appel(); r[nom] = "OK"
        except Exception as ex: r[nom] = str(ex)[:90]
    return r
PY
(cd "$W" && zip -q f.zip f.py)
aws s3 mb s3://repro-identifiants >/dev/null 2>&1
CONFIANCE='{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Service":"lambda.amazonaws.com"},"Action":"sts:AssumeRole"}]}'
DROITS='{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Action":["s3:*","dynamodb:*"],"Resource":"*"}]}'
creer() {
  aws iam create-role --role-name repro-role --assume-role-policy-document "$CONFIANCE" >/dev/null
  aws iam put-role-policy --role-name repro-role --policy-name p --policy-document "$DROITS"
  aws lambda create-function --function-name repro-fn --runtime python3.13 --handler f.handler \
    --zip-file "fileb://$W/f.zip" --role arn:aws:iam::000000000000:role/repro-role >/dev/null
  sleep 3
}
supprimer() {
  aws lambda delete-function --function-name repro-fn >/dev/null
  aws iam delete-role-policy --role-name repro-role --policy-name p
  aws iam delete-role --role-name repro-role
}
creer;     aws lambda invoke --function-name repro-fn "$W/o.json" >/dev/null; echo "1re création   : $(cat "$W/o.json")"
supprimer
creer;     aws lambda invoke --function-name repro-fn "$W/o.json" >/dev/null; echo "après recréation : $(cat "$W/o.json")"
supprimer
