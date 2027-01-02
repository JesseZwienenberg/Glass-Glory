/** A last long step to a ball that is just out of reach (`Rules.Stretch`): who gets there, what comes of it, and what it looks like. */
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { bodyOf, dress } from '../src/data/cast.ts';
import { hurrySays } from '../src/match/explain.ts';
import { ballAt, newFilm, shoot, type Film } from '../src/match/film.ts';
import { feelOf, plainChoice } from '../src/match/options.ts';
import { startChoice } from '../src/match/read.ts';
import { BEHIND, Contact, KINDS, Kind, LAST_DITCH, findContacts } from '../src/sim/contact.ts';
import { contextOf, playBy, type PointContext } from '../src/sim/context.ts';
import { CRAFT, NOW, Rules } from '../src/sim/craft.ts';
import { LUNGE, legsOf, shortBy, timeToReach, type Body } from '../src/sim/movement.ts';
import { Flight, simulate } from '../src/sim/physics.ts';
import { makePlayer, mindOf, plainPlayer } from '../src/sim/players.ts';
import { decide } from '../src/sim/policy.ts';
import { previewShot } from '../src/sim/preview.ts';
import { Rally, newChoice, recoverDelay } from '../src/sim/rally.ts';
import { Rng } from '../src/sim/rng.ts';
import { floatOf, gauge, legalShots, paceOf, spreadFactor, strokeOf } from '../src/sim/shots.ts';
import type { SimPlayer } from '../src/sim/types.ts';
import { B } from '../src/view/figure.ts';
import { farTo } from '../src/view/lunge.ts';
import { Troupe } from '../src/view/troupe.ts';
import './on-disk.ts';

const context = (rating: number, seed = 1, rules: Rules = NOW): PointContext => {
  const p = (k: number): SimPlayer => makePlayer({ id: `l${seed}-${k}`, rating, rules });
  const ctx = contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf);
  if (rules !== NOW) playBy(ctx, rules);
  return ctx;
};
/** A drive from the back of the court that goes past player 2, who stands at the net so many metres beside it. */
function passes(ctx: PointContext, beside: number, vy = 15.5): Contact[] {
  const seat = ctx.seats[2]!;
  const f = simulate(new Flight(), ctx.physics, 0, { x: 0, y: -9, z: 1.2, vx: 0, vy, vz: 3.1, wx: 0, wy: 0, wz: 0 }, new Rng(1));
  const b: Body = { x: beside, y: 2, vx: 0, vy: 0, delay: seat.legs.reaction, tx: beside, ty: 2, since: 0 } as Body;
  const out = Array.from({ length: KINDS + 1 }, () => new Contact());
  findContacts(f, 1, b, seat.legs, false, 0, 0, out);
  for (const c of out) if (c.ok) gauge(seat.player, c, ctx.rules);
  return out;
}
/** How far beside them a ball may pass at the most for them to get a racket on it: without a last long step, and with one. */
function reach(ctx: PointContext): [number, number] {
  let [plain, all] = [0, 0];
  for (let x = 0.5; x < 5; x += 0.02) {
    const list = passes(ctx, x).filter((c) => c.ok && c.y < 4);
    if (list.some((c) => c.lunge === 0)) plain = x;
    if (list.length > 0) all = x;
  }
  return [plain, all];
}
/** Points between computer players, with every ball that is played in them. */
function points(rating: number, count: number, each: (r: Rally, c: Contact, film: Film) => void, rules: Rules = NOW): Film[] {
  return Array.from({ length: count }, (_, seed) => {
    const r = new Rally(context(rating, seed, rules)).start(seed, seed % 4, seed % 2 === 0);
    r.history = [];
    const film = newFilm(r);
    while (!r.over) {
      const ch = decide(r, newChoice());
      each(r, r.contacts[ch.contact]!, film);
      shoot(film, r, ch);
    }
    return film;
  });
}

/** A last long step, and not a dive: those are in `thrown.test.ts`. */
const steps = (c: Contact): boolean => c.lunge > 0 && !(c.dive > 0);

describe('a last long step', () => {
  test('gets everybody to a ball that is a little further, and good players the furthest', () => {
    const [best, weak] = [legsOf(plainPlayer('a', 0).attributes), legsOf(plainPlayer('a', 8).attributes)];
    expect(best.lunge).toBeCloseTo(LUNGE.best, 1);
    expect(weak.lunge).toBeCloseTo(LUNGE.least, 1);
    expect(legsOf(plainPlayer('a', 0).attributes, 1).lunge).toBeLessThan(best.lunge * 0.75);
    const more = [0, 4, 7.5].map((rating) => {
      const [plain, all] = reach(context(rating));
      return all - plain;
    });
    expect(more[0]).toBeGreaterThan(0.3);
    expect(more[0]).toBeGreaterThan(more[1]!);
    expect(more[1]).toBeGreaterThan(more[2]!);
    expect(more[2]).toBeGreaterThan(0.08);
  });

  test('was not there before, and points from then have none', () => {
    const ctx = context(0, 1, Rules.Ready);
    expect(ctx.seats.every((s) => s.legs.lunge === 0)).toBe(true);
    const [plain, all] = reach(ctx);
    expect(all).toBe(plain);
    points(0, 25, (_, c) => expect(c.lunge).toBe(0), Rules.Ready);
  });

  test('is only for a ball that they can not get in a better way', () => {
    let seen = 0;
    let could = 0;
    let [reached, further] = [0, 0];
    points(0, 180, (r) => {
      if (!r.contacts.some((c) => c.ok && steps(c))) return;
      seen++;
      const { legs } = r.ctx.seats[r.hitter]!;
      const b = r.bodies[r.hitter]!;
      for (const c of r.contacts) {
        if (!c.ok) continue;
        if (c.lunge === 0) {
          expect(c.comfort).toBeLessThanOrEqual(c.kind === Kind.Behind || c.kind === Kind.Legs ? LAST_DITCH.boast : LAST_DITCH.enough);
          continue;
        }
        expect(c.lunge).toBeLessThanOrEqual(1);
        expect(c.z).toBeLessThanOrEqual(LAST_DITCH.high);
        // They have read it, and there is time to get the racket all the way out.
        const most = legs.lunge * (c.kind === Kind.Behind ? BEHIND.lunge : 1);
        expect(c.t - b.since).toBeGreaterThan(b.delay);
        if (timeToReach(b, legs, c.x, c.y) <= c.t - b.since) could++;
        // After a ball that the wire or the tape sent another way they didn't run there in one go.
        if (c.turnT !== 0) continue;
        reached++;
        if (shortBy(b, legs, c.x, c.y, c.t - b.since) > legs.stretch + most + (c.kind === Kind.Behind ? BEHIND.reach : 0) + 0.35) further++;
      }
    });
    // One in 30 was still on the way somewhere else when the ball came, and their steps there count as well.
    expect(further / reached).toBeLessThan(0.1);
    expect(seen).toBeGreaterThan(20);
    // Now and then it was a ball of their partner until then, or one that they waited too long for: 1 in 400.
    expect(could / seen).toBeLessThan(0.05);
  });

  test('does not help with a ball from right in front of them that is too fast', () => {
    const ctx = context(0);
    const seat = ctx.seats[2]!;
    for (let x = 0.3; x < 1.4; x += 0.1) {
      const f = simulate(new Flight(), ctx.physics, 0, { x: 0, y: -1.4, z: 1.2, vx: 0, vy: 24, vz: 0.4, wx: 0, wy: 0, wz: 0 }, new Rng(1));
      const out = Array.from({ length: KINDS + 1 }, () => new Contact());
      findContacts(f, 1, { x, y: 2, vx: 0, vy: 0, delay: seat.legs.reaction, tx: x, ty: 2, since: 0 } as Body, seat.legs, false, 0, 0, out);
      expect(out[Kind.Volley]!.ok && out[Kind.Volley]!.lunge > 0).toBe(false);
    }
  });

  test('does not go straight through the fence for whoever is still outside the court', () => {
    /** Seconds too late that they are for the ball that they think they get, on their way back in along the fence. */
    const late = (rules: Rules): number[] => {
      const ctx = context(0, 1, rules);
      const { legs } = ctx.seats[1]!;
      const b: Body = { x: 5.06, y: 0, vx: -0.8, vy: -4.9, delay: 0.33, tx: 3.8, ty: -4.7, since: 0, out: true };
      return [2.6, 3, 3.4, 3.8].flatMap((x) => {
        const f = simulate(new Flight(), ctx.physics, 1, { x, y: 5.5, z: 2.2, vx: 0, vy: -13, vz: 0.6, wx: 0, wy: 0, wz: 0 }, new Rng(1));
        const out = Array.from({ length: KINDS + 1 }, () => new Contact());
        findContacts(f, 0, b, legs, false, 0, 0, out);
        return out.filter((c) => c.ok && c.lunge > 0).map((c) => timeToReach(b, legs, c.x, c.y, legs.stretch + legs.lunge + BEHIND.reach) - c.t);
      });
    };
    expect(Math.max(...late(Rules.Tapped))).toBeGreaterThan(0.4);
    expect(Math.max(0, ...late(NOW))).toBeLessThan(0.1);
  });

  test('comes back loose, slow and high, and leaves them on the floor for longer', () => {
    const ctx = context(0);
    const [plain, all] = reach(ctx);
    const own = passes(ctx, plain - 0.5).find((c) => c.ok && c.kind === Kind.Volley)!;
    const far = passes(ctx, all).find((c) => c.ok && c.y < 4)!;
    expect(own.lunge).toBe(0);
    expect(own.floats).toBeLessThan(0.2);
    expect(far.lunge).toBeGreaterThan(0.8);
    const stroke = strokeOf(ctx.seats[2]!.skills, { shot: 'volley', risk: 'normal', power: 1, spin: 0 });
    const lob = strokeOf(ctx.seats[2]!.skills, { shot: 'lob', risk: 'normal', power: 0, spin: 0 });
    expect(spreadFactor(stroke, far, 1, 0, -7)).toBeGreaterThan(2 * spreadFactor(stroke, own, 1, 0, -7));
    expect(paceOf(stroke, far)).toBeLessThan(CRAFT.lunge.pace + 1);
    expect(paceOf(stroke, own)).toBeGreaterThan(paceOf(stroke, far) + 3);
    expect(floatOf(far, stroke)).toBeGreaterThan(0.6);
    expect(floatOf(far, lob)).toBe(0);
    expect(recoverDelay(stroke, far)).toBeGreaterThan(recoverDelay(stroke, own) + 1);
    // They get under it and no more.
    for (const { name } of legalShots(far, false)) expect(['volley', 'lob', 'ground', 'boast']).toContain(name);
  });

  test('happens a lot at a high level and less below it, off their own glass too, and the others usually win the point', () => {
    const count = (rating: number): { all: number; glass: number; won: number } => {
      const n = { all: 0, glass: 0, won: 0 };
      for (const film of points(rating, 1200, () => {})) {
        film.strokes.forEach((s) => {
          if (!(s.contact.lunge > 0)) return;
          n.all++;
          if (s.contact.kind === Kind.Behind) n.glass++;
          if (film.over!.winner === (s.hitter < 2 ? 0 : 1)) n.won++;
        });
      }
      return n;
    };
    const [best, weak] = [count(0), count(7)];
    expect(best.all).toBeGreaterThan(120);
    // It was twice as often until good players began to volley where nobody stands (`Rules.Moved`), and points at level 7 are longer since `Rules.Kept`.
    expect(best.all).toBeGreaterThan(weak.all);
    expect(best.glass).toBeGreaterThan(15);
    expect(best.won / best.all).toBeLessThan(0.4);
    expect(best.won).toBeGreaterThan(0);
  });

  test('is answered with a calm ball between two at the net, and a bit less often with a kick', () => {
    // The same balls, once as they are and once as if nobody had to stretch for them.
    const count = (rules: Rules, many: number): { n: number; kicks: [number, number]; calm: [number, number] } => {
      const out = { n: 0, kicks: [0, 0] as [number, number], calm: [0, 0] as [number, number] };
      points(0, many, (r) => {
        const them = r.hitter < 2 ? [2, 3] : [0, 1];
        if (!r.loose || them.some((k) => Math.abs(r.bodies[k]!.y) > 5)) return;
        out.n++;
        [true, false].forEach((loose, i) => {
          r.loose = loose;
          const { shot, ty } = decide(r, newChoice());
          if (shot === 'kick') out.kicks[i]!++;
          // Deep ones go past them, and these land right behind them.
          if ((shot === 'bandeja' || shot === 'vibora') && Math.abs(ty) < 5.8) out.calm[i]!++;
        });
        r.loose = true;
      }, rules);
      return out;
    };
    // The rule of thumb, before the best got an eye of their own with `Rules.Sharp`: they see for themselves who is where.
    const now = count(Rules.Returns, 4400);
    expect(now.n).toBeGreaterThan(300);
    // It was 0.6 of them until `Rules.Returns`: a hard one ends the point more often now, so they mostly do that anyway.
    expect(now.kicks[0]).toBeLessThan(now.kicks[1]);
    // Fewer of them since `Rules.Hammer`: most of these balls are high and close to the net.
    expect(now.calm[0]).toBeGreaterThan(1);
    expect(now.calm[1]).toBeLessThan(0.2 * now.calm[0]);
    const before = count(Rules.Rolled, 200);
    expect(before.n).toBeGreaterThan(40);
    expect([before.kicks[0], before.calm[0]]).toEqual([before.kicks[1], before.calm[1]]);
  });
});

describe('on my screen', () => {
  test('it says so, and the preview counts with it', () => {
    const chances: number[] = [];
    let seen = 0;
    points(0, 180, (r, c) => {
      if (!steps(c) || seen > 20) return;
      seen++;
      expect(feelOf(c)).toBe('At full stretch');
      const ch = decide(r, newChoice());
      expect(hurrySays(r, ch)).toMatch(/^At full stretch/);
      chances.push(previewShot(r, ch).chanceIn);
    });
    expect(seen).toBeGreaterThan(15);
    // Most of them do go in: it is the next ball that they pay for. Over 900 points 0.96 (0.90 before `Rules.Surer`).
    const mean = chances.reduce((a, b) => a + b, 0) / seen;
    expect(mean).toBeGreaterThan(0.65);
    expect(mean).toBeLessThan(0.98);
  });

  test('one tap plays the ball that goes in most, and not a corner or a lob', () => {
    let [n, sure] = [0, 0];
    // Fewer balls need it since `Rules.Steps`. Over 3,000 points it is 0.82, and over 700 it still goes up and down by 0.02.
    points(0, 700, (r, c) => {
      if (!(c.lunge > 0)) return;
      const start = startChoice(r);
      if (!(r.contacts[start.contact]!.lunge > 0)) return;
      n++;
      expect(start).toEqual(plainChoice(r));
      sure += previewShot(r, start).chanceIn;
    });
    expect(n).toBeGreaterThan(85);
    expect(sure / n).toBeGreaterThan(0.77);
  });

  test.each([false, true])('the racket is on the ball with one foot far ahead and the hips low, and no foot glides (left-handers: %s)', (left) => {
    const films = points(0, 200, () => {}).filter((f) => f.strokes.some((s) => steps(s.contact))).slice(0, 12);
    expect(films.length).toBe(12);
    const troupe = new Troupe();
    troupe.cast(['a', 'b', 'c', 'd'].map((id, i) => dress(id, bodyOf(id), i < 2)), [left, left, left, left], () => ({ group: new THREE.Group(), leave() {} }));
    for (const f of films) {
      f.left.fill(left);
      const s = f.strokes.find((x) => steps(x.contact))!;
      const { figure, puppet } = troupe.actors[s.hitter]!;
      const bone = (b: number): THREE.Vector3 => new THREE.Vector3().setFromMatrixPosition(figure.bones[b]!.matrixWorld);
      const sweet = (): THREE.Vector3 => new THREE.Vector3(0, figure.dims.sweet, 0).applyMatrix4(figure.bones[B.racket]!.matrixWorld);
      const { ankleL, ballL } = figure.dims.rest;
      const long = Math.hypot(ballL!.x - ankleL!.x, ballL!.z - ankleL!.z);
      let was: { racket: THREE.Vector3; hips: THREE.Vector3; feet: { x: number; z: number; yaw: number; k: number }[] } | null = null;
      let hit = false;
      for (let t = s.at - 1.1; t < s.at + 0.8;) {
        const dt = t < s.at - 1e-6 && t + 1 / 60 > s.at ? s.at - t : 1 / 60;
        t += dt;
        const [, x, y, z] = ballAt(f, t);
        troupe.update(f, t, dt, { x, y: z, z: -y });
        const now = { racket: sweet(), hips: bone(B.pelvis), feet: puppet.feet!.map((q) => ({ ...q })) };
        // No faster than people are, and nothing jumps when the stroke is over.
        if (was && dt > 0.004 && t > s.at - 0.4) {
          expect(now.hips.distanceTo(was.hips) / dt).toBeLessThan(9);
          if (t > s.at + 0.3) expect(now.racket.distanceTo(was.racket) / dt).toBeLessThan(20);
          now.feet.forEach((q, i) => {
            const old = was!.feet[i]!;
            // A foot that turns with the body does so on its ball: that stays where it is, and the heel goes around it.
            const [bx, bz] = [q.x - old.x + long * (Math.sin(q.yaw) - Math.sin(old.yaw)), q.z - old.z + long * (Math.cos(q.yaw) - Math.cos(old.yaw))];
            if (q.k < 0 && old.k < 0) expect(Math.hypot(bx, bz)).toBeLessThan(0.01);
          });
        }
        was = now;
        if (Math.abs(t - s.at) > 1e-6) continue;
        hit = true;
        const { contact: c } = s;
        expect(now.racket.distanceTo(new THREE.Vector3(c.x, c.z, -c.y))).toBeLessThan(0.01);
        // The foot on the side of the racket is down, out there near the ball. The other one may come along with somebody who runs into it.
        const front = now.feet[1]!;
        if (c.z < 1.4) {
          // In one of 110 of these it was still coming down, by 2 cm or less.
          expect(front.k < 0 ? 0 : front.up).toBeLessThan(0.03);
          expect(Math.hypot(front.x - c.x, front.z + c.y)).toBeLessThan(0.95);
          expect(Math.hypot(now.hips.x - c.x, now.hips.z + c.y)).toBeGreaterThan(0.85);
        }
        // One in ninety jumps 47 cm, for a ball at more than 2 metres.
        expect(now.hips.y).toBeLessThan(figure.dims.hipY + (c.z > 1.4 ? 0.5 : 0));
      }
      expect(hit).toBe(true);
    }
  });

  test('the further it is, the further they are from it, and a high ball is taken from closer by', () => {
    const to = { x: 1, z: 0 };
    expect(farTo({ much: 1, to }, 0.5)).toBeGreaterThan(farTo({ much: 0.1, to }, 0.5) + 0.1);
    expect(farTo({ much: 1, to }, 1.9)).toBeLessThan(farTo({ much: 1, to }, 1));
  });
});
