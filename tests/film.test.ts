import { describe, expect, test } from 'vitest';
import { ballAt, finishOf, newFilm, place, shoot, type Film } from '../src/match/film.ts';
import { endingOf, montageOf, stakesOf, whenOf } from '../src/match/story.ts';
import { Match } from '../src/sim/match.ts';
import { decide } from '../src/sim/policy.ts';
import { newChoice } from '../src/sim/rally.ts';
import { currentServer, newScore } from '../src/sim/score.ts';
import { Session, newSave } from '../src/match/session.ts';
import { playMatch, setupFor, stepOn } from './helpers.ts';

const names = { me: 0, names: ['You', 'Bea', 'Cas', 'Dee'] };

/** All films of a few matches: the key points and what was skipped. */
function films(seed: number): Film[] {
  const out: Film[] = [];
  const s = new Session(newSave(setupFor(seed), 0));
  for (;;) {
    out.push(...s.skip().map((p) => p.film));
    if (s.over) return out;
    s.begin();
    while (stepOn(s));
    out.push(s.film!);
    s.finish();
  }
}
const reel = [1, 2].flatMap(films);
const spot = { x: 0, y: 0, vx: 0, vy: 0 };

describe('the film of a point', () => {
  test('players are always somewhere, on their own side, and never jump', () => {
    const o = { x: 0, y: 0, vx: 0, vy: 0 };
    const dt = 1 / 30;
    let worst = 0;
    for (const f of reel) {
      for (let who = 0; who < 4; who++) {
        let px = NaN;
        let py = NaN;
        for (let t = -1; t < f.over!.at + 1; t += dt) {
          place(f, who, t, o);
          if (!Number.isFinite(o.x) || !Number.isFinite(o.y)) throw new Error(`Seat ${who} is nowhere at ${t}`);
          if (who < 2 ? o.y > 0.2 : o.y < -0.2) throw new Error(`Seat ${who} crossed the net at ${t}`);
          // Between two serves everybody walks back out of sight of the film.
          const serve = f.strokes.some((s) => s.shot === 'serve' && Math.abs(t - s.at) < 2.2);
          if (!serve && !Number.isNaN(px)) worst = Math.max(worst, Math.hypot(o.x - px, o.y - py) / dt);
          px = o.x;
          py = o.y;
        }
      }
    }
    expect(worst).toBeLessThan(11);
  });

  test('nobody who runs on when the others hit, or steps in for a weak ball, is suddenly somewhere else', () => {
    let [jumps, far, points] = [0, 0, 0];
    for (let seed = 1; points < 500; seed++) {
      const m = new Match(setupFor(seed, 0));
      m.rally.history = [];
      while (!m.over && points < 500) {
        m.rally.history.length = 0;
        const r = m.startPoint(m.plan());
        const film = newFilm(r);
        while (!r.over) shoot(film, r, decide(r, newChoice()));
        m.finishPoint();
        points++;
        film.strokes.forEach((s, i) => {
          const end = film.strokes[i + 1]?.at ?? film.over!.at;
          for (let who = 0; who < 4; who++) {
            const was = { ...place(film, who, s.at, spot) };
            for (let t = s.at + 1 / 60; t < end; t += 1 / 60) {
              place(film, who, t, spot);
              const step = Math.hypot(spot.x - was.x, spot.y - was.y);
              if (step * 60 > 12) jumps++;
              if (step > 0.4) far++;
              Object.assign(was, spot);
            }
          }
        });
      }
    }
    // It was 60: a third of a metre in one frame, each time that somebody on their way to the net saw that they had to wait.
    // In other batches of 500 points it is 0 to 13, and 4 on average: a few single ones, or one run that has ten of them.
    expect(jumps).toBeLessThan(18);
    // And 2 of up to 0.9 metres: whoever stepped in for a weak ball and then ran in for a smash, was back where they would have been without that step first.
    // Now it is one of 0.42 metres in 14,500 points, which happens to be in here: somebody on their way back in from outside the court.
    expect(far).toBeLessThan(2);
  });

  test('the ball is where the racket is at every stroke', () => {
    for (const f of reel) {
      for (const s of f.strokes) {
        const [, x, y, z] = ballAt(f, s.at + 1e-6);
        expect(Math.hypot(x - s.contact.x, y - s.contact.y, z - s.contact.z)).toBeLessThan(0.05);
        const [, bx, by, bz] = ballAt(f, s.at - 1e-6);
        expect(Math.hypot(bx - s.contact.x, by - s.contact.y, bz - s.contact.z)).toBeLessThan(0.12);
      }
    }
  });

  test('how it ended agrees with who won', () => {
    for (const f of reel) {
      const team = f.strokes.at(-1)!.hitter < 2 ? 0 : 1;
      const lost = ['net', 'long', 'wide', 'doubleFault', 'cage'].includes(finishOf(f));
      expect(f.over!.winner === team).toBe(!lost);
      const e = endingOf(f, names);
      expect(e.shout.length).toBeGreaterThan(2);
      expect(e.line).not.toMatch(/undefined|NaN/);
    }
  });
});

test('every stretch between key points has a line and a point to show', () => {
  const s = new Session(newSave(setupFor(7), 0));
  while (!s.over) {
    const quick = s.skip();
    if (quick.length) {
      const m = montageOf(quick, names);
      // Only a film always has something to say about it.
      if (m.show >= 0) expect(m.look).toMatch(/^[A-Z].{8,}/);
      if (m.line) expect(m.line).toMatch(/^[A-Z0-9].{8,}/);
      expect(m.line).not.toMatch(/undefined|NaN/);
      if (m.show >= 0) expect(quick[m.show]!.film.strokes[m.from]).toBeDefined();
    }
    if (s.over) break;
    s.begin();
    while (stepOn(s));
    s.finish();
  }
});

test('the stakes say what is going on', () => {
  const plan = { number: 0, key: true, leverage: 0.14, why: 'swing' as const, holds: true };
  const s = newScore([2, 0, 3, 1]);
  s.points = [2, 2];
  expect(stakesOf(plan, s, currentServer(s), 0)).toEqual({ title: '30 all on their serve', swing: 'Swings the match by 14%' });
  s.points = [3, 3];
  expect(stakesOf({ ...plan, why: 'breakPoint' }, s, currentServer(s), 0)).toEqual({ title: 'Break point', swing: 'Golden point, swings the match by 14%' });
  s.points = [1, 3];
  expect(stakesOf(plan, s, currentServer(s), 0).title).toBe('Game point against you');
  expect(whenOf(plan, s, currentServer(s), 0)).toBe('Game point against you, 0-0 in the first set');
});

test('a match has a sensible number of points to play yourself', () => {
  const n = [21, 22, 23, 24, 25, 26, 27, 28].map((seed) => playMatch(seed).save.keys.length);
  const usual = n.reduce((a, b) => a + b, 0) / n.length;
  expect(usual).toBeGreaterThan(12);
  expect(usual).toBeLessThan(22);
  // A close match of three sets has more of them.
  for (const k of n) {
    expect(k).toBeGreaterThanOrEqual(6);
    expect(k).toBeLessThanOrEqual(30);
  }
});
