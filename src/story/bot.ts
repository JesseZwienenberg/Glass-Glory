/** Lives through the story without a screen, for the bots that play whole careers. */
import { autoMatch } from '../sim/match.ts';
import { Rng } from '../sim/rng.ts';
import type { Score } from '../sim/score.ts';
import { sidesFor } from '../team/lineup.ts';
import { chemistryOf } from '../team/squad.ts';
import { meIn, mySquad } from '../career/clubs.ts';
import { ME, type Career } from '../career/types.ts';
import { storySeed } from './apply.ts';
import { answerEvent, eventOf } from './events.ts';
import { followStory, readNews } from './follow.ts';
import { finishShowdown, planShowdown, showdownMatch, showdownOf } from './mirror.ts';

export interface StoryBot {
  /** Number of the choice for an event. At random when it is missing. */
  choose?: (event: NonNullable<ReturnType<typeof eventOf>>, c: Career) => number;
  /** Plays the special match. The standard AI does when it is missing. */
  play?: (match: ReturnType<typeof showdownMatch>) => Pick<Score, 'winner' | 'sets'>;
}

/** Everything the story wants before the next step of the career. Safe to call at any moment. */
export function liveStory(c: Career, bot: StoryBot = {}): Career {
  let next = readNews(followStory(c)).career;
  if (next.phase !== 'week') return next;
  const event = eventOf(next);
  if (event) {
    const choice = bot.choose?.(event, next) ?? new Rng(storySeed(next, 551)).int(event.choices.length);
    next = followStory(answerEvent(next, choice).career);
  }
  const special = showdownOf(next);
  if (special) {
    const squad = mySquad(next);
    const partner = [...special.partners].sort((a, b) => a.player.rating - 0.5 * chemistryOf(squad, ME, a.player.id) - (b.player.rating - 0.5 * chemistryOf(squad, ME, b.player.id)))[0]!;
    const side = sidesFor(meIn(next), partner)[0].player.id === ME ? 'left' : 'right';
    next = planShowdown(next, { partner: partner.player.id, side, tactic: 'balanced' });
    const match = showdownMatch(next);
    next = followStory(finishShowdown(next, bot.play?.(match) ?? autoMatch(match.setup).score).career);
  }
  return next;
}

