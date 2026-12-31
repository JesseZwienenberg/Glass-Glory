/** Small steps (`Rules.Steps`): a good player puts themselves right with a few quick ones, and can go any way when the others hit. Weak players run, as they always did. */
import { describe, expect, test } from 'vitest';
import { bodyOf, dress } from '../src/data/cast.ts';
import { ballAt, overFor, shuffles, type Film } from '../src/match/film.ts';
import { Session, newSave } from '../src/match/session.ts';
import { contextOf, playBy, type PointContext } from '../src/sim/context.ts';
import { teamOf } from '../src/sim/court.ts';
import { NOW, Rules } from '../src/sim/craft.ts';
import { FOOTWORK, bodyAt, lightOf, nimbleOf, timeToReach, type Body, type Spot } from '../src/sim/movement.ts';
import { makePlayer, mindOf } from '../src/sim/players.ts';
import { decide } from '../src/sim/policy.ts';
import { Rally, newChoice } from '../src/sim/rally.ts';
import { hash } from '../src/sim/rng.ts';
import { wrap } from '../src/view/space.ts';
import { Troupe } from '../src/view/troupe.ts';
import { setupFor, stepOn } from './helpers.ts';
import './on-disk.ts';

/** How it was the day before. */
const BEFORE = (Rules.Steps - 1) as Rules;

/** Without traits, as everybody was by the older rules that these are compared with. */
const context = (rating: number, seed: number, rules: Rules = NOW): PointContext => {
  const p = (k: number) => makePlayer({ id: `s${seed}-${k}`, rating, traits: null });
  const ctx = contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf);
  if (rules !== NOW) playBy(ctx, rules);
  return ctx;
};
const spot = (): Spot => ({ x: 0, y: 0, vx: 0, vy: 0 });

/** Somebody of the pair that waits, until the others hit: how far they have to go, how fast they go at the most, and how fast they still go at that moment. */
interface Wait { far: number; top: number; last: number }
function waits(rating: number, rules: Rules, n: number): Wait[] {
  const out: Wait[] = [];
  const ch = newChoice();
  for (let g = 0; g < n; g++) {
    const ctx = context(rating, g, rules);
    const r = new Rally(ctx).start(hash(g, 56), g % 4, g % 2 === 0);
    while (!r.over) {
      decide(r, ch);
      const { t } = r.contacts[ch.contact]!;
      if (r.shots > 1) {
        for (const seat of [2 - 2 * teamOf(r.hitter), 3 - 2 * teamOf(r.hitter)]) {
          const { legs } = ctx.seats[seat]!;
          // Whoever changes their mind on the way, to run in for a smash, has another place to go to.
          if (r.bodyOf(seat, t) !== r.bodies[seat]) continue;
          const at = (u: number): Spot => bodyAt(r.bodyOf(seat, u), legs, u, spot());
          const b = r.bodies[seat]!;
          const from = at(b.delay);
          let top = 0;
          for (let u = b.delay; u <= t; u += 0.05) top = Math.max(top, Math.hypot(at(u).vx, at(u).vy));
          out.push({ far: Math.hypot(b.tx - from.x, b.ty - from.y), top, last: Math.hypot(at(t).vx, at(t).vy) });
        }
      }
      r.play(ch);
    }
  }
  return out;
}
const share = (all: readonly Wait[], of: (w: Wait) => boolean): number => all.filter(of).length / all.length;

describe('small steps', () => {
  test('are for good players: all of it at level 1.5, a part at 4 and nothing at 6', () => {
    expect([0, 1.5, 6, 8].map((level) => nimbleOf(level / 8))).toEqual([1, 1, 0, 0]);
    expect(nimbleOf(0.5)).toBeGreaterThan(0.3);
    expect(nimbleOf(0.5)).toBeLessThan(0.6);
  });

  test('take the best a metre further without a run', () => {
    const [now, was] = [waits(0, NOW, 60), waits(0, BEFORE, 60)].map((all) => all.filter((w) => w.far > 0.7 && w.far < 1.6)) as [Wait[], Wait[]];
    expect(now.length).toBeGreaterThan(80);
    expect(share(was, (w) => w.top > 3)).toBeGreaterThan(0.3);
    // Somebody whose place is right behind the ball that they have just hit still has the speed of that.
    expect(share(now, (w) => w.top > FOOTWORK.speed + 0.1)).toBeLessThan(0.1);
  });

  test('or a slower run just before the others hit, so they are hardly ever caught at full speed', () => {
    const fast = (rules: Rules): number => share(waits(0, rules, 80), (w) => w.last > 3);
    expect(fast(NOW)).toBeLessThan(0.7 * fast(BEFORE));
  });

  test('are nothing for a level 7: every point stays exactly what it was', () => {
    for (let g = 0; g < 25; g++) {
      const [a, b] = [Rules.Steps, BEFORE].map((rules) => {
        const r = new Rally(context(7, g, rules)).start(hash(g, 57), g % 4, true);
        const ch = newChoice();
        while (!r.over) r.play(decide(r, ch));
        return [r.shots, r.winner, r.reason, ...r.bodies.flatMap((q) => [q.x, q.y])];
      });
      expect(a).toEqual(b);
    }
  });

  test('leave a foot under the body, so they turn around sooner', () => {
    const { legs } = context(0, 1).seats[0]!;
    const goes = (speed: number, light: number): Body => ({ x: 0, y: 4, vx: speed, vy: 0, delay: 0.2, tx: 0, ty: 4, since: 0, light });
    const back = (speed: number, light: number): number => timeToReach(goes(speed, light), legs, -2, 4);
    expect(lightOf(legs, 2)).toBe(1);
    expect(lightOf(legs, 4.2)).toBe(0);
    expect(back(2, 1)).toBeLessThan(back(2, 0) - 0.04);
    expect(back(0, 1)).toBeCloseTo(back(0, 0), 6);
    // `bodyAt` is the same run the other way around.
    const b = { ...goes(2, 1), tx: -2 };
    const at = bodyAt(b, legs, timeToReach(b, legs, -2, 4), spot());
    expect(at.x).toBeCloseTo(-2, 2);
  });
});

describe('in the picture', () => {
  const films = (rating: number, n: number, plain = false): Film[] => {
    const out: Film[] = [];
    const s = new Session(newSave(setupFor(3, rating, plain), 0));
    while (out.length < n && !s.over) {
      s.begin();
      while (stepOn(s));
      if (s.film && s.film.strokes.length > 5) out.push(s.film);
      s.finish();
    }
    return out;
  };

  test('they shuffle a metre aside with their chest to the net, and don\'t turn into a run', () => {
    const troupe = new Troupe();
    troupe.cast(['a', 'b', 'c', 'd'].map((id, i) => dress(id, bodyOf(id), i < 2)), [false, false, true, false], () => ({ group: {} as never, leave: () => {} }));
    const turned: number[] = [];
    for (const f of films(0, 7)) {
      for (let t = 0.6; t < f.over!.at; t += 1 / 60) {
        const [, x, y, z] = ballAt(f, t);
        troupe.update(f, t, 1 / 60, { x, y: z, z: -y });
        troupe.actors.forEach(({ cue, puppet }, seat) => {
          // Not around their own strokes: those turn a body by themselves.
          // And not when the ball is behind them, at the glass, or once they walk to their partner because the point is clearly theirs.
          if (t > overFor(f, seat) || f.strokes.some((q) => q.hitter === seat && t > q.at - 1.2 && t < q.at + 0.9) || cue.small! < 1 || (seat < 2 ? y < -cue.z : y > -cue.z) || Math.hypot(cue.vx, cue.vz) > FOOTWORK.from) return;
          if (Math.abs(cue.vx) > 1 && Math.abs(cue.vx) > 1.5 * Math.abs(cue.vz)) turned.push(Math.abs(wrap(puppet.turn)));
        });
      }
    }
    expect(turned.length).toBeGreaterThan(200);
    turned.sort((a, b) => a - b);
    expect(turned[Math.floor(0.95 * turned.length)]!, `of ${turned.length}`).toBeLessThan(0.8);
  });

  // Somebody who is known for it can be quick on their feet at any level.
  test('and weak players walk as they did', () => {
    for (const f of films(7, 3, true)) for (let t = 1; t < f.over!.at; t += 0.2) for (let seat = 0; seat < 4; seat++) expect(shuffles(f, seat, t)).toBe(0);
  });
});
