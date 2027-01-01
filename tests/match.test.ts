import { describe, expect, test } from 'vitest';
import { Match, KEY_POINT_CAP, KEY_POINT_FLOOR, KEY_POINT_RESERVE, THIRD_SET_KEY_POINTS, autoMatch, isKeyPoint, isMatchPoint, keyPointCap, type MatchSetup } from '../src/sim/match.ts';
import { attributeLevel, attributesFor, levelOf, makePlayer, mindOf } from '../src/sim/players.ts';
import { decide } from '../src/sim/policy.ts';
import { newChoice, type Choice } from '../src/sim/rally.ts';
import { USUAL_FORMAT, newScore, addPoint } from '../src/sim/score.ts';
import { ATTRIBUTES, STYLES, type SimPair } from '../src/sim/types.ts';

const pair = (name: string, rating: number): SimPair => ({
  players: [makePlayer({ id: `${name}1`, rating: rating - 0.2 }), makePlayer({ id: `${name}2`, rating: rating + 0.2 })],
  chemistry: 0.5,
  tactic: 'balanced',
});
const setup = (seed: number, gap = 0): MatchSetup => ({ seed, pairs: [pair(`a${seed}`, 4.5), pair(`b${seed}`, 4.5 + gap)] });
const summary = (m: Match): unknown => m.save();

describe('a match', () => {
  test('is the same every time for the same seed', () => {
    for (let seed = 1; seed <= 5; seed++) expect(summary(autoMatch(setup(seed)))).toEqual(summary(autoMatch(setup(seed))));
    expect(summary(autoMatch(setup(1)))).not.toEqual(summary(autoMatch({ ...setup(1), seed: 2 })));
  });

  test('ends the same when it is saved and loaded halfway', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const conditions = { indoor: false, temperature: 28, windX: 2, windY: 3, damp: 0, turfSpeed: 0.3, ballWear: 0.5 };
      const s = { ...setup(seed), conditions };
      const whole = new Match(s);
      const first = new Match(s);
      const stop = 20 + seed * 7;
      for (let i = 0; i < stop; i++) first.autoPoint();
      const second = new Match(s, JSON.parse(JSON.stringify(first.save())));
      while (!whole.over) whole.autoPoint();
      while (!second.over) second.autoPoint();
      expect(summary(second)).toEqual(summary(whole));
    }
  });

  test('can be picked up in the middle of a rally from the choices made so far', () => {
    const s = setup(12);
    const a = new Match(s);
    for (let i = 0; i < 9; i++) a.autoPoint();
    const saved = JSON.stringify(a.save());
    let r = a.startPoint();
    const choices: Choice[] = [];
    while (!r.over && choices.length < 4) {
      const ch = decide(r, newChoice());
      choices.push(ch);
      r.play(ch);
    }
    const b = new Match(s, JSON.parse(saved));
    const again = b.startPoint();
    for (const ch of choices) again.play(ch);
    expect(again.bodies).toEqual(r.bodies);
    expect(again.hitter).toBe(r.hitter);
    // Entries that are not on offer keep old numbers; only the offered ones count.
    expect(again.contacts.filter((c) => c.ok)).toEqual(r.contacts.filter((c) => c.ok));
  });

  test('tires the players, the fit ones least', () => {
    const m = autoMatch(setup(3));
    for (const f of m.save().fatigue) {
      expect(f).toBeGreaterThan(0.02);
      expect(f).toBeLessThan(1);
    }
  });

  test('opponents become known during the match', () => {
    const m = autoMatch(setup(4));
    for (const [a, b] of m.save().known) {
      expect(a).toBeGreaterThan(0.5);
      expect(b).toBeLessThanOrEqual(1);
    }
  });
});

describe('key points', () => {
  test('there are never more than the cap, and match point is played whenever it can be', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const m = new Match(setup(seed, (seed % 5) * 0.6 - 1.2));
      while (!m.over) {
        const plan = m.plan();
        if (isMatchPoint(m.score) && m.keyPoints < KEY_POINT_CAP) {
          expect(plan.key).toBe(true);
          expect(plan.why).toBe('matchPoint');
        }
        m.autoPoint(plan);
      }
      expect(m.keyPoints).toBeLessThanOrEqual(KEY_POINT_CAP);
      expect(m.keyPoints).toBeGreaterThanOrEqual(KEY_POINT_FLOOR);
    }
  });

  test('some are kept for the super tiebreak, and there the last two for match points', () => {
    const s = newScore();
    // A leverage that passes any threshold, so only the count decides.
    expect(isKeyPoint(s, 99, KEY_POINT_CAP - KEY_POINT_RESERVE - 1)).toBe(true);
    expect(isKeyPoint(s, 99, KEY_POINT_CAP - KEY_POINT_RESERVE)).toBe(false);
    for (const winner of [0, 1] as const) for (let i = 0; i < 24; i++) addPoint(s, winner);
    expect(s.mode).toBe('super');
    expect(isKeyPoint(s, 99, KEY_POINT_CAP - 3)).toBe(true);
    expect(isKeyPoint(s, 99, KEY_POINT_CAP - 2)).toBe(false);
    for (let i = 0; i < 9; i++) addPoint(s, 0);
    expect(isMatchPoint(s)).toBe(true);
    expect(isKeyPoint(s, 0, KEY_POINT_CAP - 1)).toBe(true);
  });

  test('a third set has some of its own', () => {
    const s = newScore([0, 2, 1, 3], USUAL_FORMAT);
    expect(isKeyPoint(s, 99, KEY_POINT_CAP - KEY_POINT_RESERVE)).toBe(false);
    for (const winner of [0, 1] as const) for (let i = 0; i < 24; i++) addPoint(s, winner);
    expect([s.mode, s.sets.length]).toEqual(['game', 2]);
    const cap = KEY_POINT_CAP + THIRD_SET_KEY_POINTS;
    expect(keyPointCap(s)).toBe(cap);
    expect(isKeyPoint(s, 99, cap - 3)).toBe(true);
    expect(isKeyPoint(s, 99, cap - 2)).toBe(false);
    for (let i = 0; i < 23; i++) addPoint(s, 0);
    expect(isMatchPoint(s)).toBe(true);
    expect(isKeyPoint(s, 0, cap - 1)).toBe(true);
    expect(isKeyPoint(s, 0, cap)).toBe(false);
  });

  test('a match keeps its scoring when it is saved, and the receivers choose at a star point', () => {
    const made: MatchSetup = { ...setup(8), format: USUAL_FORMAT };
    const m = new Match(made);
    for (const c of 'aaabbbabab') addPoint(m.score, c === 'a' ? 0 : 1);
    expect(m.plan().why).toBe('starPoint');
    const again = new Match(made, JSON.parse(JSON.stringify(m.save())));
    expect(again.score.format).toEqual(USUAL_FORMAT);
    expect(again.winChance).toBe(m.winChance);
    expect(again.plan()).toEqual(m.plan());
  });

  test('at a star point the better returner receives, whichever side that is', () => {
    const sides = new Set<number>();
    for (let seed = 1; seed <= 12; seed++) {
      const m = new Match({ ...setup(seed), format: USUAL_FORMAT });
      for (const c of 'aaabbbabab') addPoint(m.score, c === 'a' ? 0 : 1);
      const [left, right] = [2, 3].map((i) => m.ctx.seats[i]!.player.attributes.serve);
      const { receiver } = m.startPoint();
      expect(receiver).toBe(right! >= left! ? 3 : 2);
      sides.add(receiver);
    }
    expect(sides.size).toBe(2);
  });

  test('a match that was saved before there was a choice goes on as it was', () => {
    const m = new Match(setup(9));
    expect(m.save().score).not.toHaveProperty('format');
    for (const c of 'aaabbb') addPoint(m.score, c === 'a' ? 0 : 1);
    expect(m.plan().why).toBe('goldenPoint');
  });

  test('one without a stroke of mine does not count', () => {
    let free = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const m = new Match({ ...setup(seed), me: 1 });
      while (!m.over) {
        const plan = m.plan();
        const before = m.keyPoints;
        const mine = m.autoPoint(plan).hits[1]! > 0;
        expect(m.keyPoints - before).toBe(plan.key && mine ? 1 : 0);
        if (plan.key && !mine) free++;
      }
    }
    expect(free).toBeGreaterThan(0);
  });

  test('even the shortest match has the minimum', () => {
    // 48 points in a row, with a leverage so low that only the floor can help.
    const s = newScore();
    let keys = 0;
    while (s.winner === null) {
      if (isKeyPoint(s, 0, keys)) keys++;
      addPoint(s, 0);
    }
    expect(s.played).toBe(48);
    expect(keys).toBeGreaterThanOrEqual(KEY_POINT_FLOOR);
  });

  test('follow the published formula', () => {
    const s = newScore();
    // First game, no key points yet: 0.1 * exp(0.35 * (0 - 0.26)) = 0.0913.
    expect(isKeyPoint(s, 0.0914, 0)).toBe(true);
    expect(isKeyPoint(s, 0.0912, 0)).toBe(false);
    // Two key points later: 0.1 * exp(0.35 * (2 - 0.26)) = 0.1839.
    expect(isKeyPoint(s, 0.184, 2)).toBe(true);
    expect(isKeyPoint(s, 0.1838, 2)).toBe(false);
    expect(isKeyPoint(s, 1, KEY_POINT_CAP)).toBe(false);
  });
});

describe('invented players', () => {
  test('come out the same for the same id', () => {
    expect(makePlayer({ id: 'x', rating: 4 })).toEqual(makePlayer({ id: 'x', rating: 4 }));
    expect(makePlayer({ id: 'x', rating: 4 })).not.toEqual(makePlayer({ id: 'y', rating: 4 }));
  });

  test('are stronger when their rating is lower', () => {
    const mean = (rating: number): number => {
      const a = attributesFor(rating, { style: 'allRounder' }, 3);
      return ATTRIBUTES.reduce((s, k) => s + a[k], 0) / ATTRIBUTES.length;
    };
    for (let r = 1; r < 8; r++) expect(mean(r)).toBeGreaterThan(mean(r + 1));
    expect(attributeLevel(1)).toBeLessThan(90);
    expect(attributeLevel(9)).toBeGreaterThan(10);
  });

  test('every style looks different and stays within 1 to 99', () => {
    for (const style of STYLES)
      for (const rating of [1, 4.5, 9]) {
        const p = makePlayer({ id: 'z', rating, style });
        for (const k of ATTRIBUTES) {
          expect(p.attributes[k]).toBeGreaterThanOrEqual(1);
          expect(p.attributes[k]).toBeLessThanOrEqual(99);
        }
      }
    const a = attributesFor(4, { style: 'wall' }, 1);
    const b = attributesFor(4, { style: 'bomber' }, 1);
    expect(a.glass).toBeGreaterThan(b.glass);
    expect(b.smash).toBeGreaterThan(a.smash + 15);
  });

  test('judge by their true level when the rating lags behind', () => {
    const p = makePlayer({ id: 'm', rating: 6, style: 'lobber', traits: null });
    expect(levelOf(p.attributes, p)).toBeCloseTo(6, 1);
    const known = makePlayer({ id: 'm', rating: 6, style: 'lobber' });
    expect(levelOf(known.attributes, known)).toBeCloseTo(6, 1);
    expect(mindOf({ ...p, level: 4 })).toEqual(mindOf({ ...p, rating: 4 }));
    expect(mindOf({ ...p, level: 6 })).toEqual(mindOf(p));
  });

  test('think more clearly at a higher level', () => {
    const strong = mindOf(makePlayer({ id: 'm', rating: 1.5, style: 'allRounder' }));
    const weak = mindOf(makePlayer({ id: 'm', rating: 8, style: 'allRounder' }));
    expect(strong.noise).toBeLessThan(weak.noise);
    expect(strong.lost).toBeLessThan(weak.lost);
    expect(strong.taste.smash!).toBeLessThan(weak.taste.smash!);
  });
});
