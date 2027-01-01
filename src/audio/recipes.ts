/**
 * What everything on and around the court is made of, apart from the rackets: those are recordings.
 * A sound on a real court has three parts: a thump below 600 Hz, a crack of a few ms that reaches up
 * to 9 kHz, and the glass walls that answer within a tenth of a second. Middle tones alone sound
 * like table tennis. Every recipe returns samples with a peak of 1.
 */
import { between, blank, brush, dice, filter, finish, strike, type Dice, type Mode } from './synth.ts';

export type Sample = Float32Array<ArrayBuffer>;

/** When the walls of the court answer, in ms, and how strongly. Read off recordings on a real court. */
const WALLS = [[12, 0.34], [21, 0.5], [29, 0.4], [38, 0.42], [49, 0.3], [61, 0.26], [76, 0.2], [96, 0.13], [122, 0.08]] as const;

/** Puts a dry sound between the glass walls. `size` says how much of it comes back. */
function inCourt(dry: Float32Array, seconds: number, rate: number, d: Dice, size: number): Float32Array {
  const out = blank(seconds, rate);
  out.set(dry.subarray(0, out.length));
  for (const [ms, g] of WALLS) {
    const at = Math.round(ms * between(d, 0.94, 1.06) * 0.001 * rate);
    const by = size * g * between(d, 0.75, 1.25) * (d() < 0.5 ? -1 : 1);
    // Every wall keeps some of the crack for itself.
    let last = 0;
    for (let i = 0; i < dry.length && at + i < out.length; i++) {
      last += 0.75 * (dry[i]! - last);
      out[at + i]! += by * last;
    }
  }
  return out;
}

const THUMP: readonly Mode[] = [[96, 0.42, 15], [152, 0.6, 13], [236, 0.66, 11], [372, 0.7, 8], [565, 0.5, 6], [830, 0.5, 4.5], [1180, 0.42, 3.5]];

/** The ball on a racket, for as long as the recordings in `hits/` have not been read. */
export function racketHit(rate: number, seed: number): Sample {
  const d = dice(seed);
  const dry = blank(0.08, rate);
  strike(dry, rate, THUMP.map(([f, g, ms]): Mode => [f * between(d, 0.96, 1.04), g * between(d, 0.85, 1.15), ms]), { attack: 0.9, bend: 0.08, dice: d });
  brush(dry, rate, d, { freq: 4300, q: 1.1, gain: 5.5, rise: 0.15, ms: 1.9 });
  brush(dry, rate, d, { freq: 1700, q: 0.7, gain: 2.6, rise: 0.2, ms: 2.6 });
  return finish(inCourt(dry, 0.3, rate, d, 1));
}

/** A bounce: a hollow rubber ball on sand and short grass. */
export function turfBounce(rate: number, seed: number): Sample {
  const d = dice(seed);
  const dry = blank(0.06, rate);
  const k = between(d, 0.95, 1.05);
  strike(dry, rate, [[128 * k, 0.6, 10], [214 * k, 0.85, 8], [346 * k, 0.8, 6], [520 * k, 0.7, 4.5], [770 * k, 0.45, 3.4], [1080 * k, 0.2, 2.2]], { attack: 1.6, bend: 0.12 });
  brush(dry, rate, d, { freq: 2600, q: 0.6, gain: 1.5, rise: 0.4, ms: 2.4 });
  return finish(inCourt(dry, 0.2, rate, d, 0.55));
}

/** A heavy pane in its frame: a deep knock that rings on briefly, with the fittings after it when hit hard. */
export function glassHit(rate: number, hard: boolean, seed: number): Sample {
  const d = dice(seed);
  const dry = blank(0.4, rate);
  const k = between(d, 0.96, 1.04);
  const bright = hard ? 1.25 : 0.8;
  const pane: Mode[] = [
    [92, 0.4, 70], [151, 0.6, 58], [226, 0.75, 48], [322, 0.8, 40], [441, 0.85, 32], [573, 0.75 * bright, 26],
    [748, 0.65 * bright, 19], [941, 0.52 * bright, 13], [1204, 0.4 * bright, 9], [1530, 0.24 * bright, 6],
  ];
  strike(dry, rate, pane.map(([f, g, ms]): Mode => [f * k * between(d, 0.99, 1.01), g * between(d, 0.85, 1.15), ms]), { attack: 1.1, bend: 0.02, dice: d });
  brush(dry, rate, d, { freq: 3400, q: 0.8, gain: hard ? 4 : 2, rise: 0.2, ms: 2 });
  if (hard) {
    [0.021, 0.037, 0.058, 0.086].forEach((at, i) => {
      strike(dry, rate, [[1730 + 90 * i, 1, 5], [2410 - 70 * i, 0.7, 4], [3180, 0.3, 3]], { at: at * between(d, 0.92, 1.08), gain: 0.11 * 0.72 ** i, attack: 0.4, dice: d });
    });
  }
  return finish(inCourt(dry, 0.5, rate, d, 0.6));
}

/** Welded wire: a thump and a loose, metal shiver that taps against the posts a few times. */
export function meshHit(rate: number, seed: number): Sample {
  const d = dice(seed);
  const out = blank(0.55, rate);
  strike(out, rate, [[142, 0.9, 22], [238, 0.7, 16]], { attack: 1.5 });
  const wires: Mode[] = [[618, 0.6, 62], [913, 0.7, 52], [1347, 0.75, 42], [1786, 0.6, 34], [2371, 0.42, 26], [3080, 0.24, 18], [3890, 0.12, 12]];
  let at = 0;
  for (let i = 0; i < 6; i++) {
    const k = between(d, 0.97, 1.03);
    strike(out, rate, wires.map(([f, g, ms]): Mode => [f * k * between(d, 0.985, 1.015), g * between(d, 0.4, 1.1), ms * 0.8]), { at, gain: 0.62 * 0.66 ** i, attack: 0.5, dice: d });
    at += between(d, 0.019, 0.034);
  }
  return finish(out);
}

/** Into the net: cloth and cord, no ring at all. */
export function netHit(rate: number, seed: number): Sample {
  const d = dice(seed);
  const out = blank(0.22, rate);
  strike(out, rate, [[118, 0.7, 20], [186, 0.8, 16], [291, 0.8, 12], [447, 0.6, 8], [690, 0.3, 5]], { attack: 3.5, bend: 0.1 });
  brush(out, rate, d, { freq: 640, q: 0.8, gain: 0.55, rise: 4, ms: 16 });
  return finish(out);
}

/** A shoe that lands on sanded turf. */
export function footstep(rate: number, seed: number): Sample {
  const d = dice(seed);
  const out = blank(0.13, rate);
  const k = between(d, 0.88, 1.12);
  strike(out, rate, [[104 * k, 0.6, 9], [187 * k, 0.9, 7], [310 * k, 0.8, 5], [480 * k, 0.4, 4]], { attack: 3 });
  brush(out, rate, d, { at: 0.006, freq: between(d, 750, 1150), q: 0.9, gain: 0.5, rise: 9, ms: 11 });
  return finish(out);
}

/** Somebody who threw themselves at a ball lands on their chest and slides on over the sand. */
export function bodyFall(rate: number, seed: number): Sample {
  const d = dice(seed);
  const out = blank(0.55, rate);
  const k = between(d, 0.92, 1.08);
  strike(out, rate, [[88 * k, 0.9, 34], [156 * k, 1, 24], [243 * k, 0.7, 16], [395 * k, 0.35, 9]], { attack: 5, bend: 0.06 });
  // The free hand comes down a moment after that.
  strike(out, rate, [[210 * k, 0.5, 9], [365 * k, 0.5, 6], [610 * k, 0.25, 4]], { at: between(d, 0.035, 0.055), gain: 0.4, attack: 3 });
  brush(out, rate, d, { at: 0.02, freq: between(d, 950, 1250), q: 0.6, gain: 0.55, rise: 45, ms: 85 });
  return finish(out);
}

/** Two hands that meet: one short, hollow clap. */
export function highFive(rate: number, seed: number): Sample {
  const d = dice(seed);
  const dry = blank(0.06, rate);
  const k = between(d, 0.94, 1.06);
  strike(dry, rate, [[410 * k, 0.5, 6], [760 * k, 0.9, 5], [1240 * k, 1, 3.6], [1980 * k, 0.5, 2.4]], { attack: 0.7, bend: 0.05, dice: d });
  brush(dry, rate, d, { freq: 1900, q: 0.7, gain: 2.2, rise: 0.3, ms: 3 });
  return finish(inCourt(dry, 0.2, rate, d, 0.5));
}

/** How the hall answers: glass close by, then a short dark tail. Two sides, for left and right. */
export function hallEcho(rate: number, side: number): Sample {
  const d = dice(71 + side * 13);
  const out = blank(0.75, rate);
  const low = filter('low', 1900, 0.6, rate);
  for (let i = Math.round(0.03 * rate); i < out.length; i++) {
    const t = i / rate;
    out[i] = 0.05 * low((d() * 2 - 1) * Math.exp(-t / 0.13)) * Math.min(1, (t - 0.03) / 0.02);
  }
  for (const [ms, g] of [[11, 0.5], [17, -0.4], [24, 0.34], [33, 0.27], [46, -0.2], [61, 0.14]] as const) {
    const at = Math.round((ms + (side ? 1.7 : 0) + d() * 1.4) * 0.001 * rate);
    // Smeared over a few samples: a wall is not a perfect mirror.
    for (let j = 0; j < 12; j++) out[at + j]! += (g * Math.sin(((j + 0.5) / 12) * Math.PI)) / 7.6;
  }
  return out as Sample;
}

// --- People ----------------------------------------------------------------------------------------

/** The rate for people: nobody hears the difference from this far, and it takes a third of the time. */
export const PEOPLE_RATE = 16000;

/** Mouth shapes, as the two resonances that tell vowels apart. */
const VOWELS = { ah: [730, 1150], eh: [540, 1720], oh: [470, 860], oo: [330, 820], ih: [400, 1900], uh: [610, 1190] } as const;
type Vowel = keyof typeof VOWELS;
const TALK = Object.keys(VOWELS) as Vowel[];

/** One sung or spoken sound. Writes around the end of `out`, so a loop has no seam. */
function vowel(out: Float32Array, rate: number, d: Dice, o: { at: number; time: number; from: number; to: number; as: Vowel; gain: number }): void {
  const n = Math.round(o.time * rate);
  const start = Math.round(o.at * rate);
  const [a, b] = VOWELS[o.as];
  const size = between(d, 0.92, 1.12);
  const f1 = filter('band', a * size, 5, rate);
  const f2 = filter('band', b * size, 8, rate);
  const soft = filter('low', 1500, 0.7, rate);
  let phase = d();
  for (let i = 0; i < n; i++) {
    const s = i / n;
    phase += (o.from + (o.to - o.from) * s) * (1 + 0.012 * Math.sin((i / rate) * 34)) / rate;
    phase -= Math.floor(phase);
    // The vocal cords: a rounded sawtooth.
    const cords = phase < 0.62 ? Math.sin((phase / 0.62) * Math.PI) ** 2 - 0.31 : -0.31;
    const env = Math.min(1, s / 0.18, (1 - s) / 0.4);
    out[(start + i) % out.length]! += o.gain * env * soft(1.2 * f1(cords) + 0.7 * f2(cords));
  }
}

/** Seconds of murmur before it repeats. */
export const MURMUR_TIME = 11;
export const TALKERS = 9;

/** Adds one person who chats at the bar. Called once per person, so no frame waits for all of them. */
export function talker(out: Float32Array, who: number): void {
  const d = dice(900 + who * 77);
  const pitch = who % 2 ? between(d, 165, 225) : between(d, 95, 135);
  const near = between(d, 0.35, 1);
  let t = between(d, 0, 2);
  const end = t + MURMUR_TIME - 1.5;
  while (t < end) {
    // A few words, then somebody else's turn.
    const words = 4 + Math.floor(d() * 9);
    for (let i = 0; i < words && t < end; i++) {
      const time = between(d, 0.1, 0.24);
      const sung = pitch * (1.12 - (0.25 * i) / words) * between(d, 0.93, 1.09);
      vowel(out, PEOPLE_RATE, d, { at: t, time, from: sung, to: sung * between(d, 0.88, 1.06), as: TALK[Math.floor(d() * TALK.length)]!, gain: near * between(d, 0.6, 1) });
      t += time * between(d, 0.85, 1.25);
    }
    t += between(d, 0.4, 2.2);
  }
}

/** A few dozen people who clap, each at their own pace and with their own hands. */
export function applause(seed: number): Sample {
  const d = dice(seed);
  const rate = PEOPLE_RATE;
  const out = blank(3, rate);
  for (let p = 0; p < 20; p++) {
    const tone = between(d, 620, 1500);
    const near = between(d, 0.25, 1);
    const beat = between(d, 0.2, 0.31);
    const stop = between(d, 1.1, 2.7);
    for (let t = between(d, 0, 0.45); t < stop; t += beat * between(d, 0.92, 1.08)) {
      const g = near * Math.min(1, (stop - t) / 0.7);
      strike(out, rate, [[tone, 1, 2.6], [tone * 1.62, 0.6, 1.8], [tone * 0.55, 0.5, 3.4]], { at: t, gain: g, attack: 0.5, bend: 0.04, dice: d });
    }
  }
  return finish(out);
}

/** A small "yeah" or a sinking "ooh" from the people behind the glass. */
export function chorus(good: boolean, seed: number): Sample {
  const d = dice(seed);
  const out = blank(1.7, PEOPLE_RATE);
  for (let p = 0; p < 11; p++) {
    const base = p % 2 ? between(d, 215, 290) : between(d, 125, 175);
    const time = good ? between(d, 0.55, 0.95) : between(d, 0.75, 1.2);
    vowel(out, PEOPLE_RATE, d, {
      at: between(d, 0, 0.22), time, from: base * (good ? 1.22 : 1.12), to: base * (good ? 1.05 : 0.74),
      as: good ? (d() < 0.6 ? 'eh' : 'ah') : d() < 0.7 ? 'oh' : 'oo', gain: between(d, 0.4, 1),
    });
  }
  return finish(out);
}

// --- Music -----------------------------------------------------------------------------------------

/** One note of a soft electric piano. */
export function keyNote(rate: number, freq: number): Sample {
  const out = blank(2.6, rate);
  for (let i = 0; i < out.length; i++) {
    const t = i / rate;
    const bell = 0.9 * Math.exp(-t / 0.22) + 0.12;
    const w = 2 * Math.PI * freq * t;
    out[i] = Math.min(1, t / 0.006) * Math.exp(-t / 0.75) * (Math.sin(w + bell * Math.sin(w)) + 0.25 * Math.sin(2 * w) * Math.exp(-t / 0.3));
  }
  return finish(out);
}

/** A round bass note. */
export function bassNote(rate: number, freq: number): Sample {
  const out = blank(1.8, rate);
  for (let i = 0; i < out.length; i++) {
    const t = i / rate;
    const w = 2 * Math.PI * freq * t;
    // A phone cannot play the lowest tones; the ear fills them in from the higher ones.
    const upper = 0.3 * Math.sin(4 * w) + 0.2 * Math.sin(6 * w) + 0.12 * Math.sin(8 * w);
    out[i] = Math.min(1, t / 0.012) * Math.exp(-t / 0.6) * (Math.sin(w) + 0.5 * Math.sin(2 * w) + upper * Math.exp(-t / 0.35));
  }
  return finish(out);
}
