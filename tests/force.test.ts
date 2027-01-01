/** What a hard ball is worth on both sides of the net (`Rules.Force`): smashes, volleys, slice, drives, and who stays at the net. */
import { describe, expect, test, vi } from 'vitest';
import { hurrySays } from '../src/match/explain.ts';
import { Session, newSave } from '../src/match/session.ts';
import { Contact, KINDS, Kind, findContacts } from '../src/sim/contact.ts';
import { contextOf, playBy, type PointContext } from '../src/sim/context.ts';
import { facing, teamOf } from '../src/sim/court.ts';
import { NOW, Rules } from '../src/sim/craft.ts';
import { DASH, NET } from '../src/sim/formation.ts';
import { Match } from '../src/sim/match.ts';
import { isOutside, type Body } from '../src/sim/movement.ts';
import { Flight, simulate, type Launch } from '../src/sim/physics.ts';
import { makePlayer, mindOf } from '../src/sim/players.ts';
import { decide } from '../src/sim/policy.ts';
import { previewShot } from '../src/sim/preview.ts';
import { IN_VIEW, Rally, awaited, newChoice, type Choice } from '../src/sim/rally.ts';
import { Rng } from '../src/sim/rng.ts';
import { SPINS, gauge, spreadFactor, strokeOf, type Swing } from '../src/sim/shots.ts';
import type { SimPlayer } from '../src/sim/types.ts';
import { setupFor, stepOn } from './helpers.ts';

/** Without traits, as everybody was by the older rules that these are compared with. */
const context = (rating: number, seed = 1, rules: Rules = NOW): PointContext => {
  const p = (k: number): SimPlayer => makePlayer({ id: `f${seed}-${k}`, rating, traits: null });
  const ctx = contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf);
  if (rules !== NOW) playBy(ctx, rules);
  return ctx;
};
const before = (rating: number): PointContext => context(rating, 1, Rules.Stretch);
const seats = 2;
/** Everything player 2, who stands still 2.5 metres behind the net, can do with this ball. `blocking` is how good they are at that. */
function taken(ctx: PointContext, ball: Partial<Launch>, blocking?: number, at: Partial<Body> = {}): Contact[] {
  const seat = ctx.seats[seats]!;
  const player = blocking === undefined ? seat.player : { ...seat.player, qualities: { ...seat.player.qualities, blocking } as SimPlayer['qualities'] };
  const f = simulate(new Flight(), ctx.physics, 0, { x: 0, y: -9, z: 0.9, vx: 0, vy: 15, vz: 0.6, wx: 0, wy: 0, wz: 0, ...ball }, new Rng(1));
  const b: Body = { x: -0.4, y: 2.5, vx: 0, vy: 0, delay: seat.legs.reaction, tx: -0.4, ty: 2.5, since: 0, ...at };
  const out = Array.from({ length: KINDS + 1 }, () => new Contact());
  findContacts(f, 1, b, seat.legs, false, 0, 0, out);
  for (const c of out) if (c.ok) gauge(player, c, ctx.rules);
  return out;
}
const wide = (ctx: PointContext, c: Contact, swing: Partial<Swing> = {}): number =>
  spreadFactor(strokeOf(ctx.seats[seats]!.skills, { shot: 'volley', risk: 'normal', power: 0, spin: SPINS.volley.usual, ...swing }), c, 1, 0, -7);
const volley = (ctx: PointContext, ball: Partial<Launch>, blocking?: number): Contact => {
  const c = taken(ctx, ball, blocking)[Kind.Volley]!;
  expect(c.ok).toBe(true);
  return c;
};

/** A smash with everything in it from 5 metres behind the net, straight at them. */
const SMASH = { y: -5, z: 2.9, vy: 29, vz: -5 };
/** The hardest drive there is from behind, and a volley at them from right at the net. */
const DRIVE = { y: -9, z: 0.9, vy: 24, vz: 2.4 };
const CLOSE = { y: -1.4, z: 1.2, vy: 17 };
const EASY = { y: -8, z: 0.8, vy: 10, vz: 5.2 };

describe('a hard ball at somebody at the net', () => {
  test.each([0, 2])('is hard to volley at level %s when it is a smash, and there a good blocker shows', (rating) => {
    const [now, then] = [context(rating), before(rating)];
    expect(volley(now, SMASH).speed).toBeGreaterThan(24);
    expect(wide(now, volley(now, SMASH))).toBeGreaterThan(1.3 * wide(then, volley(then, SMASH)));
    const by = (ctx: PointContext, blocking: number): number => wide(ctx, volley(ctx, SMASH, blocking));
    expect(by(now, -12)).toBeGreaterThan(1.3 * by(now, 12));
    expect(by(now, -12) - by(now, 12)).toBeGreaterThan(by(then, -12) - by(then, 12));
  });

  test.each([0, 3])('is one that a level %s volleys well when it comes from the back of the court', (rating) => {
    const [now, then] = [context(rating), before(rating)];
    const [c, was] = [volley(now, DRIVE), volley(then, DRIVE)];
    expect(c.speed).toBeGreaterThan(18);
    expect(c.speed).toBe(was.speed);
    expect(wide(now, c)).toBeLessThan(0.75 * wide(then, was));
    // It comes up less, and it is not that hard any more to send it another way. An easy ball is what it was.
    expect(volley(context(rating, 1, Rules.Bolts), DRIVE).rise).toBeLessThan(was.rise);
    // (Since `Rules.Surer` a level 0 gives it a little height instead of going wide, see `CALM`.)
    expect(c.rise).toBeLessThan(was.rise + 0.05);
    expect(c.stiff).toBeLessThan(was.stiff);
    // (Only that level 3 takes it above the net since `Rules.Early`, and a bit earlier costs a tenth.)
    const easy = wide(now, volley(now, EASY)) / wide(then, volley(then, EASY));
    expect(easy).toBeGreaterThan(0.99);
    expect(easy).toBeLessThan(rating === 0 ? 1.01 : 1.12);
  });

  test('is still a reflex from close by', () => {
    // Since `Rules.Surer` a level 0 controls a reflex on a ball that isn't all that fast a bit better: see `CALM`.
    const [now, last, then] = [context(0), context(0, 1, Rules.Bolts), before(0)];
    const [c, was] = [volley(now, CLOSE), volley(then, CLOSE)];
    expect(c.reflex).toBeGreaterThan(0.9);
    expect(wide(last, volley(last, CLOSE))).toBeGreaterThan(0.98 * wide(then, was));
    expect(wide(now, c)).toBeGreaterThan(0.6 * wide(then, was));
    expect(wide(now, c)).toBeGreaterThan(2.5 * wide(now, volley(now, DRIVE)));
  });

  test('leaves no time for slice', () => {
    const ctx = context(0);
    const more = (ball: Partial<Launch>, spin: number): number => {
      const c = volley(ctx, ball);
      return wide(ctx, c, { spin }) / wide(ctx, c);
    };
    expect(more(DRIVE, 1)).toBeGreaterThan(1.7);
    expect(more(DRIVE, 0.6)).toBeGreaterThan(1.25);
    expect(more(DRIVE, 0)).toBeLessThan(1);
    expect(more(EASY, 1)).toBeLessThan(1.25);
  });
});

test('from the back is a ball that whoever stands at the net sees coming, and a smash is not', () => {
  const [now, then] = [context(0), before(0)];
  const read = (ctx: PointContext, kind: number, from: number, at: number): number => awaited(ctx, Object.assign(new Contact(), { ok: true, kind, x: 0, y: -from }), { x: 1, y: at }, 1);
  for (const kind of [Kind.Ground, Kind.Glass, Kind.Volley]) {
    expect(read(now, kind, 9, 2.5)).toBe(IN_VIEW.read);
    expect(read(now, kind, 6.5, 2.5)).toBeGreaterThan(IN_VIEW.read);
    expect(read(now, kind, 6.5, 2.5)).toBeLessThan(1);
    // Not from close by, not for whoever is at the back as well, and not in points from before.
    expect(read(now, kind, 3, 2.5)).toBe(1);
    expect(read(now, kind, 9, 7.5)).toBe(1);
    expect(read(then, kind, 9, 2.5)).toBe(1);
  }
  expect(read(now, Kind.Overhead, 7, 2.5)).toBe(1);
});

describe('power', () => {
  /** The volleys that somebody at the net gets in rallies between equals. */
  const volleys = (rating: number, rules: Rules): { r: Rally; c: Contact }[] => {
    const all: { r: Rally; c: Contact }[] = [];
    for (let seed = 1; all.length < 60; seed++) {
      const r = new Rally(context(rating, seed, rules)).start(seed, seed % 4, seed % 2 === 0);
      while (!r.over) {
        const c = r.contacts[Kind.Volley]!;
        if (c.ok && c.reflex === 0 && c.lunge === 0 && c.z > 0.8 && c.speed < 12 && Math.abs(c.y) < 5) all.push({ r: new Rally(r.ctx).copyFrom(r), c });
        r.play(decide(r, newChoice()));
      }
    }
    return all;
  };
  const median = (list: number[]): number => list.sort((a, b) => a - b)[list.length >> 1]!;
  const kmh = (list: ReturnType<typeof volleys>, power: number): number =>
    median(list.map(({ r }) => 3.6 * previewShot(r, { contact: Kind.Volley, shot: 'volley', risk: 'normal', power, spin: SPINS.volley.usual, tx: 0, ty: facing(teamOf(r.hitter)) * 7.5, px: NaN, py: NaN }).speed));

  test('makes a volley a hard ball, and the usual one is what it was', () => {
    const [now, then] = [volleys(0, NOW), volleys(0, Rules.Stretch)];
    expect(kmh(now, 1)).toBeGreaterThan(74);
    expect(kmh(now, 1)).toBeGreaterThan(1.35 * kmh(now, 0));
    expect(kmh(now, 1)).toBeGreaterThan(1.2 * kmh(then, 1));
    expect(Math.abs(kmh(now, 0) - kmh(then, 0))).toBeLessThan(4);
    const steps = [-1, -0.5, 0, 0.5, 1].map((p) => kmh(now, p));
    expect(steps).toEqual([...steps].sort((a, b) => a - b));
  });

  test('costs a drive accuracy, and more from a low ball', () => {
    // The ball itself is easier for a level 0 since `Rules.Surer` (`CALM`), but what the swing costs is the same.
    const [now, then] = [context(0, 1, Rules.Bolts), before(0)];
    const drive = (ctx: PointContext, z: number, power: number): number => {
      const c = Object.assign(new Contact(), { ok: true, kind: Kind.Glass, walls: 1, x: 0, y: 7, z, vx: 0, vy: -4, vz: -2, comfort: 1, slack: 0.6, forehand: true, t: 1.8 });
      gauge(ctx.seats[seats]!.player, c, ctx.rules);
      return spreadFactor(strokeOf(ctx.seats[seats]!.skills, { shot: 'ground', risk: 'normal', power, spin: SPINS.ground.usual }), c, 1, 0, -7);
    };
    expect(drive(now, 0.9, 0)).toBe(drive(then, 0.9, 0));
    expect(drive(now, 0.3, 0)).toBe(drive(then, 0.3, 0));
    expect(drive(now, 0.9, 1)).toBeGreaterThan(1.3 * drive(then, 0.9, 1));
    expect(drive(now, 0.3, 1) / drive(then, 0.3, 1)).toBeGreaterThan(1.4 * (drive(now, 0.9, 1) / drive(then, 0.9, 1)));
  });
});

describe('a ball that comes high off the glass, back to the net', () => {
  /** Not for a smash that is coming on their own short lob: then one of them runs to the net. That is in `home.test.ts`. And not for a pair that goes up from the back, see `opened.test.ts`, or of which one runs out of the court, see `venture.test.ts`. */
  // Since `Rules.Gains` whoever stays behind while the other one runs in can be anywhere.
  const waits = (r: Rally): boolean => r.line === NET && r.later.some(Boolean) && !r.later.some((b) => b && (isOutside(b.tx) || Math.abs(b.ty) === DASH.runs.y));
  /** Rallies at every moment at which a pair at the net sees its own ball come back like that. `up` is what they have called. */
  const backs = (rating: number, up = false, rules: Rules = NOW, points = 1200): Rally[] => {
    const all: Rally[] = [];
    for (let seed = 1; seed <= points; seed++) {
      const r = new Rally(context(rating, seed, rules)).start(seed, seed % 4, seed % 2 === 0);
      if (up) for (const team of [0, 1] as const) r.call(team, 0, 'up');
      while (!r.over) {
        r.play(decide(r, newChoice()));
        if (!r.over && waits(r) && !r.guarded) all.push(new Rally(r.ctx).copyFrom(r));
      }
    }
    return all;
  };
  const good = backs(0, false, Rules.Gains, 2200);

  test('is one that the others can hit down: behind a lower one they stay since `Rules.Braves`', () => {
    /** How high the ball is that the others take. */
    const height = (r: Rally): number => r.contacts.filter((c) => c.ok).reduce((a, b) => (b.comfort > a.comfort ? b : a)).z;
    const low = (list: Rally[]): number => list.filter((r) => height(r) < 1).length;
    expect(low(good)).toBeGreaterThan(0.6 * good.length);
    const now = backs(3, false, NOW, 1800);
    expect(now.length).toBeGreaterThan(3);
    expect(low(now)).toBe(0);
    expect(backs(0, false, NOW, 1000).length).toBeLessThan(5);
  });

  test('sends the pair that hit it back from the net', () => {
    // Mostly a kick used to come up like that. Since `Rules.Home` it is gone before they get to it.
    expect(good.length).toBeGreaterThan(20);
    for (const r of good) {
      const ours = (1 - teamOf(r.hitter)) as 0 | 1;
      r.later.forEach((b, i) => {
        if (!b) return;
        expect(teamOf(i)).toBe(ours);
        expect(Math.abs(b.ty)).toBeGreaterThan(5);
        expect(Math.sign(b.ty)).toBe(-facing(ours));
        // Not before they can see it, and long enough before it is hit. The fastest flat smash is at the glass in a quarter of a second.
        expect(b.since).toBeGreaterThan(0.38);
        expect(Math.max(...r.contacts.flatMap((c) => (c.ok ? [c.t] : [])))).toBeGreaterThan(b.since);
      });
    }
    expect(backs(0, false, Rules.Stretch, 300)).toHaveLength(0);
  });

  test('is something that weaker players see less often, and that nobody does who wants to be at the net', () => {
    const share = (list: Rally[]): number => list.filter((r) => r.later.filter((b) => b).length === 2).length / list.length;
    expect(share(good)).toBeGreaterThan(0.7);
    expect(share(backs(4, false, Rules.Gains))).toBeLessThan(share(good) - 0.2);
    expect(backs(0, true, NOW, 500)).toHaveLength(0);
  });

  test('is one that I can still go up for, and the screen does not say that I wait at the net', () => {
    let seen = 0;
    for (const r of good.slice(0, 40)) {
      const ours = (1 - teamOf(r.hitter)) as 0 | 1;
      const since = Math.min(...r.later.flatMap((b) => (b ? [b.since] : [])));
      const went = r.call(ours, since + 0.05, 'up');
      if (!went.length) continue;
      seen++;
      for (const i of went) expect(Math.abs(r.bodyOf(i, since + 0.06).ty)).toBeLessThan(6.2);
    }
    expect(seen).toBeGreaterThan(20);
    let ran = 0;
    // By the rules of before `Rules.Braves`, because now it takes hundreds of points to find one.
    const { plan } = Match.prototype;
    const older = vi.spyOn(Match.prototype, 'plan').mockImplementation(function (this: Match) {
      return { ...plan.call(this), rules: Rules.Gains };
    });
    // It is a rare ball: one is enough when the others take too long to find.
    for (let seed = 1; ran < (seed < 12 ? 3 : 1); seed++) {
      const s = new Session(newSave(setupFor(seed, 0, true), 0));
      // Every point, and not only the key points: it is rare by now, and working out the others takes most of the time.
      for (; !s.over && ran < 3; s.finish()) {
        s.begin();
        while (stepOn(s)) {
          const then = s.rally!.later[s.me];
          if (!then || s.rally!.guarded || !waits(s.rally!)) continue;
          ran++;
          expect(s.guards(s.since + then.since + 0.1)).toBeNull();
        }
      }
    }
    older.mockRestore();
    expect(ran).toBeGreaterThan(0);
  });
});

test('says so when a hard ball is sliced too much', () => {
  let seen = 0;
  for (let seed = 1; seen < 10; seed++) {
    const r = new Rally(context(0, seed)).start(seed, seed % 4, seed % 2 === 0);
    while (!r.over) {
      const c = r.contacts[Kind.Volley]!;
      const ch: Choice = { ...decide(r, newChoice()), contact: Kind.Volley, shot: 'volley', power: 0, spin: 1 };
      if (c.ok && c.hasty > 0.6 && c.reflex < 0.3 && c.lunge === 0) {
        seen++;
        expect(hurrySays(r, ch)).toMatch(/slice costs accuracy/);
        expect(hurrySays(r, { ...ch, spin: 0.25 })).not.toMatch(/slice/);
      }
      r.play(decide(r, newChoice()));
    }
  }
});
