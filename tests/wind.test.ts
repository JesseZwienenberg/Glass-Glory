import { describe, expect, test } from 'vitest';
import { Session, newSave } from '../src/match/session.ts';
import { windOf } from '../src/match/wind.ts';
import { Rules } from '../src/sim/craft.ts';
import { Match } from '../src/sim/match.ts';
import { NORMAL_CONDITIONS } from '../src/sim/physics.ts';
import { addPoint } from '../src/sim/score.ts';
import { setupFor } from './helpers.ts';

describe('the wind on screen', () => {
  test('points where the ball drifts to, for whoever looks', () => {
    expect(windOf({ x: 0, y: 3 }, 1)).toMatchObject({ word: 'Wind', to: 'away from you' });
    expect(windOf({ x: 0, y: 3 }, -1)).toMatchObject({ to: 'towards you' });
    expect(windOf({ x: 3, y: 0 }, 1)).toMatchObject({ angle: 90, to: 'to the right' });
    expect(windOf({ x: 3, y: 0 }, -1)).toMatchObject({ to: 'to the left' });
    expect(windOf({ x: -4, y: -4 }, 1)).toMatchObject({ word: 'Hard wind', to: 'towards you, to the left' });
  });

  test('is not worth a word when nothing moves', () => {
    expect(windOf({ x: 0.5, y: 0.5 }, 1)).toBeNull();
    expect(windOf({ x: 1, y: 1 }, 1)?.word).toBe('Breeze');
  });

  test('is in every film, and turns when the ends change', () => {
    const conditions = { ...NORMAL_CONDITIONS, indoor: false, windX: 2, windY: 3 };
    const s = new Session(newSave({ ...setupFor(3), conditions }, 0));
    const seen = new Set<string>();
    while (!s.over) for (const { wind } of s.watch()) seen.add(`${wind.x},${wind.y}`);
    expect([...seen].sort()).toEqual(['-2,-3', '2,3']);
  });

  test('of a point from before the ends were counted per set blows the way it did', () => {
    const conditions = { ...NORMAL_CONDITIONS, indoor: false, windX: 2, windY: 3 };
    const m = new Match({ ...setupFor(3), conditions });
    // A set of nine games, and one more.
    for (const g of 'abababaaab') for (let i = 0; i < 4; i++) addPoint(m.score, g === 'a' ? 0 : 1);
    expect(m.score.sets.length).toBe(1);
    const wind = (rules: Rules): number => {
      m.startPoint({ ...m.plan(), rules });
      return m.ctx.physics.windX;
    };
    expect([wind(Rules.Ends), wind(Rules.Reach), wind(Rules.Ends)]).toEqual([2, -2, 2]);
  });
});
