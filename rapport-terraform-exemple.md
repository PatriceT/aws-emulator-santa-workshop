# Atelier du Père Noël : rapport Terraform sur AWS Emulator

- Date : 2026-12-15 21:50 UTC
- Émulateur : Version: 1.0.1244
- Terraform : v1.17.3

## A. Configuration telle quelle, provider AWS v6.75.0

| Ressource | Résultat | Détail |
| --- | --- | --- |
| aws_sfn_activity.traineau | OK | 0s |
| aws_iam_role.sfn | OK | 0s |
| aws_sfn_activity.lecteur | OK | 0s |
| aws_iam_role.lambda | OK | 0s |
| aws_sfn_activity.ecrivain | OK | 0s |
| aws_cognito_user_pool.lutins | OK | 0s |
| aws_cloudwatch_event_bus.atelier | OK | 0s |
| aws_cloudwatch_dashboard.atelier | OK | 0s |
| aws_cloudwatch_log_group.f["tri"] | OK | 1s |
| aws_cloudwatch_log_group.f["facteur"] | OK | 1s |
| aws_cloudwatch_log_group.f["poste"] | OK | 1s |
| aws_cloudwatch_log_group.f["compteurs"] | OK | 0s |
| aws_cloudwatch_log_group.f["direct"] | OK | 0s |
| aws_cloudwatch_log_group.f["fabrication"] | OK | 0s |
| aws_cognito_user.lutin | OK | 0s |
| aws_cognito_user_pool_client.front | OK | 0s |
| aws_cloudwatch_event_rule.cadeau_pret | OK | 0s |
| aws_dynamodb_table.reglages | OK | 6s |
| aws_dynamodb_table.lettres | OK | 6s |
| aws_dynamodb_table.stock | OK | 6s |
| aws_sfn_state_machine.atelier | OK | 0s |
| aws_dynamodb_table_item.stock["livre"] | OK | 0s |
| aws_dynamodb_table_item.stock["dinosaure"] | OK | 0s |
| aws_dynamodb_table_item.stock["voitures"] | OK | 0s |
| aws_dynamodb_table_item.stock["lego"] | OK | 0s |
| aws_dynamodb_table_item.stock["ballon-foot"] | OK | 0s |
| aws_dynamodb_table_item.stock["maillot-foot"] | OK | 0s |
| aws_dynamodb_table_item.stock["coffret-pokemon-30"] | OK | 0s |
| aws_dynamodb_table.connexions | OK | 6s |
| aws_dynamodb_table_item.stock["kit-science"] | OK | 1s |
| aws_dynamodb_table_item.stock["console"] | OK | 1s |
| aws_dynamodb_table_item.stock["puzzle"] | OK | 0s |
| aws_dynamodb_table_item.stock["jeu-societe"] | OK | 0s |
| aws_dynamodb_table_item.stock["dessin"] | OK | 0s |
| aws_dynamodb_table_item.stock["lego-adulte"] | OK | 0s |
| aws_dynamodb_table_item.stock["robot"] | OK | 0s |
| aws_dynamodb_table_item.stock["peluche"] | OK | 0s |
| aws_dynamodb_table_item.stock["cartes-pokemon"] | OK | 0s |
| aws_dynamodb_table_item.stock["figurines"] | OK | 0s |
| aws_dynamodb_table_item.stock["trottinette"] | OK | 0s |
| aws_dynamodb_table_item.stock["velo"] | OK | 0s |
| aws_dynamodb_table_item.stock["classeur-cartes"] | OK | 0s |
| aws_dynamodb_table_item.stock["poupee"] | OK | 0s |
| aws_dynamodb_table_item.stock["conteuse"] | OK | 0s |
| aws_dynamodb_table_item.stock["poupee-kpop"] | OK | 0s |
| aws_sqs_queue.journal | OK | 25s |
| aws_cloudwatch_event_target.journal | OK | 0s |
| aws_sqs_queue.illisibles | OK | 25s |
| aws_cloudwatch_metric_alarm.illisibles | OK | 0s |
| aws_sqs_queue_policy.journal | OK | 25s |
| aws_sqs_queue.boite | OK | 26s |
| aws_s3_bucket.lettres | ÉCHEC | listing tags for S3 (Simple Storage) Bucket (atelier-tf-lettres-000000000000): request send failed, Get "https://000000000000.127.0.0.1:9297/v20180820/tags/arn%3Aaws%3As3%3A%3A%3Aatelier-tf-lettres-000000000000": dial tcp: lookup 0000000000 |
| aws_location_route_calculator.traineau[0] | ÉCHEC | creating Location Service Route Calculator (atelier-tf-traineau): request send failed, Post "https://cp.routes.127.0.0.1:9297/routes/v0/calculators": dial tcp: lookup cp.routes.127.0.0.1 on 127.0.0.11:53: no such host |
| aws_location_place_index.villes[0] | ÉCHEC | creating place index: request send failed, Post "https://cp.places.127.0.0.1:9297/places/v0/indexes": dial tcp: lookup cp.places.127.0.0.1 on 127.0.0.11:53: no such host |

58 ressources créées, 3 erreurs, en 55 s.

## B. Contournements : provider AWS v5.100.0, Amazon Location créé avec la CLI

| Ressource | Résultat | Détail |
| --- | --- | --- |
| aws_cloudwatch_log_group.f["compteurs"] | OK | 0s |
| aws_cloudwatch_log_group.f["facteur"] | OK | 0s |
| aws_cloudwatch_dashboard.atelier | OK | 0s |
| aws_sfn_activity.ecrivain | OK | 0s |
| aws_cloudwatch_log_group.f["poste"] | OK | 0s |
| aws_cloudwatch_log_group.f["tri"] | OK | 0s |
| aws_cloudwatch_log_group.f["fabrication"] | OK | 0s |
| aws_cloudwatch_log_group.f["direct"] | OK | 0s |
| aws_sfn_activity.lecteur | OK | 0s |
| aws_iam_role.sfn | OK | 0s |
| aws_iam_role.lambda | OK | 0s |
| aws_sfn_activity.traineau | OK | 0s |
| aws_cloudwatch_event_bus.atelier | OK | 0s |
| aws_cognito_user_pool.lutins | OK | 0s |
| aws_cloudwatch_event_rule.cadeau_pret | OK | 0s |
| aws_cognito_user.lutin | OK | 0s |
| aws_cognito_user_pool_client.front | OK | 0s |
| aws_dynamodb_table.lettres | OK | 2s |
| aws_dynamodb_table.stock | OK | 2s |
| aws_dynamodb_table.connexions | OK | 2s |
| aws_dynamodb_table_item.stock["cartes-pokemon"] | OK | 0s |
| aws_dynamodb_table_item.stock["coffret-pokemon-30"] | OK | 0s |
| aws_dynamodb_table_item.stock["robot"] | OK | 0s |
| aws_dynamodb_table_item.stock["console"] | OK | 0s |
| aws_dynamodb_table_item.stock["peluche"] | OK | 0s |
| aws_dynamodb_table.reglages | OK | 2s |
| aws_sfn_state_machine.atelier | OK | 0s |
| aws_dynamodb_table_item.stock["livre"] | OK | 0s |
| aws_dynamodb_table_item.stock["lego"] | OK | 0s |
| aws_dynamodb_table_item.stock["voitures"] | OK | 0s |
| aws_dynamodb_table_item.stock["dinosaure"] | OK | 0s |
| aws_dynamodb_table_item.stock["velo"] | OK | 0s |
| aws_dynamodb_table_item.stock["poupee"] | OK | 0s |
| aws_dynamodb_table_item.stock["figurines"] | OK | 0s |
| aws_dynamodb_table_item.stock["poupee-kpop"] | OK | 0s |
| aws_dynamodb_table_item.stock["maillot-foot"] | OK | 0s |
| aws_dynamodb_table_item.stock["jeu-societe"] | OK | 0s |
| aws_dynamodb_table_item.stock["classeur-cartes"] | OK | 0s |
| aws_dynamodb_table_item.stock["conteuse"] | OK | 0s |
| aws_dynamodb_table_item.stock["kit-science"] | OK | 0s |
| aws_dynamodb_table_item.stock["lego-adulte"] | OK | 0s |
| aws_dynamodb_table_item.stock["puzzle"] | OK | 0s |
| aws_dynamodb_table_item.stock["ballon-foot"] | OK | 0s |
| aws_dynamodb_table_item.stock["trottinette"] | OK | 0s |
| aws_dynamodb_table_item.stock["dessin"] | OK | 0s |
| aws_sqs_queue.illisibles | OK | 25s |
| aws_sqs_queue.journal | OK | 25s |
| aws_cloudwatch_metric_alarm.illisibles | OK | 0s |
| aws_cloudwatch_event_target.journal | OK | 0s |
| aws_sqs_queue.boite | OK | 25s |
| aws_sqs_queue_policy.journal | OK | 25s |
| aws_iam_role_policy.lambda | OK | 0s |
| aws_lambda_function.f["tri"] | OK | 5s |
| aws_lambda_event_source_mapping.tri | OK | 3s |
| aws_lambda_function.f["compteurs"] | OK | 10s |
| aws_lambda_event_source_mapping.compteurs | OK | 3s |
| aws_lambda_function.f["fabrication"] | OK | 15s |
| aws_iam_role_policy.sfn | OK | 0s |
| aws_lambda_function.f["facteur"] | OK | 20s |
| aws_lambda_permission.events | OK | 0s |
| aws_cloudwatch_event_target.facteur | OK | 0s |
| aws_lambda_function.f["poste"] | OK | 26s |
| aws_lambda_permission.apigw | OK | 0s |
| aws_lambda_function.f["direct"] | OK | 31s |
| aws_lambda_permission.apigw_direct | OK | 0s |

89 ressources créées, 0 erreurs, en 84 s.

### Plan de contrôle

Plan vide : Terraform relit toutes les ressources créées sans voir de dérive.

### Une lettre de bout en bout

Lettre 3fadfa4e51 postée sur l'API créée par Terraform : arrivée dans le traîneau.

### Destroy

Destroy complet : 89 destroyed.

## C. Nouvel apply après le destroy (mêmes noms)

89 ressources créées, 0 erreurs.

### Une lettre de bout en bout, après le nouvel apply

Lettre non postée : statut final « ? » (réponse de l'API : {"erreur": "InvalidAccessKeyId", "detail": "An error occurred (InvalidAccessKeyId) when calling the PutObject operation: The AWS Access Key Id you provided does not exist in our records."}).

### Destroy final

Destroy complet : 89 destroyed.
