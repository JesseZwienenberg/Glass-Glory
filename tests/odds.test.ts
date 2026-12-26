import { describe, expect, it } from 'vitest';
import { chances } from '../src/app/odds.ts';

const width = (o: { low: number; high: number }): number => o.high - o.low;
const middle = (o: { low: number; high: number }): number => (o.high + o.low) / 2;
/** So many matches of 120 points, with this share of the points and of the matches. */
const after = (done: number, points: number, matches: number) => chances(0.5, { won: 120 * done * points, played: 120 * done, matchesWon: done * matches }, done);

describe('the chances on the start screen', () => {
  it('start wide and get narrower with every match', () => {
    const [none, some, many] = [0, 10, 200].map((n) => after(n, 0.5, 0.5));
    expect(width(none!)).toBeGreaterThan(width(some!));
    expect(width(some!)).toBeGreaterThan(width(many!));
    expect(width(many!)).toBe(10);
  });

  it('believe the matches more than the ratings', () => {
    expect(after(200, 0.45, 0.3).high).toBeLessThan(50);
    expect(after(200, 0.55, 0.7).low).toBeGreaterThan(50);
  });

  it('see that some pairs win the points that matter', () => {
    expect(middle(after(200, 0.5, 0.3))).toBeLessThan(middle(after(200, 0.5, 0.5)));
  });
});
