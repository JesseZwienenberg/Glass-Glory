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
import { expect, newFilm, shoot, type Film } from './film.ts';

/** One entry per stroke of a key point, enough to play the point again. */
export interface Step {
  hitter: number;
  choice: Choice;
  /** Where I went while my partner played this ball, when I chose to move. */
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
  /** I choose shot, target, risk and position. */
  | { kind: 'shot' }
  /** My partner plays two balls in a row; I may only move. After that only when the play has turned. */
  | { kind: 'move' }
  | { kind: 'done' };

/** Metres that the other pair, or the place I am sent to, has to move before I am asked again. */
const TURNED = 3;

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
  /** Where I chose to stand while my partner plays ball after ball, and how far back they were. Null after a ball of mine. */
  private stand: { wish: [number, number] | null; them: number } | null = null;
  plan: PointPlan | null = null;

  constructor(save: SessionSave) {
    this.save = save;
    this.match = new Match(save.setup, save.state);
    if (save.open) {
      const { plan, steps } = save.open;
      this.open(plan);
      const same = steps.every((s) => {
        if (!fits(this.rally!, s)) return false;
        this.stroke(unpackChoice(s.choice), s.wish ?? null, null, false);
        return true;
      });
      if (!same) {
        // The engine has changed since: this one point starts again.
        this.match = new Match(save.setup, save.state);
        save.open.steps = [];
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
    this.stand = null;
  }

  /** What the rally is waiting for. The others play by themselves until it is my turn. */
  moment(): Moment {
    const r = this.rally;
    if (!r || r.over) return { kind: 'done' };
    if (r.hitter === this.me) return { kind: 'shot' };
    return { kind: 'move' };
  }

  /** Lets everybody else play until I have something to decide. */
  private await(): void {
    const r = this.rally!;
    while (!r.over && r.hitter !== this.me && !this.asks()) this.stroke(decide(r, newChoice()), this.canMove() ? this.stand!.wish : null, null, true);
    if (r.over) return;
    if (r.hitter === this.me) expect(this.film!, r, this.easiest());
    else {
      // My partner already knows what to do; the run can be shown.
      expect(this.film!, r, r.contacts[decide(r, newChoice()).contact]!);
    }
  }

  /** True when my partner takes a second ball in a row and I am free to move. */
  private canMove(): boolean {
    const r = this.rally!;
    if (r.hitter !== this.mate || r.shots < 3) return false;
    const s = this.film!.strokes;
    const ours = s.filter((x) => teamOf(x.hitter) === teamOf(this.me));
    return ours.at(-1)?.hitter === this.mate;
  }

  /** How far the other pair stands from the net. */
  private depthOfThem(): number {
    const seats = [0, 1, 2, 3].filter((i) => teamOf(i) !== teamOf(this.me));
    return seats.reduce((s, i) => s + Math.abs(this.rally!.bodies[i]!.y) / 2, 0);
  }

  /** Do I get to choose where to stand? Always at the first of these balls, and then when the choice may have changed. */
  private asks(): boolean {
    if (!this.canMove()) return false;
    const { stand } = this;
    if (!stand || Math.abs(this.depthOfThem() - stand.them) > TURNED) return true;
    const b = this.rally!.bodies[this.me]!;
    return stand.wish !== null && Math.hypot(b.tx - stand.wish[0], b.ty - stand.wish[1]) > TURNED;
  }

  /** The way of taking the ball that leaves me most comfortable. */
  easiest(): Contact {
    let best: Contact | null = null;
    for (const c of this.rally!.contacts) if (c.ok && (!best || c.comfort > best.comfort)) best = c;
    return best!;
  }

  /** My shot. `freeze` is the film time at which time stood still. */
  play(choice: Choice, freeze: number | null): void {
    this.stroke({ ...choice }, null, choice.contact === Kind.Serve ? null : freeze, true);
    this.await();
  }

  /** My partner plays; I go to `to`, or where I would go by myself. */
  move(to: [number, number] | null): void {
    this.stroke(decide(this.rally!, newChoice()), to, null, true);
    this.await();
  }

  /** Lets the engine play this point to its end, my seat included. For a puzzle, which is about one ball. */
  rest(): void {
    const r = this.rally!;
    while (!r.over) this.stroke(decide(r, newChoice()), null, null, true);
  }

  private stroke(ch: Choice, wish: [number, number] | null, freeze: number | null, log: boolean): void {
    const r = this.rally!;
    // Also when a saved point is played again, so that it goes on in the same way.
    if (r.hitter === this.me) this.stand = null;
    else if (this.asks()) this.stand = { wish, them: this.depthOfThem() };
    if (wish) {
      r.wish[2 * this.me] = wish[0];
      r.wish[2 * this.me + 1] = wish[1];
    }
    if (log) this.save.open!.steps.push({ hitter: r.hitter, choice: packChoice(ch), ...(wish ? { wish } : {}) });
    shoot(this.film!, r, ch, freeze);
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
  }
  return { rally: r, film: reel };
}
