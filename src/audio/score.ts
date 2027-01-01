/**
 * The music under the clip before a match, written anew for every clip: this decides which notes there are, `band.ts` plays them. It is our own, and it follows the
 * takes: every cut falls on a beat (see `beatOf`), and what is to be seen decides who plays. At the tour it is as deep and as hard as on television, at a club somebody is playing the guitar.
 */
import { beatOf, type Sight, type Take } from '../match/intro.ts';
import { Rng } from '../sim/rng.ts';

export type Voice =
  /** At the tour. */
  | 'sub' | 'stab' | 'crack' | 'block' | 'brass' | 'choir' | 'pad' | 'tone' | 'drum' | 'kick' | 'clap' | 'hat' | 'crash' | 'impact' | 'riser'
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

/** Chords above the key. */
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

interface Part { sight: Sight; units: number; last: boolean }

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
  const write = tour ? large(takes, one, rnd, play) : sunny(one, play);
  return takes.map(({ sight, long }, i) => {
    notes = [];
    end = long;
    write({ sight, units: Math.max(1, Math.round(long / (2 * beatOf(tour)))), last: i === takes.length - 1 });
    return notes.sort((a, b) => a.at - b.at);
  });
}

type One = <T>(from: readonly T[]) => T;
type Play = (voice: Voice, at: number, pitch: number, loud: number, long: number, pan?: number) => void;

/** When the low drum falls, in beats of two bars, and when the short hard chords do. */
const KICKS = [[0, 1.5, 4.5], [0, 2.5, 3.5, 6.5], [0, 1.5, 3.5, 5], [0, 3, 4.5, 5.5]] as const;
const STABS = [[0, 1.5, 2.5, 4.5, 6], [0, 1, 2.5, 4, 5.5], [0, 2.5, 3, 4.5, 7], [0, 0.5, 2.5, 4.5, 5.5]] as const;
/** What the wooden block plays: how far above the key at every half beat, or nothing. */
const _ = null;
const BLOCKS = [[0, _, 0, _, 0, 3, _, 0], [0, 0, _, 0, _, 0, -2, _], [0, _, _, 0, 1, _, 0, _], [0, _, 0, 0, _, 7, _, 0]] as const;

/** The opening · sparse · with the deep bass under it · on the way up, until everybody is quiet · and then all of them at once. */
type Role = 'open' | 'verse' | 'deep' | 'build' | 'drop';

/** Who does what: the music holds back until well over half, and comes down when a pair or the board comes into the picture. */
function rolesOf(takes: readonly Take[]): Role[] {
  const half = takes.reduce((n, t) => n + t.long, 0) * 0.5;
  let from = 0;
  let drop = -1;
  takes.forEach(({ sight, long }, i) => {
    if (drop < 0 && i > 2 && from >= half && (sight === 'board' || sight === 'walk' || sight === 'photo')) drop = i;
    from += long;
  });
  if (drop < 0) drop = takes.length - 1;
  return takes.map((t, i) => (i >= drop ? 'drop' : i === drop - 1 ? 'build' : t.sight === 'sign' ? 'open' : i < 2 ? 'verse' : 'deep'));
}

/** As it goes at a large arena: very deep drums with much air around them, hard short chords, a wooden block that keeps ticking, and hats that race. */
function large(takes: readonly Take[], one: One, rnd: () => number, play: Play): (p: Part) => void {
  const BEAT = beatOf(true);
  const key = 40 + one([-1, 0, 1, 2, 3]);
  const chords = one(DARK);
  const kicks = one(KICKS);
  const stabs = one(STABS);
  const block = one(BLOCKS);
  const rhythm = one(RHYTHMS);
  const shape = one(SHAPES);
  /** The sun comes through in the last chord. */
  const bright = rnd() < 0.4;
  const roles = rolesOf(takes);
  let turn = 0;
  let n = 0;
  return ({ sight, units, last }) => {
    const role = roles[n]!;
    const fresh = roles[n - 1] !== role;
    n++;
    const at = (beat: number): number => beat * BEAT;
    /** The hit at the end of the last one is for the last picture. */
    const beats = 2 * (last ? units - 1 : units);
    const chordAt = (beat: number): Chord => {
      if (role !== 'drop') return chords[0]!;
      if (last) return beats - beat > 2 ? major(8) : major(10);
      return chords[(turn + Math.floor(beat / 4)) % chords.length]!;
    };
    /** Close to the lowest that there is, whatever the chord. */
    const low = (beat: number): number => key - 12 + ((chordAt(beat)[0]! + 1) % 12) - 1;
    const stab = (beat: number, loud: number, long = 0.15): void => {
      for (const [i, c] of chordAt(beat).entries()) play('stab', at(beat), closest([c], key, 60), loud, long, 0.5 * (i - 1));
      play('crack', at(beat), 0.5, loud, long);
    };
    const tick = (beat: number, above: number, loud: number): void => play('block', at(beat), key + 36 + above, loud, 0.06, 0.15);
    const clap = (beat: number, loud: number): void => play('clap', at(beat), 0.6, loud, 0.2, 0.05);
    const deep = (beat: number, until: number, loud: number): void => play('sub', at(beat), low(beat), loud, (until - beat) * BEAT * 0.96);

    if (role === 'open') {
      play('impact', 0, 1, 1, 2);
      play('crash', 0, 1, 0.8, 1.6);
      deep(0, 4.3, 1);
      play('pad', 0, key + 12, 0.5, 1.8, -0.3);
      play('pad', 0, key + 19, 0.4, 1.8, 0.3);
      for (let b = 4; b < beats; b += 0.5) {
        const above = block[(2 * b) % 8];
        if (above != null) tick(b, above, 0.5 + 0.06 * (b - 4));
      }
      stab(beats - 3, 0.6);
      stab(beats - 2, 0.75);
      for (let i = 0; i < 4; i++) play('drum', at(beats - 1 + i / 4), 0.5 + 0.1 * i, 0.4 + 0.15 * i, 0.3, 0.5 - 0.33 * i);
      return;
    }

    if (role === 'build') {
      // All of it goes up, and then there is nothing at all for a moment.
      const quiet = beats - 1;
      play('impact', 0, 0.5, 0.6, 1);
      play('tone', 0, key + 36, 0.8, at(quiet));
      play('riser', 0, 0, 0.9, at(quiet));
      for (let b = 0; b < quiet; b += b < quiet / 2 ? 0.5 : 0.25) {
        const up = b / quiet;
        clap(b, (b % 1 ? 0.3 : 0.5) + 0.35 * up);
        play('hat', at(b + 0.25), 0.3, 0.3 + 0.4 * up, 0.05, 0.3);
        if (b % 1 === 0) play('drum', at(b), 0.7, 0.4 + 0.5 * up, 0.3, b % 2 ? 0.3 : -0.3);
      }
      const fill = one([3, 4]);
      for (let i = 0; i < fill; i++) {
        stab(quiet + i / fill, 0.7 + 0.1 * i, 0.07);
        clap(quiet + i / fill, 0.9);
      }
      return;
    }

    const drop = role === 'drop';
    play('impact', 0, drop && fresh ? 1 : 0.6, drop && fresh ? 1 : 0.6, 2);
    if (drop || fresh) play('crash', 0, drop ? 0.9 : 0.5, drop ? 0.8 : 0.4, 1.4);

    // The deep ones sing on until the next one.
    if (role !== 'verse') {
      const falls: number[] = [];
      for (let from = 0; from < beats; from += 8) for (const k of kicks) if (from + k < beats) falls.push(from + k);
      falls.forEach((k, i) => {
        deep(k, Math.min(falls[i + 1] ?? beats, k + 2.5), k % 8 ? 0.85 : 1);
        play('kick', at(k), 0.6, 0.9, 0.3);
      });
    }
    for (let b = 2; b < beats; b += 4) {
      clap(b, 1);
      if (drop) play('crack', at(b), 1, 0.7, 0.2);
    }
    for (let from = 0; from < beats; from += 8) for (const s of stabs) if (from + s < beats && !(drop && s % 1)) stab(from + s, drop ? 0.55 : 0.85);

    for (let b = 0; b < beats; b += 0.5) {
      const above = block[(2 * b) % 8];
      if (above != null) tick(b, above, drop ? 0.55 : 0.8);
      if (role === 'verse') {
        if (b % 1) play('hat', at(b), 0.3, 0.45, 0.05, 0.3);
        continue;
      }
      // Now and then the hats race.
      const many = drop && rnd() < 0.18 ? one([3, 4]) : 2;
      for (let i = 0; i < many; i++) play('hat', at(b + (0.5 * i) / many), 0.25, (i ? 0.45 : 0.75) * (drop ? 1 : 0.7), 0.04, 0.35);
    }
    // Skins before the next cut.
    if (!drop || rnd() < 0.5) for (let i = 0; i < 6; i++) if (i !== 1) play('drum', at(beats - 2 + i / 3), 0.9 - 0.12 * i, 0.5 + 0.08 * i, 0.3, 0.5 - 0.2 * i);

    if (drop) {
      const top = sight === 'photo' || last ? 72 : 67;
      for (let bar = 0; bar < beats; bar += 4) {
        const chord = chordAt(bar);
        const room = Math.min(4, beats - bar);
        for (const [i, c] of chord.entries()) play('choir', at(bar), closest([c], key, 67), 0.55, room * BEAT * 0.9, 0.7 * (i - 1));
        rhythm.forEach((beat, i) => {
          if (beat >= room) return;
          const until = Math.min(room, rhythm[i + 1] ?? 4);
          const note = closest(chordAt(bar + beat), key, top + shape[i]! - 3);
          play('brass', at(bar + beat), note, i ? 0.85 : 1, (until - beat) * BEAT * 0.7, -0.1);
          play('brass', at(bar + beat), note - 12, 0.7, (until - beat) * BEAT * 0.7, 0.25);
        });
      }
      turn += Math.ceil(beats / 4);
    } else if (role === 'deep') for (const [i, c] of chords[0]!.entries()) play('choir', 0, closest([c], key, 60), 0.5, at(beats), 0.7 * (i - 1));

    if (last) {
      const chord = bright ? major(0) : minor(0);
      play('impact', at(beats), 1, 1, 2);
      play('crash', at(beats), 1, 1, 2);
      play('sub', at(beats), key - 12, 1, 1.9);
      play('crack', at(beats), 1, 1, 0.3);
      for (const [i, c] of [...chord, chord[0]! + 12].entries()) {
        const note = closest([c % 12], key, 60) + (c >= 12 ? 12 : 0);
        play('brass', at(beats), note, 0.9, 1.3, 0.3 * (i - 1.5));
        play('choir', at(beats), note + 12, 0.6, 1.6, 0.5 * (i - 1.5));
      }
    }
  };
}

function sunny(one: One, play: Play): (p: Part) => void {
  const BEAT = beatOf(false);
  const UNIT = 2 * BEAT;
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
