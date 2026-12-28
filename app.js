// ===================== CENTRALIZED LAUNCH CONFIG =====================
// Swap ticker, name, handle, domain and CA, then flip liveMode: true at launch.
const TOKEN_CONFIG = {
  name: "Grow",
  ticker: "$GROW",
  xHandle: "@usegrowfun",
  xUrl: "https://x.com/usegrowfun",
  domain: "usegrow.fun",
  ca: "zyGC7a6SQe52tqePFwmrPhGSTArnNWkksWtLM1dpump", // live contract address / mint
  liveMode: true,         // false = demo preview + simulator; true = live MC drives the beard
  demoStartMc: 4000,      // hero MC while in demo (pre-launch shows ~$4K)
  demoAmbient: true,      // gentle demo buys/sells so the preview feels alive
  pollIntervalMs: 2000,
  supply: 1e9,            // pump.fun supply, used to turn Jupiter price into MC
};
// =====================================================================

const MIN_MC = 4000;
const MAX_MC = 1000000;
const SOL_MINT = "So11111111111111111111111111111111111111112";

const STAGES = [
  { key: "stubble",  name: "Stubble",       mc: 4000,   color: "#8A4E2A" },
  { key: "lumber",   name: "Lumberjack",    mc: 10000,  color: "#7A4526" },
  { key: "wizard",   name: "Wizard",        mc: 25000,  color: "#9A5A2E" },
  { key: "floor",    name: "Floor Dragger", mc: 75000,  color: "#B8742F" },
  { key: "sky",      name: "Skyscraper",    mc: 150000, color: "#C98A36" },
  { key: "cloud",    name: "Cloud Sweeper", mc: 350000, color: "#D9A24A" },
  { key: "cosmic",   name: "Cosmic Beard",  mc: 750000, color: "#E7C27A" },
];

// charms woven into the beard, placed where the tip was when that MC was reached
const CHARMS = [
  { mc: 10000,  kind: "comb" },
  { mc: 25000,  kind: "ring" },
  { mc: 75000,  kind: "neon" },
  { mc: 150000, kind: "crown" },
  { mc: 350000, kind: "crystal" },
  { mc: 750000, kind: "planet" },
];

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const LOG_MIN = Math.log(MIN_MC), LOG_MAX = Math.log(MAX_MC);
const mcToT = (mc) => clamp((Math.log(clamp(mc, MIN_MC, MAX_MC)) - LOG_MIN) / (LOG_MAX - LOG_MIN), 0, 1);
const tToMc = (t) => Math.exp(LOG_MIN + clamp(t, 0, 1) * (LOG_MAX - LOG_MIN));

function formatMc(v) {
  if (v >= 1e6 || (v >= 1e3 && Number((v / 1e3).toFixed(1)) >= 1000)) {
    const m = v / 1e6;
    if (m >= 10) return "$" + m.toFixed(0) + "M";
    const two = m.toFixed(2);
    return "$" + (two.endsWith("0") ? m.toFixed(1) : two) + "M";
  }
  if (v >= 1e3) return "$" + (v / 1e3).toFixed(1).replace(/\.0$/, "") + "K";
  return "$" + Math.round(v);
}
function stageIndexForMc(mc) {
  let idx = 0;
  for (let i = 0; i < STAGES.length; i++) if (mc >= STAGES[i].mc) idx = i;
  return idx;
}

// Visual beard length in px (log-scaled so $4K..$1M all read well)
const beardPxForMc = (mc) => 26 + Math.pow(mcToT(mc), 1.5) * 2900;

// Physical beard length in metres, log-interpolated between stage stops
const LEN_STOPS = [
  [4000, 0.04], [10000, 0.35], [25000, 1.8], [75000, 12],
  [150000, 120], [350000, 4500], [750000, 1.0e8], [1000000, 3.6e8],
];
function lengthMForMc(mc) {
  mc = clamp(mc, MIN_MC, MAX_MC);
  for (let i = 0; i < LEN_STOPS.length - 1; i++) {
    const [m0, a0] = LEN_STOPS[i], [m1, a1] = LEN_STOPS[i + 1];
    if (mc >= m0 && mc <= m1) {
      const k = (Math.log(mc) - Math.log(m0)) / (Math.log(m1) - Math.log(m0));
      return Math.exp(Math.log(a0) + k * (Math.log(a1) - Math.log(a0)));
    }
  }
  return LEN_STOPS[LEN_STOPS.length - 1][1];
}
function formatLen(m) {
  if (m < 1) return Math.round(m * 100) + " cm";
  if (m < 1000) return (m < 10 ? m.toFixed(1).replace(/\.0$/, "") : Math.round(m).toString()) + " m";
  const km = m / 1000;
  if (km < 1000) return (km < 10 ? km.toFixed(1).replace(/\.0$/, "") : Math.round(km).toString()) + " km";
  if (km < 1e6) return Math.round(km / 1000) + "K km";
  return (km / 1e6).toFixed(1).replace(/\.0$/, "") + "M km";
}

// ===================== STATE =====================
const state = {
  mc: TOKEN_CONFIG.demoStartMc,
  targetMc: TOKEN_CONFIG.demoStartMc,
  len: beardPxForMc(TOKEN_CONFIG.demoStartMc),
  simOverride: false,
  simOpen: false,
  inspecting: false,
  inspectCam: 0,
  cam: 0,
  camTarget: 0,
  shake: 0,
  time: 0,
  bounce: 0, bounceV: 0,
  mood: 0,          // +1 happy buy, -1 shocked sell
  moodT: 0,
  blink: 0,
  sparkles: [],
  tufts: [],
  confetti: [],
  pops: [],
  shears: null,
  feed: [],
  frozen: false,
};

const $ = (id) => document.getElementById(id);
const el = {
  stage: $("stage"), cv: $("cv"),
  brand: $("brand-word"), ticker: $("bar-ticker"), altZone: $("alt-zone"), altFloor: $("alt-floor"), altDot: $("alt-dot"),
  caText: $("ca-text"), caPill: $("ca-pill"), xLink: $("x-link"), xHandle: $("x-handle"),
  introMode: $("intro-mode"), introDot: $("intro-dot"),
  feedTitle: $("feed-title"), feedDot: $("feed-dot"), feedList: $("feed-list"),
  mmRail: $("mm-rail"), mmView: $("mm-view"), mmBuilt: $("mm-built"), mmMarks: $("mm-marks"), mmCursor: $("mm-cursor"), mmTop: $("mm-top"),
  dockTag: $("dock-tag"), dockMc: $("dock-mc"), dockFloor: $("dock-floor"), dockAlt: $("dock-alt"), dockZone: $("dock-zone-name"), zoneDot: $("zone-dot"),
  btnSound: $("btn-sound"), icoMuted: $("ico-muted"), icoSound: $("ico-sound"), btnSim: $("btn-sim"),
  sheet: $("sim-sheet"), simTicker: $("sim-ticker"), simVal: $("sim-val"), simFloor: $("sim-floor"), simZone: $("sim-zone"), simAlt: $("sim-alt"), simNext: $("sim-next"),
  presets: $("sim-presets"), range: $("sim-range"), backLive: $("btn-back-live"), backLiveLabel: $("back-live-label"), closeSim: $("btn-close-sim"),
  toast: $("toast"),
};
const ctx = el.cv.getContext("2d");
let W = 0, H = 0, DPR = 1;

// ===================== SOUND =====================
const sound = { ctx: null, enabled: false, unlocked: false, master: null };
function ensureAudio() {
  if (sound.ctx) return;
  try {
    sound.ctx = new (window.AudioContext || window.webkitAudioContext)();
    sound.master = sound.ctx.createGain();
    sound.master.gain.value = 0.5;
    sound.master.connect(sound.ctx.destination);
  } catch (_) {}
}
function unlockAudio() {
  if (sound.unlocked) return;
  sound.unlocked = true;
  sound.unlockedAt = performance.now();
  ensureAudio();
  if (sound.ctx && sound.ctx.state === "suspended") sound.ctx.resume().catch(() => {});
  sound.enabled = true;
  syncSoundIcon();
}
function syncSoundIcon() {
  // one speaker glyph; swap the waves / mute cross inside it (SVG .hidden does not reflect the attribute)
  const off = document.getElementById("spk-off"), on = document.getElementById("spk-on");
  if (off) off.style.display = sound.enabled ? "none" : "";
  if (on) on.style.display = sound.enabled ? "" : "none";
}
function tone(freq, dur, type = "sine", gain = 0.2, slideTo = null, delay = 0) {
  if (!sound.enabled || !sound.ctx) return;
  const c = sound.ctx, t0 = c.currentTime + delay;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(sound.master);
  o.start(t0); o.stop(t0 + dur + 0.05);
}
function noise(dur, gain = 0.25, freq = 800, type = "lowpass", delay = 0) {
  if (!sound.enabled || !sound.ctx) return;
  const c = sound.ctx, t0 = c.currentTime + delay;
  const len = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = c.createBufferSource(); src.buffer = buf;
  const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq;
  const g = c.createGain(); g.gain.value = gain;
  src.connect(f); f.connect(g); g.connect(sound.master);
  src.start(t0);
}
const sfx = {
  grow(whale) {
    tone(440, 0.18, "triangle", 0.12, 880);
    tone(660, 0.22, "sine", 0.1, 1320, 0.08);
    noise(0.18, 0.05, 3200, "highpass");
    if (whale) [880, 1108, 1320, 1760].forEach((f, i) => tone(f, 0.4, "sine", 0.12, null, 0.12 + i * 0.07));
  },
  snip(big) {
    noise(0.05, big ? 0.35 : 0.22, 5200, "highpass");
    tone(big ? 2400 : 3100, 0.09, "square", 0.05, 1400);
    tone(5200, 0.06, "triangle", 0.06, 3800, 0.01);
    if (big) { noise(0.12, 0.3, 4200, "highpass", 0.12); tone(2200, 0.1, "square", 0.05, 1200, 0.12); }
  },
  chime() { [660, 880, 1320].forEach((f, i) => tone(f, 0.5, "sine", 0.14, null, i * 0.09)); },
};

// ===================== LAYOUT =====================
let cx = 0; // character center x
function resize() {
  DPR = Math.min(2, window.devicePixelRatio || 1);
  W = window.innerWidth; H = window.innerHeight;
  el.cv.width = Math.round(W * DPR); el.cv.height = Math.round(H * DPR);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  // sit right of center so the left headline and the left simulator sheet stay clear
  cx = Math.round(W * 0.5 + (W > 1100 ? (state.simOpen ? 230 : 120) : W > 860 ? 80 : 0));
}
window.addEventListener("resize", resize);
resize();

const S = 1.0; // character scale
const chinAnchorY = () => Math.round(H * 0.445);   // screen y of chin when camera is at the face
const tipFollowY = () => Math.round(H - 190);     // screen y the tip is held at once the beard is long
const sy = (worldY) => worldY - state.cam + chinAnchorY();

// ===================== COLOR HELPERS =====================
function hexToRgb(h) { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
function anyRgb(h) { if (h.startsWith("#")) return hexToRgb(h); return h.match(/\d+/g).slice(0, 3).map(Number); }
function mixHex(a, b, t) {
  const A = anyRgb(a), B = anyRgb(b);
  return "rgb(" + A.map((v, i) => Math.round(lerp(v, B[i], t))).join(",") + ")";
}
function rr(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
const rnd = (i, n) => { const x = Math.sin(i * 127.1 + n * 311.7) * 43758.5453; return x - Math.floor(x); };


// ===================== WORLD SCENES =====================
// World y: 0 at the chin, positive downward along the beard.
const FLOOR_Y = 372;          // barbershop floor
const FLOOR_H = 120;          // visible checkered floor band below it
const STREET_END = 1010;      // city street -> skyline
const SKY_END = 1900;         // skyline -> underground
const UNDER_END = 2470;       // underground -> cosmic

// mc that corresponds to a world depth (inverse of beardPxForMc)
function mcAtWorld(y) {
  const t = Math.pow(clamp((y - 26) / 2900, 0, 1), 1 / 1.5);
  return tToMc(t);
}

function depthNow() {
  const maxLen = beardPxForMc(MAX_MC);
  return clamp((state.cam + (H * 0.5 - chinAnchorY())) / maxLen, 0, 1);
}

// darkness of the scene at a world y (0 light .. 1 dark), used for headline colour
function sceneDarkness(y) {
  if (y < SKY_END - 120) return 0;
  if (y < SKY_END + 80) return clamp((y - (SKY_END - 120)) / 200, 0, 1) * 0.8;
  if (y < UNDER_END) return 0.8;
  return 1;
}

function drawWorld() {
  const topW = state.cam - chinAnchorY() - 40;
  const botW = topW + H + 80;
  // base fill
  ctx.fillStyle = "#E9D3AE";
  ctx.fillRect(0, 0, W, H);

  if (topW < FLOOR_Y + 40) drawBarbershop();
  if (botW > FLOOR_Y - 10 && topW < STREET_END + 60) drawStreet();
  if (topW < FLOOR_Y + FLOOR_H + 20) drawShopFloor();
  if (botW > STREET_END - 60 && topW < SKY_END + 60) drawSkyline();
  if (botW > SKY_END - 60 && topW < UNDER_END + 60) drawUnderground();
  if (botW > UNDER_END - 60) drawCosmos();
}

// ---------- Barbershop ----------
function drawBarbershop() {
  const floorS = sy(FLOOR_Y);
  // warm plaster wall
  const wall = ctx.createLinearGradient(0, 0, 0, Math.max(1, floorS));
  wall.addColorStop(0, "#F1DFC0");
  wall.addColorStop(1, "#E4C9A0");
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, W, Math.max(0, floorS));

  // subtle vertical panel lines on the plaster (painted boards)
  ctx.strokeStyle = "rgba(120, 80, 40, 0.07)"; ctx.lineWidth = 2;
  for (let x = 30; x < W; x += 120) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, floorS - 150); ctx.stroke(); }

  // emerald subway tile wainscot
  const tileTop = sy(150);
  if (tileTop < floorS) {
    ctx.save();
    ctx.beginPath(); ctx.rect(0, tileTop, W, floorS - tileTop); ctx.clip();
    const tw = 46, th = 22;
    for (let row = 0, y = tileTop; y < floorS; row++, y += th) {
      const off = row % 2 ? tw / 2 : 0;
      for (let x = -tw + off; x < W; x += tw) {
        const shade = 0.9 + rnd(Math.round(x), row + 3) * 0.2;
        ctx.fillStyle = mixHex("#1B6249", "#14533E", 1 - shade + 0.5 > 1 ? 0.2 : 0.0);
        ctx.fillStyle = shade > 1 ? "#1C664C" : "#175740";
        ctx.fillRect(x + 1.5, y + 1.5, tw - 3, th - 3);
        // gloss
        ctx.fillStyle = "rgba(255,255,255,0.07)";
        ctx.fillRect(x + 3, y + 3, tw - 6, 4);
      }
    }
    ctx.restore();
    // brass rail on top of tiles
    ctx.fillStyle = "#C9973F"; ctx.fillRect(0, tileTop - 5, W, 6);
    ctx.fillStyle = "#F0D08A"; ctx.fillRect(0, tileTop - 5, W, 2);
  }

  // checkered floor
  if (floorS < H) {
    ctx.save();
    ctx.beginPath(); ctx.rect(0, floorS, W, H - floorS); ctx.clip();
    const horizon = floorS;
    // perspective rows
    let y = horizon, hgt = 10, row = 0;
    const cols = 18;
    while (y < H) {
      const depth = (y - horizon) / Math.max(1, H - horizon);
      const spread = 1 + depth * 1.6;
      const cw = (W / cols) * spread;
      const startX = W / 2 - cw * cols / 2 - (row % 2) * 0;
      for (let c = -2; c < cols + 2; c++) {
        const x = startX + c * cw;
        ctx.fillStyle = (c + row) % 2 === 0 ? "#F4EBDD" : "#1B4A3A";
        ctx.fillRect(x, y, cw + 0.5, hgt + 0.5);
      }
      y += hgt; hgt *= 1.22; row++;
    }
    // floor shadow gradient near wall
    const fg = ctx.createLinearGradient(0, horizon, 0, horizon + 60);
    fg.addColorStop(0, "rgba(40,20,10,0.28)"); fg.addColorStop(1, "rgba(40,20,10,0)");
    ctx.fillStyle = fg; ctx.fillRect(0, horizon, W, 60);
    ctx.restore();
    // baseboard
    ctx.fillStyle = "#3A2418"; ctx.fillRect(0, floorS - 8, W, 8);
  }

  // arched brass-framed mirror behind the chair (left of the guy, partially behind him)
  drawMirror(cx - 10, sy(-150), 250, 330);

  // framed pictures on the right wall
  drawFrame(cx + 330, sy(-150), 86, 110, "#C84B31");
  drawFrame(cx + 440, sy(-110), 70, 90, "#14533E");

  // pendant lights
  drawPendant(cx - 300, sy(-420), 150);
  drawPendant(cx + 250, sy(-420), 120);
  drawPendant(cx + 520 > W - 200 ? W - 230 : cx + 520, sy(-420), 170);

  // shelf with bottles on left wall
  drawShelf(cx - 470, sy(-40));

  // barber pole on the right
  drawBarberPole();

  // barber chair behind the guy
  // old chair removed
}

function drawMirror(x, y, w, h) {
  ctx.save();
  ctx.translate(x, y);
  // brass frame
  ctx.fillStyle = "#B8862F";
  ctx.beginPath();
  ctx.moveTo(-w / 2 - 12, h / 2 + 12);
  ctx.lineTo(-w / 2 - 12, -h / 2 + w / 2);
  ctx.arc(0, -h / 2 + w / 2, w / 2 + 12, Math.PI, 0);
  ctx.lineTo(w / 2 + 12, h / 2 + 12);
  ctx.closePath(); ctx.fill();
  // mirror glass
  const g = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
  g.addColorStop(0, "#DCE9E6"); g.addColorStop(0.5, "#B9D2CF"); g.addColorStop(1, "#9DBDBB");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(-w / 2, h / 2);
  ctx.lineTo(-w / 2, -h / 2 + w / 2);
  ctx.arc(0, -h / 2 + w / 2, w / 2, Math.PI, 0);
  ctx.lineTo(w / 2, h / 2);
  ctx.closePath(); ctx.fill();
  // reflection streaks
  ctx.save(); ctx.clip();
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  ctx.beginPath(); ctx.moveTo(-w / 2, h / 2 - 40); ctx.lineTo(w / 2 - 30, -h / 2); ctx.lineTo(w / 2, -h / 2); ctx.lineTo(-w / 2 + 40, h / 2); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.22)";
  ctx.beginPath(); ctx.moveTo(-w / 2, h / 2 + 10); ctx.lineTo(w / 2 + 10, -h / 2 + 30); ctx.lineTo(w / 2 + 10, -h / 2 + 50); ctx.lineTo(-w / 2, h / 2 + 30); ctx.closePath(); ctx.fill();
  ctx.restore();
  // inner brass line
  ctx.strokeStyle = "#8A6120"; ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-w / 2, h / 2);
  ctx.lineTo(-w / 2, -h / 2 + w / 2);
  ctx.arc(0, -h / 2 + w / 2, w / 2, Math.PI, 0);
  ctx.lineTo(w / 2, h / 2);
  ctx.closePath(); ctx.stroke();
  // shelf under mirror
  ctx.fillStyle = "#6B4423"; rr(ctx, -w / 2 - 24, h / 2 + 12, w + 48, 12, 3); ctx.fill();
  ctx.restore();
}

function drawFrame(x, y, w, h, col) {
  ctx.save();
  ctx.fillStyle = "#8A6120"; rr(ctx, x - w / 2 - 6, y - h / 2 - 6, w + 12, h + 12, 4); ctx.fill();
  ctx.fillStyle = "#F6EBD6"; ctx.fillRect(x - w / 2, y - h / 2, w, h);
  ctx.fillStyle = col;
  ctx.beginPath(); ctx.arc(x, y - 6, w * 0.26, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#3A2418"; rr(ctx, x - w * 0.3, y + h * 0.2, w * 0.6, 6, 3); ctx.fill();
  ctx.restore();
}

function drawPendant(x, yTop, drop) {
  const y = yTop + drop;
  if (y < -80 || yTop > H) return;
  ctx.save();
  ctx.strokeStyle = "#3A2418"; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(x, Math.min(yTop, -20)); ctx.lineTo(x, y); ctx.stroke();
  // warm glow
  const glow = ctx.createRadialGradient(x, y + 26, 4, x, y + 26, 150);
  glow.addColorStop(0, "rgba(255, 206, 120, 0.55)");
  glow.addColorStop(1, "rgba(255, 206, 120, 0)");
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y + 26, 150, 0, Math.PI * 2); ctx.fill();
  // shade
  ctx.fillStyle = "#14533E";
  ctx.beginPath(); ctx.moveTo(x - 10, y); ctx.lineTo(x + 10, y); ctx.lineTo(x + 40, y + 30); ctx.quadraticCurveTo(x, y + 40, x - 40, y + 30); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#F6D68A";
  ctx.beginPath(); ctx.ellipse(x, y + 32, 36, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#FFF4D0";
  ctx.beginPath(); ctx.arc(x, y + 38, 7, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawShelf(x, y) {
  ctx.save();
  ctx.fillStyle = "#6B4423"; rr(ctx, x - 70, y, 140, 10, 3); ctx.fill();
  const cols = ["#C84B31", "#D9A24A", "#1E6B50", "#E8DCC4", "#8A4E2A"];
  for (let i = 0; i < 5; i++) {
    const bx = x - 58 + i * 28;
    const bh = 34 + (i % 3) * 10;
    ctx.fillStyle = cols[i];
    rr(ctx, bx, y - bh, 18, bh, 4); ctx.fill();
    ctx.fillStyle = "#3A2418"; ctx.fillRect(bx + 5, y - bh - 8, 8, 9);
    ctx.fillStyle = "rgba(255,255,255,0.25)"; ctx.fillRect(bx + 3, y - bh + 6, 3, bh - 12);
  }
  ctx.restore();
}

function drawBarberPole() {
  const x = cx + 360, top = sy(-210), h = 520;
  if (top > H || top + h < 0) return;
  ctx.save();
  // glow
  ctx.fillStyle = "#FFFCF6";
  rr(ctx, x - 17, top + 30, 34, h - 70, 10); ctx.fill();
  ctx.save();
  rr(ctx, x - 17, top + 30, 34, h - 70, 10); ctx.clip();
  const off = (state.time * 26) % 54;
  for (let y = top - 60 + off; y < top + h; y += 54) {
    ctx.fillStyle = "#C84B31";
    ctx.beginPath(); ctx.moveTo(x - 22, y); ctx.lineTo(x + 22, y - 24); ctx.lineTo(x + 22, y - 9); ctx.lineTo(x - 22, y + 15); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#14533E";
    ctx.beginPath(); ctx.moveTo(x - 22, y + 18); ctx.lineTo(x + 22, y - 6); ctx.lineTo(x + 22, y + 6); ctx.lineTo(x - 22, y + 30); ctx.closePath(); ctx.fill();
  }
  // glass specular highlight
  const sp = ctx.createLinearGradient(x - 17, 0, x + 17, 0);
  sp.addColorStop(0, "rgba(255,255,255,0)"); sp.addColorStop(0.28, "rgba(255,255,255,0.65)"); sp.addColorStop(0.4, "rgba(255,255,255,0)"); sp.addColorStop(0.85, "rgba(0,0,0,0.18)"); sp.addColorStop(1, "rgba(0,0,0,0.3)");
  ctx.fillStyle = sp; ctx.fillRect(x - 17, top + 30, 34, h - 70);
  ctx.restore();
  // brass caps
  const brass = ctx.createLinearGradient(x - 24, 0, x + 24, 0);
  brass.addColorStop(0, "#8A6120"); brass.addColorStop(0.35, "#F0D08A"); brass.addColorStop(0.6, "#C9973F"); brass.addColorStop(1, "#7A5418");
  ctx.fillStyle = brass;
  rr(ctx, x - 24, top + 18, 48, 16, 5); ctx.fill();
  rr(ctx, x - 24, top + h - 44, 48, 16, 5); ctx.fill();
  ctx.beginPath(); ctx.ellipse(x, top + 12, 14, 12, 0, 0, Math.PI * 2); ctx.fill();
  rr(ctx, x - 32, top + h - 30, 64, 12, 4); ctx.fill();
  ctx.restore();
}


/* ---------- PFP meme guy (exact cutout from grow_pfp.png) ---------- */
const guyTopImg = new Image();
const guyLowerImg = new Image();
const guyFullImg = new Image();
const beardMidImg = new Image();
const seamImg = new Image();
let guyReady = false;
let guyLoaded = 0;
function markGuy() { guyLoaded++; if (guyLoaded >= 5) guyReady = true; }
[guyTopImg, guyLowerImg, guyFullImg, beardMidImg, seamImg].forEach(im => { im.onload = markGuy; });
guyTopImg.src = 'guy_top.webp';
guyLowerImg.src = 'guy_lower.webp';
guyFullImg.src = 'guy_full.webp';
beardMidImg.src = 'beard_mid_lossless.webp';
seamImg.src = 'seam_patches.webp';

const GUY_SCALE = 0.46;
const CROP_X = 70;
const CROP_Y = 0;
const SRC_CX = 512;
const SRC_CHIN = 700;
const SRC_CUT = 626;
const LOWER_H = 398;
const MID_H = 5564; // 107 * STEP, so repeats stay periodic
const STEP = 52;
const OV = 28;
const PATCH_X0 = 70;
const PATCH_W = 900;
const BASE_LEN = LOWER_H - (SRC_CHIN - SRC_CUT);

function guyX(sx) { return (sx - SRC_CX) * GUY_SCALE; }
function guyY(sy) { return (sy - SRC_CHIN) * GUY_SCALE; }
function memeExtra() { return Math.max(0, state.len - BASE_LEN * GUY_SCALE); }
function memeTip() { return guyY(SRC_CUT) + LOWER_H * GUY_SCALE + memeExtra(); }

let guyLayer = null;
function drawMemeCharacter(bounce) {
  if (!guyReady) return;
  const extraSrc = Math.max(0, state.len - BASE_LEN * GUY_SCALE) / GUY_SCALE;
  const dpr = DPR || 1;
  if (!guyLayer) guyLayer = document.createElement('canvas');
  const lw = Math.ceil(W * dpr), lh = Math.ceil(H * dpr);
  if (guyLayer.width !== lw || guyLayer.height !== lh) { guyLayer.width = lw; guyLayer.height = lh; }
  const g = guyLayer.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, lw, lh);
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.translate(cx, sy(0));
  const squash = 1 + bounce * 0.035;
  g.translate(0, -bounce * 6);
  g.scale(squash, 2 - squash);

  const ox = guyX(CROP_X);
  const iw = guyTopImg.width * GUY_SCALE;
  if (extraSrc < 1) {
    g.drawImage(guyFullImg, ox, guyY(CROP_Y), iw, guyFullImg.height * GUY_SCALE);
  } else {
    const cutY = guyY(SRC_CUT);
    g.drawImage(guyTopImg, ox, guyY(CROP_Y), iw, guyTopImg.height * GUY_SCALE);
    // periodic middle
    const midW = beardMidImg.width * GUY_SCALE;
    const midDrawH = MID_H * GUY_SCALE;
    const midX = ox;
    let drawn = 0;
    while (drawn < extraSrc - 0.5) {
      const take = Math.min(MID_H, extraSrc - drawn);
      g.drawImage(
        beardMidImg,
        0, 0, beardMidImg.width, take,
        midX, cutY + drawn * GUY_SCALE, midW, take * GUY_SCALE + 0.6
      );
      drawn += MID_H;
    }
    const lowerTop = cutY + extraSrc * GUY_SCALE;
    g.drawImage(guyLowerImg, ox, lowerTop, iw, LOWER_H * GUY_SCALE);

    // seam patch so the join is invisible at every fractional length
    let p = Math.round(extraSrc) % STEP;
    if (p === 0 && extraSrc >= STEP - 0.5) p = 0;
    const joinSrc = SRC_CUT + extraSrc;
    const patchY = lowerTop - OV * GUY_SCALE;
    g.drawImage(
      seamImg,
      0, p * OV, PATCH_W, OV,
      guyX(PATCH_X0), patchY, PATCH_W * GUY_SCALE, OV * GUY_SCALE
    );
  }

  ctx.drawImage(guyLayer, 0, 0, W, H);
}

function drawChair() {
  const y0 = sy(0);
  if (y0 > H + 300 || y0 < -700) return;
  ctx.save();
  ctx.translate(cx, y0);
  // backrest behind shoulders
  const leather = ctx.createLinearGradient(-170, 0, 170, 0);
  leather.addColorStop(0, "#5A2A1E"); leather.addColorStop(0.3, "#8A4530"); leather.addColorStop(0.55, "#9E5238"); leather.addColorStop(1, "#5A2A1E");
  ctx.fillStyle = leather;
  rr(ctx, -176, 20, 352, 250, 34); ctx.fill();
  // tufting buttons
  ctx.fillStyle = "rgba(40, 16, 10, 0.45)";
  for (const [bx, by] of [[-140, 70], [140, 70], [-140, 140], [140, 140], [-140, 210], [140, 210]]) { ctx.beginPath(); ctx.arc(bx, by, 4, 0, Math.PI * 2); ctx.fill(); }
  // headrest
  ctx.fillStyle = "#7A3B28";
  rr(ctx, -70, -262, 140, 50, 18); ctx.fill();
  ctx.fillStyle = "#B8862F"; rr(ctx, -8, -214, 16, 20, 3); ctx.fill();
  // armrests
  for (const s of [-1, 1]) {
    ctx.fillStyle = "#6E3424";
    rr(ctx, s * 150 - 26, 150, 52, 120, 18); ctx.fill();
    ctx.fillStyle = brassGrad(s * 150 - 26, 52);
    rr(ctx, s * 150 - 28, 146, 56, 14, 6); ctx.fill();
  }
  // chrome base column
  const chrome = ctx.createLinearGradient(-22, 0, 22, 0);
  chrome.addColorStop(0, "#7C8288"); chrome.addColorStop(0.4, "#F1F3F4"); chrome.addColorStop(1, "#6B7178");
  ctx.fillStyle = chrome;
  ctx.fillRect(-20, 260, 40, Math.max(0, sy(FLOOR_Y) - y0 - 270));
  ctx.restore();
}
function brassGrad(x, w) {
  const g = ctx.createLinearGradient(x, 0, x + w, 0);
  g.addColorStop(0, "#8A6120"); g.addColorStop(0.35, "#F0D08A"); g.addColorStop(0.6, "#C9973F"); g.addColorStop(1, "#7A5418");
  return g;
}

function drawShopFloor() {
  const y0 = sy(FLOOR_Y), y1 = sy(FLOOR_Y + FLOOR_H);
  if (y1 < 0 || y0 > H) return;
  ctx.save();
  ctx.beginPath(); ctx.rect(0, y0, W, y1 - y0); ctx.clip();
  const rows = 3;
  const rh = (y1 - y0) / rows;
  for (let row = 0; row < rows; row++) {
    const y = y0 + row * rh;
    const cw = rh * 2.1;
    const off = (row % 2) * cw;
    let c = 0;
    for (let x = -cw * 2 + off; x < W + cw; x += cw, c++) {
      ctx.fillStyle = c % 2 === 0 ? "#F3EADA" : "#173F32";
      ctx.fillRect(x, y, cw + 0.6, rh + 0.6);
    }
  }
  // subtle grout shading toward the wall
  const fg = ctx.createLinearGradient(0, y0, 0, y0 + 36);
  fg.addColorStop(0, "rgba(30,14,6,0.32)"); fg.addColorStop(1, "rgba(30,14,6,0)");
  ctx.fillStyle = fg; ctx.fillRect(0, y0, W, 36);
  ctx.restore();
  ctx.fillStyle = "#3A2418"; ctx.fillRect(0, y0 - 8, W, 8);
  // broken front edge
  ctx.fillStyle = "#2E1C12";
  ctx.beginPath(); ctx.moveTo(0, y1 + 2);
  for (let x = 0; x <= W; x += 36) ctx.lineTo(x, y1 - 3 - rnd(Math.round(x), 8) * 9);
  ctx.lineTo(W, y1 + 3); ctx.closePath(); ctx.fill();
}

// ---------- City street ----------
function drawStreet() {
  const top = sy(FLOOR_Y + FLOOR_H), bot = sy(STREET_END);
  if (bot < 0 || top > H) return;
  ctx.save();
  ctx.beginPath(); ctx.rect(0, Math.max(top, -10), W, Math.min(bot, H + 10) - Math.max(top, -10)); ctx.clip();

  // dusk street sky / alley backdrop
  const g = ctx.createLinearGradient(0, top, 0, bot);
  g.addColorStop(0, "#3B3350");
  g.addColorStop(0.35, "#5A4460");
  g.addColorStop(1, "#7A4E58");
  ctx.fillStyle = g; ctx.fillRect(0, top, W, bot - top);

  // broken floor edge
  ctx.fillStyle = "#3A2418"; ctx.fillRect(0, top - 2, W, 14);
  ctx.fillStyle = "#5A3A24";
  for (let x = 0; x < W; x += 40) { ctx.beginPath(); ctx.moveTo(x, top + 24); ctx.lineTo(x + 14, top + 24 + 10 + rnd(x, 2) * 16); ctx.lineTo(x + 30, top + 24); ctx.closePath(); ctx.fill(); }

  // buildings left and right
  drawBrickBuilding(0, top + 30, cx - 250, bot, 1);
  drawBrickBuilding(cx + 250, top + 30, W, bot, 2);

  // string lights across the alley
  for (let k = 0; k < 2; k++) {
    const y = sy(FLOOR_Y + 90 + k * 260);
    ctx.strokeStyle = "#2A2030"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx - 250, y); ctx.quadraticCurveTo(cx, y + 50, cx + 250, y); ctx.stroke();
    for (let i = 1; i < 10; i++) {
      const t = i / 10;
      const x = lerp(cx - 250, cx + 250, t);
      const yy = y + Math.sin(t * Math.PI) * 25 + 6;
      const tw = 0.7 + 0.3 * Math.sin(state.time * 3 + i + k);
      ctx.fillStyle = "rgba(255, 200, 110," + (0.25 * tw).toFixed(2) + ")";
      ctx.beginPath(); ctx.arc(x, yy, 14, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#FFD98A"; ctx.beginPath(); ctx.arc(x, yy, 4, 0, Math.PI * 2); ctx.fill();
    }
  }

  // neon signs
  drawNeon(cx - 150, sy(FLOOR_Y + 200), "BARBER", "#FF5A6E", -0.06);
  drawNeon(cx + 160, sy(FLOOR_Y + 420), "OPEN", "#4FE3C1", 0.05);

  // street level at bottom of street zone
  const streetY = bot - 40;
  ctx.fillStyle = "#2B2533"; ctx.fillRect(0, streetY, W, 60);
  ctx.fillStyle = "#4A4254"; ctx.fillRect(0, streetY, W, 6);
  ctx.restore();
}

function drawBrickBuilding(x0, y0, x1, y1, seed) {
  const w = x1 - x0;
  ctx.save();
  ctx.beginPath(); ctx.rect(x0, y0, w, y1 - y0); ctx.clip();
  // brick
  ctx.fillStyle = seed === 1 ? "#8E4636" : "#7E3E32";
  ctx.fillRect(x0, y0, w, y1 - y0);
  const bh = 16, bw = 38;
  ctx.strokeStyle = "rgba(40, 18, 14, 0.35)"; ctx.lineWidth = 1.5;
  for (let row = 0, y = y0; y < y1; row++, y += bh) {
    ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke();
    const off = row % 2 ? bw / 2 : 0;
    for (let x = x0 + off; x < x1; x += bw) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + bh); ctx.stroke(); }
  }
  // cornice
  ctx.fillStyle = "#C9B79A"; ctx.fillRect(x0, y0, w, 12);

  // windows grid
  const inner = seed === 1 ? x1 : x0; // edge facing the alley
  const cols = Math.max(1, Math.floor((w - 30) / 78));
  let wi = 0;
  for (let y = y0 + 44; y < y1 - 70; y += 118) {
    for (let c = 0; c < cols; c++) {
      const x = x0 + 22 + c * 78;
      wi++;
      const lit = rnd(wi, seed * 7) > 0.38;
      // window
      ctx.fillStyle = "#2A1C1A"; rr(ctx, x - 3, y - 3, 52, 76, 3); ctx.fill();
      ctx.fillStyle = lit ? "#FFC978" : "#2E3A4A";
      ctx.fillRect(x, y, 46, 70);
      if (lit) {
        const gl = ctx.createRadialGradient(x + 23, y + 35, 4, x + 23, y + 35, 60);
        gl.addColorStop(0, "rgba(255, 200, 120, 0.35)"); gl.addColorStop(1, "rgba(255, 200, 120, 0)");
        ctx.fillStyle = gl; ctx.fillRect(x - 40, y - 30, 126, 130);
        ctx.fillStyle = "#FFC978"; ctx.fillRect(x, y, 46, 70);
        // curtain
        if (rnd(wi, 9) > 0.5) { ctx.fillStyle = "rgba(160, 70, 50, 0.55)"; ctx.fillRect(x, y, 46, 18); }
      }
      ctx.fillStyle = "#2A1C1A"; ctx.fillRect(x + 21, y, 3, 70); ctx.fillRect(x, y + 34, 46, 3);
      // sill
      ctx.fillStyle = "#C9B79A"; ctx.fillRect(x - 6, y + 70, 58, 6);
      // pigeon sometimes on sill
      if (rnd(wi, 13) > 0.72) drawPigeon(x + 30, y + 68, rnd(wi, 3) > 0.5 ? 1 : -1);
    }
  }

  // fire escape on the alley-facing side
  const fx = seed === 1 ? x1 - 70 : x0 + 14;
  ctx.strokeStyle = "#1E1A22"; ctx.lineWidth = 3;
  for (let y = y0 + 120; y < y1 - 60; y += 118) {
    // platform
    ctx.fillStyle = "#1E1A22"; ctx.fillRect(fx, y + 70, 58, 5);
    for (let i = 0; i < 6; i++) ctx.fillRect(fx + 4 + i * 10, y + 50, 2, 20);
    ctx.fillRect(fx, y + 48, 58, 3);
    // ladder
    ctx.beginPath(); ctx.moveTo(fx + 40, y + 75); ctx.lineTo(fx + 22, y + 118); ctx.moveTo(fx + 52, y + 75); ctx.lineTo(fx + 34, y + 118); ctx.stroke();
  }
  ctx.restore();
}

function drawPigeon(x, y, dir) {
  ctx.save(); ctx.translate(x, y); ctx.scale(dir, 1);
  ctx.fillStyle = "#6E7480";
  ctx.beginPath(); ctx.ellipse(0, -8, 12, 8, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#4E5560";
  ctx.beginPath(); ctx.ellipse(-2, -9, 8, 4, -0.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#5E8A80";
  ctx.beginPath(); ctx.arc(9, -16, 5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#3A3F48";
  ctx.beginPath(); ctx.moveTo(-10, -10); ctx.lineTo(-22, -6); ctx.lineTo(-10, -4); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#E0A030";
  ctx.beginPath(); ctx.moveTo(13, -17); ctx.lineTo(18, -15); ctx.lineTo(13, -14); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(10, -17, 1.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#C84B31"; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(-2, -1); ctx.lineTo(-2, 2); ctx.moveTo(3, -1); ctx.lineTo(3, 2); ctx.stroke();
  ctx.restore();
}

function drawNeon(x, y, text, col, rot) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(rot);
  ctx.font = "800 26px 'Plus Jakarta Sans', sans-serif";
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  const w = ctx.measureText(text).width + 30;
  // backing board
  ctx.fillStyle = "#1C1622"; rr(ctx, -w / 2, -24, w, 48, 10); ctx.fill();
  const flick = 0.8 + 0.2 * Math.sin(state.time * 7 + x);
  ctx.shadowColor = col; ctx.shadowBlur = 22 * flick;
  ctx.strokeStyle = col; ctx.lineWidth = 3; rr(ctx, -w / 2 + 5, -19, w - 10, 38, 7); ctx.stroke();
  ctx.fillStyle = col; ctx.fillText(text, 0, 1);
  ctx.shadowBlur = 0;
  ctx.restore();
}

// ---------- Skyscraper / metro ----------
function drawSkyline() {
  const top = sy(STREET_END), bot = sy(SKY_END);
  if (bot < 0 || top > H) return;
  ctx.save();
  ctx.beginPath(); ctx.rect(0, Math.max(top, -10), W, Math.min(bot, H + 10) - Math.max(top, -10)); ctx.clip();
  // sunset -> dusk gradient (top of zone is lower street = dusk, going up in altitude... world down = beard down)
  // The beard goes DOWN through the city, so top of this band is street level (dusk) and bottom is... keep sunset warm throughout with dusk lower
  const g = ctx.createLinearGradient(0, top, 0, bot);
  g.addColorStop(0, "#6E4A66");
  g.addColorStop(0.3, "#C8694E");
  g.addColorStop(0.55, "#E8925A");
  g.addColorStop(0.8, "#8A4A5E");
  g.addColorStop(1, "#3A2A48");
  ctx.fillStyle = g; ctx.fillRect(0, top, W, bot - top);

  // sun
  const sunY = sy(STREET_END + 420);
  const sun = ctx.createRadialGradient(cx - 330, sunY, 10, cx - 330, sunY, 220);
  sun.addColorStop(0, "rgba(255, 226, 150, 0.95)"); sun.addColorStop(0.25, "rgba(255, 190, 110, 0.6)"); sun.addColorStop(1, "rgba(255, 170, 100, 0)");
  ctx.fillStyle = sun; ctx.beginPath(); ctx.arc(cx - 330, sunY, 220, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#FFE2A0"; ctx.beginPath(); ctx.arc(cx - 330, sunY, 54, 0, Math.PI * 2); ctx.fill();

  // distant skyline silhouette
  ctx.fillStyle = "rgba(70, 40, 70, 0.55)";
  for (let i = 0; i < 26; i++) {
    const x = i * 60 - 20;
    const h = 80 + rnd(i, 4) * 180;
    const base = sy(STREET_END + 560);
    ctx.fillRect(x, base - h, 46, h + 400);
  }

  // glass towers left and right, foreground
  drawGlassTower(cx - 560, sy(STREET_END + 120), 230, bot, 1);
  drawGlassTower(cx - 330, sy(STREET_END + 330), 150, bot, 2);
  drawGlassTower(cx + 230, sy(STREET_END + 220), 190, bot, 3);
  drawGlassTower(cx + 430, sy(STREET_END + 60), 260, bot, 4);

  // elevated metro track + train
  const trackY = sy(STREET_END + 640);
  ctx.fillStyle = "#2E2436"; ctx.fillRect(0, trackY + 34, W, 10);
  for (let x = 40; x < W; x += 180) { ctx.fillRect(x, trackY + 44, 12, 120); }
  const trainX = ((state.time * 90) % (W + 700)) - 500;
  drawTrain(trainX, trackY);

  // helicopter
  const hx = W - ((state.time * 50) % (W + 300)) + 100;
  drawHeli(hx, sy(STREET_END + 260));
  ctx.restore();
}

function drawGlassTower(x, y, w, bot, seed) {
  const h = bot - y + 40;
  ctx.save();
  const g = ctx.createLinearGradient(x, 0, x + w, 0);
  g.addColorStop(0, "#2C3E58"); g.addColorStop(0.45, "#4C6A8C"); g.addColorStop(0.6, "#3A5474"); g.addColorStop(1, "#22324A");
  ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
  // roof cap
  ctx.fillStyle = "#1C2838"; ctx.fillRect(x - 6, y - 10, w + 12, 12);
  if (seed % 2) { ctx.fillRect(x + w / 2 - 3, y - 60, 6, 50); }
  // windows
  const cw = 22, ch = 28;
  let i = 0;
  for (let yy = y + 14; yy < y + h; yy += ch) {
    for (let xx = x + 10; xx < x + w - 14; xx += cw) {
      i++;
      const lit = rnd(i, seed * 11) > 0.5;
      ctx.fillStyle = lit ? (rnd(i, 5) > 0.5 ? "#FFD68A" : "#FFC06A") : "rgba(180, 210, 235, 0.28)";
      ctx.fillRect(xx, yy, cw - 7, ch - 9);
    }
  }
  // sunset reflection streak
  ctx.fillStyle = "rgba(255, 170, 110, 0.16)";
  ctx.beginPath(); ctx.moveTo(x, y + 200); ctx.lineTo(x + w, y + 60); ctx.lineTo(x + w, y + 120); ctx.lineTo(x, y + 260); ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawTrain(x, y) {
  ctx.save();
  for (let c = 0; c < 3; c++) {
    const cx0 = x + c * 150;
    ctx.fillStyle = "#D8DDE2"; rr(ctx, cx0, y, 140, 34, 8); ctx.fill();
    ctx.fillStyle = "#C84B31"; ctx.fillRect(cx0, y + 24, 140, 5);
    for (let i = 0; i < 4; i++) { ctx.fillStyle = "#FFE2A0"; rr(ctx, cx0 + 12 + i * 31, y + 7, 22, 13, 3); ctx.fill(); }
  }
  ctx.restore();
}

function drawHeli(x, y) {
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = "#2A2233";
  ctx.beginPath(); ctx.ellipse(0, 0, 26, 12, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillRect(18, -3, 34, 5);
  ctx.beginPath(); ctx.moveTo(50, -10); ctx.lineTo(54, 6); ctx.lineTo(48, 6); ctx.closePath(); ctx.fill();
  ctx.fillRect(-14, 12, 30, 3);
  const r = Math.sin(state.time * 30) * 40;
  ctx.strokeStyle = "rgba(42,34,51,0.7)"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-Math.abs(r) - 10, -16); ctx.lineTo(Math.abs(r) + 10, -16); ctx.stroke();
  ctx.fillRect(-2, -16, 3, 8);
  ctx.restore();
}

// ---------- Underground / magma ----------
function drawUnderground() {
  const top = sy(SKY_END), bot = sy(UNDER_END);
  if (bot < 0 || top > H) return;
  ctx.save();
  ctx.beginPath(); ctx.rect(0, Math.max(top, -10), W, Math.min(bot, H + 10) - Math.max(top, -10)); ctx.clip();
  const g = ctx.createLinearGradient(0, top, 0, bot);
  g.addColorStop(0, "#3A2A30");
  g.addColorStop(0.5, "#4A2E2A");
  g.addColorStop(1, "#6A2E1E");
  ctx.fillStyle = g; ctx.fillRect(0, top, W, bot - top);

  // strata bands
  const strata = ["#4A3632", "#5A3E32", "#3E2E2C", "#6A4634", "#4A3028"];
  for (let i = 0, y = SKY_END; y < UNDER_END; i++, y += 46 + rnd(i, 2) * 30) {
    const ys = sy(y);
    ctx.fillStyle = strata[i % strata.length];
    ctx.beginPath(); ctx.moveTo(0, ys);
    for (let x = 0; x <= W; x += 60) ctx.lineTo(x, ys + Math.sin(x * 0.01 + i) * 8);
    for (let x = W; x >= 0; x -= 60) ctx.lineTo(x, ys + 26 + Math.sin(x * 0.012 + i) * 8);
    ctx.closePath(); ctx.fill();
  }

  // emerald crystals
  for (let i = 0; i < 14; i++) {
    const wy = STREET_END * 0 + SKY_END + 60 + rnd(i, 8) * (UNDER_END - SKY_END - 120);
    const side = i % 2 ? 1 : -1;
    const x = cx + side * (200 + rnd(i, 9) * 380);
    drawCrystal(x, sy(wy), 26 + rnd(i, 10) * 40, rnd(i, 11) * 0.6 - 0.3);
  }

  // dinosaur fossil
  drawFossil(cx - 420, sy(SKY_END + 300));

  // magma glow at the bottom
  const mg = ctx.createLinearGradient(0, bot - 200, 0, bot);
  mg.addColorStop(0, "rgba(255, 110, 40, 0)"); mg.addColorStop(1, "rgba(255, 120, 40, 0.75)");
  ctx.fillStyle = mg; ctx.fillRect(0, bot - 200, W, 200);
  ctx.fillStyle = "#FF7A2A";
  ctx.beginPath(); ctx.moveTo(0, bot);
  for (let x = 0; x <= W; x += 40) ctx.lineTo(x, bot - 30 - Math.sin(x * 0.02 + state.time) * 8);
  ctx.lineTo(W, bot); ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawCrystal(x, y, s, rot) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  const glow = ctx.createRadialGradient(0, -s / 2, 2, 0, -s / 2, s * 1.6);
  glow.addColorStop(0, "rgba(60, 230, 170, 0.45)"); glow.addColorStop(1, "rgba(60, 230, 170, 0)");
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, -s / 2, s * 1.6, 0, Math.PI * 2); ctx.fill();
  for (const [dx, sc, tilt] of [[0, 1, 0], [-s * 0.35, 0.65, -0.35], [s * 0.35, 0.7, 0.3]]) {
    ctx.save(); ctx.translate(dx, 0); ctx.rotate(tilt); ctx.scale(sc, sc);
    ctx.fillStyle = "#1FA37A";
    ctx.beginPath(); ctx.moveTo(0, -s); ctx.lineTo(s * 0.28, -s * 0.7); ctx.lineTo(s * 0.24, 0); ctx.lineTo(-s * 0.24, 0); ctx.lineTo(-s * 0.28, -s * 0.7); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#5FE0B0";
    ctx.beginPath(); ctx.moveTo(0, -s); ctx.lineTo(0, 0); ctx.lineTo(-s * 0.24, 0); ctx.lineTo(-s * 0.28, -s * 0.7); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

function drawFossil(x, y) {
  ctx.save(); ctx.translate(x, y);
  ctx.strokeStyle = "#E8D8B8"; ctx.lineWidth = 5; ctx.lineCap = "round";
  // spine
  ctx.beginPath(); ctx.moveTo(-110, 0); ctx.quadraticCurveTo(0, -30, 90, -10); ctx.stroke();
  // ribs
  for (let i = 0; i < 7; i++) {
    const rx = -80 + i * 24;
    ctx.beginPath(); ctx.moveTo(rx, -18 + i * 1.5); ctx.quadraticCurveTo(rx + 6, 20, rx - 4, 44 - i * 2); ctx.stroke();
  }
  // skull
  ctx.fillStyle = "#E8D8B8";
  ctx.beginPath(); ctx.ellipse(112, -16, 30, 18, -0.2, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.moveTo(130, -10); ctx.lineTo(160, 0); ctx.lineTo(128, 4); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#4A2E2A"; ctx.beginPath(); ctx.arc(112, -20, 5, 0, Math.PI * 2); ctx.fill();
  // tail
  ctx.strokeStyle = "#E8D8B8";
  ctx.beginPath(); ctx.moveTo(-110, 0); ctx.quadraticCurveTo(-150, 10, -180, -10); ctx.stroke();
  // legs
  ctx.beginPath(); ctx.moveTo(-40, 10); ctx.lineTo(-50, 60); ctx.moveTo(50, 4); ctx.lineTo(60, 56); ctx.stroke();
  ctx.restore();
}

// ---------- Cosmic ----------
function drawCosmos() {
  const top = sy(UNDER_END);
  if (top > H) return;
  ctx.save();
  const g = ctx.createLinearGradient(0, Math.max(top, 0), 0, H);
  g.addColorStop(0, "#1A2A3A");
  g.addColorStop(0.25, "#12243A");
  g.addColorStop(1, "#0B1428");
  ctx.fillStyle = "#0B1428"; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = g; ctx.fillRect(0, Math.max(top - 2, 0), W, H);

  // planet crust underside at the boundary, broken open
  if (top > -80) {
    ctx.fillStyle = "#5A2E1E";
    ctx.beginPath(); ctx.moveTo(0, top - 60); ctx.lineTo(W, top - 60); ctx.lineTo(W, top + 10);
    for (let x = W; x >= 0; x -= 50) ctx.lineTo(x, top + 10 + rnd(Math.round(x), 6) * 40);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#FF7A2A";
    ctx.fillRect(0, top - 64, W, 6);
  }

  // nebula wisps
  const wisps = [[0.2, 0.3, "40, 170, 140"], [0.75, 0.45, "150, 80, 190"], [0.45, 0.75, "60, 140, 190"], [0.85, 0.85, "200, 120, 80"]];
  for (const [fx, fy, col] of wisps) {
    const x = fx * W, y = top + fy * (H - top) + Math.sin(state.time * 0.3 + fx * 10) * 10;
    const rg = ctx.createRadialGradient(x, y, 10, x, y, 320);
    rg.addColorStop(0, "rgba(" + col + ", 0.38)"); rg.addColorStop(1, "rgba(" + col + ", 0)");
    ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(x, y, 320, 0, Math.PI * 2); ctx.fill();
  }

  // stars
  for (let i = 0; i < 220; i++) {
    const x = rnd(i, 1) * W;
    const y = top + rnd(i, 2) * (H - top + 200);
    if (y < top + 10 || y > H) continue;
    const tw = 0.55 + 0.45 * Math.sin(state.time * 1.8 + rnd(i, 4) * 6.28);
    ctx.globalAlpha = tw;
    ctx.fillStyle = rnd(i, 6) > 0.75 ? "#F2C46B" : "#FBF3E2";
    ctx.beginPath(); ctx.arc(x, y, 0.7 + rnd(i, 3) * 1.7, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;

  // shooting stars
  for (let k = 0; k < 2; k++) {
    const period = 5 + k * 2.3;
    const ph = ((state.time + k * 2.7) % period) / period;
    if (ph < 0.25) {
      const q = ph / 0.25;
      const sx = W * (0.2 + k * 0.45) + q * 260, syy = top + 120 + k * 220 + q * 120;
      const sg = ctx.createLinearGradient(sx, syy, sx - 120, syy - 55);
      sg.addColorStop(0, "rgba(255, 240, 200, 0.95)"); sg.addColorStop(1, "rgba(255, 240, 200, 0)");
      ctx.strokeStyle = sg; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(sx, syy); ctx.lineTo(sx - 120, syy - 55); ctx.stroke();
    }
  }

  // golden moons
  drawMoon(cx - 380, top + 260, 46, state.time * 0.2);
  drawMoon(cx + 400, top + 520, 30, -state.time * 0.3);
  ctx.restore();
}

function drawMoon(x, y, r, a) {
  if (y < -100 || y > H + 100) return;
  ctx.save(); ctx.translate(x, y);
  const glow = ctx.createRadialGradient(0, 0, r * 0.6, 0, 0, r * 2.2);
  glow.addColorStop(0, "rgba(242, 196, 107, 0.35)"); glow.addColorStop(1, "rgba(242, 196, 107, 0)");
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, 0, r * 2.2, 0, Math.PI * 2); ctx.fill();
  const g = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
  g.addColorStop(0, "#FFE7A8"); g.addColorStop(1, "#D9A24A");
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "rgba(160, 110, 40, 0.35)";
  ctx.beginPath(); ctx.arc(r * 0.3, r * 0.2, r * 0.18, 0, Math.PI * 2); ctx.arc(-r * 0.25, r * 0.4, r * 0.12, 0, Math.PI * 2); ctx.fill();
  // orbit ring
  ctx.rotate(a * 0.2 - 0.3);
  ctx.strokeStyle = "rgba(242, 196, 107, 0.5)"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(0, 0, r * 1.8, r * 0.5, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}

// ===================== BEARD GEOMETRY =====================
function beardSway(d, len) {
  const u = len > 0 ? d / len : 0;
  const amp = Math.min(54, 6 + d * 0.04);
  const kick = (state.swayKick || 0) * Math.sin(d * 0.012 - state.time * 9) * Math.min(1, u * 2);
  return Math.sin(d * 0.0062 + state.time * 0.9) * amp * Math.min(1, u * 2.2)
    + Math.sin(d * 0.017 - state.time * 0.6) * amp * 0.25 + kick;
}
// scalloped curl bumps along the silhouette
function beardScallop(d, side) {
  const ph = d / 34 + (side > 0 ? 0.5 : 0) + state.time * 0.15;
  const f = ph - Math.floor(ph);
  // rounded bump profile
  return Math.sin(f * Math.PI) * 11 * Math.min(1, d / 60);
}
function beardHalfW(d, len) {
  const u = len > 0 ? clamp(d / len, 0, 1) : 0;
  const base = 100;
  let w = base * (1 + 0.05 * Math.sin(u * Math.PI)) * (1 - 0.14 * u);
  if (u > 0.84) w *= Math.sqrt(Math.max(0, 1 - Math.pow((u - 0.84) / 0.16, 2))) * 0.9 + 0.1;
  return Math.max(3, w);
}
function beardPalette(mc) {
  const gold = clamp((mcToT(mc) - 0.35) / 0.6, 0, 1);
  return {
    dark: mixHex("#3E2012", "#6A3A16", gold * 0.6),
    base: mixHex("#6B3A20", "#A8652A", gold),
    mid: mixHex("#8A4E2A", "#C98A3A", gold),
    light: mixHex("#A86438", "#E8B65A", gold),
    sheen: mixHex("#D9A066", "#FFE2A0", gold),
  };
}

function traceBeard(len, grow) {
  const L = len * grow;
  const n = Math.max(12, Math.ceil(L / 12));
  ctx.beginPath();
  ctx.moveTo(cx - 80, -34);
  for (let i = 0; i <= n; i++) {
    const d = (i / n) * L;
    ctx.lineTo(cx + beardSway(d, L) - beardHalfW(d, L) - beardScallop(d, -1), d);
  }
  const tipX = cx + beardSway(L, L);
  ctx.quadraticCurveTo(tipX, L + 18, tipX + beardHalfW(L, L), L);
  for (let i = n; i >= 0; i--) {
    const d = (i / n) * L;
    ctx.lineTo(cx + beardSway(d, L) + beardHalfW(d, L) + beardScallop(d, 1), d);
  }
  ctx.lineTo(cx + 80, -34);
  ctx.closePath();
  return L;
}

// a sculpted curl lock: teardrop curl with inner spiral
function drawCurl(x, y, s, rot, pal, flip) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(rot); ctx.scale(flip * s, s);
  ctx.fillStyle = pal.mid;
  ctx.beginPath();
  ctx.moveTo(0, -16);
  ctx.bezierCurveTo(18, -14, 24, 6, 12, 18);
  ctx.bezierCurveTo(4, 26, -10, 22, -12, 12);
  ctx.bezierCurveTo(-14, 2, -8, -14, 0, -16);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = pal.light;
  ctx.beginPath();
  ctx.moveTo(-2, -12);
  ctx.bezierCurveTo(10, -10, 14, 4, 6, 12);
  ctx.bezierCurveTo(0, 4, 2, -4, -2, -12);
  ctx.fill();
  ctx.strokeStyle = pal.dark; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(2, 6, 6, 0.4, Math.PI * 1.6); ctx.stroke();
  ctx.restore();
}

function drawBeard(len, mc) {
  const grow = 1 + state.bounce;
  const L = len * grow;
  if (L < 2) return;
  const pal = beardPalette(mc);
  ctx.save();
  ctx.translate(0, sy(0));

  // shadow
  ctx.save();
  ctx.translate(10, 12);
  ctx.fillStyle = "rgba(20, 10, 5, 0.22)";
  traceBeard(len, grow); ctx.fill();
  ctx.restore();

  // base mass: horizontal volumetric gradient (dark edges, warm centre)
  traceBeard(len, grow);
  const hg = ctx.createLinearGradient(cx - 120, 0, cx + 120, 0);
  hg.addColorStop(0, pal.dark);
  hg.addColorStop(0.22, pal.base);
  hg.addColorStop(0.48, pal.mid);
  hg.addColorStop(0.62, pal.light);
  hg.addColorStop(0.85, pal.base);
  hg.addColorStop(1, pal.dark);
  ctx.fillStyle = hg; ctx.fill();

  // vertical deepening toward the root + golden tip
  ctx.save();
  traceBeard(len, grow); ctx.clip();
  const vg = ctx.createLinearGradient(0, 0, 0, L);
  vg.addColorStop(0, "rgba(40, 18, 8, 0.35)");
  vg.addColorStop(0.25, "rgba(40, 18, 8, 0)");
  vg.addColorStop(1, "rgba(255, 210, 130, " + (0.05 + 0.25 * clamp((mcToT(mc) - 0.3) / 0.6, 0, 1)).toFixed(2) + ")");
  ctx.fillStyle = vg; ctx.fillRect(cx - 200, -40, 400, L + 80);

  // cosmic nebula inside the lower beard past $750K
  if (mc >= 600000) {
    const a = clamp((mc - 600000) / 200000, 0, 1);
    for (let i = 0; i < 26; i++) {
      const d = L * (0.3 + rnd(i, 11) * 0.7);
      const x = cx + beardSway(d, L) + (rnd(i, 12) - 0.5) * beardHalfW(d, L) * 1.6;
      const r = 30 + rnd(i, 13) * 60;
      const col = rnd(i, 14) > 0.5 ? "70, 200, 170" : "150, 100, 210";
      const rg = ctx.createRadialGradient(x, d, 0, x, d, r);
      rg.addColorStop(0, "rgba(" + col + "," + (0.42 * a).toFixed(3) + ")");
      rg.addColorStop(1, "rgba(" + col + ",0)");
      ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(x, d, r, 0, Math.PI * 2); ctx.fill();
    }
  }

  // layered wavy locks: thick ribbons following the flow
  const locks = 7;
  for (let s = 0; s < locks; s++) {
    const k = (s + 0.5) / locks - 0.5;
    const steps = Math.max(8, Math.ceil(L / 16));
    // shadow ribbon
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const d = (i / steps) * L * 0.99;
      const w = beardHalfW(d, L);
      const x = cx + beardSway(d, L) + k * 2 * w * 0.84 + Math.sin(d * 0.018 + s * 1.7 + state.time * 0.7) * 6;
      if (i === 0) ctx.moveTo(cx + k * 130, -20); else ctx.lineTo(x, d);
    }
    ctx.strokeStyle = "rgba(40, 18, 8, 0.28)";
    ctx.lineWidth = 11; ctx.lineCap = "round"; ctx.stroke();
    // highlight ribbon offset
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const d = (i / steps) * L * 0.99;
      const w = beardHalfW(d, L);
      const x = cx + beardSway(d, L) + k * 2 * w * 0.84 + Math.sin(d * 0.018 + s * 1.7 + state.time * 0.7) * 6 - 3;
      if (i === 0) ctx.moveTo(cx + k * 130 - 3, -20); else ctx.lineTo(x, d);
    }
    ctx.strokeStyle = s % 2 ? "rgba(255, 214, 150, 0.34)" : "rgba(255, 190, 120, 0.18)";
    ctx.lineWidth = 4; ctx.stroke();
  }

  // golden sheen band sweeping down as MC climbs
  const sheen = clamp((mcToT(mc) - 0.2) / 0.5, 0, 1);
  if (sheen > 0) {
    const sweep = ((state.time * 0.12) % 1) * (L + 400) - 200;
    const sg = ctx.createLinearGradient(0, sweep - 160, 0, sweep + 160);
    sg.addColorStop(0, "rgba(255, 226, 160, 0)");
    sg.addColorStop(0.5, "rgba(255, 226, 160, " + (0.28 * sheen).toFixed(2) + ")");
    sg.addColorStop(1, "rgba(255, 226, 160, 0)");
    ctx.fillStyle = sg; ctx.fillRect(cx - 200, sweep - 160, 400, 320);
  }

  // stardust in cosmic beard
  if (mc >= 750000) {
    for (let i = 0; i < 60; i++) {
      const d = L * (0.25 + rnd(i, 21) * 0.74);
      const x = cx + beardSway(d, L) + (rnd(i, 22) - 0.5) * beardHalfW(d, L) * 1.7;
      const tw = 0.5 + 0.5 * Math.sin(state.time * 2.4 + i);
      drawStar(x, d, 1.8 + rnd(i, 23) * 3.5, "rgba(255,248,225," + (0.5 + 0.45 * tw).toFixed(2) + ")");
    }
  }
  ctx.restore();

  // outline
  traceBeard(len, grow);
  ctx.strokeStyle = "rgba(42, 20, 8, 0.6)"; ctx.lineWidth = 3; ctx.lineJoin = "round"; ctx.stroke();

  // tip curl
  const tipX = cx + beardSway(L, L);
  ctx.save();
  ctx.strokeStyle = pal.dark; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(tipX + 4, L - 4, 10, 0.2, Math.PI * 1.5); ctx.stroke();
  ctx.restore();

  // sculpted curl strokes inside the edges
  ctx.save();
  ctx.translate(0, sy(0));
  traceBeard(len, grow); ctx.clip();
  for (let d = 40; d < L - 10; d += 34) {
    const w = beardHalfW(d, L);
    const sw = beardSway(d, L);
    for (const side of [-1, 1]) {
      const ex = cx + sw + side * (w + beardScallop(d, side) - 4);
      ctx.strokeStyle = "rgba(40, 18, 8, 0.38)"; ctx.lineWidth = 2.6; ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(ex - side * 26, d - 12);
      ctx.bezierCurveTo(ex - side * 4, d - 10, ex - side * 2, d + 12, ex - side * 18, d + 14);
      ctx.stroke();
      ctx.strokeStyle = "rgba(255, 214, 150, 0.28)"; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(ex - side * 24, d - 6);
      ctx.quadraticCurveTo(ex - side * 10, d - 2, ex - side * 12, d + 8);
      ctx.stroke();
    }
  }
  ctx.restore();
  ctx.restore();

  drawCharms(L, mc);
}

function drawStar(x, y, r, fill) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
    const rad = i % 2 ? r * 0.42 : r;
    const px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
}

// ===================== CHARMS =====================
// gold comb, emerald ring, tiny neon sign, crown, glowing crystal, mini orbiting planet
function drawCharms(L, mc) {
  for (const c of CHARMS) {
    if (mc < c.mc) continue;
    const unlocked = CHARMS.filter((q) => mc >= q.mc);
    const ci = unlocked.indexOf(c);
    const d = L * (unlocked.length > 1 ? 0.62 + 0.3 * ci / (unlocked.length - 1) : 0.7);
    if (d < 10) continue;
    const y = sy(d);
    if (y < -120 || y > H + 120) continue;
    const side = (CHARMS.indexOf(c) % 2 === 0) ? 1 : -1;
    const w = beardHalfW(d, L);
    const x = cx + beardSway(d, L) + side * w * 0.38;
    ctx.save();
    ctx.translate(x, y);
    if (c.kind === "comb") drawComb();
    else if (c.kind === "ring") drawRing();
    else if (c.kind === "neon") drawNeonCharm();
    else if (c.kind === "crown") drawCrown();
    else if (c.kind === "crystal") drawCrystalCharm();
    else if (c.kind === "planet") drawPlanet();
    ctx.restore();
  }
}
function drawComb() {
  ctx.rotate(-0.35);
  const g = ctx.createLinearGradient(0, -10, 0, 14);
  g.addColorStop(0, "#FFE7A0"); g.addColorStop(0.5, "#E0AE45"); g.addColorStop(1, "#A8771E");
  ctx.fillStyle = g;
  rr(ctx, -32, -10, 64, 13, 4); ctx.fill();
  for (let i = 0; i < 9; i++) rr(ctx, -28 + i * 6.6, 2, 3.2, 14, 1.5), ctx.fill();
  ctx.strokeStyle = "#7A5418"; ctx.lineWidth = 1.8; rr(ctx, -32, -10, 64, 13, 4); ctx.stroke();
  ctx.fillStyle = "rgba(255,255,255,0.6)"; ctx.fillRect(-26, -7, 30, 2.5);
}
function drawRing() {
  ctx.rotate(0.2);
  ctx.strokeStyle = "#E0AE45"; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.arc(0, 6, 22, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = "#FFE7A0"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(-2, 4, 22, Math.PI * 0.9, Math.PI * 1.5); ctx.stroke();
  // emerald
  ctx.fillStyle = "#D9A24A";
  ctx.beginPath(); ctx.moveTo(-12, -18); ctx.lineTo(12, -18); ctx.lineTo(15, -26); ctx.lineTo(-15, -26); ctx.closePath(); ctx.fill();
  const g = ctx.createLinearGradient(-12, -44, 12, -20);
  g.addColorStop(0, "#6FF0BE"); g.addColorStop(0.5, "#1FA37A"); g.addColorStop(1, "#0E5E44");
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.moveTo(-13, -30); ctx.lineTo(-8, -42); ctx.lineTo(8, -42); ctx.lineTo(13, -30); ctx.lineTo(0, -20); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.beginPath(); ctx.moveTo(-6, -40); ctx.lineTo(0, -40); ctx.lineTo(-3, -30); ctx.closePath(); ctx.fill();
}
function drawNeonCharm() {
  const flick = 0.8 + 0.2 * Math.sin(state.time * 8);
  ctx.rotate(-0.08);
  ctx.fillStyle = "#1C1622"; rr(ctx, -40, -20, 80, 40, 8); ctx.fill();
  ctx.shadowColor = "#FF5A8A"; ctx.shadowBlur = 18 * flick;
  ctx.strokeStyle = "#FF5A8A"; ctx.lineWidth = 2.5; rr(ctx, -35, -15, 70, 30, 6); ctx.stroke();
  ctx.font = "800 17px 'Plus Jakarta Sans', sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillStyle = "#FFD1E0"; ctx.fillText("GROW", 0, 1);
  ctx.shadowBlur = 0;
}
function drawCrown() {
  const g = ctx.createLinearGradient(0, -22, 0, 14);
  g.addColorStop(0, "#FFE7A0"); g.addColorStop(1, "#C8901E");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(-30, 14); ctx.lineTo(-34, -14); ctx.lineTo(-17, -2); ctx.lineTo(0, -22); ctx.lineTo(17, -2); ctx.lineTo(34, -14); ctx.lineTo(30, 14);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#A8771E"; ctx.fillRect(-30, 8, 60, 7);
  ctx.fillStyle = "#C84B31"; ctx.beginPath(); ctx.arc(0, 2, 4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#1FA37A"; ctx.beginPath(); ctx.arc(-18, 4, 3, 0, Math.PI * 2); ctx.arc(18, 4, 3, 0, Math.PI * 2); ctx.fill();
  drawStar(-46, -20 + Math.sin(state.time * 2) * 3, 7, "#FFE2A0");
  drawStar(44, -30 + Math.cos(state.time * 1.7) * 3, 5, "#FFE2A0");
}
function drawCrystalCharm() {
  const pulse = 0.7 + 0.3 * Math.sin(state.time * 2.2);
  ctx.shadowColor = "rgba(80, 240, 190, 0.9)"; ctx.shadowBlur = 24 * pulse;
  drawCrystal(0, 30, 60, 0.05);
  ctx.shadowBlur = 0;
}
function drawPlanet() {
  const a = state.time * 0.9;
  ctx.strokeStyle = "rgba(242, 210, 140, 0.8)"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(0, 0, 58, 18, -0.3, 0, Math.PI * 2); ctx.stroke();
  const g = ctx.createRadialGradient(-6, -6, 2, 0, 0, 20);
  g.addColorStop(0, "#F0B07A"); g.addColorStop(1, "#B8552E");
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 20, 0, Math.PI * 2); ctx.fill();
  const mx = Math.cos(a) * 58, my = Math.sin(a) * 18;
  const rx = mx * Math.cos(-0.3) - my * Math.sin(-0.3), ry = mx * Math.sin(-0.3) + my * Math.cos(-0.3);
  ctx.fillStyle = "#F2E3C2"; ctx.beginPath(); ctx.arc(rx, ry, 6, 0, Math.PI * 2); ctx.fill();
}

// ===================== CHARACTER =====================
const SKIN = "#EFB98E", SKIN_SH = "#D89A6C", SKIN_DK = "#B8784E", HAIR = "#241812", BEARD = "#5A3019";

function drawBody() {
  const y0 = sy(0);
  if (y0 > H + 200 || y0 < -500) return;
  ctx.save();
  ctx.translate(cx, y0);
  // emerald barber cape / jacket
  const cape = ctx.createLinearGradient(-160, 0, 160, 0);
  cape.addColorStop(0, "#0C3A2B"); cape.addColorStop(0.35, "#1A6649"); cape.addColorStop(0.6, "#1E6F50"); cape.addColorStop(1, "#0C3A2B");
  ctx.fillStyle = cape;
  ctx.beginPath();
  ctx.moveTo(-170, 230);
  ctx.quadraticCurveTo(-160, 60, -64, 36);
  ctx.lineTo(64, 36);
  ctx.quadraticCurveTo(160, 60, 170, 230);
  ctx.closePath(); ctx.fill();
  // cape folds
  ctx.strokeStyle = "rgba(0, 0, 0, 0.18)"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-110, 90); ctx.quadraticCurveTo(-120, 160, -126, 230); ctx.moveTo(112, 90); ctx.quadraticCurveTo(122, 160, 128, 230); ctx.stroke();
  // gold piping along shoulders
  ctx.strokeStyle = "#D9A24A"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-160, 120); ctx.quadraticCurveTo(-140, 62, -70, 42); ctx.moveTo(160, 120); ctx.quadraticCurveTo(140, 62, 70, 42); ctx.stroke();

  // neck
  const neck = ctx.createLinearGradient(-26, 0, 26, 0);
  neck.addColorStop(0, SKIN_DK); neck.addColorStop(0.5, SKIN_SH); neck.addColorStop(1, SKIN_DK);
  ctx.fillStyle = neck;
  rr(ctx, -27, -10, 54, 44, 12); ctx.fill();

  // cream shirt collar
  ctx.fillStyle = "#FBF6EC";
  ctx.beginPath(); ctx.moveTo(-34, 24); ctx.lineTo(-6, 62); ctx.lineTo(-26, 66); ctx.lineTo(-46, 36); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(34, 24); ctx.lineTo(6, 62); ctx.lineTo(26, 66); ctx.lineTo(46, 36); ctx.closePath(); ctx.fill();

  // gold chain peeking above the cape
  ctx.strokeStyle = "#E8B84A"; ctx.lineWidth = 5; ctx.lineCap = "round";
  ctx.setLineDash([7, 3]);
  ctx.beginPath(); ctx.moveTo(-40, 30); ctx.quadraticCurveTo(0, 92, 40, 30); ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = "#FFF0B8"; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(-38, 29); ctx.quadraticCurveTo(0, 88, 38, 29); ctx.stroke();
  // pendant
  ctx.fillStyle = "#E8B84A";
  ctx.beginPath(); ctx.arc(0, 84, 11, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#9A6A1E"; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = "#14533E";
  ctx.beginPath(); ctx.arc(0, 84, 5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawHead() {
  const y0 = sy(0);
  if (y0 < -400 || y0 > H + 400) return;
  const mood = state.mood;
  const shock = mood < 0 ? -mood : 0;
  const happy = mood > 0 ? mood : 0;
  ctx.save();
  ctx.translate(cx, y0);

  // ears
  for (const s of [-1, 1]) {
    ctx.fillStyle = SKIN;
    ctx.beginPath(); ctx.ellipse(s * 86, -92, 15, 22, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = SKIN_SH;
    ctx.beginPath(); ctx.ellipse(s * 86, -92, 7, 12, 0, 0, Math.PI * 2); ctx.fill();
    // gold hoop earring on left ear
    if (s < 0) { ctx.strokeStyle = "#E8B84A"; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(-88, -76, 7, 0, Math.PI * 2); ctx.stroke(); }
  }

  // head with soft shading
  const face = ctx.createLinearGradient(-84, 0, 84, 0);
  face.addColorStop(0, SKIN_SH); face.addColorStop(0.35, SKIN); face.addColorStop(0.7, "#F4C69E"); face.addColorStop(1, SKIN_SH);
  ctx.fillStyle = face;
  ctx.beginPath();
  ctx.moveTo(-84, -110);
  ctx.bezierCurveTo(-86, -190, -50, -214, 0, -214);
  ctx.bezierCurveTo(50, -214, 86, -190, 84, -110);
  ctx.bezierCurveTo(82, -50, 50, -6, 0, -2);
  ctx.bezierCurveTo(-50, -6, -82, -50, -84, -110);
  ctx.closePath(); ctx.fill();
  // rim light on the right edge
  ctx.strokeStyle = "rgba(255, 226, 180, 0.75)"; ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(80, -150);
  ctx.bezierCurveTo(86, -120, 82, -70, 60, -34);
  ctx.stroke();

  // fade haircut: sides faded (lighter, short), top dark and styled
  // faded sides
  const fadeL = ctx.createLinearGradient(0, -120, 0, -190);
  fadeL.addColorStop(0, "rgba(60, 40, 30, 0.0)"); fadeL.addColorStop(1, "rgba(50, 32, 22, 0.55)");
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-84, -110);
  ctx.bezierCurveTo(-86, -190, -50, -214, 0, -214);
  ctx.bezierCurveTo(50, -214, 86, -190, 84, -110);
  ctx.lineTo(74, -118);
  ctx.bezierCurveTo(74, -176, 44, -196, 0, -196);
  ctx.bezierCurveTo(-44, -196, -74, -176, -74, -118);
  ctx.closePath();
  ctx.clip();
  ctx.fillStyle = fadeL; ctx.fillRect(-90, -220, 180, 120);
  ctx.restore();

  // top hair: crisp shape with a hard part line
  const hairG = ctx.createLinearGradient(0, -250, 0, -150);
  hairG.addColorStop(0, "#3A281E"); hairG.addColorStop(1, "#1C120D");
  ctx.fillStyle = hairG;
  ctx.beginPath();
  ctx.moveTo(-84, -124);
  ctx.bezierCurveTo(-92, -196, -52, -230, 0, -228);
  ctx.bezierCurveTo(56, -232, 94, -196, 84, -124);
  ctx.lineTo(76, -130);
  ctx.bezierCurveTo(80, -160, 72, -172, 60, -176);
  // hairline with a slight widow's peak
  ctx.bezierCurveTo(40, -166, 16, -164, 4, -172);
  ctx.bezierCurveTo(-14, -162, -44, -164, -62, -174);
  ctx.bezierCurveTo(-76, -168, -80, -150, -76, -130);
  ctx.closePath(); ctx.fill();
  // styled top volume swept to the side
  ctx.beginPath();
  ctx.moveTo(-60, -214);
  ctx.bezierCurveTo(-50, -250, 10, -262, 58, -244);
  ctx.bezierCurveTo(40, -240, 34, -232, 40, -222);
  ctx.bezierCurveTo(0, -226, -36, -222, -60, -214);
  ctx.closePath(); ctx.fill();
  // hard part
  ctx.strokeStyle = SKIN; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(-50, -176); ctx.quadraticCurveTo(-54, -200, -46, -222); ctx.stroke();
  // hair sheen
  ctx.strokeStyle = "rgba(255, 220, 180, 0.22)"; ctx.lineWidth = 4; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(-20, -236); ctx.quadraticCurveTo(10, -244, 36, -236); ctx.stroke();

  // sideburn fade into beard
  ctx.fillStyle = BEARD;
  ctx.beginPath(); ctx.moveTo(-84, -124); ctx.lineTo(-72, -124); ctx.lineTo(-70, -76); ctx.lineTo(-82, -80); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(84, -124); ctx.lineTo(72, -124); ctx.lineTo(70, -76); ctx.lineTo(82, -80); ctx.closePath(); ctx.fill();

  // cheeks
  ctx.fillStyle = "rgba(214, 110, 80, 0.22)";
  ctx.beginPath(); ctx.ellipse(-54, -76, 15, 9, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(54, -76, 15, 9, 0, 0, Math.PI * 2); ctx.fill();

  // eyebrows (visible above sunglasses)
  const browLift = happy * 6 + shock * 16;
  for (const s of [-1, 1]) {
    ctx.save();
    ctx.translate(s * 34, -132 - browLift);
    ctx.rotate(s * shock * 0.3);
    ctx.strokeStyle = HAIR; ctx.lineWidth = 7; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(-s * 19, 0); ctx.quadraticCurveTo(0, -8, s * 18, 1); ctx.stroke();
    ctx.restore();
  }

  // eyes (seen when sunglasses slide down)
  const eyeOpen = state.blink > 0 && shock < 0.3 ? 0.1 : 1;
  for (const ex of [-34, 34]) {
    ctx.save();
    ctx.translate(ex, -104);
    ctx.scale(1 + shock * 0.25, eyeOpen * (1 + shock * 0.3));
    ctx.fillStyle = "#FFFCF6";
    ctx.beginPath(); ctx.ellipse(0, 0, 13, 14, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(60, 30, 16, 0.5)"; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = "#4A2E1C";
    ctx.beginPath(); ctx.arc(0, 1, 7.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#140C08";
    ctx.beginPath(); ctx.arc(0, 1, 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.beginPath(); ctx.arc(2.8, -2.2, 2.6, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // nose
  ctx.fillStyle = SKIN_SH;
  ctx.beginPath();
  ctx.moveTo(0, -96); ctx.quadraticCurveTo(11, -72, 8, -64); ctx.quadraticCurveTo(0, -58, -8, -64); ctx.quadraticCurveTo(-11, -72, 0, -96);
  ctx.fill();
  ctx.fillStyle = SKIN_DK;
  ctx.beginPath(); ctx.ellipse(-5, -66, 2.5, 1.8, 0, 0, Math.PI * 2); ctx.ellipse(5, -66, 2.5, 1.8, 0, 0, Math.PI * 2); ctx.fill();

  // sunglasses: slide down the nose with shock
  const slide = shock * 30;
  ctx.save();
  ctx.translate(0, slide);
  ctx.rotate(shock * 0.06);
  // arms
  ctx.strokeStyle = "#C9973F"; ctx.lineWidth = 3.5;
  ctx.beginPath(); ctx.moveTo(-66, -112); ctx.lineTo(-86, -116); ctx.moveTo(66, -112); ctx.lineTo(86, -116); ctx.stroke();
  for (const s of [-1, 1]) {
    ctx.save();
    ctx.translate(s * 35, -106);
    // gold frame
    const fr = ctx.createLinearGradient(-32, -18, 32, 18);
    fr.addColorStop(0, "#F0D08A"); fr.addColorStop(0.5, "#C9973F"); fr.addColorStop(1, "#8A6120");
    ctx.fillStyle = fr;
    rr(ctx, -32, -18, 64, 36, 12); ctx.fill();
    // lens
    const lens = ctx.createLinearGradient(-28, -15, 28, 15);
    lens.addColorStop(0, "#3A3A44"); lens.addColorStop(0.45, "#15151A"); lens.addColorStop(1, "#26262E");
    ctx.fillStyle = lens;
    rr(ctx, -28, -14, 56, 28, 9); ctx.fill();
    // reflection
    ctx.fillStyle = "rgba(255,255,255,0.22)";
    ctx.beginPath(); ctx.moveTo(-20, 12); ctx.lineTo(-4, -12); ctx.lineTo(4, -12); ctx.lineTo(-12, 12); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.12)";
    ctx.beginPath(); ctx.moveTo(-8, 12); ctx.lineTo(8, -12); ctx.lineTo(12, -12); ctx.lineTo(-4, 12); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  // bridge
  ctx.strokeStyle = "#C9973F"; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(-6, -112); ctx.quadraticCurveTo(0, -118, 6, -112); ctx.stroke();
  ctx.restore();

  // moustache
  const mG = ctx.createLinearGradient(0, -58, 0, -32);
  mG.addColorStop(0, "#6E3E22"); mG.addColorStop(1, "#4A2814");
  ctx.fillStyle = mG;
  ctx.beginPath();
  ctx.moveTo(0, -50);
  ctx.bezierCurveTo(-14, -58, -42, -56, -58, -40);
  ctx.bezierCurveTo(-46, -46, -30, -40, -16, -36);
  ctx.quadraticCurveTo(0, -33, 16, -36);
  ctx.bezierCurveTo(30, -40, 46, -46, 58, -40);
  ctx.bezierCurveTo(42, -56, 14, -58, 0, -50);
  ctx.closePath(); ctx.fill();

  // cheek beard mass
  const bG = ctx.createLinearGradient(-82, 0, 82, 0);
  bG.addColorStop(0, "#43230F"); bG.addColorStop(0.5, "#6B3A20"); bG.addColorStop(1, "#43230F");
  ctx.fillStyle = bG;
  ctx.beginPath();
  ctx.moveTo(-82, -78);
  ctx.quadraticCurveTo(-80, -6, 0, 6);
  ctx.quadraticCurveTo(80, -6, 82, -78);
  ctx.lineTo(74, -60);
  ctx.quadraticCurveTo(62, -30, 34, -22);
  ctx.quadraticCurveTo(0, -14, -34, -22);
  ctx.quadraticCurveTo(-62, -30, -74, -60);
  ctx.closePath(); ctx.fill();
  // beard texture on cheeks
  ctx.strokeStyle = "rgba(255, 200, 140, 0.18)"; ctx.lineWidth = 2;
  for (let i = 0; i < 5; i++) {
    ctx.beginPath(); ctx.moveTo(-70 + i * 6, -50 + i * 2); ctx.quadraticCurveTo(-62 + i * 8, -20, -40 + i * 10, -6); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(70 - i * 6, -50 + i * 2); ctx.quadraticCurveTo(62 - i * 8, -20, 40 - i * 10, -6); ctx.stroke();
  }

  // mouth in the gap
  if (shock > 0.35) {
    ctx.fillStyle = "#6E2A22";
    ctx.beginPath(); ctx.ellipse(0, -34, 11, 9 * shock + 4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#C8554A";
    ctx.beginPath(); ctx.ellipse(0, -29, 6, 3.5 * shock + 1, 0, 0, Math.PI * 2); ctx.fill();
  } else {
    // confident smirk: one corner lifted
    ctx.fillStyle = "#FFFCF6";
    ctx.beginPath();
    ctx.moveTo(-20, -38);
    ctx.quadraticCurveTo(2, -36, 24, -42 - happy * 3);
    ctx.quadraticCurveTo(14, -25 - happy * 3, 0, -25 - happy * 2);
    ctx.quadraticCurveTo(-14, -26, -20, -38);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "#5A2A1C"; ctx.lineWidth = 2.5; ctx.stroke();
  }

  ctx.restore();
}


function drawChain() {
  const y0 = sy(0);
  if (y0 > H + 200 || y0 < -500) return;
  if (state.len < 70) return;
  ctx.save();
  ctx.translate(cx, y0);
  // gold chain draped across the top of the beard, pendant resting on it
  ctx.strokeStyle = "rgba(40, 20, 8, 0.35)"; ctx.lineWidth = 7; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(-62, 14); ctx.quadraticCurveTo(0, 70, 62, 14); ctx.stroke();
  ctx.strokeStyle = "#E8B84A"; ctx.lineWidth = 6;
  ctx.setLineDash([8, 3.5]);
  ctx.beginPath(); ctx.moveTo(-62, 12); ctx.quadraticCurveTo(0, 66, 62, 12); ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = "#FFF0B8"; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(-60, 10); ctx.quadraticCurveTo(0, 62, 60, 10); ctx.stroke();
  // pendant
  const py = 62;
  ctx.fillStyle = "#9A6A1E"; ctx.beginPath(); ctx.arc(0, py + 16, 15, 0, Math.PI * 2); ctx.fill();
  const pg = ctx.createRadialGradient(-4, py + 11, 2, 0, py + 16, 15);
  pg.addColorStop(0, "#FFF0B8"); pg.addColorStop(0.5, "#E8B84A"); pg.addColorStop(1, "#B8862F");
  ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(0, py + 16, 13, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#14533E";
  ctx.beginPath(); ctx.moveTo(0, py + 8); ctx.lineTo(7, py + 16); ctx.lineTo(0, py + 24); ctx.lineTo(-7, py + 16); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#C9973F"; rr(ctx, -4, py - 2, 8, 8, 2); ctx.fill();
  ctx.restore();
}

// ===================== SHEARS =====================
function drawShears(sh) {
  const tipD = state.len * (1 + state.bounce);
  const tx = cx + beardSway(tipD, tipD) + (sh.dump ? 0 : 30);
  const ty = sy(tipD - (sh.dump ? 60 : 4));
  const k = sh.t / sh.dur;
  let inK;
  if (k < 0.38) inK = 1 - Math.pow(1 - k / 0.38, 3);
  else if (k < 0.62) inK = 1;
  else inK = 1 - Math.pow((k - 0.62) / 0.38, 2);
  const fromX = W + 200;
  const targetX = tx + (sh.dump ? 70 : 54);
  const x = lerp(fromX, targetX, inK);
  const y = lerp(ty - 160, ty, inK) + Math.sin(inK * Math.PI) * -20;
  let open;
  if (k < 0.4) open = 0.42;
  else if (k < 0.47) open = lerp(0.42, 0.02, (k - 0.4) / 0.07);
  else if (k < 0.56) open = 0.02;
  else open = lerp(0.02, 0.36, clamp((k - 0.56) / 0.12, 0, 1));
  const sc = sh.dump ? 1.9 : 1.25;

  // motion trail
  if (inK < 0.98 && k < 0.4) {
    for (let i = 1; i <= 5; i++) {
      const kk = Math.max(0, inK - i * 0.07);
      const px = lerp(fromX, targetX, kk);
      const py = lerp(ty - 160, ty, kk) + Math.sin(kk * Math.PI) * -20;
      ctx.strokeStyle = "rgba(255, 236, 190, " + (0.28 - i * 0.045).toFixed(3) + ")";
      ctx.lineWidth = 10 - i;
      ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(px + 40, py + 10); ctx.lineTo(px + 120, py - 30); ctx.stroke();
    }
  }

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.PI + 0.35);
  ctx.scale(sc, sc);
  if (sh.dump) { ctx.shadowColor = "rgba(242, 190, 80, 0.9)"; ctx.shadowBlur = 26; }

  for (const s of [-1, 1]) {
    ctx.save();
    ctx.rotate(s * open);
    // chrome blade
    const bl = ctx.createLinearGradient(0, -8, 0, 8);
    bl.addColorStop(0, "#FFFFFF"); bl.addColorStop(0.35, "#D5DBE0"); bl.addColorStop(0.6, "#9AA3AB"); bl.addColorStop(1, "#E8ECEF");
    ctx.fillStyle = bl;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(100, s * 5);
    ctx.quadraticCurveTo(116, s * 2, 106, -s * 1);
    ctx.lineTo(0, -s * 4);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "#6E767E"; ctx.lineWidth = 1.4; ctx.stroke();
    // glint
    ctx.strokeStyle = "rgba(255,255,255,0.9)"; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(20, s * 0.5); ctx.lineTo(80, s * 3); ctx.stroke();
    // gold shank
    ctx.strokeStyle = "#C9973F"; ctx.lineWidth = 8; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(-4, 0); ctx.quadraticCurveTo(-30, s * 8, -48, s * 16); ctx.stroke();
    ctx.strokeStyle = "#F0D08A"; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(-8, -1); ctx.quadraticCurveTo(-30, s * 6, -46, s * 14); ctx.stroke();
    // gold finger ring
    ctx.strokeStyle = "#8A6120"; ctx.lineWidth = 9;
    ctx.beginPath(); ctx.ellipse(-66, s * 24, 17, 15, s * 0.5, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = "#E0AE45"; ctx.lineWidth = 5.5;
    ctx.beginPath(); ctx.ellipse(-66, s * 24, 17, 15, s * 0.5, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
  ctx.shadowBlur = 0;
  ctx.fillStyle = "#8A6120"; ctx.beginPath(); ctx.arc(0, 0, 6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#F6D68A"; ctx.beginPath(); ctx.arc(-1, -1, 2.4, 0, Math.PI * 2); ctx.fill();

  // sparkle glint on the pivot
  const gl = (Math.sin(state.time * 6) + 1) / 2;
  drawStar(60, -2, 5 + gl * 4, "rgba(255,255,255," + (0.6 + 0.4 * gl).toFixed(2) + ")");
  ctx.restore();

  if (k >= 0.44 && k < 0.7) {
    const a = k < 0.62 ? 1 : 1 - (k - 0.62) / 0.08;
    ctx.save();
    ctx.globalAlpha = clamp(a, 0, 1);
    ctx.font = "800 " + (sh.dump ? 40 : 30) + "px 'Plus Jakarta Sans', sans-serif";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const wx = tx - 80, wy = ty - 76 - (k - 0.44) * 40;
    ctx.lineWidth = 6; ctx.strokeStyle = "#FFFCF6"; ctx.strokeText(sh.dump ? "BUZZCUT!" : "SNIP!", wx, wy);
    ctx.fillStyle = "#C84B31"; ctx.fillText(sh.dump ? "BUZZCUT!" : "SNIP!", wx, wy);
    ctx.restore();
  }
}

// ===================== EVENTS: BUYS / SELLS =====================
const WALLETS = ["7xKp…Q2", "3nPa…1c", "Bq9L…aa", "Hf2m…9d", "Qw8Z…k4", "Ld4T…x7", "9vRc…m1", "Mn6J…e8", "Pk3E…r5", "Zr7B…t3"];
const pick = (a) => a[Math.floor(Math.random() * a.length)];

function pushFeed(side, wallet, sol, note) {
  state.feed.push({ side, wallet, sol, note, at: Date.now() });
  if (state.feed.length > 5) state.feed.shift();
  renderFeed();
}
function renderFeed() {
  el.feedList.innerHTML = "";
  state.feed.forEach((f) => {
    const row = document.createElement("div");
    row.className = "feed-row";
    const amt = f.sol != null ? (f.side === "buy" ? "+" : "−") + f.sol.toFixed(2) + " SOL" : (f.note || "");
    row.innerHTML = '<span class="feed-side ' + f.side + '">' + (f.side === "buy" ? "BUY" : "SELL") + '</span>' +
      '<span class="feed-wallet">' + f.wallet + '</span><span class="feed-amt ' + f.side + '">' + amt + "</span>";
    el.feedList.appendChild(row);
  });
}

function setTargetMc(mc, opts = {}) {
  state.targetMc = clamp(mc, MIN_MC, MAX_MC);
  if (opts.snap) { state.mc = state.targetMc; state.len = beardPxForMc(state.mc); }
  if (!opts.keepInspect) state.inspecting = false;
  updateHud();
}

function usdText(sol) {
  const usd = sol * (liveFeed.solUsd || 190);
  return "$" + (usd >= 100 ? Math.round(usd).toLocaleString("en-US") : usd.toFixed(usd >= 10 ? 0 : 2));
}

function tipPoint() {
  const L = state.len * (1 + state.bounce);
  return { x: cx + beardSway(L, L), y: L };
}

function triggerBuy({ sol = 0.5, wallet = null, whale = false, feed = true } = {}) {
  wallet = wallet || pick(WALLETS);
  state.mood = 1; state.moodT = whale ? 2.2 : 1.4;
  state.bounceV += whale ? 2.6 : 1.4;
  state.swayKick = (state.swayKick || 0) + (whale ? 26 : 12);
  const tip = tipPoint();
  const n = whale ? 46 : 16;
  for (let i = 0; i < n; i++) {
    state.sparkles.push({
      x: tip.x + (Math.random() - 0.5) * (whale ? 220 : 130), y: tip.y - Math.random() * (whale ? 260 : 120),
      vx: (Math.random() - 0.5) * 60, vy: -(30 + Math.random() * 70),
      r: 3 + Math.random() * (whale ? 6 : 4), t: 0, life: 0.8 + Math.random() * 0.7,
      c: Math.random() > 0.35 ? "#E2A93B" : "#F6D68A",
    });
  }
  if (whale) {
    for (let i = 0; i < 60; i++) {
      state.confetti.push({
        x: cx + (Math.random() - 0.5) * 420, y: -160 - Math.random() * 200,
        vx: (Math.random() - 0.5) * 120, vy: 80 + Math.random() * 160,
        rot: Math.random() * 6, vr: (Math.random() - 0.5) * 8,
        w: 6 + Math.random() * 6, h: 9 + Math.random() * 6,
        c: ["#D97706", "#C84B31", "#14533E", "#E2B15A", "#F6F1E7"][i % 5], t: 0, life: 2.6,
      });
    }
  }
  if (sol != null) state.pops.push({ x: tip.x + 120, y: tip.y - 30, text: "+" + usdText(sol), t: 0, life: 1.7, color: "#1E7A52", big: whale });
  if (whale) state.pops.push({ x: cx, y: -250, text: "TURBO GROWTH", t: 0, life: 1.8, color: "#D97706", big: true, screen: false });
  if (feed) pushFeed("buy", wallet, sol);
  sfx.grow(whale);
}

function triggerSell({ sol = 0.4, wallet = null, dump = false, feed = true } = {}) {
  wallet = wallet || pick(WALLETS);
  state.shears = { t: 0, dur: dump ? 2.4 : 1.8, dump, snipped: false, sol };
  state.mood = -1; state.moodT = dump ? 2.4 : 1.6;
  if (feed) pushFeed("sell", wallet, sol);
}

function doSnip(sh) {
  const tip = tipPoint();
  const n = sh.dump ? 34 : 12;
  for (let i = 0; i < n; i++) {
    const side = Math.random() > 0.5 ? 1 : -1;
    state.tufts.push({
      x: tip.x + (Math.random() - 0.5) * (sh.dump ? 150 : 70), y: tip.y - Math.random() * (sh.dump ? 120 : 30),
      vx: side * (40 + Math.random() * (sh.dump ? 260 : 120)), vy: -60 - Math.random() * 120,
      rot: Math.random() * 6, vr: (Math.random() - 0.5) * 6,
      s: (sh.dump ? 1.2 : 0.8) + Math.random() * 0.8,
      c: ["#6E3B22", "#8A4E2A", "#A86438", "#B8742F"][i % 4],
      puff: sh.dump && i % 3 === 0,
      t: 0, life: 2.2 + Math.random() * 0.8,
    });
  }
  state.bounceV -= sh.dump ? 2.2 : 1.0;
  state.swayKick = (state.swayKick || 0) + (sh.dump ? 34 : 16);
  state.shake = Math.max(state.shake, sh.dump ? 9 : 3);
  if (sh.sol != null) state.pops.push({ x: tip.x - 120, y: tip.y - 10, text: "−" + usdText(sh.sol), t: 0, life: 1.7, color: "#C0392B" });
  sfx.snip(sh.dump);
}

function updateShears(dt) {
  const sh = state.shears;
  if (!sh) return;
  if (!sh.frozen) sh.t += dt;
  const k = sh.t / sh.dur;
  if (!sh.snipped && k >= 0.45) { sh.snipped = true; doSnip(sh); }
  if (k >= 1) state.shears = null;
}

// ===================== UPDATE =====================
let lastStageForChime = -1;
function followCam() {
  const tipScreenAt0 = state.len + chinAnchorY();
  if (tipScreenAt0 <= tipFollowY()) return 0;
  return state.len - (tipFollowY() - chinAnchorY());
}
function update(dt) {
  if (!state.frozen) state.time += dt;
  const k = 1 - Math.exp(-dt * 3.2);
  state.mc = lerp(state.mc, state.targetMc, k);
  if (Math.abs(state.mc - state.targetMc) < 1) state.mc = state.targetMc;
  state.len = lerp(state.len, beardPxForMc(state.mc), 1 - Math.exp(-dt * 3.0));

  // springy bounce
  state.bounceV += (-state.bounce * 60 - state.bounceV * 7) * dt;
  state.bounce += state.bounceV * dt;
  state.bounce = clamp(state.bounce, -0.12, 0.16);

  // mood decay
  if (state.moodT > 0) { state.moodT -= dt; if (state.moodT <= 0) state.mood = 0; }
  else state.mood *= Math.exp(-dt * 4);
  // blink
  state.blinkT = (state.blinkT || 0) + dt;
  if (state.blinkT > 3.4) { state.blink = 0.12; state.blinkT = 0; }
  if (state.blink > 0) state.blink -= dt;

  const si = stageIndexForMc(state.mc);
  if (lastStageForChime === -1) lastStageForChime = si;
  if (si !== lastStageForChime) {
    if (si > lastStageForChime) {
      sfx.chime();
      const tip = tipPoint();
      state.pops.push({ x: cx, y: tip.y + 60, text: STAGES[si].name, t: 0, life: 2.4, color: "#D97706", big: true });
    }
    lastStageForChime = si;
  }

  // camera follows the tip
  const follow = followCam();
  if (!state.inspecting) state.inspectCam = follow;
  state.camTarget = state.inspecting ? state.inspectCam : follow;
  state.cam = lerp(state.cam, state.camTarget, 1 - Math.exp(-dt * 4.5));

  updateShears(dt);

  for (const p of state.sparkles) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; }
  state.sparkles = state.sparkles.filter((p) => p.t < p.life);
  for (const p of state.tufts) {
    p.t += dt; p.vy += 420 * dt; p.vx += Math.sin(p.t * 5 + p.rot) * 30 * dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
  }
  state.tufts = state.tufts.filter((p) => p.t < p.life);
  for (const p of state.confetti) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt; }
  state.confetti = state.confetti.filter((p) => p.t < p.life);
  for (const p of state.pops) { p.t += dt; p.y -= 34 * dt; }
  state.pops = state.pops.filter((p) => p.t < p.life);

  state.shake = Math.max(0, state.shake - dt * 22);
  state.swayKick = (state.swayKick || 0) * Math.exp(-dt * 1.6);
  updateHudLive();
}

// ===================== RENDER =====================
function render() {
  ctx.save();
  if (state.shake > 0.2) ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);

  const maxLen = beardPxForMc(MAX_MC);
  const depthT = clamp((state.cam + (H * 0.5 - chinAnchorY())) / maxLen, 0, 1);
  drawWorld();
  const centerWorld = state.cam + (H * 0.5 - chinAnchorY());
  el.stage.classList.toggle("night", sceneDarkness(centerWorld) > 0.45);

  drawMemeCharacter(state.bounce || 0);
  // old drawn character replaced by the PFP meme guy

  // confetti (world anchored near head)
  for (const p of state.confetti) {
    ctx.save();
    ctx.globalAlpha = clamp(1 - (p.t - p.life + 0.6) / 0.6, 0, 1);
    ctx.translate(p.x, sy(p.y)); ctx.rotate(p.rot);
    ctx.fillStyle = p.c; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
    ctx.restore();
  }
  // sparkles
  for (const p of state.sparkles) {
    const k = p.t / p.life;
    ctx.save();
    ctx.globalAlpha = 1 - k;
    ctx.translate(p.x, sy(p.y)); ctx.rotate(k * 1.5);
    drawStar(0, 0, p.r * (1 - k * 0.4), p.c);
    ctx.restore();
  }
  ctx.globalAlpha = 1;

  // tufts
  for (const p of state.tufts) {
    ctx.save();
    ctx.globalAlpha = clamp(1 - (p.t - p.life + 0.6) / 0.6, 0, 1);
    ctx.translate(p.x, sy(p.y)); ctx.rotate(p.rot); ctx.scale(p.s, p.s);
    if (p.puff) {
      ctx.fillStyle = p.c;
      ctx.beginPath(); ctx.arc(-6, 0, 8, 0, Math.PI * 2); ctx.arc(4, -4, 9, 0, Math.PI * 2); ctx.arc(8, 5, 7, 0, Math.PI * 2); ctx.arc(-2, 6, 7, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.strokeStyle = p.c; ctx.lineWidth = 6; ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-18, 2);
      ctx.bezierCurveTo(-8, -12, 12, -12, 14, 0);
      ctx.bezierCurveTo(16, 10, 4, 14, 0, 6);
      ctx.bezierCurveTo(-2, 2, 4, -2, 7, 1);
      ctx.stroke();
      ctx.strokeStyle = "rgba(255, 210, 150, 0.45)"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-14, -1); ctx.bezierCurveTo(-6, -10, 8, -10, 11, -2); ctx.stroke();
    }
    ctx.restore();
  }
  ctx.globalAlpha = 1;

  if (state.shears) drawShears(state.shears);

  // popups
  for (const p of state.pops) {
    const k = p.t / p.life;
    ctx.globalAlpha = k < 0.75 ? 1 : 1 - (k - 0.75) / 0.25;
    const y = sy(p.y);
    ctx.font = (p.big ? "800 22px " : "700 17px ") + "'Plus Jakarta Sans', sans-serif";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const w = ctx.measureText(p.text).width + 24;
    ctx.fillStyle = p.color;
    rr(ctx, p.x - w / 2, y - 16, w, 32, 16); ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.fillText(p.text, p.x, y + 1);
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  renderMinimap();
}

// ===================== MINIMAP =====================
// rail top = face, rail bottom = tip of the longest beard ($1M)
function buildMinimapMarks() {
  el.mmMarks.innerHTML = "";
  const maxLen = beardPxForMc(MAX_MC);
  STAGES.forEach((z) => {
    const f = beardPxForMc(z.mc) / maxLen;
    const m = document.createElement("div");
    m.className = "mm-mark";
    m.dataset.mc = String(z.mc);
    m.style.top = (f * 100) + "%";
    m.innerHTML = "<i></i><div><span>" + z.name + "</span><b>" + formatMc(z.mc) + "</b></div>";
    el.mmMarks.appendChild(m);
  });
}
function renderMinimap() {
  const railH = el.mmRail.clientHeight || 1;
  const maxLen = beardPxForMc(MAX_MC);
  const frac = clamp(state.len / maxLen, 0, 1);
  el.mmCursor.style.top = (frac * 100) + "%";
  el.mmBuilt.style.height = (frac * 100) + "%";
  const topWorld = state.cam - chinAnchorY();
  const botWorld = topWorld + H;
  const yTop = clamp(topWorld / maxLen, 0, 1) * railH;
  const yBot = clamp(botWorld / maxLen, 0, 1) * railH;
  el.mmView.style.top = yTop + "px";
  el.mmView.style.height = Math.max(14, yBot - yTop) + "px";
  el.mmTop.hidden = !state.inspecting;
  for (const m of el.mmMarks.children) m.classList.toggle("reached", state.mc >= Number(m.dataset.mc));
}
let mmDrag = false;
function mmInspectAt(clientY) {
  const r = el.mmRail.getBoundingClientRect();
  const frac = clamp((clientY - r.top) / r.height, 0, 1);
  const world = frac * beardPxForMc(MAX_MC);
  const follow = followCam();
  // camera so that world sits mid-screen
  const cam = world - (H * 0.5 - chinAnchorY());
  const maxCam = follow;
  if (cam >= maxCam - 4 && frac > 0.5) { state.inspecting = false; return; }
  state.inspecting = true;
  state.inspectCam = clamp(cam, Math.min(0, -chinAnchorY() + 90), Math.max(maxCam, 0));
}
el.mmRail.addEventListener("pointerdown", (e) => { mmDrag = true; el.mmRail.setPointerCapture(e.pointerId); mmInspectAt(e.clientY); });
el.mmRail.addEventListener("pointermove", (e) => { if (mmDrag) mmInspectAt(e.clientY); });
el.mmRail.addEventListener("pointerup", () => { mmDrag = false; });
el.mmRail.addEventListener("pointercancel", () => { mmDrag = false; });
el.mmTop.addEventListener("click", () => { state.inspecting = false; });
el.cv.addEventListener("wheel", (e) => {
  e.preventDefault();
  const follow = followCam();
  const cur = state.inspecting ? state.inspectCam : follow;
  const next = cur + e.deltaY * 1.2;
  if (next >= follow - 2) { state.inspecting = false; return; }
  state.inspecting = true;
  state.inspectCam = Math.max(next, -chinAnchorY() + 90);
}, { passive: false });

// ===================== HUD =====================
function isLive() { return Boolean(TOKEN_CONFIG.liveMode && TOKEN_CONFIG.ca); }
function updateHud() {
  const mc = state.targetMc;
  const zi = stageIndexForMc(mc);
  const st = STAGES[zi];
  const lenTxt = formatLen(lengthMForMc(mc));
  const mode = state.simOverride ? "SIM" : isLive() ? "LIVE" : "DEMO";
  el.dockTag.textContent = mode;
  el.dockTag.className = "dock-tag" + (mode === "LIVE" ? " live" : mode === "SIM" ? " sim" : "");
  el.dockMc.textContent = formatMc(mc);
  el.dockFloor.textContent = lenTxt;
  const next = STAGES[zi + 1];
  el.dockAlt.textContent = next ? formatMc(next.mc) : "Maxed";
  el.dockZone.textContent = st.name;
  el.altZone.textContent = st.name;
  el.altFloor.textContent = lenTxt;
  el.zoneDot.style.background = st.color;
  el.altDot.style.background = st.color;
  el.simVal.textContent = formatMc(mc);
  el.simFloor.textContent = lenTxt;
  el.simZone.textContent = st.name;
  el.simAlt.textContent = String(CHARMS.filter((c) => mc >= c.mc).length) + " / " + CHARMS.length;
  el.simNext.textContent = next ? formatMc(next.mc) : "Maxed";
  el.range.value = String(Math.round(mcToT(mc) * 1000));
  for (const b of el.presets.children) b.classList.toggle("active", Math.abs(Number(b.dataset.mc) - mc) / mc < 0.02);
  el.backLive.hidden = !state.simOverride;
  el.backLiveLabel.textContent = isLive() ? "Back to Live" : "Back to demo";
  el.introMode.textContent = isLive() ? "LIVE · market cap grows the beard" : "DEMO · live feed ready";
  el.introDot.classList.toggle("is-live", isLive());
  el.feedTitle.textContent = isLive() ? "Live trades" : "Demo trades";
  el.feedDot.classList.toggle("is-live", isLive());
}
let hudTick = 0;
function updateHudLive() {
  hudTick++;
  if (hudTick % 3) return;
  if (Math.abs(state.mc - state.targetMc) > 1) {
    el.dockMc.textContent = formatMc(state.mc);
    el.dockFloor.textContent = formatLen(lengthMForMc(state.mc));
  }
}

function applyConfig() {
  el.brand.textContent = TOKEN_CONFIG.name;
  el.ticker.textContent = TOKEN_CONFIG.ticker;
  el.simTicker.textContent = TOKEN_CONFIG.ticker;
  document.title = TOKEN_CONFIG.name + " (" + TOKEN_CONFIG.ticker + "), Every buy grows the beard. Every sell brings the shears.";
  const ca = String(TOKEN_CONFIG.ca || "").trim();
  el.caText.textContent = ca ? (ca.length > 10 ? ca.slice(0, 4) + "…" + ca.slice(-4) : ca) : "pending";
  if (TOKEN_CONFIG.xHandle) el.xHandle.textContent = TOKEN_CONFIG.xHandle;
  el.xLink.href = TOKEN_CONFIG.xUrl || (TOKEN_CONFIG.xHandle ? "https://x.com/" + TOKEN_CONFIG.xHandle.replace(/^@/, "") : "https://x.com");
}
let toastTimer = null;
el.caPill.addEventListener("click", async () => {
  const ca = String(TOKEN_CONFIG.ca || "").trim();
  if (!ca) { showToast("CA drops at launch"); return; }
  try { await navigator.clipboard.writeText(ca); showToast("CA copied"); } catch (_) { showToast(ca); }
});
function showToast(t) {
  el.toast.textContent = t; el.toast.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.toast.hidden = true; }, 1600);
}

function openSim() {
  state.simOpen = true;
  el.sheet.classList.add("open"); el.sheet.setAttribute("aria-hidden", "false");
  el.stage.classList.add("sim-open");
  el.btnSim.setAttribute("aria-expanded", "true");
  resize();
}
function closeSim() {
  state.simOpen = false;
  el.sheet.classList.remove("open"); el.sheet.setAttribute("aria-hidden", "true");
  el.stage.classList.remove("sim-open");
  el.btnSim.setAttribute("aria-expanded", "false");
  resize();
}
el.btnSim.addEventListener("click", () => { state.simOpen ? closeSim() : openSim(); });
el.closeSim.addEventListener("click", closeSim);
window.addEventListener("keydown", (e) => { if (e.key === "Escape") closeSim(); });

function markSim() { state.simOverride = true; }

el.range.addEventListener("input", () => {
  markSim();
  setTargetMc(tToMc(Number(el.range.value) / 1000));
});
el.presets.addEventListener("click", (e) => {
  const b = e.target.closest("button[data-mc]");
  if (!b) return;
  markSim();
  const mc = Number(b.dataset.mc);
  const up = mc > state.targetMc;
  setTargetMc(mc);
  if (up) triggerBuy({ sol: 1.2, feed: false });
});

// action buttons change MC and play the matching animation
$("act-buy").addEventListener("click", () => {
  markSim();
  const sol = 0.5;
  setTargetMc(state.targetMc * 1.12 + 600);
  triggerBuy({ sol });
});
$("act-whale").addEventListener("click", () => {
  markSim();
  setTargetMc(state.targetMc * 1.45 + 4000);
  triggerBuy({ sol: 5, whale: true });
});
$("act-sell").addEventListener("click", () => {
  markSim();
  setTargetMc(state.targetMc * 0.93);
  triggerSell({ sol: 0.6 });
});
$("act-dump").addEventListener("click", () => {
  markSim();
  setTargetMc(state.targetMc * 0.68);
  triggerSell({ sol: 8.4, dump: true });
});
el.backLive.addEventListener("click", () => {
  state.simOverride = false;
  setTargetMc(isLive() && lastLiveMc ? lastLiveMc : TOKEN_CONFIG.demoStartMc);
});

// sound
window.addEventListener("pointerdown", unlockAudio, { once: false });
window.addEventListener("keydown", unlockAudio, { once: false });
el.btnSound.addEventListener("click", (e) => {
  e.stopPropagation();
  ensureAudio();
  if (sound.ctx && sound.ctx.state === "suspended") sound.ctx.resume().catch(() => {});
  // the pointerdown of this same click may have just unlocked + enabled sound; don't flip it straight back off
  if (sound.unlockedAt && performance.now() - sound.unlockedAt < 500) sound.enabled = true;
  else sound.enabled = !sound.enabled;
  sound.unlocked = true;
  syncSoundIcon();
});

// ===================== LIVE SOLANA FEED =====================
const liveFeed = { solUsd: 0, ws: null, retryMs: 1500, seen: new Set(), wsTradesSincePoll: 0, pool: null, tradesPrimed: false };
let lastLiveMc = null;
let lastPolledMC = null;

const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
async function refreshSolPrice() {
  let p = NaN;
  try {
    const r = await fetch("https://lite-api.jup.ag/price/v3?ids=" + SOL_MINT);
    if (r.ok) {
      const d = await r.json();
      p = Number(d?.[SOL_MINT]?.usdPrice ?? d?.data?.[SOL_MINT]?.usdPrice);
    }
  } catch (_) {}
  if (!(Number.isFinite(p) && p > 0)) {
    // fallback: DexScreener SOL/USDC pair
    try {
      const r = await fetch("https://api.dexscreener.com/latest/dex/tokens/" + SOL_MINT);
      if (r.ok) {
        const d = await r.json();
        const pairs = Array.isArray(d?.pairs) ? d.pairs.filter((x) => x?.chainId === "solana" && x?.baseToken?.address === SOL_MINT) : [];
        const usdc = pairs.filter((x) => x?.quoteToken?.address === USDC_MINT);
        const best = (usdc.length ? usdc : pairs).sort((a, b) => (b?.liquidity?.usd || 0) - (a?.liquidity?.usd || 0))[0];
        p = Number(best?.priceUsd);
      }
    } catch (_) {}
  }
  if (Number.isFinite(p) && p > 0) liveFeed.solUsd = p;
}
function shortWallet(w) { const s = String(w || ""); return s.length > 8 ? s.slice(0, 4) + "…" + s.slice(-2) : s; }

function applyLiveMc(mcUsd, source) {
  if (!Number.isFinite(mcUsd) || mcUsd <= 0) return;
  if (source === "ws") liveFeed.lastStreamMcAt = Date.now();
  lastLiveMc = mcUsd;
  if (state.simOverride) return;
  const prev = state.targetMc;
  setTargetMc(mcUsd);
  if (source === "poll") {
    const delta = mcUsd - prev;
    if (liveFeed.wsTradesSincePoll > 0) { liveFeed.wsTradesSincePoll = 0; return; }
    if (delta > Math.max(40, prev * 0.004)) triggerBuy({ sol: null, wallet: "live", feed: false });
    else if (delta < -Math.max(60, prev * 0.01)) triggerSell({ sol: null, wallet: "live", feed: false });
  }
}

function onLiveTrade(msg) {
  if (!msg || typeof msg !== "object") return;
  const mint = String(TOKEN_CONFIG.ca || "").trim();
  if (msg.mint && String(msg.mint) !== mint) return;
  const sig = msg.signature ? String(msg.signature) : null;
  if (sig) {
    if (liveFeed.seen.has(sig)) return;
    liveFeed.seen.add(sig);
    if (liveFeed.seen.size > 400) liveFeed.seen.delete(liveFeed.seen.values().next().value);
  }
  const mcUsdDirect = Number(msg.marketCapUsd ?? msg.usdMarketCap);
  const mcSol = Number(msg.marketCapSol);
  if (Number.isFinite(mcUsdDirect) && mcUsdDirect > 0) applyLiveMc(mcUsdDirect, "ws");
  else if (Number.isFinite(mcSol) && mcSol > 0 && liveFeed.solUsd > 0) applyLiveMc(mcSol * liveFeed.solUsd, "ws");
  else if (Number.isFinite(mcSol) && mcSol > 0) refreshSolPrice().then(() => { if (liveFeed.solUsd > 0) applyLiveMc(mcSol * liveFeed.solUsd, "ws"); });
  const tx = String(msg.txType || "").toLowerCase();
  const sol = Number(msg.solAmount);
  const wallet = msg.traderPublicKey ? shortWallet(msg.traderPublicKey) : "anon";
  if (tx === "buy" || tx === "sell" || tx === "create") {
    liveFeed.wsTradesSincePoll += 1;
    const side = tx === "sell" ? "sell" : "buy";
    if (state.simOverride) { pushFeed(side, wallet, Number.isFinite(sol) ? sol : null); return; }
    if (side === "buy") triggerBuy({ sol: Number.isFinite(sol) ? sol : 0.5, wallet, whale: sol >= 3 });
    else triggerSell({ sol: Number.isFinite(sol) ? sol : 0.4, wallet, dump: sol >= 3 });
  }
}

// Trades come from GeckoTerminal pool trades (pool found via DexScreener pair or GeckoTerminal search). No websocket.
async function findLivePool() {
  if (liveFeed.pool) return liveFeed.pool;
  // back off after a miss so a not-yet-indexed mint doesn't hammer (and 429) the indexers every poll
  if (liveFeed.poolMissAt && Date.now() - liveFeed.poolMissAt < 15000) return null;
  const ca = encodeURIComponent(String(TOKEN_CONFIG.ca).trim());
  let dexAnswered = false;
  try {
    const r = await fetch("https://api.dexscreener.com/latest/dex/tokens/" + ca);
    if (r.ok) {
      const d = await r.json();
      dexAnswered = true;
      const pairs = Array.isArray(d?.pairs) ? d.pairs.filter((x) => x?.chainId === "solana" && x?.pairAddress).sort((a, b) => (b?.liquidity?.usd || 0) - (a?.liquidity?.usd || 0)) : [];
      if (pairs[0]) { liveFeed.pool = pairs[0].pairAddress; return liveFeed.pool; }
    }
  } catch (_) {}
  // DexScreener answered and knows no pool yet (pre-launch / just launched on the curve): nothing to find.
  if (dexAnswered) { liveFeed.poolMissAt = Date.now(); return null; }
  try {
    const r = await fetch("https://api.geckoterminal.com/api/v2/search/pools?query=" + ca + "&network=solana");
    if (r.ok) {
      const d = await r.json();
      const pools = Array.isArray(d?.data) ? d.data : [];
      const addr = pools[0]?.attributes?.address;
      if (addr) { liveFeed.pool = addr; return addr; }
    }
  } catch (_) {}
  liveFeed.poolMissAt = Date.now();
  return null;
}

async function pollLiveTrades() {
  if (!isLive()) return;
  const pool = await findLivePool();
  if (!pool) return;
  let trades = [];
  try {
    const r = await fetch("https://api.geckoterminal.com/api/v2/networks/solana/pools/" + encodeURIComponent(pool) + "/trades");
    if (!r.ok) return;
    const d = await r.json();
    trades = Array.isArray(d?.data) ? d.data : [];
  } catch (_) { return; }
  const rows = trades.map((t) => t?.attributes || {}).filter((a) => a.tx_hash).sort((a, b) => Date.parse(a.block_timestamp || 0) - Date.parse(b.block_timestamp || 0));
  const first = !liveFeed.tradesPrimed;
  liveFeed.tradesPrimed = true;
  const cutoff = Date.now() - 20000;
  for (const a of rows) {
    const id = String(a.tx_hash);
    if (liveFeed.seen.has(id)) continue;
    liveFeed.seen.add(id);
    if (liveFeed.seen.size > 600) liveFeed.seen.delete(liveFeed.seen.values().next().value);
    if (first && !(Date.parse(a.block_timestamp || 0) > cutoff)) continue;
    const side = String(a.kind || "").toLowerCase() === "sell" ? "sell" : "buy";
    const usd = Number(a.volume_in_usd);
    const sol = Number.isFinite(usd) && liveFeed.solUsd > 0 ? usd / liveFeed.solUsd : null;
    const wallet = a.tx_from_address ? shortWallet(a.tx_from_address) : "anon";
    liveFeed.wsTradesSincePoll += 1;
    if (state.simOverride) { pushFeed(side, wallet, sol); continue; }
    if (side === "buy") triggerBuy({ sol: sol ?? 0.5, wallet, whale: (sol ?? 0) >= 3 });
    else triggerSell({ sol: sol ?? 0.4, wallet, dump: (sol ?? 0) >= 3 });
  }
}

async function pollLiveMc() {
  if (!isLive()) return;
  const ca = encodeURIComponent(String(TOKEN_CONFIG.ca).trim());
  let fetched = null;
  try {
    const r = await fetch("https://lite-api.jup.ag/price/v3?ids=" + ca);
    if (r.ok) {
      const d = await r.json();
      const price = Number(d?.[TOKEN_CONFIG.ca]?.usdPrice ?? d?.data?.[TOKEN_CONFIG.ca]?.usdPrice);
      if (Number.isFinite(price) && price > 0) fetched = price * (TOKEN_CONFIG.supply || 1e9);
    }
  } catch (_) {}
  if (!fetched) {
    try {
      const r = await fetch("https://api.dexscreener.com/latest/dex/tokens/" + ca);
      if (r.ok) {
        const d = await r.json();
        const pairs = Array.isArray(d?.pairs) ? d.pairs.slice().sort((a, b) => (b?.liquidity?.usd || 0) - (a?.liquidity?.usd || 0)) : [];
        const val = Number(pairs[0]?.marketCap || pairs[0]?.fdv);
        if (Number.isFinite(val) && val > 0) fetched = val;
      }
    } catch (_) {}
  }
  if (!fetched) {
    try {
      const pool = await findLivePool();
      if (pool) {
        const r = await fetch("https://api.geckoterminal.com/api/v2/networks/solana/pools/" + encodeURIComponent(pool));
        if (r.ok) {
          const d = await r.json();
          const at = d?.data?.attributes || {};
          const val = Number(at.market_cap_usd || at.fdv_usd);
          if (Number.isFinite(val) && val > 0) fetched = val;
        }
      }
    } catch (_) {}
  }
  if (fetched) {
    lastPolledMC = fetched;
    if (liveFeed.lastStreamMcAt && Date.now() - liveFeed.lastStreamMcAt < 10000) return;
    applyLiveMc(fetched, "poll");
  }
}

// Real-time pump.fun trades via PumpPortal websocket: delivers the initial create (dev) buy
// and every buy/sell for this mint the moment it lands, before DexScreener/Gecko index it.
function schedulePumpPortalReconnect() {
  if (liveFeed.reconnectTimer) return;
  const wait = liveFeed.retryMs || 1500;
  liveFeed.retryMs = Math.min(15000, Math.round(wait * 2));
  liveFeed.reconnectTimer = setTimeout(() => { liveFeed.reconnectTimer = null; connectPumpPortalWs(); }, wait);
}

function connectPumpPortalWs() {
  if (!isLive()) return;
  if (typeof WebSocket === "undefined") return;
  if (liveFeed.ws && (liveFeed.ws.readyState === WebSocket.OPEN || liveFeed.ws.readyState === WebSocket.CONNECTING)) return;
  let ws;
  try {
    ws = new WebSocket("wss://pumpportal.fun/api/data");
  } catch (_) {
    schedulePumpPortalReconnect();
    return;
  }
  liveFeed.ws = ws;
  ws.addEventListener("open", () => {
    if (liveFeed.ws !== ws) return;
    liveFeed.retryMs = 1500;
    liveFeed.wsOpen = true;
    try {
      ws.send(JSON.stringify({ method: "subscribeTokenTrade", keys: [String(TOKEN_CONFIG.ca).trim()] }));
    } catch (_) {}
  });
  ws.addEventListener("message", (ev) => {
    let msg;
    try {
      msg = JSON.parse(typeof ev.data === "string" ? ev.data : "");
    } catch (_) { return; }
    if (Array.isArray(msg)) { msg.forEach((m) => { try { onLiveTrade(m); } catch (_) {} }); return; }
    try { onLiveTrade(msg); } catch (_) {}
  });
  ws.addEventListener("error", () => { try { ws.close(); } catch (_) {} });
  ws.addEventListener("close", () => {
    if (liveFeed.ws !== ws) return;
    liveFeed.ws = null;
    liveFeed.wsOpen = false;
    schedulePumpPortalReconnect();
  });
}

// ---- Free real-time fallback: Solana logsSubscribe on the mint ----
// PumpPortal now requires a funded API key for subscribeTokenTrade (metered), so without a key it
// answers with an error and never streams trades. Public Solana RPC websockets push every confirmed
// transaction that mentions the mint within ~1s, and pump.fun embeds its TradeEvent (mint, SOL amount,
// buy/sell, trader, bonding-curve reserves) as a "Program data:" log, so we decode the trade right
// out of the notification and feed it to onLiveTrade() in the same shape PumpPortal uses.
const CHAIN_WS_URLS = ["wss://solana-rpc.publicnode.com", "wss://api.mainnet-beta.solana.com"];
const PUMP_TRADE_EVENT_DISC = [189, 219, 127, 211, 78, 230, 97, 238]; // bddb7fd34ee661ee
const B58_ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

function b58encode(bytes) {
  let n = 0n;
  for (const b of bytes) n = n * 256n + BigInt(b);
  let out = "";
  while (n > 0n) { out = B58_ALPHABET[Number(n % 58n)] + out; n /= 58n; }
  for (const b of bytes) { if (b === 0) out = "1" + out; else break; }
  return out;
}

function decodePumpTradeEvent(b64, signature) {
  let bin;
  try { bin = atob(b64); } catch (_) { return null; }
  if (bin.length < 129) return null;
  const buf = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  for (let i = 0; i < 8; i++) if (buf[i] !== PUMP_TRADE_EVENT_DISC[i]) return null;
  const dv = new DataView(buf.buffer);
  const mint = b58encode(buf.subarray(8, 40));
  const solAmount = Number(dv.getBigUint64(40, true)) / 1e9;
  const tokenAmount = Number(dv.getBigUint64(48, true)) / 1e6;
  const isBuy = buf[56] === 1;
  const user = b58encode(buf.subarray(57, 89));
  const vSol = Number(dv.getBigUint64(97, true));
  const vTok = Number(dv.getBigUint64(105, true));
  const marketCapSol = vTok > 0 ? (vSol / vTok) * 1e6 : null;
  return {
    signature, mint, traderPublicKey: user, txType: isBuy ? "buy" : "sell",
    solAmount, tokenAmount, marketCapSol, source: "chain",
  };
}

function onChainLogs(value) {
  if (!value || value.err) return;
  const logs = Array.isArray(value.logs) ? value.logs : [];
  const mint = String(TOKEN_CONFIG.ca || "").trim();
  for (const line of logs) {
    if (typeof line !== "string" || !line.startsWith("Program data: ")) continue;
    const ev = decodePumpTradeEvent(line.slice(14).trim(), value.signature ? String(value.signature) : null);
    if (!ev || ev.mint !== mint) continue;
    liveFeed.chainTrades = (liveFeed.chainTrades || 0) + 1;
    onLiveTrade(ev);
  }
}

function scheduleChainReconnect() {
  if (liveFeed.chainReconnectTimer) return;
  const wait = liveFeed.chainRetryMs || 1500;
  liveFeed.chainRetryMs = Math.min(15000, Math.round(wait * 2));
  liveFeed.chainReconnectTimer = setTimeout(() => { liveFeed.chainReconnectTimer = null; connectChainLogsWs(); }, wait);
}

function connectChainLogsWs() {
  if (!isLive() || typeof WebSocket === "undefined") return;
  if (liveFeed.chainWs && (liveFeed.chainWs.readyState === WebSocket.OPEN || liveFeed.chainWs.readyState === WebSocket.CONNECTING)) return;
  const idx = liveFeed.chainUrlIdx || 0;
  const url = CHAIN_WS_URLS[idx % CHAIN_WS_URLS.length];
  let ws;
  try { ws = new WebSocket(url); } catch (_) { liveFeed.chainUrlIdx = idx + 1; scheduleChainReconnect(); return; }
  liveFeed.chainWs = ws;
  let opened = false;
  ws.addEventListener("open", () => {
    if (liveFeed.chainWs !== ws) return;
    opened = true;
    liveFeed.chainRetryMs = 1500;
    try {
      ws.send(JSON.stringify({ jsonrpc: "2.0", id: 1, method: "logsSubscribe", params: [{ mentions: [String(TOKEN_CONFIG.ca).trim()] }, { commitment: "confirmed" }] }));
    } catch (_) {}
  });
  ws.addEventListener("message", (ev) => {
    let msg;
    try { msg = JSON.parse(typeof ev.data === "string" ? ev.data : ""); } catch (_) { return; }
    if (msg && msg.id === 1) {
      if (msg.error) { liveFeed.chainUrlIdx = idx + 1; try { ws.close(); } catch (_) {} }
      else liveFeed.chainSubId = msg.result;
      return;
    }
    if (msg && msg.method === "logsNotification") {
      try { onChainLogs(msg.params && msg.params.result && msg.params.result.value); } catch (_) {}
    }
  });
  ws.addEventListener("error", () => { try { ws.close(); } catch (_) {} });
  ws.addEventListener("close", () => {
    if (liveFeed.chainWs !== ws) return;
    liveFeed.chainWs = null;
    liveFeed.chainSubId = null;
    if (!opened) liveFeed.chainUrlIdx = idx + 1; // try the other public RPC next time
    scheduleChainReconnect();
  });
}

function startLiveFeed() {
  if (!isLive()) return;
  refreshSolPrice();
  setInterval(refreshSolPrice, 20000);
  connectPumpPortalWs();
  connectChainLogsWs();
  // fallbacks for post-graduation / websocket outages
  pollLiveMc();
  setInterval(pollLiveMc, TOKEN_CONFIG.pollIntervalMs || 2000);
  pollLiveTrades();
  setInterval(pollLiveTrades, 2500);
  // if the tab was asleep / offline, reconnect promptly when it comes back
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { connectPumpPortalWs(); connectChainLogsWs(); } });
  window.addEventListener("online", () => { connectPumpPortalWs(); connectChainLogsWs(); });
}

// ===================== DEMO AMBIENT =====================
let demoTimer = 0;
function demoAmbient(dt) {
  if (isLive() || !TOKEN_CONFIG.demoAmbient || state.simOverride || state.simOpen) return;
  demoTimer += dt;
  if (demoTimer < 5.5) return;
  demoTimer = 0;
  const r = Math.random();
  if (r < 0.7) {
    const sol = 0.1 + Math.random() * 1.4;
    // pre-launch demo hovers around ~$4K (never drifts up toward $12K)
    setTargetMc(clamp(state.targetMc * (1 + 0.015 + Math.random() * 0.03), MIN_MC, 4040));
    triggerBuy({ sol });
  } else {
    setTargetMc(clamp(state.targetMc * 0.975, MIN_MC, MAX_MC));
    triggerSell({ sol: 0.2 + Math.random() * 0.6 });
  }
}

// ===================== LOOP =====================
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  demoAmbient(dt);
  update(dt);
  render();
  requestAnimationFrame(frame);
}

// ===================== BOOT =====================
applyConfig();
buildMinimapMarks();
const params = new URLSearchParams(location.search);
if (params.get("mc")) { state.simOverride = true; setTargetMc(Number(params.get("mc")), { snap: true }); }
if (params.get("still") === "1") TOKEN_CONFIG.demoAmbient = false;
state.len = beardPxForMc(state.mc);
state.cam = followCam();
state.inspectCam = state.cam;
if (!isLive()) {
  pushFeed("buy", "7xKp…Q2", 0.42);
  pushFeed("buy", "3nPa…1c", 1.10);
  pushFeed("sell", "Bq9L…aa", 0.18);
  pushFeed("buy", "Hf2m…9d", 0.75);
}
updateHud();
syncSoundIcon();
startLiveFeed();
requestAnimationFrame(frame);

// debug/testing hook
window.__grow = {
  state, TOKEN_CONFIG,
  setMc: (mc) => { markSim(); setTargetMc(mc); },
  buy: (o) => triggerBuy(o || {}),
  sell: (o) => triggerSell(o || {}),
  dump: () => triggerSell({ sol: 8.4, dump: true }),
  freezeSnip: () => { state.shears = { t: 0.5 * 1.8, dur: 1.8, dump: false, snipped: false, sol: 0.6 }; state.shears.frozen = true; state.frozen = true; state.mood = -1; state.moodT = 99; },
  beardPxForMc, stageIndexForMc, lengthMForMc,
  onLiveTrade, liveFeed, connectPumpPortalWs, connectChainLogsWs, decodePumpTradeEvent, refreshSolPrice,
};
