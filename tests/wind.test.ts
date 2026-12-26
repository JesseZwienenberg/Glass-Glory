import { describe, expect, test } from 'vitest';
import { Session, newSave } from '../src/match/session.ts';
import { windOf } from '../src/match/wind.ts';
import { NORMAL_CONDITIONS } from '../src/sim/physics.ts';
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
});
