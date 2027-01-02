/** Somebody throws themselves at a ball that is too far even for a last long step, and a ball between the legs with the face to the net (`Rules.Thrown`): who does it, what comes of it, and what it looks like. */
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { bodyOf, dress } from '../src/data/cast.ts';
import { hurrySays } from '../src/match/explain.ts';
import { ballAt, newFilm, place, shoot, standsAgain, tryOf, type Film } from '../src/match/film.ts';
import { describeContact, diveOnly, feelOf, plainTarget, shotsAt, waysOf, withSpot } from '../src/match/options.ts';
import { isSafe } from '../src/match/read.ts';
import { momentName, momentsOf } from '../src/match/replay.ts';
import { DIVES, FRONT, Kind, ROLLS, type Contact } from '../src/sim/contact.ts';
import { contextOf, playBy } from '../src/sim/context.ts';
import { HALF_LENGTH, HALF_WIDTH, facing, partnerOf, teamOf } from '../src/sim/court.ts';
import { CRAFT, NOW, Rules } from '../src/sim/craft.ts';
import { makePlayer, mindOf, plainPlayer } from '../src/sim/players.ts';
import { decide } from '../src/sim/policy.ts';
import { Rally, newChoice, recoverDelay, type Choice } from '../src/sim/rally.ts';
import { SHOT_SPECS, legalShots, paceOf, spreadFactor, strokeOf } from '../src/sim/shots.ts';
import { legsOf, setOff, type Spot } from '../src/sim/movement.ts';
import type { SimPlayer } from '../src/sim/types.ts';
import { B } from '../src/view/figure.ts';
import { fiveOf } from '../src/view/five.ts';
import { toScene } from '../src/view/space.ts';
import { Troupe, passing } from '../src/view/troupe.ts';
import './on-disk.ts';

/** Points between computer players who all have this trait, with every ball that is played in them. */
function points(rating: number, count: number, traits: SimPlayer['traits'], each: (r: Rally, c: Contact, ch: Choice) => void = () => {}, rules: Rules = NOW): Film[] {
  return Array.from({ length: count }, (_, seed) => {
    const p = (k: number): SimPlayer => makePlayer({ id: `t${seed}-${k}`, rating, traits });
    const ctx = contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf);
    if (rules !== NOW) playBy(ctx, rules);
    const r = new Rally(ctx).start(seed, seed % 4, seed % 2 === 0);
    r.history = [];
    const film = newFilm(r);
    film.left = [seed % 3 === 0, false, seed % 2 === 0, false];
    while (!r.over) {
      const ch = decide(r, newChoice());
      each(r, r.contacts[ch.contact]!, ch);
      shoot(film, r, ch);
    }
    return film;
  });
}
interface Ball { r: Rally; c: Contact; ch: Choice }
const dived: Ball[] = [];
const fronted: Ball[] = [];
const offered: { r: Rally; c: Contact }[] = [];
const films = points(0, 5000, ['flair'], (r, c, ch) => {
  const copy = (list: Ball[]): void => { const q = new Rally(r.ctx).copyFrom(r); list.push({ r: q, c: q.contacts[ch.contact]!, ch: { ...ch } }); };
  if (c.dive > 0) copy(dived);
  if (c.kind === Kind.Front) copy(fronted);
  if (r.contacts[Kind.Front]!.ok && offered.length < 400) { const q = new Rally(r.ctx).copyFrom(r); offered.push({ r: q, c: q.contacts[Kind.Front]! }); }
});
const strokes = films.flatMap((film) => film.strokes.map((s, i) => ({ film, s, i })));

describe('a dive', () => {
  test('is only for a ball that nobody gets in another way, with room to lie down', () => {
    expect(dived.length).toBeGreaterThan(40);
    for (const { r, c } of dived) {
      expect(r.contacts.filter((o) => o.ok)).toEqual([c]);
      const own = -facing(teamOf(r.hitter));
      const b = r.bodies[r.hitter]!;
      expect(c.dive).toBeLessThanOrEqual(1);
      expect(c.lunge).toBe(1);
      expect(c.z).toBeGreaterThan(DIVES.low - 0.01);
      expect(c.z).toBeLessThan(DIVES.high + 0.01);
      expect(c.y * own).toBeGreaterThan(DIVES.net - 0.01);
      expect(c.y * own).toBeLessThan(HALF_LENGTH - DIVES.glass + 0.01);
      expect(Math.abs(c.x)).toBeLessThan(HALF_WIDTH - DIVES.side + 0.01);
      // Not backwards.
      expect((c.y - b.y) * own).toBeLessThan(DIVES.back * Math.hypot(c.x - b.x, c.y - b.y) + 0.01);
      for (const { name } of legalShots(c, false)) expect(['volley', 'lob', 'ground', 'boast']).toContain(name);
    }
  });

  test('gets good players the furthest, and tired ones less far', () => {
    const dive = (rating: number, tired = 0): number => legsOf(plainPlayer('a', rating).attributes, tired).dive;
    expect(dive(0)).toBeGreaterThan(0.75);
    expect(dive(0)).toBeGreaterThan(dive(4));
    expect(dive(4)).toBeGreaterThan(dive(8));
    expect(dive(0, 1)).toBeLessThan(0.75 * dive(0));
  });

  test('is a soft ball with little control, and it takes a while to get up', () => {
    const hit = { shot: 'ground', risk: 'normal', power: 1, spin: 0 } as const;
    for (const { r, c } of dived.filter(({ c }) => c.kind === Kind.Ground).slice(0, 10)) {
      const stroke = strokeOf(r.ctx.seats[r.hitter]!.skills, hit);
      expect(paceOf(stroke, c)).toBeLessThanOrEqual(CRAFT.dive.pace + 0.01);
      const step = Object.assign(Object.create(Object.getPrototypeOf(c)) as Contact, c, { dive: 0 });
      expect(recoverDelay(stroke, c)).toBeGreaterThan(recoverDelay(stroke, step) + 0.5);
      expect(spreadFactor(stroke, c, 1, 0, -7)).toBeGreaterThan(0);
    }
  });

  test('stays rare, mostly comes back, and seldom wins the point', () => {
    const all = strokes.filter(({ s }) => s.contact.dive > 0);
    const back = all.filter(({ film, s, i }) => i < film.strokes.length - 1 || film.over!.winner === teamOf(s.hitter));
    const won = all.filter(({ film, s }) => film.over!.winner === teamOf(s.hitter));
    expect(all.length / films.length).toBeLessThan(0.08);
    expect(back.length / all.length).toBeGreaterThan(0.45);
    expect(won.length / all.length).toBeLessThan(0.4);
    expect(won.length).toBeGreaterThan(0);
  });

  test('was not there before, and points from then have none', () => {
    for (const film of points(0, 60, ['flair'], (r, c) => expect([c.dive, r.contacts[Kind.Front]!.ok]).toEqual([0, false]), Rules.Skips)) expect(film.strokes.some((s) => s.shot === 'front')).toBe(false);
  });

  test('has words of its own', () => {
    for (const { r, c, ch } of dived.slice(0, 12)) {
      expect(feelOf(c)).toBe('In a dive');
      expect(hurrySays(r, ch)).toMatch(/dive/);
      expect(waysOf(r).length).toBe(1);
      // The list says so as well, and never that it is safe.
      expect(diveOnly(waysOf(r))).toBe(true);
      expect(isSafe(r, { ...ch, contact: c.kind })).toBe(false);
    }
    for (const { r } of fronted.slice(0, 12)) expect(diveOnly(waysOf(r))).toBe(false);
  });
});

describe('a ball between the legs with the face to the net', () => {
  test('comes at their feet, not too fast, and with room for the racket', () => {
    expect(offered.length).toBeGreaterThan(40);
    expect(offered.some(({ c }) => !c.bounced) && offered.some(({ c }) => c.bounced)).toBe(true);
    for (const { c } of offered) {
      expect(c.z).toBeGreaterThan(FRONT.low - 0.01);
      expect(c.z).toBeLessThan(FRONT.high + 0.01);
      expect(Math.abs(c.y)).toBeGreaterThan(FRONT.net - 0.01);
      expect(Math.abs(c.y)).toBeLessThan(HALF_LENGTH - FRONT.glass + 0.01);
      expect(Math.hypot(c.vx, c.vy, c.vz)).toBeLessThan(FRONT.fast + 0.01);
      expect(legalShots(c, false).map((s) => s.name)).toEqual(['front']);
    }
  });

  /** Metres that the path of the ball passes beside somebody who stands there. */
  const beside = (c: Contact, b: { x: number; y: number }): number => Math.abs((c.x - b.x) * c.vy - (c.y - b.y) * c.vx) / Math.hypot(c.vx, c.vy);

  test('comes straight at their legs: nobody runs or steps aside for it', () => {
    const { aside, steps, comes } = FRONT.astride;
    for (const { r, c } of offered) {
      const b = r.bodies[r.hitter]!;
      for (const from of [b, setOff(b, r.ctx.seats[r.hitter]!.legs, b.since + b.delay, { ...b })]) {
        expect(beside(c, from)).toBeLessThan(aside);
        expect(Math.hypot(c.x - from.x, c.y - from.y)).toBeLessThan(steps);
      }
      // And it comes at them: it doesn't drop in front of their feet.
      expect(Math.hypot(c.vx, c.vy)).toBeGreaterThan(comes);
      expect(Math.abs(c.vz)).toBeLessThan(Math.hypot(c.vx, c.vy));
      if (c.bounced) expect(c.vz).toBeGreaterThan(0);
    }
    // That is what it looks like as well: from the hit of the others until their own they hardly leave their place.
    const shown = strokes.filter(({ s }) => s.shot === 'front');
    expect(shown.length).toBeGreaterThan(8);
    for (const { film, s, i } of shown) {
      const before = film.strokes[i - 1]!;
      const spot = (t: number): Spot => place(film, s.hitter, t, { x: 0, y: 0, vx: 0, vy: 0 });
      const from = spot(before.at);
      const way = { x: s.contact.vy, y: -s.contact.vx };
      for (let t = before.at; t <= s.at; t += 1 / 30) {
        const at = spot(t);
        expect(Math.abs((at.x - from.x) * way.x + (at.y - from.y) * way.y) / Math.hypot(way.x, way.y)).toBeLessThan(0.9);
      }
    }
  });

  test('was for every ball that they could get over in time, and points from then still have those', () => {
    const far: number[] = [];
    points(0, 250, ['flair'], (r) => { const c = r.contacts[Kind.Front]!; if (c.ok) far.push(beside(c, r.bodies[r.hitter]!)); }, Rules.Braves);
    expect(far.length).toBeGreaterThan(20);
    expect(far.filter((m) => m > 1).length / far.length).toBeGreaterThan(0.7);
  });

  test('is not there for somebody who is steered to it either', () => {
    let [all, there, gone] = [0, 0, 0];
    let last: { r: Rally; ch: Choice } | null = null;
    points(4, 250, ['flair'], (r, _, ch) => {
      const was = last;
      last = { r: new Rally(r.ctx).copyFrom(r), ch: { ...ch } };
      if (!was || !r.contacts[Kind.Front]!.ok) return;
      // The same ball, and now somebody steers whoever it is for.
      const i = r.hitter;
      was.r.steerable = i;
      was.r.play(was.ch);
      const c = was.r.contacts[Kind.Front]!;
      if (was.r.hitter !== i || !c.ok) return;
      // Over the ball, as if they had stood `x` metres further to the side when it was hit.
      const from = (x: number): boolean => {
        const q = new Rally(r.ctx).copyFrom(was.r);
        q.bodies[i]!.x += x;
        q.bodies[i]!.delay = 0;
        q.steer(i, 0.02, c.x, c.y);
        return q.hitter === i && q.contacts[Kind.Front]!.ok;
      };
      all++;
      there += +from(0);
      gone += +!from(c.x > 0 ? -1.5 : 1.5);
    });
    expect(all).toBeGreaterThan(8);
    expect(there).toBeGreaterThan(0.8 * all);
    expect(gone).toBe(all);
  });

  test('is only for whoever has flair, and they do it now and then', () => {
    expect(fronted.length).toBeGreaterThan(8);
    expect(fronted.length / films.length).toBeLessThan(0.05);
    points(0, 60, ['blocker'], (r) => {
      const { showy, fronts } = r.ctx.seats[r.hitter]!.legs;
      expect(fronts).toBe(showy);
      if (r.contacts[Kind.Front]!.ok) expect(showy).toBeGreaterThan(0);
    });
  });

  test('surprises the others less than a drop shot does, and did more in its first hours', () => {
    const p = (k: number): SimPlayer => makePlayer({ id: `s-${k}`, rating: 0, traits: ['flair'] });
    const ctx = contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf);
    const read = (shot: 'front' | 'drop' | 'ground'): number => ctx.seats[0]!.skills.read[SHOT_SPECS[shot].id]!;
    const now = read('front');
    expect(now).toBeLessThan(read('drop'));
    expect(now).toBeGreaterThan(read('ground'));
    playBy(ctx, Rules.Knows);
    expect(read('front')).toBeGreaterThan(1.5 * now);
  });

  test('is one of my choices then', () => {
    for (const { r, c } of fronted.slice(0, 8)) {
      expect(describeContact(c)).toContain('ver the ball');
      const [tx, ty] = plainTarget(r, Kind.Front, 'front');
      const mine = withSpot(r, { contact: Kind.Front, shot: 'front', risk: 'normal', power: 0, spin: 0, tx, ty, px: NaN, py: NaN });
      expect(mine.ty * facing(teamOf(r.hitter))).toBeGreaterThan(0);
      expect(shotsAt(waysOf(r).filter((w) => w.kind === Kind.Front))).toEqual(['front']);
    }
  });
});

describe('rolling on over a shoulder after a dive', () => {
  const rolled = strokes.filter(({ s }) => s.contact.rolls);

  test('is for some of the dives: fast, along the net, with room behind the ball and nobody in the way', () => {
    const all = strokes.filter(({ s }) => s.contact.dive > 0).length;
    expect(rolled.length).toBeGreaterThan(8);
    expect(rolled.length).toBeLessThan(0.4 * all);
    for (const { s } of rolled) {
      const [c, was, now] = [s.contact, s.before[s.hitter]!, s.after[s.hitter]!];
      const mate = s.before[partnerOf(s.hitter)]!;
      const [dx, dy] = [c.x - was.x, c.y - was.y];
      expect(Math.abs(dy)).toBeLessThan((ROLLS.across + 0.05) * Math.hypot(dx, dy));
      // They come up on the other side of the ball, on their own half, and still have to get up first.
      expect(Math.hypot(now.x - c.x, now.y - c.y)).toBeCloseTo(ROLLS.past, 5);
      expect((now.x - c.x) * dx + (now.y - c.y) * dy).toBeGreaterThan(0);
      expect(Math.abs(now.x)).toBeLessThan(HALF_WIDTH - 0.7);
      expect(Math.abs(now.y)).toBeLessThan(HALF_LENGTH);
      expect(now.y * was.y).toBeGreaterThan(0);
      expect(Math.hypot(mate.x - now.x, mate.y - now.y)).toBeGreaterThan(ROLLS.mate);
      expect(now.delay).toBeGreaterThan(1.1);
    }
  });

  test('is not in points from before it, and a dive is the same ball with and without it', () => {
    expect(points(0, 300, ['flair'], () => {}, Rules.Slams).flatMap((f) => f.strokes).some((s) => s.contact.rolls)).toBe(false);
    for (const { r, ch } of dived.filter((d) => d.c.rolls)) {
      const [on, off] = [true, false].map((rolls) => {
        const q = new Rally(r.ctx).copyFrom(r);
        q.history = [];
        q.contacts[ch.contact]!.rolls = rolls;
        q.play({ ...ch });
        return q.history[0]!;
      });
      expect(on!.launch).toEqual(off!.launch);
      expect(on!.bodies).toEqual(off!.bodies);
    }
  });
});

describe('in the picture', () => {
  let troupe = new Troupe();
  const at = new THREE.Vector3();
  const from = (who: number, bone: number): THREE.Vector3 => at.setFromMatrixPosition(troupe.actors[who]!.figure.bones[bone]!.matrixWorld).clone();
  /** Every picture around a stroke, with one exactly at the hit. */
  function watch(film: Film, hit: number, [first, last]: readonly [number, number], see: (u: number, dt: number) => void): void {
    troupe = new Troupe();
    troupe.cast(['a', 'b', 'c', 'd'].map((id, i) => dress(id, bodyOf(id), i < 2)), film.left, () => ({ group: new THREE.Group(), leave() {} }));
    for (let u = first; u < last;) {
      const dt = u < -1e-9 && u + 1 / 60 > -1e-9 ? Math.max(1e-6, -u) : 1 / 60;
      u += dt;
      const [, x, y, z] = ballAt(film, hit + u);
      troupe.update(film, hit + u, dt, { x, y: z, z: -y });
      see(Math.abs(u) < 1e-9 ? 0 : u, dt);
    }
  }
  const sweet = (seat: number): THREE.Vector3 => {
    const { figure } = troupe.actors[seat]!;
    return new THREE.Vector3(0, figure.dims.sweet, 0).applyMatrix4(figure.bones[B.racket]!.matrixWorld);
  };
  const dives = [false, true].flatMap((rolls) => strokes.filter(({ s, i }) => s.contact.dive > 0 && s.contact.rolls === rolls && i > 0).slice(0, rolls ? 15 : 30));

  test('nobody gets to a dive faster than somebody sprints', () => {
    const spot = { x: 0, y: 0, vx: 0, vy: 0 };
    let fastest = 0;
    for (const { film, s, i } of strokes) {
      if (!(s.contact.dive > 0) || i === 0) continue;
      const was = { ...spot, ...place(film, s.hitter, film.strokes[i - 1]!.at, { ...spot }) };
      for (let t = film.strokes[i - 1]!.at + 0.02; t < s.at + 0.1; t += 0.02) {
        const now = place(film, s.hitter, t, { ...spot });
        fastest = Math.max(fastest, Math.hypot(now.x - was.x, now.y - was.y) / 0.02);
        Object.assign(was, now);
      }
    }
    // Before `DIVES.runs` one in ten was for a ball so far away that it took up to 10.
    expect(fastest).toBeLessThan(8.6);
  });

  test('somebody who dives flies to the ball, lies on the floor and gets up again, without a jerk and without going through anything', () => {
    for (const { film, s } of dives) {
      const seat = s.hitter;
      const ball = toScene(s.contact.x, s.contact.y, s.contact.z);
      const joints = [B.pelvis, B.chest, B.head, B.racket, B.foreAL, B.foreAR, B.handL, B.handR, B.shinL, B.shinR, B.footL, B.footR, B.toeL, B.toeR];
      let was: THREE.Vector3[] | null = null;
      let lowest = 9;
      let [stood, fastest, over] = [0, 0, 0];
      watch(film, s.at, [-1.2, 2.2], (u, dt) => {
        const now = joints.map((b) => from(seat, b));
        if (u === 0) {
          expect(sweet(seat).distanceTo(at.set(ball.x, ball.y, ball.z))).toBeLessThan(0.03);
          // Stretched out: the head is much nearer to the ball than the hips, and the feet are off the floor behind them.
          const flat = (p: THREE.Vector3): number => Math.hypot(p.x - ball.x, p.z - ball.z);
          expect(flat(now[0]!) - flat(now[2]!)).toBeGreaterThan(0.4);
          expect(Math.min(flat(now[10]!), flat(now[11]!))).toBeGreaterThan(flat(now[0]!) + 0.4);
          expect(Math.min(now[10]!.y, now[11]!.y)).toBeGreaterThan(0.12);
        }
        if (u > -0.5) {
          for (const p of now) {
            expect(p.y).toBeGreaterThan(0);
            expect(Math.abs(p.x)).toBeLessThan(HALF_WIDTH);
            expect(Math.abs(p.z)).toBeLessThan(HALF_LENGTH);
            expect(p.z * ball.z).toBeGreaterThan(0);
          }
          if (u < 1.3 && Math.abs(sweet(seat).x) > HALF_WIDTH) throw new Error('The racket is in the fence');
          // Nothing of them goes faster than a hand or a foot can, and the body not faster than somebody sprints: in 139 dives half stay under 3.3 m/s and one in a hundred is over 6.4, at most 7.4.
          if (was && dt > 0.01 && u > -0.25) now.forEach((p, k) => {
            const v = p.distanceTo(was![k]!) / dt;
            fastest = Math.max(fastest, v / (k === 0 ? 7.8 : k === 1 || k === 2 ? 11 : 16));
          });
        }
        if (u > 0.2 && u < 0.6) lowest = Math.min(lowest, now[0]!.y);
        if (u > 1.5) stood = Math.max(stood, now[0]!.y);
        if (u > 0.6 && u < 0.8) over = Math.max(over, now[0]!.y - now[2]!.y);
        was = now;
      });
      expect(fastest).toBeLessThan(1);
      expect(lowest).toBeLessThan(0.2);
      expect(stood).toBeGreaterThan(0.7);
      // Whoever rolls is upside down for a moment: the hips are a lot higher than the head. Nobody else is.
      if (s.contact.rolls) expect(over).toBeGreaterThan(0.2);
      else expect(over).toBeLessThan(0.05);
    }
  });

  test('nobody who lies on the floor goes for the next ball or to a high five', () => {
    let fives = 0;
    for (const { film, s, i } of strokes.filter(({ s }) => s.contact.dive > 0)) {
      const up = standsAgain(film, s.hitter);
      for (let k = i + 1; k < film.strokes.length; k++) {
        const t = tryOf(film, k, s.hitter);
        if (t) expect(film.strokes[k]!.at + t.u).toBeGreaterThan(s.at + 1.5);
      }
      for (let t = s.at + 0.1; t < Math.min(s.at + 1.4, film.over!.at); t += 0.1) {
        const { x, y } = place(film, s.hitter, t, { x: 0, y: 0, vx: 0, vy: 0 });
        expect(passing(film, s.hitter, t, { x, z: -y })).toBeNull();
      }
      if (film.over!.winner !== teamOf(s.hitter)) continue;
      const five = fiveOf(film)!;
      expect(five.from).toBeGreaterThanOrEqual(up - 1e-9);
      expect(five.at).toBeGreaterThan(up + 0.3);
      fives++;
    }
    expect(fives).toBeGreaterThan(4);
    expect(standsAgain(films[0]!, 0, -1)).toBe(-Infinity);
  });

  test('a ball between the legs goes between two feet that stand wide, and the racket comes from behind them', () => {
    const list = strokes.filter(({ s, i }) => s.shot === 'front' && i > 0).slice(0, 30);
    expect(list.length).toBeGreaterThan(6);
    for (const { film, s } of list) {
      const ball = toScene(s.contact.x, s.contact.y, s.contact.z);
      const net = facing(teamOf(s.hitter));
      watch(film, s.at, [-1.2, 0.01], (u) => {
        if (u !== 0) return;
        const [l, r, hips] = [from(s.hitter, B.footL), from(s.hitter, B.footR), from(s.hitter, B.pelvis)];
        // How far along the line from the one foot to the other the ball is, and how far beside it.
        const [dx, dz] = [r.x - l.x, r.z - l.z];
        const wide = Math.hypot(dx, dz);
        const along = ((ball.x - l.x) * dx + (ball.z - l.z) * dz) / wide;
        const beside = ((ball.x - l.x) * dz - (ball.z - l.z) * dx) / wide;
        expect(wide).toBeGreaterThan(0.55);
        expect(Math.min(along, wide - along)).toBeGreaterThan(0.12);
        expect(Math.abs(beside)).toBeLessThan(0.35);
        expect(sweet(s.hitter).distanceTo(at.set(ball.x, ball.y, ball.z))).toBeLessThan(0.05);
        // The hand is behind the ball, under them.
        expect((from(s.hitter, B.racket).z - ball.z) * net).toBeGreaterThan(0);
        expect(hips.y).toBeGreaterThan(ball.y);
      });
    }
  });
});

describe('afterwards', () => {
  test('both come back in a replay, a dive only when the ball did', () => {
    let [shown, hidden] = [0, 0];
    for (const { film, s, i } of strokes) {
      if (s.trick !== 'dive' && s.trick !== 'front') continue;
      const moments = momentsOf(film).map((m) => m.stroke);
      const back = i < film.strokes.length - 1 || film.over!.winner === teamOf(s.hitter);
      // Of more than one trick only the last one is shown.
      if (film.strokes.slice(i + 1).some((o) => o.trick !== null)) continue;
      if (back || s.trick === 'front') {
        expect(moments).toContain(i);
        expect(momentName(film, { stroke: i, outside: false })).toBe(s.trick === 'dive' ? 'What a dive!' : 'Front tweener!');
        shown++;
      } else {
        expect(moments).not.toContain(i);
        hidden++;
      }
    }
    expect(shown).toBeGreaterThan(20);
    expect(hidden).toBeGreaterThan(3);
  });
});
