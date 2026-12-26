import { describe, expect, test } from 'vitest';
import { Session, newSave, rewind, type SessionSave } from '../src/match/session.ts';
import { place, rather } from '../src/match/film.ts';
import { chancesOf, plainChoice } from '../src/match/options.ts';
import { playMatch, setupFor, stepOn } from './helpers.ts';

const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

describe('leaving and coming back', () => {
  test('a match that is reloaded before every single step ends exactly the same', () => {
    const plain = playMatch(5);
    let save: SessionSave = newSave(setupFor(5), 0);
    for (let guard = 0; guard < 2000; guard++) {
      const s = new Session(copy(save));
      if (s.over) break;
      if (!s.rally) {
        s.skip();
        if (!s.over) s.begin();
      } else if (!stepOn(s)) s.finish();
      save = s.save;
    }
    expect(copy(save)).toEqual(copy(plain.save));
  });

  test('a point that no longer fits the engine starts again instead of breaking the save', () => {
    const s = new Session(newSave(setupFor(3), 0));
    do {
      s.skip();
      s.begin();
      while (s.save.open!.steps.filter((x) => x.hitter === 0).length < 2 && stepOn(s));
      if (s.moment().kind !== 'done') break;
      s.finish();
    } while (!s.over);
    const broken = copy(s.save);
    // Somebody else hits the second ball than the save says.
    broken.open!.steps[1]!.hitter = (broken.open!.steps[1]!.hitter + 1) % 4;
    const again = new Session(broken);
    expect(again.moment().kind).not.toBe('done');
    while (stepOn(again));
    again.finish();
    expect(again.save.keys.length).toBe(s.save.keys.length + 1);
  });
});

test('every key point can be rewound to each of its steps', () => {
  const s = playMatch(8);
  for (const log of s.save.keys) {
    log.steps.forEach((step, i) => {
      const { rally } = rewind(s.save.setup, 0, log, i);
      expect(rally.over).toBe(false);
      expect(rally.hitter).toBe(step.hitter);
    });
    expect(rewind(s.save.setup, 0, log, log.steps.length).rally.winner).toBe(log.winner);
  }
});

test('the books balance', () => {
  const { save } = playMatch(11);
  const points = save.tally.points[0] + save.tally.points[1];
  expect(save.swings).toHaveLength(points);
  expect(save.curve).toHaveLength(points + 1);
  const ends = [...save.tally.winners, ...save.tally.errors].reduce((a, b) => a + b, 0);
  expect(ends).toBe(points);
  expect(save.curve.at(-1)).toBe(save.state.score.winner === 0 ? 1 : 0);
  expect(save.swings.filter((x) => x.key)).toHaveLength(save.keys.length);
});

describe('where I go', () => {
  type Spot = [number, number];
  /** Plays a match in which `go` says where I go. Saves and loads before every step when asked to. */
  function play(seed: number, go: (s: Session, m: { at: number; last: boolean }) => Spot | null, reload = false): Session {
    let s = new Session(newSave(setupFor(seed), 0));
    for (;;) {
      s.skip();
      if (s.over) return s;
      s.begin();
      for (let m = s.moment(); m.kind !== 'done'; m = s.moment()) {
        if (m.kind === 'move') s.move(go(s, m));
        else stepOn(s);
        if (reload) s = new Session(copy(s.save));
      }
      s.finish();
    }
  }

  test('is asked after every ball of ours that they have to play, and again just before they hit, however soon that is', () => {
    const seen: { hit: number; last: boolean; at: number; left: number }[] = [];
    const s = play(4, (x, m) => {
      const r = x.rally!;
      expect(r.hitter).toBeGreaterThan(1);
      expect(m.at).toBeLessThan(Math.max(...r.contacts.filter((c) => c.ok).map((c) => c.t)));
      seen.push({ hit: x.film!.strokes.length, last: m.last, at: m.at, left: x.film!.pending!.contact.t - m.at });
      return null;
    });
    const balls = s.save.keys.flatMap((k) => k.steps.filter((x, i) => x.hitter < 2 && k.steps[i + 1] && k.steps[i + 1]!.hitter > 1));
    expect(seen.filter((x) => !x.last)).toHaveLength(balls.length);
    expect(seen.filter((x) => x.last)).toHaveLength(balls.length);
    seen.forEach((x, i) => {
      if (!x.last) return;
      expect(seen[i - 1]).toMatchObject({ hit: x.hit, last: false });
      // Time moves on between the two, and a little is left before they hit.
      expect(x.at).toBeGreaterThan(seen[i - 1]!.at + 0.03);
      expect(x.left).toBeGreaterThan(0.06);
    });
  });

  test('is up to me, both times, and survives a reload', () => {
    const go = (_: Session, m: { last: boolean }): Spot => (m.last ? [-1, -4] : [-3, -7]);
    const s = play(6, go);
    const moves = s.save.keys.flatMap((k) => k.steps.flatMap((x) => x.moves ?? []));
    expect(moves.length).toBeGreaterThan(20);
    for (const [at, x, y] of moves) {
      expect(at).toBeGreaterThan(0);
      expect([[-1, -4], [-3, -7]]).toContainEqual([x, y]);
    }
    expect(copy(play(6, go, true).save)).toEqual(copy(s.save));
    for (const log of s.save.keys) {
      log.steps.forEach((x, i) => expect(rewind(s.save.setup, 0, log, i).rally.hitter).toBe(x.hitter));
      expect(rewind(s.save.setup, 0, log, log.steps.length).rally.winner).toBe(log.winner);
    }
  });

  test('changes nothing when I go on to where I was going', () => {
    const s = new Session(newSave(setupFor(9), 0));
    let same = 0;
    while (same < 5) {
      s.skip();
      s.begin();
      for (let m = s.moment(); m.kind !== 'done'; m = s.moment()) {
        if (m.kind === 'shot') {
          stepOn(s);
          continue;
        }
        const moves = copy(s.save.open!.steps.map((x) => x.moves));
        s.move(null);
        if (!m.last) continue;
        expect(copy(s.save.open!.steps.slice(0, moves.length).map((x) => x.moves))).toEqual(moves);
        same++;
      }
      s.finish();
    }
  });

  test('is a run without jumps in the film, also when I change my mind about when to take the ball', () => {
    const spot = { x: 0, y: 0, vx: 0, vy: 0 };
    let checked = 0;
    for (const seed of [2, 3]) {
      const s = new Session(newSave(setupFor(seed), 0));
      let k = 0;
      for (let points = 0; points < 6; points++) {
        s.skip();
        if (s.over) break;
        s.begin();
        for (let m = s.moment(); m.kind !== 'done'; m = s.moment()) {
          k++;
          if (m.kind === 'move') s.move(m.last ? null : [k % 2 ? -3 : 2, k % 3 ? -3 : -8]);
          else {
            const film = s.film!;
            const r = s.rally!;
            const chances = chancesOf(r);
            let now: number | null = null;
            if (chances.length > 1) {
              now = film.strokes.at(-1)!.at + Math.max(0.1, chances[0]!.best.t - 0.42);
              rather(film, chances[1]!.best, now);
            }
            s.play(plainChoice(r, chances.at(-1)!.ways.map((w) => w.contact)), now);
          }
        }
        const film = s.film!;
        for (let who = 0; who < 4; who++) {
          let last = { ...place(film, who, 0, spot) };
          for (let t = 0.02; t < film.over!.at; t += 0.02) {
            const next = { ...place(film, who, t, spot) };
            // Nobody runs at 11 metres per second. The lunge of the last moment is quicker than a run.
            if (!film.strokes.some((x) => Math.abs(x.at - t) < 0.05 || (x.shot === 'serve' && Math.abs(x.at - t) < 2.2))) {
              expect(Math.hypot(next.x - last.x, next.y - last.y) / 0.02, `${seed} ${points} ${who} ${t.toFixed(2)}`).toBeLessThan(11);
              checked++;
            }
            last = next;
          }
        }
        s.finish();
      }
    }
    expect(checked).toBeGreaterThan(2000);
  });
});
