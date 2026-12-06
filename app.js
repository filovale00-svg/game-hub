// Game Hub: sito statico che legge i file JSON nella cartella data/.
// Nessun backend: i dati si modificano nei file e si pubblicano con un commit.
//
// data/index.json        elenco dei file (lo rigenera scripts/build_index.py)
// data/games/*.json      un file per gioco, scritto a mano (stato, voti, note, tag)
// data/steam/*.json      un file per account Steam, scritto solo da scripts/import_steam.py
// data/archive/*.json    un file per link o immagine
// data/deals.json        offerte segnate a mano
// data/multiplayer.json  modalità multiplayer e prezzi, scritto solo da scripts/import_deals.py

const view = document.getElementById("view");
const search = document.getElementById("search");
let currentTab = "played";
let currentMode = "tutti";
let dataPromise = null;

// Filtro per modalità di gioco (dati da data/multiplayer.json).
const MODES = [
  ["tutti", "Tutti"],
  ["multiplayer", "Multiplayer"],
  ["co-op", "Co-op"],
  ["pvp", "PvP"],
];
const MODE_LABELS = { "co-op": "Co-op", pvp: "PvP", online: "Online", locale: "Locale", mmo: "MMO" };
const filters = document.createElement("div");
filters.id = "filtri";
filters.setAttribute("role", "group");
filters.setAttribute("aria-label", "Filtra per modalità");
filters.innerHTML = MODES.map(([id, label]) =>
  `<button type="button" data-mode="${id}" class="${id === currentMode ? "active" : ""}">${label}</button>`).join("");
document.getElementById("tabs").after(filters);

async function getJSON(path, fallback) {
  try {
    const res = await fetch(path);
    if (!res.ok) throw new Error(res.status);
    return await res.json();
  } catch (e) {
    console.warn("Non riesco a leggere", path, e);
    return fallback;
  }
}

// Unisce le ore e le copertine di tutti gli account Steam, per numero di gioco (appid).
function indexSteam(accounts) {
  const byId = {};
  for (const acc of accounts) {
    if (!acc || !Array.isArray(acc.games)) continue;
    for (const g of acc.games) {
      const entry = (byId[g.appid] ??= { hours: {}, cover: null });
      if (g.playtimeMinutes != null) entry.hours[acc.account] = Math.round(g.playtimeMinutes / 6) / 10;
      if (g.cover && !entry.cover) entry.cover = g.cover;
    }
  }
  return byId;
}

// Offerte dei giochi multiplayer. Prima i nostri ("da provare" o che manca a uno dei due),
// poi le novità che nessuno dei due ha: di tendenza e super sconti.
function multiplayerOffers(multi, steam) {
  const games = multi.games || {};
  const people = [...new Set(Object.values(games).flatMap(g => g.ownedBy || []))].sort();
  return Object.entries(games)
    .filter(([, g]) => Array.isArray(g.offers) && g.offers.length)
    .map(([appid, g]) => ({
      kind: "multiplayer",
      appid: Number(appid),
      title: g.name,
      modes: g.modes || [],
      wishlist: !!g.wishlist,
      ownedBy: g.ownedBy || [],
      missing: people.filter(p => !(g.ownedBy || []).includes(p)),
      badges: g.badges || [],
      rating: g.rating,
      reviews: g.reviews,
      group: (g.badges || []).length && !(g.ownedBy || []).length && !g.wishlist ? "novita" : "nostri",
      offers: [...g.offers].sort((a, b) => (b.cut || 0) - (a.cut || 0) || a.price - b.price),
      cover: (steam[appid] && steam[appid].cover) || `https://cdn.cloudflare.steamstatic.com/steam/apps/${appid}/header.jpg`,
      bestCut: Math.max(0, ...g.offers.map(o => o.cut || 0)),
    }))
    .sort((a, b) => (a.group === "novita") - (b.group === "novita") || b.wishlist - a.wishlist || b.bestCut - a.bestCut || String(a.title).localeCompare(String(b.title), "it"));
}

async function loadAll() {
  const index = await getJSON("data/index.json", { games: [], archive: [], steam: [] });
  const [games, archive, steamAccounts, deals, multi] = await Promise.all([
    Promise.all((index.games || []).map(f => getJSON(`data/games/${f}`, null))),
    Promise.all((index.archive || []).map(f => getJSON(`data/archive/${f}`, null))),
    Promise.all((index.steam || []).map(f => getJSON(`data/steam/${f}`, null))),
    getJSON("data/deals.json", []),
    getJSON("data/multiplayer.json", { games: {} }),
  ]);
  const steam = indexSteam(steamAccounts);
  const merged = games.filter(Boolean).map(g => {
    const s = g.steamAppId != null ? steam[g.steamAppId] : null;
    const m = g.steamAppId != null ? (multi.games || {})[g.steamAppId] : null;
    return { ...g, steamHours: s ? s.hours : {}, cover: (s && s.cover) || g.image || null, modes: (m && m.modes) || [] };
  });
  const byTitle = (a, b) => String(a.title).localeCompare(String(b.title), "it");
  return {
    played: merged.filter(g => g.status === "giocato").sort(byTitle),
    wishlist: merged.filter(g => g.status === "da-provare").sort(byTitle),
    deals: [...multiplayerOffers(multi, steam), ...(Array.isArray(deals) ? deals : [])],
    archive: archive.filter(Boolean),
  };
}

function load(tab) {
  dataPromise ??= loadAll();
  return dataPromise.then(d => d[tab] || []);
}

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

const nameOf = who => String(who).charAt(0).toUpperCase() + String(who).slice(1);
const names = list => list.map(nameOf).join(" e ");

function tags(list) {
  return list && list.length ? `<div class="tags">${list.map(t => `<span class="tag">${esc(t)}</span>`).join("")}</div>` : "";
}

// Modalità di gioco come etichette (Co-op, PvP, Online...). "multiplayer" da solo non si mostra.
function modes(list) {
  const shown = (list || []).filter(m => MODE_LABELS[m]);
  return shown.length
    ? `<div class="tags modi">${shown.map(m => `<span class="tag modo">${esc(MODE_LABELS[m])}</span>`).join("")}</div>`
    : "";
}

function scores(g) {
  const list = Object.entries(g.scores || {}).filter(([, v]) => v != null);
  return list.length
    ? `<span class="score">${list.map(([who, v]) => `${esc(nameOf(who))} ${esc(v)}/10`).join(" · ")}</span>`
    : "";
}

// Ore da Steam per ogni persona; se non ci sono, le ore scritte a mano (per esempio giochi GOG).
function hours(g) {
  const list = Object.entries(g.steamHours || {});
  if (list.length) return list.map(([who, h]) => `${esc(nameOf(who))} ${esc(h)} ore`).join(" · ");
  return g.hours != null ? `${esc(g.hours)} ore` : "";
}

function cover(g) {
  // Se la copertina non esiste (succede con alcuni giochi Steam), la nasconde.
  return g.cover ? `<img class="thumb" src="${esc(g.cover)}" alt="${esc(g.title)}" loading="lazy" onerror="this.remove()">` : "";
}

const meta = parts => parts.filter(Boolean).join(" · ");

function money(value, currency) {
  if (value == null) return "";
  try {
    return new Intl.NumberFormat("it-IT", { style: "currency", currency: currency || "EUR" }).format(value);
  } catch (e) {
    return `${value} ${currency || ""}`;
  }
}

// Prezzi nei negozi, dal più scontato. Il primo è evidenziato.
function offerRows(offers) {
  return `<ul class="prezzi">${offers.map((o, i) => `
    <li class="${i === 0 ? "migliore" : ""}">
      <a href="${esc(o.url)}" target="_blank" rel="noopener">
        <span class="negozio">${esc(o.store)}</span>
        ${o.cut > 0 ? `<s>${esc(money(o.regular, o.currency))}</s>` : ""}
        <strong>${esc(money(o.price, o.currency))}</strong>
        ${o.cut > 0 ? `<span class="sconto">-${esc(o.cut)}%</span>` : ""}
      </a>
    </li>`).join("")}</ul>`;
}

const BADGES = { tendenza: "Di tendenza", "super-sconto": "Super sconto" };
const GROUP_TITLES = {
  nostri: ["Per giocare insieme", "Giochi da provare o che manca a uno dei due."],
  novita: ["Novità e super sconti", "Multiplayer che nessuno dei due ha: i più venduti del momento su Steam e gli sconti enormi con ottime recensioni."],
};

function groupTitle(group) {
  const [title, sub] = GROUP_TITLES[group];
  return `<div class="sezione-offerte"><h2>${esc(title)}</h2><p>${esc(sub)}</p></div>`;
}

// Le offerte divise in gruppi, con un titolo prima di ognuno.
function dealsHTML(items) {
  let last = null;
  return items.map(d => {
    const group = d.kind === "multiplayer" ? d.group : "mano";
    const head = group !== last && GROUP_TITLES[group] ? groupTitle(group) : "";
    last = group;
    return head + renderers.deals(d);
  }).join("");
}

const DEALS_NOTE = `<p class="nota-prezzi">Steam in euro (store italiano). Epic, GOG, Green Man Gaming e Fanatical
  in dollari (prezzi USA da CheapShark): per confrontarli conta lo sconto.</p>`;

const renderers = {
  played: g => `
    <article class="card">
      <h3>${esc(g.title)} ${scores(g)}</h3>
      <div class="meta">${meta([esc(g.platform || ""), hours(g)])}</div>
      ${cover(g)}
      ${g.notes ? `<p>${esc(g.notes)}</p>` : ""}
      ${modes(g.modes)}
      ${tags(g.tags)}
    </article>`,
  wishlist: g => `
    <article class="card">
      <h3>${esc(g.title)}</h3>
      <div class="meta">${meta([
        g.proposedBy ? `Proposto da ${esc(g.proposedBy)}` : "",
        g.targetPrice != null ? `prezzo obiettivo ${esc(g.targetPrice)} €` : "",
      ])}</div>
      ${cover(g)}
      ${g.notes ? `<p>${esc(g.notes)}</p>` : ""}
      ${modes(g.modes)}
      ${tags(g.tags)}
    </article>`,
  deals: d => d.kind === "multiplayer" ? `
    <article class="card offerta">
      <img class="thumb" src="${esc(d.cover)}" alt="${esc(d.title)}" loading="lazy" onerror="this.remove()">
      <h3>${esc(d.title)} ${d.bestCut > 0 ? `<span class="score">fino a -${esc(d.bestCut)}%</span>` : ""}</h3>
      <div class="meta">${meta([
        d.wishlist ? "<strong>Da provare</strong>" : "",
        ...d.badges.map(b => `<strong>${esc(BADGES[b] || b)}</strong>`),
        d.group === "novita" ? "nessuno dei due ce l'ha" : "",
        d.group !== "novita" && d.ownedBy.length ? `ce l'ha ${esc(names(d.ownedBy))}` : "",
        d.group !== "novita" && d.missing.length ? `manca a ${esc(names(d.missing))}` : "",
        d.rating != null ? `${esc(d.rating)}% positive su Steam` : "",
      ])}</div>
      ${modes(d.modes)}
      ${offerRows(d.offers)}
    </article>` : `
    <article class="card">
      <h3>${esc(d.title)}</h3>
      <div class="meta">${meta([esc(d.store || ""), d.price != null ? `<strong>${esc(d.price)} €</strong>` : "", esc(d.date || "")])}</div>
      ${d.url ? `<p><a href="${esc(d.url)}" target="_blank" rel="noopener">Apri offerta</a></p>` : ""}
    </article>`,
  archive: a => `
    <article class="card">
      <h3>${esc(a.title)}</h3>
      <div class="meta">${meta([esc(a.type || "link"), a.addedBy ? "aggiunto da " + esc(a.addedBy) : ""])}</div>
      ${a.url ? `<p><a href="${esc(a.url)}" target="_blank" rel="noopener">${esc(a.url)}</a></p>` : ""}
      ${a.image ? `<img class="thumb" src="${esc(a.image)}" alt="${esc(a.title)}" loading="lazy">` : ""}
      ${a.notes ? `<p>${esc(a.notes)}</p>` : ""}
      ${tags(a.tags)}
    </article>`,
};

// La ricerca guarda solo titolo, tag, note, piattaforma, negozio, modalità e chi ha
// proposto il gioco (non i nomi nelle ore: cercando "for" uscivano tutti i giochi).
function searchText(i) {
  return [i.title, ...(i.badges || []).map(b => BADGES[b] || b), i.platform, i.notes, i.proposedBy, i.store, ...(i.tags || []),
    ...(i.modes || []).map(m => MODE_LABELS[m] || m)].filter(Boolean).join(" ").toLowerCase();
}

// Il filtro per modalità vale per giochi e offerte; l'archivio non ha modalità.
function matchesMode(i) {
  if (currentMode === "tutti" || currentTab === "archive") return true;
  return (i.modes || []).includes(currentMode);
}

async function render() {
  const tab = currentTab;
  const items = await load(tab);
  if (tab !== currentTab) return;
  const q = search.value.trim().toLowerCase();
  const filtered = items.filter(i => matchesMode(i) && (!q || searchText(i).includes(q)));
  view.innerHTML = filtered.length
    ? (tab === "deals" ? dealsHTML(filtered) + DEALS_NOTE : filtered.map(renderers[tab]).join(""))
    : `<p class="empty">Niente da mostrare qui, per ora.</p>`;
}

document.getElementById("tabs").addEventListener("click", e => {
  const btn = e.target.closest("button");
  if (!btn) return;
  currentTab = btn.dataset.tab;
  document.querySelectorAll("#tabs button").forEach(b => b.classList.toggle("active", b === btn));
  render();
});
filters.addEventListener("click", e => {
  const btn = e.target.closest("button[data-mode]");
  if (!btn) return;
  currentMode = btn.dataset.mode;
  filters.querySelectorAll("button").forEach(b => b.classList.toggle("active", b === btn));
  render();
});
search.addEventListener("input", render);
render();
