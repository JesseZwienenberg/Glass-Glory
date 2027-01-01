/** What is shown again after a point, from where, and what the match does around it. */
import './on-disk.ts';
import * as THREE from 'three';
import { describe, expect, test, vi } from 'vitest';
import { ballAt, comingUp, newFilm, shoot, type Film, type Stroke } from '../src/match/film.ts';
import { nicest, playedIn } from '../src/match/played.ts';
import { momentName, momentsOf, rerunOf, type Moment, type Rerun } from '../src/match/replay.ts';
import { Session, newSave } from '../src/match/session.ts';
import { buttonOf } from '../src/match/smash.ts';
import { endingOf } from '../src/match/story.ts';
import { TRICKS, type Trick } from '../src/match/tricks.ts';
import { Kind } from '../src/sim/contact.ts';
import { HALF_LENGTH, HALF_WIDTH, teamOf } from '../src/sim/court.ts';
import { Match, type MatchSetup } from '../src/sim/match.ts';
import { makePlayer } from '../src/sim/players.ts';
import { decide } from '../src/sim/policy.ts';
import { newChoice } from '../src/sim/rally.ts';
import { closes } from '../src/view/between.ts';
import type { Shot } from '../src/view/camera.ts';
import { paceOf, partAfter, rerun, scenesOf, widened, type Plain, type Scene } from '../src/view/cinema.ts';
import type { Director, Events, PlayOptions } from '../src/view/director.ts';
import { fiveOf } from '../src/view/five.ts';
import { follow } from '../src/view/follow.ts';
import { Orbit } from '../src/view/orbit.ts';
import { standsAt } from '../src/view/troupe.ts';
import { playMatch, setupFor, stepOn } from './helpers.ts';

// The match flow looks at the phone when it is loaded.
vi.stubGlobal('matchMedia', () => ({ matches: false }));
vi.stubGlobal('window', globalThis);
const { Play } = await import('../src/app/play.ts');
const { freshEyes, pickCamera, showAgain, watchWith, watching } = await import('../src/app/again.ts');
const { change, settings } = await import('../src/app/settings.ts');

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
  const show = ({ id, name, side }: typeof setup.pairs[0]['players'][0]): typeof setup.pairs[0]['players'][0] => makePlayer({ id, name, rating: 6.5, side, traits: ['flair'] });
  return { ...setup, pairs: [pair(setup.pairs[0]), pair(setup.pairs[1])] };
};
const ordinary = [1, 2].flatMap((seed) => points(setupFor(seed, 0)));
const special = [...[9, 10, 11, 12, 13, 14, 15, 16].flatMap((seed) => points(setupFor(seed, 0))), ...[1, 2, 3].flatMap((seed) => points(magicians(seed)))].filter((f) => momentsOf(f).length > 0);

describe('what is worth seeing again', () => {
  const stroke = (trick: Trick | null = null, kind: number = Kind.Glass, hitter = 0): Stroke => ({ hitter, trick, contact: { kind } } as unknown as Stroke);
  const film = (strokes: Stroke[], winner: 0 | 1 = 0): Film => ({ strokes, over: { winner } } as unknown as Film);

  test('everything that is played to show off, whenever it was, and nothing that is merely nice', () => {
    for (const trick of TRICKS) {
      expect(momentsOf(film([stroke(), stroke(trick), stroke(), stroke()]))).toEqual([{ stroke: 1, outside: false }]);
    }
    expect(momentsOf(film([stroke(), stroke(), stroke()]))).toEqual([]);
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

describe('what somebody gets to see who asks for it', () => {
  const stroke = (hitter: number, trick: Trick | null = null, kind: number = Kind.Glass): Stroke => ({ hitter, trick, contact: { kind } } as unknown as Stroke);
  const film = (strokes: Stroke[], winner: 0 | 1): Film => ({ strokes, over: { winner } } as unknown as Film);
  const rally = (n: number): Stroke[] => Array.from({ length: n }, (_, i) => stroke(i % 2 ? 2 : 0));

  test('the last strokes, with the ball that decided it from close by', () => {
    // Twelve strokes, and the last one is theirs.
    expect(rerunOf(film(rally(12), 1))).toEqual({ from: 7, moments: [{ stroke: 11, outside: false, plain: true }] });
    // We won it because they could not bring the last ball back.
    expect(rerunOf(film(rally(12), 0)).moments).toEqual([{ stroke: 10, outside: false, plain: true }]);
  });

  test('everything special that was in it, also when that was long before', () => {
    const strokes = rally(14);
    strokes[5] = stroke(2, 'back');
    const { from, moments } = rerunOf(film(strokes, 1));
    expect(from).toBeLessThan(5);
    expect(moments).toEqual([{ stroke: 5, outside: false }, { stroke: 13, outside: false, plain: true }]);
    // Once is enough when it is the ball that decided it.
    strokes[13] = stroke(2, null, Kind.Outside);
    expect(rerunOf(film(strokes, 1)).moments.filter((m) => m.stroke === 13)).toEqual([{ stroke: 13, outside: true }]);
  });

  test('a short point from the serve, and a long one as well for whoever wants that', () => {
    expect(rerunOf(film(rally(7), 0)).from).toBe(0);
    expect(rerunOf(film(rally(20), 0)).from).toBeGreaterThan(10);
    expect(rerunOf(film(rally(20), 0), true).from).toBe(0);
    // A double fault: nobody of the other side hit a ball at all.
    expect(rerunOf(film([stroke(0)], 1))).toEqual({ from: 0, moments: [{ stroke: 0, outside: false, plain: true }] });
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
  const seen = ({ pos, look, fov }: Shot, aspect: number, x: number, y: number, z: number): boolean => {
    const cam = new THREE.PerspectiveCamera(fov, aspect, 0.3, 100);
    cam.position.copy(pos);
    cam.lookAt(look);
    cam.updateMatrixWorld();
    const p = new THREE.Vector3(x, z, -y).project(cam);
    return p.z < 1 && Math.abs(p.x) < 1 && Math.abs(p.y) < 1;
  };

  test('there is enough of both kinds here to say anything about it', () => {
    const all = special.flatMap((f) => momentsOf(f));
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
              expect(Math.abs(shot.pos.x)).toBeLessThan(11.5);
              expect(Math.abs(shot.pos.z)).toBeLessThan(HALF_LENGTH);
              if (t < s.at) {
                before++;
                // As they are drawn: in the run to a ball outside that is not where the engine has them.
                const { x, z } = standsAt(f, hitter, t);
                if (seen(shot, aspect, x, -z, 1.1)) body++;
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

  test('the camera stands beside the court, at the side, and looks across it', () => {
    for (const aspect of [0.46, 1.6]) {
      const across: number[] = [];
      for (const f of special) {
        for (const s of scenesOf(f, momentsOf(f), aspect)) {
          const { x, y } = f.strokes[s.moment.stroke]!.contact;
          run(s, (_, shot) => {
            expect(Math.abs(shot.pos.x)).toBeGreaterThan(HALF_WIDTH + 0.5);
            // On the side where they ran out. For a ball on the court it stands in front of the courts next door, and not at the corners.
            if (s.moment.outside) expect(Math.sign(shot.pos.x)).toBe(Math.sign(x));
            else {
              expect(Math.abs(shot.pos.x)).toBeLessThan(7.5);
              expect(Math.abs(shot.pos.z)).toBeLessThan(7);
            }
          });
          if (s.moment.outside) continue;
          const shot: Shot = { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 40 };
          s.shoot(s.at, shot);
          across.push(Math.abs(Math.atan2(shot.pos.z + y, shot.pos.x - x)));
        }
      }
      // Within 50 degrees of straight across, mostly: close to the fence it has to stand further along to get them in the picture.
      const turned = across.map((a) => Math.min(a, Math.PI - a));
      expect(turned.filter((a) => a < 0.87).length / turned.length).toBeGreaterThan(0.7);
    }
  });

  test('whoever shows off stays in the picture until the end', () => {
    for (const still of [false, true]) {
      let [all, body] = [0, 0];
      for (const f of special) for (const s of scenesOf(f, momentsOf(f), 0.46, still)) {
        const { hitter, trick } = f.strokes[s.moment.stroke]!;
        if (!trick || s.moment.outside) continue;
        run(s, (t, shot) => {
          const { x, z } = standsAt(f, hitter, t);
          all++;
          if (seen(shot, 0.46, x, -z, 1)) body++;
        });
      }
      expect(all).toBeGreaterThan(300);
      expect(body / all).toBeGreaterThan(0.97);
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

  test('whoever asks for a point sees all of it from there on, and no ball twice', () => {
    for (const whole of [false, true]) {
      for (const f of [...ordinary, ...special]) {
        const { from, moments } = rerunOf(f, whole);
        const parts: (Scene | Plain)[] = rerun(f, moments, from, 0.46);
        expect(parts[0]!.from).toBeLessThanOrEqual(f.strokes[from]!.at);
        parts.forEach((p, i) => {
          expect(p.to).toBeGreaterThan(p.from);
          if (i) expect(p.from).toBe(parts[i - 1]!.to);
        });
        const end = parts.at(-1)!.to;
        expect(end).toBeGreaterThan(f.over!.at);
        // It never stops with their hands up: they have had their high five by then, or are still on their way to each other.
        const { at } = fiveOf(f)!;
        expect(end < at - 0.55 || end > at + 0.4).toBe(true);
        expect(end - f.over!.at).toBeLessThan(3);
        if (whole) expect(parts[0]!.from).toBe(0);
      }
    }
  });

  test('the ball that decided it is in the picture, and so is whoever hit it, and the camera never jumps', () => {
    for (const aspect of [0.46, 1.6]) {
      let [before, body, after, ball] = [0, 0, 0, 0];
      for (const f of ordinary) {
        for (const s of scenesOf(f, rerunOf(f).moments.filter((m) => m.plain), aspect)) {
          const { hitter } = f.strokes[s.moment.stroke]!;
          const next = f.strokes[s.moment.stroke + 1]?.at ?? Infinity;
          let was: Shot | null = null;
          run(s, (t, shot) => {
            expect([...shot.pos.toArray(), ...shot.look.toArray(), shot.fov].every(Number.isFinite)).toBe(true);
            if (was) {
              expect(shot.pos.distanceTo(was.pos)).toBeLessThan(0.3);
              // A hard smash right past it makes it turn this fast, and evenly.
              expect(shot.look.clone().sub(shot.pos).angleTo(was.look.clone().sub(was.pos))).toBeLessThan(0.1);
            }
            was = shot;
            if (t < s.at) {
              before++;
              const { x, z } = standsAt(f, hitter, t);
              if (seen(shot, aspect, x, -z, 1.1)) body++;
            } else if (t < next) {
              after++;
              const [, x, y, z] = ballAt(f, t);
              if (seen(shot, aspect, x, y, z)) ball++;
            }
          });
        }
      }
      expect(before).toBeGreaterThan(1000);
      expect(body / before).toBeGreaterThan(0.97);
      expect(ball / after).toBeGreaterThan(0.95);
    }
  });

  test('the words never say how it ended before the last ball, and always say it then', () => {
    const names = { me: 0, names: ['You', 'Bea', 'Cas', 'Dee'] };
    for (const f of [...ordinary, ...special]) {
      const on: Events = {};
      const said: { what: string; who: string; last: boolean }[] = [];
      const director = {
        on, target: null, marks: null,
        rerun: (film: Film, { moments, from }: Rerun) => {
          const parts: (Scene | Plain)[] = rerun(film, moments, from, 0.46);
          // Two times: it starts over, and the words with it.
          for (const round of [1, 2]) parts.forEach((p, i) => {
            on.again!(p.shoot ? p.moment : null, !parts.slice(i + 1).some((x) => x.shoot), i === parts.length - 1, i === 0);
            const { what, who } = say!;
            if (round === 2) expect([what, who]).toEqual([said[i]!.what, said[i]!.who]);
            said.push({ what, who, last: (p.shoot ? p.moment.stroke : -1) === film.strokes.length - 1 || i === parts.length - 1 });
          });
        },
      } as unknown as Director;
      let say: { what: string; who: string } | null = null;
      showAgain(director, f, names, false, (a) => { say = a; });
      const { line } = endingOf(f, names);
      expect(said.at(-1)!.who).toBe(line);
      for (const x of said) if (!x.last) expect(x.who).not.toBe(line);
    }
  });

  test('it starts over after the last part, and the film crew leaves out what is around a moment', () => {
    const order = (reel: readonly (Scene | Plain)[], crew: boolean): number[] => {
      const out: number[] = [];
      for (let i = -1; out.length < 2 * reel.length; out.push(i)) i = partAfter(reel, i, crew);
      return out;
    };
    for (const f of special) {
      const own = widened(f, scenesOf(f, momentsOf(f), 0.46));
      const all = own.map((_, i) => i);
      expect(order(own, false)).toEqual([...all, ...all]);
      const scenes = all.filter((i) => own[i]!.shoot);
      expect(new Set(order(own, true))).toEqual(new Set(scenes));
      expect(partAfter(own, -1, true)).toBe(scenes[0]);
      expect(partAfter(own, scenes.at(-1)!, true)).toBe(scenes[0]);
      // Whoever asked for it sees all of it, also from the film crew.
      const { from, moments } = rerunOf(f);
      const asked = rerun(f, moments, from, 0.46);
      expect(order(asked, true)).toEqual(order(asked, false));
    }
  });

  test('begins before the hit, also when the ball came from right in front of them', () => {
    let quick = 0;
    // Two balls that fast after each other are rare, so that takes two matches more.
    for (const f of [...ordinary, ...special, ...[3, 4].flatMap((seed) => points(setupFor(seed, 0)))]) f.strokes.forEach((s, i) => {
      if (i === 0 || s.at - f.strokes[i - 1]!.at > 0.4) return;
      quick++;
      for (const scene of scenesOf(f, [{ stroke: i, outside: false }], 0.46, false)) expect(s.at - scene.from).toBeGreaterThan(0.3);
    });
    expect(quick).toBeGreaterThan(5);
  });

  test('before a replay nobody has to see them walk to the bench', () => {
    const f = special.find((x) => x.next?.change)!;
    expect(closes(f, 1.5, true)).toBeLessThan(closes(f, 1.5));
  });
});

describe('with a camera of my own', () => {
  const PHONE = 0.46;
  const newShot = (): Shot => ({ pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 40 });

  test('a moment that came back by itself has more around it, and the film crew still shows the same', () => {
    for (const f of special) {
      const scenes = scenesOf(f, momentsOf(f), PHONE);
      const parts = widened(f, scenes);
      expect(parts.filter((p) => p.shoot)).toEqual(scenes);
      parts.forEach((p, i) => {
        expect(p.to).toBeGreaterThan(p.from);
        if (i) expect(p.from).toBeGreaterThanOrEqual(parts[i - 1]!.to);
        // The words stay those of the moment.
        if (!p.shoot) expect(scenes.some((s) => s.moment === p.of)).toBe(true);
      });
      const first = scenes[0]!;
      expect(parts[0]!.from).toBeLessThanOrEqual(Math.max(0, first.at - 2));
      expect(parts.at(-1)!.to).toBeGreaterThanOrEqual(scenes.at(-1)!.to);
    }
  });

  test('the free one keeps the ball in the picture without racing after it, wherever it stands', () => {
    const cam = new THREE.PerspectiveCamera(50, PHONE, 0.3, 160);
    for (const yaw of [undefined, 0, 1, 1.57, 3.14, -2]) {
      let [all, ball, fast, hits, star] = [0, 0, 0, 0, 0];
      for (const f of ordinary.slice(0, 40)) {
        const orbit = new Orbit();
        if (yaw !== undefined) orbit.yaw = yaw;
        const shot = newShot();
        const { from } = rerunOf(f);
        let was: THREE.Vector3 | null = null;
        for (let t = f.strokes[from]!.at - 0.5; t < f.over!.at + 0.5; t += 1 / 30) {
          orbit.shoot({ film: f, t }, false, PHONE, 1 / 30, shot);
          Object.assign(cam, { fov: shot.fov });
          cam.position.copy(shot.pos);
          cam.lookAt(shot.look);
          cam.updateProjectionMatrix();
          cam.updateMatrixWorld();
          const [, x, y, z] = ballAt(f, Math.max(0, t));
          const p = new THREE.Vector3(x, z, -y).project(cam);
          all++;
          if (p.z < 1 && Math.abs(p.x) < 1 && Math.abs(p.y) < 1) ball++;
          fast = Math.max(fast, was ? was.distanceTo(shot.look) * 30 : 0);
          was = shot.look.clone();
          // And so can whoever hits it.
          for (const { at, contact: c } of f.strokes) if (Math.abs(t - at) < 1 / 60) {
            hits++;
            const h = new THREE.Vector3(c.x, 1, -c.y).project(cam);
            if (h.z < 1 && Math.abs(h.x) < 1 && Math.abs(h.y) < 1) star++;
          }
        }
      }
      expect(hits).toBeGreaterThan(100);
      expect(star / hits, `${yaw}`).toBeGreaterThan(yaw === undefined ? 0.97 : 0.85);
      expect(ball / all, `${yaw}`).toBeGreaterThan(yaw === undefined ? 0.94 : 0.85);
      expect(fast).toBeLessThan(yaw === undefined ? 17 : 23);
    }
  });

  test('whoever looks back from where they stand sees every stroke in time, and their own in front of them', () => {
    for (const f of [...ordinary.slice(0, 40), ...special]) {
      f.strokes.forEach((s, i) => {
        const c = { x: s.contact.x, z: -s.contact.y };
        const at = follow(f, s.at, 0, -1, 0.2);
        const [dx, dz] = [at.x - c.x, at.z - c.z];
        // Somebody outside the court or deep behind it is as far aside as it looks.
        if (Math.abs(c.x) < 9 && Math.abs(c.z) < HALF_LENGTH) expect(Math.hypot(dx, dz), `stroke ${i}`).toBeLessThan(0.01);
        expect(follow(f, s.at, 0, s.hitter, 0.2).z).toBeCloseTo(at.z - 4);
      });
      let was = follow(f, 0, 0.3);
      for (let t = 1 / 60; t < f.over!.at + 2; t += 1 / 60) {
        const now = follow(f, t, 0.3);
        // It never jumps, also not when somebody hits or the point is over.
        expect(Math.hypot(now.x - was.x, now.z - was.z)).toBeLessThan(0.8);
        was = now;
      }
    }
  });

  test('it stays above the floor and between the walls, however it is turned', () => {
    const f = ordinary[0]!;
    const shot = newShot();
    const orbit = new Orbit();
    for (let i = 0; i < 400; i++) {
      orbit.turn(37 * Math.sin(i), 60 * Math.sin(i * 0.31));
      orbit.zoom(1 + 0.3 * Math.sin(i * 0.17));
      orbit.shoot({ film: f, t: i / 60 }, i % 50 > 40, PHONE, 1 / 60, shot);
      expect([...shot.pos.toArray(), ...shot.look.toArray(), shot.fov].every(Number.isFinite)).toBe(true);
      expect(shot.pos.y).toBeGreaterThan(0.9);
      expect(Math.abs(shot.pos.x)).toBeLessThan(shot.pos.y < 2 ? 10.8 : 12.8);
      expect(Math.abs(shot.pos.z)).toBeLessThan(24);
      expect(shot.pos.distanceTo(shot.look)).toBeGreaterThan(2);
    }
  });

  test('it takes over from any other camera without a jump, and what a finger is on comes along', () => {
    const f = ordinary.find((x) => x.strokes.length > 5)!;
    const right = new THREE.Vector3();
    const now = { film: f, t: 3 };
    for (const [from, at] of [[[0, 14, 17], [0, 0, 0]], [[8, 1.7, -4], [0, 1, 2]], [[-3, 1.4, 3], [1, 1, 2]], [[0.2, 95, 1], [0, 0, 0]]] as const) {
      const was: Shot = { pos: new THREE.Vector3(...from), look: new THREE.Vector3(...at), fov: 40 };
      const cam = new THREE.PerspectiveCamera(40, PHONE, 0.3, 160);
      cam.position.copy(was.pos);
      if (from[1] > 50) cam.up.set(0, 0, -1);
      cam.lookAt(was.look);
      cam.updateMatrixWorld();
      const orbit = new Orbit();
      orbit.take(was, right.setFromMatrixColumn(cam.matrixWorld, 0), now, PHONE);
      const shot = newShot();
      orbit.shoot(now, false, PHONE, 0, shot);
      const [a, b] = [was.look.clone().sub(was.pos).normalize(), shot.look.clone().sub(shot.pos).normalize()];
      expect(a.angleTo(b)).toBeLessThan(0.13);
      // From straight above it comes down, and everything else is in the room already.
      if (from[1] < 50) expect(shot.pos.distanceTo(was.pos)).toBeLessThan(0.3);
      const { yaw, tilt } = orbit;
      orbit.turn(50, -20);
      expect(orbit.yaw).toBeLessThan(yaw);
      expect(orbit.tilt).toBeLessThan(tilt);
    }
  });

  test('the one that I pick stays for every replay, and one that a finger took only for this one', () => {
    const d = { on: {}, wake: () => {} } as unknown as Director;
    change({ watch: 'film' });
    freshEyes(d);
    expect([d.watch, watching.value.tip]).toEqual(['film', false]);
    d.on.takes!();
    expect([d.watch, watching.value.who, settings.value.watch]).toEqual(['free', 'free', 'film']);
    freshEyes(d);
    expect(d.watch).toBe('film');
    pickCamera(d, 'free');
    // Nobody knows by themselves what to do with it.
    expect([d.watch, watching.value.tip]).toEqual(['free', true]);
    d.on.takes!();
    expect(watching.value.tip).toBe(false);
    pickCamera(d, 'eyes');
    watchWith(d, { slow: true, paused: true });
    expect([d.watch, d.slowly, d.paused]).toEqual(['eyes', true, true]);
    freshEyes(d);
    expect([d.watch, d.slowly, d.paused]).toEqual(['eyes', false, false]);
    change({ watch: 'film' });
  });
});

describe('in a match', () => {
  /** Plays a whole match with a director who only remembers what is asked. `then` goes on after every replay. */
  function play(setup: MatchSetup, then: (p: InstanceType<typeof Play>) => void): { shown: Moment[][]; due: number; points: number } {
    vi.useFakeTimers();
    change({ seen: ['skipped', 'yours'] });
    const shown: Moment[][] = [];
    let film: Film | null = null;
    let due = 0;
    const on: Events = {};
    const director = {
      on, daring: true, me: 0, t: 0, target: null, marks: null, view: 'behind', flows: false,
      roll: (f: Film, _: PlayOptions) => { film = f; }, approach: (_: Film, least: number) => least, skip: (go: () => void) => go(), layers: () => {}, wake: () => {}, setTags: () => {},
      replay: (f: Film, moments: Moment[]) => {
        // The one that has just been in the picture, and no other.
        expect(f).toBe(film);
        shown.push(moments);
        on.again!(moments[0]!, moments.length === 1, moments.length === 1, true);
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
        // It goes on over and over until I have seen enough.
        vi.advanceTimersByTime(60000);
        expect(p.phase.value).toBe('replay');
        then(p);
        // After the last point nothing comes any more.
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
      const { shown, due, points: n } = play(setupFor(seed, 0), (p) => p.tap());
      expect(shown).toHaveLength(due);
      expect(shown.length).toBeLessThan(n / 3);
      all += shown.length;
    }
    expect(all).toBeGreaterThan(3);
  });

  test('one that stands still is left in one go, and the next one runs', () => {
    let stopped = 0;
    for (const seed of [1, 2, 3]) play(setupFor(seed, 0), (p) => {
      expect(watching.value.paused).toBe(false);
      watchWith((p as unknown as { director: Director }).director, { paused: true });
      stopped++;
      p.tap();
    });
    expect(stopped).toBeGreaterThan(1);
  });

  test('any point can be seen again: right after it, and while everybody walks to the next one', () => {
    vi.useFakeTimers();
    change({ seen: ['skipped', 'yours'] });
    const asked = { ending: 0, montage: 0, stakes: 0 };
    for (const seed of [1, 2, 3]) {
      const on: Events = {};
      let film: Film | null = null;
      let own = 0;
      const runs: { film: Film; from: number }[] = [];
      const director = {
        on, daring: true, me: 0, t: 0, target: null, marks: null, view: 'behind', flows: false, roll: (f: Film) => { film = f; }, approach: (_: Film, least: number) => least,
        skip: (go: () => void) => go(), layers: () => {}, wake: () => {}, setTags: () => {}, replay: () => { own++; },
        rerun: (f: Film, { from }: Rerun) => {
          runs.push({ film: f, from });
          on.again!(null, false, false, true);
        },
      } as unknown as Director;
      const s = new Session(newSave(setupFor(seed, 0), 0));
      let done = 0;
      const p = new Play(s, ['You', 'Bea', 'Cas', 'Dee'], director, { changed: () => {}, played: () => {}, done: () => { done++; } });
      /** Asks for it here, and sees that the match stands still and then goes on. */
      const ask = (phase: keyof typeof asked, seen: Film): void => {
        expect(p.asks.value).toBe(true);
        const { played } = p.score.value;
        const many = runs.length;
        p.askAgain();
        expect(p.phase.value).toBe('replay');
        expect(runs).toHaveLength(many + 1);
        expect(runs.at(-1)!.film).toBe(seen);
        // From the serve only when there is more to see.
        p.fromStart();
        expect(runs).toHaveLength(many + (runs[many]!.from ? 2 : 1));
        expect(runs.at(-1)!.from).toBe(0);
        vi.advanceTimersByTime(20000);
        expect(p.phase.value).toBe('replay');
        expect(p.score.value.played).toBe(played);
        asked[phase]++;
        p.tap();
        if (!done) expect(p.phase.value).not.toBe('replay');
        if (phase === 'stakes') expect(p.phase.value).toBe('stakes');
      };
      p.start();
      expect(p.asks.value).toBe(false);
      p.askAgain();
      expect(runs).toHaveLength(0);
      let last: Film | null = null;
      for (let n = 0; n < 1000 && !done; n++) {
        const phase = p.phase.value;
        if (phase === 'replay') {
          p.tap();
          continue;
        }
        if (phase === 'stakes' && last && p.asks.value) ask('stakes', last);
        if (phase !== 'montage') {
          while (stepOn(s));
          film = s.film;
          p.phase.value = 'live';
          (p as unknown as { then: () => void }).then = () => (p as unknown as { finishPoint: () => void }).finishPoint();
        } else {
          // Until the ball is dead only the point before it is there to see: anything else would say who wins.
          expect(p.dead.value).toBe(false);
        }
        on.over!();
        last = film;
        ask(phase === 'montage' ? 'montage' : 'ending', last!);
      }
      p.stop();
      expect(done).toBe(1);
      expect(s.over).toBe(true);
      expect(p.score.value.played).toBe(s.score.played);
      // Whoever asked has seen everything, and nothing comes by itself any more.
      expect(own).toBe(0);
    }
    vi.useRealTimers();
    for (const n of Object.values(asked)) expect(n).toBeGreaterThan(3);
  });

  test('looking back in the middle of the next point changes nothing in it', () => {
    vi.useFakeTimers();
    change({ seen: ['skipped', 'yours'] });
    /** A whole match with a clock like that of the director, and somebody who calls something else for every ball. `looks`: in which phase and how often I look back. */
    const match = (seed: number, looks: Record<string, number>): { save: string; shots: string[]; looked: Record<string, number> } => {
      const on: Events = {};
      let [film, o, t, frozen, over, clock] = [null as Film | null, {} as PlayOptions, 0, false, false, 0];
      const looked: Record<string, number> = { live: 0, shot: 0, montage: 0, stakes: 0 };
      const shots: string[] = [];
      const often = new Map<string, number>();
      let replays = false;
      const director = {
        on, daring: true, me: 0, target: null, marks: null, view: 'behind', flows: false, get t() { return t; },
        roll: (f: Film, now: PlayOptions) => {
          [film, o, t, frozen, over, replays] = [f, now, now.from ?? t, false, false, false];
        },
        approach: (_: Film, least: number) => least, skip: (go: () => void) => go(), layers: () => {}, wake: () => {}, setTags: () => {},
        replay: () => { replays = true; }, rerun: () => { [replays, t] = [true, -99]; },
      } as unknown as Director;
      const s = new Session(newSave(setupFor(seed, 0), 0));
      let done = 0;
      const p = new Play(s, ['You', 'Bea', 'Cas', 'Dee'], director, { changed: () => {}, played: () => {}, done: () => { done++; } });
      p.start();
      let ball = '';
      let set = -1;
      const was = (): unknown[] => [p.phase.value, s.film!.strokes.length, p.decision.value?.choice, p.power.value, p.spin.value, p.hint.value, p.score.value.played];
      for (let n = 0; n < 400000 && !done; n++) {
        const phase = p.phase.value;
        clock++;
        const here = `${phase} ${s.save.keys.length} ${p.score.value.played} ${s.film?.strokes.length}`;
        // Twice at the most for the same ball, or the match never gets any further. The second time may be before I am back where I was.
        if (looks[phase] && p.asks.value && clock % looks[phase]! === 0 && !(phase === 'montage' && p.dead.value) && (often.get(here) ?? 0) < 2) {
          often.set(here, (often.get(here) ?? 0) + 1);
          const [then, at] = [was(), t];
          looked[phase]!++;
          p.askAgain();
          expect(p.phase.value).toBe('replay');
          expect(p.hint.value).toBeNull();
          p.tap();
          // Back before where it was, and never far from there.
          expect(p.phase.value).not.toBe('replay');
          if (at > 0) {
            expect(t).toBeLessThanOrEqual(at);
            expect(at - t).toBeLessThan(2.6);
            // Until I am back the screen says so, and nobody listens to a swipe.
            if (phase !== 'montage') {
              expect(p.resumes.value!.at).toBeGreaterThanOrEqual(at);
              expect(o.opens).toBe(p.resumes.value!.at);
            }
          }
          if (phase === 'shot') {
            // The ball comes by once more, and time stands still in the same place with the same shot ready.
            for (let k = 0; k < 400 && !frozen; k++) step();
            expect(t).toBeCloseTo(at, 9);
            expect(was()).toEqual(then);
            expect(p.resumes.value).toBeNull();
          }
          continue;
        }
        if (replays) {
          p.tap();
          continue;
        }
        if (phase === 'stakes' && t > 0.2) vi.advanceTimersByTime(6000);
        if (phase === 'tell') {
          p.confirm();
          continue;
        }
        if (phase === 'shot') {
          // First I change something, and then I may look back before I play it.
          if (set !== s.film!.strokes.length) {
            set = s.film!.strokes.length;
            if (!p.decision.value!.picked) p.pickShot(buttonOf(p.decision.value!.choice.shot));
            p.setPower(((shots.length % 5) - 2) / 2);
            continue;
          }
          set = -1;
          shots.push(JSON.stringify([t.toFixed(6), p.decision.value!.choice]));
          p.confirm();
          continue;
        }
        step();
      }
      function step(): void {
        const { live } = o;
        live?.drive(t);
        // I change my mind halfway: what happened before that has to stay as it was.
        const now = `${s.save.keys.length} ${s.since} ${ball.endsWith('late') && ball.startsWith(`${s.save.keys.length} ${s.since} `) || t > s.since + 0.5 ? 'late' : 'early'}`;
        if (now !== ball && p.phase.value === 'live' && !p.resumes.value) {
          ball = now;
          on.swipe!((['up', 'swap', 'back'] as const)[(Math.round(s.since * 7) + (now.endsWith('late') ? 2 : 0)) % 3]!);
        }
        // The same moments in every match: what is in between is up to the phone.
        const before = t;
        t = Math.round((t + 0.02) * 50) / 50;
        while (live && !frozen && live.due <= t) {
          const at = Math.max(before, live.due);
          frozen = live.tick(live.due);
          if (frozen) t = at;
        }
        if (frozen) on.freeze!();
        if (!film?.over) return;
        if (!over && t >= film.over.at) {
          over = true;
          on.over!();
        }
        if (over && t > film.over.at + 1.5) on.end!();
      }
      p.stop();
      expect(done).toBe(1);
      return { save: JSON.stringify(s.save), shots, looked };
    };
    for (const seed of [1, 3]) {
      const plain = match(seed, {});
      expect(plain.shots.length).toBeGreaterThan(10);
      const looks = match(seed, { live: 37, shot: 2, montage: 61, stakes: 29 });
      for (const phase of ['live', 'shot', 'montage', 'stakes']) expect(looks.looked[phase], phase).toBeGreaterThan(3);
      expect(looks.shots).toEqual(plain.shots);
      expect(looks.save).toBe(plain.save);
    }
    vi.useRealTimers();
  });

  test('afterwards every point I played is there, as it was', () => {
    const films: Film[] = [];
    const s = playMatch(2, (x) => films.push(x.film!));
    const names = { me: 0, names: ['You', 'Bea', 'Cas', 'Dee'] };
    const all = playedIn(s.save, names);
    expect(all).toHaveLength(s.save.keys.length);
    all.forEach((p, i) => {
      const f = films[i]!;
      expect(p.film.strokes.map((x) => [x.at, x.hitter, x.shot])).toEqual(f.strokes.map((x) => [x.at, x.hitter, x.shot]));
      expect(p.film.over).toEqual(f.over);
      expect(p.won).toBe(f.over!.winner === teamOf(0));
      expect(p.line).toBe(endingOf(f, names).line);
    });
    const best = nicest(all, 3);
    expect(best).toHaveLength(3);
    expect(best.map((p) => p.key)).toEqual(best.map((p) => p.key).sort((a, b) => a - b));
    // One that does not come to its end in this version of the game does not come up, and the others do.
    const old = structuredClone(s.save);
    old.keys[0]!.steps.pop();
    expect(playedIn(old, names)).toHaveLength(all.length - 1);
  });

  test('whoever taps a point away before the ball is dead does not have to see it again', () => {
    vi.useFakeTimers();
    let taps = 0;
    for (const seed of [1, 2, 3]) {
      const on: Events = {};
      let replays = 0;
      const director = {
        on, daring: true, me: 0, t: 0, target: null, marks: null, view: 'behind', flows: false, roll: () => {}, approach: (_: Film, least: number) => least,
        skip: (go: () => void) => go(), layers: () => {}, wake: () => {}, setTags: () => {}, replay: () => { replays++; },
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
