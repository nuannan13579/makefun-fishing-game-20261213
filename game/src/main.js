// Tideglass Angler — a small, deep fishing game.
// Cast for the golden ring, read the nibbles, strike on the dip, then win the
// tension fight without snapping the line. Fourteen species keep their own hours,
// waters and tastes; sell the day's catch, upgrade your tackle, fill the codex.

import { SPECIES, ZONES, RODS, BAITS, GEAR, WEATHERS, QUEST_POOL, ACHIEVEMENTS, RARITY, TIPS } from './data.js';
import { audioInit, setMuted, isMuted, sfx } from './audio.js';
import { rr, lerp, clamp, mixColor, drawFish, drawAngler, drawDock, drawLantern, drawReeds, drawLily, drawBoat } from './art.js';

const W = 1280, H = 720, WATER_Y = 432;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
let seed = parseInt(params.get('seed') || '0', 10) || (Math.random() * 1e9) | 0;
function rng() { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
const rand = (a, b) => a + rng() * (b - a);
const pick = (arr) => arr[Math.floor(rng() * arr.length)];

// ---------------------------------------------------------------- save / state
const SAVE_KEY = 'tideglass-angler-v1';
function freshSave() {
  return {
    coins: 30, rod: 0, bait: { crumb: 8, worm: 6, corn: 0, fly: 0, spinner: 0, shrimp: 0 },
    baitSel: 'worm', gear: {}, zones: [true, false, false], zone: 0,
    codex: {}, stats: { caught: 0, earned: 0, perfect: 0, snapped: 0, bestKg: 0 },
    quests: [], achievements: [], day: 1, log: [], logDay: 1,
  };
}
let S = freshSave();
if (!SHOT) {
  try { const raw = localStorage.getItem(SAVE_KEY); if (raw) S = Object.assign(freshSave(), JSON.parse(raw)); } catch (e) { /* private mode */ }
}
function save() { if (SHOT) return; try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { /* ignore */ } }

const G = {
  screen: 'title', panel: null, phase: 'idle', t: 0,
  hour: 8.2, weather: WEATHERS[1], weatherTimer: 80,
  aimX: 760, power: 0, powerDir: 1, ringX: 820, perfect: false,
  bobber: null, castAnim: null, wait: null, bite: null, fight: null, card: null,
  fish: [], particles: [], ripples: [], toasts: [], jumpers: [],
  holding: false, reelSpin: 0, shake: 0, tip: pick(TIPS), tipTimer: 14,
  msg: '', msgTimer: 0, attractTimer: 2.5,
};

function rod() { return RODS[S.rod]; }
function zone() { return ZONES[S.zone]; }
function announce(text) { if (statusEl) statusEl.textContent = text; }
function toast(text, color = '#ffe9a3') { G.toasts.push({ text, color, life: 3.6 }); }
function say(text, secs = 3) { G.msg = text; G.msgTimer = secs; announce(text); }

// ---------------------------------------------------------------- quests
function ensureQuests() {
  while (S.quests.length < 3) {
    const pool = QUEST_POOL.filter((q) => !S.quests.some((a) => a.id === q.id));
    if (!pool.length) break;
    const q = pick(pool);
    S.quests.push({ id: q.id, progress: 0, speciesSeen: [] });
  }
}
function questDef(id) { return QUEST_POOL.find((q) => q.id === id); }
function questEvent(kind, amount, extra) {
  for (const q of [...S.quests]) {
    const def = questDef(q.id);
    if (!def || def.kind !== kind) continue;
    if (kind === 'species') {
      if (!q.speciesSeen.includes(extra)) q.speciesSeen.push(extra);
      q.progress = q.speciesSeen.length;
    } else q.progress += amount;
    if (q.progress >= def.goal) {
      S.quests = S.quests.filter((x) => x !== q);
      S.coins += def.reward;
      toast(`Quest done: ${def.text}  +${def.reward} coins`, '#9fe8a9');
      sfx.quest();
    }
  }
  ensureQuests();
}
function unlockAch(id) {
  if (S.achievements.includes(id)) return;
  S.achievements.push(id);
  const a = ACHIEVEMENTS.find((x) => x.id === id);
  if (a) toast(`Achievement: ${a.name}`, '#c792ea');
}

// ---------------------------------------------------------------- fish world
function speciesActive(sp, hour) {
  const [a, b] = sp.active;
  return a <= b ? (hour >= a && hour <= b) : (hour >= a || hour <= b);
}
function zoneSpecies() { return SPECIES.filter((s) => s.zone === S.zone); }

function spawnAmbientFish() {
  const pool = zoneSpecies();
  const sp = pick(pool);
  const dir = rng() < 0.5 ? 1 : -1;
  return {
    sp, x: rand(420, 1220), y: rand(WATER_Y + 46, H - 60),
    vx: dir * rand(14, 34), phase: rand(0, 9), len: rand(46, 86) * (0.7 + sp.kg[1] / 14),
    depth: rng(), turnTimer: rand(3, 9),
  };
}
function resetAmbient() { G.fish = Array.from({ length: 9 }, spawnAmbientFish); }
resetAmbient();
ensureQuests();

function rollCatch(distance01) {
  // Weight species by rarity, feeding window, bait match and cast distance.
  const bait = S.baitSel;
  const weighted = [];
  for (const sp of zoneSpecies()) {
    let w = [100, 46, 18, 6, 1.6][sp.rarity];
    if (!speciesActive(sp, G.hour)) w *= 0.12;
    if (sp.bait === bait) w *= 3.2;
    if (G.perfect) w *= 1 + sp.rarity * 0.55;
    w *= 0.55 + distance01 * (0.5 + sp.rarity * 0.45); // deep water, bigger shadows
    if (G.weather.id === 'fog' && sp.shy > 0.7) w *= 1.8;
    weighted.push([sp, w]);
  }
  let total = weighted.reduce((a, [, w]) => a + w, 0);
  let roll = rng() * total;
  let sp = weighted[0][0];
  for (const [s, w] of weighted) { roll -= w; if (roll <= 0) { sp = s; break; } }
  const sizeT = Math.pow(rng(), 1.6 - distance01 * 0.5);
  const kg = lerp(sp.kg[0], sp.kg[1], sizeT);
  const cm = lerp(sp.cm[0], sp.cm[1], sizeT);
  return { sp, kg, cm, sizeT };
}

// ---------------------------------------------------------------- casting flow
function newRing() { G.ringX = rand(520, 1120); }
newRing();

function startCharge() {
  if (G.phase !== 'idle' || G.panel) return;
  audioInit();
  G.phase = 'charging'; G.power = 0; G.powerDir = 1;
  sfx.castCharge();
}
function releaseCast() {
  if (G.phase !== 'charging') return;
  const baitId = S.baitSel;
  if ((S.bait[baitId] || 0) <= 0) {
    G.phase = 'idle';
    say(`Out of ${BAITS.find((b) => b.id === baitId).name}! Buy more in the shop (B).`, 3.5);
    sfx.miss();
    return;
  }
  S.bait[baitId]--;
  const maxDist = 780 * rod().cast * (S.gear.boots ? 1.15 : 1);
  const dist = 130 + G.power * maxDist;
  const targetX = clamp(360 + dist, 430, 1210);
  G.perfect = Math.abs(targetX - G.ringX) < 42;
  G.castAnim = { t: 0, fromX: 392, fromY: 300, toX: targetX, dur: 0.55 + G.power * 0.45 };
  G.phase = 'casting';
  sfx.cast();
  save();
}
function landBobber() {
  const x = G.castAnim.toX;
  G.bobber = { x, y: WATER_Y, dip: 0, state: 'waiting' };
  G.castAnim = null;
  G.phase = 'waiting';
  splash(x, WATER_Y, G.perfect ? 26 : 16);
  ripple(x, WATER_Y, G.perfect ? 70 : 46);
  sfx.splash(G.perfect);
  if (G.perfect) {
    S.stats.perfect++;
    questEvent('perfect', 1);
    if (S.stats.perfect >= 5) unlockAch('perfect5');
    say('Perfect cast — right in the ring. Something noticed.', 2.6);
    sparkle(x, WATER_Y - 6, 14, '#ffd94e');
  }
  const distance01 = clamp((x - 430) / 780, 0, 1);
  const bite = rollCatch(distance01);
  const night = G.hour >= 20 || G.hour < 5;
  let wait = rand(2.2, 6.5) / G.weather.bite;
  if (bite.sp.bait === S.baitSel) wait *= 0.55;
  if (G.perfect) wait *= 0.5;
  if (night && S.gear.lantern) wait *= 0.62;
  if (!speciesActive(bite.sp, G.hour)) wait *= 1.7;
  G.wait = {
    bite, distance01, timer: wait, nibbles: 0,
    nibbleAt: wait * rand(0.35, 0.6), shadowX: x + rand(-190, 190),
  };
  newRing();
}
function startBite() {
  G.phase = 'bite';
  G.bobber.dip = 16;
  const window = 0.62 - G.wait.bite.sp.rarity * 0.05;
  G.bite = { timer: window, window };
  splash(G.bobber.x, WATER_Y, 20);
  ripple(G.bobber.x, WATER_Y, 60);
  sfx.bite();
  say('It took the bait — strike!', 1.2);
}
function strike() {
  if (G.phase === 'waiting') {
    // struck at a nibble: spooked
    G.phase = 'idle'; G.bobber = null; G.wait = null;
    splash(G.aimX, WATER_Y, 8);
    say('Too soon — that was only a nibble. The fish is gone.', 2.8);
    sfx.miss();
    return;
  }
  if (G.phase !== 'bite') return;
  const { bite, distance01 } = G.wait;
  const perfectStrike = G.bite.timer > G.bite.window * 0.6;
  G.bite = null;
  G.phase = 'fight';
  G.fight = {
    ...bite, distance01,
    progress: perfectStrike ? 0.34 : 0.22, tension: perfectStrike ? 0.14 : 0.25, danger: 0,
    runTimer: rand(1.6, 3), running: 0, fishX: G.bobber.x, fishY: WATER_Y + 66,
    thrash: 0, clickTimer: 0,
  };
  sfx.hook();
  say(perfectStrike ? 'Perfect strike! You start the fight ahead.' : `Hooked! Something ${bite.sp.rarity >= 2 ? 'serious' : 'lively'} is on the line…`, 2.4);
  if (perfectStrike) sparkle(G.bobber.x, WATER_Y - 18, 12, '#ffd94e');
}
function missBite() {
  G.phase = 'idle'; G.bobber = null; G.wait = null; G.bite = null;
  say('It spat the hook. Watch for the big dip.', 2.8);
  sfx.miss();
}
function snapLine() {
  const name = G.fight.sp.name;
  G.phase = 'idle'; G.bobber = null; G.fight = null; G.wait = null;
  S.stats.snapped++;
  G.shake = 0.5;
  say(`The line snapped — the ${name} keeps the story.`, 3.2);
  sfx.snap();
  save();
}
function landFish() {
  const f = G.fight;
  const sp = f.sp;
  let coins = Math.round(sp.price * (0.55 + f.sizeT * 1.15));
  if (S.gear.creel) coins = Math.round(coins * 1.15);
  const isNew = !S.codex[sp.id];
  const prevBest = S.codex[sp.id]?.bestKg || 0;
  const isRecord = f.kg > prevBest;
  S.codex[sp.id] = { count: (S.codex[sp.id]?.count || 0) + 1, bestKg: Math.max(prevBest, f.kg) };
  S.coins += coins;
  S.stats.caught++;
  S.stats.earned += coins;
  S.stats.bestKg = Math.max(S.stats.bestKg, f.kg);
  if (S.logDay !== S.day) { S.log = []; S.logDay = S.day; }
  S.log.push({ name: sp.name, kg: f.kg, coins, rarity: sp.rarity, hour: G.hour });
  G.card = { sp, kg: f.kg, cm: f.cm, coins, isNew, isRecord, t: 0 };
  G.phase = 'caught';
  G.bobber = null; G.fight = null; G.wait = null;
  splash(430, WATER_Y, 34);
  sparkle(430, WATER_Y - 70, 22, RARITY[sp.rarity].color);
  sfx.catchFanfare(sp.rarity);
  setTimeout(() => sfx.coin(), 350);
  announce(`Caught a ${sp.name}, ${f.kg.toFixed(2)} kilograms, sold for ${coins} coins.`);
  questEvent('catch', 1);
  questEvent('earn', coins);
  questEvent('species', 0, sp.id);
  if (sp.rarity >= 2) questEvent('rare', 1);
  if (f.kg > 3) questEvent('big', 1);
  if (G.hour >= 20 || G.hour < 5) questEvent('night', 1);
  if (S.stats.caught === 1) unlockAch('first');
  if (S.stats.caught >= 10) unlockAch('ten');
  if (S.stats.caught >= 50) unlockAch('fifty');
  if (sp.rarity >= 2) unlockAch('rare1');
  if (sp.rarity >= 3) unlockAch('epic1');
  const known = Object.keys(S.codex).length;
  if (known >= 7) unlockAch('codex7');
  if (known >= SPECIES.length) unlockAch('codexAll');
  if (S.stats.earned >= 1000) unlockAch('rich');
  if (G.hour >= 0 && G.hour < 4) unlockAch('nightowl');
  save();
}

// ---------------------------------------------------------------- particles
function splash(x, y, n) {
  for (let i = 0; i < n; i++) {
    G.particles.push({
      kind: 'drop', x: x + rand(-8, 8), y, vx: rand(-70, 70), vy: rand(-190, -60),
      life: rand(0.4, 0.85), maxLife: 0.85, r: rand(1.6, 3.6),
    });
  }
}
function ripple(x, y, maxR) { G.ripples.push({ x, y, r: 6, maxR, life: 1 }); }
function sparkle(x, y, n, color) {
  for (let i = 0; i < n; i++) {
    G.particles.push({
      kind: 'spark', x: x + rand(-50, 50), y: y + rand(-30, 30),
      vx: rand(-16, 16), vy: rand(-46, -12), life: rand(0.6, 1.3), maxLife: 1.3,
      r: rand(1.6, 3.4), color,
    });
  }
}

// ---------------------------------------------------------------- update
function update(dt) {
  G.t += dt;
  if (G.msgTimer > 0) G.msgTimer -= dt;
  for (const t of G.toasts) t.life -= dt;
  G.toasts = G.toasts.filter((t) => t.life > 0);
  if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 1.6);

  // clock + weather (paused on title attract is fine — the world lives there too)
  if (!SHOT) {
    G.hour += dt / 30; // one game hour per 30 seconds
    if (G.hour >= 24) { G.hour -= 24; S.day++; S.log = []; S.logDay = S.day; toast(`Day ${S.day} — the water resets its mood.`, '#a8d8ea'); save(); }
    G.weatherTimer -= dt;
    if (G.weatherTimer <= 0) {
      G.weather = pick(WEATHERS);
      G.weatherTimer = rand(70, 130);
      say(`Weather turns: ${G.weather.name}. ${G.weather.desc}`, 3.4);
    }
    G.tipTimer -= dt;
    if (G.tipTimer <= 0) { G.tip = pick(TIPS); G.tipTimer = 16; }
  }

  // ambient fish
  for (const f of G.fish) {
    f.phase += dt * (2 + Math.abs(f.vx) / 14);
    f.turnTimer -= dt;
    if (f.turnTimer <= 0) { f.turnTimer = rand(3, 9); if (rng() < 0.6) f.vx *= -1; }
    // curiosity: drift toward a waiting bobber
    if (G.bobber && G.phase === 'waiting' && Math.abs(f.x - G.bobber.x) < 260) {
      f.vx += clamp((G.bobber.x - f.x) * 0.25, -26, 26) * dt;
      f.y += ((WATER_Y + 52) - f.y) * dt * 0.7;
    }
    f.x += f.vx * dt;
    f.y += Math.sin(G.t * 0.8 + f.phase) * 6 * dt;
    if (f.x < 400) f.vx = Math.abs(f.vx);
    if (f.x > 1240) f.vx = -Math.abs(f.vx);
    f.y = clamp(f.y, WATER_Y + 34, H - 44);
    if (rng() < dt * 0.05) G.particles.push({ kind: 'bubble', x: f.x + Math.sign(f.vx) * f.len * 0.4, y: f.y, vx: 0, vy: -26, life: 1.6, maxLife: 1.6, r: rand(1.4, 3) });
  }

  // jumping fish (attract + ambience)
  G.attractTimer -= dt;
  if (G.attractTimer <= 0) {
    G.attractTimer = rand(2.4, 6);
    const sp = pick(zoneSpecies());
    G.jumpers.push({ sp, x: rand(560, 1150), t: 0, dur: rand(0.8, 1.1), len: rand(56, 96) });
    sfx.jump();
  }
  for (const j of G.jumpers) {
    j.t += dt;
    if (j.t > j.dur && !j.splashed) { j.splashed = true; splash(j.x + 90, WATER_Y, 14); ripple(j.x + 90, WATER_Y, 44); }
  }
  G.jumpers = G.jumpers.filter((j) => j.t < j.dur + 0.1);

  // particles + ripples + rain
  for (const p of G.particles) {
    p.life -= dt;
    if (p.kind === 'drop') p.vy += 620 * dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
  }
  G.particles = G.particles.filter((p) => p.life > 0 && p.y < H + 10);
  for (const r of G.ripples) { r.r += (r.maxR - r.r) * dt * 1.7; r.life -= dt * 0.55; }
  G.ripples = G.ripples.filter((r) => r.life > 0);
  if (G.weather.id === 'rain' && rng() < 0.85) {
    G.particles.push({ kind: 'rain', x: rand(0, W + 120), y: -12, vx: -130, vy: 640, life: 1.4, maxLife: 1.4, r: 1 });
    if (rng() < 0.3) ripple(rand(420, 1220), WATER_Y + rand(0, 26), rand(16, 30));
  }

  if (SHOT) return; // staged screenshot scenes hold their pose
  if (G.screen !== 'play' || G.panel) return;

  // phase logic
  if (G.phase === 'charging') {
    G.power += G.powerDir * dt / 1.05;
    if (G.power >= 1) { G.power = 1; G.powerDir = -1; }
    if (G.power <= 0.06 && G.powerDir < 0) G.powerDir = 1;
  } else if (G.phase === 'casting') {
    G.castAnim.t += dt / G.castAnim.dur;
    if (G.castAnim.t >= 1) landBobber();
  } else if (G.phase === 'waiting') {
    const w = G.wait;
    w.timer -= dt;
    w.shadowX += clamp((G.bobber.x - w.shadowX) * 0.5, -60, 60) * dt;
    G.bobber.dip = Math.max(0, G.bobber.dip - dt * 26);
    if (w.timer <= w.nibbleAt && w.nibbles === 0) { w.nibbles++; G.bobber.dip = 6; ripple(G.bobber.x, WATER_Y, 30); sfx.nibble(); }
    if (w.timer <= w.nibbleAt * 0.45 && w.nibbles === 1) { w.nibbles++; G.bobber.dip = 8; ripple(G.bobber.x, WATER_Y, 36); sfx.nibble(); }
    if (G.weather.id === 'rain') G.bobber.dip = Math.max(G.bobber.dip, Math.sin(G.t * 9) * 1.6);
    if (w.timer <= 0) startBite();
  } else if (G.phase === 'bite') {
    G.bite.timer -= dt;
    G.bobber.dip = 14 + Math.sin(G.t * 30) * 3;
    if (G.bite.timer <= 0) missBite();
  } else if (G.phase === 'fight') {
    const f = G.fight;
    const strength = 0.35 + f.sp.fight * 0.85 + f.sizeT * 0.35;
    f.thrash += dt * (5 + strength * 5);
    f.runTimer -= dt;
    if (f.runTimer <= 0 && f.running <= 0) {
      f.running = rand(0.7, 1.3);
      f.runTimer = rand(1.8, 3.6) / (0.6 + strength * 0.5);
      splash(f.fishX, WATER_Y, 12);
      say('It runs — let go of the reel!', 1.1);
    }
    if (f.running > 0) f.running -= dt;
    const reeling = G.holding;
    if (reeling) {
      G.reelSpin += dt * 14;
      f.clickTimer -= dt;
      if (f.clickTimer <= 0) { f.clickTimer = 0.09; sfx.reelClick(f.running > 0); }
      f.progress += dt * 0.16 * rod().reel / strength;
      f.tension += dt * (0.34 + strength * 0.34) * (f.running > 0 ? 2.1 : 1) * (S.gear.line ? 0.75 : 1);
    } else {
      f.tension -= dt * 0.85;
      f.progress -= dt * (f.running > 0 ? 0.05 * strength : 0.012);
    }
    f.tension = clamp(f.tension, 0, 1.05);
    f.progress = clamp(f.progress, 0.02, 1);
    // the fish is pulled toward the dock as progress grows
    const targetX = lerp(G.bobber.x, 452, f.progress);
    f.fishX += (targetX - f.fishX) * dt * 2.2 + Math.sin(f.thrash * 1.7) * 46 * dt * (f.running > 0 ? 2 : 1);
    f.fishY = WATER_Y + 58 - f.progress * 26 + Math.sin(f.thrash) * 7;
    if (rng() < dt * (2 + strength * 5)) splash(f.fishX, WATER_Y, 5);
    if (f.tension > rod().safe) {
      f.danger += dt;
      G.shake = Math.min(0.6, G.shake + dt * 1.4);
      if (rng() < dt * 2.2) sfx.strain();
    } else f.danger = Math.max(0, f.danger - dt * 1.6);
    if (f.tension >= 1) { snapLine(); return; }
    if (f.progress >= 1) { landFish(); return; }
  } else if (G.phase === 'caught') {
    G.card.t += dt;
  }
}

// ---------------------------------------------------------------- sky / palette
function darkness(hour) {
  // 0 = full day, 1 = full night
  if (hour >= 8 && hour <= 18) return 0;
  if (hour >= 21 || hour <= 4.5) return 1;
  if (hour > 18) return clamp((hour - 18) / 3, 0, 1);
  return clamp(1 - (hour - 4.5) / 3.5, 0, 1);
}
function duskGlow(hour) {
  const d1 = Math.exp(-Math.pow(hour - 6.4, 2) / 1.6);
  const d2 = Math.exp(-Math.pow(hour - 18.9, 2) / 1.6);
  return Math.max(d1, d2);
}
function palette() {
  const z = zone();
  const dark = darkness(G.hour);
  const glow = duskGlow(G.hour);
  return {
    dark, glow,
    skyTop: mixColor(mixColor(z.sky[0], '#f29a6b', glow * 0.55), '#101c33', dark),
    skyMid: mixColor(mixColor(z.sky[1], '#f7c08a', glow * 0.6), '#1b2c47', dark),
    skyBot: mixColor(mixColor(z.sky[2], '#ffd9a0', glow * 0.7), '#2a3d5c', dark),
    waterTop: mixColor(mixColor(z.water[0], '#e08a5a', glow * 0.35), '#12283e', dark * 0.9),
    waterBot: mixColor(z.water[1], '#081726', dark * 0.9),
    hill: mixColor(z.hill, '#16283a', dark),
    hill2: mixColor(z.hill2, '#101f30', dark),
  };
}
function fmtHour(h) {
  const hh = Math.floor(h) % 24, mm = Math.floor((h % 1) * 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

// ---------------------------------------------------------------- scene render
function drawScene(p) {
  // sky
  const sky = ctx.createLinearGradient(0, 0, 0, WATER_Y);
  sky.addColorStop(0, p.skyTop); sky.addColorStop(0.62, p.skyMid); sky.addColorStop(1, p.skyBot);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, WATER_Y + 2);

  // stars
  if (p.dark > 0.25) {
    ctx.fillStyle = `rgba(255,255,255,${(p.dark - 0.25) * 0.9})`;
    for (let i = 0; i < 90; i++) {
      const sx = ((i * 173) % W), sy = ((i * 97) % 300) + 12;
      const tw = 0.6 + 0.4 * Math.sin(G.t * 2 + i * 1.7);
      ctx.globalAlpha = tw * (p.dark - 0.2);
      ctx.fillRect(sx, sy, 2, 2);
    }
    ctx.globalAlpha = 1;
  }

  // sun / moon on an arc
  const dayT = clamp((G.hour - 6) / 12.6, 0, 1);
  if (G.hour >= 5.6 && G.hour <= 19.4) {
    const sx = lerp(120, 1160, dayT);
    const sy = WATER_Y - 40 - Math.sin(dayT * Math.PI) * 300;
    const glow = ctx.createRadialGradient(sx, sy, 6, sx, sy, 130);
    glow.addColorStop(0, 'rgba(255,214,120,0.75)');
    glow.addColorStop(1, 'rgba(255,214,120,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(sx, sy, 130, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = mixColor('#fff3c4', '#ff9a5c', p.glow);
    ctx.beginPath(); ctx.arc(sx, sy, 30, 0, Math.PI * 2); ctx.fill();
  } else {
    const nightT = ((G.hour + 24 - 19.4) % 24) / 10.2;
    const mx = lerp(160, 1120, clamp(nightT, 0, 1));
    const my = WATER_Y - 70 - Math.sin(clamp(nightT, 0, 1) * Math.PI) * 260;
    const glow = ctx.createRadialGradient(mx, my, 4, mx, my, 90);
    glow.addColorStop(0, 'rgba(220,232,255,0.5)');
    glow.addColorStop(1, 'rgba(220,232,255,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(mx, my, 90, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#eef3fb';
    ctx.beginPath(); ctx.arc(mx, my, 24, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(180,196,220,0.55)';
    ctx.beginPath(); ctx.arc(mx - 8, my - 5, 5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(mx + 7, my + 8, 4, 0, Math.PI * 2); ctx.fill();
  }

  // clouds
  ctx.fillStyle = mixColor('#ffffff', '#f6bd8f', p.glow * 0.85);
  ctx.globalAlpha = 0.78 - p.dark * 0.55;
  for (let i = 0; i < 6; i++) {
    const cx = ((i * 263 + G.t * (6 + i * 2)) % (W + 260)) - 130;
    const cy = 52 + (i % 3) * 44 + Math.sin(i * 4) * 8;
    const s = 0.8 + (i % 3) * 0.35;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 62 * s, 17 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - 38 * s, cy + 6 * s, 40 * s, 13 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 42 * s, cy + 5 * s, 44 * s, 14 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // distant hills, two parallax layers
  hillLayer(p.hill, WATER_Y - 118, 46, 0.0042, 1.7);
  hillLayer(p.hill2, WATER_Y - 58, 34, 0.006, 4.1);

  // water body
  const water = ctx.createLinearGradient(0, WATER_Y, 0, H);
  water.addColorStop(0, p.waterTop);
  water.addColorStop(1, p.waterBot);
  ctx.fillStyle = water;
  ctx.fillRect(0, WATER_Y, W, H - WATER_Y);

  // underwater light shafts + floor plants
  ctx.save();
  ctx.globalAlpha = 0.1 * (1 - p.dark);
  ctx.fillStyle = '#fff7d6';
  for (let i = 0; i < 5; i++) {
    const lx = 480 + i * 180 + Math.sin(G.t * 0.4 + i) * 22;
    ctx.beginPath();
    ctx.moveTo(lx, WATER_Y);
    ctx.lineTo(lx + 56, WATER_Y);
    ctx.lineTo(lx + 130, H);
    ctx.lineTo(lx + 30, H);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  drawReeds(ctx, 1180, H - 6, 9, G.t, mixColor('#2e6b52', '#0d2436', p.dark), 130);
  drawReeds(ctx, 470, H - 2, 6, G.t + 3, mixColor('#35755a', '#0f2a3d', p.dark), 84);

  // ambient fish shadows
  for (const f of G.fish) {
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.globalAlpha = 0.34 + f.depth * 0.3;
    drawFish(ctx, f.sp, f.len, f.phase * 2.4, { silhouette: true, flip: f.vx < 0 });
    ctx.restore();
  }
  // the interested shadow circling the bobber
  if (G.phase === 'waiting' && G.wait) {
    ctx.save();
    ctx.translate(G.wait.shadowX, WATER_Y + 54 + Math.sin(G.t * 2) * 4);
    ctx.globalAlpha = 0.6;
    drawFish(ctx, G.wait.bite.sp, 74 + G.wait.bite.sizeT * 60, G.t * 7, { silhouette: true, flip: G.wait.shadowX > G.bobber.x });
    ctx.restore();
  }
  // hooked fish, in colour, thrashing near the surface
  if (G.phase === 'fight' && G.fight) {
    const f = G.fight;
    ctx.save();
    ctx.translate(f.fishX, f.fishY);
    drawFish(ctx, f.sp, 92 + f.sizeT * 110, f.thrash * 2.2, { flip: true, tilt: Math.sin(f.thrash) * 0.24 });
    ctx.restore();
  }

  // surface shimmer
  ctx.save();
  ctx.strokeStyle = `rgba(255,255,255,${0.34 - p.dark * 0.14})`;
  ctx.lineWidth = 2;
  for (let i = 0; i < 26; i++) {
    const wy = WATER_Y + 8 + (i % 6) * 13;
    const wx = ((i * 197 + G.t * (14 + (i % 5) * 7)) % (W + 120)) - 60;
    const wl = 26 + (i % 4) * 16;
    ctx.globalAlpha = 0.16 + 0.14 * Math.sin(G.t * 1.6 + i * 2.1);
    ctx.beginPath();
    ctx.moveTo(wx, wy);
    ctx.quadraticCurveTo(wx + wl / 2, wy - 3, wx + wl, wy);
    ctx.stroke();
  }
  ctx.restore();

  // sun/moon glitter path
  ctx.save();
  ctx.fillStyle = p.dark > 0.5 ? 'rgba(210,228,255,0.5)' : 'rgba(255,226,150,0.55)';
  const gx = G.hour >= 5.6 && G.hour <= 19.4 ? lerp(120, 1160, dayT) : 760;
  for (let i = 0; i < 42; i++) {
    const gy = WATER_Y + 6 + i * 6.4;
    const spread = 16 + i * 2.6;
    const gxx = gx + Math.sin(i * 12.9 + G.t * 2.4) * spread;
    ctx.globalAlpha = Math.max(0, 0.5 - i * 0.011) * (0.5 + 0.5 * Math.sin(G.t * 3 + i * 3.7));
    ctx.fillRect(gxx, gy, 12 + (i % 3) * 8, 2.4);
  }
  ctx.restore();

  // lily pads + reeds at the near bank
  if (S.zone === 0) {
    drawLily(ctx, 560, WATER_Y + 20, 26, true);
    drawLily(ctx, 640, WATER_Y + 34, 19, false);
    drawLily(ctx, 1050, WATER_Y + 26, 23, true);
    drawLily(ctx, 1130, WATER_Y + 42, 16, false);
  }
  drawReeds(ctx, 392, WATER_Y + 26, 7, G.t, mixColor('#4a8a5f', '#17334a', p.dark), 64);
  drawReeds(ctx, 1246, WATER_Y + 30, 8, G.t + 2, mixColor('#4a8a5f', '#17334a', p.dark), 70);

  // boat when the bay is open (anchored, decorative) / river rowboat
  if (S.zone === 2) drawBoat(ctx, 1085, WATER_Y + 6, G.t, 2);
  else if (S.zone === 1) drawBoat(ctx, 1120, WATER_Y + 8, G.t, 1);

  // jumping fish
  for (const j of G.jumpers) {
    const t = j.t / j.dur;
    const jx = j.x + t * 90;
    const jy = WATER_Y - Math.sin(t * Math.PI) * 86;
    ctx.save();
    ctx.translate(jx, jy);
    drawFish(ctx, j.sp, j.len, G.t * 16, { tilt: lerp(-0.7, 0.75, t) });
    ctx.restore();
  }

  // dock + angler + lantern
  drawDock(ctx, 26, WATER_Y + 8, 330, p.dark > 0.45);
  const pose = anglerPose();
  const tip = drawAngler(ctx, 252, WATER_Y + 2, 1.32, pose);
  drawLantern(ctx, 338, WATER_Y - 56, G.t, p.dark > 0.3 || !!S.gear.lantern);

  // golden ring target
  if (G.screen === 'play' && (G.phase === 'idle' || G.phase === 'charging') && !G.panel) {
    const pulse = 1 + Math.sin(G.t * 3.2) * 0.08;
    ctx.save();
    ctx.strokeStyle = 'rgba(255,201,71,0.95)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(G.ringX, WATER_Y + 8, 42 * pulse, 10 * pulse, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,201,71,0.45)';
    ctx.beginPath(); ctx.ellipse(G.ringX, WATER_Y + 8, 58 * pulse, 14 * pulse, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = 'rgba(255,201,71,0.9)';
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PERFECT RING', G.ringX, WATER_Y - 16 + Math.sin(G.t * 3.2) * 2);
    ctx.restore();
  }

  // line + bobber
  drawLineAndBobber(tip);

  // ripples + particles
  for (const r of G.ripples) {
    ctx.save();
    ctx.strokeStyle = `rgba(255,255,255,${0.5 * r.life})`;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(r.x, r.y + 4, r.r, r.r * 0.24, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
  for (const pt of G.particles) {
    const a = clamp(pt.life / pt.maxLife, 0, 1);
    if (pt.kind === 'drop') {
      ctx.fillStyle = `rgba(215,240,250,${a * 0.9})`;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2); ctx.fill();
    } else if (pt.kind === 'bubble') {
      ctx.strokeStyle = `rgba(220,245,255,${a * 0.6})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2); ctx.stroke();
    } else if (pt.kind === 'spark') {
      ctx.fillStyle = pt.color;
      ctx.globalAlpha = a;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
    } else if (pt.kind === 'rain') {
      ctx.strokeStyle = 'rgba(190,220,240,0.55)';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(pt.x, pt.y); ctx.lineTo(pt.x + 3, pt.y + 15); ctx.stroke();
    }
  }

  // weather mood
  if (G.weather.id === 'fog') {
    const fog = ctx.createLinearGradient(0, 120, 0, WATER_Y + 90);
    fog.addColorStop(0, 'rgba(226,236,240,0)');
    fog.addColorStop(0.7, 'rgba(226,236,240,0.42)');
    fog.addColorStop(1, 'rgba(226,236,240,0.12)');
    ctx.fillStyle = fog;
    ctx.fillRect(0, 100, W, WATER_Y);
  }
  if (G.weather.id === 'rain') {
    ctx.fillStyle = 'rgba(40,60,80,0.16)';
    ctx.fillRect(0, 0, W, H);
  }
  // fireflies at night
  if (p.dark > 0.55) {
    for (let i = 0; i < 16; i++) {
      const fx = 380 + ((i * 149 + Math.sin(G.t * 0.6 + i * 2.4) * 60) % 840);
      const fy = WATER_Y - 30 - ((i * 53) % 130) + Math.cos(G.t * 0.9 + i) * 12;
      const a = 0.35 + 0.65 * Math.abs(Math.sin(G.t * 1.8 + i * 1.9));
      ctx.fillStyle = `rgba(255,232,140,${a * 0.85})`;
      ctx.beginPath(); ctx.arc(fx, fy, 2.2, 0, Math.PI * 2); ctx.fill();
    }
  }
  // vignette
  const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.52, W / 2, H / 2, H * 0.95);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, `rgba(6,16,26,${0.2 + p.dark * 0.18})`);
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);
}

function hillLayer(color, baseY, amp, freq, phase) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, WATER_Y + 2);
  for (let x = 0; x <= W; x += 24) {
    const y = baseY - Math.abs(Math.sin(x * freq + phase)) * amp - Math.sin(x * freq * 2.7 + phase * 2) * amp * 0.3;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(W, WATER_Y + 2);
  ctx.closePath();
  ctx.fill();
  // pine silhouettes
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  for (let i = 0; i < 22; i++) {
    const x = (i * 61 + phase * 40) % W;
    const y = baseY - Math.abs(Math.sin(x * freq + phase)) * amp - Math.sin(x * freq * 2.7 + phase * 2) * amp * 0.3;
    const hgt = 20 + (i % 4) * 7;
    ctx.beginPath();
    ctx.moveTo(x - 7, y + 2); ctx.lineTo(x, y - hgt); ctx.lineTo(x + 7, y + 2);
    ctx.closePath(); ctx.fill();
  }
}

function anglerPose() {
  let rodAngle = -0.62, bend = 0.06, lean = 0;
  if (G.phase === 'charging') { rodAngle = lerp(-0.62, -1.85, G.power); bend = G.power * 0.3; lean = -G.power * 0.5; }
  else if (G.phase === 'casting') { const t = G.castAnim.t; rodAngle = lerp(-1.85, -0.35, Math.min(1, t * 1.8)); bend = 0.25 * (1 - t); lean = 0.4 * Math.min(1, t * 2); }
  else if (G.phase === 'waiting' || G.phase === 'bite') { rodAngle = -0.55 + Math.sin(G.t * 1.4) * 0.02; bend = G.phase === 'bite' ? 0.4 : 0.1; }
  else if (G.phase === 'fight' && G.fight) {
    rodAngle = -0.95 + Math.sin(G.t * 6) * 0.03;
    bend = 0.25 + G.fight.tension * 0.85;
    lean = -0.3 - G.fight.tension * 0.4;
  } else if (G.phase === 'caught') { rodAngle = -1.5; bend = 0.12; lean = 0.25; }
  return { rodAngle, bend, lean, reelSpin: G.reelSpin, t: G.t };
}

function drawLineAndBobber(tip) {
  ctx.save();
  ctx.strokeStyle = 'rgba(240,248,255,0.85)';
  ctx.lineWidth = 1.6;
  if (G.phase === 'casting' && G.castAnim) {
    const t = G.castAnim.t;
    const bx = lerp(G.castAnim.fromX, G.castAnim.toX, t);
    const by = lerp(G.castAnim.fromY, WATER_Y, t) - Math.sin(t * Math.PI) * (120 + G.power * 90);
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    ctx.quadraticCurveTo((tip.x + bx) / 2, Math.min(tip.y, by) - 30, bx, by);
    ctx.stroke();
    drawBobber(bx, by, 0);
  } else if (G.bobber && (G.phase === 'waiting' || G.phase === 'bite')) {
    const bobY = WATER_Y + Math.sin(G.t * 2.1) * 2 + G.bobber.dip;
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    ctx.quadraticCurveTo((tip.x + G.bobber.x) / 2, Math.min(tip.y, bobY) + 26, G.bobber.x, bobY - 8);
    ctx.stroke();
    drawBobber(G.bobber.x, bobY, G.bobber.dip);
    if (G.phase === 'bite') {
      const bounce = Math.abs(Math.sin(G.t * 10)) * 8;
      ctx.fillStyle = '#ffd94e';
      ctx.strokeStyle = 'rgba(90,50,0,0.85)';
      ctx.lineWidth = 4;
      ctx.font = '900 44px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeText('!', G.bobber.x, WATER_Y - 44 - bounce);
      ctx.fillText('!', G.bobber.x, WATER_Y - 44 - bounce);
    }
  } else if (G.phase === 'fight' && G.fight) {
    const f = G.fight;
    ctx.strokeStyle = f.tension > rod().safe ? 'rgba(255,120,110,0.95)' : 'rgba(240,248,255,0.9)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    const sag = (1 - f.tension) * 60;
    ctx.quadraticCurveTo((tip.x + f.fishX) / 2, (tip.y + f.fishY) / 2 + sag, f.fishX + 30, f.fishY - 6);
    ctx.stroke();
  } else if (G.screen === 'play' && G.phase === 'idle') {
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    ctx.quadraticCurveTo(tip.x + 26, tip.y + 60, tip.x + 14, tip.y + 96 + Math.sin(G.t * 1.8) * 4);
    ctx.stroke();
    drawBobber(tip.x + 14, tip.y + 100 + Math.sin(G.t * 1.8) * 4, 0);
  }
  ctx.restore();
}
function drawBobber(x, y, dip) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#e4572e';
  ctx.beginPath(); ctx.arc(0, 0, 8, Math.PI, 0); ctx.fill();
  ctx.fillStyle = '#fdf6ec';
  ctx.beginPath(); ctx.arc(0, 0, 8, 0, Math.PI); ctx.fill();
  ctx.fillStyle = '#2e3742';
  ctx.fillRect(-1.4, -17, 2.8, 10);
  ctx.fillStyle = dip > 8 ? '#ffd94e' : '#e4572e';
  ctx.beginPath(); ctx.arc(0, -18, 3.4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

// ---------------------------------------------------------------- HUD / UI
const buttons = []; // {x,y,w,h,label,action,active}
function button(x, y, w, h, label, action, opts = {}) {
  buttons.push({ x, y, w, h, label, action });
  ctx.save();
  ctx.fillStyle = opts.active ? 'rgba(255,201,71,0.92)' : 'rgba(14,32,46,0.78)';
  rr(ctx, x, y, w, h, 10); ctx.fill();
  ctx.strokeStyle = opts.active ? '#a86f10' : 'rgba(160,205,225,0.5)';
  ctx.lineWidth = 1.4;
  rr(ctx, x, y, w, h, 10); ctx.stroke();
  ctx.fillStyle = opts.active ? '#4a3205' : '#eaf4f8';
  ctx.font = `700 ${opts.font || 15}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2 + 1);
  ctx.restore();
}
function panelBox(x, y, w, h, title) {
  ctx.save();
  ctx.fillStyle = 'rgba(8,22,34,0.55)';
  ctx.fillRect(0, 0, W, H);
  const grad = ctx.createLinearGradient(0, y, 0, y + h);
  grad.addColorStop(0, '#17374a');
  grad.addColorStop(1, '#0e2434');
  ctx.fillStyle = grad;
  rr(ctx, x, y, w, h, 18); ctx.fill();
  ctx.strokeStyle = 'rgba(255,201,71,0.55)';
  ctx.lineWidth = 2;
  rr(ctx, x, y, w, h, 18); ctx.stroke();
  ctx.fillStyle = '#ffe9a3';
  ctx.font = '800 27px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText(title, x + 28, y + 42);
  ctx.restore();
  button(x + w - 116, y + 16, 88, 36, 'Close ✕', () => { G.panel = null; sfx.ui(); });
}

function drawHUD() {
  buttons.length = 0;
  // top bar
  ctx.save();
  ctx.fillStyle = 'rgba(10,26,40,0.72)';
  rr(ctx, 14, 12, 1252, 54, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(160,205,225,0.35)';
  rr(ctx, 14, 12, 1252, 54, 14); ctx.stroke();
  ctx.textBaseline = 'middle';
  // coins
  ctx.fillStyle = '#ffd94e';
  ctx.beginPath(); ctx.arc(46, 39, 13, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#a86f10';
  ctx.font = '900 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('¢', 46, 40);
  ctx.fillStyle = '#fff3d6';
  ctx.font = '800 21px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`${S.coins}`, 66, 40);
  // clock + weather + day
  ctx.font = '700 16px system-ui, sans-serif';
  ctx.fillStyle = '#cfe8f2';
  const phaseName = G.hour < 5 ? 'Deep night' : G.hour < 7.5 ? 'Dawn' : G.hour < 12 ? 'Morning' : G.hour < 17 ? 'Afternoon' : G.hour < 20 ? 'Dusk' : 'Night';
  ctx.fillText(`Day ${S.day} · ${fmtHour(G.hour)} ${phaseName} · ${G.weather.name}`, 150, 40);
  // zone tabs
  ZONES.forEach((z, i) => {
    const x = 520 + i * 152;
    const label = S.zones[i] ? z.name : `${z.name} · ${z.unlock}¢`;
    button(x, 21, 144, 36, label, () => travelTo(i), { active: S.zone === i, font: 13.5 });
  });
  ctx.restore();
  button(996, 21, 80, 36, 'Shop B', () => { G.panel = G.panel === 'shop' ? null : 'shop'; sfx.ui(); }, { active: G.panel === 'shop', font: 14 });
  button(1084, 21, 88, 36, 'Codex C', () => { G.panel = G.panel === 'codex' ? null : 'codex'; sfx.ui(); }, { active: G.panel === 'codex', font: 14 });
  button(1180, 21, 72, 36, 'Log L', () => { G.panel = G.panel === 'log' ? null : 'log'; sfx.ui(); }, { active: G.panel === 'log', font: 14 });

  // bait selector, bottom-left
  ctx.save();
  ctx.fillStyle = 'rgba(10,26,40,0.72)';
  rr(ctx, 14, H - 118, 470, 104, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(160,205,225,0.35)';
  rr(ctx, 14, H - 118, 470, 104, 14); ctx.stroke();
  ctx.fillStyle = '#9fc6d8';
  ctx.font = '700 12.5px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`BAIT  (Q to cycle)        ROD: ${rod().name}`, 30, H - 94);
  ctx.restore();
  BAITS.forEach((b, i) => {
    const x = 26 + i * 76;
    const count = S.bait[b.id] || 0;
    button(x, H - 82, 70, 54, '', () => { S.baitSel = b.id; sfx.ui(); save(); }, { active: S.baitSel === b.id });
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = S.baitSel === b.id ? '#4a3205' : (count > 0 ? '#eaf4f8' : '#7d97a6');
    ctx.font = '700 11.5px system-ui, sans-serif';
    const words = b.name.split(' ');
    ctx.fillText(words[0], x + 35, H - 62);
    ctx.fillText(words.slice(1).join(' ') || '', x + 35, H - 48);
    ctx.font = '800 13px system-ui, sans-serif';
    ctx.fillText(`×${count}`, x + 35, H - 34);
    ctx.restore();
  });

  // quest tracker, right
  ctx.save();
  ctx.fillStyle = 'rgba(10,26,40,0.66)';
  rr(ctx, W - 306, 78, 292, 34 + S.quests.length * 30, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(160,205,225,0.3)';
  rr(ctx, W - 306, 78, 292, 34 + S.quests.length * 30, 12); ctx.stroke();
  ctx.fillStyle = '#ffe9a3';
  ctx.font = '800 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('QUESTS', W - 288, 100);
  ctx.font = '600 13.5px system-ui, sans-serif';
  S.quests.forEach((q, i) => {
    const def = questDef(q.id);
    ctx.fillStyle = '#dceef5';
    ctx.fillText(def.text, W - 288, 126 + i * 30);
    ctx.fillStyle = '#9fe8a9';
    ctx.textAlign = 'right';
    ctx.fillText(`${Math.min(q.progress, def.goal)}/${def.goal} · ${def.reward}¢`, W - 28, 126 + i * 30);
    ctx.textAlign = 'left';
  });
  ctx.restore();

  // centre message
  if (G.msgTimer > 0 && G.msg) {
    ctx.save();
    ctx.globalAlpha = clamp(G.msgTimer, 0, 1);
    ctx.font = '700 21px system-ui, sans-serif';
    const w = ctx.measureText(G.msg).width + 44;
    ctx.fillStyle = 'rgba(10,26,40,0.8)';
    rr(ctx, W / 2 - w / 2, 84, w, 42, 12); ctx.fill();
    ctx.strokeStyle = 'rgba(255,201,71,0.5)';
    rr(ctx, W / 2 - w / 2, 84, w, 42, 12); ctx.stroke();
    ctx.fillStyle = '#fff3d6';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(G.msg, W / 2, 106);
    ctx.restore();
  }

  // toasts
  G.toasts.forEach((t, i) => {
    ctx.save();
    ctx.globalAlpha = clamp(t.life, 0, 1);
    ctx.font = '700 16px system-ui, sans-serif';
    const w = ctx.measureText(t.text).width + 36;
    ctx.fillStyle = 'rgba(10,26,40,0.85)';
    rr(ctx, W / 2 - w / 2, 140 + i * 40, w, 34, 10); ctx.fill();
    ctx.fillStyle = t.color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(t.text, W / 2, 158 + i * 40);
    ctx.restore();
  });

  // bottom-centre action hint / meters
  drawActionBar();
  // tip line
  ctx.save();
  ctx.fillStyle = 'rgba(220,238,245,0.75)';
  ctx.font = 'italic 600 14px Georgia, serif';
  ctx.textAlign = 'right';
  ctx.fillText(G.tip, W - 22, H - 20);
  ctx.restore();
}

function drawActionBar() {
  ctx.save();
  ctx.textAlign = 'center';
  if (G.phase === 'idle' && !G.panel) {
    ctx.fillStyle = 'rgba(10,26,40,0.78)';
    rr(ctx, W / 2 - 270, H - 92, 540, 52, 14); ctx.fill();
    ctx.strokeStyle = 'rgba(255,201,71,0.55)';
    rr(ctx, W / 2 - 270, H - 92, 540, 52, 14); ctx.stroke();
    ctx.fillStyle = '#fff3d6';
    ctx.font = '800 19px system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText('HOLD  Space / Mouse  to charge — release to cast', W / 2, H - 66);
  } else if (G.phase === 'charging') {
    const x = W / 2 - 260, y = H - 92, w = 520;
    ctx.fillStyle = 'rgba(10,26,40,0.82)';
    rr(ctx, x - 14, y - 12, w + 28, 66, 14); ctx.fill();
    const grad = ctx.createLinearGradient(x, 0, x + w, 0);
    grad.addColorStop(0, '#7fd08a'); grad.addColorStop(0.62, '#ffd94e'); grad.addColorStop(1, '#e4572e');
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    rr(ctx, x, y + 14, w, 20, 10); ctx.fill();
    ctx.fillStyle = grad;
    rr(ctx, x, y + 14, Math.max(20, w * G.power), 20, 10); ctx.fill();
    // where the ring sits on the power scale
    const maxDist = 780 * rod().cast * (S.gear.boots ? 1.15 : 1);
    const ringPower = clamp((G.ringX - 360 - 130) / maxDist, 0, 1);
    ctx.fillStyle = '#ffd94e';
    ctx.beginPath();
    ctx.moveTo(x + w * ringPower, y + 6);
    ctx.lineTo(x + w * ringPower - 7, y - 6);
    ctx.lineTo(x + w * ringPower + 7, y - 6);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff3d6';
    ctx.font = '800 15px system-ui, sans-serif';
    ctx.fillText('Release at the golden marker for a perfect cast', W / 2, y - 24 + 14);
  } else if (G.phase === 'waiting') {
    ctx.fillStyle = 'rgba(10,26,40,0.7)';
    rr(ctx, W / 2 - 240, H - 84, 480, 44, 12); ctx.fill();
    ctx.fillStyle = '#dceef5';
    ctx.font = '700 16.5px system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText('Watch the bobber… strike on the big dip!', W / 2, H - 62);
  } else if (G.phase === 'fight' && G.fight) {
    const f = G.fight;
    const x = W / 2 - 148, y = H - 128, w = 580;
    ctx.fillStyle = 'rgba(10,26,40,0.85)';
    rr(ctx, x - 16, y - 14, w + 32, 104, 16); ctx.fill();
    ctx.strokeStyle = f.tension > rod().safe ? 'rgba(255,110,100,0.9)' : 'rgba(160,205,225,0.4)';
    ctx.lineWidth = 2;
    rr(ctx, x - 16, y - 14, w + 32, 104, 16); ctx.stroke();
    ctx.fillStyle = '#fff3d6';
    ctx.font = '800 16px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(f.running > 0 ? 'IT RUNS — RELEASE!' : (G.holding ? 'Reeling…' : 'HOLD to reel — ease off when tension spikes'), x, y + 4);
    ctx.textAlign = 'right';
    ctx.fillStyle = RARITY[f.sp.rarity].color;
    ctx.fillText('★'.repeat(RARITY[f.sp.rarity].stars), x + w, y + 4);
    ctx.textAlign = 'left';
    // progress (distance to landing)
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    rr(ctx, x, y + 16, w, 16, 8); ctx.fill();
    ctx.fillStyle = '#5fb4e8';
    rr(ctx, x, y + 16, Math.max(16, w * f.progress), 16, 8); ctx.fill();
    ctx.fillStyle = '#dceef5';
    ctx.font = '700 12px system-ui, sans-serif';
    ctx.fillText('LANDING', x + 8, y + 28);
    // tension with safe zone
    const ty = y + 44;
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    rr(ctx, x, ty, w, 20, 9); ctx.fill();
    ctx.fillStyle = 'rgba(127,208,138,0.5)';
    rr(ctx, x, ty, w * rod().safe, 20, 9); ctx.fill();
    ctx.fillStyle = 'rgba(228,87,46,0.55)';
    ctx.fillRect(x + w * rod().safe, ty, w * (1 - rod().safe), 20);
    const tGrad = ctx.createLinearGradient(x, 0, x + w, 0);
    tGrad.addColorStop(0, '#ffe9a3'); tGrad.addColorStop(0.7, '#ffb14e'); tGrad.addColorStop(1, '#ff5a4e');
    ctx.fillStyle = tGrad;
    rr(ctx, x, ty, Math.max(14, w * clamp(f.tension, 0, 1)), 20, 9); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = '800 12.5px system-ui, sans-serif';
    ctx.fillText('LINE TENSION', x + 8, ty + 14);
    if (f.tension > rod().safe) {
      ctx.fillStyle = '#ff8a7a';
      ctx.textAlign = 'right';
      ctx.font = '900 15px system-ui, sans-serif';
      ctx.fillText('⚠ LINE ABOUT TO SNAP', x + w, ty + 15);
    }
  }
  ctx.restore();
}

function travelTo(i) {
  if (G.phase === 'fight' || G.phase === 'waiting' || G.phase === 'bite') { say('Not while a fish is on — finish this cast first.', 2.6); return; }
  if (!S.zones[i]) {
    const z = ZONES[i];
    if (S.coins >= z.unlock) {
      S.coins -= z.unlock;
      S.zones[i] = true;
      toast(`Unlocked ${z.name}!`, '#9fe8a9');
      sfx.buy();
    } else {
      say(`${z.name} needs a boat licence: ${z.unlock} coins. You have ${S.coins}.`, 3.2);
      sfx.miss();
      return;
    }
  }
  S.zone = i;
  G.phase = 'idle'; G.bobber = null; G.wait = null;
  resetAmbient();
  newRing();
  say(`${zone().name} — ${zone().desc}`, 3.6);
  sfx.ui();
  save();
}

// ---------------------------------------------------------------- panels
function shopRow(x, y, w, title, desc, priceLabel, canAfford, owned, action) {
  ctx.save();
  ctx.fillStyle = owned ? 'rgba(127,208,138,0.13)' : 'rgba(255,255,255,0.05)';
  rr(ctx, x, y, w, 46, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(160,205,225,0.22)';
  rr(ctx, x, y, w, 46, 10); ctx.stroke();
  ctx.fillStyle = '#f2f8fa';
  ctx.font = '700 15.5px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(title, x + 14, y + 20);
  ctx.fillStyle = '#9fc6d8';
  ctx.font = '600 12.5px system-ui, sans-serif';
  ctx.fillText(desc, x + 14, y + 38);
  ctx.restore();
  if (owned) {
    ctx.save();
    ctx.fillStyle = '#9fe8a9';
    ctx.font = '800 14px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(priceLabel, x + w - 16, y + 28);
    ctx.restore();
  } else {
    button(x + w - 118, y + 6, 104, 34, priceLabel, action, { active: canAfford, font: 14 });
  }
}
function drawShop() {
  const x = 190, y = 84, w = 900, h = 560;
  panelBox(x, y, w, h, 'The Tackle Shed');
  ctx.save();
  ctx.fillStyle = '#ffd94e';
  ctx.font = '800 18px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`${S.coins} coins`, x + w - 140, y + 42);
  ctx.restore();
  const colW = (w - 72) / 2;
  // left: rods + gear
  ctx.save();
  ctx.fillStyle = '#ffe9a3';
  ctx.font = '800 15px system-ui, sans-serif';
  ctx.fillText('RODS', x + 28, y + 76);
  ctx.restore();
  RODS.forEach((r, i) => {
    const owned = i <= S.rod;
    const isNext = i === S.rod + 1;
    shopRow(x + 28, y + 88 + i * 54, colW, r.name, r.desc,
      owned ? (i === S.rod ? 'EQUIPPED' : 'OWNED') : `${r.price}¢`,
      isNext && S.coins >= r.price, owned,
      () => {
        if (!isNext) { say('Buy rods in order — the shed insists.', 2.4); return; }
        if (S.coins < r.price) { say(`Need ${r.price} coins for the ${r.name}.`, 2.6); sfx.miss(); return; }
        S.coins -= r.price; S.rod = i;
        toast(`${r.name} equipped — wider safe tension, faster reel.`, '#9fe8a9');
        sfx.buy(); save();
      });
  });
  // right: bait + gear
  ctx.save();
  ctx.fillStyle = '#ffe9a3';
  ctx.font = '800 15px system-ui, sans-serif';
  ctx.fillText('BAIT  (packs of 5)', x + 44 + colW, y + 76);
  ctx.restore();
  BAITS.forEach((b, i) => {
    const price = b.price * 5;
    shopRow(x + 44 + colW, y + 88 + i * 54, colW, `${b.name}  ×${S.bait[b.id] || 0}`, b.desc,
      `${price}¢`, S.coins >= price, false,
      () => {
        if (S.coins < price) { say('Not enough coins for that bait.', 2.4); sfx.miss(); return; }
        S.coins -= price;
        S.bait[b.id] = (S.bait[b.id] || 0) + 5;
        S.baitSel = b.id;
        sfx.buy(); save();
      });
  });
  ctx.save();
  ctx.fillStyle = '#ffe9a3';
  ctx.font = '800 15px system-ui, sans-serif';
  ctx.fillText('GEAR', x + 28, y + 88 + 5 * 54 + 22);
  ctx.restore();
  GEAR.forEach((g, i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const owned = !!S.gear[g.id];
    shopRow(x + 28 + col * (colW + 16), y + 88 + 5 * 54 + 34 + row * 54, colW, g.name, g.desc,
      owned ? 'OWNED' : `${g.price}¢`, !owned && S.coins >= g.price, owned,
      () => {
        if (S.coins < g.price) { say(`Need ${g.price} coins for ${g.name}.`, 2.6); sfx.miss(); return; }
        S.coins -= g.price; S.gear[g.id] = true;
        toast(`${g.name} — ${g.desc}`, '#9fe8a9');
        sfx.buy(); save();
      });
  });
}

function drawCodex() {
  const x = 130, y = 76, w = 1020, h = 576;
  panelBox(x, y, w, h, 'The Angler’s Codex');
  const known = Object.keys(S.codex).length;
  ctx.save();
  ctx.fillStyle = '#cfe8f2';
  ctx.font = '700 16px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`${known} / ${SPECIES.length} species recorded`, x + w - 140, y + 42);
  ctx.restore();
  const cols = 4, cw = (w - 64) / cols, ch = 118;
  SPECIES.forEach((sp, i) => {
    const cx = x + 24 + (i % cols) * cw;
    const cy = y + 66 + Math.floor(i / cols) * (ch + 8);
    const entry = S.codex[sp.id];
    ctx.save();
    ctx.fillStyle = entry ? 'rgba(255,255,255,0.07)' : 'rgba(255,255,255,0.03)';
    rr(ctx, cx, cy, cw - 12, ch, 12); ctx.fill();
    ctx.strokeStyle = entry ? RARITY[sp.rarity].color : 'rgba(160,205,225,0.2)';
    ctx.lineWidth = entry ? 1.8 : 1;
    rr(ctx, cx, cy, cw - 12, ch, 12); ctx.stroke();
    ctx.translate(cx + (cw - 12) / 2, cy + 42);
    drawFish(ctx, sp, 118, G.t * 5 + i, { silhouette: !entry });
    ctx.restore();
    ctx.save();
    ctx.textAlign = 'center';
    if (entry) {
      ctx.fillStyle = '#f2f8fa';
      ctx.font = '800 15px system-ui, sans-serif';
      ctx.fillText(sp.name, cx + (cw - 12) / 2, cy + 82);
      ctx.fillStyle = RARITY[sp.rarity].color;
      ctx.font = '700 12px system-ui, sans-serif';
      ctx.fillText(`${RARITY[sp.rarity].name} · ${ZONES[sp.zone].name}`, cx + (cw - 12) / 2, cy + 99);
      ctx.fillStyle = '#9fc6d8';
      ctx.fillText(`caught ×${entry.count} · best ${entry.bestKg.toFixed(2)} kg`, cx + (cw - 12) / 2, cy + 113);
    } else {
      ctx.fillStyle = '#7d97a6';
      ctx.font = '800 15px system-ui, sans-serif';
      ctx.fillText('???', cx + (cw - 12) / 2, cy + 82);
      ctx.font = '600 12px system-ui, sans-serif';
      const baitName = BAITS.find((b) => b.id === sp.bait).name;
      ctx.fillText(`${ZONES[sp.zone].name} · loves ${baitName}`, cx + (cw - 12) / 2, cy + 99);
      ctx.fillText(`feeds ${fmtHour(sp.active[0])}–${fmtHour(sp.active[1])}`, cx + (cw - 12) / 2, cy + 113);
    }
    ctx.restore();
  });
}

function drawLog() {
  const x = 330, y = 92, w = 620, h = 540;
  panelBox(x, y, w, h, `Day ${S.day} — the creel log`);
  const total = S.log.reduce((a, e) => a + e.coins, 0);
  const best = S.log.reduce((a, e) => (e.kg > (a?.kg || 0) ? e : a), null);
  ctx.save();
  ctx.fillStyle = '#cfe8f2';
  ctx.font = '700 16px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(S.log.length ? `${S.log.length} fish landed today · worth ${total} coins` : 'Nothing landed yet today. The water is waiting.', x + 28, y + 76);
  if (best) {
    ctx.fillStyle = '#ffe9a3';
    ctx.fillText(`Best of the day: ${best.name}, ${best.kg.toFixed(2)} kg`, x + 28, y + 102);
  }
  ctx.font = '600 15px system-ui, sans-serif';
  const rows = S.log.slice(-13).reverse();
  rows.forEach((e, i) => {
    const ry = y + 142 + i * 29;
    ctx.fillStyle = RARITY[e.rarity].color;
    ctx.fillText('★'.repeat(RARITY[e.rarity].stars), x + 28, ry);
    ctx.fillStyle = '#f2f8fa';
    ctx.fillText(e.name, x + 118, ry);
    ctx.fillStyle = '#9fc6d8';
    ctx.fillText(`${e.kg.toFixed(2)} kg · ${fmtHour(e.hour)}`, x + 330, ry);
    ctx.fillStyle = '#ffd94e';
    ctx.textAlign = 'right';
    ctx.fillText(`+${e.coins}¢`, x + w - 28, ry);
    ctx.textAlign = 'left';
  });
  ctx.fillStyle = '#9fc6d8';
  ctx.font = '600 13.5px system-ui, sans-serif';
  ctx.fillText(`All time: ${S.stats.caught} fish · ${S.stats.earned} coins earned · ${S.stats.perfect} perfect casts · ${S.stats.snapped} snapped lines`, x + 28, y + h - 24);
  ctx.restore();
}

function drawHelp() {
  const x = 300, y = 96, w = 680, h = 528;
  panelBox(x, y, w, h, 'How to fish');
  const lines = [
    ['Cast', 'Hold Space or the mouse to charge, release to throw.'],
    ['', 'Land in the golden ring for a perfect cast — faster, richer bites.'],
    ['Strike', 'Nibbles are questions. When the bobber plunges and “!” appears,'],
    ['', 'press Space / click at once. Too early or too late spooks the fish.'],
    ['Fight', 'Hold to reel, release to cool the tension. When the fish runs,'],
    ['', 'let go — reeling through a run snaps the line.'],
    ['Waters', 'Willow Pond teaches, Ember River tests, Moonlit Bay rewards.'],
    ['', 'Unlock new water from the tabs up top. Keys 1–3 travel.'],
    ['Tackle', 'B shop · C codex · L log · Q cycle bait · M mute · H help.'],
    ['Hours', 'Species feed on their own schedules; weather bends the odds.'],
    ['', 'The codex hints where, when and on what each fish bites.'],
  ];
  ctx.save();
  lines.forEach(([head, text], i) => {
    const ly = y + 92 + i * 36;
    if (head) {
      ctx.fillStyle = '#ffe9a3';
      ctx.font = '800 16px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(head, x + 32, ly);
    }
    ctx.fillStyle = '#dceef5';
    ctx.font = '600 15.5px system-ui, sans-serif';
    ctx.fillText(text, x + 130, ly);
  });
  ctx.restore();
}

// ---------------------------------------------------------------- catch card
function drawCard() {
  const c = G.card;
  if (!c) return;
  const sp = c.sp;
  const pop = Math.min(1, c.t * 3.2);
  const ease = 1 - Math.pow(1 - pop, 3);
  const w = 560, h = 380;
  const x = W / 2 - w / 2, y = 150 + (1 - ease) * 40;
  ctx.save();
  ctx.fillStyle = 'rgba(8,22,34,0.45)';
  ctx.fillRect(0, 0, W, H);
  const grad = ctx.createLinearGradient(0, y, 0, y + h);
  grad.addColorStop(0, '#1d4258');
  grad.addColorStop(1, '#102a3c');
  ctx.fillStyle = grad;
  rr(ctx, x, y, w, h, 22); ctx.fill();
  ctx.strokeStyle = RARITY[sp.rarity].color;
  ctx.lineWidth = 3;
  rr(ctx, x, y, w, h, 22); ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = RARITY[sp.rarity].color;
  ctx.font = '900 17px system-ui, sans-serif';
  ctx.fillText(`${RARITY[sp.rarity].name.toUpperCase()}  ${'★'.repeat(RARITY[sp.rarity].stars)}`, W / 2, y + 40);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 40px Georgia, serif';
  ctx.fillText(sp.name, W / 2, y + 84);
  // the fish, big and proud, with a slow wag
  ctx.save();
  ctx.translate(W / 2, y + 168);
  const bobY = Math.sin(G.t * 2.4) * 5;
  ctx.translate(0, bobY);
  drawFish(ctx, sp, 300, G.t * 6);
  ctx.restore();
  ctx.fillStyle = '#dceef5';
  ctx.font = '700 20px system-ui, sans-serif';
  ctx.fillText(`${c.kg.toFixed(2)} kg   ·   ${c.cm.toFixed(0)} cm`, W / 2, y + 252);
  ctx.fillStyle = '#ffd94e';
  ctx.font = '900 24px system-ui, sans-serif';
  ctx.fillText(`Sold for ${c.coins} coins`, W / 2, y + 288);
  ctx.fillStyle = '#a8c8d8';
  ctx.font = 'italic 600 15.5px Georgia, serif';
  wrapText(sp.blurb, W / 2, y + 318, w - 90, 21);
  const badges = [];
  if (c.isNew) badges.push('NEW SPECIES!');
  if (c.isRecord && !c.isNew) badges.push('NEW RECORD!');
  badges.forEach((b, i) => {
    ctx.save();
    ctx.translate(x + w - 30, y + 26 + i * 4);
    ctx.rotate(0.16);
    ctx.fillStyle = '#ffd94e';
    rr(ctx, -78, -17, 156, 34, 17); ctx.fill();
    ctx.fillStyle = '#4a3205';
    ctx.font = '900 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(b, 0, 1);
    ctx.restore();
  });
  if (c.t > 0.7) {
    ctx.fillStyle = `rgba(220,238,245,${0.55 + 0.45 * Math.sin(G.t * 4)})`;
    ctx.font = '700 15px system-ui, sans-serif';
    ctx.fillText('Click or press Space to cast again', W / 2, y + h - 18);
  }
  ctx.restore();
}
function wrapText(text, cx, y, maxW, lineH) {
  const words = text.split(' ');
  let line = '', yy = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, cx, yy);
      line = word; yy += lineH;
    } else line = test;
  }
  if (line) ctx.fillText(line, cx, yy);
}

// ---------------------------------------------------------------- title
function drawTitle() {
  buttons.length = 0;
  ctx.save();
  const grad = ctx.createLinearGradient(0, 0, 0, 380);
  grad.addColorStop(0, 'rgba(8,22,38,0.34)');
  grad.addColorStop(1, 'rgba(8,22,38,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, 380);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9a3';
  ctx.font = '900 92px Georgia, serif';
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 5;
  ctx.fillText('Tideglass Angler', W / 2, 138);
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.fillStyle = '#eaf6fa';
  ctx.font = 'italic 600 24px Georgia, serif';
  ctx.fillText('Cast for the golden ring. Read the nibbles. Win the tension.', W / 2, 182);
  ctx.font = '600 17px system-ui, sans-serif';
  ctx.fillStyle = '#cfe8f2';
  ctx.fillText('14 species · 3 waters · day, dusk and deep night · a codex to fill', W / 2, 216);
  ctx.restore();
  const pulse = 1 + Math.sin(G.t * 3) * 0.03;
  ctx.save();
  ctx.translate(W / 2, 292);
  ctx.scale(pulse, pulse);
  ctx.translate(-W / 2, -292);
  button(W / 2 - 150, 262, 300, 60, '▶  Start fishing', startGame, { active: true, font: 22 });
  ctx.restore();
  button(W / 2 - 150, 336, 300, 46, 'How to fish  (H)', () => { G.panel = 'help'; sfx.ui(); }, { font: 16 });
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(234,246,250,0.9)';
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.fillText('Hold Space / mouse to charge a cast · strike on the “!” · hold to reel, release on the run', W / 2, H - 64);
  ctx.fillStyle = 'rgba(207,232,242,0.75)';
  ctx.font = 'italic 600 14.5px Georgia, serif';
  ctx.fillText(G.tip, W / 2, H - 36);
  ctx.restore();
  if (G.panel === 'help') drawHelp();
}
function startGame() {
  audioInit();
  G.screen = 'play';
  G.panel = null;
  say(`${zone().name} — ${zone().desc}`, 4);
  announce('Tideglass Angler. Hold space to charge a cast, release to throw.');
  sfx.ui();
}

// ---------------------------------------------------------------- input
let viewScale = 1, viewOX = 0, viewOY = 0;
function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  viewScale = Math.min(canvas.width / W, canvas.height / H);
  viewOX = (canvas.width - W * viewScale) / 2;
  viewOY = (canvas.height - H * viewScale) / 2;
}
window.addEventListener('resize', resize);
resize();

function toGame(ev) {
  const rect = canvas.getBoundingClientRect();
  const px = (ev.clientX - rect.left) * (canvas.width / rect.width);
  const py = (ev.clientY - rect.top) * (canvas.height / rect.height);
  return { x: (px - viewOX) / viewScale, y: (py - viewOY) / viewScale };
}
function hitButton(p) {
  for (let i = buttons.length - 1; i >= 0; i--) {
    const b = buttons[i];
    if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) { b.action(); return true; }
  }
  return false;
}

function pressDown() {
  audioInit();
  if (SHOT) return; // staged screenshot scenes hold their pose
  if (G.screen !== 'play' || G.panel) return;
  G.holding = true;
  if (G.phase === 'idle') startCharge();
  else if (G.phase === 'waiting' || G.phase === 'bite') strike();
  else if (G.phase === 'caught' && G.card.t > 0.7) { G.phase = 'idle'; G.card = null; }
}
function pressUp() {
  G.holding = false;
  if (G.screen === 'play' && !G.panel && G.phase === 'charging') releaseCast();
}

canvas.addEventListener('pointerdown', (ev) => {
  const p = toGame(ev);
  audioInit();
  if (hitButton(p)) return;
  pressDown();
});
window.addEventListener('pointerup', pressUp);
canvas.addEventListener('pointermove', (ev) => { G.aimX = toGame(ev).x; });

window.addEventListener('keydown', (ev) => {
  if (ev.repeat) return;
  const k = ev.key.toLowerCase();
  if (k === ' ' || k === 'enter') {
    ev.preventDefault();
    if (G.screen === 'title' && !G.panel) { startGame(); return; }
    if (G.panel) { G.panel = null; return; }
    pressDown();
  } else if (k === 'b') { if (G.screen === 'play') G.panel = G.panel === 'shop' ? null : 'shop'; }
  else if (k === 'c') { if (G.screen === 'play') G.panel = G.panel === 'codex' ? null : 'codex'; }
  else if (k === 'l') { if (G.screen === 'play') G.panel = G.panel === 'log' ? null : 'log'; }
  else if (k === 'h') { G.panel = G.panel === 'help' ? null : 'help'; }
  else if (k === 'm') { audioInit(); setMuted(!isMuted()); toast(isMuted() ? 'Sound off' : 'Sound on'); }
  else if (k === 'escape') { G.panel = null; }
  else if (k === 'q' && G.screen === 'play') {
    const idx = BAITS.findIndex((b) => b.id === S.baitSel);
    for (let i = 1; i <= BAITS.length; i++) {
      const next = BAITS[(idx + i) % BAITS.length];
      if ((S.bait[next.id] || 0) > 0) { S.baitSel = next.id; break; }
    }
    say(`Bait: ${BAITS.find((b) => b.id === S.baitSel).name} ×${S.bait[S.baitSel] || 0}`, 1.6);
    sfx.ui(); save();
  }
  else if (['1', '2', '3'].includes(k) && G.screen === 'play' && !G.panel) travelTo(parseInt(k, 10) - 1);
});
window.addEventListener('keyup', (ev) => {
  if (ev.key === ' ') { ev.preventDefault(); pressUp(); }
});

// ---------------------------------------------------------------- shot staging
// Deterministic scenes for screenshots: ?shot=title|fight|catch|codex
function stageShot() {
  if (!SHOT) return;
  G.weather = WEATHERS[1];
  if (SHOT === 'title') {
    G.screen = 'title';
    G.hour = 18.55;
    G.jumpers.push({ sp: SPECIES[3], x: 880, t: 0.55, dur: 1.7, len: 104 });
    G.jumpers.push({ sp: SPECIES[1], x: 1040, t: 0.3, dur: 1.7, len: 76 });
  } else if (SHOT === 'fight') {
    S.zones = [true, true, true]; S.zone = 1; S.rod = 2; S.coins = 486;
    S.bait = { crumb: 4, worm: 6, corn: 2, fly: 7, spinner: 5, shrimp: 0 };
    S.baitSel = 'spinner';
    G.screen = 'play';
    G.hour = 17.6;
    G.phase = 'fight';
    G.bobber = { x: 880, y: WATER_Y, dip: 10, state: 'fight' };
    const sp = SPECIES.find((s) => s.id === 'stonejaw');
    G.fight = { sp, kg: 8.4, cm: 96, sizeT: 0.72, distance01: 0.8, progress: 0.58, tension: 0.71, danger: 0.4, runTimer: 9, running: 0.9, fishX: 700, fishY: WATER_Y + 40, thrash: 2.2, clickTimer: 9 };
    G.holding = false;
    resetAmbient();
    say('It runs — let go of the reel!', 9);
  } else if (SHOT === 'catch') {
    S.zones = [true, true, true]; S.zone = 2; S.rod = 3; S.coins = 912;
    S.bait = { crumb: 2, worm: 4, corn: 0, fly: 3, spinner: 6, shrimp: 9 };
    S.baitSel = 'shrimp';
    S.log = [
      { name: 'Tide Perch', kg: 0.84, coins: 18, rarity: 0, hour: 20.4 },
      { name: 'Lanternfish', kg: 1.62, coins: 148, rarity: 2, hour: 21.2 },
    ];
    S.day = 3; S.logDay = 3;
    G.screen = 'play';
    G.hour = 21.55;
    G.phase = 'caught';
    const sp = SPECIES.find((s) => s.id === 'lanternfish');
    G.card = { sp, kg: 1.62, cm: 41, coins: 148, isNew: true, isRecord: true, t: 1.4 };
    resetAmbient();
  } else if (SHOT === 'codex') {
    S.coins = 640; S.rod = 2;
    for (const id of ['mottle', 'sunperch', 'reedpike', 'pondkoi', 'embertrout', 'rapidbass', 'tideperch', 'lanternfish']) {
      const sp = SPECIES.find((s) => s.id === id);
      S.codex[id] = { count: 2 + (id.length % 5), bestKg: (sp.kg[0] + sp.kg[1]) / 2 };
    }
    G.screen = 'play';
    G.hour = 10.4;
    G.panel = 'codex';
    resetAmbient();
  }
}
stageShot();

// ---------------------------------------------------------------- main loop
let lastTs = performance.now();
function frame(ts) {
  const dt = Math.min(0.05, (ts - lastTs) / 1000);
  lastTs = ts;
  update(dt);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#0a1826';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(viewScale, 0, 0, viewScale, viewOX, viewOY);
  if (G.shake > 0) ctx.translate(rand(-1, 1) * G.shake * 7, rand(-1, 1) * G.shake * 5);
  const p = palette();
  drawScene(p);
  if (G.screen === 'title') drawTitle();
  else {
    drawHUD();
    if (G.phase === 'caught') drawCard();
    if (G.panel === 'shop') drawShop();
    else if (G.panel === 'codex') drawCodex();
    else if (G.panel === 'log') drawLog();
    else if (G.panel === 'help') drawHelp();
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
