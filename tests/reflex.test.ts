/** What somebody can do with a ball depends on how long ago it was hit (`Rules.Reflex`). */
import { describe, expect, test } from 'vitest';
import { hurrySays } from '../src/match/explain.ts';
import { feelOf, noTime, plainTarget } from '../src/match/options.ts';
import { Contact, DROPS, KINDS, Kind, PREPARED, findContacts, reflexOf, scantOf } from '../src/sim/contact.ts';
import { contextOf, playBy, type PointContext } from '../src/sim/context.ts';
import { NOW, Rules } from '../src/sim/craft.ts';
import type { Body } from '../src/sim/movement.ts';
import { Flight, simulate, type Launch } from '../src/sim/physics.ts';
import { makePlayer, mindOf } from '../src/sim/players.ts';
import { decide } from '../src/sim/policy.ts';
import { Rally, newChoice } from '../src/sim/rally.ts';
import { Rng } from '../src/sim/rng.ts';
import { gauge, legalShots, mostRoll, paceOf, spreadFactor, straightBack, strokeOf, turnOf, turned } from '../src/sim/shots.ts';
import type { SimPlayer } from '../src/sim/types.ts';
import { swingOf } from '../src/view/motion.ts';

const context = (rating: number, seed = 1, rules: Rules = NOW): PointContext => {
  const p = (k: number): SimPlayer => makePlayer({ id: `r${seed}-${k}`, rating });
  const ctx = contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf);
  if (rules !== NOW) playBy(ctx, rules);
  return ctx;
};
/** Everything player 2, who stands still in front of their own net, can do with this ball. */
function taken(ctx: PointContext, ball: Partial<Launch>, at: Partial<Body> = {}): Contact[] {
  const seat = ctx.seats[2]!;
  const f = simulate(new Flight(), ctx.physics, 0, { x: 0, y: -2, z: 1.2, vx: 0, vy: 15, vz: 0.6, wx: 0, wy: 0, wz: 0, ...ball }, new Rng(1));
  const b: Body = { x: 0, y: 2, vx: 0, vy: 0, delay: seat.legs.reaction, tx: 0, ty: 2, since: 0, ...at };
  const out = Array.from({ length: KINDS + 1 }, () => new Contact());
  findContacts(f, 1, b, seat.legs, false, 0, 0, out);
  for (const c of out) if (c.ok) gauge(seat.player, c, ctx.rules);
  return out;
}
/** How wide the usual volley of player 2 goes, with this one aimed at (x, y). */
const wide = (ctx: PointContext, c: Contact, x: number, y: number): number =>
  spreadFactor(strokeOf(ctx.seats[2]!.skills, { shot: 'volley', risk: 'normal', power: 0, spin: 0 }), c, 1, x, y);
/** From a metre or two behind the net at somebody who stands there too, and the same ball from the back of the court. */
const CLOSE = { y: -1.4, vy: 17 };
const FAR = { y: -9, vy: 15.5, vz: 3.1 };

describe('a ball from close by', () => {
  test.each([0, 3, 6])('is a reflex at level %s, and the same one from the back of the court is not', (rating) => {
    const ctx = context(rating);
    const [close, far] = [taken(ctx, CLOSE)[Kind.Volley]!, taken(ctx, FAR)[Kind.Volley]!];
    expect(close.ok && far.ok).toBe(true);
    expect(close.reflex).toBeGreaterThan(0.9);
    expect(far.reflex).toBeLessThan(0.3);
    // It goes anywhere, wherever they aim it, and it can come up.
    expect(wide(ctx, close, 0, -7)).toBeGreaterThan(2.5 * wide(ctx, far, 0, -7));
    expect(close.rise).toBeGreaterThan(0.25);
  });

  test('was an ordinary volley before that, and still is in points from then', () => {
    const ctx = context(0, 1, Rules.Between);
    const c = taken(ctx, CLOSE)[Kind.Volley]!;
    expect([c.ok, c.reflex, c.stiff, c.loose, c.time]).toEqual([true, 0, 0, 0, Infinity]);
    expect(wide(ctx, c, 3, -7)).toBe(wide(ctx, c, 0, -7));
  });

  test('leaves no time for a swing: more power hardly makes it faster', () => {
    const ctx = context(0);
    const pace = (c: Contact, power: number): number => paceOf(strokeOf(ctx.seats[2]!.skills, { shot: 'volley', risk: 'normal', power, spin: 0 }), c);
    const [close, far] = [taken(ctx, CLOSE)[Kind.Volley]!, taken(ctx, FAR)[Kind.Volley]!];
    expect(pace(close, 1)).toBeLessThan(13);
    expect(pace(far, 1)).toBeGreaterThan(pace(close, 1) + 3);
  });

  test('is gone before the racket gets there when it goes past them, and one that they leave alone comes off the glass', () => {
    const list = taken(context(0), { ...CLOSE, vx: 5, vy: 19 });
    expect(list[Kind.Volley]!.ok).toBe(false);
    // Off the glass they have all the time they need.
    const glass = taken(context(0), CLOSE)[Kind.Glass]!;
    expect([glass.ok, glass.reflex, glass.stiff]).toEqual([true, 0, 0]);
  });

  test('is less and less of a reflex the more time there is, and blockers do more with it', () => {
    const times = [0, 0.1, 0.2, 0.3, 0.4].map((t) => reflexOf(t, true));
    expect(times).toEqual([...times].sort((a, b) => b - a));
    expect([times[0], times.at(-1)]).toEqual([1, 0]);
    const ctx = context(0);
    const c = taken(ctx, CLOSE)[Kind.Volley]!;
    const loose = (blocking: number): number => gauge({ ...ctx.seats[2]!.player, qualities: { blocking } as unknown as SimPlayer['qualities'] }, c).loose;
    expect(loose(15)).toBeLessThan(0.8 * loose(-15));
  });
});

describe('another way than it came from', () => {
  test('costs more the harder the ball, the less time and the further it is, and nothing extra for an easy ball', () => {
    const ctx = context(0);
    const at = (c: Contact, degrees: number): number => turned(c, c.x + 6 * Math.sin((degrees * Math.PI) / 180), c.y - 6 * Math.cos((degrees * Math.PI) / 180));
    const [close, far] = [taken(ctx, CLOSE)[Kind.Volley]!, taken(ctx, FAR)[Kind.Volley]!];
    const easy = taken(ctx, { ...FAR, vy: 9, vz: 5 })[Kind.Volley]!;
    expect(easy.stiff).toBe(0);
    expect(at(easy, 60)).toBe(1);
    for (const c of [close, far]) {
      expect(at(c, 0)).toBeLessThan(1);
      expect(at(c, 30)).toBeGreaterThan(at(c, 0));
      expect(at(c, 60)).toBeGreaterThan(at(c, 30) * 1.1);
    }
    expect(at(close, 60) / at(close, 0)).toBeGreaterThan(2);
    expect(at(close, 60) / at(close, 0)).toBeGreaterThan(at(far, 60) / at(far, 0));
  });

  test('is not what the screen puts ready: the way back is, away from the side line', () => {
    const ctx = context(2, 3);
    let seen = 0;
    let aslant = 0;
    for (let seed = 1; seen < 40; seed++) {
      const r = new Rally(ctx).start(seed, seed % 4, seed % 2 === 0);
      while (!r.over) {
        const c = r.contacts[Kind.Volley]!;
        // One that clips the tape is not only too fast: that has words of its own.
        if (c.ok && c.stiff > 0.3 && c.fooled === 0 && c.shaken === 0) {
          seen++;
          const [x, y] = plainTarget(r, Kind.Volley, 'volley');
          // To the side that it came from, but not close to the side line: the circle is too big for that.
          const back = straightBack(c, Math.abs(y));
          if (Math.abs(x) > 1) aslant++;
          else expect(x).toBeCloseTo(Math.sign(back) * Math.min(1, Math.abs(back)), 5);
          expect(Math.abs(x)).toBeLessThanOrEqual(Math.abs(back));
          expect(turnOf(c, x, y)).toBeLessThanOrEqual(Math.max(0.3, turnOf(c, back, y)));
          expect(hurrySays(r, { ...decide(r, newChoice()), contact: Kind.Volley, shot: 'volley', power: 0, spin: 0.25, tx: x, ty: y })).toBe(c.dive > 0 ? 'Only with a dive: it comes back soft and high, and you lie on the floor for a moment.' : c.lunge > 0 ? 'At full stretch: you only just get under it, so it goes loose and high over the net.' : noTime(c) ? 'No time to swing: you can only block it.' : c.midway >= 0.5 ? 'From this far back a low ball is hard to keep down: it may come up for them.' : '');
        }
        r.play(decide(r, newChoice()));
      }
    }
    expect(aslant / seen).toBeLessThan(0.3);
  });
});

describe('an overhead', () => {
  test('is for a ball that comes down, and that they have had the time to get ready for', () => {
    const ctx = context(0);
    // Hit up at them from close by: it passes over their racket while it still goes up.
    const rising = taken(ctx, { y: -1.4, z: 0.9, vy: 7, vz: 5.5 });
    expect(rising[Kind.Overhead]!.ok && rising[Kind.Overhead]!.vz > -PREPARED.falls).toBe(false);
    if (rising[Kind.Volley]!.ok) expect(rising[Kind.Volley]!.z).toBeLessThanOrEqual(PREPARED.high);
    // A real lob they wait for, and then there is everything.
    const lob = taken(ctx, { y: -8, z: 0.8, vy: 6.6, vz: 9 }, { y: 4 })[Kind.Overhead]!;
    expect(lob.ok).toBe(true);
    expect(lob.scant).toBeLessThan(0.1);
    expect(legalShots(lob, false).map((s) => s.name)).toEqual(expect.arrayContaining(['bandeja', 'vibora', 'smash']));
    // And with less time than that there is only the smash.
    expect(legalShots(Object.assign(new Contact(), { ...lob, time: PREPARED.calm - 0.05 }), false).map((s) => s.name)).toEqual(['smash']);
  });

  test.each([0, 4, 7])('is never one without the time for it in a rally at level %s, as it was before', (rating) => {
    const count = (rules: Rules): { early: number; n: number; bad: number } => {
      const out = { early: 0, n: 0, bad: 0 };
      for (let seed = 1; seed <= 260; seed++) {
        const ctx = context(rating, seed, rules);
        const r = new Rally(ctx).start(seed, seed % 4, seed % 2 === 0);
        while (!r.over) {
          const ch = decide(r, newChoice());
          const c = r.contacts[ch.contact]!;
          if (c.kind === Kind.Overhead) {
            out.n++;
            if (c.t < 0.5 || c.vz > -1) out.early++;
            // Whoever stands still has read a ball within a tenth of a second.
            if ((c.t < 0.63 || c.vz > -2) && ch.shot !== 'smash') out.bad++;
          }
          r.play(ch);
        }
      }
      return out;
    };
    const now = count(NOW);
    expect(now.n).toBeGreaterThan(80);
    expect(now.early).toBe(0);
    expect(now.bad).toBe(0);
    if (rating === 4) expect(count(Rules.Between).early + count(Rules.Between).bad).toBeGreaterThan(0);
  });
});

describe('a bandeja, a víbora and a rulo', () => {
  /** A lob from the back at somebody who has walked up, at one place on the dial of power, and what they can do with it above their head. */
  const lobbed = (rating: number, power: number, rules: Rules = NOW): { over: number; calm: number } => {
    const out = { over: 0, calm: 0 };
    for (let seed = 1; seed <= 100; seed++) {
      const ctx = context(rating, seed, rules);
      const r = new Rally(ctx).start(seed, seed % 4, seed % 2 === 0);
      while (!r.over) {
        const ch = { ...decide(r, newChoice()) };
        const c = r.contacts[ch.contact]!;
        if (r.shots > 1 && Math.abs(c.y) > 6 && legalShots(c, false).some((s) => s.name === 'lob')) {
          const q = new Rally(ctx).copyFrom(r);
          q.play({ ...ch, shot: 'lob', risk: 'normal', power, spin: 0, tx: 0, ty: -7 * Math.sign(c.y), px: NaN, py: NaN });
          const over = q.contacts[Kind.Overhead]!;
          if (!q.over && over.ok) {
            out.over++;
            if (legalShots(over, false).some((s) => s.name === 'bandeja')) out.calm++;
          }
        }
        r.play(ch);
      }
    }
    return out;
  };

  test.each([[0, Rules.Lofts], [3, NOW], [6, NOW]] as const)('are for a lob that drops from high up, and not for one that is hit fast, at level %s', (rating, rules) => {
    const [usual, fast] = [lobbed(rating, 0, rules), lobbed(rating, 1, rules)];
    expect(usual.over).toBeGreaterThan(30);
    expect(fast.over).toBeGreaterThan(30);
    expect(usual.calm / usual.over).toBeGreaterThan(0.8);
    // A few dozen lobs at every level.
    expect(fast.calm / fast.over).toBeLessThan(0.3);
  });

  test('are for a faster one as well for the very best, as on television', () => {
    const [best, next] = [lobbed(0, 1), lobbed(2, 1)];
    expect(best.calm / best.over).toBeGreaterThan(0.8);
    expect(next.calm / next.over).toBeLessThan(best.calm / best.over);
    // They still have to turn for it: nobody hits one off a ball that has only just been hit.
    expect(DROPS.time - DROPS.sooner).toBeGreaterThan(PREPARED.calm);
  });

  test('were for nearly any lob before that, and still are in points from then', () => {
    const { calm, over } = lobbed(0, 1, Rules.Punish);
    expect(calm / over).toBeGreaterThan(0.9);
  });

  test.each([0, 4])('never come from a ball that was too fast for them in a rally at level %s', (rating) => {
    let n = 0;
    for (let seed = 1; seed <= 500; seed++) {
      const r = new Rally(context(rating, seed)).start(seed, seed % 4, seed % 2 === 0);
      while (!r.over) {
        const ch = decide(r, newChoice());
        if (['bandeja', 'vibora', 'rulo'].includes(ch.shot)) {
          const c = r.contacts[ch.contact]!;
          n++;
          const { turns } = r.ctx.seats[r.hitter]!.legs;
          if (rating === 4) expect(turns).toBeLessThan(0.3);
          expect(c.time).toBeGreaterThanOrEqual(DROPS.time - DROPS.sooner * turns);
          if (c.kind === Kind.Overhead) expect(-c.vz).toBeGreaterThanOrEqual(DROPS.falls - DROPS.flatter * turns);
        }
        r.play(ch);
      }
    }
    expect(n).toBeGreaterThan(30);
  });

  test('are not on the list then, and the screen says why', () => {
    const ctx = context(2);
    const fast = taken(ctx, { y: -9, z: 0.9, vy: 11, vz: 7.4 }, { y: 3.2 })[Kind.Overhead]!;
    expect(fast.ok && fast.brisk && fast.time > PREPARED.calm).toBe(true);
    // There is time enough for a full swing at it, so the smash keeps its whole bar, but it is less accurate than on a ball that drops from high up.
    expect(fast.scant).toBeGreaterThan(0.05);
    expect(scantOf(fast.time, -fast.vz, false)).toBe(0);
    expect(scantOf(DROPS.time, DROPS.falls, true)).toBe(0);
    expect(legalShots(fast, false).map((s) => s.name)).toEqual(['smash', 'kick']);
    expect(mostRoll(fast)).toBe(1);
    const r = new Rally(ctx).start(1, 0, true);
    r.play(decide(r, newChoice()));
    r.contacts[Kind.Overhead]!.copy(fast);
    r.shots = 4;
    expect(hurrySays(r, { ...newChoice(), contact: Kind.Overhead, shot: 'smash' })).toMatch(/^Too fast for a bandeja or a víbora/);
  });
});

describe('on the screen', () => {
  test('a reflex says so, and is a block and not a swing', () => {
    const [close, far] = [taken(context(3), CLOSE)[Kind.Volley]!, taken(context(3), FAR)[Kind.Volley]!];
    expect(feelOf(close)).toBe('No time to swing');
    expect(feelOf(far)).not.toBe('No time to swing');
    expect(['block', 'bhblock']).toContain(swingOf('volley', close));
    expect(['vol', 'bhvol']).toContain(swingOf('volley', far));
  });
});
