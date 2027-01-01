/** A smash on a short lob (`Rules.Home`): it comes off the glass fast, nobody who still stood at the back gets to it at the net, and one of the pair is already running when it is hit. */
import { describe, expect, test } from 'vitest';
import { ballOn, newFilm, place, shoot } from '../src/match/film.ts';
import { FLIES, Kind } from '../src/sim/contact.ts';
import { contextOf, playBy } from '../src/sim/context.ts';
import { facing, teamOf } from '../src/sim/court.ts';
import { NOW, Rules } from '../src/sim/craft.ts';
import { DASH, RUSH, SOONER } from '../src/sim/formation.ts';
import { bodyAt, type Spot } from '../src/sim/movement.ts';
import { KICK, Flight, simulate } from '../src/sim/physics.ts';
import { makePlayer, mindOf } from '../src/sim/players.ts';
import { decide } from '../src/sim/policy.ts';
import { perfectFlight } from '../src/sim/preview.ts';
import { Rally, newChoice, type Choice } from '../src/sim/rally.ts';
import { Rng } from '../src/sim/rng.ts';
import { HOMEWARD, homeward, legalShots, outOver } from '../src/sim/shots.ts';

const spot = (): Spot => ({ x: 0, y: 0, vx: 0, vy: 0 });

/** Points between equals, just before every ball. By older rules nobody had traits. */
function* moments(rating: number, points: number, rules: Rules = NOW): Generator<{ r: Rally; ch: Choice; seed: number }> {
  for (let seed = 1; seed <= points; seed++) {
    const p = (k: number) => makePlayer({ id: `h${seed}-${k}`, rating, ...(rules !== NOW && { traits: null }) });
    const ctx = contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf);
    playBy(ctx, rules);
    const r = new Rally(ctx).start(seed, seed % 4, seed % 2 === 0);
    r.history = [];
    while (!r.over) {
      const ch = { ...decide(r, newChoice()) };
      yield { r, ch, seed };
      r.play(ch);
    }
  }
}

/** A short lob that somebody is ready for, with all the time for a kick. */
const easy = (r: Rally, near = 5): boolean => {
  const c = r.contacts[Kind.Overhead]!;
  return r.incoming === 'lob' && c.ok && !c.brisk && c.comfort > 0.5 && Math.abs(c.y) < near && legalShots(c, r.isReturn).some((s) => s.name === 'kick');
};
const kick = (r: Rally, to: 'home' | 'out', o: Partial<Choice> = {}, side?: 1 | -1): Choice => {
  const { x } = r.contacts[Kind.Overhead]!;
  const dir = facing(teamOf(r.hitter));
  const [tx, deep] = to === 'home' ? [homeward(x), HOMEWARD] : outOver(x, side ?? (x > 0 ? -1 : 1));
  return { contact: Kind.Overhead, shot: 'kick', risk: 'normal', power: 1, spin: 0.75, tx, ty: deep * dir, px: NaN, py: NaN, ...o };
};
/** This ball as if nobody touches it, played `n` times. */
function flights(r: Rally, ch: Choice, n = 12): Flight[] {
  return Array.from({ length: n }, (_, k) => {
    const m = new Rally(r.ctx).copyFrom(r);
    m.history = [];
    m.seed = r.seed + 1000 * k + 7;
    m.play(ch);
    const s = m.history[0]!;
    return simulate(new Flight(), r.ctx.physics, teamOf(r.hitter), s.launch, new Rng(1).reseed(s.seed), null);
  });
}

describe('a smash from close to the net', () => {
  const short: Rally[] = [];
  for (const { r } of moments(0, 700)) if (easy(r)) short.push(new Rally(r.ctx).copyFrom(r));

  test('goes home through the middle, or out over the side from a corner, when a level 0 has time for it', () => {
    expect(short.length).toBeGreaterThan(25);
    const home = short.flatMap((r) => flights(r, kick(r, 'home')));
    const out = short.flatMap((r) => flights(r, kick(r, 'out')));
    expect(home.filter((f) => f.backT < Infinity).length / home.length).toBeGreaterThan(0.75);
    expect(out.filter((f) => f.leftT < Infinity).length / out.length).toBeGreaterThan(0.55);
    // And it doesn't hang in the air: so long after the hit it is back over the net, and it was 2.5.
    const back = home.filter((f) => f.backT < Infinity).map((f) => f.backT).sort((a, b) => a - b);
    expect(back[back.length >> 1]).toBeLessThan(2);
  });

  test('doesn\'t do that without power, and not for weak players', () => {
    const soft = short.flatMap((r) => flights(r, kick(r, 'home', { power: -1 })));
    expect(soft.filter((f) => f.backT < Infinity).length / soft.length).toBeLessThan(0.1);
    let [n, gone] = [0, 0];
    for (const { r } of moments(6.5, 250)) {
      if (!easy(r)) continue;
      for (const f of [...flights(r, kick(r, 'home'), 4), ...flights(r, kick(r, 'out'), 4)]) {
        n++;
        if (f.backT < Infinity || f.leftT < Infinity) gone++;
      }
    }
    expect(n).toBeGreaterThan(50);
    expect(gone / n).toBeLessThan(0.05);
  });

  test('comes off the glass like it always did in older points', () => {
    let seen = 0;
    for (const { r } of moments(0, 60, Rules.Blunt)) {
      expect(r.ctx.physics.homes).toBe(false);
      if (r.incoming === 'lob') expect(r.later.every((b) => !b)).toBe(true);
      if (!easy(r)) continue;
      seen++;
      expect(perfectFlight(r, kick(r, 'home')).kick).toBe(false);
    }
    expect(seen).toBeGreaterThan(0);
  });
});

describe('whoever still stands at the back', () => {
  const caught = (rating: number, points: number, rules: Rules = NOW): number[] => {
    let [n, far] = [0, 0];
    for (const { r, ch } of moments(rating, points, rules)) {
      if (ch.shot !== 'kick' && ch.shot !== 'smash') continue;
      const m = new Rally(r.ctx).copyFrom(r);
      m.play(ch);
      n++;
      if (m.over) continue;
      const b = m.bodies[m.hitter]!;
      const c = m.contacts[decide(m, newChoice()).contact]!;
      const comes = -Math.sign(b.y) * b.vy;
      if (Math.abs(b.y) > 7 && comes < 1.5 && c.walls > 0 && c.kind !== Kind.Outside && Math.abs(c.y) < 3.5) far++;
    }
    return [n, far];
  };

  test('never gets to a smash at the net, at any level', () => {
    let [n, far] = [0, 0];
    for (const rating of [0, 2, 4, 6]) {
      const [a, b] = caught(rating, 220);
      n += a!;
      far += b!;
    }
    expect(n).toBeGreaterThan(400);
    expect(far).toBe(0);
    // And that is what they did until then.
    const [was, reached] = caught(0, 120, Rules.Blunt);
    expect(reached! / was!).toBeGreaterThan(0.08);
  });

  test('doesn\'t get to it outside the court either, or by a run that began just before it', () => {
    /** Smashes, and how many of them are taken outside by somebody who was at the back, or outside or at the net by somebody who was far back, running (`on`) or not. */
    const late = (rules: Rules): { n: number; outside: number; far: number; on: number } => {
      const o = { n: 0, outside: 0, far: 0, on: 0 };
      for (const { r, ch } of moments(0, 1600, rules)) {
        if (ch.shot !== 'kick' && ch.shot !== 'smash') continue;
        const m = new Rally(r.ctx).copyFrom(r);
        m.play(ch);
        o.n++;
        // An Escape Artist is known for just that: two in 1,200 smashes.
        if (m.over || m.ctx.seats[m.hitter]!.legs.bold) continue;
        const b = m.bodies[m.hitter]!;
        const c = m.contacts[decide(m, newChoice()).contact]!;
        const outside = c.kind === Kind.Outside && !b.out;
        if (outside && Math.abs(b.y) > FLIES.deep && Math.abs(b.ty) > FLIES.near) o.outside++;
        if (Math.abs(b.y) > 6.5 && c.walls > 0 && (outside || Math.abs(c.y) < 3.5)) o[Math.abs(b.ty) < FLIES.near && -Math.sign(b.y) * b.vy > 3 ? 'on' : 'far']++;
      }
      return o;
    };
    const [now, before] = [late(NOW), late(Rules.Home)];
    expect(now.n).toBeGreaterThan(400);
    expect(now.outside).toBe(0);
    expect(now.far).toBeLessThan(0.003 * now.n);
    // Over 19,500 smashes 0.3 in 1,000, and by those old rules 9.5 in 1,000. Here one more or less is a lot.
    expect(before.far + before.on).toBeGreaterThan(3);
    expect((before.far + before.on) / before.n).toBeGreaterThan((2 * now.far) / now.n);
    // Since `Rules.Eager` somebody who already runs in at full speed by then now and then does.
    expect(now.on).toBeLessThan(0.01 * now.n);
  });
});

test('after a smash home that nobody gets, nobody runs back for it once it is over the net again', () => {
  const [a, b] = [spot(), spot()];
  let home = 0;
  for (let seed = 1; seed <= 1500 && home < 40; seed++) {
    const p = (k: number) => makePlayer({ id: `g${seed}-${k}`, rating: 0 });
    const r = new Rally(contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf)).start(seed, seed % 4, seed % 2 === 0);
    r.history = [];
    const film = newFilm(r);
    while (!r.over) shoot(film, r, { ...decide(r, newChoice()) });
    if (film.over!.reason !== 'cameBack') continue;
    home++;
    const s = film.strokes.at(-1)!;
    const side = facing(teamOf(s.hitter));
    const { t } = s.path.marks.findLast((m) => m.on === 'glass' || m.on === 'mesh')!;
    let over = t;
    while (over < s.path.dead && ballOn(s.path, over)[2] * side > 0) over += 0.02;
    for (const seat of [0, 1, 2, 3]) {
      if (teamOf(seat) === teamOf(s.hitter)) continue;
      place(film, seat, s.at + over, a);
      place(film, seat, film.over!.at + 1, b);
      expect(Math.abs(b.y) - Math.abs(a.y), `${seed}`).toBeLessThan(1.6);
    }
  }
  expect(home).toBeGreaterThan(10);
});

describe('a pair whose lob is about to be smashed', () => {
  test('sends one of them to the net before the smash, and the other one stays at the back', () => {
    const n = { smashed: 0, one: 0, both: 0, back: 0 };
    for (const { r, ch } of moments(0, 700)) {
      // With topspin, or flat and hard from really close to the net.
      if (r.incoming !== 'lob' || !(ch.shot === 'kick' || (ch.shot === 'smash' && ch.power! >= 0.5)) || !easy(r, 5.8)) continue;
      const c = r.contacts[Kind.Overhead]!;
      const first = 2 * (1 - teamOf(r.hitter));
      const pair = [first, first + 1].map((i) => ({ i, then: r.later[i] }));
      const runs = pair.filter(({ then }) => then && Math.abs(then.ty) < FLIES.near);
      n.smashed++;
      if (runs.length === 1) n.one++;
      if (runs.length === 2) n.both++;
      for (const { i, then } of runs) {
        // They see it coming and don't start before that, but they are well on their way when it is hit.
        expect(then!.since).toBeGreaterThanOrEqual(DASH.sees - 0.001);
        expect(then!.since).toBeLessThanOrEqual(c.t - DASH.ahead + 0.001);
        const at = bodyAt(then!, r.ctx.seats[i]!.legs, c.t, spot());
        // One in 300 sets off at the last possible moment, and is at 0.97 metres a second then.
        expect(Math.hypot(at.vx, at.vy) > 0.9 || Math.abs(at.y) < 3).toBe(true);
        if (!r.contacts[Kind.High]!.ok) expect(Math.abs(at.y)).toBeLessThanOrEqual(SOONER.past + 0.001);
      }
      if (runs.length !== 1) continue;
      const stays = pair.find(({ then }) => then !== runs[0]!.then)!;
      // Since `Rules.Gains` whoever stays back goes no further back than they are, behind a lob that the others can only smash from far.
      expect(Math.abs(stays.then!.ty)).toBeLessThanOrEqual(DASH.stays.y);
      if (Math.abs(stays.then!.ty) === DASH.stays.y) n.back++;
    }
    expect(n.smashed).toBeGreaterThan(50);
    // Always one of them, and not both (`Rules.Rushes`).
    expect(n.one / n.smashed).toBeGreaterThan(0.85);
    expect(n.both / n.smashed).toBeLessThan(0.05);
    expect(n.back / n.one).toBeGreaterThan(0.8);
  });

  test('stays back when the smash comes from too far away for that, and among beginners', () => {
    for (const { r } of moments(0, 80)) {
      const c = r.contacts[Kind.Overhead]!;
      if (r.incoming !== 'lob' || r.guarded || !c.ok || r.contacts[Kind.High]!.ok || Math.abs(c.y) <= RUSH.further - RUSH.fewer * r.ctx.seats[r.hitter]!.green) continue;
      expect(r.later.some((b) => b && Math.abs(b.ty) < FLIES.near)).toBe(false);
    }
    let [n, runs] = [0, 0];
    for (const { r } of moments(7.5, 200)) {
      const c = r.contacts[Kind.Overhead]!;
      if (r.incoming !== 'lob' || !c.ok) continue;
      n++;
      // To the net before the smash: walking up together once a ball got through is something else, see `opened.test.ts`.
      if (r.later.some((b) => b && Math.abs(b.ty) < FLIES.near)) runs++;
    }
    expect(n).toBeGreaterThan(60);
    expect(runs / n).toBeLessThan(0.1);
  });

  test('gets to a smash outside the court now and then, from there', () => {
    let [left, fetched] = [0, 0];
    for (const { r } of moments(0, 400)) {
      const runs = r.later.findIndex((b, i) => b && teamOf(i) !== teamOf(r.hitter) && Math.abs(b.ty) < FLIES.near);
      if (runs < 0 || !easy(r, 6)) continue;
      const side = Math.sign(r.later[runs]!.tx);
      for (let k = 0; k < 4; k++) {
        const m = new Rally(r.ctx).copyFrom(r);
        m.history = [];
        m.seed = r.seed + 1000 * k;
        m.play(kick(r, 'out', { power: 0.5 }, side as 1 | -1));
        const s = m.history[0]!;
        const f = simulate(new Flight(), r.ctx.physics, teamOf(r.hitter), s.launch, new Rng(1).reseed(s.seed), null);
        if (f.leftT === Infinity || Math.sign(f.x[f.n - 1]!) !== side) continue;
        left++;
        if (!m.over && m.hitter === runs && m.contacts[Kind.Outside]!.ok) fetched++;
      }
    }
    expect(left).toBeGreaterThan(40);
    expect(fetched / left).toBeGreaterThan(0.4);
  });

  test('is where the engine has them on the screen as well', () => {
    let seen = 0;
    for (const { r, seed } of moments(0, 200)) {
      if (!easy(r, 5.8) || !r.later.some((b) => b)) continue;
      // The same point again, filmed.
      const again = new Rally(r.ctx).start(seed, seed % 4, seed % 2 === 0);
      again.history = [];
      const film = newFilm(again);
      while (again.strokes < r.strokes) shoot(film, again, { ...decide(again, newChoice()) });
      const c = again.contacts[Kind.Overhead]!;
      const hit = film.strokes.at(-1)!.at + c.t;
      seen++;
      for (const i of [0, 1, 2, 3]) {
        if (teamOf(i) === teamOf(again.hitter)) continue;
        const b = again.bodyOf(i, c.t);
        const at = bodyAt(b, again.ctx.seats[i]!.legs, c.t, spot());
        const shown = place(film, i, hit, spot());
        expect(Math.hypot(shown.x - at.x, shown.y - at.y)).toBeLessThan(0.3);
      }
    }
    expect(seen).toBeGreaterThan(3);
  });
});

test('the numbers of the glass keep the two ways apart', () => {
  expect(KICK.home.back).toBeGreaterThan(KICK.out.back);
  expect(KICK.out.up).toBeGreaterThan(KICK.home.up);
});
