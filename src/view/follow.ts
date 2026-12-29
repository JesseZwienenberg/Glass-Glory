/** Where to look in a point that has been played: from one stroke to the next, and at each of them in time. */
import { HALF_LENGTH } from '../sim/court.ts';
import { ballAt, strokeAt, type Film } from '../match/film.ts';
import { clamp, mix, smooth, type P2 } from './space.ts';

/** How far beside the court a ball that leaves it is still followed, in metres from the middle. */
const ASIDE = 9;
/** Metres in front of my own racket: my eyes are on what comes and on where it goes, and not on my hip. */
const FRONT = 4;

/** How much the ball itself says about how far on its way it is, and the rest is the time that it takes. */
const BALL = 0.75;

const placed = (x: number, y: number): P2 => ({ x: clamp(x, -ASIDE, ASIDE), z: -clamp(y, -HALF_LENGTH, HALF_LENGTH) });

/** From one stroke to the next, and after the last one to where the ball is when everybody can see that the point is over. For `me`, who looks on from where they stand, their own strokes are in front of them. */
function between(film: Film, t: number, me: number, holds: number): P2 {
  const { strokes, over } = film;
  const struck = (i: number): P2 => placed(strokes[i]!.contact.x, strokes[i]!.contact.y);
  const front = (i: number): number => (strokes[i]?.hitter === me ? FRONT : 0);
  const i = strokeAt(film, t);
  if (i < 0) return { ...struck(0), z: struck(0).z - front(0) };
  const { at } = strokes[i]!;
  const next = strokes[i + 1];
  const end = next?.at ?? Math.max(at + 0.3, over?.at ?? 0);
  const stays = Math.min(holds, (end - at) / 4);
  t = mix(at, end, clamp((t - at - stays) / (end - at - 2 * stays), 0, 1));
  const from = struck(i);
  const [, ex, ey] = next ? [] : ballAt(film, end);
  const to = next ? struck(i + 1) : placed(ex!, ey!);
  // A lob is there long before anybody plays it, so the ball counts for more than the clock.
  const [, x, y] = ballAt(film, t);
  const [dx, dz] = [to.x - from.x, to.z - from.z];
  const far = dx * dx + dz * dz;
  const clock = (t - at) / (end - at);
  const gone = far > 1 ? clamp(((x - from.x) * dx + (-y - from.z) * dz) / far, 0, 1) : clock;
  const k = smooth(mix(clock, gone, BALL));
  return { x: mix(from.x, to.x, k), z: mix(from.z - front(i), to.z - front(i + 1), k) };
}

const PARTS = 4;

/**
 * The ball itself goes to and fro too fast to follow, and an average of it is always late: it is somewhere in the middle when
 * somebody hits. What is known already is where the next stroke comes, so this leaves one of them gently and gets to the next in time.
 * `eases` is how many seconds before and after now count: without that a picture races along with every smash.
 */
export function follow(film: Film, t: number, eases: number, me = -1, holds = 0): P2 {
  const out = { x: 0, z: 0 };
  for (let i = -PARTS; i <= PARTS; i++) {
    const { x, z } = between(film, t + (i / PARTS) * eases, me, holds);
    out.x += x / (2 * PARTS + 1);
    out.z += z / (2 * PARTS + 1);
  }
  return out;
}
