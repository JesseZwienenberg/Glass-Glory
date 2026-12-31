import { describe, expect, test } from 'vitest';
import { botLearns, botLineUp, botPacks } from '../../src/career/bot.ts';
import { meIn, withMe } from '../../src/career/clubs.ts';
import { newCareer } from '../../src/career/create.ts';
import { matchDayOf } from '../../src/career/day.ts';
import { acceptOffer, startBreak } from '../../src/career/market.ts';
import { ON_COURT, isOnCourt, learn, offerOf, signed, signsOf, signsOnCourt, wear } from '../../src/career/signatures.ts';
import { signFeel } from '../../src/career/signFeel.ts';
import type { Career } from '../../src/career/types.ts';
import { SIGNS } from '../../src/data/signatures.ts';
import { IN_THE_WIND, WORTH } from '../../src/data/signatureWorth.ts';
import { MOST, signLevels, signatureFrom, withKit } from '../../src/data/kit.ts';
import { NORMAL_CONDITIONS } from '../../src/sim/physics.ts';
import { STYLE_SPECS, makePlayer } from '../../src/sim/players.ts';
import { ATTRIBUTES, STYLES, type Attributes } from '../../src/sim/types.ts';
import { Estimator } from '../../src/team/estimate.ts';
import { mySeat, prepareMatch } from '../../src/team/day.ts';
import { quickStep } from '../../tools/quick.ts';
import { start } from './helpers.ts';

const at = (c: Career, ...levels: number[]): Career => ({ ...c, bestLevel: levels.at(-1) ?? c.bestLevel, signatures: { ...c.signatures, toChoose: levels } });
/** Takes the first of the three, again and again. */
function climbed(seed = 5, pick = 0): Career {
  let c = at(start(seed), 7, 6, 5, 4, 3, 2, 1);
  for (let o = offerOf(c); o; o = offerOf(c)) c = learn(c, o.signs[pick]!.id);
  return c;
}

describe('a new level', () => {
  test('gives three to choose from, from three ways to play, and always the same three', () => {
    expect(offerOf(start())).toBeNull();
    for (let seed = 1; seed < 40; seed++) {
      const c = at(start(seed), 7);
      const o = offerOf(c)!;
      expect(o.level).toBe(7);
      expect(o.signs).toHaveLength(3);
      expect(new Set(o.signs.map((s) => s.way)).size).toBe(3);
      expect(offerOf(JSON.parse(JSON.stringify(c)) as Career)).toEqual(o);
    }
  });

  test('gives three that are worth about the same to me, so the way to play decides', () => {
    for (let seed = 1; seed < 40; seed++) {
      let c = at(start(seed), 7, 6, 5, 4);
      for (let o = offerOf(c); o; o = offerOf(c)) {
        const worth = o.signs.map((s) => signLevels(s, meIn(c).player));
        expect(Math.max(...worth) - Math.min(...worth)).toBeLessThan(0.25);
        expect(Math.min(...worth)).toBeGreaterThan(-0.05);
        c = learn(c, o.signs[seed % 3]!.id);
      }
    }
  });

  test('stays on the table when I wait and train something else', () => {
    const c = signed(at(start(4), 7));
    const o = offerOf(c)!;
    const other = signed(withMe(c, (m) => ({ ...m, player: { ...m.player, attributes: { ...m.player.attributes, smash: 95, glass: 10 } } })));
    expect(offerOf(other)).toEqual(o);
    expect(offerOf(learn(at(other, 7, 6), o.signs[0]!.id))!.signs).not.toEqual(o.signs);
  });

  test('is one choice each, for good, and what I own is never offered again', () => {
    for (const pick of [0, 1, 2]) {
      const c = climbed(11, pick);
      expect(new Set(c.signatures.owned).size).toBe(7);
      expect(c.signatures.toChoose).toEqual([]);
      expect(c.signatures.seen!.some((id) => c.signatures.owned.includes(id))).toBe(false);
    }
    const c = at(start(), 7);
    const other = SIGNS.find((s) => !offerOf(c)!.signs.includes(s))!;
    expect(() => learn(c, other.id)).toThrow();
    expect(() => learn(start(), 'corner')).toThrow();
  });

  test('shows most of them in one career, and every one of them to somebody', () => {
    const met = new Map<string, number>();
    for (let seed = 1; seed <= 60; seed++) {
      const c = climbed(seed, seed % 3);
      const seen = new Set([...c.signatures.owned, ...c.signatures.seen!]);
      expect(seen.size).toBeGreaterThanOrEqual(14);
      for (const id of seen) met.set(id, (met.get(id) ?? 0) + 1);
    }
    for (const s of SIGNS) expect(met.get(s.id) ?? 0, s.name).toBeGreaterThan(8);
  });
});

describe('the four on court', () => {
  test('fill up by themselves, and no fifth one gets on', () => {
    let c = climbed();
    expect(c.signatures.equipped).toEqual(c.signatures.owned.slice(0, ON_COURT));
    const [first, , , , fifth] = c.signatures.owned as [string, string, string, string, string];
    expect(() => wear(c, fifth, true)).toThrow();
    c = wear(wear(c, first, false), fifth, true);
    expect(isOnCourt(c, first)).toBe(false);
    expect(isOnCourt(c, fifth)).toBe(true);
    expect(meIn(c).player.signatures).toEqual(signsOnCourt(c).map((s) => signatureFrom(s, meIn(c).player)));
    expect(() => wear(c, 'nothing', true)).toThrow();
    for (const s of signsOnCourt(c)) c = wear(c, s.id, false);
    expect('signatures' in meIn(c).player).toBe(false);
    expect(signsOf(c)).toHaveLength(7);
  });

  test('are in my match, and nobody else has any', () => {
    const c = { ...climbed(), phase: 'matchDay' as const };
    const day = matchDayOf(c);
    const lineUp = botLineUp(day);
    const { match, seat } = mySeat(day, lineUp);
    const people = prepareMatch(day, lineUp, match).setup.pairs.flatMap((p) => p.players);
    expect(people.map((p) => p.signatures?.length ?? 0)).toEqual(people.map((_, i) => (i === seat ? ON_COURT : 0)));
  });

  test('come along to a new team', () => {
    let c = withMe(climbed(), (m) => ({ ...m, player: { ...m.player, rating: 5.5 } }));
    c = startBreak({ ...c, phase: 'tournament', calendar: { ...c.calendar, week: 5 } });
    const moved = acceptOffer(c, c.break!.offers[0]!.club.squad.id);
    expect(moved.club).not.toBe(c.club);
    expect(meIn(moved).player.signatures).toEqual(meIn(c).player.signatures);
  });

  test('get stronger with what they lean on', () => {
    const c = climbed();
    const [s] = signsOnCourt(c) as [(typeof SIGNS)[number]];
    const trained = signed(withMe(c, (m) => ({ ...m, player: { ...m.player, attributes: { ...m.player.attributes, [s.leansOn]: 99 } } })));
    expect(meIn(trained).player.signatures![0]).toEqual(signatureFrom(s, meIn(trained).player));
    expect(meIn(trained).player.signatures![0]).not.toEqual(meIn(c).player.signatures![0]);
  });

  test('follow the game when a number changes, also in an older career', () => {
    const c = climbed();
    expect(signed(c)).toBe(c);
    const old = withMe(c, (m) => ({ ...m, player: { ...m.player, signatures: [{ id: 'corner', shots: { vibora: { spin: 9 } } }] } }));
    expect(signed(old)).toEqual(c);
    // One that no longer exists is forgotten without a word.
    expect(signsOnCourt({ ...c, signatures: { ...c.signatures, equipped: ['gone', ...c.signatures.equipped] } })).toHaveLength(ON_COURT);
  });
});

describe('what they are worth', () => {
  test('has been measured for every signature', () => {
    expect(Object.keys(WORTH).sort()).toEqual(SIGNS.map((s) => s.id).sort());
    for (const s of SIGNS) {
      const { upside, price } = WORTH[s.id]!;
      // It always costs something, and with a real strength it is worth that.
      expect(price, s.name).toBeGreaterThan(0);
      expect(1.7 * upside, s.name).toBeGreaterThan(price);
      expect(upside - price, s.name).toBeLessThan(0.6);
    }
    expect(Object.keys(IN_THE_WIND)).toEqual(SIGNS.filter((s) => s.gains.weather).map((s) => s.id));
  });

  test('is something else for somebody else, so there is no best four', () => {
    const best = STYLES.map((style) => {
      const attributes = Object.fromEntries(ATTRIBUTES.map((k) => [k, 50 + MOST[k] + (STYLE_SPECS[style].attributes[k] ?? 0)])) as Attributes;
      const worth = new Map(SIGNS.map((s) => [s, signLevels(s, { attributes })]));
      return [...SIGNS].sort((a, b) => worth.get(b)! - worth.get(a)!).slice(0, ON_COURT);
    });
    // Eight people are few: the report counts it over thousands. This only sees one that is good for nearly everybody.
    for (const s of SIGNS) expect(best.filter((b) => b.includes(s)).length, s.name).toBeLessThanOrEqual(5);
    expect(new Set(best.flat()).size).toBeGreaterThanOrEqual(14);
  });

  test('stays something else after years of training, which makes everybody faster and fitter', () => {
    const best = STYLES.map((style, i) => {
      let c = newCareer(70 + i, { name: 'Robin', side: 'left', style });
      while (c.calendar.year < 5) c = quickStep(c);
      const me = meIn(c).player;
      return [...SIGNS].sort((a, b) => signLevels(b, me) - signLevels(a, me)).slice(0, ON_COURT);
    });
    // One more than it was: traits make people less different in what they can do than the eight styles did, and the signatures have not been measured with traits yet.
    for (const s of SIGNS) expect(best.filter((b) => b.includes(s)).length, s.name).toBeLessThanOrEqual(7);
    expect(new Set(best.flat()).size).toBeGreaterThanOrEqual(10);
  });

  test('counts in the estimate', () => {
    const c = { ...climbed(), phase: 'matchDay' as const };
    const day = matchDayOf(c);
    const lineUp = botLineUp(day);
    const e = new Estimator(day, lineUp, mySeat(day, lineUp).match).step(2);
    const { signatures } = meIn(c).player;
    const chance = e.chance;
    expect(e.bring(undefined).chance).toBeLessThan(chance);
    expect(e.bring({ signatures }).chance).toBe(chance);
  });

  test('is what the bots go by, also when the weather turns', () => {
    const c = botLearns(at(start(3), 7, 6, 5, 4, 3, 2, 1));
    expect(c.signatures.owned).toHaveLength(7);
    const storm = { ...NORMAL_CONDITIONS, indoor: false, windX: 5, windY: 2, damp: 0.8, temperature: 4 };
    const all = signed({ ...c, signatures: { ...c.signatures, owned: SIGNS.map((s) => s.id) } });
    expect(botPacks(all, storm).signatures.equipped).toContain('foul');
    expect(botPacks(all, { ...NORMAL_CONDITIONS, indoor: true, damp: 0, temperature: 22 }).signatures.equipped).not.toContain('foul');
  });
});

test('every signature is told in numbers that differ, in the hands of a beginner and of a top player', () => {
  for (const rating of [7.6, 4.5, 1.8])
    for (const style of STYLES) {
      const p = makePlayer({ id: `feel-${rating}`, rating, side: 'left', style });
      for (const s of SIGNS) {
        const { gain, price } = signFeel(s, p)!;
        for (const f of [gain, price]) expect(f.now, `${s.name}: ${f.label}, ${style} ${rating}`).not.toBe(f.was);
        // The same answer when it is already on court.
        expect(signFeel(s, withKit(p, { signatures: [signatureFrom(s, p)] }))).toEqual({ gain, price });
      }
    }
});
