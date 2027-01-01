/** A match that the computer plays while I watch, with a director who only remembers what he is asked to show. */
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { RIVALS } from '../src/data/cast.ts';
import { friendly } from '../src/match/friendly.ts';
import type { Film } from '../src/match/film.ts';
import { momentName, momentsOf, type Moment } from '../src/match/replay.ts';
import type { Director, Events, PlayOptions } from '../src/view/director.ts';

vi.stubGlobal('matchMedia', () => ({ matches: false }));
vi.stubGlobal('window', globalThis);
vi.mock('../src/view/director.ts', () => ({ Director: class {}, VIEWS: [] }));
vi.mock('../src/audio/sound.ts', () => ({ setRackets: () => {} }));
vi.mock('../src/app/lab.ts', () => ({ lab: { clear: () => {} } }));
const { Exhibition } = await import('../src/app/exhibition.ts');

const names = ['You', 'Bea', 'Cas', 'Dee'];

function stage(seed = 3, level = 2, me?: number) {
  const shown: { film: Film; from: number }[] = [];
  const reruns: Film[] = [];
  const encores: { film: Film; moments: readonly Moment[] }[] = [];
  const director = {
    on: {} as Events, me: 2, t: 0, marks: null, paused: false, flows: true, watch: 'film', slowly: false, once: false, brief: false,
    replay(film: Film, moments: readonly Moment[], _: number, once: boolean) {
      encores.push({ film, moments });
      Object.assign(this, { once, paused: false });
      this.on.again!(moments[0]!, moments.length === 1, moments.length === 1, true);
    },
    roll(film: Film, o: PlayOptions) { shown.push({ film, from: o.from! }); this.t = o.from!; this.paused = false; },
    rerun(film: Film) { reruns.push(film); },
    approach: (_: Film, least: number) => least, skip: (then: () => void) => then(), wake: () => {},
  };
  const done = vi.fn();
  const e = new Exhibition(friendly(RIVALS[0]!, ['counterpuncher'], 'balanced', seed, level), names, director as unknown as Director, done, me);
  const enter = vi.fn();
  e.start(enter);
  /** The film runs up to the last ball, and then on to its end. */
  const dies = (): void => { director.on.next!(1); director.t = 5; director.on.over!(); };
  /** On to the next point, also when something special from this one comes by once more first. */
  const ends = (): void => {
    director.on.end!();
    if (e.phase.value === 'encore') director.on.end!();
  };
  /** One point after the other, until something special has happened in one and it has just ended. */
  const until = (wanted: boolean): Film => {
    for (let n = 0; n < 400; n++) {
      const { film } = shown.at(-1)!;
      if ((momentsOf(film).length > 0) === wanted) {
        dies();
        return film;
      }
      e.skip();
    }
    throw new Error('never');
  };
  return { e, director, shown, reruns, encores, done, enter, dies, ends, until };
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
      if (s.e.phase.value === 'encore') s.director.on.end!();
    }
    expect(s.shown.length).toBe(points);
    expect(s.e.score.value.winner).not.toBeNull();
    expect(s.done).toHaveBeenCalledOnce();
  });

  test('takes no side when none of the four is mine', () => {
    const t = stage(3, 2, -1);
    let points = 0;
    while (!t.done.mock.calls.length && points++ < 400) {
      expect(t.director.marks).toBeNull();
      expect(t.e.about.value).not.toMatch(/against|your/i);
      t.dies();
      expect(t.e.shout.value!.good).toBe(true);
      expect(`${t.e.shout.value!.text} ${t.e.caption.value}`).not.toMatch(/\byour\b|you change/i);
      t.director.on.end!();
      if (t.e.phase.value === 'encore') t.director.on.end!();
    }
    expect(t.e.shout.value!.text).toMatch(/^(You & Bea|Cas & Dee) win$/);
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
    s.ends();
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
    s.ends();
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
    s.ends();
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

  describe('something special', () => {
    beforeEach(() => { s = stage(7, 0); });

    test('comes by once more by itself, and then the match goes on without a tap', () => {
      const film = s.until(true);
      expect(s.director.brief).toBe(true);
      const many = s.shown.length;
      s.director.on.end!();
      expect(s.encores).toEqual([{ film, moments: momentsOf(film) }]);
      expect([s.e.phase.value, s.director.once, s.e.again.value.what]).toEqual(['encore', true, momentName(film, momentsOf(film)[0]!)]);
      s.director.on.end!();
      expect([s.e.phase.value, s.encores.length, s.shown.length]).toEqual(['walk', 1, many + 1]);
    });

    test('and nothing else does', () => {
      s.until(false);
      expect(s.director.brief).toBe(false);
      s.director.on.end!();
      expect([s.e.phase.value, s.encores.length]).toEqual(['walk', 0]);
    });

    test('does not come when I skip the point, and can be skipped itself', () => {
      s.until(true);
      s.e.skip();
      expect([s.e.phase.value, s.encores.length]).toEqual(['walk', 0]);
      s.until(true);
      s.director.on.end!();
      const played = s.e.score.value.played;
      s.e.skip();
      expect([s.e.phase.value, s.encores.length, s.e.score.value.played]).toEqual(['walk', 1, played]);
    });

    test('stands still when I ask for that, also in the dark before it', () => {
      s.until(true);
      let later = (): void => {};
      const skip = s.director.skip;
      s.director.skip = (then) => { later = then; };
      s.director.on.end!();
      s.e.pause();
      later();
      s.director.skip = skip;
      expect([s.e.phase.value, s.director.paused, s.e.paused.value]).toEqual(['encore', true, true]);
      s.e.pause();
      expect([s.director.paused, s.e.paused.value]).toEqual([false, false]);
      s.e.hold(true);
      expect(s.director.paused).toBe(true);
      s.e.hold(false);
      expect(s.director.paused).toBe(false);
    });

    test('stays for as long as I want when I ask for it or turn its camera, and does not come a second time', () => {
      for (const ask of [() => s.e.askAgain(), () => s.director.on.takes!()]) {
        const film = s.until(true);
        s.director.on.end!();
        const many = s.encores.length;
        ask();
        expect(s.e.phase.value).toBe('replay');
        // Only turning the camera leaves the same replay running.
        if (s.reruns.at(-1) !== film) {
          expect(s.director.once).toBe(false);
          // Also when it has started over there is more to see.
          s.director.on.again!(momentsOf(film)[0]!, true, true, true);
          expect(s.e.again.value.more).toBe(true);
        }
        s.e.leaveReplay();
        expect([s.e.phase.value, s.encores.length]).toEqual(['walk', many]);
      }
      expect(s.reruns.length).toBe(1);
    });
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
