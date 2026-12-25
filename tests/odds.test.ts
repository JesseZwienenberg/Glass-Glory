import { describe, expect, it } from 'vitest';
import { chances } from '../src/app/odds.ts';

const width = (o: { low: number; high: number }): number => o.high - o.low;

describe('the chances on the start screen', () => {
  it('start wide and get narrower with every match', () => {
    const [none, some, many] = [0, 1200, 24000].map((n) => chances(0.5, n / 2, n));
    expect(width(none!)).toBeGreaterThan(width(some!));
    expect(width(some!)).toBeGreaterThan(width(many!));
    expect(width(many!)).toBe(10);
  });

  it('believe the matches more than the ratings', () => {
    const o = chances(0.5, 24000 * 0.45, 24000);
    expect(o.high).toBeLessThan(50);
    expect(chances(0.5, 24000 * 0.55, 24000).low).toBeGreaterThan(50);
  });
});
