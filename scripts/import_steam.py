"""Importa da Steam i giochi posseduti, le ore giocate e le copertine.

Come si usa, dalla cartella del progetto:

    python3 scripts/import_steam.py            # tutti gli account in .env
    python3 scripts/import_steam.py filippo    # solo un account

Legge da .env (che NON va mai su GitHub):
    STEAM_API_KEY=la-tua-chiave
    STEAM_ID_FILIPPO=7656119...   (oppure il link al profilo Steam)
    STEAM_ID_FORNA=7656119...

Per ogni account scrive data/steam/<nome>.json e poi aggiorna data/index.json.
Funziona solo con profili pubblici (con "Dettagli dei giochi" pubblici).
Se un dato manca resta vuoto (null): niente ore o prezzi inventati.
La chiave non viene mai scritta nei file né stampata a schermo.
Usa solo la libreria standard di Python.
"""

import json
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
STEAM_DIR = ROOT / "data" / "steam"
API = "https://api.steampowered.com"
COVER = "https://cdn.cloudflare.steamstatic.com/steam/apps/{appid}/header.jpg"
# Nomi vecchi delle variabili, ancora accettati.
ALIASES = {"amico": "forna"}


class SteamError(Exception):
    pass


def read_env():
    """Legge .env (KEY=valore) senza dipendenze. Le variabili d'ambiente vincono."""
    values = {}
    env_file = ROOT / ".env"
    if env_file.exists():
        for line in env_file.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            values[k.strip()] = v.strip().strip('"').strip("'")
    for k, v in os.environ.items():
        if k == "STEAM_API_KEY" or k.startswith("STEAM_ID_"):
            values[k] = v
    return values


def call(method, params, key):
    """Chiama l'API di Steam. In caso di errore non mostra mai l'indirizzo (contiene la chiave)."""
    url = f"{API}/{method}/?" + urllib.parse.urlencode({**params, "key": key, "format": "json"})
    req = urllib.request.Request(url, headers={"User-Agent": "game-hub-import"})
    try:
        with urllib.request.urlopen(req, timeout=30) as res:
            return json.load(res)
    except urllib.error.HTTPError as e:
        hint = " (chiave Steam sbagliata?)" if e.code in (401, 403) else ""
        raise SteamError(f"Steam ha risposto con errore {e.code}{hint}") from None
    except urllib.error.URLError as e:
        raise SteamError(f"non riesco a contattare Steam ({e.reason})") from None
    except (json.JSONDecodeError, TimeoutError):
        raise SteamError("Steam ha risposto in modo inatteso") from None


def looks_like_key(value):
    """Una chiave Steam è fatta di 32 caratteri esadecimali."""
    return re.fullmatch(r"[0-9A-Fa-f]{32}", value) is not None


def resolve_id(value, key):
    """Accetta lo SteamID64 (17 cifre), il link al profilo o il nome personalizzato.

    Nei messaggi di errore non ripete mai il valore scritto in .env:
    se per sbaglio contiene una chiave, non deve comparire a schermo.
    """
    value = value.strip().rstrip("/")
    if looks_like_key(value) or (key and key in value):
        raise SteamError("al posto del profilo sembra esserci una chiave Steam: "
                         "metti il link al profilo (https://steamcommunity.com/...)")
    m = re.search(r"/profiles/(\d{17})$", value) or re.fullmatch(r"(\d{17})", value)
    if m:
        return m.group(1)
    m = re.search(r"/id/([^/]+)$", value)
    vanity = m.group(1) if m else value
    data = call("ISteamUser/ResolveVanityURL/v1", {"vanityurl": vanity}, key).get("response", {})
    if data.get("success") != 1:
        raise SteamError("non trovo questo profilo Steam: controlla il link in .env "
                         "(https://steamcommunity.com/profiles/... oppure /id/...)")
    return data["steamid"]


def owned_games(steamid, key):
    data = call("IPlayerService/GetOwnedGames/v1",
                {"steamid": steamid, "include_appinfo": 1, "include_played_free_games": 1}, key)
    resp = data.get("response", {})
    if "games" not in resp:
        raise SteamError("profilo privato o \"Dettagli dei giochi\" nascosti: rendili pubblici su Steam")
    games = []
    for g in resp["games"]:
        appid = g.get("appid")
        if not isinstance(appid, int):
            continue
        games.append({
            "appid": appid,
            "name": g.get("name") or None,
            "playtimeMinutes": g.get("playtime_forever") if isinstance(g.get("playtime_forever"), int) else None,
            "cover": COVER.format(appid=appid),
        })
    games.sort(key=lambda g: ((g["name"] or "").lower(), g["appid"]))
    return games


def accounts_from(env):
    found = {}
    for k, v in env.items():
        if k.startswith("STEAM_ID_") and v.strip():
            name = k[len("STEAM_ID_"):].lower()
            found.setdefault(ALIASES.get(name, name), v)
    return found


def main(argv):
    env = read_env()
    key = env.get("STEAM_API_KEY", "").strip()
    if not key:
        print("Manca STEAM_API_KEY nel file .env. Copia .env.example in .env e compilalo.")
        return 1
    accounts = accounts_from(env)
    wanted = [a.lower() for a in argv]
    if wanted:
        accounts = {n: v for n, v in accounts.items() if n in wanted}
    if not accounts:
        print("Nessun account trovato: aggiungi in .env righe come STEAM_ID_FILIPPO=...")
        return 1

    STEAM_DIR.mkdir(parents=True, exist_ok=True)
    problems = 0
    for name, raw_id in sorted(accounts.items()):
        try:
            steamid = resolve_id(raw_id, key)
            games = owned_games(steamid, key)
        except SteamError as e:
            print(f"- {name}: {e}. Lascio com'era il file precedente.")
            problems += 1
            continue
        out = {
            "account": name,
            "updatedAt": datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z"),
            "games": games,
        }
        text = json.dumps(out, ensure_ascii=False, indent=2) + "\n"
        if key in text:  # non dovrebbe mai succedere, ma meglio esserne sicuri
            print(f"- {name}: blocco il salvataggio, il file conterrebbe la chiave.")
            problems += 1
            continue
        (STEAM_DIR / f"{name}.json").write_text(text, encoding="utf-8")
        played = sum(1 for g in games if g["playtimeMinutes"])
        print(f"- {name}: {len(games)} giochi importati ({played} con ore di gioco).")

    sys.path.insert(0, str(Path(__file__).resolve().parent))
    import build_index
    build_index.main()
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
