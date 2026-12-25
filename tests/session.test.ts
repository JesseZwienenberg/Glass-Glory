import { describe, expect, test } from 'vitest';
import { Session, newSave, rewind, type SessionSave } from '../src/match/session.ts';
import { playMatch, setupFor, stepOn } from './helpers.ts';

const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

describe('leaving and coming back', () => {
  test('a match that is reloaded before every single step ends exactly the same', () => {
    const plain = playMatch(5);
    let save: SessionSave = newSave(setupFor(5), 0);
    for (let guard = 0; guard < 2000; guard++) {
      const s = new Session(copy(save));
      if (s.over) break;
      if (!s.rally) {
        s.skip();
        if (!s.over) s.begin();
      } else if (!stepOn(s)) s.finish();
      save = s.save;
    }
    expect(copy(save)).toEqual(copy(plain.save));
  });

  test('a point that no longer fits the engine starts again instead of breaking the save', () => {
    const s = new Session(newSave(setupFor(3), 0));
    do {
      s.skip();
      s.begin();
      while (s.save.open!.steps.filter((x) => x.hitter === 0).length < 2 && stepOn(s));
      if (s.moment().kind !== 'done') break;
      s.finish();
    } while (!s.over);
    const broken = copy(s.save);
    // Somebody else hits the second ball than the save says.
    broken.open!.steps[1]!.hitter = (broken.open!.steps[1]!.hitter + 1) % 4;
    const again = new Session(broken);
    expect(again.moment().kind).not.toBe('done');
    while (stepOn(again));
    again.finish();
    expect(again.save.keys.length).toBe(s.save.keys.length + 1);
  });
});

test('every key point can be rewound to each of its steps', () => {
  const s = playMatch(8);
  for (const log of s.save.keys) {
    log.steps.forEach((step, i) => {
      const { rally } = rewind(s.save.setup, 0, log, i);
      expect(rally.over).toBe(false);
      expect(rally.hitter).toBe(step.hitter);
    });
    expect(rewind(s.save.setup, 0, log, log.steps.length).rally.winner).toBe(log.winner);
  }
});

test('the books balance', () => {
  const { save } = playMatch(11);
  const points = save.tally.points[0] + save.tally.points[1];
  expect(save.swings).toHaveLength(points);
  expect(save.curve).toHaveLength(points + 1);
  const ends = [...save.tally.winners, ...save.tally.errors].reduce((a, b) => a + b, 0);
  expect(ends).toBe(points);
  expect(save.curve.at(-1)).toBe(save.state.score.winner === 0 ? 1 : 0);
  expect(save.swings.filter((x) => x.key)).toHaveLength(save.keys.length);
});
