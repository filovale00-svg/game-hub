# Game Hub

Archivio condiviso di Filippo e Forna, due amici che giocano insieme su Discord: giochi giocati, giochi da provare, offerte, link e immagini. Il progetto è costruito da due persone, ognuna con il proprio Claude Code.

## Il repository è pubblico
- Il repository è (o sta per diventare) **pubblico**: chiunque può leggere codice, dati e cronologia dei commit. Il nome potrebbe cambiare in `forna-filo`; se succede, aggiornare il remote con `git remote set-url origin <nuovo-url>`.
- Niente chiavi, token, webhook, email personali o dati privati nei file committati né nei messaggi di commit.
- Tutto quello che sta nella root e in `data/` viene pubblicato dal sito (GitHub Pages): trattarlo come visibile a tutti.

## Chi fa cosa
- **Filippo**: struttura del progetto, dati e schema, importazione da Steam, integrazione con Discord.
- **Forna**: grafica e identità visiva (`style.css`, colori, font, icone, immagini del sito).
- Prima di cambiare l'aspetto del sito (colori, layout, font) parlarne con Forna o proporlo in una pull request da fargli vedere. Al contrario, Forna avvisa Filippo prima di toccare `app.js` o la struttura dei dati.
- Tema attuale: scuro "vetro e borgogna" con pochi accenti oro scuro, grana pellicola, font Chakra Petch (titoli) e Hanken Grotesk (testi).

## Come è fatto
- Sito statico: `index.html`, `style.css`, `app.js`. Nessun framework, nessun backend.
- Grafica e movimento (cura di Forna): `effetti.js` (copertine verticali, animazioni della lista, effetti che seguono il mouse: luce sulle copertine, profondità, bottoni magnetici; solo con mouse e senza "riduci animazioni") e `vetrina.js` (vetrina a rotazione in cima e scheda dettagliata del gioco). Leggono i dati solo per mostrarli, non li modificano. `stanza.js` (in prova) è l'ingresso nel sito: una gaming room fatta in Blender, con luci e ombre già "cotte" nelle immagini della cartella `stanza/` (modello `stanza.glb` compresso; quattro strati di luce per gruppo: `*_base` sera, `*_giorno`, `*_lampada`, `*_led`; versioni leggere `*_m.webp` per i telefoni; foto di riserva `anteprima.webp` e `anteprima_giorno.webp`). Three.js da CDN la mostra senza calcolare luci e mescola gli strati secondo l'ora del dispositivo. Si personalizzano ora del giorno, lampada, colore/effetto/intensità dei LED, luce e copertine dei quadri. La camera si avvicina al monitor (e con "Allontanati" o Esc torna indietro), si inserisce una password solo scenografica (scritta sullo schermo, non protegge niente) e si entra. Se il 3D non va si usa la foto; il link diretto a un gioco e le visite successive nella stessa sessione saltano la stanza. Usano GSAP con i plugin Flip, SplitText e ScrollTrigger, gratuiti, caricati da CDN in `index.html`; se GSAP non si carica il sito funziona lo stesso, senza animazioni.
- I dati stanno in `data/`, **un file per gioco** (vedi "Schema dei dati"), così Filippo e Forna non vanno in conflitto. `app.js` legge `data/index.json`, carica i file con `fetch` e li mostra.
- `scripts/stanza/`: gli script di Blender che costruiscono e cuociono la stanza (istruzioni in `scripts/stanza/LEGGIMI.md`).
- `scripts/build_index.py` rigenera `data/index.json` e controlla che i file siano scritti bene.
- Pubblicazione prevista con GitHub Pages dal ramo `main`.

## Come provarlo in locale
Aprire `index.html` con un doppio clic **non funziona**: il browser blocca `fetch` sui file locali (`file://`) e le liste restano vuote. Serve un piccolo server locale, dalla cartella del progetto:

```
python -m http.server 8000
```

Su Windows usare `python` (o `py`): `python3` spesso apre il Microsoft Store invece di partire. Su Mac e Linux può servire `python3`. Poi aprire http://localhost:8000 e controllare che tutte e quattro le schede mostrino i dati senza errori nella console del browser. Per fermare il server: `Ctrl+C`.

## Schema dei dati
Ogni elemento sta nel proprio file JSON. Il nome del file è il titolo in minuscolo con trattini, per esempio `data/games/hades.json`. Campi facoltativi: se un dato non c'è, ometterlo, mai inventarlo.

### `data/games/<nome>.json`: un file per gioco, scritto a mano
Qui vanno solo i dati che decidiamo noi. Ore e copertine dei giochi Steam arrivano in automatico dalla cartella `data/steam/`.

| Campo | Tipo | Obbligatorio | Note |
|---|---|---|---|
| `title` | testo | sì | Nome del gioco |
| `status` | `giocato` o `da-provare` | sì | In quale scheda compare |
| `platform` | testo | no | Es. `Steam`, `GOG` |
| `steamAppId` | numero intero | no | Numero del gioco su Steam (è nell'indirizzo della pagina dello store). Serve per collegare ore e copertina |
| `scores` | oggetto | no | Voti da 0 a 10 di ciascuno, es. `{"filippo": 9, "forna": 8}` |
| `hours` | numero | no | Ore scritte a mano, solo per giochi non Steam (es. GOG) |
| `image` | link | no | Copertina a mano, se non c'è quella di Steam |
| `proposedBy` | testo | no | Chi l'ha proposto (`Filippo` o `Forna`), utile per `da-provare` |
| `targetPrice` | numero (€) | no | Prezzo sotto cui comprarlo |
| `notes` | testo | no | Commento libero |
| `tags` | lista di testi | no | Es. `["coop", "puzzle"]` |

### `data/steam/<persona>.json`: dati automatici di Steam
Un file per account (`filippo.json`, `forna.json`). **Li scrive solo `scripts/import_steam.py`: non modificarli a mano.**

```json
{
  "account": "filippo",
  "updatedAt": "2026-12-01T20:00:00Z",
  "games": [
    { "appid": 620, "name": "Portal 2", "playtimeMinutes": 480, "cover": "https://..." }
  ]
}
```
Se Steam non fornisce un dato, il campo resta `null`.

### `data/archive/<nome>.json`: un file per link o immagine
| Campo | Tipo | Obbligatorio | Note |
|---|---|---|---|
| `title` | testo | sì | |
| `type` | testo | no | `link` (predefinito) o `immagine` |
| `url` | link | no | |
| `image` | link o percorso | no | Immagine da mostrare |
| `addedBy` | testo | no | `Filippo` o `Forna` |
| `notes` | testo | no | |
| `tags` | lista di testi | no | |

### `data/deals.json`: offerte (lista)
| Campo | Tipo | Obbligatorio | Note |
|---|---|---|---|
| `title` | testo | sì | |
| `store` | testo | no | Negozio |
| `price` | numero (€) | sì | Prezzo reale visto nel negozio |
| `date` | testo `AAAA-MM-GG` | no | Quando è stata vista l'offerta |
| `url` | link | no | Link all'offerta (G2A solo come link manuale) |

### `data/multiplayer.json`: modalità e offerte, automatico
**Lo scrive solo `scripts/import_deals.py`: non modificarlo a mano.** Per ogni gioco che conosciamo (librerie Steam e `data/games/`), con chiave lo `steamAppId`:

```json
{
  "updatedAt": "2026-12-06T20:00:00Z",
  "stores": ["Steam", "Epic Games Store", "GOG", "Green Man Gaming", "Fanatical"],
  "games": {
    "218620": {
      "name": "PAYDAY 2", "modes": ["multiplayer", "co-op", "online"], "free": false,
      "ownedBy": ["filippo"], "wishlist": true, "checkedAt": "2026-12-06T20:00:00Z",
      "offers": [
        { "store": "Steam", "price": 4.74, "regular": 9.49, "cut": 50, "currency": "EUR", "url": "https://store.steampowered.com/app/218620/" }
      ]
    }
  }
}
```
- `modes`: `multiplayer`, `co-op`, `pvp`, `online`, `locale`, `mmo`, dalle categorie dello store di Steam. `[]` se non è multiplayer, `null` se Steam non lo dice (gioco tolto dallo store).
- `offers` c'è solo per i giochi multiplayer non gratuiti che sono "da provare", che mancano a uno dei due, oppure novità.
- Novità (giochi che nessuno dei due ha, `ownedBy: []`): hanno `badges` (`tendenza` = tra i 12 multiplayer più venduti su Steam con almeno 200 recensioni; `super-sconto` = fino a 15 multiplayer scontati almeno del 70% con almeno l'80% di recensioni positive su almeno 1000), più `rating` (% positive) e `reviews` (numero). Cambiano a ogni importazione.
- Prezzi: Steam in euro (store italiano); Epic, GOG, Green Man Gaming e Fanatical in dollari da CheapShark (`"currency": "USD"`), **mai convertiti**. Il sito mostra la valuta vera e lo sconto.

### `data/index.json`: elenco dei file
Lo genera `python scripts/build_index.py`. **Va rilanciato ogni volta che si aggiunge, rinomina o toglie un file** in `data/games`, `data/archive` o `data/steam`. Se git segnala un conflitto su questo file, basta rilanciare lo script.

Se si cambia lo schema, aggiornare insieme questa sezione, `app.js` e `scripts/build_index.py`, con una pull request.

## Offerte dei giochi multiplayer
`python scripts/import_deals.py`, senza chiavi (store di Steam e CheapShark sono pubblici). Legge librerie e `data/games/`, chiede a Steam le modalità di ogni gioco (rilette solo dopo 30 giorni) e i prezzi dei giochi multiplayer da provare o che mancano a uno dei due, su Steam, Epic Games Store, GOG, Green Man Gaming e Fanatical. Aggiunge anche le novità che nessuno dei due ha (di tendenza e super sconti, soglie in cima allo script). Scrive `data/multiplayer.json`. La prima volta ci mette qualche minuto (Steam accetta circa 200 richieste ogni 5 minuti), poi meno. Dopo, controllare la scheda "Offerte" e fare commit e push di `data/multiplayer.json` su `main` (è un contenuto).

## Importare i giochi da Steam
1. Una volta sola: copiare `.env.example` in `.env` e compilarlo con la chiave Steam (gratuita, da https://steamcommunity.com/dev/apikey) e gli account (`STEAM_ID_FILIPPO`, `STEAM_ID_FORNA`: SteamID64 di 17 cifre o link al profilo). Profilo e "Dettagli dei giochi" devono essere pubblici.
2. Lanciare `python scripts/import_steam.py` (oppure `python scripts/import_steam.py filippo` per un solo account).
3. Lo script scrive `data/steam/<nome>.json` con giochi posseduti, minuti giocati e copertina, poi aggiorna `data/index.json`. Se un profilo è privato o Steam non risponde, avvisa e lascia il file precedente com'era.
4. Controllare il sito con `python -m http.server 8000`, poi commit e push di `data/steam/` e `data/index.json` (sono contenuti, vanno su `main`).

Regole: la chiave sta solo in `.env`, non va mai stampata, scritta in altri file o messa nei messaggi di commit. Prima di ogni commit controllare con `git status` che `.env` non compaia. Se un dato manca, resta `null`: niente ore, prezzi o voti inventati.

## Regole di lavoro
- Prima di iniziare, `git pull`. Prima di chiudere, commit chiari in italiano e `git push`.
- **Contenuti** (aggiungere un gioco, un link, un'offerta): si creano o modificano solo i file in `data/`, direttamente su `main`, mantenendo lo schema qui sopra. Dopo aver aggiunto o tolto un file, lanciare `python scripts/build_index.py`. Non toccare il codice per un semplice contenuto.
- **Codice e documentazione** (`index.html`, `style.css`, `app.js`, script, `CLAUDE.md`, schema dei dati): su un ramo (`git switch -c nome-modifica`) e con una pull request, così l'altro può guardarle prima.
- Mai committare chiavi o token. Le chiavi vanno in `.env`, che è ignorato da git. Mai scrivere chiavi dentro file pubblicati dal sito.
- Una modifica alla volta, piccola e verificabile. Dopo ogni modifica avviare `python -m http.server 8000` e controllare che la pagina funzioni (vedi "Come provarlo in locale").
- Tono dei testi nel sito: amichevole e leggero, in italiano.

## Registro delle decisioni
Aggiungere qui ogni nuova decisione, con data, in fondo alla tabella. Le discussioni più lunghe stanno nel database Decisioni della pagina Notion "Forna Filo: centro progetti".

| Data | Decisione |
|---|---|
| 2026-12-01 | Repository pubblico; nome possibile `forna-filo`. |
| 2026-12-01 | I giochi arrivano da Steam con importazione automatica (solo profili pubblici). GOG per ora a mano. |
| 2026-12-01 | Offerte tramite un servizio gratuito di confronto prezzi; G2A solo come link manuale. |
| 2026-12-01 | Ruoli: Filippo cura struttura, dati, importazione Steam e Discord; Forna cura grafica e identità visiva. |
| 2026-12-01 | Obiettivo finale: pagina leggera installabile su iPhone e Windows, con un bottone che apre direttamente il canale vocale Discord. Webhook Discord in una fase successiva. |
| 2026-12-01 | Per provare il sito in locale si usa `python -m http.server`, non l'apertura diretta di `index.html`. |
| 2026-12-01 | Dati divisi in un file per gioco (`data/games/`), con i dati automatici di Steam separati (`data/steam/`, uno per account) da voti e note scritti a mano. Voti per persona. Elenco dei file generato da `scripts/build_index.py`. |
| 2026-12-01 | Importazione Steam con `scripts/import_steam.py`, solo libreria standard di Python. Chiave in `.env`. Copertine dal CDN di Steam (immagine `header.jpg` del gioco). La variabile `STEAM_ID_AMICO` diventa `STEAM_ID_FORNA` (il nome vecchio è ancora accettato). |
| 2026-12-06 | Nuova grafica di Forna: tema borgogna/oro con vetro e grana, copertine verticali di Steam (`library_600x900.jpg`), vetrina a rotazione in cima, scheda del gioco nella stessa pagina (link diretto `#gioco-<steamAppId>`). Animazioni con GSAP (Flip, SplitText, ScrollTrigger) da CDN, nei file `effetti.js` e `vetrina.js`. |
| 2026-12-06 | Icona del sito di Forna in `icone/`: mirino oro attorno a un blocco borgogna con il quadratino oro. `icona.svg` per il browser, PNG 180 (iPhone), 192 e 512 (pronte per la pagina installabile). |
| 2026-12-06 | Gaming room 3D all'ingresso (Three.js da CDN, `stanza.js`), personalizzabile e salvata solo nel browser di chi visita. Approvata da Filippo insieme a GSAP: unite in `main` con le pull request #6 e #7. |
| 2026-12-06 | La stanza dell'ingresso si costruisce in Blender (modelli e materiali CC0 di Poly Haven) e si "cuoce": nel sito arrivano solo il modello compresso e le immagini con la luce, nella cartella `stanza/`. Accesso con password finta e mostrata a schermo. |
| 2026-12-06 | La luce della stanza segue l'ora del dispositivo (giorno, pomeriggio, sera, notte) mescolando strati cotti, senza calcoli di luce nel browser. Per le animazioni del sito resta solo GSAP: Motion e Anime.js farebbero le stesse cose (doppioni), KokonutUI è per React e il sito non lo usa. |
| 2026-12-06 | Offerte automatiche solo per i giochi multiplayer (quelli da provare e quelli che manca a uno dei due), dai 5 principali negozi PC: Steam (euro, store italiano) più Epic Games Store, GOG, Green Man Gaming e Fanatical tramite CheapShark (gratuito, senza chiave, prezzi in dollari non convertiti). Script `scripts/import_deals.py`, dati in `data/multiplayer.json`. Nel sito: filtro Tutti/Multiplayer/Co-op/PvP ed etichette delle modalità sulle copertine. In futuro si può passare a IsThereAnyDeal (chiave gratuita) per avere tutti i prezzi in euro. |
| 2026-12-06 | Nella scheda Offerte anche giochi multiplayer che nessuno dei due ha: "Di tendenza" (più venduti su Steam) e "Super sconto" (almeno -70% e ottime recensioni), dalla ricerca dello store di Steam filtrata su Multigiocatore. Mostrati sotto i nostri, nel gruppo "Novità e super sconti". |

## Cosa vogliamo costruire, in ordine
1. Archivio base: giochi giocati, da provare, link e immagini (fatto in versione iniziale).
2. Collegamento a Steam (giochi posseduti, ore giocate e copertine, solo con profili pubblici) e offerte tramite un servizio gratuito di confronto prezzi. G2A resta come link manuale.
3. Pagina installabile su iPhone e Windows, con bottone per entrare nel canale vocale Discord.
4. Messaggi automatici nel canale Discord tramite webhook, per esempio quando scende il prezzo di un gioco in lista.

## Cose da evitare
- Non inventare prezzi, ore di gioco o voti: se un dato manca, lasciarlo vuoto.
- Non aggiungere dipendenze pesanti senza averne parlato con l'altro.
- Non modificare grafica e identità visiva senza Forna.
