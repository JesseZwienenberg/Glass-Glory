/** Once the point is over the ball bounces and rolls on as a real one does, and it stays on its own side of the fence, the glass and the net. */
import { describe, expect, test } from 'vitest';
import { RIVALS } from '../src/data/cast.ts';
import { playPoint } from '../src/match/auto.ts';
import type { Film, Stroke } from '../src/match/film.ts';
import { friendly } from '../src/match/friendly.ts';
import { after } from '../src/match/loose.ts';
import { BACK_FENCE, HALF_LENGTH, HALF_WIDTH, netHeight, pastFence } from '../src/sim/court.ts';
import { Match } from '../src/sim/match.ts';
import { isOutside } from '../src/sim/movement.ts';
import { BALL_RADIUS, End } from '../src/sim/physics.ts';

function films(seed: number, level: number): Film[] {
  const m = new Match(friendly(RIVALS[seed % RIVALS.length]!, [], 'balanced', seed * 77, level));
  const out: Film[] = [];
  while (!m.over) out.push(playPoint(m));
  return out;
}
const lasts = [films(1, 4), films(2, 0), films(3, 7)].flat().filter((f) => f.over && f.strokes.length).map((f) => f.strokes.at(-1)!);
const middle = (a: number[]): number => a.sort((x, y) => x - y)[a.length >> 1]!;
type Key = readonly [t: number, x: number, y: number, z: number];
const keysOf = (keys: Float32Array): Key[] => Array.from({ length: keys.length / 4 }, (_, i) => [...keys.subarray(i * 4, i * 4 + 4)] as unknown as Key);
/** Where it is from the moment on that the point is over. */
const rest = ({ path }: Stroke): Key[] => keysOf(path.keys).filter(([t]) => t > path.dead + 1e-6);
const goes = (keys: readonly Key[]): number => keys.slice(1).reduce((far, [, x, y], i) => far + Math.hypot(x - keys[i]![1], y - keys[i]![2]), 0);
/** When it is slower than this, in m/s, and stays that slow. */
const until = (keys: readonly Key[], speed: number): number => keys.findLast(([t, x, y], i) => i > 0 && Math.hypot(x - keys[i - 1]![1], y - keys[i - 1]![2]) > speed * (t - keys[i - 1]![0]))?.[0] ?? 0;
/** At the last bounce of the point itself, on the floor and not against anything. */
const bounced = (s: Stroke): boolean => s.end === End.SecondBounce && s.path.marks.find((m) => Math.abs(m.t - s.path.dead) < 1e-6)?.on === 'turf';

describe('after the point', () => {
  test('a winner rolls on for metres, and not just for a second and a half', () => {
    const all = lasts.filter(bounced).map((s) => ({ keys: rest(s), dead: s.path.dead }));
    expect(all.length).toBeGreaterThan(40);
    // It was 3.8 m in 1.6 s.
    expect(middle(all.map(({ keys }) => goes(keys)))).toBeGreaterThan(6);
    expect(middle(all.map(({ keys, dead }) => until(keys, 0.3) - dead))).toBeGreaterThan(2.5);
    // A real one comes to rest as well.
    for (const { keys, dead } of all) expect(until(keys, 0.5) - dead).toBeLessThan(12);
  });

  test('no bounce takes more than about a seventh of its speed along the floor', () => {
    let bounces = 0;
    for (const spin of [[0, 0], [12, 0], [-25, 0], [4, -9]] as const) for (const v of [[8, 1, -6], [3, -2, -4], [14, 3, -7]] as const) {
      const keys = keysOf(after([-3, 5, BALL_RADIUS + 0.05], [...v], 0, spin, false).keys);
      // Only until it meets the glass.
      const free = keys.slice(0, keys.findIndex(([, x, y]) => x > HALF_WIDTH - 0.3 || Math.abs(y) > HALF_LENGTH - 0.3));
      const down = free.flatMap(([, , , z], i) => (i > 0 && i < free.length - 1 && z < free[i - 1]![3] && z < free[i + 1]![3] ? [i] : []));
      const pace = (i: number): number => goes(free.slice(i, i + 2)) / (free[i + 1]![0] - free[i]![0]);
      down.forEach((i, n) => {
        // Just before it and just after it: in between the air takes some as well. The smallest hops at the end are left out.
        if (i - (down[n - 1] ?? 0) < 8 || (down[n + 1] ?? free.length) - i < 8) return;
        bounces++;
        expect(pace(i + 2) / pace(i - 3)).toBeGreaterThan(0.84);
      });
    }
    expect(bounces).toBeGreaterThan(12);
  });

  test('one that comes down the fence or the glass still rolls on', () => {
    const along = (x: number, v: readonly [number, number, number]): number => goes(keysOf(after([x, 5, 2.5], [...v], 0, [0, 0], false).keys));
    // Down the fence it was half a metre, and off the back glass with slice 5.
    expect(along(HALF_WIDTH - BALL_RADIUS - 0.01, [0.3, 1.2, -1])).toBeGreaterThan(1.2);
    expect(along(HALF_WIDTH - BALL_RADIUS - 0.01, [3, -4, -2])).toBeGreaterThan(4);
  });

  test('it comes to rest on the floor, and not at the top of its last little hop', () => {
    for (const s of lasts) {
      const end = rest(s).at(-1);
      if (!end || isOutside(end[1]) || Math.abs(end[2]) > HALF_LENGTH) continue;
      expect(end[3], `${s.shot} that ends at ${end[1].toFixed(2)}, ${end[2].toFixed(2)}`).toBeLessThan(BALL_RADIUS + 0.002);
    }
    // Straight up and down it has no speed at all up there.
    for (let high = 0.1; high < 1; high += 0.013) expect(keysOf(after([1, 5, high], [0, 0, 0], 0, [0, 0], false).keys).at(-1)![3]).toBeLessThan(BALL_RADIUS + 0.002);
  });

  test('it stays on its own side of the fence, the glass and the net', () => {
    for (const s of lasts) {
      const keys = rest(s);
      keys.forEach(([, x, y, z], i) => {
        expect(z).toBeGreaterThan(BALL_RADIUS - 1e-3);
        const was = keys[i - 1];
        if (!was) return;
        // Over them it may still go, and through the gate.
        const [wx, wy, high] = [was[1], was[2], Math.max(z, was[3])];
        if (wy * y < 0 && !isOutside(x)) expect(high).toBeGreaterThan(netHeight(x));
        if (Math.abs(wy) > HALF_LENGTH !== Math.abs(y) > HALF_LENGTH && !isOutside(x)) expect(high).toBeGreaterThan(BACK_FENCE);
        if (Math.abs(wx) > HALF_WIDTH !== Math.abs(x) > HALF_WIDTH && Math.abs(y) < HALF_LENGTH) expect(pastFence(Math.min(Math.abs(y), Math.abs(wy)), high) || pastFence(Math.abs(y), high)).toBe(true);
      });
    }
  });
});
