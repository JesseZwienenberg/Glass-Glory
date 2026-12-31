/** When somebody takes a ball out of the air, and how hard they can hit it then (`Rules.Early`). */
import { describe, expect, test } from 'vitest';
import { SOFT_TEXT } from '../src/data/shots.ts';
import { softSays } from '../src/match/explain.ts';
import { powerAt, powerBar } from '../src/match/options.ts';
import { ABOVE_NET, Contact, KINDS, Kind, findContacts } from '../src/sim/contact.ts';
import { contextOf, playBy, type PointContext } from '../src/sim/context.ts';
import { NOW, Rules } from '../src/sim/craft.ts';
import type { Body } from '../src/sim/movement.ts';
import { Flight, simulate, type Launch } from '../src/sim/physics.ts';
import { makePlayer, mindOf } from '../src/sim/players.ts';
import { decide } from '../src/sim/policy.ts';
import { previewShot } from '../src/sim/preview.ts';
import { Rally, newChoice } from '../src/sim/rally.ts';
import { Rng, hash } from '../src/sim/rng.ts';
import { STRAIN, gauge, newStroke, paceOf, strokeOf } from '../src/sim/shots.ts';
import type { Shot } from '../src/sim/types.ts';

/** Without traits, as everybody was by the older rules that these are compared with. */
const context = (rating: number, rules: Rules = NOW, seed = 1): PointContext => {
  const p = (k: number) => makePlayer({ id: `y${seed}-${k}`, rating, traits: null });
  const ctx = contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf);
  if (rules !== NOW) playBy(ctx, rules);
  return ctx;
};
/** How player 0 takes a ball out of the air that comes from the other side of the net. */
function taken(ctx: PointContext, ball: Partial<Launch>, at: Partial<Body>): Contact {
  const seat = ctx.seats[0]!;
  const f = simulate(new Flight(), ctx.physics, 1, { x: 0, y: 2.4, z: 0.6, vx: 0, vy: -2.8, vz: 5.6, wx: 0, wy: 0, wz: 0, ...ball }, new Rng(1));
  const out = Array.from({ length: KINDS + 1 }, () => new Contact());
  findContacts(f, 0, { x: 0, y: -2.6, vx: 0, vy: 0, delay: seat.legs.reaction, tx: 0, ty: -2.6, since: 0, ...at }, seat.legs, false, 0, 0, out);
  return gauge(seat.player, out[Kind.Volley]!, ctx.rules);
}
/** Metres per second of a volley with this power, deep when nothing else is said. */
const fast = (ctx: PointContext, c: Contact, power: number, ty = 8): number => {
  const r = new Rally(ctx).start(3, 0, true);
  r.contacts[Kind.Volley]!.copy(c);
  return previewShot(r, { ...newChoice(), contact: Kind.Volley, shot: 'volley', risk: 'normal', power, spin: 0, tx: 0, ty }).speed;
};

describe('a soft ball that floats over the net', () => {
  // As in Jesse's film: hit from low at the other side of the net, and falling down right behind it on ours.
  test.each([0, 3, 6])('is taken above the net at level %s, and can be hit hard then', (rating) => {
    const [now, then] = [context(rating), context(rating, Rules.Viper)];
    const [c, was] = [taken(now, {}, {}), taken(then, {}, {})];
    expect(was.z).toBeLessThan(0.97);
    expect(c.z).toBeGreaterThan(was.z + 0.1);
    expect(c.t).toBeLessThan(was.t);
    expect(fast(now, c, 1)).toBeGreaterThan(1.2 * fast(then, was, 1));
  });

  test('is not left to drop to the floor when it never gets above the net on this side', () => {
    const short = { y: 3, vy: -3.4, vz: 5.4 };
    const [c, was] = [taken(context(0), short, {}), taken(context(0, Rules.Viper), short, {})];
    expect(was.z).toBeLessThan(0.95);
    expect(c.z).toBeGreaterThanOrEqual(was.z);
  });

  test('is another matter than a hard and low one, which nobody hurries for and nobody lets drop', () => {
    const drive = { y: 9, z: 0.9, vy: -24, vz: 2.4 };
    const [c, was] = [taken(context(0), drive, { x: 0.4, y: -2.5 }), taken(context(0, Rules.Viper), drive, { x: 0.4, y: -2.5 })];
    expect(was.z).toBeLessThan(0.9);
    expect([c.t, c.reflex]).toEqual([was.t, 0]);
  });

  test('is nothing special any more halfway up the court', () => {
    const long = { y: 7, vy: -16, vz: 3.6, z: 1 };
    const [c, was] = [taken(context(0), long, { y: -6 }), taken(context(0, Rules.Viper), long, { y: -6 })];
    expect(Math.abs(was.y)).toBeGreaterThan(ABOVE_NET.far);
    expect(was.z).toBeLessThan(0.7);
    expect([c.t, c.z]).toEqual([was.t, was.z]);
  });

  test('is mostly taken above the net in a rally', () => {
    const low = (rules: Rules): number => {
      let [n, under] = [0, 0];
      for (let g = 0; g < 160; g++) {
        const ctx = context(0, rules, g + 1);
        // By the rule of thumb of before `Rules.Sharp`: with an eye of their own hardly any of their soft balls floats any more.
        for (const s of ctx.seats) s.mind = { ...s.mind, sharp: 0 };
        for (let p = 0; p < 6; p++) {
          const r = new Rally(ctx).start(hash(g, p, 5), p % 4, p % 2 === 0);
          const ch = newChoice();
          while (!r.over) {
            decide(r, ch);
            const c = r.contacts[Kind.Volley]!;
            if (r.shots > 0 && c.ok && c.lunge === 0 && c.speed < 8.5 && Math.abs(c.y) < 3 && c.time > 0.6) {
              n++;
              if (c.z < 0.95) under++;
            }
            r.play(ch);
          }
        }
      }
      expect(n).toBeGreaterThan(50);
      return under / n;
    };
    const [now, then] = [low(NOW), low(Rules.Viper)];
    expect(then).toBeGreaterThan(0.5);
    expect(now).toBeLessThan(then - 0.1);
  });
});

describe('a stretched arm', () => {
  const ctx = context(0);
  const pace = (strained: number, power: number): number => {
    const c = Object.assign(new Contact(), { ok: true, kind: Kind.Volley, y: -2.5, z: 1.3, slack: 0.2, time: 0.8, strained });
    return paceOf(strokeOf(ctx.seats[0]!.skills, { shot: 'volley', risk: 'normal', power, spin: 0 }, newStroke()), c);
  };

  test('takes the pace out of a full swing, and not out of a block', () => {
    // What full power has more than the usual one is nearly gone.
    expect(pace(1, 1)).toBeCloseTo(pace(0, 1) - STRAIN.pace * (pace(0, 1) - pace(0, 0)), 0);
    expect(pace(1, 1)).toBeLessThan(0.75 * pace(0, 1));
    expect(pace(0.5, 1)).toBeCloseTo((pace(0, 1) + pace(1, 1)) / 2, 5);
    expect(pace(1, 0)).toBe(pace(0, 0));
    expect(pace(1, -0.5)).toBe(pace(0, -0.5));
  });

  test.each([0, 4, 8])('never makes more power slower at level %s', (rating) => {
    const { skills } = context(rating).seats[0]!;
    for (const strained of [0.5, 1]) {
      const c = Object.assign(new Contact(), { ok: true, kind: Kind.Volley, y: -4.5, z: 1.3, slack: 0.1, time: 0.8, strained });
      const at = [0, 0.25, 0.5, 0.75, 1].map((power) => paceOf(strokeOf(skills, { shot: 'volley', risk: 'normal', power, spin: 0 }, newStroke()), c));
      for (let i = 1; i < at.length; i++) expect(at[i]!).toBeGreaterThan(at[i - 1]!);
    }
  });

  test('is what somebody has who only just gets there', () => {
    const wide = { y: 5, vx: 4, vy: -9, vz: 3.5, z: 1.1 };
    expect(taken(ctx, wide, { x: 2.5 }).strained).toBe(0);
    expect(taken(ctx, wide, { x: 0.5 }).strained).toBeGreaterThan(0.3);
    expect(taken(context(0, Rules.Viper), wide, { x: 0.5 }).strained).toBe(0);
  });
});

describe('the bar for the power of a volley', () => {
  test('has the same places for a power and back', () => {
    for (let v = -1; v <= 1.0001; v += 0.05) {
      expect(powerAt('volley', powerBar('volley', v))).toBeCloseTo(Math.min(1, v), 9);
      expect(powerBar('volley', powerAt('volley', v))).toBeCloseTo(Math.min(1, v), 9);
      expect(powerBar('ground', v)).toBe(v);
    }
    expect([powerAt('volley', -1), powerAt('volley', 1)]).toEqual([-1, 1]);
  });

  test('makes a ball at the height of the chest faster by about as much at every step', () => {
    const ctx = context(0);
    const c = gauge(ctx.seats[0]!.player, Object.assign(new Contact(), { ok: true, kind: Kind.Volley, x: 0, y: -2.5, z: 1.3, vy: -9, slack: 0.6, time: 0.9 }), ctx.rules);
    const speeds = (of: (bar: number) => number): number[] => [-1, -0.5, 0, 0.5, 1].map((bar) => fast(ctx, c, of(bar)));
    /** The biggest step from one of these places to the next, as many times the smallest. */
    const uneven = (v: number[]): number => {
      const steps = v.slice(1).map((s, i) => s - v[i]!);
      return Math.max(...steps) / Math.min(...steps);
    };
    const at = speeds((bar) => powerAt('volley', bar));
    expect(uneven(at)).toBeLessThan(2);
    expect(uneven(speeds((bar) => bar))).toBeGreaterThan(3);
    // Three quarters of the bar is most of the way there.
    expect(at[3]! / at[4]!).toBeGreaterThan(0.8);
  });
});

describe('the line under the power bar', () => {
  const ctx = context(0);
  const says = (o: Partial<Contact>, power = 1, ty = 8, shot: Shot = 'volley'): string => {
    const c = gauge(ctx.seats[0]!.player, Object.assign(new Contact(), { ok: true, kind: Kind.Volley, x: 0, y: -1.5, z: 1.3, vy: -9, slack: 0.6, time: 0.9 }, o), ctx.rules);
    return softSays({ ...newChoice(), contact: Kind.Volley, shot, risk: 'normal', power, ty }, c, fast(ctx, c, power, ty));
  };

  test('says why a volley from below the net stays soft', () => {
    expect([says({ z: 0.6 }), says({ z: 0.6 }, 0.5)]).toEqual([SOFT_TEXT.low, SOFT_TEXT.low]);
    expect([says({ z: 0.6 }, 0), says({})]).toEqual(['', '']);
  });

  test('says so when it is the target that is too short, and then deeper is faster', () => {
    expect(says({ z: 0.8 }, 1, 4.6)).toBe(SOFT_TEXT.short);
    for (const rating of [0, 4, 8])
      for (const z of [0.4, 0.6, 0.8]) {
        const on = context(rating);
        const c = gauge(on.seats[0]!.player, Object.assign(new Contact(), { ok: true, kind: Kind.Volley, x: 0, y: -1.5, z, vy: -9, slack: 0.6, time: 0.9 }), on.rules);
        expect(fast(on, c, 1, 8)).toBeGreaterThan(1.15 * fast(on, c, 1, 4.6));
      }
  });

  test('says the same as the line above the bars when there is no time, or it takes a last long step', () => {
    expect(says({ reflex: 0.8 })).toBe(SOFT_TEXT.hurry);
    expect(says({ lunge: 0.6 })).toBe(SOFT_TEXT.reach);
    // Those two come first: from below the net it is not the net that they feel.
    expect([says({ reflex: 0.8, z: 0.6 }), says({ lunge: 0.6, z: 0.6 }, 1, 4)]).toEqual([SOFT_TEXT.hurry, SOFT_TEXT.reach]);
    // A long arm that gets there without that last step still has some swing left.
    expect(says({ strained: 1, slack: 0 })).toBe('');
    expect([says({ reflex: 0.8 }, 0), says({ lunge: 0.6 }, 0)]).toEqual(['', '']);
  });

  test('leaves the power of a lob alone, because that is how high it goes', () => {
    expect(says({ reflex: 0.8 }, 1, 8, 'lob')).toBe('');
  });
});
