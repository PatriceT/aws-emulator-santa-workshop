#!/usr/bin/env python3
"""English demo letters (data/lettres-en.json), same structure and same mix as the French set:
ordinary letters, sad letters, "kidults", letters in other languages, letters without a toy wish,
unreadable letters and duplicates. Reproducible (seed 2026). All names and letters are fictional.
"""
import json, random
from pathlib import Path

random.seed(2026)
ROOT = Path(__file__).resolve().parent.parent
villes = [v for v in json.load(open(ROOT / "data/villes.json", encoding="utf-8")) if v != "Rovaniemi"]
EN = json.load(open(ROOT / "data/villes-en.json", encoding="utf-8"))   # nom affiché en anglais
ANGLOPHONES = {"Londres", "Dublin", "New York", "Vancouver", "Sydney", "Auckland", "Le Cap", "Nairobi", "Mumbai", "Singapour"}
POIDS = [4 if v in ANGLOPHONES else 1 for v in villes]


def city():
    return random.choices(villes, POIDS)[0]


def nom(v):
    return EN.get(v, v)

NAMES = ["Oliver","Amelia","George","Isla","Noah","Ava","Arthur","Mia","Leo","Ivy","Oscar","Freya","Harry","Lily",
         "Jack","Grace","Theo","Ella","Finn","Rosie","Alfie","Evie","Charlie","Sophia","Henry","Willow","Jacob",
         "Poppy","Max","Daisy","Archie","Ruby","Luca","Maya","Edward","Zara","Sam","Chloe"]
WISHES = {  # wording in the letter -> weight (2026 toy trends)
  "Pokémon cards": 14, "the Pokémon 30th anniversary box": 6, "a binder for my cards": 5,
  "the KPop Demon Hunters doll": 7, "a doll": 4, "my team's football shirt": 6, "a football": 4,
  "a Lego set": 7, "toy cars and a garage": 5, "a bike": 5, "a scooter": 3, "a games console": 4,
  "a board game": 4, "a dinosaur that roars": 3, "a comic book": 3, "a really soft plush": 4,
  "a coding robot": 3, "a science kit": 2, "a 500-piece jigsaw": 2, "collectible figures": 4,
  "felt pens and colouring pencils": 3, "an audio story player": 2,
}
OPENINGS = ["Dear Santa,", "Hello Santa,", "Hi Father Christmas!", "Dear Father Christmas,"]
GOOD = ["I have been very good this year and I worked hard at school.",
        "I helped Mum and Dad set the table almost every night.",
        "I have been good, well, nearly, but I tried really hard.",
        "I learned to swim on my own and I am very proud.",
        "I tidied my room (twice).",
        "I am happy because my new teacher is really kind."]
SAD = ["My little brother broke all my toys and I am very sad and angry.",
       "I am sad because my best friend moved away and school is boring without him.",
       "This year was really horrible, I was ill all winter and I hate school.",
       "I am cross because nobody listens to me at home."]
ENDINGS = ["Thank you so much, I will leave cookies and a carrot for the reindeer.",
           "Love to you and the elves!", "I love you, Santa.", "Thank you and Merry Christmas!"]

def pick(n):
    pool = list(WISHES); w = [WISHES[p] for p in pool]; out = []
    while len(out) < n:
        p = random.choices(pool, w)[0]
        if p not in out: out.append(p)
    return out

def join(ws):
    return ws[0] if len(ws) == 1 else ", ".join(ws[:-1]) + " and " + ws[-1]

def letter(name, age, city, tone="good"):
    ws = pick(random.choice([1, 2, 2, 3]))
    body = random.choice(SAD if tone == "sad" else GOOD)
    return f"{random.choice(OPENINGS)}\n\nMy name is {name}, I am {age} and I live in {nom(city)}. {body} " \
           f"For Christmas I would like {join(ws)}.\n\n{random.choice(ENDINGS)}\n{name}"

letters = []
def add(name, age, city, text, case):
    letters.append({"prenom": name, "age": age, "ville": city, "texte": text, "cas": case})

for _ in range(70):
    n = random.choice(NAMES); a = random.randint(4, 11); c = city()
    add(n, a, c, letter(n, a, c), "ordinaire")
for _ in range(6):
    n = random.choice(NAMES); a = random.randint(6, 11); c = city()
    add(n, a, c, letter(n, a, c, "sad"), "ton négatif")
KIDULTS = [
  ("James", 38, "I know, I am 38. But the Pokémon 30th anniversary box is my childhood. And a binder for the cards, while you are at it."),
  ("Claire", 34, "Once the kids are asleep, I build models. This year I would like Lego for adults, the Icons range."),
  ("Karim", 41, "I would like a games console to play with my son, officially. And a board game for the nights he wins."),
  ("Sophie", 29, "I would like collectible figures and Pokémon cards. My colleagues do not know."),
  ("Tom", 45, "I would like a coding robot. For my nephew, of course. He will lend it to me."),
  ("Emily", 32, "I would like a 1000-piece jigsaw and a really soft plush. Yes, at 32."),
]
for n, a, t in KIDULTS:
    c = city()
    add(n, a, c, f"Dear Santa,\n\nMy name is {n} and I live in {nom(c)}. {t}\n\nThanks in advance,\n{n}", "kidulte")
OTHER = [
  ("Léa", 7, "Montréal", "fr", "Cher Père Noël,\n\nJe m'appelle Léa et j'ai 7 ans. J'ai été très sage. Je voudrais un vélo et une peluche.\n\nMerci !\nLéa"),
  ("Moussa", 9, "Dakar", "fr", "Cher Père Noël,\n\nJe suis Moussa. Est-ce que je pourrais avoir des cartes Pokémon et un jeu de société ?\n\nMoussa"),
  ("Lucía", 8, "Madrid", "es", "Querido Papá Noel:\n\nMe llamo Lucía y tengo 8 años. Este año me he portado muy bien. Quiero una muñeca y una pelota.\n\nMuchas gracias,\nLucía"),
  ("Mateo", 6, "Mexico", "es", "Querido Santa Claus:\n\nSoy Mateo. Quiero una bicicleta roja, por favor.\n\nMateo"),
  ("Lena", 7, "Berlin", "de", "Lieber Weihnachtsmann,\n\nich heiße Lena und bin 7 Jahre alt. Ich wünsche mir eine Puppe und ein Buch.\n\nDeine Lena"),
  ("Pedro", 8, "Rio de Janeiro", "pt", "Querido Papai Noel,\n\nMeu nome é Pedro e tenho 8 anos. Fui muito bonzinho este ano. Eu queria uma bicicleta e uma bola.\n\nObrigado!\nPedro"),
  ("Giulia", 7, "Rome", "it", "Caro Babbo Natale,\n\nmi chiamo Giulia e ho 7 anni. Quest'anno sono stata molto brava. Vorrei una bambola e delle carte Pokémon.\n\nGrazie!\nGiulia"),
  ("Haruto", 9, "Tokyo", "ja", "サンタさんへ\n\nぼくの名前ははるとです。9さいです。ことしはいい子にしていました。クリスマスには自転車とポケモンカードがほしいです。\n\nはるとより"),
]
for n, a, c, l, t in OTHER:
    add(n, a, c, t, f"langue {l}")
NONE = [("Rosie", 6, "I don't want a toy. I just wish it would snow on Christmas Day, like in the films."),
        ("Adam", 8, "I would like my big brother to come home for Christmas. That's all.")]
for n, a, t in NONE:
    c = city()
    add(n, a, c, f"Dear Santa,\n\nMy name is {n}, I am {a}. {t}\n\n{n}", "sans vœu")
for t in ["♥♥♥ 🎄🎄🎄 ♥♥♥ !!!", "~~~ ;;; ~~~ ... ///", ")))))((((( 1234 5678 ????", "🦌🦌🦌🎁🎁🎁⭐⭐⭐"]:
    add(random.choice(NAMES), random.randint(3, 4), city(), t, "illisible")

random.shuffle(letters)
for o in random.sample([l for l in letters if l["cas"] == "ordinaire"], 4):
    d = dict(o); d["cas"] = "doublon"
    i = next(k for k, l in enumerate(letters) if l is o)
    letters.insert(min(len(letters), i + random.randint(3, 12)), d)
assert len(letters) == 100, len(letters)
for k, l in enumerate(letters, 1):
    l["numero"] = k
(ROOT / "data/lettres-en.json").write_text(json.dumps(letters, ensure_ascii=False, indent=1), encoding="utf-8")
print(len(letters))
