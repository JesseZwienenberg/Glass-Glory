import { asKnownBy } from './match.ts';
import { teamOf } from './court.ts';
import { decide, estimate } from './policy.ts';
import { Rally, newChoice, type Choice } from './rally.ts';
import { Rng, hash } from './rng.ts';
import { LINES, listOptions, search, withLine, type SearchPlan } from './rollout.ts';

/** Ways to play the key points, used to check that decisions matter as much as they should. */
export const BOTS = ['average', 'strong', 'random', 'alwaysLob', 'alwaysSmash', 'alwaysBold', 'alwaysSafe'] as const;
export type Bot = (typeof BOTS)[number];

const rng = new Rng();

/** Enough rollouts to find the best option most of the time, few enough to play whole matches. */
export const BOT_SEARCH: SearchPlan = { rounds: [10, 16, 40], keep: [8, 4, 1], lines: true };

/** The most promising options by the AI's own estimate, as a starting field for the search. */
export function shortlist(r: Rally, size: number): Choice[] {
  return listOptions(r)
    .map((o) => ({ o, v: estimate(r, o) }))
    .sort((a, b) => b.v - a.v)
    .slice(0, size)
    .map((x) => x.o);
}

function restricted(r: Rally, allowed: (o: Choice) => boolean): Choice {
  let best: Choice | null = null;
  let value = -Infinity;
  for (const o of listOptions(r)) {
    if (!allowed(o)) continue;
    const v = estimate(r, o);
    if (v > value) {
      value = v;
      best = o;
    }
  }
  return best ?? decide(r, newChoice());
}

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
      return search(seen, shortlist(seen, 26), hash(r.seed, r.strokes, 9), plan)[0]!.choice;
    }
    case 'alwaysLob':
      return restricted(r, (o) => o.shot === 'lob' || o.shot === 'boast');
    case 'alwaysSmash':
      return restricted(r, (o) => o.shot === 'smash' || o.shot === 'kick');
    case 'alwaysBold':
      return restricted(r, (o) => o.risk === 'bold');
    case 'alwaysSafe':
      return restricted(r, (o) => o.risk === 'safe');
  }
}
