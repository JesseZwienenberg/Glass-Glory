/** How hard a ball that has lost its pace can go back, and how much less that is on the backhand (`Rules.Unaided`). */
import { describe, expect, test } from 'vitest';
import { SOFT_TEXT } from '../src/data/shots.ts';
import { softSays } from '../src/match/explain.ts';
import { Contact, Kind } from '../src/sim/contact.ts';
import { contextOf, playBy, type PointContext } from '../src/sim/context.ts';
import { NOW, Rules } from '../src/sim/craft.ts';
import { makePlayer, mindOf, plainPlayer } from '../src/sim/players.ts';
import { decide } from '../src/sim/policy.ts';
import { Rally, newChoice } from '../src/sim/rally.ts';
import { hash } from '../src/sim/rng.ts';
import { SPINS, gauge, paceOf, skillsOf, strokeOf } from '../src/sim/shots.ts';
import type { Shot, SimPlayer } from '../src/sim/types.ts';

/** The rules of the points from right before this. */
const BEFORE = Rules.Tape;
const LEVELS = [0, 2, 4, 6, 8];
/** Somebody with a usual gap between their two sides. */
const player = (level: number, backhandGap = 0.2): SimPlayer => ({ ...plainPlayer(`u${level}`, level), backhandGap });

/** Off the back glass, on its way to the net again: slow, and as high as `z`. */
const OFF_GLASS: Partial<Contact> = { kind: Kind.Glass, y: -7.6, vy: 4, vz: -2, walls: 1 };
/** Straight at them after the bounce, with all its pace. */
const AT_THEM: Partial<Contact> = { kind: Kind.Ground, y: -6.5, vy: -13, vz: -1, walls: 0 };

const ball = (p: SimPlayer, o: Partial<Contact>, rules: Rules = NOW): Contact =>
  gauge(p, Object.assign(new Contact(), { ok: true, t: 1, x: 2, z: 1.1, slack: 1, time: 2, comfort: 1, skims: true, forehand: true, ...o }), rules);
const kmh = (p: SimPlayer, shot: Shot, power: number, o: Partial<Contact>, rules: Rules = NOW): number =>
  3.6 * paceOf(strokeOf(skillsOf(p.attributes, undefined, null, false, rules), { shot, risk: 'normal', power, spin: SPINS[shot].usual }), ball(p, o, rules));

describe('a slow ball off the back glass, high on the backhand', () => {
  test('is no weapon for a level 0 any more, whatever the stroke is called', () => {
    const p = player(0);
    for (const z of [1.1, 1.3, 1.6]) {
      const at = { ...OFF_GLASS, z, forehand: false };
      expect(kmh(p, 'ground', 1, at, BEFORE)).toBeGreaterThan(80);
      expect(kmh(p, 'ground', 1, at)).toBeLessThan(68);
      expect(kmh(p, 'bajada', 1, at)).toBeLessThan(68);
      // A ball that comes back over the net, not a push.
      expect(kmh(p, 'ground', 0, at)).toBeGreaterThan(48);
    }
  });

  test.each(LEVELS)('gives clearly less than on the forehand at level %s', (level) => {
    const p = player(level);
    for (const z of [1.1, 1.5]) {
      const [fore, back] = [{ ...OFF_GLASS, z }, { ...OFF_GLASS, z, forehand: false }];
      expect(kmh(p, 'ground', 1, back)).toBeLessThan((level < 3 ? 0.88 : 0.96) * kmh(p, 'ground', 1, fore));
      // Whoever is good hits a bajada a lot harder than a drive, but only on the forehand.
      expect(kmh(p, 'bajada', 1, back)).toBeLessThan((level < 3 ? 0.76 : 0.96) * kmh(p, 'bajada', 1, fore));
      // And on the backhand the two are about the same.
      expect(kmh(p, 'bajada', 1, back)).toBeGreaterThan(0.97 * kmh(p, 'ground', 1, back));
    }
  });

  test.each(LEVELS)('still goes a bit faster with every bit of power at level %s', (level) => {
    for (const backhandGap of [0.05, 0.2, 0.4])
      for (const shot of ['ground', 'bajada', 'return'] as const) {
        const p = player(level, backhandGap);
        const at = [-0.5, 0, 0.25, 0.5, 0.75, 1].map((power) => kmh(p, shot, power, { ...OFF_GLASS, z: 1.4, forehand: false }));
        for (let i = 1; i < at.length; i++) expect(at[i]!, `${shot} ${backhandGap}`).toBeGreaterThan(at[i - 1]!);
      }
  });

  test('gives little from the hip either since `Rules.Wears`, and nobody swings at it for nothing', () => {
    const at = { ...OFF_GLASS, z: 0.7, forehand: false };
    for (const level of LEVELS) {
      const p = player(level);
      const [was, now] = [kmh(p, 'ground', 1, at, Rules.Skips), kmh(p, 'ground', 1, at)];
      expect(now, `${level}`).toBeLessThan(was);
      // More power is still a bit more pace, and the usual swing did not change.
      expect(now, `${level}`).toBeGreaterThan(kmh(p, 'ground', 0, at));
      expect(kmh(p, 'ground', 0, at), `${level}`).toBe(kmh(p, 'ground', 0, at, Rules.Skips));
    }
    expect(kmh(player(0), 'ground', 1, at)).toBeLessThan(76);
  });

  test('is harder for whoever has a weaker backhand', () => {
    const at = { ...OFF_GLASS, z: 1.3, forehand: false };
    expect(kmh(player(0, 0.4), 'bajada', 1, at)).toBeLessThan(kmh(player(0, 0.2), 'bajada', 1, at) - 3);
    expect(kmh(player(0, 0.05), 'bajada', 1, at)).toBeGreaterThan(kmh(player(0, 0.2), 'bajada', 1, at) + 2);
  });
});

describe('what the ball brings', () => {
  test('helps a backhand: a ball that comes fast can go back harder than one that hardly moves', () => {
    const p = player(0);
    expect(kmh(p, 'ground', 1, { ...AT_THEM, z: 0.7, forehand: false })).toBeGreaterThan(kmh(p, 'ground', 1, { ...OFF_GLASS, z: 0.7, forehand: false }) + 5);
    // Off the back glass it goes the same way as the stroke, so there its speed is no help.
    expect(ball(p, { ...OFF_GLASS, vy: 13, forehand: false }).dead).toBe(1);
  });

  test('hardly matters for a forehand, and a bajada from above the shoulder stays what it was', () => {
    const p = player(0);
    expect(kmh(p, 'bajada', 0, { ...OFF_GLASS, z: 2.1 })).toBeCloseTo(kmh(p, 'bajada', 0, { ...OFF_GLASS, z: 2.1 }, BEFORE), 5);
    expect(kmh(p, 'bajada', 1, { ...OFF_GLASS, z: 2.1 })).toBeGreaterThan(0.95 * kmh(p, 'bajada', 1, { ...OFF_GLASS, z: 2.1 }, BEFORE));
    expect(kmh(p, 'bajada', 1, { ...OFF_GLASS, z: 1.3 })).toBeLessThan(0.9 * kmh(p, 'bajada', 1, { ...OFF_GLASS, z: 2.1 }));
    expect(kmh(p, 'ground', 1, { ...OFF_GLASS, z: 0.7 })).toBeGreaterThan(0.95 * kmh(p, 'ground', 1, { ...OFF_GLASS, z: 0.7 }, BEFORE));
  });

  test('leaves the soft shots, the volleys and the overheads alone', () => {
    const p = player(0);
    for (const forehand of [true, false]) {
      expect(kmh(p, 'chiquita', 1, { ...OFF_GLASS, forehand })).toBe(kmh(p, 'chiquita', 1, { ...OFF_GLASS, forehand }, BEFORE));
      expect(kmh(p, 'volley', 1, { kind: Kind.Volley, y: -2, vy: -7, z: 1.3, forehand })).toBe(kmh(p, 'volley', 1, { kind: Kind.Volley, y: -2, vy: -7, z: 1.3, forehand }, BEFORE));
    }
    // A smash without topspin is a lot faster since `Rules.Bullet`, and that is another matter.
    const overhead = { kind: Kind.Overhead, y: -3, vy: -5, vz: -6, z: 2.5 };
    for (const shot of ['smash', 'kick', 'bandeja'] as const) expect(kmh(p, shot, 1, overhead, Rules.Unaided)).toBe(kmh(p, shot, 1, overhead, BEFORE));
  });
});

test('in a rally nobody hits a slow ball hard on the backhand', () => {
  const context = (rules: Rules, seed: number): PointContext => {
    const p = (k: number) => makePlayer({ id: `v${seed}-${k}`, rating: 0, traits: null });
    const ctx = contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf);
    if (rules !== NOW) playBy(ctx, rules);
    return ctx;
  };
  /** The hardest tenth of what they hit off the glass on this side, in km/h, and how many there were. */
  const hardest = (rules: Rules, forehand: boolean): [number, number] => {
    const all: number[] = [];
    const ch = newChoice();
    for (let seed = 1; seed <= 16; seed++) {
      const ctx = context(rules, seed);
      for (let n = 0; n < 60; n++) {
        const r = new Rally(ctx).start(hash(seed, n), n % 4, true);
        while (r.winner === -1) {
          decide(r, ch);
          const c = r.contacts[ch.contact]!;
          if (c.walls > 0 && c.forehand === forehand && c.z > 0.6 && (ch.shot === 'ground' || ch.shot === 'bajada')) all.push(3.6 * paceOf(strokeOf(ctx.seats[r.hitter]!.skills, ch), c));
          r.play(ch);
        }
      }
    }
    all.sort((a, b) => a - b);
    return [all[Math.floor(0.9 * all.length)]!, all.length];
  };
  const [[now, n], [then, m], [fore]] = [hardest(NOW, false), hardest(BEFORE, false), hardest(NOW, true)];
  expect(Math.min(n, m)).toBeGreaterThan(20);
  // It is 79 over many matches, and it was 91.
  expect(now).toBeLessThan(82);
  expect(then).toBeGreaterThan(82);
  expect(fore).toBeGreaterThan(now + 8);
});

describe('the line under the power bar', () => {
  const p = player(0);
  const says = (shot: Shot, power: number, o: Partial<Contact>): string => softSays({ ...newChoice(), contact: Kind.Glass, shot, risk: 'normal', power, ty: 7.5 }, ball(p, { ...OFF_GLASS, ...o }), 20);

  test('says why more power adds so little there, and only there', () => {
    for (const shot of ['ground', 'bajada'] as const) expect(says(shot, 1, { z: 1.4, forehand: false }), shot).toBe(SOFT_TEXT.weak);
    expect(says('ground', 0, { z: 1.4, forehand: false })).toBe('');
    expect(says('ground', 1, { z: 1.4 })).toBe('');
    // Since `Rules.Wears` at the height of the hip as well.
    expect(says('ground', 1, { z: 0.6, forehand: false })).toBe(SOFT_TEXT.weak);
    expect(says('ground', 1, { ...AT_THEM, z: 1.4, forehand: false })).toBe('');
    expect(says('lob', 1, { z: 1.4, forehand: false })).toBe('');
  });
});
