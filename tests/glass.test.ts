import { describe, expect, test } from 'vitest';
import { Contact, Kind, type ContactKind } from '../src/sim/contact.ts';
import { contextOf, playBy } from '../src/sim/context.ts';
import { facing } from '../src/sim/court.ts';
import { decide } from '../src/sim/policy.ts';
import { Ev, Flight, NORMAL_CONDITIONS, glassBounceAt, physicsOf, RICOCHET, risesOf, simulate, skimOf, type Physics } from '../src/sim/physics.ts';
import { makePlayer, mindOf, plainPlayer } from '../src/sim/players.ts';
import { qualitiesOf } from '../src/sim/qualities.ts';
import { newChoice } from '../src/sim/rally.ts';
import { Rng } from '../src/sim/rng.ts';
import { SPINS, flightTime, gauge, legalShots, paceOf, skillsOf, solveLaunch, strokeOf } from '../src/sim/shots.ts';
import { Rules } from '../src/sim/craft.ts';
import { Match } from '../src/sim/match.ts';
import type { Shot, SimPlayer } from '../src/sim/types.ts';

const now = physicsOf(NORMAL_CONDITIONS);
/** What counted before `Rules.Skim`: a hard flat ball dropped dead at the glass, or slid along it. */
const before: Physics = { ...now, skims: false, lively: false };
/** What counted before `Rules.Lively`: a harder flat ball came off slower. */
const tired: Physics = { ...now, lively: false };
const LEVELS = [0, 2, 4, 7];
const OVERHEADS: ReadonlySet<Shot> = new Set<Shot>(['bandeja', 'vibora', 'rulo', 'smash', 'kick']);

interface Off {
  /** Straight into the glass and off it, along it before and after, and how fast it goes up, in m/s. */
  into: number;
  off: number;
  across: number;
  along: number;
  /** Highest point after the glass, metres from the glass at which it is down again, and seconds from its first bounce until then. */
  top: number;
  from: number;
  lasts: number;
}

/** A ball that somebody hits exactly as they mean to, and what the back glass does with it: null when it doesn't get there after one bounce. */
function off(ph: Physics, level: number, swing: { shot: Shot; power: number; spin: number }, at: [x: number, y: number, z: number], to: [x: number, y: number], kind: ContactKind, more: Partial<Contact> = {}): Off | null {
  const p: SimPlayer = plainPlayer(`g${level}`, level);
  const face = facing(0);
  const c = gauge(p, Object.assign(new Contact(), { ok: true, kind, t: 0.8, x: at[0], y: -at[1] * face, z: at[2], vy: -6 * face, vz: -2, slack: 0.8, comfort: 1, forehand: true, arm: true, tidy: true, skims: ph.skims, ...more }));
  const s = strokeOf(skillsOf(p.attributes, undefined, null, false, undefined, qualitiesOf(p)), { ...swing, risk: 'normal' });
  const l = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0 };
  solveLaunch(ph, s, c, flightTime(c, s, to[0], to[1] * face), to[0], to[1] * face, l);
  const f = new Flight();
  simulate(f, ph, 0, l, new Rng(3));
  if (!f.bounced || f.evKind[1] !== Ev.Glass || Math.abs(f.evY[1]!) < 9.9) return null;
  let j = 0;
  while (j < f.n && f.stage[j]! < 2) j++;
  // In the corner the side glass has its say as well.
  if (j >= f.n || Math.abs(f.x[j]!) > 4.5) return null;
  let top = 0;
  for (let i = j; i < f.n && f.stage[i] === 2; i++) top = Math.max(top, f.z[i]!);
  return { into: Math.abs(f.vy[j - 1]!), off: Math.abs(f.vy[j]!), across: f.vx[j - 1]!, along: f.vx[j]!, top, from: 10 - Math.abs(f.y[f.n - 1]!), lasts: f.endT - f.bounceT };
}

const angle = (along: number, straight: number): number => (Math.atan2(along, straight) * 180) / Math.PI;
/** Every way to hit a ball that people meet without side spin on it: from where, how high and what kind of ball. */
const BALLS: [Shot, ContactKind, number, number[]][] = [
  ['volley', Kind.Volley, 1.3, [1.5, 3, 5]],
  ['smash', Kind.Overhead, 2.35, [1.5, 4, 6]],
  ['bajada', Kind.High, 1.8, [3, 5, 7]],
  ['ground', Kind.Glass, 0.8, [5, 8]],
];

describe('a hard ball off the back glass', () => {
  test('goes on the way it was going, whatever the shot: slower, but not off to the side', () => {
    let seen = 0;
    let aside = 0;
    for (const level of LEVELS)
      for (const [shot, kind, z, from] of BALLS)
        for (const y of from)
          for (const power of [-0.5, 0, 0.5, 1])
            for (const spin of SPINS[shot].kind === 'both' ? [-1, -0.5, 0, 0.5, 1] : [0, 0.5, 1])
              for (const [x, tx, ty] of [[-3.8, 1.5, 7.5], [0, 3, 6], [3.5, -2, 7]] as const) {
                const say = `${shot} of a ${level} from ${x}, ${y} with power ${power} and spin ${spin}`;
                const b = off(now, level, { shot, power, spin }, [x, y, z], [tx, ty], kind, { walls: shot === 'bajada' || shot === 'ground' ? 1 : 0 });
                if (!b || b.into < 4) continue;
                seen++;
                // Topspin may take it further back into the court, but nothing sends it further to the side than a slower ball goes.
                expect(Math.abs(angle(b.along, b.off)), say).toBeLessThan(Math.abs(angle(b.across, b.into)) + 10);
                expect(Math.abs(b.along), say).toBeLessThan(b.off);
                if (b.into > 10) expect(b.off, say).toBeGreaterThan(4.5);
                const old = off(before, level, { shot, power, spin }, [x, y, z], [tx, ty], kind, { walls: shot === 'bajada' || shot === 'ground' ? 1 : 0 });
                if (old && Math.abs(old.along) > old.off) aside++;
              }
    expect(seen).toBeGreaterThan(900);
    // And that is not because these balls never did.
    expect(aside).toBeGreaterThan(10);
  });

  test('a hard volley with a lot of slice stays low and keeps coming', () => {
    for (const level of [0, 2, 4]) {
      const hit = (ph: Physics, power: number, spin: number): Off => off(ph, level, { shot: 'volley', power, spin }, [0.5, 2, 1.3], [-1, 7], Kind.Volley)!;
      const [ball, dead] = [hit(now, 1, 1), hit(before, 1, 1)];
      expect(ball.into, `${level}`).toBeGreaterThan(10.6);
      // As high as a knee at most, and a player's step or more further from the glass than it was.
      expect(ball.top, `${level}`).toBeLessThan(0.55);
      expect(ball.off, `${level}`).toBeGreaterThan(0.5 * ball.into);
      expect(ball.from, `${level}`).toBeGreaterThan(1.8);
      if (level === 0) expect(ball.off).toBeGreaterThan(1.7 * dead.off);
      // With slice it is lower than without, and it does not lose more speed.
      const plain = hit(now, 1, 0);
      expect(ball.top, `${level}`).toBeLessThan(plain.top);
      expect(ball.off / ball.into, `${level}`).toBeGreaterThan(plain.off / plain.into - 0.02);
    }
  });

  test('a flat smash still comes off slower than the glass alone would send it back, and a kick does what it did', () => {
    for (const v of [12, 16, 20, 24]) {
      expect(glassBounceAt(now, v)).toBeLessThan(glassBounceAt(physicsOf(NORMAL_CONDITIONS), 10.6));
      expect(skimOf(now, v, 0, 0)).toBeLessThan(1);
      // A ball with a lot of topspin has rules of its own.
      expect(skimOf(now, v, 1, 0)).toBe(1);
      for (const climber of [0.5, 0.75, 1]) expect(glassBounceAt(now, v, climber)).toBeCloseTo(glassBounceAt(before, v, climber), 2);
    }
    // Up to there nothing is different.
    for (const v of [2, 6, 10.6]) {
      expect(skimOf(now, v, 0, 0)).toBe(1);
      expect(glassBounceAt(now, v, 0, 1)).toBe(glassBounceAt(before, v));
    }
    for (const v of [6, 14, 22]) expect(skimOf(before, v, 0, 0)).toBe(1);
  });
});

describe('a flat smash off the back glass', () => {
  /** A hard one of a level 0 from around the service line, straight on: the one that Jesse filmed. */
  const smash = (ph: Physics, power: number, y = 5.3): Off => off(ph, 0, { shot: 'smash', power, spin: 0 }, [0, y, 2.6], [1, 6.2], Kind.Overhead)!;

  test('comes off faster the harder it goes in, as fast as one that flies home at the most', () => {
    const fast = (ph: Physics, v: number): number => glassBounceAt(ph, v) * v;
    for (let v = 11; v < 22; v++) {
      expect(fast(now, v + 1), `${v}`).toBeGreaterThanOrEqual(fast(now, v) - 1e-9);
      expect(fast(tired, v + 1), `${v}`).toBeLessThan(fast(tired, v));
    }
    expect(fast(now, 10.6)).toBe(fast(tired, 10.6));
    expect(fast(now, 24)).toBeCloseTo(RICOCHET.back, 6);
  });

  test('does not float to the others with that: it stays lower, and is down again sooner', () => {
    for (const power of [0, 0.5]) {
      const [ball, was] = [smash(now, power), smash(tired, power)];
      expect(ball.into, `${power}`).toBeGreaterThan(15);
      expect(ball.off, `${power}`).toBeGreaterThan(1.25 * was.off);
      expect(ball.off, `${power}`).toBeGreaterThan(0.42 * ball.into);
      expect(ball.top, `${power}`).toBeLessThan(was.top);
      expect(ball.lasts, `${power}`).toBeLessThan(was.lasts - 0.05);
    }
  });

  test('flies home as it did when it is hard enough for that', () => {
    for (const v of [25, 28, 32]) expect(risesOf(now, v, 0, 0)).toBeCloseTo(risesOf(tired, v, 0, 0), 6);
  });

  test('old points keep the slow one', () => {
    const ctx = contextOf([{ players: [plainPlayer('a', 0), plainPlayer('b', 0)], chemistry: 0.5, tactic: 'balanced' }, { players: [plainPlayer('c', 0), plainPlayer('d', 0)], chemistry: 0.5, tactic: 'balanced' }], mindOf);
    for (const [rules, lively] of [[Rules.Bolts, false], [Rules.Lively, true]] as const) {
      playBy(ctx, rules);
      expect(ctx.physics.lively).toBe(lively);
    }
  });
});

describe('after your own back glass', () => {
  test('nobody plays an overhead, and none is on the list, apart from the smash off the glass', () => {
    let behind = 0;
    for (const level of [0, 4]) {
      const p = (k: number, side: 'left' | 'right') => makePlayer({ id: `own${level}-${k}`, rating: level, side });
      const m = new Match({ seed: 11 + level, pairs: [{ players: [p(0, 'left'), p(1, 'right')], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2, 'left'), p(3, 'right')], chemistry: 0.5, tactic: 'balanced' }], serveOrder: [0, 2, 1, 3] });
      const choice = newChoice();
      while (!m.over) {
        const r = m.startPoint(m.plan());
        while (r.winner === -1) {
          for (const c of r.contacts) if (c.ok && c.walls > 0) for (const s of legalShots(c, false)) expect(OVERHEADS.has(s.name), `${s.name} on the list`).toBe(false);
          decide(r, choice);
          if (r.contacts[choice.contact]!.walls > 0) {
            behind++;
            expect(OVERHEADS.has(choice.shot), choice.shot).toBe(false);
          }
          r.play(choice);
        }
        m.finishPoint();
      }
    }
    expect(behind).toBeGreaterThan(200);
  });

  // What it is now depends on the ball as well: see `unaided.test.ts`.
  test('a bajada on the backhand was no smash any more in points from before `Rules.Unaided`', () => {
    for (const level of LEVELS) {
      const p = plainPlayer(`b${level}`, level);
      const s = (shot: Shot) => strokeOf(skillsOf(p.attributes, undefined, null, false, Rules.Onward), { shot, risk: 'normal', power: 1, spin: SPINS[shot].usual });
      const c = (forehand: boolean, skims = true) => gauge(p, Object.assign(new Contact(), { ok: true, kind: Kind.Glass, t: 1, x: 0, y: -6 * facing(0), z: 1.4, vy: 4 * facing(0), walls: 1, slack: 1, comfort: 1, forehand, skims }), Rules.Onward);
      expect(paceOf(s('bajada'), c(false)), `${level}`).toBeLessThan(0.85 * paceOf(s('bajada'), c(true)));
      expect(paceOf(s('ground'), c(false)), `${level}`).toBe(paceOf(s('ground'), c(true)));
      expect(paceOf(s('bajada'), c(false, false)), `${level}`).toBe(paceOf(s('bajada'), c(true, false)));
    }
  });
});
