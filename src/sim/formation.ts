import type { Contact } from './contact.ts';
import type { PointContext } from './context.ts';
import { Rules } from './craft.ts';
import { facing, partnerOf, teamOf, type Team } from './court.ts';
import type { Shot } from './types.ts';

/** The three places a pair can hold, as distance from the net. */
export const NET = 0;
export const MID = 1;
export const BACK = 2;
export type Line = typeof NET | typeof MID | typeof BACK;

/** Before `Rules.Together` a pair at the net stood this much closer together than at the back, wherever the ball was. */
const NET_WIDTH = 0.8;

/**
 * How a pair at the net stays together, measured in a final between professionals: there they stand 3.4 metres apart, and hardly ever more than 4.5.
 * `width` is how much closer that is than at the back, where the glass gives them time for the balls in between. `slide` is how far they both go
 * along with every metre that the ball is out of the middle. Whoever is far from it stands `behind` metres further back for each of those
 * metres more than `from`: a ball across the court takes longer to get there. And while one of them plays the ball, the other one is
 * never further away than the `rope`, at the net and one line back, but no more than `past` metres over the middle. After their stroke the rope is
 * a bit longer, `loose`: then it only counts for whoever is far from the ball, while their partner is still on the way back from the side.
 */
export const TOGETHER = { width: 0.72, slide: 0.22, behind: 0.1, from: 1, rope: [3.5, 3.8, Infinity], past: 0.8, loose: 4 };

const widthOf = (ctx: PointContext, line: Line): number => (line !== NET ? 1 : ctx.rules >= Rules.Together ? TOGETHER.width : NET_WIDTH);

/**
 * While an opponent runs after a ball outside the court: where one of the pair waits for it, close to the net and not far from the gate, and
 * where the other one covers the rest. Metres from the middle of the court, on that side of it, and from the net. They go there once they have
 * seen for `sees` seconds that the opponent runs out.
 */
export const LOOKOUT = { sees: 0.55, waits: { x: 3.5, y: 1.2 }, covers: { x: -1, y: 5 } };

/**
 * Their own smash comes off the glass and somebody is ready at the net to catch it (Jesse: "one of the players of Team A can choose to
 * preemptively walk outside of the court to try and still play back the tap out"). `sees` seconds after it has been to the glass that is
 * obvious, and whoever of the two is at the gate on that side first goes out through it, to `x` metres from the middle and `y` from the net.
 * They only go when they are through it `gate` seconds after the ball is tapped at the latest. The other one covers the whole court, from
 * `covers`. `often` is how often somebody thinks of it, for every bit that they are alert, and `seen` how often whoever jumps for the ball
 * notices that somebody is out there, also for every bit.
 */
export const VENTURE = { sees: 0.05, x: 8.2, y: 5.2, gate: 0.1, covers: { x: -0.8, y: 4.5 }, often: 0.9, seen: 0.5 };

/**
 * A short lob is about to be smashed, and everybody sees it `sees` seconds after it was hit (Jesse: "one of them is already running to the net, the other one stays back"). Hit hard enough that ball is back over the net, or out over the
 * side, a second after the glass, so whoever waits for it at the back never gets it. One of the pair runs to the net before it is hit: `runs` is where to, on their own side of the court, and from there they catch it at the net or go
 * out through the gate after it. That is whoever is across from the smasher, where most of them leave, unless their partner is there `sooner` seconds earlier. The other one stays back, `stays`, for a block or for a smash that isn't one.
 * `both` is how often they both go. It counts for a ball that is taken at most `near` metres from the net, `less` closer for somebody as green as a level 8, with a `comfort` that allows a real smash: against a worse one whoever ran in wins less than whoever stayed.
 * And when it is too late they both stay: there have to be `before` seconds between the smash and the moment that they are at the net at the most, and `ahead` seconds to run before it. Whoever has time enough doesn't go before they have to: they are still running when it is hit, and there `lands` seconds later.
 * Since `Rules.Prompt` they also have to be closer to the net than `past` metres by then (Jesse: "if it's clearly too late, they can both stay back").
 * And since `Rules.Hammer` they also go for one from further back, `further` metres from the net and `fewer` closer for a level 8, because the best also smash that one home or out.
 */
export const DASH = { sees: 0.35, runs: { x: 1.1, y: 1.7 }, stays: { x: 1.7, y: 7.9 }, sooner: 0.35, both: 0.12, near: 6.1, less: 5.4, comfort: 0.5, before: 1.35, ahead: 0.15, lands: 0.6, past: 6, further: 6.7, fewer: 7 };
/**
 * What of that counts since `Rules.Eager` (Jesse: "Especially when the lob is really short, and an opponent has a good smash, then at least one of them should go"). Whoever is still `past` metres from the net when it is hit goes as well, if they are on the way by then,
 * they are there `lands` seconds after the hit, and for a smash from less than `near` metres a `comfort` that is a bit worse will do. Weaker players don't always think of it, but since `Rules.Fakes` a lob that will be smashed from less than `short` metres
 * is so `obvious` that it takes away that share of the times that they don't.
 */
export const SOONER = { past: 7, lands: 0.45, near: 5.5, comfort: 0.4, short: 4, obvious: 0.6 };
/**
 * Since `Rules.Rushes` one of them always goes when there is time for it (Jesse: "I see so often lining someone up for a smash and the other two are just in the back. Especially when the lob is quite slow. Always at least one of the players should walk up. Preferably just one").
 * That is for a ball that takes `slow` seconds or more to come down to whoever can smash it, up to `further` metres from the net (`fewer` closer for a level 8), with a `comfort` from here on, and it is so `obvious` that hardly anybody overlooks it.
 * They don't wait until the last moment to run either: they set off as soon as they see it, at a pace that brings them there `lands` seconds after the hit. `both` is how often they both go.
 * Since `Rules.Everywhere` they also do that at level 3, where a smash from that far back hardly ever flies home: `good` is how much closer it has to be there for every bit greener. From a smasher as green as `from` on that gets more, until it is `fewer` again at `to`:
 * against somebody of level 5 it loses more points than it wins.
 */
export const RUSH = { slow: 1, further: 8.6, fewer: 11, good: 5, from: 0.35, to: 0.5, comfort: 0.1, obvious: 0.85, lands: 0.2, both: 0, up: 5 };
/** How close to the net somebody as `green` as this has to hit such a smash, for one of them to run in for it. */
export const rushedAt = (rules: Rules, green: number): number => {
  const easier = rules >= Rules.Everywhere ? 1 - Math.max(0, Math.min(1, (green - RUSH.from) / (RUSH.to - RUSH.from))) : 0;
  return RUSH.further - (RUSH.fewer - (RUSH.fewer - RUSH.good) * easier) * green;
};
/** How close to the net a smash has to be hit for that, by somebody as `green` as this. */
export const dashedAt = (rules: Rules, green: number): number => (rules >= Rules.Hammer ? DASH.further - DASH.fewer * green : DASH.near - DASH.less * green);

/**
 * Whose ball it is, and who covers for whom (Jesse: "the left side player aborts plan and just lets the right side player get the ball, or the right side player goes and covers the left").
 * A ball that comes more than `from` metres on the partner's side is worth `less` for every metre more, up to `most` of them: so it is the partner's, unless they are clearly worse placed for it.
 * And whoever does take one `over` metres or more on that side leaves half of the court behind them. Their partner runs there, if they can be past the middle `time` seconds after the hit at the latest,
 * and they stay changed until there is time to go back.
 */
export const COVER = { from: 0.7, less: 0.15, most: 2, over: 1.2, time: 0.6 };

/**
 * One of a pair at the net is lobbed, and the other one stays there (Jesse: "if it's not a super deep lob, the other player can often just stay at the net, because his teammate will do a vibora or bandeja and keep the opponents in the back").
 * That is for an overhead from at most `deep` metres from the net that is at least this much `comfort`, and from `far` when the others don't walk up behind their lob. For one from further back, and for a ball that only comes off the glass, they go back together as they always did.
 * Afterwards they are still at the net, and when the overhead was so good that the others only just get to it they step in `step` times as far as anybody else (`CLOSES` in `rally.ts`: "the player that is not doing the overhead can even step in afterwards if the vibora is really good").
 * While they are alone there they come along to the middle, but they stay `own` metres on their own side of it: otherwise all of that side is open.
 */
export const STAYS = { deep: 7.6, far: 8.6, comfort: 0.2, step: 1.6, own: 1.2 };

/**
 * Two who are at the net, less than `near` metres from it, only leave it for a reason (Jesse: "the team that executed the successful lob is stepping backwards. [...] good players should only give up the net sometimes when they get lobbed very well, or when a ball passes them,
 * or when they play a not so good ball themselves and they fear getting punished"). So after their own stroke they stay, unless it was a lob that lands closer to the net than `SHORT_LOB`, or another ball that is so high when it gets to the others that they can hit it down (`EARNED.high` in `rally.ts`).
 * And nobody runs to the back for an overhead from further than `smash` metres, or in for it: they are where they want to be.
 */
export const HOLDS = { near: 4.9, smash: 5 };

/**
 * Nobody who is up the court gives ground behind a ball that the others can't punish (Jesse: "The team in white is already quite far up the court. [...] they successfully lob the opponents, yet they move back. This is extremely weird behavior").
 * They can punish a lob that lands closer to the net than `SHORT_LOB`, a ball that they can hit above their head from at most `smash` metres from the net with this much `comfort`, or with `any` from at most `close`,
 * and a ball that is no lob when they get to it within `near` metres of the net while it is still `high` or higher.
 * Behind any other ball nobody goes further back than they are, when one of them is less than `up` metres from the net. Behind a lob they go on: two who are both that far up go to the net, and so do two of whom one is there already, because the other one joins them.
 */
export const GAINS = { up: 7, smash: 5.5, comfort: 0.5, close: 4.5, any: 0.2, near: 5, high: 1.05 };

/**
 * Some run across to smash a lob that goes over their partner (Jesse: "run over to the right side of the court whenever the teammate gets lobbed to take the smash"): `Manner.hunts` is how
 * often. They set off this much `sooner` after every lob, and take the ball when it comes at least `over` metres on the side of the partner, they can be there with this much `comfort` and
 * no more than `scant` too little time to swing, and it is no further back than `far`, or `less` per bit that they are greener. Every other lob is for whoever has the best ball, as always.
 * Their partner takes over the side that they leave when the ball is `swaps` metres over, which is sooner than in `COVER`, because this is what they agreed on.
 */
export const HUNTS = { over: 0.3, comfort: 0.42, scant: 0.25, far: 7.2, less: 2, sooner: 0.6, swaps: 0.6 };
/** Which share of their time to react somebody needs who waits for a lob to smash. */
export const waitFor = (ctx: PointContext, seat: number, lob: boolean): number => 1 - (lob ? HUNTS.sooner * (ctx.seats[seat]!.manner?.hunts ?? 0) : 0);
/** The one of this pair who does that, or -1. When both do, everybody keeps the lobs on their own side. */
export function hunterOf(ctx: PointContext, team: Team): number {
  const [a, b] = [team * 2, team * 2 + 1].map((i) => !!ctx.seats[i]!.manner?.hunts) as [boolean, boolean];
  return a === b ? -1 : team * 2 + (a ? 0 : 1);
}
/** Whether player `seat` goes for this lob, when this is the overhead that they could hit. `luck` is from 0 to 1. */
export function goesFor(ctx: PointContext, seat: number, o: Readonly<Contact>, crossed: boolean, luck: number): boolean {
  const { manner, green } = ctx.seats[seat]!;
  return manner !== null && luck < manner.hunts && o.ok && o.comfort >= HUNTS.comfort && o.scant <= HUNTS.scant
    && -Math.sign(homeOf(ctx, seat, crossed)) * o.x >= HUNTS.over && Math.abs(o.y) <= HUNTS.far - HUNTS.less * green;
}

export const MID_DEPTH = 5.4;
export const BACK_DEPTH = 8.2;
/**
 * That far back is for whoever gets the volleys and smashes of the best. What weaker players hit comes shorter and slower, and whoever waits for it at the glass is late for every short one. So since `Rules.Opened` a pair waits closer to the net against two
 * who are greener than `from`: `closer` metres for every bit of that, and `most` at the most, which is right behind the service line.
 */
export const WAITS = { from: 0.2, closer: 2.2, most: 1.2 };
function backDepth(ctx: PointContext, team: number): number {
  const [a, b] = team === 0 ? [2, 3] : [0, 1];
  const green = (ctx.seats[a]!.green + ctx.seats[b]!.green) / 2;
  return BACK_DEPTH - Math.max(0, Math.min(WAITS.most, WAITS.closer * (green - WAITS.from)));
}

/**
 * Metres that everybody stands further from the net there since `Rules.Measured`. In the 18 best rallies of 2026 that were measured, professionals at the net stand 3.4 metres from it in the middle one of all moments, and here that was 2.6.
 * With half a metre more they win as much as before, and with 0.8 they lose 1 or 2 points in 100.
 */
export const FURTHER = 0.5;
/** How far from the net a player should stand on a line, given where across the court the next ball will come from. */
export function lineDepth(ctx: PointContext, seat: number, line: Line, ballX = 0, crossed = false): number {
  if (line === BACK) return ctx.rules >= Rules.Opened ? backDepth(ctx, teamOf(seat)) : BACK_DEPTH;
  if (line === MID) return MID_DEPTH;
  const team = teamOf(seat);
  // Against lobbers a step back, so the ball over the head is still a bandeja.
  const wary = (ctx.memory[team].lobRate - 0.35) * 2.6;
  const depth = Math.max(2.3, Math.min(4.4, ctx.seats[seat]!.mind.netDepth + wary + (ctx.rules >= Rules.Measured ? FURTHER : 0)));
  const far = ctx.rules >= Rules.Together && homeOf(ctx, seat, crossed) * ballX < 0;
  return far ? depth + TOGETHER.behind * Math.max(0, Math.abs(ballX) - TOGETHER.from) : depth;
}

/** What somebody can call out to their partner during a point: we both go to the net, we both stay back, or we change sides. */
export type Shout = 'up' | 'back' | 'swap';

/** What a pair does until the end of the point because one of them called it: the line they hold, or null, and whether they have changed sides. */
export interface Called {
  line: Line | null;
  crossed: boolean;
  /** They want to change sides (or back), and do it as soon as there is time for it. */
  waits: boolean;
  /**
   * They are not on the sides that they agreed on, because one of them took a ball on the side of the other, who covers for them: the number of that ball in the point, and otherwise -1.
   * Nobody called that, so they go back when there is time for it. See `COVER`.
   */
  covers: number;
}

export const AS_USUAL: Readonly<Called> = { line: null, crossed: false, waits: false, covers: -1 };
/** Whether one of them has called something that still counts. */
export const hasCalled = ({ line, crossed, waits, covers }: Readonly<Called>): boolean => line !== null || waits || crossed !== covers >= 0;

/** A lob that lands closer to the net than this is a smash, and everybody can see it coming. */
export const SHORT_LOB = 5.9;
/** The line for a pair that has called one, where they would usually go to `usual`: nobody runs into a smash. */
export const heldLine = (held: Line | null, usual: Line, exposed: boolean): Line => (held === null || (held === NET && exposed) ? usual : held);
/** While one of them still has to play the ball, the other one doesn't leave them alone: no more than one step ahead or behind. */
const besideMate = (held: Line, usual: Line): Line => (held === NET ? (usual === BACK ? MID : NET) : usual === NET ? MID : BACK);

/** How much closer to the middle somebody waits at the net who takes every ball there, as a share, for all of `Manner.claims`. */
const LURKS = 0.2;

/** Where a player belongs across the court. Once the pair has changed sides that is where their partner did. */
export const homeOf = (ctx: PointContext, seat: number, crossed: boolean): number => ctx.seats[crossed ? partnerOf(seat) : seat]!.homeX;

/**
 * Where a player should stand on a line, given where the next ball will come from.
 * The pair slides towards the ball together and closes the middle on the far side.
 */
export function spotX(ctx: PointContext, seat: number, line: Line, ballX: number, crossed = false): number {
  const { manner } = ctx.seats[seat]!;
  const home = homeOf(ctx, seat, crossed) * widthOf(ctx, line) * (manner && line === NET ? 1 - LURKS * manner.claims : 1);
  if (manner?.still) return home;
  const slide = line === BACK ? 0.16 : line === NET && ctx.rules >= Rules.Together ? TOGETHER.slide : 0.27;
  return Math.max(-3.9, Math.min(3.9, home + slide * ballX));
}

/** Metres from the net that a lob has to land for the pair to walk up behind it: against people who can't do much with it, and how much more against the best, before `Rules.Patient` and since then. */
const FOLLOWED = { from: 6.5, best: 1.8, patient: 2.1 };
/** Good players punish whoever walks up behind a lob that is not deep: they play it into the space behind them. */
function followedFrom(ctx: PointContext, team: number): number {
  if (ctx.rules < Rules.Rise) return FOLLOWED.from;
  const [a, b] = team === 0 ? [2, 3] : [0, 1];
  const green = (ctx.seats[a]!.green + ctx.seats[b]!.green) / 2;
  return FOLLOWED.from + (ctx.rules >= Rules.Patient ? FOLLOWED.patient : FOLLOWED.best) * Math.max(0, Math.min(1, 1 - green / LEARNS));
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

/** Where the partner goes while a team-mate at (cx, cy) plays the ball: `called` when the pair has agreed on something else than usual, and `stays` when they don't go back with them, see `STAYS`. */
export function coverSpot(ctx: PointContext, seat: number, cx: number, cy: number, out: { x: number; y: number }, { line: held, crossed }: Pick<Called, 'line' | 'crossed'> = AS_USUAL, stays = false): void {
  const team = teamOf(seat);
  const dir = facing(team);
  const depth = -cy * dir;
  const usual = stays ? NET : depth > 6.6 ? BACK : depth > 5 ? MID : NET;
  const line: Line = held === null ? usual : ctx.rules >= Rules.Wish ? besideMate(held, usual) : held;
  // Slide in behind a team-mate who is pulled wide, or away from one who came across.
  const width = widthOf(ctx, line);
  const mate = homeOf(ctx, partnerOf(seat), crossed) * width;
  const home = homeOf(ctx, seat, crossed) * width;
  const drift = cx - mate;
  out.x = Math.max(-3.9, Math.min(3.9, home + drift * 0.45));
  const side = Math.sign(home);
  if (ctx.rules >= Rules.Together && cx * side < 0) out.x = side * Math.min(out.x * side, Math.max(-TOGETHER.past, cx * side + TOGETHER.rope[line]!));
  // Alone in front they guard the middle from their own side, because nobody else has that.
  if (stays) out.x = side * Math.max(out.x * side, STAYS.own);
  out.y = -dir * lineDepth(ctx, seat, line);
}
