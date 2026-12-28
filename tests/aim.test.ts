/** Where I want a ball to go, from the list of shots on: with a director who only remembers what he is asked to show. */
import { expect, test, vi } from 'vitest';
import { Session, newSave } from '../src/match/session.ts';
import type { Layers } from '../src/view/overlay.ts';
import type { Director, Events, Live, PlayOptions } from '../src/view/director.ts';
import { setupFor } from './helpers.ts';

// The match flow looks at the phone when it is loaded.
vi.stubGlobal('matchMedia', () => ({ matches: false }));
vi.stubGlobal('window', globalThis);
const { Play } = await import('../src/app/play.ts');
type Play = InstanceType<typeof Play>;

/** Plays the points that matter, and calls `at` whenever I can hit the ball. */
function decisions(seed: number, at: (p: Play, on: Events, layers: () => Layers) => void): void {
  vi.useFakeTimers();
  let live: Live | null = null;
  let layers: Layers | null = null;
  const on: Events = {};
  const director = {
    on, untricked: false, me: 0, t: 0, target: null, marks: null, view: 'behind', approach: (_: unknown, least: number) => least,
    flows: false, skip: (then: () => void) => then(),
    roll: (_: unknown, o: PlayOptions) => { live = o.live ?? null; }, layers: (l: Layers | null) => { layers = l; }, setTags: () => {},
  } as unknown as Director;
  const s = new Session(newSave(setupFor(seed), 0));
  const p = new Play(s, ['You', 'Bea', 'Cas', 'Dee'], director, { changed: () => {}, played: () => {}, done: () => {} });
  p.start();
  for (let n = 0; n < 3000 && !s.over; n++) {
    if (p.phase.value === 'shot') {
      at(p, director.on, () => layers!);
      if (p.phase.value === 'shot') p.confirm();
    } else if (p.phase.value === 'tell') p.confirm();
    // The ball is already on its way while the screen still says what the point is worth.
    else if (['stakes', 'live'].includes(p.phase.value) && live && s.moment().kind !== 'done') {
      const { due, tick } = live as Live;
      director.t = due;
      if (tick(due)) director.on.freeze!();
    } else {
      director.on.over!();
      director.on.end!();
      vi.advanceTimersByTime(20000);
    }
  }
  p.stop();
  vi.useRealTimers();
}

test('a spot that I tap in the list goes with the shot, and with the same ball when I let it come on', () => {
  let picked = 0;
  let waited = 0;
  let fresh = 0;
  let mine: string | null = null;
  for (const seed of [1, 2, 3]) {
    decisions(seed, (p, on, layers) => {
      const d = p.decision.value!;
      if (d.picked) {
        mine = null;
        return;
      }
      const ball = `${p.score.value.played} ${p.session.rally!.shots}`;
      if (mine === ball) {
        waited++;
        expect(layers().wish).toEqual({ x: 2, y: 5 });
      } else {
        fresh++;
        expect(layers().wish).toBeNull();
        on.drag!(2, 5, true);
        expect(layers().wish).toEqual({ x: 2, y: 5 });
        const [when] = d.later;
        if (when) {
          mine = ball;
          p.letGo(when);
          return;
        }
      }
      mine = null;
      for (const { shots } of d.ways) {
        p.pickShot(shots[0]!);
        picked++;
        expect(p.decision.value!.choice).toMatchObject({ tx: 2, ty: 5 });
        p.unpick();
      }
    });
  }
  expect(fresh).toBeGreaterThan(10);
  expect(waited).toBeGreaterThan(3);
  expect(picked).toBeGreaterThan(10);
});

test('a finger that the browser takes away leaves no spot behind', () => {
  let n = 0;
  decisions(4, (p, on, layers) => {
    if (p.decision.value!.picked) return;
    n++;
    const { choice } = p.decision.value!;
    on.drag!(-3, 3, false);
    on.undrag!();
    expect(layers().wish).toBeNull();
    expect(p.decision.value!.choice).toMatchObject({ tx: choice.tx, ty: choice.ty });
  });
  expect(n).toBeGreaterThan(3);
});
