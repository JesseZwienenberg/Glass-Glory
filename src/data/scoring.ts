/** What can be chosen about the scoring of a match, in words. The rules themselves are in `src/sim/score.ts`. */
import type { Format } from '../sim/score.ts';

interface Words { name: string; line: string }

export const DEUCES: Record<Format['deuce'], Words> = {
  golden: { name: 'Golden point', line: 'At deuce one point decides the game.' },
  star: { name: 'Star point', line: 'After deuce you play for advantage, at most twice. At the third deuce one point decides the game.' },
  advantage: { name: 'Deuce', line: 'After deuce you play for advantage, until somebody wins two points in a row.' },
};

export const THIRDS: Record<Format['third'], Words> = {
  set: { name: 'Third set', line: 'At one set all you play a whole third set, so some matches take longer.' },
  super: { name: 'Super tiebreak', line: 'At one set all the first to ten points wins, with two points between you.' },
};
