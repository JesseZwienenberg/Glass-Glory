/**
 * A rough idea of how a match will go, from quick simulations with what we know. It grows more
 * certain with more simulations and with more scouting. It judges the line-up you made and never
 * suggests another one.
 */
import { MatchModel, pointChance } from '../sim/markov.ts';
import { Match } from '../sim/match.ts';
import { hash } from '../sim/rng.ts';
import { forecastText, type Names } from './content/stories.ts';
import { prepareMatch } from './day.ts';
import { distinct, factOf, findingsIn } from './facts.ts';
import { picturedPair } from './scouting.ts';
import { trueLevel } from './squad.ts';
import { kitLevels, kitOf, withKit, type Kit } from '../data/kit.ts';
import type { Conditions } from '../sim/physics.ts';
import type { SimPair, SimPlayer } from '../sim/types.ts';
import type { LineUp, MatchDay, PointFact } from './types.ts';

export interface Estimate {
  /** Our chance to win the match, as a range in whole percentages. */
  low: number;
  high: number;
  label: string;
  /** What is likely to decide it. Empty until there is enough to go on. */
  notes: string[];
  /** Simulated matches so far. */
  matches: number;
}

/**
 * How far the real chance typically lies from the estimate when we know nothing about the two
 * opponents (one standard deviation). Measured by `tools/calibrate-team.ts`.
 */
export const BLIND_SPOT = 0.1;
/**
 * Before the first simulation there is already something to go on: how strong the four look. This is
 * how far the share of points typically lies from what strength alone says, because of styles, sides
 * and tactics (one standard deviation). Measured by `tools/calibrate-team.ts`.
 */
export const FIT = 0.017;
/** What that first idea is worth, counted in simulated points. */
const HEAD_START = 0.25 / FIT ** 2;

/** Share of the points for the first pair, from the strength of the four players and what they bring. */
export function firstIdea([ours, theirs]: readonly [SimPair, SimPair], conditions?: Conditions): number {
  const one = (p: SimPlayer): number => (p.strength ?? trueLevel(p)) - kitLevels(p, conditions);
  const level = (p: SimPair): number => (one(p.players[0]) + one(p.players[1])) / 2;
  return pointChance(level(theirs) - level(ours));
}

/** Simulated matches before a note is worth anything. */
const NOTES_FROM = 6;

const LABELS: readonly [number, string][] = [
  [15, 'Long shot'],
  [35, 'Underdogs'],
  [45, 'Slight underdogs'],
  [55, 'Even'],
  [65, 'Slight favourites'],
  [85, 'Favourites'],
  [100, 'Clear favourites'],
];

/** The range to show, in steps of five and never narrower than ten points. */
export function rangeFor(chance: number, sd: number): Pick<Estimate, 'low' | 'high' | 'label'> {
  // About three in four real chances lie within 1.2 standard deviations.
  const half = 120 * sd;
  const width = Math.max(10, Math.round((2 * half) / 5) * 5);
  const low = Math.max(0, Math.min(100 - width, Math.round((100 * chance - width / 2) / 5) * 5));
  const high = low + width;
  const label = LABELS.find(([to]) => chance * 100 <= to)![1];
  return { low, high, label };
}

/** The same pair, with this racket and these signatures for one of them and nothing for the other. */
const armed = (p: SimPair, id: string, kit?: Kit): SimPair => ({
  ...p,
  players: p.players.map((x) => withKit(x, x.id === id ? kit : undefined)) as SimPair['players'],
});

/** Works on one match of the line-up. Call `step` as long as there is time; read `estimate` whenever. */
export class Estimator {
  private readonly known: readonly [number, number];
  private readonly setup;
  private readonly names: Names;
  private readonly facts: PointFact[] = [];
  private readonly idea: number;
  private readonly me: string;
  /** What my racket and my signatures add to our share of the points. */
  private extra = 0;
  private played = 0;
  private won = 0;
  matches = 0;

  constructor(day: MatchDay, lineUp: LineUp, match: number) {
    const { setup, state } = prepareMatch(day, lineUp, match);
    this.known = state.known[0];
    this.setup = { ...setup, pairs: [armed(setup.pairs[0], day.me), picturedPair(setup.pairs[1], this.known)] as typeof setup.pairs };
    this.idea = firstIdea(this.setup.pairs, setup.conditions);
    this.me = day.me;
    const mine = setup.pairs[0].players.find((p) => p.id === day.me);
    this.bring(mine && kitOf(mine));
    this.names = setup.pairs.flatMap((p) => p.players.map((x) => (x.id === day.me ? 'you' : x.name))) as unknown as Names;
  }

  /**
   * With this racket and these signatures. The matches in our head are played without, and what they
   * are worth is added: the difference between two rackets is smaller than the luck in these few
   * matches, so playing them again for each one would often point at the wrong one.
   */
  bring(kit: Kit | undefined): this {
    this.extra = firstIdea([armed(this.setup.pairs[0], this.me, kit), this.setup.pairs[1]], this.setup.conditions) - this.idea;
    return this;
  }

  /** Plays `n` more matches in our head. */
  step(n = 1): this {
    for (let i = 0; i < n; i++) {
      // Not the seed of the real match: this is a guess and may not look ahead.
      const seed = hash(this.setup.seed, this.matches++, 101);
      const serveOrder: [number, number, number, number] = this.matches % 2 ? [0, 2, 1, 3] : [2, 0, 3, 1];
      const m = new Match({ ...this.setup, seed, serveOrder });
      m.rally.history = [];
      while (!m.over) {
        const plan = m.plan();
        plan.key = false;
        const before = m.winChance;
        const r = m.autoPoint(plan);
        this.played++;
        if (r.winner === 0) this.won++;
        this.facts.push(factOf(r, plan.number, plan.leverage, before, m.winChance));
      }
    }
    return this;
  }

  /** Our share of the points: the first idea, corrected by what the simulations say. */
  private get share(): number {
    return (this.won + this.idea * HEAD_START) / (this.played + HEAD_START) + this.extra;
  }

  /** The chance to win this match with a chance `p` for every point. */
  private chanceAt(p: number): number {
    return new MatchModel(p, p, this.setup.format).start;
  }

  /** Our chance to win. It comes from points, which is far steadier than counting won matches. */
  get chance(): number {
    return this.chanceAt(this.share);
  }

  /** Uncertainty of `chance`, one standard deviation: too few simulations plus too little scouting. */
  get doubt(): number {
    const c = this.chance;
    const p = this.share;
    const slope = (this.chanceAt(p + 0.01) - this.chanceAt(p - 0.01)) / 0.02;
    const luck = slope * Math.sqrt(0.25 / (this.played + HEAD_START));
    // A match that is nearly decided leaves less room for surprises.
    const blind = BLIND_SPOT * (1 - (this.known[0] + this.known[1]) / 2) * 4 * c * (1 - c);
    return Math.hypot(luck, blind);
  }

  get estimate(): Estimate {
    return { ...rangeFor(this.chance, this.doubt), notes: this.notes(), matches: this.matches };
  }

  private notes(): string[] {
    if (this.matches < NOTES_FROM) return [];
    const per = this.matches;
    const found = findingsIn(this.facts)
      .map((f) => ({ ...f, n: f.n / per, other: f.other / per, z: f.z / Math.sqrt(per) }))
      .filter((f) => f.n >= (f.kind === 'confusion' ? 0.8 : 4) && forecastText(f, this.names) !== null);
    return distinct(found, 0.6, 2).map((f) => forecastText(f, this.names)!).map((line) => line[0]!.toUpperCase() + line.slice(1));
  }
}
