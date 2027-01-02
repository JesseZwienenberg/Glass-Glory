import { describe, expect, test } from 'vitest';
import { HALF_LENGTH, HALF_WIDTH, netHeight, pastFence, sideFenceHeight, sideGlassHeight } from '../src/sim/court.ts';
import { End, Ev, Flight, NORMAL_CONDITIONS, freeFlight, losesPoint, physicsOf, simulate, type Launch, type Physics, type ServeBox } from '../src/sim/physics.ts';
import { Rng } from '../src/sim/rng.ts';
import { allSteel, glassRects, meshRects, type Rect } from '../src/view/court.ts';

const G = 9.81;
const real = physicsOf(NORMAL_CONDITIONS);
/** Without air a launch can be aimed exactly, so these tests are about the rules only. */
const vacuum: Physics = { ...real, drag: 0, lift: 0 };
type P3 = [number, number, number];

/** A ball from one point through another after `time` seconds. */
const through = ([x, y, z]: P3, [tx, ty, tz]: P3, time: number): Launch => ({
  x,
  y,
  z,
  vx: (tx - x) / time,
  vy: (ty - y) / time,
  vz: (tz - z) / time + 0.5 * G * time,
  wx: 0,
  wy: 0,
  wz: 0,
});

const hit = (l: Launch, serve: ServeBox | null = null, team = 0, seed = 1): Flight => simulate(new Flight(), vacuum, team, l, new Rng(seed), serve);
const walls = (f: Flight): number[] => [...f.evKind.slice(0, f.events)];

describe('the court', () => {
  test('has a net of 0.88 m in the middle and 0.92 m at the posts', () => {
    expect(netHeight(0)).toBeCloseTo(0.88);
    expect(netHeight(5)).toBeCloseTo(0.92);
    expect(netHeight(-5)).toBeCloseTo(0.92);
  });

  test('has side glass with mesh beside it, and above the last two metres', () => {
    expect([9, 7, 5].map((d) => sideGlassHeight(d))).toEqual([3, 3, 0]);
    expect([9, 7, 5].map((d) => sideGlassHeight(d, false))).toEqual([3, 2, 0]);
    expect([9, 7, 5].map(sideFenceHeight)).toEqual([4, 3, 3]);
  });

  test('has glass to the top on the first pane, and wire there in points from before that', () => {
    // Into their own side wall, 7 m from the net.
    const l = through([2, -7, 1], [HALF_WIDTH, -7, 2.5], 0.3);
    const meets = (clear: boolean): number => simulate(new Flight(), { ...vacuum, clear }, 0, l, new Rng(1), null).evKind[0]!;
    expect(meets(true)).toBe(Ev.Glass);
    expect(meets(false)).toBe(Ev.Mesh);
  });

  test('is drawn as the ball meets it', () => {
    for (const depth of [0.5, 2, 5.5, 6.5, 7.5, 8.5, 9.5]) for (const z of [-depth, depth]) for (const up of [0.5, 1.5, 2.5, 3.5]) {
      const has = (rects: Rect[]): boolean => rects.some((r) => z > r.x0 && z < r.x1 && up > r.y0 && up < r.y1);
      expect([has(glassRects('left')), has(meshRects('left'))], `${depth} m from the net, ${up} m high`)
        .toEqual([up < sideGlassHeight(depth), up > sideGlassHeight(depth) && !pastFence(depth, up)]);
    }
  });
});

test('posts stand between the panes of glass only at a court that has them', () => {
  // How much steel there is in front of the glass, from knee to shoulder: at the back walls and the corners, and beside the panes at the sides.
  const posts = (framed: boolean): number => {
    const g = allSteel(framed).toNonIndexed().getAttribute('position');
    let n = 0;
    for (let i = 0; i < g.count; i += 3) {
      const [low, high] = [Math.min(g.getY(i), g.getY(i + 1), g.getY(i + 2)), Math.max(g.getY(i), g.getY(i + 1), g.getY(i + 2))];
      if (low < 0.5 && high > 1.5 && Math.abs(g.getZ(i)) > 6.5) n++;
    }
    return n / 8;
  };
  // Six at either end, and one between the two panes at every side.
  expect(posts(true)).toBe(16);
  expect(posts(false)).toBe(0);
});

describe('where a ball may go', () => {
  test('a ball that lands in and bounces twice wins the point for the hitter', () => {
    const f = hit(through([0, -8, 1], [1, 7, 0.033], 1.1));
    expect(f.bounced).toBe(true);
    expect(f.bounceX).toBeCloseTo(1, 1);
    expect(f.bounceY).toBeCloseTo(7, 1);
    expect(f.end).toBe(End.SecondBounce);
    expect(losesPoint(f.end)).toBe(false);
  });

  test('a ball into the net loses the point', () => {
    const f = hit(through([0, -5, 1], [0, 0, 0.5], 0.4));
    expect(f.end).toBe(End.Net);
    expect(losesPoint(f.end)).toBe(true);
  });

  test('a ball that bounces on the own side first loses the point', () => {
    expect(hit(through([0, -8, 1], [0, -3, 0.033], 0.6)).end).toBe(End.OwnFloor);
  });

  test('the ball has to bounce before it touches the glass or the mesh on the other side', () => {
    const glass = hit(through([0, -5, 1.5], [0, 10, 1.5], 0.8));
    expect(glass.end).toBe(End.Out);
    expect(walls(glass)).toEqual([Ev.Glass]);
    const mesh = hit(through([0, -5, 1.5], [5, 3, 1.5], 0.6));
    expect(mesh.end).toBe(End.Out);
    expect(walls(mesh)).toEqual([Ev.Mesh]);
  });

  test('over the back wall without a bounce is out', () => {
    expect(hit(through([0, -5, 1.5], [0, 10, 5], 1)).end).toBe(End.Out);
  });

  test('after the bounce the ball may touch glass and stays in play', () => {
    const f = hit(through([0, -5, 2], [0, 8.6, 0.033], 0.75));
    expect(walls(f).slice(0, 2)).toEqual([Ev.Bounce, Ev.Glass]);
    expect(f.end).toBe(End.SecondBounce);
  });

  test('the own glass may be used, the own mesh may not', () => {
    const glass = hit({ x: 0, y: -9, z: 0.8, vx: 0.4, vy: -16, vz: 8, wx: 0, wy: 0, wz: 0 });
    expect(walls(glass)[0]).toBe(Ev.Glass);
    expect(glass.end).toBe(End.SecondBounce);
    expect(glass.bounceY).toBeGreaterThan(0);
    expect(hit(through([4, -3, 1], [5, -2, 1.5], 0.1)).end).toBe(End.OwnMesh);
  });

  test('a hard smash can bounce in and leave over the side or the back', () => {
    const ball = through([0, -2.5, 2.8], [2.8, 7, 0.033], 0.2);
    const side = hit({ ...ball, wx: -220 });
    expect(side.bounced).toBe(true);
    expect(side.end).toBe(End.LeftCourt);
    expect(losesPoint(side.end)).toBe(false);
    // It takes topspin to climb the glass: without it the same ball stays in, unless it is as fast as this one (`Rules.Bullet`).
    expect(hit(through([0, -2.5, 2.8], [2.8, 7, 0.033], 0.3)).end).toBe(End.SecondBounce);
    expect(simulate(new Flight(), { ...vacuum, drives: false }, 0, ball, new Rng(1)).end).toBe(End.SecondBounce);
    expect(hit(ball).end).toBe(End.LeftCourt);
  });

  test('a ball with topspin that bounces in and flies back over the net wins the point too, and a flat one does not', () => {
    const flat = through([0, -1.5, 2.9], [0, 7.6, 0.033], 0.34);
    const f = hit({ ...flat, wx: -250 });
    expect(f.bounced).toBe(true);
    expect(f.end).toBe(End.CameBack);
    expect(losesPoint(f.end)).toBe(false);
    expect(hit(flat).end).toBe(End.SecondBounce);
  });

  test('both teams play by the same rules', () => {
    for (const [from, to, time] of [
      [[0, -8, 1], [1, 7, 0.033], 1.1],
      [[0, -5, 1], [0, 0, 0.5], 0.4],
      [[0, -5, 2], [0, 8.6, 0.033], 0.75],
    ] as [P3, P3, number][]) {
      const a = hit(through(from, to, time));
      const b = hit(through([-from[0], -from[1], from[2]], [-to[0], -to[1], to[2]], time), null, 1);
      expect(b.end).toBe(a.end);
      expect(b.bounceX).toBeCloseTo(-a.bounceX, 9);
      expect(b.bounceY).toBeCloseTo(-a.bounceY, 9);
    }
  });
});

describe('the serve', () => {
  const from: P3 = [1.2, -7, 0.85];
  const box: ServeBox = { side: -1 };

  test('has to land in the diagonal box', () => {
    expect(losesPoint(hit(through(from, [-2, 5, 0.033], 0.9), box).end)).toBe(false);
    expect(hit(through(from, [2, 5, 0.033], 0.9), box).end).toBe(End.Fault);
    expect(hit(through(from, [-2, 7.5, 0.033], 1), box).end).toBe(End.Fault);
  });

  test('may touch the glass after the bounce but not the mesh', () => {
    const glass = hit(through(from, [-4.4, 6.6, 0.033], 0.85), box);
    expect(walls(glass)).toContain(Ev.Glass);
    expect(losesPoint(glass.end)).toBe(false);
    const mesh = hit(through(from, [-4.4, 3.4, 0.033], 0.95), box);
    expect(walls(mesh)).toContain(Ev.Mesh);
    expect(mesh.end).toBe(End.Fault);
  });

  test('is played again when it touches the net and is good', () => {
    // Just on the tape: whether it drops over or back is luck, so many seeds are tried.
    const ends = Array.from({ length: 60 }, (_, i) => hit(through(from, [0, 0, 0.92], 0.5), box, 0, i).end);
    expect(ends).toContain(End.Let);
    expect(ends).toContain(End.Fault);
    expect(ends).not.toContain(End.SecondBounce);
  });
});

describe('flight', () => {
  const l = through([0, -8, 1], [0, 7, 0.033], 1);
  const fly = (ph: Physics, spin: Partial<Launch> = {}): Flight => simulate(new Flight(), ph, 0, { ...l, ...spin }, new Rng(1));

  test('only leaves the cage after a bounce, over the side or beside the net, and never sinks through the floor', () => {
    const rng = new Rng(4);
    const f = new Flight();
    let left = 0;
    for (let i = 0; i < 600; i++) {
      // One in three is a kick smash from close to the net, because hardly anything else gets over the side.
      const kick = i % 3 === 0;
      const ball = kick
        ? through([rng.range(-3, 3), rng.range(-4, -2), 2.8], [rng.range(-4, 4), rng.range(7, 9), 0], 0.34)
        : through([rng.range(-4, 4), rng.range(-9, -1), rng.range(0.3, 2.8)], [rng.range(-5, 5), rng.range(2, 10), 0], rng.range(0.25, 1.6));
      simulate(f, real, 0, { ...ball, wx: kick ? -200 : rng.range(-200, 200), wz: rng.range(-200, 200) }, rng);
      for (let k = 0; k < f.n; k++) {
        expect(f.z[k]!).toBeGreaterThan(-0.001);
        if (f.t[k]! > f.leftT) continue;
        // The place where it leaves is a hair past the fence.
        expect(Math.abs(f.x[k]!)).toBeLessThanOrEqual(HALF_WIDTH + (f.t[k]! === f.leftT ? 0.001 : 0));
        expect(Math.abs(f.y[k]!)).toBeLessThanOrEqual(HALF_LENGTH);
      }
      if (f.leftT < Infinity) {
        left++;
        const k = f.t.findIndex((t) => t >= f.leftT);
        expect(f.bounced).toBe(true);
        expect(pastFence(Math.abs(f.y[k]!), f.z[k]!, -0.2)).toBe(true);
        expect(f.end).toBe(End.LeftCourt);
      }
    }
    expect(left).toBeGreaterThan(10);
  });

  test('air slows the ball, more so when it is cold', () => {
    const cold = fly(physicsOf({ ...NORMAL_CONDITIONS, temperature: 2 }));
    const warm = fly(physicsOf({ ...NORMAL_CONDITIONS, temperature: 34 }));
    expect(cold.bounceY).toBeLessThan(warm.bounceY);
    expect(warm.bounceY).toBeLessThan(fly(vacuum).bounceY);
  });

  test('topspin dips and slice floats', () => {
    // Heading for +y, the top of the ball rolls forward around -x.
    const flat = fly(real).bounceY;
    expect(fly(real, { wx: -200 }).bounceY).toBeLessThan(flat);
    expect(fly(real, { wx: 200 }).bounceY).toBeGreaterThan(flat);
  });

  test('a cold ball bounces lower', () => {
    const peak = (temperature: number): number => {
      const f = fly(physicsOf({ ...NORMAL_CONDITIONS, temperature }));
      return Math.max(...f.z.slice(0, f.n).filter((_, i) => f.stage[i] === 1));
    };
    expect(peak(4)).toBeLessThan(peak(30));
  });

  test('wind only blows outdoors', () => {
    const blown = physicsOf({ ...NORMAL_CONDITIONS, indoor: false, windX: 6 });
    expect(fly(blown).bounceX).toBeGreaterThan(0.1);
    expect(fly(physicsOf({ ...NORMAL_CONDITIONS, windX: 6 })).bounceX).toBeCloseTo(0, 6);
  });

  test('a flight without an end does not keep the game busy for ever', () => {
    // A damaged save can lead to this. Without a limit this test never finishes.
    expect(freeFlight(real, through([0, -8, 1], [1, 7, 0.033], 1.1), Infinity)).toBeDefined();
  });

  test('mesh bounces are irregular, glass bounces are not', () => {
    const after = (to: P3, time: number, seed: number): number => {
      const f = simulate(new Flight(), real, 0, through([0, -4, 1.4], to, time), new Rng(seed));
      const i = f.stage.indexOf(2);
      return i > 0 ? f.vx[i]! : NaN;
    };
    const spreadOf = (v: number[]): number => Math.max(...v) - Math.min(...v);
    const seeds = [1, 2, 3, 4, 5, 6];
    expect(spreadOf(seeds.map((s) => after([4.2, 3.2, 0.033], 0.55, s)))).toBeGreaterThan(0.08);
    expect(spreadOf(seeds.map((s) => after([0.5, 8.8, 0.033], 0.8, s)))).toBe(0);
  });
});
