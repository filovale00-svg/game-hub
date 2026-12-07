// Game Hub: effetti grafici (cura di Forna).
// Solo aspetto e movimento: non legge e non cambia i dati, che restano compito di app.js.
// Usa GSAP (gratuito, caricato in index.html) per le animazioni. Se GSAP o questo file
// non si caricano, il sito funziona lo stesso, solo senza movimento.
//
// - i giochi diventano copertine verticali (immagine "library" di Steam, se esiste)
// - "pillola" che scivola sotto la sezione attiva
// - entrata delle copertine quando si apre la pagina o si cambia sezione,
//   e quelle più in basso compaiono man mano che si scorre (ScrollTrigger)
// - mentre cerchi, le copertine scivolano al loro nuovo posto (GSAP Flip)
// - copertine che si inclinano appena seguendo il mouse
// - sfondo che prende i colori della copertina sotto il mouse
// - intestazione che si compatta quando si scorre
// Chi ha attivato "riduci animazioni" nel sistema vede una versione ferma.

(() => {
  const g = window.gsap;
  const Flip = window.Flip;
  const Scroll = window.ScrollTrigger;
  if (g) g.registerPlugin(...[Flip, Scroll].filter(Boolean));

  const calma = matchMedia("(prefers-reduced-motion: reduce)");
  const mouse = matchMedia("(hover: hover) and (pointer: fine)");
  const anima = () => g && !calma.matches;
  const view = document.getElementById("view");
  const tabs = document.getElementById("tabs");
  const search = document.getElementById("search");
  const SEZIONI_GIOCHI = ["played", "wishlist"];

  const sezioneAttiva = () => tabs.querySelector("button.active")?.dataset.tab || "";

  // ---------- Copertine verticali ----------
  // app.js mette la copertina orizzontale di Steam (header.jpg). Qui proviamo
  // quella verticale dello stesso gioco; se non c'è, teniamo l'orizzontale
  // con uno sfondo sfocato dietro.
  function preparaSchede() {
    view.dataset.sezione = sezioneAttiva();
    if (!SEZIONI_GIOCHI.includes(view.dataset.sezione)) return;
    for (const card of view.querySelectorAll(".card:not(.poster)")) {
      card.classList.add("poster");
      const titolo = card.querySelector("h3");
      if (titolo) {
        card.dataset.flipId = titolo.textContent.trim();
        // Si apre con un clic o con Invio (la scheda la gestisce vetrina.js)
        card.tabIndex = 0;
        card.setAttribute("role", "button");
        card.setAttribute("aria-label", `${card.dataset.flipId}: apri la scheda`);
      }

      // Titolo, ore, note e tag in un pannello di vetro
      const info = document.createElement("div");
      info.className = "info";
      for (const el of [...card.children]) if (!el.matches("img")) info.append(el);
      card.append(info);

      // Copertina disegnata col titolo: si vede solo se l'immagine manca (lo decide lo stile)
      const vuota = document.createElement("span");
      vuota.className = "copertina-vuota";
      vuota.setAttribute("aria-hidden", "true");
      vuota.textContent = card.dataset.flipId || "";
      card.prepend(vuota);

      const img = card.querySelector("img.thumb");
      if (!img) continue;
      const originale = img.getAttribute("src");
      if (!/\/header\.jpg(\?|$)/.test(originale)) {
        usaOrizzontale(card, img, originale);
        continue;
      }
      img.onerror = () => {
        // Nemmeno l'orizzontale? Allora resta il riquadro "senza copertina"
        img.onerror = () => {
          img.remove();
          card.querySelector(".sfondo-sfocato")?.remove();
          card.classList.remove("orizzontale");
        };
        img.src = originale;
        usaOrizzontale(card, img, originale);
      };
      img.src = originale.replace(/header\.jpg/, "library_600x900.jpg");
    }
  }

  function usaOrizzontale(card, img, src) {
    card.classList.add("orizzontale");
    const sfondo = document.createElement("span");
    sfondo.className = "sfondo-sfocato";
    sfondo.style.backgroundImage = `url("${src.replace(/"/g, "%22")}")`;
    card.prepend(sfondo);
  }

  // ---------- Pillola sotto la sezione attiva ----------
  const pillola = document.createElement("span");
  pillola.className = "indicatore";
  pillola.setAttribute("aria-hidden", "true");
  tabs.prepend(pillola);
  tabs.classList.add("con-indicatore");

  function spostaPillola(subito) {
    const attivo = tabs.querySelector("button.active");
    if (!attivo) return;
    const pos = { x: attivo.offsetLeft, width: attivo.offsetWidth };
    if (subito || !anima()) {
      pillola.style.width = pos.width + "px";
      pillola.style.transform = `translateX(${pos.x}px)`;
    } else {
      g.to(pillola, { x: pos.x, width: pos.width, duration: 0.45, ease: "power3.out", overwrite: true });
    }
    if (tabs.scrollWidth > tabs.clientWidth) {
      attivo.scrollIntoView({ block: "nearest", inline: "center", behavior: anima() ? "smooth" : "auto" });
    }
  }
  spostaPillola(true);
  addEventListener("resize", () => spostaPillola(true));
  document.fonts?.ready.then(() => spostaPillola(true));

  // ---------- Cambio di sezione, ricerca e entrata ----------
  let prossimaEntrata = true; // all'apertura della pagina e a ogni cambio di sezione
  let statoFlip = null;

  new MutationObserver(() => {
    spostaPillola();
    prossimaEntrata = true;
    statoFlip = null;
    // Se la lista è già stata scorsa, si torna al suo inizio (sotto la vetrina)
    const inizioLista = view.getBoundingClientRect().top + window.scrollY - (barra?.offsetHeight || 0) - 10;
    if (window.scrollY > inizioLista) window.scrollTo({ top: inizioLista, behavior: anima() ? "smooth" : "auto" });
  }).observe(tabs, { subtree: true, attributes: true, attributeFilter: ["class"] });

  // Prima che app.js ridisegni la lista per la ricerca, ci segniamo dove stavano le copertine
  search.addEventListener("input", () => {
    if (anima() && Flip) statoFlip = Flip.getState(view.querySelectorAll(".card[data-flip-id]"));
  });

  let comparse = [];
  function entrata(schede) {
    comparse.forEach(t => t.kill());
    comparse = [];
    const visibili = schede.filter(el => el.getBoundingClientRect().top < innerHeight);
    const sotto = schede.filter(el => !visibili.includes(el));
    g.from(visibili, {
      autoAlpha: 0,
      y: 18,
      duration: 0.5,
      ease: "power3.out",
      stagger: 0.03,
      clearProps: "opacity,visibility,transform",
    });
    // Le copertine più in basso salgono al loro posto quando arrivano sullo schermo
    if (!Scroll || !sotto.length) return;
    g.set(sotto, { autoAlpha: 0, y: 34 });
    comparse = Scroll.batch(sotto, {
      start: "top 92%",
      once: true,
      onEnter: els => g.to(els, {
        autoAlpha: 1,
        y: 0,
        duration: 0.8,
        ease: "expo.out",
        stagger: 0.06,
        overwrite: true,
        clearProps: "opacity,visibility,transform",
      }),
    });
  }

  // ---------- Lista vuota: un mirino e due parole su cosa fare ----------
  const AIUTO = {
    played: "I giochi che abbiamo provato finiscono qui.",
    wishlist: "Proponi un gioco e lo mettiamo qui.",
    deals: "Quando troviamo un prezzo buono lo segniamo qui.",
    archive: "Guide, link e immagini da tenere finiscono qui.",
  };
  const ICONA_VUOTA = `<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4"/><rect x="9.5" y="9.5" width="5" height="5" rx="0.6" fill="currentColor" stroke="none"/></svg>`;
  function decoraVuoto() {
    const vuoto = view.querySelector(".empty:not(.decorato)");
    if (!vuoto) return;
    vuoto.classList.add("decorato");
    const cercato = search.value.trim();
    const testo = cercato ? `Nessun risultato per “${cercato}”. Prova con un'altra parola.` : AIUTO[sezioneAttiva()];
    vuoto.insertAdjacentHTML("afterbegin", ICONA_VUOTA);
    if (testo) {
      const aiuto = document.createElement("span");
      aiuto.className = "empty-aiuto";
      aiuto.textContent = testo;
      vuoto.append(aiuto);
    }
  }

  // app.js ha appena ridisegnato la lista (succede prima che lo schermo si aggiorni)
  const quandoCambiaLista = () => {
    preparaSchede();
    decoraVuoto();
    if (!anima()) return;
    const schede = [...view.querySelectorAll(".card, .empty")];
    if (prossimaEntrata) {
      prossimaEntrata = false;
      entrata(schede);
    } else if (statoFlip) {
      Flip.from(statoFlip, {
        targets: schede,
        duration: 0.45,
        ease: "power2.inOut",
        onEnter: els => g.fromTo(els, { autoAlpha: 0, scale: 0.94 }, { autoAlpha: 1, scale: 1, duration: 0.3 }),
      });
      statoFlip = null;
    }
  };
  new MutationObserver(quandoCambiaLista).observe(view, { childList: true });
  // Se app.js ha già disegnato la lista prima che questo file arrivasse
  if (view.children.length) quandoCambiaLista();

  // Entrata dell'intestazione, una volta sola all'apertura
  if (anima()) {
    g.from([".top h1", ".top .sub", ".barra"], {
      autoAlpha: 0,
      y: 12,
      duration: 0.6,
      ease: "power3.out",
      stagger: 0.06,
      clearProps: "opacity,visibility,transform",
    });
  }

  // ---------- Barra in vetro quando resta attaccata in alto ----------
  const barra = document.querySelector(".barra");
  function controllaScorrimento() {
    document.body.classList.toggle("scorrendo", !!barra && barra.getBoundingClientRect().top <= 0.5);
  }
  addEventListener("scroll", controllaScorrimento, { passive: true });
  controllaScorrimento();

  // ---------- Sfondo con i colori della copertina ----------
  const ambiente = document.createElement("div");
  ambiente.id = "ambiente";
  ambiente.setAttribute("aria-hidden", "true");
  const strati = [new Image(), new Image()];
  strati.forEach(img => { img.alt = ""; img.decoding = "async"; ambiente.append(img); });
  document.body.prepend(ambiente);
  let stratoAttivo = 0;
  let copertinaAttuale = "";
  let timerUscita = 0;

  function mostraCopertina(src) {
    clearTimeout(timerUscita);
    if (!src || src === copertinaAttuale) return;
    copertinaAttuale = src;
    const prossimo = strati[1 - stratoAttivo];
    const precedente = strati[stratoAttivo];
    prossimo.onload = () => {
      if (copertinaAttuale !== src) return;
      prossimo.classList.add("visibile");
      precedente.classList.remove("visibile");
      stratoAttivo = 1 - stratoAttivo;
    };
    prossimo.src = src;
  }
  // La vetrina può indicare la copertina "di riposo" (quella del gioco in evidenza)
  let copertinaRiposo = "";
  function nascondiCopertina() {
    clearTimeout(timerUscita);
    timerUscita = setTimeout(() => {
      if (copertinaRiposo) return mostraCopertina(copertinaRiposo);
      copertinaAttuale = "";
      strati.forEach(img => img.classList.remove("visibile"));
    }, 400);
  }
  window.GameHubEffetti = {
    sfondoPredefinito(src) {
      copertinaRiposo = src || "";
      if (!schedaAttiva) mostraCopertina(copertinaRiposo);
    },
  };

  // ---------- Inclinazione leggera delle copertine ----------
  const MAX_GRADI = 4;
  let schedaAttiva = null;
  let ruotaX = null;
  let ruotaY = null;

  function lasciaScheda() {
    if (!schedaAttiva) return;
    if (anima()) g.to(schedaAttiva, { rotationX: 0, rotationY: 0, duration: 0.6, ease: "power3.out" });
    schedaAttiva = null;
  }

  view.addEventListener("pointermove", e => {
    if (e.pointerType !== "mouse") return;
    const scheda = e.target.closest(".card.poster");
    if (scheda !== schedaAttiva) {
      lasciaScheda();
      if (!scheda) return nascondiCopertina();
      schedaAttiva = scheda;
      const img = scheda.querySelector("img.thumb");
      if (img && img.complete && img.naturalWidth) mostraCopertina(img.currentSrc || img.src);
      else nascondiCopertina();
      if (anima() && mouse.matches) {
        g.set(scheda, { transformPerspective: 900 });
        ruotaX = g.quickTo(scheda, "rotationX", { duration: 0.5, ease: "power3.out" });
        ruotaY = g.quickTo(scheda, "rotationY", { duration: 0.5, ease: "power3.out" });
      }
    }
    if (!scheda) return;
    const r = scheda.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    scheda.style.setProperty("--mx", (x * 100).toFixed(1) + "%");
    scheda.style.setProperty("--my", (y * 100).toFixed(1) + "%");
    if (ruotaX && anima() && mouse.matches) {
      ruotaY((x - 0.5) * 2 * MAX_GRADI);
      ruotaX((0.5 - y) * 2 * MAX_GRADI);
    }
  });

  view.addEventListener("pointerleave", () => {
    lasciaScheda();
    nascondiCopertina();
  });

  // ---------- Copertine che compaiono quando l'immagine è pronta ----------
  // Finché l'immagine arriva si vede un riflesso che scorre (CSS), poi la copertina sfuma dentro
  function segnaCaricate() {
    for (const img of view.querySelectorAll(".card.poster img.thumb:not(.pronta)")) {
      if (img.complete && img.naturalWidth) img.classList.add("pronta");
      else img.addEventListener("load", () => img.classList.add("pronta"), { once: true });
    }
  }
  new MutationObserver(segnaCaricate).observe(view, { childList: true });
  segnaCaricate();

  // ---------- Il sito reagisce al mouse ----------
  // Pochi effetti, tutti molto leggeri:
  // - luce morbida che segue il cursore su copertine, schede e vetrina (con bordo che si accende)
  // - profondità: dentro la copertina immagine e pannello si spostano in direzioni opposte
  // - alcuni bottoni si avvicinano appena al cursore ("magnetici")
  // - una luce dorata quasi invisibile accarezza le superfici di vetro, e lo sfondo si sposta un poco
  // Sul telefono non c'è il mouse: lì valgono le risposte al tocco del CSS.
  const SUPERFICI = ".card, .striscia.attiva, .scheda-poster";
  const MAGNETI = ".bottone-dado, .vetrina-frecce .bottone, .torna-stanza, .scheda-chiudi, .scheda-azioni .bottone";
  let evento = null, rafMouse = 0, superficie = null;
  const spinte = new Map();

  function riflessoDi(el) {
    let r = el.querySelector(":scope > .riflesso");
    if (!r) {
      r = document.createElement("span");
      r.className = "riflesso";
      r.setAttribute("aria-hidden", "true");
      el.append(r);
    }
    return r;
  }
  function lasciaSuperficie() {
    if (!superficie) return;
    superficie.classList.remove("illuminata");
    superficie.style.setProperty("--nx", 0);
    superficie.style.setProperty("--ny", 0);
    superficie = null;
  }
  function aggiornaMouse() {
    rafMouse = 0;
    const e = evento;
    const radiceStile = document.documentElement.style;
    radiceStile.setProperty("--cx", `${e.clientX}px`);
    radiceStile.setProperty("--cy", `${e.clientY}px`);
    radiceStile.setProperty("--pnx", ((e.clientX / innerWidth) * 2 - 1).toFixed(3));
    radiceStile.setProperty("--pny", ((e.clientY / innerHeight) * 2 - 1).toFixed(3));

    const el = e.target.closest?.(SUPERFICI);
    if (el !== superficie) {
      lasciaSuperficie();
      if (el) { riflessoDi(el); el.classList.add("illuminata"); superficie = el; }
    }
    if (superficie) {
      const r = superficie.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      superficie.style.setProperty("--mx", `${(x * 100).toFixed(1)}%`);
      superficie.style.setProperty("--my", `${(y * 100).toFixed(1)}%`);
      superficie.style.setProperty("--nx", ((x - 0.5) * 2).toFixed(3));
      superficie.style.setProperty("--ny", ((y - 0.5) * 2).toFixed(3));
    }

    // Bottoni magnetici: si avvicinano di pochi pixel quando il cursore è vicino
    for (const b of document.querySelectorAll(MAGNETI)) {
      const r = b.getBoundingClientRect();
      if (!r.width || r.bottom < 0 || r.top > innerHeight) continue;
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const dx = e.clientX - cx, dy = e.clientY - cy;
      const raggio = Math.max(r.width, r.height) / 2 + 36;
      const dentro = Math.hypot(dx, dy) < raggio;
      let s = spinte.get(b);
      if (!s) {
        s = { x: g.quickTo(b, "x", { duration: 0.5, ease: "power3.out" }), y: g.quickTo(b, "y", { duration: 0.5, ease: "power3.out" }), attivo: false };
        spinte.set(b, s);
      }
      // L'anello di luce del dado guarda verso il cursore (0° = in alto, in senso orario)
      if (b.classList.contains("bottone-dado")) b.style.setProperty("--ang", `${(Math.atan2(dx, -dy) * 180 / Math.PI).toFixed(1)}deg`);
      if (dentro) { s.x(dx * 0.22); s.y(dy * 0.28); s.attivo = true; }
      else if (s.attivo) { s.attivo = false; g.to(b, { x: 0, y: 0, duration: 0.7, ease: "elastic.out(1, 0.45)", overwrite: "auto" }); }
    }
  }
  // Quando tiri il dado l'anello gira insieme alla ruota della vetrina:
  // parte veloce, continua finché la ruota gira (il bottone resta "disabled") e rallenta con lei
  document.addEventListener("click", e => {
    const dado = e.target.closest?.(".bottone-dado");
    if (!g || !dado || calma.matches || dado.classList.contains("lancio")) return;
    const giro = { a: 0 };
    const scrivi = () => dado.style.setProperty("--giro", `${giro.a.toFixed(1)}deg`);
    dado.classList.add("lancio");
    const corsa = g.to(giro, { a: "+=360", duration: 0.55, ease: "none", repeat: -1, onUpdate: scrivi });
    g.fromTo(corsa, { timeScale: 0.2 }, { timeScale: 1, duration: 0.35, ease: "power2.out" });
    const ferma = () => {
      corsa.kill();
      // si ferma al giro intero successivo, così l'arco torna dov'era senza scatti
      // la frenata parte alla stessa velocità della corsa (power3.out parte a 3 × distanza / durata)
      const arrivo = Math.ceil((giro.a + 180) / 360) * 360;
      g.to(giro, {
        a: arrivo, duration: (3 * (arrivo - giro.a)) / (360 / 0.55), ease: "power3.out", onUpdate: scrivi,
        onComplete: () => { dado.classList.remove("lancio"); dado.style.removeProperty("--giro"); },
      });
    };
    // la vetrina riabilita il bottone quando la ruota si ferma
    const guarda = new MutationObserver(() => { if (!dado.disabled) { guarda.disconnect(); ferma(); } });
    guarda.observe(dado, { attributes: true, attributeFilter: ["disabled"] });
    setTimeout(() => { if (!dado.disabled && dado.classList.contains("lancio") && corsa.isActive()) { guarda.disconnect(); ferma(); } }, 120);
  });
  if (g && mouse.matches) {
    document.addEventListener("pointermove", e => {
      if (e.pointerType !== "mouse" || calma.matches || document.documentElement.classList.contains("con-stanza")) return;
      evento = e;
      if (!rafMouse) rafMouse = requestAnimationFrame(aggiornaMouse);
    }, { passive: true });
    document.addEventListener("pointerleave", lasciaSuperficie);
    document.documentElement.classList.add("con-mouse");
  }
})();
