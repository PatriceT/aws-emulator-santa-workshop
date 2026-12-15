#!/usr/bin/env bash
# Déploie l'« Atelier du Père Noël » sur un vrai compte AWS avec Terraform, lance les lutins,
# poste les 100 lettres, écrit rapport-aws.md. L'infrastructure reste en place pour l'interface :
# on la détruit ensuite avec « ./scripts/test-aws.sh detruire ».
#
# Prérequis : terraform >= 1.6, CLI AWS v2, python3 + boto3, un profil AWS de bac à sable.
# Usage :
#   AWS_PROFILE=bac-a-sable EMAIL_REEL=moi@exemple.fr ./scripts/test-aws.sh            # déployer et tester
#   AWS_PROFILE=bac-a-sable ./scripts/test-aws.sh detruire                              # tout supprimer
# Variables : AWS_REGION (défaut eu-central-1), EMAIL_REEL (facultatif : adresse vérifiée dans SES),
#             MODELE_BEDROCK (défaut eu.anthropic.claude-haiku-4-5-20251001-v1:0).

set -u
cd "$(dirname "$0")/.."
ROOT="$PWD"
: "${AWS_PROFILE:?Indique le profil AWS : AWS_PROFILE=... ./scripts/test-aws.sh}"
export AWS_PROFILE AWS_REGION="${AWS_REGION:-eu-central-1}" AWS_DEFAULT_REGION="${AWS_REGION:-eu-central-1}"
# Rien ne doit partir vers l'émulateur
unset AWS_ENDPOINT_URL AWS_CA_BUNDLE AWS_DISABLE_HOST_PREFIX_INJECTION
EMAIL_REEL="${EMAIL_REEL:-}"
MODELE="${MODELE_BEDROCK:-eu.anthropic.claude-haiku-4-5-20251001-v1:0}"
P="atelier-aws"
TRAVAIL="$ROOT/.aws-travail"           # état Terraform conservé ici jusqu'au destroy
REPORT="$ROOT/rapport-aws.md"
export TF_IN_AUTOMATION=1 TF_INPUT=0
VARS=(-var "region=$AWS_REGION" -var "prefixe=$P" -var "email_reel=$EMAIL_REEL" -var "modele_bedrock=$MODELE")

preparer() {
  mkdir -p "$TRAVAIL/terraform"
  cp terraform/*.tf "$TRAVAIL/terraform/"
  rm -rf "$TRAVAIL/lambdas" "$TRAVAIL/data" "$TRAVAIL/scripts"; cp -r lambdas data scripts "$TRAVAIL/"
  cd "$TRAVAIL/terraform" && terraform init -upgrade -no-color >/dev/null && cd "$ROOT"
}

arreter_lutins() {  # SIGTERM puis attente : chaque lutin finit son attente en cours (60 s au plus)
  pkill -TERM -f "lutins/lutins.py" 2>/dev/null || return 0
  for _ in $(seq 75); do pgrep -f "lutins/lutins.py" >/dev/null || return 0; sleep 1; done
  echo "Lutins toujours là après 75 s : arrêt forcé"; pkill -KILL -f "lutins/lutins.py"
}

if [ "${1:-}" = "detruire" ]; then
  [ -d "$TRAVAIL/terraform" ] || { echo "Rien à détruire ($TRAVAIL absent)."; exit 0; }
  arreter_lutins
  cd "$TRAVAIL/terraform"
  # Le bucket contient lettres, dessins et réponses : force_destroy les supprime avec lui.
  terraform destroy -auto-approve -no-color "${VARS[@]}" && echo "Infrastructure supprimée."
  exit
fi

COMPTE=$(aws sts get-caller-identity --query Account --output text) || { echo "Profil $AWS_PROFILE inutilisable."; exit 1; }
VERSIONS="Terraform $(terraform version -json | python3 -c 'import json,sys;print(json.load(sys.stdin)["terraform_version"])'), $(aws --version 2>&1 | cut -d' ' -f1), boto3 $(python3 -c 'import boto3;print(boto3.__version__)')"
DEBUT=$(date -u +"%Y-%m-%d %H:%M UTC")
echo "Compte ${COMPTE:0:4}…, région $AWS_REGION, $VERSIONS"

{
  echo "# Atelier du Père Noël sur un vrai compte AWS"
  echo
  echo "- Date : $DEBUT"
  echo "- Région : $AWS_REGION (compte de bac à sable, identifiant non publié)"
  echo "- Outils : $VERSIONS"
  echo "- Modèle Bedrock : $MODELE"
  echo
  echo "## Vérifications préalables"
  echo
} > "$REPORT"

# Bedrock : accès au modèle ouvert ?
if aws bedrock-runtime converse --model-id "$MODELE" \
     --messages '[{"role":"user","content":[{"text":"Réponds juste : Ho ho ho"}]}]' \
     --inference-config maxTokens=20 --query 'output.message.content[0].text' --output text >/tmp/bedrock.txt 2>&1; then
  echo "- Bedrock : OK ($(head -c 60 /tmp/bedrock.txt))" >> "$REPORT"
else
  echo "- Bedrock : ÉCHEC, les réponses passeront par les modèles de lettre ($(tail -1 /tmp/bedrock.txt | head -c 160))" >> "$REPORT"
fi
# SES : bac à sable ou production ?
SES=$(aws sesv2 get-account --query '{prod:ProductionAccessEnabled,quota:SendQuota.Max24HourSend}' --output text 2>&1)
echo "- SES : production / quota 24 h = $SES" >> "$REPORT"
[ -n "$EMAIL_REEL" ] && echo "- SES : une adresse réelle est utilisée (non publiée) ; clique le lien de vérification reçu par e-mail pendant le déploiement." >> "$REPORT"

# ---------------------------------------------------------------- déploiement
preparer
cd "$TRAVAIL/terraform"
T0=$(date +%s)
terraform apply -auto-approve -no-color "${VARS[@]}" > "$TRAVAIL/apply.log" 2>&1; RC=$?
T1=$(date +%s)
NB=$(terraform state list 2>/dev/null | wc -l)
printf '\n## Déploiement Terraform\n\n- `terraform apply` : code %s, %s ressources en %s s\n' "$RC" "$NB" "$((T1 - T0))" >> "$REPORT"
if [ $RC -ne 0 ]; then
  echo '```' >> "$REPORT"; grep -E "^Error|Error:" "$TRAVAIL/apply.log" | head -20 >> "$REPORT"; echo '```' >> "$REPORT"
  echo "apply en échec : voir $TRAVAIL/apply.log et $REPORT"; exit 1
fi
PLAN=$(terraform plan -detailed-exitcode -no-color "${VARS[@]}" >/dev/null 2>&1; echo $?)
echo "- \`terraform plan\` juste après : $([ "$PLAN" = 0 ] && echo 'aucun changement' || echo "code $PLAN (dérive)")" >> "$REPORT"
# rm d'abord : un .atelier.env laissé par l'émulateur peut ne pas être modifiable par ton utilisateur
rm -f "$ROOT/.atelier.env"
terraform output -raw config > "$ROOT/.atelier.env" || { echo "Impossible d'écrire .atelier.env"; exit 1; }
cd "$ROOT"
set -a; source .atelier.env; set +a

# ---------------------------------------------------------------- les lutins, puis les 100 lettres
echo "Arrêt des lutins précédents (jusqu'à 60 s)…"; arreter_lutins
nohup python3 -u lutins/lutins.py > "$TRAVAIL/lutins.log" 2>&1 &
sleep 5
pgrep -f lutins/lutins.py >/dev/null || { echo "Les lutins n'ont pas démarré :"; tail -20 "$TRAVAIL/lutins.log"; exit 1; }
python3 scripts/envoyer_lettres.py --api "$ATELIER_API_URL" --attendre 600 --tournee "aws-$(date +%s)" --resume "$TRAVAIL/charge.json" | tee "$TRAVAIL/envoi.log"
# laisser l'écrivain (Bedrock + Polly) et le facteur finir : jusqu'à 3 min
for _ in $(seq 36); do
  RESTE=$(python3 -c "
import json,os,boto3
ids=set(json.load(open('$TRAVAIL/charge.json')).get('ids_traineau',[]))
t=boto3.resource('dynamodb').Table(os.environ['TABLE_LETTRES'])
print(sum(1 for i in ids if not t.get_item(Key={'id':i}).get('Item',{}).get('reponse')))" 2>/dev/null || echo 0)
  [ "$RESTE" = 0 ] && break; sleep 5
done

python3 - "$TRAVAIL/charge.json" >> "$REPORT" <<'EOF'
import json, os, sys, boto3
from collections import Counter
c = json.load(open(sys.argv[1]))
t = boto3.resource("dynamodb").Table(os.environ["TABLE_LETTRES"])
items, k = [], {}
while True:
    r = t.scan(**k); items += r["Items"]
    if "LastEvaluatedKey" not in r: break
    k = {"ExclusiveStartKey": r["LastEvaluatedKey"]}
if c.get("ids"):  # seulement les lettres de ce passage (la table garde les précédents)
    items = [i for i in items if i["id"] in set(c["ids"])]
cpt = lambda champ: dict(Counter(str(i.get(champ)) for i in items if i.get(champ) is not None))
print("\n## Les 100 lettres\n")
print(f"- Postées : {c['postees']} en {c['envoi_s']} s, codes HTTP {c['codes']}, doublons reconnus {c['doublons']}")
print(f"- Traitées : {c['final']} en {c['duree_s']} s (attendu {c['attendu']})")
print(f"- Cadeaux : {c['cadeaux']}, remplacements {c['remplacements']}, sans cadeau {c['sans_cadeau']}")
print(f"- Langues (Comprehend) : {cpt('langue')}")
print(f"- Ton (Comprehend) : {cpt('ton')}")
print(f"- Tournée : source {cpt('source_geo')}, mode {cpt('mode_route')}")
kms = sorted(int(i["km"]) for i in items if i.get("km") is not None)
if kms: print(f"- Distances : de {kms[0]} à {kms[-1]} km")
print(f"- Réponses : source {cpt('reponse_source')}, voix {cpt('reponse_voix')}")
octets = [int(i["reponse_audio_octets"]) for i in items if i.get("reponse_audio_octets")]
if octets: print(f"- Audio Polly : {len(octets)} MP3, {min(octets)} à {max(octets)} octets")
print(f"- E-mails : prévenus {cpt('parents_prevenus')}, erreurs {cpt('erreur_email')}")
# Contrôle manuel : une réponse à une lettre dont aucun cadeau n'a pu être fabriqué ne doit rien promettre.
vide = [i for i in items if i.get("reponse_source") == "bedrock" and i.get("cadeaux") and not any(c.get("fabrique") for c in i["cadeaux"])]
print(f"- Lettres sans aucun cadeau fabriqué et répondues par Bedrock : {len(vide)}")
if vide:
    v = vide[0]
    print(f"\nÀ relire (rien fabriqué pour {v.get('prenom')}, demandé : {', '.join(c['demande'] for c in v['cadeaux'])}) :\n\n> " + str(v["reponse"]).replace("\n", "\n> "))
ex = next((i for i in items if i.get("reponse_source") == "bedrock"), None)
if ex: print(f"\nExemple de réponse Bedrock (lettre de {ex.get('prenom')}, {ex.get('ville')}) :\n\n> " + str(ex["reponse"]).replace("\n", "\n> "))
EOF

ERR=$(grep -c "Traceback" "$TRAVAIL/lutins.log")
printf '\n## Journal des lutins\n\n- Exceptions : %s (détail dans .aws-travail/lutins.log)\n' "$ERR" >> "$REPORT"
printf '\nInfrastructure toujours en place. Pour la supprimer : `AWS_PROFILE=%s ./scripts/test-aws.sh detruire`\n' "$AWS_PROFILE" >> "$REPORT"
echo; cat "$REPORT"
echo; echo "Lutins toujours au travail (pid $(pgrep -f lutins/lutins.py | head -1)). Interface : cd frontend && npm run dev"
