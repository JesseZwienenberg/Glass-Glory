/** A ball tight against the side glass, played over the net off that glass. */
import { describe, expect, test } from 'vitest';
import { shotLine } from '../src/content/help.ts';
import { clampTarget, feelOf, plainChoice, waysOf } from '../src/match/options.ts';
import { Contact, Kind } from '../src/sim/contact.ts';
import { contextOf, playBy } from '../src/sim/context.ts';
import { HALF_WIDTH, facing, teamOf } from '../src/sim/court.ts';
import { NOW, Rules } from '../src/sim/craft.ts';
import { End, Flight, NORMAL_CONDITIONS, free, freeFlight, physicsOf, simulate, type Launch } from '../src/sim/physics.ts';
import { makePlayer, mindOf } from '../src/sim/players.ts';
import { decide } from '../src/sim/policy.ts';
import { previewShot } from '../src/sim/preview.ts';
import { Rally, newChoice, type Choice } from '../src/sim/rally.ts';
import { Rng } from '../src/sim/rng.ts';
import { SHOT_SPECS, besideGlass, flightTime, legalShots, newStroke, sideAim, skillsOf, solveLaunch, strokeOf } from '../src/sim/shots.ts';
import { stanceFor, yawFor, type Swing } from '../src/view/motion.ts';
import { looks } from '../src/view/space.ts';
import './on-disk.ts';

const context = (seed: number, rating: number): ReturnType<typeof contextOf> => {
  const p = (k: number) => makePlayer({ id: `w${seed}-${k}`, rating });
  return contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf);
};
const KINDS = [Kind.Ground, Kind.Glass, Kind.Behind] as const;
const beside = (r: Rally): number => KINDS.filter((k) => r.contacts[k]!.ok && besideGlass(r.contacts[k]!)).length;

/** Moments in rallies of one level in which a ball can be played off the side glass. */
function tight(rating: number, count: number): Rally[] {
  const out: Rally[] = [];
  for (let seed = 1; out.length < count && seed < 4000; seed++) {
    const r = new Rally(context(seed, rating)).start(seed, seed % 4, seed % 2 === 0);
    while (!r.over) {
      if (beside(r) && out.length < count) out.push(new Rally(r.ctx).copyFrom(r));
      r.play(decide(r, newChoice()));
    }
  }
  return out;
}
const good = tight(0, 400);
const only = [SHOT_SPECS.sidewall];
const mean = (v: readonly number[]): number => v.reduce((a, b) => a + b, 0) / v.length;

describe('a ball tight against the side glass', () => {
  const ph = physicsOf(NORMAL_CONDITIONS);
  const skills = skillsOf(makePlayer({ id: 'hands', rating: 0 }).attributes);
  const at = (room: number, deep: number, z = 0.8, side = 1): Contact => Object.assign(new Contact(), { ok: true, angles: true, kind: Kind.Glass, x: side * (HALF_WIDTH - room), y: -deep, z, slack: 0.5, comfort: 1 });

  test('goes off that glass, over the net and to its target when there is no error', () => {
    const f = new Flight();
    const launch: Launch = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0 };
    for (const side of [1, -1]) {
      for (const room of [0.15, 0.3, 0.5, 0.8, 1]) {
        for (const deep of [7, 8, 9]) {
          for (const z of [0.3, 0.8, 1.3]) {
            const c = at(room, deep, z, side);
            if (!besideGlass(c)) continue;
            const [tx, ty] = sideAim(c, -2.8 * side, 6);
            const s = strokeOf(skills, { shot: 'sidewall', risk: 'normal', power: 0, spin: 0 }, newStroke());
            const t = flightTime(c, s, tx, ty);
            solveLaunch(ph, s, c, t, tx, ty, launch);
            // Into the glass first, on its way to the net.
            expect(Math.sign(launch.vx)).toBe(side);
            expect(launch.vy).toBeGreaterThan(0);
            freeFlight(ph, launch, t, 'side');
            // Glass, and not the fence on top of it.
            expect(free.sideZ).toBeLessThan(3);
            simulate(f, ph, 0, launch, new Rng(1));
            const where = `${room} m beside it, ${deep} deep, ${z} high`;
            expect(f.bounced, where).toBe(true);
            expect(Math.hypot(f.bounceX - tx, f.bounceY - ty), where).toBeLessThan(0.5);
          }
        }
      }
    }
  });

  test('is one within a metre of the glass, not right against it, not high, and never far in front', () => {
    for (const side of [1, -1]) {
      expect(besideGlass(at(0.5, 8, 0.8, side))).toBe(true);
      expect(besideGlass(at(1.3, 8, 0.8, side))).toBe(false);
      expect(besideGlass(at(0.05, 8, 0.8, side))).toBe(false);
      expect(besideGlass(at(0.5, 8, 1.7, side))).toBe(false);
      // There is only fence beside them there.
      expect(besideGlass(at(0.5, 4, 0.8, side))).toBe(false);
    }
    expect(besideGlass(Object.assign(at(0.5, 8), { kind: Kind.Volley }))).toBe(false);
  });

  test('was not played like this in points from before', () => {
    expect(NOW).toBeGreaterThanOrEqual(Rules.Angle);
    const old = context(1, 0);
    expect(old.physics.angles).toBe(true);
    playBy(old, Rules.Legs);
    expect(old.physics.angles).toBe(false);
    for (let seed = 1; seed < 40; seed++) {
      const r = new Rally(old).start(seed, seed % 4, seed % 2 === 0);
      while (!r.over) {
        for (const k of KINDS) expect(besideGlass(r.contacts[k]!)).toBe(false);
        r.play(decide(r, newChoice()));
      }
    }
  });
});

describe('a side wall boast', () => {
  test('can be played whenever the ball is there, as the last way to hit it', () => {
    expect(good.length).toBe(400);
    for (const r of good) {
      for (const k of KINDS) {
        const c = r.contacts[k]!;
        if (!c.ok) continue;
        const shots = legalShots(c, r.isReturn).map((s) => s.name);
        expect(shots.includes('sidewall')).toBe(besideGlass(c));
        if (besideGlass(c)) expect(shots.at(-1)).toBe('sidewall');
      }
      expect(waysOf(r).some((w) => w.shots.includes('sidewall'))).toBe(true);
    }
  });

  test('is on my list, but never what I do when I do not choose', () => {
    for (const r of good) if (!r.contacts.every((c, k) => !c.ok || k === Kind.Behind)) expect(plainChoice(r).shot).not.toBe('sidewall');
  });

  test('mostly comes back over the net, for good players more often than for others', () => {
    const back = (list: readonly Rally[]): number => mean(list.map((r) => {
      const next = new Rally(r.ctx).copyFrom(r);
      next.play(decide(r, newChoice(), { shots: only }));
      return !next.over || next.winner === teamOf(r.hitter) ? 1 : 0;
    }));
    const best = back(tight(0, 400));
    expect(best).toBeGreaterThan(0.85);
    expect(back(tight(6, 300))).toBeLessThan(best - 0.1);
  });

  test('is harder to place than a drive from the same place, and makes the next ball harder for the others', () => {
    const own: number[][] = [[], []];
    const theirs: number[][] = [[], []];
    // With 120 balls the one circle is anything from 1.17 to 1.36 times the other, with these it is 1.27.
    for (const r of tight(0, 500)) {
      for (const [i, shots] of [only, [SHOT_SPECS.ground, SHOT_SPECS.return]].entries()) {
        const ch = decide(r, newChoice(), { shots });
        if (!shots.some((s) => s.name === ch.shot)) continue;
        own[i]!.push(previewShot(r, ch).ellipse.long);
        const next = new Rally(r.ctx).copyFrom(r);
        next.play(ch);
        if (next.over) continue;
        theirs[i]!.push(next.contacts.find((c) => c.ok)!.heavy);
        if (i) for (const c of next.contacts) if (c.ok) expect(feelOf(c)).not.toBe('Full of spin');
      }
    }
    expect(mean(own[0]!)).toBeGreaterThan(1.2 * mean(own[1]!));
    expect(mean(theirs[0]!)).toBeGreaterThan(mean(theirs[1]!) + 0.7);
  });

  test('can only be aimed where it gets to', () => {
    let fence = 0;
    for (const r of good) {
      const k = KINDS.find((q) => r.contacts[q]!.ok && besideGlass(r.contacts[q]!))!;
      const c = r.contacts[k]!;
      for (const x of [-4.5, 0, 4.5]) {
        const [tx, ty] = clampTarget(r, 'sidewall', x, 8 * facing(teamOf(r.hitter)), k);
        const ch: Choice = { ...newChoice(), contact: k, shot: 'sidewall', risk: 'normal', power: 0, spin: 0, tx, ty };
        const { flight } = previewShot(r, ch);
        // First the glass on their own side, and then over the net.
        const over = flight.y.findIndex((y) => Math.sign(y) === -Math.sign(c.y));
        const widest = Math.max(...Array.from(flight.x.slice(0, over), (q) => q * Math.sign(c.x)));
        expect(widest).toBeGreaterThan(HALF_WIDTH - 0.3);
        expect(Math.sign(ty)).toBe(-Math.sign(c.y));
        // From high up in the corner the softest one, played nearly straight on, can meet the fence right above the glass: that is one ball in 1,000.
        if (flight.end === End.OwnMesh) fence++;
        else expect(Math.hypot(flight.bounceX - tx, flight.bounceY - ty)).toBeLessThan(0.6);
      }
    }
    expect(fence).toBeLessThan(4);
  });
});

describe('on screen', () => {
  test('the body turns to the glass, and the racket still meets the ball', () => {
    for (const seat of [0, 2]) {
      for (const x of [4.6, -4.6]) {
        const yaw = yawFor('sidewall', seat, { x, z: 0 });
        expect(yawFor('ground', seat, { x, z: 0 })).toBe(0);
        const base = seat < 2 ? Math.PI : 0;
        // Towards the glass and still towards the net.
        expect(Math.sin(base + yaw) * Math.sign(x)).toBeGreaterThan(0.3);
        expect(Math.cos(base + yaw) * looks(seat)).toBeGreaterThan(0.5);
        const s: Swing = { t: 0, kind: 'fh', at: { x, y: 0.8, z: -8 * looks(seat) } };
        const [plain, turned] = [stanceFor(seat, false, s, 0), stanceFor(seat, false, { ...s, yaw }, 0)];
        expect(Math.hypot(turned.x - x, turned.z - s.at.z)).toBeCloseTo(Math.hypot(plain.x - x, plain.z - s.at.z), 5);
      }
    }
  });

  test('has something to say about when to use it', () => {
    expect(shotLine('sidewall')).toContain('side glass');
    expect(shotLine('sidewall').length).toBeLessThan(140);
  });
});
