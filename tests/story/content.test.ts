import { describe, expect, test } from 'vitest';
import { EVENTS } from '../../src/content/events/index.ts';
import { AFTER_MIRROR } from '../../src/content/mirror.ts';
import { RIVALS } from '../../src/content/rivals.ts';
import { RIVAL_IDS, ROLES, type Ending, type EventSpec, type Outcome, type RivalId, type Role } from '../../src/story/types.ts';

const outcomesOf = (e: EventSpec): Outcome[] => e.choices.flatMap(({ result }) => ('good' in result ? [result.good, result.bad] : [result]));
const endingsOf = (e: EventSpec): Ending[] =>
  outcomesOf(e).flatMap((o) => [o, ...(o.promise ? [o.promise.kept, o.promise.broken, ...(o.promise.void ? [o.promise.void] : [])] : [])]);
const textsOf = (e: EventSpec): string[] => [
  e.title, e.text, ...e.choices.flatMap((x) => [x.label, x.hint]), ...endingsOf(e).map((x) => x.line),
  ...outcomesOf(e).flatMap((o) => [...(o.promise ? [o.promise.reminder] : []), ...(o.lasting ? [o.lasting.end] : [])]),
];
const ages = (id: EventSpec['rival']): boolean => RIVALS[id as RivalId]?.age !== undefined;
/** Which parts are filled. An event that follows from another one gets the people of that one too. */
const partsOf = (e: EventSpec): Role[] => {
  const own = ROLES.filter((r) => e[r]);
  const before = EVENTS.filter((x) => outcomesOf(x).some((o) => o.later?.event === e.id));
  return e.step ? [...own, ...ROLES.filter((r) => before.length > 0 && before.every((x) => x[r]))] : own;
};

describe('the events', () => {
  test('are at least forty besides those of the rivals, with an id of their own', () => {
    expect(EVENTS.filter((e) => e.theme !== 'rival').length).toBeGreaterThanOrEqual(40);
    expect(new Set(EVENTS.map((e) => e.id)).size).toBe(EVENTS.length);
  });

  test.each(EVENTS.map((e) => [e.id, e] as const))('%s: every choice matters, and people exist', (_, e) => {
    for (const o of outcomesOf(e)) expect(o.effects.length > 0 || o.promise !== undefined || o.later !== undefined || o.lasting !== undefined).toBe(true);
    // No two choices with the same result, or there is nothing to choose.
    const results = e.choices.map((x) => JSON.stringify('good' in x.result ? [x.result.good.effects, x.result.bad.effects] : [x.result.effects, x.result.promise, x.result.lasting]));
    expect(new Set(results).size).toBe(results.length);
    const parts: string[] = partsOf(e);
    const words = [...parts, 'us', 'opponents', 'coach', 'best', 'worst', 'level', 'degrees', ...(e.rival ? ['they', 'them', 'their', 'won', 'lost'] : []), ...(ages(e.rival) ? ['age'] : [])];
    for (const text of textsOf(e)) for (const [, word] of text.matchAll(/\{(\w+)\}/g)) expect(words).toContain(word);
    for (const x of [...endingsOf(e), ...outcomesOf(e).flatMap((o) => (o.lasting ? [o.lasting] : []))])
      for (const f of x.effects) {
        if ('who' in f) expect(['me', 'everybody', ...parts]).toContain(f.who);
        if (f.kind === 'chemistry') for (const who of [f.a, f.b]) expect(['me', ...parts]).toContain(who);
        if (f.kind === 'regard' || f.kind === 'join') expect(parts).toContain('rival');
      }
    for (const o of outcomesOf(e)) {
      if (o.promise) {
        // A promise is about this week's match day, so there has to be one.
        expect(e.needs?.includes('matchDay') || e.needs?.includes('derby') || e.needs?.includes('rivalNext') || e.rival === 'next').toBe(true);
        if (['starts', 'rests', 'withMe'].includes(o.promise.check)) expect(parts).toContain('mate');
        if (o.promise.check === 'beat') expect(o.promise.void).toBeDefined();
      }
      if (o.later) expect(EVENTS.find((x) => x.id === o.later!.event)?.step).toBe(true);
    }
  });

  test('that follow from another one can be reached', () => {
    const reached = new Set(EVENTS.flatMap(outcomesOf).flatMap((o) => o.later?.event ?? []));
    for (const e of EVENTS.filter((x) => x.step)) expect(reached).toContain(e.id);
  });

  test('are short enough to read on a phone', () => {
    for (const e of EVENTS) {
      expect(e.title.length, e.id).toBeLessThanOrEqual(40);
      expect(e.text.length, e.id).toBeLessThanOrEqual(250);
      for (const x of e.choices) {
        expect(x.label.length, x.label).toBeLessThanOrEqual(52);
        expect(x.hint.length, x.hint).toBeLessThanOrEqual(125);
      }
      for (const x of endingsOf(e)) expect(x.line.length, x.line).toBeLessThanOrEqual(150);
    }
  });
});

describe('the rivals', () => {
  test('have something to say and something that costs you', () => {
    expect(RIVAL_IDS.length).toBeGreaterThanOrEqual(4);
    for (const id of RIVAL_IDS) {
      const { words, joins, works, older, age } = RIVALS[id];
      if (older) expect(age).toBeLessThan(older.age);
      for (const list of [...Object.values(words), ...Object.values(older?.words ?? {})]) for (const line of list) for (const [, w] of line.matchAll(/\{(\w+)\}/g)) expect(['won', 'lost']).toContain(w);
      for (const w of [...works, ...(older?.works ?? [])]) expect(w).toContain('{what}');
      if (joins) expect(joins.catch.length).toBeGreaterThan(20);
    }
  });

  test('The Mirror is what was asked for: left, quick, strong overhead, and never sure', () => {
    const { side, shape } = RIVALS['rival-mirror'];
    expect(side).toBe('left');
    for (const k of ['speed', 'glass', 'overhead', 'smash'] as const) expect(shape![k]!).toBeGreaterThan(8);
    expect(shape!.composure!).toBeLessThan(-15);
    for (const e of Object.values(AFTER_MIRROR)) expect(e.effects.length).toBeGreaterThan(0);
  });
});
