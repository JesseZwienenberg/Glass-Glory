import { describe, expect, test } from 'vitest';
import { RIVALS } from '../src/data/cast.ts';
import { FRIENDLY_LEVELS, USUAL, friendly } from '../src/match/friendly.ts';
import { tryOut } from '../src/match/tryout.ts';
import { autoMatch } from '../src/sim/match.ts';
import { ATTRIBUTES } from '../src/sim/types.ts';

const at = (level?: number, rivals = RIVALS[0]!) => friendly(rivals, ['counterpuncher'], 'balanced', 4, level).pairs.flatMap((p) => p.players);

describe('a friendly', () => {
  test('is played at the usual level when nothing was chosen', () => {
    expect(at()).toEqual(at(USUAL));
    expect(FRIENDLY_LEVELS.map((l) => l.level)).toContain(USUAL);
  });

  test('puts everybody at the level that was chosen, whoever is on the other side', () => {
    for (const r of RIVALS) for (const { level } of FRIENDLY_LEVELS) expect(at(level, r).map((p) => p.rating)).toEqual([level, level, level, level]);
  });

  // One test for every pair at every level, because together they can take longer than a test may.
  test.each([0, 4].flatMap((level) => RIVALS.map((r) => ({ level, id: r.id, r }))))('is an even match at level $level against $id', ({ level, r }) => {
    // Against tennis it is 53 in 100 at level 0, measured over 25,000 points. After 30 matches that can still come out as 54.7.
    const { won, played } = tryOut(friendly(r, [], 'balanced', 5, level), 0, level ? 30 : 60);
    expect(won / played).toBeGreaterThan(0.455);
    expect(won / played).toBeLessThan(0.545);
  });

  test('makes me better with every level, and leaves who I am alone', () => {
    const mean = (level: number): number => ATTRIBUTES.reduce((s, k) => s + at(level)[0]!.attributes[k], 0) / ATTRIBUTES.length;
    FRIENDLY_LEVELS.slice(1).forEach(({ level }, i) => expect(mean(level)).toBeGreaterThan(mean(FRIENDLY_LEVELS[i]!.level)));
    const { rating: _, attributes: __, ...me } = at(0)[0]!;
    expect(at(8)[0]).toMatchObject(me);
  });

  test('can be played to the end at every level', () => {
    for (const { level } of FRIENDLY_LEVELS) expect(autoMatch(friendly(RIVALS[3]!, ['smasher'], 'balanced', 9, level)).score.winner).not.toBeNull();
  });
});
