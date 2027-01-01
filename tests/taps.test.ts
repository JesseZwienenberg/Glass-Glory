import { expect, test } from 'vitest';
import { strayed, unseen, type Tap } from '../src/app/taps.ts';

const tap = (at: number, on: string, y = 700): Tap => ({ at, x: 200, y, on });

test('the second half of a double tap does not press what has just appeared', () => {
  expect(strayed(tap(0, 'To the match day'), tap(150, 'This is the team'))).toBe(true);
  // The same button may be tapped quickly, and other places and later taps are meant.
  expect(strayed(tap(0, 'Lob'), tap(150, 'Lob'))).toBe(false);
  expect(strayed(tap(0, 'Left'), tap(150, 'Play', 500))).toBe(false);
  expect(strayed(tap(0, 'To the match day'), tap(600, 'This is the team'))).toBe(false);
  expect(strayed(null, tap(0, 'Play'))).toBe(false);
});

test('a thumb that was running does not press a button that comes up under it', () => {
  expect(unseen(1100, 1000)).toBe(true);
  expect(unseen(1500, 1000)).toBe(false);
  expect(unseen(1500, -Infinity)).toBe(false);
});

test('whoever taps again because the picture is still dark does not press what comes out of it', () => {
  const skip = tap(0, 'Skip');
  expect(strayed(skip, tap(1000, 'Next point'), 600)).toBe(true);
  // Somewhere else, or after a good look, it is meant.
  expect(strayed(skip, tap(1000, 'Play', 500), 600)).toBe(false);
  expect(strayed(skip, tap(1600, 'Next point'), 600)).toBe(false);
  // However long a slow phone takes, nobody has seen it yet.
  expect(strayed(skip, tap(4100, 'Next point'), 4000)).toBe(true);
});
