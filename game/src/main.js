// Emberfin Cove — One Day at the Lantern Dock.
// An original, offline, single-canvas fishing game: aim and charge a cast, watch the
// shadows gather under the bobber, strike on the bite, then fight the fish home on a
// tension meter. Sell the bucket at the dockside shop, upgrade your tackle, and see
// what one day on the water was worth before the lanterns come on at dusk.
//
// Controls: mouse aims, hold/release casts, click or Space strikes and reels,
// A/D (or arrow keys) lean the rod, B shop, L catch log, H help, P pause, R restart.

const W = 1280, H = 720, SURFACE = 372;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');

// ---------------------------------------------------------------- seeded random
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
let rng = mulberry32(Number(params.get('seed')) || 20261213);
const rand = (lo, hi) => lo + rng() * (hi - lo);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;
const TAU = Math.PI * 2;

// ---------------------------------------------------------------- the fish
// name, rarity weight, size range (kg), base value per kg, body colours, pattern, depth band
const SPECIES = [
  { name: 'Minnow Sprite',  w: 26, kg: [0.08, 0.35], price: 14,  body: '#9fd8d2', belly: '#e8f7ee', fin: '#5fb3ad', pattern: 'plain',  depth: [0.05, 0.35], fight: 0.25, blurb: 'A silver flicker that lives for mayflies.' },
  { name: 'Copper Dace',    w: 22, kg: [0.3, 1.1],   price: 18,  body: '#d98a4b', belly: '#f6d9ae', fin: '#a85a28', pattern: 'stripes', depth: [0.1, 0.5],  fight: 0.4,  blurb: 'Warm as a kettle left in the sun.' },
  { name: 'Reed Perch',     w: 18, kg: [0.4, 1.6],   price: 22,  body: '#7fae56', belly: '#e6efc4', fin: '#c9573f', pattern: 'bars',   depth: [0.15, 0.55], fight: 0.55, blurb: 'Ambushes from the reed beds at first light.' },
  { name: 'Moonlit Bream',  w: 12, kg: [0.8, 2.8],   price: 26,  body: '#8d9fc4', belly: '#eef1fb', fin: '#5a6ea3', pattern: 'scales', depth: [0.3, 0.7],  fight: 0.6,  blurb: 'Broad and calm, like a held breath.' },
  { name: 'Ember Trout',    w: 9,  kg: [0.7, 3.2],   price: 38,  body: '#c96f4a', belly: '#f9e3c2', fin: '#8e3b2c', pattern: 'spots',  depth: [0.2, 0.6],  fight: 0.85, blurb: 'The cove’s namesake. It fights like a struck match.' },
  { name: 'Lantern Koi',    w: 6,  kg: [1.2, 4.5],   price: 52,  body: '#f2e3c6', belly: '#fff8ea', fin: '#e08a3c', pattern: 'patches', depth: [0.25, 0.65], fight: 0.8, blurb: 'Said to follow the dock lanterns home.' },
  { name: 'Velvet Catfish', w: 4,  kg: [2.0, 7.5],   price: 44,  body: '#5d5a7a', belly: '#b9b4d6', fin: '#3c3954', pattern: 'whiskers', depth: [0.55, 0.92], fight: 1.1, blurb: 'A slow river of muscle along the lake bed.' },
  { name: 'Glass Eel',      w: 2.5, kg: [0.5, 1.8],  price: 85,  body: '#bfe6dd', belly: '#ffffff', fin: '#7fc4b8', pattern: 'eel',    depth: [0.4, 0.85], fight: 0.95, blurb: 'You see the water bend before you see the fish.' },
  { name: 'Old Kingfisher', w: 0.9, kg: [3.5, 9.0],  price: 120, body: '#2e7f9e', belly: '#f4b860', fin: '#175a75', pattern: 'crown',  depth: [0.3, 0.7],  fight: 1.45, blurb: 'One old pike, scarred, patient, and nearly a rumour.' },
  { name: 'Starfall Carp',  w: 0.4, kg: [2.5, 6.5],  price: 210, body: '#3b3f6e', belly: '#cfd6ff', fin: '#23264a', pattern: 'stars',  depth: [0.35, 0.8], fight: 1.3,  blurb: 'It only rises when the first star does. Allegedly.' },
];
function pickSpecies(lureLevel, duskBoost) {
  let total = 0;
  const weights = SPECIES.map((s, i) => {
    let w = s.w * (1 + lureLevel * 0.16 * i);          // better lures tempt rarer fish
    if (duskBoost && i >= 7) w *= 2.4;                  // the strange ones rise at dusk
    total += w; return w;
  });
  let roll = rng() * total;
  for (let i = 0; i < SPECIES.length; i++) { roll -= weights[i]; if (roll <= 0) return i; }
  return 0;
}
const rarityLabel = (i) => i >= 8 ? 'LEGENDARY' : i >= 6 ? 'RARE' : i >= 4 ? 'UNCOMMON' : 'COMMON';
const rarityColor = (i) => i >= 8 ? '#ffd166' : i >= 6 ? '#c39bff' : i >= 4 ? '#7fd8c9' : '#cfe3ef';

// ---------------------------------------------------------------- tackle shop
const UPGRADES = [
  { id: 'rod',  name: 'Rod',     icon: '🎣', max: 4, costs: [35, 70, 130, 220], desc: ['Bamboo starter', 'Cedar flex', 'Graphite whisper', 'Tournament carbon', 'The Lantern Rod'], effect: 'Longer casts, faster reeling' },
  { id: 'line', name: 'Line',    icon: '🧵', max: 4, costs: [25, 55, 110, 190], desc: ['Cotton twine', 'Braided silk', 'Fluoro ghost', 'Kevlar core', 'Spider-silk legend'], effect: 'Higher safe tension before a snap' },
  { id: 'lure', name: 'Lure',    icon: '🪱', max: 4, costs: [30, 65, 120, 210], desc: ['Garden worm', 'Copper spinner', 'Firefly jig', 'Moon-moth fly', 'Starfall spoon'], effect: 'Quicker bites, rarer species' },
  { id: 'box',  name: 'Cooler',  icon: '🧊', max: 3, costs: [40, 90, 170],      desc: ['Wicker bucket', 'Tin cooler', 'Ice chest', 'Dockside cold room'], effect: 'Bucket holds more fish' },
];
const bucketCap = () => 6 + G.gear.box * 4;

// ---------------------------------------------------------------- game state
const G = {
  phase: 'title',          // title | aim | charging | flying | waiting | bite | fight | caught | dayend
  overlay: null,           // shop | log | help
  paused: false,
  t: 0,                    // animation clock (seconds)
  clock: 6 * 60 + 20,      // minutes into the day, 06:20 → 20:00
  coins: 40, earned: 0, spent: 0,
  gear: { rod: 0, line: 0, lure: 0, box: 0 },
  bucket: [],              // {sp, kg, value}
  log: [],                 // every catch, newest last
  casts: 0, bites: 0, landed: 0, snapped: 0, escaped: 0, best: null,
  aimAngle: -0.62, charge: 0,
  bobber: null,            // {x, y, vx, vy, landed}
  lure: null,              // underwater lure position while waiting
  shadows: [],             // ambient fish under the surface
  visitor: null,           // the shadow investigating the lure
  biteTimer: 0, biteWindow: 0, nibble: 0,
  fight: null,             // {sp, kg, value, x, y, dist, tension, stamina, mode, modeT, dir, leap}
  caughtCard: null, message: '', messageT: 0,
  ripples: [], particles: [], clouds: [], birds: [], stars: [],
  mouse: { x: 900, y: 300, down: false },
  keys: {}, lean: 0, shake: 0, flash: 0,
};
for (let i = 0; i < 14; i++) G.clouds.push({ x: rng() * W, y: rand(92, 210), s: rand(0.5, 1.5), v: rand(2, 7) });
for (let i = 0; i < 90; i++) G.stars.push({ x: rng() * W, y: rng() * 300, r: rand(0.6, 1.9), p: rng() * TAU });
function spawnShadow(anywhere) {
  const sp = pickSpecies(0, false);
  const s = SPECIES[sp];
  return {
    sp, x: anywhere ? rand(430, 1240) : (rng() < 0.5 ? 400 : 1270),
    y: SURFACE + 40 + lerp(s.depth[0], s.depth[1], rng()) * 280,
    dir: rng() < 0.5 ? 1 : -1, speed: rand(14, 38), size: rand(0.55, 1.15),
    wob: rng() * TAU, curious: 0,
  };
}
for (let i = 0; i < 11; i++) G.shadows.push(spawnShadow(true));

// ---------------------------------------------------------------- tiny synth
let AC = null;
function audio() {
  if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch { AC = null; } }
  if (AC && AC.state === 'suspended') AC.resume();
  return AC;
}
function tone(freq, dur, type = 'sine', gain = 0.08, slideTo = null, delay = 0) {
  const ac = audio(); if (!ac) return;
  const t0 = ac.currentTime + delay;
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(ac.destination); o.start(t0); o.stop(t0 + dur + 0.02);
}
function noiseBurst(dur, gain = 0.12, freq = 900) {
  const ac = audio(); if (!ac) return;
  const n = Math.floor(ac.sampleRate * dur);
  const buf = ac.createBuffer(1, n, ac.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const src = ac.createBufferSource(); src.buffer = buf;
  const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq;
  const g = ac.createGain(); g.gain.value = gain;
  src.connect(f).connect(g).connect(ac.destination); src.start();
}
const sfx = {
  cast: () => tone(620, 0.28, 'sine', 0.05, 180),
  splash: () => noiseBurst(0.35, 0.14, 700),
  nibble: () => tone(880, 0.07, 'triangle', 0.05),
  bite: () => { tone(1175, 0.12, 'triangle', 0.1); tone(1568, 0.16, 'triangle', 0.09, null, 0.09); },
  reel: () => tone(rand(1400, 1900), 0.03, 'square', 0.012),
  snap: () => { tone(220, 0.2, 'sawtooth', 0.09, 60); noiseBurst(0.15, 0.1, 2400); },
  coin: () => { tone(988, 0.09, 'triangle', 0.07); tone(1319, 0.14, 'triangle', 0.07, null, 0.07); },
  caught: (rare) => [523, 659, 784, rare ? 1047 : 880].forEach((f, i) => tone(f, 0.22, 'triangle', 0.08, null, i * 0.1)),
  bird: () => tone(rand(2200, 3200), 0.14, 'sine', 0.018, rand(1600, 2200)),
  ui: () => tone(740, 0.05, 'triangle', 0.04),
};

// ---------------------------------------------------------------- helpers
function say(text, secs = 3.2) { G.message = text; G.messageT = secs; statusEl.textContent = text; }
function fmtClock() {
  const h = Math.floor(G.clock / 60), m = Math.floor(G.clock % 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
const dayFrac = () => clamp((G.clock - 360) / (1200 - 360), 0, 1);   // 06:00 → 20:00
const bucketValue = () => G.bucket.reduce((a, f) => a + f.value, 0);
function ripple(x, y, big = false) { G.ripples.push({ x, y, r: big ? 8 : 4, a: 0.75, big }); }
function splash(x, y, n = 22, power = 1) {
  for (let i = 0; i < n; i++) G.particles.push({
    x, y, vx: rand(-90, 90) * power, vy: rand(-230, -60) * power,
    life: rand(0.35, 0.8), t: 0, r: rand(1.4, 3.6), kind: 'drop',
  });
  ripple(x, SURFACE + 3, true);
}
function sparkle(x, y, n = 16, color = '#ffd166') {
  for (let i = 0; i < n; i++) G.particles.push({
    x: x + rand(-40, 40), y: y + rand(-26, 26), vx: rand(-24, 24), vy: rand(-46, -8),
    life: rand(0.5, 1.1), t: 0, r: rand(1.6, 3.4), kind: 'spark', color,
  });
}
function rollFish(sp) {
  const s = SPECIES[sp];
  const kg = Math.round(lerp(s.kg[0], s.kg[1], Math.pow(rng(), 1.6)) * 100) / 100;
  const value = Math.max(1, Math.round(kg * s.price * rand(0.9, 1.15)));
  return { sp, kg, value };
}

// ---------------------------------------------------------------- input
const FISHER = { x: 318, y: 348 };            // feet on the dock
function rodTip() {
  const bend = G.phase === 'fight' && G.fight ? G.fight.tension / 100 * 0.5 : G.phase === 'charging' ? -G.charge * 0.35 : 0;
  const a = G.aimAngle + bend + G.lean * 0.12;
  const len = 168 + G.gear.rod * 14;
  return { x: FISHER.x + 14 + Math.cos(a) * len, y: FISHER.y - 74 + Math.sin(a) * len, a, len };
}
const BUTTONS = [
  { id: 'shop', label: '🛖 Shop  [B]', x: 902, w: 112 },
  { id: 'log', label: '📒 Log  [L]', x: 1022, w: 104 },
  { id: 'help', label: '❓ Help  [H]', x: 1134, w: 112 },
];
let clickZones = [];   // rebuilt every frame by the renderer (panels, shop rows…)
function toGame(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
}
canvas.addEventListener('pointermove', (e) => { const p = toGame(e); G.mouse.x = p.x; G.mouse.y = p.y; });
canvas.addEventListener('pointerdown', (e) => {
  const p = toGame(e); G.mouse.x = p.x; G.mouse.y = p.y; G.mouse.down = true; audio();
  press(p.x, p.y);
});
window.addEventListener('pointerup', () => { if (G.mouse.down) release(); G.mouse.down = false; });
window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
  if (e.repeat) return;
  G.keys[k] = true; audio();
  if (k === 'b') toggleOverlay('shop');
  else if (k === 'l') toggleOverlay('log');
  else if (k === 'h') toggleOverlay('help');
  else if (k === 'p' || k === 'escape') { if (G.overlay) G.overlay = null; else G.paused = !G.paused; }
  else if (k === 'r') restartDay();
  else if (k === 'm') { if (AC) { AC.close(); AC = null; say('Sound off — press M again for sound.'); } }
  else if (k === ' ' || k === 'enter') press(G.mouse.x, G.mouse.y, true);
});
window.addEventListener('keyup', (e) => {
  const k = e.key.toLowerCase(); G.keys[k] = false;
  if (k === ' ') release(true);
});
function toggleOverlay(name) {
  if (G.phase === 'title' || G.phase === 'dayend') return;
  G.overlay = G.overlay === name ? null : name; sfx.ui();
}
function press(x, y, keyboard = false) {
  if (G.phase === 'title') { G.phase = 'aim'; say('Aim with the mouse. Hold to charge your cast, release to throw.'); sfx.ui(); return; }
  if (G.phase === 'dayend') { restartDay(); return; }
  if (!keyboard) {
    for (const z of clickZones) {
      if (x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h) { z.fn(); return; }
    }
    for (const b of BUTTONS) {
      if (x >= b.x && x <= b.x + b.w && y >= 14 && y <= 52) { toggleOverlay(b.id); return; }
    }
  }
  if (G.overlay || G.paused) return;
  if (G.phase === 'aim') { G.phase = 'charging'; G.charge = 0; }
  else if (G.phase === 'bite') hookFish();
  else if (G.phase === 'caught') { G.caughtCard = null; G.phase = 'aim'; }
}
function release(keyboard = false) {
  if (G.phase === 'charging') throwCast();
}
function restartDay() {
  const keep = SHOT ? G : null;
  G.phase = 'aim'; G.overlay = null; G.paused = false;
  G.clock = 6 * 60 + 20; G.coins = 40; G.earned = 0; G.spent = 0;
  G.gear = { rod: 0, line: 0, lure: 0, box: 0 };
  G.bucket = []; G.log = []; G.casts = 0; G.bites = 0; G.landed = 0;
  G.snapped = 0; G.escaped = 0; G.best = null;
  G.bobber = null; G.lure = null; G.visitor = null; G.fight = null; G.caughtCard = null;
  say('A new day on Emberfin Cove. The water is glass, the lanterns are cold.');
  if (keep) { /* shot staging re-applies itself */ }
}

// ---------------------------------------------------------------- the cast
function throwCast() {
  const tip = rodTip();
  const power = 330 + G.charge * (430 + G.gear.rod * 55);
  const a = G.aimAngle;
  G.bobber = { x: tip.x, y: tip.y, vx: Math.cos(a) * power, vy: Math.sin(a) * power, landed: false };
  G.phase = 'flying'; G.casts++; G.charge = 0; sfx.cast();
}
function landBobber() {
  const b = G.bobber;
  b.landed = true; b.y = SURFACE; b.vx = 0; b.vy = 0;
  G.lure = { x: b.x, y: SURFACE + 46 + G.gear.lure * 8 };
  G.phase = 'waiting';
  splash(b.x, SURFACE, 16, 0.7); sfx.splash();
  // the nearest shadow gets curious; a better lure shortens its hesitation
  let best = null, bd = 1e9;
  for (const s of G.shadows) { const d = Math.abs(s.x - b.x); if (d < bd) { bd = d; best = s; } }
  G.visitor = best;
  if (best) {
    best.sp = pickSpecies(G.gear.lure, dayFrac() > 0.82);
    const sp = SPECIES[best.sp];
    best.y = clamp(G.lure.y + rand(-30, 60), SURFACE + 44, SURFACE + 300);
    best.size = clamp(0.55 + Math.sqrt(sp.kg[1]) * 0.22, 0.6, 1.5);
    best.curious = 1;
  }
  G.biteTimer = rand(2.6, 6.5) * (1 - G.gear.lure * 0.13) * clamp(bd / 520, 0.55, 1.5);
  G.nibble = 0;
  say(b.x > 980 ? 'A long cast into deep water…' : b.x < 560 ? 'A short cast by the reeds…' : 'The bobber settles. Watch the shadows…', 2.4);
}
function startBite() {
  G.phase = 'bite'; G.bites++;
  G.biteWindow = 0.95 + G.gear.lure * 0.06;
  if (G.bobber) { splash(G.bobber.x, SURFACE, 20, 0.9); }
  sfx.bite(); G.flash = 0.35;
  say('BITE! Click or press Space — now!', 1.2);
}
function hookFish() {
  const v = G.visitor;
  if (!v) { G.phase = 'aim'; return; }
  const rolled = rollFish(v.sp);
  const s = SPECIES[v.sp];
  const startX = G.bobber ? G.bobber.x : v.x;
  G.fight = {
    ...rolled, x: startX, y: SURFACE + 70, dist: clamp((startX - FISHER.x) / 46, 4, 22),
    tension: 34, stamina: 55 + s.fight * 45 + rolled.kg * 6, maxStamina: 55 + s.fight * 45 + rolled.kg * 6,
    mode: 'run', modeT: rand(0.8, 1.6), dir: 1, leap: 0, reelClick: 0, overT: 0,
  };
  G.phase = 'fight'; G.shake = 5;
  splash(startX, SURFACE, 30, 1.2); sfx.splash();
  say(`Hooked! Something ${rolled.kg > 3 ? 'heavy' : 'lively'} is on the line…`, 2.2);
  G.visitor = null; G.bobber = null; G.lure = null;
}
function endFight(result) {
  const f = G.fight; G.fight = null; G.phase = 'aim';
  if (result === 'landed') {
    G.landed++;
    const entry = { sp: f.sp, kg: f.kg, value: f.value, at: fmtClock() };
    G.log.push(entry);
    if (!G.best || f.value > G.best.value) G.best = entry;
    if (G.bucket.length < bucketCap()) G.bucket.push(entry);
    else { G.coins += f.value; G.earned += f.value; say(`Bucket full — sold the ${SPECIES[f.sp].name} on the spot for ${f.value} coins.`); }
    G.caughtCard = { ...entry, t: 0 };
    G.phase = 'caught';
    sparkle(FISHER.x + 90, FISHER.y - 130, f.sp >= 6 ? 34 : 16, rarityColor(f.sp));
    sfx.caught(f.sp >= 6);
  } else if (result === 'snapped') {
    G.snapped++; sfx.snap(); G.shake = 7;
    say('SNAP! The line gave way. Ease off when the meter runs red.');
  } else {
    G.escaped++;
    say('It shook the hook and melted into the green dark…');
  }
}

// ---------------------------------------------------------------- shop actions
function sellBucket() {
  if (!G.bucket.length) { say('The bucket is empty — nothing to sell yet.'); return; }
  const v = bucketValue();
  G.coins += v; G.earned += v; G.bucket = [];
  sfx.coin(); sparkle(1060, 180, 22, '#ffd166');
  say(`Sold the whole bucket for ${v} coins. The shopkeep nods, impressed.`);
}
function buyUpgrade(u) {
  const lvl = G.gear[u.id];
  if (lvl >= u.max) { say(`${u.name} is already the finest on the dock.`); return; }
  const cost = u.costs[lvl];
  if (G.coins < cost) { say(`You need ${cost} coins for that — the bucket holds ${bucketValue()} coins of fish.`); return; }
  G.coins -= cost; G.spent += cost; G.gear[u.id]++;
  sfx.coin(); sparkle(640, 300, 20, '#7fd8c9');
  say(`New ${u.name.toLowerCase()}: ${u.desc[G.gear[u.id]]}. ${u.effect}.`);
}

// ---------------------------------------------------------------- update
function update(dt) {
  G.t += dt;
  if (G.messageT > 0) G.messageT -= dt;
  if (G.flash > 0) G.flash -= dt;
  if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 16);
  for (const c of G.clouds) { c.x += c.v * dt; if (c.x > W + 220) c.x = -220; }
  if (rng() < dt * 0.05 && G.phase !== 'title') { G.birds.push({ x: -30, y: rand(70, 200), v: rand(46, 80), p: rng() * TAU }); sfx.bird(); }
  for (const b of G.birds) b.x += b.v * dt;
  G.birds = G.birds.filter((b) => b.x < W + 40);
  for (const r of G.ripples) { r.r += dt * (r.big ? 46 : 26); r.a -= dt * 0.55; }
  G.ripples = G.ripples.filter((r) => r.a > 0);
  for (const p of G.particles) {
    p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.kind === 'drop') p.vy += 620 * dt; else p.vy -= 12 * dt;
  }
  G.particles = G.particles.filter((p) => p.t < p.life);
  if (rng() < dt * 1.6) ripple(rand(440, 1250), SURFACE + rand(2, 10));
  // ambient shadows drift and turn at the edges of the cove
  for (const s of G.shadows) {
    s.wob += dt * 2.2;
    if (s === G.visitor && (G.phase === 'waiting' || G.phase === 'bite')) continue;
    s.x += s.dir * s.speed * dt;
    s.y += Math.sin(s.wob) * 5 * dt;
    if (s.x > 1252) s.dir = -1;
    if (s.x < 428) s.dir = 1;
  }
  if (G.paused || G.overlay || G.phase === 'title' || G.phase === 'dayend') return;
  // the day passes: roughly eight real minutes from dawn to lantern-light
  G.clock += dt * 1.75;
  if (G.clock >= 1200) {
    G.clock = 1200; G.phase = 'dayend';
    say('Dusk. The lanterns come on and the shop shutters rattle down.');
    return;
  }
  // aiming follows the mouse, clamped to a sensible casting arc
  if (G.phase === 'aim' || G.phase === 'charging') {
    const tip0 = { x: FISHER.x + 14, y: FISHER.y - 74 };
    const want = Math.atan2(G.mouse.y - tip0.y, Math.max(60, G.mouse.x - tip0.x));
    G.aimAngle = clamp(want, -1.25, -0.08);
  }
  const leanKeys = (G.keys['a'] || G.keys['arrowleft'] ? -1 : 0) + (G.keys['d'] || G.keys['arrowright'] ? 1 : 0);
  G.lean = lerp(G.lean, leanKeys, Math.min(1, dt * 7));

  if (G.phase === 'charging') {
    G.charge = clamp(G.charge + dt * 0.85, 0, 1);
    if (G.charge >= 1 && rng() < dt * 8) ripple(FISHER.x + 60, SURFACE + 4);
  } else if (G.phase === 'flying' && G.bobber) {
    const b = G.bobber;
    b.vy += 640 * dt; b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.y >= SURFACE && b.vy > 0) {
      if (b.x < 430) { say('Too short — that landed in the shallows by the dock.'); G.bobber = null; G.phase = 'aim'; splash(b.x, SURFACE, 10, 0.6); }
      else { b.x = Math.min(b.x, 1246); landBobber(); }
    }
  } else if (G.phase === 'waiting') {
    const v = G.visitor, lure = G.lure;
    if (v && lure) {
      const tx = lure.x + Math.sin(G.t * 1.7) * 26, ty = lure.y + 16;
      const dx = tx - v.x, dy = ty - v.y, d = Math.hypot(dx, dy) || 1;
      const sp = clamp(d * 1.6, 18, 95);
      v.x += dx / d * sp * dt; v.y += dy / d * sp * dt;
      v.dir = dx >= 0 ? 1 : -1;
      if (d < 54) {
        G.biteTimer -= dt;
        G.nibble -= dt;
        if (G.nibble <= 0 && G.biteTimer > 0.4) {   // teasing nibbles before the real bite
          G.nibble = rand(0.7, 1.6); ripple(G.bobber.x, SURFACE + 2); sfx.nibble();
          if (G.bobber) G.bobber.y = SURFACE + 3;
        }
        if (G.biteTimer <= 0) startBite();
      }
    }
    if (G.bobber && G.phase === 'waiting') G.bobber.y = lerp(G.bobber.y, SURFACE + Math.sin(G.t * 2.4) * 2.2, dt * 6);
  } else if (G.phase === 'bite') {
    G.biteWindow -= dt;
    if (G.bobber) G.bobber.y = SURFACE + 9 + Math.sin(G.t * 26) * 2;
    if (G.visitor && G.lure) { G.visitor.x = lerp(G.visitor.x, G.lure.x, dt * 9); G.visitor.y = lerp(G.visitor.y, G.lure.y + 8, dt * 9); }
    if (G.biteWindow <= 0) {
      say('Too slow — it spat the hook and was gone.');
      if (G.visitor) { G.visitor.curious = 0; G.visitor.dir = -1; }
      G.visitor = null; G.bobber = null; G.lure = null; G.phase = 'aim';
    }
  } else if (G.phase === 'fight' && G.fight) {
    updateFight(dt);
  } else if (G.phase === 'caught' && G.caughtCard) {
    G.caughtCard.t += dt;
    if (G.caughtCard.t > 6) { G.caughtCard = null; G.phase = 'aim'; }
  }
}
function updateFight(dt) {
  const f = G.fight, s = SPECIES[f.sp];
  const reeling = G.mouse.down || G.keys[' '];
  f.modeT -= dt;
  if (f.modeT <= 0) {
    const tired = 1 - f.stamina / f.maxStamina;
    f.mode = rng() < 0.62 - tired * 0.34 ? 'run' : (rng() < 0.3 ? 'leap' : 'rest');
    f.modeT = f.mode === 'run' ? rand(0.9, 2.0) : f.mode === 'leap' ? 0.75 : rand(0.9, 1.8);
    f.dir = rng() < 0.5 ? -1 : 1;
    if (f.mode === 'leap') { f.leap = 1; splash(f.x, SURFACE, 26, 1.1); sfx.splash(); }
  }
  if (f.leap > 0) f.leap = Math.max(0, f.leap - dt / 0.75);
  const runPower = f.mode === 'run' ? s.fight * (0.55 + f.stamina / f.maxStamina * 0.75) : f.mode === 'leap' ? s.fight * 0.5 : 0.08;
  // tension: reeling against a run loads the line; leaning with the fish unloads it
  const leanHelp = G.lean * f.dir > 0 ? -13 : G.lean * f.dir < 0 ? 9 : 0;
  if (reeling) {
    f.tension += (16 + runPower * 34 + leanHelp) * dt;
    f.dist -= (1.5 + G.gear.rod * 0.34) * (f.mode === 'rest' ? 1.25 : 0.72) * dt;
    f.stamina -= dt * (7 + G.gear.rod * 1.2);
    f.reelClick -= dt;
    if (f.reelClick <= 0) { f.reelClick = 0.09; sfx.reel(); }
  } else {
    f.tension -= 30 * dt;
    f.dist += runPower * 1.15 * dt;
    f.stamina -= dt * 1.6;
  }
  f.tension = clamp(f.tension, 0, 100);
  f.stamina = clamp(f.stamina, 0, f.maxStamina);
  const safe = 78 + G.gear.line * 5;
  if (f.tension > safe) { f.overT += dt; if (rng() < dt * 10) ripple(f.x, SURFACE + 2); }
  else f.overT = Math.max(0, f.overT - dt * 2);
  // the fish's screen position follows its distance from the dock
  const targetX = FISHER.x + 120 + f.dist * 44;
  f.x = lerp(f.x, clamp(targetX, 470, 1240), Math.min(1, dt * 3.2));
  f.x += f.dir * runPower * 26 * dt;
  const depthY = SURFACE + 66 + s.fight * 58 + Math.sin(G.t * 2.1) * 16;
  f.y = f.leap > 0 ? SURFACE - Math.sin(f.leap * Math.PI) * 118 : lerp(f.y, depthY, Math.min(1, dt * 3));
  if (f.leap > 0 && rng() < dt * 22) splash(f.x, SURFACE, 3, 0.5);
  if (f.overT > 0.55) return endFight('snapped');
  if (f.dist > 26) return endFight('escaped');
  if (f.dist <= 1.15) { splash(FISHER.x + 150, SURFACE, 34, 1.25); return endFight('landed'); }
}

// ---------------------------------------------------------------- drawing utils
function hexRgb(h) { return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; }
function mix(c1, c2, t) {
  const a = hexRgb(c1), b = hexRgb(c2);
  return `rgb(${a.map((v, i) => Math.round(lerp(v, b[i], t))).join(',')})`;
}
// dawn → morning → noon → afternoon → dusk palette stops across the day
const SKY = [
  { at: 0.00, top: '#3d4a7a', mid: '#c96f6a', low: '#f6c177', water: '#2e5f74', deep: '#17384a', hill: '#4a5d7e', hill2: '#33455f' },
  { at: 0.22, top: '#5aa7d6', mid: '#a8d8ea', low: '#fdf0d5', water: '#2f8fa3', deep: '#17566b', hill: '#5d8a72', hill2: '#3d6650' },
  { at: 0.52, top: '#3f8fd2', mid: '#9fd4ee', low: '#eaf7ff', water: '#27a0b5', deep: '#14657e', hill: '#63916f', hill2: '#41694e' },
  { at: 0.80, top: '#5a7fc0', mid: '#e8a87c', low: '#ffd9a0', water: '#2b7d94', deep: '#173f57', hill: '#55627f', hill2: '#39465e' },
  { at: 1.00, top: '#232946', mid: '#7a4a6e', low: '#e88ca0', water: '#1d4a63', deep: '#0f2c40', hill: '#2c3550', hill2: '#1d2438' },
];
function palette() {
  const f = dayFrac();
  let i = 0;
  while (i < SKY.length - 2 && f > SKY[i + 1].at) i++;
  const a = SKY[i], b = SKY[i + 1], t = clamp((f - a.at) / (b.at - a.at), 0, 1);
  const out = {};
  for (const k of ['top', 'mid', 'low', 'water', 'deep', 'hill', 'hill2']) out[k] = mix(a[k], b[k], t);
  return out;
}
function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function panel(x, y, w, h, fill = 'rgba(16,26,40,0.82)', stroke = 'rgba(255,225,170,0.35)') {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 5;
  rr(x, y, w, h, 16); ctx.fillStyle = fill; ctx.fill();
  ctx.shadowBlur = 0; ctx.strokeStyle = stroke; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.restore();
}
function text(str, x, y, size = 16, color = '#f4ecd8', align = 'left', font = 'Georgia, serif', weight = '') {
  ctx.font = `${weight} ${size}px ${font}`.trim();
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = color; ctx.fillText(str, x, y);
}
const sans = '"Segoe UI", system-ui, sans-serif';

// a fish, drawn facing +x, length ~120*size, with its species pattern
function drawFish(sp, x, y, size, dir, alpha = 1, wiggle = 0, silhouette = false) {
  const s = SPECIES[sp];
  const L = 118 * size, Hh = L * (s.pattern === 'eel' ? 0.16 : 0.34);
  ctx.save();
  ctx.translate(x, y); ctx.scale(dir, 1); ctx.globalAlpha = alpha;
  const wag = Math.sin(wiggle) * 0.16;
  // tail
  ctx.fillStyle = silhouette ? 'rgba(10,30,44,0.85)' : s.fin;
  ctx.beginPath();
  ctx.moveTo(-L * 0.42, 0);
  ctx.quadraticCurveTo(-L * 0.72, -Hh * (0.95 + wag), -L * 0.78, -Hh * 1.05);
  ctx.quadraticCurveTo(-L * 0.62, 0, -L * 0.78, Hh * 1.05);
  ctx.quadraticCurveTo(-L * 0.72, Hh * (0.95 - wag), -L * 0.42, 0);
  ctx.fill();
  // dorsal fin
  ctx.beginPath();
  ctx.moveTo(-L * 0.18, -Hh * 0.82);
  ctx.quadraticCurveTo(L * 0.02, -Hh * 1.5, L * 0.24, -Hh * 0.78);
  ctx.quadraticCurveTo(L * 0.02, -Hh * 0.55, -L * 0.18, -Hh * 0.82);
  ctx.fill();
  // body
  const grad = ctx.createLinearGradient(0, -Hh, 0, Hh);
  if (silhouette) { grad.addColorStop(0, 'rgba(12,36,52,0.9)'); grad.addColorStop(1, 'rgba(12,36,52,0.75)'); }
  else { grad.addColorStop(0, s.body); grad.addColorStop(0.62, s.body); grad.addColorStop(1, s.belly); }
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(-L * 0.48, 0);
  ctx.quadraticCurveTo(-L * 0.1, -Hh * 1.05, L * 0.3, -Hh * 0.72);
  ctx.quadraticCurveTo(L * 0.52, -Hh * 0.28, L * 0.52, 0);
  ctx.quadraticCurveTo(L * 0.52, Hh * 0.3, L * 0.28, Hh * 0.74);
  ctx.quadraticCurveTo(-L * 0.12, Hh * 1.02, -L * 0.48, 0);
  ctx.fill();
  ctx.save(); ctx.clip();
  if (!silhouette) {
    ctx.globalAlpha = alpha * 0.55;
    if (s.pattern === 'stripes' || s.pattern === 'bars') {
      ctx.fillStyle = s.fin;
      for (let i = 0; i < 5; i++) {
        const bx = -L * 0.3 + i * L * 0.16;
        ctx.beginPath(); ctx.ellipse(bx, 0, L * 0.035, Hh * 1.05, 0.25, 0, TAU); ctx.fill();
      }
    } else if (s.pattern === 'spots' || s.pattern === 'stars') {
      ctx.fillStyle = s.pattern === 'stars' ? '#ffe9a8' : '#7a2e22';
      const spots = [[-0.3, -0.3], [-0.12, 0.18], [0.02, -0.42], [0.14, 0.05], [0.28, -0.25], [-0.2, 0.45], [0.36, 0.22], [-0.38, 0.1]];
      for (const [px, py] of spots) { ctx.beginPath(); ctx.arc(px * L, py * Hh, L * 0.028, 0, TAU); ctx.fill(); }
    } else if (s.pattern === 'patches') {
      ctx.fillStyle = s.fin;
      for (const [px, py, pr] of [[-0.22, -0.35, 0.16], [0.08, 0.3, 0.2], [0.32, -0.3, 0.13]]) {
        ctx.beginPath(); ctx.ellipse(px * L, py * Hh, pr * L, pr * Hh * 1.5, 0.4, 0, TAU); ctx.fill();
      }
    } else if (s.pattern === 'scales') {
      ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1.6;
      for (let rI = -2; rI <= 2; rI++) for (let cI = 0; cI < 6; cI++) {
        ctx.beginPath(); ctx.arc(-L * 0.32 + cI * L * 0.13, rI * Hh * 0.36, L * 0.07, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
      }
    } else if (s.pattern === 'crown') {
      ctx.fillStyle = '#f4b860';
      ctx.beginPath();
      ctx.moveTo(L * 0.12, -Hh * 0.95); ctx.lineTo(L * 0.2, -Hh * 1.35); ctx.lineTo(L * 0.3, -Hh * 0.95);
      ctx.lineTo(L * 0.4, -Hh * 1.3); ctx.lineTo(L * 0.46, -Hh * 0.8); ctx.closePath(); ctx.fill();
    }
    ctx.globalAlpha = alpha;
    // gill curve + pectoral fin
    ctx.strokeStyle = 'rgba(0,0,0,0.22)'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(L * 0.3, 0, Hh * 0.78, -1.15, 1.15); ctx.stroke();
    ctx.fillStyle = s.fin; ctx.globalAlpha = alpha * 0.85;
    ctx.beginPath();
    ctx.moveTo(L * 0.16, Hh * 0.34);
    ctx.quadraticCurveTo(L * 0.02, Hh * 1.05, -L * 0.14, Hh * 0.95);
    ctx.quadraticCurveTo(L * 0.02, Hh * 0.5, L * 0.16, Hh * 0.34);
    ctx.fill();
    ctx.globalAlpha = alpha;
    if (s.pattern === 'whiskers') {
      ctx.strokeStyle = s.belly; ctx.lineWidth = 2.2;
      for (const dy of [-0.16, 0.16]) {
        ctx.beginPath(); ctx.moveTo(L * 0.5, dy * Hh);
        ctx.quadraticCurveTo(L * 0.72, dy * Hh * 2.4, L * 0.86, dy * Hh * 1.6); ctx.stroke();
      }
    }
  }
  ctx.restore();
  if (!silhouette) {
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(L * 0.38, -Hh * 0.22, L * 0.045, 0, TAU); ctx.fill();
    ctx.fillStyle = '#14202e'; ctx.beginPath(); ctx.arc(L * 0.395, -Hh * 0.22, L * 0.026, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(L * 0.5, Hh * 0.08, L * 0.045, 0.4, 2.2); ctx.stroke();
  }
  ctx.restore();
}

// ---------------------------------------------------------------- the scene
function drawScene() {
  const pal = palette(), f = dayFrac();
  ctx.save();
  if (G.shake > 0) ctx.translate(rand(-G.shake, G.shake) * 0.5, rand(-G.shake, G.shake) * 0.5);
  // sky
  const sky = ctx.createLinearGradient(0, 0, 0, SURFACE);
  sky.addColorStop(0, pal.top); sky.addColorStop(0.62, pal.mid); sky.addColorStop(1, pal.low);
  ctx.fillStyle = sky; ctx.fillRect(-10, -10, W + 20, SURFACE + 10);
  // stars fade in at dusk
  if (f > 0.78) {
    for (const st of G.stars) {
      ctx.globalAlpha = (f - 0.78) / 0.22 * (0.45 + 0.55 * Math.abs(Math.sin(G.t * 1.4 + st.p)));
      ctx.fillStyle = '#fff6d8'; ctx.beginPath(); ctx.arc(st.x, st.y, st.r, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  // sun travels the arc; a pale moon takes the late shift
  const sunX = lerp(150, 1130, f), sunY = SURFACE - 46 - Math.sin(f * Math.PI) * 238;
  const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 150);
  glow.addColorStop(0, f > 0.9 ? 'rgba(230,235,255,0.5)' : 'rgba(255,214,140,0.75)');
  glow.addColorStop(1, 'rgba(255,214,140,0)');
  ctx.fillStyle = glow; ctx.fillRect(sunX - 160, sunY - 160, 320, 320);
  ctx.fillStyle = f > 0.9 ? '#eef1ff' : '#ffe3a3';
  ctx.beginPath(); ctx.arc(sunX, sunY, f > 0.9 ? 24 : 34, 0, TAU); ctx.fill();
  if (f > 0.9) { ctx.fillStyle = pal.top; ctx.beginPath(); ctx.arc(sunX + 12, sunY - 6, 20, 0, TAU); ctx.fill(); }
  // clouds
  ctx.fillStyle = f > 0.85 ? 'rgba(60,58,96,0.75)' : 'rgba(255,252,246,0.88)';
  for (const c of G.clouds) {
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, 58 * c.s, 17 * c.s, 0, 0, TAU);
    ctx.ellipse(c.x - 36 * c.s, c.y + 6 * c.s, 38 * c.s, 13 * c.s, 0, 0, TAU);
    ctx.ellipse(c.x + 40 * c.s, c.y + 5 * c.s, 42 * c.s, 14 * c.s, 0, 0, TAU);
    ctx.fill();
  }
  // birds
  ctx.strokeStyle = 'rgba(30,42,60,0.75)'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
  for (const b of G.birds) {
    const flap = Math.sin(G.t * 9 + b.p) * 5;
    ctx.beginPath();
    ctx.moveTo(b.x - 11, b.y + flap); ctx.quadraticCurveTo(b.x - 3, b.y - 4, b.x, b.y);
    ctx.quadraticCurveTo(b.x + 3, b.y - 4, b.x + 11, b.y + flap); ctx.stroke();
  }
  // layered hills + pine forest
  hillLayer(pal.hill, 268, 46, 0.9);
  pineRow(pal.hill, 318, 0.8, 37);
  hillLayer(pal.hill2, 322, 34, 2.3);
  pineRow(pal.hill2, 356, 1.15, 53);
  // mist band over the far shore
  const mist = ctx.createLinearGradient(0, SURFACE - 34, 0, SURFACE + 6);
  mist.addColorStop(0, 'rgba(255,250,238,0)'); mist.addColorStop(1, 'rgba(255,250,238,0.34)');
  ctx.fillStyle = mist; ctx.fillRect(0, SURFACE - 34, W, 40);
  drawWater(pal, f);
  drawDockAndHut(f);
  drawFisher();
  drawLineAndBobber();
  // ripples, particles
  for (const r of G.ripples) {
    ctx.strokeStyle = `rgba(235,250,255,${clamp(r.a, 0, 1) * 0.8})`; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(r.x, r.y, r.r * 1.9, r.r * 0.42, 0, 0, TAU); ctx.stroke();
  }
  for (const p of G.particles) {
    const a = 1 - p.t / p.life;
    ctx.globalAlpha = a;
    ctx.fillStyle = p.kind === 'spark' ? p.color : '#eaf7ff';
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();
  if (G.flash > 0) { ctx.fillStyle = `rgba(255,240,190,${G.flash * 0.35})`; ctx.fillRect(0, 0, W, H); }
}
function hillLayer(color, baseY, amp, seedOff) {
  ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(0, SURFACE);
  for (let x = 0; x <= W; x += 32) {
    const y = baseY - Math.abs(Math.sin(x * 0.0038 + seedOff)) * amp - Math.sin(x * 0.011 + seedOff * 2) * 12;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(W, SURFACE); ctx.closePath(); ctx.fill();
}
function pineRow(color, baseY, scale, step) {
  ctx.fillStyle = color;
  for (let x = 6; x < W; x += step) {
    const hgt = (30 + ((x * 7919) % 23)) * scale, wdt = 13 * scale;
    const y = baseY - Math.abs(Math.sin(x * 0.0038 + 2.3)) * 20;
    ctx.beginPath();
    ctx.moveTo(x, y - hgt); ctx.lineTo(x - wdt, y); ctx.lineTo(x + wdt, y); ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x, y - hgt * 1.22); ctx.lineTo(x - wdt * 0.66, y - hgt * 0.42); ctx.lineTo(x + wdt * 0.66, y - hgt * 0.42);
    ctx.closePath(); ctx.fill();
  }
}
function drawWater(pal, f) {
  const water = ctx.createLinearGradient(0, SURFACE, 0, H);
  water.addColorStop(0, pal.water); water.addColorStop(0.35, pal.water); water.addColorStop(1, pal.deep);
  ctx.fillStyle = water; ctx.fillRect(0, SURFACE, W, H - SURFACE);
  // sun glitter path
  const sunX = lerp(150, 1130, f);
  ctx.save(); ctx.globalAlpha = 0.16 + 0.1 * Math.sin(G.t * 2);
  const gl = ctx.createLinearGradient(sunX - 90, 0, sunX + 90, 0);
  gl.addColorStop(0, 'rgba(255,220,150,0)'); gl.addColorStop(0.5, 'rgba(255,220,150,0.9)'); gl.addColorStop(1, 'rgba(255,220,150,0)');
  ctx.fillStyle = gl; ctx.fillRect(sunX - 90, SURFACE, 180, 120); ctx.restore();
  // light rays slanting into the deep
  ctx.save(); ctx.globalAlpha = 0.07 + (1 - f) * 0.05; ctx.fillStyle = '#fff3cf';
  for (let i = 0; i < 6; i++) {
    const rx = 520 + i * 128 + Math.sin(G.t * 0.4 + i) * 14;
    ctx.beginPath();
    ctx.moveTo(rx, SURFACE); ctx.lineTo(rx + 44, SURFACE); ctx.lineTo(rx + 150, H); ctx.lineTo(rx + 40, H);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  // surface wavelets
  ctx.strokeStyle = 'rgba(240,252,255,0.55)'; ctx.lineWidth = 2;
  for (let i = 0; i < 26; i++) {
    const wx = ((i * 173 + G.t * 22) % (W + 80)) - 40;
    const wy = SURFACE + 4 + (i % 4) * 7;
    ctx.beginPath(); ctx.arc(wx, wy, 13, Math.PI * 1.08, Math.PI * 1.72); ctx.stroke();
  }
  // lake bed: sand, rocks, weed
  ctx.fillStyle = mix('#8a7a55', '#3d4a55', f * 0.7);
  ctx.beginPath(); ctx.moveTo(0, H);
  for (let x = 0; x <= W; x += 40) ctx.lineTo(x, H - 26 - Math.sin(x * 0.008 + 1) * 13);
  ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  for (let i = 0; i < 12; i++) {
    const rx = 450 + i * 68 + ((i * 37) % 29), ry = H - 30 - ((i * 53) % 16);
    ctx.fillStyle = 'rgba(70,86,96,0.9)';
    ctx.beginPath(); ctx.ellipse(rx, ry, 20 + (i % 3) * 7, 11, 0, Math.PI, TAU); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(64,140,110,0.8)'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  for (let i = 0; i < 22; i++) {
    const wx = 438 + i * 38 + ((i * 29) % 17), wh = 44 + ((i * 41) % 52);
    const sway = Math.sin(G.t * 1.3 + i * 1.7) * 9;
    ctx.beginPath(); ctx.moveTo(wx, H - 24);
    ctx.quadraticCurveTo(wx + sway * 0.4, H - 24 - wh * 0.6, wx + sway, H - 24 - wh); ctx.stroke();
  }
  // ambient shadows (silhouettes until one takes the bait)
  for (const s of G.shadows) {
    if (G.fight && s === G.visitor) continue;
    const isVisitor = s === G.visitor && (G.phase === 'waiting' || G.phase === 'bite');
    drawFish(s.sp, s.x, s.y, s.size * 0.66, s.dir, isVisitor ? 0.92 : 0.42, G.t * 6 + s.wob, !isVisitor);
  }
  // lily pads + one brave flower
  for (const [lx, ly, lr] of [[1186, SURFACE + 8, 30], [1128, SURFACE + 16, 21], [470, SURFACE + 12, 24]]) {
    ctx.fillStyle = '#3f7d52';
    ctx.beginPath(); ctx.ellipse(lx, ly + Math.sin(G.t * 1.8 + lx) * 1.6, lr, lr * 0.3, 0, 0.35, TAU - 0.35); ctx.lineTo(lx, ly); ctx.fill();
  }
  ctx.fillStyle = '#f6a8c1';
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * TAU + G.t * 0.05;
    ctx.beginPath(); ctx.ellipse(1186 + Math.cos(a) * 7, SURFACE + 2 + Math.sin(a) * 3, 7, 4, a, 0, TAU); ctx.fill();
  }
  ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(1186, SURFACE + 2, 4, 0, TAU); ctx.fill();
}

function lantern(x, y, lit) {
  if (lit > 0.03) {
    const g = ctx.createRadialGradient(x, y, 2, x, y, 66);
    g.addColorStop(0, `rgba(255,196,96,${0.55 * lit})`); g.addColorStop(1, 'rgba(255,196,96,0)');
    ctx.fillStyle = g; ctx.fillRect(x - 70, y - 70, 140, 140);
  }
  ctx.fillStyle = '#2c2620'; rr(x - 8, y - 13, 16, 26, 4); ctx.fill();
  ctx.fillStyle = lit > 0.03 ? '#ffca7a' : '#8fa3b0';
  rr(x - 5, y - 9, 10, 18, 3); ctx.fill();
  ctx.fillStyle = '#2c2620'; ctx.fillRect(x - 10, y - 16, 20, 4);
}
function drawDockAndHut(f) {
  const lit = clamp((f - 0.68) / 0.24, 0, 1);
  // shore + shop hut on the left bank
  ctx.fillStyle = mix('#5d7a52', '#2e3a44', f * 0.75);
  ctx.beginPath(); ctx.moveTo(0, SURFACE + 6); ctx.lineTo(0, 300); ctx.quadraticCurveTo(150, 282, 300, 330);
  ctx.lineTo(430, SURFACE + 6); ctx.closePath(); ctx.fill();
  // hut
  ctx.fillStyle = '#7a5a3e'; ctx.fillRect(52, 238, 150, 104);
  ctx.fillStyle = 'rgba(0,0,0,0.14)';
  for (let i = 0; i < 5; i++) ctx.fillRect(52, 256 + i * 18, 150, 3);
  ctx.fillStyle = '#54402e';
  ctx.beginPath(); ctx.moveTo(36, 242); ctx.lineTo(127, 190); ctx.lineTo(218, 242); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#6b4e33';
  ctx.beginPath(); ctx.moveTo(36, 242); ctx.lineTo(127, 190); ctx.lineTo(218, 242); ctx.lineTo(202, 242);
  ctx.lineTo(127, 202); ctx.lineTo(52, 242); ctx.closePath(); ctx.fill();
  // warm window + door + sign
  ctx.fillStyle = lit > 0.2 ? '#ffd98f' : '#bcd9e8'; rr(72, 262, 40, 36, 4); ctx.fill();
  ctx.strokeStyle = '#4a3826'; ctx.lineWidth = 3; rr(72, 262, 40, 36, 4); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(92, 262); ctx.lineTo(92, 298); ctx.moveTo(72, 280); ctx.lineTo(112, 280); ctx.stroke();
  ctx.fillStyle = '#4f3a28'; rr(140, 268, 42, 74, 5); ctx.fill();
  ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(174, 306, 3.4, 0, TAU); ctx.fill();
  ctx.fillStyle = '#3d2f22'; rr(58, 222, 138, 24, 6); ctx.fill();
  text('⚓ DOCKSIDE SHOP', 127, 235, 14.5, '#ffe1aa', 'center', sans, 'bold');
  lantern(212, 262, lit);
  // crates + barrels of the day's trade
  ctx.fillStyle = '#8a6a44'; ctx.fillRect(214, 318, 34, 26); ctx.fillRect(222, 294, 28, 24);
  ctx.strokeStyle = 'rgba(60,42,26,0.7)'; ctx.lineWidth = 2;
  ctx.strokeRect(214, 318, 34, 26); ctx.strokeRect(222, 294, 28, 24);
  ctx.fillStyle = '#6e5136';
  ctx.beginPath(); ctx.ellipse(262, 330, 15, 17, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#46331f'; ctx.beginPath(); ctx.ellipse(262, 322, 15, 5, 0, 0, Math.PI); ctx.stroke();
  // the dock: planks out over the water
  ctx.fillStyle = '#8a6a48';
  ctx.beginPath(); ctx.moveTo(196, 352); ctx.lineTo(452, 352); ctx.lineTo(468, 372); ctx.lineTo(210, 372); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(66,46,28,0.65)'; ctx.lineWidth = 2;
  for (let i = 0; i < 9; i++) {
    const px = 222 + i * 28;
    ctx.beginPath(); ctx.moveTo(px, 352); ctx.lineTo(px + 7, 372); ctx.stroke();
  }
  ctx.fillStyle = '#6b4e33';
  for (const px of [250, 350, 442]) ctx.fillRect(px, 368, 13, 96);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  for (const px of [250, 350, 442]) ctx.fillRect(px, 368, 4, 96);
  // lantern posts along the dock
  for (const px of [238, 448]) {
    ctx.fillStyle = '#4a3826'; ctx.fillRect(px - 3, 288, 6, 66);
    lantern(px, 282, lit);
  }
  // the bucket, fuller as the day goes on
  const bx = 392, by = 352;
  ctx.fillStyle = '#5b7d94';
  ctx.beginPath(); ctx.moveTo(bx - 21, by - 30); ctx.lineTo(bx + 21, by - 30); ctx.lineTo(bx + 16, by); ctx.lineTo(bx - 16, by); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#7fa3ba'; ctx.fillRect(bx - 22, by - 34, 44, 6);
  if (G.bucket.length) {
    const top = G.bucket[G.bucket.length - 1];
    drawFish(top.sp, bx, by - 38, 0.34, 1, 1, G.t * 9);
    text(`${G.bucket.length}`, bx + 26, by - 34, 15, '#ffe1aa', 'left', sans, 'bold');
  }
  // reeds at the dock edge
  ctx.strokeStyle = 'rgba(70,128,84,0.95)'; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    const rx = 452 + i * 7, rh = 40 + ((i * 31) % 30);
    ctx.beginPath(); ctx.moveTo(rx, SURFACE + 14);
    ctx.quadraticCurveTo(rx + Math.sin(G.t * 1.5 + i) * 4, SURFACE - rh * 0.5, rx + Math.sin(G.t * 1.5 + i) * 8, SURFACE - rh);
    ctx.stroke();
    if (i % 3 === 0) { ctx.fillStyle = '#7a5230'; rr(rx + Math.sin(G.t * 1.5 + i) * 8 - 3, SURFACE - rh - 12, 6, 15, 3); ctx.fill(); }
  }
}
function drawFisher() {
  const { x, y } = FISHER;
  const bob = Math.sin(G.t * 1.8) * 1.4;
  const lean = G.lean * 7 + (G.phase === 'fight' ? -4 : 0);
  ctx.save(); ctx.translate(x + lean, y + bob);
  // reflection smudge
  ctx.fillStyle = 'rgba(20,40,56,0.25)';
  ctx.beginPath(); ctx.ellipse(6, 26, 34, 7, 0, 0, TAU); ctx.fill();
  // legs + boots
  ctx.strokeStyle = '#3d4a5e'; ctx.lineWidth = 11; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-4, -44); ctx.lineTo(-9, -4); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(8, -44); ctx.lineTo(17, -4); ctx.stroke();
  ctx.fillStyle = '#2c2620';
  rr(-19, -7, 20, 8, 3); ctx.fill(); rr(9, -7, 21, 8, 3); ctx.fill();
  // coat (mustard oilskin) with a teal scarf
  const coat = ctx.createLinearGradient(0, -108, 0, -38);
  coat.addColorStop(0, '#e0a83c'); coat.addColorStop(1, '#c07f24');
  ctx.fillStyle = coat;
  ctx.beginPath();
  ctx.moveTo(-17, -102); ctx.quadraticCurveTo(2, -112, 19, -100);
  ctx.quadraticCurveTo(25, -66, 21, -40); ctx.lineTo(-19, -40);
  ctx.quadraticCurveTo(-23, -70, -17, -102); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.16)'; ctx.fillRect(-20, -58, 42, 6);
  ctx.fillStyle = '#2e7f86';
  ctx.beginPath(); ctx.moveTo(-13, -104); ctx.quadraticCurveTo(4, -96, 17, -103);
  ctx.quadraticCurveTo(20, -92, 8, -88); ctx.quadraticCurveTo(-8, -90, -13, -104); ctx.fill();
  ctx.beginPath(); ctx.moveTo(12, -92); ctx.lineTo(24 + Math.sin(G.t * 3) * 3, -66); ctx.lineTo(13, -64); ctx.closePath(); ctx.fill();
  // head, beard, wide-brim hat
  ctx.fillStyle = '#e8b48c'; ctx.beginPath(); ctx.arc(3, -118, 14.5, 0, TAU); ctx.fill();
  ctx.fillStyle = '#6e5136';
  ctx.beginPath(); ctx.arc(7, -108, 10, 0.15, Math.PI * 0.95); ctx.fill();
  ctx.fillStyle = '#2e7f86';
  ctx.beginPath(); ctx.ellipse(3, -129, 27, 6.5, -0.06, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-13, -129); ctx.quadraticCurveTo(0, -150, 17, -131); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e0a83c'; ctx.fillRect(-13, -133, 31, 5);
  ctx.fillStyle = '#26303c'; ctx.beginPath(); ctx.arc(11, -119, 2.1, 0, TAU); ctx.fill();
  // arms reaching to the rod grip
  const tip = rodTip();
  const grip = { x: tip.x - (x + lean), y: tip.y - (y + bob) };
  const hand = { x: grip.x * 0.24 + 12, y: grip.y * 0.24 - 62 };
  ctx.strokeStyle = '#c07f24'; ctx.lineWidth = 10;
  ctx.beginPath(); ctx.moveTo(10, -94); ctx.quadraticCurveTo(30, -78, hand.x, hand.y); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(4, -88); ctx.quadraticCurveTo(24, -66, hand.x - 12, hand.y + 9); ctx.stroke();
  ctx.fillStyle = '#e8b48c';
  ctx.beginPath(); ctx.arc(hand.x, hand.y, 6, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(hand.x - 12, hand.y + 9, 5.6, 0, TAU); ctx.fill();
  ctx.restore();
  // the rod itself, bending under load
  const tip2 = rodTip();
  const butt = { x: x + 2 + lean, y: y - 52 + bob };
  const tension = G.phase === 'fight' && G.fight ? G.fight.tension / 100 : 0;
  const mid = {
    x: lerp(butt.x, tip2.x, 0.55),
    y: lerp(butt.y, tip2.y, 0.55) + tension * 42 - (G.phase === 'charging' ? G.charge * 16 : 0),
  };
  ctx.strokeStyle = G.gear.rod >= 3 ? '#3a3f4a' : '#7a5230';
  ctx.lineWidth = 4.6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(butt.x, butt.y); ctx.quadraticCurveTo(mid.x, mid.y, tip2.x, tip2.y); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(butt.x, butt.y - 2); ctx.quadraticCurveTo(mid.x, mid.y - 2, tip2.x, tip2.y); ctx.stroke();
  // reel
  ctx.fillStyle = '#9fb4c4'; ctx.beginPath(); ctx.arc(butt.x + 16, butt.y + 8, 8, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#5b7d94'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(butt.x + 16, butt.y + 8, 5, G.t * (G.phase === 'fight' && G.mouse.down ? 9 : 0), G.t * 9 + 4); ctx.stroke();
}
function lineTo(tx, ty, sag, color = 'rgba(250,252,255,0.85)') {
  const tip = rodTip();
  ctx.strokeStyle = color; ctx.lineWidth = 1.7;
  ctx.beginPath(); ctx.moveTo(tip.x, tip.y);
  ctx.quadraticCurveTo((tip.x + tx) / 2, Math.max(tip.y, ty) + sag, tx, ty);
  ctx.stroke();
  return tip;
}
function drawLineAndBobber() {
  if (G.phase === 'aim' || G.phase === 'charging') {
    // dotted cast preview arc
    const tip = rodTip();
    const power = 330 + (G.phase === 'charging' ? G.charge : 0.45) * (430 + G.gear.rod * 55);
    let px = tip.x, py = tip.y, vx = Math.cos(G.aimAngle) * power, vy = Math.sin(G.aimAngle) * power;
    ctx.fillStyle = 'rgba(255,246,220,0.75)';
    for (let i = 0; i < 46; i++) {
      vy += 640 * 0.045; px += vx * 0.045; py += vy * 0.045;
      if (py > SURFACE) break;
      if (i % 2 === 0) { ctx.beginPath(); ctx.arc(px, py, 2.6, 0, TAU); ctx.fill(); }
    }
    if (py <= SURFACE + 30) {
      ctx.strokeStyle = 'rgba(255,209,102,0.9)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(clamp(px, 440, 1246), SURFACE + 4, 26, 6, 0, 0, TAU); ctx.stroke();
    }
    // dangling lure at the rod tip
    const sway = Math.sin(G.t * 2.6) * 7;
    lineTo(tip.x + 6 + sway, tip.y + 44, 4);
    drawLure(tip.x + 6 + sway, tip.y + 48);
  } else if (G.phase === 'flying' && G.bobber) {
    lineTo(G.bobber.x, G.bobber.y, 26);
    drawBobber(G.bobber.x, G.bobber.y);
  } else if ((G.phase === 'waiting' || G.phase === 'bite') && G.bobber) {
    lineTo(G.bobber.x, G.bobber.y, 34);
    drawBobber(G.bobber.x, G.bobber.y);
    if (G.lure) {
      ctx.strokeStyle = 'rgba(250,252,255,0.4)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(G.bobber.x, G.bobber.y); ctx.lineTo(G.lure.x, G.lure.y); ctx.stroke();
      drawLure(G.lure.x, G.lure.y + Math.sin(G.t * 2.2) * 3);
    }
    if (G.phase === 'bite') {
      const bx = G.bobber.x, by = G.bobber.y - 58 + Math.sin(G.t * 14) * 4;
      ctx.fillStyle = '#ff5964';
      ctx.beginPath(); ctx.arc(bx, by, 21, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.moveTo(bx - 7, by + 16); ctx.lineTo(bx + 7, by + 16); ctx.lineTo(bx, by + 32); ctx.closePath(); ctx.fill();
      text('!', bx, by + 1, 30, '#fff', 'center', sans, 'bold');
    }
  } else if (G.phase === 'fight' && G.fight) {
    const f = G.fight;
    const mouth = { x: f.x + f.dir * 52 * fishScale(f), y: f.y - 4 };
    lineTo(mouth.x, mouth.y, clamp(f.tension * 0.24, 4, 30), f.tension > 78 + G.gear.line * 5 ? 'rgba(255,120,110,0.95)' : 'rgba(250,252,255,0.9)');
    const leapTilt = f.leap > 0 ? (0.5 - f.leap) * f.dir * 1.1 : Math.sin(G.t * 3) * 0.08;
    ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(leapTilt); ctx.translate(-f.x, -f.y);
    drawFish(f.sp, f.x, f.y, fishScale(f), f.dir, 1, G.t * (f.mode === 'run' ? 15 : 8));
    ctx.restore();
    if (f.y > SURFACE + 6) {   // surface boil above a deep fish
      ctx.strokeStyle = 'rgba(240,252,255,0.5)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(f.x, SURFACE + 4, 44 + Math.sin(G.t * 7) * 8, 8, 0, 0, TAU); ctx.stroke();
    }
  }
}
const fishScale = (f) => clamp(0.62 + Math.sqrt(f.kg) * 0.34, 0.7, 1.75);
function drawBobber(x, y) {
  ctx.fillStyle = '#f4f1e6'; ctx.beginPath(); ctx.arc(x, y, 8.5, 0, TAU); ctx.fill();
  ctx.fillStyle = '#e2483d'; ctx.beginPath(); ctx.arc(x, y, 8.5, Math.PI, TAU); ctx.fill();
  ctx.fillStyle = '#2c2620'; ctx.fillRect(x - 1.4, y - 17, 2.8, 10);
  ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(x, y - 18, 3.4, 0, TAU); ctx.fill();
}
function drawLure(x, y) {
  const colors = ['#c96f4a', '#e0a83c', '#ffe9a8', '#c39bff', '#ffd166'];
  ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(G.t * 3) * 0.4);
  ctx.fillStyle = colors[G.gear.lure];
  ctx.beginPath(); ctx.ellipse(0, 0, 11, 4.6, 0.5, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#dfe9f2'; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.arc(9, 6, 5, -0.4, 2.4); ctx.stroke();
  ctx.restore();
  if (G.gear.lure >= 2) sparkleTrail(x, y);
}
let trailT = 0;
function sparkleTrail(x, y) {
  if (G.t - trailT > 0.22) { trailT = G.t; G.particles.push({ x, y, vx: rand(-8, 8), vy: rand(-14, 2), life: 0.6, t: 0, r: 1.8, kind: 'spark', color: '#ffe9a8' }); }
}

// ---------------------------------------------------------------- HUD + panels
function meter(x, y, w, h, frac, color, label, dangerAt = -1) {
  rr(x, y, w, h, h / 2); ctx.fillStyle = 'rgba(10,20,32,0.72)'; ctx.fill();
  if (dangerAt >= 0) {
    ctx.fillStyle = 'rgba(255,89,100,0.4)';
    rr(x + w * dangerAt, y + 1.5, w * (1 - dangerAt) - 1.5, h - 3, (h - 3) / 2); ctx.fill();
  }
  const fw = Math.max(h, w * clamp(frac, 0, 1));
  const grad = ctx.createLinearGradient(x, 0, x + w, 0);
  grad.addColorStop(0, color); grad.addColorStop(1, dangerAt >= 0 && frac > dangerAt ? '#ff5964' : color);
  rr(x, y, fw, h, h / 2); ctx.fillStyle = grad; ctx.fill();
  ctx.strokeStyle = 'rgba(255,240,210,0.4)'; ctx.lineWidth = 1.2; rr(x, y, w, h, h / 2); ctx.stroke();
  if (label) text(label, x + w / 2, y + h / 2 + 0.5, 13.5, '#fff8ea', 'center', sans, 'bold');
}
function drawHUD() {
  clickZones = [];
  // top bar
  const bar = ctx.createLinearGradient(0, 0, 0, 66);
  bar.addColorStop(0, 'rgba(13,24,40,0.97)'); bar.addColorStop(1, 'rgba(13,24,40,0.92)');
  ctx.fillStyle = bar; ctx.fillRect(0, 0, W, 66);
  ctx.fillStyle = 'rgba(255,209,102,0.5)'; ctx.fillRect(0, 66, W, 2);
  text('🏮 EMBERFIN COVE', 20, 25, 21, '#ffe1aa', 'left', 'Georgia, serif', 'bold');
  text('one day at the lantern dock', 22, 49, 13, '#b9cddd', 'left', 'Georgia, serif');
  // clock + day arc
  text(`🕰 ${fmtClock()}`, 330, 25, 20, '#fff3d6', 'left', sans, 'bold');
  meter(330, 40, 190, 11, dayFrac(), '#ffb35c', '');
  text(dayFrac() > 0.82 ? 'dusk!' : dayFrac() > 0.6 ? 'afternoon' : dayFrac() > 0.25 ? 'midday' : 'morning', 532, 46, 13, '#cfe0ee', 'left', sans);
  // coins, bucket, catches
  text(`🪙 ${G.coins}`, 640, 25, 20, '#ffd166', 'left', sans, 'bold');
  text(`🧺 ${G.bucket.length}/${bucketCap()} · ${bucketValue()}c`, 640, 48, 14.5, '#d7e7f2', 'left', sans);
  text(`🐟 caught ${G.landed}`, 782, 25, 17, '#eaf4fb', 'left', sans, 'bold');
  text(`day's worth ${G.earned + bucketValue()}c`, 782, 48, 14.5, '#a8e6cf', 'left', sans);
  for (const b of BUTTONS) {
    const active = G.overlay === b.id;
    rr(b.x, 14, b.w, 38, 10);
    ctx.fillStyle = active ? 'rgba(255,179,92,0.92)' : 'rgba(38,58,82,0.9)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,225,170,0.45)'; ctx.lineWidth = 1.3; ctx.stroke();
    text(b.label, b.x + b.w / 2, 34, 15.5, active ? '#2c1e0e' : '#f0e6cf', 'center', sans, 'bold');
  }
  // contextual prompt + message toast
  const prompt = promptText();
  if (prompt) {
    panel(W / 2 - 330, H - 52, 660, 40, 'rgba(13,24,40,0.78)');
    text(prompt, W / 2, H - 31, 16.5, '#fff3d6', 'center', sans, 'bold');
  }
  if (G.messageT > 0 && G.message) {
    ctx.globalAlpha = clamp(G.messageT, 0, 1);
    panel(W / 2 - 360, 80, 720, 42, 'rgba(24,38,58,0.88)', 'rgba(255,209,102,0.55)');
    text(G.message, W / 2, 102, 17, '#ffeec4', 'center', 'Georgia, serif');
    ctx.globalAlpha = 1;
  }
  if (G.phase === 'charging') {
    panel(470, 596, 340, 54, 'rgba(13,24,40,0.8)');
    text('CAST POWER', 640, 611, 13, '#b9cddd', 'center', sans, 'bold');
    meter(492, 622, 296, 16, G.charge, G.charge > 0.85 ? '#ff9e5c' : '#7fd8c9', `${Math.round(G.charge * 100)}%`);
  }
  if (G.phase === 'fight' && G.fight) drawFightHUD();
  if (G.paused) {
    ctx.fillStyle = 'rgba(8,14,24,0.55)'; ctx.fillRect(0, 0, W, H);
    panel(440, 280, 400, 150);
    text('⏸ Paused', 640, 322, 34, '#ffe1aa', 'center', 'Georgia, serif', 'bold');
    text('The cove holds its breath. Press P to resume.', 640, 366, 16, '#d7e7f2', 'center', sans);
    text('R restarts the day · H help · M sound', 640, 396, 14, '#9fb8cc', 'center', sans);
  }
}
function promptText() {
  if (G.overlay) return 'Click a row, or press the key again to close.';
  switch (G.phase) {
    case 'aim': return '🎯 Aim with the mouse — HOLD click / Space to charge, release to cast';
    case 'charging': return 'Release to throw! Further casts reach deeper, rarer water.';
    case 'flying': return '…';
    case 'waiting': return '👀 Watch the shadow circle the lure — strike the instant it bites!';
    case 'bite': return '⚡ BITE! Click or Space — NOW!';
    case 'fight': return '🎣 HOLD to reel · release when tension runs red · A/D lean with the fish';
    case 'caught': return 'Click or Space to cast again — B shop · L log';
    default: return '';
  }
}
function drawFightHUD() {
  const f = G.fight, s = SPECIES[f.sp];
  panel(356, 536, 568, 104, 'rgba(13,24,40,0.85)');
  text(`🎣 ${f.mode === 'run' ? 'IT RUNS!' : f.mode === 'leap' ? 'IT LEAPS!' : 'It tires…'}`, 382, 560, 18, f.mode === 'run' ? '#ffb3ab' : '#a8e6cf', 'left', sans, 'bold');
  text(`${f.dist.toFixed(1)} m from the dock`, 898, 560, 16, '#d7e7f2', 'right', sans, 'bold');
  const safe = (78 + G.gear.line * 5) / 100;
  meter(382, 578, 516, 20, f.tension / 100, '#ffb35c', `LINE TENSION ${Math.round(f.tension)}%${f.tension / 100 > safe ? ' — EASE OFF!' : ''}`, safe);
  meter(382, 606, 516, 14, f.stamina / f.maxStamina, '#7fd8c9', `fish stamina`);
  void s;
}
function drawCaughtCard() {
  const c = G.caughtCard; if (!c) return;
  const s = SPECIES[c.sp];
  const pop = clamp(c.t * 3.2, 0, 1), ease = 1 - Math.pow(1 - pop, 3);
  const w = 560, h = 300, x = W / 2 - w / 2, y = 150 + (1 - ease) * 36;
  ctx.save(); ctx.globalAlpha = ease;
  panel(x, y, w, h, 'rgba(18,30,48,0.94)', rarityColor(c.sp));
  text('✦ CATCH No. ' + G.landed + ' ✦', W / 2, y + 34, 17, '#b9cddd', 'center', sans, 'bold');
  drawFish(c.sp, W / 2, y + 112, 1.55, 1, 1, G.t * 7);
  text(s.name, W / 2, y + 186, 36, '#fff3d6', 'center', 'Georgia, serif', 'bold');
  text(`${rarityLabel(c.sp)} · ${c.kg.toFixed(2)} kg · worth ${c.value} coins`, W / 2, y + 220, 18, rarityColor(c.sp), 'center', sans, 'bold');
  text(`“${s.blurb}”`, W / 2, y + 250, 15.5, '#cfe0ee', 'center', 'Georgia, serif');
  text(`Bucket ${G.bucket.length}/${bucketCap()} (${bucketValue()}c) · day's worth so far ${G.earned + bucketValue()}c`, W / 2, y + 278, 14.5, '#a8e6cf', 'center', sans);
  ctx.restore();
}
function drawShop() {
  ctx.fillStyle = 'rgba(8,14,24,0.45)'; ctx.fillRect(0, 0, W, H);
  const x = 250, y = 96, w = 780, h = 528;
  panel(x, y, w, h, 'rgba(20,32,50,0.96)');
  text('🛖 The Dockside Shop', x + 36, y + 44, 32, '#ffe1aa', 'left', 'Georgia, serif', 'bold');
  text(`🪙 ${G.coins} coins · bucket ${G.bucket.length}/${bucketCap()} fish worth ${bucketValue()}c · day's worth ${G.earned + bucketValue()}c`,
    x + 36, y + 80, 16.5, '#d7e7f2', 'left', sans);
  // sell button
  const sx = x + w - 252, sy = y + 24;
  rr(sx, sy, 216, 52, 12);
  ctx.fillStyle = G.bucket.length ? '#ffb35c' : 'rgba(90,110,130,0.6)'; ctx.fill();
  text(`💰 Sell bucket · ${bucketValue()}c`, sx + 108, sy + 27, 17, '#2c1e0e', 'center', sans, 'bold');
  clickZones.push({ x: sx, y: sy, w: 216, h: 52, fn: sellBucket });
  UPGRADES.forEach((u, i) => {
    const ry = y + 112 + i * 96, lvl = G.gear[u.id];
    rr(x + 28, ry, w - 56, 84, 14);
    ctx.fillStyle = 'rgba(255,255,255,0.055)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,225,170,0.22)'; ctx.lineWidth = 1.2; ctx.stroke();
    text(u.icon, x + 68, ry + 43, 34, '#fff', 'center', sans);
    text(`${u.name} — ${u.desc[lvl]}`, x + 104, ry + 28, 19, '#fff3d6', 'left', sans, 'bold');
    text(u.effect, x + 104, ry + 56, 14.5, '#a9c2d6', 'left', sans);
    for (let p = 0; p < u.max; p++) {
      ctx.fillStyle = p < lvl ? '#ffd166' : 'rgba(255,255,255,0.18)';
      ctx.beginPath(); ctx.arc(x + 470 + p * 24, ry + 42, 8, 0, TAU); ctx.fill();
    }
    const bx = x + w - 196, by = ry + 16;
    if (lvl >= u.max) {
      text('★ FINEST ★', bx + 72, ry + 43, 16, '#ffd166', 'center', sans, 'bold');
    } else {
      const cost = u.costs[lvl], afford = G.coins >= cost;
      rr(bx, by, 144, 52, 12);
      ctx.fillStyle = afford ? '#2e9e8f' : 'rgba(90,110,130,0.55)'; ctx.fill();
      text(`Buy · ${cost}c`, bx + 72, by + 20, 17, '#fff', 'center', sans, 'bold');
      text(u.desc[lvl + 1], bx + 72, by + 40, 12.5, 'rgba(255,255,255,0.85)', 'center', sans);
      clickZones.push({ x: bx, y: by, w: 144, h: 52, fn: () => buyUpgrade(u) });
    }
  });
  text('Sell fish, upgrade tackle, chase the dusk rarities. Press B to head back to the dock.', W / 2, y + h - 24, 15, '#9fb8cc', 'center', sans);
}
function drawLog() {
  ctx.fillStyle = 'rgba(8,14,24,0.45)'; ctx.fillRect(0, 0, W, H);
  const x = 300, y = 96, w = 680, h = 528;
  panel(x, y, w, h, 'rgba(20,32,50,0.96)');
  text('📒 Catch Log — what the day was worth', x + 34, y + 44, 27, '#ffe1aa', 'left', 'Georgia, serif', 'bold');
  const totalKg = G.log.reduce((a, f) => a + f.kg, 0);
  text(`${G.landed} landed · ${totalKg.toFixed(1)} kg · earned ${G.earned}c · bucket ${bucketValue()}c · spent ${G.spent}c · net worth ${G.coins + bucketValue()}c`,
    x + 34, y + 78, 15.5, '#a8e6cf', 'left', sans, 'bold');
  if (!G.log.length) {
    text('No catches yet. The first cast of the day is always the hopeful one.', W / 2, y + 200, 17, '#cfe0ee', 'center', 'Georgia, serif');
    drawFish(4, W / 2, y + 290, 1.3, 1, 0.85, G.t * 5);
  } else {
    const rows = G.log.slice(-9).reverse();
    rows.forEach((e, i) => {
      const ry = y + 112 + i * 42;
      if (i % 2 === 0) { rr(x + 24, ry - 19, w - 48, 38, 9); ctx.fillStyle = 'rgba(255,255,255,0.05)'; ctx.fill(); }
      drawFish(e.sp, x + 78, ry, 0.42, 1, 1, G.t * 6 + i);
      text(`#${G.log.length - i}  ${SPECIES[e.sp].name}`, x + 140, ry, 17, '#fff3d6', 'left', sans, 'bold');
      text(rarityLabel(e.sp), x + 392, ry, 12.5, rarityColor(e.sp), 'left', sans, 'bold');
      text(`${e.kg.toFixed(2)} kg`, x + 492, ry, 16, '#d7e7f2', 'left', sans);
      text(`${e.value}c`, x + 580, ry, 16, '#ffd166', 'left', sans, 'bold');
      text(e.at, x + w - 34, ry, 14, '#9fb8cc', 'right', sans);
    });
    if (G.best) text(`★ Best of the day: ${SPECIES[G.best.sp].name}, ${G.best.kg.toFixed(2)} kg, ${G.best.value}c`, W / 2, y + h - 58, 16.5, '#ffd166', 'center', sans, 'bold');
  }
  text(`Casts ${G.casts} · bites ${G.bites} · snapped lines ${G.snapped} · escaped ${G.escaped} — press L to close`, W / 2, y + h - 26, 14.5, '#9fb8cc', 'center', sans);
}
function drawHelp() {
  ctx.fillStyle = 'rgba(8,14,24,0.5)'; ctx.fillRect(0, 0, W, H);
  const x = 290, y = 104, w = 700, h = 512;
  panel(x, y, w, h, 'rgba(20,32,50,0.96)');
  text('🎣 How to fish Emberfin Cove', W / 2, y + 46, 30, '#ffe1aa', 'center', 'Georgia, serif', 'bold');
  const lines = [
    ['1 · CAST', 'Aim with the mouse. Hold click / Space to charge, release to throw.'],
    ['', 'Long casts reach deep water where the rare shadows cruise.'],
    ['2 · WAIT', 'A shadow will circle your lure and nibble. Do not strike at nibbles!'],
    ['3 · STRIKE', 'When the red ! flashes and the bobber dives — click / Space, fast.'],
    ['4 · FIGHT', 'HOLD to reel the fish in. Watch LINE TENSION: reeling against a'],
    ['', 'run loads the line; past the red zone it snaps. Release to let it'],
    ['', 'run, lean A / D with its direction, and reel hard while it rests.'],
    ['5 · SELL & UPGRADE', 'B opens the dockside shop: sell the bucket, buy rod, line, lure'],
    ['', 'and cooler upgrades. L shows the catch log and the day’s worth.'],
    ['THE DAY', '06:20 → 20:00, about eight minutes. At dusk the strange fish rise:'],
    ['', 'Glass Eel, Old Kingfisher, and — if the first star is kind — Starfall Carp.'],
    ['KEYS', 'B shop · L log · H help · P pause · R new day · M mute'],
  ];
  lines.forEach(([a, b], i) => {
    const ly = y + 104 + i * 32;
    if (a) text(a, x + 44, ly, 15.5, '#ffd166', 'left', sans, 'bold');
    text(b, x + 218, ly, 16, '#e6eff7', 'left', sans);
  });
  text('Press H to return to the water.', W / 2, y + h - 28, 15, '#9fb8cc', 'center', sans);
}
function drawTitle() {
  ctx.fillStyle = 'rgba(10,18,32,0.34)'; ctx.fillRect(0, 0, W, H);
  panel(300, 108, 680, 330, 'rgba(16,28,46,0.88)', 'rgba(255,209,102,0.6)');
  text('🏮', W / 2, 162, 40, '#ffd166', 'center', sans);
  text('EMBERFIN COVE', W / 2, 218, 58, '#ffe9bb', 'center', 'Georgia, serif', 'bold');
  text('— one day at the lantern dock —', W / 2, 262, 21, '#b9d4e6', 'center', 'Georgia, serif');
  drawFish(4, W / 2, 322, 1.25, 1, 1, G.t * 6);
  text('Cast at dawn. Fight the shadows. Sell the bucket.', W / 2, 382, 18, '#e6eff7', 'center', sans);
  text('Upgrade your tackle — and be ready when the dusk fish rise.', W / 2, 408, 18, '#e6eff7', 'center', sans);
  const pulse = 0.75 + Math.sin(G.t * 3.4) * 0.25;
  ctx.globalAlpha = pulse;
  text('▶  Click or press Space to start fishing', W / 2, 486, 22, '#ffd166', 'center', sans, 'bold');
  ctx.globalAlpha = 1;
  text('Mouse aim · hold/release cast · click on the bite · hold to reel · B shop · L log · H help', W / 2, 524, 15, '#cfe0ee', 'center', sans);
}
function drawDayEnd() {
  ctx.fillStyle = 'rgba(10,14,28,0.5)'; ctx.fillRect(0, 0, W, H);
  panel(320, 104, 640, 500, 'rgba(18,28,48,0.95)', 'rgba(255,209,102,0.6)');
  text('🌙 Dusk at Emberfin Cove', W / 2, 156, 36, '#ffe9bb', 'center', 'Georgia, serif', 'bold');
  text('The lanterns are lit. Here is what the day was worth:', W / 2, 196, 17, '#cfe0ee', 'center', 'Georgia, serif');
  const rows = [
    ['Fish landed', `${G.landed}  (${G.log.reduce((a, f) => a + f.kg, 0).toFixed(1)} kg)`],
    ['Coins earned selling', `${G.earned}c`],
    ['Still in the bucket', `${bucketValue()}c  (${G.bucket.length} fish)`],
    ['Spent on tackle', `${G.spent}c`],
    ['Coins in pocket', `${G.coins}c`],
    ['Casts / bites', `${G.casts} / ${G.bites}`],
    ['Snapped / escaped', `${G.snapped} / ${G.escaped}`],
  ];
  rows.forEach(([a, b], i) => {
    const ry = 244 + i * 36;
    text(a, 430, ry, 17.5, '#b9cddd', 'left', sans);
    text(b, 850, ry, 17.5, '#fff3d6', 'right', sans, 'bold');
  });
  if (G.best) {
    drawFish(G.best.sp, W / 2, 512, 0.95, 1, 1, G.t * 6);
    text(`★ Best catch: ${SPECIES[G.best.sp].name} — ${G.best.kg.toFixed(2)} kg, ${G.best.value}c`, W / 2, 556, 18, '#ffd166', 'center', sans, 'bold');
  }
  text('Click or press R for a new day on the water.', W / 2, 584, 16, '#a8e6cf', 'center', sans, 'bold');
}

// ---------------------------------------------------------------- render loop
function render() {
  ctx.clearRect(0, 0, W, H);
  drawScene();
  if (G.phase === 'title') { drawTitle(); return; }
  drawHUD();
  if (G.phase === 'caught') drawCaughtCard();
  if (G.overlay === 'shop') drawShop();
  else if (G.overlay === 'log') drawLog();
  else if (G.overlay === 'help') drawHelp();
  if (G.phase === 'dayend') drawDayEnd();
}
function fitCanvas() {
  const scale = Math.min(innerWidth / W, innerHeight / H);
  canvas.style.width = `${Math.floor(W * scale)}px`;
  canvas.style.height = `${Math.floor(H * scale)}px`;
  canvas.style.left = `${Math.floor((innerWidth - W * scale) / 2)}px`;
  canvas.style.top = `${Math.floor((innerHeight - H * scale) / 2)}px`;
  canvas.style.position = 'fixed';
}
addEventListener('resize', fitCanvas);
fitCanvas();

// ---------------------------------------------------------------- screenshot staging
// ?shot=1..4 poses the game's own renderer in four honest, playable states so the
// entry screenshots are real renders: a leaping hook-up at dawn, a red-line fight,
// the catch card, and the dockside shop at dusk. Normal play never takes this path.
function stageShot(n) {
  rng = mulberry32(777);
  G.t = 12.4;
  const seedLog = [
    { sp: 1, kg: 0.82, value: 15, at: '06:48' }, { sp: 2, kg: 1.24, value: 27, at: '07:31' },
    { sp: 4, kg: 1.86, value: 71, at: '08:57' }, { sp: 3, kg: 2.1, value: 55, at: '10:12' },
    { sp: 5, kg: 2.64, value: 137, at: '11:46' }, { sp: 6, kg: 4.2, value: 185, at: '13:20' },
    { sp: 4, kg: 2.95, value: 112, at: '15:03' }, { sp: 7, kg: 1.1, value: 94, at: '16:41' },
  ];
  if (n === 1) {
    G.clock = 7 * 60 + 5; G.phase = 'fight'; G.coins = 86; G.landed = 3;
    G.bucket = seedLog.slice(0, 3); G.log = seedLog.slice(0, 3); G.earned = 0;
    G.aimAngle = -0.52;
    G.fight = { sp: 4, kg: 2.4, value: 91, x: 856, y: SURFACE - 74, dist: 11.4, tension: 58,
      stamina: 62, maxStamina: 100, mode: 'leap', modeT: 0.4, dir: 1, leap: 0.62, reelClick: 0, overT: 0 };
    splash(856, SURFACE, 30, 1.2); splash(790, SURFACE, 14, 0.7);
    say('Hooked! An Ember Trout bursts from the dawn water…', 99);
  } else if (n === 2) {
    G.clock = 11 * 60 + 38; G.phase = 'fight'; G.coins = 164; G.landed = 6;
    G.gear = { rod: 1, line: 1, lure: 2, box: 0 };
    G.bucket = seedLog.slice(3, 6); G.log = seedLog.slice(0, 6); G.earned = 113;
    G.aimAngle = -0.46; G.lean = 1;
    G.fight = { sp: 8, kg: 5.6, value: 672, x: 972, y: SURFACE + 128, dist: 14.8, tension: 87,
      stamina: 71, maxStamina: 120, mode: 'run', modeT: 1.1, dir: 1, leap: 0, reelClick: 0, overT: 0 };
    say('Something huge is running for deep water — ease off the reel!', 99);
  } else if (n === 3) {
    G.clock = 17 * 60 + 22; G.phase = 'caught'; G.coins = 238; G.landed = 8;
    G.gear = { rod: 2, line: 2, lure: 2, box: 1 };
    G.bucket = seedLog.slice(4, 8); G.log = seedLog; G.earned = 168; G.best = seedLog[5];
    G.aimAngle = -0.55;
    G.caughtCard = { sp: 7, kg: 1.1, value: 94, at: '16:41', t: 1 };
    sparkle(640, 260, 26, '#c39bff');
    say('Catch No. 8 is in the bucket. The day is adding up.', 99);
  } else if (n === 4) {
    G.clock = 18 * 60 + 52; G.phase = 'aim'; G.overlay = 'shop';
    G.coins = 342; G.landed = 8; G.earned = 168; G.spent = 230;
    G.gear = { rod: 2, line: 2, lure: 2, box: 1 };
    G.bucket = seedLog.slice(4, 8); G.log = seedLog; G.best = seedLog[5];
    G.aimAngle = -0.55;
  }
  // settle particles/ripples into the posed frame
  for (let i = 0; i < 26; i++) {
    for (const p of G.particles) { p.t += 0.016; p.x += p.vx * 0.016; p.y += p.vy * 0.016; if (p.kind === 'drop') p.vy += 620 * 0.016; }
    for (const r of G.ripples) { r.r += 0.016 * 40; r.a -= 0.016 * 0.5; }
  }
}
if (SHOT) stageShot(Number(SHOT));

let last = performance.now();
function frame(now) {
  const dt = SHOT ? 0 : Math.min(0.05, (now - last) / 1000);
  last = now;
  if (dt > 0) update(dt);
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
