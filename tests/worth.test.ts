import { describe, expect, test } from 'vitest';
import { finishOf, type Film } from '../src/match/film.ts';
import { Session, newSave, type QuickPoint } from '../src/match/session.ts';
import { momentsOf } from '../src/match/replay.ts';
import { montageOf } from '../src/match/story.ts';
import { Restraint } from '../src/match/tricks.ts';
import { WATCH, isSave, worthOf } from '../src/match/worth.ts';
import type { MatchSetup } from '../src/sim/match.ts';
import { makePlayer } from '../src/sim/players.ts';
import { setupFor, stepOn } from './helpers.ts';

const names = { me: 0, names: ['You', 'Bea', 'Cas', 'Dee'] };
const MISTAKES = ['net', 'long', 'wide', 'doubleFault', 'cage'];

/** The points between the key points of a match, stretch by stretch. */
function stretches(setup: MatchSetup): QuickPoint[][] {
  const out: QuickPoint[][] = [];
  const s = new Session(newSave(setup, 0));
  for (;;) {
    const quick = s.skip();
    if (quick.length) out.push(quick);
    if (s.over) return out;
    s.begin();
    while (stepOn(s));
    s.finish();
  }
}
const at = (rating: number, seed: number): MatchSetup => {
  const setup = setupFor(seed);
  const pairs = setup.pairs.map((p) => ({ ...p, players: p.players.map((q) => makePlayer({ id: q.id, name: q.name, rating, side: q.side })) }));
  return { ...setup, pairs: pairs as unknown as MatchSetup['pairs'] };
};
const evening = [1, 2, 3].flatMap((seed) => [5, 8.5].map((rating) => ({ rating, list: stretches(at(rating, seed)) })));
const all = evening.flatMap((m) => m.list);

describe('what is worth watching between the points I play', () => {
  test('the best point, or none when nothing happened', () => {
    for (const quick of all) {
      const { show } = montageOf(quick, names);
      const worth = quick.map((p) => worthOf(p.film, false).value);
      if (quick.some((p) => momentsOf(p.film, false).length)) continue;
      const top = Math.max(...worth);
      if (top < WATCH) expect(show).toBe(-1);
      else expect(worth[show]).toBe(top);
    }
  });

  test('a point with something in it that gets a replay is always the one, and that is part of what comes by', () => {
    const masters = [4, 5, 6, 7].flatMap((seed) => stretches(at(0, seed)));
    const have = masters.filter((quick) => quick.some((p) => momentsOf(p.film).length));
    expect(have.length).toBeGreaterThan(2);
    for (const quick of have) {
      const { show, from } = montageOf(quick, names, [], true);
      const { film } = quick[show]!;
      const moments = momentsOf(film);
      expect(moments.length).toBeGreaterThan(0);
      if (moments[0]!.stroke > film.strokes.length - 8) expect(from).toBeLessThan(Math.max(1, moments[0]!.stroke));
    }
    // One that is not going to be seen does not count.
    const { film } = all.flat().find((p) => !momentsOf(p.film).length && p.film.strokes.length > 2)!;
    film.strokes.at(-2)!.trick = 'under';
    expect([momentsOf(film, false).length, momentsOf(film, true).length]).toEqual([0, 1]);
    film.strokes.at(-2)!.trick = null;
  });

  test('never somebody who just hits the ball into the net', () => {
    for (const p of all.flat()) {
      const { strokes } = p.film;
      if (!MISTAKES.includes(finishOf(p.film)) || worthOf(p.film, false).value < WATCH) continue;
      // Then a lot has happened before it, and not only in the part that nobody sees.
      expect(strokes.length).toBeGreaterThan(8);
      expect(strokes.filter((_, i) => i > strokes.length - 8 && isSave(p.film, i)).length).toBeGreaterThan(1);
    }
  });

  test('what is special depends on who plays', () => {
    const list = evening.filter((m) => m.rating === 8.5).flatMap((m) => m.list).flat();
    const worth = (film: Film, green: number): number => worthOf({ ...film, green: [green, green, green, green] }, false).value;
    // The same point is worth at least as much when beginners play it, and some are only worth it then.
    for (const { film } of list) expect(worth(film, 1)).toBeGreaterThanOrEqual(worth(film, 0));
    expect(list.some(({ film }) => worth(film, 1) >= WATCH && worth(film, 0) < WATCH)).toBe(true);
    expect(evening[1]!.list[0]![0]!.film.green[0]).toBeGreaterThan(evening[0]!.list[0]![0]!.film.green[0]!);
  });

  test('at every level there is something to see, and sometimes nothing', () => {
    for (const rating of [5, 8.5]) {
      const list = evening.filter((m) => m.rating === rating).flatMap((m) => m.list);
      const shown = list.filter((quick) => montageOf(quick, names).show >= 0);
      expect(shown.length).toBeGreaterThan(0);
      expect(shown.length).toBeLessThan(list.length);
    }
  });

  test('it starts where the best of it starts, and is over soon', () => {
    for (const { film } of all.flat()) {
      const { from } = worthOf(film, false);
      const left = film.strokes.length - from;
      expect(film.strokes[from]).toBeDefined();
      if (left > 4) expect(film.over!.at - film.strokes[from]!.at).toBeLessThanOrEqual(9);
    }
  });

  test('the lines that go with it don\'t repeat themselves', () => {
    for (const { list } of evening) {
      const told: string[] = [];
      const lines = list.flatMap((quick) => {
        const m = montageOf(quick, names, told);
        told.push(...m.about);
        return m.show < 0 ? [] : [m.look];
      });
      // There are four for a point that is only good at the end, and an evening can have thirteen of those.
      expect(new Set(lines).size).toBeGreaterThan(lines.length * 0.4);
      for (const [i, l] of lines.entries()) expect(l).not.toBe(lines[i - 1]);
    }
  });

  test('and never name anybody, because that would be the winner more often than not', () => {
    const told: string[] = [];
    const lines = all.flatMap((quick) => {
      const m = montageOf(quick, names, told, true);
      told.push(...m.about);
      return m.show < 0 ? [] : [m.look];
    });
    expect(lines.length).toBeGreaterThan(10);
    const people = new RegExp(`\\b(${names.names.join('|')}|you|your|yourself|us|they win)\\b`, 'i');
    for (const l of lines) expect(l).not.toMatch(people);
  });
});

test('a trick between the points only counts when it is going to be seen, and that is not right after another one', () => {
  const rest = new Restraint();
  const point = (trick: 'under' | null) => ({ strokes: [{ trick, shot: 'lob' as const }] });
  let seen = 0;
  for (let n = 0; n < 60; n++) {
    const { room } = rest;
    const film = point('under');
    rest.hold(film, true);
    // What it says before a point is what happens in it.
    expect(film.strokes[0]!.trick !== null).toBe(room);
    if (room) seen++;
    if (n === 0) expect(rest.room).toBe(false);
  }
  expect(seen).toBeGreaterThan(1);
  expect(rest.room).toBe(false);
  const some = all.flat().find((p) => !p.film.strokes.some((s) => s.trick) && p.film.strokes.length > 2)!.film;
  const plain = worthOf(some, true).value;
  const near = some.strokes.at(-2)!;
  near.trick = 'under';
  expect(worthOf(some, false).value).toBe(plain);
  expect(worthOf(some, true).value).toBeGreaterThan(plain);
  near.trick = null;
});
