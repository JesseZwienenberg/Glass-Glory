import { describe, expect, test } from 'vitest';
import { Contact, Kind } from '../src/sim/contact.ts';
import { Match, autoMatch } from '../src/sim/match.ts';
import { NORMAL_CONDITIONS } from '../src/sim/physics.ts';
import { makePlayer } from '../src/sim/players.ts';
import { NONE } from '../src/sim/qualities.ts';
import { racketOn } from '../src/sim/racket.ts';
import { SHOT_SPECS, gauge, skillsOf } from '../src/sim/shots.ts';
import type { Racket, SimPlayer } from '../src/sim/types.ts';
import { setupFor } from './helpers.ts';

/** Nothing they are better or worse at, so that an easy ball costs them exactly nothing. */
const me: SimPlayer = { ...makePlayer({ id: 'racket', rating: 5, side: 'left' }), qualities: NONE, backhandGap: 0 };
const racket = (o: Partial<Racket>): Racket => ({ id: 'test', power: 0, control: 0, sweet: 0, ...o });
const paceOf = (r?: Racket) => skillsOf(me.attributes, r).pace;

/** How hard this ball is for somebody. */
const troubleOf = (r: Racket | undefined, o: Partial<Contact>): number =>
  gauge(r ? { ...me, racket: r } : me, Object.assign(new Contact(), { ok: true, kind: Kind.Ground, y: -6, z: 0.9, vy: -8, slack: 5, ...o })).trouble;

describe('a racket', () => {
  test('that is nothing special plays exactly like none at all', () => {
    const setup = setupFor(4);
    const [ours, theirs] = setup.pairs;
    const same = { ...setup, pairs: [{ ...ours, players: [{ ...ours.players[0], racket: racket({}) }, ours.players[1]] }, theirs] } as typeof setup;
    expect(autoMatch(same).score).toEqual(autoMatch(setup).score);
  });

  test('with power is felt most in a volley, also in a smash, and not in a drop shot', () => {
    const gain = (shot: 'smash' | 'volley' | 'drop') => paceOf(racket({ power: 0.2 }))[SHOT_SPECS[shot].id]! / paceOf()[SHOT_SPECS[shot].id]!;
    expect(gain('volley')).toBeCloseTo(1.2);
    expect(gain('smash')).toBeCloseTo(1.15);
    expect(gain('drop')).toBe(1);
    expect(skillsOf(me.attributes, racket({ power: 0.2 })).spread).toEqual(skillsOf(me.attributes).spread);
  });

  test('loses its grip on a wet evening, and its sweet spot is worth most in wind and cold', () => {
    const r = racket({ power: 0.2, control: 0.1, sweet: 0.1 });
    const wet = racketOn(r, { ...NORMAL_CONDITIONS, indoor: false, damp: 0.8 });
    expect(wet.power).toBe(r.power);
    expect(wet.control).toBeLessThan(0.03);
    expect(racketOn(r, NORMAL_CONDITIONS).control).toBeGreaterThan(r.control);
    const rough = racketOn(r, { ...NORMAL_CONDITIONS, indoor: false, windX: 3, windY: -3, temperature: 4 });
    expect(rough.sweet).toBeGreaterThan(1.5 * r.sweet);
    // The match really counts with it.
    const setup = setupFor(4);
    const [ours, theirs] = setup.pairs;
    const m = new Match({ ...setup, conditions: { ...NORMAL_CONDITIONS, damp: 0.8 }, pairs: [{ ...ours, players: [{ ...ours.players[0], racket: r }, ours.players[1]] }, theirs] });
    expect(m.ctx.seats[0]!.player.racket).toEqual(wet);
  });

  test('with control makes every shot land closer, and less control makes it spray', () => {
    const plain = skillsOf(me.attributes);
    const fine = skillsOf(me.attributes, racket({ control: 0.1 }));
    const wild = skillsOf(me.attributes, racket({ control: -0.1 }));
    for (const { id } of Object.values(SHOT_SPECS)) {
      expect(fine.spread[id]!).toBeCloseTo(0.9 * plain.spread[id]!);
      expect(wild.spread[id]!).toBeCloseTo(1.1 * plain.spread[id]!);
    }
    expect(fine.pace).toEqual(plain.pace);
  });

  test('with a big sweet spot forgives a late ball, and leaves an easy one alone', () => {
    const big = racket({ sweet: 0.3 });
    const late = { slack: 0.02, z: 0.2 };
    expect(troubleOf(undefined, late)).toBeGreaterThan(1.5);
    expect(troubleOf(big, late) - 1).toBeCloseTo(0.7 * (troubleOf(undefined, late) - 1));
    expect(troubleOf(undefined, {})).toBeCloseTo(1);
    expect(troubleOf(big, {})).toBeCloseTo(1);
  });
});
