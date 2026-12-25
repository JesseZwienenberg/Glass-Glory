/**
 * All sound is made on the spot with Web Audio: rackets, turf, glass, wire, and the people
 * behind the glass. Slow motion lowers everything a little.
 */
import type { Mark, Stroke } from '../match/film.ts';

let ctx: AudioContext | null = null;
let master: GainNode;
let hush: GainNode;
let noise: AudioBuffer;
let murmur: GainNode | null = null;
/** How loud the hall is when nothing happens. */
const MURMUR = 0.09;
const on = { sound: true, crowd: true };

function setUp(): AudioContext {
  if (ctx) return ctx;
  ctx = new AudioContext();
  master = ctx.createGain();
  master.gain.value = 0.8;
  // Rounds off peaks when sounds pile up. A compressor would swallow the crack of a racket.
  const squash = ctx.createWaveShaper();
  squash.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * 1.6) / Math.tanh(1.6));
  master.connect(squash).connect(ctx.destination);
  hush = ctx.createGain();
  hush.connect(master);
  noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return ctx;
}

/** Browsers only allow sound after a touch. */
export function wake(): void {
  const c = setUp();
  if (c.state === 'suspended' && on.sound && !document.hidden) void c.resume();
  if (!murmur) startMurmur();
}

export function sleep(): void {
  void ctx?.suspend();
}

export function setSound(sound: boolean, crowd: boolean): void {
  on.sound = sound;
  on.crowd = crowd;
  if (!ctx) return;
  if (sound && !document.hidden) void ctx.resume();
  else void ctx.suspend();
  murmur?.gain.setTargetAtTime(crowd ? MURMUR : 0, ctx.currentTime, 0.2);
}

interface Burst { freq: number; q: number; gain: number; time: number; type?: BiquadFilterType; slow: boolean; pan: number; delay?: number }

/** A short knock of filtered noise. */
function burst(o: Burst): void {
  const c = ctx!;
  const at = c.currentTime + (o.delay ?? 0);
  const k = o.slow ? 0.62 : 1;
  const src = c.createBufferSource();
  src.buffer = noise;
  src.playbackRate.value = k;
  const f = c.createBiquadFilter();
  f.type = o.type ?? 'bandpass';
  f.frequency.value = o.freq * k;
  f.Q.value = o.q;
  const g = c.createGain();
  g.gain.setValueAtTime(o.gain, at);
  g.gain.exponentialRampToValueAtTime(0.0008, at + o.time / k);
  const p = c.createStereoPanner();
  p.pan.value = o.pan;
  src.connect(f).connect(g).connect(p).connect(hush);
  src.start(at, Math.random() * 1.5, o.time / k + 0.05);
}

/** A tone that dies away, for anything that rings. */
function ring(freq: number, gain: number, time: number, slow: boolean, pan: number, drop = 0.8): void {
  const c = ctx!;
  const k = slow ? 0.62 : 1;
  const o = c.createOscillator();
  o.frequency.setValueAtTime(freq * k, c.currentTime);
  o.frequency.exponentialRampToValueAtTime(freq * k * drop, c.currentTime + time / k);
  const g = c.createGain();
  g.gain.setValueAtTime(gain, c.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0008, c.currentTime + time / k);
  const p = c.createStereoPanner();
  p.pan.value = pan;
  o.connect(g).connect(p).connect(hush);
  o.start();
  o.stop(c.currentTime + time / k + 0.05);
}

const ready = (): boolean => ctx !== null && ctx.state === 'running' && on.sound;
/** Further away is softer. */
const far = (y: number): number => 1 - 0.32 * ((y + 10) / 20);

export function racket(s: Stroke, slow: boolean): void {
  if (!ready()) return;
  const power = Math.min(1, s.speed / 30);
  const v = far(s.contact.y) * (0.35 + 0.75 * power);
  const pan = s.contact.x / 8;
  // Foam and carbon: a dull pop with a bit of crack on top when it is hit hard.
  ring(210 + 170 * power, 0.5 * v, 0.09, slow, pan, 0.55);
  burst({ freq: 950 + 900 * power, q: 1.1, gain: 0.75 * v, time: 0.06, slow, pan });
  if (power > 0.6) burst({ freq: 3200, q: 0.7, gain: 0.4 * v, time: 0.035, slow, pan });
}

export function touch(m: Mark, slow: boolean): void {
  if (!ready()) return;
  const v = far(m.y) * Math.min(1, 0.15 + m.speed / 22);
  const pan = m.x / 8;
  if (m.on === 'turf') {
    ring(150, 0.28 * v, 0.07, slow, pan, 0.6);
    burst({ freq: 520, q: 0.8, gain: 0.3 * v, time: 0.05, slow, pan });
  } else if (m.on === 'glass') {
    // A heavy pane: low thud, and a rattle in its fittings.
    ring(92, 0.7 * v, 0.24, slow, pan, 0.8);
    ring(263, 0.2 * v, 0.3, slow, pan, 0.98);
    burst({ freq: 1500, q: 2.5, gain: 0.32 * v, time: 0.09, slow, pan });
    for (let i = 1; i < 4; i++) burst({ freq: 2300 + i * 300, q: 6, gain: 0.1 * v / i, time: 0.03, slow, pan, delay: 0.035 * i });
  } else if (m.on === 'mesh') {
    for (let i = 0; i < 6; i++) burst({ freq: 2600 + Math.random() * 2600, q: 9, gain: 1.7 * v * (1 - i / 7), time: 0.07, slow, pan, delay: i * 0.022 });
  } else burst({ freq: 380, q: 0.9, gain: 2.2 * v, time: 0.1, slow, pan });
}

function startMurmur(): void {
  const c = ctx!;
  const src = c.createBufferSource();
  src.buffer = noise;
  src.loop = true;
  src.playbackRate.value = 0.5;
  const low = c.createBiquadFilter();
  low.type = 'bandpass';
  low.frequency.value = 420;
  low.Q.value = 0.6;
  const wave = c.createOscillator();
  wave.frequency.value = 0.23;
  const depth = c.createGain();
  depth.gain.value = 130;
  wave.connect(depth).connect(low.frequency);
  murmur = c.createGain();
  murmur.gain.value = on.crowd ? MURMUR : 0;
  src.connect(low).connect(murmur).connect(master);
  src.start();
  wave.start();
}

/** Claps from sixty people, or a sigh. */
export function crowd(good: boolean, size: number): void {
  if (!ready() || !on.crowd) return;
  if (!good) {
    burst({ freq: 340, q: 1.4, gain: 0.8 * size, time: 0.9, slow: false, pan: 0 });
    return;
  }
  burst({ freq: 700, q: 0.8, gain: 0.6 * size, time: 1.3, slow: false, pan: 0 });
  const claps = Math.round(70 * size);
  for (let i = 0; i < claps; i++) {
    const t = Math.random() ** 1.6 * 1.9;
    burst({ freq: 1100 + Math.random() * 1300, q: 1.6, gain: 0.5 * (1 - t / 2.4), time: 0.025, slow: false, pan: Math.random() * 1.4 - 0.7, delay: t });
  }
}

/** Frozen time: the hall goes quiet, as if under water. */
export function hold(frozen: boolean): void {
  if (!ctx || !murmur) return;
  murmur.gain.setTargetAtTime(on.crowd ? (frozen ? MURMUR * 0.25 : MURMUR) : 0, ctx.currentTime, frozen ? 0.12 : 0.3);
  if (ready() && frozen) ring(180, 0.12, 0.5, false, 0, 0.5);
  else if (ready()) ring(95, 0.14, 0.28, false, 0, 2.1);
}
