import { describe, expect, test } from 'vitest';
import { Session, newSave, rewind, type SessionSave } from '../src/match/session.ts';
import { overFor, place, type Film } from '../src/match/film.ts';
import { plainChoice } from '../src/match/options.ts';
import { Kind } from '../src/sim/contact.ts';
import { BACK, BACK_DEPTH, NET, WAITS, type Shout } from '../src/sim/formation.ts';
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
/** What I call to my partner at a moment, if anything. */
type Calls = (s: Session, t: number) => Shout | null;
/** Whether to play the ball at a stop, or to let it go by. */
type Answer = (s: Session) => boolean;

/** Plays the point that has just begun against a clock, as the screen does. `calls` says at every frame what I call. */
function live(s: Session, calls: Calls, plays: Answer = () => true, frame: (t: number) => void = () => {}): number {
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
        if (later.length && !plays(s)) s.letGo(later.at(-1)!.when);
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
    const what = calls(s, t);
    if (what) s.call(t, what);
    frame(t);
  }
  return stops;
}

/** A match against the clock. */
function whole(seed: number, me: number, calls: Calls, plays?: Answer, each: (s: Session, stops: number) => void = () => {}, rating?: number, frame?: (s: Session, t: number) => void): Session {
  const s = new Session(newSave(setupFor(seed, rating), me));
  for (;;) {
    s.skip();
    if (s.over) return s;
    s.begin();
    const stops = live(s, calls, plays, frame && ((t) => frame(s, t)));
    each(s, stops);
    s.finish();
  }
}

/** Somebody who changes their mind three times a second. */
function restless(seed: number, every = 0.33): Calls {
  let n = seed;
  const next = (): number => (n = (n * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  let until = 0;
  return (_, t) => {
    if (t <= until && t >= until - every) return null;
    until = t + every;
    return (['up', 'back', 'swap'] as const)[Math.floor(next() * 3)]!;
  };
}

/** Somebody who calls the same thing in every point, a moment after `ball` balls have been hit. */
function once(what: Shout, ball = 1): Calls {
  let point: unknown = null;
  return (s, t) => {
    const { strokes } = s.film!;
    if (point === s.rally!.history || strokes.length < ball || t < s.since + 0.1 || s.save.open!.steps.length < ball) return null;
    point = s.rally!.history;
    return what;
  };
}

describe('running along', () => {
  test('time stands still once for every ball I hit, and never for anything else', () => {
    let stops = 0;
    const s = whole(4, 0, () => null, undefined, (_, n) => (stops += n));
    const mine = s.save.keys.flatMap((k) => k.steps.filter((x) => x.hitter === 0));
    expect(stops).toBe(mine.length);
    // Without a call it is the match as the game plays it.
    expect(copy(s.save)).toEqual(copy(whole(4, 0, () => null).save));
    expect(mine.every((x) => !x.calls)).toBe(true);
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

  test('every call I make is kept, and the point can be played again from it', () => {
    for (const me of [0, 1]) {
      const s = whole(8 + me, me, restless(5 + me), undefined, (x) => {
        const log = copy(x.save.open!);
        const { rally } = rewind(x.save.setup, me, log, log.steps.length);
        expect(rally.winner).toBe(x.rally!.winner);
        log.steps.forEach((step, i) => expect(rewind(x.save.setup, me, log, i).rally.hitter).toBe(step.hitter));
      });
      expect(s.save.keys.flatMap((k) => k.steps.filter((x) => x.calls)).length).toBeGreaterThan(20);
    }
  });

  test('a point that is played again shows everybody where they were, also when somebody chose another way to take the ball', () => {
    const at = (film: Film): unknown[] => film.strokes.map((x) => [x.at, x.hitter, x.shot, // A save doesn't know -0.
      x.after.map((b) => [b.x, b.y, b.tx, b.ty].map((v) => v + 0))]);
    let points = 0;
    for (const seed of [7, 8, 9]) {
      whole(seed, seed % 2, restless(seed, 0.5), undefined, (x) => {
        points++;
        expect(at(rewind(x.save.setup, x.me, copy(x.save.open!), x.save.open!.steps.length, true).film!)).toEqual(at(x.film!));
      }, [0, 3, 5, 7][seed % 4]);
    }
    expect(points).toBeGreaterThan(20);
  });

  test('the game closed halfway goes on with the ball that was in the air', () => {
    const calls = restless(3);
    const s = new Session(newSave(setupFor(2), 0));
    let again = 0;
    for (let points = 0; points < 8; points++) {
      s.skip();
      if (s.over) break;
      s.begin();
      live(s, (x, t) => {
        if (again < 40 && x.taker >= 0 && x.save.open!.steps.length > 1) {
          again++;
          const back = new Session(copy(x.save));
          // As many balls have been hit, but the last one is on its way once more.
          expect(back.save.open!.steps).toHaveLength(x.save.open!.steps.length);
          expect(back.since).toBeCloseTo(x.since, 6);
          expect(back.taker).toBeGreaterThanOrEqual(0);
          live(back, () => null);
          expect(back.moment().kind).toBe('done');
        }
        return calls(x, t);
      });
      s.finish();
    }
    expect(again).toBeGreaterThan(20);
  });

  test('what I called still holds when the game is closed right after it, also before the serve and while I swing', () => {
    const seen = { serve: 0, rally: 0 };
    const calls = restless(7);
    let frame = 0;
    whole(8, 0, (x, t) => {
      if (x.film!.over || x.moment().kind === 'done') return null;
      if (frame++ % 4) return calls(x, t);
      const once = new Session(copy(x.save));
      const twice = new Session(copy(once.save));
      if (x.agreed.line !== null || x.agreed.crossed || x.agreed.waits) seen[x.film!.strokes.length ? 'rally' : 'serve']++;
      // This ball is hit once more, so whether they have set off by now can differ. What they want does not.
      const wants = ({ agreed: { line, crossed, waits } }: Session): unknown => [line, crossed !== waits];
      expect(wants(once)).toEqual(wants(x));
      expect(wants(twice)).toEqual(wants(x));
      return calls(x, t);
    }, undefined, (x) => expect(x.save.open!.waits).toBeUndefined());
    expect(seen.serve).toBeGreaterThan(2);
    expect(seen.rally).toBeGreaterThan(20);
  });

  test('an impatient second swipe does not take back a swap that still waits, and the lines come when it begins', () => {
    const n = { again: 0, begun: 0, shown: 0 };
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      let waited = false;
      let news = -9;
      whole(seed, 0, (s, t) => {
        if (t < news) news = -9;
        const { waits, crossed } = s.agreed;
        if (waited && !waits && crossed && !s.film!.over) {
          n.begun++;
          news = t;
        }
        // My own swing comes first.
        if (t - news < 0.8 && s.going(t) && s.going(t)!.since > news - 0.1) {
          n.shown++;
          news = -9;
        }
        waited = waits && s.film!.strokes.length > 0;
        // Once everybody can see that the point is over there is nothing to call any more.
        if (waits && s.moment().kind !== 'done') {
          expect(s.call(t, 'swap')).toBe(true);
          expect(s.agreed.waits).toBe(true);
          expect(s.agreed.crossed).toBe(crossed);
          n.again++;
        }
        return s.taker > 1 && s.save.open!.steps.length > 1 && !waits && !crossed ? 'swap' : null;
      });
    }
    expect(n.again).toBeGreaterThan(20);
    expect(n.begun).toBeGreaterThan(10);
    expect(n.shown / n.begun).toBeGreaterThan(0.9);
  });

  test('nobody jumps in the film, however wildly I call', () => {
    let jumps = 0;
    let frames = 0;
    for (const seed of [2, 3, 4, 5, 6, 7, 8]) {
      const s = new Session(newSave(setupFor(seed), 0));
      const calls = restless(seed);
      for (let points = 0; points < 6; points++) {
        s.skip();
        if (s.over) break;
        s.begin();
        let last: { x: number; y: number }[] = [];
        live(s, calls, undefined, (t) => {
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

  test('what was on screen a moment ago does not change, whoever gets the ball', () => {
    let furthest = 0;
    for (const seed of [8, 9, 10, 11, 12, 13, 14, 15, 16, 17]) for (const every of [0.33, 1.1]) {
      const s = new Session(newSave(setupFor(seed), 0));
      const calls = restless(seed, every);
      for (;;) {
        s.skip();
        if (s.over) break;
        s.begin();
        let last: { t: number; at: { x: number; y: number }[] } | null = null;
        const where = (t: number) => [0, 1, 2, 3].map((i) => ({ ...place(s.film!, i, t, spot) }));
        const same = (): void => {
          if (last) where(last.t).forEach((p, i) => (furthest = Math.max(furthest, Math.hypot(p.x - last!.at[i]!.x, p.y - last!.at[i]!.y))));
        };
        live(s, calls, () => {
          same();
          return true;
        }, (t) => {
          same();
          last = { t, at: where(t) };
        });
        s.finish();
      }
    }
    expect(furthest).toBeLessThan(0.05);
  });

  test('a ball that is going out is somebody\'s, until it can be seen that it is out', () => {
    const by = [0, 0, 0, 0];
    for (const seed of [1, 2, 3, 4]) whole(seed, 0, () => null, undefined, (s) => {
      const { over } = s.film!;
      const last = s.film!.strokes.at(-1)!;
      expect(s.chaser(over!.at + 0.01)).toBe(-1);
      if (over!.reason !== 'out') return;
      // Far out they can see that sooner.
      const seat = s.chaser(overFor(s.film!, 2 * (1 - (last.hitter >> 1))) - 0.05);
      by[seat]!++;
      expect(seat >> 1).toBe(1 - (last.hitter >> 1));
    });
    expect(by[0]).toBeGreaterThan(0);
    expect(by[1]).toBeGreaterThan(0);
  });

  test('a ball that is mine gets hit, whatever I call', () => {
    for (const calls of [() => null, once('up'), once('back'), once('swap'), restless(9), restless(5, 1)] as Calls[]) {
      const n = { mine: 0, hit: 0 };
      for (const seed of [1, 2, 3, 4]) {
        let ball = NaN;
        whole(seed, 0, (x, t) => {
          if (x.since !== ball && x.taker === 0 && !x.rally!.contacts[Kind.Serve]!.ok) n.mine++;
          ball = x.since;
          return calls(x, t);
        }, undefined, (x) => {
          n.hit += x.film!.strokes.filter((q) => q.hitter === 0 && q.contact.kind !== Kind.Serve).length;
        });
      }
      expect(n.mine).toBeGreaterThan(20);
      expect(n.hit / n.mine).toBeGreaterThan(0.95);
    }
  });

  /** Where the two of us are at the end of a flight after our own balls, when I called this right after the first one (a swap once it has begun), or null when that was no use. */
  const formation = (what: Shout | null): { x: number; y: number }[][] => {
    const seen: { x: number; y: number }[][] = [];
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]) whole(seed, 0, (s, t) => {
      const steps = s.save.open!.steps;
      const ours = steps.length > 1 && steps.at(-1)!.hitter < 2 && s.taker > 1;
      if (ours && t - s.since > 1.6 && !s.agreed.waits) seen.push([0, 1].map((i) => ({ ...place(s.film!, i, t, spot) })));
      const { line, crossed } = s.agreed;
      return ours && what && line === null && !crossed ? what : null;
    });
    return seen;
  };

  test('up brings both of us to the net and back keeps both of us at the glass, until I call something else', () => {
    const deep = (all: { y: number }[][], i: number): number => all.reduce((a, p) => a - p[i]!.y, 0) / all.length;
    const [up, usual, back] = [formation('up'), formation(null), formation('back')];
    for (const i of [0, 1]) {
      expect(deep(up, i)).toBeLessThan(4.4);
      // Against beginners the back is a step closer to the net, so nobody is late for their short volleys.
      expect(deep(back, i)).toBeGreaterThan(BACK_DEPTH - WAITS.most - 0.4);
      // At the net everybody stands a bit further back since `Rules.Measured`: 0.3 to 0.5 over 45 matches, and 0.5 to 0.7 before.
      expect(deep(usual, i)).toBeGreaterThan(deep(up, i) + 0.15);
      expect(deep(usual, i)).toBeLessThan(deep(back, i) - 0.3);
    }
  });

  test('after swap my partner and I are on the side of the other', () => {
    // Seat 0 plays on the right.
    const left = (all: { x: number }[][]): number => all.filter(([a, b]) => a!.x < b!.x).length / all.length;
    const [usual, swapped] = [left(formation(null)), left(formation('swap'))];
    // Now and then they have changed sides to cover for each other.
    expect(Math.min(usual, swapped)).toBeLessThan(0.16);
    expect(Math.max(usual, swapped)).toBeGreaterThan(0.9);
  });

  test('partners who change sides go around each other', () => {
    const passes: number[] = [];
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) {
      let side = 0;
      let nearest = Infinity;
      whole(seed, 0, once('swap'), undefined, () => (side = 0), 0, (s, t) => {
        if (!s.agreed.crossed || side === 2) return;
        const [a, b] = [0, 1].map((i) => ({ ...place(s.film!, i, t, spot) }));
        const across = a!.x - b!.x;
        if (!side) [side, nearest] = [Math.sign(across), Infinity];
        nearest = Math.min(nearest, Math.hypot(across, a!.y - b!.y));
        if (Math.sign(across) === side || Math.abs(across) < 1.2) return;
        passes.push(nearest);
        side = 2;
      });
    }
    expect(passes.length).toBeGreaterThan(40);
    // It was 1 in 7 when whoever went to a place of their own after the hit forgot about the other one.
    expect(passes.filter((d) => d < 0.6).length / passes.length).toBeLessThan(0.06);
  });

  test('nobody jogs to their own ball and has to fly the last metres', () => {
    let fastest = 0;
    let balls = 0;
    for (const seed of [8, 9, 10]) {
      const s = new Session(newSave(setupFor(seed, 0), seed % 2));
      const play = s.play.bind(s);
      s.play = (...choice) => {
        const from = s.since + Math.min(...s.rally!.contacts.filter((c) => c.ok).map((c) => c.t));
        play(...choice);
        const film = s.film!;
        const hit = film.strokes.at(-1)!;
        // Somebody who throws themselves at it does fly the last metres: see `dive.ts`.
        if (hit.shot === 'serve' || hit.contact.dive > 0) return;
        balls++;
        let was = { ...place(film, s.me, from - 0.4, spot) };
        for (let t = from - 0.4 + FRAME; t < hit.at; t += FRAME) {
          const now = { ...place(film, s.me, t, spot) };
          fastest = Math.max(fastest, Math.hypot(now.x - was.x, now.y - was.y) / FRAME);
          was = now;
        }
      };
      const calls = once('swap');
      for (;;) {
        s.skip();
        if (s.over) break;
        s.begin();
        live(s, calls);
        s.finish();
      }
    }
    expect(balls).toBeGreaterThan(20);
    // In twenty-four matches the fastest frames of all are 8.7 to 9.8 m/s: a sprint through the gate that catches up, where they are faster since `Rules.Sprints` (9.3 before). Since `Rules.Ventures` other points are played here, and one in thirteen matches has 10.9 for a tenth of a second. The picture makes one even run of it (`dash.ts`): 7.1 there.
    expect(fastest).toBeLessThan(11.3);
  });

  test('a call holds until the next one or the end of the point', () => {
    let points = 0;
    whole(3, 0, (() => {
      let last: unknown = null;
      let line: number | null = null;
      return (s: Session): Shout | null => {
        if (last !== s.film) {
          last = s.film;
          points++;
          expect(s.agreed).toEqual({ line: null, crossed: false, waits: false });
          line = null;
          return null;
        }
        expect(s.agreed.line).toBe(line);
        if (s.save.open!.steps.length < 2 || line !== null) return null;
        line = points % 2 ? NET : BACK;
        return points % 2 ? 'up' : 'back';
      };
    })());
    expect(points).toBeGreaterThan(5);
  });

  test('what I call while I swing or before a serve is about the ball after that', () => {
    const n = { swing: 0, serve: 0 };
    for (const seed of [1, 2, 3, 4]) {
      const s = new Session(newSave(setupFor(seed), 0));
      for (;;) {
        s.skip();
        if (s.over) break;
        s.begin();
        let was = 0;
        live(s, (x, t) => {
          const { strokes } = x.film!;
          const coming = strokes.find((q) => q.at > t);
          const serving = coming?.contact.kind === Kind.Serve;
          if (!coming || was === coming.at || !(serving || coming.hitter === 0)) return null;
          was = coming.at;
          const { steps } = x.save.open!;
          const [many, last] = [steps.length, steps.at(-1)];
          const calls = JSON.stringify(last?.calls);
          expect(x.call(t, 'back')).toBe(true);
          expect(x.agreed.line).toBe(BACK);
          expect(steps).toHaveLength(many);
          expect(JSON.stringify(last?.calls)).toBe(calls);
          // Nobody is on their way yet.
          expect(x.going(t)).toBeNull();
          n[serving ? 'serve' : 'swing']++;
          return null;
        });
        const first = s.save.open!.steps.find((x) => x.calls);
        if (first && s.rally!.shots > 1) expect(first.calls![0]).toEqual([0, 'back']);
        s.finish();
      }
    }
    expect(n.swing).toBeGreaterThan(20);
    expect(n.serve).toBeGreaterThan(5);
  });

  test('nobody listens while time stands still or once the ball is dead', () => {
    // A point in which the ball comes to me.
    const s = Array.from({ length: 20 }, (_, i) => new Session(newSave(setupFor(5 + i), 0))).find((x) => {
      x.skip();
      x.begin();
      return x.moment().kind === 'shot' || (stepOn(x) && x.moment().kind === 'shot');
    })!;
    let stops = 0;
    while (s.moment().kind !== 'done') {
      if (s.moment().kind === 'shot') {
        stops++;
        expect(s.call(s.due, 'up')).toBe(false);
      }
      if (!stepOn(s)) break;
    }
    expect(stops).toBeGreaterThan(0);
    expect(s.call(s.film!.over!.at + 0.1, 'swap')).toBe(false);
    expect(s.agreed).toEqual({ line: null, crossed: false, waits: false });
  });

  test('the lines on the floor start where I called and end where we are when they hit the ball', () => {
    const off: number[] = [];
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) whole(seed, 0, (s, t) => {
      const way = s.going(t);
      const hit = s.film!.strokes.at(-1)!;
      if (way?.me && way.mate && s.taker > 1 && way.since >= s.since && hit.at > t && hit.at < t + 0.03) {
        for (const [seat, to] of [[0, way.me], [1, way.mate]] as const) {
          const at = place(s.film!, seat, t, spot);
          off.push(Math.hypot(at.x - to.x, at.y - to.y));
        }
      }
      return s.taker > 1 && s.save.open!.steps.length > 1 && s.agreed.line === null ? 'up' : null;
    });
    expect(off.length).toBeGreaterThan(30);
    expect(off.filter((d) => d < 1).length / off.length).toBeGreaterThan(0.7);
  });
});

test('a point from before I called, when I was steered, is played as it was', () => {
  let steered = 0;
  for (const seed of [1, 2, 3]) {
    const s = playMatch(seed);
    for (const log of s.save.keys) log.steps.forEach((step, i) => {
      if (step.hitter < 2 || i + 1 >= log.steps.length) return;
      const old = copy(log);
      old.steps[i]!.steer = [[0.2, 3, -2], [0.5, 1, -3, 0.5]];
      const { rally } = rewind(s.save.setup, 0, old, i + 1);
      steered++;
      expect(rally.bodies[0]).toMatchObject({ tx: 1, ty: -3 });
    });
  }
  expect(steered).toBeGreaterThan(10);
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
      live(s, () => null, (x) => !outside(x) || x.chances()[0]!.when === 'outside', (t) => {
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
