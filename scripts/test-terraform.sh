#!/usr/bin/env bash
# Rejoue l'infrastructure de l'« Atelier du Père Noël » avec Terraform contre AWS Emulator
# et écrit rapport-terraform.md.
#
# Passe A : la configuration telle quelle (provider AWS 6.x, dernière version), pour voir ce qui bloque.
# Passe B : contournements (provider 5.x, Amazon Location créé avec la CLI), puis plan de
#           contrôle, une lettre de bout en bout sur l'infra Terraform, et destroy.
#
# Prérequis : aws-emulator démarré, terraform >= 1.6, CLI AWS v2, python3 + boto3.
# Usage     : ./scripts/test-terraform.sh
# Les ressources sont préfixées « atelier-tf » : elles cohabitent avec celles du script CLI.

set -u
cd "$(dirname "$0")/.."
ROOT="$PWD"
source scripts/env.sh
REPORT="$ROOT/rapport-terraform.md"
P="atelier-tf"

# On travaille dans une copie : ni état ni provider dans le projet.
WORK="$(mktemp -d)"; mkdir -p "$WORK/terraform"
cp terraform/*.tf "$WORK/terraform/"; cp -r lambdas lutins data scripts "$WORK/"
cd "$WORK/terraform"
export TF_IN_AUTOMATION=1 TF_INPUT=0
tf() { terraform "$@" -no-color; }
a() { aws --endpoint-url "$AWS_ENDPOINT_URL" "$@"; }
VARS=(-var max_retries=2 -var region=us-east-1)

resume() {
  printf '\n| Ressource | Résultat | Détail |\n| --- | --- | --- |\n' >> "$REPORT"
  grep -E '^[a-z_.]+(\[[^]]*\])?: Creation complete' "$1" | sed -E 's/^([^:]+): Creation complete after ([0-9a-z]+).*/| \1 | OK | \2 |/' >> "$REPORT"
  awk '/^Error: /{err=substr($0,8); gsub(/operation error [A-Za-z0-9 ]+: [A-Za-z]+, (exceeded maximum number of attempts, [0-9]+, )?https response error StatusCode: [0-9]+, RequestID: [^,]*, (HostID: [^,]*, )?/,"",err)} /^  with (aws|data)_/{gsub(/^  with |,$/,""); gsub(/\|/,"/",err); printf "| %s | ÉCHEC | %s |\n",$0,substr(err,1,240)}' "$1" >> "$REPORT"
}
compte() { grep -cE "$2" "$1" || true; }

{
  echo "# Atelier du Père Noël : rapport Terraform sur AWS Emulator"
  echo
  echo "- Date : $(date -u '+%Y-%m-%d %H:%M UTC')"
  echo "- Émulateur : $(aws-emulator -v 2>/dev/null | head -1)"
  echo "- Terraform : $(terraform version | head -1 | cut -d' ' -f2)"
} > "$REPORT"

# ================================================================ passe A
echo "A. provider 6.x, configuration telle quelle…"
tf init > initA.log 2>&1 || { cat initA.log; exit 1; }
VA=$(grep -o 'Installed hashicorp/aws v[0-9.]*' initA.log | head -1 | cut -d' ' -f3)
printf '\n## A. Configuration telle quelle, provider AWS %s\n' "$VA" >> "$REPORT"
T0=$(date +%s)
tf apply -auto-approve "${VARS[@]}" > applyA.log 2>&1
resume applyA.log
printf '\n%s ressources créées, %s erreurs, en %s s.\n' "$(compte applyA.log 'Creation complete')" "$(compte applyA.log '^Error: ')" "$(( $(date +%s) - T0 ))" >> "$REPORT"
echo "    $(compte applyA.log 'Creation complete') créées, $(compte applyA.log '^Error: ') erreurs"
# Nettoyage sans relecture (la relecture du bucket repasserait par S3 Control)
tf destroy -auto-approve -refresh=false "${VARS[@]}" > destroyA.log 2>&1
a s3 rb "s3://${P}-lettres-000000000000" --force >/dev/null 2>&1
rm -f terraform.tfstate terraform.tfstate.backup

# ================================================================ passe B
echo "B. provider 5.x, Amazon Location créé avec la CLI…"
sed -i 's/version = "~> 6.0"/version = "~> 5.0"/' main.tf
rm -rf .terraform .terraform.lock.hcl
tf init > initB.log 2>&1 || { cat initB.log; exit 1; }
VB=$(grep -o 'Installed hashicorp/aws v[0-9.]*' initB.log | head -1 | cut -d' ' -f3)
printf '\n## B. Contournements : provider AWS %s, Amazon Location créé avec la CLI\n' "$VB" >> "$REPORT"
a location create-route-calculator --calculator-name ${P}-traineau --data-source Here >/dev/null
a location create-place-index --index-name ${P}-villes --data-source Here >/dev/null
VARS+=(-var creer_location=false)
T0=$(date +%s)
tf apply -auto-approve "${VARS[@]}" > applyB.log 2>&1; RCB=$?
resume applyB.log
printf '\n%s ressources créées, %s erreurs, en %s s.\n' "$(compte applyB.log 'Creation complete')" "$(compte applyB.log '^Error: ')" "$(( $(date +%s) - T0 ))" >> "$REPORT"
echo "    $(compte applyB.log 'Creation complete') créées, $(compte applyB.log '^Error: ') erreurs"

echo "   plan de contrôle…"
printf '\n### Plan de contrôle\n\n' >> "$REPORT"
tf plan -detailed-exitcode "${VARS[@]}" > plan.log 2>&1; RCP=$?
case $RCP in
  0) echo "Plan vide : Terraform relit toutes les ressources créées sans voir de dérive." >> "$REPORT"; echo "    plan vide" ;;
  2) { echo "Le plan n'est pas vide : la relecture diffère de ce qui a été créé."; echo; echo '```text'; grep -E '^  # |^Plan:' plan.log; echo '```'; } >> "$REPORT"; echo "    plan NON vide : $(grep '^Plan:' plan.log)" ;;
  *) { echo "Le plan a échoué."; echo; echo '```text'; grep -A3 '^Error: ' plan.log | head -20; echo '```'; } >> "$REPORT"; echo "    plan en erreur" ;;
esac

# lettre <titre> : poste une lettre sur l'API créée par Terraform et attend le traîneau
lettre() {
  echo "   $1…"
  printf '\n### %s\n\n' "$1" >> "$REPORT"
  tf output -raw config > ../config.env 2>/dev/null
  set -a; source ../config.env; set +a
  if [ -z "${ATELIER_API_URL:-}" ]; then echo "Pas d'API : l'apply n'a pas abouti." >> "$REPORT"; return; fi
  (cd .. && exec python3 lutins/lutins.py) > lutins.log 2>&1 &
  local lutins=$!; sleep 2
  local r id statut="" fin=$(( $(date +%s) + 60 ))
  r=$(curl -sS --noproxy '*' --cacert "$AWS_CA_BUNDLE" -X POST "$ATELIER_API_URL/lettres" -H 'content-type: application/json' \
      -d "{\"prenom\":\"Terra\",\"age\":9,\"ville\":\"Papeete\",\"texte\":\"Cher Père Noël, je voudrais un robot à programmer et un puzzle. ($1)\"}")
  id=$(printf '%s' "$r" | python3 -c 'import json,sys;print(json.load(sys.stdin).get("id",""))' 2>/dev/null)
  while [ -n "$id" ] && [ "$(date +%s)" -lt "$fin" ]; do
    statut=$(curl -sS --noproxy '*' --cacert "$AWS_CA_BUNDLE" "$ATELIER_API_URL/suivi/$id" | python3 -c 'import json,sys;print(json.load(sys.stdin).get("statut",""))' 2>/dev/null)
    [ "$statut" = traineau ] && break; sleep 1
  done
  kill $lutins 2>/dev/null
  if [ "$statut" = traineau ]; then echo "Lettre $id postée sur l'API créée par Terraform : arrivée dans le traîneau." >> "$REPORT"; echo "    OK : traineau"
  else echo "Lettre ${id:-non postée} : statut final « ${statut:-?} » (réponse de l'API : $r)." >> "$REPORT"; echo "    ÉCHEC : ${statut:-?}"; fi
}
detruire() {
  echo "   destroy…"
  printf '\n### %s\n\n' "$1" >> "$REPORT"
  tf destroy -auto-approve "${VARS[@]}" > destroy.log 2>&1
  if [ $? -eq 0 ]; then echo "Destroy complet : $(grep -oE '[0-9]+ destroyed' destroy.log)." >> "$REPORT"; echo "    destroy OK"
  else { echo "Destroy en échec :"; echo; echo '```text'; grep -A3 '^Error: ' destroy.log | head -20; echo '```'; } >> "$REPORT"; echo "    destroy en échec"; fi
}

lettre "Une lettre de bout en bout"
detruire "Destroy"

# Cycle classique en test : destroy puis apply à nouveau, avec les mêmes noms.
echo "   nouvel apply après le destroy…"
printf '\n## C. Nouvel apply après le destroy (mêmes noms)\n' >> "$REPORT"
tf apply -auto-approve "${VARS[@]}" > applyC.log 2>&1
printf '\n%s ressources créées, %s erreurs.\n' "$(compte applyC.log 'Creation complete')" "$(compte applyC.log '^Error: ')" >> "$REPORT"
lettre "Une lettre de bout en bout, après le nouvel apply"
detruire "Destroy final"
a location delete-route-calculator --calculator-name ${P}-traineau >/dev/null 2>&1
a location delete-place-index --index-name ${P}-villes >/dev/null 2>&1

echo "Rapport : $REPORT (journaux dans $WORK/terraform)"
