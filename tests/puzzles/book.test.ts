import { describe, expect, test } from 'vitest';
import { answered, chanceFor, collect, dayBefore, dayOf, idOf, newBook, nextPuzzle, puzzleOn, tried } from '../../src/puzzles/book.ts';
import type { Mistake, Puzzle } from '../../src/puzzles/types.ts';
import { markOf, roomFor } from '../../src/puzzles/types.ts';

const choice = { contact: 2, shot: 'lob', risk: 'normal', tx: 0, ty: 8, px: NaN, py: NaN } as const;
const puzzle = (seed: number, rating = 1000): Puzzle => ({ seed, at: 3, print: 0, best: { ...choice }, tempting: { ...choice }, room: 0.05, rating });
const set = Array.from({ length: 200 }, (_, i) => puzzle(i, 600 + 4 * i));
const mistake = (match: number, step: number, loss = 0.2): Mistake => ({ id: `${match}:1:${step}`, loss, tries: 0 }) as Mistake;

describe('the puzzle of the day', () => {
  test('is the same all day, another one tomorrow, and does not repeat until the set is through', () => {
    const day = dayOf(new Date(2026, 11, 25, 23, 59));
    expect(day).toBe('2026-12-25');
    const seen = new Set(set.map((_, i) => puzzleOn(set, dayBefore(day, i)).seed));
    expect(seen.size).toBe(set.length);
    expect(dayBefore('2027-01-01', 1)).toBe('2026-12-31');
    expect(dayBefore('2026-03-30', 1)).toBe('2026-03-29');
  });

  test('only the first answer of a day counts', () => {
    const one = answered(newBook(), set[0]!, 'missed', '2026-12-25');
    const two = answered(one, set[0]!, 'solved', '2026-12-25');
    expect(two.days['2026-12-25']).toBe('missed');
    expect(two.rating).toBe(one.rating);
    expect(two.counted).toBe(1);
  });

  test('a day that was practised before still gets its mark', () => {
    const b = answered(answered(newBook(), set[0]!, 'solved', null), set[0]!, 'close', '2026-12-25');
    expect(b.days['2026-12-25']).toBe('close');
    expect(b.counted).toBe(1);
  });
});

describe('the rating', () => {
  test('goes up for a solved puzzle, more for a harder one, and down for a missed one', () => {
    const after = (r: number, m: 'solved' | 'close' | 'missed'): number => answered(newBook(), puzzle(1, r), m, null).rating;
    expect(after(1000, 'solved')).toBeGreaterThan(1000);
    expect(after(1300, 'solved')).toBeGreaterThan(after(1000, 'solved'));
    expect(after(1000, 'missed')).toBeLessThan(1000);
    expect(after(1000, 'close')).toBe(1000);
  });

  test('settles where half of the puzzles are solved', () => {
    let b = newBook();
    // Somebody who is worth 1250, in a world of puzzles close to their rating.
    let k = 0.5;
    for (let i = 0; i < 400; i++) {
      const p = puzzle(1000 + i, b.rating + ((i * 37) % 200) - 100);
      k = (k + 0.618034) % 1;
      b = answered(b, p, k < chanceFor(1250, p.rating) ? 'solved' : 'missed', null);
    }
    expect(Math.abs(b.rating - 1250)).toBeLessThan(120);
  });
});

test('practice brings new puzzles around my level, and keeps the coming days back', () => {
  let b = newBook();
  const today = '2026-12-25';
  const soon = new Set(Array.from({ length: 45 }, (_, i) => puzzleOn(set, dayBefore(today, -i)).seed));
  const seen = new Set<string>();
  for (let i = 0; i < 100; i++) {
    const p = nextPuzzle(b, set, today);
    expect(soon.has(p.seed)).toBe(false);
    expect(seen.has(idOf(p))).toBe(false);
    if (i < 10) expect(Math.abs(p.rating - b.rating)).toBeLessThan(200);
    seen.add(idOf(p));
    b = answered(b, p, i % 2 ? 'solved' : 'missed', null);
  }
  // Everything done: it goes on with what went wrong.
  for (const p of set) b = answered(b, p, p.seed % 5 ? 'solved' : 'missed', null);
  expect(b.done[idOf(nextPuzzle(b, set, today))]).not.toBe('solved');
});

describe('my own mistakes', () => {
  test('are collected once, and only the worst three of a match', () => {
    let b = newBook();
    for (const [step, loss] of [[1, 0.2], [2, 0.5], [3, 0.3], [4, 0.4], [2, 0.5]] as const) b = collect(b, mistake(7, step, loss));
    expect(b.mistakes.map((m) => m.loss).sort()).toEqual([0.3, 0.4, 0.5]);
    for (let i = 0; i < 40; i++) b = collect(b, mistake(100 + i, 1));
    expect(b.mistakes).toHaveLength(30);
  });

  test('disappear when they are put right and go to the back of the line when they are not', () => {
    const b = [1, 2, 3].reduce((x, i) => collect(x, mistake(i, 1)), newBook());
    const wrong = tried(b, '1:1:1', 'missed');
    expect(wrong.mistakes.map((m) => m.id)).toEqual(['2:1:1', '3:1:1', '1:1:1']);
    const right = tried(wrong, '2:1:1', 'solved');
    expect(right.mistakes).toHaveLength(2);
    expect(right.repaired).toBe(1);
  });
});

test('an answer is right within the room of the puzzle, and doubt counts for me', () => {
  const room = roomFor(0.2);
  expect(room).toBeCloseTo(0.08);
  expect(markOf(0.07, 0.01, room)).toBe('solved');
  expect(markOf(-0.05, 0.01, room)).toBe('solved');
  expect(markOf(0.12, 0.01, room)).toBe('close');
  expect(markOf(0.2, 0.02, room)).toBe('missed');
});
