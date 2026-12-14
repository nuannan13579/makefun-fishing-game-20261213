// Tideglass Angler — all sound is synthesized live with WebAudio. No audio files.
// Gentle water noise, cast whoosh, splash, nibble ticks, the strike sting,
// reel clicks under tension, and a soft chime arpeggio when a fish is landed.

let ctx = null;
let master = null;
let muted = false;
let waterGain = null;

export function audioInit() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.55;
    master.connect(ctx.destination);
    startWater();
  } catch (e) { ctx = null; }
}

export function setMuted(m) {
  muted = m;
  if (master) master.gain.linearRampToValueAtTime(m ? 0 : 0.55, ctx.currentTime + 0.15);
}
export function isMuted() { return muted; }

function noiseBuffer(seconds) {
  const buf = ctx.createBuffer(1, Math.max(1, ctx.sampleRate * seconds), ctx.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < d.length; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.03 * white) / 1.03; // brownish, soft
    d[i] = last * 3.2;
  }
  return buf;
}

function startWater() {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(4);
  src.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 420;
  waterGain = ctx.createGain();
  waterGain.gain.value = 0.05;
  src.connect(filter).connect(waterGain).connect(master);
  src.start();
  // slow swell, like small waves arriving
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.09;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 0.022;
  lfo.connect(lfoGain).connect(waterGain.gain);
  lfo.start();
}

function tone(freq, dur, { type = 'sine', gain = 0.2, slideTo = null, delay = 0 } = {}) {
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(master);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

function noiseBurst(dur, { freq = 900, q = 0.8, gain = 0.25, delay = 0, type = 'bandpass' } = {}) {
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(dur + 0.1);
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = freq;
  filter.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(filter).connect(g).connect(master);
  src.start(t);
  src.stop(t + dur + 0.1);
}

export const sfx = {
  castCharge() { tone(180, 0.5, { type: 'sine', gain: 0.05, slideTo: 420 }); },
  cast() { noiseBurst(0.45, { freq: 1400, gain: 0.12 }); },
  splash(big = false) {
    noiseBurst(big ? 0.5 : 0.3, { freq: big ? 700 : 950, gain: big ? 0.3 : 0.18, type: 'lowpass' });
    tone(big ? 220 : 330, 0.18, { gain: 0.06, slideTo: 90 });
  },
  nibble() { tone(880, 0.07, { type: 'triangle', gain: 0.08 }); },
  bite() {
    tone(1180, 0.16, { type: 'triangle', gain: 0.22 });
    tone(1560, 0.22, { type: 'triangle', gain: 0.18, delay: 0.07 });
    noiseBurst(0.25, { freq: 800, gain: 0.2, type: 'lowpass' });
  },
  hook() { tone(520, 0.2, { type: 'triangle', gain: 0.2, slideTo: 980 }); },
  miss() { tone(300, 0.35, { gain: 0.12, slideTo: 140 }); },
  reelClick(fast = false) { noiseBurst(0.04, { freq: fast ? 2600 : 1900, gain: 0.07, q: 2 }); },
  strain() { tone(140, 0.3, { type: 'sawtooth', gain: 0.045, slideTo: 190 }); },
  snap() {
    noiseBurst(0.12, { freq: 3200, gain: 0.25, q: 1.5 });
    tone(900, 0.4, { gain: 0.1, slideTo: 160, delay: 0.03 });
  },
  catchFanfare(rarity = 0) {
    const base = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    const n = 3 + Math.min(2, rarity);
    for (let i = 0; i < n; i++) tone(base[i], 0.5, { type: 'triangle', gain: 0.16, delay: i * 0.09 });
    noiseBurst(0.6, { freq: 600, gain: 0.16, type: 'lowpass' });
  },
  coin() { tone(1568, 0.12, { type: 'square', gain: 0.05 }); tone(2093, 0.25, { type: 'square', gain: 0.05, delay: 0.07 }); },
  buy() { sfx.coin(); tone(784, 0.2, { type: 'triangle', gain: 0.12, delay: 0.02 }); },
  quest() { [659.25, 880, 1174.66].forEach((f, i) => tone(f, 0.4, { type: 'triangle', gain: 0.14, delay: i * 0.1 })); },
  ui() { tone(660, 0.06, { type: 'triangle', gain: 0.06 }); },
  jump() { noiseBurst(0.35, { freq: 1000, gain: 0.1, type: 'lowpass' }); },
  thunder() { noiseBurst(1.4, { freq: 120, gain: 0.2, type: 'lowpass' }); },
};
