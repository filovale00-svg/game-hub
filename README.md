# Game Hub

L'archivio condiviso dei nostri giochi: cosa abbiamo giocato, cosa vogliamo provare, offerte, link e immagini.

## Provarlo in locale
```
python3 -m http.server 8000
```
Poi aprire http://localhost:8000

## Come si aggiunge un contenuto
I dati sono nei file della cartella `data/`. Il modo più comodo è chiedere al proprio Claude Code, per esempio:

> Aggiungi Hades ai giochi giocati, piattaforma Steam, voto 9, tag roguelike.

Poi `git push` e l'altro riceve tutto con `git pull`.

## Struttura
- `index.html`, `style.css`, `app.js`: il sito
- `data/`: i contenuti
- `CLAUDE.md`: le istruzioni che i nostri Claude leggono all'inizio di ogni sessione
- `docs/PROMPT_AMICO.md`: il messaggio da dare al Claude di chi entra nel progetto
- `.env.example`: modello per le chiavi (Steam, Discord), da non caricare mai compilato

## Pubblicazione
Su GitHub: Settings, Pages, ramo `main`, cartella root. Il sito sarà online all'indirizzo che GitHub mostra.
