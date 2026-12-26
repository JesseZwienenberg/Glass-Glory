/** Whether a ball that I aim at the side fence may drop straight down from it, told without a number. */
import { Flight, losesPoint } from '../sim/physics.ts';
import { perfectFlight, type ShotPreview } from '../sim/preview.ts';
import type { Choice, Rally } from '../sim/rally.ts';
import type { Shot } from '../sim/types.ts';
import { powerOf, spinOf, withPower, withSpin } from './options.ts';

/** How many arrows on the fence point down: 0 is hardly ever, 3 is more often than not. */
export type Drops = 0 | 1 | 2 | 3;
const FROM = [0.12, 0.3, 0.48];

/** Counted over the balls that go in: the ring already says how many of them do. */
export const dropsOf = (p: ShotPreview): Drops => FROM.filter((v) => p.chanceIn > 0 && p.drops / p.chanceIn >= v).length as Drops;

/** Where a perfect one gets to the fence. */
export function wireSpot(f: Flight): { x: number; y: number; z: number } | null {
  const e = f.evT.subarray(0, f.events).indexOf(f.wireT);
  return e < 0 ? null : { x: f.evX[e]!, y: f.evY[e]!, z: f.evZ[e]! };
}

/** Shots that are meant for the fence, so it is worth telling what would help. */
const FOR_THE_FENCE: readonly Shot[] = ['rulo'];

const SAYS: Record<Drops, string> = {
  0: 'The fence hardly ever holds this one.', 1: 'The fence seldom holds this one.', 2: 'The fence may hold this one.',
  3: 'The fence often holds this one, and then it drops straight down.',
};
/** What I could change, and how. In the order of what is easiest to understand. */
const HELPS: readonly (readonly [says: string, change: (c: Choice) => Choice])[] = [
  ['More power helps.', (c) => withPower(c, Math.min(1, powerOf(c) + 0.5))],
  ['Less power helps.', (c) => withPower(c, Math.max(-1, powerOf(c) - 0.5))],
  ['More topspin helps.', (c) => withSpin(c, spinOf(c) + 0.5)],
  ['Aim closer to the net.', (c) => ({ ...c, ty: c.ty * 0.75 })],
  ['Aim closer to the side line.', (c) => ({ ...c, tx: Math.sign(c.tx) * Math.min(4.5, Math.abs(c.tx) + 0.6) })],
];
/** A smaller gain is not worth a word. */
const CLEARLY = 0.1;
const trial = new Flight();

/** One line about the fence, or nothing when the shot has no business there. What it advises is tried first, so it is true. */
export function fenceSays(r: Rally, ch: Choice, p: ShotPreview): string {
  const drops = dropsOf(p);
  if (drops === 3) return SAYS[3];
  if (!FOR_THE_FENCE.includes(ch.shot)) return drops === 2 ? `${SAYS[2]} Then it drops straight down.` : '';
  let most = p.flight.hold + CLEARLY;
  let help = drops === 2 ? 'Then it drops straight down.' : 'It needs a wider angle than you have here.';
  for (const [says, change] of HELPS) {
    const f = perfectFlight(r, change(ch), trial);
    if (losesPoint(f.end) || f.hold < most) continue;
    most = f.hold + CLEARLY / 2;
    help = says;
  }
  return `${p.flight.wireT === Infinity ? 'This one doesn\'t get to the fence.' : SAYS[drops]} ${help}`;
}
