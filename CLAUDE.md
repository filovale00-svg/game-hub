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
- Tema attuale: scuro con accento viola.

## Come è fatto
- Sito statico: `index.html`, `style.css`, `app.js`. Nessun framework, nessun backend.
- I dati stanno in `data/*.json` (played, wishlist, deals, archive). `app.js` li carica con `fetch` e li mostra.
- Pubblicazione prevista con GitHub Pages dal ramo `main`.

## Come provarlo in locale
Aprire `index.html` con un doppio clic **non funziona**: il browser blocca `fetch` sui file locali (`file://`) e le liste restano vuote. Serve un piccolo server locale, dalla cartella del progetto:

```
python3 -m http.server 8000
```

Su Windows, se `python3` non esiste, usare `python -m http.server 8000`. Poi aprire http://localhost:8000 e controllare che tutte e quattro le schede mostrino i dati senza errori nella console del browser. Per fermare il server: `Ctrl+C`.

## Schema dei dati
Ogni file in `data/` è un array JSON di oggetti. Campi facoltativi: se un dato non c'è, ometterlo o lasciarlo vuoto, mai inventarlo.

`data/played.json`: giochi giocati
| Campo | Tipo | Obbligatorio | Note |
|---|---|---|---|
| `title` | testo | sì | Nome del gioco |
| `platform` | testo | no | Es. `Steam`, `GOG` |
| `hours` | numero | no | Ore giocate, solo se note davvero |
| `score` | numero 0–10 | no | Voto dato da noi |
| `notes` | testo | no | Commento libero |
| `tags` | lista di testi | no | Es. `["coop", "puzzle"]` |

`data/wishlist.json`: giochi da provare
| Campo | Tipo | Obbligatorio | Note |
|---|---|---|---|
| `title` | testo | sì | |
| `proposedBy` | testo | no | `Filippo` o `Forna` |
| `targetPrice` | numero (€) | no | Prezzo sotto cui comprarlo |
| `notes` | testo | no | |
| `tags` | lista di testi | no | |

`data/deals.json`: offerte
| Campo | Tipo | Obbligatorio | Note |
|---|---|---|---|
| `title` | testo | sì | |
| `store` | testo | no | Negozio |
| `price` | numero (€) | sì | Prezzo reale visto nel negozio |
| `date` | testo `AAAA-MM-GG` | no | Quando è stata vista l'offerta |
| `url` | link | no | Link all'offerta (G2A solo come link manuale) |

`data/archive.json`: link e immagini
| Campo | Tipo | Obbligatorio | Note |
|---|---|---|---|
| `title` | testo | sì | |
| `type` | testo | no | `link` (predefinito) o `immagine` |
| `url` | link | no | |
| `image` | link o percorso | no | Immagine da mostrare |
| `addedBy` | testo | no | `Filippo` o `Forna` |
| `notes` | testo | no | |
| `tags` | lista di testi | no | |

Se si cambia lo schema, aggiornare insieme questa sezione e `app.js`, con una pull request.

## Regole di lavoro
- Prima di iniziare, `git pull`. Prima di chiudere, commit chiari in italiano e `git push`.
- **Contenuti** (aggiungere un gioco, un link, un'offerta): si modificano solo i file in `data/`, direttamente su `main`, mantenendo lo schema qui sopra. Non toccare il codice per un semplice contenuto.
- **Codice e documentazione** (`index.html`, `style.css`, `app.js`, script, `CLAUDE.md`, schema dei dati): su un ramo (`git switch -c nome-modifica`) e con una pull request, così l'altro può guardarle prima.
- Mai committare chiavi o token. Le chiavi vanno in `.env`, che è ignorato da git. Mai scrivere chiavi dentro file pubblicati dal sito.
- Una modifica alla volta, piccola e verificabile. Dopo ogni modifica avviare `python3 -m http.server 8000` e controllare che la pagina funzioni (vedi "Come provarlo in locale").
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
| 2026-12-01 | Per provare il sito in locale si usa `python3 -m http.server`, non l'apertura diretta di `index.html`. |

## Cosa vogliamo costruire, in ordine
1. Archivio base: giochi giocati, da provare, link e immagini (fatto in versione iniziale).
2. Collegamento a Steam (giochi posseduti, ore giocate e copertine, solo con profili pubblici) e offerte tramite un servizio gratuito di confronto prezzi. G2A resta come link manuale.
3. Pagina installabile su iPhone e Windows, con bottone per entrare nel canale vocale Discord.
4. Messaggi automatici nel canale Discord tramite webhook, per esempio quando scende il prezzo di un gioco in lista.

## Cose da evitare
- Non inventare prezzi, ore di gioco o voti: se un dato manca, lasciarlo vuoto.
- Non aggiungere dipendenze pesanti senza averne parlato con l'altro.
- Non modificare grafica e identità visiva senza Forna.
