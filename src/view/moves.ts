/**
 * How whole bodies move between two strokes, as real people were recorded: `bodies/moves.bin` has pieces of a few seconds, `flow.ts` chooses from them, and
 * `docs/ARCHITECTURE.md` says where they come from. Everything is for somebody of 1.8 m, whose hips are 0.98 m above the floor. The people in the
 * recordings have no racket in their hand; everything can also be seen in a mirror.
 */
import { WEIGHS } from './heft.ts';

/** Columns of a row: where the hips are on the floor and which way they face, how high they are, how hips and chest are turned from there, how far the back leans, the arms, the feet. */
export const C = { x: 0, z: 1, front: 2, hip: 3, yaw: 4, twist: 5, pitch: 6, lean: 7, upL: 8, foreL: 11, upR: 14, foreR: 17, footL: 20, footR: 25 } as const;
/** And of a foot: where it is, how high, which way it points, how far the heel is up. */
const FOOT = 5;
export const WIDTH = 30;

export interface Piece {
  name: string;
  /** Rows, and pictures of a 60th of a second. */
  n: number; long: number;
  /** For the left foot and the right one: from which picture to which it is off the floor. */
  ups: readonly (readonly (readonly [number, number])[])[];
  /** From when to when both feet are off the floor in a split step. */
  splits: readonly (readonly [number, number])[];
  /** Somebody who takes their time. */
  calm: number;
}
export interface Moves {
  pieces: readonly Piece[];
  /** Rows of all pieces after each other, and where those of a piece begin. */
  rows: Float32Array; from: readonly number[];
}

/** Rows a second in the file, and pictures a second in which everything is counted. */
const COARSE = 20;
export const FINE = 60;

let known: Moves | null = null;

/**
 * Hips go from one foot over the other with every step, and the body of a film doesn't (`Course` in `heft.ts`). So the place of the body in a row is made the way that it goes without that, eased
 * as there: then the feet are where such a body needs them, and `balance.ts` takes the hips over them again. Before the first row and after the last one it goes on as fast as it went.
 */
function eases(rows: Float32Array, from: readonly number[], pieces: readonly Piece[]): void {
  const rate = 1 / (Math.SQRT2 * WEIGHS * COARSE);
  const weights = Array.from({ length: Math.ceil((8 * WEIGHS) * COARSE) + 1 }, (_, i) => Math.exp(-rate * i) * Math.sin(rate * i + Math.PI / 4));
  const all = weights.reduce((sum, w, i) => sum + (i ? 2 : 1) * w, 0);
  pieces.forEach(({ n }, piece) => {
    const base = from[piece]!;
    for (const k of [C.x, C.z]) {
      const was = Float32Array.from({ length: n }, (_, i) => rows[(base + i) * WIDTH + k]!);
      const ends = Math.min(2, n - 1);
      const at = (i: number): number => (i < 0 ? was[0]! + ((was[ends]! - was[0]!) / ends) * i : i >= n ? was[n - 1]! + ((was[n - 1]! - was[n - 1 - ends]!) / ends) * (i - n + 1) : was[i]!);
      for (let i = 0; i < n; i++) rows[(base + i) * WIDTH + k] = weights.reduce((sum, w, j) => sum + w * (j ? at(i - j) + at(i + j) : at(i)), 0) / all;
    }
  });
}

/** Takes the contents of `moves.bin`. */
export async function useMoves(packed: Blob): Promise<void> {
  const file = await new Response(packed.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const text = new DataView(file).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, text))) as { unit: number; clips: Piece[] };
  const n = head.clips.reduce((sum, p) => sum + p.n, 0);
  const all = n * WIDTH;
  const [low, high] = [new Uint8Array(file, 4 + text, all), new Uint8Array(file, 4 + text + all, all)];
  const rows = new Float32Array(all);
  const from: number[] = [];
  let at = 0;
  for (const piece of head.clips) {
    from.push(at);
    for (let k = 0; k < WIDTH; k++) {
      let [step, value] = [0, 0];
      for (let i = at; i < at + piece.n; i++) {
        const j = k * n + i;
        step += ((low[j]! | (high[j]! << 8)) << 16) >> 16;
        value += step;
        rows[i * WIDTH + k] = value * head.unit;
      }
    }
    at += piece.n;
  }
  eases(rows, from, head.clips);
  known = { pieces: head.clips, rows, from };
}

export function moves(): Moves {
  if (!known) throw new Error('loadBodies() has to be done first');
  return known;
}

/** The other way around: what the left side does in the recording, the right side does here. */
const SWAPS = ((): readonly (readonly [number, 1 | -1])[] => {
  const out: [number, 1 | -1][] = Array.from({ length: WIDTH }, (_, k) => [k, 1]);
  for (const k of [C.x, C.front, C.yaw, C.twist, C.lean]) out[k] = [k, -1];
  for (const [a, b] of [[C.upL, C.upR], [C.foreL, C.foreR]] as const) {
    for (let i = 0; i < 3; i++) {
      out[a + i] = [b + i, i ? 1 : -1];
      out[b + i] = [a + i, i ? 1 : -1];
    }
  }
  for (let i = 0; i < FOOT; i++) {
    const sign = i === 0 || i === 3 ? -1 : 1;
    out[C.footL + i] = [C.footR + i, sign];
    out[C.footR + i] = [C.footL + i, sign];
  }
  return out;
})();

/** A smooth line through the rows of a piece, at picture `t` of it. */
export function rowOf(piece: number, mirrored: boolean, t: number, out: Float32Array): Float32Array {
  const { pieces, rows, from } = moves();
  const { n } = pieces[piece]!;
  const x = Math.max(0, Math.min(n - 1.001, (t * COARSE) / FINE));
  const i = Math.floor(x);
  const k = x - i;
  const [a, b, c, d] = [Math.max(0, i - 1), i, i + 1, Math.min(n - 1, i + 2)].map((r) => (from[piece]! + r) * WIDTH) as [number, number, number, number];
  for (let o = 0; o < WIDTH; o++) {
    const [j, sign] = mirrored ? SWAPS[o]! : [o, 1];
    const [p, q, r, s] = [rows[a + j]!, rows[b + j]!, rows[c + j]!, rows[d + j]!];
    out[o] = sign * (q + 0.5 * k * (r - p + k * (2 * p - 5 * q + 4 * r - s + k * (3 * (q - r) + s - p))));
  }
  return out;
}

/** The step that a foot (0 is the left one) is in at picture `t`, or the stand: from when to when. */
export function stepOf(piece: number, mirrored: boolean, foot: 0 | 1, t: number): { up: boolean; from: number; to: number } {
  const p = moves().pieces[piece]!;
  let from = 0;
  for (const [a, b] of p.ups[mirrored ? 1 - foot : foot]!) {
    if (t < a) return { up: false, from, to: a };
    if (t < b) return { up: true, from: a, to: b };
    from = b;
  }
  return { up: false, from, to: p.long };
}

/** How far they are through a left and a right step at picture `t`, from when the left foot comes down. When they don't walk it goes on as if they did. */
export function roundOf(piece: number, mirrored: boolean, t: number): number {
  const p = moves().pieces[piece]!;
  let [last, next] = [{ at: -Infinity, foot: 0 }, { at: Infinity, foot: 0 }];
  for (const foot of [0, 1] as const) for (const [, at] of p.ups[mirrored ? 1 - foot : foot]!) {
    if (at <= t && at > last.at) last = { at, foot };
    if (at > t && at < next.at) next = { at, foot };
  }
  const long = last.foot !== next.foot && next.at - last.at < 2 * STEPS ? next.at - last.at : STEPS;
  if (last.at > -Infinity) return last.foot / 2 + Math.min(1, (t - last.at) / long) / 2;
  return next.at < Infinity ? next.foot / 2 - Math.min(1, (next.at - t) / long) / 2 : t / STEPS / 2;
}
/** Pictures in which most people make a step on a walk. */
const STEPS = 32;

const spare = new Float32Array(WIDTH);
/** Where a foot stands around picture `t`: x and z in the recording, and which way it points. */
export function standOf(piece: number, mirrored: boolean, foot: 0 | 1, t: number): [number, number, number] {
  const { from, to, up } = stepOf(piece, mirrored, foot, t);
  // Rows next to the moment in which it comes down or goes are halfway: those in the middle know best. In a long stand it may have turned a little.
  const at = up ? to + 3 : Math.max(Math.min(t, to - 4), Math.min(from + 4, (from + to) / 2));
  const o = foot ? C.footR : C.footL;
  const row = rowOf(piece, mirrored, Math.round((at * COARSE) / FINE) * (FINE / COARSE), spare);
  return [row[o]!, row[o + 1]!, row[o + 3]!];
}
