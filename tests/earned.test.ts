/** Who earns the net (`Rules.Earned`): a volley from halfway up the court is hard to keep low, and a pair only walks up behind a ball that the others have to lift. */
import { beforeAll, describe, expect, test } from 'vitest';
import { hurrySays } from '../src/match/explain.ts';
import { Contact, Kind, type ContactKind } from '../src/sim/contact.ts';
import { contextOf, playBy, type PointContext } from '../src/sim/context.ts';
import { teamOf } from '../src/sim/court.ts';
import { NOW, Rules } from '../src/sim/craft.ts';
import { BACK, MID, NET, type Line } from '../src/sim/formation.ts';
import { bodyAt } from '../src/sim/movement.ts';
import { makePlayer, mindOf } from '../src/sim/players.ts';
import { decide } from '../src/sim/policy.ts';
import { EARNED, Rally, newChoice, type Choice } from '../src/sim/rally.ts';
import { hash } from '../src/sim/rng.ts';
import { SPINS, gauge, spreadFactor, strokeOf } from '../src/sim/shots.ts';

const context = (rating: number, seed = 1, rules: Rules = NOW): PointContext => {
  const p = (k: number) => makePlayer({ id: `n${seed}-${k}`, rating });
  const ctx = contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf);
  if (rules !== NOW) playBy(ctx, rules);
  return ctx;
};

describe('a volley from halfway up the court', () => {
  const ball = (ctx: PointContext, depth: number, z: number, speed = 11, kind: ContactKind = Kind.Volley, more: Partial<Contact> = {}): Contact => {
    const c = new Contact();
    Object.assign(c, { ok: true, kind, x: 1, y: depth, z, vy: speed, slack: 0.5, time: 0.8, ...more });
    return gauge(ctx.seats[2]!.player, c, ctx.rules);
  };
  const wide = (ctx: PointContext, c: Contact): number => spreadFactor(strokeOf(ctx.seats[2]!.skills, { shot: 'volley', risk: 'normal', power: 0, spin: SPINS.volley.usual }), c, 1, 0, -7);

  test.each([0, 3, 6])('is wider at level %s, and may come up over the net', (rating) => {
    const [now, then] = [context(rating), context(rating, 1, Rules.Pinned)];
    const [c, was] = [ball(now, 5.6, 0.7), ball(then, 5.6, 0.7)];
    expect(c.midway).toBeGreaterThan(0.9);
    expect(was.midway).toBe(0);
    expect(wide(now, c)).toBeGreaterThan(1.3 * wide(then, was));
    expect(c.rise).toBeGreaterThan(was.rise + 0.5);
  });

  test('is what it was close to the net, at the height of the shoulder, for a slow ball and off the glass', () => {
    // Since `Rules.Surer` any difficult ball goes up a bit for a level 0: see `calm.test.ts`.
    const [now, then] = [context(0, 1, Rules.Bolts), context(0, 1, Rules.Pinned)];
    for (const [depth, z, speed, kind, more] of [
      [2.5, 0.5, 14, Kind.Volley, {}],
      [EARNED.near, 0.5, 14, Kind.Volley, {}],
      [5.6, 1.6, 14, Kind.Volley, {}],
      [5.6, 0.7, 4, Kind.Volley, {}],
      [5.6, 0.7, 11, Kind.Glass, { walls: 1 }],
      [5.6, 0.7, 11, Kind.Ground, {}],
    ] as const) {
      const [c, was] = [ball(now, depth, z, speed, kind, more), ball(then, depth, z, speed, kind, more)];
      expect([c.midway, c.rise, c.trouble]).toEqual([0, was.rise, was.trouble]);
    }
  });

  test('counts right off the turf as well', () => {
    const now = context(0);
    expect(ball(now, 5.6, 0.3, 11, Kind.Ground, { halfVolley: 0.8 }).midway).toBeCloseTo(0.8, 5);
  });

  test('is one that the screen warns about', () => {
    const now = context(0);
    const said = (depth: number, shot: Choice['shot'] = 'volley'): string => {
      const r = new Rally(now).start(3, 0, true);
      r.contacts[Kind.Volley]!.copy(ball(now, depth, 0.7));
      return hurrySays(r, { ...newChoice(), contact: Kind.Volley, shot, tx: 1, ty: -7 });
    };
    expect(said(5.6)).toContain('hard to keep down');
    expect(said(3)).toBe('');
    expect(said(5.6, 'lob')).toBe('');
  });
});

/** How a pair that hits a drive, a chiquita or a volley from further than `near` goes on when both others are at the net. */
interface Walk {
  /** How high the ball is when somebody at the net volleys it. */
  z: number;
  line: Line;
  from: number;
}
const played = (rules: Rules, points: number): { walks: Walk[]; faced: number } => {
  const walks: Walk[] = [];
  const spot = { x: 0, y: 0, vx: 0, vy: 0 };
  const ch = newChoice();
  let faced = 0;
  for (let g = 0; g < points; g++) {
    const ctx = context(g % 4, g, rules);
    const r = new Rally(ctx).start(hash(g, 43), g % 4, g % 2 === 0);
    let met = false;
    while (!r.over) {
      decide(r, ch);
      const c = r.contacts[ch.contact]!;
      const [me, from] = [teamOf(r.hitter), Math.abs(c.y)];
      const deep = (team: number): number => Math.max(...[2 * team, 2 * team + 1].map((i) => (bodyAt(r.bodyOf(i, c.t), ctx.seats[i]!.legs, c.t, spot), Math.abs(spot.y))));
      if (r.shots > 2 && deep(0) < 5 && deep(1) < 5) met = true;
      const look = r.shots > 1 && from > EARNED.near && deep(1 - me) < 4.6 && ['volley', 'ground', 'chiquita', 'return'].includes(ch.shot);
      r.play(ch);
      const v = r.contacts[Kind.Volley]!;
      if (look && !r.over && v.ok) walks.push({ z: v.z, line: r.line, from });
    }
    if (met) faced++;
  }
  return { walks, faced: faced / points };
};

describe('walking up', () => {
  let now: ReturnType<typeof played>;
  let then: ReturnType<typeof played>;
  beforeAll(() => {
    // Since `Rules.Patient` there is more to it: see `patient.test.ts`.
    now = played(Rules.Prompt, 1500);
    then = played(Rules.Pinned, 1500);
  });
  const up = ({ walks }: ReturnType<typeof played>, low: number, high: number): number => {
    const of = walks.filter((w) => w.z >= low && w.z < high);
    expect(of.length).toBeGreaterThan(40);
    return of.filter((w) => w.line === NET).length / of.length;
  };

  test('happens behind a ball at the feet of the two at the net, and not behind one that they can hit down', () => {
    expect(up(now, 0, 0.5)).toBeGreaterThan(0.55);
    expect(up(now, 1.1, 3)).toBeLessThan(0.15);
    expect(up(then, 1.1, 3)).toBeGreaterThan(0.2);
  });

  test('stops halfway or not at all behind any other', () => {
    const waits = now.walks.filter((w) => w.z > 1 && w.line !== NET);
    expect(waits.some((w) => w.line === MID && w.from <= EARNED.half)).toBe(true);
    expect(waits.some((w) => w.line === BACK)).toBe(true);
  });

  test('so all four are at the net less often', () => {
    expect(now.faced).toBeLessThan(0.95 * then.faced);
  });
});
