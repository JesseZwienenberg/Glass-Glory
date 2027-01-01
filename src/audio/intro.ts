/** The sounds of the clip before a match, made with a few oscillators and noise: a deep hit under a cut, air that rushes by, a camera and a coin. */
import { booth } from './sound.ts';

/** Peaks, next to those in `LOUD`. */
const LOUDNESS = { boom: 0.5, whoosh: 0.13, click: 0.2, coin: 0.06 } as const;

function swell(c: AudioContext, to: AudioNode, peak: number, rise: number, fall: number, at = c.currentTime): GainNode {
  const g = c.createGain();
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(peak, at + rise);
  g.gain.setTargetAtTime(0, at + rise, fall);
  g.connect(to);
  return g;
}

let noise: AudioBuffer | null = null;
function hiss(c: AudioContext): AudioBufferSourceNode {
  if (!noise) {
    noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const s = c.createBufferSource();
  s.buffer = noise;
  return s;
}

/** A drum as large as the hall. */
export function boom(size: number): void {
  const b = booth();
  if (!b) return;
  const { ctx: c, commentator: to } = b;
  const t = c.currentTime;
  const o = c.createOscillator();
  o.frequency.setValueAtTime(118, t);
  o.frequency.exponentialRampToValueAtTime(41, t + 0.22);
  o.connect(swell(c, to, LOUDNESS.boom * size, 0.004, 0.2));
  o.start(t);
  o.stop(t + 1.4);
  // What small loudspeakers can still play of it.
  const s = hiss(c);
  const low = c.createBiquadFilter();
  low.type = 'lowpass';
  low.frequency.setValueAtTime(900, t);
  low.frequency.exponentialRampToValueAtTime(140, t + 0.25);
  s.connect(low).connect(swell(c, to, LOUDNESS.boom * 0.5 * size, 0.003, 0.07));
  s.start(t, Math.random());
  s.stop(t + 0.6);
}

/** Something large comes by, in so many seconds. */
export function whoosh(long: number): void {
  const b = booth();
  if (!b) return;
  const { ctx: c, commentator: to } = b;
  const t = c.currentTime;
  const s = hiss(c);
  const band = c.createBiquadFilter();
  band.type = 'bandpass';
  band.Q.value = 1.1;
  band.frequency.setValueAtTime(260, t);
  band.frequency.exponentialRampToValueAtTime(2600, t + long * 0.8);
  band.frequency.exponentialRampToValueAtTime(500, t + long * 1.5);
  s.loop = true;
  s.connect(band).connect(swell(c, to, LOUDNESS.whoosh, long * 0.8, long * 0.18));
  s.start(t, Math.random());
  s.stop(t + long * 2.2);
}

/** A photo is taken: the mirror goes up, and comes down. */
export function shutter(): void {
  const b = booth();
  if (!b) return;
  const { ctx: c, commentator: to } = b;
  for (const [after, pitch] of [[0, 3400], [0.07, 2300]] as const) {
    const s = hiss(c);
    const band = c.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = pitch;
    band.Q.value = 1.6;
    const at = c.currentTime + after;
    s.connect(band).connect(swell(c, to, LOUDNESS.click, 0.002, 0.012, at));
    s.start(at, Math.random());
    s.stop(at + 0.12);
  }
}

/** A coin leaves a thumb. */
export function chink(): void {
  const b = booth();
  if (!b) return;
  const { ctx: c, commentator: to } = b;
  const t = c.currentTime;
  for (const [f, k] of [[3150, 1], [4870, 0.6], [7320, 0.35]] as const) {
    const o = c.createOscillator();
    o.frequency.value = f;
    o.connect(swell(c, to, LOUDNESS.coin * k, 0.002, 0.16));
    o.start(t);
    o.stop(t + 1);
  }
}
