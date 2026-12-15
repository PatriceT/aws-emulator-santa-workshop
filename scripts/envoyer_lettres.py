#!/usr/bin/env python3
"""Poste les 100 lettres de data/lettres.json sur l'API de l'atelier et mesure le traitement.

Usage : python3 scripts/envoyer_lettres.py --api https://127.0.0.1:<port> [--pause 0.1] [--attendre 300] [--resume charge.json]
Le certificat de l'émulateur est lu dans AWS_CA_BUNDLE (scripts/env.sh).
"""
import argparse
import json
import os
import ssl
import time
import urllib.request
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FINAUX = {"traineau", "illisible", "sans_voeu"}
ctx = ssl.create_default_context(cafile=os.environ.get("AWS_CA_BUNDLE"))
opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), urllib.request.HTTPSHandler(context=ctx))


def appel(url, corps=None):
    req = urllib.request.Request(url, data=json.dumps(corps).encode() if corps else None,
                                 headers={"content-type": "application/json"}, method="POST" if corps else "GET")
    try:
        with opener.open(req, timeout=30) as r:
            return r.status, json.loads(r.read() or b"{}")
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b"{}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--api", default=os.environ.get("ATELIER_API_URL"))
    ap.add_argument("--pause", type=float, default=0.1, help="secondes entre deux lettres")
    ap.add_argument("--attendre", type=int, default=300, help="attente maximale du traitement (s)")
    ap.add_argument("--resume", help="fichier JSON de résultats")
    ap.add_argument("--tournee", default="", help="étiquette d'envoi : renvoyer le même jeu sans qu'il soit pris pour des doublons")
    a = ap.parse_args()
    lettres = json.load(open(ROOT / "data/lettres.json", encoding="utf-8"))

    t0 = time.time()
    ids, doublons, codes = {}, 0, Counter()
    for l in lettres:
        code, r = appel(f"{a.api}/lettres", {**{k: l[k] for k in ("prenom", "age", "ville", "texte")}, "tournee": a.tournee})
        codes[code] += 1
        if r.get("deja_recue"):
            doublons += 1
        elif r.get("id"):
            ids[r["id"]] = l["cas"]
        time.sleep(a.pause)
    envoi = time.time() - t0
    print(f"{len(lettres)} lettres postées en {envoi:.1f} s, codes {dict(codes)}, {doublons} doublons reconnus", flush=True)

    attendu = Counter("illisible" if c == "illisible" else "sans_voeu" if c == "sans vœu" else "traineau" for c in ids.values())
    statuts = {}
    while time.time() - t0 < a.attendre:
        statuts = {i: appel(f"{a.api}/suivi/{i}")[1] for i in ids}
        n = sum(s.get("statut") in FINAUX for s in statuts.values())
        print(f"  {time.time() - t0:5.0f} s : {n}/{len(ids)} terminées {dict(Counter(s.get('statut') for s in statuts.values()))}", flush=True)
        if n == len(ids):
            break
        time.sleep(3)
    duree = time.time() - t0
    final = Counter(s.get("statut") for s in statuts.values())
    cadeaux = [c for s in statuts.values() for c in (s.get("cadeaux") or [])]
    res = {"postees": len(lettres), "codes": dict(codes), "doublons": doublons, "uniques": len(ids),
           "attendu": dict(attendu), "final": dict(final), "envoi_s": round(envoi, 1), "duree_s": round(duree, 1),
           "cadeaux": len(cadeaux), "remplacements": sum(c["substitution"] for c in cadeaux),
           "sans_cadeau": sum(c["fabrique"] is None for c in cadeaux),
           "ids": list(ids), "ids_traineau": [i for i, s in statuts.items() if s.get("statut") == "traineau"]}
    print(json.dumps({k: v for k, v in res.items() if not k.startswith("ids")}, ensure_ascii=False))
    if a.resume:
        Path(a.resume).write_text(json.dumps(res, ensure_ascii=False))


if __name__ == "__main__":
    main()
