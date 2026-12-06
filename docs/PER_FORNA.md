# Ciao Forna! Da dove partire

Aggiornato al 6 dicembre 2026. Scritto da Filippo (con Claude) per dirti cosa c'è già e cosa tocca a te.

## Cosa c'è già
- **Il sito è online**: https://filovale00-svg.github.io/game-hub/ — si apre da PC e da telefono, chiunque abbia il link lo vede.
- **I nostri giochi Steam sono dentro**: 67 di Filippo e 104 tuoi, con ore di gioco e copertine, importati in automatico da Steam.
- **I 38 giochi che abbiamo in comune** sono già sul sito: 36 in "Giocati" (con le ore di tutti e due) e 2 in "Da provare" (Black Desert e PAYDAY 2).
- **Un file per gioco** in `data/games/`: così possiamo lavorare insieme senza pestarci i piedi.
- Le regole del progetto stanno in `CLAUDE.md`. Il tuo Claude le legge da solo.

## Il tuo ruolo
Tu curi **grafica e identità visiva**: `style.css`, colori, font, logo, icone, immagini del sito. Filippo cura struttura, dati, Steam e Discord. Se una modifica tocca la parte dell'altro, ci si avvisa prima.

## Per cominciare (una volta sola)
1. Accetta l'invito come collaboratore su GitHub (te lo manda Filippo).
2. Clona il progetto e dai al tuo Claude Code il messaggio che trovi in `docs/PROMPT_FORNA.md`.
3. Per provare il sito sul tuo PC: `python3 -m http.server 8000` e poi apri http://localhost:8000 (aprire `index.html` con doppio clic **non** funziona).
4. Facoltativo, per importare da Steam anche tu: copia `.env.example` in `.env` e metti **una tua chiave** Steam (gratis su https://steamcommunity.com/dev/apikey) e i link ai nostri due profili. La chiave non va mai su GitHub né in chat.

## Già fatto da te (dicembre 2026)
- Nuova grafica: tema borgogna/oro, copertine verticali in griglia, vetrina a rotazione e scheda del gioco.
- Icone del sito in `icone/` (browser, iPhone, 192 e 512 per la pagina installabile).
- Gaming room 3D all'ingresso del sito.

Tutto unito in `main` il 6 dicembre: è la versione che si vede online.

## Prossimi passi possibili
### 1. Scheda "Offerte"
Filippo sta preparando le offerte per i giochi multiplayer (prezzi dai principali negozi PC). Quando arrivano, la scheda avrà bisogno del tuo tocco grafico.

### 2. Testi del sito
Sottotitolo, messaggi quando una scheda è vuota, piè di pagina: tono amichevole e leggero, in italiano.

### 3. Stanza sul telefono
La stanza pesa circa 4,5 MB tra immagini e modello: tienilo d'occhio per quando il sito sarà installabile su iPhone.

### 4. Voti e note (quando vuoi, anche dal telefono)
I 38 giochi in comune non hanno ancora voti né note. Basta dire al tuo Claude, per esempio:
> Brawlhalla: voto di Forna 8, nota "il re delle serate"

## Da decidere insieme
- **Scheda "Libreria Steam"**: mostrare anche i giochi che ha solo uno dei due? Tocca la grafica, quindi decidi tu come deve apparire.
- **Importazione Steam automatica** ogni notte direttamente su GitHub, così nessuno deve lanciarla a mano.
- **Nome definitivo** del repository (`game-hub` o `forna-filo`).

## Come lavorare
- Prima di iniziare `git pull`, alla fine commit in italiano e `git push`.
- **Grafica e codice**: sempre su un ramo nuovo con una pull request, così Filippo la vede prima di unirla.
- **Contenuti** (voti, note, link): direttamente, senza pull request.
- Niente librerie o strumenti pesanti senza parlarne prima.
