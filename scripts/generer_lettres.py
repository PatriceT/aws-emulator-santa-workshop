#!/usr/bin/env python3
"""Génère le jeu de 100 lettres de démonstration (data/lettres.json), reproductible (graine 2026).

Tendances retenues pour Noël 2026 (sources dans le README) : Pokémon (30 ans), cartes à
collectionner, licences sportives, poupées du film d'animation sorti sur Netflix à l'été 2025,
« kidultes ». Toutes les lettres et tous les prénoms sont fictifs.
"""
import json, random
from pathlib import Path

random.seed(2026)
ROOT = Path(__file__).resolve().parent.parent
villes = [v for v in json.load(open(ROOT / "data/villes.json", encoding="utf-8")) if v != "Rovaniemi"]
FRANCOPHONES = {"Paris", "Rennes", "Bruxelles", "Genève", "Montréal", "Québec", "Dakar", "Abidjan", "Casablanca",
                "Fort-de-France", "Nouméa", "Papeete", "La Réunion"}
POIDS_VILLES = [4 if v in FRANCOPHONES else 1 for v in villes]


def ville_au_hasard():
    return random.choices(villes, POIDS_VILLES)[0]


def a_ville(v):
    """« à Paris », mais « au Cap »."""
    return "au Cap" if v == "Le Cap" else f"à {v}"

PRENOMS = ["Gabriel","Léo","Raphaël","Louis","Jade","Louise","Emma","Ambre","Alice","Rose","Arthur","Jules",
           "Maël","Lina","Mila","Chloé","Adam","Sacha","Nina","Inès","Lucas","Hugo","Noah","Léna","Anna",
           "Mia","Zoé","Tom","Paul","Lou","Iris","Victor","Agathe","Nathan","Margaux","Éden","Manon","Côme"]

VOEUX = {  # formulation dans la lettre -> poids (tendances 2026)
  "des cartes Pokémon": 14, "le coffret Pokémon des 30 ans": 6, "un classeur pour ranger mes cartes": 5,
  "la poupée des KPop Demon Hunters": 7, "une poupée": 4, "le maillot de foot de mon équipe": 6,
  "un ballon de foot": 4, "une boîte de Lego": 7, "des petites voitures avec un garage": 5, "un vélo": 5,
  "une trottinette": 3, "une console": 4, "un jeu de société": 4, "un dinosaure qui rugit": 3, "un manga": 3,
  "une peluche toute douce": 4, "un robot à programmer": 3, "un kit de science avec de la chimie": 2,
  "un puzzle de 500 pièces": 2, "des figurines à collectionner": 4, "des feutres et des crayons de couleur": 3,
  "une conteuse d'histoires audio": 2,
}
OUVERTURES = ["Cher Père Noël,", "Bonjour Père Noël,", "Coucou Père Noël !", "Cher Papa Noël,"]
SAGE = ["Cette année, j'ai été très sage et j'ai bien travaillé à l'école.",
        "J'ai aidé papa et maman à mettre la table presque tous les soirs.",
        "J'ai été sage, enfin presque, mais j'ai fait de gros efforts.",
        "J'ai appris à nager tout seul, je suis très fier.",
        "J'ai rangé ma chambre (deux fois).",
        "Je suis content parce que j'ai une nouvelle maîtresse très gentille."]
TRISTE = ["Mon petit frère a cassé tous mes jouets et je suis très triste et en colère.",
          "Je suis triste, mon meilleur copain a déménagé et l'école est nulle sans lui.",
          "Cette année a été vraiment horrible, j'ai été malade tout l'hiver et je déteste l'école.",
          "Je suis fâché parce que personne ne m'écoute à la maison."]
FINS = ["Merci beaucoup, je laisserai des biscuits et une carotte pour les rennes.",
        "Bisous à toi et aux lutins !", "Je t'aime fort, Père Noël.", "Merci et joyeux Noël !"]

def tirage(n):
    pool = list(VOEUX); poids = [VOEUX[p] for p in pool]; out = []
    while len(out) < n:
        p = random.choices(pool, poids)[0]
        if p not in out: out.append(p)
    return out

def liste(vs):
    return vs[0] if len(vs) == 1 else ", ".join(vs[:-1]) + " et " + vs[-1]

def lettre(prenom, age, ville, ton="sage"):
    vs = tirage(random.choice([1, 2, 2, 3]))
    corps = random.choice(TRISTE if ton == "triste" else SAGE)
    texte = f"{random.choice(OUVERTURES)}\n\nJe m'appelle {prenom}, j'ai {age} ans et j'habite {a_ville(ville)}. {corps} " \
            f"Pour Noël, je voudrais {liste(vs)}.\n\n{random.choice(FINS)}\n{prenom}"
    return texte

lettres = []
def ajoute(prenom, age, ville, texte, cas):
    lettres.append({"prenom": prenom, "age": age, "ville": ville, "texte": texte, "cas": cas})

for i in range(70):                                      # lettres ordinaires
    p = random.choice(PRENOMS); a = random.randint(4, 11); v = ville_au_hasard()
    ajoute(p, a, v, lettre(p, a, v), "ordinaire")
for i in range(6):                                       # ton négatif
    p = random.choice(PRENOMS); a = random.randint(6, 11); v = ville_au_hasard()
    ajoute(p, a, v, lettre(p, a, v, "triste"), "ton négatif")
KIDULTES = [
  ("Julien", 38, "Je sais, j'ai 38 ans. Mais le coffret Pokémon des 30 ans, c'est mon enfance. Et un classeur pour ranger les cartes, tant qu'à faire."),
  ("Claire", 34, "Depuis que les enfants dorment, je fais des maquettes. Cette année je voudrais une boîte de Lego pour adultes, la série Icons."),
  ("Karim", 41, "Je voudrais une console pour jouer avec mon fils, officiellement. Et un jeu de société pour les soirs où il gagne."),
  ("Sophie", 29, "Je voudrais des figurines à collectionner et des cartes Pokémon. Mes collègues ne sont pas au courant."),
  ("Thomas", 45, "Je voudrais un robot à programmer. Pour mon neveu, bien sûr. Il me le prêtera."),
  ("Élodie", 32, "Je voudrais un puzzle de 1000 pièces et une peluche toute douce. Oui, à 32 ans."),
]
for p, a, t in KIDULTES:
    v = ville_au_hasard()
    ajoute(p, a, v, f"Cher Père Noël,\n\nJe m'appelle {p} et j'habite {a_ville(v)}. {t}\n\nMerci d'avance,\n{p}", "kidulte")
ETRANGER = [
  ("Oliver", 7, "Londres", "en", "Dear Santa,\n\nMy name is Oliver and I am 7. I have been very good this year. For Christmas I would like a bike and a teddy bear.\n\nThank you!\nOliver"),
  ("Emily", 9, "New York", "en", "Dear Santa,\n\nI am Emily, I live in New York. Could I please have Pokemon cards and a board game? I love you Santa.\n\nEmily"),
  ("Lucía", 8, "Madrid", "es", "Querido Papá Noel:\n\nMe llamo Lucía y tengo 8 años. Este año me he portado muy bien. Quiero una muñeca y una pelota.\n\nMuchas gracias,\nLucía"),
  ("Mateo", 6, "Mexico", "es", "Querido Santa Claus:\n\nSoy Mateo. Quiero una bicicleta roja, por favor.\n\nMateo"),
  ("Lena", 7, "Berlin", "de", "Lieber Weihnachtsmann,\n\nich heiße Lena und bin 7 Jahre alt. Ich wünsche mir eine Puppe und ein Buch.\n\nDeine Lena"),
  ("Pedro", 8, "Rio de Janeiro", "pt", "Querido Papai Noel,\n\nMeu nome é Pedro e tenho 8 anos. Fui muito bonzinho este ano. Eu queria uma bicicleta e uma bola.\n\nObrigado!\nPedro"),
  ("Giulia", 7, "Rome", "it", "Caro Babbo Natale,\n\nmi chiamo Giulia e ho 7 anni. Quest'anno sono stata molto brava. Vorrei una bambola e delle carte Pokémon.\n\nGrazie!\nGiulia"),
  ("Haruto", 9, "Tokyo", "ja", "サンタさんへ\n\nぼくの名前ははるとです。9さいです。ことしはいい子にしていました。クリスマスには自転車とポケモンカードがほしいです。\n\nはるとより"),
]
for p, a, v, l, t in ETRANGER:
    ajoute(p, a, v, t, f"langue {l}")
SANS = [("Rose", 6, "Je ne veux pas de jouet. Je voudrais juste qu'il neige le jour de Noël, comme dans les films."),
        ("Adam", 8, "Je voudrais que mon grand frère rentre à la maison pour Noël. C'est tout.")]
for p, a, t in SANS:
    v = ville_au_hasard()
    ajoute(p, a, v, f"Cher Père Noël,\n\nJe m'appelle {p}, j'ai {a} ans. {t}\n\n{p}", "sans vœu")
ILLISIBLES = ["♥♥♥ 🎄🎄🎄 ♥♥♥ !!!", "~~~ ;;; ~~~ ... ///", ")))))((((( 1234 5678 ????", "🦌🦌🦌🎁🎁🎁⭐⭐⭐"]
for t in ILLISIBLES:
    ajoute(random.choice(PRENOMS), random.randint(3, 4), ville_au_hasard(), t, "illisible")

random.shuffle(lettres)
originaux = random.sample([l for l in lettres if l["cas"] == "ordinaire"], 4)
for o in originaux:                                      # doublons : même lettre postée deux fois
    d = dict(o); d["cas"] = "doublon"
    i = next(k for k, l in enumerate(lettres) if l is o)
    lettres.insert(min(len(lettres), i + random.randint(3, 12)), d)
assert len(lettres) == 100, len(lettres)
for n, l in enumerate(lettres, 1):
    l["numero"] = n
(ROOT / "data/lettres.json").write_text(json.dumps(lettres, ensure_ascii=False, indent=1), encoding="utf-8")
from collections import Counter
print(len(lettres), Counter(l["cas"] for l in lettres))
