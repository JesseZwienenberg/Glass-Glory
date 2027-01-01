/** The league: divisions, a pool of six, the table, and who goes up or down. */
import { hash, Rng } from '../sim/rng.ts';
import { gamesOf } from '../sim/score.ts';
import { DIVISIONS, MATCH_DAYS, POOL_SIZE } from './content/league.ts';
import type { Outcome, Pool, TableRow, Tie } from './types.ts';
import type { DayResult } from '../team/types.ts';

/** Average rating of a team that belongs in this division. */
export const divisionRating = (division: number): number => Math.max(0.9, 8.25 - 0.5 * division);

export const divisionLevel = (division: number): number => 8 - Math.floor(division / 2);

/** "8B" for the lowest division, "1A" for the highest. */
export const divisionName = (division: number): string => `${divisionLevel(division)}${division % 2 ? 'A' : 'B'}`;

/** Everybody meets everybody once, and home matches are spread as evenly as five match days allow. */
export function makePool(division: number, clubs: readonly string[], seed: number): Pool {
  if (clubs.length !== POOL_SIZE) throw new Error(`A pool has ${POOL_SIZE} teams`);
  const rng = new Rng(hash(seed, 211));
  const order = [...clubs];
  for (let i = order.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  // One team stays put while the others move around it.
  const [fixed, ...ring] = order as [string, ...string[]];
  const rounds = Array.from({ length: MATCH_DAYS }, (_, r) => {
    const at = (i: number): string => ring[(r + i) % ring.length]!;
    const ties: [string, string][] = [r % 2 ? [at(0), fixed] : [fixed, at(0)], [at(1), at(4)], [at(3), at(2)]];
    return ties.map(([home, away]): Tie => ({ home, away, result: null }));
  });
  return { division, clubs: [...clubs], rounds };
}

/** A day result as the league keeps it. `r` is seen from the home team. */
export function tieResult(r: DayResult): NonNullable<Tie['result']> {
  const sets: [number, number] = [0, 0];
  const games: [number, number] = [0, 0];
  for (const m of r.matches)
    m.sets.forEach(([a, b], i) => {
      sets[a > b ? 0 : 1]++;
      // A super tiebreak counts as one game, as in the rating.
      const [home, away] = gamesOf([a, b], i);
      games[0] += home;
      games[1] += away;
    });
  return { points: [r.points.us, r.points.them], matches: [r.matchesWon, 3 - r.matchesWon], sets, games };
}

/** The same result seen from the other side. */
export const turned = (r: NonNullable<Tie['result']>): NonNullable<Tie['result']> => ({
  points: [r.points[1], r.points[0]],
  matches: [r.matches[1], r.matches[0]],
  sets: [r.sets[1], r.sets[0]],
  games: [r.games[1], r.games[0]],
});

/** The table, best first: points, matches won, sets, games, and then who won the tie between them. */
export function tableOf(pool: Pool): TableRow[] {
  const rows = new Map(pool.clubs.map((club): [string, TableRow] => [club, { club, played: 0, points: 0, matches: 0, sets: 0, games: 0 }]));
  const beaten = new Set<string>();
  for (const tie of pool.rounds.flat()) {
    if (!tie.result) continue;
    const { points, matches, sets, games } = tie.result;
    ([tie.home, tie.away] as const).forEach((club, i) => {
      const row = rows.get(club)!;
      const o = 1 - i;
      row.played++;
      row.points += points[i]!;
      row.matches += matches[i]!;
      row.sets += sets[i]! - sets[o]!;
      row.games += games[i]! - games[o]!;
    });
    beaten.add(points[0] > points[1] ? `${tie.home}>${tie.away}` : `${tie.away}>${tie.home}`);
  }
  return [...rows.values()].sort(
    (a, b) =>
      b.points - a.points || b.matches - a.matches || b.sets - a.sets || b.games - a.games ||
      Number(beaten.has(`${b.club}>${a.club}`)) - Number(beaten.has(`${a.club}>${b.club}`)),
  );
}

/** Place in the table, from 1. */
export const placeOf = (pool: Pool, club: string): number => tableOf(pool).findIndex((r) => r.club === club) + 1;

/** The winner goes up and the last one goes down, as long as there is somewhere to go. */
export function outcomeOf(pool: Pool, place: number): Outcome {
  if (place === 1 && pool.division < DIVISIONS - 1) return 'promoted';
  if (place === pool.clubs.length && pool.division > 0) return 'relegated';
  return 'stayed';
}
