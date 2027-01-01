/**
 * The music under the clip before a match, written anew for every clip: this decides which notes there are, `band.ts` plays them. It is our own, and it follows the
 * takes: every cut falls on a beat (see `UNIT`), and what is to be seen decides who plays. At the tour it is large and dark, at a club somebody is playing the guitar.
 */
import { BEAT, UNIT, type Sight, type Take } from '../match/intro.ts';
import { Rng } from '../sim/rng.ts';

export type Voice =
  /** At the tour. */
  | 'strings' | 'brass' | 'choir' | 'bass' | 'pad' | 'bell' | 'drum' | 'kick' | 'clap' | 'hat' | 'impact' | 'riser'
  /** At a club. */
  | 'guitar' | 'keys' | 'round' | 'shaker' | 'snap' | 'whistle';

export interface Note {
  voice: Voice;
  /** Seconds after the start of its take. */
  at: number;
  /** In seconds. */
  long: number;
  /** As on a piano, where 69 is the A of 440 Hz. For a drum it says how large it is, from 0 to 1. */
  pitch: number;
  /** From 0 to 1. */
  loud: number;
  /** From -1 for left to 1 for right. */
  pan: number;
}

type Chord = readonly number[];
const minor = (root: number): Chord => [root, root + 3, root + 7];
const major = (root: number): Chord => [root, root + 4, root + 7];

/** Chords above the key, each for two units. */
const DARK: readonly (readonly Chord[])[] = [
  [minor(0), major(8), major(3), major(10)],
  [minor(0), major(8), minor(5), major(7)],
  [minor(0), major(3), minor(5), major(10)],
  [minor(0), minor(5), major(8), major(10)],
];
const SUNNY: readonly (readonly Chord[])[] = [
  [[0, 4, 7, 11], [9, 12, 16, 19], [2, 5, 9, 12], [7, 11, 14, 17]],
  [[5, 9, 12, 16], [4, 7, 11, 14], [2, 5, 9, 12], [0, 4, 7, 11]],
  [[0, 4, 7, 11], [5, 9, 12, 16], [0, 4, 7, 11], [7, 11, 14, 17]],
];
/** Which note of the chord the strings play, eight to a bar, where 3 is the lowest one an octave up. */
const DRIVES = [[0, 2, 3, 0, 2, 3, 0, 2], [0, 0, 2, 0, 0, 3, 0, 2], [3, 2, 0, 3, 2, 0, 3, 2], [0, 2, 1, 2, 3, 2, 1, 2]] as const;
/** Three, three and two: those are the loud ones. */
const LEANS = [1, 0.55, 0.6, 0.95, 0.55, 0.6, 0.9, 0.65] as const;
/** The theme, in beats of a bar, and how high above the chord it goes. */
const RHYTHMS = [[0, 1.5, 3], [0, 1, 1.5, 3], [0, 0.5, 1.5, 2.5], [0, 2, 3]] as const;
const SHAPES = [[0, 4, 7, 5], [7, 3, 5, 8], [0, 7, 5, 10], [4, 2, 7, 9]] as const;
const PICKS = [[0, 2, 1, 3, 2, 1, 3, 2], [0, 1, 2, 3, 2, 3, 1, 2], [0, 3, 2, 1, 2, 3, 2, 1]] as const;

/** The note of this chord that is closest to `near`, in whichever octave. */
function closest(chord: Chord, key: number, near: number): number {
  let best = near;
  let off = Infinity;
  for (const n of chord) {
    const up = key + n + 12 * Math.round((near - key - n) / 12);
    if (Math.abs(up - near) < off) [best, off] = [up, Math.abs(up - near)];
  }
  return best;
}

interface Part { sight: Sight; units: number; last: boolean; next: Sight | null }

/** What there is to play in every take of a clip. The same seed gives the same music. */
export function scoreFor(takes: readonly Take[], tour: boolean, seed: number): Note[][] {
  const dice = new Rng(seed ^ 0x3c6e);
  const rnd = (): number => dice.next();
  const one = <T>(from: readonly T[]): T => from[Math.floor(rnd() * from.length)]!;
  let notes: Note[] = [];
  let end = 0;
  /** Nobody plays exactly on the beat, or twice as loud. */
  const play = (voice: Voice, at: number, pitch: number, loud: number, long: number, pan = 0): void => {
    if (at >= end - 0.02) return;
    notes.push({ voice, at: Math.max(0, at + 0.008 * (rnd() - 0.5)), long, pitch, loud: loud * (0.92 + 0.08 * rnd()), pan });
  };
  const write = tour ? large(one, rnd, play) : sunny(one, play);
  return takes.map(({ sight, long }, i) => {
    notes = [];
    end = long;
    write({ sight, units: Math.max(1, Math.round(long / UNIT)), last: i === takes.length - 1, next: takes[i + 1]?.sight ?? null });
    return notes.sort((a, b) => a.at - b.at);
  });
}

type One = <T>(from: readonly T[]) => T;
type Play = (voice: Voice, at: number, pitch: number, loud: number, long: number, pan?: number) => void;

function large(one: One, rnd: () => number, play: Play): (p: Part) => void {
  const key = 50 + one([-2, -1, 0, 1, 2, 3]);
  const chords = one(DARK);
  const drive = one(DRIVES);
  const rhythm = one(RHYTHMS);
  const shape = one(SHAPES);
  /** The sun comes through in the last chord. */
  const bright = rnd() < 0.5;
  let turn = 0;
  let walks = 0;
  return ({ sight, units, last, next }) => {
    const at = (beat: number): number => beat * BEAT;
    /** The last one comes home, and the hit at its end is for the last picture. */
    const groove = last ? units - 1 : units;
    const chordAt = (unit: number): Chord => {
      if (last) return unit === units - 1 ? (bright ? major(0) : minor(0)) : units - unit === 2 ? major(10) : major(8);
      return chords[(turn + (unit >> 1)) % chords.length]!;
    };
    const walk = sight === 'walk' ? ++walks : 0;
    const full = sight === 'board' || sight === 'walk' || sight === 'photo';

    play('impact', at(0), sight === 'sign' || sight === 'photo' ? 1 : 0.6, sight === 'sign' ? 1 : sight === 'toss' ? 0.4 : 0.75, 2);
    for (let u = 0; u < groove; u++) {
      const chord = chordAt(u);
      const fresh = u === 0 || chord !== chordAt(u - 1);
      const held = (fresh && u + 1 < groove && chordAt(u + 1) === chord ? 2 : 1) * UNIT;
      const b = 2 * u;
      const low = closest([chord[0]!], key, 38);

      if (sight === 'sign') {
        if (fresh) for (const n of [0, 7]) play('pad', at(b), key - 12 + n, 0.7, held + 0.3, n ? 0.4 : -0.4);
        for (const [i, beat] of [0, 0.5, 1, 1.5].entries()) if (u > 0 && rnd() < 0.8) play('bell', at(b + beat), closest(chords[0]!, key, 74 + 4 * u + [0, 3, 7, 5][i]!), 0.3 + 0.1 * u, 1.2, i % 2 ? 0.5 : -0.5);
        continue;
      }
      if (fresh) {
        for (const [i, n] of chord.entries()) play('pad', at(b), closest([n], key, 58), 0.5, held + 0.1, i - 1);
        if (sight === 'photo' || walk === 2) for (const [i, n] of chord.entries()) play('choir', at(b), closest([n], key, 67), 0.7, held, 0.7 * (i - 1));
      }

      // The strings push on from the first picture of the court.
      if (sight !== 'fans') {
        const rise = sight === 'place' ? 0.45 + 0.4 * (u / groove) : sight === 'toss' ? 0.4 : 0.8;
        for (let i = 0; i < 4; i++) {
          const k = (4 * (u % 2) + i) % 8;
          const step = drive[k]!;
          const n = closest([step === 3 ? chord[0]! : chord[step]!], key, 62) + (step === 3 ? 12 : 0);
          play('strings', at(b + i / 2), n, rise * LEANS[k]!, 0.17, -0.35);
          if (sight !== 'toss') play('strings', at(b + i / 2), n - 12, 0.8 * rise * LEANS[k]!, 0.17, 0.35);
          if (sight === 'toss') play('hat', at(b + i / 2), 0.3, 0.35 * LEANS[k]!, 0.05, 0.2);
        }
      }

      if (full) {
        for (let i = 0; i < 4; i++) play('bass', at(b + i / 2), low, i ? 0.7 : 0.95, 0.18);
        play('kick', at(b), 0.5, 0.95, 0.3);
        if (u % 2) play('kick', at(b + 0.5), 0.5, 0.65, 0.3);
        play('clap', at(b + 1), 0.5, 0.8, 0.2, 0.05);
        for (let i = 0; i < (walk === 2 || sight === 'photo' ? 4 : 0); i++) play('hat', at(b + i / 2 + 0.25), 0.6, 0.35 + 0.2 * (i % 2), 0.05, 0.3);
      } else if (fresh) play('bass', at(b), low, 0.8, held * 0.95);

      if (sight === 'place' || sight === 'face') {
        for (const [beat, size] of [[0, 0.9], [1.5, 0.6]] as const) play('drum', at(b + beat), size, 0.45 + 0.3 * (u / groove), 0.5, size - 0.7);
      }
      // The people stamp twice, and clap.
      if (sight === 'fans') {
        play('drum', at(b), 1, 0.95, 0.5, -0.2);
        play('drum', at(b + 0.5), 0.9, 0.85, 0.5, 0.2);
        play('clap', at(b + 1), 1, 1, 0.3);
      }
      if (sight === 'toss') play('drum', at(b), 1, 0.5, 0.5);

      // The theme goes along with the people it is about.
      if (fresh && (full || sight === 'face')) {
        const beats = 2 * Math.round(held / UNIT);
        const top = sight === 'board' ? 62 : walk === 1 ? 65 : 69;
        rhythm.forEach((beat, i) => {
          if (beat >= beats) return;
          const until = Math.min(beats, rhythm[i + 1] ?? 4);
          const n = closest(chord, key, top + shape[i]! - 3);
          play('brass', at(b + beat), n, i ? 0.8 : 1, (until - beat) * BEAT * 0.92, -0.1);
          if (sight !== 'board') play('brass', at(b + beat), n - 12, 0.6, (until - beat) * BEAT * 0.92, 0.25);
        });
      }
    }

    if (last) {
      const u = 2 * (units - 1);
      const chord = chordAt(units - 1);
      play('impact', at(u), 1, 1, 2);
      play('drum', at(u), 1, 1, 0.8);
      play('bass', at(u), closest([0], key, 38), 1, 1.6);
      for (const [i, n] of [...chord, chord[0]! + 12].entries()) {
        play('brass', at(u), closest([n % 12], key, 58) + (n >= 12 ? 12 : 0), 0.9, 1.5, 0.3 * (i - 1.5));
        play('choir', at(u), closest([n % 12], key, 67), 0.7, 1.7, 0.5 * (i - 1.5));
      }
      play('bell', at(u), closest([0], key, 86), 0.5, 1.6);
    } else turn += Math.ceil(units / 2);

    // Into the next picture, or into the last hit.
    const into = 2 * groove;
    if (sight === 'sign' || sight === 'toss') play('riser', at(into - Math.min(4, 2 * units - 1)), 0, sight === 'sign' ? 0.8 : 0.9, Math.min(4, 2 * units - 1) * BEAT);
    else if (next !== 'toss' && (last || rnd() < 0.65)) for (let i = 0; i < 4; i++) play('drum', at(into - 1 + i / 4), 0.35 + 0.15 * i, 0.35 + 0.15 * i, 0.3, 0.5 - 0.33 * i);
  };
}

function sunny(one: One, play: Play): (p: Part) => void {
  const key = 60 + one([-3, -1, 0, 2, 4]);
  const chords = one(SUNNY);
  const picks = one(PICKS);
  const rhythm = one(RHYTHMS);
  const shape = one(SHAPES);
  let turn = 0;
  let part = 0;
  return ({ units, last }) => {
    /** The second half of a beat comes a little late. */
    const at = (beat: number): number => beat * BEAT + (beat % 1 === 0.5 ? 0.028 : 0);
    const groove = last ? units - 1 : units;
    const chordAt = (unit: number): Chord => (last && unit >= units - 2 ? (unit === units - 1 ? [0, 4, 7, 11] : [7, 11, 14, 17]) : chords[(turn + (unit >> 1)) % chords.length]!);
    const n = part++;
    for (let u = 0; u < groove; u++) {
      const chord = chordAt(u);
      const fresh = u === 0 || chord !== chordAt(u - 1);
      const held = (fresh && u + 1 < groove && chordAt(u + 1) === chord ? 2 : 1) * UNIT;
      const b = 2 * u;
      for (let i = 0; i < 4; i++) {
        const k = 4 * (u % 2) + i;
        play('guitar', at(b + i / 2), closest([chord[picks[k]!]!], key, 62 + 3 * picks[k]!), k % 4 ? 0.55 : 0.8, 0.9, -0.3);
        if (n > 0 || u > 1) play('shaker', at(b + i / 2), 0.5, i % 2 ? 0.5 : 0.3, 0.06, 0.35);
      }
      if (n > 0) {
        const low = closest([chord[0]!], key, 41);
        play('round', at(b), low, 0.9, BEAT * 1.3);
        play('round', at(b + 1.5), u % 2 ? low + 7 : low, 0.6, BEAT * 0.5);
        play('snap', at(b + 1), 0.5, 0.6, 0.1, 0.15);
      }
      if (fresh) chord.forEach((c, i) => play('keys', at(b) + 0.014 * i, closest([c], key, 60 + 2 * i), 0.55, held, 0.2));
      // Somebody whistles along.
      if (fresh && n > 1) rhythm.forEach((beat, i) => {
        const beats = 2 * Math.round(held / UNIT);
        if (beat < beats) play('whistle', at(b + beat), closest(chord, key, 77 + shape[i]! - 4), 0.6, (Math.min(beats, rhythm[i + 1] ?? 4) - beat) * BEAT * 0.85, 0.05);
      });
    }
    if (last) {
      const u = 2 * (units - 1);
      [0, 7, 12, 16, 19, 23, 26].forEach((c, i) => play('guitar', at(u) + 0.035 * i, key - 12 + c, 0.8, 2, -0.3 + 0.1 * i));
      [0, 4, 7, 11, 14].forEach((c, i) => play('keys', at(u) + 0.02 * i, key + c, 0.5, 1.8, 0.2));
      play('round', at(u), closest([0], key, 41), 0.9, 1.4);
    } else turn += Math.ceil(units / 2);
  };
}
