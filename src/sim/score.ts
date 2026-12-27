import type { Team } from './court.ts';

/**
 * Padel scoring: best of three sets, golden point at deuce, tiebreak at 6-6 and a super
 * tiebreak to 10 (win by two) instead of a third set.
 */
export interface Score {
  /** Finished sets, as [games team 0, games team 1]. A super tiebreak is stored as its points. */
  sets: [number, number][];
  games: [number, number];
  /** Points in the current game (0..4) or tiebreak. */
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

export function newScore(serveOrder: [number, number, number, number] = [0, 2, 1, 3]): Score {
  return {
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

export const isGoldenPoint = (s: Score): boolean =>
  s.mode === 'game' && s.points[0] === 3 && s.points[1] === 3;

/** True when the server stands on the right (the "deuce" side). */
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

  const gameWon = s.mode === 'tiebreak' ? own >= 7 && own - opp >= 2 : own >= 4;
  if (!gameWon) return s;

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
    else if (s.sets.length === 2) s.mode = 'super';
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

/** Games per team with the super tiebreak counted as one game, for the rating formula. */
export function gamesTotal(s: Score): [number, number] {
  let a = 0;
  let b = 0;
  s.sets.forEach((set, i) => {
    if (i === 2) {
      if (set[0] > set[1]) a++;
      else b++;
    } else {
      a += set[0];
      b += set[1];
    }
  });
  return [a, b];
}

const CALLS = ['0', '15', '30', '40'];

export function pointsText(s: Score): [string, string] {
  if (s.mode !== 'game') return [String(s.points[0]), String(s.points[1])];
  return [CALLS[s.points[0]] ?? '40', CALLS[s.points[1]] ?? '40'];
}

export const scoreText = (s: Score): string => s.sets.map((x) => `${x[0]}-${x[1]}`).join(' ');
