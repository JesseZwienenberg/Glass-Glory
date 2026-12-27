import { describe, expect, test } from 'vitest';
import { RIVALS } from '../src/data/cast.ts';
import { FRIENDLY_LEVELS, USUAL, friendly } from '../src/match/friendly.ts';
import { autoMatch } from '../src/sim/match.ts';
import { ATTRIBUTES } from '../src/sim/types.ts';

const at = (level?: number, rivals = RIVALS[0]!) => friendly(rivals, 'counterpuncher', 'balanced', 4, level).pairs.flatMap((p) => p.players);

describe('a friendly', () => {
  test('is played at the usual level when nothing was chosen', () => {
    expect(at()).toEqual(at(USUAL));
    expect(at().map((p) => p.rating)).toEqual([USUAL, 7.6, 8.1, 7.9]);
    expect(FRIENDLY_LEVELS.map((l) => l.level)).toContain(USUAL);
  });

  test('moves everybody to the level that was chosen, with the same gaps', () => {
    expect(at(4).map((p) => p.rating)).toEqual([4, 4, 4.5, 4.3]);
    for (const r of RIVALS)
      for (const { level } of FRIENDLY_LEVELS)
        for (const p of at(level, r)) {
          expect(Math.abs(p.rating - level)).toBeLessThanOrEqual(0.85);
          expect(p.rating).toBeGreaterThanOrEqual(0);
        }
  });

  test('makes me better with every level, and leaves who I am alone', () => {
    const mean = (level: number): number => ATTRIBUTES.reduce((s, k) => s + at(level)[0]!.attributes[k], 0) / ATTRIBUTES.length;
    FRIENDLY_LEVELS.slice(1).forEach(({ level }, i) => expect(mean(level)).toBeGreaterThan(mean(FRIENDLY_LEVELS[i]!.level)));
    const { rating: _, attributes: __, ...me } = at(0)[0]!;
    expect(at(8)[0]).toMatchObject(me);
  });

  test('can be played to the end at every level', () => {
    for (const { level } of FRIENDLY_LEVELS) expect(autoMatch(friendly(RIVALS[3]!, 'bomber', 'balanced', 9, level)).score.winner).not.toBeNull();
  });
});
