import { describe, expect, test } from 'vitest';
import { USUAL_FORMAT, addPoint, advantageOf, currentServer, deciderOf, deuceOf, endsSwapped, gamesTotal, minPointsToEnd, newScore, pointsText, servesFromRight, wasSuper, type Format, type Score } from '../src/sim/score.ts';
import { Rng } from '../src/sim/rng.ts';

const play = (s: Score, points: string): Score => {
  for (const c of points) addPoint(s, c === 'a' ? 0 : 1);
  return s;
};
const games = (s: Score, list: string): Score => play(s, [...list].map((c) => c.repeat(4)).join(''));

describe('deuce', () => {
  const at = (deuce: Format['deuce'], points: string): Score => play(newScore([0, 2, 1, 3], { deuce, third: 'set' }), points);

  test('a star point: advantage twice, and the third deuce decides', () => {
    const s = at('star', 'aaabbb');
    expect([deuceOf(s), deciderOf(s), pointsText(s)]).toEqual([1, null, ['40', '40']]);
    addPoint(s, 0);
    expect([deuceOf(s), advantageOf(s), pointsText(s)]).toEqual([0, 0, ['Ad', '40']]);
    addPoint(s, 1);
    expect([deuceOf(s), deciderOf(s), pointsText(s)]).toEqual([2, null, ['40', '40']]);
    addPoint(s, 1);
    expect([advantageOf(s), pointsText(s)]).toEqual([1, ['40', 'Ad']]);
    addPoint(s, 0);
    expect([deuceOf(s), deciderOf(s), pointsText(s)]).toEqual([0, 'star', ['40', '40']]);
    expect(s.games).toEqual([0, 0]);
    addPoint(s, 1);
    expect(s.games).toEqual([0, 1]);
    expect(s.points).toEqual([0, 0]);
  });

  test('two points in a row win the game before that', () => {
    expect(at('star', 'aaabbbaa').games).toEqual([1, 0]);
    expect(at('star', 'aaabbbabbb').games).toEqual([0, 1]);
  });

  test('without a deciding point it goes on until somebody is two ahead', () => {
    const s = at('advantage', 'aaabbb' + 'ab'.repeat(9));
    expect(s.games).toEqual([0, 0]);
    expect([deuceOf(s), deciderOf(s), pointsText(s)]).toEqual([10, null, ['40', '40']]);
    expect(play(s, 'bb').games).toEqual([0, 1]);
  });

  test('40-30 is a game point and no advantage, and a tiebreak knows no deuce', () => {
    expect([advantageOf(at('star', 'aaabb')), pointsText(at('star', 'aaabb'))]).toEqual([null, ['40', '30']]);
    expect(at('star', 'aaabba').games).toEqual([1, 0]);
    const s = games(newScore([0, 2, 1, 3], USUAL_FORMAT), 'abababababab');
    play(s, 'aaabbb');
    expect([s.mode, deuceOf(s), deciderOf(s), pointsText(s)]).toEqual(['tiebreak', 0, null, ['3', '3']]);
  });
});

describe('games and sets', () => {
  test('four straight points win a game', () => {
    const s = play(newScore(), 'aaaa');
    expect(s.games).toEqual([1, 0]);
    expect(s.points).toEqual([0, 0]);
  });

  test('deuce is one golden point, in a score from before there was a choice', () => {
    const s = play(newScore(), 'aaabbb');
    expect(deciderOf(s)).toBe('golden');
    expect(deuceOf(s)).toBe(0);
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

  test('or a whole third set, with a tiebreak at 6-6', () => {
    const s = games(newScore([0, 2, 1, 3], { deuce: 'golden', third: 'set' }), 'aaaaaabbbbbb');
    expect(s.mode).toBe('game');
    expect(s.winner).toBeNull();
    games(s, 'aaaaabbbbbba');
    expect(s.mode).toBe('tiebreak');
    play(s, 'bbbbbbb');
    expect(s.winner).toBe(1);
    expect(s.sets).toEqual([[6, 0], [0, 6], [6, 7]]);
    expect(wasSuper(s.sets[2]!)).toBe(false);
    // Every game of it counts, where a super tiebreak is one game.
    expect(gamesTotal(s)).toEqual([12, 13]);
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

  /** After which games of a set the pairs change ends. */
  function changes(s: Score, list: string): number[] {
    const out: number[] = [];
    [...list].forEach((g, i) => {
      const was = endsSwapped(s);
      if (endsSwapped(games(s, g)) !== was) out.push(i + 1);
    });
    return out;
  }

  test('ends change after every odd game of a set, and the next set starts counting again', () => {
    const even = newScore();
    expect(changes(even, 'ababaaaa')).toEqual([1, 3, 5, 7]);
    expect(even.sets).toEqual([[6, 2]]);
    // After a set of eight games they stay, and change after the first game of the next one.
    expect(changes(even, 'babb')).toEqual([1, 3]);
    // After a set of nine they change, and again one game later.
    const odd = newScore();
    expect(changes(odd, 'abababaaa')).toEqual([1, 3, 5, 7, 9]);
    expect(odd.sets).toEqual([[6, 3]]);
    expect(changes(odd, 'babb')).toEqual([1, 3]);
  });

  test('ends change every six points of a tiebreak, and once after it', () => {
    /** Points of a tiebreak after which they change ends, for the winner of every point. */
    const during = (s: Score, list: string): number[] => {
      const out: number[] = [];
      [...list].forEach((c, i) => {
        const was = endsSwapped(s);
        play(s, c);
        if (endsSwapped(s) !== was) out.push(i + 1);
      });
      return out;
    };
    for (const [list, at] of [['aaaaaaa', [6, 7]], ['ababababaaa', [6, 11]], ['ababababababaa', [6, 12, 14]], ['abababababaa', [6, 12]]] as const) {
      const s = games(newScore(), 'abababababab');
      expect(s.mode).toBe('tiebreak');
      expect(during(s, list)).toEqual(at);
      expect(s.sets.length).toBe(1);
      // The next set starts like every other.
      expect(changes(s, 'aba')).toEqual([1, 3]);
    }
    const s = games(newScore(), 'aaaaaabbbbbb');
    expect(s.mode).toBe('super');
    expect(during(s, 'abababababababab')).toEqual([6, 12]);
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
