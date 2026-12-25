/**
 * A rough idea of how a match will go, from quick simulations with what we know. It grows more
 * certain with more simulations and with more scouting. It judges the line-up you made and never
 * suggests another one.
 */
import { MatchModel } from '../sim/markov.ts';
import { Match } from '../sim/match.ts';
import { hash } from '../sim/rng.ts';
import { currentServer, newScore } from '../sim/score.ts';
import { forecastText, type Names } from './content/stories.ts';
import { prepareMatch } from './day.ts';
import { distinct, factOf, findingsIn } from './facts.ts';
import { picturedPair } from './scouting.ts';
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
export const BLIND_SPOT = 0.12;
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

/** The range to show: at least five points wide, in steps of five. */
export function rangeFor(chance: number, sd: number): Pick<Estimate, 'low' | 'high' | 'label'> {
  const half = Math.max(0.02, 1.2 * sd);
  let low = Math.max(0, Math.floor((chance - half) * 20) * 5);
  let high = Math.min(100, Math.ceil((chance + half) * 20) * 5);
  if (high === low) {
    if (high < 100) high += 5;
    else low -= 5;
  }
  const label = LABELS.find(([to]) => chance * 100 <= to)![1];
  return { low, high, label };
}

/** Works on one match of the line-up. Call `step` as long as there is time; read `estimate` whenever. */
export class Estimator {
  private readonly known: readonly [number, number];
  private readonly setup;
  private readonly names: Names;
  private readonly facts: PointFact[] = [];
  /** Points played and won by us, when we serve and when they serve. */
  private readonly played: [number, number] = [0, 0];
  private readonly won: [number, number] = [0, 0];
  matches = 0;

  constructor(day: MatchDay, lineUp: LineUp, match: number) {
    const { setup, state } = prepareMatch(day, lineUp, match);
    this.known = state.known[0];
    this.setup = { ...setup, pairs: [setup.pairs[0], picturedPair(setup.pairs[1], this.known)] as typeof setup.pairs };
    this.names = setup.pairs.flatMap((p) => p.players.map((x) => x.name)) as unknown as Names;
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
        const serving = currentServer(m.score) < 2 ? 0 : 1;
        const before = m.winChance;
        const r = m.autoPoint(plan);
        this.played[serving]++;
        if (r.winner === 0) this.won[serving]++;
        this.facts.push(factOf(r, plan.number, plan.leverage, before, m.winChance));
      }
    }
    return this;
  }

  /** Our chance to win, from the share of points won. Steadier than counting won matches. */
  get chance(): number {
    // Two dozen points at 50% keep the first guess modest.
    const share = (s: 0 | 1): number => (this.won[s] + 6) / (this.played[s] + 12);
    return new MatchModel(share(0), share(1)).win(newScore());
  }

  /** Uncertainty of `chance`, one standard deviation: too few simulations plus too little scouting. */
  get doubt(): number {
    const n = this.played[0] + this.played[1] + 24;
    const c = this.chance;
    const error = Math.sqrt(0.25 / n);
    // One point more or less counts most in an even match. The truth may be more even than it looks.
    const lead = (this.won[0] + this.won[1] + 12) / n - 0.5;
    const p = 0.5 + Math.sign(lead) * Math.max(0, Math.abs(lead) - error);
    const slope = (new MatchModel(p + 0.01).win(newScore()) - new MatchModel(p - 0.01).win(newScore())) / 0.02;
    const luck = slope * error;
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
    return distinct(found, 0.6, 2).map((f) => forecastText(f, this.names)!);
  }
}
