/** Plays a match a few times with the AI on every seat, to know how often each pair wins a point. */
import { Match, type MatchSetup } from '../sim/match.ts';
import { hash } from '../sim/rng.ts';

export interface Tryout { won: number; played: number }

export function tryOut(setup: MatchSetup, from: number, matches: number): Tryout {
  const out = { won: 0, played: 0 };
  for (let i = from; i < from + matches; i++) {
    const m = new Match({ ...setup, seed: hash(setup.seed, i, 211), serveOrder: i % 2 ? [0, 2, 1, 3] : [2, 0, 3, 1] });
    m.rally.history = [];
    while (!m.over) {
      const plan = m.plan();
      plan.key = false;
      out.played++;
      if (m.autoPoint(plan).winner === 0) out.won++;
    }
  }
  return out;
}
