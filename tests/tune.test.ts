/** The music of the clip before a match, as it is written: on the beat of the cuts, in tune, and another one every time. */
import { describe, expect, test } from 'vitest';
import { scoreFor, type Note, type Voice } from '../src/audio/score.ts';
import { beatOf, introFor, type Take } from '../src/match/intro.ts';

const DRUMS: readonly Voice[] = ['drum', 'kick', 'clap', 'hat', 'crack', 'crash', 'impact', 'riser', 'tone', 'block', 'shaker', 'snap'];
const clips = [true, false].flatMap((tour) => Array.from({ length: 150 }, (_, seed) => {
  const takes = introFor({ tour, seed });
  return { tour, seed, takes, score: scoreFor(takes, tour, seed) };
}));
const sounds = (n: Note): boolean => !DRUMS.includes(n.voice);

describe('music under a clip', () => {
  test('every cut falls on a beat', () => {
    for (const { tour, takes } of clips) for (const t of takes) {
      const units = t.long / (2 * beatOf(tour));
      expect(Math.abs(units - Math.round(units))).toBeLessThan(0.01);
    }
  });

  test('there is something to hear from the first moment of every take, and nobody starts after its end', () => {
    for (const { takes, score } of clips) {
      expect(score).toHaveLength(takes.length);
      score.forEach((notes, i) => {
        expect(notes[0]!.at).toBeLessThan(0.01);
        for (const n of notes) {
          expect(n.at).toBeGreaterThanOrEqual(0);
          expect(n.at).toBeLessThan(takes[i]!.long);
          expect(n.long).toBeGreaterThan(0);
          expect(n.loud).toBeGreaterThan(0);
          expect(n.loud).toBeLessThanOrEqual(1);
        }
      });
    }
  });

  test('whoever plays at the same time plays the same chord', () => {
    for (const { tour, score } of clips) for (const notes of score) {
      const unit = new Map<number, Set<number>>();
      for (const n of notes.filter((n) => sounds(n) && n.voice !== 'round')) {
        const at = Math.floor((n.at + 0.03) / (2 * beatOf(tour)));
        unit.set(at, (unit.get(at) ?? new Set()).add(n.pitch % 12));
      }
      for (const all of unit.values()) expect(all.size).toBeLessThanOrEqual(5);
    }
  });

  test('the tour ends with a hit on the last picture, and a club with one chord on the guitar', () => {
    for (const { tour, takes, score } of clips) {
      const from = takes.at(-1)!.long - 2 * beatOf(tour);
      const end = score.at(-1)!.filter((n) => n.at > from - 0.01);
      expect(end.filter((n) => n.voice === (tour ? 'brass' : 'guitar')).length).toBeGreaterThan(3);
      expect(Math.max(...end.map((n) => n.at))).toBeLessThan(from + beatOf(tour));
    }
  });

  test('the large drums are for the tour', () => {
    for (const { tour, score } of clips) expect(score.flat().some((n) => n.voice === 'impact' || n.voice === 'brass')).toBe(tour);
  });

  test('another one every time, and the same one for the same clip', () => {
    const takes: Take[] = introFor({ tour: true, seed: 5 });
    const tuneOf = (seed: number): string => scoreFor(takes, true, seed).flat().filter((n) => n.voice === 'brass').map((n) => n.pitch).join(' ');
    expect(tuneOf(7)).toBe(tuneOf(7));
    expect(new Set(Array.from({ length: 100 }, (_, seed) => tuneOf(seed))).size).toBeGreaterThan(75);
  });
});
