import { expect, test } from 'vitest';
import { MatchModel, matchChance, pointChance } from '../src/sim/markov.ts';
import { FIRST_FORMAT, USUAL_FORMAT, addPoint, cloneScore, currentServer, newScore, type Format } from '../src/sim/score.ts';
import { Rng } from '../src/sim/rng.ts';

const FORMATS: Format[] = [FIRST_FORMAT, USUAL_FORMAT, { deuce: 'advantage', third: 'super' }, { deuce: 'advantage', third: 'set' }];

test('equal pairs start at one half, whoever serves', () => {
  expect(new MatchModel(0.5).win(newScore())).toBeCloseTo(0.5, 12);
  // A serving advantage does not help either pair over a whole match by much.
  expect(Math.abs(new MatchModel(0.6, 0.4).win(newScore()) - 0.5)).toBeLessThan(0.01);
});

test.each(FORMATS)('win probability is a martingale: it equals the weighted average of both outcomes (%o)', (format) => {
  const model = new MatchModel(0.56, 0.47, format);
  const rng = new Rng(9);
  for (let i = 0; i < 40; i++) {
    const s = newScore([0, 2, 1, 3], format);
    while (s.winner === null) {
      const p = currentServer(s) < 2 ? model.a : model.b;
      const up = model.win(addPoint(cloneScore(s), 0));
      const down = model.win(addPoint(cloneScore(s), 1));
      expect(model.win(s)).toBeCloseTo(p * up + (1 - p) * down, 10);
      expect(model.leverage(s)).toBeCloseTo(up - down, 10);
      addPoint(s, rng.next() < 0.5 ? 0 : 1);
    }
  }
});

test.each(FORMATS)('the exact model agrees with played-out matches (%o)', (format) => {
  const rng = new Rng(77);
  let wins = 0;
  const n = 20000;
  for (let i = 0; i < n; i++) {
    const s = newScore([0, 2, 1, 3], format);
    while (s.winner === null) addPoint(s, rng.next() < 0.525 ? 0 : 1);
    if (s.winner === 0) wins++;
  }
  expect(Math.abs(wins / n - new MatchModel(0.525, 0.525, format).start)).toBeLessThan(0.013);
});

test('a longer match is better for whoever is better', () => {
  const at = (format: Format): number => new MatchModel(0.53, 0.53, format).start;
  expect(at({ deuce: 'star', third: 'super' })).toBeGreaterThan(at(FIRST_FORMAT));
  expect(at({ deuce: 'advantage', third: 'super' })).toBeGreaterThan(at({ deuce: 'star', third: 'super' }));
  expect(at(USUAL_FORMAT)).toBeGreaterThan(at({ deuce: 'star', third: 'super' }));
});

test('the point chance leads to the real match curve', () => {
  expect(matchChance(0.5)).toBeCloseTo(0.695, 3);
  expect(pointChance(0)).toBeCloseTo(0.5, 6);
  expect(pointChance(0.5)).toBeCloseTo(0.525, 3);
  expect(pointChance(1)).toBeCloseTo(0.5485, 3);
  expect(pointChance(-1)).toBeCloseTo(1 - 0.5485, 3);
});
