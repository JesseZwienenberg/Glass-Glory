/** What is shown again after a point, from where, and what the match does around it. */
import './on-disk.ts';
import * as THREE from 'three';
import { describe, expect, test, vi } from 'vitest';
import { ballAt, comingUp, newFilm, place, shoot, type Film, type Stroke } from '../src/match/film.ts';
import { momentName, momentsOf, type Moment } from '../src/match/replay.ts';
import { Session, newSave } from '../src/match/session.ts';
import type { Trick } from '../src/match/tricks.ts';
import { Kind } from '../src/sim/contact.ts';
import { HALF_LENGTH } from '../src/sim/court.ts';
import { Match, type MatchSetup } from '../src/sim/match.ts';
import { makePlayer } from '../src/sim/players.ts';
import { decide } from '../src/sim/policy.ts';
import { newChoice } from '../src/sim/rally.ts';
import { closes } from '../src/view/between.ts';
import type { Shot } from '../src/view/camera.ts';
import { paceOf, scenesOf, type Scene } from '../src/view/cinema.ts';
import type { Director, Events, PlayOptions } from '../src/view/director.ts';
import { setupFor, stepOn } from './helpers.ts';

// The match flow looks at the phone when it is loaded.
vi.stubGlobal('matchMedia', () => ({ matches: false }));
vi.stubGlobal('window', globalThis);
const { Play } = await import('../src/app/play.ts');
const { change } = await import('../src/app/settings.ts');

/** Every point of a match between computer players. */
function points(setup: MatchSetup): Film[] {
  const m = new Match(setup);
  const out: Film[] = [];
  while (!m.over) {
    m.rally.history = [];
    m.startPoint();
    const film = newFilm(m.rally, m.turned);
    while (!m.rally.over) shoot(film, m.rally, decide(m.rally, newChoice()));
    m.finishPoint();
    film.next = comingUp(m, film, m.score);
    out.push(film);
  }
  return out;
}
const magicians = (seed: number): MatchSetup => {
  const setup = setupFor(seed);
  const pair = (p: typeof setup.pairs[0]): typeof p => ({ ...p, players: [show(p.players[0]), show(p.players[1])] });
  const show = ({ id, name, side }: typeof setup.pairs[0]['players'][0]): typeof setup.pairs[0]['players'][0] => makePlayer({ id, name, rating: 6.5, side, style: 'magician' });
  return { ...setup, pairs: [pair(setup.pairs[0]), pair(setup.pairs[1])] };
};
const special = [...[1, 2, 3].flatMap((seed) => points(setupFor(seed, 0))), ...[1, 2, 3].flatMap((seed) => points(magicians(seed)))].filter((f) => momentsOf(f).length > 0);

describe('what is worth seeing again', () => {
  const stroke = (trick: Trick | null = null, kind: number = Kind.Glass, hitter = 0): Stroke => ({ hitter, trick, contact: { kind } } as unknown as Stroke);
  const film = (strokes: Stroke[], winner: 0 | 1 = 0): Film => ({ strokes, over: { winner } } as unknown as Film);

  test('between the legs and behind the back, whenever it was, and nothing else that is merely nice', () => {
    for (const trick of ['under', 'tweener', 'back'] as const) {
      expect(momentsOf(film([stroke(), stroke(trick), stroke(), stroke()]))).toEqual([{ stroke: 1, outside: false }]);
    }
    expect(momentsOf(film([stroke(), stroke('blind'), stroke('spin'), stroke()]))).toEqual([]);
    expect(momentsOf(film([]))).toEqual([]);
  });

  test('of the balls from outside the last one that came back, or else the last try', () => {
    const out = (hitter: number): Stroke => stroke(null, Kind.Outside, hitter);
    expect(momentsOf(film([stroke(), out(2), stroke(), out(2), stroke()])).map((m) => m.stroke)).toEqual([3]);
    expect(momentsOf(film([stroke(), out(2), stroke(), out(2)], 0)).map((m) => m.stroke)).toEqual([1]);
    expect(momentsOf(film([stroke(), out(2)], 0))).toEqual([{ stroke: 1, outside: true }]);
  });

  test('two moments at the most, in the order in which they happened, and each of them once', () => {
    expect(momentsOf(film([stroke(), stroke('back'), stroke(null, Kind.Outside), stroke()])).map((m) => m.stroke)).toEqual([1, 2]);
    const both = film([stroke(), stroke('back', Kind.Outside), stroke()]);
    expect(momentsOf(both)).toEqual([{ stroke: 1, outside: true }]);
    expect(momentName(both, momentsOf(both)[0]!)).toBe('Behind the back!');
  });
});

describe('how it is filmed', () => {
  /** Runs a scene as fast as the director does, sixty times a second. Returns the seconds on the clock. */
  function run(s: Scene, at: (t: number, shot: Shot) => void): number {
    let clock = 0;
    for (let t = s.from; t < s.to; t += paceOf(s, t) / 60) {
      const shot: Shot = { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 40 };
      s.shoot(t, shot);
      at(t, shot);
      clock += 1 / 60;
    }
    return clock;
  }
  const spot = { x: 0, y: 0, vx: 0, vy: 0 };
  const seen = ({ pos, look, fov }: Shot, aspect: number, x: number, y: number, z: number): boolean => {
    const cam = new THREE.PerspectiveCamera(fov, aspect, 0.3, 100);
    cam.position.copy(pos);
    cam.lookAt(look);
    cam.updateMatrixWorld();
    const p = new THREE.Vector3(x, z, -y).project(cam);
    return p.z < 1 && Math.abs(p.x) < 1 && Math.abs(p.y) < 1;
  };

  test('there is enough of both kinds here to say anything about it', () => {
    const all = special.flatMap(momentsOf);
    expect(all.filter((m) => m.outside).length).toBeGreaterThan(10);
    expect(all.filter((m) => !m.outside).length).toBeGreaterThan(10);
  });

  test('it is short, slow around the hit, and never goes back in time', () => {
    for (const f of special) {
      const scenes = scenesOf(f, momentsOf(f), 0.46);
      expect(scenes.length).toBeGreaterThan(0);
      scenes.forEach((s, i) => {
        expect(s.at).toBe(f.strokes[s.moment.stroke]!.at);
        expect(s.from).toBeLessThan(s.at);
        expect(s.to).toBeGreaterThan(s.at + 0.5);
        if (i) expect(s.from).toBeGreaterThanOrEqual(scenes[i - 1]!.to);
        expect(paceOf(s, s.at)).toBeLessThan(0.5);
        expect(paceOf(s, s.at - 1.2)).toBe(1);
        expect(run(s, () => {})).toBeLessThan(5);
      });
    }
  });

  test('the player is in the picture until the hit, and a ball from outside after it', () => {
    for (const aspect of [0.46, 1.6]) {
      for (const still of [false, true]) {
        let [before, body, after, ball] = [0, 0, 0, 0];
        for (const f of special) {
          for (const s of scenesOf(f, momentsOf(f), aspect, still)) {
            const { hitter } = f.strokes[s.moment.stroke]!;
            const next = f.strokes[s.moment.stroke + 1]?.at ?? Infinity;
            run(s, (t, shot) => {
              expect([...shot.pos.toArray(), ...shot.look.toArray(), shot.fov].every(Number.isFinite)).toBe(true);
              expect(shot.pos.y).toBeGreaterThan(0.8);
              expect(Math.abs(shot.pos.x)).toBeLessThan(11);
              expect(Math.abs(shot.pos.z)).toBeLessThan(HALF_LENGTH);
              if (t < s.at) {
                before++;
                place(f, hitter, t, spot);
                if (seen(shot, aspect, spot.x, spot.y, 1.1)) body++;
              } else if (s.moment.outside && t < next) {
                after++;
                const [, x, y, z] = ballAt(f, t);
                if (seen(shot, aspect, x, y, z)) ball++;
              }
            });
          }
        }
        expect(body / before).toBeGreaterThan(0.97);
        expect(ball / after).toBeGreaterThan(0.97);
      }
    }
  });

  test('the camera never jumps', () => {
    for (const f of special) {
      for (const s of scenesOf(f, momentsOf(f), 0.46)) {
        let was: Shot | null = null;
        run(s, (_, shot) => {
          if (was) {
            expect(shot.pos.distanceTo(was.pos)).toBeLessThan(0.3);
            expect(shot.look.clone().sub(shot.pos).angleTo(was.look.clone().sub(was.pos))).toBeLessThan(0.07);
          }
          was = shot;
        });
      }
    }
  });

  test('before a replay nobody has to see them walk to the bench', () => {
    const f = special.find((x) => x.next?.change)!;
    expect(closes(f, 1.5, true)).toBeLessThan(closes(f, 1.5));
  });
});

describe('in a match', () => {
  /** Plays a whole match with a director who only remembers what is asked. `then` ends or skips every replay. */
  function play(setup: MatchSetup, then: (p: InstanceType<typeof Play>, on: Events) => void): { shown: Moment[][]; due: number; points: number } {
    vi.useFakeTimers();
    change({ seen: ['skipped', 'yours'] });
    const shown: Moment[][] = [];
    let film: Film | null = null;
    let due = 0;
    const on: Events = {};
    const director = {
      on, untricked: true, me: 0, t: 0, target: null, marks: null, view: 'behind', flows: false,
      roll: (f: Film, _: PlayOptions) => { film = f; }, approach: (_: Film, least: number) => least, skip: (go: () => void) => go(), layers: () => {}, setTags: () => {},
      replay: (f: Film, moments: Moment[]) => {
        // The one that has just been in the picture, and no other.
        expect(f).toBe(film);
        shown.push(moments);
        on.again!(moments[0]!);
      },
    } as unknown as Director;
    const s = new Session(newSave(setup, 0));
    let done = 0;
    const p = new Play(s, ['You', 'Bea', 'Cas', 'Dee'], director, { changed: () => {}, played: () => {}, done: () => { done++; } });
    p.start();
    for (let n = 0; n < 1000 && !done; n++) {
      if (p.phase.value === 'replay') {
        const many = shown.length;
        expect(p.again.value!.what).toBe(momentName(film!, shown.at(-1)![0]!));
        then(p, on);
        // Once is enough. After the last point the match is over, and there is nothing to go on to.
        if (!done) expect(p.phase.value).not.toBe('replay');
        expect(shown).toHaveLength(many);
        continue;
      }
      if (p.phase.value !== 'montage') {
        while (stepOn(s));
        p.phase.value = 'live';
        (p as unknown as { then: () => void }).then = () => (p as unknown as { finishPoint: () => void }).finishPoint();
      }
      on.over!();
      expect(p.score.value.played).toBe(p.bars.value.length);
      const want = momentsOf(film!).length > 0;
      expect(director.brief ?? false).toBe(want);
      if (want) due++;
      const many = shown.length;
      on.end!();
      expect(shown.length - many).toBe(want ? 1 : 0);
      if (want) expect(p.phase.value).toBe('replay');
    }
    p.stop();
    vi.useRealTimers();
    expect(done).toBe(1);
    expect(s.over).toBe(true);
    expect(p.score.value.played).toBe(s.score.played);
    return { shown, due, points: s.score.played };
  }

  test('after a special point there is one replay, and then the match goes on', () => {
    let all = 0;
    for (const seed of [1, 2, 3]) {
      const { shown, due, points: n } = play(setupFor(seed, 0), (_, on) => on.end!());
      expect(shown).toHaveLength(due);
      expect(shown.length).toBeLessThan(n / 3);
      all += shown.length;
    }
    expect(all).toBeGreaterThan(3);
  });

  test('a tap skips it', () => {
    const { shown, due } = play(setupFor(1, 0), (p) => p.tap());
    expect(shown).toHaveLength(due);
  });

  test('whoever taps a point away before the ball is dead does not have to see it again', () => {
    vi.useFakeTimers();
    let taps = 0;
    for (const seed of [1, 2, 3]) {
      const on: Events = {};
      let replays = 0;
      const director = {
        on, untricked: true, me: 0, t: 0, target: null, marks: null, view: 'behind', flows: false, roll: () => {}, approach: (_: Film, least: number) => least,
        skip: (go: () => void) => go(), layers: () => {}, setTags: () => {}, replay: () => { replays++; },
      } as unknown as Director;
      const s = new Session(newSave(setupFor(seed, 0), 0));
      const p = new Play(s, ['You', 'Bea', 'Cas', 'Dee'], director, { changed: () => {}, played: () => {}, done: () => {} });
      p.start();
      for (let n = 0; n < 400 && !s.over; n++) {
        if (p.phase.value === 'montage') {
          taps++;
          p.tap();
          expect(replays).toBe(0);
          expect(p.score.value.played).toBe(s.score.played);
        } else if (p.phase.value === 'replay') {
          p.tap();
          replays = 0;
        } else {
          while (stepOn(s));
          p.phase.value = 'live';
          (p as unknown as { then: () => void }).then = () => (p as unknown as { finishPoint: () => void }).finishPoint();
          on.over!();
          on.end!();
        }
      }
      p.stop();
    }
    vi.useRealTimers();
    expect(taps).toBeGreaterThan(3);
  });
});
