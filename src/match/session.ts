/**
 * One match from the inside. The session walks from point to point, plays everybody else, and
 * stops whenever I have to decide. It knows nothing about the screen.
 */
import { partnerOf, teamOf, type Team } from '../sim/court.ts';
import { Kind, placeFor, type ContactKind } from '../sim/contact.ts';
import { bodyAt, isOutside, outerX, outerY } from '../sim/movement.ts';
import { Match, type MatchSetup, type MatchState, type PointPlan } from '../sim/match.ts';
import { decide } from '../sim/policy.ts';
import { Rally, newChoice, type Choice, type Reason } from '../sim/rally.ts';
import { addPoint, cloneScore, currentServer, type Score } from '../sim/score.ts';
import type { Shot } from '../sim/types.ts';
import { ballOn, claim, comingUp, expect, newFilm, place, shoot, shootAgain, steer, turn, waits, wander, type Film, type Stroke } from './film.ts';
import type { Exit, Take, Way } from './helm.ts';
import { WHENS, chancesOf, clampSpot, usualLine, whenOf, worthWaiting, type Chance, type When } from './options.ts';

/** Somebody steered me: when, in seconds after the hit, the place I went to from then on, and the share of my speed if I didn't run. */
type Steered = [at: number, x: number, y: number, pace?: number];

/** One entry per stroke of a key point, enough to play the point again. */
export interface Step {
  hitter: number;
  choice: Choice;
  /** Where I ran by myself from the moment this ball was hit, if that is not where the engine would send me. */
  lead?: [number, number];
  /** Where I was steered while this ball flew. */
  steer?: Steered[];
  /** I took this ball, which was my partner's: after how many of those, and where they were by then and how they moved. */
  claim?: [number, number, number, number, number];
  /** From before I could be steered: where I decided to go at the two moments that time stood still for that. */
  moves?: [number, number, number][];
  /** From before that: where I went while my partner played this ball. */
  wish?: [number, number];
}

/** A key point as it was played. */
export interface PointLog {
  /** Number of the point in the match. */
  number: number;
  before: MatchState;
  plan: PointPlan;
  steps: Step[];
  /** Null while the point is still being played. */
  winner: Team | null;
}

/** A point the engine played by itself. */
export interface QuickPoint {
  score: Score;
  server: number;
  winner: Team;
  reason: Reason;
  shots: number;
  /** Last stroke in play. */
  last: { hitter: number; shot: Shot };
  /** Win chance after the point. */
  chance: number;
  film: Film;
  lobs: [number, number];
}

export interface Tally {
  points: [number, number];
  winners: number[];
  errors: number[];
  metres: number[];
  longest: number;
}

/** Everything a match needs to survive the app being closed. Plain data only. */
export interface SessionSave {
  setup: MatchSetup;
  me: number;
  /** The match before the point that is being played, or before the next point. */
  state: MatchState;
  open: PointLog | null;
  keys: PointLog[];
  /** Win chance of team 0 after every point; the first entry is before the match. */
  curve: number[];
  /** For every point: what the score alone made of it, and who won. */
  swings: { p: number; leverage: number; winner: Team; key: boolean }[];
  tally: Tally;
  hintUsed: boolean;
}

export type Moment =
  /** I can hit the ball, or serve: time stands still until I choose what to play, or let it go by. */
  | { kind: 'shot' }
  /** The rally runs on. */
  | { kind: 'run' }
  | { kind: 'done' };

/** Seconds before I hit the ball that time stands still. */
export const LEAD = 0.36;
/** Seconds after their hit before which it never does: nobody can see a ball sooner. */
const SEE = 0.1;
/** Seconds before their hit that they decide what to play, when they have seen me run. After that I can fool them. */
const SURE = 0.35;
/** Seconds after the last ball that I get to serve, and before the first one. */
const SERVE = 1.15;
const FIRST_SERVE = 0.3;
/** Seconds of time that it makes no sense to go on for. */
const BLINK = 0.03;
/** Comfort from which a ball of my partner is one that I could just as well hit, and how near it has to come by, in metres. */
const TEMPTING = 0.4;
const NEAR = 1.7;
/** Metres. Closer than this is the same place. */
const SAME = 0.05;
/** Going my own way I hurry when a stroll is too slow to take my ball at least `NEARLY` as well as when I ran: first at `BRISK` of my speed. */
const BRISK = 0.75;
const NEARLY = 0.85;

const spot = { x: 0, y: 0, vx: 0, vy: 0 };

const round = (v: number, by: number): number => Math.round(v * by) / by;

/** NaN does not survive JSON; null does. */
export const packChoice = (c: Choice): Choice => ({ ...c, px: Number.isNaN(c.px) ? null! : c.px, py: Number.isNaN(c.py) ? null! : c.py });
export const unpackChoice = (c: Choice): Choice => ({ ...c, px: c.px ?? NaN, py: c.py ?? NaN });

/** `state` is for a match that does not start blank, such as one against people we have scouted. */
export function newSave(plain: MatchSetup, me: number, state?: MatchState): SessionSave {
  const setup: MatchSetup = { ...plain, me };
  const m = new Match(setup, state);
  return {
    setup, me, state: m.save(), open: null, keys: [], curve: [m.winChance], swings: [],
    tally: { points: [0, 0], winners: [0, 0, 0, 0], errors: [0, 0, 0, 0], metres: [0, 0, 0, 0], longest: 0 },
    hintUsed: false,
  };
}

export class Session {
  readonly save: SessionSave;
  match: Match;
  /** The key point on court, or null between points. */
  rally: Rally | null = null;
  film: Film | null = null;
  plan: PointPlan | null = null;

  // The film runs a little ahead of the clock: what the others are going to play is already in it. Until that ball is hit I can
  // still be somewhere else than they thought.
  /** Film time at which the ball that is in the air was hit. */
  private hit = 0;
  /** The next stroke of somebody else, and the rally as it is until then. `sure`: nothing I do changes their mind any more. */
  private ahead: { choice: Choice; sure: boolean; over: Film['over'] } | null = null;
  private readonly before: Rally;
  /** The same, if I took the ball of my partner. */
  private readonly other: Rally;
  /** What my partner was going to play, while time stands still because I can take their ball. */
  private theirs: { choice: Choice; stroke: Stroke } | null = null;
  /** I left this ball to them after all. */
  private left = false;
  /** I have chosen my shot, but not hit the ball yet. */
  private swinging = false;
  /** Time stands still for me. */
  private waiting = false;
  /** Film time at which it will, as far as we know now. */
  private stop = Infinity;
  /** The moments to take this ball that I let go by. */
  private readonly gone = new Set<When>();
  /** Where I went by myself during this ball. It only counts from the moment that somebody steers me. */
  private drift: Steered[] = [];
  /** Where I go by myself from film time `at` on, when an opponent has run out of the court for our ball: `guards` at the net, or behind my partner. */
  private post: { at: number; x: number; y: number; guards: boolean } | null = null;

  constructor(save: SessionSave) {
    this.save = save;
    this.match = new Match(save.setup, save.state);
    this.before = new Rally(this.match.rally.ctx);
    this.other = new Rally(this.match.rally.ctx);
    if (!save.open) return;
    const { plan, steps } = save.open;
    this.open(plan);
    // The ball that was in the air is hit once more, and I start again from there.
    const last = steps.at(-1);
    if (last) for (const k of ['steer', 'claim', 'lead', 'moves'] as const) delete last[k];
    if (!replay(this.film, this.rally!, this.me, steps)) {
      // The engine has changed since: this one point starts again.
      this.match = new Match(save.setup, save.state);
      save.open.steps = [];
      this.open(plan);
    }
    this.next();
  }

  /** Somebody new only stops for the easiest way to take a ball. */
  set simple(on: boolean) {
    if (on === this.easiest) return;
    this.easiest = on;
    if (this.moment().kind === 'run' && !this.ahead && !this.swinging && !this.rally!.contacts[Kind.Serve]!.ok) this.prepare();
  }
  private easiest = false;

  get me(): number {
    return this.save.me;
  }

  get mate(): number {
    return partnerOf(this.save.me);
  }

  get score(): Score {
    return this.match.score;
  }

  get over(): boolean {
    return this.match.over;
  }

  /** Plays on until the next key point or the end of the match. Returns the points in between. */
  skip(): QuickPoint[] {
    const out: QuickPoint[] = [];
    const m = this.match;
    while (!m.over) {
      const plan = m.plan();
      if (plan.key) break;
      const score = cloneScore(m.score);
      const r = m.rally;
      r.history = [];
      m.startPoint(plan);
      const film = newFilm(r, m.turned);
      const ch = newChoice();
      while (!r.over) shoot(film, r, decide(r, ch));
      const last = film.strokes.at(-1)!;
      out.push({
        score, server: currentServer(score), winner: r.winner as Team, reason: r.reason, shots: r.shots,
        last: { hitter: last.hitter, shot: last.shot }, chance: 0, film, lobs: [r.lobsFromBack[0]!, r.lobsFromBack[1]!],
      });
      this.book(plan, r);
      film.next = comingUp(m, film, m.score);
      out.at(-1)!.chance = m.winChance;
    }
    this.save.state = m.save();
    return out;
  }

  /** For the front page: the next few points, played by the engine, key points included. */
  watch(): Film[] {
    const films = this.skip().map((p) => p.film);
    if (films.length || this.over) return films;
    const m = this.match;
    const r = m.rally;
    r.history = [];
    m.startPoint();
    const film = newFilm(r, m.turned);
    while (!r.over) shoot(film, r, decide(r, newChoice()));
    m.finishPoint();
    film.next = comingUp(m, film, m.score);
    return [film];
  }

  /** Starts the key point that `skip` stopped at. */
  begin(): PointPlan {
    const plan = this.match.plan();
    this.save.open = { number: plan.number, before: this.match.save(), plan, steps: [], winner: null };
    this.open(plan);
    this.next();
    return plan;
  }

  private open(plan: PointPlan): void {
    const r = this.match.rally;
    r.history = [];
    r.steerable = this.me;
    this.plan = plan;
    this.match.startPoint(plan);
    this.rally = r;
    this.film = newFilm(r, this.match.turned);
  }

  /** The point is decided, so the film can tell what they do next. The score follows with `finish`. */
  settle(): void {
    const film = this.film!;
    film.next ??= comingUp(this.match, film, addPoint(cloneScore(this.score), film.over!.winner));
  }

  moment(): Moment {
    const r = this.rally;
    if (this.waiting) return { kind: 'shot' };
    return { kind: !r || (r.over && !this.ahead && !this.swinging) ? 'done' : 'run' };
  }

  // --- The clock -----------------------------------------------------------------------------------

  /** Film time at which something is going to happen that I may have a say in: call `tick` when it is there. */
  get due(): number {
    if (this.moment().kind !== 'run') return Infinity;
    const { ahead } = this;
    if (!ahead && !this.swinging) return this.stop;
    const { at } = this.film!.strokes.at(-1)!;
    return Math.min(this.stop, ahead && !ahead.sure && this.step?.steer ? Math.max(this.hit, at - SURE) : at);
  }

  /** Film time at which the ball that is in the air was hit. */
  get since(): number {
    return this.hit;
  }

  /** Who is going to play the ball that is in the air, or -1. */
  get taker(): number {
    const r = this.rally;
    if (!r) return -1;
    if (this.ahead) return this.film!.strokes.at(-1)!.hitter;
    return r.over || this.swinging ? -1 : r.hitter;
  }

  /** Who runs for a ball that is on its way out or that nobody gets, as long as that cannot be seen at film time `t`, or -1. */
  chaser(t: number): number {
    const { over } = this.film!;
    return over && this.moment().kind === 'done' && t < over.at ? over.chaser : -1;
  }

  /** The ways to take this ball that I let go by. */
  get passed(): ContactKind[] {
    return this.rally!.contacts.filter((c) => c.ok && this.gone.has(whenOf(c))).map((c) => c.kind);
  }

  /** Film time at which time stands still for me, as far as we know now, or null. */
  get pause(): number | null {
    return this.stop < Infinity && !this.swinging ? this.stop : null;
  }

  /** The clock has come to film time `t`. True when time has to stand still, because I can hit the ball. */
  tick(t: number): boolean {
    while (this.due <= t) {
      if (this.stop <= t && this.due === this.stop) this.arrive();
      else if (this.due < this.film!.strokes.at(-1)!.at) this.reconsider();
      else this.land();
    }
    return this.waiting;
  }

  /** Runs on to my next decision or the end of the point, without anybody steering me. */
  run(): Moment {
    while (this.moment().kind === 'run') this.tick(this.due);
    return this.moment();
  }

  /** The entry in the log of the ball that is in the air. */
  private get step(): Step | undefined {
    const { steps } = this.save.open!;
    return this.swinging ? undefined : steps.at(-1);
  }

  /** The last stroke of the film has been hit. */
  private land(): void {
    const { ahead } = this;
    if (ahead) {
      const { hitter } = this.film!.strokes.at(-1)!;
      this.save.open!.steps.push({ hitter, choice: packChoice(ahead.choice) });
      this.film!.over = ahead.over;
    }
    this.ahead = null;
    this.swinging = false;
    this.next();
  }

  /** A ball has just been hit, or the point is about to start: what does everybody do? */
  private next(): void {
    const r = this.rally!;
    const film = this.film!;
    this.hit = film.strokes.at(-1)?.at ?? 0;
    this.stop = Infinity;
    this.waiting = false;
    this.gone.clear();
    this.drift = [];
    this.theirs = null;
    this.left = false;
    this.post = null;
    if (r.over) return;
    const mine = r.hitter === this.me;
    if (r.contacts[Kind.Serve]!.ok) {
      if (mine) {
        expect(film, r, r.contacts[Kind.Serve]!);
        this.stop = film.strokes.length ? this.hit + SERVE : FIRST_SERVE;
      } else this.foresee(decide(r, newChoice()));
      return;
    }
    // Until somebody steers me I go where a sensible player goes: to the ball when it is mine, and after our own ball to
    // the line that goes with it.
    if (mine) this.head(this.toTake(this.chances()[0]!));
    else if (teamOf(r.hitter) !== teamOf(this.me)) {
      this.head(usualLine(r, this.me));
      const [then, his] = [r.later[this.me], r.later[this.mate]];
      if (then) this.post = { at: this.hit + then.since, x: then.tx, y: then.ty, guards: !his || Math.abs(then.ty) < Math.abs(his.ty) };
    }
    if (mine) this.prepare();
    else this.foresee(decide(r, newChoice()));
  }

  /** Gives me a place to run to from the moment of the hit. */
  private head([x, y]: readonly [number, number]): void {
    const b = this.rally!.bodies[this.me]!;
    if (Math.hypot(b.tx - x, b.ty - y) < SAME) return;
    const to: [number, number] = [round(x, 100), round(y, 100)];
    this.step!.lead = to;
    lead(this.film, this.rally!, this.me, to);
  }

  /** Puts the stroke that somebody else is going to play in the film. */
  private foresee(choice: Choice, sure = false, since: number | null = null): void {
    const r = this.rally!;
    this.before.copyFrom(r);
    shoot(this.film!, r, choice, since);
    this.ahead = { choice, sure, over: null };
    this.keepQuiet();
  }

  /** Whether they have won the point may still depend on me, so nobody hears about it before they hit the ball. */
  private keepQuiet(): void {
    const film = this.film!;
    this.ahead!.over = film.over;
    if (teamOf(film.strokes.at(-1)!.hitter) !== teamOf(this.me)) film.over = null;
  }

  /** Back to the moment before that stroke. */
  private undo(): Stroke {
    this.rally!.copyFrom(this.before);
    this.rally!.history!.pop();
    this.film!.over = null;
    return this.film!.strokes.pop()!;
  }

  /** They have seen where I went, and choose again. */
  private reconsider(): void {
    const film = this.film!;
    const r = this.rally!;
    const was = this.undo();
    // On their way to one moment there is no time left for an earlier one.
    for (const c of r.contacts) if (c.t < was.contact.t) c.ok = false;
    const choice = decide(r, newChoice());
    const same = choice.contact === was.contact.kind;
    // They turn from where they were for another way to take it.
    film.pending = { hitter: r.hitter, contact: was.contact, thaw: was.thaw };
    this.foresee(choice, true, same ? null : was.at - SURE);
    const s = film.strokes.at(-1)!;
    if (same) s.thaw = was.thaw;
    if (s.shot !== 'tweener') s.trick = same ? was.trick : null;
  }

  // --- Me ------------------------------------------------------------------------------------------

  /** Whether I can be steered now: not before a serve, not while time stands still, and not in the middle of my own stroke. */
  get free(): boolean {
    const r = this.rally;
    if (!r || this.waiting || this.swinging || !this.film!.strokes.length) return false;
    return !(this.ahead ? this.before : r).contacts[Kind.Serve]!.ok;
  }

  /** From film time `t` I go to (x, y), at a share `pace` of my speed. */
  steer(t: number, x: number, y: number, pace = 1): void {
    if (!this.free || t < this.hit) return;
    const film = this.film!;
    const [tx, ty] = clampSpot(teamOf(this.me), x, y, this.exit(t)?.side).map((v) => round(v, 100)) as [number, number];
    if (this.moment().kind === 'done') {
      // The point is decided, but my legs are still mine. Until the ball is dead: then I go to my partner and to the next point by myself.
      if (t < film.over!.at) wander(film, this.me, t, tx, ty, pace);
      return;
    }
    this.turnTo(t, tx, ty, pace);
    if (!this.ahead && this.rally!.hitter === this.me) this.prepare();
  }

  /** Seconds after the hit, as it is kept. Never rounded up: that could be after they have played the ball. */
  private clock(t: number): number {
    return Math.floor((t - this.hit) * 1000) / 1000;
  }

  private turnTo(t: number, x: number, y: number, pace = 1): void {
    const film = this.film!;
    const r = this.rally!;
    const step = this.step!;
    const { ahead } = this;
    const next = ahead && this.undo();
    if (!step.steer) {
      // From now on it counts where I went by myself.
      step.steer = this.drift;
      film.strokes.at(-1)!.turns = waits(r);
      for (const q of this.drift) steer(film, r, this.me, ...q);
    }
    const at = Math.max(this.clock(t), step.steer.at(-1)?.[0] ?? 0);
    step.steer.push(pace === 1 ? [at, x, y] : [at, x, y, pace]);
    steer(film, r, this.me, at, x, y, pace);
    if (next) {
      film.strokes.push(next);
      this.before.copyFrom(r);
      shootAgain(film, r, ahead.choice);
      this.keepQuiet();
      this.tempt(t);
    } else if (r.over) this.stop = Infinity;
    else if (r.hitter !== this.me) {
      // I ran away from it, so now it is my partner's.
      this.stop = Infinity;
      film.pending = null;
      this.foresee(decide(r, newChoice()), true);
    }
  }

  /** I ran to where my partner's ball comes by. So I can hit it, and time stands still for that as well. */
  private tempt(now: number): void {
    this.stop = Infinity;
    const r = this.before;
    if (this.easiest || this.left || r.hitter !== this.mate || r.isReturn) return;
    const at = now - this.hit;
    this.other.copyFrom(r).claim(this.me, at, bodyAt(r.bodies[this.mate]!, r.ctx.seats[this.mate]!.legs, at, spot));
    const [first] = worthWaiting(chancesOf(this.other));
    if (!first || first.best.comfort < TEMPTING || first.from > this.film!.strokes.at(-1)!.contact.t - BLINK) return;
    const then = Math.max(at, SEE, first.from - LEAD);
    const me = bodyAt(r.bodies[this.me]!, r.ctx.seats[this.me]!.legs, then, spot);
    if (Math.hypot(first.best.x - me.x, first.best.y - me.y) < NEAR) this.stop = this.hit + then;
  }

  /** Whether the ball I can hit was my partner's. */
  get claimed(): boolean {
    return this.waiting && this.theirs !== null;
  }

  /** I leave it to my partner after all. */
  leave(): void {
    if (!this.claimed) return;
    const film = this.film!;
    const { choice, stroke } = this.theirs!;
    delete this.step!.claim;
    film.strokes.at(-1)!.turns.pop();
    film.strokes.push(stroke);
    film.pending = null;
    this.rally!.copyFrom(this.before);
    shootAgain(film, this.rally!, choice);
    this.ahead = { choice, sure: true, over: null };
    this.keepQuiet();
    this.theirs = null;
    this.left = true;
    this.waiting = false;
    this.stop = Infinity;
  }

  /** The moments to take the ball that are left, and worth stopping for. */
  chances(r: Rally = this.rally!): Chance[] {
    const all = worthWaiting(chancesOf(r, this.gone));
    if (!this.easiest || all.length < 2) return all;
    return [all.reduce((a, b) => (b.best.comfort > a.best.comfort ? b : a))];
  }

  /** Where I have to be at film time `t` for the ball that is coming to me, or null when none is. */
  place(t: number): [number, number] | null {
    if (this.chaser(t) === this.me) {
      const { tx, ty } = this.film!.strokes.at(-1)!.after[this.me]!;
      return [tx, ty];
    }
    if (this.ahead || this.moment().kind !== 'run' || this.rally!.hitter !== this.me) return null;
    const [first] = this.chances();
    if (!first) return null;
    const [x, y] = this.toTake(first);
    const [dx, dy] = this.surprise(first, t);
    return [x - dx, y - dy];
  }

  /** Every place where I can take the ball that is coming to me, earliest first. The same for a ball that nobody gets, as long as nobody can see that. */
  takes(t: number): Take[] {
    const place = this.place(t);
    if (!place) return [];
    const [x, y] = place;
    if (this.chaser(t) === this.me) return [{ x, y, ballX: x, ballY: y, comfort: 1 }];
    return this.chances().map((c) => {
      const [px, py] = this.toTake(c);
      const [dx, dy] = this.surprise(c, t);
      return { x: px - dx, y: py - dy, ballX: c.best.x - dx, ballY: c.best.y - dy, comfort: c.best.comfort };
    });
  }

  /** How far this ball will come from where I expect it, as long as I haven't seen what the wire of the fence does to it. */
  private surprise({ best }: Chance, t: number): readonly [number, number] {
    return this.clock(t) < best.turnT ? [best.turnX, best.turnY] : [0, 0];
  }

  /** The ball that is in the air, whatever is in the film already. */
  private get flying(): Stroke | undefined {
    return this.film!.strokes.at(this.ahead || this.swinging ? -2 : -1);
  }

  /** The way out of the court for me at film time `t`: when their ball goes out over the side, or when I am out there still. */
  exit(t: number): Exit | null {
    const s = this.flying;
    const out = s && teamOf(s.hitter) !== teamOf(this.me) ? s.path.out : null;
    if (out) {
      const side = Math.sign(out.x) as 1 | -1;
      // Mine, and otherwise where it comes down to the hip.
      const mine = this.place(t);
      if (mine && isOutside(mine[0])) return { side, x: mine[0], y: mine[1] };
      const [, x, y] = ballOn(s!.path, Math.max(out.t, s!.path.dead - 0.2));
      return { side, x: outerX(x - 0.7 * side), y: outerY(y) };
    }
    const { x, y } = place(this.film!, this.me, t, spot);
    return isOutside(x) ? { side: Math.sign(x) as 1 | -1, x, y } : null;
  }

  /** Where I can wait at the net at film time `t`, because an opponent is out of the court for our ball and may hit it into that. */
  guards(t: number): { x: number; y: number } | null {
    return this.post?.guards && t >= this.post.at && this.moment().kind === 'run' ? this.post : null;
  }

  /** Film time since when I know where I go by myself. */
  knows(t: number): number {
    return this.post && t >= this.post.at ? this.post.at : this.hit;
  }

  /** Where I would go by myself while this ball is in the air. */
  private home(t: number): [number, number] {
    if (this.post && t >= this.post.at) return [this.post.x, this.post.y];
    const { tx, ty } = this.film!.strokes.at(this.ahead ? -2 : -1)!.after[this.me]!;
    return [tx, ty];
  }

  /**
   * Where I go by myself from film time `t`, and at which share of my speed: at `slow`, or as much faster as my own ball asks for. After my own
   * serve I run in like everybody else: whoever strolls there meets a hard return far from the net and at their feet. And to the net for a
   * ball from outside the court, or it is there before me.
   * Whoever strolls past a ball that is theirs loses it, because their partner has already made room.
   */
  way(t: number, slow: number): Way {
    const mine = this.place(t);
    const last = this.flying;
    if (!mine) return [...this.home(t), this.knows(t) > this.hit || (last?.shot === 'serve' && last.hitter === this.me) ? 1 : slow];
    if (this.chaser(t) === this.me) return [...mine, this.strolls(t, mine, slow) ? slow : 1];
    const at = this.clock(t);
    const best = this.meet(at, mine, 1);
    return [...mine, [slow, BRISK].find((pace) => best > 0 && this.meet(at, mine, pace) >= best * NEARLY) ?? 1];
  }

  /** Whether a ball that nobody gets can be chased at this pace: strolling to one that asks for a run gives away that it is out. */
  private strolls(t: number, [x, y]: readonly [number, number], pace: number): boolean {
    const film = this.film!;
    const from = { ...place(film, this.me, t, spot), delay: 0, tx: x, ty: y, since: 0, pace };
    const b = bodyAt(from, film.legs[this.me]!, film.over!.at - t, spot);
    return Math.hypot(b.x - x, b.y - y) < 0.5;
  }

  /** How well I can take my ball by the time that I get to it, if I go there from now on. */
  private meet(from: number, [x, y]: readonly [number, number], pace: number): number {
    const r = this.other.copyFrom(this.rally!);
    for (let at = from; ; ) {
      r.steer(this.me, at, x, y, pace);
      if (r.over || r.hitter !== this.me) return 0;
      const all = this.chances(r);
      if (!all.length) return 0;
      const stop = Math.max(SEE, all[0]!.from - LEAD);
      if (stop <= at + BLINK) return Math.max(...all.map((c) => c.best.comfort));
      at = stop;
    }
  }

  private toTake(c: Chance): [number, number] {
    const r = this.rally!;
    return placeFor(r.bodies[this.me]!, r.ctx.seats[this.me]!.legs, c.best);
  }

  /** The ball comes to me: when does time stand still? */
  private prepare(): void {
    const r = this.rally!;
    if (r.over || r.hitter !== this.me) return;
    const [first] = this.chances();
    if (first) expect(this.film!, r, first.best, true);
    // What I let go by can still be hit for a moment.
    const last = Math.max(...r.contacts.filter((c) => c.ok).map((c) => c.t));
    this.stop = this.hit + (first ? Math.max(SEE, first.from - LEAD) : last + BLINK);
  }

  /** The ball is here. When somebody steered me, it depends on where I am whether I can hit it. */
  private arrive(): void {
    const at = this.stop;
    if (this.step?.steer) {
      // Where I am going now, and not where I go once my partner has hit it.
      const { tx, ty, pace } = (this.ahead ? this.before : this.rally!).bodies[this.me]!;
      this.turnTo(at, tx, ty, pace);
      if (this.ahead && this.stop <= at + BLINK) this.take();
      if (this.ahead || this.rally!.over) return;
      this.prepare();
      if (this.stop > at + BLINK || !this.chances().length) return;
      this.stop = at;
    }
    this.waiting = true;
  }

  /** The ball of my partner is mine now, unless I leave it to them after all. */
  private take(): void {
    const film = this.film!;
    const { choice } = this.ahead!;
    const { x, y, vx, vy } = place(film, this.mate, this.stop, spot);
    this.theirs = { choice, stroke: this.undo() };
    this.ahead = null;
    const [x0, y0, vx0, vy0] = [x, y, vx, vy].map((v) => round(v, 1000)) as [number, number, number, number];
    this.step!.claim = [this.step!.steer!.length, x0, y0, vx0, vy0];
    takeOver(film, this.rally!, this.me, this.step!);
  }

  /** I let the ball go by, and wait for a later chance: the next one, or `until` that one. */
  letGo(until?: When): void {
    const all = this.chances();
    if (!this.waiting || all.length < 2) return;
    const to = Math.max(1, all.findIndex((c) => c.when === until));
    // Also a moment that was not worth stopping for: it has gone by just the same.
    for (const when of WHENS.slice(0, WHENS.indexOf(all[to]!.when))) this.gone.add(when);
    const now = this.stop;
    this.waiting = false;
    this.theirs = null;
    const [x, y] = this.toTake(all[to]!).map((v) => round(v, 100)) as [number, number];
    if (this.step?.steer) this.turnTo(now, x, y);
    else {
      this.drift.push([this.clock(now), x, y]);
      wander(this.film!, this.me, now, x, y);
    }
    if (!this.ahead) this.prepare();
  }

  /** My shot. */
  play(choice: Choice): void {
    const now = this.stop;
    this.save.open!.steps.push({ hitter: this.me, choice: packChoice(choice) });
    this.waiting = false;
    this.swinging = true;
    this.stop = Infinity;
    shoot(this.film!, this.rally!, { ...choice }, choice.contact === Kind.Serve ? null : now);
  }

  /** Lets the engine play this point to its end, my seat included. For a puzzle, which is about one ball. */
  rest(): void {
    const r = this.rally!;
    const { steps } = this.save.open!;
    this.swinging = false;
    while (!r.over) {
      const choice = decide(r, newChoice());
      steps.push({ hitter: r.hitter, choice: packChoice(choice) });
      shoot(this.film!, r, choice);
    }
  }

  /** Books the key point that just ended. */
  finish(): void {
    const r = this.rally!;
    const open = this.save.open!;
    open.winner = r.winner as Team;
    this.save.keys.push(open);
    this.save.open = null;
    this.book(this.plan!, r);
    this.save.state = this.match.save();
    this.rally = null;
  }

  private book(plan: PointPlan, r: Rally): void {
    const m = this.match;
    const { tally, swings, curve } = this.save;
    const w = r.winner as Team;
    const last = r.history!.at(-1)!;
    tally.points[w]++;
    tally.longest = Math.max(tally.longest, r.shots);
    if (teamOf(last.hitter) === w) tally.winners[last.hitter]!++;
    else tally.errors[last.hitter]!++;
    for (let i = 0; i < 4; i++) tally.metres[i]! += r.run[i]!;
    swings.push({ p: m.model.a, leverage: plan.leverage, winner: w, key: plan.key });
    m.finishPoint();
    curve.push(m.winChance);
  }
}

/** Can this step still be played? Saves outlive changes to the engine. */
const fits = (r: Rally, s: Step): boolean => !r.over && r.hitter === s.hitter && r.contacts[s.choice.contact]!.ok;

/** Where I go by myself after the last hit. */
function lead(film: Film | null, r: Rally, me: number, [x, y]: readonly [number, number]): void {
  r.lead(me, x, y);
  const s = film?.strokes.at(-1);
  if (!s) return;
  Object.assign(s.after[me]!, { tx: x, ty: y });
  s.turns = waits(r);
}

/** I take the ball of my partner, right after I was steered to it. */
function takeOver(film: Film | null, r: Rally, me: number, s: Step): void {
  const [n, x, y, vx, vy] = s.claim!;
  claim(film, r, me, s.steer![n - 1]![0], { x, y, vx, vy });
}

/** Plays steps again. False when one of them can no longer be played. */
function replay(film: Film | null, r: Rally, me: number, steps: readonly Step[]): boolean {
  r.steerable = me;
  return steps.every((s) => {
    if (!fits(r, s)) return false;
    if (s.wish) {
      r.wish[2 * me] = s.wish[0];
      r.wish[2 * me + 1] = s.wish[1];
    }
    const choice = unpackChoice(s.choice);
    if (film) shoot(film, r, choice);
    else r.play(choice);
    for (const m of s.moves ?? []) turn(film, r, me, ...m);
    if (s.lead) lead(film, r, me, s.lead);
    s.steer?.forEach((q, i) => {
      steer(film, r, me, ...q);
      if (s.claim?.[0] === i + 1) takeOver(film, r, me, s);
    });
    return true;
  });
}

/** The rally of a key point as it stood before step `index`, in a match of its own. */
export function rewind(setup: MatchSetup, me: number, log: PointLog, index: number, film = false): { rally: Rally; film: Film | null } {
  const m = new Match(setup, log.before);
  if (film) m.rally.history = [];
  const r = m.startPoint(log.plan);
  const reel = film ? newFilm(r, m.turned) : null;
  if (!replay(reel, r, me, log.steps.slice(0, index))) throw new Error('This point was played with an older engine');
  return { rally: r, film: reel };
}
