import { describe, expect, test } from 'vitest';
import { NORMAL_CONDITIONS, physicsOf } from '../../src/sim/physics.ts';
import { ratingChange } from '../../src/sim/rating.ts';
import { ATTRIBUTES } from '../../src/sim/types.ts';
import { chemistryOf } from '../../src/team/squad.ts';
import { clubOf, meIn, mySquad, withMe } from '../../src/career/clubs.ts';
import { conditionsOn, forecastOf } from '../../src/career/conditions.ts';
import { SESSION_SPECS, SPECIALS } from '../../src/career/content/training.ts';
import { opponentOf } from '../../src/career/day.ts';
import { ratingStory } from '../../src/career/rating.ts';
import { proofOf, receptive, specialOf, spendWeek } from '../../src/career/training.ts';
import { SEASONS, SESSIONS, type Career } from '../../src/career/types.ts';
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
    expect(gain(set(50))).toBeLessThan(gain(set(40)));
    expect(gain(set(40))).toBeLessThan(gain(set(30)));
    expect(gain({ ...set(40), fatigue: 0.8 })).toBeLessThan(gain(set(40)));
    const coach = { ...set(40), clubs: { ...c.clubs, [c.club]: { ...clubOf(c), coach: 'lob' as const } } };
    expect(receptive(coach, 'lob')).toBeGreaterThan(receptive({ ...coach, clubs: { ...c.clubs, [c.club]: { ...clubOf(c), coach: 'net' as const } } }, 'lob'));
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

describe('the rating story', () => {
  const story = (us: [number, number], them: [number, number], won: boolean, sets: [number, number][]) =>
    ratingStory(us[0], won ? ratingChange(us, them, sets) : ratingChange(them, us, sets), won);

  test('explains why a narrow win earns nothing', () => {
    const s = story([6, 6], [7, 7], true, [[6, 4], [7, 6]]);
    expect(s.change).toBe(0);
    expect(s.lines.join(' ')).toContain('have to win by 6 games or more. You won by 3 games.');
  });

  test('has the right tone for other results', () => {
    expect(story([6, 6], [7, 7], true, [[6, 1], [6, 2]]).lines[0]).toContain('had to win by more than 5.1 games');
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
