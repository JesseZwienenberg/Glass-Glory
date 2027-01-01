import { describe, expect, test } from 'vitest';
import { Contact, Kind } from '../src/sim/contact.ts';
import { contextOf } from '../src/sim/context.ts';
import { makePlayer, mindOf, plainPlayer } from '../src/sim/players.ts';
import { facing, teamOf } from '../src/sim/court.ts';
import type { Launch } from '../src/sim/physics.ts';
import { decide } from '../src/sim/policy.ts';
import { perfectFlight, previewShot } from '../src/sim/preview.ts';
import { Rally, newChoice, type Choice } from '../src/sim/rally.ts';
import { BULLET, SHOT_SPECS, SPINS, flightTime, gauge, legalShots, skillsOf, solveLaunch, spreadFactor, strokeOf } from '../src/sim/shots.ts';
import { ATTRIBUTES, SHOTS, type Attributes, type Shot, type SimPlayer, type Style } from '../src/sim/types.ts';
import { riseOf, type Rise } from '../src/match/film.ts';
import { asPlayedNow, dialsOn, plainChoice, plainTarget, withPower, withSpin } from '../src/match/options.ts';
import { rewind, type PointLog } from '../src/match/session.ts';
import type { MatchSetup } from '../src/sim/match.ts';
import old from './old-point.json' with { type: 'json' };

/** Somebody with this much of everything, from 0 to 100. */
const somebody = (skill: number): SimPlayer => ({ ...plainPlayer('x', 5), attributes: Object.fromEntries(ATTRIBUTES.map((a) => [a, skill])) as Attributes });
const averageHands = skillsOf(somebody(50).attributes);
const dials = SHOTS.filter((s) => s !== 'block' && dialsOn(s));

/** A ball at an easy height, coming in at this speed. */
function ball(speed: number): Contact {
  const c = new Contact();
  Object.assign(c, { ok: true, kind: Kind.Volley, t: 0.7, x: 0, y: -3, z: 1.2, vy: -speed, slack: 1, comfort: 1, forehand: true });
  return gauge(somebody(50), c);
}
const spread = (shot: Shot, spin: number, speed = 8, skill = 50, power = 0): number =>
  spreadFactor(strokeOf(skillsOf(somebody(skill).attributes), { shot, risk: 'normal', power, spin }), ball(speed), 1);
/** The most spin on a dial, and the usual amount. */
const cost = (shot: Shot, speed: number, skill = 50): number => spread(shot, 1, speed, skill) / spread(shot, SPINS[shot].usual, speed, skill);

const still = (): Launch => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0 });

interface At {
  r: Rally;
  ch: Choice;
}
const contextFor = (rating: number, seed: number, style?: Style): ReturnType<typeof contextOf> => {
  const p = (k: number): SimPlayer => makePlayer({ id: `p${seed}-${k}`, rating, ...(style && { style }) });
  return contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf);
};
/** Balls in made-up rallies that can be played like this, each with the usual swing. Going on spoils the last one. */
function* positions(shot: Shot): Generator<At, never> {
  for (let seed = 1; ; seed++) {
    const r = new Rally(contextFor(4, seed)).start(seed, seed % 4, seed % 2 === 0);
    while (!r.over) {
      const c = r.contacts.find((o) => o.ok && o.comfort > 0.6 && legalShots(o, r.isReturn).some((s) => s.name === shot));
      if (c) {
        const [tx, ty] = plainTarget(r, c.kind, shot);
        yield { r, ch: { contact: c.kind, shot, risk: 'normal', power: 0, spin: SPINS[shot].usual, tx, ty, px: NaN, py: NaN } };
      }
      r.play(decide(r, newChoice()));
    }
  }
}
function positionFor(shot: Shot, fits: (at: At) => boolean = () => true): At {
  for (const at of positions(shot)) if (fits(at)) return at;
  throw new Error('never');
}

describe('more power', () => {
  test('is a faster ball that arrives sooner, all along the dial and for every shot', () => {
    const l = still();
    const seen = new Set<Shot>();
    /** Goes along the whole dial for one ball, one target and one amount of spin. */
    const check = (r: Rally, c: Contact, shot: Shot, spin: number, tx: number, ty: number): void => {
      const name = `${shot} with spin ${spin} from ${c.y.toFixed(1)} to ${tx}, ${ty}`;
      const at = (power: number): { time: number; kmh: number } => {
        const s = strokeOf(r.ctx.seats[r.hitter]!.skills, { shot, risk: 'normal', power, spin });
        const time = flightTime(c, s, tx, ty);
        solveLaunch(r.ctx.physics, s, c, time, tx, ty, l);
        return { time, kmh: 3.6 * Math.hypot(l.vx, l.vy, l.vz) };
      };
      const dial = [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1].map(at);
      for (let i = 1; i < dial.length; i++) {
        expect(dial[i]!.time, name).toBeLessThanOrEqual(dial[i - 1]!.time + 1e-9);
        expect(dial[i]!.kmh, name).toBeGreaterThan(dial[i - 1]!.kmh - 0.6);
      }
      // The last part of the dial is there for a reason, for whoever has the time and the room to swing.
      // A reflex leaves the racket as fast as the ball lets it, whatever the dial says, and so does a ball at full stretch.
      // From the back a rulo is so short that only the net decides how fast it can go, and a drop shot always is.
      // So does a drive with all the topspin there is from right at the glass, and a bandeja from there hardly gets there any sooner with everything I have.
      const room = shot !== 'drop' && (shot !== 'rulo' || Math.abs(c.y) < 7) && (shot !== 'bandeja' || Math.abs(c.y) < 9) && (shot !== 'ground' || spin < 1 || Math.abs(c.y) < 8.5);
      if (room && c.rush < 0.5 && c.jam < 0.5 && c.reflex < 0.5 && c.lunge === 0) expect(dial[8]!.time, name).toBeLessThan(0.997 * dial[6]!.time);
    };
    // After the first forty only people with flair: nobody else has a shot between the legs.
    for (let seed = 1; seed <= 140; seed++) {
      const r = new Rally(contextFor([8, 6, 4, 2][seed % 4]!, seed, seed > 40 ? 'magician' : undefined)).start(seed, seed % 4, seed % 2 === 0);
      while (!r.over) {
        const own = decide(r, newChoice());
        for (const c of r.contacts) {
          // From right behind the net the ball goes steeply up, and then a lower one is slower.
          if (!c.ok || Math.abs(c.y) < 1.5) continue;
          for (const { name, apex, targets } of own.shot === 'serve' ? [SHOT_SPECS.serve] : legalShots(c, r.isReturn)) {
            if (apex > 0 || !dialsOn(name)) continue;
            seen.add(name);
            const dir = facing(teamOf(r.hitter));
            for (const [tx, ty] of name === 'serve' ? [[own.tx, own.ty] as const] : targets.map(([x, y]) => [x * dir, y * dir] as const))
              for (const spin of [SPINS[name].usual, 1, SPINS[name].kind === 'both' ? -1 : 0]) check(r, c, name, spin, tx, ty);
          }
        }
        r.play(own);
      }
    }
    expect(seen).toEqual(new Set(dials.filter((s) => SHOT_SPECS[s].apex === 0)));
  });
});

describe('everything I have', () => {
  /** How often a kick smash and a smash go in at this level, over the same kind of balls. */
  const goodAt = (shot: Shot, rating: number, power: number, spin: number): number => {
    let sum = 0;
    let n = 0;
    for (let seed = 1; n < 240; seed++) {
      const r = new Rally(contextFor(rating, seed)).start(seed, seed % 4, seed % 2 === 0);
      while (!r.over && n < 240) {
        const c = r.contacts[Kind.Overhead]!;
        if (c.ok && Math.abs(c.y) < 6) {
          const [tx, ty] = plainTarget(r, c.kind, shot);
          const p = previewShot(r, { contact: c.kind, shot, risk: 'normal', power, spin, tx, ty, px: NaN, py: NaN });
          // One that only just comes back didn't go well either.
          sum += p.chanceIn - p.weak;
          n++;
        }
        r.play(decide(r, newChoice()));
      }
    }
    return sum / n;
  };
  test('misses a lot with a smash, and less the better I get', () => {
    for (const shot of ['kick', 'smash'] as const) {
      const all = [7.5, 5, 2.5].map((rating) => goodAt(shot, rating, 1, 1));
      const usual = goodAt(shot, 5, 0, SPINS[shot].usual);
      // A kick smash is hard to learn: at level 5 one in four still goes wrong, with nothing special about it.
      expect(usual, shot).toBeGreaterThan(shot === 'kick' ? 0.73 : 0.85);
      // Over 2,000 balls a flat smash with everything goes in 91 times in 100, and the usual one always.
      expect(all[1], shot).toBeLessThan(usual - 0.06);
      expect(all[1]! - all[0]!, shot).toBeGreaterThan(0.05);
      expect(all[2]! - all[1]!, shot).toBeGreaterThan(0.05);
    }
  });

  test('a sky-high lob is harder to place than my usual one', () => {
    const at = (power: number, skill: number): number => spread('lob', SPINS.lob.usual, 8, skill, power);
    for (const skill of [20, 50, 80]) {
      expect(at(-1, skill)).toBeGreaterThan(1.05 * at(0, skill));
      expect(at(-1, skill)).toBeGreaterThan(at(-0.5, skill));
    }
    expect(at(-1, 80) / at(0, 80)).toBeLessThan(at(-1, 20) / at(0, 20));
  });
});

describe('spin', () => {
  test('that is usual gives the stroke every shot always had, apart from the volley', () => {
    for (const shot of dials) {
      if (shot === 'volley') continue;
      const before = strokeOf(averageHands, { shot, risk: 'normal' });
      // A flat smash is a lot faster than it was.
      if (shot === 'smash') before.pace *= BULLET.faster;
      const now = strokeOf(averageHands, { shot, risk: 'normal', power: 0, spin: SPINS[shot].usual });
      for (const k of ['pace', 'spread', 'absorb', 'margin', 'apex', 'read', 'recovery', 'heavy'] as const) expect(now[k], `${shot} ${k}`).toBeCloseTo(before[k], 6);
      // The serve's sidespin and topspin share one dial, so they are close and not equal. A kick smash has less of it
      // on purpose since it won by itself: the same one every time took two matches out of three.
      expect(Math.abs(now.top - before.top), shot).toBeLessThan(shot === 'kick' ? 40 : 12);
      expect(Math.abs(Math.abs(now.side) - before.side), shot).toBeLessThan(12);
    }
  });

  test('costs control on every shot, and more against a fast ball', () => {
    // The dial of a smash ends where that of a kick begins, so what a lot costs there is for `smash.test.ts`.
    for (const shot of dials.filter((s) => s !== 'smash')) {
      expect(cost(shot, 6), shot).toBeGreaterThan(1.005);
      expect(cost(shot, 24), shot).toBeGreaterThan(cost(shot, 6));
    }
    // On a volley that is what decides: hardly anything on a slow ball, a lot on a fast one.
    expect(cost('volley', 4)).toBeLessThan(1.15);
    expect(cost('volley', 24)).toBeGreaterThan(1.25);
  });

  test('and power cost a better player a lot less, more so the more there is of it', () => {
    for (const shot of dials) {
      if (shot !== 'smash') expect(cost(shot, 12, 80), shot).toBeLessThan(0.9 * cost(shot, 12, 20));
      const harder = (skill: number, power: number): number => spread(shot, SPINS[shot].usual, 12, skill, power) / spread(shot, SPINS[shot].usual, 12, skill, 0);
      expect(harder(80, 0.5), shot).toBeLessThan(0.8 * harder(20, 0.5));
      expect(harder(80, 1), shot).toBeLessThan(0.8 * harder(20, 1));
      // It is never free, not for the best either.
      expect(harder(100, 1), shot).toBeGreaterThan(1.02);
    }
  });

  test('and everything together too: the same ball at full power goes in more often in better hands', () => {
    // Over a number of balls: how often it lands in, with the usual swing and with everything, and how much wider the circle gets.
    const lands = (shot: Shot, rating: number): [usual: number, full: number, wider: number] => {
      const ctx = contextFor(rating, 0);
      const sum: [number, number, number] = [0, 0, 0];
      let left = 30;
      for (const { r, ch } of positions(shot)) {
        const mine = new Rally(ctx).copyFrom(r);
        mine.ctx = ctx;
        for (const c of mine.contacts) if (c.ok) gauge(ctx.seats[r.hitter]!.player, c);
        const [usual, full] = [previewShot(mine, ch), previewShot(mine, withPower(ch, 1))];
        sum[0] += usual.chanceIn / 30;
        sum[1] += full.chanceIn / 30;
        sum[2] += Math.sqrt((full.ellipse.long * full.ellipse.short) / (usual.ellipse.long * usual.ellipse.short)) / 30;
        if (--left === 0) break;
      }
      return sum;
    };
    for (const shot of ['volley', 'ground', 'bandeja', 'vibora', 'smash'] as const) {
      const [weak, strong] = [lands(shot, 8), lands(shot, 2)];
      // A weak arm gets less out of it as well, so the difference is in what goes wrong and not in what it costs.
      expect(1 - strong[1], shot).toBeLessThan(0.8 * (1 - weak[1]));
      // Aimed at the middle of the box a small circle stays in anyway: the best pay for power in how close to a line they can aim.
      expect(strong[0], shot).toBeGreaterThan(strong[1] - 1e-9);
      expect(strong[2], shot).toBeGreaterThan(1.1);
    }
  });

  test('turns with the arm: the same way wherever the ball goes, and the other way for a left-hander', () => {
    const hand = (leftHanded: boolean): ReturnType<typeof skillsOf> => skillsOf(somebody(50).attributes, undefined, null, leftHanded);
    const c = Object.assign(new Contact(), { ok: true, kind: Kind.Overhead, t: 0.7, x: 1, z: 2.4, slack: 1, comfort: 1, forehand: true });
    const l = still();
    const { physics } = positionFor('vibora').r.ctx;
    const turn = (shot: Shot, leftHanded: boolean, dir: number, tx: number): number => {
      c.y = -4 * dir;
      const s = strokeOf(hand(leftHanded), { shot, risk: 'normal', power: 0, spin: 1 });
      solveLaunch(physics, s, c, 1, tx, 7 * dir, l);
      return Math.sign(l.wz);
    };
    for (const dir of [1, -1])
      for (const tx of [-4, 4]) {
        // Seen from above a right-hander brushes the outside of an overhead against the clock, and cuts a serve with it.
        for (const shot of ['vibora', 'bandeja'] as const) {
          expect(turn(shot, false, dir, tx), shot).toBe(1);
          expect(turn(shot, true, dir, tx), shot).toBe(-1);
        }
        expect(turn('serve', false, dir, tx)).toBe(-1);
        expect(turn('serve', true, dir, tx)).toBe(1);
      }
  });

  test('curls a víbora away from the arm that hit it, and sends it back to that side off their glass', () => {
    for (let n = 0; n < 6; n++) {
      const { r, ch } = positionFor('vibora', (x) => x.r.contacts[x.ch.contact]!.z > 1.8 + n / 10);
      const { skills } = r.ctx.seats[r.hitter]!;
      const right = facing(teamOf(r.hitter));
      const path = (hand: number): { atGlass: number; after: number } => {
        const was = skills.hand;
        skills.hand = hand;
        const f = perfectFlight(r, { ...ch, tx: 0, spin: 1 });
        skills.hand = was;
        const at = f.stage.findIndex((s, i) => i < f.n && s === 2);
        const end = f.n - 1;
        return { atGlass: f.x[at]! * right, after: ((f.x[end]! - f.x[at]!) / Math.abs(f.y[end]! - f.y[at]!)) * right };
      };
      expect(path(1).atGlass).toBeLessThan(path(-1).atGlass - 0.4);
      expect(path(1).after).toBeGreaterThan(path(-1).after + 0.1);
    }
  });

  test('makes a slice stay lower off their glass, and a safe bandeja come up higher', () => {
    for (const shot of ['volley', 'bandeja', 'vibora'] as const) {
      const rises = ({ r, ch }: At): Rise[] => [0, SPINS[shot].usual, 1].map((spin) => riseOf(perfectFlight(r, withSpin(ch, spin))));
      // From close to the net a flat one can come all the way back.
      const at = positionFor(shot, (x) => rises(x).every((u) => u.at === 'glass'));
      const { r, ch } = at;
      const up = rises(at);
      // A volley from far away only just gets to the glass, whatever its spin.
      expect(up[0]!.z, shot).toBeGreaterThan(up[1]!.z + 0.05);
      expect(up[1]!.z, shot).toBeGreaterThan(up[2]!.z + 0.08);
      // Soft and with little spin is the safe one.
      expect(previewShot(r, withPower(withSpin(ch, 0), -0.5)).chanceIn, shot).toBeGreaterThanOrEqual(previewShot(r, withPower(withSpin(ch, 1), 0.7)).chanceIn);
    }
  });

  test('of a drive goes both ways: slice stays low, topspin jumps', () => {
    const { r, ch } = positionFor('ground');
    const jumps = (spin: number): number => {
      const f = perfectFlight(r, withSpin(ch, spin));
      let top = 0;
      for (let i = 0; i < f.n; i++) if (f.stage[i]! > 0) top = Math.max(top, f.z[i]!);
      return top;
    };
    expect(jumps(-1)).toBeLessThan(jumps(0));
    expect(jumps(0)).toBeLessThan(jumps(1));
  });

  test('makes their answer less accurate, so a risky víbora is worth it for who can control it', () => {
    const after = (r: Rally, ch: Choice, spin: number): Rally => {
      const w = new Rally(r.ctx).copyFrom(r);
      w.play({ ...withSpin(ch, spin) });
      return w;
    };
    const { r, ch } = positionFor('vibora', (x) => [0, SPINS.vibora.usual, 1].every((spin) => !after(x.r, x.ch, spin).over));
    const answer = (spin: number): number => {
      const w = after(r, ch, spin);
      return Math.max(...w.contacts.filter((c) => c.ok).map((c) => c.heavy));
    };
    expect(answer(1)).toBeGreaterThan(0.1);
    expect(Math.abs(answer(SPINS.vibora.usual))).toBeLessThan(0.02);
    expect(answer(0)).toBeLessThan(-0.05);
  });

  test('is on the dial of every ball the game puts ready', () => {
    for (const shot of ['ground', 'volley', 'bandeja'] as const) {
      // Off their own glass most people slice it: that is another usual.
      const ch = plainChoice(positionFor(shot, ({ r }) => plainChoice(r).contact !== Kind.Glass).r);
      expect(ch.spin).toBe(SPINS[ch.shot].usual);
    }
  });
});

describe('a point from before there was a dial for spin', () => {
  const key = old.key as unknown as PointLog;
  const setup = old.setup as unknown as MatchSetup;

  test('goes exactly as it went', () => {
    old.hits.forEach(([time, hitter], i) => {
      const { rally } = rewind(setup, old.me, key, i);
      expect(rally.hitter).toBe(hitter);
      expect(rally.time).toBeCloseTo(time!, 8);
    });
  });

  test('is offered again in the words of now', () => {
    key.steps.forEach((s, i) => {
      if (s.choice.contact !== Kind.Volley) return;
      const now = asPlayedNow(s.choice);
      const { rally } = rewind(setup, old.me, key, i);
      expect(legalShots(rally.contacts[now.contact]!, rally.isReturn).map((x) => x.name)).toContain(now.shot);
      expect(now.spin).toBeDefined();
    });
  });
});
