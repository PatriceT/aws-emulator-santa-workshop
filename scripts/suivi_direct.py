#!/usr/bin/env python3
"""Ouvre le suivi en direct (WebSocket) d'une lettre, la poste, et affiche les statuts reçus.

Usage : python3 scripts/suivi_direct.py --ws wss://127.0.0.1:<port>/direct --api https://127.0.0.1:<port> --lettre lettre.json
Dernière ligne : les statuts reçus dans l'ordre, séparés par « > ».
"""
import argparse, asyncio, json, os, ssl, time, urllib.request

import websockets


async def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--ws", required=True); ap.add_argument("--api", required=True)
    ap.add_argument("--lettre", required=True); ap.add_argument("--attendre", type=int, default=60)
    a = ap.parse_args()
    ctx = ssl.create_default_context(cafile=os.environ.get("AWS_CA_BUNDLE"))
    corps = json.load(open(a.lettre, encoding="utf-8"))
    corps["tournee"] = str(time.time())
    # L'identifiant est calculé par l'API : on écoute toutes les lettres et on garde la nôtre.
    async with websockets.connect(a.ws + "?atelier=1", ssl=ctx, proxy=None, open_timeout=10) as ws:
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), urllib.request.HTTPSHandler(context=ctx))
        req = urllib.request.Request(a.api + "/lettres", data=json.dumps(corps).encode(), headers={"content-type": "application/json"})
        lettre_id = json.loads(opener.open(req, timeout=20).read())["id"]
        vus, fin = [], time.time() + a.attendre
        while time.time() < fin and "traineau" not in vus:
            try:
                msg = json.loads(await asyncio.wait_for(ws.recv(), timeout=max(1, fin - time.time())))
            except asyncio.TimeoutError:
                break
            for ch in msg.get("changements", []):
                if ch.get("id") == lettre_id and ch.get("statut") not in vus:
                    vus.append(ch["statut"])
        print(f"lettre {lettre_id} : {len(vus)} messages")
        print(" > ".join(vus))

asyncio.run(main())
