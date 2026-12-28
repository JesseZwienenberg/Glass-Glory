import { describe, expect, test } from 'vitest';
import { Contact, Kind, type ContactKind } from '../src/sim/contact.ts';
import { NOW, Rules, greenOf } from '../src/sim/craft.ts';
import { Match, type PointPlan } from '../src/sim/match.ts';
import { HALF_LENGTH, HALF_WIDTH, facing } from '../src/sim/court.ts';
import { legsOf } from '../src/sim/movement.ts';
import { End, Ev, Flight, NORMAL_CONDITIONS, physicsOf, simulate, type Launch } from '../src/sim/physics.ts';
import { makePlayer, plainPlayer } from '../src/sim/players.ts';
import { QUALITIES, WORTH, qualitiesFor, qualitiesOf } from '../src/sim/qualities.ts';
import { Rng } from '../src/sim/rng.ts';
import { OVER_SIDE, SHOT_SPECS, SPINS, flightTime, gauge, overSide, paceOf, perturb, skillsOf, solveLaunch, spreadFactor, spreadOf, strokeOf, type Spread } from '../src/sim/shots.ts';
import { STYLES, type Shot, type SimPlayer } from '../src/sim/types.ts';
import { setupFor } from './helpers.ts';

const LEVELS = [8, 7, 6, 5, 4, 3, 2, 1, 0];
const average = (level: number, by: Partial<Record<Shot, number>> = {}): SimPlayer => {
  const p = plainPlayer(`a${level}`, level);
  return { ...p, qualities: { ...qualitiesOf(p), ...Object.fromEntries(QUALITIES.map((q) => [q, 0])), ...by } };
};
const hands = (p: SimPlayer) => skillsOf(p.attributes, undefined, null, false, undefined, qualitiesOf(p));
const ball = (p: SimPlayer, o: Partial<Contact> = {}): Contact =>
  gauge(p, Object.assign(new Contact(), { ok: true, kind: Kind.Overhead, t: 0.8, x: 0.5, y: -2.5, z: 2.8, vy: -6, slack: 1, comfort: 1, forehand: true, ...o }));
const speed = (p: SimPlayer, shot: Shot, power = 0): number => 3.6 * paceOf(strokeOf(hands(p), { shot, risk: 'normal', power, spin: SPINS[shot].usual }), ball(p));

describe('what a level does', () => {
  test('to power: every level hits harder, and a level 8 has two thirds of the smash of a master at most', () => {
    for (const shot of ['smash', 'kick', 'vibora', 'bajada', 'bandeja', 'ground', 'serve', 'volley'] as const)
      for (let i = 1; i < LEVELS.length; i++) expect(speed(average(LEVELS[i]!), shot), `${shot} ${LEVELS[i]}`).toBeGreaterThan(speed(average(LEVELS[i - 1]!), shot));
    expect(speed(average(8), 'smash')).toBeLessThan(0.68 * speed(average(0), 'smash'));
    // Swinging as hard as they can does not make up for it: a stronger arm has more left.
    const left = (level: number): number => speed(average(level), 'smash', 1) / speed(average(level), 'smash');
    expect(left(8)).toBeLessThan(left(4) - 0.05);
    expect(left(4)).toBeLessThan(left(0) - 0.05);
  });

  test('to nobody\'s smash that it is not their hardest ball, and at 8 a wild one', () => {
    const wide = (level: number, shot: Shot, power: number): number => {
      const p = average(level);
      return spreadFactor(strokeOf(hands(p), { shot, risk: 'normal', power, spin: SPINS[shot].usual }), ball(p), 1);
    };
    for (const level of LEVELS)
      for (const shot of ['serve', 'return', 'ground', 'volley', 'bandeja', 'kick'] as const) expect(speed(average(level), 'smash', 1), `${shot} ${level}`).toBeGreaterThan(speed(average(level), shot, 1));
    for (const power of [0, 1]) expect(wide(8, 'smash', power)).toBeGreaterThan(1.8 * wide(6, 'smash', power));
    // And the rest of what they hit is slower as well.
    for (const shot of ['serve', 'ground', 'volley'] as const) expect(speed(average(8), shot), shot).toBeLessThan(0.82 * speed(average(0), shot));
  });

  test('to legs and eyes: an 8 is slower to see where a ball goes, and to get there', () => {
    const [weak, strong] = [8, 0].map((level) => legsOf(average(level).attributes));
    expect(weak!.reaction).toBeGreaterThan(1.5 * strong!.reaction);
    expect(weak!.topSpeed).toBeLessThan(0.85 * strong!.topSpeed);
  });

  test('to accuracy: more with every level, and small circles for the very best alone', () => {
    const wide = (level: number, shot: Shot, rules?: Rules): number => skillsOf(average(level).attributes, undefined, null, false, rules).spread[SHOT_SPECS[shot].id]!;
    for (const shot of ['serve', 'ground', 'lob', 'volley', 'bandeja', 'smash'] as const) {
      for (let i = 1; i < LEVELS.length; i++) expect(wide(LEVELS[i]!, shot), `${shot} ${LEVELS[i]}`).toBeLessThan(wide(LEVELS[i - 1]!, shot));
      expect(wide(0, shot), shot).toBeLessThan(0.45 * wide(7, shot));
      // Against how it was before: a lot at 0, nothing to see at 6 and weaker.
      const less = (level: number): number => wide(level, shot) / wide(level, shot, Rules.Ends);
      expect(less(0)).toBeLessThan(0.65);
      expect(less(1)).toBeLessThan(0.8);
      for (const level of [8, 7, 6]) expect(less(level)).toBeGreaterThan(0.99);
    }
  });

  test('to spin: hardly any at 7 and 8, and asking for more costs them a lot of accuracy', () => {
    const spin = LEVELS.map((level) => hands(average(level)).spin[SHOT_SPECS.kick.id]!);
    for (let i = 1; i < spin.length; i++) expect(spin[i]!).toBeGreaterThan(spin[i - 1]!);
    expect(spin[0]!).toBeLessThan(0.2);
    expect(spin[1]!).toBeLessThan(0.35);
    const cost = (level: number, shot: Shot): number => {
      const p = average(level);
      const wide = (amount: number): number => spreadFactor(strokeOf(hands(p), { shot, risk: 'normal', power: 0, spin: amount }), ball(p), 1);
      return wide(1) / wide(SPINS[shot].usual);
    };
    for (const shot of ['ground', 'bandeja', 'vibora', 'kick'] as const) {
      expect(cost(7.5, shot), shot).toBeGreaterThan(1.3);
      expect(cost(1, shot) - 1, shot).toBeLessThan(0.25 * (cost(7.5, shot) - 1));
    }
  });

  test('to a hard ball and one off the glass: they cost a level 8 much more', () => {
    const trouble = (level: number, o: Partial<Contact>): number => {
      const p = average(level);
      const c = ball(p, { z: 1, slack: 0.8, ...o });
      return c.trouble * (1 + c.paceTrouble);
    };
    const glass = { kind: Kind.Glass, y: -7.5, walls: 1 };
    const fast = { kind: Kind.Volley, y: -3, vy: -22 };
    expect(trouble(8, glass)).toBeGreaterThan(1.5 * trouble(2, glass));
    expect(trouble(8, fast)).toBeGreaterThan(1.3 * trouble(2, fast));
  });

  test('to everything: a level 0 misses with less than half the spread of a level 8', () => {
    for (const { name, id } of Object.values(SHOT_SPECS)) {
      const [weak, strong] = [8, 0].map((level) => hands(average(level)).spread[id]!);
      expect(strong!, name).toBeLessThan(0.8 * weak!);
    }
    expect(greenOf(average(8).attributes)).toBeCloseTo(1, 1);
    expect(greenOf(average(0).attributes)).toBeCloseTo(0, 1);
  });
});

describe('a smash that nobody gets to', () => {
  const physics = physicsOf(NORMAL_CONDITIONS);
  const l = {} as Launch;
  const v = {} as Launch;
  const f = new Flight();
  const wide: Spread = { speed: 0, lift: 0, aim: 0, spin: 0, dip: 0, most: Infinity };
  const DIR = facing(0);
  /**
   * The share of tries that come back over the net and that leave over the side, each hit in the best way there is for it, from this
   * far and this high. `glass` is the most often that one way of hitting it brings the ball to the own back glass.
   */
  const best = (p: SimPlayer, [far, high]: readonly [number, number]): { back: number; side: number; glass: number } => {
    const c = ball(p, { x: 1, y: -far * DIR, z: high, slack: 0.7, comfort: 0.7 });
    const most = { back: 0, side: 0, glass: 0 };
    const tries = 80;
    for (const shot of ['smash', 'kick'] as const)
      for (const power of [0, 0.5, 1])
        for (const spin of [0, 0.4, 0.75, 1])
          for (const [tx, deep] of [[0, 4], [0, 7], [-3, 5], [3, 5], [1.5, 7.5], [1.5, 8.4], [overSide(1, -1), OVER_SIDE], [overSide(1, 1), OVER_SIDE]] as const) {
            const s = strokeOf(hands(p), { shot, risk: 'normal', power, spin });
            const ty = deep * DIR;
            solveLaunch(physics, s, c, flightTime(c, s, tx, ty), tx, ty, l);
            spreadOf(spreadFactor(s, c, 1), wide, s);
            const luck = new Rng(9);
            const n = { back: 0, side: 0, glass: 0 };
            for (let i = 0; i < tries; i++) {
              Object.assign(v, l);
              perturb(v, wide, luck.gauss(), luck.gauss(), luck.gauss(), luck.gauss());
              const { end } = simulate(f, physics, 0, v, luck);
              const last = f.n - 1;
              if (end === End.CameBack) n.back++;
              else if (end === End.LeftCourt && Math.abs(f.x[last]!) > HALF_WIDTH - 0.1) n.side++;
              for (let e = 0; e < f.events; e++) if (f.evKind[e] === Ev.Glass && f.evY[e]! * DIR < -HALF_LENGTH + 0.2) n.glass++;
            }
            for (const k of ['back', 'side', 'glass'] as const) most[k] = Math.max(most[k], n[k] / tries);
          }
    return most;
  };
  const GIFT = [1.5, 2.9] as const;
  const EASY = [2.5, 2.8] as const;
  const DEEPER = [4.5, 2.6] as const;
  const FAR = [6.8, 2.5] as const;

  test('just does not come back at 7 and 8, not even on a gift', () => {
    for (const level of [8, 7.5, 7]) for (const from of [GIFT, EASY, DEEPER]) expect(best(average(level), from).back, `${level}`).toBeLessThan(0.02);
  });

  test('does not come back at 7 with the best racket and a trained smash either', () => {
    const plain = average(7);
    const p: SimPlayer = { ...plain, attributes: { ...plain.attributes, smash: plain.attributes.smash + 15 }, racket: { id: 'much', power: 0.12, control: 0, sweet: 0 } };
    expect(speed(p, 'smash', 1)).toBeGreaterThan(speed(plain, 'smash', 1));
    for (const from of [GIFT, EASY, DEEPER]) expect(best(p, from).back).toBeLessThan(0.08);
  });

  test('comes back for a 6 only now and then on a gift, for an average 5 more often, and from further back the better somebody gets', () => {
    expect(best(average(6), GIFT).back).toBeGreaterThan(0.04);
    expect(best(average(6), DEEPER).back).toBeLessThan(0.04);
    expect(best(average(5), GIFT).back).toBeGreaterThan(best(average(6), GIFT).back);
    expect(best(average(5), DEEPER).back).toBeLessThan(0.08);
    const easy = [6, 5, 4, 3, 2].map((level) => best(average(level), EASY).back);
    for (let i = 1; i < easy.length; i++) expect(easy[i]!).toBeGreaterThan(easy[i - 1]!);
  });

  test('is hard to bring back from further away even for a master, and never gets to their own back glass', () => {
    expect(best(average(0), EASY).back).toBeGreaterThan(0.8);
    expect(best(average(0), DEEPER).back).toBeLessThan(0.6);
    expect(best(average(0), FAR).back).toBeLessThan(0.2);
    for (const level of [0, 2, 4]) for (const from of [GIFT, EASY, DEEPER, FAR]) expect(best(average(level), from).glass, `${level}`).toBe(0);
  });

  test('leaves over the side a lot more easily than it comes back', () => {
    for (const level of [6, 5, 4, 3, 2, 1, 0])
      for (const from of [DEEPER, FAR]) {
        const { back, side } = best(average(level), from);
        expect(side, `${level}`).toBeGreaterThan(back);
        if (level <= 4) expect(side, `${level}`).toBeGreaterThan(1.8 * back);
      }
    expect(best(average(0), FAR).side).toBeGreaterThan(0.6);
    expect(best(average(2), DEEPER).side).toBeGreaterThan(0.4);
  });
});

describe('qualities', () => {
  test('are the same for the same person, and somebody is as much worse at some things as better at others', () => {
    for (const style of STYLES)
      for (let i = 0; i < 60; i++) {
        const q = qualitiesFor(`q${i}`, style);
        expect(qualitiesFor(`q${i}`, style)).toEqual(q);
        const total = QUALITIES.reduce((sum, k) => sum + WORTH[k] * q[k], 0);
        expect(Math.abs(total) / QUALITIES.reduce((sum, k) => sum + WORTH[k], 0), style).toBeLessThan(0.2);
      }
  });

  test('make quick and slow people of the same level', () => {
    const quick = Array.from({ length: 300 }, (_, i) => legsOf(makePlayer({ id: `legs${i}`, rating: 7 }).attributes, 0, null, undefined, qualitiesOf(makePlayer({ id: `legs${i}`, rating: 7 })).legs).topSpeed).sort((a, b) => a - b);
    expect(quick[285]! / quick[15]!).toBeGreaterThan(1.3);
  });

  test('decide what somebody does best: a good blocker stays accurate against a hard ball, and another does not', () => {
    /** How much wider a bad blocker's block is than a good one's, for a ball that comes this hard. */
    const apart = (level: number, vy: number): number => {
      const [good, bad] = [18, -18].map((blocking) => {
        const p = { ...average(level), qualities: { ...average(level).qualities, blocking } } as SimPlayer;
        return spreadFactor(strokeOf(hands(p), { shot: 'volley', risk: 'normal', power: -0.5, spin: 0.25 }), ball(p, { kind: Kind.Volley, y: -2.5, z: 1.1, vy, slack: 0.4 }), 1);
      });
      return bad! / good!;
    };
    // From 14 m/s is the hardest ball in ten at the net: harder ones hardly come by.
    for (const level of [7.5, 5, 2]) {
      expect(apart(level, -15), `${level}`).toBeGreaterThan(1.7);
      expect(apart(level, -8), `${level}`).toBeLessThan(1.05);
    }
    const side = (forehand: boolean, by: Partial<Record<'forehand' | 'backhand' | 'offGlass', number>>, kind: ContactKind = Kind.Ground): number => {
      const p = { ...average(5), qualities: { ...average(5).qualities, ...by } } as SimPlayer;
      return ball(p, { kind, forehand, z: 0.9, y: -6.5 }).trouble;
    };
    expect(side(false, { backhand: 15 })).toBeLessThan(side(false, { backhand: -15 }));
    expect(side(true, { backhand: 15 })).toBe(side(true, { backhand: -15 }));
    expect(side(true, { offGlass: 15 }, Kind.Glass)).toBeLessThan(side(true, { offGlass: -15 }, Kind.Glass));
    expect(side(true, { offGlass: 15 })).toBe(side(true, { offGlass: -15 }));
  });

  test('and a hard ball at the feet or into the body comes back loose, less so from a good blocker', () => {
    const block = (level: number, blocking: number, o: Partial<Contact>): { wide: number; time: number; c: Contact } => {
      const p = { ...average(level), qualities: { ...average(level).qualities, blocking } } as SimPlayer;
      const c = ball(p, { kind: Kind.Volley, y: -3, z: 1.1, slack: 0.1, beside: 0.8, ...o });
      const s = strokeOf(hands(p), { shot: 'volley', risk: 'normal', power: -0.3, spin: 0.25 });
      return { wide: spreadFactor(s, c, 1), time: flightTime(c, s, 1, 7), c };
    };
    for (const [level, vy] of [[5, -21], [2, -30], [0, -35]] as const) {
      const [easy, feet, body] = [{}, { z: 0.35 }, { beside: 0 }].map((o) => block(level, 0, { vy, ...o }));
      expect(feet!.wide, `${level}`).toBeGreaterThan(1.7 * easy!.wide);
      expect(body!.wide, `${level}`).toBeGreaterThan(1.25 * easy!.wide);
      // It floats back, slower and higher, so whoever smashed gets an easy next one.
      for (const hard of [feet!, body!]) expect(hard.time, `${level}`).toBeGreaterThan(1.05 * easy!.time);
      expect(block(level, 18, { vy, z: 0.35 }).c.jam).toBeLessThan(0.4 * block(level, -18, { vy, z: 0.35 }).c.jam);
      // With time to step aside, or when it does not come hard, nobody is jammed.
      expect(block(level, 0, { vy, beside: 0, slack: 0.35 }).c.jam).toBeLessThan(0.25);
      expect(block(level, 0, { vy: -9, z: 0.35 }).c.jam).toBe(0);
    }
  });

  test('of whoever holds the phone do not exist until training gives them: they start with none', () => {
    expect(Object.values(qualitiesOf({ ...makePlayer({ id: 'me', rating: 7 }), qualities: undefined } as unknown as SimPlayer)).every((v) => v === 0)).toBe(true);
  });
});

test('a point from before all this is played by its own rules', () => {
  const play = (rules: number | undefined): string => {
    const match = new Match(setupFor(3));
    const { rules: now, ...plan } = match.plan();
    expect(now).toBe(NOW);
    const r = match.startPoint({ ...plan, ...(rules === undefined ? {} : { rules }) } as PointPlan);
    expect(match.ctx.rules).toBe(rules ?? Rules.Before);
    return [...match.ctx.seats[0]!.skills.pace, match.ctx.seats[0]!.legs.topSpeed, r.winner].join();
  };
  expect(play(Rules.Reach)).not.toBe(play(Rules.Craft));
  expect(play(Rules.Craft)).not.toBe(play(Rules.Fence));
  expect(play(undefined).split(',')[0]).toBe(play(Rules.Fence).split(',')[0]);
});
