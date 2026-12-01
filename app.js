// Game Hub: sito statico che legge i file JSON nella cartella data/.
// Nessun backend: i dati si modificano nei file e si pubblicano con un commit.
//
// data/index.json        elenco dei file (lo rigenera scripts/build_index.py)
// data/games/*.json      un file per gioco, scritto a mano (stato, voti, note, tag)
// data/steam/*.json      un file per account Steam, scritto solo da scripts/import_steam.py
// data/archive/*.json    un file per link o immagine
// data/deals.json        offerte

const view = document.getElementById("view");
const search = document.getElementById("search");
let currentTab = "played";
let dataPromise = null;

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

async function loadAll() {
  const index = await getJSON("data/index.json", { games: [], archive: [], steam: [] });
  const [games, archive, steamAccounts, deals] = await Promise.all([
    Promise.all((index.games || []).map(f => getJSON(`data/games/${f}`, null))),
    Promise.all((index.archive || []).map(f => getJSON(`data/archive/${f}`, null))),
    Promise.all((index.steam || []).map(f => getJSON(`data/steam/${f}`, null))),
    getJSON("data/deals.json", []),
  ]);
  const steam = indexSteam(steamAccounts);
  const merged = games.filter(Boolean).map(g => {
    const s = g.steamAppId != null ? steam[g.steamAppId] : null;
    return { ...g, steamHours: s ? s.hours : {}, cover: (s && s.cover) || g.image || null };
  });
  const byTitle = (a, b) => String(a.title).localeCompare(String(b.title), "it");
  return {
    played: merged.filter(g => g.status === "giocato").sort(byTitle),
    wishlist: merged.filter(g => g.status === "da-provare").sort(byTitle),
    deals,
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

function tags(list) {
  return list && list.length ? `<div class="tags">${list.map(t => `<span class="tag">${esc(t)}</span>`).join("")}</div>` : "";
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

const renderers = {
  played: g => `
    <article class="card">
      <h3>${esc(g.title)} ${scores(g)}</h3>
      <div class="meta">${meta([esc(g.platform || ""), hours(g)])}</div>
      ${cover(g)}
      ${g.notes ? `<p>${esc(g.notes)}</p>` : ""}
      ${tags(g.tags)}
    </article>`,
  wishlist: g => `
    <article class="card">
      <h3>${esc(g.title)}</h3>
      <div class="meta">${meta([
        `Proposto da ${esc(g.proposedBy || "?")}`,
        g.targetPrice != null ? `prezzo obiettivo ${esc(g.targetPrice)} €` : "",
      ])}</div>
      ${cover(g)}
      ${g.notes ? `<p>${esc(g.notes)}</p>` : ""}
      ${tags(g.tags)}
    </article>`,
  deals: d => `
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

async function render() {
  const tab = currentTab;
  const items = await load(tab);
  if (tab !== currentTab) return;
  const q = search.value.trim().toLowerCase();
  const filtered = items.filter(i => !q || JSON.stringify(i).toLowerCase().includes(q));
  view.innerHTML = filtered.length
    ? filtered.map(renderers[tab]).join("")
    : `<p class="empty">Niente da mostrare qui, per ora.</p>`;
}

document.getElementById("tabs").addEventListener("click", e => {
  const btn = e.target.closest("button");
  if (!btn) return;
  currentTab = btn.dataset.tab;
  document.querySelectorAll("#tabs button").forEach(b => b.classList.toggle("active", b === btn));
  render();
});
search.addEventListener("input", render);
render();
