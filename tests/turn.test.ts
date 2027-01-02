/** Which side of the picture is up, from how the phone is held. */
import { expect, test, vi } from 'vitest';

vi.stubGlobal('matchMedia', () => ({ matches: false }));
const { upOf } = await import('../src/app/turn.ts');

test('a phone that is held upright has the top of the picture up, also when it leans back', () => {
  for (const beta of [90, 70, 45, 30, 110]) expect(upOf(beta, 0, 0), `${beta}`).toBe(0);
});

test('on its side with an upright picture, the side that is up is known', () => {
  // The top of the phone to the left: its right side is up.
  for (const gamma of [-90, -60, -35]) expect(upOf(0, gamma, 0), `${gamma}`).toBe(1);
  for (const gamma of [89, 60, 35]) expect(upOf(5, gamma, 0), `${gamma}`).toBe(-1);
});

test('once the picture has turned along, its top is up again', () => {
  expect(upOf(0, -70, 90)).toBe(0);
  expect(upOf(0, 70, 270)).toBe(0);
  // And when the phone goes upright while the picture is on its side, a side of it is up.
  expect(upOf(80, 0, 90)).toBe(-1);
  expect(upOf(80, 0, 270)).toBe(1);
});

test('a phone on a table or halfway says nothing', () => {
  expect(upOf(0, 0, 0)).toBeNull();
  expect(upOf(12, -14, 0)).toBeNull();
  expect(upOf(45, -50, 0)).toBeNull();
});
