import type { PointContext } from './context.ts';
import { Rules } from './craft.ts';
import { facing, partnerOf, teamOf } from './court.ts';
import type { Shot } from './types.ts';

/** The three places a pair can hold, as distance from the net. */
export const NET = 0;
export const MID = 1;
export const BACK = 2;
export type Line = typeof NET | typeof MID | typeof BACK;

/** At the net a pair stands closer together: the side glass does not help the opponents there. */
const NET_WIDTH = 0.8;

/**
 * While an opponent runs after a ball outside the court: where one of the pair waits for it, close to the net and not far from the gate, and
 * where the other one covers the rest. Metres from the middle of the court, on that side of it, and from the net. They go there once they have
 * seen for `sees` seconds that the opponent runs out.
 */
export const LOOKOUT = { sees: 0.55, waits: { x: 3.5, y: 1.2 }, covers: { x: -1, y: 5 } };

export const MID_DEPTH = 5.4;
export const BACK_DEPTH = 8.2;

export function lineDepth(ctx: PointContext, seat: number, line: Line): number {
  if (line === BACK) return BACK_DEPTH;
  if (line === MID) return MID_DEPTH;
  const team = teamOf(seat);
  // Against lobbers a step back, so the ball over the head is still a bandeja.
  const wary = (ctx.memory[team].lobRate - 0.35) * 2.6;
  return Math.max(2.3, Math.min(4.4, ctx.seats[seat]!.mind.netDepth + wary));
}

/** What somebody can call out to their partner during a point: we both go to the net, we both stay back, or we change sides. */
export type Shout = 'up' | 'back' | 'swap';

/** What a pair does until the end of the point because one of them called it: the line they hold, or null, and whether they have changed sides. */
export interface Called {
  line: Line | null;
  crossed: boolean;
  /** They want to change sides (or back), and do it as soon as there is time for it. */
  waits: boolean;
}

const AS_USUAL: Readonly<Called> = { line: null, crossed: false, waits: false };

/** A lob that lands closer to the net than this is a smash, and everybody can see it coming. */
export const SHORT_LOB = 5.9;
/** The line for a pair that has called one, where they would usually go to `usual`: nobody runs into a smash. */
export const heldLine = (held: Line | null, usual: Line, exposed: boolean): Line => (held === null || (held === NET && exposed) ? usual : held);
/** While one of them still has to play the ball, the other one doesn't leave them alone: no more than one step ahead or behind. */
const besideMate = (held: Line, usual: Line): Line => (held === NET ? (usual === BACK ? MID : NET) : usual === NET ? MID : BACK);

/** Where a player belongs across the court. Once the pair has changed sides that is where their partner did. */
export const homeOf = (ctx: PointContext, seat: number, crossed: boolean): number => ctx.seats[crossed ? partnerOf(seat) : seat]!.homeX;

/**
 * Where a player should stand on a line, given where the next ball will come from.
 * The pair slides towards the ball together and closes the middle on the far side.
 */
export function spotX(ctx: PointContext, seat: number, line: Line, ballX: number, crossed = false): number {
  const home = homeOf(ctx, seat, crossed) * (line === NET ? NET_WIDTH : 1);
  const slide = line === BACK ? 0.16 : 0.27;
  return Math.max(-3.9, Math.min(3.9, home + slide * ballX));
}

/** Metres from the net that a lob has to land for the pair to walk up behind it: against people who can't do much with it, and how much more against the best. */
const FOLLOWED = { from: 6.5, best: 1.8 };
/** Good players punish whoever walks up behind a lob that is not deep: they play it into the space behind them. */
function followedFrom(ctx: PointContext, team: number): number {
  if (ctx.rules < Rules.Rise) return FOLLOWED.from;
  const [a, b] = team === 0 ? [2, 3] : [0, 1];
  const green = (ctx.seats[a]!.green + ctx.seats[b]!.green) / 2;
  return FOLLOWED.from + FOLLOWED.best * Math.max(0, Math.min(1, 1 - green / LEARNS));
}
/** How green somebody is who hardly does that: level 5. */
const LEARNS = 5 / 8;

/** The line a sensible pair moves to after its own shot. */
export function lineAfter(
  ctx: PointContext,
  team: number,
  shot: Shot,
  fromDepth: number,
  landDepth: number,
  time: number,
  opponentsUp: boolean,
): Line {
  const tactic = ctx.tactic[team as 0 | 1];
  switch (shot) {
    case 'serve':
      return NET;
    case 'lob':
    case 'boast':
      if (landDepth < SHORT_LOB) return BACK;
      return time > 1.45 && landDepth > followedFrom(ctx, team) ? NET : fromDepth < 5 ? MID : BACK;
    case 'sidewall':
      return fromDepth > 7.6 && opponentsUp && time < 1.2 ? BACK : MID;
    case 'chiquita':
      return NET;
    case 'ground':
    case 'return':
    case 'bajada':
      if (!opponentsUp || fromDepth < 5.6) return NET;
      return tactic === 'netEarly' && time > 0.95 ? NET : BACK;
    default:
      return fromDepth < 7.6 ? NET : MID;
  }
}

/** Where the partner goes while a team-mate at (cx, cy) plays the ball: `called` when the pair has agreed on something else than usual. */
export function coverSpot(ctx: PointContext, seat: number, cx: number, cy: number, out: { x: number; y: number }, { line: held, crossed }: Readonly<Called> = AS_USUAL): void {
  const team = teamOf(seat);
  const dir = facing(team);
  const depth = -cy * dir;
  const usual = depth > 6.6 ? BACK : depth > 5 ? MID : NET;
  const line: Line = held === null ? usual : ctx.rules >= Rules.Wish ? besideMate(held, usual) : held;
  // Slide in behind a team-mate who is pulled wide, or away from one who came across.
  const width = line === NET ? NET_WIDTH : 1;
  const mate = homeOf(ctx, partnerOf(seat), crossed) * width;
  const home = homeOf(ctx, seat, crossed) * width;
  const drift = cx - mate;
  out.x = Math.max(-3.9, Math.min(3.9, home + drift * 0.45));
  out.y = -dir * lineDepth(ctx, seat, line);
}
