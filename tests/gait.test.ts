import { describe, expect, test } from 'vitest';
import { Gait } from '../src/view/gait.ts';

describe('how people walk and run', () => {
  const gaits = [new Gait(false), new Gait(true)];

  test('a walk always has a foot on the floor, and a run does not', () => {
    for (const g of gaits) {
      // This is only the ball of the foot: on a walk the heel is down before it.
      expect(g.at(1.1).duty).toBeGreaterThan(0.45);
      expect(g.at(4).duty).toBeLessThan(0.35);
    }
  });

  test('a foot leaves from one place, gets to the next, and is up in between', () => {
    for (const g of gaits) for (const v of [0.5, 1, 1.7, 2.5, 4, 7]) {
      g.at(v);
      expect(g.foot('way', 0)).toBeCloseTo(0, 5);
      expect(g.foot('way', 1)).toBeCloseTo(1, 5);
      for (let k = 0.1; k <= 1; k += 0.1) expect(g.foot('way', k)).toBeGreaterThanOrEqual(g.foot('way', k - 0.1));
      const up = [0.2, 0.3, 0.4].map((k) => g.foot('up', k));
      expect(Math.max(...up)).toBeGreaterThan(0.06);
      // It pushes off with the heel up, and comes down with the toes up.
      expect(g.foot('lift', 0)).toBeGreaterThan(0.4);
      expect(g.foot('lift', 0.85)).toBeLessThan(0);
    }
  });

  test('everything goes around smoothly, and the arms swing along', () => {
    for (const g of gaits) for (const v of [1, 1.4, 3, 5]) {
      g.at(v);
      for (const what of ['hips', 'pelvis', 'chest', 'arm'] as const) for (let c = 0; c < 1; c += 0.01) {
        const [a, b] = [g.body(what, c), g.body(what, c + 0.01)];
        a.forEach((x, i) => expect(Math.abs(x - b[i]!), `${what} ${i} at ${v} m/s`).toBeLessThan(0.12));
      }
      const hand = Array.from({ length: 20 }, (_, i) => g.body('arm', i / 20)[2]!);
      expect(Math.max(...hand) - Math.min(...hand)).toBeGreaterThan(0.2);
    }
  });

  test('somebody who waits hardly moves, and never jumps', () => {
    for (const g of gaits) for (let t = 0; t < 40; t += 1 / 30) {
      const [a, b] = [g.idle(t), g.idle(t + 1 / 30)];
      a.forEach((x, i) => {
        expect(Math.abs(x)).toBeLessThan(0.3);
        expect(Math.abs(x - b[i]!)).toBeLessThan(0.02);
      });
    }
  });
});
