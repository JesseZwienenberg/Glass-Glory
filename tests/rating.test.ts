import { expect, test } from 'vitest';
import { ratingChange } from '../src/sim/rating.ts';
import { levelOf, reachesLevel } from '../src/sim/levels.ts';

test.each([
  { winners: [8, 8], losers: [8, 8], sets: [[6, 4], [6, 3]], change: -0.1042 },
  { winners: [7.5, 8.1], losers: [7, 7.2], sets: [[4, 6], [7, 5], [10, 8]], change: -0.0971 },
  { winners: [6, 6], losers: [7, 7], sets: [[6, 4], [7, 6]], change: 0 },
  { winners: [6, 6], losers: [7, 7], sets: [[6, 1], [6, 2]], change: -0.082 },
  { winners: [4.9, 5.1], losers: [5.2, 5.6], sets: [[6, 3], [6, 4]], change: -0.0596 },
] as const)('rating vector $sets', ({ winners, losers, sets, change }) => {
  const r = ratingChange(winners, losers, sets);
  expect(r.winners).toBeCloseTo(change, 4);
  expect(r.losers).toBeCloseTo(-change, 4);
});

test('winning with fewer games than the losers still counts as a margin of zero', () => {
  const r = ratingChange([8, 8], [6, 6], [[7, 6], [0, 6], [10, 8]]);
  expect(r.margin).toBe(0);
  expect(r.winners).toBeLessThan(0);
});

test('level boundaries', () => {
  expect(levelOf(8.4)).toBe(8);
  expect(levelOf(7.51)).toBe(8);
  expect(levelOf(7.5)).toBe(7);
  expect(levelOf(1.5)).toBe(1);
  expect(levelOf(0.4)).toBe(1);
  expect(reachesLevel(1.5, 1)).toBe(true);
  expect(reachesLevel(1.51, 1)).toBe(false);
});
