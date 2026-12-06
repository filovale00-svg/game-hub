// Game Hub: l'ingresso nella gaming room (cura di Forna).
//
// Come funziona, in breve:
// 1. All'apertura si vede la stanza intera. La stanza è fatta in Blender: luci e ombre sono
//    già "cotte" nelle immagini della cartella stanza/, così il browser non deve calcolarle
//    e la scena resta fluida anche su computer normali.
// 2. Cliccando (o con Invio, o scorrendo) la telecamera si avvicina alla scrivania fino al monitor.
// 3. Il monitor mostra la schermata di accesso. La password è solo scenografica: è scritta
//    sullo schermo stesso e non protegge niente. Non ci sono chiavi o segreti in questo file.
// 4. Dopo l'accesso la luce dello schermo riempie la finestra e appare il sito.
//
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
const CARTELLA = "stanza/";
const CDN = "https://cdn.cloudflare.steamstatic.com/steam/apps/";
const PASSWORD = "gamehub"; // finta, mostrata a schermo: serve solo alla scena
const mostraSubito = radice.classList.contains("con-stanza");

// ---------- Personalizzazione (salvata solo in questo browser) ----------
const SALVATAGGIO = "gamehub-stanza-v2";
const PREDEFINITE = { led: "borgogna", forzaLed: 1, luce: 1 };
let scelte = { ...PREDEFINITE };
try { scelte = { ...PREDEFINITE, ...JSON.parse(localStorage.getItem(SALVATAGGIO) || "{}") }; } catch {}
const COLORI_LED = {
  borgogna: ["Borgogna", "#ff1430"],
  oro: ["Oro", "#ffa630"],
  bianco: ["Bianco caldo", "#fff0e0"],
  ciano: ["Ciano", "#1ee0ff"],
  viola: ["Viola", "#8a4dff"],
};

// ---------- Struttura della pagina ----------
const stanza = document.createElement("section");
stanza.id = "stanza";
stanza.setAttribute("aria-label", "Ingresso di Game Hub: la nostra gaming room");
stanza.innerHTML = `
  <img class="stanza-anteprima" src="${CARTELLA}anteprima.webp" alt="" aria-hidden="true" decoding="async">
  <canvas class="stanza-tela" aria-hidden="true"></canvas>
  <div class="stanza-marchio">Game Hub</div>
  <button class="stanza-salta" type="button" data-azione="salta">Entra senza animazione</button>
  <div class="stanza-carica" role="status"><span></span>Accendo la stanza…</div>
  <div class="stanza-fondo-comandi">
    <p class="stanza-suggerimento">${telefono ? "Tocca" : "Clicca"} la stanza per avvicinarti al PC</p>
    <div class="stanza-comandi">
      <button class="bottone" type="button" data-azione="avvicina">Avvicinati al PC</button>
      <button class="bottone bottone-vetro" type="button" data-azione="personalizza" aria-expanded="false" aria-controls="stanza-pannello">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/></svg>
        Luci della stanza
      </button>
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
        <button type="submit" aria-label="Accedi">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
        </button>
      </label>
      <p class="accesso-aiuto" aria-live="polite">Suggerimento: la password è <b>${PASSWORD}</b></p>
    </div>
  </form>
  <div class="stanza-lampo" aria-hidden="true"></div>
  <aside class="stanza-pannello" id="stanza-pannello" hidden>
    <div class="stanza-pannello-testa">
      <h2>Luci della stanza</h2>
      <button class="bottone bottone-vetro bottone-tondo" type="button" data-azione="chiudi-pannello" aria-label="Chiudi">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>
      </button>
    </div>
    <fieldset class="stanza-gruppo">
      <legend>Colore dei LED</legend>
      <div class="stanza-scelte">${Object.entries(COLORI_LED).map(([k, [nome, c]]) =>
        `<button type="button" class="stanza-scelta" data-led="${k}" aria-pressed="false"><span class="campione" style="background:${c}"></span>${nome}</button>`).join("")}</div>
    </fieldset>
    <label class="stanza-gruppo stanza-cursore">
      <span>Intensità dei LED</span>
      <input type="range" min="0" max="1.6" step="0.05" data-cursore="forzaLed">
    </label>
    <label class="stanza-gruppo stanza-cursore">
      <span>Luce della stanza</span>
      <input type="range" min="0.45" max="1.3" step="0.05" data-cursore="luce">
    </label>
    <button class="stanza-ripristina" type="button" data-azione="ripristina">Torna alle luci di partenza</button>
  </aside>`;
document.body.append(stanza);
if (!mostraSubito) stanza.hidden = true;

const $ = s => stanza.querySelector(s);
const tela = $(".stanza-tela");
const accesso = $(".stanza-accesso");
const campo = accesso.querySelector("input");
const aiuto = $(".accesso-aiuto");
const lampo = $(".stanza-lampo");
const pannello = $(".stanza-pannello");

// fase: "carica" -> "stanza" -> "volo" -> "monitor" -> "entra" -> "dentro"
let fase = "carica";
let modoRiserva = false;   // true quando si usa la foto al posto del 3D

// ---------- 3D ----------
let renderer, scene, camera, composer, bloom, bokeh, dati;
const uniformi = {
  coloreLed: { value: new THREE.Color(COLORI_LED[scelte.led]?.[1] || COLORI_LED.borgogna[1]) },
  forzaLed: { value: scelte.forzaLed },
  luce: { value: scelte.luce },
  respiro: { value: 1 },
};
const pale = [];
let schermoMesh = null;
const posterMat = [];

// Materiale "cotto": luce base + LED colorati (sommati qui, così il colore si può cambiare)
function materialeCotto(base, led) {
  return new THREE.ShaderMaterial({
    uniforms: { base: { value: base }, led: { value: led }, ...uniformi },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform sampler2D base; uniform sampler2D led;
      uniform vec3 coloreLed; uniform float forzaLed; uniform float luce; uniform float respiro;
      varying vec2 vUv;
      void main(){
        vec3 b = texture2D(base, vUv).rgb;
        vec3 l = texture2D(led, vUv).rgb;
        gl_FragColor = vec4(b * luce + l * coloreLed * forzaLed * respiro, 1.0);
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
setInterval(() => { if (fase === "stanza") disegnaSchermo(); }, 15000);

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
  if (bokeh) {
    bokeh.uniforms.focus.value = camera.position.distanceTo(guardaFine);
  }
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

async function avvia3D() {
  dati = await (await fetch(CARTELLA + "stanza.json")).json();
  renderer = new THREE.WebGLRenderer({ canvas: tela, antialias: true, powerPreference: "high-performance" });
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
  const gruppi = ["stanza", "scrivania", "pc", "extra"];
  const [gltf, ...trame] = await Promise.all([
    loader.loadAsync(CARTELLA + "stanza.glb"),
    ...gruppi.flatMap(gr => [trama(gr + "_base"), trama(gr + "_led")]),
  ]);
  const materiali = {};
  gruppi.forEach((gr, i) => { materiali[gr] = materialeCotto(trame[i * 2], trame[i * 2 + 1]); });

  trameSchermo = new THREE.CanvasTexture(telaSchermo);
  trameSchermo.colorSpace = THREE.SRGBColorSpace;
  // le UV dello schermo arrivano da Blender ruotate di mezzo giro: raddrizzo la tela
  trameSchermo.flipY = false;
  trameSchermo.wrapS = THREE.RepeatWrapping;
  trameSchermo.repeat.x = -1;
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
      if (v) pale.push({ o, asse: vettore(v.asse).normalize(), vel: 7 + Math.random() * 2 });
    } else if (n === "Schermo") {
      o.material = new THREE.MeshBasicMaterial({ map: trameSchermo, toneMapped: false });
      schermoMesh = o;
    } else if (n.startsWith("PCVetro")) {
      o.material = new THREE.MeshBasicMaterial({ color: 0xc8c4c8, transparent: true, opacity: 0.07, depthWrite: false, side: THREE.DoubleSide });
      o.renderOrder = 2;
    } else if (n.endsWith("_Poster")) {
      const m = new THREE.MeshBasicMaterial({ color: 0x1a1012 });
      m.userData.luce = n.startsWith("QuadroDx") ? 0.42 : 0.62; // quanta luce arriva su quel quadro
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
  // primo fotogramma prima di mostrare la tela, così non c'è nessuno scatto
  aggiornaCamera(0);
  composer.render();
}

// ---------- Ciclo di disegno ----------
let ciclo = 0, ultimo = 0;
function disegna(t) {
  ciclo = requestAnimationFrame(disegna);
  const dt = Math.min(0.05, (t - ultimo) / 1000 || 0.016);
  ultimo = t;
  if (!calma) {
    for (const v of pale) v.o.rotateOnWorldAxis(v.asse, -dt * v.vel);
    uniformi.respiro.value = 1 + Math.sin(t * 0.0011) * 0.06;
  }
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
async function copertine() {
  try {
    const index = await (await fetch("data/index.json")).json();
    const giochi = (await Promise.all((index.games || []).map(f => fetch(`data/games/${f}`).then(r => r.json()).catch(() => null))))
      .filter(gm => gm && gm.steamAppId != null);
    for (let i = giochi.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [giochi[i], giochi[j]] = [giochi[j], giochi[i]];
    }
    const img = new THREE.TextureLoader();
    img.setCrossOrigin("anonymous");
    let k = 0;
    for (const gm of giochi) {
      if (k >= posterMat.length) break;
      const t = await new Promise(ok => img.load(`${CDN}${gm.steamAppId}/library_600x900.jpg`, ok, undefined, () => ok(null)));
      if (!t) continue;
      t.colorSpace = THREE.SRGBColorSpace;
      t.flipY = false;
      const m = posterMat[k++];
      m.map = t;
      m.color.setScalar(m.userData.luce);
      m.needsUpdate = true;
    }
  } catch {}
}

// ---------- Personalizzazione ----------
function applicaScelte() {
  uniformi.coloreLed.value.set(COLORI_LED[scelte.led]?.[1] || COLORI_LED.borgogna[1]);
  uniformi.forzaLed.value = scelte.forzaLed;
  uniformi.luce.value = scelte.luce;
  stanza.querySelectorAll("[data-led]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.led === scelte.led)));
  stanza.querySelectorAll("[data-cursore]").forEach(c => { c.value = scelte[c.dataset.cursore]; });
  try { localStorage.setItem(SALVATAGGIO, JSON.stringify(scelte)); } catch {}
}
function apriPannello(apri) {
  pannello.hidden = !apri;
  stanza.classList.toggle("personalizzando", apri);
  $("[data-azione='personalizza']").setAttribute("aria-expanded", String(apri));
  if (apri) pannello.querySelector("button[aria-pressed='true']")?.focus();
}
stanza.addEventListener("input", e => {
  const c = e.target.closest("[data-cursore]");
  if (!c) return;
  scelte[c.dataset.cursore] = Number(c.value);
  applicaScelte();
});

// ---------- Le fasi dell'ingresso ----------
const interfaccia = () => stanza.querySelectorAll(".stanza-marchio, .stanza-fondo-comandi, .stanza-pannello:not([hidden])");

function avvicina() {
  if (fase !== "stanza") return;
  apriPannello(false);
  fase = "volo";
  if (modoRiserva) return arrivaAlMonitor();
  if (!g || calma) {
    stato.p = 1;
    return arrivaAlMonitor();
  }
  if (bokeh) bokeh.enabled = true;
  const tl = g.timeline({ onComplete: arrivaAlMonitor });
  tl.to(interfaccia(), { autoAlpha: 0, duration: 0.35, ease: "power1.out" }, 0)
    .to(stato, { p: 1, duration: telefono ? 2.6 : 3.2, ease: "power2.inOut" }, 0.1);
  if (bokeh) {
    // la messa a fuoco si stringe durante il viaggio e si riapre all'arrivo
    tl.fromTo(bokeh.uniforms.aperture, { value: 0 }, { value: 0.0025, duration: 1.4, ease: "sine.out" }, 0.1)
      .to(bokeh.uniforms.aperture, { value: 0, duration: 1.0, ease: "sine.inOut" }, 2.3);
  }
}

function arrivaAlMonitor() {
  fase = "monitor";
  if (bokeh) bokeh.enabled = false;
  disegnaSchermo();
  accesso.hidden = false;
  posizionaAccesso();
  aiuto.classList.remove("errore");
  if (g && !calma) {
    g.fromTo(accesso.querySelector(".accesso-scheda").children, { autoAlpha: 0, y: 10 },
      { autoAlpha: 1, y: 0, duration: 0.5, stagger: 0.07, ease: "power3.out", clearProps: "transform" });
  }
  setTimeout(() => campo.focus({ preventScroll: true }), calma ? 0 : 250);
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
  fase = "entra";
  apriPannello(false);
  try { sessionStorage.setItem("gamehub-dentro", "1"); } catch {}
  const fine = () => {
    fase = "dentro";
    stanza.hidden = true;
    accesso.hidden = true;
    lampo.style.cssText = "";
    accesso.style.cssText = "";
    g?.set([stanza, ...interfaccia()], { clearProps: "opacity,visibility" });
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
  tl.to(accesso, { autoAlpha: 0, duration: 0.25, ease: "power1.in" }, 0)
    .fromTo(lampo, { opacity: 0 }, { opacity: 1, duration: 0.3, ease: "power1.out" }, 0.1)
    .to(lampo, { left: 0, top: 0, width: innerWidth, height: innerHeight, borderRadius: 0, duration: 0.85, ease: "expo.inOut" }, 0.3)
    .call(() => radice.classList.remove("con-stanza"), null, 1.1)
    .to(stanza, { opacity: 0, duration: 0.6, ease: "power1.inOut" }, 1.15);
  if (!modoRiserva && curva) {
    // la camera fa ancora un passo dentro lo schermo
    const oltre = vettore(dati.schermo.centro).add(new THREE.Vector3(0, 0, -0.05));
    tl.to(camera.position, { x: oltre.x, y: oltre.y, z: oltre.z, duration: 1.1, ease: "power2.in", onStart: () => { stato.p = 1; fase = "entra"; } }, 0.2);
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
  fase = "stanza";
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
  const b = e.target.closest("[data-azione], [data-led]");
  if (b?.dataset.led) { scelte.led = b.dataset.led; return applicaScelte(); }
  const azione = b?.dataset.azione;
  if (azione === "avvicina") return avvicina();
  if (azione === "salta") return entra(true);
  if (azione === "personalizza") return apriPannello(pannello.hidden);
  if (azione === "chiudi-pannello") return apriPannello(false);
  if (azione === "ripristina") { scelte = { ...PREDEFINITE }; return applicaScelte(); }
  // un clic sulla stanza (non sui comandi) avvicina la camera
  if (!b && fase === "stanza" && !e.target.closest(".stanza-pannello, .stanza-accesso")) avvicina();
});
addEventListener("keydown", e => {
  if (fase === "dentro") return;
  if (e.key === "Escape") { if (!pannello.hidden) apriPannello(false); else entra(true); }
  if (e.key === "Enter" && fase === "stanza" && !e.target.closest("button, input, .stanza-pannello")) avvicina();
});
addEventListener("wheel", e => { if (fase === "stanza" && e.deltaY > 20 && !e.target.closest(".stanza-pannello")) avvicina(); }, { passive: true });
tela.addEventListener("pointermove", e => {
  if (e.pointerType === "mouse") mouse.set((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1);
  if (!schermoMesh || fase !== "stanza") return;
  const r = new THREE.Raycaster();
  r.setFromCamera(new THREE.Vector2(mouse.x, -mouse.y), camera);
  const sopra = r.intersectObject(schermoMesh, false).length > 0;
  tela.style.cursor = "pointer";
  if (sopra !== schermoSopra) { schermoSopra = sopra; disegnaSchermo(); }
});
tela.addEventListener("pointerleave", () => mouse.set(0, 0));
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
  if (stanza.hidden && fase !== "dentro") fase = "dentro";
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
  if (mostraSubito) {
    radice.style.overflow = "hidden";
    window.__stanzaPronta = true;
  } else {
    fase = "dentro";
  }
  if (!puoUsare3D()) {
    usaRiserva();
    if (fase !== "dentro") fase = "stanza";
    stanza.classList.add("pronta");
    return;
  }
  try {
    await avvia3D();
    stanza.classList.add("pronta", "viva");
    if (fase === "carica") {
      fase = "stanza";
      accendi();
      if (g && !calma) {
        g.fromTo(tela, { opacity: 0 }, { opacity: 1, duration: 1.2, ease: "power1.inOut" });
        g.from(interfaccia(), { autoAlpha: 0, y: 12, duration: 0.7, delay: 0.5, stagger: 0.1, ease: "power3.out", clearProps: "all" });
      }
      $("[data-azione='avvicina']").focus({ preventScroll: true });
    }
  } catch (err) {
    console.warn("Stanza 3D non disponibile, uso la foto:", err);
    usaRiserva();
    if (fase === "carica") fase = "stanza";
    stanza.classList.add("pronta");
  }
}
avvio();
