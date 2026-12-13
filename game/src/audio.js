// Ashen Banner - all sound is synthesized with WebAudio: sword rings,
// bow twangs, fireball booms, healing chimes, and a slow ember-drum
// music loop in a minor key. No audio files, no network requests.

let ctx = null;
let master = null;
let muted = false;
let musicTimer = null;
let step = 0;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
    startMusic();
  } catch (e) { ctx = null; }
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}
export const isMuted = () => muted;

function tone(freq, dur, type = 'sine', vol = 0.2, slideTo = null, delay = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(gain).connect(master);
  osc.start(t0); osc.stop(t0 + dur + 0.02);
}

function noise(dur, vol = 0.2, filterFreq = 1200, delay = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.floor(ctx.sampleRate * dur);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass'; filter.frequency.value = filterFreq;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  src.connect(filter).connect(gain).connect(master);
  src.start(t0);
}

export const sfx = {
  select: () => tone(660, 0.07, 'triangle', 0.12),
  move: () => { noise(0.12, 0.05, 700); tone(180, 0.1, 'sine', 0.05, 120); },
  sword: () => { noise(0.16, 0.22, 3800); tone(1250, 0.22, 'square', 0.05, 420); },
  bow: () => { tone(320, 0.14, 'triangle', 0.16, 90); noise(0.1, 0.08, 2400, 0.02); },
  magic: () => { tone(880, 0.3, 'sine', 0.14, 1760); tone(1320, 0.34, 'triangle', 0.08, 660, 0.05); },
  fireball: () => { noise(0.55, 0.34, 500); tone(90, 0.5, 'sine', 0.3, 38); },
  heal: () => { tone(523, 0.35, 'sine', 0.12); tone(659, 0.4, 'sine', 0.12, null, 0.12); tone(784, 0.5, 'sine', 0.12, null, 0.24); },
  hurt: () => tone(200, 0.16, 'sawtooth', 0.12, 90),
  crit: () => { noise(0.2, 0.26, 5000); tone(1560, 0.3, 'square', 0.07, 520); },
  miss: () => noise(0.14, 0.09, 1600),
  death: () => { tone(330, 0.5, 'triangle', 0.16, 65); noise(0.4, 0.12, 600); },
  levelup: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.32, 'triangle', 0.14, null, i * 0.11)),
  victory: () => [392, 523, 659, 784, 1046].forEach((f, i) => tone(f, 0.55, 'triangle', 0.16, null, i * 0.16)),
  defeat: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.6, 'triangle', 0.15, null, i * 0.22)),
  turn: () => tone(494, 0.12, 'triangle', 0.1),
  denied: () => tone(160, 0.16, 'square', 0.08, 120),
};

// A slow war-drum and low-string loop: D minor, one bar of four beats,
// a plucked motif over it. Quiet enough to think over.
const BASS = [73.4, 73.4, 87.3, 65.4, 73.4, 73.4, 98.0, 87.3];
const MOTIF = [293.7, 0, 349.2, 293.7, 261.6, 0, 220.0, 0, 293.7, 0, 440.0, 349.2, 293.7, 0, 0, 0];

function startMusic() {
  if (musicTimer) return;
  musicTimer = setInterval(() => {
    if (!ctx || muted) return;
    const s = step % 16;
    if (s % 4 === 0) { tone(58, 0.34, 'sine', 0.32, 40); noise(0.1, 0.05, 400); }
    if (s % 8 === 4) noise(0.16, 0.07, 900);
    if (s % 2 === 0) tone(BASS[(s / 2) % 8], 0.5, 'triangle', 0.1);
    if (MOTIF[s]) tone(MOTIF[s], 0.42, 'triangle', 0.055);
    step++;
  }, 300);
}
