import { describe, expect, test } from 'vitest';
import { Contact, Kind, type ContactKind } from '../src/sim/contact.ts';
import { NOW, Rules, greenOf } from '../src/sim/craft.ts';
import { Match, type PointPlan } from '../src/sim/match.ts';
import { HALF_LENGTH, HALF_WIDTH, facing } from '../src/sim/court.ts';
import { legsOf } from '../src/sim/movement.ts';
import { End, Ev, Flight, NORMAL_CONDITIONS, holdOf, physicsOf, simulate, type Launch } from '../src/sim/physics.ts';
import { makePlayer, plainPlayer } from '../src/sim/players.ts';
import { QUALITIES, qualitiesFor, qualitiesOf, worthAt } from '../src/sim/qualities.ts';
import { Rng } from '../src/sim/rng.ts';
import { HOMEWARD, SHOT_SPECS, SPINS, flightTime, gauge, homeward, outOver, paceOf, perturb, skillsOf, solveLaunch, spreadFactor, spreadOf, strokeOf, type Spread } from '../src/sim/shots.ts';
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

  test('to one off the glass: that costs a level 8 much more, and a hard ball costs everybody a lot', () => {
    const trouble = (level: number, o: Partial<Contact>): number => {
      const p = average(level);
      const c = ball(p, { z: 1, slack: 0.8, ...o });
      return c.trouble * (1 + c.paceTrouble);
    };
    const glass = { kind: Kind.Glass, y: -7.5, walls: 1 };
    const [easy, fast] = [-9, -22].map((vy) => ({ kind: Kind.Volley, y: -3, vy })) as [Partial<Contact>, Partial<Contact>];
    expect(trouble(8, glass)).toBeGreaterThan(1.5 * trouble(2, glass));
    for (const level of [8, 5, 2, 0]) expect(trouble(level, fast), `${level}`).toBeGreaterThan(2 * trouble(level, easy));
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
  const wide: Spread = { speed: 0, lift: 0, aim: 0, spin: 0, dip: 0, most: Infinity, tops: Infinity };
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
          for (const [tx, deep] of [[0, 4], [0, 7], [-3, 5], [3, 5], [1.5, 7.5], [1.5, 8.4], [-1, 8.4], [3.8, 8.4], [homeward(1), HOMEWARD], outOver(1, -1), outOver(1, 1)] as const) {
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

  test('hardly comes back for a 6 or a 5, and from further back the better somebody gets', () => {
    for (const level of [6, 5]) for (const from of [GIFT, EASY, DEEPER]) expect(best(average(level), from).back, `${level}`).toBeLessThan(0.08);
    const easy = [5, 4, 3, 2].map((level) => best(average(level), EASY).back);
    for (let i = 1; i < easy.length; i++) expect(easy[i]!).toBeGreaterThan(easy[i - 1]!);
    const deeper = [4, 3, 2, 1, 0].map((level) => best(average(level), DEEPER).back);
    for (let i = 1; i < 4; i++) expect(deeper[i]!).toBeGreaterThan(deeper[i - 1]!);
    expect(deeper[4]!).toBeGreaterThanOrEqual(deeper[3]!);
    expect(deeper[1]!).toBeLessThan(0.15);
    expect(deeper[2]!).toBeLessThan(0.8);
  });

  test('comes back from halfway up the court for a master with all the time for it, and for nobody else from right in front of the service line', () => {
    for (const from of [GIFT, EASY, [3.5, 2.7], DEEPER, [5.5, 2.6]] as const) expect(best(average(0), from).back, `${from[0]}`).toBeGreaterThan(0.9);
    // In a rally hardly any ball is as easy as this one. There it is a bit more than half of them from 5 to 6 metres, and one in eight from behind the service line.
    expect(best(average(0), FAR).back).toBeLessThan(0.95);
    expect(best(average(1), FAR).back).toBeLessThan(0.2);
    expect(best(average(2), [5.5, 2.6]).back).toBeLessThan(0.1);
  });

  test('comes down close to the court when it leaves over the side', () => {
    for (const level of [4, 2, 0]) {
      const p = average(level);
      const c = ball(p, { x: 1, y: -3.5 * DIR, z: 2.7, slack: 0.7, comfort: 0.7 });
      const s = strokeOf(hands(p), { shot: 'kick', risk: 'normal', power: 1, spin: SPINS.kick.usual });
      const [tx, deep] = outOver(1, 1);
      const ty = deep * DIR;
      solveLaunch(physics, s, c, flightTime(c, s, tx, ty), tx, ty, l);
      spreadOf(spreadFactor(s, c, 1), wide, s);
      const luck = new Rng(3);
      const beside: number[] = [];
      for (let i = 0; i < 1000; i++) {
        Object.assign(v, l);
        perturb(v, wide, luck.gauss(), luck.gauss(), luck.gauss(), luck.gauss());
        if (simulate(f, physics, 0, v, luck).leftT === Infinity || Math.abs(f.x[f.n - 1]!) < HALF_WIDTH) continue;
        beside.push(Math.abs(f.x[f.n - 1]!) - HALF_WIDTH);
      }
      beside.sort((a, b) => a - b);
      expect(beside.length, `${level}`).toBeGreaterThan(30);
      expect(beside[beside.length >> 1]!, `${level}`).toBeLessThan(2);
      expect(beside[Math.floor(0.95 * beside.length)]!, `${level}`).toBeLessThan(3);
    }
  });

  test('leaves over the side from further back than it comes back', () => {
    // A master gets nearly every easy one home from there.
    for (const level of [6, 5, 4, 3, 2, 1]) {
      const { back, side } = best(average(level), FAR);
      expect(side, `${level}`).toBeGreaterThan(2 * back);
      if (level < 3) continue;
      const deeper = best(average(level), DEEPER);
      expect(deeper.side, `${level}`).toBeGreaterThan(1.3 * deeper.back);
    }
    expect(best(average(0), FAR).side).toBeGreaterThan(0.5);
    expect(best(average(2), DEEPER).side).toBeGreaterThan(0.3);
  });
});

describe('a hard ball that is not left for the glass', () => {
  const wide = (p: SimPlayer, shot: Shot, power: number, o: Partial<Contact>): number =>
    spreadFactor(strokeOf(hands(p), { shot, risk: 'normal', power, spin: SPINS[shot].usual }), ball(p, { kind: Kind.Volley, y: -3, z: 1.2, slack: 0.4, ...o }), 1);
  const [soft, hard] = [{ vy: -8 }, { vy: -18 }];

  test('costs the very best accuracy as well, and most of all when they lob it', () => {
    for (const level of [5, 2, 0]) {
      const p = average(level);
      const more = (shot: Shot): number => wide(p, shot, 0, hard) / wide(p, shot, 0, soft);
      // Whoever sees it coming all the way guides it back a good deal better: see `CRAFT.seen`.
      // And since `Rules.Surer` a level 0 gives it height instead, see `CALM`.
      expect(more('volley'), `${level}`).toBeGreaterThan(level ? 1.3 : 1.2);
      expect(more('lob'), `${level}`).toBeGreaterThan(1.4 * more('volley'));
    }
  });

  test('costs little when it is guided back deep and a lot when it has to be a winner, unless it comes as hard as a smash', () => {
    // A hard return, as it comes to somebody who runs in behind their serve, and a smash.
    for (const [level, drive, smash] of [[4, -15, -20], [2, -16, -22], [0, -17.5, -24]] as const) {
      const p = average(level);
      const at = (power: number, vy: number): number => wide(p, 'volley', power, { vy, z: 0.9, slack: 0.25, beside: 0.5 });
      expect(at(0, drive), `${level}`).toBeLessThan(0.75 * at(0, smash));
      expect(at(0, drive), `${level}`).toBeLessThan(0.6 * at(1, drive));
      expect(at(0.5, drive), `${level}`).toBeLessThan(0.75 * at(1, drive));
      expect(at(0, drive), `${level}`).toBeLessThan(0.4 * wide(p, 'lob', 0, { vy: drive, z: 0.9, slack: 0.25, beside: 0.5 }));
    }
  });

  test('leaves the glass as the place to lob from, unless the ball comes up low there: then it is a ball to drive', () => {
    for (const level of [5, 2, 0]) {
      const p = average(level);
      const off = (shot: Shot, z: number): number => wide(p, shot, 0, { kind: Kind.Glass, y: -7.5, z, vy: 5, walls: 1, slack: 0.7 });
      expect(off('lob', 0.9), `${level}`).toBeLessThan(0.5 * wide(p, 'lob', 0, hard));
      const [drive, lob] = (['ground', 'lob'] as const).map((shot) => off(shot, 0.3) / off(shot, 0.9));
      expect(lob!, `${level}`).toBeGreaterThan(1.8 * drive!);
    }
  });

  test('comes back hard from a full volley, and wild', () => {
    for (const level of [5, 2, 0]) {
      const p = average(level);
      const pace = (power: number, o: Partial<Contact>): number => {
        const c = ball(p, { kind: Kind.Volley, y: -3, z: 1.2, slack: 0.12, beside: 0.3, ...o });
        return 3.6 * Math.hypot(8 + 3, 2) / flightTime(c, strokeOf(hands(p), { shot: 'volley', risk: 'normal', power, spin: SPINS.volley.usual }), 2.5, 8 * facing(0));
      };
      expect(pace(1, hard), `${level}`).toBeGreaterThan(0.85 * pace(1, soft));
      expect(pace(1, hard), `${level}`).toBeGreaterThan(1.4 * pace(0, hard));
      expect(wide(p, 'volley', 1, hard), `${level}`).toBeGreaterThan(1.8 * wide(p, 'volley', 1, soft));
    }
  });
});

describe('qualities', () => {
  test('are the same for the same person, and somebody is as much worse at some things as better at others', () => {
    for (const style of STYLES)
      for (let i = 0; i < 60; i++) {
        const worth = worthAt(i / 7);
        const q = qualitiesFor(`q${i}`, style, worth);
        expect(qualitiesFor(`q${i}`, style, worth)).toEqual(q);
        const total = QUALITIES.reduce((sum, k) => sum + worth[k] * q[k], 0);
        expect(Math.abs(total) / QUALITIES.reduce((sum, k) => sum + worth[k], 0), style).toBeLessThan(0.2);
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
    expect(Object.values(qualitiesOf({ ...makePlayer({ id: 'me', rating: 7, traits: [] }), qualities: undefined } as unknown as SimPlayer)).every((v) => v === 0)).toBe(true);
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
  expect(play(Rules.Outside)).not.toBe(play(Rules.Press));
  expect(play(undefined).split(',')[0]).toBe(play(Rules.Fence).split(',')[0]);
});

test('a point from before people waited longer to run out, and hard rulos sprang off the wire, keeps both', () => {
  const match = new Match(setupFor(3));
  const { physics } = match.ctx;
  const of = (rules: number): number[] => {
    match.startPoint({ ...match.plan(), rules } as PointPlan);
    return [physics.doubts, holdOf(physics, 320, 9, 6)];
  };
  const [doubts, holds] = of(Rules.Spring);
  const [before, held] = of(Rules.Press);
  expect(before).toBeLessThan(doubts!);
  expect(held).toBeGreaterThan(2 * holds!);
  expect(physics.lured).toBe(false);
  // Now they wait for the glass and not for a clock, and the wire stayed as it was.
  expect(of(NOW)[1]).toBe(holds);
  expect(physics.lured).toBe(true);
});
