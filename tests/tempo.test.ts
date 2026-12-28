import { expect, test, vi } from 'vitest';

// The settings look at the phone when they are loaded.
vi.stubGlobal('matchMedia', () => ({ matches: false }));
const { TEMPOS, tempoOf } = await import('../src/app/settings.ts');

test('a speed that was saved before is still one of the speeds, and the order stays the same', () => {
  expect(tempoOf('slow')).toBe('slow');
  expect(tempoOf('normal')).toBe('normal');
  // The fastest one had another name.
  expect(tempoOf('real')).toBe('fast');
  expect(tempoOf(undefined)).toBe('normal');
  expect(tempoOf('toString')).toBe('normal');
  expect(TEMPOS.slow.speed).toBeLessThan(TEMPOS.normal.speed);
  expect(TEMPOS.normal.speed).toBeLessThan(TEMPOS.fast.speed);
});
