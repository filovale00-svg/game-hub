// Game Hub: la "gaming room" all'ingresso del sito (cura di Forna).
//
// - All'apertura si vede una stanza da gaming in 3D. Cliccando lo schermo del PC
//   la telecamera ci "entra" e appare il sito. C'è sempre anche il bottone "Entra nel sito".
// - "Personalizza la stanza": luce, colore dei LED, muro, scrivania, PC e oggetti.
//   Le scelte restano salvate in questo browser (localStorage), non nei dati del sito.
// - Dal sito si torna nella stanza con il bottone in alto.
//
// Usa Three.js (gratuito, caricato da CDN in index.html) e GSAP per i movimenti.
// Se Three.js non si carica, o il browser non supporta il 3D, il sito si apre normalmente.
// Legge i file in data/ solo per mettere le copertine nei quadri: non li modifica.

import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { RectAreaLightUniformsLib } from "three/addons/lights/RectAreaLightUniformsLib.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

const radice = document.documentElement;
const g = window.gsap;
const calma = matchMedia("(prefers-reduced-motion: reduce)").matches;
const telefono = matchMedia("(max-width: 760px), (pointer: coarse)").matches;
const CDN = "https://cdn.cloudflare.steamstatic.com/steam/apps/";

// Se la pagina ha già rinunciato alla stanza (3D lento o assente), non la mostriamo subito
const mostraSubito = radice.classList.contains("con-stanza");

// ---------- Scelte di personalizzazione ----------
const SALVATAGGIO = "gamehub-stanza";
const PREDEFINITE = {
  atmosfera: "sera",
  led: "borgogna",
  muro: "scuro",
  scrivania: "nera",
  pc: "nero",
  listelli: false,
  mensola: true,
  quadri: true,
  verticale: true,
  pianta: true,
};
let scelte = { ...PREDEFINITE };
try {
  scelte = { ...PREDEFINITE, ...JSON.parse(localStorage.getItem(SALVATAGGIO) || "{}") };
} catch {}

const COLORI_LED = { borgogna: 0xd0223f, oro: 0xe8ac3a, bianco: 0xf6f0e8, ciano: 0x2cd5e6, viola: 0x8b4dff };
const SCRIVANIE = { nera: 0x1c191a, bianca: 0xe6e2dc, legno: 0x6e4a30 };
const MURI = { scuro: 0x1e1719, chiaro: 0xcfc8c0, borgogna: 0x3d111b };
const PC = { nero: 0x151314, bianco: 0xe7e4e0 };
const ATMOSFERE = {
  sera:   { cielo: 0.3,  lampada: 9,  colLampada: 0xffb26a, muro: 11, colMuro: 0xff9550, esposizione: 1.0,  bloom: 0.6,  env: 0.2,  fondo: 0x0a0607 },
  giorno: { cielo: 1.0,  lampada: 4,  colLampada: 0xfff3e6, muro: 5,  colMuro: 0xffffff, esposizione: 0.85, bloom: 0.12, env: 0.45, fondo: 0x1a1817 },
  notte:  { cielo: 0.06, lampada: 2,  colLampada: 0xffc890, muro: 2,  colMuro: 0x6a4cff, esposizione: 1.1,  bloom: 1.0,  env: 0.05, fondo: 0x030203 },
};

const GRUPPI = [
  { chiave: "atmosfera", nome: "Luce", opzioni: [["sera", "Sera"], ["giorno", "Giorno"], ["notte", "Notte"]] },
  { chiave: "led", nome: "Colore dei LED", colori: true, opzioni: [["borgogna", "Borgogna"], ["oro", "Oro"], ["bianco", "Bianco"], ["ciano", "Ciano"], ["viola", "Viola"]] },
  { chiave: "muro", nome: "Muro", opzioni: [["scuro", "Scuro"], ["chiaro", "Chiaro"], ["borgogna", "Borgogna"]] },
  { chiave: "scrivania", nome: "Scrivania", opzioni: [["nera", "Nera"], ["bianca", "Bianca"], ["legno", "Legno"]] },
  { chiave: "pc", nome: "PC e tastiera", opzioni: [["nero", "Neri"], ["bianco", "Bianchi"]] },
  { nome: "Oggetti", interruttori: [["listelli", "Pannello a listelli"], ["mensola", "Mensola"], ["quadri", "Quadri"], ["verticale", "Secondo monitor"], ["pianta", "Piante"]] },
];

// ---------- Scena ----------
const stanza = document.createElement("section");
stanza.id = "stanza";
stanza.setAttribute("aria-label", "La nostra gaming room");
stanza.innerHTML = `
  <canvas class="stanza-tela" aria-hidden="true"></canvas>
  <div class="stanza-marchio">Game Hub</div>
  <div class="stanza-fondo-comandi">
    <p class="stanza-suggerimento">${telefono ? "Tocca" : "Clicca"} lo schermo del PC per entrare</p>
    <div class="stanza-comandi">
      <button class="bottone" type="button" data-azione="entra">Entra nel sito</button>
      <button class="bottone bottone-vetro" type="button" data-azione="personalizza" aria-expanded="false" aria-controls="stanza-pannello">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/></svg>
        Personalizza la stanza
      </button>
    </div>
  </div>
  <aside class="stanza-pannello" id="stanza-pannello" hidden>
    <div class="stanza-pannello-testa">
      <h2>La tua gaming room</h2>
      <button class="bottone bottone-vetro bottone-tondo" type="button" data-azione="chiudi-pannello" aria-label="Chiudi la personalizzazione">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>
      </button>
    </div>
    <div class="stanza-gruppi"></div>
    <button class="stanza-ripristina" type="button" data-azione="ripristina">Torna alla stanza di partenza</button>
  </aside>`;
document.body.append(stanza);
if (!mostraSubito) stanza.hidden = true;

const tela = stanza.querySelector(".stanza-tela");
const renderer = new THREE.WebGLRenderer({ canvas: tela, antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(devicePixelRatio, telefono ? 1.25 : 1.75));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = !telefono;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0a0607);
scene.fog = new THREE.Fog(0x0a0607, 4.5, 10);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
RectAreaLightUniformsLib.init();

const camera = new THREE.PerspectiveCamera(34, 1, 0.05, 30);

// ---------- Materiali (alcuni cambiano con la personalizzazione) ----------
const mat = (color, roughness = 0.6, metalness = 0, extra = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
const M = {
  muro: mat(MURI.scuro, 0.95),
  pavimento: mat(0x2a201b, 0.75),
  tappeto: mat(0x3a3537, 1),
  scrivania: mat(SCRIVANIE.nera, 0.55),
  scuro: mat(0x0f0d0e, 0.45),
  gomma: mat(0x1a1819, 0.9),
  metallo: mat(0x9a9590, 0.35, 0.8),
  tappetino: mat(0x2c2a2c, 1),
  pc: mat(PC.nero, 0.4, 0.2),
  tasti: mat(0x1d1b1c, 0.5),
  vetro: new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.16 }),
  led: mat(0x000000, 0.4, 0, { emissive: COLORI_LED.borgogna, emissiveIntensity: 4 }),
  lampadaLuce: mat(0x000000, 0.4, 0, { emissive: 0xfff1e0, emissiveIntensity: 3 }),
  carta: mat(0xb9b2a9, 0.9),
  foglia: mat(0x2f5a2c, 0.7),
  vaso: mat(0xdcd6cf, 0.6),
  libri: [mat(0x7a1424, 0.8), mat(0xe6e0d8, 0.8), mat(0x24201f, 0.8), mat(0xb98a2e, 0.7)],
  pupazzi: [mat(0xd9ae55, 0.5), mat(0xa3203a, 0.5), mat(0xf2eae1, 0.5)],
};

function cassa(w, h, d, m, r = 0.006) {
  const raggio = Math.min(r, w / 2 - 0.0005, h / 2 - 0.0005, d / 2 - 0.0005);
  const geo = raggio > 0.001 ? new RoundedBoxGeometry(w, h, d, 2, raggio) : new THREE.BoxGeometry(w, h, d);
  return new THREE.Mesh(geo, m);
}
function metti(oggetto, x, y, z, genitore = scene) {
  oggetto.position.set(x, y, z);
  genitore.add(oggetto);
  return oggetto;
}
const gruppo = () => metti(new THREE.Group(), 0, 0, 0);

// Misure in metri
const PIANO = 0.75;         // altezza del piano della scrivania
const MURO_Z = -0.8;
const SCHERMO = new THREE.Vector3(0, 1.07, -0.586);
const SCHERMO_L = 0.7;
const SCHERMO_A = 0.39;

// ---------- Stanza ----------
const pavimento = metti(new THREE.Mesh(new THREE.PlaneGeometry(14, 14), M.pavimento), 0, 0, 0);
pavimento.rotation.x = -Math.PI / 2;
const tappeto = metti(new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.7), M.tappeto), 0, 0.003, 0.35);
tappeto.rotation.x = -Math.PI / 2;
metti(new THREE.Mesh(new THREE.PlaneGeometry(14, 6), M.muro), 0, 3, MURO_Z);
metti(cassa(14, 0.08, 0.015, M.muro, 0), 0, 0.04, MURO_Z + 0.008);

// Pannello a listelli dietro la scrivania
const listelli = gruppo();
metti(cassa(2.1, 1.05, 0.01, M.scuro, 0), 0, PIANO + 0.52, MURO_Z + 0.006, listelli);
{
  const n = 42;
  const geo = new THREE.BoxGeometry(0.026, 1.05, 0.022);
  const inst = new THREE.InstancedMesh(geo, M.scrivania, n);
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < n; i++) {
    m4.makeTranslation(-1.03 + i * (2.06 / (n - 1)), PIANO + 0.52, MURO_Z + 0.02);
    inst.setMatrixAt(i, m4);
  }
  listelli.add(inst);
}

// ---------- Scrivania ----------
metti(cassa(1.8, 0.04, 0.7, M.scrivania, 0.008), 0, PIANO - 0.02, -0.43);
for (const lato of [-1, 1]) {
  const x = lato * 0.68;
  metti(cassa(0.4, PIANO - 0.04, 0.6, M.scrivania, 0.006), x, (PIANO - 0.04) / 2, -0.46);
  for (let k = 0; k < 4; k++) {
    const y = 0.1 + k * 0.165;
    metti(cassa(0.38, 0.004, 0.004, M.scuro, 0), x, y + 0.075, -0.159);
    metti(cassa(0.1, 0.012, 0.01, M.scuro, 0.003), x, y + 0.05, -0.155);
  }
}
metti(cassa(0.9, 0.003, 0.36, M.tappetino, 0), -0.02, PIANO + 0.0015, -0.27);

// Tastiera con i tasti
{
  const base = metti(cassa(0.34, 0.02, 0.12, M.pc, 0.006), -0.05, PIANO + 0.013, -0.25);
  base.rotation.x = 0.04;
  const col = 15, righe = 5, passo = 0.0212;
  const inst = new THREE.InstancedMesh(new RoundedBoxGeometry(0.018, 0.011, 0.018, 1, 0.003), M.tasti, col * righe);
  const m4 = new THREE.Matrix4();
  let i = 0;
  for (let r = 0; r < righe; r++) for (let c = 0; c < col; c++) {
    m4.makeTranslation(-0.148 + c * passo, 0.014, -0.042 + r * passo);
    inst.setMatrixAt(i++, m4);
  }
  base.add(inst);
}
metti(cassa(0.062, 0.032, 0.105, M.pc, 0.016), 0.25, PIANO + 0.016, -0.24);

// Monitor principale
metti(cassa(0.22, 0.012, 0.16, M.metallo, 0.004), 0, PIANO + 0.006, -0.62);
metti(cassa(0.04, 0.22, 0.025, M.metallo, 0.005), 0, PIANO + 0.12, -0.65);
const monitor = metti(cassa(0.74, 0.43, 0.025, M.scuro, 0.008), 0, SCHERMO.y, -0.6);
const telaSchermo = document.createElement("canvas");
telaSchermo.width = 1024;
telaSchermo.height = 570;
const trama = new THREE.CanvasTexture(telaSchermo);
trama.colorSpace = THREE.SRGBColorSpace;
trama.anisotropy = 8;
const schermo = metti(new THREE.Mesh(new THREE.PlaneGeometry(SCHERMO_L, SCHERMO_A), new THREE.MeshBasicMaterial({ map: trama, toneMapped: false })), SCHERMO.x, SCHERMO.y, SCHERMO.z);

// Barra luminosa sopra il monitor
metti(cassa(0.5, 0.022, 0.03, M.scuro, 0.008), 0, SCHERMO.y + 0.235, -0.57);
metti(cassa(0.46, 0.003, 0.012, M.lampadaLuce, 0), 0, SCHERMO.y + 0.223, -0.56);

// Casse
for (const lato of [-1, 1]) {
  const x = lato * 0.47;
  const c = metti(cassa(0.13, 0.21, 0.15, M.scuro, 0.01), x, PIANO + 0.105, -0.58);
  const cono = (r, y) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.8, 0.01, 32), M.gomma);
    m.rotation.x = Math.PI / 2;
    return metti(m, 0, y, 0.076, c);
  };
  cono(0.045, -0.03);
  cono(0.018, 0.06);
}

// PC con vetro, ventole e LED
const ventole = [];
{
  const pc = metti(new THREE.Group(), 0.7, PIANO, -0.5);
  const W = 0.25, H = 0.5, D = 0.46;
  metti(cassa(W, 0.02, D, M.pc, 0.006), 0, 0.01, 0, pc);
  metti(cassa(W, 0.02, D, M.pc, 0.006), 0, H - 0.01, 0, pc);
  metti(cassa(0.012, H, D, M.pc, 0.004), W / 2 - 0.006, H / 2, 0, pc);
  metti(cassa(W, H, 0.012, M.pc, 0.004), 0, H / 2, -D / 2 + 0.006, pc);
  metti(cassa(0.004, H - 0.04, D - 0.02, M.vetro, 0), -W / 2 + 0.002, H / 2, 0, pc);
  metti(cassa(W - 0.01, H - 0.04, 0.004, M.vetro, 0), 0, H / 2, D / 2 - 0.002, pc);
  metti(cassa(0.004, H - 0.08, D - 0.08, M.scuro, 0), W / 2 - 0.016, H / 2, 0, pc);
  const scheda = metti(cassa(0.16, 0.035, 0.28, M.scuro, 0.004), 0.02, 0.19, -0.02, pc);
  metti(cassa(0.16, 0.004, 0.24, M.led, 0), 0, -0.019, 0, scheda);
  metti(cassa(0.05, 0.05, 0.05, M.metallo, 0.008), 0.05, 0.34, -0.1, pc);
  const anello = new THREE.TorusGeometry(0.052, 0.005, 12, 48);
  for (let k = 0; k < 3; k++) {
    const v = metti(new THREE.Group(), 0, 0.11 + k * 0.13, D / 2 - 0.03, pc);
    metti(new THREE.Mesh(anello, M.led), 0, 0, 0, v);
    const pale = metti(new THREE.Group(), 0, 0, 0, v);
    for (let p = 0; p < 7; p++) {
      const pala = metti(cassa(0.044, 0.016, 0.003, M.scuro, 0), 0.024, 0, 0, new THREE.Group());
      pala.parent.rotation.z = (p / 7) * Math.PI * 2;
      pala.rotation.x = 0.4;
      pale.add(pala.parent);
    }
    metti(new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.006, 20), M.scuro), 0, 0, 0, pale).rotation.x = Math.PI / 2;
    ventole.push(pale);
  }
  var luceCase = metti(new THREE.PointLight(COLORI_LED.borgogna, 0.6, 0.9, 2), 0, 0.25, 0, pc);
}

// Secondo monitor in verticale, con la copertina di un gioco
const verticale = gruppo();
const posterVerticale = mat(0x221a1c, 0.6, 0, { emissive: 0xffffff, emissiveIntensity: 0, emissiveMap: null });
{
  const v = metti(new THREE.Group(), -0.75, PIANO, -0.55, verticale);
  v.rotation.y = 0.32;
  metti(cassa(0.16, 0.01, 0.13, M.metallo, 0.004), 0, 0.005, 0, v);
  metti(cassa(0.03, 0.1, 0.02, M.metallo, 0.005), 0, 0.05, -0.03, v);
  metti(cassa(0.3, 0.52, 0.022, M.scuro, 0.008), 0, 0.37, -0.02, v);
  metti(new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.5), posterVerticale), 0, 0.37, -0.008, v);
}

// Mensola con oggetti e striscia LED
const mensola = gruppo();
metti(cassa(1.9, 0.03, 0.22, M.scrivania, 0.006), 0, 1.78, MURO_Z + 0.11, mensola);
metti(cassa(1.82, 0.005, 0.01, M.led, 0), 0, 1.762, MURO_Z + 0.03, mensola);
{
  const tast = metti(cassa(0.3, 0.025, 0.1, M.carta, 0.006), -0.52, 1.808, MURO_Z + 0.12, mensola);
  tast.rotation.y = 0.05;
  const pad = metti(cassa(0.15, 0.04, 0.09, M.pc, 0.02), 0.02, 1.815, MURO_Z + 0.12, mensola);
  for (const s of [-1, 1]) metti(new THREE.Mesh(new THREE.SphereGeometry(0.03, 16, 12), M.pc), s * 0.055, -0.008, 0.01, pad);
  M.pupazzi.forEach((m, i) => {
    const x = 0.3 + i * 0.07;
    metti(new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.02, 0.055, 16), m), x, 1.823, MURO_Z + 0.12, mensola);
    metti(new THREE.Mesh(new THREE.SphereGeometry(0.022, 16, 12), m), x, 1.872, MURO_Z + 0.12, mensola);
  });
  const altezze = [0.2, 0.22, 0.18, 0.21];
  altezze.forEach((h, i) => metti(cassa(0.03, h, 0.15, M.libri[i], 0.003), 0.66 + i * 0.033, 1.795 + h / 2, MURO_Z + 0.11, mensola));
  const vaso = metti(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.08, 20), M.vaso), -0.84, 1.835, MURO_Z + 0.12, mensola);
  pianticella(vaso, 0.05, 9, 0.11);
  // Edera che scende dalla mensola
  for (let k = 0; k < 9; k++) {
    const f = metti(new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), M.foglia), -0.87 - Math.sin(k) * 0.02, 1.76 - k * 0.045, MURO_Z + 0.17 + Math.cos(k * 1.3) * 0.015, mensola);
    f.scale.set(1, 0.55, 0.35);
    f.rotation.z = k * 0.7;
  }
}

function pianticella(genitore, base, n, altezza) {
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2;
    const f = metti(new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), M.foglia), Math.cos(a) * base * 0.6, altezza * (0.5 + (k % 3) * 0.2), Math.sin(a) * base * 0.6, genitore);
    f.scale.set(1, 0.4, 0.55);
    f.rotation.set(0.3, a, 0.5);
  }
}

// Quadri con le copertine dei nostri giochi
const quadri = gruppo();
const posterQuadri = [];
for (const x of [-0.3, 0, 0.3]) {
  metti(cassa(0.24, 0.32, 0.016, M.scuro, 0.003), x, 1.53, MURO_Z + 0.03, quadri);
  metti(new THREE.Mesh(new THREE.PlaneGeometry(0.21, 0.29), M.carta), x, 1.53, MURO_Z + 0.0385, quadri);
  const m = mat(0x2a2224, 0.7);
  posterQuadri.push(m);
  metti(new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.25), m), x, 1.53, MURO_Z + 0.039, quadri);
}

// Pianta grande a terra
const pianta = gruppo();
{
  const vaso = metti(new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.12, 0.34, 28), M.vaso), -1.2, 0.17, -0.45, pianta);
  for (let k = 0; k < 26; k++) {
    const a = k * 2.4;
    const h = 0.25 + (k / 26) * 0.75;
    const r = 0.05 + Math.sin(k) * 0.03 + (k / 26) * 0.12;
    const f = metti(new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8), M.foglia), Math.cos(a) * r, h, Math.sin(a) * r, vaso);
    f.scale.set(1, 0.35, 0.6);
    f.rotation.set(0.4, a, 0.6);
  }
  metti(new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.01, 0.6, 8), M.foglia), 0, 0.45, 0, vaso);
}

// Ombre: tutto proietta e riceve, tranne il vetro
scene.traverse(o => {
  if (o.isMesh) {
    o.castShadow = o.material !== M.vetro;
    o.receiveShadow = true;
  }
});

// ---------- Luci ----------
const cielo = new THREE.HemisphereLight(0xfff4ea, 0x1a1214, 0.35);
scene.add(cielo);

// Barra luminosa sopra il monitor: illumina la scrivania
const lampada = metti(new THREE.SpotLight(0xffb26a, 9, 2.2, 1.0, 0.85, 2), 0, SCHERMO.y + 0.22, -0.55);
lampada.target.position.set(0, PIANO, -0.25);
scene.add(lampada.target);
lampada.castShadow = !telefono;
lampada.shadow.mapSize.set(1024, 1024);
lampada.shadow.bias = -0.0004;
lampada.shadow.camera.near = 0.05;

// Luce calda sul muro, come nelle foto di riferimento
const luceMuro = metti(new THREE.SpotLight(0xff9550, 11, 6, 0.75, 1, 2), 0, 2.9, 0.4);
luceMuro.target.position.set(0, 1.4, MURO_Z);
scene.add(luceMuro.target);

// Striscia LED sotto la mensola e luce dietro il monitor
const ledMensola = metti(new THREE.RectAreaLight(COLORI_LED.borgogna, 10, 1.8, 0.05), 0, 1.758, MURO_Z + 0.04);
ledMensola.lookAt(0, 0, MURO_Z + 0.04);
const ledMonitor = metti(new THREE.RectAreaLight(COLORI_LED.borgogna, 9, 0.7, 0.36), 0, SCHERMO.y, -0.62);
ledMonitor.lookAt(0, SCHERMO.y, MURO_Z);
const luceSchermo = metti(new THREE.RectAreaLight(0xffd8d8, 3, SCHERMO_L, SCHERMO_A), SCHERMO.x, SCHERMO.y, SCHERMO.z + 0.002);
luceSchermo.lookAt(SCHERMO.x, SCHERMO.y, 2);

// ---------- Effetto bagliore sui LED ----------
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bagliore = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.6, 0.55, 0.88);
composer.addPass(bagliore);
composer.addPass(new OutputPass());

// ---------- Schermo del PC ----------
let schermoAcceso = false;
function disegnaSchermo() {
  const c = telaSchermo.getContext("2d");
  const W = telaSchermo.width, H = telaSchermo.height;
  const fondo = c.createLinearGradient(0, 0, W, H);
  fondo.addColorStop(0, "#22070d");
  fondo.addColorStop(1, "#060304");
  c.fillStyle = fondo;
  c.fillRect(0, 0, W, H);
  const luce = c.createRadialGradient(W * 0.25, H * 0.15, 10, W * 0.25, H * 0.15, W * 0.8);
  luce.addColorStop(0, schermoAcceso ? "rgba(190,40,70,0.7)" : "rgba(163,32,58,0.45)");
  luce.addColorStop(1, "rgba(163,32,58,0)");
  c.fillStyle = luce;
  c.fillRect(0, 0, W, H);

  // Mirino oro, il segno del sito
  c.strokeStyle = schermoAcceso ? "#f2c66c" : "#b98a2e";
  c.lineWidth = 9;
  c.lineCap = "square";
  const m = schermoAcceso ? 34 : 46, l = 72;
  for (const [x, y, sx, sy] of [[m, m, 1, 1], [W - m, m, -1, 1], [W - m, H - m, -1, -1], [m, H - m, 1, -1]]) {
    c.beginPath();
    c.moveTo(x, y + sy * l);
    c.lineTo(x, y);
    c.lineTo(x + sx * l, y);
    c.stroke();
  }

  c.fillStyle = "#f2eae1";
  c.font = "700 128px 'Chakra Petch', sans-serif";
  c.textBaseline = "alphabetic";
  c.fillText("Game Hub", 96, 300);
  const largo = c.measureText("Game Hub").width;
  c.fillStyle = "#d9ae55";
  c.fillRect(96 + largo + 14, 300 - 27, 27, 27);
  c.fillStyle = schermoAcceso ? "#f2eae1" : "#a39890";
  c.font = "500 42px 'Hanken Grotesk', sans-serif";
  c.fillText(schermoAcceso ? "Clicca per entrare" : "L'archivio dei nostri giochi", 100, 382);
  trama.needsUpdate = true;
}
disegnaSchermo();
document.fonts?.load("700 128px 'Chakra Petch'").then(disegnaSchermo).catch(() => {});

// ---------- Copertine dei giochi nei quadri ----------
const caricatore = new THREE.TextureLoader();
caricatore.setCrossOrigin("anonymous");
const caricaTrama = url => new Promise(ok => caricatore.load(url, t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; ok(t); }, undefined, () => ok(null)));

async function copertine() {
  try {
    const index = await (await fetch("data/index.json")).json();
    const giochi = (await Promise.all((index.games || []).map(f => fetch(`data/games/${f}`).then(r => r.json()).catch(() => null))))
      .filter(gm => gm && gm.steamAppId != null);
    for (let i = giochi.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [giochi[i], giochi[j]] = [giochi[j], giochi[i]];
    }
    const destinazioni = [...posterQuadri, posterVerticale];
    let k = 0;
    for (const gm of giochi) {
      if (k >= destinazioni.length) break;
      const t = await caricaTrama(`${CDN}${gm.steamAppId}/library_600x900.jpg`);
      if (!t) continue;
      const m = destinazioni[k++];
      m.map = t;
      m.color.set(0xffffff);
      if (m === posterVerticale) {
        // Lo schermo verticale è acceso: la copertina brilla un po'
        m.emissiveMap = t;
        m.emissiveIntensity = 0.3;
      }
      m.needsUpdate = true;
    }
  } catch {}
}
copertine();

// ---------- Applica le scelte ----------
function applica() {
  const a = ATMOSFERE[scelte.atmosfera] || ATMOSFERE.sera;
  const led = new THREE.Color(COLORI_LED[scelte.led] ?? COLORI_LED.borgogna);
  cielo.intensity = a.cielo;
  lampada.intensity = a.lampada;
  lampada.color.set(a.colLampada);
  M.lampadaLuce.emissive.set(a.colLampada);
  luceMuro.intensity = a.muro;
  luceMuro.color.set(a.colMuro);
  renderer.toneMappingExposure = a.esposizione;
  bagliore.strength = a.bloom;
  scene.environmentIntensity = a.env;
  scene.background.set(a.fondo);
  scene.fog.color.set(a.fondo);

  M.led.emissive.copy(led);
  ledMensola.color.copy(led);
  ledMonitor.color.copy(led);
  luceCase.color.copy(led);

  M.muro.color.set(MURI[scelte.muro] ?? MURI.scuro);
  M.scrivania.color.set(SCRIVANIE[scelte.scrivania] ?? SCRIVANIE.nera);
  M.scrivania.roughness = scelte.scrivania === "legno" ? 0.65 : 0.5;
  M.pc.color.set(PC[scelte.pc] ?? PC.nero);
  M.tasti.color.set(scelte.pc === "bianco" ? 0xeeeae4 : 0x1d1b1c);

  listelli.visible = !!scelte.listelli;
  mensola.visible = !!scelte.mensola;
  quadri.visible = !!scelte.quadri;
  verticale.visible = !!scelte.verticale;
  pianta.visible = !!scelte.pianta;
  ledMensola.visible = !!scelte.mensola;

  try { localStorage.setItem(SALVATAGGIO, JSON.stringify(scelte)); } catch {}
  for (const b of stanza.querySelectorAll("[data-scelta]")) {
    const [chiave, valore] = b.dataset.scelta.split(":");
    b.setAttribute("aria-pressed", String(valore === undefined ? !!scelte[chiave] : scelte[chiave] === valore));
  }
}

// ---------- Pannello "Personalizza la stanza" ----------
const pannello = stanza.querySelector(".stanza-pannello");
stanza.querySelector(".stanza-gruppi").innerHTML = GRUPPI.map(gr => `
  <fieldset class="stanza-gruppo">
    <legend>${gr.nome}</legend>
    <div class="stanza-scelte">
      ${gr.interruttori
        ? gr.interruttori.map(([k, nome]) => `<button type="button" class="stanza-scelta interruttore" data-scelta="${k}">${nome}</button>`).join("")
        : gr.opzioni.map(([v, nome]) => `<button type="button" class="stanza-scelta" data-scelta="${gr.chiave}:${v}">${gr.colori ? `<span class="campione" style="background:#${COLORI_LED[v].toString(16).padStart(6, "0")}"></span>` : ""}${nome}</button>`).join("")}
    </div>
  </fieldset>`).join("");

const bottonePersonalizza = stanza.querySelector("[data-azione='personalizza']");
function apriPannello(aperto) {
  pannello.hidden = !aperto;
  bottonePersonalizza.setAttribute("aria-expanded", String(aperto));
  stanza.classList.toggle("personalizzando", aperto);
  if (aperto) {
    pannello.querySelector("button")?.focus();
    if (g && !calma) g.from(pannello, { autoAlpha: 0, x: 24, duration: 0.4, ease: "power3.out", clearProps: "all" });
  } else {
    bottonePersonalizza.focus();
  }
  inquadra();
}

stanza.addEventListener("click", e => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.dataset.scelta) {
    const [chiave, valore] = b.dataset.scelta.split(":");
    scelte[chiave] = valore === undefined ? !scelte[chiave] : valore;
    applica();
    return;
  }
  const azione = b.dataset.azione;
  if (azione === "entra") entra();
  if (azione === "personalizza") apriPannello(pannello.hidden);
  if (azione === "chiudi-pannello") apriPannello(false);
  if (azione === "ripristina") {
    scelte = { ...PREDEFINITE };
    applica();
  }
});
pannello.addEventListener("keydown", e => e.key === "Escape" && apriPannello(false));

// ---------- Inquadratura ----------
const posizione = new THREE.Vector3();   // dove sta la telecamera (senza l'effetto del mouse)
const guarda = new THREE.Vector3();      // dove guarda
const base = { pos: new THREE.Vector3(), guarda: new THREE.Vector3() };
let spinta = { x: 0, y: 0 };
let mira = { x: 0, y: 0 };
let parallasse = 1;
let dentro = false; // telecamera nello schermo

function inquadra() {
  const w = stanza.clientWidth || innerWidth;
  const h = stanza.clientHeight || innerHeight;
  renderer.setSize(w, h, false);
  composer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  // Con il pannello aperto (su PC) la stanza si sposta un po' a sinistra
  const conPannello = !pannello.hidden && w > 760;
  // Sul telefono il pannello copre la parte bassa: la stanza sale
  const pannelloSotto = !pannello.hidden && w <= 760;
  const aspetto = camera.aspect;
  const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const larghezza = aspetto < 1 ? 1.35 : 2.5;
  const distanza = Math.max(larghezza / 2 / (tan * aspetto), 0.9 / tan);
  // Con il pannello sotto, la telecamera guarda più in basso: la stanza finisce nella metà alta
  base.guarda.set(conPannello ? 0.35 : 0, pannelloSotto ? 1.2 - distanza * tan * 0.48 : 1.2, -0.45);
  base.pos.set(conPannello ? 0.25 : 0, 1.32, base.guarda.z + distanza);
  if (!dentro && !animando) {
    if (g && !calma && ciclo) {
      g.to(posizione, { x: base.pos.x, y: base.pos.y, z: base.pos.z, duration: 0.8, ease: "power3.out", overwrite: true });
      g.to(guarda, { x: base.guarda.x, y: base.guarda.y, z: base.guarda.z, duration: 0.8, ease: "power3.out", overwrite: true });
    } else {
      posizione.copy(base.pos);
      guarda.copy(base.guarda);
    }
  }
}
let animando = false;

function distanzaSchermo() {
  const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  // Abbastanza vicino da riempire lo schermo del browser con lo schermo del PC
  return Math.min(SCHERMO_A / 2 / tan, SCHERMO_L / 2 / (tan * camera.aspect)) * 0.96;
}

// ---------- Mouse: parallasse, schermo che si accende, clic ----------
const raggio = new THREE.Raycaster();
const puntatore = new THREE.Vector2();
function sopraSchermo(e) {
  const r = tela.getBoundingClientRect();
  puntatore.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  raggio.setFromCamera(puntatore, camera);
  return raggio.intersectObjects([schermo, monitor], false).length > 0;
}
tela.addEventListener("pointermove", e => {
  if (e.pointerType === "mouse") {
    mira.x = (e.clientX / innerWidth) * 2 - 1;
    mira.y = (e.clientY / innerHeight) * 2 - 1;
  }
  const sopra = sopraSchermo(e);
  tela.style.cursor = sopra ? "pointer" : "";
  if (sopra !== schermoAcceso) {
    schermoAcceso = sopra;
    disegnaSchermo();
    luceSchermo.intensity = sopra ? 5 : 3;
  }
});
tela.addEventListener("pointerleave", () => {
  mira.x = mira.y = 0;
  if (schermoAcceso) {
    schermoAcceso = false;
    disegnaSchermo();
  }
});
tela.addEventListener("click", e => {
  if (sopraSchermo(e)) entra();
});

// ---------- Entrare nel sito e tornare nella stanza ----------
let ciclo = 0;
let tempo = 0;
function disegna(t) {
  ciclo = requestAnimationFrame(disegna);
  const dt = Math.min(0.05, (t - tempo) / 1000 || 0.016);
  tempo = t;
  spinta.x += (mira.x - spinta.x) * 0.05;
  spinta.y += (mira.y - spinta.y) * 0.05;
  const forza = calma ? 0 : parallasse;
  camera.position.set(posizione.x + spinta.x * 0.18 * forza, posizione.y - spinta.y * 0.08 * forza, posizione.z);
  camera.lookAt(guarda);
  if (!calma) for (const v of ventole) v.rotation.z -= dt * 9;
  composer.render();
}
function accendi() {
  if (!ciclo) ciclo = requestAnimationFrame(disegna);
}
function spegni() {
  cancelAnimationFrame(ciclo);
  ciclo = 0;
}

const interfaccia = () => stanza.querySelectorAll(".stanza-marchio, .stanza-fondo-comandi, .stanza-pannello:not([hidden])");

function entra() {
  if (dentro || animando) return;
  apriPannello(false);
  const fine = () => {
    animando = false;
    dentro = true;
    stanza.hidden = true;
    stanza.style.opacity = "";
    radice.classList.remove("con-stanza");
    radice.style.overflow = "";
    spegni();
    document.querySelector("#tabs button.active")?.focus({ preventScroll: true });
    window.dispatchEvent(new CustomEvent("gamehub:entrato"));
  };
  if (!g || calma) {
    radice.classList.remove("con-stanza");
    return fine();
  }
  animando = true;
  const d = distanzaSchermo();
  g.timeline({ onComplete: fine })
    .to(interfaccia(), { autoAlpha: 0, duration: 0.3, ease: "power1.out" }, 0)
    .to({}, { duration: 0.01, onStart: () => { parallasse = 0; } }, 0)
    .to(posizione, { x: SCHERMO.x, y: SCHERMO.y, z: SCHERMO.z + d, duration: 1.5, ease: "power3.inOut" }, 0)
    .to(guarda, { x: SCHERMO.x, y: SCHERMO.y, z: SCHERMO.z, duration: 1.5, ease: "power3.inOut" }, 0)
    .call(() => radice.classList.remove("con-stanza"), null, 1.25)
    .to(stanza, { opacity: 0, duration: 0.55, ease: "power1.inOut" }, 1.25);
}

function torna() {
  if (animando) return;
  stanza.hidden = false;
  radice.style.overflow = "hidden";
  inquadra();
  accendi();
  const fine = () => {
    animando = false;
    dentro = false;
    parallasse = 1;
    radice.classList.add("con-stanza");
    stanza.querySelector("[data-azione='entra']").focus({ preventScroll: true });
  };
  if (!g || calma) {
    posizione.copy(base.pos);
    guarda.copy(base.guarda);
    g?.set(interfaccia(), { clearProps: "all" });
    return fine();
  }
  animando = true;
  const d = distanzaSchermo();
  posizione.set(SCHERMO.x, SCHERMO.y, SCHERMO.z + d);
  guarda.copy(SCHERMO);
  g.timeline({ onComplete: fine })
    .fromTo(stanza, { opacity: 0 }, { opacity: 1, duration: 0.4, ease: "power1.out" }, 0)
    .to(posizione, { x: base.pos.x, y: base.pos.y, z: base.pos.z, duration: 1.4, ease: "power3.inOut" }, 0.15)
    .to(guarda, { x: base.guarda.x, y: base.guarda.y, z: base.guarda.z, duration: 1.4, ease: "power3.inOut" }, 0.15)
    .fromTo(interfaccia(), { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.5, ease: "power1.out", clearProps: "opacity,visibility" }, 1.2);
}

// Bottone nel sito per tornare nella stanza
const bottoneTorna = document.createElement("button");
bottoneTorna.type = "button";
bottoneTorna.className = "bottone bottone-vetro torna-stanza";
bottoneTorna.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M9 20h6M12 16v4"/></svg>La stanza`;
bottoneTorna.addEventListener("click", torna);
document.querySelector(".top")?.append(bottoneTorna);

// ---------- Avvio ----------
addEventListener("resize", inquadra);
applica();
inquadra();
if (mostraSubito) {
  radice.style.overflow = "hidden";
  window.__stanzaPronta = true;
  accendi();
  if (g && !calma) {
    g.fromTo(stanza, { opacity: 0 }, { opacity: 1, duration: 0.8, ease: "power1.out", clearProps: "opacity" });
    const arrivo = base.pos.clone();
    posizione.set(arrivo.x - 0.25, arrivo.y + 0.12, arrivo.z + 0.6);
    g.to(posizione, { x: arrivo.x, y: arrivo.y, z: arrivo.z, duration: 2.2, ease: "power3.out" });
    g.from(interfaccia(), { autoAlpha: 0, y: 12, duration: 0.7, delay: 0.9, stagger: 0.1, ease: "power3.out", clearProps: "all" });
  }
  stanza.querySelector("[data-azione='entra']").focus({ preventScroll: true });
} else {
  dentro = true;
}
