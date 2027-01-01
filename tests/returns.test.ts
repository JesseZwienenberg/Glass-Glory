/** A smash that is brought back (`Rules.Returns`): it comes down in front of the smasher and not in their own back glass, a master also does it from halfway up the court, and whoever has run in can jump for it. */
import { describe, expect, test } from 'vitest';
import { ballOn, newFilm, place, shoot, tryOf } from '../src/match/film.ts';
import { BARELY } from '../src/match/tries.ts';
import { Kind } from '../src/sim/contact.ts';
import { contextOf, playBy } from '../src/sim/context.ts';
import { HALF_LENGTH, facing, teamOf } from '../src/sim/court.ts';
import { NOW, Rules } from '../src/sim/craft.ts';
import { Ev, Flight, KICK, simulate } from '../src/sim/physics.ts';
import { makePlayer, mindOf } from '../src/sim/players.ts';
import { decide } from '../src/sim/policy.ts';
import { Rally, newChoice, type Choice } from '../src/sim/rally.ts';
import { Rng } from '../src/sim/rng.ts';
import { HOMEWARD, homeward, legalShots } from '../src/sim/shots.ts';
import { passing } from '../src/view/troupe.ts';

const context = (seed: number, rating: number, rules: Rules) => {
  const p = (k: number) => makePlayer({ id: `b${seed}-${k}`, rating });
  const ctx = contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf);
  playBy(ctx, rules);
  return ctx;
};

interface Smash {
  /** Metres from the net at which it was hit. */
  from: number;
  home: boolean;
  /** How far behind the net it comes down on the smasher's side, or the back glass there when it flies straight into that. */
  lands: number;
  glass: boolean;
}

/** The hardest smash home on every lob that there is time for, as if nobody touches it. */
function smashes(rating: number, points: number, rules: Rules = NOW): Smash[] {
  const out: Smash[] = [];
  for (let seed = 1; seed <= points; seed++) {
    const ctx = context(seed, rating, rules);
    const r = new Rally(ctx).start(seed, seed % 4, seed % 2 === 0);
    r.history = [];
    while (!r.over) {
      const c = r.contacts[Kind.Overhead]!;
      if (r.incoming === 'lob' && c.ok && c.unready < 0.25 && c.comfort > 0.4 && legalShots(c, r.isReturn).some((s) => s.name === 'kick')) {
        const dir = facing(teamOf(r.hitter));
        const ch: Choice = { contact: Kind.Overhead, shot: 'kick', risk: 'normal', power: 1, spin: 0.75, tx: homeward(c.x), ty: HOMEWARD * dir, px: NaN, py: NaN };
        for (let k = 0; k < 4; k++) {
          const m = new Rally(ctx).copyFrom(r);
          m.history = [];
          m.seed = r.seed + 1000 * k + 7;
          m.play(ch);
          const s = m.history[0]!;
          const f = simulate(new Flight(), ctx.physics, teamOf(r.hitter), s.launch, new Rng(1).reseed(s.seed), null);
          const own = [...Array(f.events).keys()].find((e) => f.evT[e]! > f.backT);
          // The flight ends where it is over: from there it goes on through the air to the turf or the glass.
          const n = f.n - 1;
          const [y, z, vy, vz] = [f.y[n]!, f.z[n]!, (f.y[n]! - f.y[n - 1]!) / (f.t[n]! - f.t[n - 1]!), (f.z[n]! - f.z[n - 1]!) / (f.t[n]! - f.t[n - 1]!)];
          const falls = own === undefined ? (vz + Math.sqrt(vz * vz + 19.62 * Math.max(0, z))) / 9.81 : 0;
          const at = own === undefined ? Math.abs(y + vy * falls) : Math.abs(f.evY[own]!);
          out.push({ from: Math.abs(c.y), home: f.backT < Infinity, lands: at, glass: own === undefined ? at > HALF_LENGTH : f.evKind[own] === Ev.Glass || f.evKind[own] === Ev.Mesh });
        }
      }
      r.play({ ...decide(r, newChoice()) });
    }
  }
  return out;
}
const between = (all: Smash[], from: number, to: number): Smash[] => all.filter((s) => s.from >= from && s.from < to);
const share = <T>(all: T[], is: (one: T) => boolean): number => all.filter(is).length / all.length;

describe('a smash that is brought back', () => {
  // Hardly any lob of theirs falls short since `Rules.Sharp`, so it takes more points to see enough of them.
  const now = smashes(0, 1500);
  const before = smashes(0, 700, Rules.Opened);

  test('comes down in the front half of the smasher\'s own side, and hardly ever flies into their own back glass', () => {
    const home = between(now, 0, 5).filter((s) => s.home);
    expect(home.length).toBeGreaterThan(200);
    expect(share(home, (s) => s.glass)).toBeLessThan(0.02);
    const far = home.map((s) => s.lands).sort((a, b) => a - b);
    expect(far[far.length >> 1]).toBeLessThan(6);
    // One in three did that.
    expect(share(between(before, 0, 5).filter((s) => s.home), (s) => s.glass)).toBeGreaterThan(0.2);
  });

  test('is there for a level 0 from halfway up the court when there is time, and not often from behind the service line', () => {
    const halfway = share(between(now, 5, 6.5), (s) => s.home);
    expect(halfway).toBeGreaterThan(0.65);
    expect(halfway).toBeGreaterThan(share(between(before, 5, 6.5), (s) => s.home) + 0.12);
    // 24 in 100 for people without traits. A Smasher or a Hard Hitter does it nearly always, somebody Quick 17 times in 100.
    expect(share(between(now, 7, 9), (s) => s.home)).toBeLessThan(0.6);
  });

  test('takes a master: from halfway up the court it stays out of reach for a level 3, and for a level 5 from anywhere', () => {
    // 9 in 100 over 4,000 points.
    expect(share(between(smashes(3, 1000), 5, 7), (s) => s.home)).toBeLessThan(0.12);
    expect(share(between(smashes(5, 300), 2, 7), (s) => s.home)).toBeLessThan(0.06);
  });

  test('comes lower and shorter from halfway up the court than from right at the net', () => {
    const short = (from: number, to: number): number => {
      const all = between(now, from, to).filter((s) => s.home).map((s) => s.lands);
      return all.reduce((a, b) => a + b, 0) / all.length;
    };
    expect(short(5, 7)).toBeLessThan(short(0, 4) - 0.4);
    expect(KICK.home.harder.back).toBeGreaterThan(0);
  });
});

test('whoever runs in for it at level 0 jumps for it more often than before', () => {
  const jumps = (rules: Rules): number => {
    let n = 0;
    for (let seed = 1; seed <= 2500; seed++) {
      const r = new Rally(context(seed, 0, rules)).start(seed, seed % 4, seed % 2 === 0);
      let hard = false;
      while (!r.over) {
        const ch = decide(r, newChoice());
        if (hard && ch.contact === Kind.Leap) n++;
        hard = ch.shot === 'kick';
        r.play(ch);
      }
    }
    return n / 25;
  };
  const [is, was] = [jumps(NOW), jumps(Rules.Opened)];
  expect(is).toBeGreaterThan(3);
  expect(is).toBeGreaterThan(1.2 * was);
});

test('in the picture the turf holds it on the smasher\'s side: it doesn\'t roll on into their own back glass', () => {
  let seen = 0;
  let deep = 0;
  for (let seed = 1; seed <= 800 && seen < 60; seed++) {
    const r = new Rally(context(seed, 0, NOW)).start(seed, seed % 4, seed % 2 === 0);
    r.history = [];
    const film = newFilm(r);
    while (!r.over) shoot(film, r, { ...decide(r, newChoice()) });
    if (film.over?.reason !== 'cameBack') continue;
    seen++;
    const { path, hitter } = film.strokes.at(-1)!;
    // Until three seconds later it doesn't get as far as the glass on the smasher's own side. One flat smash in 100 is over the net so fast that it does.
    const dir = facing(teamOf(hitter));
    let far = 0;
    for (let t = path.dead; t < path.dead + 3; t += 0.05) far = Math.max(far, -ballOn(path, t)[2] * dir);
    if (far > HALF_LENGTH - 0.3) deep++;
  }
  expect(seen).toBeGreaterThan(40);
  expect(deep).toBeLessThan(2);
});

test('in the picture nobody puts an arm up for one that flies home over them: they jump for it, tap the net or look after it', () => {
  let [jumped, stood, left] = [0, 0, 0];
  const spot = { x: 0, y: 0, vx: 0, vy: 0 };
  for (let seed = 1; seed <= 4000 && (jumped < 12 || stood < 12); seed++) {
    const r = new Rally(context(seed, 0, NOW)).start(seed, seed % 4, seed % 2 === 0);
    r.history = [];
    const film = newFilm(r);
    while (!r.over) shoot(film, r, { ...decide(r, newChoice()) });
    const s = film.strokes.at(-1)!;
    if (film.over?.reason !== 'cameBack' || !s.path.kick) continue;
    const dir = facing(teamOf(s.hitter));
    // When it is over the net again.
    let back = s.path.dead;
    while (back > 0 && ballOn(s.path, back)[2] * dir < 0) back -= 0.01;
    for (const seat of s.hitter < 2 ? [2, 3] : [0, 1]) {
      place(film, seat, s.at + back, spot);
      const [, x, y, z] = ballOn(s.path, back - 0.1);
      if (Math.abs(spot.y) > 1.6 || Math.hypot(spot.x - x, spot.y - y) > 1) continue;
      const tried = tryOf(film, film.strokes.length - 1, seat);
      if (z > 3.2 && z < 3.7) {
        // One that they can't even get near isn't worth a jump.
        if (tried?.how === 'tap' && tried.short > BARELY) continue;
        // 2 in 220 were a hand too high where they would have met it: those are let go.
        if (tried?.how !== 'jump') {
          left++;
          continue;
        }
        jumped++;
        // When it passes them, and not after it.
        expect(tried!.u).toBeGreaterThan(back - 0.5);
        expect(tried!.u).toBeLessThan(back + 0.02);
      } else if (z > 4) {
        stood++;
        expect(tried?.how).not.toBe('jump');
      }
      for (let t = back - 0.8; t < s.path.dead; t += 0.02) {
        place(film, seat, s.at + t, spot);
        if (ballOn(s.path, t)[3] > 3.5) expect(passing(film, seat, s.at + t, { x: spot.x, z: -spot.y })?.much ?? 0).toBeLessThan(0.05);
      }
    }
  }
  expect(jumped).toBeGreaterThan(5);
  expect(left).toBeLessThan(2);
  expect(stood).toBeGreaterThan(5);
});

test('when both have run in for one that comes home, one goes for it and the other stops beside them', () => {
  let both = 0;
  const [a, b] = [{ x: 0, y: 0, vx: 0, vy: 0 }, { x: 0, y: 0, vx: 0, vy: 0 }];
  // Since `Rules.Rushes` only one of them runs in.
  for (let seed = 1; seed <= 4000 && both < 8; seed++) {
    const r = new Rally(context(seed, 0, Rules.Fakes)).start(seed, seed % 4, seed % 2 === 0);
    r.history = [];
    const film = newFilm(r);
    while (!r.over) shoot(film, r, { ...decide(r, newChoice()) });
    const s = film.strokes.at(-1)!;
    const [one, other] = s.hitter < 2 ? [2, 3] : [0, 1];
    if (film.over?.reason !== 'cameBack' || !s.path.kick || [one, other].some((seat) => Math.abs(s.after[seat]!.ty) > 2)) continue;
    both++;
    let closest = Infinity;
    for (let t = s.at; t < film.over.at + 2; t += 0.04) {
      place(film, one, t, a);
      place(film, other, t, b);
      closest = Math.min(closest, Math.hypot(a.x - b.x, a.y - b.y));
    }
    expect(closest).toBeGreaterThan(0.9);
  }
  expect(both).toBeGreaterThan(3);
});
