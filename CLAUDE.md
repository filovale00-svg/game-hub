# Game Hub

Archivio condiviso di Filippo e Forna, due amici che giocano insieme su Discord: giochi giocati, giochi da provare, offerte, link e immagini. Il progetto è costruito da due persone, ognuna con il proprio Claude Code.

## Come è fatto
- Sito statico: `index.html`, `style.css`, `app.js`. Nessun framework, nessun backend.
- I dati stanno in `data/*.json` (played, wishlist, deals, archive). Il sito li legge e li mostra.
- Pubblicazione prevista con GitHub Pages dal ramo `main`.

## Regole di lavoro
- Prima di iniziare, `git pull`. Prima di chiudere, commit chiari in italiano e `git push`.
- Per aggiungere contenuti si modificano solo i file in `data/`, mantenendo la stessa struttura delle voci esistenti. Non toccare il codice per un semplice contenuto.
- Le modifiche al codice vanno fatte su un ramo (`git checkout -b nome-modifica`) e proposte con una pull request, così l'altro può guardarle prima.
- Mai committare chiavi o token. Le chiavi vanno in `.env`, che è ignorato da git. Mai scrivere chiavi dentro file pubblicati dal sito.
- Una modifica alla volta, piccola e verificabile. Dopo ogni modifica aprire `index.html` o avviare `python3 -m http.server` e controllare che la pagina funzioni.
- Tono dei testi nel sito: amichevole e leggero, in italiano.

## Cosa vogliamo costruire, in ordine
1. Archivio base: giochi giocati, da provare, link e immagini (fatto in versione iniziale).
2. Collegamento a Steam (giochi posseduti e ore giocate, solo con profili pubblici) e offerte tramite un servizio gratuito di confronto prezzi. G2A resta come link manuale.
3. Messaggi automatici nel canale Discord tramite webhook, per esempio quando scende il prezzo di un gioco in lista.

## Cose da evitare
- Non inventare prezzi, ore di gioco o voti: se un dato manca, lasciarlo vuoto.
- Non aggiungere dipendenze pesanti senza averne parlato con l'altro.
