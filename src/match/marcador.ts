/** What the umpire says after a point in Spanish, as on a court in Spain. It comes in parts, and every part is a recording: `UMPIRE` lists them all. */
import { teamOf } from '../sim/court.ts';
import { advantageOf, currentServer, deciderOf, deuceOf, setsWon, type Score } from '../sim/score.ts';

const POINTS = ['Nada', 'Quince', 'Treinta', 'Cuarenta'];
const NUMBER = ['cero', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece', 'catorce', 'quince'];
const big = (s: string): string => s[0]!.toUpperCase() + s.slice(1);

const GAME = 'Juego.';
const GAME_SET = 'Juego y set.';
const MATCH = 'Juego, set y partido.';
const GOLDEN = 'Punto de oro.';
const STAR = 'Star point.';
const DEUCE = 'Iguales.';
const AHEAD = { server: 'Ventaja al saque.', receivers: 'Ventaja al resto.' };
const TIEBREAK = 'Tie-break.';
const SUPER = 'Súper tie-break.';
const THIRD = 'Tercer set.';
export const LET = 'Let. Se repite el saque.';

const points = (own: number, other: number): string => (own === other ? `${POINTS[own]} iguales.` : `${POINTS[own]}, ${POINTS[other]!.toLowerCase()}.`);
const games = (hi: number, lo: number): string => (hi === lo ? level(hi) : hi === 1 ? 'Un juego a cero.' : `${big(NUMBER[hi]!)} juegos a ${NUMBER[lo]}.`);
const sets = (hi: number, lo: number): string => (hi === lo ? 'Un set iguales.' : 'Un set a cero.');
/** In a tiebreak: the first number is said as if more is coming, the second as if that was it. */
const first = (n: number): string => `${big(NUMBER[n]!)},`;
const second = (n: number): string => `${NUMBER[n]}.`;
const level = (n: number): string => `${big(NUMBER[n]!)} iguales.`;

/** The call for a score, or nothing before the first point. Nor for a tiebreak that goes past 15: that one is too rare to record. */
export function marcador(s: Score): string[] {
  if (s.winner !== null) return [MATCH];
  if (!s.played) return [];
  const [a, b] = s.points;
  const us = teamOf(currentServer(s));
  const own = s.points[us];
  const other = s.points[1 - us]!;
  const tally = (f: typeof games, x: number, y: number): string => f(Math.max(x, y), Math.min(x, y));
  if (a + b === 0) {
    if (s.games[0] + s.games[1] === 0) return [GAME_SET, tally(sets, setsWon(s, 0), setsWon(s, 1)), ...(s.sets.length === 2 ? [s.mode === 'super' ? SUPER : THIRD] : [])];
    return [GAME, tally(games, s.games[0], s.games[1]), ...(s.mode === 'tiebreak' ? [TIEBREAK] : [])];
  }
  if (s.mode !== 'game') return Math.max(own, other) >= NUMBER.length ? [] : own === other ? [level(own)] : [first(own), second(other)];
  const decider = deciderOf(s);
  if (decider) return [decider === 'star' ? STAR : GOLDEN];
  if (deuceOf(s)) return [DEUCE];
  const ahead = advantageOf(s);
  return [ahead === null ? points(own, other) : ahead === us ? AHEAD.server : AHEAD.receivers];
}

const upTo = (n: number): number[] => Array.from({ length: n + 1 }, (_, i) => i);
const pairs = upTo(3).flatMap((a) => upTo(3).filter((b) => a + b > 0).map((b) => points(a, b)));
/** Everything there has to be a recording of. */
export const UMPIRE: readonly string[] = [
  ...pairs,
  ...[1, 2, 3, 4, 5].flatMap((hi) => upTo(hi - 1).map((lo) => games(hi, lo))), games(6, 5),
  ...upTo(15).slice(1).map(level),
  ...upTo(15).flatMap((n) => [first(n), second(n)]),
  sets(1, 0), sets(1, 1),
  GAME, GAME_SET, MATCH, GOLDEN, STAR, DEUCE, AHEAD.server, AHEAD.receivers, TIEBREAK, SUPER, THIRD, LET,
];
