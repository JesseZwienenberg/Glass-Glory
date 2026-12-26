import { describe, expect, test } from 'vitest';
import { Contact, Kind } from '../src/sim/contact.ts';
import { contextOf } from '../src/sim/context.ts';
import { makePlayer, mindOf, plainPlayer } from '../src/sim/players.ts';
import { decide } from '../src/sim/policy.ts';
import { perfectFlight, previewShot } from '../src/sim/preview.ts';
import { Rally, newChoice, type Choice } from '../src/sim/rally.ts';
import { SPINS, gauge, legalShots, skillsOf, spreadFactor, strokeOf } from '../src/sim/shots.ts';
import { ATTRIBUTES, SHOTS, type Attributes, type Shot, type SimPlayer } from '../src/sim/types.ts';
import { riseOf, type Rise } from '../src/match/film.ts';
import { asPlayedNow, plainChoice, plainTarget, withPower, withSpin } from '../src/match/options.ts';
import { rewind, type PointLog } from '../src/match/session.ts';
import type { MatchSetup } from '../src/sim/match.ts';
import old from './old-point.json' with { type: 'json' };

/** Somebody with this much of everything, from 0 to 100. */
const somebody = (skill: number): SimPlayer => ({ ...plainPlayer('x', 5), attributes: Object.fromEntries(ATTRIBUTES.map((a) => [a, skill])) as Attributes });
const averageHands = skillsOf(somebody(50).attributes);
const dials = SHOTS.filter((s) => s !== 'block');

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

interface At {
  r: Rally;
  ch: Choice;
}
/** The first ball in some rally that can be played like this. */
function positionFor(shot: Shot, fits: (at: At) => boolean = () => true): At {
  for (let seed = 1; ; seed++) {
    const p = (k: number): ReturnType<typeof makePlayer> => makePlayer({ id: `p${seed}-${k}`, rating: 4 });
    const pair = (a: number): { players: [ReturnType<typeof p>, ReturnType<typeof p>]; chemistry: number; tactic: 'balanced' } => ({ players: [p(a), p(a + 1)], chemistry: 0.5, tactic: 'balanced' });
    const r = new Rally(contextOf([pair(0), pair(2)], mindOf)).start(seed, seed % 4, seed % 2 === 0);
    while (!r.over) {
      const c = r.contacts.find((o) => o.ok && o.comfort > 0.6 && legalShots(o, r.isReturn).some((s) => s.name === shot));
      if (c) {
        const [tx, ty] = plainTarget(r, c.kind, shot);
        const at: At = { r, ch: { contact: c.kind, shot, risk: 'normal', power: 0, spin: SPINS[shot].usual, tx, ty, px: NaN, py: NaN } };
        if (fits(at)) return at;
      }
      r.play(decide(r, newChoice()));
    }
  }
}

describe('spin', () => {
  test('that is usual gives the stroke every shot always had, apart from the volley', () => {
    for (const shot of dials) {
      if (shot === 'volley') continue;
      const before = strokeOf(averageHands, { shot, risk: 'normal' });
      const now = strokeOf(averageHands, { shot, risk: 'normal', power: 0, spin: SPINS[shot].usual });
      for (const k of ['pace', 'spread', 'absorb', 'margin', 'apex', 'read', 'recovery', 'heavy'] as const) expect(now[k], `${shot} ${k}`).toBeCloseTo(before[k], 6);
      // The serve's sidespin and topspin share one dial, so they are close and not equal.
      expect(Math.abs(now.top - before.top), shot).toBeLessThan(12);
      expect(Math.abs(now.side - before.side), shot).toBeLessThan(12);
    }
  });

  test('costs control on every shot, and more against a fast ball', () => {
    for (const shot of dials) {
      expect(cost(shot, 6), shot).toBeGreaterThan(1.005);
      expect(cost(shot, 24), shot).toBeGreaterThan(cost(shot, 6));
    }
    // On a volley that is what decides: hardly anything on a slow ball, a lot on a fast one.
    expect(cost('volley', 4)).toBeLessThan(1.15);
    expect(cost('volley', 24)).toBeGreaterThan(1.25);
  });

  test('and power cost a better player less', () => {
    for (const shot of dials) {
      expect(cost(shot, 12, 90) - 1, shot).toBeLessThan(0.75 * (cost(shot, 12, 20) - 1));
      const harder = (skill: number): number => spread(shot, SPINS[shot].usual, 12, skill, 0.8) / spread(shot, SPINS[shot].usual, 12, skill, 0) - 1;
      expect(harder(90), shot).toBeLessThan(0.75 * harder(20));
    }
  });

  test('makes a slice stay lower off their glass, and a safe bandeja come up higher', () => {
    for (const shot of ['volley', 'bandeja', 'vibora'] as const) {
      const rises = ({ r, ch }: At): Rise[] => [0, SPINS[shot].usual, 1].map((spin) => riseOf(perfectFlight(r, withSpin(ch, spin))));
      // From close to the net a flat one can come all the way back.
      const at = positionFor(shot, (x) => rises(x).every((u) => u.at === 'glass'));
      const { r, ch } = at;
      const up = rises(at);
      expect(up[0]!.z, shot).toBeGreaterThan(up[1]!.z + 0.1);
      expect(up[1]!.z, shot).toBeGreaterThan(up[2]!.z + 0.1);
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
    const { r, ch } = positionFor('vibora');
    const answer = (spin: number): number => {
      const w = new Rally(r.ctx).copyFrom(r);
      w.play({ ...withSpin(ch, spin) });
      return Math.max(...w.contacts.filter((c) => c.ok).map((c) => c.heavy));
    };
    expect(answer(1)).toBeGreaterThan(0.1);
    expect(Math.abs(answer(SPINS.vibora.usual))).toBeLessThan(0.02);
    expect(answer(0)).toBeLessThan(-0.05);
  });

  test('is on the dial of every ball the game puts ready', () => {
    for (const shot of ['ground', 'volley', 'bandeja'] as const) {
      const ch = plainChoice(positionFor(shot).r);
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
