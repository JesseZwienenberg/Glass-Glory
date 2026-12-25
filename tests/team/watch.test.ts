import { describe, expect, test } from 'vitest';
import { filmOf } from '../../src/app/highlights.ts';
import { prepareMatch } from '../../src/team/day.ts';
import { distinct, findingsIn } from '../../src/team/facts.ts';
import { naiveLineUp } from '../../src/team/lineup.ts';
import type { Calls, PointFact } from '../../src/team/types.ts';
import { BenchMatch, MOMENTS_MAX, replayPoint } from '../../src/team/watch.ts';
import { dayOf } from './helpers.ts';

const day = dayOf(3);
const lineUp = naiveLineUp(day.us, day.me, day.absent);
const prepared = [0, 1, 2].map((i) => prepareMatch(day, lineUp, i));

/** Plays a whole match and answers every moment with option `pick`. */
function watch(i: number, pick: number): BenchMatch {
  const b = new BenchMatch(prepared[i]!);
  for (let m = b.play(); m; m = b.play()) b.answer(m.options[Math.min(pick, m.options.length - 1)]!.call);
  return b;
}

describe('watching from the bench', () => {
  test.each([0, 1, 2])('match %i has one or two moments with facts that are true', (i) => {
    const b = new BenchMatch(prepared[i]!);
    let moments = 0;
    for (let m = b.play(); m; m = b.play()) {
      moments++;
      expect(m.options.at(-1)!.call).toBeNull();
      expect(m.options.length).toBeGreaterThanOrEqual(3);
      expect(m.options.length).toBeLessThanOrEqual(4);
      expect(b.match.over).toBe(false);
      const target = m.options.find((o) => o.call?.tactic === 'targetOne');
      if (target) {
        const seat = 2 + target.call!.target!;
        const n = (by: number): number => b.facts.filter((f) => f.by === by && (f.how === 'mistake' || f.how === 'doubleFault')).length;
        expect(target.reason).toBe(`${b.names[seat]} has made ${n(seat)} mistakes, ${b.names[seat ^ 1]} ${n(seat ^ 1)}.`);
      }
      b.answer(null);
    }
    expect(moments).toBeGreaterThanOrEqual(1);
    expect(moments).toBeLessThanOrEqual(MOMENTS_MAX);
    expect(b.facts.length).toBe(b.match.score.played);
  });

  test('a shout changes the rest of the match and nothing before it', () => {
    const quiet = watch(0, 9);
    const loud = watch(0, 0);
    const first = quiet.facts.findIndex((f, k) => JSON.stringify(f) !== JSON.stringify(loud.facts[k]));
    expect(first).toBeGreaterThan(20);
    expect(loud.calls[0]).not.toBeNull();
  });

  test('comes back in the same place from the calls alone', () => {
    const whole = watch(1, 0);
    const calls = JSON.parse(JSON.stringify(whole.calls)) as Calls;
    const again = new BenchMatch(prepared[1]!, calls);
    again.play();
    expect(again.match.score).toEqual(whole.match.score);
    expect(again.story()).toEqual(whole.story());
  });

  test('highlights play back exactly, also after a shout and after saving', () => {
    for (const i of [0, 1, 2]) {
      const story = JSON.parse(JSON.stringify(watch(i, 0).story())) as ReturnType<BenchMatch['story']>;
      expect(story.headline).not.toBe('');
      expect(story.reasons.length).toBeGreaterThanOrEqual(1);
      expect(story.highlights.length).toBe(5);
      for (const h of story.highlights) {
        const r = replayPoint(prepared[i]!, h);
        expect(r.winner === 0).toBe(h.fact.won);
        expect(r.shots).toBe(h.fact.strokes);
        expect(r.history!.at(-1)!.hitter).toBe(h.fact.by);
      }
    }
  });
});

describe('what stands out', () => {
  const fact = (o: Partial<PointFact>): PointFact => ({
    number: 0, won: false, how: 'mistake', by: 0, shot: 'ground', atNet: false, victim: 0, lobbed: -1,
    shortLob: false, strokes: 6, leverage: 0.05, before: 0.5, after: 0.5, ...o,
  });

  test('finds the player who misses, and does not say it twice', () => {
    const facts = [
      ...Array.from({ length: 24 }, () => fact({})),
      ...Array.from({ length: 6 }, () => fact({ by: 1, victim: 1 })),
      ...Array.from({ length: 6 }, (_, i) => fact({ won: true, by: 2 + (i % 2), victim: 2 + (i % 2) })),
    ];
    const found = distinct(findingsIn(facts).filter((f) => f.helps === 1), 1, 3);
    expect(found[0]!.seat).toBe(0);
    expect(found.filter((f) => f.seat === 0).length).toBe(1);
  });

  test('sees who gets lobbed over', () => {
    const facts = Array.from({ length: 40 }, (_, i) =>
      i % 4 === 0
        ? fact({ how: 'winner', by: 2, shot: 'smash', victim: 1, lobbed: 1 })
        : fact({ won: i % 2 === 0, by: i % 4, victim: i % 4, how: 'mistake' }));
    const over = findingsIn(facts).find((f) => f.kind === 'lobbedOver')!;
    expect(over).toMatchObject({ helps: 1, seat: 1, n: 10 });
  });
});

describe('highlights on screen', () => {
  test('shows exactly the point that was played, also halfway a match', () => {
    const b = new BenchMatch(prepared[1]!);
    b.play();
    const from = b.facts.length;
    const list = b.highlightsFrom(0, 3);
    expect(list).toHaveLength(3);
    for (const h of list) {
      const film = filmOf(b.prepared, h);
      expect(film.strokes).toHaveLength(replayPoint(b.prepared, h).history!.length);
      expect(film.strokes.at(-1)!.hitter).toBe(h.fact.by);
      expect(b.scoreBefore(b.facts.indexOf(h.fact))).toEqual(h.state.score);
    }
    if (b.moment) b.answer(null);
    b.play();
    expect(b.highlightsFrom(from).every((h) => b.facts.indexOf(h.fact) >= from)).toBe(true);
  });
});
