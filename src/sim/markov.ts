import type { Team } from './court.ts';
import { FIRST_FORMAT, addPoint, cloneScore, gameWon, newScore, type Format, type Score } from './score.ts';

/**
 * Exact win probabilities from the score. `a` and `b` are the chances that team 0 wins a
 * point when team 0 serves and when team 1 serves, and `format` has to be that of the scores it is asked about.
 */
export class MatchModel {
  readonly a: number;
  readonly b: number;
  readonly format: Format;
  private readonly memo = new Map<number, number>();
  private readonly superWin: [number, number];
  private readonly breakWin: [number, number];
  private readonly gameWin: [number, number];

  constructor(a: number, b = a, format: Format = FIRST_FORMAT) {
    this.a = a;
    this.b = b;
    this.format = format;
    this.gameWin = [this.game(a, 0, 0), this.game(b, 0, 0)];
    this.breakWin = [this.tiebreak(7, 0, 0, 0), this.tiebreak(7, 0, 0, 1)];
    this.superWin = [this.tiebreak(10, 0, 0, 0), this.tiebreak(10, 0, 0, 1)];
  }

  /** Team 0 wins every point of this game with chance `p`. */
  private game(p: number, i: number, j: number): number {
    const { deuce } = this.format;
    if (gameWon(deuce, i, j)) return 1;
    if (gameWon(deuce, j, i)) return 0;
    // Without an end to it: two in a row, or back to deuce.
    if (deuce === 'advantage' && i === j && i >= 3) return (p * p) / (p * p + (1 - p) * (1 - p));
    return p * this.game(p, i + 1, j) + (1 - p) * this.game(p, i, j + 1);
  }

  /** `first` is the team that served the first point of the tiebreak. */
  private tiebreak(target: number, i: number, j: number, first: number, cache?: Float64Array): number {
    if (i >= target && i - j >= 2) return 1;
    if (j >= target && j - i >= 2) return 0;
    const n = i + j;
    if (i === j && i >= target - 1) {
      // From here every pair of points has one serve from each team.
      const win = this.a * this.b;
      const lose = (1 - this.a) * (1 - this.b);
      return win / (win + lose);
    }
    const c = cache ?? new Float64Array(400).fill(-1);
    const key = i * 20 + j;
    if (i < 20 && j < 20 && c[key]! >= 0) return c[key]!;
    const server = (first + ((n + 1) >> 1)) % 2;
    const p = server === 0 ? this.a : this.b;
    const v = p * this.tiebreak(target, i + 1, j, first, c) + (1 - p) * this.tiebreak(target, i, j + 1, first, c);
    if (i < 20 && j < 20) c[key] = v;
    return v;
  }

  /** Chance that team 0 wins the match at the start of a game. */
  private atGame(sa: number, sb: number, ga: number, gb: number, server: number): number {
    if (sa === 2) return 1;
    if (sb === 2) return 0;
    if (sa === 1 && sb === 1 && this.format.third === 'super') return this.superWin[server]!;
    const key = (((sa * 2 + sb) * 8 + ga) * 8 + gb) * 2 + server;
    const known = this.memo.get(key);
    if (known !== undefined) return known;
    const next = 1 - server;
    let v: number;
    if (ga === 6 && gb === 6) {
      const w = this.breakWin[server]!;
      v = w * this.atGame(sa + 1, sb, 0, 0, next) + (1 - w) * this.atGame(sa, sb + 1, 0, 0, next);
    } else {
      const w = this.gameWin[server]!;
      const aSet = ga + 1 >= 6 && ga + 1 - gb >= 2;
      const bSet = gb + 1 >= 6 && gb + 1 - ga >= 2;
      v =
        w * (aSet ? this.atGame(sa + 1, sb, 0, 0, next) : this.atGame(sa, sb, ga + 1, gb, next)) +
        (1 - w) * (bSet ? this.atGame(sa, sb + 1, 0, 0, next) : this.atGame(sa, sb, ga, gb + 1, next));
    }
    this.memo.set(key, v);
    return v;
  }

  /** Chance that team 0 wins a match that has yet to start. */
  get start(): number {
    return this.win(newScore());
  }

  /** Chance that team 0 wins the match from any score. */
  win(s: Score): number {
    if (s.winner !== null) return s.winner === 0 ? 1 : 0;
    let sa = 0;
    let sb = 0;
    for (const set of s.sets) {
      if (set[0] > set[1]) sa++;
      else sb++;
    }
    const first = (s.serveOrder[s.gameIndex % 4]! < 2 ? 0 : 1) as Team;
    const [i, j] = s.points;
    if (s.mode === 'super') return this.tiebreak(10, i, j, first);
    const [ga, gb] = s.games;
    const next = 1 - first;
    if (s.mode === 'tiebreak') {
      const w = this.tiebreak(7, i, j, first);
      return w * this.atGame(sa + 1, sb, 0, 0, next) + (1 - w) * this.atGame(sa, sb + 1, 0, 0, next);
    }
    const w = this.game(first === 0 ? this.a : this.b, i, j);
    const aSet = ga + 1 >= 6 && ga + 1 - gb >= 2;
    const bSet = gb + 1 >= 6 && gb + 1 - ga >= 2;
    return (
      w * (aSet ? this.atGame(sa + 1, sb, 0, 0, next) : this.atGame(sa, sb, ga + 1, gb, next)) +
      (1 - w) * (bSet ? this.atGame(sa, sb + 1, 0, 0, next) : this.atGame(sa, sb, ga, gb + 1, next))
    );
  }

  /** P(win match | win this point) - P(win match | lose this point). The same for both teams. */
  leverage(s: Score): number {
    if (s.winner !== null) return 0;
    return this.win(addPoint(cloneScore(s), 0)) - this.win(addPoint(cloneScore(s), 1));
  }
}

/** Chance to win a match at a rating advantage `d` (positive is better), from real results. */
export const matchChance = (d: number): number => 1 / (1 + Math.exp(-1.65 * d));

/** The chance to win one point that gives a certain chance to win the match. */
export function pointChanceFor(matchWin: number): number {
  let lo = 0.2;
  let hi = 0.8;
  for (let k = 0; k < 40; k++) {
    const mid = (lo + hi) / 2;
    if (new MatchModel(mid).start < matchWin) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** Expected chance per point at a rating advantage `d`. Used for leverage, never for results. */
export function pointChance(d: number): number {
  const clamped = Math.max(-4, Math.min(4, d));
  const key = Math.round(clamped * 20);
  let p = pointCache.get(key);
  if (p === undefined) {
    p = pointChanceFor(matchChance(key / 20));
    pointCache.set(key, p);
  }
  return p;
}
const pointCache = new Map<number, number>();

