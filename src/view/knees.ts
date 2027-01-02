/**
 * At a low ball both arms and the racket come down beside the knees, or between them, and no stroke was recorded for that body with its feet right there. So a knee makes room: it
 * turns around the line from the hip to the ankle, a moment before the arm is there. `pose.ts` asks where everything will be for a few moments ahead, and this finds the least that the knee
 * has to turn for all of those together. A hand can't go aside for it: it has to be on the ball.
 */
import * as THREE from 'three';

/** One leg at one moment: its hip, knee and ankle. */
export type Bent = readonly [THREE.Vector3, THREE.Vector3, THREE.Vector3];
/** Something that a leg has to stay away from: a line between two places, and how far from its middle. */
export interface Near { from: THREE.Vector3; to: THREE.Vector3; room: number }

/** So far a knee turns at most to both sides, in steps of so much, in radians. */
const TURNS = { most: 1.1, step: 0.1 } as const;
const WAYS = Array.from({ length: Math.round((2 * TURNS.most) / TURNS.step) + 1 }, (_, i) => i * TURNS.step - TURNS.most);
/** What it costs to be a part of the room too near, to have turned, and to turn on by so much in one moment: a knee rather turns a bit too little than back and forth. More than so much in one moment no leg can. */
const COSTS = { near: 100, turned: 0.7, turns: 3, far: 0.25, further: 80 } as const;
const turning = (by: number): number => COSTS.turns * by * by + COSTS.further * Math.max(0, Math.abs(by) - COSTS.far) ** 2;
/** The part of the thigh at the hip doesn't count: there a hand may be right beside it. */
const FROM_HIP = 0.3;

const [V1, V2, V3, V4, V5] = Array.from({ length: 5 }, () => new THREE.Vector3()) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];

/** Metres between two lines that both have ends. */
export function between(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3): number {
  const [u, v, w] = [V1.subVectors(b, a), V2.subVectors(d, c), V3.subVectors(a, c)];
  const [uu, uv, vv, uw, vw] = [u.dot(u), u.dot(v), v.dot(v), u.dot(w), v.dot(w)];
  const kept = (x: number): number => Math.min(1, Math.max(0, x));
  const across = uu * vv - uv * uv;
  let s = across > 1e-9 ? kept((uv * vw - vv * uw) / across) : 0;
  const t = kept(vv > 1e-9 ? (uv * s + vw) / vv : 0);
  s = kept(uu > 1e-9 ? (uv * t - uw) / uu : 0);
  return w.addScaledVector(u, s).addScaledVector(v, -t).length();
}

/** For every way that this knee can turn: how much it is too near then, as a part of the room that there should be. */
export function tooNear([hip, knee, ankle]: Bent, things: readonly Near[]): number[] {
  const along = V4.subVectors(ankle, hip).normalize();
  const middle = along.dot(V5.subVectors(knee, hip));
  const out = knee.clone().sub(hip).addScaledVector(along, -middle);
  const side = new THREE.Vector3().crossVectors(along, out);
  const foot = hip.clone().addScaledVector(along, middle);
  const [there, high] = [new THREE.Vector3(), new THREE.Vector3()];
  return WAYS.map((by) => {
    there.copy(foot).addScaledVector(out, Math.cos(by)).addScaledVector(side, Math.sin(by));
    high.lerpVectors(hip, there, FROM_HIP);
    return things.reduce((most, { from, to, room }) => Math.max(most, 1 - Math.min(between(high, there, from, to), between(there, ankle, from, to)) / room), 0);
  });
}

/** How far the knee has to have turned in the moments that come, when it has turned `now` and the first of them is after `first` of a moment. One list of `tooNear` for each of them. */
export function turnsFor(coming: readonly (readonly number[])[], now: number, first: number): number[] {
  if (!coming.some((near) => near[Math.round(TURNS.most / TURNS.step)]! > 0) && Math.abs(now) < 0.02) return coming.map(() => 0);
  let costs = WAYS.map((way) => turning((way - now) / Math.max(0.2, first)) * Math.max(0.2, first));
  const came: number[][] = [];
  coming.forEach((near, n) => {
    if (n > 0) {
      const from: number[] = [];
      costs = WAYS.map((way) => {
        let [least, best] = [Infinity, 0];
        costs.forEach((cost, i) => {
          const sum = cost + turning(way - WAYS[i]!);
          if (sum < least) [least, best] = [sum, i];
        });
        from.push(best);
        return least;
      });
      came.push(from);
    }
    costs = costs.map((cost, i) => cost + COSTS.near * near[i]! ** 2 + COSTS.turned * WAYS[i]! ** 2);
  });
  let at = costs.indexOf(Math.min(...costs));
  const turns = [WAYS[at]!];
  for (const from of came.reverse()) turns.unshift(WAYS[(at = from[at]!)]!);
  return turns;
}
