/** A match as the screen shows it, with a director who only remembers what he is asked to show. */
import { describe, expect, test, vi } from 'vitest';
import type { Film } from '../src/match/film.ts';
import { endingOf } from '../src/match/story.ts';
import { Session, newSave } from '../src/match/session.ts';
import type { Director, Events, PlayOptions } from '../src/view/director.ts';
import { setupFor, stepOn } from './helpers.ts';

// The match flow looks at the phone when it is loaded.
vi.stubGlobal('matchMedia', () => ({ matches: false }));
vi.stubGlobal('window', globalThis);
const { Play } = await import('../src/app/play.ts');
const { change } = await import('../src/app/settings.ts');
type Play = InstanceType<typeof Play>;

const names = ['You', 'Bea', 'Cas', 'Dee'];

/** What stands on the screen, as somebody reads it who wants to know how the point ends. */
const screenOf = (p: Play): string => JSON.stringify([p.caption.value, p.score.value, p.server.value, p.bars.value, p.stakes.value, p.shout.value, p.meanwhile.value]);

describe('a point that plays itself', () => {
  test('does not give away who wins it before it is over', () => {
    vi.useFakeTimers();
    change({ seen: ['skipped', 'yours'] });
    let shown = 0;
    let moved = 0;
    for (let seed = 1; seed <= 4; seed++) {
      let film: Film | null = null;
      const on: Events = {};
      const director = {
        on, untricked: false, me: 0, t: 0, target: null, marks: null, view: 'behind',
        roll: (f: Film, _: PlayOptions) => { film = f; }, approach: (_: Film, least: number) => least, flows: false, skip: (then: () => void) => then(), layers: () => {}, wake: () => {}, setTags: () => {}, replay: () => {},
      } as unknown as Director;
      const s = new Session(newSave(setupFor(seed), 0));
      const p = new Play(s, names, director, { changed: () => {}, played: () => {}, done: () => {} });
      p.start();
      for (let n = 0; n < 400 && !s.over; n++) {
        if (p.phase.value === 'montage') {
          shown++;
          const f = film! as Film;
          const before = screenOf(p);
          const { played } = p.score.value;
          const bars = p.bars.value.length;
          // As long as the ball is in play nothing changes, however long that takes.
          vi.advanceTimersByTime(20000);
          expect(screenOf(p)).toBe(before);
          expect(bars).toBe(played);
          expect(p.caption.value).not.toBe(endingOf(f, p.names).line);
          director.on.over!();
          expect(p.score.value.played).toBe(played + 1);
          expect(p.bars.value.at(-1)!.ours).toBe(f.over!.winner === 0);
          expect(p.caption.value).toBe(`${endingOf(f, p.names).line}${f.next?.change ? '. You change ends' : ''}`);
          const skipped = p.skipped.value;
          director.on.end!();
          // What was special about it comes by once more, and by then its winner is known.
          if ((p.phase.value as string) === 'replay') p.tap();
          // The rest of the points follows, and the next one starts at the right score.
          if (skipped > 1) moved++;
          expect(p.score.value.played).toBe(s.score.played);
          expect(p.bars.value.length).toBe(s.score.played);
        } else {
          while (stepOn(s));
          p.phase.value = 'live';
          director.on.over!();
          (p as unknown as { then: () => void }).then = () => (p as unknown as { finishPoint: () => void }).finishPoint();
          director.on.end!();
          if ((p.phase.value as string) === 'replay') p.tap();
        }
      }
    }
    vi.useRealTimers();
    expect(shown).toBeGreaterThan(8);
    expect(moved).toBeGreaterThan(3);
  });
});

describe('the walk to my own next point', () => {
  test('is over with a tap, and the point itself is still there', () => {
    vi.useFakeTimers();
    change({ seen: ['skipped', 'yours'] });
    const walks: { film: Film; follows: boolean }[] = [];
    const on: Events = {};
    const director = {
      on, untricked: false, me: 0, t: 0, target: null, marks: null, view: 'behind', flows: true,
      roll(_: Film, o: PlayOptions) { this.t = o.from!; }, approach: (film: Film, least: number, follows: boolean) => { walks.push({ film, follows }); return follows ? 5 : least; },
      skip: (then: () => void) => then(), layers: () => {}, wake: () => {}, setTags: () => {}, replay: () => {},
    };
    const s = new Session(newSave(setupFor(1), 0));
    const p = new Play(s, names, director as unknown as Director, { changed: () => {}, played: () => {}, done: () => {} });
    p.start();
    while (p.phase.value === 'montage') { on.over!(); on.end!(); if ((p.phase.value as string) === 'replay') p.tap(); }
    expect(p.phase.value).toBe('stakes');
    // The first point of a match has no walk before it when it comes after the dark: this one follows another.
    (p as unknown as { walkOn: (follows: boolean) => void }).walkOn(true);
    const { film } = walks.at(-1)!;
    const n = walks.length;
    on.tap!();
    expect(walks.slice(n)).toEqual([{ film, follows: false }]);
    expect(p.phase.value).toBe('stakes');
    expect(p.score.value.played).toBe(s.score.played);
    // They are nearly there: another tap changes nothing.
    on.tap!();
    expect(walks.length).toBe(n + 1);
    vi.advanceTimersByTime(3000);
    expect(p.phase.value).toBe('live');
    on.tap!();
    expect(walks.length).toBe(n + 1);
    p.stop();
    vi.useRealTimers();
  });
});
