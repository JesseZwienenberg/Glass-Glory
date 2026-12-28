import { describe, expect, test } from 'vitest';
import { Session, newSave, rewind, type SessionSave } from '../src/match/session.ts';
import { place } from '../src/match/film.ts';
import { Helm, WALK, wayOut } from '../src/match/helm.ts';
import { plainChoice, whenOf } from '../src/match/options.ts';
import { under } from '../src/match/overhead.ts';
import { Kind } from '../src/sim/contact.ts';
import { isOutside } from '../src/sim/movement.ts';
import { playMatch, setupFor, stepOn } from './helpers.ts';

const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

describe('leaving and coming back', () => {
  test('a match that is reloaded before every single shot ends exactly the same', () => {
    const plain = playMatch(5);
    let save: SessionSave = newSave(setupFor(5), 0);
    for (let guard = 0; guard < 2000; guard++) {
      const s = new Session(copy(save));
      if (s.over) break;
      if (!s.rally) {
        s.skip();
        if (!s.over) s.begin();
      } else if (s.run().kind === 'done') s.finish();
      else stepOn(s);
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

const FRAME = 1 / 60;
const spot = { x: 0, y: 0, vx: 0, vy: 0 };
type Drive = (s: Session, t: number) => readonly [x: number, y: number, pace?: number] | null;
/** Whether to play the ball at a stop, or to let it go by. Null when that has been taken care of. */
type Answer = (s: Session) => boolean | null;

/** Plays the point that has just begun against a clock, as the screen does. `drive` says at every frame where I run to. */
function live(s: Session, drive: Drive, plays: Answer = () => true, frame: (t: number) => void = () => {}): number {
  let stops = 0;
  let t = 0;
  for (let guard = 0; s.moment().kind !== 'done'; guard++) {
    if (guard > 20000) throw new Error('Nothing happens any more');
    if (s.moment().kind === 'shot') {
      stops++;
      const r = s.rally!;
      expect(r.hitter).toBe(s.me);
      if (r.contacts[Kind.Serve]!.ok) stepOn(s);
      else {
        const [now, ...later] = s.chances();
        // Time only stands still for a ball that I can hit, and just before I do.
        expect(now!.best.ok).toBe(true);
        expect(s.since + now!.best.t).toBeGreaterThan(t);
        const answer = !(later.length || s.claimed) || plays(s);
        if (answer === null) continue;
        if (!answer && later.length) s.letGo(later.at(-1)!.when);
        else s.play({ ...plainChoice(r, now!.ways.map((w) => w.contact)), px: NaN, py: NaN });
      }
      continue;
    }
    const next = t + FRAME;
    if (s.due <= next) {
      t = Math.max(t, s.due);
      s.tick(s.due);
    } else t = next;
    if (s.moment().kind === 'shot') continue;
    const to = s.free ? drive(s, t) : null;
    if (to) s.steer(t, ...to);
    frame(t);
  }
  return stops;
}

/** A match against the clock. */
function whole(seed: number, me: number, drive: Drive, plays?: Answer, each: (s: Session, stops: number) => void = () => {}): Session {
  const s = new Session(newSave(setupFor(seed), me));
  for (;;) {
    s.skip();
    if (s.over) return s;
    s.begin();
    const stops = live(s, drive, plays);
    each(s, stops);
    s.finish();
  }
}

/** Somebody who changes their mind three times a second. */
function restless(seed: number): Drive {
  let n = seed;
  const next = (): number => (n = (n * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  let until = 0;
  let to: [number, number] = [0, 0];
  return (s, t) => {
    if (t > until || t < until - 1) {
      until = t + 0.33;
      place(s.film!, s.me, t, spot);
      to = [spot.x + 8 * (next() - 0.5), spot.y + 8 * (next() - 0.5)];
    }
    return to;
  };
}

/** Somebody who wants the ball of their partner. */
const chase: Drive = (s) => {
  if (s.taker !== s.mate || s.film!.strokes.at(-1)!.at === s.since) return null;
  const { x, y } = s.film!.strokes.at(-1)!.contact;
  return [x + 0.3, y - 0.2];
};

describe('running along', () => {
  test('time stands still once for every ball I hit, and never for anything else', () => {
    let stops = 0;
    const s = whole(4, 0, () => null, undefined, (_, n) => (stops += n));
    const mine = s.save.keys.flatMap((k) => k.steps.filter((x) => x.hitter === 0));
    expect(stops).toBe(mine.length);
    // Without a finger on the screen it is the match as the game plays it.
    expect(copy(s.save)).toEqual(copy(whole(4, 0, () => null).save));
    expect(mine.every((x) => !x.steer)).toBe(true);
  });

  test('a ball that I let go by comes back, until I hit it', () => {
    let let_ = 0;
    let stops = 0;
    let mine = 0;
    for (const seed of [4, 5]) {
      const s = whole(seed, 0, () => null, () => {
        let_++;
        return false;
      }, (_, n) => (stops += n));
      mine += s.save.keys.flatMap((k) => k.steps.filter((x) => x.hitter === 0)).length;
    }
    expect(let_).toBeGreaterThan(5);
    expect(stops).toBe(mine + let_);
  });

  test('every step I take is kept, and the point can be played again from it', () => {
    for (const me of [0, 1]) {
      const s = whole(8 + me, me, restless(5 + me), undefined, (x) => {
        const log = copy(x.save.open!);
        const { rally } = rewind(x.save.setup, me, log, log.steps.length);
        expect(rally.winner).toBe(x.rally!.winner);
        log.steps.forEach((step, i) => expect(rewind(x.save.setup, me, log, i).rally.hitter).toBe(step.hitter));
      });
      expect(s.save.keys.flatMap((k) => k.steps.filter((x) => x.steer)).length).toBeGreaterThan(20);
    }
  });

  test('the game closed halfway goes on with the ball that was in the air', () => {
    const drive = restless(3);
    const s = new Session(newSave(setupFor(2), 0));
    let again = 0;
    for (let points = 0; points < 8; points++) {
      s.skip();
      if (s.over) break;
      s.begin();
      live(s, (x, t) => {
        if (again < 40 && x.moment().kind === 'run' && x.save.open!.steps.length > 1) {
          again++;
          const back = new Session(copy(x.save));
          // As many balls have been hit, but the last one is on its way once more.
          expect(back.save.open!.steps).toHaveLength(x.save.open!.steps.length);
          expect(back.since).toBeCloseTo(x.since, 6);
          expect(back.taker).toBeGreaterThanOrEqual(0);
          live(back, () => null);
          expect(back.moment().kind).toBe('done');
        }
        return drive(x, t);
      });
      s.finish();
    }
    expect(again).toBeGreaterThan(20);
  });

  test('nobody jumps in the film, however wildly I am steered', () => {
    let jumps = 0;
    let frames = 0;
    for (const seed of [2, 3, 4, 5, 6, 7, 8]) {
      const s = new Session(newSave(setupFor(seed), 0));
      const drive = restless(seed);
      for (let points = 0; points < 6; points++) {
        s.skip();
        if (s.over) break;
        s.begin();
        let last: { x: number; y: number }[] = [];
        live(s, drive, undefined, (t) => {
          const film = s.film!;
          const now = [0, 1, 2, 3].map((i) => ({ ...place(film, i, t, spot) }));
          // The lunge of the last moment is quicker than a run, and a server walks to their place.
          const lunge = film.strokes.some((x) => Math.abs(x.at - t) < 0.06 || (x.shot === 'serve' && Math.abs(x.at - t) < 2.3));
          if (last.length && !lunge) {
            frames++;
            if (now.some((p, i) => Math.hypot(p.x - last[i]!.x, p.y - last[i]!.y) / FRAME > 13)) jumps++;
          }
          last = now;
        });
        s.finish();
      }
    }
    expect(frames).toBeGreaterThan(1500);
    expect(jumps).toBe(0);
  });

  test('running away from my ball leaves it to my partner, who sometimes gets there', () => {
    let left = 0;
    let saved = 0;
    for (const seed of [1, 2, 3, 4]) whole(seed, 0, (s) => (s.taker === 0 ? [s.rally!.landX > 0 ? -4.4 : 4.4, -1] : null), undefined, (s) => {
      const steps = s.save.open!.steps;
      steps.forEach((x, i) => {
        if (!x.steer) return;
        const next = steps[i + 1];
        if (!next) left++;
        else if (next.hitter === 1) saved++;
      });
    });
    expect(left).toBeGreaterThan(3);
    expect(saved).toBeGreaterThan(3);
  });

  test('what was on screen a moment ago does not change, whoever gets the ball', () => {
    let furthest = 0;
    let claims = 0;
    for (const seed of [8, 9, 10, 11, 12, 13, 14, 15, 16, 17]) for (const wild of [false, true]) {
      const s = new Session(newSave(setupFor(seed), 0));
      const drive = wild ? restless(seed) : chase;
      for (;;) {
        s.skip();
        if (s.over) break;
        s.begin();
        let last: { t: number; at: { x: number; y: number }[] } | null = null;
        const where = (t: number) => [0, 1, 2, 3].map((i) => ({ ...place(s.film!, i, t, spot) }));
        const same = (): void => {
          if (last) where(last.t).forEach((p, i) => (furthest = Math.max(furthest, Math.hypot(p.x - last!.at[i]!.x, p.y - last!.at[i]!.y))));
        };
        live(s, drive, (x) => {
          same();
          if (x.claimed) claims++;
          return true;
        }, (t) => {
          same();
          last = { t, at: where(t) };
        });
        s.finish();
      }
    }
    expect(claims).toBeGreaterThan(2);
    expect(furthest).toBeLessThan(0.05);
  });

  test('a ball that is going out is somebody\'s, until it can be seen that it is out', () => {
    const by = [0, 0, 0, 0];
    for (const seed of [1, 2, 3, 4]) whole(seed, 0, () => null, undefined, (s) => {
      const { over } = s.film!;
      const last = s.film!.strokes.at(-1)!;
      expect(s.chaser(over!.at + 0.01)).toBe(-1);
      if (over!.reason !== 'out') return;
      const seat = s.chaser(over!.at - 0.05);
      by[seat]!++;
      expect(seat >> 1).toBe(1 - (last.hitter >> 1));
      // And when it is mine, that is where I run when I let go of the controls.
      const to = s.place(over!.at - 0.05);
      expect(to !== null).toBe(seat === 0);
      if (!to) return;
      // Whoever was running the other way has to see it and turn around first.
      const at = { ...place(s.film!, 0, over!.at, spot) };
      const from = last.after[0]!;
      const far = Math.hypot(at.x - to[0], at.y - to[1]);
      const time = over!.at - last.at - from.delay;
      if (time > 0.3 && far > Math.hypot(from.x - to[0], from.y - to[1]) + 0.01) expect((at.vx * (to[0] - at.x) + at.vy * (to[1] - at.y)) / far).toBeGreaterThan(1);
    });
    expect(by[0]).toBeGreaterThan(0);
    expect(by[1]).toBeGreaterThan(0);
  });

  /** Plays matches with a stick that is pushed to the net while `pushes`, and else left alone. Says how often my ball was hit and how I went. */
  const strolling = (pushes: (s: Session, t: number) => boolean): { mine: number; hit: number; walks: number; runs: number; served: number; rushed: number } => {
    const n = { mine: 0, hit: 0, walks: 0, runs: 0, served: 0, rushed: 0 };
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const helm = new Helm(0);
      let ball = NaN;
      whole(seed, 0, (x, t) => {
        if (x.since !== ball && x.taker === 0) n.mine++;
        ball = x.since;
        if (pushes(x, t)) helm.set({ kind: 'push', x: 0, y: 1 });
        else if (!helm.idle) helm.set({ kind: 'off' });
        const way = helm.stroll(t, x.since, place(x.film!, 0, t, spot), (slow) => x.way(t, slow), x.exit(t), x.takes(t));
        if (way && helm.idle) {
          const last = x.film!.strokes.findLast((q) => q.at <= t)!;
          if (way[2] === WALK) n.walks++;
          else if (last.shot === 'serve' && last.hitter === 0) n.served++;
          else if (x.taker === 0 || x.chaser(t) === 0) n.runs++;
          else n.rushed++;
        }
        return way;
      }, () => true, (x) => {
        n.hit += x.film!.strokes.filter((q) => q.hitter === 0 && q.contact.kind !== Kind.Serve).length;
        helm.begin();
        const log = copy(x.save.open!);
        expect(rewind(x.save.setup, 0, log, log.steps.length).rally.winner).toBe(x.rally!.winner);
      });
    }
    return n;
  };

  test('whoever leaves the stick alone walks to where they belong, and only hurries for a ball of their own and behind their own serve', () => {
    const { mine, hit, walks, runs, served, rushed } = strolling(() => false);
    expect(mine).toBeGreaterThan(40);
    expect(hit / mine).toBeGreaterThan(0.95);
    expect(runs).toBeGreaterThan(0);
    expect(served).toBeGreaterThan(0);
    expect(walks).toBeGreaterThan(8 * runs);
    expect(rushed).toBe(0);
  });

  test('whoever has run to the net and lets go still gets to their ball', () => {
    const { mine, hit, runs } = strolling((s, t) => s.taker !== 0 || t - s.since < 0.25);
    expect(mine).toBeGreaterThan(40);
    expect(hit / mine).toBeGreaterThan(0.95);
    expect(runs).toBeGreaterThan(5);
  });

  test('a thumb that only knows one way still gets to a ball that is mine, because nobody can turn it in time', () => {
    const { mine, hit } = strolling(() => true);
    expect(mine).toBeGreaterThan(40);
    expect(hit / mine).toBeGreaterThan(0.95);
  });

  test('running to the ball of my partner lets me hit it, or leave it to them after all', () => {
    for (const leaves of [false, true]) {
      let offers = 0;
      let last = '';
      let right = 0;
      const claims = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19].map((seed) => whole(seed, 0, chase, (x) => {
        if (!x.claimed) return true;
        offers++;
        last = `${x.save.open!.number}/${x.save.open!.steps.length}`;
        if (!leaves) return true;
        x.leave();
        expect(x.taker).toBe(1);
        expect(x.moment().kind).toBe('run');
        return null;
      }, (x) => {
        const log = copy(x.save.open!);
        expect(rewind(x.save.setup, 0, log, log.steps.length).rally.winner).toBe(x.rally!.winner);
        log.steps.forEach((step, i) => {
          if (last === `${log.number}/${i}`) right += Number(step.hitter === (leaves ? 1 : 0));
        });
      }).save.keys.flatMap((k) => k.steps).filter((x) => x.claim).length);
      expect(offers).toBeGreaterThan(3);
      expect(right).toBeGreaterThan(0);
      expect(claims.reduce((a, b) => a + b)).toBe(leaves ? 0 : offers);
    }
  });

  test('standing in the circle under a lob gives an overhead, and running away from it does not', () => {
    const seen = { there: [0, 0], away: [0, 0] };
    for (const where of ['there', 'away'] as const) {
      for (let seed = 1; seed <= 20; seed++) {
        const s = new Session(newSave(setupFor(seed), 0));
        for (;;) {
          s.skip();
          if (s.over) break;
          s.begin();
          let ball = -1;
          let at: [number, number] | null = null;
          live(s, (x, t) => {
            if (x.taker !== 0) return null;
            if (ball !== x.since) {
              ball = x.since;
              const u = under(x.rally!, x.film!.strokes.at(-1)!, 0, t - x.since);
              at = u && (where === 'there' ? [u.x, u.y] : [u.x > 0 ? -4 : 4, u.y]);
              if (u) seen[where][1]!++;
            }
            return at;
          }, (x) => {
            if (at && ball === x.since && whenOf(x.chances()[0]!.best) === 'air' && x.rally!.contacts[Kind.Overhead]!.ok) seen[where][0]!++;
            return true;
          });
          s.finish();
        }
      }
    }
    expect(seen.there[1]).toBeGreaterThan(20);
    expect(seen.there[0]! / seen.there[1]!).toBeGreaterThan(0.6);
    // About 40% over 32 matches: under a high lob there is time to run back.
    expect(seen.away[0]! / seen.away[1]!).toBeLessThan(0.5);
  });
});

test('I run out after a ball that leaves over the side, hit it there, and the point can be played again', () => {
  const found: string[] = [];
  // Among the points that I play myself, a ball that I can get to out there does not come in every match.
  for (let seed = 1; seed <= 150 && !found.length; seed++) {
    const s = new Session(newSave(setupFor(seed, 0), 0));
    for (;;) {
      s.skip();
      if (s.over) break;
      s.begin();
      let wide = 0;
      const outside = (x: Session): boolean => x.chances().some((c) => c.when === 'outside');
      live(s, (x, t) => {
        const exit = x.exit(t);
        if (!exit || !x.place(t)) return null;
        // With the stick: I push to the side, and that is enough to get out.
        const [tx, ty] = wayOut(0, place(x.film!, 0, t, spot), exit.side, 0, exit);
        return [tx, ty];
      }, (x) => !outside(x) || x.chances()[0]!.when === 'outside', (t) => {
        if (isOutside(place(s.film!, 0, t, spot).x)) wide++;
      });
      const log = copy(s.save.open!);
      const at = log.steps.findIndex((x) => x.hitter === 0 && x.choice.contact === Kind.Outside);
      if (at >= 0) {
        found.push(`${seed}`);
        expect(rewind(s.save.setup, 0, log, at).rally.contacts[Kind.Outside]!.ok).toBe(true);
        expect(wide).toBeGreaterThan(10);
        expect(rewind(s.save.setup, 0, log, log.steps.length).rally.winner).toBe(s.rally!.winner);
      }
      s.finish();
    }
  }
  expect(found.length).toBeGreaterThan(0);
});
