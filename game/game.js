'use strict';
/* ============================================================================
   THUNDERHARVEST — a card duel of storm-farmers
   A complete browser card game written from scratch: 52 code-illustrated
   cards, four suits on a counter wheel, shifting weather, same-turn combos,
   an adaptive rival that reads your habits, a two-ply lookahead hint, and a
   six-island campaign with relic drafts between duels. No network, no assets:
   every picture is drawn by this file (canvas), every sound is synthesized
   (WebAudio). Keyboard, mouse and touch all play the whole game.
   ============================================================================ */

/* ---------------- deterministic seed (reproducible screenshots) ---------------- */
const params = new URLSearchParams(location.search);
let seedState = (parseInt(params.get('seed') || '20261218', 10) >>> 0) || 20261218;
function rng() { // mulberry32
  seedState |= 0; seedState = (seedState + 0x6D2B79F5) | 0;
  let t = Math.imul(seedState ^ (seedState >>> 15), 1 | seedState);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function hashSeed(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function localRng(seed) { let s = seed >>> 0; return () => { s |= 0; s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const ri = (lo, hi) => lo + Math.floor(rng() * (hi - lo + 1));
const pick = arr => arr[Math.floor(rng() * arr.length)];
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const $ = id => document.getElementById(id);

/* ---------------- suits, counter wheel, weather ---------------- */
const SUITS = {
  rain:  { key: 'rain',  name: 'RAIN',  glyph: '💧', color: '#2e9be6', deep: '#144a7a', light: '#bfe6ff', beats: 'ember', verb: 'douses' },
  ember: { key: 'ember', name: 'EMBER', glyph: '🔥', color: '#f26a1b', deep: '#8a2c08', light: '#ffd9b0', beats: 'root',  verb: 'burns' },
  root:  { key: 'root',  name: 'ROOT',  glyph: '🌿', color: '#3fae4a', deep: '#1e5c26', light: '#c9f2c2', beats: 'gale',  verb: 'anchors' },
  gale:  { key: 'gale',  name: 'GALE',  glyph: '🌀', color: '#8b5cf6', deep: '#4b2a7a', light: '#e4d4ff', beats: 'rain',  verb: 'scatters' },
};
const SUIT_ORDER = ['rain', 'ember', 'root', 'gale'];
const counterOf = suit => SUIT_ORDER.find(s => SUITS[s].beats === suit); // suit that beats `suit`
const WEATHERS = [
  { key: 'monsoon', name: '🌧 Monsoon',  suit: 'rain',  bonus: 3, desc: 'Rain cards +3 power' },
  { key: 'heatwave', name: '☀ Heatwave', suit: 'ember', bonus: 3, desc: 'Ember cards +3 power' },
  { key: 'bloom',   name: '🌸 Bloom',    suit: 'root',  bonus: 3, desc: 'Root cards +3 power' },
  { key: 'tempest', name: '🌪 Tempest',  suit: 'gale',  bonus: 3, desc: 'Gale cards +3 power' },
];

/* ---------------- the 52 cards (13 ranks × 4 suits, all distinct) ---------------- */
const CARD_NAMES = {
  rain:  ['First Drizzle', 'Paddy Mirror', 'Monsoon Pupil', 'Canal Singer', 'Cloud Shepherd', 'Silver Squall', 'River Auntie', 'Storm Lantern', 'Floodgate Keeper', 'Typhoon Widow', 'Rain Queen', 'Deluge King', 'The Drowning Sky'],
  ember: ['Cinder Seed', 'Kiln Mouse', 'Ash Dancer', 'Forge Cousin', 'Volcano Goat', 'Ember Archer', 'Lava Ferryman', 'Pyre Gardener', 'Magma Smith', 'Wildfire Bride', 'Ember Queen', 'Ash King', 'The Burning Mountain'],
  root:  ['Sproutling', 'Moss Cousin', 'Bamboo Ladder', 'Terrace Keeper', 'Old Banyan', 'Root Digger', 'Orchard Warden', 'Stone Gardener', 'Mangrove Mother', 'Forest Accountant', 'Root Queen', 'Grove King', 'The World-Tree'],
  gale:  ['Paper Kite', 'Dust Puppy', 'Trade-Wind Thief', 'Cyclone Cousin', 'Kite Fisher', 'Gust Juggler', 'Cloud Racer', 'Whirlwind Auntie', 'Storm Herald', 'Hurricane Gambler', 'Gale Queen', 'Tempest King', 'The Last Hurricane'],
};
const RANK_LABEL = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'Q', 'K', '★'];
function effectText(suit, rank) {
  if (suit === 'rain') return 'Heal+Shield';
  if (suit === 'ember') return rank >= 8 ? 'Dmg+Burn' : 'Damage';
  if (suit === 'root') return rank >= 7 ? 'Shield+Draw' : 'Big Shield';
  return rank >= 5 ? 'Dmg+Draw' : 'Damage';
}
const ALL_CARDS = [];
for (const suit of SUIT_ORDER) for (let rank = 1; rank <= 13; rank++) {
  ALL_CARDS.push({
    id: suit + '-' + rank, suit, rank,
    name: CARD_NAMES[suit][rank - 1],
    cost: Math.ceil(rank / 3),                 // 1..5 storm charge
    power: Math.round((rank + 2) * 0.76),       // 2..11 base power — duels breathe
    effect: effectText(suit, rank),
  });
}
const cardById = id => ALL_CARDS.find(c => c.id === id);

/* ---------------- rivals (campaign of six islands) ---------------- */
const RIVALS = [
  { id: 'pippa', name: 'Pippa',   title: 'the Kite Fisher of Salt Cay',      life: 56, skill: 0.35, suit: 'gale',  hue: 265, hat: 'kite',
    ability: { icon: '🪁', name: 'Tailwind', desc: 'Gale +2 damage' } },
  { id: 'bram', name: 'Bram',    title: 'Kiln-Master of Emberfall',         life: 62, skill: 0.5,  suit: 'ember', hue: 22,  hat: 'horns',
    ability: { icon: '🔥', name: 'Kiln Heart', desc: 'burns tick +1' } },
  { id: 'sinta', name: 'Sinta',   title: 'Rain Auntie of the Low Paddies',   life: 68, skill: 0.62, suit: 'rain',  hue: 205, hat: 'umbrella',
    ability: { icon: '☔', name: 'Monsoon Mother', desc: 'Rain +4 shield' } },
  { id: 'mahesa', name: 'Old Mahesa', title: 'the Banyan Accountant',         life: 76, skill: 0.74, suit: 'root',  hue: 130, hat: 'leaves',
    ability: { icon: '🌳', name: 'Deep Roots', desc: 'Root +4 shield' } },
  { id: 'vex', name: 'Vex',     title: 'Hurricane Gambler of the Straits', life: 86, skill: 0.86, suit: 'gale',  hue: 285, hat: 'mask',
    ability: { icon: '🎲', name: 'Loaded Dice', desc: 'counter hits ×1.75' } },
  { id: 'matriarch', name: 'The Storm Matriarch', title: 'Keeper of the Last Hurricane', life: 98, skill: 1.0, suit: 'ember', hue: 350, hat: 'crown',
    ability: { icon: '👑', name: 'Storm Crown', desc: 'weather +5, not +3' } },
];

/* ---------------- relics (draft one after each won duel) ---------------- */
const RELICS = [
  { id: 'granary', icon: '🏺', name: 'Grand Granary', kind: 'RELIC', desc: '+10 max Granary life, and heal 10 now. A fuller storehouse weathers any storm.' },
  { id: 'rod', icon: '⚡', name: 'Lightning Rod', kind: 'RELIC', desc: '+1 Storm Charge every round. The sky pays you first.' },
  { id: 'wheel', icon: '☸', name: 'Counterweight Wheel', kind: 'RELIC', desc: 'Counter hits deal +75% power instead of +50%. Read the ward, punish it.' },
  { id: 'satchel', icon: '🎒', name: 'Seed Satchel', kind: 'RELIC', desc: 'Draw +1 card every round. More seed, more choices.' },
  { id: 'thorns', icon: '🌵', name: 'Thorn Fence', kind: 'RELIC', desc: 'Whenever the rival damages you, they take 2 back. Fences bite here.' },
  { id: 'aegis', icon: '🛡', name: 'Aegis Dome', kind: 'RELIC', desc: 'Start every duel with 10 shield. A glass dome over the harvest.' },
  { id: 'compass', icon: '🧭', name: 'Weather Compass', kind: 'RELIC', desc: 'Weather bonus is +5 for your cards instead of +3. You farm the forecast.' },
  { id: 'emberheart', icon: '❤', name: 'Ember Heart', kind: 'RELIC', desc: 'Your Ember burns last 3 rounds and tick for 3. Slow fire, sure harvest.' },
  { id: 'secondwind', icon: '🍃', name: 'Second Wind', kind: 'RELIC', desc: 'Once per duel, lethal damage leaves you at 1 life instead. The gale refuses.' },
];

/* ---------------- persistent best progress ---------------- */
const SAVE_KEY = 'thunderharvest-save-v1';
let save = { bestIsland: 0, crowns: 0, bestScore: 0, muted: false, campaign: null };
try { const raw = localStorage.getItem(SAVE_KEY); if (raw) save = Object.assign(save, JSON.parse(raw)); } catch (e) { /* private mode */ }
function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* ignore */ } }

/* ---------------- audio: synthesized WebAudio SFX + mute ---------------- */
let audioCtx = null, masterGain = null;
function ensureAudio() {
  if (audioCtx) { if (audioCtx.state === 'suspended') audioCtx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  audioCtx = new AC();
  masterGain = audioCtx.createGain();
  masterGain.gain.value = save.muted ? 0 : 0.5;
  masterGain.connect(audioCtx.destination);
}
function tone(freq, dur, type, vol, slideTo, delay) {
  if (!audioCtx || save.muted) return;
  const t0 = audioCtx.currentTime + (delay || 0);
  const osc = audioCtx.createOscillator(), g = audioCtx.createGain();
  osc.type = type || 'sine'; osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol || 0.2, t0 + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g); g.connect(masterGain); osc.start(t0); osc.stop(t0 + dur + 0.05);
}
function noiseBurst(dur, vol, freq) {
  if (!audioCtx || save.muted) return;
  const n = Math.floor(audioCtx.sampleRate * dur), buf = audioCtx.createBuffer(1, n, audioCtx.sampleRate);
  const d = buf.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const src = audioCtx.createBufferSource(); src.buffer = buf;
  const f = audioCtx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq || 900;
  const g = audioCtx.createGain(); g.gain.value = vol || 0.25;
  src.connect(f); f.connect(g); g.connect(masterGain); src.start();
}
const SFX = {
  play() { tone(520, 0.12, 'triangle', 0.18, 880); noiseBurst(0.08, 0.1, 2400); },
  draw() { noiseBurst(0.07, 0.08, 3200); },
  hit(big) { tone(big ? 130 : 180, 0.22, 'sawtooth', 0.22, 55); noiseBurst(0.16, 0.22, 500); },
  heal() { [523, 659, 784].forEach((f, i) => tone(f, 0.22, 'sine', 0.16, null, i * 0.07)); },
  shield() { tone(340, 0.18, 'triangle', 0.18, 520); tone(680, 0.14, 'sine', 0.1, null, 0.05); },
  counter() { tone(880, 0.1, 'square', 0.1); tone(1320, 0.16, 'square', 0.1, null, 0.08); },
  combo(n) { [523, 659, 784, 1047, 1319].slice(0, 2 + n).forEach((f, i) => tone(f, 0.2, 'triangle', 0.18, null, i * 0.06)); },
  thunder() { noiseBurst(0.7, 0.3, 140); tone(60, 0.7, 'sine', 0.3, 34); },
  weather() { noiseBurst(0.5, 0.14, 700); tone(392, 0.4, 'sine', 0.1, 587); },
  click() { tone(700, 0.06, 'triangle', 0.12, 900); },
  error() { tone(160, 0.16, 'square', 0.1, 110); },
  win() { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, 0.34, 'triangle', 0.2, null, i * 0.13)); },
  lose() { [392, 370, 330, 262].forEach((f, i) => tone(f, 0.42, 'triangle', 0.2, null, i * 0.2)); },
};
function setMuted(m) {
  save.muted = m; persist();
  if (masterGain) masterGain.gain.value = m ? 0 : 0.5;
  $('btn-sound').textContent = m ? '🔇' : '🔊';
  $('btn-sound-title').textContent = m ? 'Sound: Off' : 'Sound: On';
}

/* ---------------- juice: particles, tweens, screen shake, hit-stop, flash ---------------- */
const fxCanvas = $('fx'), fx = fxCanvas.getContext('2d');
let particles = [], tweens = [], shakeAmp = 0, hitStopUntil = 0, ambientMode = 'storm';
function spawnParticles(x, y, n, color, speed, life, size, gravity) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = (0.3 + Math.random() * 0.7) * (speed || 220);
    particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, life: 0, maxLife: (life || 0.8) * (0.6 + Math.random() * 0.7),
      color, size: (size || 4) * (0.5 + Math.random()), gravity: gravity == null ? 340 : gravity });
  }
  if (particles.length > 900) particles.splice(0, particles.length - 900);
}
function burstAt(el, n, color, speed) {
  const r = el.getBoundingClientRect(), s = stageRect();
  spawnParticles((r.left + r.width / 2 - s.left) / stageScale, (r.top + r.height / 2 - s.top) / stageScale, n, color, speed);
}
function tween(dur, onUpdate, onDone, ease) {
  tweens.push({ t: 0, dur, onUpdate, onDone, ease: ease || easeOutCubic });
}
const easeOutCubic = t => 1 - Math.pow(1 - t, 3);
const easeInOut = t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
const easeOutBack = t => { const c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
function screenShake(amp) { shakeAmp = Math.max(shakeAmp, amp || 10); }
function hitStop(ms) { hitStopUntil = performance.now() + (ms || 70); }
function flashScreen(opacity, color) {
  const f = $('flash'); f.style.background = color || '#ffffff';
  f.style.transition = 'none'; f.style.opacity = opacity;
  requestAnimationFrame(() => { f.style.transition = 'opacity .45s ease'; f.style.opacity = 0; });
}
let lastFrame = performance.now(), ambientAcc = 0;
function fxLoop(now) {
  requestAnimationFrame(fxLoop);
  let dt = Math.min(0.05, (now - lastFrame) / 1000); lastFrame = now;
  if (now < hitStopUntil) dt *= 0.06; // hit-stop: time nearly freezes on impact
  // tweens with easing
  tweens = tweens.filter(tw => {
    tw.t += dt; const k = clamp(tw.t / tw.dur, 0, 1);
    tw.onUpdate(tw.ease(k));
    if (k >= 1) { if (tw.onDone) tw.onDone(); return false; }
    return true;
  });
  // ambient weather particles drift over every screen
  ambientAcc += dt;
  const rate = ambientMode === 'calm' ? 6 : 26;
  while (ambientAcc > 1 / rate) {
    ambientAcc -= 1 / rate;
    const w = currentWeatherKey();
    if (w === 'monsoon') particles.push({ x: Math.random() * 1400 - 60, y: -10, vx: -140, vy: 620, life: 0, maxLife: 1.6, color: 'rgba(150,210,255,.75)', size: 2.2, gravity: 0, streak: true });
    else if (w === 'heatwave') particles.push({ x: Math.random() * 1280, y: 810, vx: (Math.random() - 0.5) * 40, vy: -70 - Math.random() * 60, life: 0, maxLife: 3.2, color: 'rgba(255,170,80,.85)', size: 3, gravity: -18 });
    else if (w === 'bloom') particles.push({ x: Math.random() * 1280, y: -10, vx: Math.sin(now / 700) * 40, vy: 46 + Math.random() * 30, life: 0, maxLife: 6, color: 'rgba(255,183,213,.85)', size: 4, gravity: 4, sway: Math.random() * 6.28 });
    else particles.push({ x: -20, y: Math.random() * 800, vx: 430 + Math.random() * 220, vy: (Math.random() - 0.5) * 60, life: 0, maxLife: 3, color: 'rgba(210,190,255,.6)', size: 2.4, gravity: 0, streak: true });
  }
  fx.clearRect(0, 0, 1280, 800);
  particles = particles.filter(p => {
    p.life += dt; if (p.life >= p.maxLife) return false;
    p.vy += p.gravity * dt;
    if (p.sway != null) p.x += Math.sin(now / 500 + p.sway) * 55 * dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    const a = 1 - p.life / p.maxLife;
    fx.globalAlpha = a; fx.fillStyle = p.color;
    if (p.streak) { fx.strokeStyle = p.color; fx.lineWidth = p.size; fx.beginPath(); fx.moveTo(p.x, p.y); fx.lineTo(p.x - p.vx * 0.045, p.y - p.vy * 0.045); fx.stroke(); }
    else { fx.beginPath(); fx.arc(p.x, p.y, p.size * (0.5 + a * 0.6), 0, 6.29); fx.fill(); }
    return true;
  });
  fx.globalAlpha = 1;
  // screen shake with decay
  if (shakeAmp > 0.2) {
    const dx = (Math.random() * 2 - 1) * shakeAmp, dy = (Math.random() * 2 - 1) * shakeAmp * 0.7;
    $('stage').style.translate = dx.toFixed(1) + 'px ' + dy.toFixed(1) + 'px';
    shakeAmp *= Math.pow(0.0018, dt); // fast decay
  } else if (shakeAmp !== 0) { shakeAmp = 0; $('stage').style.translate = '0px 0px'; }
}
requestAnimationFrame(fxLoop);

/* ---------------- stage scaling (1280×800 design, any window) ---------------- */
let stageScale = 1;
function stageRect() { return $('stage').getBoundingClientRect(); }
function fitStage() {
  stageScale = Math.min(innerWidth / 1280, innerHeight / 800);
  $('stage').style.transform = 'scale(' + stageScale + ')';
}
addEventListener('resize', fitStage); fitStage();

/* ---------------- background: volcanic archipelago under a turning sky ---------------- */
const bgCanvas = $('bg'), bg = bgCanvas.getContext('2d');
function paintBackground(weatherKey, mood) {
  const skies = {
    monsoon: ['#16294f', '#2c4a7d', '#5d84b8'], heatwave: ['#3a1c4d', '#93355a', '#f08a3c'],
    bloom: ['#1d3a5f', '#3f7a6d', '#a8d89a'], tempest: ['#221344', '#4b2a7a', '#8b5cf6'],
    storm: ['#101c3d', '#27406e', '#7d5aa8'], dawn: ['#2a2350', '#b8526b', '#ffb347'],
    defeat: ['#1a1a26', '#33334a', '#5a5a72'],
  };
  const c = skies[mood || weatherKey] || skies.storm;
  const g = bg.createLinearGradient(0, 0, 0, 800);
  g.addColorStop(0, c[0]); g.addColorStop(0.55, c[1]); g.addColorStop(1, c[2]);
  bg.fillStyle = g; bg.fillRect(0, 0, 1280, 800);
  const r = localRng(987654);
  // stars / high sparks
  bg.fillStyle = 'rgba(255,255,255,.75)';
  for (let i = 0; i < 90; i++) { const x = r() * 1280, y = r() * 330, s = r() * 1.9 + 0.4; bg.globalAlpha = 0.25 + r() * 0.65; bg.fillRect(x, y, s, s); }
  bg.globalAlpha = 1;
  // moon with halo
  const mg = bg.createRadialGradient(1085, 118, 8, 1085, 118, 130);
  mg.addColorStop(0, 'rgba(255,243,196,.95)'); mg.addColorStop(0.28, 'rgba(255,230,160,.5)'); mg.addColorStop(1, 'rgba(255,230,160,0)');
  bg.fillStyle = mg; bg.beginPath(); bg.arc(1085, 118, 130, 0, 6.29); bg.fill();
  bg.fillStyle = '#fff3c4'; bg.beginPath(); bg.arc(1085, 118, 42, 0, 6.29); bg.fill();
  bg.fillStyle = 'rgba(214,188,130,.55)';
  [[1070, 104, 8], [1098, 132, 6], [1088, 98, 4]].forEach(([x, y, s]) => { bg.beginPath(); bg.arc(x, y, s, 0, 6.29); bg.fill(); });
  // storm clouds (layered ellipses)
  for (let layer = 0; layer < 3; layer++) {
    bg.fillStyle = ['rgba(10,14,36,.55)', 'rgba(16,22,52,.5)', 'rgba(24,32,68,.45)'][layer];
    for (let i = 0; i < 9; i++) {
      const x = r() * 1400 - 60, y = 26 + layer * 46 + r() * 40, w = 150 + r() * 240, h = 30 + r() * 34;
      bg.beginPath(); bg.ellipse(x, y, w, h, 0, 0, 6.29); bg.fill();
    }
  }
  // lightning bolt, frozen mid-strike
  bg.strokeStyle = 'rgba(255,240,170,.95)'; bg.lineWidth = 5; bg.lineJoin = 'round';
  bg.shadowColor = '#ffd968'; bg.shadowBlur = 22;
  bg.beginPath();
  let lx = 238, ly = 92; bg.moveTo(lx, ly);
  [[-26, 74], [30, 6], [-40, 88], [26, 2], [-30, 96]].forEach(([dx, dy]) => { lx += dx; ly += dy; bg.lineTo(lx, ly); });
  bg.stroke(); bg.shadowBlur = 0;
  // distant island silhouettes
  const island = (cx, base, w, h, col) => {
    bg.fillStyle = col; bg.beginPath(); bg.moveTo(cx - w / 2, base);
    bg.quadraticCurveTo(cx - w * 0.22, base - h, cx, base - h);
    bg.quadraticCurveTo(cx + w * 0.22, base - h, cx + w / 2, base); bg.closePath(); bg.fill();
  };
  island(180, 668, 520, 150, 'rgba(20,30,58,.8)');
  island(1120, 660, 560, 175, 'rgba(18,27,54,.85)');
  island(640, 690, 760, 120, 'rgba(14,22,46,.9)');
  // the great volcano, centre-left, lava seams
  bg.fillStyle = '#1b2447'; bg.beginPath();
  bg.moveTo(330, 800); bg.lineTo(520, 452); bg.lineTo(586, 452); bg.lineTo(800, 800); bg.closePath(); bg.fill();
  bg.fillStyle = '#232f5c'; bg.beginPath();
  bg.moveTo(520, 452); bg.lineTo(586, 452); bg.lineTo(800, 800); bg.lineTo(560, 800); bg.closePath(); bg.fill();
  const lavaGlow = bg.createRadialGradient(553, 452, 2, 553, 452, 74);
  lavaGlow.addColorStop(0, 'rgba(255,150,70,.55)'); lavaGlow.addColorStop(1, 'rgba(255,110,40,0)');
  bg.fillStyle = lavaGlow; bg.beginPath(); bg.arc(553, 452, 74, 0, 6.29); bg.fill();
  bg.fillStyle = 'rgba(255,138,60,.92)'; bg.beginPath(); bg.ellipse(553, 454, 31, 7.5, 0, 0, 6.29); bg.fill();
  bg.fillStyle = 'rgba(255,214,140,.9)'; bg.beginPath(); bg.ellipse(553, 453, 16, 4, 0, 0, 6.29); bg.fill();
  bg.lineCap = 'round';
  [[545, 460, 524, 552, 543, 664], [566, 460, 596, 568, 584, 700], [553, 462, 555, 586, 542, 760]].forEach(pts => {
    bg.strokeStyle = 'rgba(255,110,40,.34)'; bg.lineWidth = 7;
    bg.beginPath(); bg.moveTo(pts[0], pts[1]); bg.quadraticCurveTo(pts[2], pts[3], pts[4], pts[5]); bg.stroke();
    bg.strokeStyle = 'rgba(255,170,90,.78)'; bg.lineWidth = 2.4;
    bg.beginPath(); bg.moveTo(pts[0], pts[1]); bg.quadraticCurveTo(pts[2], pts[3], pts[4], pts[5]); bg.stroke();
  });
  // terraced rice fields in the foreground
  for (let i = 0; i < 5; i++) {
    const y = 706 + i * 20;
    bg.fillStyle = ['#2e6b3e', '#357a46', '#2a6138', '#3d8a4f', '#256033'][i];
    bg.beginPath(); bg.moveTo(0, y + 14);
    for (let x = 0; x <= 1280; x += 80) bg.quadraticCurveTo(x + 40, y - 8 + Math.sin(x / 190 + i) * 7, x + 80, y + 12);
    bg.lineTo(1280, 800); bg.lineTo(0, 800); bg.closePath(); bg.fill();
    bg.strokeStyle = 'rgba(190,240,255,.35)'; bg.lineWidth = 2;
    bg.beginPath(); bg.moveTo(0, y + 13);
    for (let x = 0; x <= 1280; x += 80) bg.quadraticCurveTo(x + 40, y - 7 + Math.sin(x / 190 + i) * 7, x + 80, y + 13);
    bg.stroke();
  }
  // fireflies / drifting sparks
  for (let i = 0; i < 46; i++) {
    bg.fillStyle = 'rgba(255,225,140,' + (0.3 + r() * 0.6).toFixed(2) + ')';
    bg.beginPath(); bg.arc(r() * 1280, 560 + r() * 230, 1.4 + r() * 2, 0, 6.29); bg.fill();
  }
}

/* ---------------- procedural card art: every card painted by code ---------------- */
function drawSuitMotif(ctx, suit, cx, cy, s, r) {
  ctx.save(); ctx.translate(cx, cy);
  if (suit === 'rain') { // droplet with inner highlight + ripples
    const g = ctx.createLinearGradient(0, -s, 0, s);
    g.addColorStop(0, '#bfe6ff'); g.addColorStop(0.55, '#2e9be6'); g.addColorStop(1, '#144a7a');
    ctx.fillStyle = g; ctx.beginPath();
    ctx.moveTo(0, -s); ctx.bezierCurveTo(s * 0.72, -s * 0.18, s * 0.62, s * 0.42, 0, s * 0.72);
    ctx.bezierCurveTo(-s * 0.62, s * 0.42, -s * 0.72, -s * 0.18, 0, -s); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = s * 0.05; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.75)';
    ctx.beginPath(); ctx.ellipse(-s * 0.2, s * 0.08, s * 0.11, s * 0.24, 0.4, 0, 6.29); ctx.fill();
    ctx.strokeStyle = 'rgba(191,230,255,.8)'; ctx.lineWidth = s * 0.045;
    [0.86, 1.06].forEach(k => { ctx.beginPath(); ctx.ellipse(0, s * 0.86, s * 0.52 * k, s * 0.13 * k, 0, 0.15, Math.PI - 0.15); ctx.stroke(); });
  } else if (suit === 'ember') { // layered flame tongues
    const tongue = (w, h, col, lean) => {
      ctx.fillStyle = col; ctx.beginPath();
      ctx.moveTo(-w, s * 0.72);
      ctx.bezierCurveTo(-w * 1.05, s * 0.1, -w * 0.25, -h * 0.4, lean, -h);
      ctx.bezierCurveTo(w * 0.55, -h * 0.35, w * 1.05, s * 0.15, w, s * 0.72);
      ctx.quadraticCurveTo(0, s * 0.95, -w, s * 0.72); ctx.fill();
    };
    tongue(s * 0.62, s * 1.0, '#c23c07', s * 0.14);
    tongue(s * 0.45, s * 0.78, '#f26a1b', -s * 0.05);
    tongue(s * 0.28, s * 0.52, '#ffb347', s * 0.06);
    tongue(s * 0.14, s * 0.3, '#fff3b0', 0);
    ctx.fillStyle = 'rgba(255,200,110,.95)';
    for (let i = 0; i < 7; i++) { ctx.beginPath(); ctx.arc((r() - 0.5) * s * 1.3, -r() * s * 0.9, s * 0.035 + r() * s * 0.03, 0, 6.29); ctx.fill(); }
  } else if (suit === 'root') { // leaf canopy over root tendrils
    ctx.strokeStyle = '#5a3d1c'; ctx.lineWidth = s * 0.11; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, s * 0.72); ctx.quadraticCurveTo(s * 0.06, s * 0.1, 0, -s * 0.34); ctx.stroke();
    ctx.lineWidth = s * 0.055;
    [-0.62, -0.32, 0.32, 0.62].forEach(k => {
      ctx.beginPath(); ctx.moveTo(0, s * 0.7);
      ctx.quadraticCurveTo(s * k * 0.7, s * 0.92, s * k, s * 0.78 + Math.abs(k) * s * 0.18); ctx.stroke();
    });
    const leaf = (x, y, rad, ang, col) => {
      ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.fillStyle = col;
      ctx.beginPath(); ctx.moveTo(0, -rad);
      ctx.quadraticCurveTo(rad * 0.85, -rad * 0.2, 0, rad);
      ctx.quadraticCurveTo(-rad * 0.85, -rad * 0.2, 0, -rad); ctx.fill();
      ctx.strokeStyle = 'rgba(20,60,26,.6)'; ctx.lineWidth = rad * 0.07;
      ctx.beginPath(); ctx.moveTo(0, -rad * 0.85); ctx.lineTo(0, rad * 0.85); ctx.stroke(); ctx.restore();
    };
    leaf(0, -s * 0.52, s * 0.42, 0, '#3fae4a');
    leaf(-s * 0.4, -s * 0.3, s * 0.34, -0.75, '#2e8b3a');
    leaf(s * 0.4, -s * 0.3, s * 0.34, 0.75, '#57c75e');
    leaf(-s * 0.24, -s * 0.62, s * 0.27, -0.4, '#7ed957');
    leaf(s * 0.24, -s * 0.62, s * 0.27, 0.4, '#2e8b3a');
  } else { // gale: spiral gust with streamers
    ctx.lineCap = 'round';
    for (let ring = 0; ring < 3; ring++) {
      ctx.strokeStyle = ['#e4d4ff', '#b18cff', '#8b5cf6'][ring];
      ctx.lineWidth = s * (0.13 - ring * 0.03);
      ctx.beginPath();
      for (let a = 0; a <= Math.PI * 3.4; a += 0.12) {
        const rad = s * 0.08 + a * s * 0.085 + ring * s * 0.05;
        const x = Math.cos(a + ring * 0.7) * rad, y = Math.sin(a + ring * 0.7) * rad * 0.86 - s * 0.08;
        if (a === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(228,212,255,.9)'; ctx.lineWidth = s * 0.06;
    [-0.52, 0.05, 0.58].forEach((yy, i) => {
      ctx.beginPath(); ctx.moveTo(-s * 0.95, s * yy);
      ctx.quadraticCurveTo(-s * 0.4, s * (yy - 0.16), s * (0.1 + i * 0.22), s * yy); ctx.stroke();
    });
  }
  ctx.restore();
}
function paintCardArt(canvas, card) {
  const W = canvas.width, H = canvas.height, ctx = canvas.getContext('2d');
  const suit = SUITS[card.suit], r = localRng(hashSeed(card.id));
  // sky wash per suit
  const g = ctx.createLinearGradient(0, 0, 0, H);
  const skies = { rain: ['#0f2c52', '#2e6db8', '#9fd4f5'], ember: ['#2a0e2e', '#93355a', '#f08a3c'],
    root: ['#0e2e22', '#2e7a4a', '#b8e6a0'], gale: ['#1c1140', '#5a3a9e', '#c9b0f5'] };
  const c = skies[card.suit];
  g.addColorStop(0, c[0]); g.addColorStop(0.58, c[1]); g.addColorStop(1, c[2]);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // stars / motes
  ctx.fillStyle = 'rgba(255,255,255,.8)';
  for (let i = 0; i < 26; i++) { ctx.globalAlpha = 0.25 + r() * 0.65; const s = 1 + r() * 2.2; ctx.fillRect(r() * W, r() * H * 0.55, s, s); }
  ctx.globalAlpha = 1;
  // sun / moon disc whose height rises with rank
  const sunY = H * (0.46 - card.rank * 0.016), sunX = W * (0.3 + r() * 0.4);
  const sg = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, W * 0.42);
  sg.addColorStop(0, 'rgba(255,246,200,.95)'); sg.addColorStop(0.3, 'rgba(255,230,160,.42)'); sg.addColorStop(1, 'rgba(255,230,160,0)');
  ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(sunX, sunY, W * 0.42, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#fff3c4'; ctx.beginPath(); ctx.arc(sunX, sunY, W * 0.11, 0, 6.29); ctx.fill();
  // island + volcano silhouette, unique ridge per card
  ctx.fillStyle = 'rgba(10,16,38,.88)'; ctx.beginPath(); ctx.moveTo(0, H);
  let y = H * 0.78;
  for (let x = 0; x <= W; x += W / 7) { y = H * (0.7 + r() * 0.14); ctx.lineTo(x, y); }
  ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  const vx = W * (0.22 + r() * 0.56), vy = H * (0.52 + r() * 0.1);
  ctx.fillStyle = 'rgba(16,22,50,.95)'; ctx.beginPath();
  ctx.moveTo(vx - W * 0.3, H * 0.86); ctx.lineTo(vx - W * 0.045, vy); ctx.lineTo(vx + W * 0.045, vy); ctx.lineTo(vx + W * 0.3, H * 0.86);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ff7a2e'; ctx.beginPath(); ctx.ellipse(vx, vy, W * 0.05, H * 0.012, 0, 0, 6.29); ctx.fill();
  // terraced field stripes
  for (let i = 0; i < 3; i++) {
    ctx.strokeStyle = 'rgba(190,240,255,' + (0.32 - i * 0.08) + ')'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, H * (0.84 + i * 0.05));
    ctx.quadraticCurveTo(W / 2, H * (0.8 + i * 0.05), W, H * (0.84 + i * 0.05)); ctx.stroke();
  }
  // the great suit motif, scaled by rank tier
  const tier = card.rank >= 11 ? 1.18 : card.rank >= 7 ? 1.0 : 0.84;
  ctx.save();
  ctx.shadowColor = suit.color; ctx.shadowBlur = card.rank >= 11 ? 26 : 12;
  drawSuitMotif(ctx, card.suit, W / 2, H * 0.42, W * 0.3 * tier, r);
  ctx.restore();
  // rank pips arc (count = rank, capped visual at 13)
  ctx.fillStyle = suit.light;
  const pips = Math.min(card.rank, 13);
  for (let i = 0; i < pips; i++) {
    const a = Math.PI * (0.14 + 0.72 * (pips === 1 ? 0.5 : i / (pips - 1)));
    const px = W / 2 + Math.cos(a) * W * 0.44, py = H * 0.42 + Math.sin(a) * H * 0.3;
    ctx.beginPath(); ctx.arc(px, py, card.rank >= 11 ? 3.4 : 2.6, 0, 6.29); ctx.fill();
  }
  // royal crown for Q/K/star
  if (card.rank >= 11) {
    ctx.fillStyle = '#ffd968'; ctx.strokeStyle = '#8a5a08'; ctx.lineWidth = 2;
    const cx = W / 2, cy = H * 0.13, w = W * 0.17, h = H * 0.055;
    ctx.beginPath();
    ctx.moveTo(cx - w, cy + h); ctx.lineTo(cx - w, cy - h * 0.4); ctx.lineTo(cx - w * 0.45, cy + h * 0.25);
    ctx.lineTo(cx, cy - h); ctx.lineTo(cx + w * 0.45, cy + h * 0.25); ctx.lineTo(cx + w, cy - h * 0.4); ctx.lineTo(cx + w, cy + h);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  // inner frame
  ctx.strokeStyle = 'rgba(255,243,214,.65)'; ctx.lineWidth = 3;
  ctx.strokeRect(5, 5, W - 10, H - 10);
}
function buildCardEl(card, opts) {
  opts = opts || {};
  const el = document.createElement('div');
  el.className = 'card suit-' + card.suit + (opts.mini ? ' mini' : '');
  el.dataset.cardId = card.id;
  const suit = SUITS[card.suit];
  const canvas = document.createElement('canvas');
  canvas.className = 'art'; canvas.width = 248; canvas.height = 352;
  paintCardArt(canvas, card);
  el.appendChild(canvas);
  const corner = document.createElement('div'); corner.className = 'corner';
  corner.innerHTML = '<div class="rank" style="color:' + suit.deep + '">' + RANK_LABEL[card.rank - 1] + '</div>' +
    '<div class="suit-glyph" style="color:' + suit.color + '">' + suit.glyph + '</div>';
  el.appendChild(corner);
  const cost = document.createElement('div'); cost.className = 'cost'; cost.title = 'Storm Charge cost';
  cost.textContent = card.cost; el.appendChild(cost);
  const power = document.createElement('div'); power.className = 'power';
  power.textContent = '⚔' + card.power; el.appendChild(power);
  const plate = document.createElement('div'); plate.className = 'nameplate';
  let nameFs = opts.mini ? (card.name.length > 16 ? 6 : card.name.length > 12 ? 6.8 : card.name.length > 10 ? 7.6 : 8.5)
    : (card.name.length > 17 ? 9.2 : card.name.length > 14 ? 10.4 : card.name.length > 11 ? 11.4 : 12.5);
  if (opts.small) nameFs = Math.round(nameFs * 0.82 * 10) / 10;
  plate.innerHTML = '<div class="cname" style="font-size:' + nameFs + 'px">' + card.name + '</div><div class="ceffect">' +
    suit.name + ' · ' + card.effect + '</div>';
  el.appendChild(plate);
  el.title = card.name + ' — ' + suit.name + ' ' + RANK_LABEL[card.rank - 1] + ', cost ' + card.cost + ', power ' + card.power + ' (' + card.effect + ')';
  return el;
}

/* ---------------- portraits (procedural faces per rival) ---------------- */
function paintPortrait(canvas, rival, isPlayer) {
  const ctx = canvas.getContext('2d'), W = canvas.width, H = canvas.height;
  const hue = isPlayer ? 42 : rival.hue;
  const g = ctx.createRadialGradient(W / 2, H * 0.38, 6, W / 2, H / 2, W * 0.72);
  g.addColorStop(0, 'hsl(' + hue + ',72%,62%)'); g.addColorStop(1, 'hsl(' + hue + ',68%,26%)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const r = localRng(hashSeed(isPlayer ? 'player' : rival.name));
  ctx.fillStyle = 'rgba(255,255,255,.55)';
  for (let i = 0; i < 14; i++) { ctx.globalAlpha = 0.2 + r() * 0.5; ctx.fillRect(r() * W, r() * H * 0.5, 2, 2); }
  ctx.globalAlpha = 1;
  // shoulders / robe
  ctx.fillStyle = 'hsl(' + hue + ',55%,22%)';
  ctx.beginPath(); ctx.ellipse(W / 2, H * 1.06, W * 0.42, H * 0.42, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#ffd968';
  ctx.beginPath(); ctx.moveTo(W / 2 - 7, H * 0.78); ctx.lineTo(W / 2 + 7, H * 0.78); ctx.lineTo(W / 2, H * 0.98); ctx.closePath(); ctx.fill();
  // face
  ctx.fillStyle = isPlayer ? '#f2c79b' : 'hsl(' + ((hue + 28) % 360) + ',58%,72%)';
  ctx.beginPath(); ctx.ellipse(W / 2, H * 0.47, W * 0.235, H * 0.27, 0, 0, 6.29); ctx.fill();
  // eyes + brows + mouth (expression by skill: later rivals sterner)
  const stern = isPlayer ? 0 : rival.skill;
  ctx.fillStyle = '#241a10';
  [-1, 1].forEach(s => {
    ctx.beginPath(); ctx.ellipse(W / 2 + s * W * 0.095, H * 0.46, W * 0.032, H * 0.038, 0, 0, 6.29); ctx.fill();
    ctx.strokeStyle = '#241a10'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(W / 2 + s * W * 0.15, H * (0.4 - stern * 0.012));
    ctx.lineTo(W / 2 + s * W * 0.045, H * (0.4 + stern * 0.03));
    ctx.stroke();
  });
  ctx.strokeStyle = '#7a4a2a'; ctx.lineWidth = 3.2;
  ctx.beginPath();
  if (stern > 0.7) { ctx.moveTo(W * 0.43, H * 0.63); ctx.lineTo(W * 0.57, H * 0.63); }
  else ctx.arc(W / 2, H * 0.57, W * 0.085, 0.25, Math.PI - 0.25);
  ctx.stroke();
  // blush
  ctx.fillStyle = 'rgba(255,120,110,.4)';
  [-1, 1].forEach(s => { ctx.beginPath(); ctx.ellipse(W / 2 + s * W * 0.16, H * 0.56, W * 0.05, H * 0.032, 0, 0, 6.29); ctx.fill(); });
  // hats / hair per rival
  const hat = isPlayer ? 'straw' : rival.hat;
  ctx.lineCap = 'round';
  if (hat === 'straw' || hat === 'umbrella' || hat === 'leaves') {
    ctx.fillStyle = hat === 'leaves' ? '#2e8b3a' : hat === 'umbrella' ? '#2e9be6' : '#e8c96a';
    ctx.beginPath(); ctx.ellipse(W / 2, H * 0.3, W * 0.42, H * 0.1, 0, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 2;
    for (let i = -3; i <= 3; i++) { ctx.beginPath(); ctx.moveTo(W / 2, H * 0.2); ctx.lineTo(W / 2 + i * W * 0.12, H * 0.31); ctx.stroke(); }
  } else if (hat === 'horns') {
    ctx.strokeStyle = '#f5ecd7'; ctx.lineWidth = 7;
    [-1, 1].forEach(s => { ctx.beginPath(); ctx.moveTo(W / 2 + s * W * 0.2, H * 0.3); ctx.quadraticCurveTo(W / 2 + s * W * 0.44, H * 0.24, W / 2 + s * W * 0.4, H * 0.05); ctx.stroke(); });
    ctx.fillStyle = '#3a2a12'; ctx.beginPath(); ctx.ellipse(W / 2, H * 0.28, W * 0.25, H * 0.11, 0, Math.PI, 0); ctx.fill();
  } else if (hat === 'kite') {
    ctx.fillStyle = '#8b5cf6'; ctx.beginPath();
    ctx.moveTo(W / 2, H * 0.02); ctx.lineTo(W * 0.78, H * 0.24); ctx.lineTo(W / 2, H * 0.34); ctx.lineTo(W * 0.22, H * 0.24);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#ffd968'; ctx.lineWidth = 2.4; ctx.stroke();
  } else if (hat === 'mask') {
    ctx.fillStyle = '#241a3a'; ctx.beginPath(); ctx.ellipse(W / 2, H * 0.46, W * 0.24, H * 0.13, 0, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#ffd968';
    [-1, 1].forEach(s => { ctx.beginPath(); ctx.ellipse(W / 2 + s * W * 0.095, H * 0.46, W * 0.045, H * 0.03, 0, 0, 6.29); ctx.fill(); });
    ctx.fillStyle = '#4b2a7a'; ctx.beginPath(); ctx.ellipse(W / 2, H * 0.26, W * 0.27, H * 0.13, 0, Math.PI, 0); ctx.fill();
  } else if (hat === 'crown') {
    ctx.fillStyle = '#ffd968'; ctx.strokeStyle = '#8a5a08'; ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(W * 0.27, H * 0.3); ctx.lineTo(W * 0.27, H * 0.1); ctx.lineTo(W * 0.4, H * 0.22);
    ctx.lineTo(W * 0.5, H * 0.04); ctx.lineTo(W * 0.6, H * 0.22); ctx.lineTo(W * 0.73, H * 0.1); ctx.lineTo(W * 0.73, H * 0.3);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ff5e4d'; ctx.beginPath(); ctx.arc(W / 2, H * 0.24, 5, 0, 6.29); ctx.fill();
  }
}

/* ---------------- counter wheel (SVG, highlights ward + its counter) ---------------- */
function renderWheel(wardSuit, weatherSuit) {
  const pos = { rain: [84, 22], ember: [146, 84], root: [84, 146], gale: [22, 84] };
  let svg = '<svg viewBox="0 0 168 168" width="168" height="168" role="img" aria-label="Counter wheel">';
  // arrows along the wheel: rain->ember->root->gale->rain
  const order = ['rain', 'ember', 'root', 'gale'];
  for (let i = 0; i < 4; i++) {
    const a = pos[order[i]], b = pos[order[(i + 1) % 4]];
    const mx = (a[0] + b[0]) / 2 + (84 - (a[0] + b[0]) / 2) * -0.34;
    const my = (a[1] + b[1]) / 2 + (84 - (a[1] + b[1]) / 2) * -0.34;
    svg += '<path d="M' + a[0] + ' ' + a[1] + ' Q' + mx.toFixed(0) + ' ' + my.toFixed(0) + ' ' + b[0] + ' ' + b[1] +
      '" fill="none" stroke="' + SUITS[order[i]].color + '" stroke-width="4" stroke-linecap="round" opacity=".85"/>';
    const ang = Math.atan2(b[1] - my, b[0] - mx);
    const hx = b[0] - Math.cos(ang) * 30, hy = b[1] - Math.sin(ang) * 30;
    svg += '<path d="M' + hx.toFixed(0) + ' ' + hy.toFixed(0) + ' l' + (-Math.cos(ang - 0.45) * 13).toFixed(1) + ' ' + (-Math.sin(ang - 0.45) * 13).toFixed(1) +
      ' M' + hx.toFixed(0) + ' ' + hy.toFixed(0) + ' l' + (-Math.cos(ang + 0.45) * 13).toFixed(1) + ' ' + (-Math.sin(ang + 0.45) * 13).toFixed(1) +
      '" stroke="' + SUITS[order[i]].color + '" stroke-width="4" stroke-linecap="round" fill="none"/>';
  }
  svg += '<text x="84" y="80" text-anchor="middle" font-size="11.5" font-weight="800" fill="#c9d4ff">COUNTER</text>' +
         '<text x="84" y="95" text-anchor="middle" font-size="11.5" font-weight="800" fill="#c9d4ff">WHEEL</text>';
  for (const s of order) {
    const [x, y] = pos[s], suit = SUITS[s];
    const isWard = wardSuit === s, isCounter = wardSuit && counterOf(wardSuit) === s, isWeather = weatherSuit === s;
    svg += '<circle cx="' + x + '" cy="' + y + '" r="' + (isWard || isCounter ? 27 : 24) + '" fill="' + suit.deep +
      '" stroke="' + (isCounter ? '#ffd968' : isWard ? '#ff5e4d' : suit.color) + '" stroke-width="' + (isWard || isCounter ? 4.5 : 2.5) + '"/>';
    svg += '<text x="' + x + '" y="' + (y + 1) + '" text-anchor="middle" font-size="19">' + suit.glyph + '</text>';
    svg += '<text x="' + x + '" y="' + (y + 16) + '" text-anchor="middle" font-size="9.5" font-weight="900" fill="#fff">' + suit.name + '</text>';
    if (isWeather) svg += '<text x="' + x + '" y="' + (y - 30) + '" text-anchor="middle" font-size="13">☀</text>';
    if (isCounter) svg += '<text x="' + x + '" y="' + (y - 32) + '" text-anchor="middle" font-size="11" font-weight="900" fill="#ffd968">+50%</text>';
  }
  svg += '</svg>';
  $('wheel').innerHTML = svg;
}

/* ---------------- game state ---------------- */
const G = {
  screen: 'title',
  campaign: { island: 0, relics: [], score: 0, wins: 0, started: false },
  duel: null,
  paused: false,
};
function hasRelic(id) { return G.campaign.relics.includes(id); }
function currentWeather() { return G.duel ? WEATHERS[G.duel.weatherIdx % 4] : WEATHERS[0]; }
function currentWeatherKey() { return G.screen === 'duel' && G.duel ? currentWeather().key : 'storm'; }
const sleep = ms => new Promise(res => setTimeout(res, ms));

function showScreen(name) {
  G.screen = name;
  for (const s of ['title', 'map', 'draft', 'duel', 'end'])
    $('screen-' + s).classList.toggle('hidden', s !== name);
  ambientMode = name === 'duel' ? 'storm' : 'calm';
}
let toastTimer = 0;
function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.classList.remove('hidden');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.add('hidden'), 2600);
}
function bigBanner(msg) {
  const b = $('big-banner'); b.textContent = msg;
  b.classList.remove('hidden');
  b.style.animation = 'none'; void b.offsetWidth; b.style.animation = '';
  setTimeout(() => b.classList.add('hidden'), 1500);
}
function floatNum(anchorEl, text, color, size) {
  const r = anchorEl.getBoundingClientRect(), s = stageRect();
  const el = document.createElement('div');
  el.className = 'float-num'; el.textContent = text;
  el.style.color = color; if (size) el.style.fontSize = size + 'px';
  el.style.left = ((r.left + r.width / 2 - s.left) / stageScale - 40) + 'px';
  el.style.top = ((r.top + r.height / 2 - s.top) / stageScale - 20) + 'px';
  $('stage').appendChild(el);
  setTimeout(() => el.remove(), 1200);
}
function log(msg) { $('log-line').innerHTML = msg; }

/* ---------------- campaign flow ---------------- */
function newCampaign() {
  G.campaign = { island: 0, relics: [], score: 0, wins: 0, started: true };
  saveCampaign(); showMap();
}
function saveCampaign() {
  save.campaign = G.campaign.started ? { island: G.campaign.island, relics: G.campaign.relics.slice(), score: G.campaign.score, wins: G.campaign.wins } : null;
  if (G.campaign.island > save.bestIsland) save.bestIsland = G.campaign.island;
  if (G.campaign.score > save.bestScore) save.bestScore = G.campaign.score;
  persist(); refreshTitle();
}
function refreshTitle() {
  const c = save.campaign;
  $('btn-continue').classList.toggle('hidden', !c);
  if (c) $('continue-island').textContent = (c.island + 1) + ' of 6';
  const bits = [];
  if (save.crowns) bits.push('👑 Harvest crowns: ' + save.crowns);
  if (save.bestIsland) bits.push('🏝 Furthest island: ' + Math.min(6, save.bestIsland + 1) + ' / 6');
  if (save.bestScore) bits.push('⭐ Best score: ' + save.bestScore);
  $('title-best').textContent = bits.join('   ·   ');
}
function relicChips(el) {
  el.innerHTML = G.campaign.relics.map(id => {
    const r = RELICS.find(x => x.id === id);
    return '<span class="relic-chip" title="' + r.desc + '">' + r.icon + ' ' + r.name + '</span>';
  }).join('');
}
function showMap() {
  showScreen('map');
  paintBackground(null, 'storm');
  const wrap = $('map-islands'); wrap.innerHTML = '';
  RIVALS.forEach((rival, i) => {
    const d = document.createElement('div');
    d.className = 'island' + (i < G.campaign.island ? ' done' : i === G.campaign.island ? ' next' : ' locked');
    d.style.animationDelay = (i * 0.07) + 's';
    const art = document.createElement('div'); art.className = 'isl-art';
    const cv = document.createElement('canvas'); cv.width = 208; cv.height = 208;
    paintPortrait(cv, rival, false); art.appendChild(cv); d.appendChild(art);
    const meta = document.createElement('div');
    meta.innerHTML = '<div class="isl-num">ISLAND ' + (i + 1) + ' / 6</div>' +
      '<div class="isl-name">' + rival.name + '</div>' +
      '<div class="isl-title">' + rival.title + '</div>' +
      '<div class="isl-life">🏺 Granary ' + rival.life + ' · favours ' + SUITS[rival.suit].glyph + ' ' + SUITS[rival.suit].name + '</div>' +
      '<div class="isl-ability" title="' + rival.ability.desc + '">' + rival.ability.icon + ' ' + rival.ability.name + '</div>';
    d.appendChild(meta);
    if (i === G.campaign.island) { d.style.cursor = 'pointer'; d.title = 'Click to duel ' + rival.name; d.addEventListener('click', () => startDuel(i)); }
    wrap.appendChild(d);
  });
  relicChips($('map-relics'));
  $('map-stats').textContent = '⭐ Score ' + G.campaign.score + '   ·   🏆 Duels won ' + G.campaign.wins + ' / 6';
  $('map-next-name').textContent = RIVALS[G.campaign.island] ? RIVALS[G.campaign.island].name : '';
  $('btn-map-duel').disabled = !RIVALS[G.campaign.island];
}
function showDraft() {
  showScreen('draft');
  paintBackground(null, 'dawn');
  const owned = new Set(G.campaign.relics);
  const pool = shuffle(RELICS.filter(r => !owned.has(r.id)).slice());
  const offer = pool.slice(0, 3);
  $('draft-title').textContent = '🏆 Victory on Island ' + G.campaign.island + ' — draft a relic';
  $('draft-sub').textContent = 'Choose one boon before sailing to Island ' + (G.campaign.island + 1) + '. It stays with you for the rest of the campaign.';
  const wrap = $('draft-cards'); wrap.innerHTML = '';
  offer.forEach((relic, i) => {
    const d = document.createElement('div');
    d.className = 'relic-card'; d.style.animationDelay = (i * 0.1) + 's';
    d.innerHTML = '<div class="relic-icon">' + relic.icon + '</div><div class="relic-name">' + relic.name +
      '</div><div class="relic-kind">' + relic.kind + '</div><div class="relic-desc">' + relic.desc +
      '</div><div class="relic-key">Press ' + (i + 1) + ' or click to draft</div>';
    d.addEventListener('click', () => draftPick(relic));
    wrap.appendChild(d);
  });
  G.draftOffer = offer;
  relicChips($('draft-owned'));
  const next = RIVALS[G.campaign.island];
  $('draft-foot').innerHTML = next
    ? '⛵ Next island: <b>' + next.name + '</b> — ' + next.title + ' · 🏺 ' + next.life + ' · favours ' +
      SUITS[next.suit].glyph + ' ' + SUITS[next.suit].name + ' · ' + next.ability.icon + ' <b>' + next.ability.name +
      '</b> (' + next.ability.desc + '). Draft against that sky.'
    : '';
}
function draftPick(relic) {
  ensureAudio(); SFX.combo(3);
  G.campaign.relics.push(relic.id);
  toast(relic.icon + ' Drafted: ' + relic.name);
  spawnParticles(640, 380, 70, '#ffd968', 340, 1.1, 4.5);
  saveCampaign();
  setTimeout(showMap, 650);
}
function showEnd(victory, text) {
  showScreen('end');
  $('screen-end').classList.toggle('defeat', !victory);
  paintBackground(null, victory ? 'dawn' : 'defeat');
  $('end-kicker').textContent = victory ? 'THE HARVEST IS YOURS' : 'THE STORM TAKES THE FIELD';
  $('end-title').textContent = victory ? 'VICTORY' : 'DEFEAT';
  $('end-text').textContent = text;
  const d = G.duel;
  $('end-stats').innerHTML =
    '<div class="stat-box"><div class="sv">' + G.campaign.score + '</div><div class="sl">Final score</div></div>' +
    '<div class="stat-box"><div class="sv">' + G.campaign.wins + ' / 6</div><div class="sl">Duels won</div></div>' +
    '<div class="stat-box"><div class="sv">' + (d ? d.round : 0) + '</div><div class="sl">Rounds (last duel)</div></div>' +
    '<div class="stat-box"><div class="sv">' + Math.max(save.bestScore, G.campaign.score) + '</div><div class="sl">Best score</div></div>';
  relicChips($('end-relics'));
  const recap = $('end-recap'); recap.innerHTML = '';
  RIVALS.forEach((rival, i) => {
    const cell = document.createElement('div');
    cell.className = 'recap-cell ' + (i < G.campaign.wins ? 'won' : victory ? 'won' : i === G.campaign.island ? 'fell' : 'locked');
    const cv = document.createElement('canvas'); cv.width = 104; cv.height = 104;
    paintPortrait(cv, rival, false); cell.appendChild(cv);
    const cap = document.createElement('div'); cap.className = 'recap-cap';
    cap.textContent = (i < G.campaign.wins || victory ? '✓ ' : i === G.campaign.island ? '✗ ' : '· ') + rival.name;
    cell.appendChild(cap); recap.appendChild(cell);
  });
  $('btn-end-primary').textContent = victory ? '▶ Play Again — New Campaign' : '↻ Retry Island ' + (G.campaign.island + 1);
  if (victory) { SFX.win(); for (let i = 0; i < 5; i++) setTimeout(() => spawnParticles(240 + i * 200, 300, 60, ['#ffd968', '#6fc3ff', '#8fe388', '#ffab5e', '#cfa9ff'][i], 380, 1.3, 5), i * 180); }
  else SFX.lose();
}

/* ---------------- duel setup ---------------- */
function buildDeck(favouredSuit) {
  // a full 52-card deck; a rival's deck leans into their favoured suit with
  // extra copies of its mid-to-royal cards, so their hand really does favour it
  const deck = ALL_CARDS.map(c => c.id);
  if (favouredSuit)
    for (let rank = 8; rank <= 13; rank++) deck.push(favouredSuit + '-' + rank);
  return shuffle(deck);
}
const SHIELD_CAP = 14;
function gainShield(side, amount) {
  const gained = Math.max(0, Math.min(SHIELD_CAP - side.shield, amount));
  side.shield += gained;
  return gained;
}
function decayShield(side) { // shields halve at the start of their owner's turn
  const lost = side.shield - Math.floor(side.shield / 2);
  side.shield -= lost;
  return lost;
}
function stormSurge() { // from round 7 the storm itself starts dealing damage
  const d = G.duel;
  return d && d.round >= 7 ? (d.round - 6) * 2 : 0;
}
function realDamage(card, power, isPlayer) {
  // the damage a card actually deals: Gale strikes at 85%, Storm Surge adds on top
  let dmg = card.suit === 'gale' ? Math.max(1, Math.round(power * 0.85)) : power;
  if (!isPlayer && card.suit === 'gale' && G.duel && G.duel.rival.id === 'pippa') dmg += 2; // Tailwind
  return dmg + stormSurge();
}
function startDuel(island) {
  ensureAudio();
  const rival = RIVALS[island];
  const maxLife = 64 + (hasRelic('granary') ? 10 : 0);
  G.duel = {
    island, rival, round: 1, weatherIdx: island % 4,
    player: { life: maxLife, maxLife, shield: hasRelic('aegis') ? 10 : 0, hand: [], deck: buildDeck(), discard: [], burn: 0, burnDmg: 0 },
    foe: { life: rival.life, maxLife: rival.life, shield: 0, hand: [], deck: buildDeck(rival.suit), discard: [], burn: 0, burnDmg: 0 },
    charge: 0, maxCharge: 3, foeCharge: 0,
    wardSuit: null,      // rival's last played suit — counter it for +50%
    playerWard: null,    // your last played suit — the rival counters it
    playedThisTurn: [], foePlayedThisTurn: [], combosAwarded: new Set(),
    suitHistory: { rain: 0, ember: 0, root: 0, gale: 0 },
    selected: 0, hintId: null, busy: false, over: false, secondWindUsed: false,
    lastPlayed: [],
  };
  const d = G.duel;
  drawCards(d.player, 5); drawCards(d.foe, 5);
  showScreen('duel');
  paintBackground(currentWeather().key);
  const rp = $('rival-portrait'); rp.innerHTML = '';
  const rc = document.createElement('canvas'); rc.width = 124; rc.height = 124; paintPortrait(rc, rival, false); rp.appendChild(rc);
  const pp = $('player-portrait'); pp.innerHTML = '';
  const pc = document.createElement('canvas'); pc.width = 124; pc.height = 124; paintPortrait(pc, null, true); pp.appendChild(pc);
  $('rival-name').textContent = rival.name;
  $('rival-title').textContent = '— ' + rival.title;
  $('rival-ability').textContent = rival.ability.icon + ' ' + rival.ability.name + ': ' + rival.ability.desc;
  $('rival-ability').title = 'Rival ability — ' + rival.ability.name + ': ' + rival.ability.desc;
  log('Island ' + (island + 1) + ': ' + rival.name + ' guards a granary of ' + rival.life + '. ' + currentWeather().name + ' — ' + currentWeather().desc + '.');
  bigBanner('⚔ ' + rival.name.toUpperCase());
  SFX.thunder(); flashScreen(0.22, '#fff3c4');
  beginPlayerTurn(true);
}
function drawCards(side, n) {
  const drawn = [];
  for (let i = 0; i < n; i++) {
    if (side.hand.length >= 8) break;
    if (!side.deck.length) { side.deck = shuffle(side.discard.splice(0)); if (!side.deck.length) break; }
    const id = side.deck.pop(); side.hand.push(id); drawn.push(id);
  }
  return drawn;
}
function weatherForRound(round) { return WEATHERS[(G.duel.island + Math.floor((round - 1) / 2)) % 4]; }

function beginPlayerTurn(first) {
  const d = G.duel; if (!d || d.over) return;
  d.weatherIdx = (d.island + Math.floor((d.round - 1) / 2)) % 4;
  d.maxCharge = Math.min(4 + (d.round - 1), 8) + (hasRelic('rod') ? 1 : 0);
  d.charge = d.maxCharge;
  d.playedThisTurn = []; d.combosAwarded = new Set(); d.hintId = null;
  $('hint-line').classList.add('hidden');
  let decayNote = '';
  if (!first) {
    const decayed = decayShield(d.player);
    if (decayed) decayNote = ' 🛡 Your shield decays by ' + decayed + ' (cap ' + SHIELD_CAP + ', halves each round).';
    const drawn = drawCards(d.player, 2 + (hasRelic('satchel') ? 1 : 0));
    if (drawn.length) SFX.draw();
    tickBurn('player');
    if (d.over) return;
  }
  paintBackground(currentWeather().key);
  renderDuel();
  if (!first) log('Round ' + d.round + ' — ' + currentWeather().name + ' (' + currentWeather().desc + ')' +
    (stormSurge() ? ' · ⛈ Storm Surge +' + stormSurge() + ' damage' : '') + '. Your move, storm-farmer.' + decayNote);
}

/* ---------------- power, damage, effects ---------------- */
function effectivePower(card, isPlayer, defenderWard) {
  const w = currentWeather();
  let base = card.power, notes = [];
  if (w.suit === card.suit) {
    const b = (isPlayer && hasRelic('compass')) || (!isPlayer && G.duel && G.duel.rival.id === 'matriarch') ? 5 : w.bonus;
    base += b; notes.push('weather +' + b);
  }
  let mult = 1;
  if (defenderWard) {
    if (counterOf(defenderWard) === card.suit) {
      mult = (isPlayer && hasRelic('wheel')) || (!isPlayer && G.duel && G.duel.rival.id === 'vex') ? 1.75 : 1.5;
      notes.push('COUNTER ×' + mult);
    }
    else if (SUITS[defenderWard].beats === card.suit) { mult = 0.7; notes.push('countered ×0.7'); }
  }
  return { power: Math.max(1, Math.round(base * mult)), mult, notes };
}
function dealDamage(targetKey, amount, sourceLabel) {
  const d = G.duel, side = targetKey === 'foe' ? d.foe : d.player;
  let remaining = amount;
  if (side.shield > 0) {
    const absorbed = Math.min(side.shield, remaining);
    side.shield -= absorbed; remaining -= absorbed;
    if (absorbed) floatNum(targetKey === 'foe' ? $('rival-bar') : $('player-bar'), '🛡 −' + absorbed, '#a8dcff', 24);
  }
  side.life -= remaining;
  if (targetKey === 'foe') {
    G.campaign.score += amount * 10;
    floatNum($('rival-bar'), '−' + amount, '#ff8a70', amount >= 16 ? 44 : 34);
    burstAt($('rival-portrait'), Math.min(46, 12 + amount * 2), '#ffab5e', 300);
    $('rival-bar').classList.remove('shake-it'); void $('rival-bar').offsetWidth; $('rival-bar').classList.add('shake-it');
  } else {
    floatNum($('player-bar'), '−' + amount, '#ff8a70', amount >= 16 ? 44 : 34);
    burstAt($('player-portrait'), Math.min(46, 12 + amount * 2), '#ff8a70', 300);
    $('player-bar').classList.remove('shake-it'); void $('player-bar').offsetWidth; $('player-bar').classList.add('shake-it');
    if (hasRelic('thorns') && remaining > 0 && !d.over) {
      d.foe.life -= 2; G.campaign.score += 20;
      floatNum($('rival-bar'), '🌵 −2', '#8fe388', 24);
    }
    if (side.life <= 0 && hasRelic('secondwind') && !d.secondWindUsed) {
      d.secondWindUsed = true; side.life = 1;
      bigBanner('🍃 SECOND WIND!'); SFX.heal();
      log('Second Wind! The gale refuses to let your granary fall — you stand at 1 life.');
    }
  }
  if (amount >= 14) { screenShake(9); hitStop(80); flashScreen(0.14, '#ffb37a'); }
  else if (amount >= 8) screenShake(5);
  SFX.hit(amount >= 14);
  checkDuelEnd();
  return remaining;
}
function tickBurn(who) {
  const d = G.duel, side = who === 'foe' ? d.foe : d.player;
  if (side.burn > 0) {
    side.burn--;
    log('🔥 Burn ticks on ' + (who === 'foe' ? d.rival.name : 'you') + ' for ' + side.burnDmg + '.');
    dealDamage(who, side.burnDmg, 'burn');
    renderDuel();
  }
}
function applyCard(card, isPlayer) {
  const d = G.duel;
  const me = isPlayer ? d.player : d.foe, foeSide = isPlayer ? d.foe : d.player;
  const ward = isPlayer ? d.wardSuit : d.playerWard;
  const { power, mult, notes } = effectivePower(card, isPlayer, ward);
  const who = isPlayer ? 'You play' : d.rival.name + ' plays';
  let msg = who + ' <b>' + card.name + '</b> (' + SUITS[card.suit].name + ' ' + RANK_LABEL[card.rank - 1] + ', power ' + power +
    (notes.length ? ' — ' + notes.join(', ') : '') + '). ';
  if (mult > 1) { SFX.counter(); bigBanner('COUNTER! ×' + mult); }
  const surge = stormSurge();
  if (card.suit === 'ember') {
    const dmg = realDamage(card, power, isPlayer);
    msg += 'It burns for <b>' + dmg + '</b>' + (surge ? ' (⛈ Surge +' + surge + ')' : '') + '.';
    dealDamage(isPlayer ? 'foe' : 'player', dmg, card.name);
    if (card.rank >= 8 && !d.over) {
      foeSide.burn = isPlayer && hasRelic('emberheart') ? 3 : 2;
      foeSide.burnDmg = (isPlayer && hasRelic('emberheart') ? 3 : 2) + (!isPlayer && d.rival.id === 'bram' ? 1 : 0);
      msg += ' 🔥 Burn set (' + foeSide.burnDmg + '/round' + (!isPlayer && d.rival.id === 'bram' ? ', Kiln Heart +1' : '') + ').';
    }
  } else if (card.suit === 'gale') {
    const dmg = realDamage(card, power, isPlayer);
    msg += 'The gust strikes for <b>' + dmg + '</b>' + (surge ? ' (⛈ Surge +' + surge + ')' : '') +
      (!isPlayer && d.rival.id === 'pippa' ? ' (🪁 Tailwind +2)' : '') + '.';
    dealDamage(isPlayer ? 'foe' : 'player', dmg, card.name);
    if (card.rank >= 5 && !d.over) { drawCards(me, 1); msg += ' Draw a card.'; SFX.draw(); }
  } else if (card.suit === 'rain') {
    const heal = Math.round(power * 0.6);
    let shieldWant = Math.round(power * 0.55);
    if (!isPlayer && d.rival.id === 'sinta') shieldWant += 4; // Monsoon Mother
    const healed = Math.min(me.maxLife - me.life, heal);
    me.life += healed;
    const shield = gainShield(me, shieldWant);
    msg += 'Rain restores <b>' + healed + '</b> life, +' + shield + ' shield' +
      (shield < shieldWant ? ' (cap ' + SHIELD_CAP + ')' : '') + '.';
    floatNum(isPlayer ? $('player-bar') : $('rival-bar'), '+' + healed + ' 💧', '#8fe388', 30);
    burstAt(isPlayer ? $('player-portrait') : $('rival-portrait'), 26, '#6fc3ff', 200);
    SFX.heal();
    if (isPlayer) G.campaign.score += healed * 4;
  } else { // root
    let shieldWant = power;
    if (!isPlayer && d.rival.id === 'mahesa') shieldWant += 4; // Deep Roots
    const gained = gainShield(me, shieldWant);
    msg += 'Roots raise <b>' + gained + '</b> shield' + (gained < shieldWant ? ' (cap ' + SHIELD_CAP + ')' : '') + '.';
    floatNum(isPlayer ? $('player-bar') : $('rival-bar'), '+' + gained + ' 🛡', '#a8dcff', 30);
    burstAt(isPlayer ? $('player-portrait') : $('rival-portrait'), 26, '#8fe388', 200);
    SFX.shield();
    if (card.rank >= 7 && !d.over) { drawCards(me, 1); msg += ' Draw a card.'; SFX.draw(); }
  }
  if (isPlayer) { d.wardSuit = d.wardSuit; d.playerWard = card.suit; d.suitHistory[card.suit]++; }
  else d.wardSuit = card.suit;
  log(msg);
  return power;
}
function comboDamageFor(playedIds, card, awarded) {
  // combo damage that playing `card` after `playedIds` would newly trigger
  const played = playedIds.map(cardById).concat(card);
  const ranks = played.map(c => c.rank), suits = played.map(c => c.suit);
  let dmg = 0;
  for (const r of new Set(ranks)) {
    const n = ranks.filter(x => x === r).length;
    if (n >= 3 && !awarded.has('trio' + r)) dmg += 9;
    else if (n === 2 && !awarded.has('pair' + r)) dmg += 4;
  }
  const uniq = [...new Set(ranks)].sort((a, b) => a - b);
  for (let i = 0; i + 2 < uniq.length; i++)
    if (uniq[i + 1] === uniq[i] + 1 && uniq[i + 2] === uniq[i] + 2 && !awarded.has('run' + uniq[i])) dmg += 7;
  for (const s of SUIT_ORDER) {
    const n = suits.filter(x => x === s).length;
    if (n === 2 && !awarded.has('kindred' + s)) dmg += 3;
    if (n >= 3 && !awarded.has('flush' + s)) dmg += 10;
  }
  return dmg;
}
function checkCombos(isPlayer) {
  const d = G.duel;
  const played = (isPlayer ? d.playedThisTurn : d.foePlayedThisTurn).map(cardById);
  if (played.length < 2 || d.over) return;
  const awarded = isPlayer ? d.combosAwarded : d.foeCombosAwarded;
  const ranks = played.map(c => c.rank), suits = played.map(c => c.suit);
  const fire = (key, label, dmg, draw) => {
    if (awarded.has(key)) return;
    awarded.add(key);
    bigBanner('✨ ' + label + ' +' + dmg);
    SFX.combo(awarded.size);
    spawnParticles(640, 400, 60, '#ffd968', 360, 1, 4.5);
    G.campaign.score += isPlayer ? 150 : 0;
    log('✨ <b>' + label + ' combo!</b> ' + (isPlayer ? 'The rival' : 'You') + ' take ' + dmg + ' combo damage' + (draw ? ' and ' + (isPlayer ? 'you draw' : 'the rival draws') + ' a card' : '') + '.');
    dealDamage(isPlayer ? 'foe' : 'player', dmg, label);
    if (draw && !d.over) drawCards(isPlayer ? d.player : d.foe, 1);
  };
  for (const r of new Set(ranks)) {
    const n = ranks.filter(x => x === r).length;
    if (n >= 3) fire('trio' + r, 'TRIO of ' + RANK_LABEL[r - 1] + 's', 9);
    else if (n === 2) fire('pair' + r, 'PAIR of ' + RANK_LABEL[r - 1] + 's', 4);
  }
  const uniq = [...new Set(ranks)].sort((a, b) => a - b);
  for (let i = 0; i + 2 < uniq.length; i++)
    if (uniq[i + 1] === uniq[i] + 1 && uniq[i + 2] === uniq[i] + 2)
      fire('run' + uniq[i], 'RUN ' + RANK_LABEL[uniq[i] - 1] + '-' + RANK_LABEL[uniq[i + 1] - 1] + '-' + RANK_LABEL[uniq[i + 2] - 1], 7, true);
  for (const s of SUIT_ORDER) {
    const n = suits.filter(x => x === s).length;
    if (n === 2) fire('kindred' + s, SUITS[s].name + ' KINDRED', 3);
    if (n >= 3) fire('flush' + s, SUITS[s].name + ' FLUSH', 10);
  }
}
function checkDuelEnd() {
  const d = G.duel;
  if (!d || d.over) return;
  if (d.foe.life <= 0) {
    d.over = true; d.foe.life = 0;
    G.campaign.wins++; G.campaign.score += 500 + d.player.life * 15;
    const finalIsland = d.island >= RIVALS.length - 1;
    G.campaign.island = Math.min(RIVALS.length, d.island + 1);
    if (finalIsland) { save.crowns++; }
    saveCampaign();
    setTimeout(() => {
      if (finalIsland) showEnd(true, 'The Storm Matriarch bows, and the Last Hurricane turns to gentle rain over your fields. ' +
        'Six islands, six granaries, one harvest crown — yours. You win THUNDERHARVEST!');
      else showDraft();
    }, 1400);
    bigBanner('🏆 DUEL WON!');
    SFX.win();
    spawnParticles(640, 360, 130, '#ffd968', 460, 1.4, 5);
    flashScreen(0.25, '#fff3c4');
  } else if (d.player.life <= 0) {
    d.over = true; d.player.life = 0;
    saveCampaign();
    setTimeout(() => showEnd(false, d.rival.name + ' empties your granary on Island ' + (d.island + 1) +
      '. The field lies flat — but your relics, score and campaign survive. Retry the island: vary your suits, ' +
      'counter the ward, and hold cards for the weather that favours them. Game over… this time. You lose the duel, not the harvest.'),
      1400);
    bigBanner('💀 GRANARY FALLEN');
    SFX.lose(); screenShake(14); flashScreen(0.3, '#ff8a70');
  }
}

/* ---------------- playing cards ---------------- */
function playPlayerCard(index) {
  const d = G.duel;
  if (!d || d.busy || d.over || G.screen !== 'duel' || G.paused) return;
  const id = d.player.hand[index];
  if (!id) return;
  const card = cardById(id);
  ensureAudio();
  if (card.cost > d.charge) {
    SFX.error();
    toast('⚡ Not enough Storm Charge — ' + card.name + ' costs ' + card.cost + ', you have ' + d.charge + '.');
    const el = $('player-hand').children[index];
    if (el) { el.classList.remove('shake-it'); void el.offsetWidth; el.classList.add('shake-it'); }
    return;
  }
  d.charge -= card.cost;
  d.player.hand.splice(index, 1);
  d.player.discard.push(id);
  d.playedThisTurn.push(id);
  d.lastPlayed.push({ id, mine: true });
  d.selected = clamp(d.selected, 0, Math.max(0, d.player.hand.length - 1));
  d.hintId = null; $('hint-line').classList.add('hidden');
  SFX.play();
  burstAt($('played-zone'), 18, SUITS[card.suit].color, 240);
  applyCard(card, true);
  checkCombos(true);
  renderDuel();
}
async function endPlayerTurn() {
  const d = G.duel;
  if (!d || d.busy || d.over || G.screen !== 'duel') return;
  ensureAudio(); SFX.click();
  d.busy = true; d.hintId = null; $('hint-line').classList.add('hidden');
  renderDuel();
  await sleep(420);
  if (!d.over) await rivalTurn();
  d.busy = false;
  if (!d.over) {
    const prevWeather = currentWeather().key;
    d.round++;
    beginPlayerTurn(false);
    if (currentWeather().key !== prevWeather) {
      bigBanner(currentWeather().name.toUpperCase());
      SFX.weather();
      log('🌦 The sky turns: <b>' + currentWeather().name + '</b> — ' + currentWeather().desc + '. Next: ' + weatherForRound(d.round + 2).name + '.');
      renderDuel();
    }
  } else renderDuel();
}

/* ---------------- rival AI: adaptive, reads your suit habits ---------------- */
function playerFavouriteSuit() {
  const h = G.duel.suitHistory;
  const total = SUIT_ORDER.reduce((n, s) => n + h[s], 0);
  if (total < 3) return null;
  return SUIT_ORDER.slice().sort((a, b) => h[b] - h[a])[0];
}
function aiCardValue(card) {
  const d = G.duel, rival = d.rival;
  const { power, mult } = effectivePower(card, false, d.playerWard);
  let v = 0;
  if (card.suit === 'ember') v = realDamage(card, power, false) * 1.15 + (card.rank >= 8 ? 4 : 0);
  else if (card.suit === 'gale') v = realDamage(card, power, false) * 1.12 + (card.rank >= 5 ? 2.5 : 0);
  else if (card.suit === 'rain') {
    const missing = d.foe.maxLife - d.foe.life;
    const shieldRoom = Math.max(0, SHIELD_CAP - d.foe.shield);
    v = Math.min(missing, power * 0.6) * 1.05 + Math.min(shieldRoom, power * 0.55) * 0.72;
    if (missing <= 0) v *= 0.45; // no heal to gain at full granary
    if (d.foe.life < d.foe.maxLife * 0.4) v *= 1.5; // desperate rivals heal hard
  } else {
    const shieldRoom = Math.max(0, SHIELD_CAP - d.foe.shield);
    v = Math.min(shieldRoom, power) * 0.62 + (card.rank >= 7 ? 2.5 : 0) + (d.foe.shield < 4 ? 2 : 0);
    if (shieldRoom <= 2) v *= 0.4; // shield already near cap — wasted roots
  }
  // adaptation: answer the player's favourite suit with its counter, and counter their ward
  const fav = playerFavouriteSuit();
  if (fav && card.suit === counterOf(fav)) v += 3.2 * rival.skill + 1;
  if (d.playerWard && card.suit === counterOf(d.playerWard)) v += 2.4 * rival.skill;
  if (mult > 1) v += 3;
  // combo awareness: pair/run/flush potential with cards already played this turn
  const played = d.foePlayedThisTurn.map(cardById);
  if (played.some(c => c.rank === card.rank)) v += 4.5;
  if (played.filter(c => c.suit === card.suit).length === 1) v += 3.2; // Kindred
  if (played.filter(c => c.suit === card.suit).length === 2) v += 6;   // Flush
  if (played.some(c => Math.abs(c.rank - card.rank) === 1)) v += 2;
  v -= card.cost * 0.55; // charge efficiency
  // lethal check with REAL damage (Gale 85% + Surge): finish the player if possible
  if ((card.suit === 'ember' || card.suit === 'gale') &&
      realDamage(card, power, false) + comboDamageFor(d.foePlayedThisTurn, card, d.foeCombosAwarded || new Set()) >= d.player.life + d.player.shield) v += 60;
  // skill noise: early rivals misplay, the Matriarch barely does
  v += (rng() - 0.5) * 9 * (1.05 - rival.skill);
  return v;
}
async function rivalTurn() {
  const d = G.duel;
  d.foePlayedThisTurn = []; d.foeCombosAwarded = new Set();
  d.foeCharge = Math.min(3 + (d.round - 1), 7); // rival ramps one step behind you
  decayShield(d.foe);
  drawCards(d.foe, 2);
  tickBurn('foe');
  if (d.over) { renderDuel(); return; }
  log('⚔ ' + d.rival.name + ' takes the turn' + (playerFavouriteSuit() ? ' — reading your ' + SUITS[playerFavouriteSuit()].name + ' habit…' : '…'));
  renderDuel();
  await sleep(650);
  let guard = 0;
  while (!d.over && guard++ < 8) {
    const playable = d.foe.hand.map((id, i) => ({ id, i, card: cardById(id) })).filter(x => x.card.cost <= d.foeCharge);
    if (!playable.length) break;
    // value each card ONCE (the skill noise inside aiCardValue must not re-roll per comparison)
    playable.forEach(x => { x.value = aiCardValue(x.card); });
    playable.sort((a, b) => b.value - a.value);
    const best = playable[0];
    if (best.value < 1.2 && d.foePlayedThisTurn.length) break; // hold weak cards
    // telegraph: highlight the card about to be played
    const handEls = $('rival-hand').children;
    if (handEls[best.i]) handEls[best.i].classList.add('will-play');
    await sleep(560);
    const idx = d.foe.hand.indexOf(best.id);
    if (idx < 0) break;
    d.foeCharge -= best.card.cost;
    d.foe.hand.splice(idx, 1);
    d.foe.discard.push(best.id);
    d.foePlayedThisTurn.push(best.id);
    d.lastPlayed.push({ id: best.id, mine: false });
    SFX.play();
    burstAt($('played-zone'), 18, SUITS[best.card.suit].color, 240);
    applyCard(best.card, false);
    checkCombos(false);
    renderDuel();
    await sleep(780);
  }
  if (!d.over) log(d.rival.name + ' ends the turn. Ward suit: <b>' + (d.wardSuit ? SUITS[d.wardSuit].name : 'none') + '</b>' +
    (d.wardSuit ? ' — counter it with ' + SUITS[counterOf(d.wardSuit)].name + ' for +50%.' : '.'));
  renderDuel();
  await sleep(420);
}

/* ---------------- hint: two-ply lookahead search over your plays ---------------- */
function simulateValue(card, chargeLeft, playedIds) {
  const d = G.duel;
  const { power, mult } = effectivePower(card, true, d.wardSuit);
  const foeTotal = d.foe.life + d.foe.shield;
  const comboDmg = comboDamageFor(playedIds, card, d.combosAwarded);
  let v = 0, why = [], dmg = 0;
  if (card.suit === 'ember' || card.suit === 'gale') {
    dmg = realDamage(card, power, true); // Gale deals 85% — never promise raw power
    v += dmg * (card.suit === 'ember' ? 1.38 : 1.3);
    if (card.suit === 'ember' && card.rank >= 8) { v += 4; why.push(dmg + ' burn damage + burn-over-time'); }
    else why.push(dmg + (card.suit === 'gale' ? ' gust damage' : ' burn damage') + (card.suit === 'gale' && card.rank >= 5 ? ' + draw' : ''));
    if (card.suit === 'gale' && card.rank >= 5) v += 3;
    // race: when the rival granary is low, damage now beats value later
    if (foeTotal <= 18) { v *= foeTotal <= 10 ? 1.6 : 1.35; why.push('race — rival granary is low (' + foeTotal + ')'); }
  } else if (card.suit === 'rain') {
    const missing = d.player.maxLife - d.player.life;
    const healGain = Math.min(missing, Math.round(power * 0.6));
    const shieldGain = Math.min(Math.max(0, SHIELD_CAP - d.player.shield), Math.round(power * 0.55));
    v += healGain * 0.95 + shieldGain * 0.62;
    why.push('heal ' + healGain + ' + ' + shieldGain + ' shield');
    if (missing <= 0) { v *= 0.45; why.push('granary full — heal wasted'); }
    if (d.player.shield >= 10) { v *= 0.6; why.push('shield already thick'); }
    if (d.player.life < d.player.maxLife * 0.35 && missing > 0) { v *= 1.45; why.push('you are low!'); }
  } else { // root
    const shieldGain = Math.min(Math.max(0, SHIELD_CAP - d.player.shield), power);
    v += shieldGain * 0.66 + (card.rank >= 7 ? 3 : 0);
    why.push(shieldGain + ' shield' + (card.rank >= 7 ? ' + draw' : ''));
    if (shieldGain < power) { v *= 0.55; why.push('shield near cap ' + SHIELD_CAP + ' — partly wasted'); }
  }
  if (card.rank >= 11) { v += 1.5; why.push('royal power'); }
  if (mult > 1) { v += 3; why.push('counters the ' + SUITS[d.wardSuit].name + ' ward ×' + mult); }
  if (mult < 1) { v -= 3.5; why.push('countered by the ward — weak'); }
  if (currentWeather().suit === card.suit) why.push(currentWeather().name + ' boosts it');
  const played = playedIds.map(cardById);
  if (played.some(c => c.rank === card.rank)) why.push('completes a PAIR (+4)');
  if (played.filter(c => c.suit === card.suit).length === 1) why.push('completes a KINDRED (+3)');
  if (played.filter(c => c.suit === card.suit).length === 2) why.push('completes a FLUSH (+10)');
  if (played.length >= 2) {
    const ranks = new Set(played.map(c => c.rank)); ranks.add(card.rank);
    for (const r of ranks) if (ranks.has(r + 1) && ranks.has(r + 2)) { why.push('completes a RUN (+7)'); break; }
  }
  if (comboDmg > 0) v += comboDmg * 1.15;
  const totalDmg = dmg + comboDmg;
  if (totalDmg >= foeTotal && dmg > 0) {
    v += 90;
    why.push(comboDmg > 0 && dmg < foeTotal
      ? 'LETHAL — ' + dmg + ' damage + ' + comboDmg + ' combo ends the duel!'
      : 'LETHAL — ends the duel!');
  }
  v -= card.cost * 0.4;
  return { v, why, dmg, comboDmg, totalDmg };
}
function computeHint() {
  const d = G.duel;
  if (!d || d.busy || d.over) return;
  ensureAudio(); SFX.click();
  const playable = d.player.hand.map((id, i) => ({ id, i, card: cardById(id) })).filter(x => x.card.cost <= d.charge);
  if (!playable.length) {
    $('hint-line').textContent = '💡 Hint: nothing is affordable — End Turn (E) and draw fresh charge next round.';
    $('hint-line').classList.remove('hidden'); return;
  }
  const foeTotal = d.foe.life + d.foe.shield;
  let best = null;
  for (const cand of playable) {
    const first = simulateValue(cand.card, d.charge - cand.card.cost, d.playedThisTurn);
    // second ply: best follow-up card with the charge that would remain
    let follow = 0, followName = null, chainLethal = false;
    const rest = d.player.hand.filter((id, i) => i !== cand.i).map(cardById)
      .filter(c => c.cost <= d.charge - cand.card.cost);
    for (const f of rest) {
      const fv = simulateValue(f, 0, d.playedThisTurn.concat(cand.id));
      let val = fv.v * 0.82;
      // two-card lethal chain: this card + the follow-up together empty the granary
      if (first.totalDmg > 0 && first.totalDmg < foeTotal && first.totalDmg + fv.totalDmg >= foeTotal) {
        val += 70; chainLethal = true;
      }
      if (val > follow) { follow = val; followName = f.name; }
      else if (chainLethal && fv.totalDmg > 0) followName = f.name;
    }
    const total = first.v + follow;
    if (!best || total > best.total)
      best = { cand, total, why: first.why, followName, chainLethal: chainLethal && first.totalDmg < foeTotal };
  }
  d.hintId = best.cand.id;
  d.selected = best.cand.i;
  $('hint-line').innerHTML = '💡 Hint (2-ply, ' + playable.length + ' plays): play <b>' + best.cand.card.name +
    '</b> — ' + best.why.slice(0, 4).join(', ') +
    (best.chainLethal && best.followName ? '; then <b>' + best.followName + '</b> completes a two-card LETHAL chain'
      : best.followName ? '; then <b>' + best.followName + '</b> follows well' : '') + '.';
  $('hint-line').classList.remove('hidden');
  renderDuel();
}

/* ---------------- rendering the duel table ---------------- */
function comboProgressText() {
  const d = G.duel;
  const played = d.playedThisTurn.map(cardById);
  if (!played.length) return 'Combos: Kindred +3 · Pair +4 · Trio +9<br>Run +7 · Flush +10 (same turn)';
  const bits = [];
  const ranks = played.map(c => c.rank);
  for (const r of new Set(ranks)) {
    const n = ranks.filter(x => x === r).length;
    if (n === 1) bits.push('another ' + RANK_LABEL[r - 1] + ' = PAIR');
    if (n === 2) bits.push('third ' + RANK_LABEL[r - 1] + ' = TRIO');
  }
  for (const s of SUIT_ORDER) {
    const n = played.filter(c => c.suit === s).length;
    if (n === 1) bits.push('second ' + SUITS[s].name + ' = KINDRED +3');
    if (n === 2) bits.push('third ' + SUITS[s].name + ' = FLUSH +10');
  }
  return bits.length ? '✨ ' + bits.slice(0, 3).join(' · ') : 'Combo banked — keep going!';
}
function renderDuel() {
  const d = G.duel; if (!d) return;
  const w = currentWeather();
  // rival bar
  $('rival-life-fill').style.width = clamp(d.foe.life / d.foe.maxLife * 100, 0, 100) + '%';
  $('rival-life-text').textContent = '🏺 Granary ' + Math.max(0, d.foe.life) + ' / ' + d.foe.maxLife;
  $('rival-shield').textContent = d.foe.shield > 0 ? '🛡 Shield ' + d.foe.shield : '';
  $('rival-status').textContent = d.foe.burn > 0 ? '🔥 Burn ' + d.foe.burnDmg + '×' + d.foe.burn : '';
  const fav = playerFavouriteSuit();
  $('rival-read').textContent = fav ? '👁 Reads you: favours ' + SUITS[fav].name + ' → answers ' + SUITS[counterOf(fav)].name : '';
  // weather + chips
  $('weather-name').textContent = w.name;
  $('weather-desc').textContent = w.desc + ' · round ' + d.round + (stormSurge() ? ' · ⛈ Surge +' + stormSurge() : '');
  const roundsToNext = 2 - ((d.round - 1) % 2);
  const nextW = weatherForRound(d.round + roundsToNext);
  $('weather-next').textContent = '⏭ ' + nextW.name + ' in ' + roundsToNext + (roundsToNext === 1 ? ' round' : ' rounds') +
    ' — ' + SUITS[nextW.suit].name + ' +' + nextW.bonus;
  $('round-chip').textContent = 'Round ' + d.round + ' · Island ' + (d.island + 1) + '/6';
  $('score-chip').textContent = '⭐ Score ' + G.campaign.score;
  // rival hand (face up)
  const rh = $('rival-hand'); rh.innerHTML = '';
  d.foe.hand.forEach((id, i) => {
    const el = buildCardEl(cardById(id), { mini: true });
    el.style.setProperty('--tilt', ((i - (d.foe.hand.length - 1) / 2) * 2.2).toFixed(1) + 'deg');
    rh.appendChild(el);
  });
  if (!d.foe.hand.length) rh.innerHTML = '<div class="hand-label" style="align-self:center">Rival hand empty — they draw next turn</div>';
  // wheel + ward + combos
  renderWheel(d.wardSuit, w.suit);
  $('ward-suit').innerHTML = d.wardSuit
    ? '<span class="c-' + d.wardSuit + '">' + SUITS[d.wardSuit].glyph + ' ' + SUITS[d.wardSuit].name + '</span> → counter with <span class="c-' + counterOf(d.wardSuit) + '">' + SUITS[counterOf(d.wardSuit)].name + '</span>'
    : 'none yet';
  $('combo-line').innerHTML = comboProgressText();
  // played zone: last four cards played by either side
  $('turn-banner').textContent = d.over ? (d.foe.life <= 0 ? '🏆 Duel won!' : '💀 Duel lost')
    : d.busy ? '⚔ ' + d.rival.name + ' is playing…' : '🌾 Your turn — play cards, then End Turn';
  const pz = $('played-cards'); pz.innerHTML = '';
  d.lastPlayed.slice(-4).forEach((p, i, arr) => {
    const el = buildCardEl(cardById(p.id), { small: true });
    el.style.setProperty('--tilt', ((i - (arr.length - 1) / 2) * 5).toFixed(1) + 'deg');
    if (!p.mine) el.style.filter = 'sepia(.45) hue-rotate(-18deg)';
    el.title = (p.mine ? 'You played ' : d.rival.name + ' played ') + cardById(p.id).name;
    pz.appendChild(el);
  });
  if (!d.lastPlayed.length) pz.innerHTML = '<div class="hand-label">Played cards land here — counter the ward, chase combos</div>';
  // piles
  $('deck-count').textContent = d.player.deck.length;
  $('discard-count').textContent = d.player.discard.length;
  $('rival-deck-count').textContent = d.foe.deck.length;
  // player bar
  $('player-life-fill').style.width = clamp(d.player.life / d.player.maxLife * 100, 0, 100) + '%';
  $('player-life-text').textContent = '🏺 Granary ' + Math.max(0, d.player.life) + ' / ' + d.player.maxLife;
  $('player-shield').textContent = d.player.shield > 0 ? '🛡 Shield ' + d.player.shield : '';
  $('player-status').textContent = d.player.burn > 0 ? '🔥 Burn ' + d.player.burnDmg + '×' + d.player.burn : '';
  const pips = $('charge-pips'); pips.innerHTML = '';
  for (let i = 0; i < Math.max(d.maxCharge, d.charge); i++) {
    const p = document.createElement('div');
    p.className = 'pip' + (i < d.charge ? ' on' : '');
    pips.appendChild(p);
  }
  $('btn-end').disabled = d.busy || d.over;
  $('btn-hint').disabled = d.busy || d.over;
  // player hand
  const ph = $('player-hand'); ph.innerHTML = '';
  d.player.hand.forEach((id, i) => {
    const card = cardById(id);
    const el = buildCardEl(card, {});
    const mid = (d.player.hand.length - 1) / 2;
    el.style.setProperty('--tilt', ((i - mid) * 2.6).toFixed(1) + 'deg');
    el.style.setProperty('--lift', (Math.abs(i - mid) * 3).toFixed(0) + 'px');
    const affordable = card.cost <= d.charge && !d.busy && !d.over;
    if (affordable) {
      const badges = [];
      const { power, mult } = effectivePower(card, true, d.wardSuit);
      const totalDmg = (card.suit === 'ember' || card.suit === 'gale')
        ? realDamage(card, power, true) + comboDamageFor(d.playedThisTurn, card, d.combosAwarded) : 0;
      if (totalDmg >= d.foe.life + d.foe.shield && totalDmg > 0) badges.push(['☠ LETHAL', 'badge-lethal']);
      else if (mult > 1) badges.push(['COUNTER ×' + mult, 'badge-counter']);
      if (card.suit === w.suit) badges.push(['☀ +' + (hasRelic('compass') ? 5 : w.bonus) + ' now', 'badge-weather']);
      else if (card.suit === nextW.suit) badges.push(['⏭ next sky', 'badge-next']);
      if (badges.length) {
        const wrap = document.createElement('div'); wrap.className = 'card-badges';
        badges.forEach(([txt, cls]) => {
          const b = document.createElement('div'); b.className = 'card-badge ' + cls; b.textContent = txt;
          wrap.appendChild(b);
        });
        el.appendChild(wrap);
        if (badges.some(b => b[1] === 'badge-weather')) el.classList.add('weather-glow');
      }
    }
    if (card.cost <= d.charge && !d.busy && !d.over) el.classList.add('playable');
    else if (card.cost > d.charge) el.classList.add('unaffordable');
    if (i === d.selected && !d.busy && !d.over) el.classList.add('selected');
    if (id === d.hintId) el.classList.add('hinted');
    el.addEventListener('click', () => { d.selected = i; playPlayerCard(i); });
    el.addEventListener('pointerdown', () => { ensureAudio(); });
    ph.appendChild(el);
  });
  if (!d.player.hand.length && !d.over)
    ph.innerHTML = '<div class="hand-label" style="align-self:center">Hand empty — End Turn to draw</div>';
}

/* ---------------- title fan of hero cards ---------------- */
function buildTitleFan() {
  const fan = $('title-fan'); fan.innerHTML = '';
  const heroes = ['rain-13', 'ember-12', 'root-11', 'gale-13', 'ember-13'];
  heroes.forEach((id, i) => {
    const el = buildCardEl(cardById(id), {});
    const mid = (heroes.length - 1) / 2, off = i - mid;
    el.style.transform = 'translateX(' + (off * 136) + 'px) rotate(' + (off * 8) + 'deg) translateY(' + (Math.abs(off) * 15) + 'px)';
    el.style.zIndex = 10 - Math.abs(off);
    fan.appendChild(el);
  });
}

/* ---------------- overlays ---------------- */
function openHelp() { $('overlay-help').classList.remove('hidden'); }
function closeHelp() { $('overlay-help').classList.add('hidden'); }
function setPaused(p) {
  G.paused = p;
  $('overlay-pause').classList.toggle('hidden', !p);
}

/* ---------------- input: keyboard + touch ---------------- */
document.addEventListener('keydown', e => {
  ensureAudio();
  const helpOpen = !$('overlay-help').classList.contains('hidden');
  if (e.key === 'Escape') {
    if (helpOpen) { closeHelp(); return; }
    if (G.screen === 'duel') setPaused(!G.paused);
    return;
  }
  if (helpOpen) { if (e.key === 'Enter' || e.key === ' ') closeHelp(); return; }
  if (e.key === 'm' || e.key === 'M') { setMuted(!save.muted); return; }
  if (e.key === '?') { openHelp(); return; }
  if (G.screen === 'title') {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('btn-start').click(); }
    return;
  }
  if (G.screen === 'map') {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('btn-map-duel').click(); }
    return;
  }
  if (G.screen === 'draft') {
    const n = parseInt(e.key, 10);
    if (n >= 1 && n <= 3 && G.draftOffer && G.draftOffer[n - 1]) draftPick(G.draftOffer[n - 1]);
    return;
  }
  if (G.screen === 'end') {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('btn-end-primary').click(); }
    return;
  }
  if (G.screen !== 'duel' || G.paused) return;
  const d = G.duel; if (!d) return;
  if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
    e.preventDefault();
    d.selected = clamp(d.selected - 1, 0, Math.max(0, d.player.hand.length - 1)); SFX.click(); renderDuel();
  } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
    e.preventDefault();
    d.selected = clamp(d.selected + 1, 0, Math.max(0, d.player.hand.length - 1)); SFX.click(); renderDuel();
  } else if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault(); playPlayerCard(d.selected);
  } else if (e.key === 'e' || e.key === 'E') {
    endPlayerTurn();
  } else if (e.key === 'h' || e.key === 'H') {
    computeHint();
  } else if (/^[1-8]$/.test(e.key)) {
    const i = parseInt(e.key, 10) - 1;
    if (d.player.hand[i]) { d.selected = i; playPlayerCard(i); }
  }
});
document.addEventListener('touchstart', () => ensureAudio(), { passive: true });
document.addEventListener('pointerdown', () => ensureAudio());

/* ---------------- buttons ---------------- */
function wireButtons() {
  $('btn-start').addEventListener('click', () => { ensureAudio(); SFX.combo(2); newCampaign(); });
  $('btn-continue').addEventListener('click', () => {
    ensureAudio(); SFX.click();
    const c = save.campaign; if (!c) return;
    G.campaign = { island: c.island, relics: c.relics.slice(), score: c.score, wins: c.wins, started: true };
    showMap();
  });
  $('btn-how').addEventListener('click', () => { ensureAudio(); SFX.click(); openHelp(); });
  $('btn-sound-title').addEventListener('click', () => { ensureAudio(); setMuted(!save.muted); });
  $('btn-sound').addEventListener('click', () => { ensureAudio(); setMuted(!save.muted); });
  $('btn-map-duel').addEventListener('click', () => { if (RIVALS[G.campaign.island]) startDuel(G.campaign.island); });
  $('btn-map-title').addEventListener('click', () => { SFX.click(); showScreen('title'); paintBackground(null, 'storm'); refreshTitle(); });
  $('btn-end').addEventListener('click', endPlayerTurn);
  $('btn-hint').addEventListener('click', computeHint);
  $('btn-help').addEventListener('click', () => { SFX.click(); openHelp(); });
  $('btn-help-close').addEventListener('click', () => { SFX.click(); closeHelp(); });
  $('btn-pause').addEventListener('click', () => { SFX.click(); setPaused(true); });
  $('btn-resume').addEventListener('click', () => { SFX.click(); setPaused(false); });
  $('btn-restart-duel').addEventListener('click', () => { setPaused(false); startDuel(G.duel ? G.duel.island : G.campaign.island); });
  $('btn-pause-help').addEventListener('click', () => { setPaused(false); openHelp(); });
  $('btn-quit-title').addEventListener('click', () => {
    setPaused(false); G.duel = null; showScreen('title'); paintBackground(null, 'storm'); refreshTitle();
  });
  $('btn-end-primary').addEventListener('click', () => {
    ensureAudio(); SFX.click();
    if (G.campaign.island >= RIVALS.length) newCampaign();       // victory → fresh campaign
    else startDuel(G.campaign.island);                            // defeat → retry the island
  });
  $('btn-end-map').addEventListener('click', () => {
    SFX.click();
    if (G.campaign.island >= RIVALS.length) newCampaign(); else showMap();
  });
  $('btn-end-title').addEventListener('click', () => {
    SFX.click(); showScreen('title'); paintBackground(null, 'storm'); refreshTitle();
  });
}

/* ---------------- boot (+ deterministic scenes for screenshots) ---------------- */
function boot() {
  wireButtons();
  buildTitleFan();
  setMuted(!!save.muted);
  refreshTitle();
  paintBackground(null, 'storm');
  showScreen('title');
  const scene = params.get('scene');
  if (scene === 'map' || scene === 'draft' || scene === 'table' || scene === 'victory' || scene === 'defeat') {
    // seeded showcase states: real game states, reached instantly for screenshots
    G.campaign = { island: scene === 'victory' ? 6 : 2, relics: ['rod', 'wheel'], score: 2840, wins: scene === 'victory' ? 6 : 2, started: true };
    if (scene === 'map') showMap();
    else if (scene === 'draft') { G.campaign.island = 2; showDraft(); }
    else if (scene === 'victory') {
      G.duel = { round: 9, foe: { life: 0 }, player: { life: 23 } };
      showEnd(true, 'The Storm Matriarch bows, and the Last Hurricane turns to gentle rain over your fields. ' +
        'Six islands, six granaries, one harvest crown — yours. You win THUNDERHARVEST!');
    } else if (scene === 'defeat') {
      G.campaign.island = 2;
      G.duel = { round: 7, foe: { life: 12 }, player: { life: 0 } };
      showEnd(false, 'Sinta empties your granary on Island 3. The field lies flat — but your relics, score and campaign survive. ' +
        'Retry the island: vary your suits, counter the ward, and hold cards for the weather that favours them. Game over… this time.');
    } else if (scene === 'table') {
      startDuel(2);
      const d = G.duel;
      // sculpt a rich mid-duel: round 5, weather up, ward set, combo in progress, hint shown
      d.round = 5; d.weatherIdx = (d.island + 2) % 4;
      d.player.life = 31; d.player.shield = 9; d.foe.life = 27; d.foe.shield = 6; d.foe.burn = 1; d.foe.burnDmg = 2;
      d.wardSuit = 'ember'; d.playerWard = 'rain';
      d.suitHistory = { rain: 4, ember: 2, root: 1, gale: 2 };
      d.player.hand = ['rain-11', 'ember-9', 'root-7', 'gale-10', 'rain-6', 'ember-13'];
      d.foe.hand = ['ember-8', 'gale-6', 'root-10', 'rain-4', 'ember-11'];
      d.playedThisTurn = ['rain-7'];
      d.lastPlayed = [{ id: 'ember-10', mine: false }, { id: 'rain-7', mine: true }];
      d.maxCharge = 7; d.charge = 5; d.selected = 0;
      paintBackground(currentWeather().key);
      log('Sinta plays <b>Wildfire Bride</b> (EMBER 10) — ward is EMBER. Counter it with RAIN for +50%!');
      renderDuel();
      computeHint();
    }
  }
}
boot();

/* test/debug handle (also handy for curious players in the console) */
window.__thunderharvest = { G, ALL_CARDS, RIVALS, RELICS, startDuel, playPlayerCard, endPlayerTurn, computeHint, newCampaign, showMap, showDraft, cardById, draftPick, showEnd };
