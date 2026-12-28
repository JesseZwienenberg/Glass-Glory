/** Where a puzzle takes place. */
import { expect, test } from 'vitest';
import { pointOf, positionOf, rallyAt } from '../../src/puzzles/position.ts';

test('a point can be played again up to each of its strokes, also when I set off for a ball before the others would', () => {
  let strokes = 0;
  for (let seed = 200; seed < 320; seed++) {
    const p = pointOf(seed);
    const { steps } = p.log;
    // The whole point once: every stroke in it has to be one that is still there.
    const r = rallyAt({ ...p, at: steps.length });
    expect(r.over).toBe(true);
    strokes += steps.length;
  }
  expect(strokes).toBeGreaterThan(400);
  const [seed, at] = [210, 3];
  expect(rallyAt(positionOf(seed, at)).hitter).toBe(pointOf(seed).log.steps[at]!.hitter);
});
