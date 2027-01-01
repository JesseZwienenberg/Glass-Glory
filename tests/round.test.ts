/** Between two points a server turns around for the walk and back again for the serve. They never spin around on the spot before it (Jesse, 1 January). */
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { RIVALS, bodyOf, dress } from '../src/data/cast.ts';
import { playPoint } from '../src/match/auto.ts';
import { ballAt, type Film } from '../src/match/film.ts';
import { friendly } from '../src/match/friendly.ts';
import { Match } from '../src/sim/match.ts';
import { isOutside } from '../src/sim/movement.ts';
import { closes, pauseAfter, pauseTo } from '../src/view/between.ts';
import { shifted } from '../src/view/bring.ts';
import { B } from '../src/view/figure.ts';
import { fiveOf } from '../src/view/five.ts';
import { wrap } from '../src/view/space.ts';
import { Troupe } from '../src/view/troupe.ts';
import './on-disk.ts';

const LINGER = 1.5;
const DT = 1 / 60;
const LEFT = [false, true, true, false];
/** Points of a match that are looked at. */
const MANY = 90;

/** How far the hips of the server turn, in radians. */
interface Turned {
  /** Between the two moments when they were turned the furthest, from the dead ball until the serve. */
  all: number;
  /** In one go, without a stop, in the last two seconds before the serve. */
  last: number;
}

function servers(seed: number, level: number): Turned[] {
  const setup = friendly(RIVALS[seed % RIVALS.length]!, [], 'balanced', seed * 77, level);
  setup.pairs.forEach((pair, i) => pair.players.forEach((p, k) => (p.leftHanded = LEFT[i * 2 + k]!)));
  const m = new Match(setup);
  const films: Film[] = [];
  while (!m.over && films.length < MANY) films.push(playPoint(m));
  const troupe = new Troupe();
  troupe.loose = false;
  troupe.cast(['a', 'b', 'c', 'd'].map((id, i) => dress(id, bodyOf(id), i < 2)), LEFT, () => ({ group: new THREE.Group(), leave: () => {} }));
  const out: Turned[] = [];
  films.slice(1).forEach((next, i) => {
    const film = films[i]!;
    if (!film.next || !film.over || film.next.change) return;
    const serve = next.strokes[0]!;
    /** How far they are turned in every picture, without a jump on the way around, and when that is in the film of the next point. */
    const yaws: number[] = [];
    const times: number[] = [];
    let was = NaN;
    const look = (f: Film, t: number): void => {
      const [, x, y, z] = ballAt(f, t);
      troupe.update(f, t, DT, { x, y: z, z: -y });
      const e = troupe.actors[serve.hitter]!.figure.bones[B.pelvis]!.matrixWorld.elements;
      const now = Math.atan2(e[8]!, e[10]!);
      yaws.push(yaws.length ? yaws.at(-1)! + wrap(now - was) : now);
      times.push(f === next ? t : -Infinity);
      was = now;
    };
    let t = film.over.at + 0.2;
    for (; t < closes(film, LINGER) || t <= fiveOf(film)!.at; t += DT) look(film, t);
    if (troupe.steps().some((s) => isOutside(s.x))) return;
    // As `approach` in `director.ts` does it.
    const old = pauseAfter(film)!.bring;
    const pause = pauseTo(troupe.places(next), troupe.steps(), next, 1, old && shifted(old, -t));
    const takes = Math.max(1.4, troupe.needs(next, pause.walk, pause.bring));
    troupe.enter(next, pause.walk.starting(-takes), -takes, true, pause.bring && shifted(pause.bring, -takes));
    for (t = -takes + DT; t < serve.at; t += DT) look(next, t);
    // As long as it goes on the same way around, faster than a radian a second. A stop of a fifth of a second is none.
    let [last, way, from, goes] = [0, 0, 0, 0];
    for (let k = 6; k < yaws.length; k++) {
      const v = (yaws[k]! - yaws[k - 6]!) / (6 * DT);
      const turns = Math.abs(v) > 1 ? Math.sign(v) : 0;
      if (turns && turns === way) goes = k;
      else if (turns || k - goes > 12) [way, from, goes] = [turns, k - 6, k];
      if (way && times[k]! > serve.at - 2) last = Math.max(last, Math.abs(yaws[k]! - yaws[from]!));
    }
    out.push({ all: yaws.reduce((a, b) => Math.max(a, b)) - yaws.reduce((a, b) => Math.min(a, b)), last });
  });
  return out;
}

describe.each([['level 0', [1, 7, 8], 0], ['level 4', [2], 4]] as const)('a server of %s', (_, seeds, level) => {
  const all = seeds.flatMap((seed) => servers(seed, level));

  test('does not spin around right before the serve', () => {
    expect(all.length).toBeGreaterThan(20);
    // It was more than one in ten, and up to 290 degrees: back to the net over the same shoulder, and on around for the wind-up.
    // Now it is one in thirty.
    expect(all.filter((x) => x.last > 4).length / all.length).toBeLessThan(0.08);
  });

  test('hardly ever turns all the way around between two points', () => {
    // Over twelve matches at level 0 it is 4 to 6 in 100, and in one of them it can be 5 of 32.
    expect(all.filter((x) => x.all > 6.5).length / all.length).toBeLessThan(0.09);
  });
});
