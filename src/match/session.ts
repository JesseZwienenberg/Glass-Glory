/**
 * One match from the inside. The session walks from point to point, plays everybody else, and
 * stops whenever I have to decide. It knows nothing about the screen.
 */
import { partnerOf, teamOf, type Team } from '../sim/court.ts';
import { Kind, awaits, placeFor, type ContactKind } from '../sim/contact.ts';
import { AS_USUAL, BACK, NET, type Called, type Shout } from '../sim/formation.ts';
import { Match, type MatchSetup, type MatchState, type PointPlan } from '../sim/match.ts';
import { decide } from '../sim/policy.ts';
import { Rally, newChoice, type Choice, type Reason } from '../sim/rally.ts';
import { isOutside } from '../sim/movement.ts';
import { addPoint, cloneScore, currentServer, type Score } from '../sim/score.ts';
import { SHOT_SPECS, isLob } from '../sim/shots.ts';
import type { Shot } from '../sim/types.ts';
import { call, claim, clipOf, comingUp, expect, headed, newFilm, overFor, shoot, shootAgain, steer, turn, waits, wander, type Film, type Stroke } from './film.ts';
import { realTrick } from './tricks.ts';
import { WHENS, chancesOf, easiestOf, usualLine, whenOf, worthWaiting, type Chance, type When } from './options.ts';

/** Somebody steered me: when, in seconds after the hit, the place I went to from then on, and the share of my speed if I didn't run. */
type Steered = [at: number, x: number, y: number, pace?: number];

/** One entry per stroke of a key point, enough to play the point again. */
export interface Step {
  hitter: number;
  choice: Choice;
  /** Where I ran by myself from the moment this ball was hit, if that is not where the engine would send me. */
  lead?: [number, number];
  /** What I called to my partner while this ball flew, and when, in seconds after the hit. */
  calls?: [at: number, what: Shout][];
  /** From before I called, when I was steered: where I went while this ball flew. */
  steer?: Steered[];
  /** From then too: I took this ball, which was my partner's. After how many of those, and where they were by then and how they moved. */
  claim?: [number, number, number, number, number];
  /** From before that: where I decided to go at the two moments that time stood still for that. */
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
  /** What I called that counts from the next hit on, so that it is still there when the game is closed before that. */
  waits?: Shout[];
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
/** Metres over the middle from which a ball is on my side. */
const MY_SIDE = 0.5;
/** Metres. Closer than this is the same place. */
const SAME = 0.05;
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
  /** I have chosen my shot, but not hit the ball yet. */
  private swinging = false;
  /** Time stands still for me. */
  private waiting = false;
  /** Film time at which it will, as far as we know now. */
  private stop = Infinity;
  /** The moments to take this ball that I let go by. */
  private readonly gone = new Set<When>();
  /** What I called when there was no ball in the air that it could be about: it counts from the next hit on. */
  private calls: Shout[] = [];
  /** Film time from which my last call counts, or null while it waits for that. */
  private heard: number | null = null;
  /** And what it was. */
  private last: Shout | null = null;
  /** They had not begun with it yet when the ball that is in the air was hit. */
  private held = false;
  /** Where I go by myself from film time `at` on, when an opponent has run out of the court for our ball, or is about to smash it: `guards` at the net, or behind my partner. Or `out` of the court, when they are about to tap our smash out (`VENTURE`). */
  private post: { at: number; until: number; x: number; y: number; guards: boolean; out: boolean } | null = null;

  constructor(save: SessionSave) {
    this.save = save;
    this.match = new Match(save.setup, save.state);
    this.before = new Rally(this.match.rally.ctx);
    if (!save.open) return;
    const { plan, steps } = save.open;
    this.open(plan);
    // The ball that was in the air is hit once more, and I start again from there. What I called while it flew counts from that hit.
    const last = steps.at(-1);
    this.calls = [...last?.calls?.map(([, what]) => what) ?? [], ...save.open.waits ?? []];
    if (last) for (const k of ['calls', 'steer', 'claim', 'lead', 'moves'] as const) delete last[k];
    if (!replay(this.film, this.rally!, this.me, steps)) {
      // The engine has changed since: this one point starts again.
      this.match = new Match(save.setup, save.state);
      save.open.steps = [];
      this.open(plan);
    }
    if (this.calls.length) save.open.waits = [...this.calls];
    else delete save.open.waits;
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
      // Here I am one of the computer's own, also right after a point that I played myself.
      r.steerable = -1;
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
    this.calls = [];
    this.heard = null;
    this.held = false;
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
    return Math.min(this.stop, ahead && !ahead.sure && this.step?.calls ? Math.max(this.hit, at - SURE) : at);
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

  /** Whether my partner comes over to my side for the lob that is in the air. */
  get comesOver(): boolean {
    if (!this.ahead || this.taker !== this.mate) return false;
    const [lob, theirs] = this.film!.strokes.slice(-2);
    return !!theirs && isLob(SHOT_SPECS[lob!.shot]) && -this.before.belongs * theirs.contact.x >= MY_SIDE;
  }

  /** Who runs for a ball that is on its way out or that nobody gets, as long as they cannot see that at film time `t`, or -1. */
  chaser(t: number): number {
    const { over } = this.film!;
    return over && over.chaser >= 0 && this.moment().kind === 'done' && t < (over.gone ?? overFor(this.film!, over.chaser)) ? over.chaser : -1;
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
      if (this.stop <= t && this.due === this.stop) this.waiting = true;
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
    this.post = null;
    // Now they go, so now it is news.
    if (this.held && !this.waitsWith(r)) this.heard = this.hit;
    this.held = false;
    if (r.over) {
      this.shoutOn();
      return;
    }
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
    const clip = this.clip;
    if (mine) {
      // Nobody knows that it is going to clip the tape: until then I go to where it should have come, like anybody else.
      const first = this.chances()[0]!;
      if (clip === undefined || first.best.turnT === 0) this.head(this.toTake(first));
    }
    else if (teamOf(r.hitter) !== teamOf(this.me)) {
      this.head(usualLine(r, this.me));
      const [then, his] = [r.later[this.me], r.later[this.mate]];
      // Or their smash is coming, and I am the one who runs to the net before it is hit.
      if (then) this.post = { at: this.hit + then.since, until: this.hit + (r.onward[this.me]![0]?.since ?? Infinity), x: then.tx, y: then.ty, guards: awaits(true, then) || isOutside(then.tx) || (r.guarded && (!his || Math.abs(then.ty) < Math.abs(his.ty))), out: isOutside(then.tx) };
    }
    this.shoutOn();
    this.held = this.waitsWith(r);
    if (mine) {
      this.prepare();
      if (clip !== undefined) this.turnBack();
    } else this.foresee(decide(r, newChoice()));
  }

  /** Gives me a place to run to from the moment of the hit. */
  private head([x, y]: readonly [number, number]): void {
    const b = this.rally!.bodies[this.me]!;
    if (Math.hypot(b.tx - x, b.ty - y) < SAME) return;
    const to: [number, number] = [round(x, 100), round(y, 100)];
    this.step!.lead = to;
    lead(this.film, this.rally!, this.me, to);
  }

  /** When the ball that is in the air clips the tape of the net, in seconds after the hit. */
  private get clip(): number | undefined {
    const s = this.film!.strokes.at(-1);
    return s && clipOf(s.path);
  }

  /** I have seen what the tape did to this ball, and go to where it comes now, unless time stands still before that. */
  private turnBack(): void {
    const [first] = this.chances();
    const at = first ? Math.ceil(first.best.turnT * 1000) / 1000 : 0;
    if (!at || this.hit + at >= this.stop) return;
    const [x, y] = this.toTake(first!).map((v) => round(v, 100)) as [number, number];
    this.step!.moves = [[at, x, y]];
    turn(this.film, this.rally!, this.me, at, x, y);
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
    const past = r.contacts.filter((c) => c.ok && c.t < was.contact.t);
    for (const c of past) c.ok = false;
    const choice = decide(r, newChoice());
    // The log doesn't tell that they looked up, so whatever we call after this may not depend on it.
    for (const c of past) c.ok = true;
    const same = choice.contact === was.contact.kind;
    // They turn from where they were for another way to take it.
    film.pending = { hitter: r.hitter, contact: was.contact, thaw: was.thaw };
    this.foresee(choice, true, same ? null : was.at - SURE);
    const s = film.strokes.at(-1)!;
    if (same) s.thaw = was.thaw;
    if (!realTrick(s.shot, s.contact)) s.trick = same ? was.trick : null;
  }

  // --- Me ------------------------------------------------------------------------------------------

  /**
   * I call out to my partner at film time `t`: we both go up, we both stay back, or we change sides. False when it makes no sense: time stands
   * still, or the ball is dead, or we can see already that the point is ours.
   */
  call(t: number, what: Shout): boolean {
    const r = this.rally;
    if (!r || this.waiting || (this.moment().kind === 'done' && t >= overFor(this.film!, this.me))) return false;
    // They know, and whoever is impatient doesn't want to take it back.
    if (what === 'swap' && this.agreed.waits) return true;
    // While I swing or somebody is about to serve, it is about the ball after that.
    if (this.swinging || !this.film!.strokes.length || (this.ahead ? this.before : r).contacts[Kind.Serve]!.ok) {
      this.calls.push(what);
      this.save.open!.waits = [...this.calls];
      this.heard = null;
    } else this.shout(t, what);
    return true;
  }

  /** What I called before this ball was hit. */
  private shoutOn(): void {
    delete this.save.open?.waits;
    for (const what of this.calls.splice(0)) this.shout(this.hit, what);
  }

  private shout(t: number, what: Shout): void {
    const film = this.film!;
    const r = this.rally!;
    const { ahead } = this;
    const team = teamOf(this.me);
    this.heard = Math.max(t, this.hit);
    this.last = what;
    if (r.over && !ahead) {
      r.call(team, 0, what);
      // The point is decided, but nobody can see that yet. Whoever runs for a ball that they won't get goes on with that.
      if (teamOf(film.strokes.at(-1)!.hitter) === team) for (const seat of [this.me, this.mate]) wander(film, seat, t, ...usualLine(r, seat), true);
      return;
    }
    const step = this.step!;
    const next = ahead && this.undo();
    const at = Math.max(this.clock(t), step.calls?.at(-1)?.[0] ?? 0);
    (step.calls ??= []).push([at, what]);
    call(film, r, team, at, what);
    this.held = this.waitsWith(r);
    if (!r.later[this.me]) this.post = null;
    if (!next) return;
    film.strokes.push(next);
    this.before.copyFrom(r);
    shootAgain(film, r, ahead.choice);
    // Too late for them to look up once more.
    ahead.sure ||= t > next.at - SURE;
    this.keepQuiet();
  }

  /** What we have agreed on in this point. */
  get agreed(): Readonly<Omit<Called, 'covers'>> {
    const { line, crossed, waits, covers } = this.now?.called[teamOf(this.me)] ?? AS_USUAL;
    const last = this.calls.findLast((what) => what !== 'swap');
    // That we cover for each other for a moment is not something that we agreed on. But a swap that waits is about the sides that we have at that moment, see `Rally.change`.
    return { line: last ? (last === 'up' ? NET : BACK) : line, crossed: crossed !== (covers >= 0 && !waits), waits: waits !== (this.calls.filter((what) => what === 'swap').length % 2 === 1) };
  }

  /** The rally as it is while this ball flies: what the others are going to do with it is only known in the film. */
  private get now(): Rally | null {
    return this.ahead ? this.before : this.rally;
  }

  /**
   * Since when my last call counts, and where the two of us are going at film time `t`: null for whoever is busy with the ball. Null when there is
   * none, or as long as we wait with it: for a smash, or for the time to change sides.
   */
  going(t: number): { since: number; me: { x: number; y: number } | null; mate: { x: number; y: number } | null } | null {
    if (this.heard === null || t < this.heard) return null;
    if (!this.now || this.waitsWith(this.now)) return null;
    return { since: this.heard, me: headed(this.film!, this.me, t), mate: headed(this.film!, this.mate, t) };
  }

  /** Whether we wait with what I called last: for a smash that is coming, or for the time to change sides. */
  private waitsWith(r: Rally): boolean {
    const team = teamOf(this.me);
    return this.last === 'swap' ? r.called[team].waits : this.last === 'up' && r.line !== NET && teamOf(r.hitter) !== team && !r.over;
  }

  /** Seconds after the hit, as it is kept. Never rounded up: that could be after they have played the ball. */
  private clock(t: number): number {
    return Math.floor((t - this.hit) * 1000) / 1000;
  }

  /** The moments to take the ball that are left, and worth stopping for. */
  chances(r: Rally = this.rally!): Chance[] {
    const all = worthWaiting(chancesOf(r, this.gone));
    if (!this.easiest || all.length < 2) return all;
    return [easiestOf(all)];
  }

  /** Where I can wait at the net at film time `t`, because an opponent is out of the court for our ball and may hit it into that. Or `out` of the court, for a tap out that is coming. */
  guards(t: number): { x: number; y: number; out: boolean } | null {
    return this.post?.guards && t >= this.post.at && t < this.post.until && this.moment().kind === 'run' ? this.post : null;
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
    this.stop = this.hit + (first ? Math.max(SEE, first.from - LEAD, Math.min((this.clip ?? -SEE) + SEE, first.from - BLINK)) : last + BLINK);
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
    const [x, y] = this.toTake(all[to]!).map((v) => round(v, 100)) as [number, number];
    wander(this.film!, this.me, now, x, y);
    this.prepare();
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
  const { tx, ty, over, bow, keeps } = r.bodies[me]!;
  Object.assign(s.after[me]!, { tx, ty, over, bow, keeps });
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
    for (const c of s.calls ?? []) call(film, r, teamOf(me), ...c);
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
