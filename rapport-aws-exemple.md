# Atelier du Père Noël sur un vrai compte AWS

- Date : 2026-12-15 21:58 UTC
- Région : eu-central-1 (compte de bac à sable, identifiant non publié)
- Outils : Terraform 1.16.1, aws-cli/2.40.3, boto3 1.45.1
- Modèle Bedrock : eu.anthropic.claude-haiku-4-5-20251001-v1:0

## Vérifications préalables

- Bedrock : OK (Ho ho ho)
- SES : production / quota 24 h = False	200.0

## Déploiement Terraform

- `terraform apply` : code 0, 93 ressources en 130 s
- `terraform plan` juste après : aucun changement

## Les 100 lettres

- Postées : 100 en 27.5 s, codes HTTP {'201': 96, '200': 4}, doublons reconnus 4
- Traitées : {'traineau': 90, 'illisible': 4, 'sans_voeu': 2} en 85.0 s (attendu {'traineau': 90, 'illisible': 4, 'sans_voeu': 2})
- Cadeaux : 178, remplacements 15, sans cadeau 0
- Langues (Comprehend) : {'fr': 84, 'en': 2, 'pt': 1, 'es': 2, 'de': 1, 'ja': 1, 'it': 1}
- Ton (Comprehend) : {'POSITIVE': 81, 'NEUTRAL': 8, 'NEGATIVE': 3}
- Tournée : source {'index de lieux': 90}, mode {'route': 50, 'vol (ValidationException)': 40}
- Distances : de 2224 à 16173 km
- Réponses : source {'bedrock': 90}, voix {'Remi': 82, 'Brian': 2, 'Thiago': 1, 'Sergio': 2, 'Daniel': 1, 'Takumi': 1, 'Adriano': 1}
- Audio Polly : 90 MP3, 124892 à 210284 octets
- E-mails : prévenus {'False': 90}, erreurs {'MessageRejected': 90}
- Lettres sans aucun cadeau fabriqué et répondues par Bedrock : 0

Exemple de réponse Bedrock (lettre de Arthur, Bruxelles) :

> Cher Arthur,
> 
> Quel plaisir de recevoir ta lettre ! J'ai remarqué que tu as rangé ta chambre deux fois – bravo ! Les rennes et moi, nous sommes très impressionnés.
> 
> J'ai une bonne nouvelle : mon atelier a préparé un magnifique kit de dessin pour toi ! Tes feutres et crayons de couleur seront dans mon traîneau quand je volerai jusqu'à Bruxelles.
> 
> Merci pour les biscuits et la carotte – les rennes adoreront ! À bientôt, Arthur.
> 
> Le Père Noël 🎅

## Journal des lutins

- Exceptions : 0 (détail dans .aws-travail/lutins.log)

Infrastructure toujours en place. Pour la supprimer : `AWS_PROFILE=atelier-noel ./scripts/test-aws.sh detruire`
