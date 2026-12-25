import { describe, expect, test } from 'vitest';
import { compare } from '../../src/match/review.ts';
import { plainChoice, withSpot } from '../../src/match/options.ts';
import { pointOf, positionOf, printOf, rallyAt } from '../../src/puzzles/position.ts';
import { SET } from '../../src/puzzles/set.ts';
import { weighAnswer } from '../../src/puzzles/worker.ts';
import { markOf } from '../../src/puzzles/types.ts';
import { aboutMe, whyNot, whyRight } from '../../src/puzzles/words.ts';

test('the same number always gives the same position', () => {
  expect(pointOf(12)).toEqual(pointOf(12));
  const p = positionOf(12, 2);
  expect(printOf(rallyAt(p))).toBe(printOf(rallyAt(positionOf(12, 2))));
  expect(printOf(rallyAt(p))).not.toBe(printOf(rallyAt(positionOf(12, 3))));
});

describe('the set', () => {
  test('still belongs to this engine; if not, run `npm run puzzles`', () => {
    const moved = SET.filter((p) => {
      try {
        return printOf(rallyAt(positionOf(p.seed, p.at))) !== p.print;
      } catch {
        return true;
      }
    });
    expect(moved.length).toBe(0);
  });

  test('asks me about a ball that is mine, with an answer I can play', () => {
    for (const p of SET) {
      const position = positionOf(p.seed, p.at);
      const r = rallyAt(position);
      expect(r.hitter).toBe(position.me);
      expect(r.contacts[p.best.contact]!.ok).toBe(true);
      expect(aboutMe(r, position.me)).toMatch(/^Level \d\. You: /);
    }
  });

  test('gives the answer full marks, and neither the tempting ball nor just pressing play', () => {
    for (const p of SET.filter((_, i) => i % Math.ceil(SET.length / 12) === 0)) {
      const position = positionOf(p.seed, p.at);
      const r = rallyAt(position);
      const best = withSpot(r, p.best);
      const right = weighAnswer({ position, mine: best, best: p.best, tempting: p.tempting });
      expect(markOf(right.loss, right.se, p.room)).toBe('solved');
      const names = { me: position.me, names: ['A', 'B', 'C', 'D'] };
      expect(whyRight(right.best, names)).toMatch(/\.$/);
      expect(whyNot(right.tempting!, right.best, names)).toMatch(/^Tempting: a /);
      for (const wrong of [withSpot(r, p.tempting), plainChoice(r)]) {
        const { gain, se } = compare(r, best, wrong, 3, 400);
        expect(markOf(gain, se, p.room)).not.toBe('solved');
      }
    }
  });
});
