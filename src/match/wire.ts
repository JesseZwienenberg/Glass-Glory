/** How far the side fence may throw a ball off that I aim at it, told without a number. */
import { Flight, losesPoint } from '../sim/physics.ts';
import { estimate } from '../sim/policy.ts';
import { perfectFlight, type ShotPreview } from '../sim/preview.ts';
import type { Choice, Rally } from '../sim/rally.ts';
import type { Shot } from '../sim/types.ts';
import { powerOf, withPower } from './options.ts';

/** How big the arrows on the fence are: 0 is a ball that hardly notices it, 3 one that can go anywhere. */
export type Wild = 0 | 1 | 2 | 3;
/** From how hard it goes in, see `Flight.into`. From the second on they get to four out of five of them, from the third to two out of three. */
const FROM = [3.5, 5.5, 8];

/** Counted over the balls that go in, also the ones that don't get to the fence: the ring already says how many of them there are. */
export const wildOf = (p: ShotPreview): Wild => FROM.filter((v) => p.chanceIn > p.weak && p.into / (p.chanceIn - p.weak) >= v).length as Wild;

/** Where a perfect one gets to the fence. */
export function wireSpot(f: Flight): { x: number; y: number; z: number } | null {
  const e = f.evT.subarray(0, f.events).indexOf(f.wireT);
  return e < 0 ? null : { x: f.evX[e]!, y: f.evY[e]!, z: f.evZ[e]! };
}

/** Shots that are meant for the fence, so it is worth telling what would help. */
const FOR_THE_FENCE: readonly Shot[] = ['rulo'];

const SAYS: Record<Wild, string> = {
  0: 'The fence hardly does anything to this one.', 1: 'The fence turns this one a little.', 2: 'The fence can turn this one either way.',
  3: 'The fence can send this one anywhere.',
};
/** Where somebody aims who is told to aim short and wide: metres from the middle and from the net. */
const THERE = { x: 4.2, y: 3.4 };
/**
 * What I could change, and how. More topspin is not one of them: the fence throws such a ball further, but it wins nothing (measured on the
 * same balls at levels 0 to 7.6), because it is slower and harder to place.
 */
const HELPS: readonly (readonly [says: string, change: (c: Choice) => Choice])[] = [
  ['More power helps.', (c) => withPower(c, Math.min(1, powerOf(c) + 0.5))],
  ['Aim closer to the net.', (c) => ({ ...c, ty: c.ty * 0.75 })],
  ['Aim closer to the side line.', (c) => ({ ...c, tx: Math.sign(c.tx) * Math.min(4.5, Math.abs(c.tx) + 0.6) })],
  ['Aim short and wide.', (c) => ({ ...c, tx: (Math.sign(c.tx) || 1) * THERE.x, ty: Math.sign(c.ty) * THERE.y })],
  ['Aim short at the other fence.', (c) => ({ ...c, tx: -(Math.sign(c.tx) || 1) * THERE.x, ty: Math.sign(c.ty) * THERE.y })],
];
/** From how much more of a chance to win the point, as the computer players see it, a change is worth a word. Below this it is as often wrong as right. */
const CLEARLY = 0.05;
const trial = new Flight();

/** The one change that helps most to win the point, among those that still go to the fence. Nothing when no change clearly does. */
function helpFor(r: Rally, ch: Choice): string {
  let most = estimate(r, ch) + CLEARLY;
  let help = '';
  for (const [says, change] of HELPS) {
    const c = change(ch);
    const wins = estimate(r, c);
    if (wins < most) continue;
    const f = perfectFlight(r, c, trial);
    if (losesPoint(f.end) || f.wireT === Infinity) continue;
    most = wins;
    help = says;
  }
  return help;
}

/** One line about the fence, or nothing when the shot has no business there. With `advise` also what would help, and that is tried first. */
export function fenceSays(r: Rally, ch: Choice, p: ShotPreview, advise = true): string {
  const wild = wildOf(p);
  if (!FOR_THE_FENCE.includes(ch.shot)) return wild >= 2 ? SAYS[wild] : '';
  const does = p.flight.wireT === Infinity ? 'This one doesn\'t get to the fence.' : SAYS[wild];
  return `${does} ${advise ? helpFor(r, ch) : ''}`.trimEnd();
}
