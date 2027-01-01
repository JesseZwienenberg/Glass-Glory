/** How good players hit the ball: like professionals. And how others do: as they always did. */
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { bodyOf, dress } from '../src/data/cast.ts';
import { ballAt, place, type Film, type Stroke } from '../src/match/film.ts';
import { Session, newSave } from '../src/match/session.ts';
import { Kind } from '../src/sim/contact.ts';
import { B } from '../src/view/figure.ts';
import { meets, swingOf, type SwingKind } from '../src/view/motion.ts';
import { looks } from '../src/view/space.ts';
import { PRO, techniqueOf } from '../src/view/strokes.ts';
import { skillIn, Troupe } from '../src/view/troupe.ts';
import { setupFor, stepOn } from './helpers.ts';
import './on-disk.ts';

function films(seed: number, rating: number): Film[] {
  const out: Film[] = [];
  const s = new Session(newSave(setupFor(seed, rating), 0));
  for (;;) {
    out.push(...s.skip().map((p) => p.film));
    if (s.over) return out;
    s.begin();
    while (stepOn(s));
    out.push(s.film!);
    s.finish();
  }
}

const OVERHEADS: readonly SwingKind[] = ['bandeja', 'vibora', 'overhead', 'kick', 'rulo'];
const troupe = new Troupe();
// Nothing here looks at clothes, and without them it is a good deal faster.
troupe.loose = false;
troupe.cast(['a', 'b', 'c', 'd'].map((id, i) => dress(id, bodyOf(id), i < 2)), [false, true, false, true], () => ({ group: new THREE.Group(), leave: () => {} }));

interface Moment { kind: SwingKind; s: Stroke; f: Film; ball: THREE.Vector3; bone: (b: number) => THREE.Vector3; free: 'L' | 'R'; sweet: THREE.Vector3; dir: number }
/** Stops at every stroke of these kinds, or at one in `of`, when the ball is there. With `early` also so many pictures before that, on the way there. */
function stopAt(list: readonly Film[], kinds: readonly SwingKind[], each: (m: Moment) => void, of = 1, early?: { pictures: number; each: (m: Moment) => void }): void {
  let n = 0;
  for (const f of list) {
    f.strokes.forEach((s, i) => {
      const kind = swingOf(s.shot, s.contact, s.trick);
      // Somebody who had to hurry is allowed to look like it.
      if (s.trick || !kinds.includes(kind) || (i > 0 && s.at - f.strokes[i - 1]!.at < 1) || n++ % of) return;
      const { figure: { bones, dims }, puppet } = troupe.actors[s.hitter]!;
      const stop = (ball: THREE.Vector3, look: (m: Moment) => void): void => look({
        kind, s, f, ball, free: puppet.left ? 'R' : 'L', dir: looks(s.hitter),
        bone: (b) => new THREE.Vector3().setFromMatrixPosition(bones[b]!.matrixWorld),
        sweet: new THREE.Vector3(0, dims.sweet, 0).applyMatrix4(bones[B.racket]!.matrixWorld),
      });
      for (let k = 60 + (early?.pictures ?? 0); k >= 0; k--) {
        const t = s.at - k / 60;
        const [, x, y, z] = ballAt(f, t);
        troupe.update(f, t, 1 / 60, { x, y: z, z: -y });
        if (k === early?.pictures) stop(new THREE.Vector3(x, z, -y), early.each);
        if (k === 0) stop(new THREE.Vector3(x, z, -y), each);
      }
    });
  }
}
const mean = (list: readonly number[]): number => list.reduce((a, b) => a + b, 0) / list.length;

describe('the strokes of good players', () => {
  const best = [1, 2, 3, 4, 5, 6, 7, 8].flatMap((seed) => films(seed, 0.5));

  test('come with the rating: all of it at the top, nothing of it for people who play for fun', () => {
    const at = (rating: number): number => mean([0, 1, 2, 3].map((seat) => skillIn(films(1, rating)[0]!, seat)));
    expect(at(8)).toBe(0);
    expect(at(7.5)).toBeLessThan(0.02);
    expect(at(0.5)).toBe(1);
    const steps = [7, 5.5, 4, 2.5].map(at);
    for (let i = 1; i < steps.length; i++) expect(steps[i]).toBeGreaterThan(steps[i - 1]! + 0.1);
    expect(techniqueOf(1)).toBe(0);
    for (const kind of Object.keys(PRO) as SwingKind[]) expect(meets(kind, 2.5, 0)).toEqual(meets(kind, 1, 0));
  });

  /** Two tests instead of one where all of these together take minutes on a slow machine. */
  const halves = [best.slice(0, best.length >> 1), best.slice(best.length >> 1)];

  test.each([1, 2])('put the racket on the ball, a low one too (%i of 2)', (half) => {
    const off: number[] = [];
    stopAt(halves[half - 1]!, Object.keys(PRO) as SwingKind[], ({ sweet, ball }) => off.push(sweet.distanceTo(ball)), 5);
    off.sort((a, b) => a - b);
    expect(off.length).toBeGreaterThan(450);
    expect(off[Math.floor(off.length * 0.95)]).toBeLessThan(0.01);
    expect(off.at(-1)).toBeLessThan(0.1);
  });

  test('block a ball above the head with the arm and the racket up, and hardly a jump', () => {
    let seen = 0;
    for (const f of best) {
      if (seen >= 24) break;
      f.strokes.forEach((s, i) => {
        if (s.trick || s.shot !== 'volley' || s.contact.kind !== Kind.Volley || s.contact.lunge > 0 || s.contact.z < 1) return;
        // The same one, but higher and with no time for more than a block.
        const contact = Object.assign(Object.create(Object.getPrototypeOf(s.contact) as object) as typeof s.contact, s.contact, { z: 2.5, reflex: 1 });
        const high: Film = { ...f, strokes: f.strokes.map((x, k) => (k === i ? { ...s, contact } : x)) };
        const { figure: { bones, dims } } = troupe.actors[s.hitter]!;
        const at = (b: number): THREE.Vector3 => new THREE.Vector3().setFromMatrixPosition(bones[b]!.matrixWorld);
        let was: THREE.Vector3 | null = null;
        for (let k = -48; k <= 18; k++) {
          const t = s.at + k / 60;
          const [, x, y, z] = ballAt(f, t);
          troupe.update(high, t, 1 / 60, { x, y: z, z: -y });
          // The shortest of them has to jump 22 centimetres for a ball at 2.5 metres, from their toes. In 800 volleys the hips go up 48 at the most, and with the racket aside that was 80. The hand is 10 m/s fast, in the fastest one of 960 it was 16.6.
          expect(at(B.pelvis).y).toBeLessThan(dims.hipY + 0.5);
          const hand = at(B.racket);
          if (was && k > -15) expect(hand.distanceTo(was) * 60).toBeLessThan(17);
          was = hand;
          if (k === 0) {
            expect(new THREE.Vector3(0, dims.sweet, 0).applyMatrix4(bones[B.racket]!.matrixWorld).distanceTo(new THREE.Vector3(contact.x, contact.z, -contact.y))).toBeLessThan(0.02);
            expect(new THREE.Vector3().setFromMatrixColumn(bones[B.racket]!.matrixWorld, 1).normalize().y).toBeGreaterThan(0.8);
          }
        }
        seen++;
      });
    }
    expect(seen).toBeGreaterThanOrEqual(24);
  });

  test('boast with the back to the net, forehand or backhand, whichever side the ball is on then', () => {
    const [front, back]: [number[], number[]] = [[], []];
    // Seen from the body: how far the ball is on the side of the free hand, and which way it is turned.
    stopAt(best, ['boast', 'bhboast'], ({ kind, s, ball }) => {
      const { cue, puppet } = troupe.actors[s.hitter]!;
      expect(Math.abs(puppet.turn)).toBeGreaterThan(2.6);
      const across = -looks(s.hitter) * (ball.x - cue.x) * (puppet.left ? -1 : 1);
      (kind === 'boast' ? front : back).push(across);
    });
    expect(front.length).toBeGreaterThan(3);
    expect(back.length).toBeGreaterThan(3);
    expect(mean(front)).toBeLessThan(-0.4);
    expect(mean(back)).toBeGreaterThan(0.4);
  });

  const pointing = halves.map(() => ({ wrong: [] as number[], side: [] as number[], up: [] as number[] }));
  const ahead = new Map<SwingKind, number[]>(OVERHEADS.map((k) => [k, []]));
  const played = [false, false];
  /** The overheads of one half are played once, for everything below. */
  const playOverheads = (half: number): void => {
    if (played[half]) return;
    played[half] = true;
    const { wrong, side, up } = pointing[half]!;
    const spot = { x: 0, y: 0, vx: 0, vy: 0 };
    stopAt(halves[half]!, OVERHEADS, ({ kind, s, f, ball, bone, dir }) => {
      // Whoever is still running back takes it where it comes.
      if (place(f, s.hitter, s.at, spot).vy * Math.sign(s.contact.y) < 1) ahead.get(kind)!.push((ball.z - bone(B.head).z) * dir);
    }, 1, {
      // 0.3 seconds before the hit.
      pictures: 18,
      each: ({ ball, bone, free, dir }) => {
        const shoulder = bone(free === 'L' ? B.armAL : B.armAR);
        // One that comes back off the glass is behind them.
        if ((ball.z - shoulder.z) * dir < 0) return;
        const hand = bone(free === 'L' ? B.handL : B.handR);
        wrong.push(hand.clone().sub(shoulder).angleTo(ball.clone().sub(shoulder)));
        up.push(hand.y - shoulder.y);
        const across = bone(B.armAL).sub(bone(B.armAR));
        side.push(Math.abs(across.z) / Math.hypot(across.x, across.z));
      },
    });
  };

  test.each([1, 2])('point at a high ball with the free hand while it comes down, side-on (%i of 2)', (half) => {
    playOverheads(half - 1);
    const { wrong, side, up } = pointing[half - 1]!;
    expect(wrong.length).toBeGreaterThan(20);
    // From 0.13 to 0.16 in any one match.
    expect(mean(wrong)).toBeLessThan(0.17);
    // A few of them have only just got there.
    up.sort((a, b) => a - b);
    expect(up[0]).toBeGreaterThan(0.05);
    expect(up[Math.floor(up.length * 0.01)]).toBeGreaterThan(0.15);
    // The line through the shoulders goes to the net, and not along it.
    expect(mean(side)).toBeGreaterThan(0.8);
  });

  test('meet a kick smash and a rulo a little behind the head, and the others next to it, as was measured from professionals', () => {
    halves.forEach((_, half) => playOverheads(half));
    for (const [kind, list] of ahead) {
      expect(list.length, kind).toBeGreaterThan(2);
      expect(mean(list), kind).toBeLessThan(kind === 'kick' || kind === 'rulo' ? -0.05 : 0.1);
      expect(mean(list), kind).toBeGreaterThan(-0.3);
    }
  });
});
