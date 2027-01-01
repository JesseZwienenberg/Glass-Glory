import { contextOf, playBy, refreshSeat, seatOf, ZONES, type PointContext } from './context.ts';
import { teamOf, type Team } from './court.ts';
import { NOW, Rules, besides } from './craft.ts';
import { faded, qualitiesOf } from './qualities.ts';
import { MatchModel, pointChance } from './markov.ts';
import { NORMAL_CONDITIONS, physicsOf, type Conditions } from './physics.ts';
import { attributeLevel, mindOf } from './players.ts';
import { decide } from './policy.ts';
import { Rally, newChoice } from './rally.ts';
import { hash } from './rng.ts';
import {
  addPoint,
  cloneScore,
  currentServer,
  endsBefore,
  endsSwapped,
  deciderOf,
  formatOf,
  minPointsToEnd,
  newScore,
  servesFromRight,
  type Format,
  type Score,
} from './score.ts';
import { ATTRIBUTES, type Attributes, type SimPair } from './types.ts';

export const KEY_POINT_CAP = 15;
/** A third set is a set like the others, so there is more of a match to play. A super tiebreak makes do with what is left of the 15. */
export const THIRD_SET_KEY_POINTS = 5;
export const KEY_POINT_FLOOR = 5;
/** Kept back until one set all, so the end of a close match is played and not watched. */
export const KEY_POINT_RESERVE = 4;

export interface MatchSetup {
  seed: number;
  pairs: [SimPair, SimPair];
  conditions?: Conditions;
  serveOrder?: [number, number, number, number];
  /** What happens at deuce and at one set all. Missing in matches from before there was a choice: `FIRST_FORMAT`. */
  format?: Format;
  /** Tired legs from an earlier match on the same day, 0 to 1 per seat. */
  fatigue?: [number, number, number, number];
  /** The seat that is played by hand. A key point without a stroke from this seat is not counted. */
  me?: number;
}

export interface PointPlan {
  /** Number of the point in the match, from 0. */
  number: number;
  key: boolean;
  /** How much this point swings the chance to win the match. */
  leverage: number;
  why: 'matchPoint' | 'setPoint' | 'breakPoint' | 'goldenPoint' | 'starPoint' | 'superTiebreak' | 'tiebreak' | 'swing';
  /** The rules it is played by. Missing in saved points from before there were numbers for that: see `rulesOf`. */
  rules?: Rules;
  /** How a point says that it was played by `Rules.Fence`. */
  holds?: boolean;
}

const rulesOf = (p: PointPlan): Rules => p.rules ?? (p.holds ? Rules.Fence : Rules.Before);

/** Everything needed to pick a match up again between two points. */
export interface MatchState {
  score: Score;
  keyPoints: number;
  fatigue: number[];
  lobRate: [number, number];
  zones: [number[], number[]];
  known: [[number, number], [number, number]];
  aims?: [number[], number[]];
  /** How many points each pair has just lost in a row. */
  lost?: [number, number];
}

/** Chance per point for team 0 from the ratings. Only used to measure how much a point matters. */
export function expectedPoint(pairs: readonly [SimPair, SimPair]): number {
  const average = (p: SimPair): number => (p.players[0].rating + p.players[1].rating) / 2;
  return pointChance(average(pairs[1]) - average(pairs[0]));
}

/** Would this point end the match for either side? */
export function isMatchPoint(s: Score): boolean {
  return ([0, 1] as const).some((t) => addPoint(cloneScore(s), t).winner !== null);
}

/** Games played for the key point formula. A point in the super tiebreak counts as a quarter. */
const gamesForKeys = (s: Score): number =>
  s.gameIndex + (s.mode === 'super' ? 0.25 * (s.points[0] + s.points[1]) : 0);

/** One set all: the match is decided here, by another set or by a super tiebreak. */
const isLastSet = (s: Score): boolean => s.mode === 'super' || (s.sets.length === 2 && formatOf(s).third === 'set');

/** How many key points there can have been by the end of the set that is being played. */
export const keyPointCap = (s: Score): number => KEY_POINT_CAP + (isLastSet(s) && s.mode !== 'super' ? THIRD_SET_KEY_POINTS : 0);

/** Decides whether the player gets to play this point shot by shot. */
export function isKeyPoint(s: Score, leverage: number, keyPointsSoFar: number): boolean {
  const cap = keyPointCap(s);
  if (keyPointsSoFar >= cap) return false;
  if (isMatchPoint(s)) return true;
  // The last two of the match are for match points.
  if (keyPointsSoFar >= cap - (isLastSet(s) ? 2 : KEY_POINT_RESERVE)) return false;
  const threshold = 0.1 * Math.exp(0.35 * (keyPointsSoFar - 0.52 * (gamesForKeys(s) + 0.5)));
  if (leverage >= threshold) return true;
  // In a walkover the last chances are used, so there are always a few points to play.
  const missing = KEY_POINT_FLOOR - keyPointsSoFar;
  return missing > 0 && minPointsToEnd(s) <= missing * 4;
}

function reasonFor(s: Score, server: number): PointPlan['why'] {
  if (isMatchPoint(s)) return 'matchPoint';
  const sets = s.sets.length;
  if (([0, 1] as const).some((t) => addPoint(cloneScore(s), t).sets.length > sets)) return 'setPoint';
  if (s.mode === 'super') return 'superTiebreak';
  if (s.mode === 'tiebreak') return 'tiebreak';
  const decider = deciderOf(s);
  if (decider) return decider === 'star' ? 'starPoint' : 'goldenPoint';
  const receiver = (1 - teamOf(server)) as Team;
  return addPoint(cloneScore(s), receiver).gameIndex > s.gameIndex ? 'breakPoint' : 'swing';
}

/** What somebody expects from an opponent they know nothing about: average for the level. */
function believed(truth: Attributes, rating: number, known: number): Attributes {
  const base = attributeLevel(rating);
  const out = {} as Attributes;
  for (const k of ATTRIBUTES) out[k] = base + (truth[k] - base) * known;
  return out;
}

/** A whole match. Between points it is plain data; during a point it hands out a `Rally`. */
export class Match {
  readonly setup: MatchSetup;
  readonly ctx: PointContext;
  readonly model: MatchModel;
  score: Score;
  keyPoints = 0;
  readonly rally: Rally;
  private readonly conditions: Conditions;
  private readonly fatigue = [0, 0, 0, 0];
  private lost: [number, number] = [0, 0];
  private readonly choice = newChoice();
  private swapped = false;
  private counted = false;

  constructor(setup: MatchSetup, state?: MatchState) {
    this.setup = setup;
    this.conditions = setup.conditions ?? NORMAL_CONDITIONS;
    this.ctx = contextOf(setup.pairs, mindOf, this.conditions);
    this.score = newScore(setup.serveOrder, setup.format);
    setup.fatigue?.forEach((f, i) => (this.fatigue[i] = f));
    if (state) this.restore(state);
    const p = expectedPoint(setup.pairs);
    this.model = new MatchModel(p, p, formatOf(this.score));
    this.rally = new Rally(this.ctx);
    this.refresh(0);
    this.updateBeliefs();
  }

  get over(): boolean {
    return this.score.winner !== null;
  }

  /** Team 0's chance to win the match at this score. */
  get winChance(): number {
    return this.model.win(this.score);
  }

  plan(): PointPlan {
    const s = this.score;
    const leverage = this.model.leverage(s);
    return {
      number: s.played,
      key: isKeyPoint(s, leverage, this.keyPoints),
      leverage,
      why: reasonFor(s, currentServer(s)),
      rules: NOW,
    };
  }

  /** Sets up the next point. Play it with `rally.play`, then call `finishPoint`. */
  startPoint(plan: PointPlan = this.plan()): Rally {
    this.counted = plan.key;
    if (plan.key) this.keyPoints++;
    const rules = rulesOf(plan);
    this.refresh(Math.min(1, plan.leverage / 0.25), rules);
    playBy(this.ctx, rules);
    const s = this.score;
    const server = currentServer(s);
    return this.rally.start(hash(this.setup.seed, s.played, 17), server, this.serveSide(s, server));
  }

  /** Where everybody stands when a point starts at this score. */
  lineUp(score: Score): { x: number; y: number }[] {
    const server = currentServer(score);
    return new Rally(this.ctx).start(0, server, this.serveSide(score, server)).bodies.map(({ x, y }) => ({ x, y }));
  }

  /** Whether the pairs stand at the other end than at the start, for the point that was started last. */
  get turned(): boolean {
    return this.swapped;
  }

  /** On a golden point and a star point the receivers choose who returns: the better returner. */
  private serveSide(score: Score, server: number): boolean {
    if (!deciderOf(score)) return servesFromRight(score);
    const first = server < 2 ? 2 : 0;
    const left = this.ctx.seats[first]!.player.attributes.serve;
    const right = this.ctx.seats[first + 1]!.player.attributes.serve;
    return right >= left;
  }

  /** Books the point that was just played in `rally`. */
  finishPoint(): void {
    const { rally, ctx } = this;
    if (rally.winner === -1) throw new Error('The point is still being played');
    const { me } = this.setup;
    if (this.counted && me !== undefined && rally.hits[me] === 0) this.keyPoints--;
    const heat = 1 + 0.025 * Math.max(0, this.conditions.temperature - 22);
    for (let i = 0; i < 4; i++) {
      const cost = 1.65 - 0.015 * besides(ctx.seats[i]!.player.attributes, 'stamina');
      this.fatigue[i] = Math.min(1, this.fatigue[i]! + rally.run[i]! * 0.00025 * cost * heat);
    }
    this.learn();
    this.lost = rally.winner === 0 ? [0, this.lost[1] + 1] : [this.lost[0] + 1, 0];
    addPoint(this.score, rally.winner);
    this.updateBeliefs();
  }

  /** Plays the next point with the AI in all four places. */
  autoPoint(plan?: PointPlan): Rally {
    const rally = this.startPoint(plan);
    while (rally.winner === -1) {
      decide(rally, this.choice);
      rally.play(this.choice);
    }
    this.finishPoint();
    return rally;
  }

  /**
   * Both pairs notice patterns: who lobs a lot, and where shots keep working. A sharp pair needs
   * two or three points for it, a beginner most of a set.
   */
  private learn(): void {
    const { rally, ctx } = this;
    for (const team of [0, 1] as const) {
      const other = 1 - team;
      const m = ctx.memory[team];
      const a = ctx.seats[team * 2]!.player.attributes.anticipation;
      const b = ctx.seats[team * 2 + 1]!.player.attributes.anticipation;
      const sharp = 0.4 + 0.006 * (a + b);
      // They get to know a player who is played by hand from the points that are, not from the rest.
      for (let k = 0; k < 6; k++) if (this.counted || this.setup.me !== 2 * other + (k < 3 ? 0 : 1)) m.aims[k] = rally.aims[6 * other + k]!;
      const balls = rally.fromBack[other]!;
      if (balls > 0) {
        const share = rally.lobsFromBack[other]! / balls;
        m.lobRate += (share - m.lobRate) * Math.min(0.3, 0.035 * balls * sharp);
      }
      for (let z = 0; z < ZONES; z++) m.zones[z] = m.zones[z]! * 0.94;
      const zone = rally.lastZone[team]!;
      if (zone >= 0) {
        const step = (rally.winner === team ? 0.014 : -0.012) * sharp;
        m.zones[zone] = Math.max(-0.05, Math.min(0.05, m.zones[zone]! + step));
      }
      for (const k of [0, 1] as const) m.known[k] += (1 - m.known[k]) * 0.03 * sharp;
    }
  }

  private updateBeliefs(): void {
    for (const team of [0, 1] as const) {
      const first = team === 0 ? 2 : 0;
      // A good eye in the pair knows them from the warm-up.
      const sees = Math.max(...[2 * team, 2 * team + 1].map((i) => this.ctx.seats[i]!.flair?.scout ?? 0));
      for (const k of [0, 1] as const) {
        const p = this.ctx.seats[first + k]!.player;
        this.ctx.beliefs[team][first + k] = believed(p.attributes, p.rating, Math.max(sees, this.ctx.memory[team].known[k]));
      }
    }
  }

  private refresh(pressure: number, rules: Rules = NOW): void {
    this.ctx.pressure = pressure;
    this.ctx.course = { played: this.score.played, lost: this.lost };
    this.ctx.seats.forEach((s, i) => refreshSeat(s, this.fatigue[i]!, pressure, this.ctx.course));
    // The wind stays where it is while the players change ends.
    const swapped = (rules < Rules.Ends ? endsBefore : endsSwapped)(this.score);
    if (swapped !== this.swapped) {
      this.swapped = swapped;
      const c = this.conditions;
      this.ctx.physics = physicsOf(swapped ? { ...c, windX: -c.windX, windY: -c.windY } : c);
    }
  }

  save(): MatchState {
    const { memory } = this.ctx;
    return {
      score: cloneScore(this.score),
      keyPoints: this.keyPoints,
      fatigue: [...this.fatigue],
      lobRate: [memory[0].lobRate, memory[1].lobRate],
      zones: [[...memory[0].zones], [...memory[1].zones]],
      known: [[...memory[0].known], [...memory[1].known]],
      aims: [[...memory[0].aims], [...memory[1].aims]],
      lost: [...this.lost],
    };
  }

  private restore(s: MatchState): void {
    this.score = cloneScore(s.score);
    this.keyPoints = s.keyPoints;
    s.fatigue.forEach((f, i) => (this.fatigue[i] = f));
    if (s.lost) this.lost = [...s.lost];
    for (const t of [0, 1] as const) {
      const m = this.ctx.memory[t];
      m.lobRate = s.lobRate[t];
      m.zones = [...s.zones[t]];
      m.known = [...s.known[t]];
      if (s.aims) m.aims = [...s.aims[t]];
    }
  }
}

/** Plays a match without anybody watching. */
export function autoMatch(setup: MatchSetup): Match {
  const m = new Match(setup);
  const plan: PointPlan = { number: 0, key: false, leverage: 0, why: 'swing', rules: NOW };
  while (!m.over) {
    plan.leverage = m.model.leverage(m.score);
    m.autoPoint(plan);
  }
  return m;
}

/**
 * The same point as `team` understands it: the opponents have the attributes this team believes
 * they have. Analysis uses this, so nobody is blamed for what they could not have known.
 */
export function asKnownBy(ctx: PointContext, team: Team): PointContext {
  const first = team === 0 ? 2 : 0;
  return {
    ...ctx,
    seats: ctx.seats.map((s, i) => {
      if (i < first || i > first + 1) return s;
      const player = { ...s.player, attributes: ctx.beliefs[team][i]!, qualities: faded(qualitiesOf(s.player), ctx.memory[team].known[(i - first) as 0 | 1]) };
      return seatOf(player, i, s.mind, s.fatigue, ctx.pressure, ctx.rules, ctx.course);
    }),
  };
}
