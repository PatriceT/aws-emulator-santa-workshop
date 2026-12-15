# La même infrastructure que scripts/test-emulateur.sh, décrite en Terraform.
# Aucun réglage propre à l'émulateur ici : c'est l'environnement (scripts/env.sh)
# qui fait pointer le provider sur AWS Emulator via AWS_ENDPOINT_URL.

terraform {
  required_version = ">= 1.6"
  required_providers {
    # Face à AWS Emulator 1.0.1241, le provider 6.x échoue sur le bucket S3 : il lit les tags
    # par l'API S3 Control, dont le SDK Go préfixe le nom d'hôte par l'ID du compte
    # (000000000000.127.0.0.1). scripts/test-terraform.sh essaie la 6.x, puis la 5.x.
    aws     = { source = "hashicorp/aws", version = "~> 6.0" }
    archive = { source = "hashicorp/archive", version = "~> 2.7" }
  }
}

provider "aws" {
  region                  = var.region
  s3_use_path_style       = true
  skip_metadata_api_check = true
  max_retries             = var.max_retries
}

variable "region" {
  description = "Région AWS. Sur un vrai compte, il faut Comprehend, Amazon Location, Polly et Bedrock : eu-central-1 les a tous."
  type        = string
  default     = "eu-central-1"
}

variable "email_reel" {
  description = "Sur un vrai compte : adresse vérifiée dans SES (expéditeur et destinataire, bac à sable SES). Vide = adresses fictives, l'envoi échoue et le facteur le note."
  type        = string
  default     = ""
}

variable "modele_bedrock" {
  description = "Profil d'inférence Bedrock pour la réponse du Père Noël (Claude Haiku 4.5 n'est pas invocable par son seul ID de modèle)."
  type        = string
  default     = "eu.anthropic.claude-haiku-4-5-20251001-v1:0"
}

variable "max_retries" {
  description = "Tentatives du SDK. Face à l'émulateur, 2 suffit et évite d'attendre de longues minutes sur une erreur réseau."
  type        = number
  default     = 25
}

variable "creer_location" {
  description = "Créer les ressources Amazon Location. Le SDK Go préfixe leur nom d'hôte (cp.routes., cp.places.) : face à l'émulateur, on les crée avec la CLI et on passe false."
  type        = bool
  default     = true
}

variable "prefixe" {
  description = "Préfixe des ressources (distinct de celui du script CLI pour cohabiter dans le même émulateur)."
  type        = string
  default     = "atelier-tf"
}

variable "rythme_secondes" {
  description = "Pause entre deux étapes de l'atelier, pour voir les lettres avancer."
  type        = number
  default     = 2
}

variable "mot_de_passe_lutin" {
  type      = string
  default   = "Lutin-Noel-2026!"
  sensitive = true
}

data "aws_caller_identity" "moi" {}

locals {
  p         = var.prefixe
  compte    = data.aws_caller_identity.moi.account_id
  catalogue = jsondecode(file("${path.module}/../data/catalogue.json"))
  fonctions = {
    poste       = { handler = "poste.handler", timeout = 30 }
    tri         = { handler = "tri.handler", timeout = 10 } # <= délai de visibilité de la file
    fabrication = { handler = "fabrication.handler", timeout = 30 }
    facteur     = { handler = "facteur.handler", timeout = 30 }
    compteurs   = { handler = "compteurs.handler", timeout = 30 }
    direct      = { handler = "direct.handler", timeout = 10 }
  }
  routes_publiques = ["POST /lettres", "GET /suivi/{id}", "GET /reponse/{id}/audio"]
  routes_lutins    = ["GET /lettres", "GET /lettres/{id}/dessin", "GET /stats", "GET /coulisses", "POST /illisibles/relancer", "POST /reserve/reappro", "POST /lutins/pause"]
  tables           = [aws_dynamodb_table.lettres.arn, aws_dynamodb_table.stock.arn, aws_dynamodb_table.reglages.arn, aws_dynamodb_table.connexions.arn]
}

# ---------------------------------------------------------------- IAM
resource "aws_iam_role" "lambda" {
  name = "${local.p}-lambda"
  assume_role_policy = jsonencode({
    Version   = "2012-10-17"
    Statement = [{ Effect = "Allow", Principal = { Service = "lambda.amazonaws.com" }, Action = "sts:AssumeRole" }]
  })
}

resource "aws_iam_role_policy" "lambda" {
  name = local.p
  role = aws_iam_role.lambda.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      { Effect = "Allow", Action = ["dynamodb:GetItem", "dynamodb:PutItem", "dynamodb:UpdateItem", "dynamodb:DeleteItem", "dynamodb:Scan"], Resource = local.tables },
      { Effect = "Allow", Action = ["dynamodb:DescribeStream", "dynamodb:GetRecords", "dynamodb:GetShardIterator", "dynamodb:ListStreams"], Resource = [aws_dynamodb_table.lettres.stream_arn] },
      { Effect = "Allow", Action = ["s3:GetObject", "s3:PutObject"], Resource = ["${aws_s3_bucket.lettres.arn}/*"] },
      { Effect = "Allow", Action = ["sqs:SendMessage", "sqs:ReceiveMessage", "sqs:DeleteMessage", "sqs:GetQueueAttributes", "sqs:StartMessageMoveTask"], Resource = [aws_sqs_queue.boite.arn, aws_sqs_queue.illisibles.arn, aws_sqs_queue.journal.arn] },
      { Effect = "Allow", Action = ["states:StartExecution", "states:ListExecutions"], Resource = [aws_sfn_state_machine.atelier.arn] },
      { Effect = "Allow", Action = ["ses:SendEmail", "ses:GetAccount"], Resource = "*" },
      { Effect = "Allow", Action = ["cloudwatch:PutMetricData", "cloudwatch:GetMetricData"], Resource = "*" },
      { Effect = "Allow", Action = ["execute-api:ManageConnections"], Resource = ["${aws_apigatewayv2_api.direct.execution_arn}/direct/POST/@connections/*"] },
      { Effect = "Allow", Action = ["logs:CreateLogStream", "logs:PutLogEvents"], Resource = "*" },
    ]
  })
}

resource "aws_iam_role" "sfn" {
  name = "${local.p}-sfn"
  assume_role_policy = jsonencode({
    Version   = "2012-10-17"
    Statement = [{ Effect = "Allow", Principal = { Service = "states.amazonaws.com" }, Action = "sts:AssumeRole" }]
  })
}

resource "aws_iam_role_policy" "sfn" {
  name = local.p
  role = aws_iam_role.sfn.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      { Effect = "Allow", Action = ["lambda:InvokeFunction"], Resource = [aws_lambda_function.f["fabrication"].arn] },
      { Effect = "Allow", Action = ["dynamodb:UpdateItem"], Resource = [aws_dynamodb_table.lettres.arn] },
      { Effect = "Allow", Action = ["events:PutEvents"], Resource = [aws_cloudwatch_event_bus.atelier.arn] },
    ]
  })
}

# ---------------------------------------------------------------- stockage
resource "aws_s3_bucket" "lettres" {
  bucket        = "${local.p}-lettres-${local.compte}"
  force_destroy = true
}

resource "aws_s3_bucket_public_access_block" "lettres" {
  bucket                  = aws_s3_bucket.lettres.id
  block_public_acls       = true
  ignore_public_acls      = true
  block_public_policy     = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_versioning" "lettres" {
  bucket = aws_s3_bucket.lettres.id
  versioning_configuration { status = "Enabled" }
}

resource "aws_dynamodb_table" "lettres" {
  name             = "${local.p}-lettres"
  billing_mode     = "PAY_PER_REQUEST"
  hash_key         = "id"
  stream_enabled   = true
  stream_view_type = "NEW_AND_OLD_IMAGES"
  attribute {
    name = "id"
    type = "S"
  }
}

resource "aws_dynamodb_table" "stock" {
  name         = "${local.p}-stock"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "id"
  attribute {
    name = "id"
    type = "S"
  }
}

resource "aws_dynamodb_table" "reglages" {
  name         = "${local.p}-reglages"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "id"
  attribute {
    name = "id"
    type = "S"
  }
}

resource "aws_dynamodb_table" "connexions" {
  name         = "${local.p}-connexions"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "id"
  attribute {
    name = "id"
    type = "S"
  }
}

resource "aws_dynamodb_table_item" "stock" {
  for_each   = { for c in local.catalogue : c.id => c }
  table_name = aws_dynamodb_table.stock.name
  hash_key   = "id"
  item = jsonencode({
    id      = { S = each.key }, nom = { S = each.value.nom }, quantite = { N = tostring(each.value.stock) },
    initial = { N = tostring(each.value.stock) }, fabriques = { N = "0" }
  })
  lifecycle { ignore_changes = [item] } # le stock bouge avec l'activité de l'atelier
}

# ---------------------------------------------------------------- files SQS
resource "aws_sqs_queue" "illisibles" {
  name                      = "${local.p}-lettres-illisibles"
  message_retention_seconds = 1209600
}

resource "aws_sqs_queue" "boite" {
  name                       = "${local.p}-boite-aux-lettres"
  visibility_timeout_seconds = 10
  receive_wait_time_seconds  = 1
  redrive_policy             = jsonencode({ deadLetterTargetArn = aws_sqs_queue.illisibles.arn, maxReceiveCount = 2 })
}

resource "aws_sqs_queue" "journal" {
  name = "${local.p}-journal-traineau"
}

resource "aws_sqs_queue_policy" "journal" {
  queue_url = aws_sqs_queue.journal.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect   = "Allow", Principal = { Service = "events.amazonaws.com" }, Action = "sqs:SendMessage",
      Resource = aws_sqs_queue.journal.arn, Condition = { ArnEquals = { "aws:SourceArn" = aws_cloudwatch_event_rule.cadeau_pret.arn } }
    }]
  })
}

# ---------------------------------------------------------------- Cognito, SES, Location
resource "aws_cognito_user_pool" "lutins" {
  name = "${local.p}-lutins"
}

resource "aws_cognito_user_pool_client" "front" {
  name                = "front"
  user_pool_id        = aws_cognito_user_pool.lutins.id
  explicit_auth_flows = ["ALLOW_USER_PASSWORD_AUTH", "ALLOW_REFRESH_TOKEN_AUTH"]
}

resource "aws_cognito_user" "lutin" {
  user_pool_id   = aws_cognito_user_pool.lutins.id
  username       = "lutin@example.com"
  password       = var.mot_de_passe_lutin
  message_action = "SUPPRESS"
}

# Adresses propres au préfixe : elles ne se heurtent pas à celles du script CLI.
resource "aws_sesv2_email_identity" "pere_noel" {
  email_identity = var.email_reel != "" ? var.email_reel : "pere-noel@${local.p}.example.com"
}

resource "aws_sesv2_email_identity" "parents" {
  count          = var.email_reel != "" ? 0 : 1
  email_identity = "parents@${local.p}.example.com"
}

resource "aws_location_route_calculator" "traineau" {
  count           = var.creer_location ? 1 : 0
  calculator_name = "${local.p}-traineau"
  data_source     = "Here"
}

resource "aws_location_place_index" "villes" {
  count       = var.creer_location ? 1 : 0
  index_name  = "${local.p}-villes"
  data_source = "Here"
}

# ---------------------------------------------------------------- Lambda
data "archive_file" "lambdas" {
  type        = "zip"
  output_path = "${path.module}/.build/lambdas.zip"
  dynamic "source" {
    for_each = fileset("${path.module}/../lambdas", "*.py")
    content {
      content  = file("${path.module}/../lambdas/${source.value}")
      filename = source.value
    }
  }
  source {
    content  = file("${path.module}/../data/catalogue.json")
    filename = "catalogue.json"
  }
  source {
    content  = file("${path.module}/../data/villes.json")
    filename = "villes.json"
  }
}

resource "aws_cloudwatch_log_group" "f" {
  for_each          = local.fonctions
  name              = "/aws/lambda/${local.p}-${each.key}"
  retention_in_days = 7
}

resource "aws_lambda_function" "f" {
  for_each         = local.fonctions
  function_name    = "${local.p}-${each.key}"
  role             = aws_iam_role.lambda.arn
  runtime          = "python3.13"
  handler          = each.value.handler
  timeout          = each.value.timeout
  memory_size      = 256
  filename         = data.archive_file.lambdas.output_path
  source_code_hash = data.archive_file.lambdas.output_base64sha256
  environment {
    variables = {
      TABLE_LETTRES     = aws_dynamodb_table.lettres.name
      TABLE_STOCK       = aws_dynamodb_table.stock.name
      TABLE_REGLAGES    = aws_dynamodb_table.reglages.name
      TABLE_CONNEXIONS  = aws_dynamodb_table.connexions.name
      JOURNAL_URL       = aws_sqs_queue.journal.url
      DIRECT_ENDPOINT   = replace("${aws_apigatewayv2_api.direct.api_endpoint}/direct", "wss://", "https://")
      BUCKET            = aws_s3_bucket.lettres.bucket
      QUEUE_URL         = aws_sqs_queue.boite.url
      DLQ_URL           = aws_sqs_queue.illisibles.url
      STATE_MACHINE_ARN = "arn:aws:states:${var.region}:${local.compte}:stateMachine:${local.p}-atelier"
      RYTHME_SECONDES   = tostring(var.rythme_secondes)
      EXPEDITEUR        = aws_sesv2_email_identity.pere_noel.email_identity
      PARENTS           = var.email_reel != "" ? var.email_reel : aws_sesv2_email_identity.parents[0].email_identity
    }
  }
  depends_on = [aws_cloudwatch_log_group.f]
}

resource "aws_lambda_event_source_mapping" "tri" {
  function_name                      = aws_lambda_function.f["tri"].arn
  event_source_arn                   = aws_sqs_queue.boite.arn
  batch_size                         = 5
  maximum_batching_window_in_seconds = 1
  function_response_types            = ["ReportBatchItemFailures"]
  depends_on                         = [aws_iam_role_policy.lambda]
}

resource "aws_lambda_event_source_mapping" "compteurs" {
  function_name                      = aws_lambda_function.f["compteurs"].arn
  event_source_arn                   = aws_dynamodb_table.lettres.stream_arn
  starting_position                  = "LATEST"
  batch_size                         = 25
  maximum_batching_window_in_seconds = 1
  depends_on                         = [aws_iam_role_policy.lambda]
}

# ---------------------------------------------------------------- Step Functions
resource "aws_sfn_activity" "lecteur" {
  name = "${local.p}-lutin-lecteur"
}

resource "aws_sfn_activity" "traineau" {
  name = "${local.p}-lutin-traineau"
}

resource "aws_sfn_activity" "ecrivain" {
  name = "${local.p}-lutin-ecrivain"
}

resource "aws_sfn_state_machine" "atelier" {
  name     = "${local.p}-atelier"
  role_arn = aws_iam_role.sfn.arn
  definition = templatefile("${path.module}/../scripts/machine-etats.json", {
    ACT_LECTEUR    = aws_sfn_activity.lecteur.id
    ACT_TRAINEAU   = aws_sfn_activity.traineau.id
    ACT_ECRIVAIN   = aws_sfn_activity.ecrivain.id
    FN_FABRICATION = "${local.p}-fabrication"
    TABLE_LETTRES  = aws_dynamodb_table.lettres.name
    BUS            = aws_cloudwatch_event_bus.atelier.name
  })
}

# ---------------------------------------------------------------- EventBridge
resource "aws_cloudwatch_event_bus" "atelier" {
  name = local.p
}

resource "aws_cloudwatch_event_rule" "cadeau_pret" {
  name           = "${local.p}-cadeau-pret"
  event_bus_name = aws_cloudwatch_event_bus.atelier.name
  event_pattern  = jsonencode({ source = ["atelier.pere-noel"], "detail-type" = ["CadeauPret"] })
}

resource "aws_cloudwatch_event_target" "facteur" {
  rule           = aws_cloudwatch_event_rule.cadeau_pret.name
  event_bus_name = aws_cloudwatch_event_bus.atelier.name
  target_id      = "facteur"
  arn            = aws_lambda_function.f["facteur"].arn
}

resource "aws_cloudwatch_event_target" "journal" {
  rule           = aws_cloudwatch_event_rule.cadeau_pret.name
  event_bus_name = aws_cloudwatch_event_bus.atelier.name
  target_id      = "journal"
  arn            = aws_sqs_queue.journal.arn
}

resource "aws_lambda_permission" "events" {
  statement_id  = "events"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.f["facteur"].function_name
  principal     = "events.amazonaws.com"
  source_arn    = aws_cloudwatch_event_rule.cadeau_pret.arn
}

# ---------------------------------------------------------------- API Gateway
resource "aws_apigatewayv2_api" "atelier" {
  name          = "${local.p}-api"
  protocol_type = "HTTP"
}

resource "aws_apigatewayv2_integration" "poste" {
  api_id                 = aws_apigatewayv2_api.atelier.id
  integration_type       = "AWS_PROXY"
  integration_uri        = aws_lambda_function.f["poste"].arn
  payload_format_version = "2.0"
}

resource "aws_apigatewayv2_authorizer" "cognito" {
  api_id           = aws_apigatewayv2_api.atelier.id
  name             = "cognito"
  authorizer_type  = "JWT"
  identity_sources = ["$request.header.Authorization"]
  jwt_configuration {
    audience = [aws_cognito_user_pool_client.front.id]
    issuer   = "https://${aws_cognito_user_pool.lutins.endpoint}"
  }
}

resource "aws_apigatewayv2_route" "publiques" {
  for_each  = toset(local.routes_publiques)
  api_id    = aws_apigatewayv2_api.atelier.id
  route_key = each.value
  target    = "integrations/${aws_apigatewayv2_integration.poste.id}"
}

resource "aws_apigatewayv2_route" "lutins" {
  for_each           = toset(local.routes_lutins)
  api_id             = aws_apigatewayv2_api.atelier.id
  route_key          = each.value
  target             = "integrations/${aws_apigatewayv2_integration.poste.id}"
  authorization_type = "JWT"
  authorizer_id      = aws_apigatewayv2_authorizer.cognito.id
}

resource "aws_apigatewayv2_stage" "defaut" {
  api_id      = aws_apigatewayv2_api.atelier.id
  name        = "$default"
  auto_deploy = true
}

resource "aws_lambda_permission" "apigw" {
  statement_id  = "apigw"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.f["poste"].function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.atelier.execution_arn}/*/*"
}

# ---------------------------------------------------------------- API Gateway WebSocket (suivi en direct)
resource "aws_apigatewayv2_api" "direct" {
  name                       = "${local.p}-direct"
  protocol_type              = "WEBSOCKET"
  route_selection_expression = "$request.body.action"
}

resource "aws_apigatewayv2_integration" "direct" {
  api_id           = aws_apigatewayv2_api.direct.id
  integration_type = "AWS_PROXY"
  integration_uri  = aws_lambda_function.f["direct"].arn
}

resource "aws_apigatewayv2_route" "direct" {
  for_each  = toset(["$connect", "$disconnect"])
  api_id    = aws_apigatewayv2_api.direct.id
  route_key = each.value
  target    = "integrations/${aws_apigatewayv2_integration.direct.id}"
}

resource "aws_apigatewayv2_stage" "direct" {
  api_id      = aws_apigatewayv2_api.direct.id
  name        = "direct"
  auto_deploy = true
}

resource "aws_lambda_permission" "apigw_direct" {
  statement_id  = "apigw-ws"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.f["direct"].function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.direct.execution_arn}/*"
}

# ---------------------------------------------------------------- CloudWatch
resource "aws_cloudwatch_metric_alarm" "illisibles" {
  alarm_name          = "${local.p}-illisibles"
  namespace           = "AWS/SQS"
  metric_name         = "ApproximateNumberOfMessagesVisible"
  dimensions          = { QueueName = aws_sqs_queue.illisibles.name }
  statistic           = "Maximum"
  period              = 60
  evaluation_periods  = 1
  threshold           = 1
  comparison_operator = "GreaterThanOrEqualToThreshold"
}

resource "aws_cloudwatch_dashboard" "atelier" {
  dashboard_name = local.p
  dashboard_body = jsonencode({
    widgets = [{
      type = "metric", x = 0, y = 0, width = 12, height = 6
      properties = {
        title   = "Lettres par étape", region = var.region, stat = "Sum", period = 60
        metrics = [for s in ["recue", "lue", "fabrication", "emballee", "traineau", "illisible"] : ["AtelierPereNoel", "Transitions", "Statut", s]]
      }
    }]
  })
}

# ---------------------------------------------------------------- sorties
output "api_url" {
  value = aws_apigatewayv2_api.atelier.api_endpoint
}

output "cognito_client_id" {
  value = aws_cognito_user_pool_client.front.id
}

output "config" {
  description = "Contenu pour .atelier.env (front et lutins)"
  value       = <<-EOT
    ATELIER_API_URL=${aws_apigatewayv2_api.atelier.api_endpoint}
    ATELIER_DIRECT_URL=${aws_apigatewayv2_api.direct.api_endpoint}/direct
    COGNITO_CLIENT_ID=${aws_cognito_user_pool_client.front.id}
    COGNITO_POOL_ID=${aws_cognito_user_pool.lutins.id}
    TABLE_LETTRES=${aws_dynamodb_table.lettres.name}
    TABLE_REGLAGES=${aws_dynamodb_table.reglages.name}
    BUCKET=${aws_s3_bucket.lettres.bucket}
    ROUTE_CALCULATOR=${local.p}-traineau
    PLACE_INDEX=${local.p}-villes
    PREFIXE=${local.p}
    REGION=${var.region}
    COGNITO_URL=https://cognito-idp.${var.region}.amazonaws.com
    MODELE_BEDROCK=${var.modele_bedrock}
  EOT
}
