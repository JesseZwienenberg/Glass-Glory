/** The racket is ready long before the stroke: up for a high ball, and back before a ball gets to the glass. */
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { bodyOf, dress } from '../src/data/cast.ts';
import { ballAt, type Film } from '../src/match/film.ts';
import { B } from '../src/view/figure.ts';
import { Troupe } from '../src/view/troupe.ts';
import { films } from './helpers.ts';
import './on-disk.ts';

const HIGH = ['smash', 'kick', 'bandeja', 'vibora', 'rulo'];
const OTHER = ['boast', 'bhboast', 'tweener', 'tapout', 'touch'];
type Kind = 'high' | 'forehand' | 'backhand';
/** When the stroke itself begins, in seconds before the hit. From there on the racket goes where the stroke needs it. */
const STROKE: Record<Kind, number> = { high: 0.3, forehand: 0.5, backhand: 0.5 };
/** So many balls of every kind are looked at, and one counts when it is on its way for so many seconds. */
const MANY = 40;
const LONG = 1.2;

/** One ball: how long before the hit the racket is ready, and when that ball touches the glass. */
interface Prepared { ready: number; glass: number }

function watched(level: number, left: boolean): Record<Kind, Prepared[]> {
  const troupe = new Troupe();
  troupe.loose = false;
  troupe.cast(['a', 'b', 'c', 'd'].map((id, i) => dress(id, bodyOf(id), i < 2)), [left, left, left, left], () => ({ group: new THREE.Group(), leave: () => {} }));
  const [hand, shoulder, chest, racket] = [B.handR, B.armAR, B.chest, B.racket].map((b) => (left && b !== B.chest && b !== B.racket ? (b === B.handR ? B.handL : B.armAL) : b));
  const out: Record<Kind, Prepared[]> = { high: [], forehand: [], backhand: [] };
  for (const f of films(level)) {
    if (Object.values(out).every((o) => o.length >= MANY)) break;
    const film: Film = { ...f, left: [left, left, left, left] };
    film.strokes.forEach((s, i) => {
      const before = film.strokes[i - 1];
      if (!before || s.shot === 'serve' || s.trick || s.at - before.at < LONG || OTHER.includes(s.shot)) return;
      const high = HIGH.includes(s.shot);
      if (high === s.contact.walls > 0) return;
      const kind = high ? 'high' : s.contact.forehand ? 'forehand' : 'backhand';
      if (out[kind].length >= MANY) return;
      const { bones } = troupe.actors[s.hitter]!.figure;
      const seen: { t: number; ready: boolean }[] = [];
      for (let t = before.at - 0.5; t <= s.at - STROKE[kind]; t += 1 / 60) {
        const [, x, y, z] = ballAt(film, t);
        troupe.update(film, t, 1 / 60, { x, y: z, z: -y });
        if (t < before.at) continue;
        const [h, a, c, r] = [hand!, shoulder!, chest!, racket!].map((b) => bones[b]!.matrixWorld.elements);
        // Seen from the chest: how far the hand is to the side of the free hand, and how far the racket sticks out there.
        const [sin, cos] = [c![8]!, c![10]!].map((v) => v / Math.hypot(c![8]!, c![10]!));
        const side = (left ? -1 : 1) * ((h![12]! - c![12]!) * cos! - (h![14]! - c![14]!) * sin!);
        const head = (left ? -1 : 1) * (r![4]! * cos! - r![6]! * sin!);
        const ready = kind === 'high' ? h![13]! > a![13]! : r![5]! > 0.2 && (kind === 'forehand' ? side < -0.3 : side + 0.3 * head > 0.18);
        seen.push({ t, ready });
      }
      // From when on it is ready in nearly every picture until the stroke begins.
      let [ready, yes] = [STROKE[kind], 0];
      seen.reverse().forEach((x, n) => {
        if (x.ready && ++yes / (n + 1) > 0.85) ready = s.at - x.t;
      });
      const glass = before.path.marks.find((m) => m.on !== 'turf')?.t;
      out[kind].push({ ready, glass: glass === undefined ? 0 : s.at - before.at - glass });
    });
  }
  return out;
}
const median = (all: number[]): number => all.sort((a, b) => a - b)[all.length >> 1]!;

describe.each([['of level 1, with the right hand', 1, false], ['of level 1, with the left hand', 1, true], ['of level 5', 5, false]])('players %s', (_, level, left) => {
  const all = watched(level, left);

  test('have the racket up long before they hit a high ball', () => {
    expect(median(all.high.map((x) => x.ready))).toBeGreaterThan(0.75);
  });

  test.each(['forehand', 'backhand'] as const)('have it back for a %s before the ball gets to the glass', (kind) => {
    expect(median(all[kind].map((x) => x.ready))).toBeGreaterThan(0.7);
    // A ball that comes off the glass longer before the hit is one that they run after, mostly a smash that flies back.
    // Of 600 others it is 0.91, and 0.95 before `Rules.Lively`.
    const waited = all[kind].filter((x) => x.glass <= LONG);
    expect(waited.length).toBeGreaterThan(MANY / 2);
    expect(waited.filter((x) => x.ready >= x.glass).length / waited.length).toBeGreaterThan(0.75);
  });
});
