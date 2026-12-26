import { describe, expect, test } from 'vitest';
import { botPicks, botShops } from '../../src/career/bot.ts';
import { meIn, withMe } from '../../src/career/clubs.ts';
import { bookOwnMatch, matchDayOf } from '../../src/career/day.ts';
import { applyEffects } from '../../src/career/effects.ts';
import { acceptOffer, startBreak } from '../../src/career/market.ts';
import {
  NAME_LENGTH, SAME_JOB, SHELVES, VOUCHERS, bagOf, buy, earned, improve, inHand, nameOf, ownedOf, paintOf, personalise, racketFrom, racketNote, racketsOf,
  PRIZE_LEVEL, rearmed, shopOf, stepsOf, stepsOn, take, vouchersOf, weigh, workshopFor,
} from '../../src/career/rackets.ts';
import type { Career, CupResult, SeasonRecord } from '../../src/career/types.ts';
import { LOANER, MODELS, STEP, TRAITS, WEIGHTS, WEIGHT_SPECS, levelsIn, modelOf } from '../../src/data/rackets.ts';
import { conditionsOn } from '../../src/career/conditions.ts';
import { NORMAL_CONDITIONS, type Conditions } from '../../src/sim/physics.ts';
import { makePlayer } from '../../src/sim/players.ts';
import { tonight } from '../../src/sim/racket.ts';
import { STYLES } from '../../src/sim/types.ts';
import { prepareMatch, mySeat } from '../../src/team/day.ts';
import { botLineUp } from '../../src/career/bot.ts';
import { start } from './helpers.ts';

const sum = (s: Record<string, number>): number => Object.values(s).reduce((a, b) => a + b, 0);
const rich = (c: Career, vouchers = 1000): Career => applyEffects(c, [{ kind: 'vouchers', by: vouchers }]);
const season = (o: Partial<SeasonRecord>): SeasonRecord => ({
  year: 1, season: 'winter', club: 'c', clubName: 'C', division: 0, place: 3, outcome: 'stayed', won: 0, lost: 0, rating: 8, attributes: meIn(start()).player.attributes, ...o,
});
const cup = (reached: CupResult): SeasonRecord => season({ cup: { name: 'Cup', partner: { id: 'p', name: 'P', rating: 8 }, reached } });

function played(c: Career, won: boolean): Career {
  const p = (id: string) => makePlayer({ id, rating: 8, side: 'left' });
  return bookOwnMatch(c, { kind: 'tournament', partner: p('a'), opponents: [p('b'), p('d')], won, sets: won ? [[6, 1], [6, 1]] : [[1, 6], [1, 6]] }).career;
}

describe('the rackets', () => {
  test('are better on every higher shelf, and never better at everything than on their own shelf', () => {
    const on = (shelf: number) => MODELS.filter((m) => m.shelf === shelf && !m.prize);
    for (const shelf of [1, 2, 3]) {
      expect(on(shelf).map((m) => m.kind).sort()).toEqual(['allround', 'control', 'power']);
      for (const m of on(shelf)) {
        expect(sum(m.steps)).toBe(2 * shelf + 1);
        for (const other of on(shelf)) if (other !== m) expect(TRAITS.some((t) => other.steps[t] > m.steps[t])).toBe(true);
      }
    }
    expect(new Set(MODELS.map((m) => m.id)).size).toBe(MODELS.length);
    for (const w of WEIGHTS) expect(sum(WEIGHT_SPECS[w].steps)).toBe(0);
    for (const m of MODELS) expect(m.name.length).toBeLessThanOrEqual(NAME_LENGTH);
  });

  test('a new career starts with the loaner, which is no racket for the engine', () => {
    const c = start();
    expect(racketsOf(c).map((r) => r.model)).toEqual([LOANER]);
    expect(inHand(c).model).toBe(LOANER);
    expect(vouchersOf(c)).toBe(0);
    expect(rearmed(c)).toBe(c);
    expect('racket' in meIn(c).player).toBe(false);
  });

  test('vouchers come from matches, cups and going up, also those of long ago', () => {
    let c = start();
    c = played(played(c, true), false);
    expect(vouchersOf(c)).toBe(2 * VOUCHERS.match + VOUCHERS.won);
    c = { ...c, seasons: [cup('quarter'), cup('semi'), cup('won'), season({ outcome: 'promoted' })] };
    expect(earned(c)).toBe(3 + 0 + 2 + 8 + 6);
    expect(vouchersOf(applyEffects(c, [{ kind: 'vouchers', by: -100 }]))).toBe(0);
  });

  test('the shop asks for vouchers and for a level', () => {
    const c = start();
    expect(() => buy(c, 'brick')).toThrow();
    const r = rich(c);
    expect(shopOf(r).filter((o) => !o.locked).map((o) => o.model.shelf)).toEqual([1, 1, 1]);
    expect(() => buy(r, 'spine')).toThrow();
    const good = { ...r, bestLevel: SHELVES[3].level };
    expect(shopOf(good).filter((o) => !o.locked)).toHaveLength(9);
    const bought = buy(good, 'spine');
    expect(vouchersOf(bought)).toBe(1000 - SHELVES[3].price);
    expect(() => buy(bought, 'spine')).toThrow();
    expect(shopOf(bought).some((o) => o.model.id === 'spine')).toBe(false);
  });

  test('the prize is for who wins a tournament and is good enough for it, and costs nothing', () => {
    const c = start();
    expect(shopOf(rich(c)).find((o) => o.model.prize)!.locked).toBeTruthy();
    const early = { ...c, seasons: [cup('won')] };
    expect(shopOf(early).find((o) => o.model.prize)!.locked).toBe(`From level ${PRIZE_LEVEL}`);
    expect(shopOf({ ...c, bestLevel: PRIZE_LEVEL }).find((o) => o.model.prize)!.locked).toBe('Win a tournament');
    const champion = { ...early, bestLevel: PRIZE_LEVEL };
    const has = vouchersOf(champion);
    expect(vouchersOf(buy(champion, 'prize'))).toBe(has);
  });

  test('a new racket is in hand at once, and in the match', () => {
    let c = buy(rich(start()), 'brick');
    const racket = racketFrom(ownedOf(c, 'brick')!)!;
    expect(racket.power).toBeCloseTo(modelOf('brick').steps.power * STEP.power);
    expect(meIn(c).player.racket).toEqual(racket);
    c = { ...c, phase: 'matchDay' };
    const day = matchDayOf(c);
    const lineUp = botLineUp(day);
    const { match, seat } = mySeat(day, lineUp);
    const people = prepareMatch(day, lineUp, match).setup.pairs.flatMap((p) => p.players);
    expect(people.map((p) => p.racket)).toEqual(people.map((_, i) => (i === seat ? racket : undefined)));
    expect('racket' in meIn(take(c, LOANER)).player).toBe(false);
  });

  test('comes along to a new team', () => {
    let c = buy(rich(start()), 'faithful');
    c = withMe(c, (m) => ({ ...m, player: { ...m.player, rating: 5.5 } }));
    c = startBreak({ ...c, phase: 'tournament', calendar: { ...c.calendar, week: 5 } });
    const moved = acceptOffer(c, c.break!.offers[0]!.club.squad.id);
    expect(moved.club).not.toBe(c.club);
    expect(meIn(moved).player.racket).toEqual(meIn(c).player.racket);
  });

  test('the weights trade power for the rest, and every racket remembers its own', () => {
    let c = buy(buy(rich(start()), 'brick'), 'faithful');
    c = weigh(c, 'faithful', 'head');
    expect(stepsOf(inHand(c)).power).toBe(modelOf('faithful').steps.power + WEIGHT_SPECS.head.steps.power);
    expect(meIn(c).player.racket).toEqual(racketFrom(inHand(c)));
    expect(ownedOf(take(c, 'brick'), 'brick')!.weight).toBe('even');
    expect(inHand(take(take(c, 'brick'), 'faithful')).weight).toBe('head');
    expect(() => weigh(c, LOANER, 'head')).toThrow();
  });

  test('the workshop does three jobs, the same one twice at most', () => {
    let c = buy(rich(start()), 'brick');
    const prices: number[] = [];
    for (const job of ['power', 'power', 'control'] as const) {
      prices.push(workshopFor(c, inHand(c)).price!);
      c = improve(c, 'brick', job);
    }
    expect(prices).toEqual([...SHELVES[1].jobs]);
    const { power, control, sweet } = modelOf('brick').steps;
    expect(stepsOf(inHand(c))).toEqual({ power: power + 2, control: control + 1, sweet });
    expect(workshopFor(c, inHand(c))).toEqual({ price: null, affordable: false, open: [] });
    expect(() => improve(c, 'brick', 'sweet')).toThrow();
    let d = buy(rich(start()), 'brick');
    for (let i = 0; i < SAME_JOB; i++) d = improve(d, 'brick', 'power');
    expect(() => improve(d, 'brick', 'power')).toThrow();
    const poor = { ...d, bag: { ...bagOf(d), given: 0 } };
    expect(() => improve(poor, 'brick', 'sweet')).toThrow();
  });

  test('can have a name and a colour of their own, and get the old ones back', () => {
    const c = buy(rich(start()), 'brick');
    const mine = personalise(c, 'brick', { name: `  ${'x'.repeat(40)}`, paint: '#59e0ff' });
    expect(nameOf(inHand(mine))).toBe('x'.repeat(NAME_LENGTH));
    expect(paintOf(inHand(mine))).toBe('#59e0ff');
    const back = personalise(mine, 'brick', { name: ' ', paint: modelOf('brick').face });
    expect(inHand(back)).toEqual(inHand(c));
    expect(meIn(mine).player.racket).toEqual(meIn(c).player.racket);
  });

  test('a career is up to date again after the numbers of a racket have changed', () => {
    const c = buy(rich(start()), 'brick');
    const squad = c.clubs[c.club]!.squad;
    const old = { ...c, clubs: { ...c.clubs, [c.club]: { ...c.clubs[c.club]!, squad: { ...squad, members: squad.members.map((m) => (m.player.racket ? { ...m, player: { ...m.player, racket: { id: 'brick', power: 9, control: 9, sweet: 9 } } } : m)) } } } };
    expect(rearmed(old)).toEqual(c);
  });

  const evening = (o: object) => ({ ...NORMAL_CONDITIONS, ...o });
  const HOT = evening({ temperature: 32, ballWear: 0 });
  const WET = evening({ indoor: false, temperature: 9, damp: 0.9 });
  const WINDY = evening({ indoor: false, windX: 4, windY: 2, temperature: 7, damp: 0.3 });

  test('the evening decides what a racket is worth', () => {
    expect(tonight(HOT).power).toBeGreaterThan(1.2);
    expect(tonight(WET).power).toBeLessThan(0.6);
    expect(tonight(WET).control).toBe(0.2);
    expect(tonight(WINDY).sweet).toBeGreaterThan(1.4);
    expect(racketNote(HOT)).toMatch(/power pays/);
    expect(racketNote(WET)).toMatch(/sweet spot.*dead/);
    expect(racketNote(evening({}))).toMatch(/control/);
    expect(stepsOn(modelOf('print').steps, WET).control).toBeLessThan(3);
  });

  test('everybody has a reason to own two of the best, whatever their style', () => {
    const courts = Object.values(start().clubs).map((x) => x.court);
    const seasons = ['winter', 'spring', 'summer', 'autumn'] as const;
    const evenings = Array.from({ length: 400 }, (_, i) => tonight(conditionsOn(courts[i % courts.length]!, seasons[i % 4]!, i)));
    for (const shelf of [1, 2, 3]) for (const style of STYLES) {
      const models = MODELS.filter((m) => m.shelf === shelf && !m.prize);
      const best = evenings.map((e) => models.reduce((a, b) => (levelsIn(b.steps, style, e) > levelsIn(a.steps, style, e) ? b : a)).kind);
      const often = models.filter((m) => best.filter((k) => k === m.kind).length >= 0.2 * evenings.length);
      expect(often.length, `${style}, shelf ${shelf}`).toBeGreaterThanOrEqual(2);
      // And nobody pays for a racket that is worse than the loaner most of the time.
      for (const m of models) expect(levelsIn(m.steps, style)).toBeGreaterThan(0);
    }
  });

  test('bots buy what suits them, and take what suits the evening', () => {
    const wall = withMe(start(), (m) => ({ ...m, player: { ...m.player, style: 'wall' } }));
    const c = botShops(rich({ ...wall, bestLevel: 4 }));
    expect(new Set(racketsOf(c).filter((r) => modelOf(r.model).shelf === 3).map((r) => modelOf(r.model).kind)).size).toBe(3);
    const kind = (o: Conditions) => modelOf(inHand(botPicks(c, o)).model).kind;
    expect(kind(WET)).toBe('allround');
    expect(kind(WINDY)).toBe('allround');
    expect(kind(evening({}))).toBe('control');
    const bomber = withMe(c, (m) => ({ ...m, player: { ...m.player, style: 'bomber' } }));
    expect(modelOf(inHand(botPicks(bomber, HOT)).model).kind).toBe('power');
  });
});
