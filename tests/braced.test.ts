/** A hard ball at whoever is at the back: a racket in front of it before the glass, or the ball after it, and no boast (`Rules.Braced`). */
import { describe, expect, test } from 'vitest';
import { waysOf } from '../src/match/options.ts';
import { BEHIND, BRACE, Contact, KINDS, Kind, LAST_DITCH, findContacts } from '../src/sim/contact.ts';
import { contextOf, playBy, type PointContext } from '../src/sim/context.ts';
import { teamOf } from '../src/sim/court.ts';
import { NOW, Rules } from '../src/sim/craft.ts';
import type { Body } from '../src/sim/movement.ts';
import { Flight, simulate, type Launch } from '../src/sim/physics.ts';
import { makePlayer, mindOf } from '../src/sim/players.ts';
import { decide } from '../src/sim/policy.ts';
import { Rally, newChoice } from '../src/sim/rally.ts';
import { Rng } from '../src/sim/rng.ts';
import { legalShots } from '../src/sim/shots.ts';

const context = (rating: number, seed: number, rules: Rules = NOW): PointContext => {
  const p = (k: number) => makePlayer({ id: `br${seed}-${k}`, rating });
  const ctx = contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf);
  if (rules !== NOW) playBy(ctx, rules);
  return ctx;
};
/** What player 0, who stands at the back, can do with a ball from the other side of the net. */
function faced(rules: Rules, ball: Launch, at: Partial<Body> = {}): Contact[] {
  const ctx = context(0, 1, rules);
  const { legs, player } = ctx.seats[0]!;
  const f = simulate(new Flight(), ctx.physics, 1, ball, new Rng(1));
  const out = Array.from({ length: KINDS + 1 }, () => new Contact());
  findContacts(f, 0, { x: -2.3, y: -8.2, vx: 0, vy: 0, delay: legs.reaction, tx: -2.3, ty: -8.2, since: 0, ...at }, legs, player.leftHanded, 0, 0, out);
  return out;
}
const boasts = (out: readonly Contact[]): boolean => out[Kind.Behind]!.ok || out.some((c) => c.ok && legalShots(c, false).some((s) => s.name === 'boast'));

describe('a hard ball at somebody at the back', () => {
  // As in Jesse's film: a kick smash from close to the net, that comes down at their feet and goes on to the glass.
  const kick: Launch = { x: 1.2, y: 5.3, z: 2.35, vx: -10.9, vy: -31, vz: 0.4, wx: 300, wy: -90, wz: 0 };

  test('was boasted right off the turf, and is now blocked before the glass', () => {
    const [was, now] = [faced(Rules.Astray, kick), faced(NOW, kick)];
    expect(was[Kind.Behind]!.ok).toBe(true);
    expect(was[Kind.Behind]!.t).toBeLessThan(0.7);
    expect(boasts(now)).toBe(false);
    const c = now[Kind.Volley]!;
    expect(c.ok).toBe(true);
    expect(c.walls).toBe(0);
    expect(c.z).toBeGreaterThan(BRACE.low);
    expect(c.reflex).toBeGreaterThanOrEqual(BRACE.reflex);
    expect(c.t).toBeLessThan(was[Kind.Behind]!.t);
  });

  test('goes by when it passes them out of reach, and nobody throws a racket at it from the net', () => {
    expect(faced(NOW, kick, { x: 3 }).some((c) => c.ok && c.kind === Kind.Volley)).toBe(false);
    expect(faced(NOW, kick, { y: -5 })[Kind.Volley]!.ok).toBe(faced(Rules.Astray, kick, { y: -5 })[Kind.Volley]!.ok);
  });

  test.each([0, 3, 6])('in rallies at level %s nobody boasts one, and a boast is for a ball that somebody ran after', (rating) => {
    let slow = 0;
    let braced = 0;
    let back = 0;
    let won = 0;
    for (let seed = 1; seed <= 500; seed++) {
      const r = new Rally(context(rating, seed)).start(seed, seed % 4, seed % 2 === 0);
      const by: number[] = [];
      while (!r.over) {
        const ch = decide(r, newChoice());
        const c = r.contacts[ch.contact]!;
        if (ch.shot === 'boast') {
          expect(c.speed).toBeLessThanOrEqual(BEHIND.fast);
          expect(c.time).toBeGreaterThanOrEqual(BEHIND.turns);
          slow++;
        }
        const team = teamOf(r.hitter);
        const v = r.contacts[Kind.Volley]!;
        // Once in a few hundred points somebody barely gets to an ordinary volley there.
        const stopped = ch.contact === Kind.Volley && v.stops && v.comfort <= BRACE.worth && v.lunge === 0 && v.reflex >= BRACE.reflex && Math.abs(v.y) > BRACE.from && v.speed > 12;
        if (stopped) {
          braced++;
          // Whoever could wait for it to come back off the glass did that.
          expect(r.contacts.every((o) => !o.ok || o.kind === Kind.Behind || o.comfort <= LAST_DITCH.enough)).toBe(true);
          expect(waysOf(r).find((w) => w.kind === Kind.Volley)!.shots).toEqual(['volley']);
        }
        r.play(ch);
        if (stopped && (!r.over || r.winner === team)) back++;
        if (stopped) by.push(team);
      }
      won += by.filter((team) => team === r.winner).length;
    }
    // Fewer since `Rules.Returns`: more smashes end the point.
    expect(slow).toBeGreaterThan(rating > 5 ? 15 : 27);
    // A weak smash comes to them off the glass, so there nobody has to.
    // Over 10,000 points 25 in 500 at level 0 and 18 at level 3, so chance alone gives anything from 12 and 8 on.
    if (rating < 5) expect(braced).toBeGreaterThan(rating ? 6 : 10);
    // It is a block, and no way out: over 6,000 points at level 0 nine out of ten come back since `Rules.Kept`, but many of them weakly, so whoever blocks one wins only 16 in 100.
    if (rating === 0) {
      expect(back / braced).toBeGreaterThan(0.35);
      expect(won / braced).toBeLessThan(0.45);
    }
  });

  test('points from before `Rules.Blunt` could also lob it, and now it is a block', () => {
    const shots = (rules: Rules): string[] => {
      const seen = new Set<string>();
      for (let seed = 1; seed <= 120; seed++) {
        const r = new Rally(context(0, seed, rules)).start(seed, seed % 4, seed % 2 === 0);
        while (!r.over) {
          const v = r.contacts[Kind.Volley]!;
          if (v.ok && v.lunge === 0 && v.comfort > 0.01 && v.comfort <= BRACE.worth && v.reflex >= BRACE.reflex && Math.abs(v.y) > BRACE.from && v.speed > 12 && (rules < Rules.Blunt || v.stops)) seen.add(waysOf(r).find((w) => w.kind === Kind.Volley)!.shots.join(' '));
          r.play(decide(r, newChoice()));
        }
      }
      return [...seen];
    };
    expect(shots(Rules.Shared)).toEqual(['volley lob']);
    expect(shots(NOW)).toEqual(['volley']);
  });

  test('points from before still have that boast', () => {
    expect(NOW).toBeGreaterThanOrEqual(Rules.Braced);
    let hard = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const r = new Rally(context(0, seed, Rules.Astray)).start(seed, seed % 4, seed % 2 === 0);
      while (!r.over) {
        const ch = decide(r, newChoice());
        if (ch.shot === 'boast' && r.contacts[ch.contact]!.speed > 15) hard++;
        r.play(ch);
      }
    }
    expect(hard).toBeGreaterThan(20);
  });
});
