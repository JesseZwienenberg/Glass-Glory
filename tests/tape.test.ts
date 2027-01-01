import { describe, expect, test } from 'vitest';
import { ballOn, clipOf, finishOf, place, newFilm, shoot, type Film } from '../src/match/film.ts';
import { plainChoice } from '../src/match/options.ts';
import { Session, newSave, rewind } from '../src/match/session.ts';
import { endingOf } from '../src/match/story.ts';
import { Kind } from '../src/sim/contact.ts';
import { netHeight, teamOf } from '../src/sim/court.ts';
import { Rules } from '../src/sim/craft.ts';
import { Match } from '../src/sim/match.ts';
import { BALL_RADIUS, End, Ev, Flight, NORMAL_CONDITIONS, TAPE, physicsOf, simulate, type Launch } from '../src/sim/physics.ts';
import { decide } from '../src/sim/policy.ts';
import { newChoice } from '../src/sim/rally.ts';
import { Rng, hash } from '../src/sim/rng.ts';
import { FOOLED, intoNet } from '../src/sim/shots.ts';
import { setupFor } from './helpers.ts';

/**
 * Jesse, 31 December: "sometimes the ball touches the top of the net and it falls just over the net. Either on the opponent's side or your own side. I feel
 * like this should happen like 1 or 2% of the time. [...] It shouldn't happen often, but with balls going very, very low over the net, it should happen sometimes."
 */
const ph = physicsOf(NORMAL_CONDITIONS);
const TRIES = 300;
/** A ball that gets to the net this many metres above the edge, at `pace` m/s and falling a little, many times. */
function low(over: number, pace: number, n = TRIES, physics = ph): Flight[] {
  const l: Launch = { x: 0, y: -0.02 * pace, z: netHeight(0) + BALL_RADIUS + over + 0.02, vx: 0.5, vy: pace, vz: -1, wx: -40, wy: 0, wz: 0 };
  return Array.from({ length: n }, (_, i) => simulate(new Flight(), physics, 0, l, new Rng(hash(i, 3))));
}
const share = (all: readonly Flight[], is: (f: Flight) => boolean): number => all.filter(is).length / all.length;
const clips = (f: Flight): boolean => f.clipT < Infinity;
const back = (f: Flight): boolean => f.end === End.OwnFloor;
const middle = (a: number[]): number => a.sort((x, y) => x - y)[a.length >> 1]!;
/** How high it comes after it touched the tape. */
const top = (f: Flight): number => Math.max(...f.z.subarray(0, f.n).filter((_, i) => f.t[i]! >= f.clipT && f.stage[i] === 0));

describe('a ball that touches the tape', () => {
  test('is only one that is very, very low over the net', () => {
    for (const pace of [6, 14, 24]) {
      expect(share(low(0.06, pace), clips), `${pace} m/s, six centimetres over it`).toBe(0);
      expect(share(low(0, pace), clips), `${pace} m/s, right on the edge`).toBe(1);
      expect(share(low(-0.06, pace), (f) => f.end === End.Net), `${pace} m/s, under the edge`).toBe(1);
    }
  });

  test('falls down on either side when it sits deep, and mostly goes on when it only skims the tape', () => {
    const deep = low(-0.025, 12);
    expect(share(deep, back)).toBeGreaterThan(0.4);
    expect(share(deep, back)).toBeLessThan(0.9);
    // The ones that go over drop right behind the net, and slowly: a ball at this pace is there within a tenth of a second.
    const over = deep.filter((f) => f.bounced);
    expect(middle(over.map((f) => f.bounceY))).toBeLessThan(1.2);
    expect(middle(over.map((f) => f.bounceT - f.clipT))).toBeGreaterThan(0.4);
    expect(share(low(0.045, 12), back)).toBe(0);
  });

  test('hops up when it sits deep and came fast, and comes down a lot later than it would have', () => {
    const [slow, fast] = [7, 20].map((pace) => low(-0.02, pace).filter((f) => !back(f))) as [Flight[], Flight[]];
    expect(middle(fast.map(top))).toBeGreaterThan(middle(slow.map(top)) + 0.15);
    const l: Launch = { x: 0, y: -0.4, z: netHeight(0) + BALL_RADIUS + 0.025, vx: 0.5, vy: 20, vz: -1, wx: -40, wy: 0, wz: 0 };
    const usual = simulate(new Flight(), ph, 0, l, new Rng(1), null, true);
    expect(middle(fast.filter((f) => f.bounced).map((f) => f.bounceT))).toBeGreaterThan(usual.bounceT + 0.25);
  });

  test('keeps most of its pace when it is fast and only skims the tape, so it is no gift for whoever gets it', () => {
    const before = { ...ph, skips: false };
    const goes = (pace: number, over: number, physics: typeof ph): number => middle(low(over, pace, TRIES, physics).filter((f) => !back(f)).map((f) => f.clipOn)) / pace;
    expect(goes(18, 0.03, ph)).toBeGreaterThan(goes(18, 0.03, before) + 0.12);
    expect(goes(18, 0.03, ph)).toBeGreaterThan(0.7);
    const hops = (physics: typeof ph): number => middle(low(0.03, 18, TRIES, physics).map(top));
    expect(hops(ph)).toBeLessThan(hops(before) - 0.1);
    // A slow one is what it was, and so is one that sits deep.
    expect(goes(8, 0.03, ph)).toBe(goes(8, 0.03, before));
    expect(goes(18, -0.03, ph)).toBeCloseTo(goes(18, -0.03, before), 1);
  });

  test('is beside the net by the time that it is below the edge, as large as it is drawn', () => {
    for (const pace of [4, 8, 14, 22])
      for (const over of [-0.03, -0.015, 0, 0.02])
        for (const f of low(over, pace, 60)) {
          const i = f.t.subarray(0, f.n).findIndex((t, k) => t > f.clipT + 0.02 && f.z[k]! < netHeight(f.x[k]!));
          if (i > 0 && f.stage[i] === 0) expect(Math.abs(f.y[i]!), `${pace} m/s, ${over}`).toBeGreaterThan(TAPE.clear - 0.03);
        }
  });

  test('is not what anybody expects of it, and in points from before it nothing changes', () => {
    const l: Launch = { x: 0, y: -0.3, z: netHeight(0) + BALL_RADIUS + 0.02, vx: 0.5, vy: 15, vz: -1, wx: -40, wy: 0, wz: 0 };
    const calm = simulate(new Flight(), ph, 0, l, new Rng(4), null, true);
    expect(clips(calm)).toBe(false);
    expect(calm.bounceY).toBeGreaterThan(4);
    const old = low(0, 15, 50, { ...ph, clips: false });
    expect(old.some(clips)).toBe(false);
    expect(old.every((f) => f.evKind[0] === Ev.NetCord)).toBe(true);
    expect(low(0.02, 15, 50, { ...ph, clips: false }).every((f) => f.events === 0 || f.evKind[0] !== Ev.NetCord)).toBe(true);
  });
});

/** Every ball of some matches of the computer's own, as films. */
function films(rating: number, points: number): Film[] {
  const out: Film[] = [];
  for (let seed = 1; out.length < points; seed++) {
    const m = new Match(setupFor(seed * 31 + rating, rating));
    m.rally.history = [];
    while (!m.over && out.length < points) {
      m.rally.history.length = 0;
      const r = m.startPoint(m.plan());
      const film = newFilm(r);
      while (!r.over) shoot(film, r, decide(r, newChoice()));
      out.push(film);
      m.finishPoint();
    }
  }
  return out;
}
const names = { names: ['You', 'B', 'C', 'D'], me: 0 } as Parameters<typeof endingOf>[1];

describe('in a match', () => {
  const all = [0, 3].map((rating) => films(rating, 900));
  const strokes = all.map((list) => list.flatMap((film) => film.strokes.flatMap((s, i) => (s.shot === 'serve' ? [] : [{ film, i, s }]))));
  const clipped = strokes.map((list) => list.filter(({ s }) => clipOf(s.path) !== undefined));

  test('one or two in a hundred balls do it, and most of those go over', () => {
    clipped.forEach((list, k) => {
      const often = list.length / strokes[k]!.length;
      // It is 0.8 to 0.9 in a hundred, and with about seventy of them chance alone makes it 0.6 to 1.1.
      expect(often).toBeGreaterThan(0.005);
      expect(often).toBeLessThan(0.02);
    });
    // All levels together: at one of them it is only about ten balls that fall back.
    const all = clipped.flat();
    const fell = all.filter(({ s }) => s.end === End.OwnFloor).length / all.length;
    expect(fell).toBeGreaterThan(0.1);
    expect(fell).toBeLessThan(0.4);
  });

  test('whoever plays it knew nothing of it before', () => {
    let far = 0;
    for (const { film, i, s } of clipped.flat()) {
      const next = film.strokes[i + 1];
      if (!next || next.shot === 'serve') continue;
      const { contact: c, hitter } = next;
      const clip = clipOf(s.path)!;
      // A ball from outside into the net from their own side: whoever waits there takes it before it gets to the tape.
      if (s.contact.kind === Kind.Outside && c.t < clip) continue;
      expect(c.t).toBeGreaterThan(clip);
      // They only have the time that is left after it, unless it came as good as where they waited for it.
      if (c.turnT > 0) expect(c.turnT).toBeGreaterThan(clip + (c.fooled > 0 ? 0.05 : 0.1));
      if (c.fooled > 0) expect(c.loose).toBeGreaterThan(4);
      // And until then they are on their way to somewhere else.
      const at = place(film, hitter, s.at + clip, { x: 0, y: 0, vx: 0, vy: 0 });
      if (Math.hypot(at.x - c.x, at.y - c.y) > 1.5) far++;
    }
    expect(far).toBeGreaterThan(5);
  });

  test('whoever has to hit it soon after they saw where it goes is not set for it, and that is over within a second', () => {
    let [soon, seen] = [0, 0];
    for (const { film, i, s } of clipped.flat()) {
      const c = film.strokes[i + 1]?.contact;
      if (!c || c.t - clipOf(s.path)! < 0) continue;
      seen++;
      if (c.shaken > 0.3) {
        soon++;
        expect(c.t - clipOf(s.path)!).toBeLessThan(1.3);
        expect(c.loose).toBeGreaterThanOrEqual(FOOLED.shaken * c.shaken - 1e-9);
        expect(c.fooled).toBe(0);
      }
      if (c.t - clipOf(s.path)! > 1.7) expect(c.shaken).toBe(0);
    }
    // 23 in 100 over 10,000 points, and here there are only about 50 of them.
    expect(soon).toBeGreaterThan(seen * 0.06);
    // Any other ball has nothing to do with it.
    for (const { film, i, s } of strokes.flat()) if (clipOf(s.path) === undefined) expect(film.strokes[i + 1]?.contact.shaken ?? 0).toBe(0);
  });

  test('what became of it is told, and not before everybody can see it', () => {
    let fell = 0;
    let won = 0;
    for (const { film, i, s } of clipped.flat()) {
      // Somebody who plays it into the net from the other side has lines of their own.
      if (i < film.strokes.length - 1 || intoNet(s.contact, s.shot)) continue;
      const { shout, line } = endingOf(film, names);
      const finish = finishOf(film);
      // One from outside the court, hit against the other side of the net, isn't told as a ball that drops back.
      if (s.end === End.OwnFloor && s.contact.kind !== Kind.Outside) {
        fell++;
        expect(finish).toBe('net');
        expect(line).toMatch(/clips the tape and drops back/);
        expect(film.over!.at).toBeCloseTo(s.at + s.path.dead, 5);
        expect(ballOn(s.path, s.path.dead)[2] * s.contact.y).toBeGreaterThan(0);
      } else if (finish === 'winner' && !s.trick && s.contact.kind !== Kind.Outside) {
        won++;
        expect(line).toMatch(/clips the tape and (drops over|hops away)/);
        expect(shout).toBe(teamOf(s.hitter) === 0 ? 'Off the tape!' : 'Unlucky');
      } else if (finish === 'long' || finish === 'wide') expect(line).toMatch(/clips the tape and flies out/);
    }
    expect(fell).toBeGreaterThan(8);
    expect(won).toBeGreaterThan(5);
  });
});

test('time stands still for me after it touched the tape, never before, and the point can be seen again', () => {
  let seen = 0;
  let turned = 0;
  for (let seed = 1; seen < 12 && seed < 12; seed++) {
    const s = new Session(newSave(setupFor(seed * 7, 1), 0));
    while (!s.over && seen < 12) {
      s.begin();
      for (let kind = s.moment().kind; kind !== 'done'; kind = s.moment().kind) {
        if (kind === 'shot') {
          const stop = s.pause;
          const last = s.film!.strokes.at(-1);
          const clip = stop !== null && last && last.at === s.since && !s.rally!.contacts[Kind.Serve]!.ok ? clipOf(last.path) : undefined;
          if (clip !== undefined) {
            seen++;
            expect(stop! - s.since).toBeGreaterThan(clip);
            const moves = s.save.open!.steps.at(-1)!.moves ?? [];
            for (const [at] of moves) {
              turned++;
              expect(at).toBeGreaterThan(clip + 0.05);
              expect(s.since + at).toBeLessThan(stop!);
            }
          }
          s.play({ ...plainChoice(s.rally!), px: NaN, py: NaN });
        } else s.run();
      }
      const log = s.save.open!;
      s.finish();
      expect(rewind(s.save.setup, 0, log, log.steps.length).rally.winner).toBe(log.winner);
    }
  }
  expect(seen).toBeGreaterThanOrEqual(8);
  expect(turned).toBeGreaterThan(3);
}, 60_000);

test('it has a number of its own among the rules', () => {
  expect(Rules.Tape).toBe(65);
});
