# Atelier du Père Noël sur AWS Emulator : rapport de test

- Date : 2026-12-15 21:37 UTC
- Émulateur : Version: 1.0.1244
- CLI : aws-cli/2.44.0
- Python : 3.12.3 boto3 1.45.0

## 1. Infrastructure créée avec la CLI

| Service | Étape | Résultat | Détail |
| --- | --- | --- | --- |
| IAM | rôle des fonctions Lambda | OK |  |
| IAM | droits des fonctions Lambda | OK |  |
| IAM | rôle de Step Functions | OK |  |
| IAM | droits de Step Functions | OK |  |
| S3 | bucket des lettres | OK |  |
| S3 | blocage de l'accès public | OK |  |
| S3 | versioning | OK |  |
| SQS | file des lettres illisibles (DLQ) | OK |  |
| SQS | boîte aux lettres, redrive après 2 essais | OK |  |
| SQS | journal du traîneau | OK |  |
| DynamoDB | table des lettres (avec flux) | OK |  |
| DynamoDB | table du stock | OK |  |
| DynamoDB | stock initial, lot 1 | OK |  |
| DynamoDB | table des réglages (pause des lutins) | OK |  |
| DynamoDB | table des connexions du suivi en direct | OK |  |
| Cognito | groupe d'utilisateurs des lutins | OK |  |
| Cognito | client du front | OK |  |
| Cognito | compte du lutin | OK |  |
| Cognito | mot de passe du lutin | OK |  |
| Cognito | connexion du lutin | OK |  |
| Cognito | émetteur des jetons | https://127.0.0.1:9297/us-east-1_436cab0c3 | sur AWS : https://cognito-idp.us-east-1.amazonaws.com/<pool> |
| SES | identité de l'expéditeur | OK |  |
| SES | identité des parents | OK |  |
| SES | identités vérifiées | OK |  |
| Location | calculateur d'itinéraires | OK |  |
| Location | index de lieux | OK |  |
| Lambda | fonction poste | OK |  |
| Lambda | fonction direct | OK |  |
| Lambda | fonction fabrication | OK |  |
| Lambda | fonction facteur | OK |  |
| Lambda | fonction compteurs | OK |  |
| Lambda | fonction tri | OK |  |
| Lambda | les 6 fonctions sont actives | OK | 6 / 6 |
| Logs | rétention des journaux (7 jours) | OK |  |
| Step Functions | activité lutin-lecteur | OK |  |
| Step Functions | activité lutin-traineau | OK |  |
| Step Functions | activité lutin-ecrivain | OK |  |
| EventBridge | bus d'événements | OK |  |
| Step Functions | machine à états de l'atelier | OK |  |
| Lambda | SQS -> tri (ReportBatchItemFailures) | OK |  |
| Lambda | flux DynamoDB -> compteurs | OK |  |
| EventBridge | règle CadeauPret | OK |  |
| Lambda | autoriser EventBridge à appeler le facteur | OK |  |
| SQS | politique du journal (EventBridge peut écrire) | OK |  |
| EventBridge | cibles : facteur + journal | OK |  |
| API Gateway | API HTTP | OK |  |
| API Gateway | intégration Lambda (format 2.0) | OK |  |
| API Gateway | autorisateur JWT (Cognito) | OK |  |
| API Gateway | route publique POST /lettres | OK |  |
| API Gateway | route publique GET /suivi/{id} | OK |  |
| API Gateway | route publique GET /reponse/{id}/audio | OK |  |
| API Gateway | route lutins GET /lettres | OK |  |
| API Gateway | route lutins GET /lettres/{id}/dessin | OK |  |
| API Gateway | route lutins GET /stats | OK |  |
| API Gateway | route lutins GET /coulisses | OK |  |
| API Gateway | route lutins POST /illisibles/relancer | OK |  |
| API Gateway | route lutins POST /reserve/reappro | OK |  |
| API Gateway | route lutins POST /lutins/pause | OK |  |
| API Gateway | étape $default (déploiement auto) | OK |  |
| Lambda | autoriser API Gateway à appeler poste | OK |  |
| API Gateway | API WebSocket du suivi en direct | OK |  |
| API Gateway | intégration WebSocket -> Lambda direct | OK |  |
| API Gateway | route WebSocket $connect | OK |  |
| API Gateway | route WebSocket $disconnect | OK |  |
| API Gateway | étape WebSocket « direct » | OK |  |
| Lambda | autoriser API Gateway à appeler direct | OK |  |
| Lambda | compteurs : adresse de l'API WebSocket | OK |  |
| CloudWatch | alarme : lettres illisibles en attente | OK |  |
| CloudWatch | tableau de bord de l'atelier | OK |  |
| Infra | durée de création | 80 s |  |

## 2. Lutins (workers d'activité Step Functions)

| Service | Étape | Résultat | Détail |
| --- | --- | --- | --- |
| Lutins | lutins démarrés | OK | 4 fils : 3 lecteurs, 1 traîneau |

## 3. Scénario de l'atelier

| Service | Étape | Résultat | Détail |
| --- | --- | --- | --- |
| API Gateway | POST /lettres (public) -> 201 | OK | code 201, id c1bb0b3c90 |
| Step Functions | lettre arrivée dans le traîneau | OK | en 7.7 s (dont 3 pauses de 2 s) |
| DynamoDB | historique complet et dans l'ordre | OK | recue > lue > fabrication > emballee > traineau |
| DynamoDB | rupture de stock : cadeau de remplacement | OK | Cartes Pokémon -> Cartes Pokémon; Vélo -> Vélo; Poupée KPop Demon Hunters -> Poupée (remplacement) |
| S3 | lettre archivée dans S3 | OK |  |
| Step Functions | réponse du Père Noël écrite | OK | source : modele |
| Bedrock | réponse générée par le modèle | non : modèle de lettre de secours | l'émulateur répond « No language model runs in this emulator » |
| Polly | réponse lue à voix haute (MP3 servi par l'API) | OK | 200 audio/mpeg, 269760 octets |
| DynamoDB | doublon détecté (écriture conditionnelle) | OK | code 200 |
| Step Functions | même nom d'exécution refusé | OK (refusé comme attendu) | (ExecutionAlreadyExists) |
| API Gateway | GET /lettres sans jeton -> 401 | OK | code 401 |
| API Gateway | GET /lettres avec jeton invalide -> 401 | OK | code 401 |
| API Gateway | GET /lettres avec jeton Cognito -> 200 | OK | code 200 |
| API Gateway | dessin relu à l'identique (réponse binaire) | OK | 287 octets |
| API Gateway | lettre sans ville -> 400 | OK | code 400 |
| Comprehend | langue détectée : anglais | OK | en, ton POSITIVE |
| Comprehend | ton : lettre triste, en anglais | MIXED | à comparer avec Comprehend sur AWS |
| Comprehend | ton : la même lettre triste, en français | NEUTRAL | à comparer avec Comprehend sur AWS |
| Comprehend | ton : lettre joyeuse, en anglais | POSITIVE | à comparer avec Comprehend sur AWS |
| Step Functions | lettre sans vœu : branche Choice | OK | statut sans_voeu |
| Comprehend | phrases clés (lettre 1) | KPop Demon Hunters,cartes Pokémon,année j'ai,Père Noël,voudrais,poupée |  |
| Location | itinéraire Rovaniemi -> Rennes calculé | OK | 3260 km par la route (vol d'oiseau : 2581 km) |
| Location | Rennes trouvée dans l'index de lieux | ÉCHEC | source : table locale |
| EventBridge | règle -> Lambda facteur | OK |  |
| EventBridge | règle -> file SQS du journal | OK | {"version":"0","id":"18f18b2a-a825-39e4-0000-000000000004","detail-type":"CadeauPret","sou |
| SES | e-mails envoyés aux parents | OK | SentLast24Hours = 4.0 |
| CloudWatch | métrique publiée par le flux DynamoDB | OK | Transitions(traineau) = 4.0 |
| Step Functions | historique : Map, Wait, activités | OK | 60 événements |
| SQS | lettre illisible rangée dans la DLQ | OK | après 24 s (2 réceptions, délai de visibilité 10 s) |
| DynamoDB | statut « illisible » | OK |  |
| Logs | journal du tri : lettre illisible | OK |  |
| CloudWatch | alarme « illisibles » | OK | les métriques AWS/SQS sont-elles produites par l'émulateur ? |
| SQS | relance de la DLQ (StartMessageMoveTask) | OK | code 202 {"tache": "eyJ0YXNrSWQiOiIzNjc4Nzg0ZC1hMTBkLTQ5ZjUtYWVkZi0xMmM2YTAzMDA2YzgiLCJzb3VyY2VBcm4iOiJhcm46Y |
| SQS | DLQ vidée par la relance | OK |  |
| SQS | la lettre, toujours illisible, revient en DLQ | OK |  |
| API Gateway | WebSocket : statuts poussés au navigateur | OK | recue > lue > fabrication > emballee > traineau |
| API Gateway | GET /coulisses -> 200 | OK | cloudwatch_5min, connexions_direct, ses_envoyes_24h, sfn_en_cours, sfn_reussies, sqs_boite, sqs_illisibles, sqs_journal |
| Coulisses | appels en échec | aucune | SFN ListExecutions, SES GetAccount, CloudWatch GetMetricData depuis Lambda |
| Lutins | lecteurs en pause : la lettre attend | OK | statut après 10 s : recue |
| Step Functions | lecteurs réveillés : la lettre repart | OK | statut traineau |
| DynamoDB | réserve réapprovisionnée | OK | vélos : 8 |

## 4. Charge : les 100 lettres de démonstration

| Service | Étape | Résultat | Détail |
| --- | --- | --- | --- |
| API | 100 lettres postées | OK | 100 postées, 4 doublons reconnus |
| Atelier | lettres arrivées dans le traîneau | OK | 90 sur 90 attendues |
| Atelier | illisibles et sans vœu | OK | illisibles 4, sans vœu 2 |
| Atelier | durée de traitement des 100 lettres | 22.8 s | envoi en 15.8 s ; pauses de 2 s × 3 par lettre |
| Atelier | ruptures de stock | 15 remplacements, 0 vœux sans cadeau |  |

## 5. Ressources de l'émulateur

| Service | Étape | Résultat | Détail |
| --- | --- | --- | --- |
| Émulateur | mémoire (RSS) | non mesurée | l'émulateur tourne dans un autre conteneur : docker stats |

## Synthèse

- Vérifications : 106
- Réussies : 105
- En échec : 1
- Non implémentées (501) : 0
- Durée totale : 229 s
