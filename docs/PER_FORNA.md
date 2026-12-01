# Ciao Forna! Da dove partire

Aggiornato al 1° dicembre 2026. Scritto da Filippo (con Claude) per dirti cosa c'è già e cosa tocca a te.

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

## Su cosa iniziare a lavorare (in ordine)

### 1. Le schede dei giochi (la cosa più urgente)
Adesso ogni gioco ha la copertina a tutta larghezza, una sotto l'altra: con 38 giochi la pagina è lunghissima.
Idee: griglia di 2–3 colonne su PC e 1–2 su telefono, copertine più piccole, ore di gioco e voti più leggibili. Tutto in `style.css`; se serve cambiare la struttura delle schede (in `app.js`), avvisa Filippo.

### 2. Identità: nome, logo e colori
- Il tema adesso è scuro con accento viola (`--accent: #7c5cff` in cima a `style.css`): tienilo o proponi una palette nuova.
- Un logo o almeno un titolo con più personalità di "Game Hub". Il nome del progetto potrebbe diventare **forna-filo**: decidiamolo insieme.

### 3. Icone del sito
- **Icona della scheda del browser** (favicon): oggi manca.
- **Icone per installare il sito** su iPhone e Windows (è il nostro obiettivo finale): servono un'icona quadrata **512×512** e una **192×192** in PNG, più una **180×180** per iPhone. Basta che tu prepari le immagini in una cartella `img/`: a collegarle alla pagina ci pensa Filippo.

### 4. Testi del sito
Sottotitolo, messaggi quando una scheda è vuota, piè di pagina: tono amichevole e leggero, in italiano.

### 5. Voti e note (quando vuoi, anche dal telefono)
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
