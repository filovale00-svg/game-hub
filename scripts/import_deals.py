"""Offerte sui giochi multiplayer, dai 5 principali negozi PC.

Come si usa, dalla cartella del progetto:

    python scripts/import_deals.py

Non servono chiavi. Lo script:
1. raccoglie i giochi che conosciamo: le librerie Steam (data/steam/) e i file di data/games/;
2. chiede allo store di Steam se ogni gioco è multiplayer (co-op, PvP, online, locale)
   e il prezzo in euro per l'Italia;
3. per i giochi multiplayer che servono davvero (quelli "da provare" e quelli che ha solo
   uno dei due, così l'altro può comprarlo per giocarci insieme) cerca i prezzi su
   Epic Games Store, GOG, Green Man Gaming e Fanatical tramite CheapShark (gratuito);
4. aggiunge giochi multiplayer che nessuno dei due ha: i più venduti del momento su Steam
   ("tendenza") e quelli con sconti enormi e ottime recensioni ("super-sconto");
5. scrive data/multiplayer.json, che il sito usa per il filtro "Multiplayer" e per la
   scheda "Offerte". Non va modificato a mano.

Prezzi: quelli di Steam sono in euro (store italiano). CheapShark fornisce solo prezzi
in dollari (store USA): li salviamo in dollari con "currency": "USD", senza convertirli,
così non inventiamo cifre. Lo sconto in percentuale vale lo stesso per il confronto.
Se un dato manca resta vuoto (null). Usa solo la libreria standard di Python.
"""

import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from html import unescape
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
OUT = DATA / "multiplayer.json"
UA = "game-hub-deals/1.0 (+https://github.com/filovale00-svg/game-hub)"

STEAM_STORE = "https://store.steampowered.com/api/appdetails"
CHEAPSHARK = "https://www.cheapshark.com/api/1.0"

# I 5 principali negozi PC. Steam lo leggiamo direttamente (euro), gli altri da CheapShark.
STORES = {
    "25": "Epic Games Store",
    "7": "GOG",
    "3": "Green Man Gaming",
    "15": "Fanatical",
}
STORE_NAMES = ["Steam", *STORES.values()]

# Categorie dello store di Steam (numeri fissi, uguali in ogni lingua).
COOP = {9, 38, 39, 48}
PVP = {36, 37, 47, 49}
ONLINE = {20, 27, 36, 38}
LOCALE = {24, 37, 39}
MMO = {20}
MULTI = {1} | COOP | PVP | ONLINE | LOCALE

# Le categorie cambiano raramente: le rileggiamo solo dopo questo tempo.
DETAILS_MAX_AGE = timedelta(days=30)
PAUSE_STEAM = 1.6   # lo store di Steam accetta circa 200 richieste ogni 5 minuti
PAUSE_SHARK = 1.0

# Giochi nuovi (che nessuno dei due ha), dalla ricerca dello store di Steam filtrata
# sulla categoria "Multigiocatore".
STEAM_SEARCH = "https://store.steampowered.com/search/results/"
TRENDING_MAX = 12          # i più venduti del momento
TRENDING_MIN_REVIEWS = 200 # anche tra i più venduti, niente giochi appena usciti e senza recensioni
SUPER_MAX = 15             # i super sconti
SUPER_MIN_CUT = 70         # sconto minimo per un "super sconto"
SUPER_MIN_RATING = 80      # recensioni positive minime (%)
SUPER_MIN_REVIEWS = 1000   # numero minimo di recensioni, per evitare giochi sconosciuti


def now():
    return datetime.now(timezone.utc).replace(microsecond=0)


def get_json(url, params):
    full = f"{url}?{urllib.parse.urlencode(params)}"
    req = urllib.request.Request(full, headers={"User-Agent": UA})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=30) as res:
                return json.load(res)
        except urllib.error.HTTPError as e:
            if e.code == 429 and attempt < 2:
                print("  troppe richieste, aspetto un minuto...")
                time.sleep(60)
                continue
            raise
        except urllib.error.URLError:
            if attempt < 2:
                time.sleep(5)
                continue
            raise
    return None


def read(path, fallback):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return fallback


def steam_search(params, pages=1, per_page=100):
    """Righe della ricerca dello store: appid, nome, sconto, prezzo e recensioni."""
    rows = []
    for page in range(pages):
        data = get_json(STEAM_SEARCH, {**params, "category3": 1, "json": 1, "infinite": 1, "cc": "it",
                                       "start": page * per_page, "count": per_page}) or {}
        html = data.get("results_html") or ""
        for block in html.split('data-ds-appid="')[1:]:
            appid = block.split('"', 1)[0]
            if not appid.isdigit():
                continue  # pacchetti con più giochi
            title = re.search(r'<span class="title">([^<]+)', block)
            cut = re.search(r'data-discount="(\d+)"', block)
            final = re.search(r'data-price-final="(\d+)"', block)
            review = re.search(r"(\d+)% of the ([\d,.]+) user reviews", block)
            rows.append({
                "appid": int(appid),
                "name": unescape(title.group(1)).strip() if title else None,
                "cut": int(cut.group(1)) if cut else 0,
                "priceFinal": int(final.group(1)) if final else None,
                "rating": int(review.group(1)) if review else None,
                "reviews": int(re.sub(r"[,.]", "", review.group(2))) if review else None,
            })
        time.sleep(PAUSE_STEAM)
    return rows


def discover(owned):
    """Giochi multiplayer che nessuno dei due ha: di tendenza e super sconti."""
    found = {}

    def add(row, badge):
        if row["appid"] in owned or not row["priceFinal"]:
            return False  # già nostro, gratis o senza prezzo
        e = found.setdefault(row["appid"], {"name": row["name"], "ownedBy": [], "wishlist": False,
                                            "badges": [], "rating": row["rating"], "reviews": row["reviews"]})
        if badge not in e["badges"]:
            e["badges"].append(badge)
        return True

    trending = 0
    for row in steam_search({"filter": "topsellers"}, pages=1, per_page=50):
        if (row["reviews"] or 0) < TRENDING_MIN_REVIEWS:
            continue
        if trending < TRENDING_MAX and add(row, "tendenza"):
            trending += 1

    good = [r for r in steam_search({"filter": "topsellers", "specials": 1}, pages=3)
            if r["cut"] >= SUPER_MIN_CUT and (r["rating"] or 0) >= SUPER_MIN_RATING
            and (r["reviews"] or 0) >= SUPER_MIN_REVIEWS]
    good.sort(key=lambda r: (r["cut"] * r["rating"], r["reviews"]), reverse=True)
    super_count = 0
    for row in good:
        if super_count < SUPER_MAX and add(row, "super-sconto"):
            super_count += 1
    print(f"Novità: {trending} di tendenza, {super_count} super sconti (giochi che nessuno dei due ha)")
    return found


def known_games():
    """appid -> {name, ownedBy, wishlist}, da librerie Steam e file di data/games/."""
    games = {}
    for path in sorted((DATA / "steam").glob("*.json")):
        acc = read(path, None)
        if not acc or not isinstance(acc.get("games"), list):
            continue
        for g in acc["games"]:
            e = games.setdefault(g["appid"], {"name": g.get("name"), "ownedBy": [], "wishlist": False})
            e["ownedBy"].append(acc["account"])
    for path in sorted((DATA / "games").glob("*.json")):
        g = read(path, None)
        if not g or not isinstance(g.get("steamAppId"), int):
            continue
        e = games.setdefault(g["steamAppId"], {"name": g.get("title"), "ownedBy": [], "wishlist": False})
        e["name"] = g.get("title") or e["name"]
        if g.get("status") == "da-provare":
            e["wishlist"] = True
    return games


def modes_from(categories):
    ids = {c.get("id") for c in categories or []}
    if not ids & MULTI:
        return []
    modes = ["multiplayer"]
    for name, group in (("co-op", COOP), ("pvp", PVP), ("online", ONLINE), ("locale", LOCALE), ("mmo", MMO)):
        if ids & group:
            modes.append(name)
    return modes


def steam_price(p):
    if not p:
        return None
    return {
        "store": "Steam",
        "price": p["final"] / 100,
        "regular": p["initial"] / 100,
        "cut": p.get("discount_percent", 0),
        "currency": p.get("currency", "EUR"),
    }


def steam_details(appid):
    data = get_json(STEAM_STORE, {"appids": appid, "cc": "it", "l": "italian",
                                  "filters": "basic,categories,price_overview"})
    entry = (data or {}).get(str(appid)) or {}
    if not entry.get("success"):
        return None
    d = entry.get("data") or {}
    return {"name": d.get("name"), "free": bool(d.get("is_free")),
            "modes": modes_from(d.get("categories")), "steam": steam_price(d.get("price_overview"))}


def steam_prices(appids):
    """Prezzi Steam aggiornati, molti giochi per richiesta."""
    out = {}
    ids = list(appids)
    for i in range(0, len(ids), 50):
        chunk = ids[i:i + 50]
        data = get_json(STEAM_STORE, {"appids": ",".join(map(str, chunk)), "cc": "it",
                                      "filters": "price_overview"}) or {}
        for a in chunk:
            e = data.get(str(a)) or {}
            d = e.get("data") if e.get("success") else None
            out[a] = steam_price(d.get("price_overview")) if isinstance(d, dict) else None
        time.sleep(PAUSE_STEAM)
    return out


def shark_id(appid):
    res = get_json(f"{CHEAPSHARK}/games", {"steamAppID": appid}) or []
    return res[0]["gameID"] if res else None


def shark_deals(game_ids):
    """gameID -> lista di offerte dei 4 negozi (in dollari)."""
    out = {}
    ids = list(game_ids)
    for i in range(0, len(ids), 25):
        chunk = ids[i:i + 25]
        data = get_json(f"{CHEAPSHARK}/games", {"ids": ",".join(chunk)}) or {}
        for gid in chunk:
            offers = []
            for d in (data.get(gid) or {}).get("deals", []):
                store = STORES.get(str(d.get("storeID")))
                if not store:
                    continue
                price, regular = float(d["price"]), float(d["retailPrice"])
                offers.append({
                    "store": store,
                    "price": price,
                    "regular": regular,
                    "cut": round(float(d.get("savings") or 0)),
                    "currency": "USD",
                    "url": f"https://www.cheapshark.com/redirect?dealID={d['dealID']}",
                })
            out[gid] = offers
        time.sleep(PAUSE_SHARK)
    return out


def main():
    games = known_games()
    accounts = sorted({a for g in games.values() for a in g["ownedBy"]})
    old = read(OUT, {}).get("games", {})
    fresh_after = now() - DETAILS_MAX_AGE
    print(f"Giochi conosciuti: {len(games)} (account: {', '.join(accounts) or 'nessuno'})")
    try:
        games.update(discover(set(games)))
    except (urllib.error.URLError, TimeoutError) as e:
        print(f"Ricerca delle novità non riuscita ({e}): continuo con i nostri giochi.")

    # 1. Categorie (multiplayer o no), con cache di 30 giorni.
    details = {}
    todo = []
    for appid in games:
        prev = old.get(str(appid))
        checked = prev and prev.get("checkedAt")
        if checked and datetime.fromisoformat(checked.replace("Z", "+00:00")) > fresh_after:
            details[appid] = prev
        else:
            todo.append(appid)
    if todo:
        print(f"Chiedo a Steam le modalità di {len(todo)} giochi (circa {round(len(todo) * PAUSE_STEAM / 60, 1)} minuti)...")
    stamp = now().isoformat().replace("+00:00", "Z")
    fresh_prices = {}
    for n, appid in enumerate(todo, 1):
        try:
            d = steam_details(appid)
        except (urllib.error.URLError, TimeoutError) as e:
            print(f"  {games[appid]['name']}: Steam non risponde ({e}), lo salto")
            d = None
        if d is None:
            # Gioco tolto dallo store o non raggiungibile: modalità sconosciute.
            details[appid] = {"modes": None, "free": None, "checkedAt": stamp}
        else:
            details[appid] = {"modes": d["modes"], "free": d["free"], "checkedAt": stamp,
                              "storeName": d["name"]}
            fresh_prices[appid] = d["steam"]
        if n % 25 == 0:
            print(f"  {n}/{len(todo)}")
        time.sleep(PAUSE_STEAM)

    # 2. Quali giochi meritano le offerte: multiplayer, non gratis, e che manca a qualcuno.
    def wanted(appid):
        d, g = details[appid], games[appid]
        if not d.get("modes") or d.get("free"):
            return False
        missing = [a for a in accounts if a not in g["ownedBy"]]
        return g["wishlist"] or bool(missing)

    targets = [a for a in games if wanted(a)]
    print(f"Giochi multiplayer da tenere d'occhio: {len(targets)}")

    # 3. Prezzi: Steam (euro) e gli altri 4 negozi (CheapShark, dollari).
    need_steam = [a for a in targets if a not in fresh_prices]
    fresh_prices.update(steam_prices(need_steam))
    shark_ids = {}
    for appid in targets:
        prev = old.get(str(appid)) or {}
        gid = prev.get("cheapsharkId")
        if gid is None:
            try:
                gid = shark_id(appid)
            except (urllib.error.URLError, TimeoutError):
                gid = None
            time.sleep(PAUSE_SHARK)
        shark_ids[appid] = gid
    try:
        deals = shark_deals([g for g in shark_ids.values() if g])
    except (urllib.error.URLError, TimeoutError) as e:
        print(f"CheapShark non risponde ({e}): tengo solo i prezzi di Steam.")
        deals = {}

    # 4. Scrive il file.
    out = {}
    for appid, g in sorted(games.items(), key=lambda kv: str(kv[1]["name"]).lower()):
        d = details[appid]
        # Anche i giochi non multiplayer restano nel file (modes [] o null se sconosciute),
        # così alla prossima importazione non li richiediamo a Steam.
        entry = {
            "name": g["name"] or d.get("storeName"),
            "modes": d["modes"],
            "free": d.get("free"),
            "ownedBy": sorted(g["ownedBy"]),
            "wishlist": g["wishlist"],
            "checkedAt": d["checkedAt"],
        }
        if g.get("badges"):
            # Giochi nuovi: "tendenza" e/o "super-sconto", con le recensioni di Steam.
            entry["badges"] = g["badges"]
            entry["rating"] = g.get("rating")
            entry["reviews"] = g.get("reviews")
        if appid in targets:
            offers = []
            s = fresh_prices.get(appid)
            if s:
                offers.append({**s, "url": f"https://store.steampowered.com/app/{appid}/"})
            gid = shark_ids.get(appid)
            offers += deals.get(gid, []) if gid else []
            entry["cheapsharkId"] = gid
            entry["offers"] = offers
        out[str(appid)] = entry

    OUT.write_text(json.dumps({
        "updatedAt": stamp,
        "stores": STORE_NAMES,
        "note": "Steam in euro (store italiano). Gli altri negozi in dollari (CheapShark, store USA), non convertiti.",
        "games": out,
    }, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    with_offers = sum(1 for e in out.values() if e.get("offers"))
    multi = sum(1 for e in out.values() if e.get("modes"))
    print(f"Fatto: {multi} giochi multiplayer su {len(out)}, {with_offers} con prezzi. Scritto {OUT.relative_to(ROOT)}.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
