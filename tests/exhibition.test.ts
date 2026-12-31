/** A match that the computer plays while I watch, with a director who only remembers what he is asked to show. */
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { RIVALS } from '../src/data/cast.ts';
import { friendly } from '../src/match/friendly.ts';
import type { Film } from '../src/match/film.ts';
import type { Director, Events, PlayOptions } from '../src/view/director.ts';

vi.stubGlobal('matchMedia', () => ({ matches: false }));
vi.stubGlobal('window', globalThis);
vi.mock('../src/view/director.ts', () => ({ Director: class {}, VIEWS: [] }));
vi.mock('../src/audio/sound.ts', () => ({ setRackets: () => {} }));
vi.mock('../src/app/lab.ts', () => ({ lab: { clear: () => {} } }));
const { Exhibition } = await import('../src/app/exhibition.ts');

const names = ['You', 'Bea', 'Cas', 'Dee'];

function stage(seed = 3, level = 2) {
  const shown: { film: Film; from: number }[] = [];
  const reruns: Film[] = [];
  const director = {
    on: {} as Events, me: 2, t: 0, marks: null, paused: false, flows: true, watch: 'film', slowly: false,
    roll(film: Film, o: PlayOptions) { shown.push({ film, from: o.from! }); this.t = o.from!; this.paused = false; },
    rerun(film: Film) { reruns.push(film); },
    approach: (_: Film, least: number) => least, skip: (then: () => void) => then(), wake: () => {},
  };
  const done = vi.fn();
  const e = new Exhibition(friendly(RIVALS[0]!, ['counterpuncher'], 'balanced', seed, level), names, director as unknown as Director, done);
  const enter = vi.fn();
  e.start(enter);
  /** The film runs up to the last ball, and then on to its end. */
  const dies = (): void => { director.on.next!(1); director.t = 5; director.on.over!(); };
  return { e, director, shown, reruns, done, enter, dies };
}

describe('a match that plays itself', () => {
  let s: ReturnType<typeof stage>;
  beforeEach(() => { s = stage(); });

  test('goes from the first serve to the last ball without a tap', () => {
    expect(s.enter).toHaveBeenCalledOnce();
    let points = 0;
    while (!s.done.mock.calls.length && points < 400) {
      const { film, from } = s.shown.at(-1)!;
      expect(from).toBeLessThan(0);
      expect(s.e.phase.value).toBe('walk');
      expect(s.e.score.value.played).toBe(points);
      s.dies();
      points++;
      expect(s.e.phase.value).toBe('ending');
      expect(s.e.score.value.played).toBe(points);
      if (s.e.score.value.winner === null) expect(s.e.shout.value!.good).toBe(film.over!.winner === 0);
      s.director.on.end!();
    }
    expect(s.shown.length).toBe(points);
    expect(s.e.score.value.winner).not.toBeNull();
    expect(s.done).toHaveBeenCalledOnce();
  });

  test('does not tell who wins a point before it is over', () => {
    const before = JSON.stringify([s.e.score.value, s.e.server.value, s.e.caption.value, s.e.shout.value]);
    s.director.on.next!(1);
    expect(s.e.phase.value).toBe('live');
    expect(JSON.stringify([s.e.score.value, s.e.server.value, s.e.caption.value, s.e.shout.value])).toBe(before);
  });

  test('counts a point that is skipped, and shows the end of the match all the same', () => {
    for (let n = 0; n < 400 && !s.done.mock.calls.length; n++) {
      const { from } = s.shown.at(-1)!;
      if (from >= 0) {
        // That was the match point.
        s.dies();
        expect(s.e.score.value.winner).not.toBeNull();
        expect(s.e.shout.value!.text).toMatch(/match/);
      }
      s.e.skip();
    }
    expect(s.done).toHaveBeenCalledOnce();
  });

  test('does not lose the next point when I only want to skip the walk to it', () => {
    s.dies();
    s.director.on.end!();
    const { film } = s.shown.at(-1)!;
    expect(s.shown.length).toBe(2);
    s.e.skip();
    expect(s.shown.at(-1)!.film).toBe(film);
    expect([s.shown.length, s.shown.at(-1)!.from, s.e.phase.value, s.e.score.value.played]).toEqual([3, 0, 'walk', 1]);
    // The server is ready now, so whoever asks again has no need for that point either.
    s.e.skip();
    expect(s.shown.at(-1)!.film).not.toBe(film);
    expect(s.e.score.value.played).toBe(2);
  });

  test('does not make the serve come later when they are nearly there', () => {
    s.dies();
    s.director.on.end!();
    s.e.pause();
    s.director.t = -0.2;
    s.e.skip();
    expect([s.shown.length, s.director.paused, s.e.score.value.played]).toEqual([2, false, 1]);
    s.e.skip();
    expect([s.shown.length, s.e.score.value.played]).toEqual([3, 2]);
  });

  test('stands still until I want it to go on, and never into the next point', () => {
    s.e.pause();
    expect([s.director.paused, s.e.paused.value]).toEqual([true, true]);
    s.e.pause();
    expect([s.director.paused, s.e.paused.value]).toEqual([false, false]);
    s.e.pause();
    s.e.skip();
    expect([s.director.paused, s.e.paused.value]).toEqual([false, false]);
  });

  test('also stands still when I ask for it in the dark before the next point', () => {
    let later = (): void => {};
    s.director.skip = (then) => { later = then; };
    s.e.skip();
    s.e.pause();
    later();
    expect(s.shown.length).toBe(2);
    expect([s.director.paused, s.e.paused.value]).toEqual([true, true]);
  });

  test('waits while the menu is open, and stays paused after it when it was', () => {
    s.e.hold(true);
    expect(s.director.paused).toBe(true);
    s.e.hold(false);
    expect([s.director.paused, s.e.paused.value]).toEqual([false, false]);
    s.e.hold(false);
    s.e.pause();
    s.e.hold(true);
    s.e.hold(false);
    expect([s.director.paused, s.e.paused.value]).toEqual([true, true]);
  });

  test('shows the last point again, and then goes on with the one on court', () => {
    s.e.askAgain();
    expect(s.reruns).toEqual([]);
    const first = s.shown[0]!.film;
    s.dies();
    s.director.on.end!();
    s.director.on.next!(1);
    s.director.t = 4;
    s.e.askAgain();
    expect(s.e.phase.value).toBe('replay');
    expect(s.reruns).toEqual([first]);
    s.e.leaveReplay();
    s.e.leaveReplay();
    expect(s.shown.length).toBe(3);
    expect(s.shown[2]).toEqual({ film: s.shown[1]!.film, from: 3 });
    expect(s.e.phase.value).toBe('live');
    // Right after a point the next one follows.
    s.dies();
    s.e.askAgain();
    expect(s.reruns[1]).toBe(s.shown[1]!.film);
    s.e.leaveReplay();
    expect(s.e.score.value.played).toBe(2);
    expect(s.e.phase.value).toBe('walk');
    expect(s.shown[3]!.film).not.toBe(s.shown[1]!.film);
  });

  test('stops when I leave', () => {
    let later = (): void => {};
    s.director.skip = (then) => { later = then; };
    s.e.skip();
    s.e.stop();
    later();
    expect(s.shown.length).toBe(1);
    expect([s.director.on.over, s.director.on.end, s.director.on.next]).toEqual([undefined, undefined, undefined]);
  });
});
