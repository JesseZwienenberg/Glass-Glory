import { bookResult, confirmLineUp, matchDayOf } from '../../src/career/day.ts';
import { botLineUp } from '../../src/career/bot.ts';
import { newCareer } from '../../src/career/create.ts';
import type { Career } from '../../src/career/types.ts';

export const start = (seed = 5): Career => newCareer(seed, { name: 'Robin', side: 'left', style: 'allRounder' });

/** The three matches of the day with made-up scores: win these, lose the rest. */
export function withResults(c: Career, wins: readonly number[]): Career {
  const day = matchDayOf(c);
  const lineUp = c.day!.lineUp ?? botLineUp(day);
  let next = c.day!.lineUp ? c : confirmLineUp(c, lineUp);
  for (const match of [0, 1, 2]) {
    const won = wins.includes(match);
    const [ours, theirs] = [lineUp[match]!, day.theirLineUp[match]!];
    next = bookResult(next, {
      match,
      ours: [ours.left, ours.right],
      theirs: [theirs.left, theirs.right],
      won,
      sets: won ? [[6, 3], [6, 4]] : [[3, 6], [4, 6]],
    });
  }
  return next;
}

