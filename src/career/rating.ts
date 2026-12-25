/** The rating change of a match in words. */
import { LEVELS } from '../sim/levels.ts';
import type { RatingChange } from '../sim/rating.ts';

/** The scale ends where level 1 ends. The formula knows no end, so a career has to. */
export const BEST_RATING = LEVELS.top - LEVELS.halfWidth;

export interface RatingStory {
  before: number;
  after: number;
  /** Negative is good news. */
  change: number;
  /** One or two sentences: what was expected, what happened, what it did. */
  lines: string[];
}

const games = (n: number): string => `${n} game${n === 1 ? '' : 's'}`;

/** Smallest whole number of games that is more than the formula asks for. */
const atLeast = (needed: number): number => Math.floor(needed + 1e-9) + 1;

export function ratingStory(before: number, r: RatingChange, won: boolean): RatingStory {
  const change = won ? r.winners : r.losers;
  const lines: string[] = [];
  const { margin, marginNeeded } = r;
  // Less than one game of difference is an even match to anybody but the computer.
  const favourites = marginNeeded >= 1;
  const underdogs = r.expected < 0.46;
  const by = margin === 0 ? 'without winning more games' : `by ${games(margin)}`;
  const needed = games(atLeast(marginNeeded));
  if (won) {
    if (change === 0) {
      lines.push(
        favourites
          ? `You were the favourites, and favourites have to win by ${needed} or more. You won ${by}.`
          : 'You won, but not more games than they did.',
        'A win is a win, but it does not move your rating.',
      );
    } else if (favourites) lines.push(`You were the favourites and had to win by at least ${needed}. You won ${by}.`, margin === atLeast(marginNeeded) ? 'Just enough to earn a little.' : 'Every game on top of that counted.');
    else if (underdogs) lines.push('They were the favourites, so this win counts extra.', `You won ${by}.`);
    else lines.push(`An even match on paper, and you won ${by}.`);
  } else if (change === 0) {
    lines.push(
      favourites
        ? `They were the favourites and had to win by ${needed} or more. They won ${by}.`
        : 'They won, but not more games than you did.',
      'You made it close enough to keep your rating.',
    );
  } else if (favourites) lines.push(`They were the favourites and had to win by at least ${needed}. They won ${by}.`);
  else if (underdogs) lines.push('You were the favourites, so this one hurts a little more.', `They won ${by}.`);
  else lines.push(`An even match on paper, and they won ${by}.`);
  const after = Math.max(BEST_RATING, before + change);
  if (after > before + change) lines.push('The scale ends here. There is nobody left to be compared with.');
  return { before, after, change: after - before, lines };
}
