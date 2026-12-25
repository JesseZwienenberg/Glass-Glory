import { expect, test } from 'vitest';
import { strayed, type Tap } from '../src/app/taps.ts';

const tap = (at: number, on: string, y = 700): Tap => ({ at, x: 200, y, on });

test('the second half of a double tap does not press what has just appeared', () => {
  expect(strayed(tap(0, 'To the match day'), tap(150, 'This is the team'))).toBe(true);
  // The same button may be tapped quickly, and other places and later taps are meant.
  expect(strayed(tap(0, 'Lob'), tap(150, 'Lob'))).toBe(false);
  expect(strayed(tap(0, 'Left'), tap(150, 'Play', 500))).toBe(false);
  expect(strayed(tap(0, 'To the match day'), tap(600, 'This is the team'))).toBe(false);
  expect(strayed(null, tap(0, 'Play'))).toBe(false);
});
