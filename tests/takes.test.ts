/** The strokes that were measured from professionals: what is in them, and what becomes of them on court. */
import * as THREE from 'three';
import { beforeAll, describe, expect, test } from 'vitest';
import { bodyOf, dress } from '../src/data/cast.ts';
import { ballAt, place, wander, type Film } from '../src/match/film.ts';
import { Session, newSave } from '../src/match/session.ts';
import { Kind } from '../src/sim/contact.ts';
import { teamOf } from '../src/sim/court.ts';
import { B } from '../src/view/figure.ts';
import { toScene, type P3 } from '../src/view/space.ts';
import { EARLIER, LASTS, LATER, momentOf, muchOf, raises, rootOf, startOf, stretches, takeFor, type Asked } from '../src/view/take.ts';
import { TAKES } from '../src/view/takes.ts';
import { Troupe, standsAt } from '../src/view/troupe.ts';
import { setupFor, stepOn } from './helpers.ts';
import './on-disk.ts';

const angle = (a: readonly number[], b: readonly number[]): number => Math.acos(Math.min(1, a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!));
const asked = (kind: Asked['kind'], y: number, more: Partial<Asked> = {}): Asked => ({ kind, y, net: 5, from: { x: 0, z: 0 }, to: { x: 0, z: 0 }, luck: 0.3, ...more });

describe('a take', () => {
  test('has an arm that keeps its elbow on one side, and no hand at its own shoulder', () => {
    for (const take of TAKES) {
      for (const [upper, fore] of [['upR', 'foreR'], ['upL', 'foreL']] as const) {
        let last: THREE.Vector3 | null = null;
        for (let u = -0.45; u <= 0.45; u += 0.01) {
          const m = momentOf(take, u);
          const [a, b] = [new THREE.Vector3(...m[upper]), new THREE.Vector3(...m[fore])];
          const bend = a.angleTo(b);
          // Between two rows an arm that swings round folds a little further than in any of them.
          expect(bend, `${take.n} ${upper} at ${u}`).toBeLessThan(3.13);
          const line = a.clone().add(b).normalize();
          const side = a.addScaledVector(line, -a.dot(line)).normalize();
          // Only where it can be seen: an arm that is straight, or folded, has no side.
          if (last && bend > 0.35 && bend < 2.5) expect(side.angleTo(last.addScaledVector(line, -last.dot(line)).normalize()), `${take.n} ${upper} at ${u}`).toBeLessThan(0.7);
          last = side;
        }
      }
    }
  });

  test('is one whole stroke of a body that could be real', () => {
    expect(TAKES.length).toBeGreaterThan(100);
    for (const take of TAKES) {
      const at = momentOf(take, 0);
      expect(Math.hypot(at.root.x, at.root.z), `${take.n}`).toBeLessThan(0.01);
      let last = momentOf(take, -0.95);
      for (let u = -0.94; u <= 0.75; u += 0.01) {
        const now = momentOf(take, u);
        expect(now.hip, `${take.n} at ${u}`).toBeGreaterThan(0.5);
        expect(now.hip, `${take.n} at ${u}`).toBeLessThan(1.35);
        // Nothing turns or runs faster than people do: the racket of the hardest smash turns at some 75 radians a second for a moment, others at 30.
        expect(angle(now.racket, last.racket), `${take.n} at ${u}`).toBeLessThan(take.kind === 'kick' ? 0.8 : 0.62);
        expect(angle(now.upR, last.upR), `${take.n} at ${u}`).toBeLessThan(0.2);
        // The fastest is a sprint to a drop shot, 6.7 metres a second.
        expect(Math.hypot(now.root.x - last.root.x, now.root.z - last.root.z), `${take.n} at ${u}`).toBeLessThan(0.07);
        last = now;
      }
    }
  });

  test('has feet that stand still, or are on their way', () => {
    for (const take of TAKES) {
      for (let u = -0.9; u <= 0.7; u += 0.01) {
        const [a, b] = [momentOf(take, u), momentOf(take, u + 0.01)];
        a.feet.forEach((foot, i) => {
          const next = b.feet[i]!;
          if (foot.k >= 0 || next.k >= 0) return;
          const moved = Math.hypot(next.x + b.root.x - foot.x - a.root.x, next.z + b.root.z - foot.z - a.root.z);
          expect(moved, `${take.n} at ${u}`).toBeLessThan(0.045);
          expect(foot.up, `${take.n} at ${u}`).toBe(0);
        });
      }
      // Real steps: nobody hangs in the air, and nobody runs without them. The leg thrown up behind a smash stays up longest, and the one that goes back in a jump for it.
      for (const steps of take.up) for (const [from, to] of steps) expect(to! - from!, `${take.n}`).toBeLessThan(take.kind === 'kick' ? 1.02 : 0.56);
    }
  });

  test('is there for every stroke that was filmed, at the height of the ball, and for nothing else', () => {
    for (const [kind, heights] of Object.entries({ fh: [0.3, 1.1], bh: [0.3, 1], lob: [0.3, 0.9], bhlob: [0.3, 0.9], vol: [0.6, 1.5], bhvol: [0.6, 1.5], dig: [0.3, 1], bhdig: [0.3, 1], serve: [0.8, 0.8] })) {
      for (const y of heights) {
        const take = takeFor(asked(kind as Asked['kind'], y, { luck: 0.5 }));
        expect(take, `${kind} at ${y}`).toBeDefined();
        expect(Math.abs(TAKES[take!]!.at[1]! - y), `${kind} at ${y}`).toBeLessThan(0.6);
      }
    }
    for (const kind of ['bandeja', 'vibora', 'overhead', 'kick', 'rulo'] as const) expect(TAKES[takeFor(asked(kind, 2.6))!]!.at[1]).toBeGreaterThan(1.7);
    for (const kind of ['tweener', 'back', 'under'] as const) expect(takeFor(asked(kind, 0.6)), kind).toBeUndefined();
  });

  test('fits where somebody comes from, and is not the same one every time', () => {
    const many = Array.from({ length: 60 }, (_, i) => takeFor(asked('bandeja', 2.4, { luck: i / 60 })));
    expect(new Set(many).size).toBeGreaterThan(5);
    const back = [0.1, 0.3, 0.5, 0.7, 0.9].map((luck) => rootOf(TAKES[takeFor(asked('bandeja', 2.4, { from: { x: 0, z: 1.8 }, luck }))!]!, -EARLIER).z);
    const forward = [0.1, 0.3, 0.5, 0.7, 0.9].map((luck) => rootOf(TAKES[takeFor(asked('bandeja', 2.4, { from: { x: 0, z: -0.6 }, luck }))!]!, -EARLIER).z);
    expect(Math.min(...back)).toBeGreaterThan(Math.max(...forward));
    expect(LATER).toBeGreaterThan(0);
  });

  test('reaches a higher ball with the legs first and then with the arm', () => {
    for (const take of TAKES) {
      const room = stretches(momentOf(take, 0));
      expect(room, `${take.n}`).toBeLessThanOrEqual(0.3);
      expect(raises(take, take.at[1]!).by, `${take.n}`).toBe(0);
      expect(raises(take, take.at[1]! + room * 0.9).by, `${take.n}`).toBe(0);
      let last = 0;
      for (const more of [0.1, 0.2, 0.3, 0.5, 0.8]) {
        const { x, z, by, angle } = raises(take, take.at[1]! + more);
        // Never more than it takes, and the ball comes closer to the body by as much as the arm goes up.
        expect(by, `${take.n}`).toBeLessThanOrEqual(Math.max(0, more - room) + 1e-9);
        expect(by, `${take.n}`).toBeGreaterThanOrEqual(last);
        expect(angle, `${take.n}`).toBeLessThan(Math.PI * 0.9);
        expect(Math.hypot(x, z), `${take.n}`).toBeLessThan(0.95);
        last = by;
      }
    }
  });

  test('starts when the ball is on its way, and is whole at the hit', () => {
    for (const since of [0.3, 0.6, 1, 3]) {
      expect(muchOf(startOf(since), since)).toBe(0);
      expect(muchOf(0, since)).toBeCloseTo(1, 5);
      expect(muchOf(LASTS, since)).toBe(0);
      if (since > 0.4) expect(startOf(since)).toBeGreaterThanOrEqual(-since);
    }
  });
});

describe('a good player', () => {
  const films: Film[] = [];
  const troupe = new Troupe();
  beforeAll(() => {
    troupe.cast(['a', 'b', 'c', 'd'].map((id, i) => dress(id, bodyOf(id), i < 2)), [false, true, false, true], () => ({ group: new THREE.Group(), leave: () => {} }));
    for (let seed = 1; films.length < 48; seed++) {
      const s = new Session(newSave(setupFor(seed, 1), 0));
      while (!s.over && films.length < seed * 8) {
        s.skip();
        if (s.over) break;
        s.begin();
        while (stepOn(s));
        films.push(s.film!);
        s.finish();
      }
    }
  });
  const ballOf = (f: Film, t: number): P3 => {
    const [, x, y, z] = ballAt(f, t);
    return toScene(x, y, z);
  };
  const bone = (seat: number, b: number): THREE.Vector3 => new THREE.Vector3().setFromMatrixPosition(troupe.actors[seat]!.figure.bones[b]!.matrixWorld);
  const watch = (f: Film, from: number, to: number, each: (t: number) => void): void => {
    for (let t = from; t <= to; t += 1 / 60) {
      troupe.update(f, t, 1 / 60, ballOf(f, t));
      each(t);
    }
  };

  test('holds the ball in the free hand until it is dropped for the serve', () => {
    let seen = 0;
    for (const f of films) {
      const s = f.strokes[0]!;
      let was: P3 | null = null;
      watch(f, s.at - 0.9, s.at, (t) => {
        const ball = troupe.held(f, t, ballOf(f, t));
        const hand = bone(s.hitter, f.left[s.hitter] ? B.handR : B.handL);
        if (s.at - t > 0.7) expect(hand.distanceTo(new THREE.Vector3(ball.x, ball.y, ball.z))).toBeLessThan(0.14);
        if (was) expect(Math.hypot(ball.x - was.x, ball.y - was.y, ball.z - was.z) * 60).toBeLessThan(9);
        was = ball;
        seen++;
      });
      // At the hit it is the ball of the engine.
      const at = ballOf(f, s.at);
      expect(troupe.held(f, s.at, at)).toEqual(at);
    }
    expect(seen).toBeGreaterThan(500);
  });

  test('comes down in a split step after the other pair hits, wider than before', () => {
    const [high, low, narrow, wide]: number[][] = [[], [], [], []];
    for (const f of films) {
      f.strokes.forEach((s, i) => {
        const next = f.strokes[i + 1];
        if (!next || next.at - s.at < 0.9 || s.shot === 'serve') return;
        const seat = [0, 1, 2, 3].find((k) => teamOf(k) !== teamOf(s.hitter) && k !== next.hitter)!;
        const spot = { x: 0, y: 0, vx: 0, vy: 0 };
        if ([-0.6, -0.4, -0.2, 0, 0.2, 0.34].some((u) => { const p = place(f, seat, s.at + u, spot); return Math.hypot(p.vx, p.vy) > 0.8; })) return;
        if (f.strokes.some((x) => x.hitter === seat && Math.abs(x.at - s.at) < 1.6)) return;
        const hips = (): number => (bone(seat, B.thighL).y + bone(seat, B.thighR).y) / 2;
        const apart = (): number => { const [l, r] = [bone(seat, B.footL), bone(seat, B.footR)]; return Math.hypot(l.x - r.x, l.z - r.z); };
        watch(f, s.at - 0.7, s.at + 0.36, (t) => {
          const u = t - s.at;
          if (Math.abs(u + 0.4) < 1 / 120) { high!.push(hips()); narrow!.push(apart()); }
          if (Math.abs(u - 0.34) < 1 / 120) { low!.push(hips()); wide!.push(apart()); }
        });
      });
    }
    const mean = (l: readonly number[]): number => l.reduce((a, b) => a + b, 0) / l.length;
    expect(low!.length).toBeGreaterThan(10);
    expect(mean(high!) - mean(low!)).toBeGreaterThan(0.03);
    // The one in the middle: somebody who has only just stopped running still has their feet far apart.
    const wider = wide!.map((w, i) => w - narrow![i]!).sort((a, b) => a - b);
    expect(wider[Math.floor(wider.length / 2)]).toBeGreaterThan(0.02);
  });

  test('is where a camera was told it would be at the hit, and volleys from the floor', () => {
    let [seen, volleys] = [0, 0];
    for (const f of films.slice(0, 12)) {
      let from = f.strokes[0]!.at - 0.5;
      for (const s of f.strokes) {
        const told = standsAt(f, s.hitter, s.at);
        watch(f, from, s.at, () => {});
        from = s.at + 1 / 60;
        if (s.trick) continue;
        const { x, z } = troupe.steps()[s.hitter]!;
        // A camera doesn't know that an arm needed room beside the fence, or that somebody outside is still on their way around the end of the wire when the ball is there: more than
        // 0.7 metres in one of ten of those strokes, and up to 1.6 metres in 93 of them. The racket is in time.
        const { room: { side, net, back }, figure: { bones, dims } } = troupe.actors[s.hitter]!;
        expect(Math.hypot(x - told.x, z - told.z)).toBeLessThan((s.contact.kind === Kind.Outside ? 1.7 : 0.12) + Math.hypot(side, net, back));
        troupe.update(f, s.at, 1 / 120, ballOf(f, s.at));
        const ball = toScene(s.contact.x, s.contact.y, s.contact.z);
        // Whoever reaches as far up as they can for a tap out has the ball a little above the middle of the racket (`TIPTOE` in `pose.ts`), so that they don't have to jump for it.
        expect(new THREE.Vector3(0, dims.sweet, 0).applyMatrix4(bones[B.racket]!.matrixWorld).distanceTo(new THREE.Vector3(ball.x, ball.y, ball.z))).toBeLessThan(s.shot === 'tapout' ? 0.08 : 0.03);
        seen++;
        // 22 in 100 of them hopped more than 12 centimetres, because the ball was higher than in the take (Jesse, 1 January: "jumping a bit unnaturally high").
        if (s.contact.kind !== Kind.Volley || ball.y > 1.6) continue;
        expect(Math.min(...[B.footL, B.footR].map((b) => bone(s.hitter, b).y)) - dims.rest['ankleL']!.y, `a ball at ${ball.y.toFixed(2)} m`).toBeLessThan(0.12);
        volleys++;
      }
    }
    expect(seen).toBeGreaterThan(40);
    expect(volleys).toBeGreaterThan(10);
  });

  test('has feet that stand on the floor or make a real step, also when a stroke begins or ends', () => {
    const glides: number[] = [];
    const stands: number[] = [];
    const steps: number[] = [];
    for (const f of films.slice(0, 12)) {
      const was = new Map<string, { x: number; z: number; low: number; since: number; k: number }>();
      watch(f, f.strokes[0]!.at - 0.6, f.over!.at, (t) => {
        troupe.actors.forEach(({ puppet }, seat) => puppet.feet!.forEach((foot, i) => {
          const side = (i === 0) === !puppet.left;
          const [toe, ankle] = [bone(seat, side ? B.toeL : B.toeR), bone(seat, side ? B.footL : B.footR)];
          const old = was.get(`${seat}${i}`);
          const far = old ? Math.hypot(toe.x - old.x, toe.z - old.z) : 0;
          // As low as a foot that stands, but on its way over the floor.
          const low = toe.y < 0.06 && ankle.y < 0.135 && far > 1 / 60 ? (old?.low ?? 0) + far : 0;
          if (old && low === 0 && old.low > 0) glides.push(old.low);
          const turned = !old || old.k < 0 !== foot.k < 0;
          if (old && turned) (old.k < 0 ? stands : steps).push(t - old.since);
          was.set(`${seat}${i}`, { x: toe.x, z: toe.z, low, since: turned ? t : old.since, k: foot.k });
        }));
      });
    }
    expect(steps.length).toBeGreaterThan(500);
    // In 28 points two of 2,400 went on for more than 0.45 metres, right after a stroke, and one of 2,400 in other points.
    expect(glides.filter((far) => far > 0.45).length / glides.length).toBeLessThan(0.004);
    expect(Math.max(...glides)).toBeLessThan(0.75);
    // Nobody hangs in the air, and a foot that has come down stays there for a moment.
    // Once in 8,000 steps somebody who sprints off right after a stroke makes two of one: the toes come within three centimetres of the floor and go on.
    expect(steps.filter((x) => x > 1.1).length).toBeLessThan(2);
    expect(Math.max(...steps)).toBeLessThan(1.3);
    expect(steps.filter((x) => x > 0.65).length / steps.length).toBeLessThan(0.02);
    expect(stands.filter((x) => x < 0.075).length / stands.length).toBeLessThan(0.08);
  });

  test('goes to the ball with the whole body bit by bit, however far it is', () => {
    let seen = 0;
    for (const f of films) {
      for (const s of f.strokes) {
        const seat = s.hitter;
        const { cue } = troupe.actors[seat]!;
        // Right beside the fence, where nobody gets past 4.6, there is no room to stand where the stroke wants it, and the hips have to make up for that.
        if (Math.abs(standsAt(f, seat, s.at).x) > 4.58) continue;
        // Whoever jumped for another ball less than a second ago is still on the way down from that one.
        const high = Math.max(s.contact.z, ...f.strokes.filter((q) => q.hitter === seat && q.at < s.at && q.at > s.at - 1).map((q) => q.contact.z));
        let was: THREE.Vector3 | null = null;
        watch(f, s.at - 0.45, s.at + 0.4, (t) => {
          const hips = bone(seat, B.pelvis).sub(new THREE.Vector3(cue.x, 0, cue.z));
          // Legs that jump as high as people can make some 5 metres per second of it, and for the highest tap out of all (1 in 4,000 strokes) 7.
          if (was && t > s.at - 0.38) expect(hips.distanceTo(was) * 60, `${s.shot} at ${s.contact.z.toFixed(2)} m`).toBeLessThan(high > 3 ? 7.5 : high > 1.8 ? 6.5 : 4.5);
          was = hips;
          seen++;
        });
      }
    }
    expect(seen).toBeGreaterThan(4000);
  });

  test('breaks off the way of a stroke when somebody steers them away after it', () => {
    const behind: number[] = [];
    for (const f of films) {
      const s = f.strokes.findLast((x) => !x.trick)!;
      const { x, y } = place(f, s.hitter, s.at + 0.1, { x: 0, y: 0, vx: 0, vy: 0 });
      const led: Film = { ...f, strokes: [...f.strokes.slice(0, f.strokes.indexOf(s)), { ...s, turns: [...s.turns] }], over: { ...f.over!, at: s.at + 3 } };
      wander(led, s.hitter, s.at + 0.1, x < 0 ? x + 4 : x - 4, y);
      const spot = place(led, s.hitter, s.at + 0.4, { x: 0, y: 0, vx: 0, vy: 0 });
      const [at, to] = [standsAt(led, s.hitter, s.at + 0.4), toScene(spot.x, spot.y)];
      behind.push(Math.hypot(at.x - to.x, at.z - to.z));
    }
    expect(behind.length).toBeGreaterThan(20);
    expect(behind.reduce((a, b) => a + b, 0) / behind.length).toBeLessThan(0.4);
  });
});
