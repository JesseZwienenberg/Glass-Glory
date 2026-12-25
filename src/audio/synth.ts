/**
 * The workshop: plain arithmetic that turns a description of a struck thing into samples. No Web
 * Audio in here, so `tools/listen.ts` and the tests can measure exactly what the phone plays.
 */

export type Dice = () => number;

/** Luck that is the same every time, so a sound that was measured is the sound that is heard. */
export function dice(seed: number): Dice {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const between = (d: Dice, a: number, b: number): number => a + (b - a) * d();

/** One way in which a thing rings: how high in Hz, how strong, and how long in ms until a third is left. */
export type Mode = readonly [freq: number, gain: number, ms: number];

/** Adds a struck object to `out`: every mode starts together and dies at its own pace. */
export function strike(out: Float32Array, rate: number, modes: readonly Mode[], o: { at?: number; gain?: number; attack?: number; bend?: number; dice?: Dice } = {}): void {
  const start = Math.round((o.at ?? 0) * rate);
  const rise = Math.max(1, (o.attack ?? 0.6) * 0.001 * rate);
  for (const [freq, level, ms] of modes) {
    if (freq > rate * 0.45) continue;
    const g = level * (o.gain ?? 1);
    const fall = Math.exp(-1 / (ms * 0.001 * rate));
    const n = Math.min(out.length - start, Math.ceil(ms * 0.001 * rate * 9 + rise));
    // Signs differ, so the modes do not all push the same way at the start.
    let phase = o.dice && o.dice() < 0.5 ? Math.PI : 0;
    let env = 1;
    for (let i = 0; i < n; i++) {
      const up = i < rise ? 0.5 - 0.5 * Math.cos((Math.PI * i) / rise) : 1;
      out[start + i]! += g * env * up * Math.sin(phase);
      // `bend` starts a little higher, as a thing does that is pressed in when it is hit.
      phase += (2 * Math.PI * freq * (1 + (o.bend ?? 0) * env)) / rate;
      env *= fall;
    }
  }
}

/** A filter with two poles: `band` lets a band around `freq` through with a top of 1, `low` everything below. */
export function filter(kind: 'band' | 'low', freq: number, q: number, rate: number): (x: number) => number {
  const w = (2 * Math.PI * Math.min(freq, rate * 0.45)) / rate;
  const a = Math.sin(w) / (2 * q);
  const c = Math.cos(w);
  const k = 1 / (1 + a);
  const b0 = (kind === 'band' ? a : (1 - c) / 2) * k;
  const b1 = kind === 'band' ? 0 : (1 - c) * k;
  const b2 = kind === 'band' ? -b0 : b0;
  const a1 = -2 * c * k;
  const a2 = (1 - a) * k;
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  return (x) => {
    const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    return y;
  };
}

/** A brush of filtered noise. Only ever a pinch: this is what turns into hiss when there is much of it. */
export function brush(out: Float32Array, rate: number, d: Dice, o: { at?: number; freq: number; q: number; gain: number; rise: number; ms: number }): void {
  const f = filter('band', o.freq, o.q, rate);
  const start = Math.round((o.at ?? 0) * rate);
  const rise = Math.max(1, o.rise * 0.001 * rate);
  const fall = o.ms * 0.001 * rate;
  const n = Math.min(out.length - start, Math.ceil(rise + fall * 7));
  for (let i = 0; i < n; i++) {
    const env = i < rise ? i / rise : Math.exp(-(i - rise) / fall);
    out[start + i]! += o.gain * env * f(d() * 2 - 1);
  }
}

/** Fades the last bit out and brings the highest peak to 1. */
export function finish(out: Float32Array, fade = 0.15): Float32Array<ArrayBuffer> {
  const tail = Math.floor(out.length * fade);
  let top = 1e-9;
  for (let i = 0; i < tail; i++) out[out.length - 1 - i]! *= i / tail;
  for (const x of out) top = Math.max(top, Math.abs(x));
  for (let i = 0; i < out.length; i++) out[i]! /= top;
  return out as Float32Array<ArrayBuffer>;
}

export const blank = (seconds: number, rate: number): Float32Array => new Float32Array(Math.ceil(seconds * rate));
