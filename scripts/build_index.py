"""Rigenera data/index.json e controlla che i file in data/ siano scritti bene.

Il sito è statico e non può leggere il contenuto di una cartella da solo:
per questo serve un elenco dei file. Va lanciato dopo aver aggiunto,
rinominato o tolto un file in data/games, data/archive o data/steam:

    python3 scripts/build_index.py

Se git segnala un conflitto su data/index.json, basta rilanciare lo script.
Usa solo la libreria standard di Python.
"""

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
STATUSES = {"giocato", "da-provare"}


def load(path, errors):
    try:
        with path.open(encoding="utf-8") as f:
            return json.load(f)
    except (OSError, json.JSONDecodeError) as e:
        errors.append(f"{path.relative_to(ROOT)}: JSON non valido ({e})")
        return None


def is_number(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool)


def check_game(name, g, errors):
    where = f"data/games/{name}"
    if not isinstance(g, dict):
        errors.append(f"{where}: deve essere un oggetto {{ ... }}")
        return
    if not str(g.get("title", "")).strip():
        errors.append(f"{where}: manca 'title'")
    if g.get("status") not in STATUSES:
        errors.append(f"{where}: 'status' deve essere uno tra {sorted(STATUSES)}")
    if "steamAppId" in g and not (isinstance(g["steamAppId"], int) and not isinstance(g["steamAppId"], bool)):
        errors.append(f"{where}: 'steamAppId' deve essere un numero intero")
    scores = g.get("scores", {})
    if not isinstance(scores, dict):
        errors.append(f"{where}: 'scores' deve essere del tipo {{\"filippo\": 8}}")
    else:
        for who, v in scores.items():
            if v is not None and not (is_number(v) and 0 <= v <= 10):
                errors.append(f"{where}: voto di {who} deve essere un numero da 0 a 10")
    for field in ("hours", "targetPrice"):
        if field in g and g[field] is not None and not is_number(g[field]):
            errors.append(f"{where}: '{field}' deve essere un numero")
    if "tags" in g and not isinstance(g["tags"], list):
        errors.append(f"{where}: 'tags' deve essere una lista")


def check_archive(name, a, errors):
    where = f"data/archive/{name}"
    if not isinstance(a, dict) or not str(a.get("title", "")).strip():
        errors.append(f"{where}: manca 'title'")


def collect(folder, checker, errors):
    names = []
    for path in sorted((DATA / folder).glob("*.json")):
        item = load(path, errors)
        if item is not None and checker:
            checker(path.name, item, errors)
        names.append(path.name)
    return names


def main():
    errors = []
    index = {
        "games": collect("games", check_game, errors),
        "archive": collect("archive", check_archive, errors),
        "steam": collect("steam", None, errors),
    }
    if errors:
        print("Ho trovato dei problemi, data/index.json NON è stato aggiornato:")
        for e in errors:
            print(" -", e)
        return 1
    out = DATA / "index.json"
    out.write_text(json.dumps(index, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Fatto: {len(index['games'])} giochi, {len(index['archive'])} voci in archivio, "
          f"{len(index['steam'])} account Steam.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
