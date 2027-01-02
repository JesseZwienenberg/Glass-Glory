/**
 * A point as something you can watch: every stroke with its exact ball path, and where all four
 * players are at any moment. The engine decided all of it; the film only fills in the time between
 * two strokes. Times are seconds since the film started, places are court coordinates.
 */
import { Contact, EAGER, FLIES, FOLLOWS, Kind, awaits, hangsFor, seesSmash, sprints, standAt } from '../sim/contact.ts';
import { greenOf } from '../sim/craft.ts';
import { coverSpot, homeOf, type Shout } from '../sim/formation.ts';
import { GATE_HEIGHT, HALF_LENGTH, HALF_WIDTH, NET_POST, facing, netHeight, pastFence, sideFenceHeight, teamOf, type Team } from '../sim/court.ts';
import { AFTER, FOOTWORK, JOG, alongWith, bodyAt, isOutside, jog, outerX, outerY, setOff, throughGate, timeToReach, type Body, type Legs, type Spot } from '../sim/movement.ts';
import { BALL_RADIUS, DOUBTS, End, Ev, Flight, POST, STEP, losesPoint, simulate, type EndKind, type Physics } from '../sim/physics.ts';
import type { Match } from '../sim/match.ts';
import { intoNet } from '../sim/shots.ts';
import { daringIn, type Choice, type Rally, type Reason, type StrokeRecord } from '../sim/rally.ts';
import { flairIn } from '../sim/players.ts';
import { Rng } from '../sim/rng.ts';
import { currentServer, endsSwapped, type Score } from '../sim/score.ts';
import type { Risk, Shot } from '../sim/types.ts';
import { FALLEN, fallOf, type Fall } from './falls.ts';
import { after } from './loose.ts';
import { COMES, clearlyGone, clearlyLeft, clearlyOut } from './obvious.ts';
import { realTrick, trickFor, type Trick } from './tricks.ts';
import { duckFor, type Duck } from './ducks.ts';
import { tryFor, type Try } from './tries.ts';

export type Surface = 'turf' | 'glass' | 'mesh' | 'net';
export interface Mark {
  /** Seconds after the hit. */
  t: number;
  on: Surface;
  x: number;
  y: number;
  z: number;
  /** Speed of the ball just before it touched, in m/s. */
  speed: number;
  /** The wire of the fence sends every ball its own way, so nobody knew where this one would go from here: metres per second that it was off. */
  strays?: number;
  /** The wire of the fence held it, so from here it drops. */
  held?: true;
  /** It clipped the tape of the net, and nobody knew that it would: metres per second that this sent it another way, and seconds that it hangs above the net before anybody can say where to. */
  tape?: { off: number; hangs: number };
  /** It is something that stands around the court, and not the court itself, or the glass, the wire or the net of it when the ball was dead already. */
  thing?: true;
}

/** A ball path as [t, x, y, z] quadruples, with an extra entry at every touch, so nothing is cut off. */
export interface Path {
  keys: Float32Array;
  marks: Mark[];
  /** When the ball was dead by the rules. The path runs on for a moment, because a real ball does. */
  dead: number;
  /** When and where it left the court over the side or through a gate (`gate`), still in play. */
  out: { t: number; x: number; y: number; gate: boolean } | null;
  /** A smash that climbs the glass, see `FLIES`, or a flat one that flies back off it, see `RICOCHET`: nobody runs forward for it before it is off there. */
  kick?: true;
  /** That, or any other hard flat one, see `Flight.smashed`. */
  smashed?: true;
  /** A smash that everybody sets off for as soon as it is hit, see `EAGER`. */
  eager?: true;
  /** What it does in the picture from the moment on that it meets something beside or behind this court. The picture puts it there (`surround` in `src/view/solids.ts`), and how a point ends never depends on it. */
  then?: Tail | null;
}
/** The end of a path from `t` on. */
export interface Tail { t: number; keys: Float32Array; marks: Mark[] }
/** Everything that a ball touches, as it is seen. */
export const touchesOf = ({ marks, then }: Path): readonly Mark[] => (then ? [...marks.filter((m) => m.t < then.t), ...then.marks] : marks);

export interface Stroke {
  /** When the ball is hit. */
  at: number;
  hitter: number;
  shot: Shot;
  risk: Risk;
  contact: Contact;
  path: Path;
  end: EndKind;
  /** Speed off the racket in m/s. */
  speed: number;
  /** Topspin off the racket in rad/s; negative is slice. */
  top: number;
  /** Everybody at the moment of the hit. */
  before: Body[];
  /** The same moment, but now with where everybody goes next. */
  after: Body[];
  /** Where the hitter was when time froze, if it did: the run continues from there. */
  thaw: Thaw | null;
  /** Who changed their mind while this ball was on its way: from `body.since` on they go somewhere else. */
  turns: Turn[];
  /** How the hitter shows off with it, or null for an ordinary stroke. */
  trick: Trick | null;
}

interface Turn {
  seat: number;
  body: Body;
  /** Until then they were running for the ball, and not to where they were going after the last one. */
  ran?: true;
  /** They see that the ball is dead, and run out. */
  rest?: true;
  /** They threw themselves at a ball that they didn't get, and that was the end of their run. */
  thrown?: true;
}

interface Thaw {
  /** Seconds after the previous hit. */
  t: number;
  spot: Spot;
  /** The run until then: the ball it was aimed at, and where that one had begun. Null for whoever ran where they were told. */
  was: { contact: Contact; thaw: Thaw | null } | null;
}

/** The ball is on its way to somebody who has not decided yet. */
export interface Pending {
  hitter: number;
  /** The contact the run is aimed at while nothing has been chosen. */
  contact: Contact;
  /** Where the run was when it got another aim. */
  thaw?: Thaw | null;
  /** They go where they are told, and not by themselves to the ball. */
  steered?: boolean;
}

export interface Film {
  start: Body[];
  /** Where it blows to, in m/s, seen from our side of the net: it turns around when the ends change. */
  wind: { x: number; y: number };
  legs: Legs[];
  /** Hitting hand per seat. */
  left: boolean[];
  /** Who plays the backhand with both hands. Not in films from before that could be. */
  both?: boolean[];
  /** How tired each of them is when it starts, 0 to 1. Only for how they look. */
  tired?: number[];
  /** How much each of them likes to show off, 0 to 1. */
  flair: number[];
  /** How far each of them still has to go: 0 for a master, 1 for a level 8. */
  green: number[];
  /** The level that each of them plays at, 0 for the best there is. Only for how they look. */
  levels?: number[];
  /** Whether a pair plays at level 0. */
  masters: [boolean, boolean];
  strokes: Stroke[];
  pending: Pending | null;
  /**
   * `at` is when everybody can see it, and until then `chaser` runs for a ball that nobody will get. `early` is there when it is obvious long before that, and
   * from then on whoever wins the point is glad: see `obvious.ts`. `gone` is there when a ball leaves the court and nobody goes after it: from then on `chaser` doesn't run any more.
   */
  over: { winner: Team; reason: Reason; at: number; chaser: number; early?: number; gone?: number } | null;
  /** They play at the other end than at the start of the match. We always stay on the near side: the place around the court turns. */
  swapped: boolean;
  /** What comes after this point, as soon as that is known. Null when it was the last one, or a point by itself. */
  next: Next | null;
}

/** The next point: where everybody stands at the start of it, seat by seat, who serves, and whether the pairs change ends first. */
export interface Next {
  places: { x: number; y: number }[];
  server: number;
  change: boolean;
}

/** Time before the first serve: long enough to bounce the ball once. */
export const TOSS = 1.25;
/** Pause between a fault and the next serve. */
export const REGROUP = 2.1;

const copyBody = (b: Body): Body => ({ ...b });
const flight = new Flight();
const rng = new Rng();

/** Two partners who are less green than this together play at level 0, or who have a lower level than this when they have traits: those can make somebody's hands a lot better than their level. */
const MASTERS = { green: 0.035, level: 0.75 };
function together(r: Rally, first: number): boolean {
  const [a, b] = [r.ctx.seats[first]!.player, r.ctx.seats[first + 1]!.player];
  if (a.traits && b.traits) return (a.level ?? a.rating) + (b.level ?? b.rating) < 2 * MASTERS.level;
  const green = (p: typeof a): number => Math.max(0, Math.min(1, greenOf(p.attributes)));
  return green(a) + green(b) < 2 * MASTERS.green;
}

export function newFilm(r: Rally, swapped = false): Film {
  return {
    start: r.bodies.map(copyBody),
    wind: { x: r.ctx.physics.windX, y: r.ctx.physics.windY },
    legs: r.ctx.seats.map((s) => ({ ...s.legs })),
    left: r.ctx.seats.map((s) => s.player.leftHanded),
    ...(r.ctx.seats.some((s) => s.player.twoHanded) ? { both: r.ctx.seats.map((s) => s.player.twoHanded ?? false) } : {}),
    tired: r.ctx.seats.map((s) => s.fatigue),
    flair: r.ctx.seats.map((s) => flairIn(s.player)),
    green: r.ctx.seats.map((s) => Math.max(0, Math.min(1, greenOf(s.player.attributes)))),
    levels: r.ctx.seats.map(({ player }) => player.level ?? player.rating),
    masters: [together(r, 0), together(r, 2)],
    strokes: [],
    pending: null,
    over: null,
    swapped,
    next: null,
  };
}

/** What comes after a point of this match that brings the score to `score`. */
export function comingUp(m: Match, film: Film, score: Score): Next | null {
  return score.winner === null ? { places: m.lineUp(score), server: currentServer(score), change: endsSwapped(score) !== film.swapped } : null;
}

/** Plays a choice in the rally and adds the stroke to the film. The rally must keep its history. */
export function shoot(film: Film, r: Rally, ch: Choice, freeze: number | null = null): Stroke {
  if (!r.history) throw new Error('The rally has to keep its history to be filmed');
  const last = film.strokes.at(-1);
  const serve = ch.shot === 'serve';
  const wait = r.contacts[ch.contact]!.t;
  const at = last ? last.at + (serve ? REGROUP : wait) : TOSS;
  let thaw: Thaw | null = null;
  if (freeze !== null && last && !serve && film.pending) thaw = thawAt(film, r.hitter, Math.min(freeze - last.at, wait));
  const daring = daringIn(r);
  r.play(ch);
  const rec = r.history.at(-1)!;
  const stroke: Stroke = {
    at,
    hitter: rec.hitter,
    // A drive that only just comes back as a short lob is hit like one.
    shot: rec.weak ?? rec.choice.shot,
    risk: rec.choice.risk,
    contact: rec.contact,
    path: pathOf(rec, r.ctx.physics),
    end: rec.end,
    speed: Math.hypot(rec.launch.vx, rec.launch.vy, rec.launch.vz),
    top: (rec.launch.wy * rec.launch.vx - rec.launch.wx * rec.launch.vy) / Math.hypot(rec.launch.vx, rec.launch.vy),
    before: rec.bodies,
    after: r.bodies.map(copyBody),
    thaw,
    turns: waits(r),
    trick: null,
  };
  // Between the legs and a dive are for real, and not only what it looks like.
  const real = realTrick(stroke.shot, stroke.contact);
  if (real) stroke.trick = real;
  else if (!film.strokes.some((s) => s.trick)) stroke.trick = showOff(film, r, stroke, daring);
  film.strokes.push(stroke);
  film.pending = null;
  if (r.over) finish(film, r, stroke);
  return stroke;
}

/** Who goes to wait at the net, and who covers the rest, once an opponent runs out of the court for the last ball: see `Rally.later`. */
export const waits = (r: Rally): Turn[] => r.later.flatMap((b, seat) => {
  const on = r.onward[seat]!;
  // Whoever goes up before that, because the others let the ball go by, doesn't do it any more: see `Rally.bodyOf`.
  return [...(b && !(on[0] && on[0].since <= b.since) ? [b] : []), ...on].map((then) => ({ seat, body: copyBody(then) }));
});

/** What a player would have done after `at` no longer counts. */
const forget = (s: Stroke, seat: number, at: number): Turn[] => (s.turns = s.turns.filter((q) => q.seat !== seat || q.body.since <= at));

/** Once in a point, somebody with flair may feel like it. A mistake with a trick is only funny on the other side. */
function showOff(film: Film, r: Rally, s: Stroke, daring: number): Trick | null {
  const won = r.over && r.winner === teamOf(s.hitter);
  if (r.over && !won && teamOf(s.hitter) === 0) return null;
  const was = film.strokes.at(-1)?.after[s.hitter];
  const { x, y, vx, vy } = s.contact;
  const back = was ? Math.abs(y) - Math.abs(was.y) : 0;
  const [dx, dy] = was ? [x - was.x, y - was.y] : [0, 0];
  const aside = Math.abs(dx * vy - dy * vx) / (Math.hypot(vx, vy) || 1);
  return trickFor(film.flair[s.hitter]!, { contact: s.contact, shot: s.shot, back, aside, away: Math.hypot(dx, dy), daring }, won);
}

/** The last stroke once more, because somebody on the other side ran somewhere else. The ball itself does not change. */
export function shootAgain(film: Film, r: Rally, ch: Choice): void {
  const s = film.strokes.at(-1)!;
  r.play(ch);
  s.before = r.history!.at(-1)!.bodies;
  s.after = r.bodies.map(copyBody);
  s.turns = waits(r);
  film.over = null;
  if (r.over) finish(film, r, s);
}

/** Tells the film who has to decide now, so that player can already run. `steered` is for whoever does not go there by themselves. */
export function expect(film: Film, r: Rally, contact: Contact, steered = false): void {
  // The rally uses its contacts again.
  const c = new Contact();
  c.copy(contact);
  film.pending = { hitter: r.hitter, contact: c, steered };
}

function thawAt(film: Film, who: number, freeze: number): Thaw {
  const { contact, thaw = null, steered } = film.pending!;
  const was = steered ? null : { contact, thaw };
  const last = film.strokes.at(-1)!;
  // Whoever steers can bring a ball into reach that should have stopped the clock a moment ago. That moment has been on screen already.
  const t = steered ? Math.max(freeze, last.turns.findLast((q) => q.seat === who)?.body.since ?? 0) : freeze;
  return { t, spot: place(film, who, last.at + t, { x: 0, y: 0, vx: 0, vy: 0 }), was };
}

/** Sends a player somewhere else, `at` seconds after the last hit: see `Rally.turn`. */
export function turn(film: Film | null, r: Rally, seat: number, at: number, x: number, y: number): void {
  r.turn(seat, at, x, y);
  if (film) forget(film.strokes.at(-1)!, seat, at).push({ seat, body: copyBody(r.bodies[seat]!) });
}

/** One of a pair calls out to the other: see `Rally.call`. */
export function call(film: Film | null, r: Rally, team: Team, at: number, what: Shout): void {
  const seats = r.call(team, at, what);
  const s = film?.strokes.at(-1);
  if (!s) return;
  for (const seat of seats) forget(s, seat, at).push({ seat, body: copyBody(r.bodies[seat]!) });
  // And where they go when the others let the ball go by after that.
  for (const seat of [2 * team, 2 * team + 1]) if (r.onward[seat]!.length) forget(s, seat, at).push(...waits(r).filter((q) => q.seat === seat && q.body.since > at));
}

/** Somebody steers a player: see `Rally.steer`. */
export function steer(film: Film | null, r: Rally, seat: number, at: number, x: number, y: number, pace = 1): void {
  const had = r.hitter;
  r.steer(seat, at, x, y, pace);
  if (!film) return;
  const s = film.strokes.at(-1)!;
  forget(s, seat, at).push({ seat, body: copyBody(r.bodies[seat]!) });
  if (r.hitter !== had) s.turns.push({ seat: r.hitter, body: copyBody(r.bodies[r.hitter]!) });
  if (r.over) {
    // Their partner still goes for it, from where they are by now.
    const mate = seat ^ 1;
    s.turns.push({ seat: mate, body: { ...place(film, mate, s.at + at, { x: 0, y: 0, vx: 0, vy: 0 }), delay: 0, tx: 0, ty: 0, since: at } });
    film.pending = null;
    film.over = { winner: r.winner as Team, reason: r.reason, at: s.at + s.path.dead, chaser: mate };
    chase(film, r, s, [mate]);
  }
}

/** Somebody who is steered takes the ball of their partner, who makes room from where they are by then: see `Rally.claim`. */
export function claim(film: Film | null, r: Rally, seat: number, at: number, from: Spot): void {
  const mate = r.hitter;
  r.claim(seat, at, from);
  film?.strokes.at(-1)!.turns.push({ seat: mate, body: copyBody(r.bodies[mate]!), ran: true });
}

/**
 * Sends a player somewhere in the film only: when the engine doesn't care any more, or goes by the way to the ball. How the point ended
 * stays the same, but gets a new object: whoever worked out from the old one where this player would walk next, has to do that again.
 * `calm` is for whoever is in no hurry.
 */
export function wander(film: Film, seat: number, now: number, x: number, y: number, calm = false): void {
  const s = film.strokes.at(-1)!;
  const at = now - s.at;
  const { vx, vy, ...on } = place(film, seat, now, { x: 0, y: 0, vx: 0, vy: 0 });
  const b: Body = { ...on, vx, vy, delay: 0, tx: x, ty: y, since: at, steered: !calm, keeps: calm };
  if (calm) jog(b, film.legs[seat]!, AFTER, JOG);
  forget(s, seat, at).push({ seat, body: b });
  if (!film.over) return;
  if (now < film.over.at) runOut(film, s, seat, b);
  film.over = { ...film.over };
  if (film.next) film.next = { ...film.next };
}

/** Metres from the glass or the fence at which somebody waits for a ball that comes off it. */
const OFF_WALL = 1.5;
/** Seconds that somebody has to be earlier to take a ball on the side of their partner. */
const THEIRS = 0.5;
/** Metres from the middle and at least from the net at which somebody watches a ball go out over the side: behind the fence, and out of reach of where it lands. */
const AT_FENCE = 4;
const PAST_GATE = 2.6;
/** Whoever had run in for it does run out after it, and is still this many metres short when it lands. */
const SHORT_OF = 1.7;
/** When both have run in for a smash that comes home, whoever is nearer goes for it, and the other one stops this many metres beside them. */
const BESIDE = 1.6;
/** Seconds after the ball is dead before that sinks in, and to run out. */
const SINKS_IN = 0.08;
const REST = 0.6;

/** The point is decided, but that takes a while to show: until then the other pair goes for the ball as for any other. */
function finish(film: Film, r: Rally, s: Stroke): void {
  const { dead } = s.path;
  // A ball in the net or in their own cage stops right there.
  const short = losesPoint(s.end) && s.end !== End.Out;
  const tape = short ? swerves(s.path.marks) : undefined;
  const other = (1 - teamOf(s.hitter)) as Team;
  film.over = { winner: r.winner as Team, reason: r.reason, at: s.at + (short && tape === undefined ? Math.min(dead, 0.9) : dead), chaser: -1 };
  // They were on their way for it until it fell back.
  if (tape !== undefined) for (const seat of [other * 2, other * 2 + 1]) runOut(film, s, seat, s.after[seat]!, tape + film.legs[seat]!.reaction);
  if (short) return;
  const seats = s.shot === 'serve' ? [r.receiver] : [other * 2, other * 2 + 1];
  // Whoever sees that it flies out doesn't run for it, or throw themselves at it.
  if (s.end === End.Out) knows(film, clearlyOut((u) => ballOn(s.path, u), s.path.marks.findLast((m) => m.t < dead - 0.01)?.t ?? 0, dead));
  chase(film, r, s, seats);
  for (const seat of seats) throws(film, s, seat);
  if (s.end !== End.Out) wonEarly(film, s, [other * 2, other * 2 + 1]);
}

/** Film time from which somebody knows that the point is over: whoever wins it may see that before the ball is dead. */
export const overFor = ({ over }: Film, seat: number): number => (over ? (over.winner === teamOf(seat) ? (over.early ?? over.at) : over.at) : Infinity);

/** Tells the film from when on after the last hit it is obvious how the point ends. */
function knows(film: Film, after: number | null): void {
  if (after !== null) film.over!.early = film.strokes.at(-1)!.at + after;
}

/** Whether somebody is on their way out of the court for the last ball when it is dead, also when they haven't got to the gate by then. Whoever had gone out on the other side of it (`VENTURE`) is not. */
function runsAfter(film: Film, s: Stroke, seat: number): boolean {
  const b = s.turns.findLast((q) => q.seat === seat && q.body.since < s.path.dead)?.body ?? s.after[seat]!;
  if (isOutside(b.tx) && s.path.out && b.tx * s.path.out.x < 0) return false;
  return b.out === true || isOutside(b.tx) || place(film, seat, s.at + s.path.dead, { x: 0, y: 0, vx: 0, vy: 0 }).out === true;
}

/**
 * A smash that nobody gets to, or any ball that leaves the court while nobody goes after it: from the moment that this is obvious, whoever hit it stops where they
 * are, and so does their partner. As long as somebody does run out for it, they wait until it is dead (Jesse: "only when no opponent is gonna make an attempt").
 */
function wonEarly(film: Film, s: Stroke, foes: readonly number[]): void {
  const { path } = s;
  const { out, dead } = path;
  const bounce = path.marks.find((m) => m.on === 'turf')?.t;
  if (bounce === undefined || (out && foes.some((seat) => runsAfter(film, s, seat)))) return;
  const at: Spot = { x: 0, y: 0, vx: 0, vy: 0 };
  // Whoever still jumps for it thinks that they have a chance.
  const tries = Math.max(0, ...foes.map((seat) => tryOf(film, film.strokes.length - 1, seat)).filter((q) => q && q.how !== 'tap').map((q) => q!.u + MISSED));
  if (out) knows(film, clearlyLeft(out.t, dead, tries));
  else if (SMASHES.has(s.shot)) knows(film, clearlyGone((u) => ballOn(path, u), bounce, dead, facing(film.over!.winner), foes.map((seat) => ({ at: (u) => place(film, seat, s.at + u, at), speed: film.legs[seat]!.topSpeed })), tries));
  if (film.over!.early === undefined) return;
  for (const seat of [film.over!.winner * 2, film.over!.winner * 2 + 1]) runOut(film, s, seat, s.turns.findLast((q) => q.seat === seat)?.body ?? s.after[seat]!);
}
/** Seconds after somebody just didn't get to a ball in which they see that. */
const MISSED = 0.06;

/** Seconds in which somebody who threw themselves at a ball stops, and metres that they still go on at the most. */
const STOPS = 0.5;
const SLIDES = 0.7;
/** Metres from the middle and from the net where they stop sliding: any further and the racket in front of them goes through the glass. */
const TIGHT = { x: 4.2, y: 9.2 } as const;
const slides = (from: number, by: number, most: number): number => (Math.abs(from) > HALF_WIDTH ? from + by : Math.max(Math.min(-most, from), Math.min(Math.max(most, from), from + by)));
/** Whoever throws themselves at a ball doesn't run on after it as if nothing had happened. */
function throws(film: Film, s: Stroke, seat: number): void {
  const tried = tryOf(film, film.strokes.length - 1, seat);
  if (tried?.how !== 'reach') return;
  // Whoever goes after a ball off the fence or the tape only sees then where that sends it, also when they are down for it already.
  const wire = swerves(s.path.marks, tried.u);
  const u = Math.max(tried.u, wire === undefined ? 0 : wire + film.legs[seat]!.reaction);
  const on = place(film, seat, s.at + u, { x: 0, y: 0, vx: 0, vy: 0 });
  const speed = Math.hypot(on.vx, on.vy);
  const slide = Math.min(1, SLIDES / Math.max(0.01, speed * STOPS * 0.4)) * STOPS * 0.4;
  forget(s, seat, u).push({ seat, rest: true, thrown: true, body: { ...on, delay: 0, tx: slides(on.x, on.vx * slide, TIGHT.x), ty: slides(on.y, on.vy * slide, TIGHT.y), since: u } });
}

/** At the back they see a smash go past up to this high, and this close to it they let it go past their racket: metres from the middle of the body. */
const STABS = { high: 2.1, near: 1.1 } as const;
/**
 * A smash that is on its way home or out at `gone`, past (x, y). Whoever was still at the back when it was hit, and can't even be there by then at a sprint, doesn't run for it (Jesse, 1 January: "it's clearly way too late. So they would be better off just blocking it").
 * The one who is nearest to it on its way to the glass goes for it there, as far as that gets them, and the other one goes on with what they did. Returns who still runs.
 */
function letsGo(film: Film, s: Stroke, seats: readonly number[], x: number, y: number, gone: number): readonly number[] {
  const bodyOf = (seat: number): Body => s.turns.findLast((q) => q.seat === seat)?.body ?? s.after[seat]!;
  const late = seats.filter((seat) => {
    const b = bodyOf(seat);
    if (b.steered || b.out || isOutside(b.tx) || Math.abs(b.y) < FLIES.deep || awaits(true, b)) return false;
    const legs = film.legs[seat]!;
    const on = setOff(b, legs, Math.max(b.since + b.delay, sprints(legs)), sooner);
    return on.since + timeToReach(on, legs, x, y) > gone;
  });
  if (!late.length) return seats;
  const wall = s.path.marks.find((m) => m.on !== 'turf')?.t ?? gone;
  let least = Infinity;
  let goes = { seat: -1, tx: 0, ty: 0 };
  for (const seat of late) {
    const b = bodyOf(seat);
    const legs = film.legs[seat]!;
    for (let t = b.since + b.delay; t < wall; t += 0.02) {
      const [, bx, by, z] = ballOn(s.path, t);
      if (z > STABS.high || by * y <= 0) continue;
      const short = timeToReach(b, legs, bx, by, legs.stretch) - t;
      if (short >= least) continue;
      least = short;
      const far = Math.max(1e-6, Math.hypot(bx - b.x, by - b.y));
      const k = Math.max(0, 1 - STABS.near / far);
      goes = { seat, tx: Math.max(-ROOM.x, Math.min(ROOM.x, b.x + (bx - b.x) * k)), ty: Math.max(-ROOM.y, Math.min(ROOM.y, b.y + (by - b.y) * k)) };
    }
  }
  for (const seat of late) {
    let b = bodyOf(seat);
    const legs = film.legs[seat]!;
    if (seat === goes.seat) s.turns.push({ seat, body: (b = Object.assign(setOff(b, legs, b.since + b.delay, { ...b }), { tx: goes.tx, ty: goes.ty })) });
    runOut(film, s, seat, b, seat === goes.seat ? wall + legs.reaction : undefined);
  }
  return seats.filter((seat) => !late.includes(seat));
}

/** Whoever of these gets there first runs for it in vain, and the other one covers. When the ball is dead they both run out. */
function chase(film: Film, r: Rally, s: Stroke, all: readonly number[]): void {
  let seats = all;
  const { dead } = s.path;
  const [, dx, dy] = ballOn(s.path, dead);
  const other = teamOf(seats[0]!);
  const back = -facing(other);
  // A ball that is on its way out may still drop in, and then it comes off the glass.
  const off = s.end === End.Out ? OFF_WALL : 0;
  let x = Math.sign(dx) * Math.min(4.4, Math.abs(dx), HALF_WIDTH - off);
  let y = back * Math.max(0.9, Math.min(9.3, Math.abs(dy), HALF_LENGTH - off));
  /** Who sets off later than they could: where they are by then. */
  const offs: (Body | undefined)[] = [];
  const bodyOf = (seat: number): Body => s.turns.findLast((q) => q.seat === seat)?.body ?? s.after[seat]!;
  const { out } = s.path;
  const bounce = s.path.marks.find((m) => m.on === 'turf');
  /** It flies back over the net, and nobody sets off before they see that. */
  const goesBack = s.end === End.CameBack && bounce !== undefined;
  const leaves = !goesBack && out !== null && Math.abs(out.y) < HALF_LENGTH;
  /** The fence or the tape threw it off: until they see that, whoever wanted it goes for where it should have come. */
  const thrown = waitedFor(s.path, goesBack);
  /** "Yours or mine?" By the time that one of them goes it is too late. */
  const doubt = r.reason === 'confusion' ? r.doubt : 0;
  /** Until it is back over the net, whoever sees it in time runs to where that happens. After that it is gone. */
  const gone = goesBack ? homeOver(s.path, back) : null;
  if (gone) [x, y] = [Math.max(-4.4, Math.min(4.4, gone.x)), back * 0.9];
  const kick = s.path.kick === true;
  /** Off which wall they see where a smash goes. */
  const wall = s.path.smashed && !leaves ? s.path.marks.filter((m) => (m.on === 'glass' || m.on === 'mesh') && m.t < dead)[1] ?? s.path.marks.find((m) => m.on === 'glass' && m.t < dead) : undefined;
  // It goes out over the side, and nobody gets there. They go along with it to the glass like whoever does get there, and then to where it leaves:
  // somebody who runs out for nothing ends up beside the ball, and seems to let it drop.
  if (leaves) [x, y] = [Math.sign(out.x) * AT_FENCE, back * Math.max(PAST_GATE, Math.min(9, Math.abs(out.y)))];
  if (s.path.smashed && (gone || leaves)) seats = letsGo(film, s, seats, x, y, gone ? gone.t : out!.t);
  if (!seats.length) return;
  /** They had already gone out for it on that side, before it was tapped (`VENTURE`). */
  const ventures = (b: Body): boolean => r.ctx.physics.ventures && leaves && isOutside(b.tx) && b.tx * out.x > 0;
  /** Whoever has gone along with it to that side (`FOLLOWS`) is the one who goes after it, and nobody has to come from the back for that. */
  const follower = leaves && r.ctx.physics.follows ? seats.find((seat) => awaits(kick, bodyOf(seat)) || ventures(bodyOf(seat))) : undefined;
  /** So many metres short of where it lands, for whoever comes from where it leaves. */
  const before = (metres: number): { tx: number; ty: number } => {
    const far = Math.max(1e-6, Math.hypot(dx - Math.sign(out!.x) * AT_FENCE, dy));
    const share = Math.max(0, 1 - metres / far);
    return { tx: outerX(Math.sign(out!.x) * AT_FENCE * (1 - share) + dx * share), ty: outerY(dy * share) };
  };
  if (follower !== undefined) ({ tx: x, ty: y } = before(SHORT_OF));
  for (const seat of seats) {
    const b = bodyOf(seat);
    const legs = film.legs[seat]!;
    const ready = b.since + b.delay + doubt;
    if (leaves) {
      const goes = ventures(b);
      const there = goes || awaits(kick, b);
      if (seat !== r.steerable || goes) {
        const from = there ? b : alongWith(b, wallOf(s).x, along);
        const latest = goes ? ready : Math.max(ready, s.path.eager && follower === undefined ? sprints(legs) : wallOf(s).t + DOUBTS.now + (seat === follower ? (s.path.eager ? EAGER : FOLLOWS).late : 0));
        const off = (offs[seat] = setOff(from, legs, latest, { ...b }));
        // Whoever gets to one has to wait for the glass first (`EAGER.late`), or too many smashes would come back. Nobody gets to this one, so they may run for it sooner, as long as it doesn't come past them on the way.
        if (seat === follower && (goes || s.path.eager)) search: for (const metres of [1, 1.5, 2, 3].map((k) => k * SHORT_OF)) {
          for (let at = Math.min(latest, Math.max(ready, goes ? 0 : sprints(legs))); at <= latest; at += 0.1) {
            keepsOn(Object.assign(setOff(from, legs, at, sooner), before(metres)), legs, quits(film, s, seat));
            if (meets(s.path, from, sooner, legs, quits(film, s, seat))) continue;
            Object.assign(off, sooner);
            [x, y] = [off.tx, off.ty];
            break search;
          }
        }
      }
      continue;
    }
    const comes = seat === r.steerable ? 0 : s.path.eager && !leaves ? sprints(legs) : wall && (goesBack || Math.abs(y) < Math.abs(b.y) - FLIES.ahead) ? wall.t + seesSmash(b, goesBack ? 0 : Math.abs(y), r.ctx.physics.prompt) : goesBack && legs.wonder >= 0 ? bounce!.t + legs.wonder : 0;
    const sees = Math.max(thrown === undefined ? 0 : thrown + legs.reaction, comes);
    if (!b.steered && (sees > 0 || doubt > 0)) offs[seat] = setOff(b, legs, Math.max(ready, sees), { ...b });
  }
  /** When nobody goes out for it they give it up when it leaves. */
  const lost = (seat: number): number | undefined => (leaves && follower === undefined ? Math.max(0, out.t - COMES) + film.legs[seat]!.reaction : undefined);
  const runs = seats.map((seat) => {
    const b = bodyOf(seat);
    const homeX = homeOf(r.ctx, seat, r.called[other].crossed);
    const across = homeX * x < 0;
    const off = offs[seat];
    return { seat, b, off, homeX, across, time: (off?.since ?? 0) + timeToReach(off ?? b, film.legs[seat]!, x, y) + (across ? THEIRS : 0) };
  });
  const bothIn = gone !== null && runs.length === 2 && runs.every((q) => awaits(kick, q.b));
  const first = runs.find((q) => q.seat === follower) ?? runs.reduce((p, q) => ((bothIn ? Math.abs(q.b.x - x) < Math.abs(p.b.x - x) : q.time < p.time) ? q : p));
  if (gone) {
    const { b: beside } = runs.find((q) => q !== first) ?? first;
    // They would both go along with it to the same place.
    if (beside !== first.b && !beside.steered && awaits(kick, beside) && Math.abs(beside.tx - x) < BESIDE) beside.tx = Math.max(-4.4, Math.min(4.4, x + (Math.sign(beside.x - x) || 1) * BESIDE));
    const late = (first.off?.since ?? 0) >= gone.t;
    film.over!.chaser = late ? -1 : first.seat;
    for (const { seat, b, off } of runs) {
      const goes = seat === first.seat && !late;
      const on = goes ? (off ?? b) : b;
      if (goes) Object.assign(on, { tx: x, ty: y, over: 0 });
      if (goes && s.path.eager && off && !awaits(kick, b)) tooLate(on, film.legs[seat]!, gone.t);
      if (on !== b) s.turns.push({ seat, body: on });
      // Nobody goes on to the back for a ball that is over the net again, either.
      const backwards = Math.abs(on.ty) > Math.abs(bodyAt(on, film.legs[seat]!, Math.max(on.since, gone.t), short).y);
      runOut(film, s, seat, on, goes || backwards ? gone.t + film.legs[seat]!.reaction : s.path.dead + SINKS_IN);
    }
    return;
  }
  film.over!.chaser = first.seat;
  const until = lost(first.seat);
  if (until !== undefined) film.over!.gone = s.at + until;
  for (const { seat, b: now, off } of runs) {
    const b = off && !leaves ? off : now;
    if (b !== now) s.turns.push({ seat, body: b });
    else if (seat === first.seat && off) {
      if (!awaits(kick, b) && !ventures(b)) alongWith(b, wallOf(s).x, b);
      if (until === undefined || off.since < until) {
        Object.assign(off, { tx: x, ty: y });
        s.turns.push({ seat, body: off });
      }
      const on = s.turns.at(-1)?.body === off ? off : b;
      if (until !== undefined) keepsOff(on, film.legs[seat]!, until);
      runOut(film, s, seat, on, until);
      continue;
    }
    b.over = 0;
    if (seat === first.seat) {
      [b.tx, b.ty] = [x, y];
      if (s.path.eager && b === off && !awaits(kick, now)) tooLate(b, film.legs[seat]!, dead);
    } else {
      coverSpot(r.ctx, seat, x, y, cover, r.called[other]);
      // Whoever comes across leaves half a court empty.
      [b.tx, b.ty] = [first.across ? first.homeX : cover.x, cover.y];
    }
    if (until !== undefined) keepsOff(b, film.legs[seat]!, lost(seat)!);
    runOut(film, s, seat, b, lost(seat));
  }
}
const cover = { x: 0, y: 0 };
/** Metres from the middle and from the net at which somebody comes to a stop who gives up a ball that left: with the racket in front of them there is still room before the glass. */
const ROOM = { x: 4, y: 9.1 } as const;
/** Whoever gives up at `gone` doesn't run on into the glass beside them: they never wanted to go that far. */
function keepsOff(b: Body, legs: Legs, gone: number): void {
  for (const [at, v, to] of [['x', 'vx', 'tx'], ['y', 'vy', 'ty']] as const) {
    b[to] = Math.max(-ROOM[at], Math.min(ROOM[at], b[to]));
    const on = bodyAt(b, legs, Math.max(b.since, gone), short);
    const ends = on[at] + (on[v] * REST) / 2.5;
    if (Math.abs(ends) > ROOM[at]) b[to] = Math.sign(ends) * ROOM[at] - (ends - on[at]);
  }
}
/**
 * Who hadn't set off yet when a smash was hit doesn't get to it at the net (`FLIES`), also when they start to run at once (`EAGER`). When that would be soon enough at full speed they don't run that hard,
 * so that nobody stands beside a ball that they leave: they are still `SHORT_OF` metres away when it is gone.
 */
function tooLate(b: Body, legs: Legs, gone: number): void {
  if (Math.hypot(b.tx - b.x, b.ty - b.y) < SHORT_OF) return;
  for (b.pace = 1; b.pace > LEAST; b.pace -= 0.05) if (Math.hypot(b.tx - bodyAt(b, legs, gone, short).x, b.ty - short.y) >= SHORT_OF) return;
}
const short: Spot = { x: 0, y: 0, vx: 0, vy: 0 };
const LEAST = 0.4;
const sooner = {} as Body;
/** Nobody gets to where they give a ball up before it is dead, and stands there while it drops: they run just as hard as it takes to be on their way still at `gone`. */
function keepsOn(b: Body, legs: Legs, gone: number): void {
  const there = (pace: number): boolean => {
    b.pace = pace;
    bodyAt(b, legs, gone + 0.05, short);
    return Math.hypot(short.x - b.tx, short.y - b.ty) < 0.05;
  };
  if (!there(1)) return;
  let [lo, hi] = [LEAST, 1];
  for (let i = 0; i < 10; i++) {
    const half = (lo + hi) / 2;
    if (there(half)) hi = half;
    else lo = half;
  }
  b.pace = lo;
}
/** Nobody runs past a ball that they don't play closer than `near` metres while it is lower than `low`. */
const CLEAR_OF = { near: 1.5, low: 1.8, ahead: 0.25 } as const;
/**
 * Whether somebody who stood at `from` when a ball was hit that leaves over the side, and who runs out after it as `b`, comes that close to it before it is dead. They don't play it, so that would look like somebody who lets it go.
 * It counts for where the film has them, and for the one even run that the picture makes of it (`dash.ts`): through the gate, unless they are outside already, to where they are when it is dead.
 */
function meets(p: Path, from: Body, b: Body, legs: Legs, gone: number): boolean {
  const end = bodyAt(b, legs, gone, { x: 0, y: 0, vx: 0, vy: 0 });
  const gate = from.out ? from : { x: Math.sign(b.tx) * HALF_WIDTH, y: Math.sign(from.y) * IN_GATE };
  const first = Math.hypot(gate.x - from.x, gate.y - from.y);
  const all = first + Math.hypot(end.x - gate.x, end.y - gate.y);
  for (let t = p.out!.t; t < p.dead; t += 0.04) {
    const [, x, y, z] = ballOn(p, t);
    if (z > CLEAR_OF.low) continue;
    const on = bodyAt(b, legs, t, short);
    if (Math.hypot(on.x - x, on.y - y) < CLEAR_OF.near) return true;
    for (const ahead of [0, CLEAR_OF.ahead]) {
      const far = Math.min(all, (all * t) / gone + ahead);
      const k = far < first ? far / first : (far - first) / Math.max(1e-6, all - first);
      const [a, c] = far < first ? [from, gate] : [gate, end];
      if (Math.hypot(a.x + (c.x - a.x) * k - x, a.y + (c.y - a.y) * k - y) < CLEAR_OF.near) return true;
    }
  }
  return false;
}
const IN_GATE = 0.5;

/** When a ball that leaves over the side got to its first wall, and where. */
const wallOf = (s: Stroke): { t: number; x: number } => s.path.marks.find((m) => (m.on === 'glass' || m.on === 'mesh') && m.t < s.path.out!.t) ?? s.path.out!;

/** When and where a ball that has bounced on the side of `back` is over the net again. */
function homeOver(p: Path, back: number): { t: number; x: number } | null {
  const from = p.marks.find((m) => m.on === 'turf')!.t;
  for (let i = 0; i < p.keys.length; i += 4) if (p.keys[i]! > from && p.keys[i + 2]! * back < 0) return { t: p.keys[i]!, x: p.keys[i + 1]! };
  return null;
}

/** Seconds after the last hit from which somebody stops for that. */
const quits = (film: Film, s: Stroke, seat: number): number => (film.over?.early !== undefined && film.over.winner === teamOf(seat) ? film.over.early - s.at : s.path.dead) + SINKS_IN;

/** Nobody goes on running after a dead ball, or one that is `gone`. */
function runOut(film: Film, s: Stroke, seat: number, b: Body, gone = quits(film, s, seat)): void {
  const at = Math.max(b.since, gone);
  const on = bodyAt(b, film.legs[seat]!, at, { x: 0, y: 0, vx: 0, vy: 0 });
  let tx = on.x + (on.vx * REST) / 2.5;
  // Nobody runs out through a fence.
  if (on.out) tx = outerX(tx);
  s.turns.push({ seat, rest: true, body: { ...on, delay: 0, tx, ty: on.y + (on.vy * REST) / 2.5, since: at } });
}

const surface = (kind: number): Surface => (kind === Ev.Bounce ? 'turf' : kind === Ev.Glass ? 'glass' : kind === Ev.Mesh ? 'mesh' : 'net');

function pathOf(rec: StrokeRecord, ph: Physics): Path {
  rng.reseed(rec.seed);
  const serve = rec.serveSide === 0 ? null : { side: rec.serveSide };
  simulate(flight, ph, teamOf(rec.hitter), rec.launch, rng, serve);
  return trace(flight);
}

/** Turns a flight into a path. */
export function trace(f: Flight): Path {
  const keys: number[] = [];
  const marks: Mark[] = [];
  let e = 0;
  // A ball that is in the net lies against it and not halfway through.
  let side = 0;
  const add = (t: number, x: number, y: number, z: number): void => {
    if (Math.abs(y) > AT_NET) side = Math.sign(y);
    keys.push(t, x, side * y < BALL_RADIUS && !isOutside(x) && z < netHeight(x) ? side * BALL_RADIUS : y, Math.max(BALL_RADIUS, z));
  };
  for (let i = 0; i < f.n; i++) {
    while (e < f.events && f.evT[e]! <= f.t[i]!) {
      const j = Math.max(0, i - 1);
      marks.push({
        t: f.evT[e]!, on: surface(f.evKind[e]!), x: f.evX[e]!, y: f.evY[e]!, z: Math.max(BALL_RADIUS, f.evZ[e]!),
        speed: Math.hypot(f.vx[j]!, f.vy[j]!, f.vz[j]!), ...(f.held && f.evT[e] === f.wireT ? { held: true as const } : {}),
        ...(f.rattles && f.evT[e] === f.wireT ? { strays: f.stray } : {}),
        ...(f.evT[e] === f.clipT ? { tape: { off: f.clip, hangs: hangsFor(f) } } : {}),
      });
      add(f.evT[e]!, f.evX[e]!, f.evY[e]!, f.evZ[e]!);
      e++;
    }
    add(f.t[i]!, f.x[i]!, f.y[i]!, f.z[i]!);
  }
  roll(f, side, keys, marks);
  let out: Path['out'] = null;
  if (f.leftT < Infinity) {
    const i = f.t.subarray(0, f.n).findIndex((t) => t >= f.leftT);
    out = { t: f.leftT, x: f.x[i]!, y: f.y[i]!, gate: byGate(f.z[i]!) };
    overTop(keys);
  }
  return { keys: Float32Array.from(keys), marks, dead: f.endT, out, ...(f.kick || f.driven ? { kick: true as const } : {}), ...(f.smashed ? { smashed: true as const } : {}), ...(f.eager ? { eager: true as const } : {}) };
}

/** Whether a ball that leaves the court at this height goes through the gate. Otherwise it goes over the fence, and there is a lot of wire between the two. */
const byGate = (z: number): boolean => z < (GATE_HEIGHT + sideFenceHeight(0)) / 2;

/** Seconds before and after the fence in which a ball is lifted over the top of it. */
const LIFTS = 0.15;
/**
 * A ball that leaves over the side is past the fence for the engine as soon as it touches the plane of it. One that comes down steeply is a few
 * centimetres lower by the time it gets to the middle of the wire, and would go through the top of it in the picture.
 */
function overTop(keys: number[]): void {
  for (let k = 4; k < keys.length; k += 4) {
    const [was, now] = [Math.abs(keys[k - 3]!) - HALF_WIDTH, Math.abs(keys[k + 1]!) - HALF_WIDTH];
    if (was >= 0 || now < 0) continue;
    const share = was / (was - now);
    const at = (i: number): number => keys[k - 4 + i]! + (keys[k + i]! - keys[k - 4 + i]!) * share;
    const [t, depth, z] = [at(0), Math.abs(at(2)), at(3)];
    const short = sideFenceHeight(depth) - z;
    if (!pastFence(depth, z)) for (let i = 0; i < keys.length; i += 4) keys[i + 3]! += short * Math.max(0, 1 - Math.abs(keys[i]! - t) / LIFTS);
    return;
  }
}

/** What a ball does after the bounce: how high it still comes, off their glass or their fence if it gets that far, or how it leaves them. */
export interface Rise {
  at: 'glass' | 'fence' | 'bounce' | 'over' | 'gate' | 'back' | 'net';
  z: number;
}
export function riseOf(f: Flight): Rise {
  let bounce = 0;
  let glass = 0;
  for (let i = 0; i < f.n; i++) {
    if (f.stage[i]! === 1) bounce = Math.max(bounce, f.z[i]!);
    else if (f.stage[i]! > 1) glass = Math.max(glass, f.z[i]!);
  }
  // Into the net from behind, also when it touches the floor just before it.
  if (f.netCounts && (Math.abs(f.x[0]!) > HALF_WIDTH || f.y[0]! * f.y[f.n - 1]! > 0) && !losesPoint(f.end) && f.end !== End.CameBack && f.evKind.subarray(0, Math.min(2, f.events)).includes(Ev.NetCord)) return { at: 'net', z: bounce };
  if (f.end === End.LeftCourt) return { at: f.leftT < Infinity && byGate(f.z[f.t.subarray(0, f.n).findIndex((t) => t >= f.leftT)]!) ? 'gate' : 'over', z: glass };
  if (f.end === End.CameBack) return { at: 'back', z: glass };
  // Whatever it gets to first.
  if (glass > 0) return { at: f.evKind.subarray(0, f.events).find((k) => k === Ev.Glass || k === Ev.Mesh) === Ev.Mesh ? 'fence' : 'glass', z: glass };
  return { at: 'bounce', z: bounce };
}

/** Closer to the net than this a ball is in it, and its place doesn't say any more from which side it came. */
const AT_NET = 1e-4;

/** Metres past the middle of the wire, or before it, at which a ball just doesn't touch it. */
const BESIDE_IT = BALL_RADIUS + 1e-4;

/**
 * A flat smash that comes home is a bit faster and lands a bit deeper than a kick, and one in eight rolled on into the smasher's own back glass, which Jesse said "should almost never happen". So the turf takes this many times as much of it as of a kick, and it lies
 * still as far from there.
 */
const HOLDS = 1.15;

/** What the ball does after it is dead. Only for the eye. `side`: on which side of the net it is, 1 or -1. */
function roll(f: Flight, side: number, keys: number[], marks: Mark[]): void {
  const n = f.n - 1;
  const at: [number, number, number] = [f.x[n]!, f.y[n]!, Math.max(BALL_RADIUS, f.z[n]!)];
  const v: [number, number, number] = [f.vx[n]!, f.vy[n]!, f.vz[n]!];
  const [x, y, z] = at;
  const hit = f.events > 0 && f.evT[f.events - 1] === f.endT ? f.evKind[f.events - 1]! : -1;
  const [wide, long] = [Math.abs(x) - HALF_WIDTH, Math.abs(y) - HALF_LENGTH];
  if (isOutside(x) && wide < POST && Math.abs(y) < POST && z < NET_POST + BALL_RADIUS && side !== 0) {
    // Into the post on the way around the net: that sends it back to where it came from.
    const far = (POST + 1e-4) / Math.max(1e-6, Math.hypot(v[0], v[1]));
    at[0] = Math.sign(x) * HALF_WIDTH - v[0] * far;
    at[1] = side * Math.abs(v[1] * far);
  } else if (Math.abs(wide) < 2 * BALL_RADIUS && hit !== Ev.Bounce) {
    // Over the side fence, or against it from the outside: it stays out there.
    const past = hit === -1 || x * v[0] < 0;
    at[0] = Math.sign(x) * (HALF_WIDTH + (past ? BESIDE_IT : -BESIDE_IT));
  } else if (Math.abs(long) < 2 * BALL_RADIUS && hit === -1) at[1] = Math.sign(y) * (HALF_LENGTH + BESIDE_IT);
  else if (Math.abs(y) < AT_NET && !isOutside(x) && z < netHeight(x)) at[1] = side * BALL_RADIUS;
  const s = f.stage[n]!;
  // A smash comes home with all its topspin turned into backspin, so the first time that it is down the turf nearly stops it.
  const then = after(at, v, f.endT, [BALL_RADIUS * f.wy[s]!, -BALL_RADIUS * f.wx[s]!], f.end === End.CameBack ? (f.driven ? HOLDS : 1) : 0);
  for (let i = 4; i < then.keys.length; i++) keys.push(then.keys[i]!);
  // What it touches as it dies is in there already.
  marks.push(...then.marks.filter((m) => m.t > f.endT + STEP));
}

const point: [number, number, number, number] = [0, 0, 0, 0];

/** The ball `t` seconds after the hit, as [t, x, y, z]. The same array is reused. */
export function ballOn(p: Path, t: number): readonly [number, number, number, number] {
  const { keys } = p.then && t >= p.then.t ? p.then : p;
  const n = keys.length / 4;
  let lo = 0;
  let hi = n - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (keys[mid * 4]! <= t) lo = mid;
    else hi = mid;
  }
  const a = lo * 4;
  const b = hi * 4;
  const span = keys[b]! - keys[a]!;
  const s = span > 1e-9 ? Math.max(0, Math.min(1, (t - keys[a]!) / span)) : 1;
  point[0] = t;
  for (let k = 1; k < 4; k++) point[k] = keys[a + k]! + (keys[b + k]! - keys[a + k]!) * s;
  return point;
}

/** Index of the last stroke hit at or before `t`, or -1. */
export function strokeAt(film: Film, t: number): number {
  let i = film.strokes.length - 1;
  while (i >= 0 && film.strokes[i]!.at > t) i--;
  return i;
}

/** Where the server holds the ball, and the one bounce before an underarm serve. */
function serving(x: number, y: number, z: number, before: number): readonly [number, number, number, number] {
  const hold = z + 0.18;
  const fall = Math.sqrt((2 * (hold - BALL_RADIUS)) / 9.81);
  const total = 0.66;
  point[1] = x;
  point[2] = y;
  if (before >= total) point[3] = hold;
  else {
    const s = total - before;
    if (s < fall) point[3] = hold - 0.5 * 9.81 * s * s;
    else {
      const u = s - fall;
      const rest = total - fall;
      const v = (z - BALL_RADIUS + 0.5 * 9.81 * rest * rest) / rest;
      point[3] = BALL_RADIUS + v * u - 0.5 * 9.81 * u * u;
    }
  }
  return point;
}

/** The ball at any moment of the film. */
export function ballAt(film: Film, t: number): readonly [number, number, number, number] {
  const i = strokeAt(film, t);
  const next = film.strokes[i + 1];
  if (next?.shot === 'serve' && next.at - t < 0.95) return serving(next.contact.x, next.contact.y, next.contact.z, next.at - t);
  if (i < 0) {
    const c = next?.contact ?? film.pending?.contact;
    return c ? serving(c.x, c.y, c.z, 9) : point;
  }
  const s = film.strokes[i]!;
  const c = !next && film.pending?.contact;
  if (c && c.kind === Kind.Serve && t - s.at > REGROUP - 1) return serving(c.x, c.y, c.z, 9);
  return ballOn(s.path, t - s.at);
}

const along: Body = { x: 0, y: 0, vx: 0, vy: 0, delay: 0, tx: 0, ty: 0, since: 0 };
const target: Body = { x: 0, y: 0, vx: 0, vy: 0, delay: 0, tx: 0, ty: 0, since: 0 };

/** Which share of their top speed somebody makes on the last steps to a ball that came off the wire another way. */
const REACTS = 0.6;
const inside = (v: number, half: number): number => Math.max(0.4 - half, Math.min(half - 0.4, v));

/** A run that starts as the body moves now and arrives where the ball will be played. */
function approach(b: Body, legs: Legs, c: Contact, stand: Body | null, thaw: Thaw | null, t: number, out: Spot): Spot {
  if (thaw && t < thaw.t) return thaw.was ? approach(b, legs, thaw.was.contact, null, thaw.was.thaw, t, out) : bodyAt(b, legs, t, out);
  let goal = stand;
  if (!goal) {
    Object.assign(target, b);
    standAt(target, legs, c);
    goal = target;
  }
  let from = thaw ? thaw.t : b.since;
  let start: Spot = thaw ? thaw.spot : b;
  if (!thaw && c.off > 0) {
    // Out of the court: first they go along with the ball to the glass, and when it comes up from there they turn and run.
    from = Math.max(from, c.off);
    if (Number.isNaN(c.alongX)) Object.assign(along, b);
    else alongWith(b, c.alongX, along);
    if (t <= from) return bodyAt(along, legs, t, out);
    start = bodyAt(along, legs, from, { x: 0, y: 0, vx: 0, vy: 0 });
  } else if (!thaw && b.delay > 0) {
    // Nobody runs before they have read the ball.
    // On a reflex they lunge while they read it.
    from = b.since + Math.min(b.delay, Math.max(0, c.t - b.since - 0.26));
    if (t <= from) return bodyAt(b, legs, t, out);
    start = bodyAt(b, legs, from, { x: 0, y: 0, vx: 0, vy: 0 });
  }
  if (!thaw && c.turnT > from && !goal.out) {
    // Off the wire it comes another way than they thought. Until they see that they go to where it should have come, and from there they make up for it.
    const off = Math.hypot(c.turnX, c.turnY);
    const rest = Math.min(1, (REACTS * legs.topSpeed * Math.max(0, c.t - c.turnT)) / Math.max(0.01, off));
    const thought: Spot = { x: inside(goal.x - rest * c.turnX, HALF_WIDTH), y: Math.sign(goal.y) * Math.min(HALF_LENGTH - 0.4, Math.max(0.5, Math.abs(goal.y - rest * c.turnY))), vx: 0, vy: 0 };
    const way = timeToReach({ ...start, delay: 0, tx: thought.x, ty: thought.y, since: 0 }, legs, thought.x, thought.y);
    const time = c.turnT - from;
    if (rest * off > 0.1 && way < time) {
      const calm = Math.min(time, way * 1.05 + 0.25 * Math.max(0, time - way));
      curve(start, thought, 0, Math.min(t - from, time), calm, out);
      if (t <= c.turnT) return out;
      return curve({ ...out }, goal, c.slack < 0.35 ? 1 : 0, t - c.turnT, Math.max(0.02, c.t - c.turnT), out);
    }
  }
  const need = timeToReach({ ...start, delay: 0, tx: goal.x, ty: goal.y, since: 0 }, legs, goal.x, goal.y);
  const left = Math.max(0.02, c.t - from);
  // With time to spare they stroll a little, but are always early.
  const run = Math.min(left, need * 1.05 + 0.25 * Math.max(0, left - need));
  // A late player is still moving at contact; an early one has stopped.
  return round(start, goal, run >= left - 0.05 ? 1 : 0, t - from, run, out);
}

/** The same as `curve`, but around the fence when one of the two places is outside the court. */
function round(start: Spot, goal: Spot, late: number, t: number, run: number, out: Spot): Spot {
  if ((start.out ?? false) === (goal.out ?? false)) return curve(start, goal, late, t, run, out);
  Object.assign(gate, { x: start.x, y: start.y, out: start.out ?? false });
  throughGate(gate, goal.x, goal.y);
  const [ax, ay] = [gate.x - start.x, gate.y - start.y];
  const [bx, by] = [goal.x - gate.x, goal.y - gate.y];
  const first = Math.max(0.01, Math.hypot(ax, ay));
  const last = Math.max(0.01, Math.hypot(bx, by));
  // Getting going takes longer than going on, and around a corner nobody runs at full speed.
  const half = (run * (first + 0.5)) / (first + last + 0.8);
  const speed = ((first + last) / run) * 0.55;
  gate.vx = speed * (ax / first + bx / last);
  gate.vy = speed * (ay / first + by / last);
  return t < half ? curve(start, gate, 1, t, half, out, start.out) : curve(gate, goal, late, t - half, run - half, out);
}
const gate: Spot = { x: 0, y: 0, vx: 0, vy: 0, out: false };

/** The smooth way from one place to another in `run` seconds, starting with the speed of the first and ending with a share of that of the second. */
function curve(start: Spot, goal: Spot, late: number, t: number, run: number, out: Spot, outside = goal.out): Spot {
  const s = t / run;
  out.out = outside ?? false;
  if (s >= 1) {
    out.x = goal.x;
    out.y = goal.y;
    out.vx = goal.vx;
    out.vy = goal.vy;
    return out;
  }
  const s2 = s * s;
  const s3 = s2 * s;
  const h00 = 2 * s3 - 3 * s2 + 1;
  const h10 = s3 - 2 * s2 + s;
  const h01 = -2 * s3 + 3 * s2;
  const h11 = s3 - s2;
  const d00 = (6 * s2 - 6 * s) / run;
  const d10 = 3 * s2 - 4 * s + 1;
  const d11 = 3 * s2 - 2 * s;
  const gx = goal.vx * late;
  const gy = goal.vy * late;
  out.x = h00 * start.x + h10 * run * start.vx + h01 * goal.x + h11 * run * gx;
  out.y = h00 * start.y + h10 * run * start.vy + h01 * goal.y + h11 * run * gy;
  out.vx = d00 * (start.x - goal.x) + d10 * start.vx + d11 * gx;
  out.vy = d00 * (start.y - goal.y) + d10 * start.vy + d11 * gy;
  return out;
}

const still = (b: { x: number; y: number; out?: boolean }, out: Spot): Spot => {
  out.out = b.out ?? false;
  out.x = b.x;
  out.y = b.y;
  out.vx = 0;
  out.vy = 0;
  return out;
};

/** Where a player is at any moment of the film, and how fast they move. */
export function place(film: Film, who: number, t: number, out: Spot): Spot {
  const i = strokeAt(film, t);
  if (i < 0) return still(film.start[who]!, out);
  const s = film.strokes[i]!;
  const next = film.strokes[i + 1];
  let b = s.after[who]!;
  let rest = false;
  const legs = film.legs[who]!;
  if (s.contact.rolls && s.hitter === who && t - s.at < ROLLS_ON) return curve(still(s.before[who]!, rolling), b, 0, t - s.at, ROLLS_ON, out);
  for (const q of s.turns) {
    if (q.seat !== who) continue;
    // Until they turn they go where they were going.
    if (t - s.at < q.body.since) return q.ran ? curve(b, q.body, 1, t - s.at - b.since, q.body.since - b.since, out) : bodyAt(b, legs, t - s.at, out);
    b = q.body;
    rest = q.rest ?? false;
  }
  if (rest) return curve(b, { x: b.tx, y: b.ty, vx: 0, vy: 0 }, 0, t - s.at - b.since, REST, out, b.out);
  if (next) {
    if (next.shot === 'serve') return still(b, out);
    if (next.hitter === who) return approach(b, legs, next.contact, next.before[who]!, next.thaw, t - s.at, out);
  } else if (film.pending) {
    if (film.pending.contact.kind === Kind.Serve) return still(b, out);
    if (film.pending.hitter === who && !film.pending.steered) return approach(b, legs, film.pending.contact, null, film.pending.thaw ?? null, t - s.at, out);
  }
  return bodyAt(b, legs, t - s.at, out);
}

/** Seconds after the hit in which whoever rolls on after a dive gets to where they stand up. They lie on the floor for longer than that. */
const ROLLS_ON = 0.9;
const rolling: Spot = { x: 0, y: 0, vx: 0, vy: 0 };

const ducksOf = new WeakMap<Stroke, { state: unknown[]; found: Duck | null }>();
const inWay: Spot = { x: 0, y: 0, vx: 0, vy: 0 };
/** What the partner of whoever hits stroke `i` does when they stand at the net right in its way: see `ducks.ts`. */
export function duckOf(film: Film, i: number): Duck | null {
  const s = film.strokes[i];
  if (!s || i === 0) return null;
  const seat = s.hitter ^ 1;
  const next = film.strokes[i + 1]?.at ?? Infinity;
  const b = s.after[seat]!;
  const state = [next, s.path, b.tx, b.ty, s.turns.length];
  const had = ducksOf.get(s);
  if (had?.state.every((v, k) => v === state[k])) return had.found;
  const found = duckFor(s.at, (u) => ballOn(s.path, u), (u) => place(film, seat, s.at + u, inWay), next);
  ducksOf.set(s, { state, found });
  return found;
}

const triesOf = new WeakMap<Stroke, { state: unknown[]; found: Try | null }[]>();
/** What this player does for the ball after stroke `i`, when that comes past them and they only just don't get it: see `tries.ts`. */
export function tryOf(film: Film, i: number, seat: number): Try | null {
  const s = film.strokes[i];
  if (!s || teamOf(s.hitter) === teamOf(seat)) return null;
  const next = film.strokes[i + 1];
  const over = next ? null : film.over;
  const p = next ? null : film.pending;
  if (next ? next.hitter === seat || next.shot === 'serve' : !over && (!p || p.hitter === seat || p.contact.kind === Kind.Serve)) return null;
  // Whoever goes down for a ball of their partner doesn't reach for it before that.
  if (next && teamOf(next.hitter) === teamOf(seat) && duckOf(film, i + 1)) return null;
  const b = s.after[seat]!;
  const q = s.turns.findLast((k) => k.seat === seat)?.body;
  const state = [next, over, p, p?.contact.t, s.turns.length, b.tx, b.ty, q, q?.tx, q?.ty, q?.since];
  let all = triesOf.get(s);
  if (!all) triesOf.set(s, (all = []));
  const had = all[seat];
  if (had?.state.every((v, k) => v === state[k])) return had.found;
  const found = findTry(film, i, seat, next ? next.at - s.at : p ? p.contact.t : s.path.dead);
  all[seat] = { state, found };
  return found;
}

const on: Spot = { x: 0, y: 0, vx: 0, vy: 0 };
/** Somebody who is this close to the net when a smash gets to the glass waits for it there, and then their partner lets it go. */
const WAITS = 4;
function findTry(film: Film, i: number, seat: number, until: number): Try | null {
  const s = film.strokes[i]!;
  const last = i === film.strokes.length - 1 && film.over !== null;
  // A ball in the net goes past nobody, and an ace only past whoever stood ready for it.
  if ((losesPoint(s.end) && s.end !== End.Out) || (s.shot === 'serve' && !(last && film.over!.chaser === seat))) return null;
  // Nobody throws themselves at a ball that everybody can see is going out.
  if (last && film.over!.early !== undefined && film.over!.winner === teamOf(seat)) return null;
  const { path } = s;
  const me = (u: number): Spot => place(film, seat, s.at + u, on);
  const ball = (u: number): readonly [number, number, number, number] => ballOn(path, u);
  const back = -facing(teamOf(seat));
  // They see a hard smash coming back off the glass, so nobody throws themselves at it before that.
  const wall = path.smashed || path.kick ? path.marks.find((m) => (m.on === 'glass' || m.on === 'mesh') && m.t <= path.dead)?.t : undefined;
  // Unless it doesn't stay there and nobody waits for it at the net: who is at the back then has to stop it before the glass, or nobody does (`letsGo`).
  const stabs = last && path.smashed === true && wall !== undefined && (s.end === End.CameBack || path.out !== null) && Math.abs(me(wall).y) >= FLIES.deep && Math.abs(place(film, seat ^ 1, s.at + wall, on).y) >= WAITS;
  const home = last && s.end === End.CameBack && !stabs ? homeOver(path, back) : null;
  if (home) {
    // One of the two: whoever is nearer to it.
    const off = (who: number): number => Math.abs(place(film, who, s.at + home.t, on).x - home.x) + (who === seat ? 0 : who * 1e-3);
    if (off(seat) > off(seat ^ 1)) return null;
  }
  // The fence or the tape threw it off, and nobody could know where to. But when it dies right at the fence, whoever went to where it bounced went the right way.
  const strays = swerves(path.marks);
  const fence = path.marks.find((m) => (m.strays ?? 0) > THROWN)?.t;
  const drops = last && fence !== undefined && diesAt(path, fence);
  // A ball that flies out is dead as soon as it touches something.
  const touches = s.end === End.Out ? path.marks[0]?.t : undefined;
  const thrown = s.turns.findLast((q) => q.seat === seat && q.thrown)?.body.since;
  const found = tryFor({
    ball, me, last, flies: s.end === End.Out, ...(stabs ? { stabs: wall } : {}), from: stabs ? 0 : (wall ?? 0), knows: drops ? 0 : (strays ?? 0), drops, until: Math.min(until, touches ?? Infinity, thrown ?? Infinity), bounce: path.marks.find((m) => m.on === 'turf')?.t ?? Infinity,
    home: home && home.t, green: film.green[seat] ?? 1, leap: film.legs[seat]!.leap, masters: film.masters[teamOf(seat)],
  });
  // Whoever is still on the floor after a dive or a fall has to let it go.
  return found && s.at + found.u < standsAgain(film, seat, s.at, true) ? null : found;
}

/** Seconds after the hit of a dive at which they stand again, and in which somebody can go for the next ball from there. After a fall they were on their feet more slowly, and jump for nothing so soon. */
const STANDS_AGAIN = 1.5;
const PUSHES_OFF = { dive: 0.34, fall: 0.7 } as const;
/** How whoever played this stroke goes down after it, if they do. */
export const downAfter = (film: Film, s: Stroke): Fall | null => fallOf(s, film.green[s.hitter] ?? 1, film.left[s.hitter] ?? false);
/** From when on player `who` stands on their feet again after the last time before film time `t` that they dived or fell, or can go for a ball again when `goes`. Long ago when they never did. */
export const standsAgain = (film: Film, who: number, t = Infinity, goes = false): number => {
  const s = film.strokes.findLast((q) => q.hitter === who && q.at < t && (q.contact.dive > 0 || downAfter(film, q) !== null));
  if (!s) return -Infinity;
  return s.at + (s.contact.dive > 0 ? STANDS_AGAIN + (goes ? PUSHES_OFF.dive : 0) : FALLEN + (goes ? PUSHES_OFF.fall : 0));
};

/** Metres from where it touches the fence within which a ball that dies there hasn't gone anywhere. */
const THERE = 1.5;
function diesAt(path: Path, touched: number): boolean {
  const [, x, y] = ballOn(path, touched);
  const [, x1, y1] = ballOn(path, path.dead);
  return Math.hypot(x1 - x, y1 - y) < THERE;
}

/** Where player `who` is going at film time `t`, when that is not to a ball. */
export function headed(film: Film, who: number, t: number): { x: number; y: number } | null {
  const i = strokeAt(film, t);
  const s = film.strokes[i];
  if (!s || (film.strokes[i + 1] ?? film.pending)?.hitter === who || (film.over && !film.strokes[i + 1] && film.over.chaser === who)) return null;
  const { tx, ty } = s.turns.findLast((q) => q.seat === who && q.body.since <= t - s.at)?.body ?? s.after[who]!;
  return { x: tx, y: ty };
}

/** Metres more than `FOOTWORK.way` from which a way is a run for everybody. */
const LONGER = 0.6;
/** From 0 to 1: how much what a player does at film time `t` is putting themselves right with a few small steps, and no run to somewhere else. Weak players hardly do that: see `FOOTWORK`. */
export function shuffles(film: Film, who: number, t: number): number {
  const nimble = film.legs[who]!.nimble ?? 0;
  const i = strokeAt(film, t);
  const s = film.strokes[i];
  if (!s || nimble <= 0) return 0;
  const b = s.turns.findLast((q) => q.seat === who && q.body.since <= t - s.at)?.body ?? s.after[who]!;
  const next = film.strokes[i + 1];
  const p = next ? null : film.pending;
  let far: number;
  if (next?.hitter === who && next.shot !== 'serve') far = Math.hypot(next.before[who]!.x - b.x, next.before[who]!.y - b.y);
  // Nobody knows yet where they are going to stand for it exactly.
  else if (p?.hitter === who && p.contact.kind !== Kind.Serve && !p.steered) far = Math.hypot(p.contact.x - b.x, p.contact.y - b.y) - 0.8;
  else far = Math.hypot(b.tx - b.x, b.ty - b.y);
  return b.out ? 0 : nimble * Math.max(0, Math.min(1, (FOOTWORK.way + LONGER - far) / LONGER));
}

/** When a point is over, how the last ball ended, in words the audience would use. */
export type Finish = 'net' | 'long' | 'wide' | 'doubleFault' | 'winner' | 'dropped' | 'theirNet' | 'porTres' | 'porCuatro' | 'overSide' | 'byGate' | 'cameBack' | 'confusion' | 'cage';

/** Only a ball that is hit down from above and leaves over the side is a por tres. */
const FROM_ABOVE: ReadonlySet<Shot> = new Set<Shot>(['smash', 'kick', 'vibora', 'rulo', 'bandeja', 'bajada']);
/** Everything that looks like a smash to whoever watches. */
const SMASHES: ReadonlySet<Shot> = new Set<Shot>([...FROM_ABOVE, 'tapout']);

/** From this many metres per second off its way everybody sees that the fence sent a ball somewhere else. */
const THROWN = 1.5;
/** When anybody can see where the fence or the tape sent a ball last, in seconds after the hit and up to `until`. Undefined for a ball that just goes on its way. */
function swerves(marks: readonly Mark[], until = Infinity): number | undefined {
  const m = marks.findLast((q) => q.t <= until && (q.tape !== undefined || (q.strays ?? 0) > THROWN));
  return m && m.t + (m.tape?.hangs ?? 0);
}
/**
 * When the last ball of a point is thrown off its way, for whoever runs after it, in seconds after the hit. But a smash that flies `home` often takes the fence right beside the net on its way, two seconds after it was hit, and nobody waits at the back for that:
 * they run to the net for it, wherever it is there.
 */
export const waitedFor = (p: Path, home: boolean): number | undefined => (p.out || (home && p.eager) ? undefined : swerves(p.marks, p.dead - 1e-6));
/** When this ball clipped the tape of the net, in seconds after the hit, or undefined. */
export const clipOf = (p: Path): number | undefined => p.marks.find((m) => m.tape && m.t < p.dead)?.t;
/** From how little time to set themselves on, see `Contact.shaken`, a ball off the tape is to blame for a miss. */
export const UNSET = 0.35;
/**
 * Whoever won this point because their ball clipped the tape of the net, or null: nobody got to it after that, or whoever did was not set for it any more and missed.
 * A ball that was played well after the tape is an ordinary one again.
 */
export function luckyOf(film: Film): number | null {
  const [before, last] = [film.strokes.at(-2), film.strokes.at(-1)];
  if (!film.over || !last) return null;
  if (teamOf(last.hitter) === film.over.winner) return clipOf(last.path) === undefined ? null : last.hitter;
  const thrown = last.contact.fooled > 0 || last.contact.shaken > UNSET;
  return before && thrown && teamOf(before.hitter) === film.over.winner && clipOf(before.path) !== undefined ? before.hitter : null;
}
/** Whether the wire of the fence threw this ball off, and didn't hold it. */
export const offFence = (s: Stroke): boolean => s.path.marks.some((m) => !m.held && (m.strays ?? 0) > THROWN && m.t < s.path.dead);

export function finishOf(film: Film): Finish {
  const { reason } = film.over!;
  const s = film.strokes.at(-1)!;
  const wall = s.path.marks.find((m) => m.on !== 'net' && !m.thing);
  switch (reason) {
    case 'net':
      return 'net';
    case 'out':
      return wall && Math.abs(wall.x) > HALF_WIDTH - 0.1 ? 'wide' : 'long';
    case 'ownMesh':
      return 'cage';
    case 'leftCourt': {
      if (s.path.out?.gate) return 'byGate';
      // As the engine has it, whatever it may bounce off out there.
      const [, x] = ballOn({ ...s.path, then: null }, s.path.dead);
      if (Math.abs(x) <= HALF_WIDTH - 0.15) return 'porCuatro';
      return FROM_ABOVE.has(s.shot) ? 'porTres' : 'overSide';
    }
    case 'winner':
      if (intoNet(s.contact, s.shot)) return 'theirNet';
      return s.path.marks.some((m) => m.held && m.t < s.path.dead) ? 'dropped' : reason;
    default:
      return reason;
  }
}
