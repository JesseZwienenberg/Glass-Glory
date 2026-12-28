/** Whether a ball that I aim at the side fence may drop straight down from it, told without a number. */
import { Flight, losesPoint } from '../sim/physics.ts';
import { perfectFlight, type ShotPreview } from '../sim/preview.ts';
import type { Choice, Rally } from '../sim/rally.ts';
import type { Shot } from '../sim/types.ts';
import { powerOf, spinOf, withPower, withSpin } from './options.ts';

/** How many arrows on the fence point down: 0 is hardly ever, 3 is more than a third of the time, and nothing drops more often than four times in ten. */
export type Drops = 0 | 1 | 2 | 3;
const FROM = [0.1, 0.22, 0.36];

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
  0: 'This one hardly ever drops down the fence.', 1: 'This one seldom drops down the fence.', 2: 'This one may drop straight down the fence.',
  3: 'This one often drops straight down the fence.',
};
/** What I could change, and how. In the order of what is easiest to understand. */
const HELPS: readonly (readonly [says: string, change: (c: Choice) => Choice])[] = [
  ['More power helps.', (c) => withPower(c, Math.min(1, powerOf(c) + 0.5))],
  ['Less power helps.', (c) => withPower(c, Math.max(-1, powerOf(c) - 0.5))],
  ['More topspin helps.', (c) => withSpin(c, spinOf(c) + 0.5)],
  ['Aim closer to the net.', (c) => ({ ...c, ty: c.ty * 0.75 })],
  ['Aim closer to the side line.', (c) => ({ ...c, tx: Math.sign(c.tx) * Math.min(4.5, Math.abs(c.tx) + 0.6) })],
];
/** Where a ball into the fence usually goes: metres from the middle and from the net. */
const ACROSS = [4.5, 3.9, 3.3];
const DEEP = [2.6, 3.4, 4.4];
/** Below this the best there is from here is not worth a word either. */
const WORTH = 0.3;
/** A smaller gain is not worth a word. */
const CLEARLY = 0.07;
const trial = new Flight();

/** When no small step helps: another place to aim at, on either fence, first with this swing and then with a firm one full of spin. */
function elsewhere(r: Rally, ch: Choice, most: number): string {
  const [side, dir] = [Math.sign(ch.tx) || 1, Math.sign(ch.ty)];
  const firm = withSpin(withPower(ch, Math.max(0.5, powerOf(ch))), 1);
  const more = [...(powerOf(firm) > powerOf(ch) ? ['power'] : []), ...(spinOf(firm) > spinOf(ch) ? ['topspin'] : [])].join(' and ');
  for (const [c, how] of [[ch, ''], [firm, `, with more ${more}`]] as const) {
    let best = Math.max(WORTH, most);
    let help = '';
    for (const [s, where] of [[side, 'Aim short and wide'], [-side, 'Aim short at the other fence']] as const)
      for (const x of ACROSS) for (const y of DEEP) {
        const f = perfectFlight(r, { ...c, tx: s * x, ty: dir * y }, trial);
        if (losesPoint(f.end) || f.hold <= best) continue;
        best = f.hold;
        help = `${where}${how}.`;
      }
    if (help) return help;
  }
  return 'It needs a wider angle than you have here.';
}

/** One line about the fence, or nothing when the shot has no business there. What it advises is tried first, so it is true. */
export function fenceSays(r: Rally, ch: Choice, p: ShotPreview): string {
  const drops = dropsOf(p);
  if (drops === 3) return SAYS[3];
  if (!FOR_THE_FENCE.includes(ch.shot)) return drops === 2 ? SAYS[2] : '';
  let most = p.flight.hold + CLEARLY;
  let help = '';
  for (const [says, change] of HELPS) {
    const f = perfectFlight(r, change(ch), trial);
    if (losesPoint(f.end) || f.hold < most) continue;
    most = f.hold + CLEARLY / 2;
    help = says;
  }
  help ||= drops === 2 ? '' : elsewhere(r, ch, most);
  return `${p.flight.wireT === Infinity ? 'This one doesn\'t get to the fence.' : SAYS[drops]} ${help}`.trimEnd();
}
