/** A smash that nobody of the pair can be at the net for: whoever is at the back tries to block it before the glass, and nobody runs forward for nothing (`Rules.Blocks`). */
import { describe, expect, test } from 'vitest';
import { newFilm, place, shoot, tryOf, type Film } from '../src/match/film.ts';
import { BRACE, Contact, KINDS, Kind, LAST_BLOCK, awaits, findContacts, sprints } from '../src/sim/contact.ts';
import { contextOf, playBy, type PointContext } from '../src/sim/context.ts';
import { NOW, Rules } from '../src/sim/craft.ts';
import { setOff, timeToReach, type Body } from '../src/sim/movement.ts';
import { Flight, simulate, type Launch } from '../src/sim/physics.ts';
import { makePlayer, mindOf } from '../src/sim/players.ts';
import { decide } from '../src/sim/policy.ts';
import { Rally, newChoice } from '../src/sim/rally.ts';
import { Rng } from '../src/sim/rng.ts';
import { legalShots, newStroke, type Stroke } from '../src/sim/shots.ts';
import { KEPT, keptOf } from '../src/sim/weak.ts';

const context = (rating: number, seed: number, rules: Rules = NOW): PointContext => {
  const p = (k: number) => makePlayer({ id: `bl${seed}-${k}`, rating });
  const ctx = contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf);
  if (rules !== NOW) playBy(ctx, rules);
  return ctx;
};
/** A kick smash from close to the net that comes up at their feet and climbs the glass. */
const kick: Launch = { x: 1.2, y: 4.5, z: 2.5, vx: -6, vy: -31, vz: -1.5, wx: 300, wy: -60, wz: 0 };
/** What player 0, who stands at the back, can do with it when somebody is at the net, and when nobody is. */
function faced(alone: boolean, at: Partial<Body> = {}, ball = kick): Contact {
  const ctx = context(0, 1);
  const { legs, player } = ctx.seats[0]!;
  const f = simulate(new Flight(), ctx.physics, 1, ball, new Rng(1));
  expect(f.smashed).toBe(true);
  f.alone = alone;
  const out = Array.from({ length: KINDS + 1 }, () => new Contact());
  findContacts(f, 0, { x: -1.5, y: -8, vx: 0, vy: 0, delay: legs.reaction, tx: -1.5, ty: -8, since: 0, ...at }, legs, player.leftHanded, 0, 0, out);
  return out[Kind.Volley]!;
}

describe('a smash at a pair at the back', () => {
  test('is only blocked with no time to spare when nobody can be at the net for it', () => {
    let more = 0;
    let stretched = 0;
    for (let x = -4; x <= 4; x += 0.1) {
      const [then, now] = [faced(false, { x, tx: x }), faced(true, { x, tx: x })];
      if (then.ok) expect(now.ok).toBe(true);
      if (!now.ok) continue;
      expect(now.stops).toBe(true);
      expect(now.comfort).toBeLessThanOrEqual(BRACE.worth);
      expect(now.z).toBeGreaterThan(LAST_BLOCK.turf);
      expect(legalShots(now, false).map((s) => s.name)).toEqual(['volley']);
      if (!then.ok) more++;
      if (now.lunge > 0) stretched++;
    }
    expect(more).toBeGreaterThan(2);
    expect(stretched).toBeGreaterThan(0);
  });

  test('comes back as often as ever from a block that they could already make', () => {
    const stroke = (c: Contact): Stroke => ({ ...newStroke(), spec: legalShots(c, false)[0]! });
    let [old, scarce] = [0, 0];
    const flat: Launch = { ...kick, vz: 0, wx: 0, wy: 0 };
    for (const ball of [kick, flat]) for (let x = -4; x <= 4; x += 0.1) {
      const c = faced(true, { x, tx: x }, ball);
      if (!c.stops) continue;
      expect(c.scarce).toBe(!faced(false, { x, tx: x }, ball).ok);
      const [then, now] = [Rules.Braves, NOW].map((rules) => keptOf(c, stroke(c), 2, 0, rules));
      if (!c.scarce) old++;
      else if (c.slack < KEPT.calmly) scarce++;
      if (c.scarce && c.slack < KEPT.calmly) expect(now).toBeLessThan(then!);
      else expect(now).toBe(then);
    }
    expect(old).toBeGreaterThan(2);
    expect(scarce).toBeGreaterThan(2);
  });

  /** Plays points and looks at every smash that stayed in, at a pair of which nobody is within 5.5 metres of the net or on the way there. */
  const points = (rules: Rules, from: number, many: number, each: (film: Film, i: number, them: readonly number[]) => void): void => {
    for (let seed = from; seed < from + many; seed++) {
      const r = new Rally(context(0, seed, rules)).start(seed, seed % 4, seed % 2 === 0);
      r.history = [];
      const film = newFilm(r);
      while (!r.over) shoot(film, r, decide(r, newChoice()));
      film.strokes.forEach((s, i) => {
        if ((s.shot !== 'smash' && s.shot !== 'kick') || (i === film.strokes.length - 1 && !['cameBack', 'leftCourt', 'winner'].includes(film.over!.reason))) return;
        each(film, i, s.hitter < 2 ? [2, 3] : [0, 1]);
      });
    }
  };
  const behind = (film: Film, i: number, them: readonly number[]): boolean => them.every((seat) => Math.abs(film.strokes[i]!.before[seat]!.y) >= 5.5 && !awaits(true, film.strokes[i]!.before[seat]!));

  test('is blocked a lot more often in rallies, and somebody close to the net still waits for it there', () => {
    const count = (rules: Rules) => {
      const back = { n: 0, blocked: 0, nobody: 0 };
      const up = { n: 0, blocked: 0 };
      points(rules, 1, 1000, (film, i, them) => {
        const next = film.strokes[i + 1];
        const near = them.some((seat) => Math.abs(film.strokes[i]!.before[seat]!.y) < 4);
        if (near) {
          up.n++;
          if (next?.contact.stops) up.blocked++;
        } else if (behind(film, i, them)) {
          back.n++;
          if (next?.contact.stops) back.blocked++;
          if (!next) back.nobody++;
        }
      });
      return { blocked: back.blocked / back.n, nobody: back.nobody / back.n, n: back.n, up: up.blocked / up.n };
    };
    const [then, now] = [count(Rules.Measured), count(NOW)];
    expect(now.n).toBeGreaterThan(30);
    // Over 35,000 points 51 in 100 are blocked and nobody gets to 12 (24 and 42 before).
    expect(now.blocked).toBeGreaterThan(then.blocked + 0.08);
    expect(now.nobody).toBeLessThan(then.nobody - 0.1);
    // And with somebody within 4 metres of the net 3 in 100, as before.
    expect(now.up).toBeLessThan(0.08);
  });

  test('sends nobody forward who can only be too late', () => {
    let late = 0;
    let stretched = 0;
    points(NOW, 5000, 700, (film, i, them) => {
      const s = film.strokes[i]!;
      if (film.strokes[i + 1] || film.over!.reason === 'winner' || !s.path.smashed) return;
      const back = Math.sign(s.before[them[0]!]!.y);
      const bounce = s.path.marks.find((m) => m.on === 'turf')!.t;
      let gone = s.path.out?.t ?? Infinity;
      if (film.over!.reason === 'cameBack') for (let k = 0; k < s.path.keys.length; k += 4) if (s.path.keys[k]! > bounce && s.path.keys[k + 2]! * back < 0) { gone = s.path.keys[k]!; break; }
      for (const seat of them) {
        const b = s.before[seat]!;
        const legs = film.legs[seat]!;
        if (Math.abs(b.y) < 5.5 || awaits(true, b)) continue;
        // Half a second more than it takes at a sprint, so that it is clear.
        const on = setOff(s.after[seat]!, legs, sprints(legs), { ...b });
        if (on.since + timeToReach(on, legs, on.x, back * 2.6) < gone + 0.3) continue;
        late++;
        const was = Math.abs(place(film, seat, s.at, { x: 0, y: 0, vx: 0, vy: 0 }).y);
        const is = Math.abs(place(film, seat, s.at + Math.min(gone, s.path.dead), { x: 0, y: 0, vx: 0, vy: 0 }).y);
        expect(is).toBeGreaterThan(was - 2);
        if (tryOf(film, i, seat)?.how === 'reach') stretched++;
      }
    });
    expect(late).toBeGreaterThan(20);
    expect(stretched).toBeGreaterThan(2);
  });
});
