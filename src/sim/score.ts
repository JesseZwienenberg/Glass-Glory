import type { Team } from './court.ts';

/**
 * Padel scoring: best of three sets, with a tiebreak at 6-6. This is what can be chosen: what happens at deuce
 * and at one set all.
 */
export interface Format {
  /**
   * At 40-40. `golden`: one point decides. `star`: advantage is played twice, and the third deuce is one point
   * that decides (the rule of the professionals since 2026). `advantage`: two points ahead, however long that takes.
   */
  deuce: 'golden' | 'star' | 'advantage';
  /** At one set all: another set like the first two, or a super tiebreak to 10 (win by two). */
  third: 'set' | 'super';
}

/** What a match is played by when nothing was chosen. */
export const USUAL_FORMAT: Format = { deuce: 'star', third: 'set' };
/** How every match was played until there was a choice, and so what a score without a format means. */
export const FIRST_FORMAT: Format = { deuce: 'golden', third: 'super' };

export interface Score {
  /** Missing in scores from before there was a choice: `FIRST_FORMAT`. */
  format?: Format;
  /** Finished sets, as [games team 0, games team 1]. A super tiebreak is stored as its points. */
  sets: [number, number][];
  games: [number, number];
  /** Points in the current game or tiebreak. They keep counting at deuce: 3-3, 4-4 and 5-5 are all 40-40. */
  points: [number, number];
  mode: 'game' | 'tiebreak' | 'super';
  /** Games and tiebreaks finished in the whole match. Drives the serving order. */
  gameIndex: number;
  /** Order in which the four players serve. */
  serveOrder: [number, number, number, number];
  winner: Team | null;
  /** Points played so far. */
  played: number;
  /** How often the ends changed within the tiebreaks of finished sets. Missing when there was none. */
  turns?: number;
}

export function newScore(serveOrder: [number, number, number, number] = [0, 2, 1, 3], format?: Format): Score {
  return {
    ...(format && { format }),
    sets: [],
    games: [0, 0],
    points: [0, 0],
    mode: 'game',
    gameIndex: 0,
    serveOrder,
    winner: null,
    played: 0,
  };
}

export function cloneScore(s: Score): Score {
  return {
    ...s,
    sets: s.sets.map((x) => [x[0], x[1]]),
    games: [s.games[0], s.games[1]],
    points: [s.points[0], s.points[1]],
    serveOrder: [...s.serveOrder],
  };
}

/** In a tiebreak the first player serves one point, then everyone serves two. */
const tiebreakTurn = (points: number): number => (points + 1) >> 1;

export function currentServer(s: Score): number {
  const n = s.mode === 'game' ? 0 : tiebreakTurn(s.points[0] + s.points[1]);
  return s.serveOrder[(s.gameIndex + n) % 4] as number;
}

export const formatOf = (s: Pick<Score, 'format'>): Format => s.format ?? FIRST_FORMAT;

/** At so many points each the next one decides the game. */
const DECIDES = { golden: 3, star: 5, advantage: Infinity } as const;

/** What the point is called that decides this game for whoever wins it, or null when it is an ordinary one. */
export function deciderOf(s: Score): 'golden' | 'star' | null {
  const { deuce } = formatOf(s);
  return s.mode === 'game' && deuce !== 'advantage' && s.points[0] === DECIDES[deuce] && s.points[1] === DECIDES[deuce] ? deuce : null;
}

/** Which deuce this is, counted from 1, or 0 when it is none or when this point decides the game. */
export const deuceOf = (s: Score): number =>
  s.mode === 'game' && s.points[0] === s.points[1] && s.points[0] >= 3 && !deciderOf(s) ? s.points[0] - 2 : 0;

/** Who has the advantage, if anybody. */
export const advantageOf = (s: Score): Team | null =>
  s.mode === 'game' && Math.min(...s.points) >= 3 && s.points[0] !== s.points[1] ? (s.points[0] > s.points[1] ? 0 : 1) : null;

/** Whether somebody with `own` points against `opp` has won the game. */
export const gameWon = (deuce: Format['deuce'], own: number, opp: number): boolean =>
  own > DECIDES[deuce] || (own >= 4 && own - opp >= 2);

/** Whether this set was a super tiebreak: nobody gets to ten games. */
export const wasSuper = (set: readonly [number, number]): boolean => Math.max(set[0], set[1]) >= 10;

/** True when the server stands on the right (the "deuce" side). Only at a deciding point that is up to the receivers. */
export const servesFromRight = (s: Score): boolean => (s.points[0] + s.points[1]) % 2 === 0;

/** Six points are played in a tiebreak between two changes of ends. */
const turnsIn = (points: number): number => Math.floor(points / 6);

/** Whether the pairs stand at the other end than at the start. They change after the first, third, fifth game of every set, and so on, and every six points of a tiebreak. */
export function endsSwapped(s: Score): boolean {
  const turns = [...s.sets, s.games].reduce((n, [a, b]) => n + Math.ceil((a + b) / 2), s.turns ?? 0);
  return (turns + (s.mode === 'game' ? 0 : turnsIn(s.points[0] + s.points[1]))) % 2 === 1;
}

/** How that was counted until `Rules.Ends`: the games of the whole match in one row. */
export function endsBefore(s: Score): boolean {
  const total = s.sets.reduce((n, x) => n + x[0] + x[1], 0) + s.games[0] + s.games[1];
  return (Math.ceil(total / 2) + (s.mode === 'game' ? 0 : turnsIn(s.points[0] + s.points[1]))) % 2 === 1;
}

export function setsWon(s: Score, team: Team): number {
  return s.sets.filter((x) => x[team] > x[1 - team]!).length;
}

/** Applies one point, in place, and returns the same object. */
export function addPoint(s: Score, team: Team): Score {
  if (s.winner !== null) return s;
  const other = (1 - team) as Team;
  s.points[team]++;
  s.played++;
  const own = s.points[team];
  const opp = s.points[other];

  if (s.mode === 'super') {
    if (own >= 10 && own - opp >= 2) {
      s.sets.push([s.points[0], s.points[1]]);
      s.winner = team;
      s.points = [0, 0];
      s.gameIndex++;
    }
    return s;
  }

  const { deuce, third } = formatOf(s);
  if (!(s.mode === 'tiebreak' ? own >= 7 && own - opp >= 2 : gameWon(deuce, own, opp))) return s;

  const wasTiebreak = s.mode === 'tiebreak';
  // The change after the last point is the one after the set.
  if (wasTiebreak) s.turns = (s.turns ?? 0) + turnsIn(own + opp - 1);
  s.games[team]++;
  s.points = [0, 0];
  s.gameIndex++;
  s.mode = 'game';
  const g = s.games[team];
  const h = s.games[other];
  if (wasTiebreak || (g >= 6 && g - h >= 2)) {
    s.sets.push([s.games[0], s.games[1]]);
    s.games = [0, 0];
    if (setsWon(s, team) === 2) s.winner = team;
    else if (s.sets.length === 2 && third === 'super') s.mode = 'super';
  } else if (g === 6 && h === 6) {
    s.mode = 'tiebreak';
  }
  return s;
}

/** Smallest number of points in which the match can still end. */
export function minPointsToEnd(s: Score): number {
  if (s.winner !== null) return 0;
  let best = Infinity;
  for (const team of [0, 1] as const) {
    const t = cloneScore(s);
    let n = 0;
    while (t.winner === null) {
      addPoint(t, team);
      n++;
    }
    best = Math.min(best, n);
  }
  return best;
}

/** What a set counts for in games: a super tiebreak instead of a third set is one game. */
export const gamesOf = (set: readonly [number, number], i: number): [number, number] =>
  i === 2 && wasSuper(set) ? [Number(set[0] > set[1]), Number(set[1] > set[0])] : [set[0], set[1]];

/** Games per team with the super tiebreak counted as one game, for the rating formula. */
export function gamesTotal(s: Pick<Score, 'sets'>): [number, number] {
  const games = s.sets.map(gamesOf);
  return [games.reduce((n, g) => n + g[0], 0), games.reduce((n, g) => n + g[1], 0)];
}

const CALLS = ['0', '15', '30', '40'];

export function pointsText(s: Score): [string, string] {
  if (s.mode !== 'game') return [String(s.points[0]), String(s.points[1])];
  const ahead = advantageOf(s);
  const text = (t: Team): string => (ahead === t ? 'Ad' : CALLS[s.points[t]] ?? '40');
  return [text(0), text(1)];
}

export const scoreText = (s: Score): string => s.sets.map((x) => `${x[0]}-${x[1]}`).join(' ');
