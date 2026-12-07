// Game Hub: l'ingresso nella gaming room (cura di Forna).
//
// Come funziona, in breve:
// 1. All'apertura si vede la stanza intera. La stanza è fatta in Blender: luci e ombre sono
//    già "cotte" nelle immagini della cartella stanza/, così il browser non deve calcolarle
//    e la scena resta fluida anche su computer normali.
//    Ci sono quattro "strati" di luce: notte, giorno, lampada da scrivania e LED. Il sito li
//    mescola secondo l'ora del dispositivo (o quella scelta nel pannello), con passaggi graduali.
// 2. Cliccando (o con Invio, o scorrendo) la telecamera si avvicina alla scrivania fino al monitor.
//    "Allontanati" (o Esc, o scorrere in su) la riporta indietro.
// 3. Il monitor mostra la schermata di accesso. La password è solo scenografica: è scritta
//    sullo schermo stesso e non protegge niente. Non ci sono chiavi o segreti in questo file.
// 4. Dopo l'accesso la luce dello schermo riempie la finestra e appare il sito.
//
// Nella stanza si può cliccare la lampada (accende/spegne) e il PC (ventole al massimo).
// Se il 3D non va (browser vecchio, computer lento, file che non si caricano) si vede una foto
// della stanza e si entra lo stesso. Il link diretto a un gioco (#gioco-...) salta la stanza.
// Usa Three.js e GSAP da CDN (vedi index.html). Legge data/ solo per le copertine dei quadri.

import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { BokehPass } from "three/addons/postprocessing/BokehPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

const radice = document.documentElement;
const g = window.gsap;
const calma = matchMedia("(prefers-reduced-motion: reduce)").matches;
const telefono = matchMedia("(max-width: 760px), (pointer: coarse)").matches;
const conMouse = matchMedia("(hover: hover) and (pointer: fine)").matches;
const CARTELLA = "stanza/";
const CDN = "https://cdn.cloudflare.steamstatic.com/steam/apps/";
const PASSWORD = "gamehub"; // finta, mostrata a schermo: serve solo alla scena
const mostraSubito = radice.classList.contains("con-stanza");

// ---------- Personalizzazione (salvata solo in questo browser) ----------
const SALVATAGGIO = "gamehub-stanza-v3";
const PREDEFINITE = { led: "borgogna", forzaLed: 1, luce: 1, effetto: "respiro", ora: "auto", lampada: true };
let scelte = { ...PREDEFINITE };
try { scelte = { ...PREDEFINITE, ...JSON.parse(localStorage.getItem(SALVATAGGIO) || "{}") }; } catch {}
const COLORI_LED = {
  borgogna: ["Borgogna", "#ff1430"],
  oro: ["Oro", "#ffa630"],
  bianco: ["Bianco caldo", "#fff0e0"],
  ciano: ["Ciano", "#1ee0ff"],
  viola: ["Viola", "#8a4dff"],
};
const EFFETTI = { fisso: "Fisso", respiro: "Respiro", onda: "Onda" };
const MOMENTI = { auto: "Automatica", giorno: "Giorno", pomeriggio: "Pomeriggio", sera: "Sera", notte: "Notte" };
const ORA_MOMENTO = { giorno: 12, pomeriggio: 16.2, sera: 20.2, notte: 1 };

// ---------- Luce secondo l'ora ----------
// [ora, quanto giorno (0-1), tinta r, g, b, luce della sera/notte]
const ORE = [
  [0, 0, 0.93, 0.95, 1.05, 0.82],
  [5.5, 0, 0.93, 0.95, 1.05, 0.82],
  [7.5, 0.85, 1.04, 0.99, 0.93, 1],
  [9, 1, 1, 1, 1, 1],
  [14, 1, 1, 1, 1, 1],
  [16.2, 0.82, 1.08, 0.99, 0.87, 1],
  [17.6, 0.32, 1.07, 0.97, 0.88, 1],
  [18.6, 0, 1.02, 0.99, 0.97, 1],
  [22.5, 0, 0.96, 0.97, 1.02, 0.9],
  [24, 0, 0.93, 0.95, 1.05, 0.82],
];
function luceDellOra(h) {
  let i = 0;
  while (i < ORE.length - 2 && h >= ORE[i + 1][0]) i++;
  const [a, b] = [ORE[i], ORE[i + 1]];
  const t = THREE.MathUtils.smoothstep(h, a[0], b[0]);
  return a.map((v, k) => v + (b[k] - v) * t);
}
const oraAdesso = () => { const d = new Date(); return d.getHours() + d.getMinutes() / 60; };
const oraScelta = () => (scelte.ora === "auto" ? oraAdesso() : ORA_MOMENTO[scelte.ora]);
function nomeMomento(h) {
  if (h >= 6 && h < 14) return "giorno";
  if (h >= 14 && h < 18) return "pomeriggio";
  if (h >= 18 && h < 22) return "sera";
  return "notte";
}
const giornoIniziale = luceDellOra(oraScelta())[1];

// ---------- Icone (disegnate qui, stessa linea per tutte) ----------
const svg = (d, extra = "") => `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${d}</svg>`;
const ICONE = {
  giorno: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
  pomeriggio: svg('<path d="M17 18a5 5 0 0 0-10 0"/><path d="M12 9v2M4.2 10.2l1.4 1.4M2 18h2M20 18h2M18.4 11.6l1.4-1.4M22 22H2"/>'),
  sera: svg('<path d="M17 18a5 5 0 0 0-10 0"/><path d="M12 2v7M8 6l4 3 4-3M2 18h2M20 18h2M22 22H2"/>'),
  notte: svg('<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>'),
  lampada: svg('<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z"/>'),
  regola: svg('<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>'),
  indietro: svg('<path d="M19 12H5M11 6l-6 6 6 6"/>'),
  avanti: svg('<path d="M5 12h14M13 6l6 6-6 6"/>'),
  chiudi: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
  mescola: svg('<path d="M3 7h3.5c2.5 0 3.7 1.3 5 4s2.5 4 5 4H21M3 17h3.5c1.2 0 2.1-.3 2.9-1M14.6 8c.8-.7 1.7-1 2.9-1H21M18 4l3 3-3 3M18 14l3 3-3 3"/>'),
};

// ---------- Struttura della pagina ----------
const stanza = document.createElement("section");
stanza.id = "stanza";
stanza.setAttribute("aria-label", "Ingresso di Game Hub: la nostra gaming room");
const scelteBottoni = (gruppo, voci, extra = () => "") => Object.entries(voci).map(([k, nome]) =>
  `<button type="button" class="stanza-scelta" data-${gruppo}="${k}" aria-pressed="false">${extra(k)}${nome}</button>`).join("");
stanza.innerHTML = `
  <img class="stanza-anteprima" src="${CARTELLA}${giornoIniziale > 0.5 ? "anteprima_giorno" : "anteprima"}.webp" alt="" aria-hidden="true" decoding="async">
  <canvas class="stanza-tela" aria-hidden="true"></canvas>
  <div class="hud" data-fase="carica">
    <div class="hud-cornici" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
    <div class="hud-alto">
      <div class="stanza-marchio">Game Hub</div>
      <div class="hud-ora" title="La luce della stanza segue quest'ora"><span class="hud-ora-icona"></span><span class="hud-ora-nome"></span><span class="hud-ora-tempo"></span></div>
      <button class="stanza-salta" type="button" data-azione="salta">Entra senza animazione</button>
    </div>
    <div class="hud-etichetta" aria-hidden="true"></div>
    <div class="stanza-carica" role="status"><span></span>Accendo la stanza…</div>
    <div class="stanza-fondo-comandi">
      <p class="stanza-suggerimento">${telefono ? "Tocca la stanza o il monitor" : "Clicca il monitor"} per avvicinarti al PC</p>
      <div class="hud-dock">
        <span class="hud-luce" aria-hidden="true"></span>
        <button class="hud-primario solo-stanza" type="button" data-azione="avvicina">Avvicinati al PC${conMouse ? '<kbd>Invio</kbd>' : ""}</button>
        <button class="hud-primario hud-indietro solo-monitor" type="button" data-azione="allontana">${ICONE.indietro}Allontanati${conMouse ? '<kbd>Esc</kbd>' : ""}</button>
        <span class="hud-separa solo-stanza" aria-hidden="true"></span>
        <button class="hud-icona solo-stanza" type="button" data-azione="lampada" aria-pressed="true" title="Lampada da scrivania">${ICONE.lampada}<span class="visually-hidden">Lampada da scrivania</span></button>
        <button class="hud-icona solo-stanza" type="button" data-azione="personalizza" aria-expanded="false" aria-controls="stanza-pannello" title="Personalizza la stanza">${ICONE.regola}<span class="visually-hidden">Personalizza la stanza</span></button>
      </div>
    </div>
  </div>
  <form class="stanza-accesso" autocomplete="off" hidden>
    <div class="accesso-scheda">
      <span class="accesso-icona" aria-hidden="true"></span>
      <p class="accesso-saluto">Bentornato nella gaming room</p>
      <h2 class="accesso-titolo">Game Hub</h2>
      <label class="accesso-campo">
        <span class="visually-hidden">Password</span>
        <input type="password" name="password" placeholder="Password" spellcheck="false" autocapitalize="off" enterkeyhint="go">
        <button type="submit" aria-label="Accedi">${ICONE.avanti}</button>
      </label>
      <p class="accesso-aiuto" aria-live="polite">Suggerimento: la password è <b>${PASSWORD}</b></p>
    </div>
  </form>
  <div class="stanza-lampo" aria-hidden="true"></div>
  <aside class="stanza-pannello" id="stanza-pannello" aria-label="Personalizza la stanza" hidden>
    <div class="stanza-pannello-testa">
      <h2>La tua stanza</h2>
      <button class="hud-icona hud-icona-piccola" type="button" data-azione="chiudi-pannello" aria-label="Chiudi">${ICONE.chiudi}</button>
    </div>
    <section class="pannello-sezione">
      <h3>Atmosfera</h3>
      <fieldset class="stanza-gruppo">
        <legend>Ora del giorno</legend>
        <div class="stanza-scelte">${scelteBottoni("ora", MOMENTI)}</div>
      </fieldset>
      <label class="stanza-interruttore">
        <span>Lampada da scrivania</span>
        <input type="checkbox" data-interruttore="lampada" role="switch">
        <i aria-hidden="true"></i>
      </label>
      <label class="stanza-gruppo stanza-cursore">
        <span>Luce della stanza</span>
        <input type="range" min="0.45" max="1.3" step="0.05" data-cursore="luce">
      </label>
    </section>
    <section class="pannello-sezione">
      <h3>RGB</h3>
      <fieldset class="stanza-gruppo">
        <legend>Colore dei LED</legend>
        <div class="stanza-scelte">${scelteBottoni("led", Object.fromEntries(Object.entries(COLORI_LED).map(([k, v]) => [k, v[0]])),
          k => `<span class="campione" style="--c:${COLORI_LED[k][1]}"></span>`)}</div>
      </fieldset>
      <fieldset class="stanza-gruppo">
        <legend>Effetto</legend>
        <div class="stanza-scelte">${scelteBottoni("effetto", EFFETTI)}</div>
      </fieldset>
      <label class="stanza-gruppo stanza-cursore">
        <span>Intensità dei LED</span>
        <input type="range" min="0" max="1.6" step="0.05" data-cursore="forzaLed">
      </label>
    </section>
    <section class="pannello-sezione">
      <h3>Decorazioni</h3>
      <button class="stanza-azione" type="button" data-azione="quadri">${ICONE.mescola}Cambia le copertine nei quadri</button>
    </section>
    <button class="stanza-ripristina" type="button" data-azione="ripristina">Torna alla stanza di partenza</button>
  </aside>`;
document.body.append(stanza);
if (!mostraSubito) stanza.hidden = true;

const $ = s => stanza.querySelector(s);
const tela = $(".stanza-tela");
const hud = $(".hud");
const dock = $(".hud-dock");
const etichetta = $(".hud-etichetta");
const accesso = $(".stanza-accesso");
const campo = accesso.querySelector("input");
const aiuto = $(".accesso-aiuto");
const lampo = $(".stanza-lampo");
const pannello = $(".stanza-pannello");

// fase: "carica" -> "stanza" -> "volo" -> "monitor" -> "entra" -> "dentro" (e "volo" anche all'indietro)
let fase = "carica";
let modoRiserva = false;   // true quando si usa la foto al posto del 3D
const impostaFase = f => { fase = f; hud.dataset.fase = f; };

// ---------- 3D ----------
let renderer, scene, camera, composer, bloom, bokeh, dati;
const uniformi = {
  coloreLed: { value: new THREE.Color(COLORI_LED[scelte.led]?.[1] || COLORI_LED.borgogna[1]) },
  forzaLed: { value: scelte.forzaLed },
  luce: { value: scelte.luce },
  respiro: { value: 1 },
  giornoW: { value: giornoIniziale },
  lampadaW: { value: scelte.lampada ? 1 : 0 },
  tinta: { value: new THREE.Vector3(1, 1, 1) },
};
// valori verso cui la luce scivola piano (così ogni cambio è graduale)
const meta = { giorno: giornoIniziale, tinta: new THREE.Vector3(1, 1, 1), notte: 1, lampada: uniformi.lampadaW.value };
let lucNotte = 1;
const extraLed = { v: 1 };
const pale = [];
let schermoMesh = null;
const posterMat = [];

// Materiale "cotto": i quattro strati di luce mescolati qui, così ora, lampada e colore dei LED cambiano dal vivo
function materialeCotto(t) {
  return new THREE.ShaderMaterial({
    uniforms: { base: { value: t.base }, led: { value: t.led }, lampada: { value: t.lampada }, giorno: { value: t.giorno }, ...uniformi },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform sampler2D base; uniform sampler2D led; uniform sampler2D lampada; uniform sampler2D giorno;
      uniform vec3 coloreLed; uniform float forzaLed; uniform float luce; uniform float respiro;
      uniform float giornoW; uniform float lampadaW; uniform vec3 tinta;
      varying vec2 vUv;
      void main(){
        vec3 lp = texture2D(lampada, vUv).rgb * lampadaW * 1.5;
        vec3 notte = (texture2D(base, vUv).rgb + lp) * luce;
        vec3 di = texture2D(giorno, vUv).rgb * luce + lp * 0.35;
        vec3 l = texture2D(led, vUv).rgb * coloreLed * forzaLed * respiro * (1.0 - giornoW * 0.6);
        gl_FragColor = vec4(mix(notte, di, giornoW) * tinta + l, 1.0);
      }`,
  });
}

// ---------- Schermo del monitor: disegnato in una tela ----------
const telaSchermo = document.createElement("canvas");
telaSchermo.width = 1280;
telaSchermo.height = 720;
const ctx = telaSchermo.getContext("2d");
let trameSchermo = null;
let schermoSopra = false;
function disegnaSchermo() {
  const w = telaSchermo.width, h = telaSchermo.height;
  const monitor = fase === "monitor" || fase === "entra";
  const fondo = ctx.createRadialGradient(w * 0.5, h * 0.62, 40, w * 0.5, h * 0.5, w * 0.7);
  fondo.addColorStop(0, monitor ? "#4a0f1c" : schermoSopra ? "#5a1222" : "#3c0c17");
  fondo.addColorStop(1, "#0b0306");
  ctx.fillStyle = fondo;
  ctx.fillRect(0, 0, w, h);
  // righe di scansione leggerissime
  ctx.fillStyle = "rgba(255,255,255,0.018)";
  for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1);
  // mirino oro agli angoli
  ctx.strokeStyle = "#d9ae55";
  ctx.lineWidth = 5;
  const m = 46, l = 48;
  for (const [x, y, sx, sy] of [[m, m, 1, 1], [w - m, m, -1, 1], [m, h - m, 1, -1], [w - m, h - m, -1, -1]]) {
    ctx.beginPath(); ctx.moveTo(x, y + sy * l); ctx.lineTo(x, y); ctx.lineTo(x + sx * l, y); ctx.stroke();
  }
  if (monitor) { if (trameSchermo) trameSchermo.needsUpdate = true; return; } // il resto lo mostra il modulo di accesso
  const ora = new Date();
  ctx.textAlign = "center";
  ctx.fillStyle = "#f6efe7";
  ctx.font = "600 150px 'Chakra Petch', sans-serif";
  ctx.fillText(ora.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" }), w / 2, h * 0.45);
  ctx.font = "500 34px 'Hanken Grotesk', sans-serif";
  ctx.fillStyle = "rgba(246,239,231,0.7)";
  const data = ora.toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" });
  ctx.fillText(data.charAt(0).toUpperCase() + data.slice(1), w / 2, h * 0.45 + 56);
  ctx.font = "700 46px 'Chakra Petch', sans-serif";
  ctx.fillStyle = "#f6efe7";
  ctx.fillText("Game Hub", w / 2 - 10, h * 0.74);
  const larg = ctx.measureText("Game Hub").width;
  ctx.fillStyle = "#d9ae55";
  ctx.fillRect(w / 2 - 10 + larg / 2 + 8, h * 0.74 - 12, 12, 12);
  ctx.font = "500 28px 'Hanken Grotesk', sans-serif";
  ctx.fillStyle = schermoSopra ? "#f6efe7" : "rgba(246,239,231,0.55)";
  ctx.fillText(telefono ? "Tocca per accedere" : "Clicca per accedere", w / 2, h * 0.84);
  if (trameSchermo) trameSchermo.needsUpdate = true;
}

// ---------- Camera e percorso ----------
const vettore = (a) => new THREE.Vector3(a[0], a[1], a[2]);
const stato = { p: 0 };            // avanzamento del volo, da 0 a 1
const mouse = new THREE.Vector2(), spinta = new THREE.Vector2();
let curva = null, guardaInizio = null, guardaFine = null, posFine = null;
const FOV_MAX = 74;

function fovPer(aspetto) {
  // Blender: obiettivo da 31 mm su sensore 36 mm, larghezza fissa (angolo orizzontale)
  const orizzontale = 2 * Math.atan(18 / dati.camera.lente_mm);
  const v = 2 * Math.atan(Math.tan(orizzontale / 2) / Math.max(aspetto, 0.3));
  return Math.min(THREE.MathUtils.radToDeg(v), FOV_MAX);
}

function preparaPercorso() {
  const aspetto = innerWidth / innerHeight;
  camera.aspect = aspetto;
  camera.fov = fovPer(aspetto);
  camera.updateProjectionMatrix();
  const p0 = vettore(dati.camera.posizione);
  guardaInizio = vettore(dati.camera.mira);
  if (aspetto < 1) guardaInizio.lerp(vettore(dati.schermo.centro), 0.35); // in verticale centro sul monitor
  const centro = vettore(dati.schermo.centro);
  guardaFine = centro.clone();
  // distanza a cui lo schermo occupa circa il 72% della finestra (in larghezza o altezza)
  const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
  const dAlt = (dati.schermo.altezza / 2) / tanV / 0.74;
  const dLarg = (dati.schermo.larghezza / 2) / (tanV * aspetto) / 0.9;
  const d = Math.max(dAlt, dLarg);
  posFine = centro.clone().add(new THREE.Vector3(0, 0, -d)); // lo schermo guarda verso -z
  // un arco morbido: passa sopra la tastiera, scendendo piano verso lo schermo
  const medio = p0.clone().lerp(posFine, 0.55).add(new THREE.Vector3(-0.12, 0.05, 0));
  curva = new THREE.CatmullRomCurve3([p0, medio, posFine], false, "centripetal");
}

const guardaOra = new THREE.Vector3();
function aggiornaCamera(t) {
  const p = stato.p;
  const pos = curva.getPointAt(p);
  // lo sguardo arriva sul monitor un po' prima della camera: lo schermo diventa il centro presto
  const pg = THREE.MathUtils.smoothstep(p, 0, 0.8);
  guardaOra.copy(guardaInizio).lerp(guardaFine, pg);
  // respiro della camera "a mano" e piccola parallasse del mouse, solo nella stanza intera
  const libero = (1 - p) * (calma ? 0 : 1);
  spinta.lerp(mouse, 0.04);
  pos.x += (Math.sin(t * 0.00031) * 0.012 + spinta.x * 0.07) * libero;
  pos.y += (Math.sin(t * 0.00047) * 0.008 - spinta.y * 0.035) * libero;
  camera.position.copy(pos);
  camera.lookAt(guardaOra);
  if (bokeh) bokeh.uniforms.focus.value = camera.position.distanceTo(guardaFine);
}

// ---------- Oggetti con cui si può interagire ----------
// posizioni prese dalla scena di Blender (in metri, assi di three.js)
const LAMPADA = new THREE.Sphere(new THREE.Vector3(-0.89, 1.42, -0.22), 0.11);
const PC = new THREE.Box3(new THREE.Vector3(0.42, 0.75, -0.335), new THREE.Vector3(0.82, 1.24, -0.075));
const raggio = new THREE.Raycaster();
const puntoNdc = new THREE.Vector2();
function bersaglio(x, y) {
  if (!camera || modoRiserva) return null;
  puntoNdc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1);
  raggio.setFromCamera(puntoNdc, camera);
  if (schermoMesh && raggio.intersectObject(schermoMesh, false).length) return "schermo";
  if (raggio.ray.intersectsSphere(LAMPADA)) return "lampada";
  if (raggio.ray.intersectsBox(PC)) return "pc";
  return null;
}
const TESTI_BERSAGLIO = {
  schermo: () => "Monitor · avvicinati",
  lampada: () => `Lampada · ${scelte.lampada ? "spegni" : "accendi"}`,
  pc: () => "PC · ventole al massimo",
};
function mostraEtichetta(chi, x, y) {
  if (!chi) { etichetta.classList.remove("vista"); return; }
  etichetta.textContent = TESTI_BERSAGLIO[chi]();
  etichetta.style.transform = `translate(${x + 16}px, ${y + 18}px)`;
  etichetta.classList.add("vista");
}
let turboAttivo = false;
function turbo() {
  if (turboAttivo || calma || !g) return;
  turboAttivo = true;
  const tl = g.timeline({ onComplete: () => { turboAttivo = false; } });
  pale.forEach(v => tl.to(v, { vel: v.base * 4.5, duration: 0.7, ease: "power2.out" }, 0).to(v, { vel: v.base, duration: 1.6, ease: "power2.inOut" }, 2.2));
  tl.to(extraLed, { v: 1.9, duration: 0.25, ease: "power2.out" }, 0).to(extraLed, { v: 1, duration: 1.4, ease: "power2.inOut" }, 0.5);
}
function cambiaLampada(accesa = !scelte.lampada) {
  scelte.lampada = accesa;
  applicaScelte();
}

// ---------- Avvio del 3D ----------
function puoUsare3D() {
  try {
    const c = document.createElement("canvas");
    if (!(c.getContext("webgl2") || c.getContext("webgl"))) return false;
  } catch { return false; }
  const conn = navigator.connection;
  if (conn && (conn.saveData || /2g/.test(conn.effectiveType || ""))) return false;
  if (navigator.deviceMemory && navigator.deviceMemory < 3) return false;
  return true;
}

const GRUPPI = ["stanza", "scrivania", "pc", "extra"];
let materiali = {};
async function avvia3D() {
  dati = await (await fetch(CARTELLA + "stanza.json")).json();
  renderer = new THREE.WebGLRenderer({ canvas: tela, antialias: !telefono, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, telefono ? 1.5 : 2));
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.toneMapping = THREE.NoToneMapping; // i colori sono già "da camera", fatti in Blender
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x050304);
  camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.03, 20);

  const draco = new DRACOLoader().setDecoderPath("https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/gltf/");
  const loader = new GLTFLoader().setDRACOLoader(draco);
  const caricaImg = new THREE.TextureLoader();
  const piccole = telefono || (navigator.deviceMemory && navigator.deviceMemory < 6);
  const trama = nome => new Promise((ok, no) => caricaImg.load(`${CARTELLA}${nome}${piccole ? "_m" : ""}.webp`, t => {
    t.flipY = false;                 // le UV di glTF hanno l'origine in alto
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    ok(t);
  }, undefined, no));
  // Lo strato "giorno" serve subito solo se è giorno: altrimenti arriva dopo, senza far aspettare
  const nero = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  nero.needsUpdate = true;
  const serveGiorno = giornoIniziale > 0.01;
  const strati = ["base", "led", "lampada", ...(serveGiorno ? ["giorno"] : [])];
  const [gltf, ...trame] = await Promise.all([
    loader.loadAsync(CARTELLA + "stanza.glb"),
    ...GRUPPI.flatMap(gr => strati.map(s => trama(`${gr}_${s}`))),
  ]);
  GRUPPI.forEach((gr, i) => {
    const t = {};
    strati.forEach((s, k) => { t[s] = trame[i * strati.length + k]; });
    t.giorno = t.giorno || nero;
    materiali[gr] = materialeCotto(t);
  });
  if (!serveGiorno) {
    const dopo = () => GRUPPI.forEach(gr => trama(`${gr}_giorno`).then(t => { materiali[gr].uniforms.giorno.value = t; }).catch(() => {}));
    setTimeout(() => (window.requestIdleCallback ? requestIdleCallback(dopo) : dopo()), 2500);
  }

  trameSchermo = new THREE.CanvasTexture(telaSchermo);
  trameSchermo.colorSpace = THREE.SRGBColorSpace;
  // le UV dello schermo arrivano da Blender capovolte in verticale: raddrizzo la tela
  // (solo in verticale: girarla anche in orizzontale la rendeva specchiata)
  trameSchermo.flipY = false;
  trameSchermo.anisotropy = 8;
  await document.fonts?.ready;
  disegnaSchermo();

  gltf.scene.traverse(o => {
    if (!o.isMesh) return;
    const n = o.name.replace(/\.?\d{3}$/, ""); // Blender aggiunge "001" alle copie esportate
    if (n.startsWith("Cotto_")) o.material = materiali[n.slice(6)];
    else if (n.startsWith("Pale_")) {
      o.material = materiali.pc;
      const v = dati.ventole[n.slice(5)];
      const vel = 7 + Math.random() * 2;
      if (v) pale.push({ o, asse: vettore(v.asse).normalize(), vel, base: vel });
    } else if (n === "Schermo") {
      o.material = new THREE.MeshBasicMaterial({ map: trameSchermo, toneMapped: false });
      schermoMesh = o;
    } else if (n.startsWith("PCVetro")) {
      o.material = new THREE.MeshBasicMaterial({ color: 0xc8c4c8, transparent: true, opacity: 0.07, depthWrite: false, side: THREE.DoubleSide });
      o.renderOrder = 2;
    } else if (n.endsWith("_Poster")) {
      const m = new THREE.MeshBasicMaterial({ color: 0x1a1012 });
      m.userData.luce = n.startsWith("QuadroMensola") ? 0.66 : 0.5; // quanta luce arriva su quel quadro di sera
      o.material = m;
      posterMat.push(m);
    }
  });
  scene.add(gltf.scene);

  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  if (!telefono) {
    bokeh = new BokehPass(scene, camera, { focus: 3, aperture: 0.0, maxblur: 0.006 });
    bokeh.enabled = false;
    composer.addPass(bokeh);
  }
  bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.55, 0.6, 0.72);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  preparaPercorso();
  copertine();
  applicaScelte();
  aggiornaLuce(0, true);
  // primo fotogramma prima di mostrare la tela, così non c'è nessuno scatto
  aggiornaCamera(0);
  composer.render();
}

// ---------- Luce che scivola verso l'ora scelta ----------
function calcolaMeta() {
  const [, giorno, r, gg, b, notte] = luceDellOra(oraScelta());
  meta.giorno = giorno;
  meta.tinta.set(r, gg, b);
  meta.notte = notte;
  meta.lampada = scelte.lampada ? 1 : 0;
}
const avvicinaA = (da, a, k) => da + (a - da) * k;
function aggiornaLuce(dt, subito = false) {
  const k = subito || calma ? 1 : 1 - Math.exp(-dt / 0.9);      // circa un secondo per assestarsi
  const kl = subito || calma ? 1 : 1 - Math.exp(-dt / 0.12);    // la lampada si accende in fretta
  uniformi.giornoW.value = avvicinaA(uniformi.giornoW.value, meta.giorno, k);
  uniformi.tinta.value.lerp(meta.tinta, k);
  lucNotte = avvicinaA(lucNotte, meta.notte, k);
  uniformi.lampadaW.value = avvicinaA(uniformi.lampadaW.value, meta.lampada, kl);
  const gw = uniformi.giornoW.value;
  uniformi.luce.value = scelte.luce * THREE.MathUtils.lerp(lucNotte, 1, gw);
  // di giorno i colori chiari non devono "bruciare": meno bagliore
  if (bloom) { bloom.strength = THREE.MathUtils.lerp(0.55, 0.22, gw); bloom.threshold = THREE.MathUtils.lerp(0.72, 0.9, gw); }
  const sulQuadro = THREE.MathUtils.lerp(1, 1.5, gw);
  for (const m of posterMat) if (m.map) m.color.setScalar(Math.min(1, m.userData.luce * sulQuadro * scelte.luce) * (m.userData.fade ?? 1));
}

// ---------- Ciclo di disegno ----------
const coloreOnda = new THREE.Color();
const ONDA = ["#ff1430", "#ffa630", "#8a4dff", "#ff1430"].map(c => new THREE.Color(c));
let ciclo = 0, ultimo = 0;
function disegna(t) {
  ciclo = requestAnimationFrame(disegna);
  const reale = (t - ultimo) / 1000 || 0.016;
  const dt = Math.min(0.05, reale);
  ultimo = t;
  if (!calma) {
    for (const v of pale) v.o.rotateOnWorldAxis(v.asse, -dt * v.vel);
    const amp = scelte.effetto === "respiro" ? 0.16 : scelte.effetto === "onda" ? 0.05 : 0;
    uniformi.respiro.value = (1 + Math.sin(t * 0.0011) * amp) * extraLed.v;
    if (scelte.effetto === "onda") {
      const x = (t * 0.00006) % 1 * (ONDA.length - 1), i = Math.floor(x);
      uniformi.coloreLed.value.copy(coloreOnda.copy(ONDA[i]).lerp(ONDA[i + 1], THREE.MathUtils.smootherstep(x - i, 0, 1)));
    }
  } else {
    uniformi.respiro.value = 1;
  }
  aggiornaLuce(Math.min(0.5, reale)); // la luce segue il tempo vero: anche su un computer lento ci mette circa un secondo
  aggiornaCamera(t);
  if (fase === "monitor" || fase === "entra") posizionaAccesso();
  composer.render();
}
const accendi = () => { if (!ciclo && renderer) { ultimo = performance.now(); ciclo = requestAnimationFrame(disegna); } };
const spegni = () => { cancelAnimationFrame(ciclo); ciclo = 0; };
document.addEventListener("visibilitychange", () => {
  if (document.hidden) spegni();
  else if (fase !== "dentro" && fase !== "carica") accendi();
});

// ---------- Copertine nei quadri ----------
let giochiQuadri = [], prossimoGioco = 0;
const caricaCopertina = new THREE.TextureLoader();
caricaCopertina.setCrossOrigin("anonymous");
async function riempiQuadri() {
  let k = 0;
  while (k < posterMat.length && prossimoGioco < giochiQuadri.length * 2) {
    const gm = giochiQuadri[prossimoGioco++ % giochiQuadri.length];
    // alcune copertine di Steam non permettono l'uso in 3D: si passa semplicemente alla successiva
    const t = await new Promise(ok => caricaCopertina.load(`${CDN}${gm.steamAppId}/library_600x900.jpg`, ok, undefined, () => ok(null)));
    if (!t) continue;
    t.colorSpace = THREE.SRGBColorSpace;
    t.flipY = false;
    const m = posterMat[k++];
    m.map?.dispose();
    m.map = t;
    m.needsUpdate = true;
    m.userData.fade = 0;
    if (g && !calma) g.to(m.userData, { fade: 1, duration: 0.9, ease: "power2.out" }); else m.userData.fade = 1;
    aggiornaLuce(0, false);
  }
}
async function copertine() {
  try {
    const index = await (await fetch("data/index.json")).json();
    giochiQuadri = (await Promise.all((index.games || []).map(f => fetch(`data/games/${f}`).then(r => r.json()).catch(() => null))))
      .filter(gm => gm && gm.steamAppId != null);
    for (let i = giochiQuadri.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [giochiQuadri[i], giochiQuadri[j]] = [giochiQuadri[j], giochiQuadri[i]];
    }
    if (giochiQuadri.length) await riempiQuadri();
  } catch {}
}

// ---------- Personalizzazione ----------
function applicaScelte() {
  if (scelte.effetto !== "onda") uniformi.coloreLed.value.set(COLORI_LED[scelte.led]?.[1] || COLORI_LED.borgogna[1]);
  uniformi.forzaLed.value = scelte.forzaLed;
  calcolaMeta();
  const premuto = (sel, v) => stanza.querySelectorAll(sel).forEach(b => b.setAttribute("aria-pressed", String(v(b))));
  premuto("[data-led]", b => b.dataset.led === scelte.led);
  premuto("[data-effetto]", b => b.dataset.effetto === scelte.effetto);
  premuto("[data-ora]", b => b.dataset.ora === scelte.ora);
  premuto("[data-azione='lampada']", () => scelte.lampada);
  stanza.querySelectorAll("[data-cursore]").forEach(c => { c.value = scelte[c.dataset.cursore]; });
  stanza.querySelector("[data-interruttore='lampada']").checked = scelte.lampada;
  aggiornaOra();
  try { localStorage.setItem(SALVATAGGIO, JSON.stringify(scelte)); } catch {}
}
function aggiornaOra() {
  const h = oraScelta();
  const momento = nomeMomento(h);
  $(".hud-ora-icona").innerHTML = ICONE[momento];
  $(".hud-ora-nome").textContent = MOMENTI[momento];
  $(".hud-ora-tempo").textContent = scelte.ora === "auto"
    ? new Date().toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })
    : "scelta da te";
}
setInterval(() => {
  if (fase === "dentro") return;
  if (scelte.ora === "auto") { calcolaMeta(); aggiornaOra(); }
  if (fase === "stanza") disegnaSchermo();
}, 20000);

function apriPannello(apri) {
  if (apri === !pannello.hidden) return;
  stanza.classList.toggle("personalizzando", apri);
  $("[data-azione='personalizza']").setAttribute("aria-expanded", String(apri));
  if (apri) {
    pannello.hidden = false;
    if (g && !calma) {
      g.fromTo(pannello, { autoAlpha: 0, y: 16, scale: 0.98 }, { autoAlpha: 1, y: 0, scale: 1, duration: 0.32, ease: "power3.out", clearProps: "transform" });
      g.fromTo(pannello.querySelectorAll(".pannello-sezione"), { autoAlpha: 0, y: 8 }, { autoAlpha: 1, y: 0, duration: 0.3, stagger: 0.05, delay: 0.06, ease: "power2.out", clearProps: "all" });
    }
    pannello.querySelector("button[aria-pressed='true']")?.focus({ preventScroll: true });
  } else if (g && !calma) {
    g.to(pannello, { autoAlpha: 0, y: 10, duration: 0.2, ease: "power2.in", onComplete: () => { pannello.hidden = true; g.set(pannello, { clearProps: "all" }); } });
  } else {
    pannello.hidden = true;
  }
}
stanza.addEventListener("input", e => {
  const c = e.target.closest("[data-cursore]");
  if (c) { scelte[c.dataset.cursore] = Number(c.value); return applicaScelte(); }
  const s = e.target.closest("[data-interruttore]");
  if (s) cambiaLampada(s.checked);
});

// ---------- Le fasi dell'ingresso ----------
const interfaccia = () => stanza.querySelectorAll(".hud-alto, .stanza-fondo-comandi, .stanza-pannello:not([hidden])");

function volo(verso, fine) {
  if (modoRiserva || !g || calma) { stato.p = verso; return fine(); }
  if (bokeh) bokeh.enabled = true;
  const durata = verso === 1 ? (telefono ? 2.6 : 3.2) : (telefono ? 2.2 : 2.7);
  const tl = g.timeline({ onComplete: fine });
  tl.to(stato, { p: verso, duration: durata, ease: "power2.inOut" }, 0.1);
  if (bokeh) {
    // la messa a fuoco si stringe durante il viaggio e si riapre all'arrivo
    tl.fromTo(bokeh.uniforms.aperture, { value: 0 }, { value: 0.0025, duration: durata * 0.44, ease: "sine.out" }, 0.1)
      .to(bokeh.uniforms.aperture, { value: 0, duration: durata * 0.3, ease: "sine.inOut" }, durata * 0.7);
  }
}

function avvicina() {
  if (fase !== "stanza") return;
  apriPannello(false);
  mostraEtichetta(null);
  impostaFase("volo");
  if (g && !calma) g.to(interfaccia(), { autoAlpha: 0, duration: 0.35, ease: "power1.out" });
  volo(1, arrivaAlMonitor);
}

function arrivaAlMonitor() {
  impostaFase("monitor");
  if (bokeh) bokeh.enabled = false;
  disegnaSchermo();
  accesso.hidden = false;
  posizionaAccesso();
  aiuto.classList.remove("errore");
  if (g && !calma) {
    g.to(stanza.querySelector(".stanza-fondo-comandi"), { autoAlpha: 1, duration: 0.4, delay: 0.3, ease: "power1.out" });
    g.fromTo(accesso.querySelector(".accesso-scheda").children, { autoAlpha: 0, y: 10 },
      { autoAlpha: 1, y: 0, duration: 0.5, stagger: 0.07, ease: "power3.out", clearProps: "transform" });
  }
  setTimeout(() => campo.focus({ preventScroll: true }), calma ? 0 : 250);
}

function allontana() {
  if (fase !== "monitor") return;
  impostaFase("volo");
  campo.blur();
  const via = () => { accesso.hidden = true; };
  if (g && !calma) {
    g.to(accesso, { autoAlpha: 0, duration: 0.25, ease: "power1.in", onComplete: () => { via(); g.set(accesso, { clearProps: "opacity,visibility" }); } });
    g.to(stanza.querySelector(".stanza-fondo-comandi"), { autoAlpha: 0, duration: 0.25 });
  } else via();
  disegnaSchermo();
  volo(0, arrivaInStanza);
}

function arrivaInStanza() {
  impostaFase("stanza");
  if (bokeh) bokeh.enabled = false;
  disegnaSchermo();
  if (g && !calma) g.to(interfaccia(), { autoAlpha: 1, duration: 0.5, stagger: 0.06, ease: "power1.out" });
  $("[data-azione='avvicina']").focus({ preventScroll: true });
}

// Il modulo sta esattamente sopra lo schermo 3D: calcolo dove cadono i suoi angoli nella finestra
const angolo = new THREE.Vector3();
function posizionaAccesso() {
  if (fase === "entra") return;
  if (modoRiserva) return posizionaRiserva();
  if (!schermoMesh) return;
  const c = vettore(dati.schermo.centro), w = dati.schermo.larghezza / 2, h = dati.schermo.altezza / 2;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    angolo.set(c.x + sx * w, c.y + sy * h, c.z).project(camera);
    const x = (angolo.x + 1) / 2 * innerWidth, y = (1 - angolo.y) / 2 * innerHeight;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  Object.assign(accesso.style, { left: `${x0}px`, top: `${y0}px`, width: `${x1 - x0}px`, height: `${y1 - y0}px` });
}

accesso.addEventListener("submit", e => {
  e.preventDefault();
  if (fase !== "monitor") return;
  if (campo.value.trim().toLowerCase() === PASSWORD) return entra();
  aiuto.innerHTML = `Non è quella. Prova con <b>${PASSWORD}</b>`;
  aiuto.classList.add("errore");
  campo.select();
  if (g && !calma) g.fromTo(accesso.querySelector(".accesso-campo"), { x: 0 }, { keyframes: { x: [-9, 8, -6, 4, -2, 0] }, duration: 0.42, ease: "power1.out" });
});

function entra(subito = false) {
  if (fase === "dentro" || fase === "entra") return;
  const daStanza = fase === "stanza" || fase === "carica";
  impostaFase("entra");
  apriPannello(false);
  mostraEtichetta(null);
  try { sessionStorage.setItem("gamehub-dentro", "1"); } catch {}
  const fine = () => {
    impostaFase("dentro");
    stanza.hidden = true;
    accesso.hidden = true;
    lampo.style.cssText = "";
    accesso.style.cssText = "";
    g?.set([stanza, accesso, ...interfaccia()], { clearProps: "opacity,visibility" });
    radice.classList.remove("con-stanza");
    radice.style.overflow = "";
    spegni();
    document.querySelector("#tabs button.active")?.focus({ preventScroll: true });
    window.dispatchEvent(new CustomEvent("gamehub:entrato"));
  };
  if (!g || calma || subito || daStanza) {
    radice.classList.remove("con-stanza");
    if (!g || calma) return fine();
    return g.to(stanza, { opacity: 0, duration: 0.45, ease: "power1.inOut", onComplete: fine });
  }
  // La luce dello schermo si allarga fino a riempire la finestra, poi appare il sito
  const r = accesso.getBoundingClientRect();
  Object.assign(lampo.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`, display: "block" });
  const tl = g.timeline({ onComplete: fine });
  tl.to([accesso, stanza.querySelector(".stanza-fondo-comandi")], { autoAlpha: 0, duration: 0.25, ease: "power1.in" }, 0)
    .fromTo(lampo, { opacity: 0 }, { opacity: 1, duration: 0.3, ease: "power1.out" }, 0.1)
    .to(lampo, { left: 0, top: 0, width: innerWidth, height: innerHeight, borderRadius: 0, duration: 0.85, ease: "expo.inOut" }, 0.3)
    .call(() => radice.classList.remove("con-stanza"), null, 1.1)
    .to(stanza, { opacity: 0, duration: 0.6, ease: "power1.inOut" }, 1.15);
  if (!modoRiserva && curva) {
    // la camera fa ancora un passo dentro lo schermo
    const oltre = vettore(dati.schermo.centro).add(new THREE.Vector3(0, 0, -0.05));
    tl.to(camera.position, { x: oltre.x, y: oltre.y, z: oltre.z, duration: 1.1, ease: "power2.in", onStart: () => { stato.p = 1; } }, 0.2);
  }
}

function torna() {
  if (fase !== "dentro") return;
  stanza.hidden = false;
  radice.style.overflow = "hidden";
  radice.classList.add("con-stanza");
  accesso.hidden = true;
  campo.value = "";
  aiuto.innerHTML = `Suggerimento: la password è <b>${PASSWORD}</b>`;
  impostaFase("stanza");
  calcolaMeta();
  aggiornaOra();
  if (!modoRiserva && renderer) {
    preparaPercorso();
    stato.p = calma || !g ? 0 : 0.35;
    accendi();
    disegnaSchermo();
    if (g && !calma) g.to(stato, { p: 0, duration: 1.8, ease: "power3.out" });
  }
  if (g && !calma) {
    g.fromTo(stanza, { opacity: 0 }, { opacity: 1, duration: 0.5, ease: "power1.out", clearProps: "opacity" });
    g.fromTo(interfaccia(), { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.5, delay: 0.6, ease: "power1.out", clearProps: "opacity,visibility" });
  }
  $("[data-azione='avvicina']").focus({ preventScroll: true });
}

// ---------- Comandi ----------
stanza.addEventListener("click", e => {
  const b = e.target.closest("[data-azione], [data-led], [data-effetto], [data-ora]");
  if (b?.dataset.led) { scelte.led = b.dataset.led; if (scelte.effetto === "onda") scelte.effetto = "respiro"; return applicaScelte(); }
  if (b?.dataset.effetto) { scelte.effetto = b.dataset.effetto; return applicaScelte(); }
  if (b?.dataset.ora) { scelte.ora = b.dataset.ora; return applicaScelte(); }
  const azione = b?.dataset.azione;
  if (azione === "avvicina") return avvicina();
  if (azione === "allontana") return allontana();
  if (azione === "salta") return entra(true);
  if (azione === "personalizza") return apriPannello(pannello.hidden);
  if (azione === "chiudi-pannello") return apriPannello(false);
  if (azione === "lampada") return cambiaLampada();
  if (azione === "quadri") return riempiQuadri();
  if (azione === "ripristina") { scelte = { ...PREDEFINITE }; return applicaScelte(); }
  // un clic sulla stanza: lampada e PC rispondono, il resto avvicina la camera
  if (!b && fase === "stanza" && !e.target.closest(".stanza-pannello, .stanza-accesso, .hud-alto, .hud-dock")) {
    if (!pannello.hidden) return apriPannello(false);
    const chi = bersaglio(e.clientX, e.clientY);
    if (chi === "lampada") { cambiaLampada(); return mostraEtichetta(conMouse ? chi : null, e.clientX, e.clientY); }
    if (chi === "pc") return turbo();
    avvicina();
  }
});
addEventListener("keydown", e => {
  if (fase === "dentro") return;
  if (e.key === "Escape") {
    if (!pannello.hidden) return apriPannello(false);
    if (fase === "monitor") return allontana();
  }
  if (e.key === "Enter" && fase === "stanza" && !e.target.closest("button, input, .stanza-pannello")) avvicina();
});
addEventListener("wheel", e => {
  if (e.target.closest(".stanza-pannello")) return;
  if (fase === "stanza" && e.deltaY > 20) avvicina();
  else if (fase === "monitor" && e.deltaY < -20) allontana();
}, { passive: true });

// Il puntatore: parallasse della camera, oggetti "vivi" sotto il cursore e HUD che reagisce
let rafPuntatore = 0, ultimoPuntatore = null;
stanza.addEventListener("pointermove", e => {
  if (e.pointerType !== "mouse") return;
  ultimoPuntatore = e;
  if (rafPuntatore) return;
  rafPuntatore = requestAnimationFrame(() => {
    rafPuntatore = 0;
    const ev = ultimoPuntatore;
    const nx = (ev.clientX / innerWidth) * 2 - 1, ny = (ev.clientY / innerHeight) * 2 - 1;
    mouse.set(nx, ny);
    if (!calma) {
      hud.style.setProperty("--px", nx.toFixed(3));
      hud.style.setProperty("--py", ny.toFixed(3));
      const r = dock.getBoundingClientRect();
      dock.style.setProperty("--hx", `${ev.clientX - r.left}px`);
      dock.style.setProperty("--hy", `${ev.clientY - r.top}px`);
      const vicino = Math.max(0, 1 - Math.hypot(ev.clientX - (r.left + r.width / 2), ev.clientY - (r.top + r.height / 2)) / 360);
      dock.style.setProperty("--vicino", vicino.toFixed(3));
    }
    if (fase !== "stanza" || !camera) return;
    const sopraHud = ev.target.closest?.(".hud-alto, .hud-dock, .stanza-pannello");
    const chi = sopraHud ? null : bersaglio(ev.clientX, ev.clientY);
    tela.style.cursor = "pointer";
    mostraEtichetta(chi, ev.clientX, ev.clientY);
    const sopra = chi === "schermo";
    if (sopra !== schermoSopra) { schermoSopra = sopra; disegnaSchermo(); }
  });
});
stanza.addEventListener("pointerleave", () => { mouse.set(0, 0); mostraEtichetta(null); dock.style.setProperty("--vicino", "0"); });
addEventListener("resize", () => {
  if (fase === "monitor") posizionaAccesso();
  if (!renderer || modoRiserva) return;
  renderer.setSize(innerWidth, innerHeight, false);
  composer.setSize(innerWidth, innerHeight);
  preparaPercorso();
  if (fase === "monitor") stato.p = 1;
});

// Bottone nel sito per tornare nella stanza
const bottoneTorna = document.createElement("button");
bottoneTorna.type = "button";
bottoneTorna.className = "bottone bottone-vetro torna-stanza";
bottoneTorna.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M9 20h6M12 16v4"/></svg>La stanza`;
bottoneTorna.addEventListener("click", () => {
  if (stanza.hidden && fase !== "dentro") impostaFase("dentro");
  torna();
});
document.querySelector(".top")?.append(bottoneTorna);

// ---------- Riserva: la foto della stanza al posto del 3D ----------
let rettangoloFoto = null;   // dove sta lo schermo nella foto (da 0 a 1)
async function usaRiserva() {
  modoRiserva = true;
  stanza.classList.add("riserva");
  stanza.classList.remove("viva");
  spegni();
  try {
    dati = dati || await (await fetch(CARTELLA + "stanza.json")).json();
    // ricostruisco la camera di Blender (foto 1600x1000) per sapere dove cade lo schermo
    const cam = new THREE.PerspectiveCamera(2 * THREE.MathUtils.radToDeg(Math.atan(Math.tan(Math.atan(18 / dati.camera.lente_mm)) / 1.6)), 1.6, 0.05, 20);
    cam.position.copy(vettore(dati.camera.posizione));
    cam.lookAt(vettore(dati.camera.mira));
    cam.updateMatrixWorld();
    const c = vettore(dati.schermo.centro), w = dati.schermo.larghezza / 2, h = dati.schermo.altezza / 2;
    const xs = [], ys = [];
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const v = new THREE.Vector3(c.x + sx * w, c.y + sy * h, c.z).project(cam);
      xs.push((v.x + 1) / 2); ys.push((1 - v.y) / 2);
    }
    rettangoloFoto = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  } catch {}
}
function posizionaRiserva() {
  const vw = innerWidth, vh = innerHeight;
  if (!rettangoloFoto || vw < 700) {
    // telefono o dati mancanti: il modulo si apre al centro
    const lw = Math.min(vw - 32, 460), lh = Math.min(vh * 0.5, 300);
    return Object.assign(accesso.style, { left: `${(vw - lw) / 2}px`, top: `${(vh - lh) / 2}px`, width: `${lw}px`, height: `${lh}px` });
  }
  const sc = Math.max(vw / 1600, vh / 1000), ox = (vw - 1600 * sc) / 2, oy = (vh - 1000 * sc) / 2;
  const [x0, y0, x1, y1] = rettangoloFoto;
  Object.assign(accesso.style, { left: `${ox + x0 * 1600 * sc}px`, top: `${oy + y0 * 1000 * sc}px`, width: `${(x1 - x0) * 1600 * sc}px`, height: `${(y1 - y0) * 1000 * sc}px` });
}

// ---------- Avvio ----------
async function avvio() {
  calcolaMeta();
  applicaScelte();
  if (mostraSubito) {
    radice.style.overflow = "hidden";
    window.__stanzaPronta = true;
  } else {
    impostaFase("dentro");
  }
  if (!puoUsare3D()) {
    usaRiserva();
    if (fase !== "dentro") impostaFase("stanza");
    stanza.classList.add("pronta");
    return;
  }
  try {
    await avvia3D();
    stanza.classList.add("pronta", "viva");
    if (fase === "carica") {
      impostaFase("stanza");
      accendi();
      if (g && !calma) {
        g.fromTo(tela, { opacity: 0 }, { opacity: 1, duration: 1.2, ease: "power1.inOut" });
        g.from(interfaccia(), { autoAlpha: 0, y: 12, duration: 0.7, delay: 0.5, stagger: 0.1, ease: "power3.out", clearProps: "transform" });
      }
      $("[data-azione='avvicina']").focus({ preventScroll: true });
    }
  } catch (err) {
    console.warn("Stanza 3D non disponibile, uso la foto:", err);
    usaRiserva();
    if (fase === "carica") impostaFase("stanza");
    stanza.classList.add("pronta");
  }
}
avvio();
