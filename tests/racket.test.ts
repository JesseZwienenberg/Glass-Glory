import { describe, expect, test } from 'vitest';
import { Contact, Kind } from '../src/sim/contact.ts';
import { autoMatch } from '../src/sim/match.ts';
import { makePlayer } from '../src/sim/players.ts';
import { SHOT_SPECS, gauge, skillsOf } from '../src/sim/shots.ts';
import type { Racket } from '../src/sim/types.ts';
import { setupFor } from './helpers.ts';

const me = makePlayer({ id: 'racket', rating: 5, side: 'left' });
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

  test('with power is felt in a smash, less in a volley, and not in a drop shot', () => {
    const gain = (shot: 'smash' | 'volley' | 'drop') => paceOf(racket({ power: 0.2 }))[SHOT_SPECS[shot].id]! / paceOf()[SHOT_SPECS[shot].id]!;
    expect(gain('smash')).toBeCloseTo(1.2);
    expect(gain('volley')).toBeCloseTo(1.1);
    expect(gain('drop')).toBe(1);
    expect(skillsOf(me.attributes, racket({ power: 0.2 })).spread).toEqual(skillsOf(me.attributes).spread);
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
