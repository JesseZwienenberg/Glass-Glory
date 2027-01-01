/** What the turf takes off a flat ball with slice, so that somebody it has passed can just get to it (`Rules.Wears`). */
import { describe, expect, test } from 'vitest';
import { contextOf, playBy } from '../src/sim/context.ts';
import { NOW, Rules } from '../src/sim/craft.ts';
import { Match } from '../src/sim/match.ts';
import { Ev, Flight, NORMAL_CONDITIONS, WEARS, physicsOf, simulate, wornOf, type Launch, type Physics } from '../src/sim/physics.ts';
import { mindOf } from '../src/sim/players.ts';
import { decide } from '../src/sim/policy.ts';
import { Rally, newChoice } from '../src/sim/rally.ts';
import { Rng } from '../src/sim/rng.ts';
import { setupFor } from './helpers.ts';

const now = physicsOf(NORMAL_CONDITIONS);
const before: Physics = { ...now, wears: false };
/** The rules of the points from right before this. */
const BEFORE = Rules.Unaided;

/** A volley from 3 metres behind the net and 1.3 high, straight at the back glass: so many m/s, so much topspin (slice below 0). */
const volley = (v: number, top: number, up = 0.8): Launch => ({ x: 0.5, y: -3, z: 1.3, vx: 0, vy: v, vz: up, wx: -top, wy: 0, wz: 0 });
const fly = (ph: Physics, l: Launch): Flight => {
  const f = new Flight();
  simulate(f, ph, 0, l, new Rng(3));
  return f;
};
/** Seconds from the glass until it is down again, how high it gets there and how fast it comes off, in m/s. */
function offGlass(f: Flight): { lasts: number; top: number; speed: number } | null {
  let j = 0;
  while (j < f.n && f.stage[j]! < 2) j++;
  if (!f.bounced || f.evKind[1] !== Ev.Glass || j >= f.n) return null;
  let top = 0;
  for (let i = j; i < f.n && f.stage[i] === 2; i++) top = Math.max(top, f.z[i]!);
  return { lasts: f.endT - f.t[j]!, top, speed: Math.abs(f.vy[j]!) };
}

describe('the turf and a ball with slice', () => {
  test('takes a share of the slice off a flat ball, nothing off a steep one, and nothing of topspin', () => {
    expect(wornOf(now, -200, 0.2)).toBeCloseTo(-200 * (1 - WEARS.share));
    expect(wornOf(now, -200, 0.34)).toBeLessThan(wornOf(now, -200, 0.3));
    for (const fall of [0.4, 0.8]) expect(wornOf(now, -200, fall)).toBe(-200);
    for (const top of [0, 40, 250]) expect(wornOf(now, top, 0.2)).toBe(top);
    for (const top of [-200, 0, 250]) expect(wornOf(before, top, 0.2)).toBe(top);
  });

  test('leaves a bandeja as it was, which has to stay low at the back glass', () => {
    // From 4 metres behind the net and 2.4 high, 16 m/s and a good deal down.
    const bandeja = (top: number): Launch => ({ x: 0.5, y: -4, z: 2.4, vx: 0, vy: 14, vz: -0.6, wx: -top, wy: 0, wz: 0 });
    const falls = (f: Flight): number => {
      let j = 0;
      while (f.stage[j]! < 1) j++;
      return -f.vz[j - 1]! / f.vy[j - 1]!;
    };
    let seen = 0;
    for (const top of [-120, -180]) {
      const [a, b] = [fly(before, bandeja(top)), fly(now, bandeja(top))];
      if (falls(a) < WEARS.steep) continue;
      seen++;
      expect(offGlass(b)).toEqual(offGlass(a));
    }
    expect(seen).toBeGreaterThan(0);
  });

  test('leaves the ball as low and as fast off the glass as Jesse wanted it, and a little longer in play', () => {
    let seen = 0;
    let longer = 0;
    for (const v of [14, 15, 16, 17])
      for (const top of [-120, -160, -200]) {
        const [a, b] = [offGlass(fly(before, volley(v, top))), offGlass(fly(now, volley(v, top)))];
        if (!a || !b) continue;
        seen++;
        const say = `${v} m/s with ${top} rad/s`;
        // As high as a knee, as it was.
        expect(b.top, say).toBeLessThan(0.65);
        expect(b.top - a.top, say).toBeLessThan(0.25);
        expect(b.speed / a.speed, say).toBeGreaterThan(0.98);
        // One that is falling already when it gets to the glass is down just as soon.
        expect(b.lasts - a.lasts, say).toBeGreaterThan(-0.01);
        longer += b.lasts - a.lasts;
        expect(b.lasts - a.lasts, say).toBeLessThan(0.25);
      }
    expect(seen).toBeGreaterThan(8);
    expect(longer / seen).toBeGreaterThan(0.05);
  });

  test('changes nothing before the bounce, and nothing at all for a ball without slice', () => {
    for (const v of [12, 16, 20])
      for (const top of [-220, -120, 0, 150]) {
        const [a, b] = [fly(before, volley(v, top)), fly(now, volley(v, top))];
        expect(b.bounceT).toBe(a.bounceT);
        expect(b.bounceY).toBe(a.bounceY);
        if (top < 0) continue;
        expect(b.n).toBe(a.n);
        expect([...b.y.slice(0, b.n)]).toEqual([...a.y.slice(0, a.n)]);
        expect([...b.z.slice(0, b.n)]).toEqual([...a.z.slice(0, a.n)]);
      }
  });

  test('is only there in points from now on', () => {
    const ctx = contextOf(setupFor(5, 0).pairs, mindOf);
    playBy(ctx, NOW);
    expect(ctx.physics.wears).toBe(true);
    playBy(ctx, BEFORE);
    expect(ctx.physics.wears).toBe(false);
  });
});

describe('a ball with slice that has passed everybody', () => {
  test('is now and then reached at level 0, and is still a good ball', () => {
    const choice = newChoice();
    const answer = newChoice();
    let passed = 0;
    let reached = 0;
    let lost = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const m = new Match(setupFor(seed * 7, 0, true));
      const older = new Rally(contextOf(m.setup.pairs, mindOf));
      while (!m.over) {
        const r = m.startPoint(m.plan());
        while (r.winner === -1) {
          decide(r, choice);
          // The same stroke as it went before, and whether anybody had a ball to play then.
          older.ctx = r.ctx;
          older.copyFrom(r);
          playBy(r.ctx, BEFORE);
          older.play(choice);
          const gone = older.winner === r.hitter >> 1 && older.reason === 'winner' && choice.shot === 'volley' && choice.spin! > 0.4;
          playBy(r.ctx, NOW);
          const side = r.hitter >> 1;
          r.play(choice);
          if (!gone) continue;
          passed++;
          if (r.winner !== -1) continue;
          reached++;
          older.copyFrom(r);
          for (let k = 0; k < 80 && older.winner === -1; k++) {
            decide(older, answer);
            older.play(answer);
          }
          if (older.winner === side) lost++;
        }
        m.finishPoint();
      }
    }
    expect(passed).toBeGreaterThan(40);
    expect(reached / passed).toBeGreaterThan(0.1);
    expect(reached / passed).toBeLessThan(0.6);
    // Whoever hit it still wins most of those points.
    expect(lost / reached).toBeGreaterThan(0.6);
  });
});
