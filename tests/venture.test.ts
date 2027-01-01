/** One of the pair that smashed walks out of the court for a tap out before it is hit: `VENTURE`. */
import { describe, expect, test } from 'vitest';
import { newFilm, overFor, place, shoot, type Film } from '../src/match/film.ts';
import { listed } from '../src/match/options.ts';
import { takenBy } from '../src/match/read.ts';
import { Session, newSave } from '../src/match/session.ts';
import { Kind } from '../src/sim/contact.ts';
import { contextOf, playBy } from '../src/sim/context.ts';
import { facing, partnerOf, teamOf } from '../src/sim/court.ts';
import { Rules } from '../src/sim/craft.ts';
import { bodyAt, isOutside, type Spot } from '../src/sim/movement.ts';
import { makePlayer, mindOf } from '../src/sim/players.ts';
import { decide, estimate } from '../src/sim/policy.ts';
import { previewShot } from '../src/sim/preview.ts';
import { Rally, newChoice, type Choice } from '../src/sim/rally.ts';
import { tapAim } from '../src/sim/shots.ts';
import { dashesOf } from '../src/view/dash.ts';
import { setupFor } from './helpers.ts';

const spot = (): Spot => ({ x: 0, y: 0, vx: 0, vy: 0 });
const context = (seed: number, rating: number): ReturnType<typeof contextOf> => {
  const p = (k: number) => makePlayer({ id: `w${seed}-${k}`, rating });
  return contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf);
};
/** Who of the pair that has just hit is on the way out of the court, or -1. */
const goer = (r: Rally): number => r.later.findIndex((b) => b !== null && isOutside(b.tx));

interface Moment {
  /** Just before the smash is caught, with what whoever catches it does. */
  r: Rally;
  ch: Choice;
  goes: number;
  /** Somebody gets it back. */
  back: boolean;
}
/** Rallies between equals, at every smash that somebody can catch well at the net. */
function caught(rating: number, seeds: number, rules: Rules | null = null): Moment[] {
  const all: Moment[] = [];
  for (let seed = 1; seed <= seeds; seed++) {
    const ctx = context(seed, rating);
    if (rules !== null) playBy(ctx, rules);
    const r = new Rally(ctx).start(seed, seed % 4, seed % 2 === 0);
    while (!r.over) {
      const ch = decide(r, newChoice());
      const c = r.contacts[Kind.Leap]!;
      const m = c.ok && !c.barely && !r.contacts[Kind.Serve]!.ok && ch.contact === Kind.Leap ? { r: new Rally(ctx).copyFrom(r), ch: { ...ch }, goes: goer(r) } : null;
      r.play(ch);
      if (m) all.push({ ...m, back: !r.over });
    }
  }
  return all;
}
const best = caught(0, 4000);
const taps = best.filter((m) => m.ch.shot === 'tapout');
const share = <T>(all: readonly T[], what: (q: T) => boolean): number => all.filter(what).length / all.length;
/** Whether this tap goes to the side on which somebody is on the way out. */
const toThem = ({ r, ch, goes }: Moment): boolean => (ch.tx - r.contacts[Kind.Leap]!.x) * r.later[goes]!.tx > 0;

describe('a smash that is about to be tapped out', () => {
  test('sends one of the two who hit it out through the gate on that side, and the other one covers the court', () => {
    const gone = best.filter((m) => m.goes >= 0);
    // Over 16,000 rallies 80 in 100, in these 70.
    expect(gone.length / best.length).toBeGreaterThan(0.6);
    for (const { r, goes } of gone) {
      const c = r.contacts[Kind.Leap]!;
      expect(teamOf(goes)).not.toBe(teamOf(r.hitter));
      const [out, stays] = [r.later[goes]!, r.later[partnerOf(goes)]!];
      expect(out.tx * (c.x || 1)).toBeGreaterThan(0);
      expect(out.ty * facing(teamOf(goes))).toBeLessThan(0);
      expect(isOutside(stays.tx)).toBe(false);
      // Nobody knows it before the ball has been to the glass.
      expect(out.since).toBeGreaterThan(0.25);
      expect(out.since).toBeLessThan(c.t - 0.3);
    }
    // They are through the gate when it is tapped, or nearly.
    expect(share(gone, ({ r, goes }) => bodyAt(r.later[goes]!, r.ctx.seats[goes]!.legs, r.contacts[Kind.Leap]!.t, spot()).out === true)).toBeGreaterThan(0.8);
  });

  test('comes back a lot more often than before, and still not most of the time', () => {
    const now = taps.filter((m) => m.goes >= 0);
    expect(share(now, (m) => m.back)).toBeGreaterThan(0.25);
    expect(share(now, (m) => m.back)).toBeLessThan(0.65);
    // To that side they mostly get to it.
    expect(share(now.filter(toThem), (m) => m.back)).toBeGreaterThan(0.5);
    const before = caught(0, 2000, Rules.Surer).filter((m) => m.ch.shot === 'tapout');
    expect(before.length).toBeGreaterThan(50);
    expect(before.every((m) => m.goes < 0)).toBe(true);
    expect(share(before, (m) => m.back)).toBeLessThan(0.1);
  });

  test('is sometimes tapped to the other side, by whoever sees that they go', () => {
    const now = taps.filter((m) => m.goes >= 0);
    expect(share(now, (m) => !toThem(m))).toBeGreaterThan(0.2);
    expect(share(now, (m) => !toThem(m))).toBeLessThan(0.7);
    const middle = now.filter(({ r }) => Math.abs(r.contacts[Kind.Leap]!.x) < 2);
    expect(middle.length).toBeGreaterThan(40);
    const worth = ({ r, ch }: Moment, way: 1 | -1): number => {
      const [tx, ty] = tapAim(r.contacts[Kind.Leap]!, way);
      return estimate(r, { ...ch, tx, ty });
    };
    expect(share(middle, (m) => worth(m, -1) > worth(m, 1))).toBeGreaterThan(0.9);
    // And whoever plays by hand reads who is waiting for it there.
    const told = middle.filter(({ r, ch }) => {
      const [tx, ty] = tapAim(r.contacts[Kind.Leap]!);
      const near = { ...ch, tx, ty };
      const take = takenBy(r, near, previewShot(r, near).flight);
      return take !== null && isOutside(take.contact.x);
    });
    expect(told.length / middle.length).toBeGreaterThan(0.5);
  });

  test('the better they are, the more often they think of it', () => {
    const good = caught(3, 4000);
    expect(good.length).toBeGreaterThan(40);
    const often = share(good, (m) => m.goes >= 0);
    expect(often).toBeGreaterThan(0.3);
    expect(often).toBeLessThan(share(best, (m) => m.goes >= 0));
  });
});

describe('on the screen', () => {
  const films: { film: Film; k: number; seat: number }[] = [];
  for (let seed = 1; films.length < 60; seed++) {
    const r = new Rally(context(seed, 0)).start(seed, seed % 4, seed % 2 === 0);
    r.history = [];
    const film = newFilm(r);
    const went: { k: number; seat: number }[] = [];
    while (!r.over) {
      shoot(film, r, decide(r, newChoice()));
      if (!r.over && goer(r) >= 0) went.push({ k: film.strokes.length - 1, seat: goer(r) });
    }
    for (const q of went) films.push({ film, ...q });
  }

  test('they run out in one go, without a jump, and on from there when it is tapped', () => {
    let hits = 0;
    for (const { film, k, seat } of films) {
      const [smash, tap, next] = [film.strokes[k]!, film.strokes[k + 1]!, film.strokes[k + 2]];
      const until = next ? next.at : tap.at + tap.path.dead;
      const at = (t: number) => {
        const { x, y } = place(film, seat, t, spot());
        return { x, z: -y };
      };
      const runs = dashesOf(film, seat, at, film.strokes.filter((s) => s.hitter === seat).map((s) => s.at));
      const drawn = (t: number) => runs.findLast((d) => t >= d.from && t <= d.to)?.at(t) ?? at(t);
      let was = drawn(smash.at + 0.3);
      for (let t = smash.at + 0.3; t < until; t += 1 / 60) {
        const now = drawn(t);
        expect(Math.hypot(now.x - was.x, now.z - was.z) * 60).toBeLessThan(9.5);
        was = now;
      }
      if (next?.hitter === seat && next.contact.kind === Kind.Outside) {
        hits++;
        // Nobody knows where it will come down before it is hit.
        expect(runs.some((d) => d.from < tap.at - 0.01 && d.to > tap.at + 0.01)).toBe(false);
      }
    }
    expect(hits).toBeGreaterThan(15);
  });

  test('nor do they jump when they are in the gate at the very moment that it is tapped', () => {
    // In this point the first run was still going then, while the next one had begun.
    const ctx = context(17502, 0);
    playBy(ctx, Rules.Flow);
    const r = new Rally(ctx).start(17502, 2, true);
    r.history = [];
    const film = newFilm(r);
    while (!r.over) shoot(film, r, decide(r, newChoice()));
    for (const seat of [0, 1, 2, 3]) {
      const runs = dashesOf(film, seat, (t) => ({ x: place(film, seat, t, spot()).x, z: -place(film, seat, t, spot()).y }), film.strokes.filter((s) => s.hitter === seat).map((s) => s.at));
      runs.slice(1).forEach((d, i) => expect(d.from).toBeGreaterThanOrEqual(runs[i]!.to - 1e-6));
    }
  });

  test('whoever tapped it only celebrates early when nobody is out there for it', () => {
    let [waits, glad] = [0, 0];
    for (const { film, k, seat } of films) {
      const tap = film.strokes[k + 1]!;
      if (tap !== film.strokes.at(-1) || tap.shot !== 'tapout' || !tap.path.out) continue;
      const early = overFor(film, tap.hitter) < film.over!.at;
      if (place(film, seat, tap.at + tap.path.out.t, spot()).x * tap.path.out.x > 0) {
        waits++;
        expect(early).toBe(false);
      } else if (early) glad++;
    }
    expect(waits).toBeGreaterThan(3);
    expect(glad).toBeGreaterThan(3);
  });

  test('my own player goes as well, to a circle outside the court', () => {
    let [asked, there] = [0, 0];
    for (let seed = 1; seed <= 200 && asked < 2; seed++) {
      const s = new Session(newSave(setupFor(seed, 0), 0));
      for (;;) {
        s.skip();
        if (s.over) break;
        s.begin();
        let t = 0;
        let seen = 0;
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
          if (to?.out && last && last.contact.kind === Kind.Leap && last.at - t < 1 / 60 && last.at !== seen) {
            asked++;
            seen = last.at;
            expect(isOutside(to.x)).toBe(true);
            const me = place(s.film!, 0, t, spot());
            if (Math.abs(me.x) > 4.4) there++;
          }
          s.tick(t);
        }
        s.finish();
      }
    }
    expect(asked).toBeGreaterThan(1);
    // Until they set off I go to my usual place, so now and then I have a little further to go than a computer player, and am only just at the gate.
    expect(there).toBeGreaterThan(0);
  });
});
