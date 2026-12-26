/**
 * One match from the inside. The session walks from point to point, plays everybody else, and
 * stops whenever I have to decide. It knows nothing about the screen.
 */
import { partnerOf, teamOf, type Team } from '../sim/court.ts';
import { Kind, type Contact } from '../sim/contact.ts';
import { Match, type MatchSetup, type MatchState, type PointPlan } from '../sim/match.ts';
import { decide } from '../sim/policy.ts';
import { newChoice, type Choice, type Rally, type Reason } from '../sim/rally.ts';
import { cloneScore, currentServer, type Score } from '../sim/score.ts';
import type { Shot } from '../sim/types.ts';
import { expect, newFilm, shoot, turn, type Film } from './film.ts';
import { usualLine } from './options.ts';

/** One entry per stroke of a key point, enough to play the point again. */
export interface Step {
  hitter: number;
  choice: Choice;
  /** From before I could move at any time: where I went while my partner played this ball. */
  wish?: [number, number];
  /** Where I decided to go while this ball was on its way to them: seconds after the hit, and the place. */
  moves?: [number, number, number][];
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
  /** While it is being played: when I have already been asked where to go during the ball that is in the air. */
  asked?: number[];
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
  /** The ball comes to me: I choose how to take it, the shot, the target and how hard. */
  | { kind: 'shot' }
  /**
   * The ball is on its way to them, and I choose where to go: right after our hit, and once more just before
   * they hit (`last`). `at` is in seconds after our hit.
   */
  | { kind: 'move'; at: number; last: boolean }
  | { kind: 'done' };

/** Seconds after our hit that I choose where to go: you see where the ball goes, and nobody has moved yet. */
const AFTER = 0.2;
/** Seconds before their hit that I choose again: enough to stop, or to start for somewhere. */
const BEFORE = 0.4;
/** When they hit so soon that this would be before the first stop or right on it: this part of the way from there to their hit. */
const SOON = 1 / 3;
/** Metres. Closer than this is the same place. */
const SAME = 0.05;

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
  /** The next moment that I choose where to go, while the ball is on its way to them. */
  private next: { at: number; last: boolean } | null = null;
  plan: PointPlan | null = null;

  constructor(save: SessionSave) {
    this.save = save;
    this.match = new Match(save.setup, save.state);
    if (save.open) {
      const { plan, steps } = save.open;
      this.open(plan);
      const same = steps.every((s) => {
        if (!fits(this.rally!, s)) return false;
        this.stroke(unpackChoice(s.choice), false, s.wish);
        for (const m of s.moves ?? []) turn(this.film, this.rally!, this.me, ...m);
        return true;
      });
      if (!same) {
        // The engine has changed since: this one point starts again.
        this.match = new Match(save.setup, save.state);
        save.open.steps = [];
        delete save.open.asked;
        this.open(plan);
      }
      this.await();
    }
  }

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
      const film = newFilm(r);
      const ch = newChoice();
      while (!r.over) shoot(film, r, decide(r, ch));
      const last = film.strokes.at(-1)!;
      out.push({
        score, server: currentServer(score), winner: r.winner as Team, reason: r.reason, shots: r.shots,
        last: { hitter: last.hitter, shot: last.shot }, chance: 0, film, lobs: [r.lobsFromBack[0]!, r.lobsFromBack[1]!],
      });
      this.book(plan, r);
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
    const film = newFilm(r);
    while (!r.over) shoot(film, r, decide(r, newChoice()));
    m.finishPoint();
    return [film];
  }

  /** Starts the key point that `skip` stopped at. */
  begin(): PointPlan {
    const plan = this.match.plan();
    this.save.open = { number: plan.number, before: this.match.save(), plan, steps: [], winner: null };
    this.open(plan);
    this.await();
    return plan;
  }

  private open(plan: PointPlan): void {
    const r = this.match.rally;
    r.history = [];
    this.plan = plan;
    this.match.startPoint(plan);
    this.rally = r;
    this.film = newFilm(r);
  }

  /** What the rally is waiting for. The others play by themselves until it is my turn. */
  moment(): Moment {
    const r = this.rally;
    if (!r || r.over) return { kind: 'done' };
    return r.hitter === this.me ? { kind: 'shot' } : { kind: 'move', ...this.next! };
  }

  /** Lets everybody else play until I have something to decide. */
  private await(): void {
    const r = this.rally!;
    while (!r.over && r.hitter !== this.me) {
      const theirs = decide(r, newChoice());
      this.next = this.pause(r.contacts[theirs.contact]!.t);
      if (this.next) {
        // They already know how they will take it, so their run can be shown.
        expect(this.film!, r, r.contacts[theirs.contact]!);
        return;
      }
      this.stroke(theirs, true);
    }
    if (!r.over) expect(this.film!, r, this.easiest());
  }

  /** When I may choose where to go before they hit the ball, `hit` seconds after ours. Null when that has been done. */
  private pause(hit: number): { at: number; last: boolean } | null {
    const r = this.rally!;
    if (teamOf(r.hitter) === teamOf(this.me) || r.contacts[Kind.Serve]!.ok) return null;
    const { asked = [] } = this.save.open!;
    const [first] = asked;
    if (first === undefined) return { at: Math.min(AFTER, 0.4 * hit), last: false };
    return asked.length === 1 ? { at: Math.max(hit - BEFORE, first + SOON * (hit - first)), last: true } : null;
  }

  /**
   * Where I go when I just go on. After our own shot that is where a sensible pair goes, now that I see where
   * the ball lands; after that, wherever I was going.
   */
  get heading(): [number, number] {
    const r = this.rally!;
    const b = r.bodies[this.me]!;
    return this.next?.last ? [b.tx, b.ty] : usualLine(r, this.me);
  }

  /** The way of taking the ball that leaves me most comfortable. */
  easiest(): Contact {
    let best: Contact | null = null;
    for (const c of this.rally!.contacts) if (c.ok && (!best || c.comfort > best.comfort)) best = c;
    return best!;
  }

  /** My shot. `freeze` is the film time at which time stood still. */
  play(choice: Choice, freeze: number | null): void {
    this.stroke({ ...choice }, true, undefined, choice.contact === Kind.Serve ? null : freeze);
    this.await();
  }

  /** The ball flies on to them, and I go to `to`, or just on. */
  move(to: [number, number] | null): void {
    const r = this.rally!;
    const { at } = this.next!;
    const open = this.save.open!;
    const [x, y] = to ?? this.heading;
    const b = r.bodies[this.me]!;
    if (Math.hypot(x - b.tx, y - b.ty) > SAME) {
      turn(this.film, r, this.me, at, x, y);
      (open.steps.at(-1)!.moves ??= []).push([at, x, y]);
    }
    (open.asked ??= []).push(at);
    this.await();
  }

  /** Lets the engine play this point to its end, my seat included. For a puzzle, which is about one ball. */
  rest(): void {
    const r = this.rally!;
    while (!r.over) this.stroke(decide(r, newChoice()), true);
  }

  private stroke(ch: Choice, log: boolean, wish?: [number, number], freeze: number | null = null): void {
    const r = this.rally!;
    const open = this.save.open!;
    if (wish) {
      r.wish[2 * this.me] = wish[0];
      r.wish[2 * this.me + 1] = wish[1];
    }
    // They may have thought of another way to take it since time stood still, and then turn from where they were.
    const since = log && r.hitter !== this.me ? open.asked?.at(-1) : undefined;
    if (since !== undefined) freeze = this.film!.strokes.at(-1)!.at + since;
    if (log) {
      open.steps.push({ hitter: r.hitter, choice: packChoice(ch) });
      delete open.asked;
    }
    shoot(this.film!, r, ch, freeze);
  }

  /** Books the key point that just ended. */
  finish(): void {
    const r = this.rally!;
    const open = this.save.open!;
    open.winner = r.winner as Team;
    delete open.asked;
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

/** The rally of a key point as it stood before step `index`, in a match of its own. */
export function rewind(setup: MatchSetup, me: number, log: PointLog, index: number, film = false): { rally: Rally; film: Film | null } {
  const m = new Match(setup, log.before);
  if (film) m.rally.history = [];
  const r = m.startPoint(log.plan);
  const reel = film ? newFilm(r) : null;
  for (const s of log.steps.slice(0, index)) {
    if (!fits(r, s)) throw new Error('This point was played with an older engine');
    if (s.wish) {
      r.wish[2 * me] = s.wish[0];
      r.wish[2 * me + 1] = s.wish[1];
    }
    if (reel) shoot(reel, r, unpackChoice(s.choice));
    else r.play(unpackChoice(s.choice));
    for (const m of s.moves ?? []) turn(reel, r, me, ...m);
  }
  return { rally: r, film: reel };
}
