/** A ball that has passed somebody with flair, and that they hit between their legs, back over the net. */
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { bodyOf, dress } from '../src/data/cast.ts';
import { newFilm, shoot } from '../src/match/film.ts';
import { chancesOf, plainChoice, plainTarget, shotsAt, waysOf, withSpot } from '../src/match/options.ts';
import { momentsOf } from '../src/match/replay.ts';
import { Session, newSave } from '../src/match/session.ts';
import { BEHIND, Kind, LEGS, placeFor } from '../src/sim/contact.ts';
import { contextOf, playBy } from '../src/sim/context.ts';
import { HALF_LENGTH, HALF_WIDTH, facing, teamOf } from '../src/sim/court.ts';
import { NOW, Rules } from '../src/sim/craft.ts';
import { flairIn, makePlayer, mindOf } from '../src/sim/players.ts';
import { decide } from '../src/sim/policy.ts';
import { Rally, newChoice, type Choice } from '../src/sim/rally.ts';
import { legalShots } from '../src/sim/shots.ts';
import type { MatchSetup } from '../src/sim/match.ts';
import { PLAINLY } from '../src/sim/traits.ts';
import type { SimPlayer, Style } from '../src/sim/types.ts';
import type { Step } from '../src/view/between.ts';
import { Troupe } from '../src/view/troupe.ts';
import { setupFor } from './helpers.ts';
import './on-disk.ts';

const context = (seed: number, rating: number, style: Style): ReturnType<typeof contextOf> => {
  const p = (k: number): SimPlayer => makePlayer({ id: `l${seed}-${k}`, rating, style, traits: PLAINLY[style] });
  return contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf);
};

/** Moments in rallies in which somebody can do it. */
function moments(rating: number, count: number, style: Style = 'magician', points = 6000, rules: Rules = NOW): Rally[] {
  const out: Rally[] = [];
  for (let seed = 1; out.length < count && seed < points; seed++) {
    const ctx = context(seed, rating, style);
    playBy(ctx, rules);
    const r = new Rally(ctx).start(seed, seed % 4, seed % 2 === 0);
    while (!r.over) {
      if (r.contacts[Kind.Legs]!.ok) out.push(new Rally(r.ctx).copyFrom(r));
      r.play(decide(r, newChoice()));
    }
  }
  return out;
}
const good = moments(0, 120);
/** This ball between the legs, deep through the middle. */
const legged = (r: Rally): Choice => {
  const [tx, ty] = plainTarget(r, Kind.Legs, 'tweener');
  return withSpot(r, { contact: Kind.Legs, shot: 'tweener', risk: 'normal', power: 0, spin: 0, tx, ty, px: NaN, py: NaN });
};

describe('a ball between the legs', () => {
  test('is only for a low ball that has passed them, with a boast as the way out', () => {
    expect(good.length).toBeGreaterThanOrEqual(120);
    for (const r of good) {
      const c = r.contacts[Kind.Legs]!;
      const own = -facing(teamOf(r.hitter));
      const b = r.bodies[r.hitter]!;
      expect(r.contacts[Kind.Behind]!.ok).toBe(true);
      expect(r.contacts.every((o, k) => k >= Kind.Behind || !o.ok || o.comfort <= BEHIND.enough)).toBe(true);
      expect(c.y * own).toBeGreaterThan(Math.max(BEHIND.from, b.y * own + LEGS.past) - 0.01);
      expect(c.y * own).toBeLessThan(HALF_LENGTH - LEGS.glass + 0.01);
      expect(Math.abs(c.x)).toBeLessThan(HALF_WIDTH - LEGS.side + 0.01);
      expect(c.z).toBeGreaterThan(LEGS.low - 0.01);
      expect(c.z).toBeLessThan(LEGS.high + 0.01);
      expect(Math.hypot(c.vx, c.vy, c.vz)).toBeLessThan(LEGS.fast + 0.01);
      expect(legalShots(c, r.isReturn).map((s) => s.name)).toEqual(['tweener']);
      // They stand over it, or nearly.
      const [x, y] = placeFor(b, r.ctx.seats[r.hitter]!.legs, c);
      expect(Math.hypot(c.x - x, c.y - y)).toBeLessThan(LEGS.reach + 0.01);
    }
  });

  test('is no answer to a hard ball at the feet, and never right in front of the glass', () => {
    const old = moments(0, 200, 'magician', 6000, Rules.Tap);
    const hard = old.filter((r) => Math.hypot(r.contacts[Kind.Legs]!.vx, r.contacts[Kind.Legs]!.vy, r.contacts[Kind.Legs]!.vz) > LEGS.fast);
    const near = old.filter((r) => Math.abs(r.contacts[Kind.Legs]!.y) > HALF_LENGTH - LEGS.glass);
    expect(hard.length).toBeGreaterThan(0);
    expect(near.length).toBeGreaterThan(0);
    // It was hardly a chase: the ball was there right after the smash.
    const mean = (list: readonly Rally[]): number => list.reduce((n, r) => n + r.contacts[Kind.Legs]!.t, 0) / list.length;
    expect(mean(hard)).toBeLessThan(mean(good) / 2);
  });

  test('is not for whoever has no flair', () => {
    expect(flairIn(makePlayer({ id: 'x', rating: 0, traits: ['flair'] }))).toBeGreaterThan(0.5);
    const plain = moments(0, 1, 'exTennis', 300);
    for (const r of plain) expect(flairIn(r.ctx.seats[r.hitter]!.player)).toBeGreaterThan(0);
    for (const r of good) expect(r.ctx.seats[r.hitter]!.legs.showy).toBe(flairIn(r.ctx.seats[r.hitter]!.player));
  });

  test('was not there in points from before', () => {
    expect(NOW).toBeGreaterThanOrEqual(Rules.Legs);
    const old = context(1, 0, 'magician');
    expect(old.seats.every((s) => s.legs.showy > 0)).toBe(true);
    playBy(old, Rules.IntoNet);
    expect(old.seats.every((s) => s.legs.showy === 0)).toBe(true);
    playBy(old, NOW);
    expect(old.seats.every((s) => s.legs.showy > 0)).toBe(true);
  });

  test('the bots do it now and then, and the same ball always gets the same answer', () => {
    let did = 0;
    for (const r of good) {
      const ch = decide(r, newChoice());
      expect(ch.contact === Kind.Legs).toBe(ch.shot === 'tweener');
      expect(decide(new Rally(r.ctx).copyFrom(r), newChoice()).shot).toBe(ch.shot);
      if (ch.shot === 'tweener') did++;
    }
    expect(did / good.length).toBeGreaterThan(0.2);
    expect(did / good.length).toBeLessThan(0.75);
  });

  test('goes straight back over the net, more often the better they are', () => {
    const back = (list: readonly Rally[]): number => {
      let n = 0;
      for (const r of list) {
        const next = new Rally(r.ctx).copyFrom(r);
        next.play(legged(next));
        if (!next.over || next.winner === teamOf(r.hitter)) n++;
      }
      return n / list.length;
    };
    const best = back(good);
    expect(best).toBeGreaterThan(0.65);
    expect(back(moments(7, 60))).toBeLessThan(best - 0.15);
  });
});

describe('on my screen', () => {
  const mine = (seed: number, style: Style): MatchSetup => {
    const setup = setupFor(seed, 0);
    const [me, mate] = setup.pairs[0].players;
    return { ...setup, pairs: [{ ...setup.pairs[0], players: [makePlayer({ id: me.id, name: me.name, rating: 0, side: 'left', style, traits: PLAINLY[style] }), mate] }, setup.pairs[1]] };
  };

  test('it is on the list next to the boast, and never the first idea', () => {
    for (const r of good) {
      const way = waysOf(r).find((w) => w.kind === Kind.Legs)!;
      expect(way.shots).toEqual(['tweener']);
      expect(plainChoice(r).shot).not.toBe('tweener');
      const chance = chancesOf(r).find((c) => c.ways.includes(way) || c.ways.some((w) => w.kind === Kind.Legs))!;
      expect(way.contact.t).toBeGreaterThanOrEqual(chance.from);
      // Once in 700 times a boast is even harder, off the back glass or off the side, and stands behind it. And so does a ball between the legs with the face to the net.
      const shots = shotsAt(chance.ways);
      expect(shots).toContain('tweener');
      expect(['boast', 'sidewall', 'front']).toEqual(expect.arrayContaining(shots.slice(shots.indexOf('tweener') + 1)));
    }
  });

  test('when I pick it, it is played, and it comes back in the replay', () => {
    let played = 0;
    for (let seed = 1; played < 3 && seed < 120; seed++) {
      const s = new Session(newSave(mine(seed, 'magician'), 0));
      for (s.skip(); !s.over && played < 3; s.skip()) {
        s.begin();
        while (s.moment().kind !== 'done') {
          if (s.moment().kind !== 'shot') {
            s.run();
            continue;
          }
          const r = s.rally!;
          const can = r.contacts[Kind.Legs]!.ok;
          s.play({ ...(can ? legged(r) : plainChoice(r)), px: NaN, py: NaN });
          if (!can) continue;
          played++;
          const i = s.film!.strokes.findLastIndex((x) => x.hitter === 0);
          expect(s.film!.strokes[i]).toMatchObject({ shot: 'tweener', trick: 'tweener' });
          expect(momentsOf(s.film!)).toContainEqual({ stroke: i, outside: false });
        }
        s.finish();
      }
    }
    // Two in one point is possible.
    expect(played).toBeGreaterThanOrEqual(3);
  });

  test('the body gets over the ball with a long step and not with a jump', () => {
    const troupe = new Troupe();
    troupe.cast(['a', 'b', 'c', 'd'].map((id, i) => dress(id, bodyOf(id), i < 2)), [false, true, false, true], () => ({ group: new THREE.Group(), leave: () => {} }));
    const ball = { x: 0, y: 1, z: 0 };
    let n = 0;
    for (let seed = 1; n < 12 && seed < 2000; seed++) {
      const r = new Rally(context(seed, seed % 2 ? 0 : 5, 'magician')).start(seed, seed % 4, seed % 2 === 0);
      r.history = [];
      const film = newFilm(r);
      while (!r.over) shoot(film, r, decide(r, newChoice()));
      for (const s of film.strokes) {
        if (s.shot !== 'tweener') continue;
        n++;
        let was: Step | null = null;
        for (let t = s.at - 0.8; t < s.at + 0.6; t += 1 / 60) {
          troupe.update(film, t, 1 / 60, ball);
          const p: Step = { ...troupe.steps()[s.hitter]! };
          if (was && t > s.at - 0.7) expect(Math.hypot(p.x - was.x, p.z - was.z) * 60).toBeLessThan(11);
          was = p;
          if (Math.abs(t - s.at) < 1 / 120) expect(Math.hypot(p.x - s.contact.x, p.z + s.contact.y)).toBeLessThan(0.25);
        }
      }
    }
    expect(n).toBeGreaterThanOrEqual(12);
  });
});
