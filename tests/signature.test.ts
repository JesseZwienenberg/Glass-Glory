import { describe, expect, test } from 'vitest';
import { MOST, fitOf, newIn, signatureFrom } from '../src/data/kit.ts';
import { SIGNS, WAYS, signOf } from '../src/data/signatures.ts';
import { signsAtWork } from '../src/match/signs.ts';
import { blurFor } from '../src/match/read.ts';
import { Contact, Kind } from '../src/sim/contact.ts';
import { contextOf, seatOf } from '../src/sim/context.ts';
import { Match, type MatchSetup } from '../src/sim/match.ts';
import { legsOf } from '../src/sim/movement.ts';
import { End, Flight, NORMAL_CONDITIONS, physicsOf, simulate, type Launch } from '../src/sim/physics.ts';
import { makePlayer, mindOf } from '../src/sim/players.ts';
import { decide } from '../src/sim/policy.ts';
import { Rally, newChoice, strainOf, type Choice } from '../src/sim/rally.ts';
import { Rng } from '../src/sim/rng.ts';
import { flightTime, gauge, legalShots, perturb, solveLaunch, spreadFactor, spreadOf, strokeOf } from '../src/sim/shots.ts';
import { flairOf, signaturesOn } from '../src/sim/signature.ts';
import type { Trait } from '../src/sim/traits.ts';
import { ATTRIBUTES, type Attributes, type Shot, type Signature, type SimPlayer } from '../src/sim/types.ts';
import { setupFor } from './helpers.ts';

const me = makePlayer({ id: 'sign', rating: 5, side: 'left' });
const having = (...signatures: Signature[]): SimPlayer => ({ ...me, signatures });
/** Somebody without strong or weak points, next to most people: every signature at its usual strength. */
const EVEN = { attributes: Object.fromEntries(ATTRIBUTES.map((k) => [k, 50 + MOST[k]])) as Attributes };
const sign = (id: string): Signature => signatureFrom(signOf(id)!, EVEN);
const seat = (p: SimPlayer, fatigue = 0, pressure = 0) => seatOf(p, 0, mindOf(p), fatigue, pressure);
const contact = (o: Partial<Contact>): Contact => Object.assign(new Contact(), { ok: true, kind: Kind.Ground, y: -6, z: 0.9, vy: -8, slack: 5, ...o });

function setupWith(seed: number, signatures: readonly Signature[] | undefined, o: Partial<MatchSetup> = {}): MatchSetup {
  const setup = { ...setupFor(seed), ...o };
  const [ours, theirs] = setup.pairs;
  return { ...setup, pairs: [{ ...ours, players: [{ ...ours.players[0], ...(signatures ? { signatures } : {}) }, ours.players[1]] }, theirs] };
}
/** Everything that happens in the first points of a match, as one text. */
function story(setup: MatchSetup, points: number): string {
  const m = new Match(setup);
  m.rally.history = [];
  const out: unknown[] = [];
  for (let i = 0; i < points && !m.over; i++) {
    const r = m.autoPoint();
    out.push(r.winner, r.reason, r.history!.map((h) => [h.hitter, h.choice, h.launch.vx, h.launch.vz]));
  }
  return JSON.stringify(out);
}

describe('the signatures', () => {
  test('are at least 18, three for every way to play, each with an upside, a price and a story', () => {
    expect(SIGNS.length).toBeGreaterThanOrEqual(18);
    for (const w of WAYS) expect(SIGNS.filter((s) => s.way === w)).toHaveLength(3);
    for (const k of ['id', 'name', 'gain', 'price', 'about', 'icon'] as const) {
      expect(new Set(SIGNS.map((s) => s[k])).size).toBe(SIGNS.length);
      for (const s of SIGNS) expect(s[k].length).toBeGreaterThan(1);
    }
    // They have to fit on a phone, and end like a sentence.
    for (const s of SIGNS) {
      expect(s.name.length).toBeLessThanOrEqual(16);
      expect(Math.max(s.gain.length, s.price.length)).toBeLessThanOrEqual(110);
      for (const line of [s.gain, s.price, s.about]) expect(line).toMatch(/^[A-Z].*\.$/);
    }
  });

  test('do nothing for somebody who has none', () => {
    expect(flairOf(me)).toBeNull();
    expect(flairOf(having())).toBeNull();
    expect(story(setupWith(3, []), 30)).toBe(story(setupWith(3, undefined), 30));
    // A signature that changes nothing plays exactly like none as well.
    expect(story(setupWith(3, [{ id: 'plain' }]), 30)).toBe(story(setupWith(3, undefined), 30));
  });

  test('each change what happens on court', () => {
    const o = { conditions: { ...NORMAL_CONDITIONS, indoor: false, windX: 3 }, fatigue: [0.3, 0, 0, 0] as [number, number, number, number] };
    // Some of them are for a ball that does not come by in every match.
    const seeds = Array.from({ length: 20 }, (_, i) => 8 + i);
    const plain = new Map<number, string>();
    const without = (seed: number): string => plain.get(seed) ?? plain.set(seed, story(setupWith(seed, undefined, o), 60)).get(seed)!;
    for (const s of SIGNS) expect(seeds.some((seed) => story(setupWith(seed, [signatureFrom(s, EVEN)], o), 60) !== without(seed)), s.name).toBe(true);
  });

  test('are saved with the match', () => {
    const setup = setupWith(5, [sign('corner'), sign('arm'), sign('ice'), sign('mouth')]);
    const m = new Match(setup);
    for (let i = 0; i < 12; i++) m.autoPoint();
    const again = new Match(JSON.parse(JSON.stringify(setup)) as MatchSetup, JSON.parse(JSON.stringify(m.save())));
    for (let i = 0; i < 12; i++) expect(again.autoPoint().winner).toBe(m.autoPoint().winner);
    expect(again.score).toEqual(m.score);
  });
});

/** Where a shot of mine ends, over many tries: how often in the net, how often out, and how high it still comes after the glass. */
function tries(p: SimPlayer, shot: Shot, at: Partial<Contact>, to: readonly [number, number]): { net: number; out: number; after: number } {
  const physics = physicsOf(NORMAL_CONDITIONS);
  const s = seat(p);
  const c = gauge(p, contact(at));
  const stroke = strokeOf(s.skills, { shot, risk: 'normal' });
  const l = {} as Launch;
  solveLaunch(physics, stroke, c, flightTime(c, stroke, ...to), ...to, l);
  const spread = spreadOf(spreadFactor(stroke, c, s.strain), { speed: 0, lift: 0, aim: 0, spin: 0, dip: 0, most: Infinity, tops: Infinity }, stroke);
  const luck = new Rng(4);
  let [net, out, after, n] = [0, 0, 0, 0];
  for (let i = 0; i < 600; i++) {
    const v = { ...l };
    perturb(v, spread, luck.gauss(), luck.gauss(), luck.gauss(), luck.gauss());
    const f = simulate(new Flight(), physics, 0, v, luck);
    if (f.end === End.Net) net++;
    else if (f.end === End.Out) out++;
    else {
      let top = 0;
      for (let k = 0; k < f.n; k++) if (f.stage[k]! >= 2) top = Math.max(top, f.z[k]!);
      after += top;
      n++;
    }
  }
  return { net, out, after: after / n };
}

test('lean on something I can do: a strength makes the upside bigger, and the price stays the same', () => {
  const known = (glass: number): Attributes => ({ ...EVEN.attributes, glass });
  const s = signOf('whisperer')!;
  for (const x of SIGNS) expect(fitOf(x, EVEN), x.name).toBe(1);
  expect(fitOf(s, { attributes: known(99) })).toBe(1.7);
  expect(fitOf(s, { attributes: known(5) })).toBe(0.3);
  const [weak, usual, strong] = [30, 50 + MOST.glass, 70].map((g) => signatureFrom(s, { attributes: known(g) }).ball!) as [NonNullable<Signature['ball']>, NonNullable<Signature['ball']>, NonNullable<Signature['ball']>];
  expect(strong.offGlass).toBeLessThan(usual.offGlass!);
  expect(usual.offGlass).toBeLessThan(weak.offGlass!);
  expect(weak.offGlass).toBeLessThan(1);
  expect([weak.beforeGlass, strong.beforeGlass]).toEqual([usual.beforeGlass, usual.beforeGlass]);
  // At usual strength it is exactly what the file says, both halves of it.
  expect(usual).toEqual({ ...s.gains.ball, ...s.costs.ball });
  // Everything that somebody can do has something that leans on it.
  expect(new Set(SIGNS.map((x) => x.leansOn))).toEqual(new Set(ATTRIBUTES));
});

test('a signature about a shot that somebody is known for already adds less', () => {
  const vanish = signOf('vanish')!;
  const [anybody, king] = [[], ['dropshotKing']].map((traits) => signatureFrom(vanish, { ...EVEN, traits: traits as Trait[] })) as [Signature, Signature];
  expect(king.shots!.drop!.spread!).toBeGreaterThan(anybody.shots!.drop!.spread!);
  expect(king.shots!.drop!.spread!).toBeLessThan(1);
  // What it costs stays the same, and somebody known for something else has nothing of it yet.
  expect(king.read).toBe(anybody.read);
  expect(newIn(vanish, { traits: ['quick', 'smasher'] })).toBe(1);
  expect(newIn(vanish, {})).toBe(1);
});

describe('on court', () => {
  const HIGH = { kind: Kind.Overhead, x: -2, y: -6, z: 2.35, slack: 0.3 } as const;

  test('Dead Corner keeps the víbora low after the glass, and sends the misses into the net', () => {
    const plain = tries(me, 'vibora', HIGH, [4, 7.3]);
    const dead = tries(having(sign('corner')), 'vibora', HIGH, [4, 7.3]);
    expect(dead.after).toBeLessThan(0.8 * plain.after);
    expect(plain.net).toBeLessThan(plain.out);
    expect(dead.net).toBeGreaterThan(plain.net + 10);
    const share = ({ net, out }: { net: number; out: number }): number => net / (net + out);
    expect(share(dead)).toBeGreaterThan(2 * share(plain));
    // Another shot does not notice.
    expect(tries(having(sign('corner')), 'bandeja', HIGH, [4, 7.6])).toEqual(tries(me, 'bandeja', HIGH, [4, 7.6]));
  });

  test('Double Glass trades balls before the glass for balls after it, and sees the whole path', () => {
    const p = having(sign('whisperer'));
    const trouble = (who: SimPlayer, o: Partial<Contact>): number => gauge(who, contact(o)).trouble;
    expect(trouble(p, { kind: Kind.Glass, walls: 1 })).toBeLessThan(trouble(me, { kind: Kind.Glass, walls: 1 }));
    expect(trouble(p, { kind: Kind.Glass, walls: 2 })).toBeLessThan(trouble(p, { kind: Kind.Glass, walls: 1 }));
    expect(trouble(p, { y: -8 })).toBeGreaterThan(trouble(me, { y: -8 }));
    expect(trouble(p, { y: -5 })).toBeCloseTo(trouble(me, { y: -5 }), 4);
    expect(flairOf(p)!.path).toBe(true);
  });

  test('Vanishing Act has a drop shot from the back, but not on a return', () => {
    const from = (p: SimPlayer, y: number, isReturn = false): string[] => legalShots(gauge(p, contact({ y })), isReturn).map((s) => s.name);
    const p = having(sign('vanish'));
    expect(from(me, -7.5)).not.toContain('drop');
    expect(from(p, -7.5)).toContain('drop');
    expect(from(p, -9.4)).not.toContain('drop');
    expect(from(p, -7.5, true)).not.toContain('drop');
  });

  test('legs: a longer arm, less trouble with tiredness, a slower way back', () => {
    const legs = (id: string | null, fatigue = 0) => legsOf(me.attributes, fatigue, id ? flairOf(having(sign(id))) : null);
    expect(legs('arm').stretch).toBeGreaterThan(legs(null).stretch + 0.03);
    expect(legs('nose').retreat).toBeGreaterThan(legs(null).retreat);
    expect(legs('diesel').topSpeed).toBeLessThan(legs(null).topSpeed);
    const kept = (id: string | null) => legs(id, 0.9).topSpeed / legs(id).topSpeed;
    expect(kept('diesel')).toBeGreaterThan(kept(null));
    expect(seat(having(sign('diesel')), 0.9).strain).toBeLessThan(seat(me, 0.9).strain);
  });

  test('nerves, the length of a rally and the last side change the hand', () => {
    const strain = (p: SimPlayer, pressure: number): number => seat(p, 0, pressure).strain / seat(me, 0, pressure).strain;
    const ice = having(sign('ice'));
    expect(strain(ice, 0)).toBeGreaterThan(1);
    expect(strain(ice, 1)).toBeLessThan(1);
    const r = new Rally(new Match(setupWith(1, undefined)).ctx);
    const at = (id: string, shots: number, last: number, tx: number): number => {
      r.shots = shots;
      r.lastSide[0] = last;
      const s = seat(having(sign(id)));
      return strainOf(r, s, tx) / s.strain;
    };
    expect(at('story', 2, -1, 0)).toBeGreaterThan(1);
    expect(at('story', 12, -1, 0)).toBeLessThan(1);
    expect(at('first', 2, -1, 0)).toBeLessThan(1);
    expect(at('first', 12, -1, 0)).toBeGreaterThan(1);
    expect(at('record', 4, 0, -3)).toBeLessThan(1);
    expect(at('record', 4, 0, 3)).toBeGreaterThan(1);
    expect(at('record', 4, -1, 3)).toBe(1);
  });

  test('Foul Weather is for bad evenings, and Shadow for new partners', () => {
    const spread = (o: Partial<typeof NORMAL_CONDITIONS>): number => signaturesOn([sign('foul')], { ...NORMAL_CONDITIONS, ...o })[0]!.spread!;
    expect(spread({ indoor: true, damp: 0, temperature: 22 })).toBeGreaterThan(1);
    expect(spread({ indoor: false, windX: 4, damp: 0.7, temperature: 5 })).toBeLessThan(0.95);
    // Without traits, because good team-mates add something of their own.
    const { pairs } = setupWith(1, [sign('shadow')], setupFor(1, 7.5, true));
    const strangers = [{ ...pairs[0], chemistry: 0 }, pairs[1]] as const;
    expect(contextOf(strangers, mindOf).chemistry).toEqual([sign('shadow').bond, 0.5]);
  });

  test('Eagle Eye sees sharper where they are open', () => {
    const novice = makePlayer({ id: 'novice', rating: 7.5, side: 'left' });
    expect(blurFor(seat({ ...novice, signatures: [sign('eye')] }))).toBeLessThan(blurFor(seat(novice)));
    const ctx = new Match(setupWith(2, [sign('eye')])).ctx;
    const known = (seats: typeof ctx): number => Math.abs(seats.beliefs[0][2]!.net - seats.seats[2]!.player.attributes.net);
    expect(known(ctx)).toBeLessThan(known(new Match(setupWith(2, undefined)).ctx));
  });
});

test('during a decision only the signatures that matter for this ball are named', () => {
  const m = new Match(setupWith(6, ['corner', 'low', 'heavy', 'arm'].map(sign)));
  const seen = new Set<string>();
  for (let i = 0; i < 40 && !m.over; i++) {
    const r = m.startPoint();
    while (r.winner === -1) {
      if (r.hitter === 0)
        for (const c of r.contacts) if (c.ok) for (const { name: shot } of legalShots(c, r.isReturn)) {
          const ch: Choice = { contact: c.kind, shot, risk: 'normal', tx: 0, ty: 7, px: NaN, py: NaN };
          const list = signsAtWork(r, ch);
          for (const s of list) {
            expect(s.gains.length + s.costs.length).toBeGreaterThan(0);
            seen.add(`${s.id}/${shot}`);
          }
          const of = (id: string) => list.find((s) => s.id === id);
          expect(!!of('corner')).toBe(shot === 'vibora');
          if (shot === 'vibora') expect(of('corner')!.costs).toContain('misses go into the net');
          if (shot === 'smash') expect(of('heavy')!.gains).toEqual(['faster']);
        }
      r.play(decide(r, newChoice()));
    }
    m.finishPoint();
  }
  expect(seen.has('corner/vibora') && seen.has('low/chiquita') && seen.has('heavy/smash')).toBe(true);
});

test('what a signature brings is named as well when it is not in the stroke: in the legs, the eyes, or between partners', () => {
  for (const ids of [['eye', 'mouth', 'arm', 'start'], ['shadow', 'con', 'nose', 'hands']]) {
    const m = new Match(setupWith(7, ids.map(sign)));
    const good = new Set<string>();
    for (let i = 0; i < 90 && !m.over; i++) {
      const r = m.startPoint();
      while (r.winner === -1) {
        const ch = decide(r, newChoice());
        if (r.hitter === 0)
          for (const s of signsAtWork(r, ch)) {
            if (ch.shot === 'serve') expect(s.gains).not.toContain('you called it');
            if (s.gains.length > 0) good.add(s.id);
            // A price that is the same on every ball is never named on its own.
            else expect(['eye', 'mouth']).not.toContain(s.id);
          }
        r.play(ch);
      }
      m.finishPoint();
    }
    expect([...good].sort()).toEqual([...ids].sort());
  }
});
