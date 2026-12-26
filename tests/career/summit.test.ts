import { describe, expect, it } from 'vitest';
import type { Page } from '../../src/career/desk.ts';
import { reachedTop, summitOf } from '../../src/career/summit.ts';
import type { Career, MatchRecord } from '../../src/career/types.ts';
import { followStory } from '../../src/story/follow.ts';
import { quickStep } from '../../tools/quick.ts';
import { start } from './helpers.ts';

const special = (levels: number[]): Page => ({ kind: 'special', mine: { levels } as never, line: '', changes: [] });

describe('reaching level 1', () => {
  it('has a page of its own, once and only then', () => {
    expect(reachedTop(special([1]))).toBe(true);
    expect(reachedTop(special([2, 1]))).toBe(true);
    expect(reachedTop(special([2]))).toBe(false);
    expect(reachedTop({ kind: 'top' })).toBe(false);
    expect(reachedTop(undefined)).toBe(false);
  });

  it('looks back on a whole career', () => {
    let c: Career = start(3);
    for (let i = 0; i < 3000 && c.bestLevel > 1; i++) c = quickStep(followStory(c), 0.66);
    expect(c.bestLevel).toBe(1);
    const s = summitOf(c);
    expect(s.won + s.lost).toBe(c.matches.length);
    expect(s.promotions).toBeGreaterThan(2);
    expect(s.lines.length).toBeGreaterThan(1);
    for (const line of s.lines) expect(line).not.toMatch(/undefined|NaN|\{/);
  });

  it('has little to say about a short one', () => {
    expect(summitOf(start())).toEqual({ won: 0, lost: 0, cups: 0, promotions: 0, lines: [] });
    const person = (id: string) => ({ id, name: `${id} Test`, rating: 2 });
    const m: MatchRecord = { week: 0, kind: 'league', partner: person('a'), opponents: [person('b'), person('c')], won: false, sets: [[3, 6], [2, 6]], rating: 8.4, change: 0.02 };
    const { lines } = summitOf({ ...start(), matches: [m, m, m] });
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain('lost your first match 3-6 2-6');
    expect(lines[1]).toContain('You never won.');
  });
});
