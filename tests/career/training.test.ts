import { describe, expect, test } from 'vitest';
import { MY_TRAITS } from '../../src/data/traits.ts';
import { NORMAL_CONDITIONS, physicsOf } from '../../src/sim/physics.ts';
import { ratingChange } from '../../src/sim/rating.ts';
import { makePlayer } from '../../src/sim/players.ts';
import { ATTRIBUTES, type Attributes } from '../../src/sim/types.ts';
import { chemistryOf, trueLevel } from '../../src/team/squad.ts';
import { clubOf, meIn, mySquad, withMe } from '../../src/career/clubs.ts';
import { conditionsOn, forecastOf } from '../../src/career/conditions.ts';
import { SESSION_SPECS, SPECIALS } from '../../src/career/content/training.ts';
import { opponentOf } from '../../src/career/day.ts';
import { ratingStory } from '../../src/career/rating.ts';
import { proofOf, receptive, specialOf, spendWeek } from '../../src/career/training.ts';
import { ME, SEASONS, SESSIONS, type Career, type Session, type WeekPlan } from '../../src/career/types.ts';
import { start } from './helpers.ts';

const lobOf = (c: Career): number => meIn(c).player.attributes.lob;

describe('a week', () => {
  const c = start();

  test('of training improves what it is for, costs energy and shows proof', () => {
    for (const session of SESSIONS) {
      const { career, report } = spendWeek(c, { kind: 'train', session });
      const main = SESSION_SPECS[session].trains[0]![0];
      expect(report.gains[0]!.attribute).toBe(main);
      expect(report.gains[0]!.to - report.gains[0]!.from).toBeGreaterThan(0.8);
      expect(career.fatigue).toBe(SESSION_SPECS[session].load);
      const proof = report.proof!;
      if (proof.kind === 'reach') expect(proof.after).toBeGreaterThan(proof.before);
      else expect(proof.after).toBeLessThan(proof.before);
    }
  });

  test('never touches the rating', () => {
    expect(meIn(spendWeek(c, { kind: 'train', session: 'lob' }).career).player.rating).toBe(8.4);
  });

  test('of rest, scouting or practice does what it says', () => {
    const tired = { ...c, fatigue: 0.8 };
    const rest = spendWeek(tired, { kind: 'rest' });
    expect(rest.career.fatigue).toBeLessThan(0.2);
    expect(rest.report.gains).toEqual([]);
    const scout = spendWeek(c, { kind: 'scout' });
    expect(scout.report.scouted).toHaveLength(opponentOf(c)!.squad.members.length);
    for (const id of scout.report.scouted) expect(scout.career.knowledge[id]).toBe(0.5);
    const mate = mySquad(c).members[0]!.player.id;
    const { career, report } = spendWeek(c, { kind: 'practise', with: mate });
    expect(report.chemistry!.to).toBeGreaterThan(report.chemistry!.from);
    expect(chemistryOf(mySquad(career), 'me', mate)).toBe(report.chemistry!.to);
  });

  test('gives less for what is already good, when tired, and among weaker players', () => {
    const set = (lob: number): Career => withMe(c, (m) => ({ ...m, player: { ...m.player, attributes: { ...m.player.attributes, lob } } }));
    const gain = (x: Career): number => lobOf(spendWeek(x, { kind: 'train', session: 'lob' }).career) - lobOf(x);
    expect(gain(set(60))).toBeLessThan(gain(set(55)));
    expect(gain(set(55))).toBeLessThan(gain(set(35)));
    const all = (by: number): Career => withMe(c, (m) => ({ ...m, player: { ...m.player, attributes: Object.fromEntries(ATTRIBUTES.map((k) => [k, m.player.attributes[k] + by])) as Attributes } }));
    expect(gain(all(20))).toBeLessThan(gain(all(0)));
    expect(gain({ ...set(40), fatigue: 0.8 })).toBeLessThan(gain(set(40)));
    const coach = { ...set(40), clubs: { ...c.clubs, [c.club]: { ...clubOf(c), coach: 'lob' as const } } };
    expect(receptive(coach, 'lob')).toBeGreaterThan(receptive({ ...coach, clubs: { ...c.clubs, [c.club]: { ...clubOf(c), coach: 'net' as const } } }, 'lob'));
  });

  test('before the tournament shows the best of the pool', () => {
    const { career, report } = spendWeek({ ...c, calendar: { ...c.calendar, week: 5 } }, { kind: 'scout' });
    expect(report.scouted).toHaveLength(20);
    for (const id of report.scouted) expect(career.knowledge[id]).toBe(0.3);
  });

  test('sometimes brings a tempting offer with a price', () => {
    let found = 0;
    for (let count = 0; count < 200; count++) {
      const at = { ...c, calendar: { ...c.calendar, count } };
      const s = specialOf(at);
      if (!s) {
        expect(() => spendWeek(at, { kind: 'special' })).toThrow();
        continue;
      }
      found++;
      const { career, report } = spendWeek(at, { kind: 'special' });
      expect(report.line).toBe(s.catch);
      expect(report.gains.length).toBeGreaterThan(0);
      expect(career.fatigue).toBeGreaterThanOrEqual(s.load);
    }
    expect(found).toBeGreaterThan(35);
    expect(found).toBeLessThan(90);
    for (const s of SPECIALS) expect(s.load >= 0.3 || s.effects.length > 0).toBe(true);
  });

  test('proves every attribute with a number that moves the right way', () => {
    const a = meIn(c).player.attributes;
    for (const k of ATTRIBUTES) {
      const p = proofOf(a, { ...a, [k]: a[k] + 3 }, k);
      expect(p.kind === 'reach' ? p.after - p.before : p.before - p.after).toBeGreaterThan(0);
    }
  });
});

describe('a plan', () => {
  /** Two years of weeks with nothing in between but the tiredness of a match. */
  const after = (plan: (c: Career, week: number) => WeekPlan): { mean: number; spread: number } => {
    let c = start();
    for (let i = 0; i < 48; i++) {
      c = spendWeek({ ...c, phase: 'week', day: null, calendar: { ...c.calendar, count: i } }, plan(c, i)).career;
      c = { ...c, fatigue: Math.min(1, c.fatigue + 0.1) };
    }
    const v = ATTRIBUTES.map((k) => meIn(c).player.attributes[k]);
    const mean = v.reduce((a, b) => a + b, 0) / v.length;
    return { mean, spread: Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / v.length) };
  };
  const main = (s: Session) => SESSION_SPECS[s].trains[0]![0];
  const least = (list: readonly Session[]) => (c: Career): WeekPlan => {
    const a = meIn(c).player.attributes;
    return { kind: 'train', session: [...list].sort((x, y) => a[main(x)] - a[main(y)])[0]! };
  };
  const resting = (every: number, plan: (c: Career) => WeekPlan) => (c: Career, week: number): WeekPlan => (week % every === every - 1 ? { kind: 'rest' } : plan(c));
  const begin = ATTRIBUTES.reduce((s, k) => s + meIn(start()).player.attributes[k], 0) / ATTRIBUTES.length;

  test('with rest in it beats training every week', () => {
    const never = after(least(SESSIONS)).mean - begin;
    expect(after(resting(4, least(SESSIONS))).mean - begin).toBeGreaterThan(never * 1.05);
    expect(after(resting(2, least(SESSIONS))).mean - begin).toBeLessThan(after(resting(4, least(SESSIONS))).mean - begin);
  });

  test('of a few favourites is about as good as patching the weakest, and makes another player', () => {
    const patch = after(resting(4, least(SESSIONS)));
    for (const list of [['smash', 'overhead', 'volley', 'legs', 'touch'], ['glass', 'lob', 'legs', 'reading', 'drive']] as const) {
      const plan = after(resting(4, least(list)));
      expect(plan.mean - begin).toBeGreaterThan(0.9 * (patch.mean - begin));
      expect(plan.spread - patch.spread).toBeGreaterThan(0.5 * (plan.mean - begin));
    }
  });

  test('takes everybody equally far, whatever they are known for, also when they need more points for a level', () => {
    const climb = MY_TRAITS.map((t) => {
      let c = withMe(start(), (m) => ({ ...m, player: makePlayer({ id: ME, rating: 5, traits: [t] }) }));
      const from = trueLevel(meIn(c).player);
      for (let i = 0; i < 48; i++) c = { ...spendWeek({ ...c, phase: 'week', day: null, fatigue: 0, calendar: { ...c.calendar, count: i } }, least(SESSIONS)(c)).career };
      return from - trueLevel(meIn(c).player);
    });
    expect(Math.min(...climb)).toBeGreaterThan(0.8 * Math.max(...climb));
  });

  test('never takes anybody past what is possible', () => {
    const top = withMe(start(), (m) => ({ ...m, player: { ...m.player, attributes: Object.fromEntries(ATTRIBUTES.map((k) => [k, 97])) as Attributes } }));
    const { report } = spendWeek(top, { kind: 'rest' });
    expect(report.gains.every((g) => g.to < g.from)).toBe(true);
    expect(report.proof).toBeNull();
  });
});

describe('the rating story', () => {
  const story = (us: [number, number], them: [number, number], won: boolean, sets: [number, number][]) =>
    ratingStory(us[0], won ? ratingChange(us, them, sets) : ratingChange(them, us, sets), won);

  test('explains why a narrow win earns nothing', () => {
    const s = story([6, 6], [7, 7], true, [[6, 4], [7, 6]]);
    expect(s.change).toBe(0);
    expect(s.lines.join(' ')).toContain('have to win by 6 games or more. You won by 3 games.');
  });

  test('never asks for more games than were won when there is something to earn', () => {
    for (let d = 0; d < 2; d += 0.01)
      for (const games of [3, 5, 7]) {
        const { change, lines } = story([5, 5], [5 + d, 5 + d], true, [[6, 0], [6, 12 - games]]);
        const asked = /at least (\d+) games?/.exec(lines[0]!);
        if (change < 0 && asked) expect(Number(asked[1])).toBeLessThanOrEqual(games);
      }
  });

  test('stops where the scale ends', () => {
    const s = story([0.02, 0.02], [0.02, 0.02], true, [[6, 0], [6, 0]]);
    expect(s.after).toBe(0);
    expect(s.change).toBeCloseTo(-0.02);
    expect(s.lines.at(-1)).toContain('scale ends');
  });

  test('has the right tone for other results', () => {
    expect(story([6, 6], [7, 7], true, [[6, 1], [6, 2]]).lines[0]).toContain('had to win by at least 6 games');
    expect(story([7, 7], [6, 6], true, [[6, 4], [6, 4]]).lines[0]).toContain('counts extra');
    expect(story([8, 8], [8, 8], true, [[6, 4], [6, 3]]).lines[0]).toContain('even match');
    expect(story([7, 7], [6, 6], false, [[6, 4], [7, 6]])).toMatchObject({ change: 0 });
    const upset = story([6, 6], [7, 7], false, [[6, 4], [6, 4]]);
    expect(upset.change).toBeGreaterThan(0);
    expect(upset.lines[0]).toContain('You were the favourites');
  });
});

describe('conditions', () => {
  const outside = { indoor: false, turfSpeed: 0, thrift: 0.5, exposed: 1 };

  test('follow the season and the court', () => {
    const many = (season: (typeof SEASONS)[number], court = outside) => Array.from({ length: 200 }, (_, i) => conditionsOn(court, season, i));
    const mean = (v: number[]): number => v.reduce((a, b) => a + b, 0) / v.length;
    expect(mean(many('winter').map((c) => c.temperature))).toBeLessThan(mean(many('summer').map((c) => c.temperature)) - 12);
    expect(mean(many('autumn').map((c) => c.damp))).toBeGreaterThan(mean(many('summer').map((c) => c.damp)) + 0.1);
    const wind = (court: typeof outside): number => mean(many('spring', court).map((c) => Math.hypot(c.windX, c.windY)));
    expect(wind(outside)).toBeGreaterThan(2);
    expect(wind({ ...outside, exposed: 0 })).toBeLessThan(1);
    for (const c of many('winter', { ...outside, indoor: true })) expect(c).toMatchObject({ windX: 0, windY: 0, damp: 0 });
  });

  test('are described by what they really do in the engine', () => {
    const base = physicsOf(NORMAL_CONDITIONS);
    const ph = (o: object) => physicsOf({ ...NORMAL_CONDITIONS, ...o });
    expect(ph({ temperature: 4 }).turfBounce).toBeLessThan(base.turfBounce);
    expect(ph({ temperature: 30 }).turfBounce).toBeGreaterThan(base.turfBounce);
    expect(ph({ damp: 0.7 }).glassGrip).toBeLessThan(base.glassGrip);
    expect(ph({ damp: 0.7 }).turfBounce).toBeLessThan(base.turfBounce);
    expect(ph({ turfSpeed: 0.8 }).turfGrip).toBeLessThan(base.turfGrip);
    expect(ph({ ballWear: 0.9 }).turfBounce).toBeLessThan(base.turfBounce);
    const f = forecastOf({ ...NORMAL_CONDITIONS, indoor: false, temperature: 4, windX: 6, damp: 0.4 });
    expect(f.title).toBe('Outdoors, 4 degrees, hard wind, damp');
    expect(f.notes.map((n) => n.id)).toEqual(['wind', 'cold', 'damp']);
    expect(forecastOf(NORMAL_CONDITIONS).notes[0]!.id).toBe('normal');
  });
});
