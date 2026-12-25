import { describe, expect, test } from 'vitest';
import { addPoint, currentServer, endsSwapped, gamesTotal, isGoldenPoint, minPointsToEnd, newScore, servesFromRight, type Score } from '../src/sim/score.ts';
import { Rng } from '../src/sim/rng.ts';

const play = (s: Score, points: string): Score => {
  for (const c of points) addPoint(s, c === 'a' ? 0 : 1);
  return s;
};
const games = (s: Score, list: string): Score => play(s, [...list].map((c) => c.repeat(4)).join(''));

describe('games and sets', () => {
  test('four straight points win a game', () => {
    const s = play(newScore(), 'aaaa');
    expect(s.games).toEqual([1, 0]);
    expect(s.points).toEqual([0, 0]);
  });

  test('deuce is one golden point', () => {
    const s = play(newScore(), 'aaabbb');
    expect(isGoldenPoint(s)).toBe(true);
    addPoint(s, 1);
    expect(s.games).toEqual([0, 1]);
  });

  test('a set needs six games with two between them', () => {
    const s = games(newScore(), 'aaaaabbbbba');
    expect(s.sets).toEqual([]);
    expect(s.games).toEqual([6, 5]);
    games(s, 'a');
    expect(s.sets).toEqual([[7, 5]]);
  });

  test('6-6 is a tiebreak to seven, win by two', () => {
    const s = games(newScore(), 'aaaaabbbbbba');
    expect(s.mode).toBe('tiebreak');
    play(s, 'aaaaaabbbbbb');
    expect(s.mode).toBe('tiebreak');
    play(s, 'ab');
    expect(s.sets).toEqual([]);
    play(s, 'aa');
    expect(s.sets).toEqual([[7, 6]]);
    expect(s.mode).toBe('game');
  });

  test('one set all is a super tiebreak to ten, win by two', () => {
    const s = games(newScore(), 'aaaaaabbbbbb');
    expect(s.mode).toBe('super');
    play(s, 'aaaaaaaaabbbbbbbbb');
    expect(s.winner).toBeNull();
    play(s, 'a');
    expect(s.winner).toBeNull();
    play(s, 'a');
    expect(s.winner).toBe(0);
    expect(s.sets[2]).toEqual([11, 9]);
    expect(gamesTotal(s)).toEqual([7, 6]);
  });

  test('two sets win the match and later points change nothing', () => {
    const s = games(newScore(), 'bbbbbbbbbbbb');
    expect(s.winner).toBe(1);
    expect(s.played).toBe(48);
    addPoint(s, 0);
    expect(s.played).toBe(48);
  });
});

describe('serving', () => {
  test('all four players serve in turn', () => {
    const s = newScore([0, 2, 1, 3]);
    const servers: number[] = [];
    for (let i = 0; i < 5; i++) {
      servers.push(currentServer(s));
      games(s, i % 2 ? 'b' : 'a');
    }
    expect(servers).toEqual([0, 2, 1, 3, 0]);
  });

  test('a tiebreak goes one serve, then two each, and the receivers open the next set', () => {
    const s = games(newScore([0, 2, 1, 3]), 'aaaaabbbbbba');
    const servers: number[] = [];
    for (const c of 'ababababab') {
      servers.push(currentServer(s));
      play(s, c);
    }
    expect(servers).toEqual([0, 2, 2, 1, 1, 3, 3, 0, 0, 2]);
    play(s, 'aa');
    expect(s.sets.length).toBe(1);
    expect(currentServer(s)).toBe(2);
  });

  test('the side alternates every point', () => {
    const s = newScore();
    expect(servesFromRight(s)).toBe(true);
    addPoint(s, 0);
    expect(servesFromRight(s)).toBe(false);
  });

  test('ends change after odd games', () => {
    const s = newScore();
    const seen = [endsSwapped(s)];
    for (const g of 'abab') seen.push(endsSwapped(games(s, g)));
    expect(seen).toEqual([false, true, true, false, false]);
  });
});

test('the shortest way to finish is counted in points', () => {
  expect(minPointsToEnd(newScore())).toBe(48);
  expect(minPointsToEnd(games(newScore(), 'aaaaaaaaaaa'))).toBe(4);
});

test('random matches always end with a legal score', () => {
  const rng = new Rng(4);
  for (let i = 0; i < 300; i++) {
    const s = newScore();
    while (s.winner === null) addPoint(s, rng.next() < 0.5 ? 0 : 1);
    for (const [k, set] of s.sets.entries()) {
      const hi = Math.max(...set);
      const lo = Math.min(...set);
      if (k === 2) expect(hi === 10 ? lo <= 8 : hi > 10 && hi - lo === 2).toBe(true);
      else expect((hi === 6 && lo <= 4) || (hi === 7 && (lo === 5 || lo === 6))).toBe(true);
    }
  }
});
