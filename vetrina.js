// Game Hub: vetrina in cima alla pagina e scheda dettagliata del gioco (cura di Forna).
//
// - Vetrina: strisce verticali di copertine scelte a caso. Una alla volta si allarga
//   e mostra il gioco; ogni pochi secondi ne viene scelta un'altra a caso.
//   Passando col mouse si apre quella sotto il puntatore e la rotazione si ferma.
// - "Cosa giochiamo stasera?": le strisce girano come una roulette e si fermano su un gioco.
// - Scheda del gioco: cliccando una striscia o una copertina della lista si apre,
//   nella stessa pagina, una vista grande con sfondo, logo, ore di gioco e voti.
//   Si chiude con la X, con Esc o con il tasto Indietro del browser.
//
// Legge i file in data/ solo per mostrarli: non li modifica mai.
// Usa GSAP (Flip e SplitText) per i movimenti; senza GSAP funziona lo stesso, senza animazioni.

(() => {
  const g = window.gsap;
  const Flip = window.Flip;
  const Split = window.SplitText;
  const Scroll = window.ScrollTrigger;
  if (g) g.registerPlugin(...[Flip, Split, Scroll].filter(Boolean));

  const calma = matchMedia("(prefers-reduced-motion: reduce)");
  const anima = () => g && !calma.matches;
  const vetrina = document.getElementById("vetrina");
  const view = document.getElementById("view");
  const CDN = "https://cdn.cloudflare.steamstatic.com/steam/apps/";
  const DURATA = 6; // secondi per ogni gioco in vetrina

  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const nomeDi = who => String(who).charAt(0).toUpperCase() + String(who).slice(1);
  const ore = n => Number(n).toLocaleString("it-IT", { maximumFractionDigits: 1 });
  const aspetta = ms => new Promise(r => setTimeout(r, ms));

  // ---------- Dati (solo lettura) ----------
  async function json(path, fallback) {
    try {
      const res = await fetch(path);
      if (!res.ok) throw new Error(res.status);
      return await res.json();
    } catch {
      return fallback;
    }
  }

  async function caricaGiochi() {
    const index = await json("data/index.json", {});
    const [giochi, account] = await Promise.all([
      Promise.all((index.games || []).map(f => json(`data/games/${f}`, null))),
      Promise.all((index.steam || []).map(f => json(`data/steam/${f}`, null))),
    ]);
    const orePerGioco = {};
    for (const acc of account) {
      if (!acc || !Array.isArray(acc.games)) continue;
      for (const x of acc.games) {
        if (x.playtimeMinutes == null) continue;
        (orePerGioco[x.appid] ??= {})[acc.account] = Math.round(x.playtimeMinutes / 6) / 10;
      }
    }
    return giochi.filter(Boolean).map(gm => {
      const id = gm.steamAppId ?? null;
      return {
        ...gm,
        id,
        chiave: id != null ? String(id) : String(gm.title).toLowerCase().replace(/[^a-z0-9]+/g, "-"),
        orePersone: id != null ? orePerGioco[id] || {} : {},
        poster: id != null ? `${CDN}${id}/library_600x900.jpg` : gm.image || null,
        orizzontale: id != null ? `${CDN}${id}/header.jpg` : gm.image || null,
        sfondo: id != null ? `${CDN}${id}/library_hero.jpg` : gm.image || null,
        logo: id != null ? `${CDN}${id}/logo.png` : null,
      };
    });
  }

  function totaleOre(gm) {
    const valori = Object.values(gm.orePersone);
    if (valori.length) return valori.reduce((a, b) => a + b, 0);
    return gm.hours ?? null;
  }

  function precarica(gm) {
    for (const src of [gm.sfondo, gm.logo, gm.poster]) if (src) new Image().src = src;
  }

  // Immagine con ripiego: se la prima non esiste prova la seconda, poi si toglie
  function immagine(src, ripiego, alt = "") {
    const img = new Image();
    img.alt = alt;
    img.decoding = "async";
    img.onerror = () => {
      if (ripiego && img.src !== ripiego) img.src = ripiego;
      else img.remove();
    };
    if (src) img.src = src;
    return img;
  }

  // ---------- Vetrina ----------
  let giochi = [];
  let scelti = [];
  let strisce = [];
  let indice = -1;
  let tempo = null;      // animazione della linea oro
  let timerRiserva = 0;  // se GSAP non c'è
  let pause = new Set(); // motivi per cui la rotazione è ferma
  let inRoulette = false;
  const divisi = new WeakMap();

  // ---------- Luce dietro la vetrina ----------
  // L'immagine grande del gioco in evidenza, sfocata e scura, dietro intestazione
  // e vetrina. Sfuma nel nero verso il basso, così la vetrina "si scioglie" nella lista.
  const luce = document.createElement("div");
  luce.id = "luce-vetrina";
  luce.setAttribute("aria-hidden", "true");
  const luci = [new Image(), new Image()];
  luci.forEach(img => { img.alt = ""; img.decoding = "async"; luce.append(img); });
  let luceAttiva = 0;
  let luceAttuale = "";

  function misuraLuce() {
    const fondo = vetrina.getBoundingClientRect().bottom + window.scrollY;
    luce.style.height = Math.round(fondo + Math.min(260, innerHeight * 0.3)) + "px";
  }

  function cambiaLuce(gm) {
    const src = gm.sfondo || gm.orizzontale;
    if (!src || src === luceAttuale) return;
    luceAttuale = src;
    const prossimo = luci[1 - luceAttiva];
    const precedente = luci[luceAttiva];
    const mostra = () => {
      if (luceAttuale !== src) return;
      prossimo.classList.add("visibile");
      precedente.classList.remove("visibile");
      luceAttiva = 1 - luceAttiva;
    };
    prossimo.onload = mostra;
    // Se manca l'immagine grande, va bene anche quella orizzontale
    prossimo.onerror = () => {
      if (gm.orizzontale && prossimo.src !== gm.orizzontale) prossimo.src = gm.orizzontale;
    };
    prossimo.src = src;
  }

  function mescola(lista) {
    const a = [...lista];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // Sul telefono meno strisce, così i nomi in verticale si leggono interi
  const quanteStrisce = () => (innerWidth < 560 ? 4 : innerWidth < 900 ? 6 : 7);

  function testoOre(gm) {
    if (gm.status === "da-provare") return gm.proposedBy ? `Da provare, proposto da ${gm.proposedBy}` : "Da provare";
    const tot = totaleOre(gm);
    return tot != null ? `${ore(tot)} ore giocate in totale` : "";
  }

  // Controlla che l'immagine esista davvero (alcuni giochi su Steam non ne hanno)
  function esiste(src) {
    return new Promise(ok => {
      if (!src) return ok(false);
      const img = new Image();
      const t = setTimeout(() => ok(false), 5000);
      img.onload = () => { clearTimeout(t); ok(img.naturalWidth > 0); };
      img.onerror = () => { clearTimeout(t); ok(false); };
      img.src = src;
    });
  }

  async function costruisciVetrina() {
    // In vetrina solo giochi con una copertina vera: niente riquadri vuoti
    const candidati = mescola(giochi.filter(gm => gm.poster));
    const prove = await Promise.all(candidati.map(async gm => (await esiste(gm.poster)) || (await esiste(gm.orizzontale))));
    const conCopertina = candidati.filter((_, i) => prove[i]);
    if (conCopertina.length < 3) return;
    scelti = conCopertina.slice(0, quanteStrisce());

    vetrina.innerHTML = `
      <div class="vetrina-pannello">
        <div class="vetrina-strisce"></div>
      </div>
      <div class="vetrina-comandi">
        <button class="bottone bottone-vetro bottone-dado" type="button" data-azione="dado">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="8.5" cy="8.5" r="1.3" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1.3" fill="currentColor"/><circle cx="15.5" cy="8.5" r="1.3" fill="currentColor"/><circle cx="8.5" cy="15.5" r="1.3" fill="currentColor"/></svg>
          Cosa giochiamo stasera?
        </button>
        <div class="vetrina-frecce">
          <button class="bottone bottone-vetro bottone-tondo" type="button" data-azione="indietro" aria-label="Gioco precedente">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>
          </button>
          <button class="bottone bottone-vetro bottone-tondo" type="button" data-azione="avanti" aria-label="Gioco successivo">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>
          </button>
        </div>
      </div>`;

    const contenitore = vetrina.querySelector(".vetrina-strisce");
    strisce = scelti.map((gm, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "striscia";
      b.dataset.indice = i;
      b.setAttribute("aria-label", `${gm.title}: apri la scheda`);
      b.append(immagine(gm.poster, gm.orizzontale));
      b.insertAdjacentHTML("beforeend", `
        <span class="striscia-nome" aria-hidden="true">${esc(gm.title)}</span>
        <span class="striscia-info" aria-hidden="true">
          <span class="striscia-titolo">${esc(gm.title)}</span>
          <span class="striscia-ore">${esc(testoOre(gm))}</span>
          <span class="striscia-apri">Apri la scheda
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17 17 7M8 7h9v9"/></svg>
          </span>
        </span>
        <span class="striscia-mirino" aria-hidden="true"></span>
        <span class="striscia-tempo" aria-hidden="true"></span>`);
      contenitore.append(b);
      return b;
    });

    const ambiente = document.getElementById("ambiente");
    if (ambiente) ambiente.after(luce);
    else document.body.prepend(luce);
    misuraLuce();
    addEventListener("resize", misuraLuce);
    document.fonts?.ready.then(misuraLuce);

    collegaVetrina(contenitore);
    attiva(Math.floor(Math.random() * strisce.length), { subito: true });
    collegaScorrimento();

    if (anima()) {
      g.from(strisce, {
        autoAlpha: 0,
        y: 40,
        duration: 0.9,
        ease: "power3.out",
        stagger: { each: 0.06, from: "center" },
        clearProps: "opacity,visibility,transform",
      });
      g.from(".vetrina-comandi > *", { autoAlpha: 0, y: 10, duration: 0.6, delay: 0.5, stagger: 0.08, clearProps: "all" });
    }
  }

  function animaTesto(striscia) {
    if (!anima()) return;
    const info = striscia.querySelector(".striscia-info");
    const titolo = striscia.querySelector(".striscia-titolo");
    let lettere = divisi.get(titolo);
    if (!lettere && Split) {
      lettere = Split.create(titolo, { type: "words,chars", mask: "words" }).chars;
      divisi.set(titolo, lettere);
    }
    const veloce = inRoulette;
    g.killTweensOf([lettere, info.children].flat().filter(Boolean));
    if (lettere) {
      g.fromTo(lettere, { yPercent: 115 }, { yPercent: 0, duration: veloce ? 0.25 : 0.7, ease: "power4.out", stagger: veloce ? 0 : 0.016, delay: veloce ? 0 : 0.3 });
    }
    g.fromTo([...info.children].slice(1), { autoAlpha: 0, y: 12 }, { autoAlpha: 1, y: 0, duration: 0.5, ease: "power3.out", stagger: 0.08, delay: veloce ? 0 : 0.55 });
  }

  function attiva(i, { subito = false } = {}) {
    if (!strisce.length) return;
    i = (i + strisce.length) % strisce.length;
    const cambio = i !== indice;
    indice = i;
    strisce.forEach((s, k) => {
      s.classList.toggle("attiva", k === i);
      s.setAttribute("aria-current", k === i ? "true" : "false");
    });
    const gm = scelti[i];
    mettiLargo(strisce[i], gm);
    window.GameHubEffetti?.sfondoPredefinito(gm.poster);
    cambiaLuce(gm);
    precarica(gm);
    if (cambio && !subito) animaTesto(strisce[i]);
    if (cambio && subito && anima()) setTimeout(() => animaTesto(strisce[i]), 350);
    avviaTempo();
  }

  // Sulla striscia aperta mettiamo l'immagine larga di Steam (library_hero): è fatta per
  // i banner, quindi resta nitida e ben inquadrata. Se non c'è, resta la copertina verticale.
  function mettiLargo(striscia, gm) {
    if (!gm.sfondo || striscia.querySelector(".striscia-largo")) return;
    const img = new Image();
    img.className = "striscia-largo";
    img.alt = "";
    img.decoding = "async";
    img.onload = () => img.classList.add("pronta");
    img.onerror = () => img.remove();
    img.src = gm.sfondo;
    (striscia.querySelector("img") || striscia.firstChild)?.after(img);
  }

  // Prossimo gioco a caso (mai lo stesso di adesso)
  function casuale() {
    if (strisce.length < 2) return indice;
    let j;
    do j = Math.floor(Math.random() * strisce.length);
    while (j === indice);
    return j;
  }

  function avviaTempo() {
    tempo?.kill();
    clearTimeout(timerRiserva);
    strisce.forEach(s => g?.set(s.querySelector(".striscia-tempo"), { scaleX: 0 }));
    if (pause.size || inRoulette || calma.matches || !strisce.length) return;
    const linea = strisce[indice].querySelector(".striscia-tempo");
    if (g) {
      tempo = g.fromTo(linea, { scaleX: 0 }, { scaleX: 1, duration: DURATA, ease: "none", onComplete: () => attiva(casuale()) });
    } else {
      timerRiserva = setTimeout(() => attiva(casuale()), DURATA * 1000);
    }
  }

  function pausa(motivo, attivo) {
    const prima = pause.size;
    attivo ? pause.add(motivo) : pause.delete(motivo);
    if (pause.size && !prima) {
      tempo?.pause();
      clearTimeout(timerRiserva);
    } else if (!pause.size && prima) {
      avviaTempo();
    }
  }

  function collegaVetrina(contenitore) {
    // Mouse: la striscia sotto il puntatore si apre, con un attimo di attesa
    // per non far "ballare" tutto quando si passa sopra velocemente
    let timerHover = 0;
    contenitore.addEventListener("pointerover", e => {
      if (e.pointerType !== "mouse" || inRoulette) return;
      const s = e.target.closest(".striscia");
      if (!s) return;
      clearTimeout(timerHover);
      timerHover = setTimeout(() => attiva(+s.dataset.indice), 140);
    });
    vetrina.addEventListener("pointerenter", e => e.pointerType === "mouse" && pausa("mouse", true));
    vetrina.addEventListener("pointerleave", () => {
      clearTimeout(timerHover);
      pausa("mouse", false);
    });

    // Clic (o tocco): una striscia chiusa si apre, quella aperta apre la scheda
    contenitore.addEventListener("click", e => {
      const s = e.target.closest(".striscia");
      if (!s || inRoulette) return;
      const i = +s.dataset.indice;
      if (i !== indice) return attiva(i);
      apriScheda(scelti[i], s.querySelector("img"));
    });

    // Tastiera: frecce per spostarsi, Invio per aprire
    contenitore.addEventListener("focusin", e => {
      const s = e.target.closest(".striscia");
      pausa("tastiera", true);
      if (s && +s.dataset.indice !== indice) attiva(+s.dataset.indice);
    });
    contenitore.addEventListener("focusout", () => pausa("tastiera", false));
    contenitore.addEventListener("keydown", e => {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      e.preventDefault();
      const prossima = strisce[(indice + (e.key === "ArrowRight" ? 1 : -1) + strisce.length) % strisce.length];
      prossima.focus();
    });

    vetrina.querySelector(".vetrina-comandi").addEventListener("click", e => {
      const azione = e.target.closest("[data-azione]")?.dataset.azione;
      if (azione === "avanti") attiva(indice + 1);
      if (azione === "indietro") attiva(indice - 1);
      if (azione === "dado") roulette(e.target.closest("button"));
    });

    // Ferma la rotazione quando la vetrina non si vede o la scheda del browser è nascosta
    new IntersectionObserver(([v]) => pausa("fuori", !v.isIntersecting), { threshold: 0.15 }).observe(vetrina);
    document.addEventListener("visibilitychange", () => pausa("nascosta", document.hidden));
  }

  // ---------- Passaggio dalla vetrina alla lista ----------
  // Scorrendo, la vetrina si allontana piano (scende un po', si rimpicciolisce e sfuma)
  // e la luce dietro sale più lenta: la lista "entra" sopra senza uno stacco netto.
  function collegaScorrimento() {
    if (!anima() || !Scroll) return;
    const pannello = vetrina.querySelector(".vetrina-pannello");
    const comandi = vetrina.querySelector(".vetrina-comandi");
    const fine = { trigger: vetrina, start: "top top", end: "bottom top", scrub: 0.6 };
    g.to(pannello, { yPercent: 14, scale: 0.94, opacity: 0.25, ease: "none", scrollTrigger: fine });
    g.to(comandi, { opacity: 0, y: -10, ease: "none", scrollTrigger: { ...fine, end: "center top" } });
    g.to(luce, { yPercent: -12, ease: "none", scrollTrigger: { trigger: vetrina, start: "top top", end: "bottom top", scrub: true } });
    // La vetrina è appena comparsa e ha spinto giù la lista: ricalcola le posizioni
    requestAnimationFrame(() => Scroll.refresh());
  }

  // ---------- "Cosa giochiamo stasera?" ----------
  async function roulette(bottone) {
    if (inRoulette || strisce.length < 2) return;
    inRoulette = true;
    bottone.disabled = true;
    tempo?.kill();
    const contenitore = vetrina.querySelector(".vetrina-strisce");
    vetrina.scrollIntoView({ behavior: anima() ? "smooth" : "auto", block: "center" });

    const finale = Math.floor(Math.random() * strisce.length);
    if (anima()) {
      // Le strisce si allargano più in fretta mentre gira
      strisce.forEach(s => (s.style.transitionDuration = "0.28s"));
      const giri = strisce.length * 2 + ((finale - indice + strisce.length) % strisce.length);
      for (let k = 1; k <= giri; k++) {
        attiva(indice + 1);
        // Rallenta verso la fine, come una ruota
        const t = k / giri;
        await aspetta(55 + Math.pow(t, 3) * 420);
      }
      strisce.forEach(s => (s.style.transitionDuration = ""));
      attiva(finale);
      inRoulette = false;
      animaTesto(strisce[finale]);
      avviaTempo();
      // Piccolo "colpo" quando la ruota si ferma
      g.fromTo(contenitore, { scale: 0.985 }, { scale: 1, duration: 0.7, ease: "back.out(3)", clearProps: "transform" });
    } else {
      inRoulette = false;
      attiva(finale);
    }
    bottone.disabled = false;
    strisce[finale].focus({ preventScroll: true });
  }

  // ---------- Scheda del gioco ----------
  let scheda = null;
  let aperta = null;
  let ultimoFocus = null;
  let animazioneScheda = null;
  let aggiuntaCronologia = false;

  function creaScheda() {
    scheda = document.createElement("div");
    scheda.id = "scheda-gioco";
    scheda.setAttribute("role", "dialog");
    scheda.setAttribute("aria-modal", "true");
    scheda.setAttribute("aria-labelledby", "scheda-titolo");
    document.body.append(scheda);
    scheda.addEventListener("click", e => {
      if (e.target.closest("[data-azione='chiudi']")) chiudiScheda();
    });
    addEventListener("keydown", e => {
      if (e.key === "Escape" && aperta) chiudiScheda();
    });
    addEventListener("popstate", () => {
      if (aperta && !location.hash.startsWith("#gioco-")) chiudiScheda({ dallaCronologia: true });
    });
  }

  function contenutoScheda(gm) {
    const persone = Object.entries(gm.orePersone).sort(([a], [b]) => a.localeCompare(b));
    const tot = totaleOre(gm);
    const massimo = Math.max(1, ...persone.map(([, h]) => h));
    // Chi ha giocato di più (solo dai dati di Steam, niente di inventato)
    const classifica = [...persone].sort(([, a], [, b]) => b - a);
    let inTesta = null;
    let sfida = "";
    if (classifica.length >= 2) {
      const scarto = classifica[0][1] - classifica[1][1];
      if (scarto < 0.5) sfida = "Siete praticamente pari";
      else {
        inTesta = classifica[0][0];
        sfida = `${nomeDi(inTesta)} è avanti di ${ore(scarto)} ore`;
      }
    }
    const voti = Object.entries(gm.scores || {}).filter(([, v]) => v != null);
    const etichette = [
      gm.status === "da-provare" ? "Da provare" : "Giocato insieme",
      gm.platform,
      gm.proposedBy ? `Proposto da ${gm.proposedBy}` : "",
      gm.targetPrice != null ? `Da comprare sotto ${ore(gm.targetPrice)} €` : "",
    ].filter(Boolean);

    return `
      <div class="scheda-fondo"></div>
      <div class="scheda-sfondo"></div>
      <button class="bottone bottone-vetro bottone-tondo scheda-chiudi" type="button" data-azione="chiudi" aria-label="Chiudi la scheda">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>
      </button>
      <div class="scheda-contenuto">
        <div class="scheda-testo">
          <div class="scheda-intestazione">
            <h2 class="scheda-titolo" id="scheda-titolo">${esc(gm.title)}</h2>
          </div>
          <div class="scheda-etichette">${etichette.map((t, i) => `<span${i === 0 ? ' class="stato"' : ""}>${esc(t)}</span>`).join("")}</div>
          ${tot != null ? `
          <div class="scheda-ore">
            <div class="scheda-totale"><strong data-conta="${tot}">${ore(tot)}</strong> ore giocate in totale</div>
            ${sfida ? `<p class="scheda-sfida">${esc(sfida)}</p>` : ""}
            ${persone.map(([who, h]) => `
              <div class="riga-ore${who === inTesta ? " in-testa" : ""}">
                <b>${esc(nomeDi(who))}</b>
                <div class="ore-traccia"><div class="ore-pieno" style="width:${(h / massimo) * 100}%"></div></div>
                <output>${ore(h)} ore</output>
              </div>`).join("")}
          </div>` : ""}
          ${voti.length ? `<div class="scheda-voti">${voti.map(([who, v]) => `<div><strong>${esc(v)}</strong>/10 da ${esc(nomeDi(who))}</div>`).join("")}</div>` : ""}
          ${gm.notes ? `<p class="scheda-note">${esc(gm.notes)}</p>` : ""}
          ${gm.tags?.length ? `<div class="tags">${gm.tags.map(t => `<span class="tag">${esc(t)}</span>`).join("")}</div>` : ""}
          <div class="scheda-azioni">
            ${gm.id != null ? `<a class="bottone" href="https://store.steampowered.com/app/${encodeURIComponent(gm.id)}/" target="_blank" rel="noopener">Apri su Steam
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7M8 7h9v9"/></svg></a>` : ""}
            <button class="bottone bottone-vetro" type="button" data-azione="chiudi">Torna alla lista</button>
          </div>
        </div>
        <div class="scheda-poster" data-flip-id="poster-aperto"><span class="scheda-mirino" aria-hidden="true"></span></div>
      </div>`;
  }

  function apriScheda(gm, origine, { cronologia = true } = {}) {
    if (!gm) return;
    if (!scheda) creaScheda();
    animazioneScheda?.kill();
    aperta = gm;
    ultimoFocus = document.activeElement;

    // Dove sta adesso la copertina cliccata (per farla "volare" nella scheda)
    let statoOrigine = null;
    if (anima() && Flip && origine?.isConnected) {
      origine.dataset.flipId = "poster-aperto";
      statoOrigine = Flip.getState(origine);
      delete origine.dataset.flipId;
    }

    scheda.innerHTML = contenutoScheda(gm);
    const poster = scheda.querySelector(".scheda-poster");
    poster.prepend(immagine(gm.poster, gm.orizzontale, ""));

    // Sfondo largo di Steam; se manca, la copertina sfocata
    const sfondo = scheda.querySelector(".scheda-sfondo");
    const prova = new Image();
    prova.onload = () => (sfondo.style.backgroundImage = `url("${prova.src}")`);
    prova.onerror = () => {
      if (gm.orizzontale && prova.src !== gm.orizzontale) {
        sfondo.style.filter = "blur(30px) brightness(0.8)";
        prova.src = gm.orizzontale;
      }
    };
    if (gm.sfondo) prova.src = gm.sfondo;

    // Logo del gioco al posto del titolo scritto, se esiste
    if (gm.logo) {
      const logo = new Image();
      logo.className = "scheda-logo";
      logo.alt = "";
      logo.onload = () => {
        const titolo = scheda.querySelector(".scheda-titolo");
        if (!titolo || aperta !== gm) return;
        titolo.classList.add("solo-lettori");
        titolo.before(logo);
        if (anima()) g.from(logo, { autoAlpha: 0, y: 16, duration: 0.6, ease: "power3.out" });
      };
      logo.src = gm.logo;
    }

    scheda.classList.add("aperta");
    document.documentElement.style.overflow = "hidden";
    for (const el of document.body.children) if (el !== scheda) el.inert = true;
    pausa("scheda", true);
    scheda.scrollTop = 0;
    scheda.querySelector(".scheda-chiudi").focus({ preventScroll: true });

    if (cronologia && !aggiuntaCronologia) {
      history.pushState({ gioco: gm.chiave }, "", `#gioco-${gm.chiave}`);
      aggiuntaCronologia = true;
    }

    if (!anima()) return;
    const tl = g.timeline();
    animazioneScheda = tl;
    tl.fromTo(scheda.querySelector(".scheda-fondo"), { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.35, ease: "power1.out" }, 0)
      .fromTo(sfondo, { autoAlpha: 0, scale: 1.08 }, { autoAlpha: 1, scale: 1, duration: 1.3, ease: "power2.out" }, 0.1)
      .from(".scheda-testo > *", { autoAlpha: 0, y: 26, duration: 0.65, ease: "power3.out", stagger: 0.07 }, 0.3)
      .from(".scheda-chiudi", { autoAlpha: 0, scale: 0.8, duration: 0.4, ease: "back.out(2)" }, 0.4)
      .from(".ore-pieno", { scaleX: 0, duration: 1.1, ease: "power3.out", stagger: 0.12 }, 0.6);

    const numero = scheda.querySelector("[data-conta]");
    if (numero) {
      const conta = { v: 0 };
      tl.to(conta, { v: +numero.dataset.conta, duration: 1.2, ease: "power2.out", onUpdate: () => (numero.textContent = ore(Math.round(conta.v * 10) / 10)) }, 0.5);
    }

    if (statoOrigine && poster.offsetWidth) {
      Flip.from(statoOrigine, { targets: poster, duration: 0.85, ease: "power3.inOut", absolute: true, scale: true, zIndex: 3 });
    } else {
      tl.from(poster, { autoAlpha: 0, y: 30, scale: 0.96, duration: 0.8, ease: "power3.out" }, 0.25);
    }
  }

  function chiudiScheda({ dallaCronologia = false } = {}) {
    if (!aperta) return;
    aperta = null;
    animazioneScheda?.kill();
    const fine = () => {
      if (aperta) return; // nel frattempo se n'è aperta un'altra
      scheda.classList.remove("aperta");
      scheda.innerHTML = "";
      g?.set(scheda, { clearProps: "all" });
    };
    document.documentElement.style.overflow = "";
    for (const el of document.body.children) el.inert = false;
    pausa("scheda", false);
    ultimoFocus?.focus?.({ preventScroll: true });
    // Toglie "#gioco-..." dall'indirizzo: con Indietro se l'avevamo aggiunto noi,
    // altrimenti (link diretto) senza uscire dal sito
    if (aggiuntaCronologia && !dallaCronologia) history.back();
    else if (location.hash.startsWith("#gioco-")) history.replaceState(null, "", location.pathname + location.search);
    aggiuntaCronologia = false;

    if (!anima()) return fine();
    animazioneScheda = g.timeline({ onComplete: fine })
      .to(scheda.querySelectorAll(".scheda-contenuto, .scheda-chiudi"), { autoAlpha: 0, y: 14, duration: 0.25, ease: "power2.in" }, 0)
      .to(scheda, { autoAlpha: 0, duration: 0.35, ease: "power1.inOut" }, 0.1);
  }

  // Copertine della lista: clic, Invio o spazio aprono la scheda
  function giocoDaScheda(card) {
    const titolo = card.dataset.flipId;
    return giochi.find(gm => String(gm.title).trim() === titolo);
  }
  view.addEventListener("click", e => {
    const card = e.target.closest(".card.poster");
    if (!card || e.target.closest("a")) return;
    apriScheda(giocoDaScheda(card), card.querySelector("img"));
  });
  view.addEventListener("keydown", e => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const card = e.target.closest(".card.poster");
    if (!card || e.target !== card) return;
    e.preventDefault();
    apriScheda(giocoDaScheda(card), card.querySelector("img"));
  });

  // ---------- Avvio ----------
  caricaGiochi().then(lista => {
    giochi = lista;
    costruisciVetrina();
    // Link diretto a un gioco (es. ...#gioco-291550)
    const m = location.hash.match(/^#gioco-(.+)$/);
    if (m) {
      const gm = giochi.find(x => x.chiave === decodeURIComponent(m[1]));
      if (gm) apriScheda(gm, null, { cronologia: false });
    }
  });
})();
