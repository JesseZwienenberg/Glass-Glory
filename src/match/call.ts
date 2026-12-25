/** What the umpire says after a point. The server's score comes first, as on a real court. */
import { teamOf } from '../sim/court.ts';
import { currentServer, isGoldenPoint, setsWon, type Score } from '../sim/score.ts';

const POINTS = ['Love', 'Fifteen', 'Thirty', 'Forty'];
const NUMBER = ['love', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];
const word = (n: number): string => NUMBER[n] ?? String(n);
const big = (s: string): string => s[0]!.toUpperCase() + s.slice(1);

/** Words for a score in games or sets: "Two games to one", "One set all". */
function tally(a: number, b: number, what: string): string {
  const hi = Math.max(a, b);
  const lo = Math.min(a, b);
  const things = hi === 1 ? what : `${what}s`;
  return big(hi === lo ? `${word(hi)} ${things} all` : `${word(hi)} ${things} to ${word(lo)}`);
}

/** The call for a score, or an empty text before the first point. */
export function callFor(s: Score): string {
  if (s.winner !== null) return 'Game, set and match.';
  if (!s.played) return '';
  const [a, b] = s.points;
  const us = teamOf(currentServer(s));
  const own = s.points[us];
  const other = s.points[1 - us]!;
  if (a + b === 0) {
    if (s.games[0] + s.games[1] === 0) return `Game and set. ${tally(setsWon(s, 0), setsWon(s, 1), 'set')}.${s.mode === 'super' ? ' Super tiebreak.' : ''}`;
    return `Game. ${tally(s.games[0], s.games[1], 'game')}.${s.mode === 'tiebreak' ? ' Tiebreak.' : ''}`;
  }
  if (s.mode !== 'game') return own === other ? `${big(word(own))} all.` : `${big(word(own))}, ${word(other)}.`;
  if (isGoldenPoint(s)) return 'Golden point.';
  return own === other ? `${POINTS[own]} all.` : `${POINTS[own]}, ${POINTS[other]!.toLowerCase()}.`;
}
