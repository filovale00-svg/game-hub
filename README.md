# Game Hub

L'archivio condiviso dei nostri giochi: cosa abbiamo giocato, cosa vogliamo provare, offerte, link e immagini.

## Provarlo in locale
```
python -m http.server 8000
```
Poi aprire http://localhost:8000

## Come si aggiunge un contenuto
I dati sono nei file della cartella `data/`. Il modo più comodo è chiedere al proprio Claude Code, per esempio:

> Aggiungi Hades ai giochi giocati, piattaforma Steam, voto 9, tag roguelike.

Ogni gioco ha il suo file in `data/games/` (per esempio `data/games/hades.json`), così non ci pestiamo i piedi. Dopo aver aggiunto o tolto un file si lancia:
```
python scripts/build_index.py
```
che aggiorna l'elenco `data/index.json` e controlla che sia tutto scritto bene. Poi `git push` e l'altro riceve tutto con `git pull`.

I file in `data/steam/` li scrive solo l'importazione automatica da Steam: non vanno modificati a mano.

## Offerte dei giochi multiplayer
```
python scripts/import_deals.py
```
Cerca i prezzi dei giochi multiplayer che abbiamo in "Da provare" o che ha solo uno dei due, su Steam, Epic Games Store, GOG, Green Man Gaming e Fanatical, più le novità multiplayer che nessuno dei due ha (di tendenza o con super sconti). Non servono chiavi. Scrive `data/multiplayer.json` (da non modificare a mano), poi `git push`.

## Importare i giochi da Steam
1. Copiare `.env.example` in `.env` (resta solo sul proprio computer) e inserire la chiave Steam e gli account. I profili Steam devono essere pubblici.
2. Lanciare:
```
python scripts/import_steam.py
```
3. Controllare il sito, poi `git push`.

## Struttura
- `index.html`, `style.css`, `app.js`: il sito
- `data/`: i contenuti (`games/` un file per gioco, `steam/` dati automatici di Steam, `archive/` link e immagini, `deals.json` offerte a mano, `multiplayer.json` modalità e offerte automatiche, `index.json` elenco generato)
- `scripts/`: script di servizio (`build_index.py` per l'elenco dei file, `import_steam.py` per Steam, `import_deals.py` per le offerte)
- `CLAUDE.md`: le istruzioni che i nostri Claude leggono all'inizio di ogni sessione
- `docs/PROMPT_FORNA.md`: il messaggio da dare al Claude di chi entra nel progetto
- `.env.example`: modello per le chiavi (Steam, Discord), da non caricare mai compilato

## Pubblicazione
Su GitHub: Settings, Pages, ramo `main`, cartella root. Il sito sarà online all'indirizzo che GitHub mostra.
