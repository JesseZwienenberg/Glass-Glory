import { describe, expect, test } from 'vitest';
import { newFilm, place, shoot, steer } from '../src/match/film.ts';
import { clampTarget, listed, plainTarget } from '../src/match/options.ts';
import { Session, newSave } from '../src/match/session.ts';
import { BY_NET, Kind, atFoot, type Contact } from '../src/sim/contact.ts';
import { contextOf, playBy } from '../src/sim/context.ts';
import { facing, teamOf } from '../src/sim/court.ts';
import { Rules } from '../src/sim/craft.ts';
import { LOOKOUT } from '../src/sim/formation.ts';
import { bodyAt, brake, type Body, type Spot } from '../src/sim/movement.ts';
import { makePlayer, mindOf } from '../src/sim/players.ts';
import { decide, estimate } from '../src/sim/policy.ts';
import { previewShot } from '../src/sim/preview.ts';
import { Rally, newChoice, type Choice } from '../src/sim/rally.ts';
import { netOpen } from '../src/sim/shots.ts';
import { setupFor } from './helpers.ts';

const spot = (): Spot => ({ x: 0, y: 0, vx: 0, vy: 0 });

const context = (seed: number, rating: number): ReturnType<typeof contextOf> => {
  const p = (k: number) => makePlayer({ id: `w${seed}-${k}`, rating });
  return contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf);
};

interface Moment {
  /** Just before the ball is hit outside, with the choice they make. */
  r: Rally;
  ch: Choice;
}
/** Rallies between equals, at every ball that is hit outside the court. */
const outside = (rating: number, seeds: number, rules: Rules | null = null): Moment[] => {
  const all: Moment[] = [];
  for (let seed = 1; seed <= seeds; seed++) {
    const ctx = context(seed, rating);
    if (rules !== null) playBy(ctx, rules);
    const r = new Rally(ctx).start(seed, seed % 4, seed % 2 === 0);
    r.history = [];
    while (!r.over) {
      const ch = decide(r, newChoice());
      if (ch.contact === Kind.Outside) all.push({ r: new Rally(ctx).copyFrom(r), ch: { ...ch } });
      r.play(ch);
    }
  }
  return all;
};
const best = outside(0, 5000);
/** The pair whose ball it was: one of them waits, and the other one covers. */
const pairOf = (r: Rally): [number, number] => {
  const first = 2 * (1 - teamOf(r.hitter));
  return Math.abs(r.later[first]?.ty ?? 9) < Math.abs(r.later[first + 1]?.ty ?? 9) ? [first, first + 1] : [first + 1, first];
};
const waited = best.filter(({ r }) => r.guarded);

describe('the lob from outside', () => {
  test('stands ready along the fence, over whoever waits at the net, and computer players know that as well', () => {
    const lobs = best.filter(({ ch }) => ch.shot === 'lob');
    expect(lobs.length).toBeGreaterThan(30);
    const along = lobs.filter(({ r, ch }) => ch.tx * r.contacts[ch.contact]!.x > 0);
    expect(along.length).toBeGreaterThan(0.75 * lobs.length);
    for (const { r } of best) {
      const { x } = r.contacts[Kind.Outside]!;
      const [tx, ty] = plainTarget(r, Kind.Outside, 'lob');
      expect(tx * Math.sign(x)).toBeGreaterThan(2);
      expect(ty * facing(teamOf(r.hitter))).toBeGreaterThan(7);
    }
  });
});

describe('while somebody runs out of the court for their ball', () => {
  test('nobody runs on over the net when the ball is hit before they are there', () => {
    let close = 0;
    for (const { r, ch } of waited) {
      const q = new Rally(r.ctx).copyFrom(r);
      q.play(ch);
      if (q.over) continue;
      for (const i of pairOf(r)) {
        const b = q.bodies[i]!;
        const { legs } = q.ctx.seats[i]!;
        const dir = Math.sign(b.y);
        for (let t = b.since; t < b.since + b.delay + 0.1; t += 0.02) expect(bodyAt(b, legs, t, spot()).y * dir).toBeGreaterThan(0.2);
        if (Math.abs(b.y) < 1.6) close++;
      }
    }
    expect(close).toBeGreaterThan(40);
    const b: Body = { x: 3, y: -1, vx: 0, vy: 4.5, delay: 0.3, tx: 3, ty: -1.2, since: 0 };
    const far: Body = { ...b, y: -4 };
    brake(b);
    brake(far);
    expect(b.vy).toBeLessThan(3);
    expect(far.vy).toBe(4.5);
  });

  test('the one who is nearest to the gate goes to the net there, and the other one covers the rest', () => {
    expect(waited.length).toBeGreaterThan(60);
    let there = 0;
    for (const { r, ch } of waited) {
      const c = r.contacts[ch.contact]!;
      const side = Math.sign(c.x);
      const [near, far] = pairOf(r);
      const [a, b] = [r.later[near]!, r.later[far]!];
      expect([a.tx * side, Math.abs(a.ty)]).toEqual([LOOKOUT.waits.x, LOOKOUT.waits.y]);
      expect([b.tx * side, Math.abs(b.ty)]).toEqual([LOOKOUT.covers.x, LOOKOUT.covers.y]);
      expect(Math.sign(a.ty)).toBe(-facing(teamOf(near)));
      expect(a.x * side).toBeGreaterThanOrEqual(b.x * side);
      // They set off after they have seen that ball leave, and well before it is hit. A kick that is out at once shows it early: 2 or 3 of 700 set off after 0.42 to 0.45 seconds.
      expect(a.since).toBeGreaterThan(0.4);
      const after = new Rally(r.ctx).copyFrom(r);
      after.history = [];
      after.play(ch);
      const at = after.history[0]!.bodies[near]!;
      if (Math.hypot(at.x - a.tx, at.y - a.ty) < 0.5) there++;
    }
    expect(there / waited.length).toBeGreaterThan(0.75);
  });

  test('the better they are, the more often they think of it, and nobody did before', () => {
    // Nobody expects it from a player who could have hit the ball better before it left, and let it go.
    const plain = (all: readonly Moment[]): readonly Moment[] => all.filter(({ r }) => r.contacts.every((c) => !c.ok || c.comfort <= r.contacts[Kind.Outside]!.comfort));
    const share = (all: readonly Moment[]): number => plain(all).filter(({ r }) => r.later.some((b) => b)).length / plain(all).length;
    const [weaker, before] = [outside(3, 9000), outside(0, 300, Rules.Tap)];
    expect(share(best)).toBeGreaterThan(0.85);
    expect(weaker.length).toBeGreaterThan(20);
    expect(share(weaker)).toBeLessThan(share(best) - 0.1);
    expect(share(weaker)).toBeGreaterThan(0.25);
    expect(before.length).toBeGreaterThan(5);
    expect(share(before)).toBe(0);
  });
});

describe('a ball into the net from outside', () => {
  const open = waited.filter(({ r }) => netOpen(r.contacts[Kind.Outside]!));
  const into = (r: Rally): Choice => {
    const [tx, ty] = plainTarget(r, Kind.Outside, 'drop');
    return { contact: Kind.Outside, shot: 'drop', risk: 'normal', power: 0, spin: 0, tx, ty, px: NaN, py: NaN };
  };
  /** Plays it, and says who won. `alone` when nobody waits for it. */
  const played = open.map(({ r }) => [false, true].map((alone) => {
    const q = new Rally(r.ctx).copyFrom(r);
    if (alone) q.later.fill(null);
    const thought = estimate(q, into(q));
    q.play(into(q));
    return { q, thought, back: !q.over, good: !q.over || q.winner === teamOf(r.hitter) };
  }));

  test('comes back a lot more often when somebody waits for it, and whoever is outside knows', () => {
    expect(open.length).toBeGreaterThan(40);
    const share = (k: number): number => played.filter((p) => p[k]!.back).length / played.filter((p) => p[k]!.good).length;
    expect(share(0)).toBeGreaterThan(0.8);
    expect(share(1)).toBeLessThan(0.6);
    const thinks = (k: number): number => played.reduce((sum, p) => sum + p[k]!.thought, 0) / played.length;
    expect(thinks(0)).toBeLessThan(thinks(1) - 0.05);
  });

  /** What lies right in front of the net, for whoever got there. */
  const low = played.flatMap(([p]) => (p!.back ? p!.q.contacts.filter((c) => c.ok && c.lunge === 0 && atFoot(c)).map((c) => ({ r: p!.q, c })) : []));

  test('can only go up: just over the net, and from a little further away over them as well', () => {
    expect(low.length).toBeGreaterThan(25);
    const near = (c: Contact): number => Math.abs(c.y);
    const lobs = low.filter(({ c }) => listed(c, false).includes('lob'));
    for (const { r, c } of low) {
      expect(c.guarded).toBe(true);
      expect(near(c)).toBeLessThan(BY_NET.foot);
      expect(listed(c, false).filter((s) => s !== 'lob')).toEqual(['drop']);
      const dir = facing(teamOf(r.hitter));
      const [tx, ty] = plainTarget(r, c.kind, 'drop');
      const { flight, ellipse } = previewShot(r, { contact: c.kind, shot: 'drop', risk: 'normal', power: 0, tx, ty, px: NaN, py: NaN });
      // It comes down right behind the net, and goes hardly higher than it has to.
      expect(ellipse.y * dir).toBeGreaterThan(0);
      expect(ellipse.y * dir).toBeLessThan(1.5);
      expect(Math.max(...flight.z.subarray(0, flight.n))).toBeLessThan(4);
      const [, deep] = clampTarget(r, 'drop', 0, 9 * dir, c.kind);
      expect(deep * dir).toBeLessThanOrEqual(3);
    }
    expect(lobs.length).toBeGreaterThan(0);
    expect(lobs.length).toBeLessThan(low.length);
    expect(Math.min(...lobs.map(({ c }) => near(c)))).toBeGreaterThan(0.08);
  });

  test('from there mostly comes back just over the net', () => {
    const answers = played.filter(([p]) => p!.back).map(([p]) => ({ r: p!.q, ch: decide(p!.q, newChoice()) })).filter(({ r, ch }) => atFoot(r.contacts[ch.contact]!));
    expect(answers.length).toBeGreaterThan(15);
    expect(answers.filter(({ ch }) => ch.shot === 'drop').length / answers.length).toBeGreaterThan(0.6);
  });
});

describe('on the screen', () => {
  test('they go there without a jump, also when I send mine somewhere else on the way', () => {
    let turned = 0;
    for (let seed = 1; seed <= 900 && turned < 25; seed++) {
      const r = new Rally(context(seed, 0)).start(seed, seed % 4, seed % 2 === 0);
      r.history = [];
      const film = newFilm(r);
      while (!r.over) {
        const s = shoot(film, r, decide(r, newChoice()));
        const [near] = pairOf(r);
        const then = r.later[near];
        if (!then) continue;
        turned++;
        // Every other time I am the one who waits, and on my way there I change my mind.
        const late = turned % 2 === 1;
        const when = then.since + (late ? 0.3 : -0.1);
        // The others have hit it by then, so there is nothing to steer any more.
        if (r.contacts.every((c) => !c.ok || c.t < when)) continue;
        steer(film, r, near, when, 0, late ? then.ty : 3 * Math.sign(then.ty));
        expect(r.later[near]).toBeNull();
        const until = r.contacts.find((c) => c.ok)!.t;
        for (let seat = 0; seat < 4; seat++) {
          let was = place(film, seat, s.at, spot());
          for (let t = 1 / 60; t < until; t += 1 / 60) {
            const now = place(film, seat, s.at + t, spot());
            // Whoever runs already and goes on somewhere else has the old speed and the new one for a tenth of a second.
            expect(Math.hypot(now.x - was.x, now.y - was.y) * 60).toBeLessThan(12.5);
            was = now;
          }
        }
      }
    }
    // The last rally may have more than one.
    expect(turned).toBeGreaterThanOrEqual(25);
  });

  test('my own player goes there too', () => {
    let [asked, there] = [0, 0];
    // With five of them one that goes elsewhere more is a failure: over sixty it is 58 and more.
    for (let seed = 1; seed <= 400 && asked < 15; seed++) {
      const s = new Session(newSave(setupFor(seed, 0), 0));
      for (;;) {
        s.skip();
        if (s.over) break;
        s.begin();
        let t = 0;
        while (s.moment().kind !== 'done') {
          if (s.moment().kind === 'shot') {
            const now = s.chances()[0];
            const r = s.rally!;
            const ch = decide(r, newChoice());
            s.play(now?.ways.some((w) => w.kind === ch.contact) || !now ? ch : { ...ch, contact: now.best.kind, shot: listed(now.best, r.isReturn)[0]! });
            continue;
          }
          t = Math.max(t, Math.min(t + 1 / 60, s.due));
          const to = s.guards(t);
          const last = s.film!.strokes.at(-1);
          // They are about to hit it outside.
          if (to && last && last.contact.kind === Kind.Outside && last.at - t < 1 / 60) {
            asked++;
            const me = place(s.film!, 0, t, spot());
            if (Math.hypot(me.x - to.x, me.y - to.y) < 0.6) there++;
          }
          s.tick(t);
        }
        s.finish();
      }
    }
    expect(asked).toBeGreaterThan(14);
    expect(there / asked).toBeGreaterThan(0.7);
  });
});
