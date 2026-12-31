/** A ball that has passed somebody, and that they still play off their own back glass. */
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { bodyOf, dress } from '../src/data/cast.ts';
import { newFilm, shoot } from '../src/match/film.ts';
import { chancesOf, plainChoice, shotsAt, waysOf, worthWaiting } from '../src/match/options.ts';
import { Session, newSave } from '../src/match/session.ts';
import { BEHIND, Contact, KINDS, Kind, findContacts, placeFor } from '../src/sim/contact.ts';
import { contextOf, playBy } from '../src/sim/context.ts';
import { HALF_LENGTH, facing, teamOf } from '../src/sim/court.ts';
import { NOW, Rules } from '../src/sim/craft.ts';
import { STRETCH, legsOf, type Body } from '../src/sim/movement.ts';
import { Flight, NORMAL_CONDITIONS, physicsOf, simulate } from '../src/sim/physics.ts';
import { makePlayer, mindOf } from '../src/sim/players.ts';
import { decide } from '../src/sim/policy.ts';
import { Rally, newChoice, type Choice } from '../src/sim/rally.ts';
import { Rng } from '../src/sim/rng.ts';
import { besideGlass, gauge } from '../src/sim/shots.ts';
import { Troupe } from '../src/view/troupe.ts';
import type { Step } from '../src/view/between.ts';
import { setupFor } from './helpers.ts';
import './on-disk.ts';

const context = (seed: number, rating: number): ReturnType<typeof contextOf> => {
  const p = (k: number) => makePlayer({ id: `b${seed}-${k}`, rating });
  return contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf);
};

/** Moments in rallies of one level in which somebody has been passed and can still boast it. */
function passed(rating: number, count: number, rules: Rules = NOW): Rally[] {
  const out: Rally[] = [];
  for (let seed = 1; out.length < count && seed < 4000; seed++) {
    const ctx = context(seed, rating);
    if (rules !== NOW) playBy(ctx, rules);
    const r = new Rally(ctx).start(seed, seed % 4, seed % 2 === 0);
    while (!r.over) {
      if (r.contacts[Kind.Behind]!.ok) out.push(new Rally(r.ctx).copyFrom(r));
      r.play(decide(r, newChoice()));
    }
  }
  return out;
}
const good = passed(0, 240);
/** Nothing else than the boast, or something between the legs for whoever has the flair. */
const only = (r: Rally): boolean => r.contacts.every((c, k) => k === Kind.Behind || k === Kind.Legs || !c.ok);
/** A smash that has only just bounced, and no ball that somebody ran after. Nobody boasts those any more, only in points from before `Rules.Braced`. */
const hard = (r: Rally): boolean => r.contacts[Kind.Behind]!.speed > 12;
/** Off one of the two glasses: a ball that is close to the one beside them can go off that one too. */
const OFF_GLASS = ['boast', 'sidewall'];

describe('a ball that has passed somebody', () => {
  const ph = physicsOf(NORMAL_CONDITIONS);
  const out = Array.from({ length: KINDS + 1 }, () => new Contact());
  const legs = legsOf(makePlayer({ id: 'legs', rating: 2 }).attributes);
  /** A drive past somebody at the net, that bounces six metres from it and goes on to the glass. */
  const drive = simulate(new Flight(), ph, 0, { x: 0, y: -3, z: 1.2, vx: 0, vy: 13, vz: 1, wx: 0, wy: 0, wz: 0 }, new Rng(1));
  const from = (x: number, y: number, delay = 0.25): Body => ({ x, y, vx: 0, vy: 0, delay, tx: x, ty: y, since: 0 });
  const find = (b: Body, f = drive): boolean => {
    findContacts(f, 1, b, legs, false, 0, 1, out);
    return out[Kind.Behind]!.ok;
  };

  test('can be boasted from further away than it can be played in any other way', () => {
    let most = 0;
    let other = 0;
    for (let x = 0; x < 6; x += 0.05) {
      if (find(from(x, 5))) most = x;
      if (out.some((c, k) => k !== Kind.Behind && c.ok)) other = x;
    }
    expect(most).toBeGreaterThan(other + 0.2);
    expect(most).toBeLessThan(other + 2 * BEHIND.reach + 0.05);
  });

  test('is not there for whoever can play it at ease, or never gets to it', () => {
    expect(find(from(0, 8, 0))).toBe(false);
    expect(out.some((c) => c.ok && c.comfort > BEHIND.enough)).toBe(true);
    expect(find(from(4.5, 1))).toBe(false);
  });

  test('was lost in points from before', () => {
    expect(NOW).toBeGreaterThanOrEqual(Rules.Rescue);
    const old = context(1, 0);
    expect(old.physics.rescues).toBe(true);
    playBy(old, Rules.Spring);
    expect(old.physics.rescues).toBe(false);
    const f = simulate(new Flight(), old.physics, 0, { x: 0, y: -3, z: 1.2, vx: 0, vy: 13, vz: 1, wx: 0, wy: 0, wz: 0 }, new Rng(1));
    for (let x = 0; x < 6; x += 0.25) expect(find(from(x, 5), f)).toBe(false);
  });

  test('is behind them, between them and their own glass, and close enough for a racket', () => {
    expect(good.length).toBeGreaterThanOrEqual(90);
    for (const r of good) {
      const c = r.contacts[Kind.Behind]!;
      const own = -facing(teamOf(r.hitter));
      const b = r.bodies[r.hitter]!;
      expect(c.y * own).toBeGreaterThan(b.y * own + 0.5);
      expect(c.y * own).toBeGreaterThan(BEHIND.from);
      expect(c.y * own).toBeLessThan(HALF_LENGTH - BEHIND.glass + 0.01);
      const { legs } = r.ctx.seats[r.hitter]!;
      const [x, y] = placeFor(b, legs, c);
      // And a last long step further for whoever needs one.
      expect(Math.hypot(c.x - x, c.y - y)).toBeLessThan(STRETCH + BEHIND.reach + BEHIND.lunge * legs.lunge * c.lunge + 0.01);
    }
  });

  test('costs accuracy when it comes as hard as a smash, and only then', () => {
    let fast = 0;
    for (const r of passed(0, 240, Rules.Astray)) {
      const { player } = r.ctx.seats[r.hitter]!;
      const c = r.contacts[Kind.Behind]!;
      const trouble = (rules: Rules): number => {
        const same = new Contact();
        same.copy(c);
        return gauge(player, same, rules).trouble;
      };
      const [before, now] = [trouble(Rules.Tap), trouble(NOW)];
      if (c.speed > 12) {
        fast++;
        expect(now).toBeGreaterThan(before * 1.2);
      } else if (c.speed < 9) expect(now).toBeCloseTo(before, 9);
    }
    expect(fast).toBeGreaterThan(20);
  });

  test('can only be boasted, and mostly comes back over the net when somebody good does it', () => {
    // Enough of them for the shares below: 14 balls say nothing about 10 in 100.
    const many = passed(0, 2500, Rules.Astray);
    const tried = passed(0, 2100).filter(only);
    expect(tried.length).toBeGreaterThan(250);
    const back = (list: readonly Rally[]): number => {
      let n = 0;
      for (const r of list) {
        const ch = decide(r, newChoice());
        expect(ch.contact).toBe(Kind.Behind);
        expect(OFF_GLASS).toContain(ch.shot);
        const next = new Rally(r.ctx).copyFrom(r);
        const { hitter } = next;
        next.play(ch);
        if (!next.over || next.winner === teamOf(hitter)) n++;
      }
      return n / list.length;
    };
    const best = back(tried);
    expect(best).toBeGreaterThan(0.7);
    // Right after a smash there is still the chance, but less of it: 58 in 100 over 8000 points and 78 for the others.
    const smashed = many.filter((r) => only(r) && hard(r));
    expect(smashed.length).toBeGreaterThan(20);
    expect(back(smashed)).toBeLessThan(best - 0.1);
    expect(back(smashed)).toBeGreaterThan(0.15);
    expect(back(passed(7, 240).filter((r) => only(r)))).toBeLessThan(best - 0.15);
  });
});

describe('on my screen', () => {
  test('I always get the choice, and it is the first thing that comes to mind only when there is nothing else', () => {
    for (const r of good) {
      const ways = waysOf(r);
      const way = ways.find((w) => w.kind === Kind.Behind)!;
      // And off the glass beside them, when it is close to that.
      expect(way.shots).toEqual(besideGlass(way.contact) ? ['boast', 'sidewall'] : ['boast']);
      const chance = chancesOf(r).find((c) => c.ways.some((w) => w.kind === Kind.Behind))!;
      expect(way.contact.t).toBeGreaterThanOrEqual(chance.from);
      if (!only(r)) {
        // One that they get to with nothing to spare is as good as nothing.
        if (r.contacts.every((c) => !c.ok || c.kind >= Kind.Behind || c.comfort < 0.01)) continue;
        expect(plainChoice(r).shot).not.toBe('boast');
        const others = chance.ways.filter((w) => w.kind !== Kind.Behind && w.contact.comfort >= 0.01);
        // Off the glass there is a boast of its own among the rest.
        if (others.length && !others.some((w) => w.shots.includes('boast'))) expect(shotsAt([...others, way]).filter((s) => s !== 'tweener' && s !== 'sidewall').at(-1)).toBe('boast');
        continue;
      }
      expect(worthWaiting(chancesOf(r))).toHaveLength(1);
      const ch = plainChoice(r);
      expect([ch.contact, ch.shot]).toEqual([Kind.Behind, 'boast']);
    }
  });

  test('time stands still for it in a match, and what I play then is played', () => {
    let stops = 0;
    for (let seed = 1; stops < 3 && seed < 30; seed++) {
      const s = new Session(newSave(setupFor(seed, 0), 0));
      for (s.skip(); !s.over && stops < 3; s.skip()) {
        s.begin();
        while (s.moment().kind !== 'done') {
          if (s.moment().kind !== 'shot') {
            s.run();
            continue;
          }
          const ch: Choice = plainChoice(s.rally!);
          s.play({ ...ch, px: NaN, py: NaN });
          if (ch.contact !== Kind.Behind) continue;
          stops++;
          expect(s.film!.strokes.some((x) => x.hitter === 0 && x.shot === 'boast' && x.contact.kind === Kind.Behind)).toBe(true);
        }
        s.finish();
      }
    }
    // The last point may have had more than one.
    expect(stops).toBeGreaterThanOrEqual(3);
  });

  test('the body gets there with a lunge and not with a jump', () => {
    const troupe = new Troupe();
    troupe.cast(['a', 'b', 'c', 'd'].map((id, i) => dress(id, bodyOf(id), i < 2)), [false, true, false, true], () => ({ group: new THREE.Group(), leave: () => {} }));
    const ball = { x: 0, y: 1, z: 0 };
    let boasts = 0;
    for (let seed = 1; boasts < 8 && seed < 400; seed++) {
      const r = new Rally(context(seed, 0)).start(seed, seed % 4, seed % 2 === 0);
      r.history = [];
      const film = newFilm(r);
      while (!r.over) shoot(film, r, decide(r, newChoice()));
      for (const s of film.strokes) {
        if (s.contact.kind !== Kind.Behind) continue;
        boasts++;
        let was: Step | null = null;
        for (let t = s.at - 0.8; t < s.at + 0.6; t += 1 / 60) {
          troupe.update(film, t, 1 / 60, ball);
          const p: Step = { ...troupe.steps()[s.hitter]! };
          if (was && t > s.at - 0.7) expect(Math.hypot(p.x - was.x, p.z - was.z) * 60).toBeLessThan(11);
          was = p;
        }
      }
    }
    expect(boasts).toBeGreaterThanOrEqual(8);
  });
});
