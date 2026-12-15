#!/usr/bin/env bash
# Crée l'infrastructure de l'« Atelier du Père Noël » sur AWS Emulator avec la CLI AWS,
# joue un scénario applicatif, puis une charge de 100 lettres, et écrit rapport.md.
#
# Prérequis : aws-emulator démarré (aws-emulator -t off), CLI AWS v2, python3 + boto3, zip, curl.
# Usage     : ./scripts/test-emulateur.sh            (infra + scénario + charge)
#             SANS_CHARGE=1 ./scripts/test-emulateur.sh
#
# Les lutins (workers Step Functions) sont lancés par le script s'ils ne tournent pas déjà
# (LUTINS_EXTERNES=1 pour les laisser à docker compose).
# L'état de l'émulateur est en mémoire : redémarre-le pour repartir de zéro.

set -u
cd "$(dirname "$0")/.."
ROOT="$PWD"
# shellcheck source=env.sh
source scripts/env.sh

REPORT="$ROOT/rapport.md"
CONFIG="$ROOT/.atelier.env"            # lu par le front (proxy Vite), les lutins et Terraform
P="atelier"
COMPTE="000000000000"
LUTIN_EMAIL="lutin@example.com"
LUTIN_PASS="Lutin-Noel-2026!"
mkdir -p "$ROOT/.build"

a() { aws --endpoint-url "$AWS_ENDPOINT_URL" "$@"; }
api() { curl -sS --noproxy '*' --cacert "$AWS_CA_BUNDLE" "$@"; }   # appels à l'API Gateway émulée

OK=0; KO=0; NI=0; OUT=""
row() { printf '| %s | %s | %s | %s |\n' "$1" "$2" "$3" "$4" >> "$REPORT"; }
clean() { tr '\n|' ' /' | sed 's/  */ /g' | cut -c1-180; }
step() {
  local svc="$1" label="$2"; shift 2
  OUT="$("$@" 2>&1)"; local rc=$?
  if [ $rc -eq 0 ]; then
    OK=$((OK+1)); row "$svc" "$label" "OK" ""; printf '  \033[32mOK \033[0m %-16s %s\n' "$svc" "$label"
  elif printf '%s' "$OUT" | grep -qiE 'NotImplemented|\(501\)'; then
    NI=$((NI+1)); row "$svc" "$label" "501 non implémenté" "$(printf '%s' "$OUT" | clean)"
    printf '  \033[33m501\033[0m %-16s %s\n' "$svc" "$label"
  else
    KO=$((KO+1)); row "$svc" "$label" "ÉCHEC" "$(printf '%s' "$OUT" | clean)"
    printf '  \033[31mKO \033[0m %-16s %s\n' "$svc" "$label"
  fi
  return $rc
}
# check <service> <libellé> <condition shell> [détail] : vérification d'un résultat attendu
check() {
  local svc="$1" label="$2" cond="$3" det="${4:-}"
  if eval "$cond"; then OK=$((OK+1)); row "$svc" "$label" "OK" "$det"; printf '  \033[32mOK \033[0m %-16s %s %s\n' "$svc" "$label" "$det"
  else KO=$((KO+1)); row "$svc" "$label" "ÉCHEC" "$det"; printf '  \033[31mKO \033[0m %-16s %s %s\n' "$svc" "$label" "$det"; fi
}
refuse() {
  local svc="$1" label="$2"; shift 2
  OUT="$("$@" 2>&1)"
  if [ $? -ne 0 ]; then OK=$((OK+1)); row "$svc" "$label" "OK (refusé comme attendu)" "$(printf '%s' "$OUT" | grep -oE '\([A-Za-z]+\)' | head -1)"; printf '  \033[32mOK \033[0m %-16s %s\n' "$svc" "$label"
  else KO=$((KO+1)); row "$svc" "$label" "ÉCART (aurait dû être refusé)" ""; printf '  \033[31mKO \033[0m %-16s %s\n' "$svc" "$label"; fi
}
note() { row "$1" "$2" "$3" "$4"; printf '  \033[36m.. \033[0m %-16s %s : %s\n' "$1" "$2" "$3"; }
section() { printf '\n## %s\n\n| Service | Étape | Résultat | Détail |\n| --- | --- | --- | --- |\n' "$1" >> "$REPORT"; printf '\n\033[1m%s\033[0m\n' "$1"; }
jq_() { python3 -c "import json,sys; d=json.load(sys.stdin); print(eval(sys.argv[1]))" "$1"; }   # mini-jq en Python
# attendre <secondes> <commande> : rejoue la commande jusqu'à ce qu'elle réussisse
attendre() { local fin=$(( $(date +%s) + $1 )); shift; while [ "$(date +%s)" -lt "$fin" ]; do eval "$@" && return 0; sleep 0.5; done; return 1; }

# ---------------------------------------------------------------- préambule
if ! curl -fsS --noproxy '*' --cacert "$AWS_CA_BUNDLE" "$AWS_ENDPOINT_URL/__admin/health" >/dev/null 2>&1; then
  echo "L'émulateur ne répond pas sur $AWS_ENDPOINT_URL. Lance : aws-emulator -t off" >&2; exit 1
fi
VERSION="$(aws-emulator --version 2>/dev/null | head -1 || true)"
[ -z "$VERSION" ] && VERSION="$(curl -fsS --noproxy '*' --cacert "$AWS_CA_BUNDLE" "$AWS_ENDPOINT_URL/__admin/health" | head -c 200)"
cat > "$REPORT" <<RAPPORT
# Atelier du Père Noël sur AWS Emulator : rapport de test

- Date : $(date -u '+%Y-%m-%d %H:%M UTC')
- Émulateur : ${VERSION}
- CLI : $(aws --version 2>&1 | cut -d' ' -f1)
- Python : $(python3 -c 'import sys,boto3;print(sys.version.split()[0], "boto3", boto3.__version__)')
RAPPORT
T0=$(date +%s)

# ================================================================= 1. INFRASTRUCTURE (CLI)
section "1. Infrastructure créée avec la CLI"

# --- IAM
cat > .build/confiance-lambda.json <<J
{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Service":"lambda.amazonaws.com"},"Action":"sts:AssumeRole"}]}
J
cat > .build/confiance-sfn.json <<J
{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Service":"states.amazonaws.com"},"Action":"sts:AssumeRole"}]}
J
cat > .build/droits-lambda.json <<J
{"Version":"2012-10-17","Statement":[
 {"Effect":"Allow","Action":["dynamodb:GetItem","dynamodb:PutItem","dynamodb:UpdateItem","dynamodb:DeleteItem","dynamodb:Scan"],"Resource":["arn:aws:dynamodb:us-east-1:${COMPTE}:table/${P}-*"]},
 {"Effect":"Allow","Action":["dynamodb:DescribeStream","dynamodb:GetRecords","dynamodb:GetShardIterator","dynamodb:ListStreams"],"Resource":["arn:aws:dynamodb:us-east-1:${COMPTE}:table/${P}-lettres/stream/*"]},
 {"Effect":"Allow","Action":["s3:GetObject","s3:PutObject"],"Resource":["arn:aws:s3:::${P}-lettres-${COMPTE}/*"]},
 {"Effect":"Allow","Action":["sqs:SendMessage","sqs:ReceiveMessage","sqs:DeleteMessage","sqs:GetQueueAttributes","sqs:StartMessageMoveTask"],"Resource":["arn:aws:sqs:us-east-1:${COMPTE}:${P}-*"]},
 {"Effect":"Allow","Action":["states:StartExecution","states:ListExecutions"],"Resource":["arn:aws:states:us-east-1:${COMPTE}:stateMachine:${P}-*"]},
 {"Effect":"Allow","Action":["ses:SendEmail","ses:GetAccount"],"Resource":"*"},
 {"Effect":"Allow","Action":["cloudwatch:PutMetricData","cloudwatch:GetMetricData"],"Resource":"*"},
 {"Effect":"Allow","Action":["execute-api:ManageConnections"],"Resource":["arn:aws:execute-api:us-east-1:${COMPTE}:*/direct/POST/@connections/*"]},
 {"Effect":"Allow","Action":["logs:CreateLogGroup","logs:CreateLogStream","logs:PutLogEvents"],"Resource":"*"}
]}
J
cat > .build/droits-sfn.json <<J
{"Version":"2012-10-17","Statement":[
 {"Effect":"Allow","Action":["lambda:InvokeFunction"],"Resource":["arn:aws:lambda:us-east-1:${COMPTE}:function:${P}-*"]},
 {"Effect":"Allow","Action":["dynamodb:UpdateItem"],"Resource":["arn:aws:dynamodb:us-east-1:${COMPTE}:table/${P}-lettres"]},
 {"Effect":"Allow","Action":["events:PutEvents"],"Resource":["arn:aws:events:us-east-1:${COMPTE}:event-bus/${P}"]}
]}
J
step IAM "rôle des fonctions Lambda" a iam create-role --role-name ${P}-lambda --assume-role-policy-document file://.build/confiance-lambda.json
step IAM "droits des fonctions Lambda" a iam put-role-policy --role-name ${P}-lambda --policy-name ${P} --policy-document file://.build/droits-lambda.json
step IAM "rôle de Step Functions" a iam create-role --role-name ${P}-sfn --assume-role-policy-document file://.build/confiance-sfn.json
step IAM "droits de Step Functions" a iam put-role-policy --role-name ${P}-sfn --policy-name ${P} --policy-document file://.build/droits-sfn.json
ROLE_LAMBDA="arn:aws:iam::${COMPTE}:role/${P}-lambda"; ROLE_SFN="arn:aws:iam::${COMPTE}:role/${P}-sfn"

# --- S3
BUCKET="${P}-lettres-${COMPTE}"
step S3 "bucket des lettres" a s3api create-bucket --bucket "$BUCKET"
step S3 "blocage de l'accès public" a s3api put-public-access-block --bucket "$BUCKET" --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
step S3 "versioning" a s3api put-bucket-versioning --bucket "$BUCKET" --versioning-configuration Status=Enabled

# --- SQS
step SQS "file des lettres illisibles (DLQ)" a sqs create-queue --queue-name ${P}-lettres-illisibles --attributes MessageRetentionPeriod=1209600
DLQ_URL=$(a sqs get-queue-url --queue-name ${P}-lettres-illisibles --query QueueUrl --output text 2>/dev/null)
DLQ_ARN="arn:aws:sqs:us-east-1:${COMPTE}:${P}-lettres-illisibles"
python3 - "$DLQ_ARN" > .build/attr-boite.json <<'PY'
import json, sys
print(json.dumps({"VisibilityTimeout": "10", "ReceiveMessageWaitTimeSeconds": "1",
                  "RedrivePolicy": json.dumps({"deadLetterTargetArn": sys.argv[1], "maxReceiveCount": 2})}))
PY
step SQS "boîte aux lettres, redrive après 2 essais" a sqs create-queue --queue-name ${P}-boite-aux-lettres --attributes file://.build/attr-boite.json
QUEUE_URL=$(a sqs get-queue-url --queue-name ${P}-boite-aux-lettres --query QueueUrl --output text 2>/dev/null)
QUEUE_ARN="arn:aws:sqs:us-east-1:${COMPTE}:${P}-boite-aux-lettres"
step SQS "journal du traîneau" a sqs create-queue --queue-name ${P}-journal-traineau
JOURNAL_URL=$(a sqs get-queue-url --queue-name ${P}-journal-traineau --query QueueUrl --output text 2>/dev/null)
JOURNAL_ARN="arn:aws:sqs:us-east-1:${COMPTE}:${P}-journal-traineau"

# --- DynamoDB
step DynamoDB "table des lettres (avec flux)" a dynamodb create-table --table-name ${P}-lettres \
  --attribute-definitions AttributeName=id,AttributeType=S --key-schema AttributeName=id,KeyType=HASH \
  --billing-mode PAY_PER_REQUEST --stream-specification StreamEnabled=true,StreamViewType=NEW_AND_OLD_IMAGES
step DynamoDB "table du stock" a dynamodb create-table --table-name ${P}-stock \
  --attribute-definitions AttributeName=id,AttributeType=S --key-schema AttributeName=id,KeyType=HASH --billing-mode PAY_PER_REQUEST
attendre 20 '[ "$(a dynamodb describe-table --table-name ${P}-stock --query Table.TableStatus --output text 2>/dev/null)" = ACTIVE ]'
python3 - <<'PY' > .build/stock.json
import json
cat = json.load(open("data/catalogue.json", encoding="utf-8"))
reqs = [{"PutRequest": {"Item": {"id": {"S": c["id"]}, "nom": {"S": c["nom"]}, "quantite": {"N": str(c["stock"])},
         "initial": {"N": str(c["stock"])}, "fabriques": {"N": "0"}}}} for c in cat]
print(json.dumps([{"atelier-stock": reqs[i:i + 25]} for i in range(0, len(reqs), 25)]))
PY
python3 -c "import json;[print(json.dumps(b)) for b in json.load(open('.build/stock.json'))]" > .build/stock-lots.jsonl
n=0; while read -r lot; do n=$((n+1)); printf '%s' "$lot" > .build/stock-$n.json; step DynamoDB "stock initial, lot $n" a dynamodb batch-write-item --request-items file://.build/stock-$n.json; done < .build/stock-lots.jsonl
step DynamoDB "table des réglages (pause des lutins)" a dynamodb create-table --table-name ${P}-reglages \
  --attribute-definitions AttributeName=id,AttributeType=S --key-schema AttributeName=id,KeyType=HASH --billing-mode PAY_PER_REQUEST
step DynamoDB "table des connexions du suivi en direct" a dynamodb create-table --table-name ${P}-connexions \
  --attribute-definitions AttributeName=id,AttributeType=S --key-schema AttributeName=id,KeyType=HASH --billing-mode PAY_PER_REQUEST
STREAM_ARN=$(a dynamodb describe-table --table-name ${P}-lettres --query Table.LatestStreamArn --output text 2>/dev/null)

# --- Cognito
step Cognito "groupe d'utilisateurs des lutins" a cognito-idp create-user-pool --pool-name ${P}-lutins
POOL_ID=$(a cognito-idp list-user-pools --max-results 20 --query "UserPools[?Name=='${P}-lutins'].Id | [0]" --output text 2>/dev/null)
step Cognito "client du front" a cognito-idp create-user-pool-client --user-pool-id "$POOL_ID" --client-name front --explicit-auth-flows ALLOW_USER_PASSWORD_AUTH ALLOW_REFRESH_TOKEN_AUTH
CLIENT_ID=$(printf '%s' "$OUT" | jq_ 'd["UserPoolClient"]["ClientId"]' 2>/dev/null)
step Cognito "compte du lutin" a cognito-idp admin-create-user --user-pool-id "$POOL_ID" --username "$LUTIN_EMAIL" --message-action SUPPRESS
step Cognito "mot de passe du lutin" a cognito-idp admin-set-user-password --user-pool-id "$POOL_ID" --username "$LUTIN_EMAIL" --password "$LUTIN_PASS" --permanent
step Cognito "connexion du lutin" a cognito-idp initiate-auth --client-id "$CLIENT_ID" --auth-flow USER_PASSWORD_AUTH --auth-parameters "USERNAME=$LUTIN_EMAIL,PASSWORD=$LUTIN_PASS"
JETON=$(printf '%s' "$OUT" | jq_ 'd["AuthenticationResult"]["IdToken"]' 2>/dev/null)
ISSUER=$(python3 -c "import sys,json,base64;p=sys.argv[1].split('.')[1];p+='='*(-len(p)%4);print(json.loads(base64.urlsafe_b64decode(p))['iss'])" "$JETON" 2>/dev/null)
note Cognito "émetteur des jetons" "$ISSUER" "sur AWS : https://cognito-idp.us-east-1.amazonaws.com/<pool>"

# --- SES (bac à sable : expéditeur ET destinataire doivent être vérifiés)
step SES "identité de l'expéditeur" a sesv2 create-email-identity --email-identity pere-noel@example.com
step SES "identité des parents" a sesv2 create-email-identity --email-identity parents@example.com
attendre 5 '[ "$(a sesv2 get-email-identity --email-identity parents@example.com --query VerifiedForSendingStatus --output text 2>/dev/null)" = True ]'
check SES "identités vérifiées" '[ "$(a sesv2 get-email-identity --email-identity parents@example.com --query VerifiedForSendingStatus --output text 2>/dev/null)" = True ]'

# --- Amazon Location
step Location "calculateur d'itinéraires" a location create-route-calculator --calculator-name ${P}-traineau --data-source Here
step Location "index de lieux" a location create-place-index --index-name ${P}-villes --data-source Here

# --- Lambda
rm -f .build/lambdas.zip
(cd lambdas && zip -q -r ../.build/lambdas.zip . -x '__pycache__/*') && (cd data && zip -q ../.build/lambdas.zip catalogue.json villes.json)
SM_ARN="arn:aws:states:us-east-1:${COMPTE}:stateMachine:${P}-atelier"   # connu d'avance
ENV_COMMUN="TABLE_LETTRES=${P}-lettres,TABLE_STOCK=${P}-stock,TABLE_REGLAGES=${P}-reglages,TABLE_CONNEXIONS=${P}-connexions,BUCKET=${BUCKET}"
creer_fn() {  # creer_fn <nom> <handler> <variables supplémentaires> [délai max en s]
  step Lambda "fonction $1" a lambda create-function --function-name "${P}-$1" --runtime python3.13 --handler "$2" \
    --role "$ROLE_LAMBDA" --zip-file fileb://.build/lambdas.zip --timeout "${4:-30}" --memory-size 256 \
    --environment "Variables={${ENV_COMMUN}${3:+,$3}}"
}
creer_fn poste poste.handler "QUEUE_URL=${QUEUE_URL},DLQ_URL=${DLQ_URL},JOURNAL_URL=${JOURNAL_URL},STATE_MACHINE_ARN=${SM_ARN}"
creer_fn direct direct.handler ""
creer_fn fabrication fabrication.handler ""
creer_fn facteur facteur.handler ""
creer_fn compteurs compteurs.handler ""
# délai max 10 s : SQS exige un délai de visibilité de la file >= délai max de la fonction
creer_fn tri tri.handler "STATE_MACHINE_ARN=${SM_ARN},RYTHME_SECONDES=${RYTHME_SECONDES:-2}" 10
for f in poste fabrication facteur compteurs tri direct; do
  attendre 20 '[ "$(a lambda get-function --function-name ${P}-'$f' --query Configuration.State --output text 2>/dev/null)" = Active ]'
done
ACTIVES=0; for f in poste fabrication facteur compteurs tri direct; do [ "$(a lambda get-function --function-name ${P}-$f --query Configuration.State --output text 2>/dev/null)" = Active ] && ACTIVES=$((ACTIVES+1)); done
check Lambda "les 6 fonctions sont actives" '[ "$ACTIVES" = 6 ]' "$ACTIVES / 6"
for f in poste fabrication facteur compteurs tri direct; do a logs create-log-group --log-group-name /aws/lambda/${P}-$f >/dev/null 2>&1; done
step Logs "rétention des journaux (7 jours)" a logs put-retention-policy --log-group-name /aws/lambda/${P}-tri --retention-in-days 7

# --- Step Functions
step "Step Functions" "activité lutin-lecteur" a stepfunctions create-activity --name ${P}-lutin-lecteur
ACT_LECTEUR="arn:aws:states:us-east-1:${COMPTE}:activity:${P}-lutin-lecteur"
step "Step Functions" "activité lutin-traineau" a stepfunctions create-activity --name ${P}-lutin-traineau
ACT_TRAINEAU="arn:aws:states:us-east-1:${COMPTE}:activity:${P}-lutin-traineau"
step "Step Functions" "activité lutin-ecrivain" a stepfunctions create-activity --name ${P}-lutin-ecrivain
ACT_ECRIVAIN="arn:aws:states:us-east-1:${COMPTE}:activity:${P}-lutin-ecrivain"
step EventBridge "bus d'événements" a events create-event-bus --name ${P}
ACT_LECTEUR="$ACT_LECTEUR" ACT_TRAINEAU="$ACT_TRAINEAU" ACT_ECRIVAIN="$ACT_ECRIVAIN" FN_FABRICATION="${P}-fabrication" TABLE_LETTRES="${P}-lettres" BUS="$P" \
  python3 -c "import os,re,sys;s=open('scripts/machine-etats.json').read();print(re.sub(r'\\$\{(\w+)\}',lambda m:os.environ[m.group(1)],s))" > .build/machine-etats.json
step "Step Functions" "machine à états de l'atelier" a stepfunctions create-state-machine --name ${P}-atelier --definition file://.build/machine-etats.json --role-arn "$ROLE_SFN"

# --- Déclencheurs Lambda
step Lambda "SQS -> tri (ReportBatchItemFailures)" a lambda create-event-source-mapping --function-name ${P}-tri --event-source-arn "$QUEUE_ARN" \
  --batch-size 5 --maximum-batching-window-in-seconds 1 --function-response-types ReportBatchItemFailures
step Lambda "flux DynamoDB -> compteurs" a lambda create-event-source-mapping --function-name ${P}-compteurs --event-source-arn "$STREAM_ARN" \
  --starting-position LATEST --batch-size 25 --maximum-batching-window-in-seconds 1

# --- EventBridge
step EventBridge "règle CadeauPret" a events put-rule --name ${P}-cadeau-pret --event-bus-name ${P} \
  --event-pattern '{"source":["atelier.pere-noel"],"detail-type":["CadeauPret"]}'
RULE_ARN="arn:aws:events:us-east-1:${COMPTE}:rule/${P}/${P}-cadeau-pret"
step Lambda "autoriser EventBridge à appeler le facteur" a lambda add-permission --function-name ${P}-facteur --statement-id events \
  --action lambda:InvokeFunction --principal events.amazonaws.com --source-arn "$RULE_ARN"
python3 - "$JOURNAL_ARN" "$RULE_ARN" > .build/politique-journal.json <<'PY'
import json, sys
pol = {"Version": "2012-10-17", "Statement": [{"Effect": "Allow", "Principal": {"Service": "events.amazonaws.com"},
       "Action": "sqs:SendMessage", "Resource": sys.argv[1], "Condition": {"ArnEquals": {"aws:SourceArn": sys.argv[2]}}}]}
print(json.dumps({"Policy": json.dumps(pol)}))
PY
step SQS "politique du journal (EventBridge peut écrire)" a sqs set-queue-attributes --queue-url "$JOURNAL_URL" --attributes file://.build/politique-journal.json
step EventBridge "cibles : facteur + journal" a events put-targets --rule ${P}-cadeau-pret --event-bus-name ${P} --targets \
  "Id=facteur,Arn=arn:aws:lambda:us-east-1:${COMPTE}:function:${P}-facteur" "Id=journal,Arn=${JOURNAL_ARN}"

# --- API Gateway (HTTP API)
step "API Gateway" "API HTTP" a apigatewayv2 create-api --name ${P}-api --protocol-type HTTP
API_ID=$(printf '%s' "$OUT" | jq_ 'd["ApiId"]' 2>/dev/null); API_URL=$(printf '%s' "$OUT" | jq_ 'd["ApiEndpoint"]' 2>/dev/null)
step "API Gateway" "intégration Lambda (format 2.0)" a apigatewayv2 create-integration --api-id "$API_ID" --integration-type AWS_PROXY \
  --integration-uri "arn:aws:lambda:us-east-1:${COMPTE}:function:${P}-poste" --payload-format-version 2.0
INTEG_ID=$(printf '%s' "$OUT" | jq_ 'd["IntegrationId"]' 2>/dev/null)
step "API Gateway" "autorisateur JWT (Cognito)" a apigatewayv2 create-authorizer --api-id "$API_ID" --name cognito --authorizer-type JWT \
  --identity-source '$request.header.Authorization' --jwt-configuration "Audience=${CLIENT_ID},Issuer=${ISSUER}"
AUTH_ID=$(printf '%s' "$OUT" | jq_ 'd["AuthorizerId"]' 2>/dev/null)
for r in "POST /lettres" "GET /suivi/{id}" "GET /reponse/{id}/audio"; do
  step "API Gateway" "route publique $r" a apigatewayv2 create-route --api-id "$API_ID" --route-key "$r" --target "integrations/$INTEG_ID"
done
for r in "GET /lettres" "GET /lettres/{id}/dessin" "GET /stats" "GET /coulisses" "POST /illisibles/relancer" "POST /reserve/reappro" "POST /lutins/pause"; do
  step "API Gateway" "route lutins $r" a apigatewayv2 create-route --api-id "$API_ID" --route-key "$r" --target "integrations/$INTEG_ID" \
    --authorization-type JWT --authorizer-id "$AUTH_ID"
done
step "API Gateway" "étape \$default (déploiement auto)" a apigatewayv2 create-stage --api-id "$API_ID" --stage-name '$default' --auto-deploy
step Lambda "autoriser API Gateway à appeler poste" a lambda add-permission --function-name ${P}-poste --statement-id apigw \
  --action lambda:InvokeFunction --principal apigateway.amazonaws.com --source-arn "arn:aws:execute-api:us-east-1:${COMPTE}:${API_ID}/*/*"

# --- API Gateway WebSocket : suivi en direct
step "API Gateway" "API WebSocket du suivi en direct" a apigatewayv2 create-api --name ${P}-direct --protocol-type WEBSOCKET --route-selection-expression '$request.body.action'
WS_ID=$(printf '%s' "$OUT" | jq_ 'd["ApiId"]' 2>/dev/null); WS_URL=$(printf '%s' "$OUT" | jq_ 'd["ApiEndpoint"]' 2>/dev/null)
step "API Gateway" "intégration WebSocket -> Lambda direct" a apigatewayv2 create-integration --api-id "$WS_ID" --integration-type AWS_PROXY \
  --integration-uri "arn:aws:lambda:us-east-1:${COMPTE}:function:${P}-direct"
WS_INTEG=$(printf '%s' "$OUT" | jq_ 'd["IntegrationId"]' 2>/dev/null)
for r in '$connect' '$disconnect'; do
  step "API Gateway" "route WebSocket $r" a apigatewayv2 create-route --api-id "$WS_ID" --route-key "$r" --target "integrations/$WS_INTEG"
done
step "API Gateway" "étape WebSocket « direct »" a apigatewayv2 create-stage --api-id "$WS_ID" --stage-name direct --auto-deploy
step Lambda "autoriser API Gateway à appeler direct" a lambda add-permission --function-name ${P}-direct --statement-id apigw-ws \
  --action lambda:InvokeFunction --principal apigateway.amazonaws.com --source-arn "arn:aws:execute-api:us-east-1:${COMPTE}:${WS_ID}/*"
DIRECT_ENDPOINT="https://${WS_URL#wss://}/direct"
step Lambda "compteurs : adresse de l'API WebSocket" a lambda update-function-configuration --function-name ${P}-compteurs \
  --environment "Variables={${ENV_COMMUN},DIRECT_ENDPOINT=${DIRECT_ENDPOINT}}"

# --- CloudWatch
step CloudWatch "alarme : lettres illisibles en attente" a cloudwatch put-metric-alarm --alarm-name ${P}-illisibles \
  --namespace AWS/SQS --metric-name ApproximateNumberOfMessagesVisible --dimensions Name=QueueName,Value=${P}-lettres-illisibles \
  --statistic Maximum --period 60 --evaluation-periods 1 --threshold 1 --comparison-operator GreaterThanOrEqualToThreshold
python3 - > .build/tableau.json <<'PY'
import json
w = [{"type": "metric", "x": 0, "y": 0, "width": 12, "height": 6, "properties": {"title": "Lettres par étape", "region": "us-east-1", "stat": "Sum", "period": 60,
      "metrics": [["AtelierPereNoel", "Transitions", "Statut", s] for s in ["recue", "lue", "fabrication", "emballee", "traineau", "illisible"]]}}]
print(json.dumps({"widgets": w}))
PY
step CloudWatch "tableau de bord de l'atelier" a cloudwatch put-dashboard --dashboard-name ${P} --dashboard-body file://.build/tableau.json

cat > "$CONFIG" <<CFG
# Généré par scripts/test-emulateur.sh
ATELIER_API_URL=${API_URL}
ATELIER_DIRECT_URL=${WS_URL}/direct
COGNITO_CLIENT_ID=${CLIENT_ID}
COGNITO_POOL_ID=${POOL_ID}
TABLE_LETTRES=${P}-lettres
TABLE_REGLAGES=${P}-reglages
BUCKET=${BUCKET}
ROUTE_CALCULATOR=${P}-traineau
PLACE_INDEX=${P}-villes
PREFIXE=${P}
CFG
T_INFRA=$(( $(date +%s) - T0 ))
note Infra "durée de création" "${T_INFRA} s" ""

# ================================================================= 2. LES LUTINS
section "2. Lutins (workers d'activité Step Functions)"
LUTINS_PID=""
if [ -z "${LUTINS_EXTERNES:-}" ]; then
  set -a; source "$CONFIG"; set +a
  python3 lutins/lutins.py > .build/lutins.log 2>&1 &
  LUTINS_PID=$!
  trap '[ -n "$LUTINS_PID" ] && kill $LUTINS_PID 2>/dev/null' EXIT
  sleep 2
  check Lutins "lutins démarrés" 'kill -0 $LUTINS_PID 2>/dev/null' "4 fils : 3 lecteurs, 1 traîneau"
else
  note Lutins "lutins" "gérés par docker compose" ""
fi

# ================================================================= 3. SCÉNARIO
section "3. Scénario de l'atelier"
poster() { api -o .build/rep.json -w '%{http_code}' -X POST "$API_URL/lettres" -H 'content-type: application/json' --data-binary @"$1"; }
suivi() { api "$API_URL/suivi/$1" | jq_ "d.get('$2')" 2>/dev/null; }
lettre_json() { python3 -c "import json,sys;print(json.dumps({'prenom':sys.argv[1],'age':int(sys.argv[2]),'ville':sys.argv[3],'texte':sys.argv[4]}))" "$@"; }

# 3.1 Une lettre de bout en bout, avec un dessin
python3 - > .build/lettre1.json <<'PY'
import json, base64, zlib, struct
def png(w, h):  # petit dessin : un sapin vert sur fond blanc, généré sans bibliothèque
    rows = b""
    for y in range(h):
        rows += b"\x00"
        for x in range(w):
            sapin = abs(x - w // 2) <= (y * w) // (2 * h) and y < h - 4
            rows += bytes((30, 110, 60) if sapin else (255, 255, 255))
    c = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xffffffff)
    return b"\x89PNG\r\n\x1a\n" + c(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + c(b"IDAT", zlib.compress(rows)) + c(b"IEND", b"")
img = png(64, 64)
open(".build/dessin.png", "wb").write(img)
print(json.dumps({"prenom": "Test", "age": 8, "ville": "Rennes", "dessin": "data:image/png;base64," + base64.b64encode(img).decode(),
  "texte": "Cher Père Noël, cette année j'ai été très sage. Je voudrais un vélo, des cartes Pokémon et la poupée des KPop Demon Hunters. Merci !"}))
PY
# rupture organisée : plus aucune poupée KPop en stock, l'atelier doit fabriquer le cadeau de remplacement
a dynamodb update-item --table-name ${P}-stock --key '{"id":{"S":"poupee-kpop"}}' --update-expression "SET quantite = :z" --expression-attribute-values '{":z":{"N":"0"}}' >/dev/null 2>&1
CODE=$(poster .build/lettre1.json); ID1=$(jq_ 'd.get("id","")' < .build/rep.json 2>/dev/null)
check "API Gateway" "POST /lettres (public) -> 201" '[ "$CODE" = 201 ]' "code $CODE, id $ID1"
T1=$(date +%s.%N)
attendre 60 '[ "$(suivi $ID1 statut)" = traineau ]'
T_BOUT=$(python3 -c "print(round($(date +%s.%N)-$T1,1))")
check "Step Functions" "lettre arrivée dans le traîneau" '[ "$(suivi $ID1 statut)" = traineau ]' "en ${T_BOUT} s (dont 3 pauses de ${RYTHME_SECONDES:-2} s)"
HIST=$(api "$API_URL/suivi/$ID1" | jq_ '" > ".join(h["statut"] for h in d["historique"])' 2>/dev/null)
check DynamoDB "historique complet et dans l'ordre" '[ "$HIST" = "recue > lue > fabrication > emballee > traineau" ]' "$HIST"
CADEAUX=$(api "$API_URL/suivi/$ID1" | python3 -c "
import json,sys
print('; '.join(c['demande'] + ' -> ' + str(c['fabrique']) + (' (remplacement)' if c['substitution'] else '') for c in json.load(sys.stdin)['cadeaux']))" 2>/dev/null)
check DynamoDB "rupture de stock : cadeau de remplacement" 'printf "%s" "$CADEAUX" | grep -q "KPop Demon Hunters -> Poupée (remplacement)"' "$CADEAUX"
a dynamodb update-item --table-name ${P}-stock --key '{"id":{"S":"poupee-kpop"}}' --update-expression "SET quantite = :q" --expression-attribute-values '{":q":{"N":"2"}}' >/dev/null 2>&1
check S3 "lettre archivée dans S3" 'a s3api head-object --bucket "$BUCKET" --key "lettres/$ID1.json" >/dev/null 2>&1'

# 3.1 bis La réponse du Père Noël (lutin écrivain : Bedrock, Polly, S3)
attendre 30 '[ -n "$(api "$API_URL/suivi/$ID1" | jq_ "d.get(\"reponse\") or \"\"" 2>/dev/null)" ]'
SRC_R=$(api "$API_URL/suivi/$ID1" | jq_ 'd.get("reponse_source")' 2>/dev/null)
check "Step Functions" "réponse du Père Noël écrite" '[ "$SRC_R" = bedrock ] || [ "$SRC_R" = modele ]' "source : $SRC_R"
note Bedrock "réponse générée par le modèle" "$([ "$SRC_R" = bedrock ] && echo oui || echo "non : modèle de lettre de secours")" "l'émulateur répond « No language model runs in this emulator »"
CODE=$(api -o .build/reponse.mp3 -w '%{http_code} %{content_type}' "$API_URL/reponse/$ID1/audio")
check Polly "réponse lue à voix haute (MP3 servi par l'API)" 'printf "%s" "$CODE" | grep -q "^200 audio/mpeg" && [ "$(wc -c < .build/reponse.mp3)" -gt 1000 ]' "$CODE, $(wc -c < .build/reponse.mp3 | tr -d ' ') octets"
if command -v ffmpeg >/dev/null; then
  VOL=$(ffmpeg -hide_banner -i .build/reponse.mp3 -af volumedetect -f null /dev/null 2>&1 | grep -o 'max_volume: [-0-9.]* dB' | tail -1)
  note Polly "volume de l'audio" "${VOL:-?}" "-91 dB = silence"
fi

# 3.2 Doublon : la même lettre postée deux fois
CODE=$(poster .build/lettre1.json); DEJA=$(jq_ 'd.get("deja_recue")' < .build/rep.json 2>/dev/null)
check DynamoDB "doublon détecté (écriture conditionnelle)" '[ "$CODE" = 200 ] && [ "$DEJA" = True ]' "code $CODE"
refuse "Step Functions" "même nom d'exécution refusé" a stepfunctions start-execution --state-machine-arn "$SM_ARN" --name "$ID1" --input '{"id":"x"}'

# 3.3 Accès des lutins
CODE=$(api -o /dev/null -w '%{http_code}' "$API_URL/lettres")
check "API Gateway" "GET /lettres sans jeton -> 401" '[ "$CODE" = 401 ]' "code $CODE"
CODE=$(api -o /dev/null -w '%{http_code}' -H "Authorization: Bearer abc.def.ghi" "$API_URL/lettres")
check "API Gateway" "GET /lettres avec jeton invalide -> 401" '[ "$CODE" = 401 ]' "code $CODE"
CODE=$(api -o .build/liste.json -w '%{http_code}' -H "Authorization: Bearer $JETON" "$API_URL/lettres")
check "API Gateway" "GET /lettres avec jeton Cognito -> 200" '[ "$CODE" = 200 ]' "code $CODE"
api -H "Authorization: Bearer $JETON" "$API_URL/lettres/$ID1/dessin" -o .build/dessin-relu.png
check "API Gateway" "dessin relu à l'identique (réponse binaire)" 'cmp -s .build/dessin.png .build/dessin-relu.png' "$(wc -c < .build/dessin-relu.png | tr -d ' ') octets"
CODE=$(api -o /dev/null -w '%{http_code}' -X POST "$API_URL/lettres" -H 'content-type: application/json' -d '{"prenom":"X","texte":"bonjour"}')
check "API Gateway" "lettre sans ville -> 400" '[ "$CODE" = 400 ]' "code $CODE"

# 3.4 Lecture : langue et ton
lettre_json Oliver 7 Sydney "Dear Santa, my name is Oliver. I have been very good this year and I am so happy. For Christmas I would like a bike and a teddy bear. Thank you!" > .build/l-en.json
poster .build/l-en.json >/dev/null; ID_EN=$(jq_ 'd.get("id","")' < .build/rep.json 2>/dev/null)
lettre_json Lucas 7 Montréal "Cher Père Noël, mon petit frère a cassé tous mes jouets et je suis très triste et en colère. Je déteste cette année. Je voudrais une boîte de Lego." > .build/l-neg.json
poster .build/l-neg.json >/dev/null; ID_NEG=$(jq_ 'd.get("id","")' < .build/rep.json 2>/dev/null)
lettre_json Tom 9 Dublin "Dear Santa, my little brother broke all my toys and I am very sad and angry. I hate this year. I would like a box of Lego." > .build/l-neg-en.json
poster .build/l-neg-en.json >/dev/null; ID_NEG_EN=$(jq_ 'd.get("id","")' < .build/rep.json 2>/dev/null)
lettre_json Rose 6 Genève "Cher Père Noël, je ne veux pas de jouet. Je voudrais juste qu'il neige le jour de Noël, comme dans les films. Rose" > .build/l-rien.json
poster .build/l-rien.json >/dev/null; ID_RIEN=$(jq_ 'd.get("id","")' < .build/rep.json 2>/dev/null)
attendre 60 '[ "$(suivi $ID_EN statut)" = traineau ] && [ "$(suivi $ID_NEG statut)" = traineau ] && [ "$(suivi $ID_NEG_EN statut)" = traineau ] && [ "$(suivi $ID_RIEN statut)" = sans_voeu ]'
item() { a dynamodb get-item --table-name ${P}-lettres --key "{\"id\":{\"S\":\"$1\"}}" --query "Item.$2.S" --output text 2>/dev/null; }
check Comprehend "langue détectée : anglais" '[ "$(item $ID_EN langue)" = en ]' "$(item $ID_EN langue), ton $(item $ID_EN ton)"
# Le ton dépend du modèle : on le relève ici et on le comparera avec Comprehend sur AWS.
note Comprehend "ton : lettre triste, en anglais" "$(item $ID_NEG_EN ton)" "à comparer avec Comprehend sur AWS"
note Comprehend "ton : la même lettre triste, en français" "$(item $ID_NEG ton)" "à comparer avec Comprehend sur AWS"
note Comprehend "ton : lettre joyeuse, en anglais" "$(item $ID_EN ton)" "à comparer avec Comprehend sur AWS"
check "Step Functions" "lettre sans vœu : branche Choice" '[ "$(suivi $ID_RIEN statut)" = sans_voeu ]' "statut $(suivi $ID_RIEN statut)"
PHR=$(a dynamodb get-item --table-name ${P}-lettres --key "{\"id\":{\"S\":\"$ID1\"}}" --query 'Item.phrases_cles.L[].S' --output text 2>/dev/null | tr '\t' ',')
note Comprehend "phrases clés (lettre 1)" "${PHR:-aucune}" ""

# 3.5 Tournée
KM=$(a dynamodb get-item --table-name ${P}-lettres --key "{\"id\":{\"S\":\"$ID1\"}}" --query 'Item.km.N' --output text 2>/dev/null)
SRC=$(item $ID1 source_geo)
KM_VOL=$(python3 -c "
import json,math;v=json.load(open('data/villes.json'));(a,b),(c,d)=v['Rovaniemi'],v['Rennes'];r=math.radians
print(round(2*6371*math.asin(math.sqrt(math.sin(r(d-b)/2)**2+math.cos(r(b))*math.cos(r(d))*math.sin(r(c-a)/2)**2))))")
check Location "itinéraire Rovaniemi -> Rennes calculé" '[ -n "$KM" ] && [ "$KM" != None ] && [ "$KM" -gt 0 ]' "${KM} km par la route (vol d'oiseau : ${KM_VOL} km)"
check Location "Rennes trouvée dans l'index de lieux" '[ "$SRC" = "index de lieux" ]' "source : ${SRC}"

# 3.6 Après le traîneau : EventBridge, SES, flux DynamoDB, CloudWatch
attendre 15 '[ "$(item $ID1 parents_prevenus 2>/dev/null; a dynamodb get-item --table-name ${P}-lettres --key "{\"id\":{\"S\":\"$ID1\"}}" --query Item.parents_prevenus.BOOL --output text 2>/dev/null)" != "" ] && a dynamodb get-item --table-name ${P}-lettres --key "{\"id\":{\"S\":\"$ID1\"}}" --query Item.parents_prevenus.BOOL --output text 2>/dev/null | grep -q True'
check EventBridge "règle -> Lambda facteur" 'a dynamodb get-item --table-name ${P}-lettres --key "{\"id\":{\"S\":\"$ID1\"}}" --query Item.parents_prevenus.BOOL --output text 2>/dev/null | grep -q True'
MSG=$(a sqs receive-message --queue-url "$JOURNAL_URL" --wait-time-seconds 5 --max-number-of-messages 1 --query 'Messages[0].Body' --output text 2>/dev/null)
check EventBridge "règle -> file SQS du journal" 'printf "%s" "$MSG" | grep -q CadeauPret' "$(printf '%s' "$MSG" | cut -c1-90)"
ENVOYES=$(a sesv2 get-account --query SendQuota.SentLast24Hours --output text 2>/dev/null)
check SES "e-mails envoyés aux parents" 'python3 -c "import sys;sys.exit(0 if float(\"$ENVOYES\")>=1 else 1)" 2>/dev/null' "SentLast24Hours = $ENVOYES"
sleep 3
SOMME=$(a cloudwatch get-metric-statistics --namespace AtelierPereNoel --metric-name Transitions --dimensions Name=Statut,Value=traineau \
  --start-time "$(date -u -d '-15 min' +%FT%TZ)" --end-time "$(date -u -d '+5 min' +%FT%TZ)" --period 3600 --statistics Sum --query 'Datapoints[0].Sum' --output text 2>/dev/null)
check CloudWatch "métrique publiée par le flux DynamoDB" '[ -n "$SOMME" ] && [ "$SOMME" != None ]' "Transitions(traineau) = $SOMME"
HIST_SFN=$(a stepfunctions get-execution-history --execution-arn "arn:aws:states:us-east-1:${COMPTE}:execution:${P}-atelier:${ID1}" --max-results 200 --query 'events[].type' --output text 2>/dev/null)
check "Step Functions" "historique : Map, Wait, activités" 'printf "%s" "$HIST_SFN" | grep -q MapStateStarted && printf "%s" "$HIST_SFN" | grep -q WaitStateEntered && printf "%s" "$HIST_SFN" | grep -q ActivityScheduled' "$(printf '%s' "$HIST_SFN" | wc -w | tr -d ' ') événements"

# 3.7 Lettre illisible -> file des illisibles, puis relance
lettre_json Mia 3 Dakar "♥♥♥ 🎄🎄🎄 ♥♥♥ !!!" > .build/l-ill.json
poster .build/l-ill.json >/dev/null; ID_ILL=$(jq_ 'd.get("id","")' < .build/rep.json 2>/dev/null)
dlq() { a sqs get-queue-attributes --queue-url "$DLQ_URL" --attribute-names ApproximateNumberOfMessages --query Attributes.ApproximateNumberOfMessages --output text 2>/dev/null; }
T1=$(date +%s)
attendre 90 '[ "$(dlq)" = 1 ]'
check SQS "lettre illisible rangée dans la DLQ" '[ "$(dlq)" = 1 ]' "après $(( $(date +%s) - T1 )) s (2 réceptions, délai de visibilité 10 s)"
check DynamoDB "statut « illisible »" '[ "$(suivi $ID_ILL statut)" = illisible ]'
check Logs "journal du tri : lettre illisible" 'a logs filter-log-events --log-group-name /aws/lambda/${P}-tri --filter-pattern illisible --query "events[0].message" --output text 2>/dev/null | grep -q illisible'
sleep 2
ETAT=$(a cloudwatch describe-alarms --alarm-names ${P}-illisibles --query 'MetricAlarms[0].StateValue' --output text 2>/dev/null)
note CloudWatch "alarme « illisibles »" "${ETAT}" "les métriques AWS/SQS sont-elles produites par l'émulateur ?"
CODE=$(api -o .build/rep.json -w '%{http_code}' -X POST -H "Authorization: Bearer $JETON" "$API_URL/illisibles/relancer")
check SQS "relance de la DLQ (StartMessageMoveTask)" '[ "$CODE" = 202 ]' "code $CODE $(cut -c1-100 .build/rep.json)"
attendre 10 '[ "$(dlq)" = 0 ]'
check SQS "DLQ vidée par la relance" '[ "$(dlq)" = 0 ]' ""
attendre 60 '[ "$(dlq)" = 1 ]'
check SQS "la lettre, toujours illisible, revient en DLQ" '[ "$(dlq)" = 1 ]' ""

# 3.8 Suivi en direct par WebSocket
lettre_json Noa 7 Nouméa "Cher Père Noël, je voudrais un puzzle et un ballon de foot. Merci !" > .build/l-direct.json
DIRECT=$(python3 scripts/suivi_direct.py --ws "${WS_URL}/direct" --api "$API_URL" --lettre .build/l-direct.json --attendre 60 2>&1 | tail -1)
check "API Gateway" "WebSocket : statuts poussés au navigateur" 'printf "%s" "$DIRECT" | grep -q "recue > lue > fabrication > emballee > traineau"' "$DIRECT"

# 3.9 Coulisses : chiffres lus dans les services
CODE=$(api -o .build/coulisses.json -w '%{http_code}' -H "Authorization: Bearer $JETON" "$API_URL/coulisses")
check "API Gateway" "GET /coulisses -> 200" '[ "$CODE" = 200 ]' "$(python3 -c "import json;d=json.load(open('.build/coulisses.json'));print(', '.join(sorted(d['mesures'])))" 2>/dev/null)"
ERR_C=$(python3 -c "import json;d=json.load(open('.build/coulisses.json'));print('; '.join(f'{k}: {v}' for k,v in d['erreurs'].items()) or 'aucune')" 2>/dev/null)
note "Coulisses" "appels en échec" "$ERR_C" "SFN ListExecutions, SES GetAccount, CloudWatch GetMetricData depuis Lambda"

# 3.10 Panne volontaire : lutins lecteurs en pause, puis réveillés
api -o /dev/null -X POST -H "Authorization: Bearer $JETON" -H 'content-type: application/json' "$API_URL/lutins/pause" -d '{"role":"lecteur","pause":true}'
sleep 2
lettre_json Zoé 8 Québec "Cher Père Noël, je voudrais une boîte de Lego. Merci !" > .build/l-pause.json
poster .build/l-pause.json >/dev/null; ID_P=$(jq_ 'd.get("id","")' < .build/rep.json 2>/dev/null)
sleep 10
check Lutins "lecteurs en pause : la lettre attend" '[ "$(suivi $ID_P statut)" = recue ]' "statut après 10 s : $(suivi $ID_P statut)"
api -o /dev/null -X POST -H "Authorization: Bearer $JETON" -H 'content-type: application/json' "$API_URL/lutins/pause" -d '{"role":"lecteur","pause":false}'
attendre 60 '[ "$(suivi $ID_P statut)" = traineau ]'
check "Step Functions" "lecteurs réveillés : la lettre repart" '[ "$(suivi $ID_P statut)" = traineau ]' "statut $(suivi $ID_P statut)"

# 3.11 Réapprovisionnement de la réserve
a dynamodb update-item --table-name ${P}-stock --key '{"id":{"S":"velo"}}' --update-expression "SET quantite = :z" --expression-attribute-values '{":z":{"N":"0"}}' >/dev/null 2>&1
CODE=$(api -o /dev/null -w '%{http_code}' -X POST -H "Authorization: Bearer $JETON" "$API_URL/reserve/reappro")
Q=$(a dynamodb get-item --table-name ${P}-stock --key '{"id":{"S":"velo"}}' --query Item.quantite.N --output text 2>/dev/null)
check DynamoDB "réserve réapprovisionnée" '[ "$CODE" = 200 ] && [ "$Q" = 8 ]' "vélos : $Q"

# ================================================================= 4. CHARGE : 100 LETTRES
if [ -z "${SANS_CHARGE:-}" ]; then
  section "4. Charge : les 100 lettres de démonstration"
  if python3 scripts/envoyer_lettres.py --api "$API_URL" --attendre 300 --resume .build/charge.json > .build/charge.log 2>&1; then :; fi
  tail -3 .build/charge.log
  R() { jq_ "d$1" < .build/charge.json 2>/dev/null; }
  check API "100 lettres postées" '[ "$(R "[\"postees\"]")" = 100 ]' "$(R "[\"postees\"]") postées, $(R "[\"doublons\"]") doublons reconnus"
  check Atelier "lettres arrivées dans le traîneau" '[ "$(R "[\"final\"].get(\"traineau\",0)")" = "$(R "[\"attendu\"][\"traineau\"]")" ]' "$(R "[\"final\"].get(\"traineau\",0)") sur $(R "[\"attendu\"][\"traineau\"]") attendues"
  check Atelier "illisibles et sans vœu" '[ "$(R "[\"final\"].get(\"illisible\",0)")" = "$(R "[\"attendu\"][\"illisible\"]")" ] && [ "$(R "[\"final\"].get(\"sans_voeu\",0)")" = "$(R "[\"attendu\"][\"sans_voeu\"]")" ]' "illisibles $(R "[\"final\"].get(\"illisible\",0)"), sans vœu $(R "[\"final\"].get(\"sans_voeu\",0)")"
  note Atelier "durée de traitement des 100 lettres" "$(R "[\"duree_s\"]") s" "envoi en $(R "[\"envoi_s\"]") s ; pauses de ${RYTHME_SECONDES:-2} s × 3 par lettre"
  note Atelier "ruptures de stock" "$(R "[\"remplacements\"]") remplacements, $(R "[\"sans_cadeau\"]") vœux sans cadeau" ""
fi

# ================================================================= 5. RESSOURCES
section "5. Ressources de l'émulateur"
RSS=$(ps -o rss= -C aws-emulator 2>/dev/null | head -1 | tr -d ' ')
if [ -n "$RSS" ]; then note Émulateur "mémoire (RSS)" "$((RSS/1024)) Mo" "$(ps -o %cpu= -C aws-emulator | head -1 | tr -d ' ') % CPU moyen depuis le démarrage"
else note Émulateur "mémoire (RSS)" "non mesurée" "l'émulateur tourne dans un autre conteneur : docker stats"; fi

# ================================================================= synthèse
TOTAL=$((OK+KO+NI))
{ printf '\n## Synthèse\n\n- Vérifications : %s\n- Réussies : %s\n- En échec : %s\n- Non implémentées (501) : %s\n- Durée totale : %s s\n' \
  "$TOTAL" "$OK" "$KO" "$NI" "$(( $(date +%s) - T0 ))"; } >> "$REPORT"
printf '\n\033[1m%s vérifications : %s OK, %s en échec, %s non implémentées\033[0m\nRapport : %s\n' "$TOTAL" "$OK" "$KO" "$NI" "$REPORT"
printf 'Atelier (front) : config écrite dans %s\nLutin : %s / %s\n' "$CONFIG" "$LUTIN_EMAIL" "$LUTIN_PASS"
