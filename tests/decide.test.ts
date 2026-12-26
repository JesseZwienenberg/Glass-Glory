import { describe, expect, test } from 'vitest';
import { Kind } from '../src/sim/contact.ts';
import { legalShots } from '../src/sim/shots.ts';
import { previewShot } from '../src/sim/preview.ts';
import { chancesOf, clampSpot, clampTarget, lastSteps, linesFor, plainChoice, plainTarget, shotsAt, usualLine, wayFor, waysOf, withSpot } from '../src/match/options.ts';
import { bodiesAfter, perfectFlight } from '../src/sim/preview.ts';
import { decide } from '../src/sim/policy.ts';
import { sideOf } from '../src/sim/context.ts';
import { bodyAt } from '../src/sim/movement.ts';
import { Rally, newChoice, type Choice } from '../src/sim/rally.ts';
import { Contact, KINDS, findContacts } from '../src/sim/contact.ts';
import { GRID_X, GRID_Y, SHARP, blurOf, coverage, dangerOf, foresee, gridDepth, gridX, lightOf, newField, newLight, openOptions, remark, standing, startChoice, takenBy, theirReach } from '../src/match/read.ts';
import { QUICK_REVIEW, accuracy, compare, judge, labelFor, luckOf, mySteps } from '../src/match/review.ts';
import { explain } from '../src/match/explain.ts';
import { asSeen } from '../src/match/review.ts';
import { rewind, type Session } from '../src/match/session.ts';
import { newestVersion, upgrade } from '../src/app/migrate.ts';
import { playMatch } from './helpers.ts';

const names = { me: 0, names: ['You', 'Bea', 'Cas', 'Dee'] };
const match = playMatch(4);

/** Every moment of the match at which I had to choose. */
function* moments(s: Session) {
  for (const log of s.save.keys) for (const i of mySteps(log, 0)) yield { log, i, r: rewind(s.save.setup, 0, log, i).rally };
}

/** Every ball of ours on its way to them. */
function* flights(s: Session) {
  for (const log of s.save.keys)
    for (let i = 1; i < log.steps.length; i++) {
      if (log.steps[i]!.hitter < 2 || log.steps[i]!.choice.shot === 'serve' || log.steps[i - 1]!.hitter > 1) continue;
      const steps = log.steps.map((x, k) => (k === i - 1 ? { hitter: x.hitter, choice: x.choice } : x));
      yield { r: rewind(s.save.setup, 0, { ...log, steps }, i).rally };
    }
}

describe('the decision screen', () => {
  test('offers two to six shots, and what it greys out is really impossible', () => {
    let blocked = 0;
    for (const { r } of moments(match)) {
      for (const w of waysOf(r)) {
        if (w.kind === Kind.Serve) continue;
        expect(w.shots.length).toBeGreaterThanOrEqual(2);
        expect(w.shots.length).toBeLessThanOrEqual(6);
        for (const b of w.blocked) {
          blocked++;
          expect(w.shots).not.toContain(b.shot);
          expect(b.reason.length).toBeGreaterThan(4);
        }
      }
    }
    expect(blocked).toBeGreaterThan(0);
  });

  test('starts from a choice that is legal and usually good enough', () => {
    let sum = 0;
    let n = 0;
    let warned = 0;
    let other = 0;
    for (const { r } of moments(match)) {
      const c = startChoice(r);
      const way = waysOf(r).find((w) => w.kind === c.contact)!;
      expect(r.contacts[c.contact]!.ok).toBe(true);
      expect(way.shots).toContain(c.shot);
      const p = previewShot(r, c);
      sum += p.chanceIn;
      n++;
      // It only leaves the plain shot when they would put that one away.
      const plain = plainChoice(r);
      const easy = (x: Choice): boolean => dangerOf(takenBy(r, x, previewShot(r, x).flight)) !== '';
      if (easy(c)) warned++;
      if (easy(plain)) other++;
      else expect(c).toEqual(plain);
    }
    expect(sum / n).toBeGreaterThan(0.75);
    expect(other).toBeGreaterThan(0);
    expect(warned).toBeLessThanOrEqual(0.02 * n);
  });

  test('keeps the target and me on court, wherever a finger goes', () => {
    for (const { r } of moments(match)) {
      const c = plainChoice(r);
      for (const [x, y] of [[99, 99], [-99, 1], [0, 0.01], [4, 40]] as const) {
        const [tx, ty] = clampTarget(r, c.shot, x, y);
        expect(Math.abs(tx)).toBeLessThanOrEqual(5);
        expect(ty).toBeGreaterThan(0);
        expect(ty).toBeLessThanOrEqual(10);
        const [px, py] = clampSpot(0, x, -y);
        expect(Math.abs(px)).toBeLessThan(5);
        expect(py).toBeLessThan(0);
        expect(py).toBeGreaterThan(-10);
      }
      for (const w of waysOf(r)) for (const s of w.shots) for (const v of plainTarget(r, w.kind, s)) expect(Number.isFinite(v)).toBe(true);
    }
  });

  test('draws finite zones', () => {
    const ours = [newField(), newField()] as const;
    for (const { r } of moments(match)) {
      const c = withSpot(r, plainChoice(r));
      const cov = coverage(r, c, 0, ours);
      // The quick answer is the same answer.
      expect(coverage(r, c, 0, null)).toEqual(cov);
      const foes = theirReach(r, c, [newField(), newField()]);
      for (const f of [...ours, ...foes]) expect(f.every(Number.isFinite)).toBe(true);
      // I always cover the place where I stand.
      expect(Math.max(...ours[0])).toBeGreaterThan(0);
      const take = takenBy(r, c, perfectFlight(r, c));
      if (take) expect(take.seat).toBeGreaterThan(1);
      if (dangerOf(take)) expect(take!.contact.walls).toBe(0);
    }
  });

  test('lights up what is open, and sharper for who reads the game better', () => {
    const wide = (f: Float32Array): number => f.reduce((n, v) => n + (v > 0.1 ? 1 : 0), 0);
    let beginner = 0;
    let expert = 0;
    let seen = 0;
    for (const { r } of moments(match)) {
      const c = withSpot(r, plainChoice(r));
      if (c.shot === 'serve') continue;
      const [a, b] = theirReach(r, c, [newField(), newField()]);
      const rough = lightOf(a, b, blurOf(30), 1, newLight());
      const sharp = lightOf(a, b, blurOf(95), 1, newLight());
      for (const l of [rough, sharp]) {
        expect(l.field.every((v) => v >= 0 && v <= 1)).toBe(true);
        if (!l.spot) continue;
        expect(l.spot.y).toBeGreaterThan(0);
        expect(Math.abs(l.spot.x)).toBeLessThanOrEqual(4);
      }
      if (!rough.spot || !sharp.spot) continue;
      seen++;
      beginner += wide(rough.field);
      expert += wide(sharp.field);
    }
    expect(seen).toBeGreaterThan(0);
    expect(beginner).toBeGreaterThan(expert);
    // Two players who are everywhere leave nothing to light up.
    expect(lightOf(newField().fill(0.4), newField(), SHARP, 1, newLight()).spot).toBeNull();
  });

  test('knows a target for every shot I can play', () => {
    for (const { r } of moments(match)) {
      const options = openOptions(r);
      for (const w of waysOf(r)) {
        if (w.kind === Kind.Serve) continue;
        for (const s of w.shots) expect(options.some((o) => o.contact === w.kind && o.shot === s && o.ty > 1 && o.ty < 9.1)).toBe(true);
      }
    }
  });

  test('says when they are waiting for the ball there', () => {
    const { r } = [...moments(match)].find((m) => m.r.shots > 0)!;
    const c = { ...plainChoice(r), tx: 4 };
    const away = { ...c, tx: -4 };
    r.aims.fill(1 / 3);
    expect(foresee(r, c)).toBeNull();
    // Nothing but this side so far.
    const side = sideOf(0, c.tx);
    for (let k = 0; k < 3; k++) r.aims[k] = k === side ? 1 : 0;
    expect(foresee(r, c)).toBe('expected');
    expect(foresee(r, away)).toBe('surprise');
    expect(foresee(r, { ...c, shot: 'serve' })).toBeNull();
    // Only worth saying when it makes a hard ball easier for them.
    const take = { seat: 2, comfort: 0.4, contact: r.contacts[c.contact]! };
    expect(remark(r, c, take)).toBe('expected');
    expect(remark(r, c, { ...take, comfort: 0.8 })).toBeNull();
    expect(remark(r, c, null)).toBeNull();
    expect(remark(r, away, { ...take, comfort: 0.8 })).toBe('surprise');
    // It costs me open floor on that side.
    const lit = (from: number, to: number): number => {
      const [a, b] = theirReach(r, c, [newField(), newField()]);
      let n = 0;
      for (let k = 0; k < a.length; k++) if (gridX(k % GRID_X) > from && gridX(k % GRID_X) < to && Math.max(a[k]!, b[k]!) < 0) n++;
      return n;
    };
    const known = lit(2, 5);
    r.aims.fill(1 / 3);
    expect(known).toBeLessThanOrEqual(lit(2, 5));
  });

  test('their zones are the engine\'s own answer', () => {
    const list = Array.from({ length: KINDS + 1 }, () => new Contact());
    let sum = 0;
    let n = 0;
    for (const { r } of moments(match)) {
      const c = withSpot(r, plainChoice(r));
      if (c.shot === 'serve') continue;
      const fields = theirReach(r, c, [newField(), newField()]);
      const bodies = bodiesAfter(r, c);
      for (const [i, j] of [[4, 8], [14, 14], [22, 20], [9, 24]] as const) {
        const f = perfectFlight(r, { ...c, tx: gridX(i), ty: gridDepth(j) });
        for (const seat of [2, 3]) {
          const { legs, player } = r.ctx.seats[seat]!;
          const comfort = findContacts(f, 1, bodies[seat]!, legs, player.leftHanded, 0, 0, list);
          sum += Math.abs(fields[seat - 2]![j * GRID_X + i]! + 0.5 - comfort);
          n++;
        }
      }
    }
    // Between the targets that are asked, the picture is filled in.
    expect(sum / n).toBeLessThan(0.05);
  });

  test('where the picture says they hardly get to it, fewer balls come back', () => {
    const count = { easy: [0, 0], hard: [0, 0] };
    for (const { r } of moments(match)) {
      const c = withSpot(r, plainChoice(r));
      if (c.shot === 'serve') continue;
      const w = new Rally(r.ctx);
      const [a, b] = theirReach(r, c, [newField(), newField()]);
      const cells = Array.from({ length: GRID_X * GRID_Y }, (_, k) => k).filter((k) => gridDepth(Math.floor(k / GRID_X)) > 2 && Math.abs(gridX(k % GRID_X)) < 4);
      const v = (k: number): number => Math.max(a[k]!, b[k]!);
      cells.sort((x, y) => v(x) - v(y));
      for (const [name, k] of [['hard', cells[0]!], ['easy', cells.at(-1)!]] as const) {
        for (let seed = 0; seed < 25; seed++) {
          w.copyFrom(r);
          w.seed = seed * 7717 + 3;
          w.play({ ...c, tx: gridX(k % GRID_X), ty: gridDepth(Math.floor(k / GRID_X)) });
          if (w.winner === 1) continue;
          count[name][0]!++;
          if (w.winner === -1) w.play(decide(w, newChoice()));
          if (w.winner !== 0) count[name][1]!++;
        }
      }
    }
    expect(count.hard[1]! / count.hard[0]!).toBeLessThan(count.easy[1]! / count.easy[0]! - 0.05);
  });

  test('never greys out a shot the engine allows', () => {
    for (const { r } of moments(match)) for (const w of waysOf(r)) {
      const legal = legalShots(r.contacts[w.kind]!, r.shots === 1).map((s) => s.name);
      for (const b of w.blocked) expect(legal).not.toContain(b.shot);
    }
  });
});

describe('the analysis', () => {
  const log = match.save.keys.find((k) => mySteps(k, 0).length > 1)!;
  const step = mySteps(log, 0).at(-1)!;
  const j = judge(match.save.setup, 0, log, 0, step, QUICK_REVIEW);

  test('gives the same answer twice', () => {
    expect(judge(match.save.setup, 0, log, 0, step, QUICK_REVIEW)).toEqual(j);
  });

  test('compares two choices with the same luck', () => {
    const r = asSeen(rewind(match.save.setup, 0, log, step).rally);
    const c = plainChoice(r);
    const same = compare(r, c, c, 5, 40);
    expect(same.gain).toBe(0);
    expect(same.a).toEqual(same.b);
    const one = compare(r, c, { ...c, tx: 3.5, ty: 3 }, 5, 40);
    const other = compare(r, { ...c, tx: 3.5, ty: 3 }, c, 5, 40);
    expect(one.gain).toBeCloseTo(-other.gain, 10);
  });

  test('calls nothing a mistake unless the difference is certain', () => {
    expect(labelFor(0.3, 0.2, false, 0, 1)).not.toMatch(/Mistake|Blunder|Inaccuracy/);
    expect(labelFor(0.4, 0.02, false, 0, 1)).toBe('Blunder');
    expect(labelFor(0, 0.02, true, 0, 1)).toBe('Best');
  });

  test('has something to say about every moment', () => {
    const text = explain(j, names, asSeen(rewind(match.save.setup, 0, log, step).rally));
    expect(text).toMatch(/^[A-Z].+\.$/);
    expect(text).not.toMatch(/undefined|NaN/);
    expect(j.mine.value).toBeGreaterThanOrEqual(0);
    expect(j.best.value).toBeLessThanOrEqual(1);
  });

  test('accuracy and luck stay within bounds', () => {
    expect(accuracy([{ ...j, loss: 0 }])).toBe(100);
    expect(accuracy([{ ...j, loss: 0.5 }])).toBeLessThan(30);
    const luck = luckOf(match.save.swings, match.save.keys, [], 0);
    expect(Math.abs(luck.points)).toBeLessThan(match.save.swings.length / 2);
  });
});

test('saves from a newer version are left alone', () => {
  expect(upgrade('match', newestVersion('match'), { a: 1 })).toEqual({ a: 1 });
  expect(upgrade('match', newestVersion('match') + 1, { a: 1 })).toBeNull();
});

describe('one thing at a time', () => {
  test('a ball is taken out of the air, after the bounce or off the glass, in that order', () => {
    const order = ['air', 'bounce', 'glass'];
    let several = 0;
    for (const { r } of moments(match)) {
      if (r.contacts[Kind.Serve]!.ok) continue;
      const all = chancesOf(r);
      expect(all.flatMap((c) => c.ways.map((w) => w.kind)).sort()).toEqual(waysOf(r).map((w) => w.kind).sort());
      expect(all.map((c) => c.when)).toEqual(order.filter((w) => all.some((c) => c.when === w)));
      if (all.length < 2) continue;
      several++;
      // Letting the first one go by leaves the rest.
      expect(chancesOf(r, new Set([all[0]!.when])).map((c) => c.when)).toEqual(all.slice(1).map((c) => c.when));
      for (const c of all) {
        const { shots, blocked } = shotsAt(c.ways);
        for (const s of shots) expect(wayFor(c.ways, s, c.ways[0]!.kind).shots).toContain(s);
        for (const b of blocked) expect(shots).not.toContain(b.shot);
        expect(plainChoice(r, c.ways.map((w) => w.contact)).contact).toBe(c.best.kind);
      }
    }
    expect(several).toBeGreaterThan(5);
  });

  test('the places to go to are on my own half, and one of them is where I was going', () => {
    let asked = 0;
    for (const { r } of flights(match)) {
      const lines = linesFor(r, 0);
      expect(lines.map((l) => l.place)).toEqual(['net', 'middle', 'back']);
      expect(lines.map((l) => l.at)).toContainEqual(usualLine(r, 0));
      expect(-lines[0]!.at[1]).toBeLessThan(-lines[2]!.at[1]);
      const them = r.contacts.find((c) => c.ok)!;
      const ours = [newField(), newField()] as const;
      const there = standing(r, 0, 0.1, lines[2]!.at, them, ours);
      expect(there.me.y).toBeLessThan(0);
      expect(ours[0].every(Number.isFinite)).toBe(true);
      // Whoever turns around ends up closer to the new place than whoever runs on.
      const turned = new Rally(r.ctx).copyFrom(r);
      turned.turn(0, 0.1, ...lines[2]!.at);
      const end = { x: 0, y: 0, vx: 0, vy: 0 };
      bodyAt(turned.bodies[0]!, r.ctx.seats[0]!.legs, them.t, end);
      expect(Math.hypot(end.x - there.me.x, end.y - there.me.y)).toBeLessThan(0.05);
      asked++;
    }
    expect(asked).toBeGreaterThan(10);
  });

  test('standing still, I can step in or back; running, I can go on or stop', () => {
    expect(lastSteps(0, { x: 0, y: -4, vx: 0, vy: 0 }, [0, -4]).map((p) => p.place)).toEqual(['stay', 'forward', 'back']);
    const [on, stop] = lastSteps(0, { x: 0, y: -8, vx: 0, vy: 4 }, [0, -3]);
    expect(on!.at).toEqual([0, -3]);
    expect(stop!.at[1]).toBeGreaterThan(-8);
    expect(stop!.at[1]).toBeLessThan(-7);
  });
});
