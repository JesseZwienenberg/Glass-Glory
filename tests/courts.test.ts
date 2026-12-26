/** The places to play. */
import { describe, expect, test } from 'vitest';
import { COURTS, HOME_COURT, courtFor, courtOf } from '../src/data/courts.ts';

describe('the courts', () => {
  test('Padelcasa is the one you start with, also when the choice is unknown', () => {
    expect(courtOf(HOME_COURT).name).toBe('Padelcasa');
    expect(courtOf('something old').id).toBe(HOME_COURT);
  });

  test('indoors a match is always where I chose to play', () => {
    for (const c of COURTS) expect(courtFor(c.id, true)).toBe(c.id);
  });

  test('there is never wind or rain in a hall', () => {
    for (const c of COURTS) expect(courtOf(courtFor(c.id, false)).roof).not.toBe('always');
    expect(courtFor('padelcasa', false)).toBe('tch');
    expect(courtFor('floodlight', false)).toBe('floodlight');
  });
});
