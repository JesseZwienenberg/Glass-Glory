/**
 * Weight. The body of a film goes along a smooth way (`heft.ts`), whatever its feet do, and real hips don't: nobody can take a foot off the floor before the other one carries them. So the hips go a
 * few centimetres from that way, to the foot that stands. How far is worked out as for a pole that stands on a hand: the floor can only push from where there is a foot, so with one foot up the body
 * falls away from the other one, and for a longer stand it has to be above that in time. `Balance` looks ahead for what comes closest to that with hips that stay close to the way.
 */
import type { Foot } from './feet.ts';
import { clamp, type P2 } from './space.ts';

/** Seconds between the moments that are looked at, and how many of them. The way of the body is so smooth that it is only looked up at every other one. */
const EVERY = 0.05;
const MANY = 10;
/** How high the middle of the weight is, in metres for somebody of 1.8 m, and how fast a body of that height falls over, per second squared. */
const HEIGHT = 1.05;
const FALLS = 9.81 / HEIGHT;
/** What a metre from the way costs against a metre from where the feet can carry them, the same for how hard they have to be pushed for it, and how much more in a stroke: there the ball says where they are. */
const COSTS = { far: 0.8, push: 0.15, stroke: 400 } as const;
/** Metres from the way at the most. */
const MOST = 0.13;
/** How far a foot carries somebody behind and in front of the ankle. */
const SOLE = [-0.04, 0.16] as const;

export interface Carried {
  /** The body in so many seconds, and the middle of its weight from there. */
  path: (u: number) => P2;
  weight: P2;
  feet: readonly Foot[];
  /** From 0 to 1 in so many seconds: how much they can go where they want. */
  free: (u: number) => number;
  size: number;
}

const near = (p: P2, a: P2, b: P2): P2 => {
  const [x, z] = [b.x - a.x, b.z - a.z];
  const k = clamp(((p.x - a.x) * x + (p.z - a.z) * z) / Math.max(1e-6, x * x + z * z), 0, 1);
  return { x: a.x + x * k, z: a.z + z * k };
};

export class Balance {
  /** How far the hips are from the way, and how fast that changes. */
  readonly off = { x: 0, z: 0 };
  private readonly by = { x: 0, z: 0 };
  private readonly rows = Array.from({ length: MANY + 1 }, () => new Float64Array(5));
  private readonly wants = Array.from({ length: MANY + 1 }, () => ({ x: 0, z: 0 }));

  reset(): void {
    this.off.x = this.off.z = this.by.x = this.by.z = 0;
  }

  /** One picture further. */
  step(dt: number, { path, weight, feet, free, size }: Carried): void {
    if (!(dt > 0)) return;
    const { rows, wants, off, by } = this;
    const stiff = size / (FALLS * EVERY ** 2);
    const before = { x: off.x - by.x * EVERY, z: off.z - by.z * EVERY };
    for (const r of rows) r.fill(0);
    for (const w of wants) w.x = w.z = 0;
    /** Counts `(sum of k[i] * off at moment n + i - 1, and this) ** 2` by `much`. */
    const counts = (n: number, k: readonly [number, number, number], x: number, z: number, much: number): void => {
      for (let i = 0; i < 3; i++) {
        const at = n + i - 2;
        if (at < 0) {
          // Where it is now and was a moment ago is known.
          const was = at === -1 ? off : before;
          x += k[i]! * was.x;
          z += k[i]! * was.z;
        }
      }
      for (let i = 0; i < 3; i++) {
        const at = n + i - 2;
        if (at < 0) continue;
        wants[at]!.x -= much * k[i]! * x;
        wants[at]!.z -= much * k[i]! * z;
        for (let j = i; j < 3; j++) rows[at]![j - i]! += much * k[i]! * k[j]!;
      }
    };
    /** Where the floor has to push: under the weight, and further back the faster the body speeds up. */
    const pushes: P2[] = [];
    let [a, b, c] = [path(-2 * EVERY), path(0), path(2 * EVERY)];
    for (let n = 0; n <= MANY; n += 2) {
      pushes.push({ x: b.x + weight.x - ((a.x + c.x - 2 * b.x) * stiff) / 4, z: b.z + weight.z - ((a.z + c.z - 2 * b.z) * stiff) / 4 });
      if (n < MANY) [a, b, c] = [b, c, path((n + 4) * EVERY)];
    }
    for (let n = 0; n <= MANY; n++) {
      const u = n * EVERY;
      const [p, q] = [pushes[n >> 1]!, pushes[(n + 1) >> 1]!];
      const over: P2 = { x: (p.x + q.x) / 2, z: (p.z + q.z) / 2 };
      const down = feet.filter((f) => (f.k < 0 ? u < f.lifts : u >= f.left));
      if (down.length > 0) {
        const soles = down.map((f): [P2, P2] => {
          const at = f.k < 0 ? f : f.to;
          const [s, co] = [Math.sin(f.yaw) * size, Math.cos(f.yaw) * size];
          return [{ x: at.x + s * SOLE[0], z: at.z + co * SOLE[0] }, { x: at.x + s * SOLE[1], z: at.z + co * SOLE[1] }];
        });
        const on = down.length > 1 ? near(over, near(over, ...soles[0]!), near(over, ...soles[1]!)) : near(over, ...soles[0]!);
        counts(n, [-stiff, 1 + 2 * stiff, -stiff], over.x - on.x, over.z - on.z, 1);
      }
      counts(n, [-stiff, 2 * stiff, -stiff], 0, 0, COSTS.push);
      const ties = COSTS.far + COSTS.stroke * (1 - free(u));
      if (n > 0) rows[n - 1]![0]! += ties;
    }
    // The last moment hangs on nothing else.
    rows[MANY]![0]! += COSTS.far;
    for (let i = 0; i <= MANY; i++) {
      const r = rows[i]!;
      for (let j = 1; j < 3 && i + j <= MANY; j++) {
        const k = r[j]! / r[0]!;
        for (let q = j; q < 3; q++) rows[i + j]![q - j]! -= k * r[q]!;
        wants[i + j]!.x -= k * wants[i]!.x;
        wants[i + j]!.z -= k * wants[i]!.z;
      }
    }
    for (let i = MANY; i >= 0; i--) {
      const [r, w] = [rows[i]!, wants[i]!];
      for (let j = 1; j < 3 && i + j <= MANY; j++) {
        w.x -= r[j]! * wants[i + j]!.x;
        w.z -= r[j]! * wants[i + j]!.z;
      }
      w.x /= r[0]!;
      w.z /= r[0]!;
    }
    for (const k of ['x', 'z'] as const) {
      by[k] += ((wants[0]![k] - 2 * off[k] + before[k]) / EVERY ** 2) * dt;
      off[k] += by[k] * dt;
    }
    const far = Math.hypot(off.x, off.z) / (MOST * size);
    if (far > 1) {
      off.x /= far;
      off.z /= far;
      by.x *= 0.5;
      by.z *= 0.5;
    }
  }
}
