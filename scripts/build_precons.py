"""Turn MTGJSON's AllDeckFiles into small per-deck files the site can load.
Usage: python3 scripts/build_precons.py <folder of MTGJSON deck .json files> <output folder>"""
import json, os, re, sys

src, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
SKIP = {"Secret Lair Drop", "Box Set", "Archidekt Precon"}  # not boxed decks people buy, or not decklists

def slug(s):
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")[:80]

def cards(entries, board):
    rows = []
    for c in entries or []:
        sid = (c.get("identifiers") or {}).get("scryfallId")
        if not sid:
            continue
        rows.append([sid, int(c.get("count") or 1), 1 if c.get("isFoil") else 0, board,
                     c.get("name", ""), c.get("setCode", ""), c.get("number", "")])
    return rows

index, seen = [], set()
for fn in sorted(os.listdir(src)):
    if not fn.endswith(".json"):
        continue
    try:
        with open(os.path.join(src, fn), encoding="utf-8") as f:
            d = json.load(f).get("data") or {}
    except Exception:
        continue
    name, typ = d.get("name"), d.get("type") or ""
    if not name or typ in SKIP:
        continue
    rows = cards(d.get("commander"), "c") + cards(d.get("mainBoard"), "m") + cards(d.get("sideBoard"), "s")
    if not rows:
        continue
    did = slug(f"{d.get('code','')}-{name}")
    while did in seen:
        did += "-x"
    seen.add(did)
    with open(os.path.join(out, did + ".json"), "w", encoding="utf-8") as f:
        json.dump({"id": did, "name": name, "type": typ, "code": (d.get("code") or "").lower(),
                   "date": d.get("releaseDate") or "", "cards": rows}, f, separators=(",", ":"))
    index.append({"id": did, "name": name, "type": typ, "code": (d.get("code") or "").lower(),
                  "date": d.get("releaseDate") or "",
                  "n": sum(r[1] for r in rows if r[3] != "s"),
                  "face": (next((r[4] for r in rows if r[3] == "c"), None) or rows[0][4])[:60]})

index.sort(key=lambda x: (x["date"], x["name"]), reverse=True)
with open(os.path.join(out, "index.json"), "w", encoding="utf-8") as f:
    json.dump(index, f, separators=(",", ":"))
print(f"{len(index)} decks written")
