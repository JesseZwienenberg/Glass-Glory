/** A smash that flies back over the net, and the others at that net: a jump and a tap out, a touch, or an arm over the net. */
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { bodyOf, dress } from '../src/data/cast.ts';
import { newFilm, shoot, type Film } from '../src/match/film.ts';
import { chancesOf, clampTarget, describeContact, dialsOn, plainChoice, plainTarget, waysOf, withSpot } from '../src/match/options.ts';
import { inTheWay } from '../src/match/overhead.ts';
import { startChoice } from '../src/match/read.ts';
import { momentName, momentsOf } from '../src/match/replay.ts';
import { endingOf } from '../src/match/story.ts';
import { FLIES, HOOK, Kind, LEAP, MAX_HEIGHT, type Contact } from '../src/sim/contact.ts';
import { contextOf, playBy } from '../src/sim/context.ts';
import { HALF_WIDTH, facing, netHeight, partnerOf, teamOf } from '../src/sim/court.ts';
import { NOW, Rules } from '../src/sim/craft.ts';
import { WONDER } from '../src/sim/movement.ts';
import { makePlayer, mindOf } from '../src/sim/players.ts';
import { decide } from '../src/sim/policy.ts';
import { perfectFlight } from '../src/sim/preview.ts';
import { Rally, newChoice, type Choice } from '../src/sim/rally.ts';
import { legalShots } from '../src/sim/shots.ts';
import type { SimPlayer } from '../src/sim/types.ts';
import { B } from '../src/view/figure.ts';
import { Troupe } from '../src/view/troupe.ts';
import './on-disk.ts';

const context = (seed: number, rating: number): ReturnType<typeof contextOf> => {
  const p = (k: number): SimPlayer => makePlayer({ id: `c${seed}-${k}`, rating });
  return contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf);
};

/**
 * Whether one of the others is at the net for the smash of this ball `c`. Since `Rules.Home` a smash home is back there too fast for whoever still
 * has to come from the back.
 */
const atTheNet = (r: Rally, c: Contact): boolean =>
  r.ctx.rules < Rules.Home || [0, 1, 2, 3].some((i) => teamOf(i) !== teamOf(r.hitter) && (Math.abs(r.bodyOf(i, c.t).y) < 3.5 || Math.abs(r.later[i]?.ty ?? 9) < FLIES.near));
/** Points in which somebody close to the net smashes as hard as they can, straight on, with one of the others at the net. `after` gets the ones that fly back over the net, and can play the same smash `again` while one of the others is steered. */
function smashes(rating: number, after: (r: Rally, smasher: number, film: Film, again: (steered: number) => Rally) => boolean, points = 5000, rules: Rules = NOW): void {
  for (let seed = 1; seed < points; seed++) {
    const ctx = context(seed, rating);
    playBy(ctx, rules);
    const r = new Rally(ctx).start(seed, seed % 4, seed % 2 === 0);
    r.history = [];
    const film = newFilm(r);
    while (!r.over) {
      const own = decide(r, newChoice());
      const h = r.hitter;
      const c = r.contacts[Kind.Overhead]!;
      const hard = own.shot !== 'serve' && c.ok && c.comfort > 0.4 && Math.abs(c.y) < 4.5 && legalShots(c, r.isReturn).some((s) => s.name === 'kick') && atTheNet(r, c);
      const ch: Choice = hard ? { contact: Kind.Overhead, shot: 'kick', risk: 'bold', power: 1, spin: 1, tx: Math.max(-3, Math.min(3, c.x)), ty: facing(teamOf(h)) * 6.5, px: NaN, py: NaN } : { ...own };
      const flight = hard ? perfectFlight(r, ch) : null;
      const was = hard ? new Rally(r.ctx).copyFrom(r) : r;
      shoot(film, r, { ...ch });
      const again = (steered: number): Rally => {
        was.steerable = steered;
        was.play({ ...ch });
        return was;
      };
      if (flight && flight.backT < Infinity && !after(r, h, film, again)) return;
    }
  }
}
/** The moments in which the others can do something about it. */
function caughtBy(rating: number, count: number, rules: Rules = NOW): Rally[] {
  const out: Rally[] = [];
  smashes(rating, (r) => {
    if (!r.over && (r.contacts[Kind.Leap]!.ok || r.contacts[Kind.Over]!.ok)) {
      const now = new Rally(r.ctx).copyFrom(r);
      now.history = [];
      out.push(now);
    }
    return out.length < count;
  }, 5000, rules);
  return out;
}
/** A low one, for an arm over the net, is rare since `Rules.Home`: what comes home comes fast. So many of these are from just before that. */
const good = [...caughtBy(0, 100), ...caughtBy(0, 90, Rules.Blunt)];
const leaps = good.filter((r) => r.contacts[Kind.Leap]!.ok && !r.contacts[Kind.Leap]!.barely);
const barely = good.filter((r) => r.contacts[Kind.Leap]!.ok && r.contacts[Kind.Leap]!.barely);
const overs = good.filter((r) => r.contacts[Kind.Over]!.ok);
/** This ball as it is ready on my screen. */
const answer = (r: Rally, contact: 9 | 10): Choice => {
  const shot = legalShots(r.contacts[contact]!, r.isReturn)[0]!.name;
  const [tx, ty] = plainTarget(r, contact, shot);
  return withSpot(r, { contact, shot, risk: 'normal', power: 0, spin: 0, tx, ty, px: NaN, py: NaN });
};
/** In how many of these the pair that catches it wins the point. */
function wins(list: readonly Rally[], contact: 9 | 10): number {
  let won = 0;
  for (const r of list) {
    const next = new Rally(r.ctx).copyFrom(r);
    next.play(answer(next, contact));
    while (!next.over) next.play(decide(next, newChoice()));
    if (next.winner === teamOf(r.hitter)) won++;
  }
  return won / list.length;
}

describe('a smash that flies back over the net', () => {
  test('is taken at the net with a jump, or over it when it is low', () => {
    expect(leaps.length).toBeGreaterThan(15);
    expect(barely.length).toBeGreaterThan(15);
    expect(overs.length).toBeGreaterThan(30);
    for (const r of good) {
      const own = -facing(teamOf(r.hitter));
      const [up, over] = [r.contacts[Kind.Leap]!, r.contacts[Kind.Over]!];
      if (up.ok) {
        expect(up.y * own).toBeGreaterThan(LEAP.to - 0.01);
        expect(up.z).toBeGreaterThan(LEAP.low - 0.01);
        expect(up.z).toBeLessThan(MAX_HEIGHT + LEAP.more);
        expect(legalShots(up, false).map((s) => s.name)).toEqual([up.barely ? 'touch' : 'tapout']);
      }
      if (over.ok) {
        // The ball has to be past the net by itself.
        expect(-over.y * own).toBeGreaterThan(HOOK.from - 0.01);
        expect(-over.y * own).toBeLessThan(HOOK.to + 0.01);
        expect(over.z).toBeLessThan(HOOK.high + 0.01);
        expect(legalShots(over, false).map((s) => s.name)).toEqual(['hook']);
      }
      if (up.ok && over.ok) expect(over.t).toBeGreaterThan(up.t);
    }
  });

  test('is a point for whoever is good at it', () => {
    expect(wins(overs, Kind.Over)).toBeGreaterThan(0.8);
    expect(wins(leaps, Kind.Leap)).toBeGreaterThan(0.5);
    expect(wins(barely, Kind.Leap)).toBeLessThan(0.5);
  });

  test('a tap out leaves over the side, and a hook falls down on their side of the net', () => {
    const out = leaps.filter((r) => perfectFlight(r, answer(r, Kind.Leap)).leftT < Infinity);
    expect(out.length / leaps.length).toBeGreaterThan(0.6);
    for (const r of overs) {
      const f = perfectFlight(r, answer(r, Kind.Over));
      expect(f.netCounts).toBe(true);
      expect(f.bounceY * facing(teamOf(r.hitter))).toBeGreaterThan(0);
      expect(r.contacts[Kind.Over]!.z).toBeGreaterThan(0);
      expect(netHeight(r.contacts[Kind.Over]!.x)).toBeLessThan(1);
    }
  });

  test('is out of reach for weak players, who hit it like any other ball off the glass', () => {
    let back = 0;
    smashes(7, (r) => {
      expect(r.over || (!r.contacts[Kind.Leap]!.ok && !r.contacts[Kind.Over]!.ok)).toBe(true);
      return ++back < 10;
    }, 1500);
    for (const { legs } of context(1, 7).seats) expect(legs.leap).toBe(0);
  });

  test('takes practice: the best do it often, a level 3 now and then, and a level 4.5 not at all', () => {
    const often = (rating: number, rules: Rules = NOW, n = 150): number => {
      let [back, can] = [0, 0];
      for (let seed = 1; back < n; seed++) {
        // Smashed by a level 0, whoever is on the other side. Nobody has traits: somebody who is good at smashes for a 4.5 does it once in 150.
        const p = (k: number): SimPlayer => makePlayer({ id: `p${seed}-${k}`, rating: k < 2 ? 0 : rating, traits: null });
        const ctx = contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf);
        playBy(ctx, rules);
        const r = new Rally(ctx).start(seed, seed % 4, seed % 2 === 0);
        while (!r.over) {
          const own = { ...decide(r, newChoice()) };
          const c = r.contacts[Kind.Overhead]!;
          if (r.hitter < 2 && own.shot !== 'serve' && c.ok && c.comfort > 0.4 && Math.abs(c.y) < 4.5 && legalShots(c, r.isReturn).some((s) => s.name === 'kick') && atTheNet(r, c)) {
            const ch: Choice = { contact: Kind.Overhead, shot: 'kick', risk: 'bold', power: 1, spin: 1, tx: Math.max(-3, Math.min(3, c.x)), ty: 6.5, px: NaN, py: NaN };
            if (perfectFlight(r, ch).backT < Infinity) {
              const m = new Rally(ctx).copyFrom(r);
              m.play(ch);
              back++;
              if (!m.over && (m.contacts[Kind.Leap]!.ok || m.contacts[Kind.Over]!.ok)) can++;
            }
          }
          r.play(own);
        }
      }
      return can / back;
    };
    const [best, third, fair] = [often(0, Rules.Blunt), often(3, Rules.Blunt), often(4.5)];
    // One in three: the others were too far away.
    expect(best).toBeGreaterThan(0.27);
    expect(third).toBeLessThan(0.8 * best);
    expect(third).toBeGreaterThan(0.08);
    expect(fair).toBe(0);
    // Since `Rules.Home` the best smash home comes back so fast that even somebody who waits for it at the net can only jump for one in seven. And since `Rules.Returns` the hardest one
    // from close by flies over them: one in sixteen. The ones from halfway up the court come lower, see `returns.test.ts`.
    const now = often(0, NOW, 300);
    expect(now).toBeGreaterThan(0.03);
    expect(now).toBeLessThan(best);
    expect(often(4.5, Rules.Passed)).toBeGreaterThan(0.1);
  });

  test('was not caught in points from before', () => {
    expect(NOW).toBeGreaterThanOrEqual(Rules.Tap);
    const old = context(1, 0);
    expect(old.seats.every((s) => s.legs.leap > 0 && s.legs.wonder === WONDER.now)).toBe(true);
    playBy(old, Rules.Arm);
    expect(old.seats.every((s) => s.legs.leap === 0 && s.legs.wonder < 0)).toBe(true);
    playBy(old, NOW);
    expect(old.seats.every((s) => s.legs.leap > 0)).toBe(true);
  });

  test('somebody who is steered does not take it from a partner who is nearer', () => {
    let [n, same] = [0, 0];
    smashes(0, (r, _, _film, again) => {
      if (r.over) return true;
      // The other one of that pair could set off at once this time.
      const next = again(partnerOf(r.hitter));
      if (next.over) return true;
      n++;
      if (next.hitter === r.hitter) same++;
      return n < 60;
    });
    expect(same / n).toBeGreaterThan(0.9);
  });

  test('the computer players do all three, and the same ball always gets the same answer', () => {
    const did = new Map<string, number>();
    for (const r of good) {
      const ch = decide(r, newChoice());
      expect(decide(new Rally(r.ctx).copyFrom(r), newChoice()).shot).toBe(ch.shot);
      did.set(ch.shot, (did.get(ch.shot) ?? 0) + 1);
    }
    // A touch is only for a ball that they hardly get to: about one in 25.
    for (const [shot, least] of [['tapout', 20], ['touch', 2], ['hook', 20]] as const) expect(did.get(shot) ?? 0, shot).toBeGreaterThanOrEqual(least);
  });
});

describe('on my screen', () => {
  test('the list has a tap out and a reach over the net, and without a choice the surer one is ready', () => {
    for (const r of good) {
      const shots = waysOf(r).flatMap((w) => w.shots);
      const [up, over] = [r.contacts[Kind.Leap]!, r.contacts[Kind.Over]!];
      if (over.ok) expect(shots).toContain('hook');
      if (up.ok && !up.barely) expect(shots).toContain('tapout');
      if (over.ok && plainChoice(r).contact === Kind.Leap) expect(over.comfort).toBeLessThan(up.comfort);
      expect(startChoice(r).tx).not.toBeNaN();
    }
    for (const shot of ['tapout', 'touch', 'hook'] as const) expect(dialsOn(shot)).toBe(false);
  });

  test('there is a place at the net to run to, on my own side', () => {
    for (const r of good) {
      const [first] = chancesOf(r);
      const c = [r.contacts[Kind.Leap]!, r.contacts[Kind.Over]!].find((x) => x.ok)!;
      const at = inTheWay(c, r.hitter)!;
      expect(first).toBeDefined();
      expect(at.y * -facing(teamOf(r.hitter))).toBeGreaterThan(0.3);
      expect(at.y * -facing(teamOf(r.hitter))).toBeLessThan(2);
      expect(Math.abs(at.x)).toBeLessThan(HALF_WIDTH);
      expect(describeContact(c).length).toBeGreaterThan(8);
    }
  });

  test('I aim a tap out close behind the net, and a hook along the net', () => {
    for (const r of leaps) {
      const dir = facing(teamOf(r.hitter));
      const [, near] = clampTarget(r, 'tapout', 0, 0, Kind.Leap);
      const [, far] = clampTarget(r, 'tapout', 0, 9 * dir, Kind.Leap);
      expect(near * dir).toBeCloseTo(0.3);
      expect(far * dir).toBeCloseTo(5);
    }
    for (const r of overs) expect(Math.abs(clampTarget(r, 'hook', 9, 9, Kind.Over)[0] - r.contacts[Kind.Over]!.x)).toBeLessThan(1.5);
  });
});

describe('on court', () => {
  const films: { film: Film; i: number; rules: Rules }[] = [];
  // Before `Rules.Reflex` one of the others now and then got to a tap that was already on its way out. Nobody is that fast any more.
  for (const [rules, count] of [[NOW, 45], [Rules.Wish, 90]] as const) {
    const enough = films.length + count;
    smashes(0, (r, _, film) => {
      if (r.over) return true;
      const i = film.strokes.length;
      const ch = { ...decide(r, newChoice()) };
      if (ch.contact !== Kind.Leap && ch.contact !== Kind.Over) return true;
      shoot(film, r, ch);
      films.push({ film, i, rules });
      return films.length < enough;
    }, 5000, rules);
  }

  test('it is shown again after the point, but not a touch or a tap that they got back, and the text says what happened', () => {
    const names = { names: ['You', 'Bea', 'Cas', 'Dee'], me: 0 };
    const shouts = new Set<string>();
    const again = new Set<string>();
    let inside = 0;
    for (const { film, i } of films) {
      if (!film.over) continue;
      // Hardly ever there are two in one point, and then the last one comes back.
      if (film.strokes.slice(i + 1).some((s) => s.shot === 'tapout' || s.shot === 'hook')) continue;
      const { shot, hitter, path } = film.strokes[i]!;
      const last = i === film.strokes.length - 1;
      // On its way out, and gone unless one of the others was there before the fence.
      const out = path.out !== null && (last || film.strokes[i + 1]!.contact.kind === Kind.Outside);
      if (shot === 'tapout' && path.out && !out) inside++;
      const won = last && film.over.winner === teamOf(hitter);
      const special = shot === 'hook' ? won || !last : shot === 'tapout' && (won || out);
      expect(momentsOf(film).some((m) => m.stroke === i)).toBe(special);
      if (special) again.add(momentName(film, { stroke: i, outside: false }));
      if (special && shot === 'tapout') expect(momentName(film, { stroke: i, outside: false })).toBe(out ? 'Tapped out!' : 'Tapped down!');
      const { shout, line } = endingOf(film, names as never);
      if (i === film.strokes.length - 1) shouts.add(shout);
      expect(line.length).toBeGreaterThan(10);
    }
    expect(inside).toBeGreaterThan(0);
    expect(again).toContain('Over the net!');
    expect(again).toContain('Tapped out!');
    expect([...shouts].some((s) => /Tapped out/.test(s))).toBe(true);
    expect([...shouts].some((s) => /net!/.test(s))).toBe(true);
  });

  test('the body is there in time, on its own side of the net', () => {
    const troupe = new Troupe();
    troupe.cast(['a', 'b', 'c', 'd'].map((id, i) => dress(id, bodyOf(id), i < 2)), [false, true, false, true], () => ({ group: new THREE.Group(), leave: () => {} }));
    const ball = { x: 0, y: 1, z: 0 };
    const at = new THREE.Vector3();
    for (const { film, i, rules } of films) {
      if (rules !== NOW) continue;
      const s = film.strokes[i]!;
      const own = teamOf(s.hitter) === 0 ? 1 : -1;
      const { bones } = troupe.actors[s.hitter]!.figure;
      for (let t = s.at - 0.9; t < s.at + 0.6; t += 1 / 60) {
        troupe.update(film, t, 1 / 60, ball);
        const p = troupe.steps()[s.hitter]!;
        expect(p.z * own).toBeGreaterThan(0.2);
        // No knee, ankle or toe goes through the net either.
        for (const b of [B.shinL, B.shinR, B.footL, B.footR, B.toeL, B.toeR]) expect(at.setFromMatrixPosition(bones[b]!.matrixWorld).z * own).toBeGreaterThan(0.02);
        if (Math.abs(t - s.at) < 1 / 120) expect(Math.hypot(p.x - s.contact.x, p.z + s.contact.y)).toBeLessThan(1.5);
      }
    }
  });
});
