import { asKnownBy } from './match.ts';
import { teamOf } from './court.ts';
import { decide, estimate, type Habit } from './policy.ts';
import { Rally, newChoice, type Choice } from './rally.ts';
import { Rng, hash } from './rng.ts';
import { RISK_SPECS, SHOT_SPECS } from './shots.ts';
import { LINES, listOptions, search, weakSpots, withLine, type SearchPlan } from './rollout.ts';

/** Ways to play the key points, used to check that decisions matter as much as they should. */
export const BOTS = ['average', 'strong', 'random', 'alwaysLob', 'alwaysSmash', 'alwaysBold', 'alwaysSafe'] as const;
export type Bot = (typeof BOTS)[number];

const rng = new Rng();

/** Enough rollouts to find the best option most of the time, few enough to play whole matches. */
export const BOT_SEARCH: SearchPlan = { rounds: [12, 20, 48], keep: [8, 5, 1], lines: true };

/** The most promising options by the AI's own estimate, as a starting field for the search. */
export function shortlist(r: Rally, size: number): Choice[] {
  const all = listOptions(r);
  if (all[0]!.shot === 'serve') return all;
  all.push(...weakSpots(r));
  return all
    .map((o) => ({ o, v: estimate(r, o) }))
    .sort((a, b) => b.v - a.v)
    .slice(0, size)
    .map((x) => x.o);
}

const HABITS: Partial<Record<Bot, Habit>> = {
  alwaysLob: { shots: [SHOT_SPECS.lob, SHOT_SPECS.boast] },
  alwaysSmash: { shots: [SHOT_SPECS.smash, SHOT_SPECS.kick] },
  alwaysBold: { risk: RISK_SPECS.bold },
  alwaysSafe: { risk: RISK_SPECS.safe },
};

export function botChoice(bot: Bot, r: Rally, plan: SearchPlan = BOT_SEARCH): Choice {
  switch (bot) {
    case 'average':
      return decide(r, newChoice());
    case 'random': {
      rng.reseed(hash(r.seed, r.strokes, 7));
      const o = rng.pick(listOptions(r));
      return o.shot === 'serve' ? o : withLine(r, o, rng.pick(LINES));
    }
    case 'strong': {
      const ctx = asKnownBy(r.ctx, teamOf(r.hitter));
      const seen = new Rally(ctx).copyFrom(r);
      seen.ctx = ctx;
      return search(seen, shortlist(seen, 32), hash(r.seed, r.strokes, 9), plan)[0]!.choice;
    }
    default:
      // The same eyes and the same misjudgements as the average bot, but only one answer.
      return decide(r, newChoice(), HABITS[bot]);
  }
}
