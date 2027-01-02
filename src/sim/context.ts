import { facing, teamOf } from './court.ts';
import { CRAFT, NOW, Rules, greenOf } from './craft.ts';
import { HANGS, ROLLS } from './contact.ts';
import { PRACTICE, WONDER, leapOf, legsOf, type Legs } from './movement.ts';
import { DOUBTS, HOLD, NORMAL_CONDITIONS, TAPE, physicsOf, type Conditions, type Physics } from './physics.ts';
import { flairIn } from './players.ts';
import { qualitiesOf, qualityIn, type Qualities } from './qualities.ts';
import { racketOn } from './racket.ts';
import { flairOf, signaturesOn, type Flair } from './signature.ts';
import { SHOT_SPECS, skillsOf, strainFactor, type Skills } from './shots.ts';
import { mannerAt, mannerOf, type Manner } from './traits.ts';
import { SHOTS, type Attributes, type Shot, type SimPair, type SimPlayer, type Tactic } from './types.ts';

/** How somebody thinks. Good players see the right shot more often; styles have a favourite answer. */
export interface Mind {
  /** Size of the misjudgement on every option, in chance to win the point. */
  noise: number;
  /** Share of the possible targets this player even thinks of. */
  sight: number;
  /** How much of a master's eye they have, 0 to 1: see `SHARP` and `insight.ts`. Counts since `Rules.Sharp`. */
  sharp: number;
  /** Extra appetite per shot, in the same unit. */
  taste: Partial<Record<Shot, number>>;
  /** Appetite for bold shots. */
  bold: number;
  /** Urge to hit a ball that should be left for the glass. */
  rush: number;
  /** Chance to get stuck halfway instead of moving to the net or the back wall. */
  lost: number;
  /** How far this player likes to stand from the net when attacking, in metres. */
  netDepth: number;
}

/** One of the four places on court: 0 and 1 are team 0 (left, right), 2 and 3 are team 1. */
export interface Seat {
  index: number;
  player: SimPlayer;
  legs: Legs;
  mind: Mind;
  skills: Skills;
  /** How good they are at being in the right place, in points above the usual. */
  sense: number;
  /** How far they still have to come, from 0 for a level 0 to 1 for a level 8: see `greenOf`. */
  green: number;
  /** How often they think of waiting at the net for a ball that an opponent fetches outside, from 0 to 1. */
  alert: number;
  /** What their signatures and their traits do with their body, or null without any. */
  flair: Flair | null;
  /** How they play because of what they are known for, or null for somebody who isn't known for anything. */
  manner: Manner | null;
  /** How far somebody who can't stand losing is beside themselves, 0 to 1: see `Course`. */
  hot: number;
  /** The appetites from `mind`, by shot id. */
  taste: Float64Array;
  fatigue: number;
  /** Combined effect of tired legs and nerves on spread. */
  strain: number;
  /** Where this player belongs, across the court. */
  homeX: number;
  /**
   * +1 for a natural left-side player, who claims balls in the middle; -1 for a natural
   * right-side player, who guards the line and leaves them. True on either side of
   * the court, so two of a kind get in each other's way or leave a hole.
   */
  claim: 1 | -1;
}

/** What a team has noticed about the two opponents during this match. */
export interface Memory {
  /** Share of defensive balls the opponents lob. Good net players take a step back for lobbers. */
  lobRate: number;
  /** How well shots to each part of the court have worked, compared with what was expected. */
  zones: number[];
  /** 0 is a stranger, 1 is an open book. Per opponent. */
  known: [number, number];
  /** Shares of left, middle and right in the last balls of each opponent, three numbers each. */
  aims: number[];
}

export const ZONES = 6;
/** Zone of a target: left, middle or right, first for drives and then for lobs. */
export const zoneOf = (team: number, tx: number, lob: boolean): number => sideOf(team, tx) + (lob ? 3 : 0);

/** Left (0), middle (1) or right (2) of the other half, seen by the team that hits. */
export function sideOf(team: number, tx: number): 0 | 1 | 2 {
  const across = tx * facing(team);
  return across < -1.6 ? 0 : across > 1.6 ? 2 : 1;
}

export const newMemory = (): Memory => ({ lobRate: 0.35, zones: new Array<number>(ZONES).fill(0), known: [0, 0], aims: new Array<number>(6).fill(1 / 3) });

/** How the match went so far, for whoever lets that get to them: how many points there were, and how many of them each pair has just lost in a row. */
export interface Course {
  played: number;
  lost: readonly [number, number];
}
/** Nothing special: warm, and not on a bad run. */
export const HALFWAY: Course = { played: 45, lost: [0, 0] };
/** In points: when somebody who starts slowly has got going, and from when to when somebody who can go on forever gets better than they were. */
const GOING = { slow: 45, from: 60, to: 130 };
/** How many points in a row somebody loses before they mind, and at how many they have lost their head. And how much wider their strokes go then. */
const STEAMS = { from: 1, to: 4, wide: 0.12 };
const heatOf = (m: Manner | null, course: Course, team: number): number => (m && m.hot > 0 ? m.hot * Math.max(0, Math.min(1, (course.lost[team as 0 | 1] - STEAMS.from) / (STEAMS.to - STEAMS.from))) : 0);
/** What that does to the spread. */
const moodOf = (m: Manner | null, course: Course, hot: number): number =>
  m ? (1 + STEAMS.wide * hot) * (1 + m.cold * Math.max(0, 1 - course.played / GOING.slow)) * (1 - m.warm * Math.max(0, Math.min(1, (course.played - GOING.from) / (GOING.to - GOING.from)))) : 1;

/** Everything that stays the same during one point. */
export interface PointContext {
  physics: Physics;
  rules: Rules;
  seats: Seat[];
  chemistry: [number, number];
  tactic: [Tactic, Tactic];
  /** Seat index that each team targets when its tactic is 'targetOne', or -1. */
  target: [number, number];
  /** Seat of the stronger player who takes over when a team's tactic is 'protectPartner', or -1. */
  guard: [number, number];
  memory: [Memory, Memory];
  /** What each team believes about each seat's attributes: beliefs[team][seat]. */
  beliefs: [Attributes[], Attributes[]];
  /** Leverage of this point, 0 to 1. */
  pressure: number;
  course: Course;
}

export function seatOf(player: SimPlayer, index: number, mind: Mind, fatigue = 0, pressure = 0, rules: Rules = NOW, course: Course = HALFWAY): Seat {
  const q = qualitiesOf(player, rules);
  const taste = new Float64Array(SHOTS.length);
  for (const name of SHOTS) taste[SHOT_SPECS[name].id] = (mind.taste[name] ?? 0) + CRAFT.taste * qualityIn(q, name);
  const claim = player.side === 'left' ? 1 : -1;
  const flair = flairOf(player);
  const manner = mannerAt(mannerOf(player), player.level ?? player.rating);
  const hot = heatOf(manner, course, teamOf(index));
  return {
    index,
    player,
    flair,
    manner,
    hot,
    claim,
    mind,
    skills: skillsOf(player.attributes, player.racket, flair, player.leftHanded, rules, q),
    sense: rules >= Rules.Craft ? q.position : 0,
    green: greenOf(player.attributes),
    alert: alertOf(player.attributes, q.smashDefence) * (1 - (manner?.rooted ?? 0)),
    taste,
    fatigue,
    legs: legsWith(player, fatigue, pressure, flair, rules, q, manner),
    strain: strainWith(player.attributes, fatigue, pressure, flair, rules) * moodOf(manner, course, hot),
    // A step towards the backhand side, so more balls arrive on the forehand.
    homeX: facing(teamOf(index)) * ((index % 2 === 0 ? -1 : 1) * (2.45 - 0.08 * claim) - (player.leftHanded ? -0.15 : 0.15)),
  };
}

/** Nearly always at level 0, half of the time at level 4 and hardly ever at level 8, and more often for whoever is `good` at getting a smash back. */
const alertOf = (a: Attributes, good: number): number => Math.max(0.05, Math.min(0.95, 1 - 0.95 * greenOf(a) + 0.012 * good));

/** How much of the doubt about a ball that may leave the court 20 points of getting smashes back take away, and the most and the least that anybody has left of it. */
const EAGER = { by: 0.25, most: 0.9, least: -0.4 };

/** What somebody who is known for it has more of a master's way with a weak ball that hangs over the net, and how much sooner they see it. */
const SURE = { leaps: 0.5, sooner: 0.6 };
/**
 * How often somebody dives for a ball that is too far for a long step, as a share of those balls: `plain` for anybody at level 0, and with `tired` legs or as somebody of level 8 (`green`) that share of it less. Whoever has flair, whoever runs for
 * everything (`Legs.eager`) and everybody on a point that matters does it that much more often, and somebody who hardly runs (`Manner.rooted`) hardly ever.
 */
const DARING = { plain: 0.25, showy: 0.25, eager: 0.25, big: 0.35, tired: 0.5, green: 0.6, rooted: 0.8 };
const daresTo = (legs: Seat['legs'], p: SimPlayer, fatigue: number, pressure: number, m: Manner | null): number =>
  (DARING.plain + DARING.showy * legs.showy + DARING.eager * Math.max(0, legs.eager) + DARING.big * pressure) *
  (1 - DARING.tired * fatigue) * (1 - DARING.green * Math.max(0, Math.min(1, greenOf(p.attributes)))) * (1 - DARING.rooted * (m?.rooted ?? 0));
/**
 * Somebody who stands still is there in time because they see the ball sooner (this share of the time anybody else needs) and reach further without a step (metres more). Until `Rules.Planted` better hands had
 * to make up for everything that standing still costs, and at level 0 that made them the best there is at all the rest.
 */
const PLANTED = { reaction: 0.8, reach: 0.12 };
/** The legs of a player, and what they dare to do with them. */
const legsWith = (p: SimPlayer, fatigue: number, pressure: number, flair: Flair | null, rules: Rules, q: Qualities, m: Manner | null): Seat['legs'] => {
  const legs = legsOf(p.attributes, fatigue, flair, rules, q.legs);
  if (rules >= Rules.Legs) legs.showy = flairIn(p);
  if (rules >= Rules.Tap) [legs.leap, legs.wonder] = [leapOf(p.attributes, rules), WONDER.now];
  if (m && legs.leap >= 0) legs.leap += (1 - legs.leap) * SURE.leaps * m.taps;
  if (rules >= Rules.Practice) legs.unsure = PRACTICE.takes * (1 - legs.leap);
  if (rules >= Rules.Tapped && legs.leap > 0) legs.taps = HANGS.sees + HANGS.more * (1 - legs.leap);
  if (rules >= Rules.Televised) {
    legs.pounces = (rules >= Rules.Choosy ? HANGS.choosy : 1) * Math.max(0, Math.min(1, 1 - greenOf(p.attributes) / HANGS.learns));
    legs.taps -= HANGS.sooner * legs.pounces;
  }
  legs.eager = Math.max(EAGER.least, Math.min(EAGER.most, (m?.eager ?? 0) + (EAGER.by * q.smashDefence) / 20));
  if (m) {
    legs.bold = m.runsOut;
    legs.taps *= 1 - SURE.sooner * m.taps;
    legs.nimble = Math.max(legs.nimble, m.nimble);
    if (m.still && rules >= Rules.Planted) {
      legs.reaction *= PLANTED.reaction;
      legs.stretch += PLANTED.reach;
    }
  }
  if (rules >= Rules.Thrown) {
    legs.fronts = legs.showy;
    legs.astride = rules >= Rules.Astride;
    legs.dives = daresTo(legs, p, fatigue, pressure, m);
    if (rules >= Rules.Rolls) legs.rolls = ROLLS.often;
  }
  return legs;
};

/** Tired legs and nerves, for somebody who may have their own way with them. */
const strainWith = (a: Attributes, fatigue: number, pressure: number, flair: Flair | null, rules: Rules): number =>
  flair
    ? strainFactor(a, { fatigue: fatigue * flair.legs.tired, pressure }, rules) * (flair.quiet + (flair.big - flair.quiet) * pressure)
    : strainFactor(a, { fatigue, pressure }, rules);

/** Updates what changes from point to point. */
export function refreshSeat(s: Seat, fatigue: number, pressure: number, course: Course = HALFWAY): void {
  s.fatigue = fatigue;
  s.legs = legsWith(s.player, fatigue, pressure, s.flair, s.skills.rules, qualitiesOf(s.player, s.skills.rules), s.manner);
  s.hot = heatOf(s.manner, course, teamOf(s.index));
  s.strain = strainWith(s.player.attributes, fatigue, pressure, s.flair, s.skills.rules) * moodOf(s.manner, course, s.hot);
}

/** A lower rating is a better player. */
const guardOf = (p: SimPair, first: number): number =>
  p.tactic === 'protectPartner' ? first + (p.players[1].rating < p.players[0].rating ? 1 : 0) : -1;

/** What a point of teamwork adds to that, for the two of them together. */
const FITS_IN = 0.008;
/** How well a pair plays together. Some people fit in with anybody. */
function bondOf(p: SimPair): number {
  const bond = Math.max(p.chemistry, ...p.players.map((x) => flairOf(x)?.bond ?? 0));
  const good = (qualitiesOf(p.players[0]).teamwork + qualitiesOf(p.players[1]).teamwork) / 2;
  return good === 0 ? bond : Math.max(0, Math.min(1, bond + FITS_IN * good));
}

/** A player with what they brought, as it is on this evening. */
const tonight = (p: SimPlayer, c: Conditions): SimPlayer =>
  p.racket || p.signatures
    ? { ...p, ...(p.racket ? { racket: racketOn(p.racket, c) } : {}), ...(p.signatures ? { signatures: signaturesOn(p.signatures, c) } : {}) }
    : p;

/** Points are played by the rules of today, and saved ones by the rules they were played by: see `PointPlan.rules`. */
export function playBy(ctx: PointContext, rules: Rules): void {
  ctx.rules = rules;
  ctx.physics.holds = rules >= Rules.Fence;
  ctx.physics.outside = rules >= Rules.Outside;
  ctx.physics.climbs = rules >= Rules.Climb;
  ctx.physics.close = rules >= Rules.Press;
  ctx.physics.lured = rules >= Rules.Chase;
  ctx.physics.netCounts = rules >= Rules.IntoNet;
  ctx.physics.strewn = rules >= Rules.Strewn;
  ctx.physics.doubts = rules >= Rules.Rise ? DOUBTS.now : ctx.physics.strewn ? DOUBTS.strewn : ctx.physics.netCounts ? DOUBTS.net : ctx.physics.lured ? DOUBTS.chase : rules >= Rules.Spring ? DOUBTS.then : DOUBTS.before;
  ctx.physics.springs = rules >= Rules.Spring ? HOLD.springs : HOLD.sprang;
  ctx.physics.rescues = rules >= Rules.Rescue;
  ctx.physics.tidy = rules >= Rules.Tempo;
  ctx.physics.arm = rules >= Rules.Arm;
  ctx.physics.angles = rules >= Rules.Angle;
  ctx.physics.steep = rules >= Rules.Tap;
  ctx.physics.chased = rules >= Rules.Passed;
  ctx.physics.rattles = rules >= Rules.Rattle;
  ctx.physics.guards = rules >= Rules.Guard;
  ctx.physics.posts = rules >= Rules.Post;
  ctx.physics.skims = rules >= Rules.Skim;
  ctx.physics.human = rules >= Rules.Reflex;
  ctx.physics.ready = rules >= Rules.Ready;
  ctx.physics.settled = rules >= Rules.Together;
  ctx.physics.drops = rules >= Rules.Dropping;
  ctx.physics.early = rules >= Rules.Early;
  ctx.physics.astray = rules >= Rules.Astray;
  ctx.physics.braced = rules >= Rules.Braced;
  ctx.physics.blunt = rules >= Rules.Blunt;
  ctx.physics.homes = rules >= Rules.Home;
  ctx.physics.prompt = rules >= Rules.Prompt;
  ctx.physics.follows = rules >= Rules.Follow;
  ctx.physics.eager = rules >= Rules.Eager;
  ctx.physics.ventures = rules >= Rules.Ventures;
  ctx.physics.slams = rules >= Rules.Slams;
  ctx.physics.lands = rules >= Rules.Returns;
  ctx.physics.gated = rules >= Rules.Onward;
  ctx.physics.clips = rules >= Rules.Tape;
  ctx.physics.skips = rules >= Rules.Skips;
  ctx.physics.tape = rules >= Rules.Surer ? TAPE.to : TAPE.was;
  ctx.physics.lends = rules >= Rules.Lent;
  ctx.physics.wears = rules >= Rules.Wears;
  ctx.physics.drives = rules >= Rules.Bullet;
  ctx.physics.lively = rules >= Rules.Lively;
  ctx.physics.clear = rules >= Rules.Clear;
  for (const s of ctx.seats) {
    if (s.skills.rules === rules) continue;
    const { player } = s;
    const q = qualitiesOf(player, rules);
    s.skills = skillsOf(player.attributes, player.racket, s.flair, player.leftHanded, rules, q);
    s.sense = rules >= Rules.Craft ? q.position : 0;
    refreshSeat(s, s.fatigue, ctx.pressure, ctx.course);
  }
}

export function contextOf(
  pairs: readonly [SimPair, SimPair],
  mindOf: (p: SimPlayer) => Mind,
  conditions: Conditions = NORMAL_CONDITIONS,
): PointContext {
  const players = [...pairs[0].players, ...pairs[1].players].map((p) => tonight(p, conditions));
  const attributes = players.map((p) => p.attributes);
  return {
    physics: physicsOf(conditions),
    rules: NOW,
    seats: players.map((p, i) => seatOf(p, i, mindOf(p))),
    chemistry: [bondOf(pairs[0]), bondOf(pairs[1])],
    tactic: [pairs[0].tactic, pairs[1].tactic],
    target: [
      pairs[0].tactic === 'targetOne' ? 2 + (pairs[0].target ?? 0) : -1,
      pairs[1].tactic === 'targetOne' ? (pairs[1].target ?? 0) : -1,
    ],
    guard: [guardOf(pairs[0], 0), guardOf(pairs[1], 2)],
    memory: [newMemory(), newMemory()],
    beliefs: [[...attributes], [...attributes]],
    pressure: 0,
    course: HALFWAY,
  };
}
