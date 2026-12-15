# L'atelier du Père Noël : AWS Emulator face à un vrai compte AWS

*[English version](README.md)*

Une application de Noël fictive, pour tester AWS Emulator sur une vraie architecture événementielle : les enfants postent leur lettre au Père Noël, les lutins la lisent, fabriquent les cadeaux, les emballent et chargent le traîneau. Elle tourne en local contre l'émulateur, sans compte AWS, et le même code et le même Terraform se déploient sur un vrai compte AWS pour comparer.

> Instantané, non maintenu. Testé le 15 décembre 2026 : AWS Emulator 1.0.1244, CLI AWS 2.44.0, Terraform 1.17.3 (provider AWS 6.75.0, puis 5.100.0), Python 3.12, Windows 11 + WSL 2 + Docker ; vrai compte AWS en eu-central-1 avec Terraform 1.16.1, provider AWS 6.x, CLI AWS 2.40.3, boto3 1.45.1. Les noms, les lettres et les enfants sont fictifs.

Article : [version anglaise sur dev.to](https://dev.to/patricet/aws-emulator-vs-a-real-aws-account-santas-workshop-15-services-100-letters-4ncm) ; [version française sur LinkedIn](https://www.linkedin.com/pulse/latelier-du-p%C3%A8re-no%C3%ABl-aws-emulator-face-%C3%A0-un-vrai-compte-troutaud-czque/)

![La maison des lutins](docs/atelier.png)

L'interface existe en français et en anglais (bouton FR / EN dans l'en-tête ; la langue du navigateur choisit celle par défaut). Chaque langue a son propre jeu de 100 lettres de démonstration.

## Ce que fait l'application

| Étape | Service |
| --- | --- |
| Un enfant poste sa lettre (et un dessin) | API Gateway HTTP API → Lambda `poste` → DynamoDB (écriture conditionnelle, doublons détectés) + S3 + SQS |
| Tri du courrier | SQS → Lambda `tri` (ReportBatchItemFailures). Les lettres illisibles partent en file d'attente de lettres mortes après 2 essais ; les lutins peuvent les relancer (StartMessageMoveTask) |
| L'atelier | Step Functions : lecture → Choice (pas de vœu ?) → Map (fabrication de chaque cadeau) → Wait → emballage (intégration SDK DynamoDB) → tournée → EventBridge `CadeauPret` |
| Lecture | Lutin (activité Step Functions) : Comprehend (langue, ton, phrases clés) + repérage dans le catalogue |
| Fabrication | Lambda `fabrication` : stock décrémenté par une mise à jour conditionnelle DynamoDB ; en cas de rupture, l'atelier fabrique le cadeau de remplacement prévu au catalogue |
| Tournée | Lutin : Amazon Location (index de lieux, puis itinéraire depuis Rovaniemi) |
| Après le traîneau | Règle EventBridge → Lambda `facteur` (e-mail SES aux parents) + file SQS du journal |
| Mesures | DynamoDB Streams → Lambda `compteurs` → métrique CloudWatch, tableau de bord, alarme sur la DLQ |
| Accès des lutins | Groupe d'utilisateurs Cognito + autorisateur JWT d'API Gateway |

Pourquoi des lutins workers et pas des fonctions Lambda ? Dans AWS Emulator 1.0.1244, le boto3 fourni aux fonctions Lambda ne connaît qu'une partie des services (ni Comprehend ni Location), même si on embarque son propre boto3, et Step Functions refuse les intégrations `aws-sdk:comprehend` et `aws-sdk:location`. Les workers d'activité sont un motif AWS standard ; sur AWS, ce worker tournerait par exemple sur ECS.

Dans l'atelier :

- **Le Père Noël répond** : un troisième lutin écrit une réponse personnalisée avec Amazon Bedrock, la lit à voix haute avec Amazon Polly (une voix neuronale par langue) et range les deux dans S3 ; les parents la reçoivent par SES et l'enfant peut la lire et l'écouter sur la page de suivi. Dans l'émulateur, Bedrock renvoie un texte de remplacement (l'application se rabat sur un modèle de lettre) et Polly un MP3 de la bonne durée, mais muet.
- **Panneau latéral** : les pièces, les lettres et la réserve s'ouvrent dans un panneau à droite (en bas sur mobile), et la carte de la tournée a son propre onglet, avec zoom par région, légende, fiche par ville et lien vers ses lettres.
- **Coulisses** (bouton) : chaque pièce affiche les services AWS qui travaillent et des chiffres lus en direct (files SQS, exécutions Step Functions en cours, métrique CloudWatch, quota d'envoi SES, connexions WebSocket).
- **Suivi en direct** : une API WebSocket d'API Gateway pousse chaque changement de statut au navigateur (la Lambda `direct` enregistre les connexions, la Lambda `compteurs` leur écrit depuis le flux DynamoDB).
- **Panne volontaire** : mettre en pause les lutins lecteurs ou le lutin du traîneau depuis le panneau de la pièce ; les lettres s'accumulent et repartent au réveil (les activités Step Functions attendent jusqu'à 5 minutes, puis réessaient deux fois).
- **Réapprovisionner** la réserve, et voir le **traîneau décoller** tous les 24 paquets.
- **Carte de la tournée** : le monde (Natural Earth, domaine public, projection Equal Earth), une courbe par ville, et un tableau qui compare la distance « par la route » d'Amazon Location émulé à la distance à vol d'oiseau.

Les 100 lettres de démonstration (`data/lettres.json` en français et `data/lettres-en.json` en anglais, générées par `scripts/generer_lettres.py` et `scripts/generer_lettres_en.py`, graine 2026) suivent les tendances du jouet à Noël 2026 en France : Pokémon (30 ans), cartes à collectionner, licences sportives, poupées du film d'animation de Netflix, « kidultes ». Les enfants écrivent de 33 villes sur tous les continents, de Rennes à Nouméa (le jeu français surtout depuis des villes francophones, le jeu anglais surtout depuis des villes anglophones). Chaque jeu compte 4 doublons, 4 lettres illisibles, 2 lettres sans jouet demandé, 6 lettres d'adultes et 8 lettres dans d'autres langues (anglais ou français, espagnol, allemand, portugais, italien, japonais).

## Lancer la démo

Tout dans Docker (Windows + WSL 2, ou Linux) :

```bash
docker compose up --build
# puis http://localhost:5173  (connexion lutin : lutin@example.com / Lutin-Noel-2026!)
```

Le service `test` crée l'infrastructure avec la CLI AWS, joue le scénario et la charge de 100 lettres, et écrit `rapport.md`. Test Terraform, à la demande :

```bash
docker compose --profile terraform run --rm terraform   # écrit rapport-terraform.md
```

Sans Docker (Ubuntu/WSL, paquet deb `aws-emulator`, CLI AWS v2, Python 3 + boto3, Node 22) :

```bash
aws-emulator -t off &
./scripts/test-emulateur.sh                 # infra + scénario + charge -> rapport.md, .atelier.env
source scripts/env.sh && set -a && source .atelier.env && set +a && python3 lutins/lutins.py &
cd frontend && npm install && npm run dev
```

## Lancer sur un vrai compte AWS

Environ 1,50 $ par passage de 100 lettres (estimation sur les tarifs publics). Utiliser un compte de bac à sable, et tout détruire ensuite.

Prérequis : Terraform, CLI AWS v2, Python 3 + boto3, un profil administrateur sur un compte de bac à sable, une région qui a Comprehend, Amazon Location, Polly et Bedrock (eu-central-1 par défaut). Pour Bedrock, remplir une fois le formulaire de cas d'usage Anthropic dans la console (catalogue de modèles).

```bash
AWS_PROFILE=mon-bac-a-sable ./scripts/test-aws.sh            # déploiement Terraform, lutins, 100 lettres -> rapport-aws.md
AWS_PROFILE=mon-bac-a-sable EMAIL_REEL=vous@example.org ./scripts/test-aws.sh   # facultatif : une adresse vérifiée dans SES reçoit les réponses
cd frontend && npm install && npm run dev                      # l'interface, branchée sur AWS
AWS_PROFILE=mon-bac-a-sable ./scripts/test-aws.sh detruire   # tout supprimer
```

Variables : `AWS_REGION` (eu-central-1 par défaut), `MODELE_BEDROCK` (`eu.anthropic.claude-haiku-4-5-20251001-v1:0` par défaut), `EMAIL_REEL`.

## Résultats (15 décembre 2026)

| | AWS Emulator 1.0.1244 | AWS eu-central-1 |
| --- | --- | --- |
| 100 lettres | 90 traîneau / 4 illisibles / 2 sans vœu / 4 doublons, 22,8 s | même répartition, 85 s |
| Ton Comprehend (lettres en français) | presque tout NEUTRAL | 81 POSITIVE, 8 NEUTRAL, 3 NEGATIVE |
| Amazon Location | routes synthétiques partout ; « Rennes » introuvable | 90 villes trouvées ; 50 routes, 40 refusées par-delà la mer |
| Bedrock | texte de remplacement | 90 réponses de Claude Haiku 4.5 |
| Polly | MP3 muet | 90 MP3 audibles |
| Terraform, provider 6.x | 58 ressources, 3 erreurs | 93 ressources, plan vide |
| Terraform, provider 5.100.0 | 89 ressources, plan vide ; S3 refuse les identifiants de la Lambda après destroy puis nouvel apply sous les mêmes noms | — |

Rapports : [rapport-exemple.md](rapport-exemple.md) (script CLI, 106 vérifications, 105 réussies), [rapport-terraform-exemple.md](rapport-terraform-exemple.md), [rapport-aws-exemple.md](rapport-aws-exemple.md). `scripts/repro-identifiants-s3.sh` reproduit le bug d'identifiants S3 avec la seule CLI.

## Licence

MIT. Voir [LICENSE](LICENSE).
