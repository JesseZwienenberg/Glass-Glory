/** The tests are split over several machines at GitHub, and every file has to run on one of them. */
import { expect, test } from 'vitest';
import { partsOf, secondsOf } from '../tools/test-parts.ts';

const names = Object.keys(import.meta.glob('./**/*.test.ts')).map((p) => p.replace(/^\.\/|\.test\.ts$/g, ''));

test('every test file is in exactly one part, whatever order the files are found in', () => {
  expect(names.length).toBeGreaterThan(100);
  for (const count of [1, 2, 3, 4, 7]) {
    const parts = partsOf(names, count);
    expect(parts).toHaveLength(count);
    expect(parts.flat().sort()).toEqual([...names].sort());
    expect(partsOf([...names].reverse(), count)).toEqual(parts);
  }
});

test('the three parts take about as long', () => {
  const seconds = partsOf(names, 3).map((part) => part.reduce((sum, name) => sum + secondsOf(name), 0));
  expect(Math.max(...seconds)).toBeLessThan(1.1 * Math.min(...seconds));
});
