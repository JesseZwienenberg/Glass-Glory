import { expect, test } from 'vitest';
import { WAYS, flawOf } from '../src/match/explain.ts';
import type { Aftermath, Weighed } from '../src/match/review.ts';
import { KINDS, Kind } from '../src/sim/contact.ts';

const names = { me: 0, names: ['You', 'Bea', 'Cas', 'Dee'] };
const ball = (value: number, after: Partial<Aftermath>): Weighed => ({
  choice: { contact: 2, shot: 'ground', risk: 'normal', tx: 0, ty: 7, px: 0, py: 0 }, value,
  after: { miss: 0, winner: 0, next: [0, 0], overhead: 0, volley: 0, glass: 0, comfort: 0.5, ...after },
});
const best = ball(0.8, { winner: 0.7, miss: 0.02, next: [0.14, 0.14] });
const say = (mine: Weighed): string | undefined => flawOf(mine, best, best.value - mine.value, names)?.text;

test('a miss is only the reason when it costs at least half of what was lost', () => {
  expect(say(ball(0.4, { miss: 0.4, next: [0.3, 0.3] }))).toBe('it misses 40% of the time');
  expect(say(ball(0.3, { miss: 0.12, next: [0.44, 0.44] }))).toBe('they reach it 88% of the time, the better one only 28%');
  expect(say(ball(0.3, { next: [0.5, 0.5] }))).toBe('they reach it almost every time, the better one only 28%');
});

test('a volley is only the reason when it happens in most points, and a name is only there when it is mostly them', () => {
  expect(say(ball(0.3, { next: [0.1, 0.9], volley: 0.8 }))).toBe('Dee is at the net and takes it out of the air');
  expect(say(ball(0.3, { next: [0.5, 0.5], volley: 0.8 }))).toBe('one of them is at the net and takes it out of the air');
  expect(say(ball(0.3, { next: [0.1, 0.9], volley: 0.18, glass: 0.78 }))).toBe('Dee can play it off the glass, and the better one is a winner 70% of the time');
});

test('says nothing when no single thing explains the loss', () => {
  expect(flawOf(ball(0.3, { next: [0.5, 0.5], volley: 0.3 }), ball(0.6, { next: [0.5, 0.5], volley: 0.25 }), 0.3, names)).toBeNull();
});

test('has words for every moment at which a ball can be taken', () => {
  expect(WAYS).toHaveLength(KINDS);
  expect(WAYS[Kind.Tap]).toBe('right behind the net');
  expect(WAYS.filter((w) => !w)).toHaveLength(1); // Only the serve has none.
});
