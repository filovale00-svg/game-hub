// Game Hub: sito statico che legge i file JSON nella cartella data/.
// Nessun backend: i dati si modificano nei file e si pubblicano con un commit.

const SOURCES = {
  played: "data/played.json",
  wishlist: "data/wishlist.json",
  deals: "data/deals.json",
  archive: "data/archive.json",
};

const view = document.getElementById("view");
const search = document.getElementById("search");
const cache = {};
let currentTab = "played";

async function load(tab) {
  if (!cache[tab]) {
    try {
      const res = await fetch(SOURCES[tab]);
      cache[tab] = await res.json();
    } catch (e) {
      cache[tab] = [];
    }
  }
  return cache[tab];
}

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function tags(list) {
  return list && list.length ? `<div class="tags">${list.map(t => `<span class="tag">${esc(t)}</span>`).join("")}</div>` : "";
}

const renderers = {
  played: g => `
    <article class="card">
      <h3>${esc(g.title)} ${g.score != null ? `<span class="score">${esc(g.score)}/10</span>` : ""}</h3>
      <div class="meta">${esc(g.platform || "")} ${g.hours ? "· " + esc(g.hours) + " ore" : ""}</div>
      ${g.notes ? `<p>${esc(g.notes)}</p>` : ""}
      ${tags(g.tags)}
    </article>`,
  wishlist: g => `
    <article class="card">
      <h3>${esc(g.title)}</h3>
      <div class="meta">Proposto da ${esc(g.proposedBy || "?")} ${g.targetPrice ? "· prezzo obiettivo " + esc(g.targetPrice) + " €" : ""}</div>
      ${g.notes ? `<p>${esc(g.notes)}</p>` : ""}
      ${tags(g.tags)}
    </article>`,
  deals: d => `
    <article class="card">
      <h3>${esc(d.title)}</h3>
      <div class="meta">${esc(d.store || "")} · <strong>${esc(d.price)} €</strong> ${d.date ? "· " + esc(d.date) : ""}</div>
      ${d.url ? `<p><a href="${esc(d.url)}" target="_blank" rel="noopener">Apri offerta</a></p>` : ""}
    </article>`,
  archive: a => `
    <article class="card">
      <h3>${esc(a.title)}</h3>
      <div class="meta">${esc(a.type || "link")} ${a.addedBy ? "· aggiunto da " + esc(a.addedBy) : ""}</div>
      ${a.url ? `<p><a href="${esc(a.url)}" target="_blank" rel="noopener">${esc(a.url)}</a></p>` : ""}
      ${a.image ? `<img class="thumb" src="${esc(a.image)}" alt="${esc(a.title)}">` : ""}
      ${a.notes ? `<p>${esc(a.notes)}</p>` : ""}
      ${tags(a.tags)}
    </article>`,
};

async function render() {
  const items = await load(currentTab);
  const q = search.value.trim().toLowerCase();
  const filtered = items.filter(i => !q || JSON.stringify(i).toLowerCase().includes(q));
  view.innerHTML = filtered.length
    ? filtered.map(renderers[currentTab]).join("")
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
