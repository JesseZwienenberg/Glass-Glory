/** One smash with one bar of topspin, from flat to a kick that leaves over the side. */
import { describe, expect, test } from 'vitest';
import { fliesFlat, listed, plainTarget, runnersOf, shotsAt, spinOf, waysOf } from '../src/match/options.ts';
import { FINISH, FLAT, KICK, barOf, buttonOf, climbOf, comesHome, homeOf, mostBar, overNetOf, punishes, smashNote, smashSays, smashTarget, turnBar, withBar } from '../src/match/smash.ts';
import { startChoice } from '../src/match/read.ts';
import { FLIES, Kind } from '../src/sim/contact.ts';
import { contextOf, playBy } from '../src/sim/context.ts';
import { teamOf } from '../src/sim/court.ts';
import { NOW, Rules } from '../src/sim/craft.ts';
import { makePlayer, mindOf, plainPlayer } from '../src/sim/players.ts';
import { decide } from '../src/sim/policy.ts';
import { perfectFlight, previewShot } from '../src/sim/preview.ts';
import { Rally, newChoice, type Choice } from '../src/sim/rally.ts';
import { BULLET, SPINS, allIdeasFor, SHOT_SPECS, legalShots, skillsOf, strokeOf, type Stroke } from '../src/sim/shots.ts';
import type { Shot } from '../src/sim/types.ts';

const LEVELS = [0, 2, 4, 6, 7.6];
const BAR = Array.from({ length: 21 }, (_, i) => i / 20);
const smash = (o: Partial<Choice> = {}): Choice => ({ contact: Kind.Overhead, shot: 'smash', risk: 'normal', power: 0, spin: SPINS.smash.usual, tx: 0, ty: 5, px: NaN, py: NaN, ...o });

/** Balls that can be smashed, with the time for a kick or without. Those with the spin of a boast on them, which makes a kick of everybody a better one, have their own tests: `lent.test.ts`. */
function* smashes(level: number, rallies: number, kick: boolean, rules?: Rules): Generator<{ r: Rally; at: Choice['contact'] }> {
  for (let seed = 1; seed <= rallies; seed++) {
    const p = (k: number) => makePlayer({ id: `s${seed}-${k}`, rating: level });
    const ctx = contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf);
    if (rules !== undefined) playBy(ctx, rules);
    const r = new Rally(ctx).start(seed, seed % 4, seed % 2 === 0);
    while (!r.over) {
      for (const c of r.contacts) {
        const shots = c.ok ? legalShots(c, r.isReturn).map((s) => s.name) : [];
        if (shots.includes('smash') && shots.includes('kick') === kick && !c.lent) yield { r, at: c.kind };
      }
      r.play(decide(r, newChoice()));
    }
  }
}

describe('the bar of a smash', () => {
  test('has a place for every flat smash and every kick, and gives them back', () => {
    for (const shot of ['smash', 'kick'] as const)
      for (let spin = 0; spin <= 100; spin += 5) {
        const back = withBar(smash(), barOf(smash({ shot, spin: spin / 100 })));
        // Where they meet they are the same ball.
        if (shot === 'kick' && spin === 0) expect([back.shot, spinOf(back)]).toEqual(['smash', 1]);
        else expect([back.shot, spinOf(back)], `${shot} ${spin}`).toEqual([shot, spin / 100]);
      }
    expect(barOf(smash())).toBeCloseTo(FLAT, 6);
    expect(barOf(smash({ shot: 'kick', spin: SPINS.kick.usual }))).toBeCloseTo(KICK, 6);
    for (const v of BAR) expect(barOf(withBar(smash(), v))).toBeCloseTo(v, 2);
  });

  test('goes from the one into the other without a jump, for everybody and at every power', () => {
    for (const level of LEVELS) {
      const { attributes } = plainPlayer('x', level);
      const k = skillsOf(attributes);
      for (const power of [-1, -0.5, 0, 0.5, 1]) {
        const at = (c: Choice): Stroke => strokeOf(k, { ...c, power });
        const [end, start] = [at(smash({ spin: 1 })), at(smash({ shot: 'kick', spin: 0 }))];
        for (const part of ['pace', 'margin', 'spread', 'absorb', 'top', 'spin', 'pull', 'read', 'recovery', 'dip', 'heavy', 'most', 'far'] as const) expect(end[part], `${part} at ${level}`).toBeCloseTo(start[part], 6);
        let last: Stroke | null = null;
        for (const v of BAR) {
          const now = at(withBar(smash(), v));
          if (last) {
            expect(Math.abs(now.pace / last.pace - 1), `speed at ${v} for ${level}`).toBeLessThan(0.1);
            // Only a wild kick by somebody who has hardly any spin gets dear quickly.
            if (level < 6) expect(Math.abs(now.spread / last.spread - 1), `circle at ${v} for ${level}`).toBeLessThan(0.35);
            expect(now.top).toBeGreaterThanOrEqual(last.top);
          }
          last = now;
        }
      }
    }
  });

  test('costs control at its end, and those who are good at it a lot less', () => {
    const wide = (level: number, bar: number): number => strokeOf(skillsOf(plainPlayer('x', level).attributes), withBar(smash(), bar)).spread;
    const dearer = [0, 2, 4, 6].map((level) => wide(level, 1) / wide(level, FLAT));
    for (const [i, d] of dearer.entries()) expect(d, `number ${i}`).toBeGreaterThan(i ? dearer[i - 1]! : 1.05);
    expect(wide(7.6, 1)).toBeGreaterThan(2.5 * wide(7.6, FLAT));
  });

  test('takes the target along as long as I leave it alone, in small steps', () => {
    let seen = 0;
    const low: number[] = [];
    for (const level of [0, 4, 7])
      for (const { r, at } of smashes(level, 25, true)) {
        const [tx, ty] = plainTarget(r, at, 'smash');
        let c = smash({ contact: at, tx, ty });
        for (let i = 0; i <= 100; i++) {
          const v = i / 100;
          const next = turnBar(r, c, v, false);
          // Mostly under 1 m; one ball in a thousand is hit from so far back that the two targets lie further apart.
          expect(Math.hypot(next.tx - c.tx, next.ty - c.ty)).toBeLessThan(1.4);
          if (v < 0.25) expect(Math.hypot(next.tx - tx, next.ty - ty)).toBe(0);
          expect(turnBar(r, c, v, true)).toMatchObject({ tx: c.tx, ty: c.ty });
          c = next;
        }
        // Whoever climbs their glass well enough gets to where it leaves over the side, the best soon after the middle. A ball that hardly climbs stays in the middle of the court.
        const [kx, ky] = plainTarget(r, at, 'kick');
        const there = (v: number): number => 1 - Math.hypot(smashTarget(r, at, v)[0] - kx, smashTarget(r, at, v)[1] - ky) / Math.hypot(tx - kx, ty - ky);
        for (const v of [0.4, 0.6, KICK]) {
          const climb = climbOf(r, at, v);
          if (climb >= 0.7) expect(there(v)).toBeCloseTo(1);
          if (climb <= 0.4) expect(there(v)).toBeCloseTo(0);
        }
        if (level === 0) expect(there(0.6)).toBeGreaterThan(0.85);
        if (level === 7) low.push(there(KICK));
        // On the way back it comes home.
        const home = turnBar(r, c, FLAT, false);
        expect(Math.hypot(home.tx - tx, home.ty - ty)).toBeLessThan(0.05);
        seen++;
      }
    expect(seen).toBeGreaterThan(20);
    // Of 1,400 balls one in a hundred is so close to the net that a level 7 climbs the glass as well.
    expect(low.filter((v) => v < 0.4).length / low.length).toBeGreaterThan(0.85);
  });

  test('leaves over the side for the very best with a full kick from close to the net, and a lot less often flat', () => {
    const over = [0, 0, 0];
    for (const { r, at } of smashes(0, 360, true)) {
      // Without the time to get under it nobody has the pace for that.
      if (Math.abs(r.contacts[at]!.y) > 4 || r.contacts[at]!.unready > 0.3) continue;
      over[2]!++;
      for (const [i, v] of [FLAT, KICK].entries()) {
        const [tx, ty] = smashTarget(r, at, v);
        if (previewShot(r, withBar(smash({ contact: at, tx, ty, power: 1 }), v)).flight.leftT < Infinity) over[i]!++;
      }
    }
    expect(over[2]).toBeGreaterThan(10);
    // A hard one that gets to the glass near the corner can.
    expect(over[0]! / over[2]!).toBeLessThan(0.45);
    expect(over[1]! / over[2]!).toBeGreaterThan(0.7);
  });
});

describe('without the time to get ready', () => {
  test('there is no kick on the bar, and nothing that comes close to one', () => {
    let seen = 0;
    for (const { r, at } of smashes(3, 400, false)) {
      const most = mostBar(r, at);
      expect(most).toBeGreaterThan(0.25);
      expect(most).toBeLessThan(0.45);
      const c = turnBar(r, smash({ contact: at }), 1, false);
      expect(c.shot).toBe('smash');
      expect(barOf(c)).toBeCloseTo(most, 2);
      expect(smashSays(barOf(c), most, climbOf(r, at, barOf(c)))).toContain('No time for a kick');
      // Nor does the analysis think of one.
      for (const idea of allIdeasFor(SHOT_SPECS.smash, r.contacts[at]!)) expect(idea.spin!).toBeLessThanOrEqual(c.spin!);
      seen++;
    }
    expect(seen).toBeGreaterThan(5);
    for (const { r, at } of smashes(3, 5, true)) expect(mostBar(r, at)).toBe(1);
  });
});

describe('the list', () => {
  test('has one smash, and never a kick next to it', () => {
    let seen = 0;
    for (const { r, at } of smashes(3, 40, true)) {
      const shots = shotsAt(waysOf(r));
      expect(shots).toContain('smash');
      expect(shots).not.toContain('kick');
      expect(listed(r.contacts[at]!, r.isReturn)).toContain('kick');
      seen++;
    }
    expect(seen).toBeGreaterThan(10);
    expect((['kick', 'smash', 'vibora', 'ground'] as Shot[]).map(buttonOf)).toEqual(['smash', 'smash', 'vibora', 'ground']);
  });

  test('says in a few words what the bar makes of it', () => {
    expect(new Set([0, FLAT, 0.4, KICK].map((v) => smashNote(v, 1))).size).toBe(3);
    for (const v of BAR)
      for (const climb of [0, 0.3, 1]) {
        expect(smashNote(v, climb).length).toBeLessThan(50);
        expect(smashSays(v, 1, climb).length).toBeLessThan(75);
        for (const home of ['does', 'low', 'out', 'could'] as const) expect(smashSays(v, 1, climb, home).length).toBeLessThan(75);
        // One that comes home doesn't jump for the side as well.
        expect(smashNote(v, climb, 'does')).toBe('Hard enough to come back to your side');
        expect(smashNote(v, climb, 'low')).toBe('It comes back to your side, but low');
      }
  });

  test('says that it climbs from where it does, and that it can leave from where the target goes to the side', () => {
    let far = 0;
    for (const level of [0, 3])
      for (const { r, at } of smashes(level, 15, true)) {
        const flat = plainTarget(r, at, 'smash');
        for (const v of BAR) {
          if (v < 0.12 || v > 0.6) continue;
          const climb = climbOf(r, at, v);
          const says = smashSays(v, 1, climb);
          const goes = Math.hypot(smashTarget(r, at, v)[0] - flat[0], smashTarget(r, at, v)[1] - flat[1]) > 0;
          expect(says.startsWith('Nearly a kick'), `${v} for ${level}`).toBe(goes);
          if (!climb) expect(says).toBe('More topspin: safer over the net.');
          if (goes) far++;
        }
      }
    expect(far).toBeGreaterThan(20);
  });

  test('promises a jump over the side only to those who can do that', () => {
    const says = (level: number): string => {
      const { r, at } = smashes(level, 60, true).next().value as { r: Rally; at: Choice['contact'] };
      return smashSays(KICK, 1, climbOf(r, at, KICK));
    };
    for (const level of [0, 2, 3]) expect(says(level), `${level}`).toBe('Your usual kick: it jumps for the side.');
    for (const level of [7, 7.6]) expect(says(level), `${level}`).toContain('too little spin yet');
  });
});

test('says that a kick can also come home, to strong players close to the net who have time for it', () => {
  const share = (level: number, near: number, far: number, points = 300): number => {
    let [n, home] = [0, 0];
    for (const { r, at } of smashes(level, points, true)) {
      const c = r.contacts[at]!;
      if (Math.abs(c.y) < near || Math.abs(c.y) > far || c.unready > 0.3 || c.walls > 0) continue;
      n++;
      if (comesHome(r, at)) home++;
    }
    expect(n).toBeGreaterThan(5);
    return home / n;
  };
  expect(share(0, 1.5, 4)).toBeGreaterThan(0.8);
  // From around the service line it does for some of them since `Rules.Returns`, and it was 5 in 100.
  expect(share(0, 6.5, 9, 1000)).toBeLessThan(0.5);
  expect(share(2, 6.5, 9)).toBeLessThan(0.1);
  // A few more of theirs are really close to the net since `Rules.Kept`: 3 in 100.
  expect(share(5, 1.5, 9)).toBeLessThan(0.05);
  expect(smashSays(KICK, 1, 1, 'could')).toContain('home hard through the middle');
  expect(smashSays(KICK, 1, 0.2, 'could')).toContain('too little spin yet');
  expect(smashSays(KICK, 1, 1, 'does')).toContain('it flies home');
  expect(smashSays(KICK, 1, 1, 'out')).toContain('over the side fence');
});

test('warns about a hard one that comes home low enough for whoever runs in', () => {
  const seen = { low: 0, does: 0, alone: 0 };
  for (const { r, at } of smashes(0, 150, true))
    for (const bar of [FLAT, KICK]) {
      const [tx, ty] = smashTarget(r, at, FLAT);
      const c = { ...withBar({ ...newChoice(), contact: at, shot: 'smash', risk: 'normal' }, bar), power: 1, tx, ty };
      const home = homeOf(r, c);
      const { backT, t, z, n } = perfectFlight(r, c);
      if (backT === Infinity) {
        expect(home === 'does' || home === 'low').toBe(false);
        continue;
      }
      const low = z[t.subarray(0, n).findIndex((v) => v >= backT)]! < FINISH.over;
      const runs = runnersOf(r).length > 0;
      expect(home).toBe(low && runs ? 'low' : 'does');
      seen[runs ? (low ? 'low' : 'does') : 'alone']++;
    }
  for (const n of Object.values(seen)) expect(n).toBeGreaterThan(3);
  expect(smashSays(FLAT, 1, 0, 'low')).toContain('whoever runs in can reach it');
  expect(smashSays(FLAT, 1, 0, 'low', true)).toContain('whoever runs in can reach it');
});

test('stands ready as the one that wins the point: home, out over the side where nobody runs in, or hard and flat', () => {
  const seen = { home: 0, out: 0, flat: 0, none: 0 };
  let [started, says, loose] = [0, 0, 0];
  // Flat is for when both run in, and since `Rules.Rushes` only one of them does.
  let fast = 0;
  for (const rules of [NOW, Rules.Fakes]) for (const { r, at } of smashes(0, 300, true, rules)) {
    const far = Math.abs(r.contacts[at]!.y);
    const runs = runnersOf(r);
    const c = punishes(r, at);
    if (!c) {
      seen.none++;
      expect(far > FINISH.far || !comesHome(r, at, FINISH.sure)).toBe(true);
      continue;
    }
    const { chanceIn } = previewShot(r, c);
    expect(chanceIn).toBeGreaterThan(0.6);
    if (chanceIn < 0.7) loose++;
    // It stands ready like that too when it is the first shot of the list, or a shot that I didn't choose myself.
    const start = startChoice(r, [r.contacts[at]!]);
    if (buttonOf(start.shot) === 'smash') {
      started++;
      expect(start).toMatchObject({ shot: c.shot, power: c.power, tx: c.tx, ty: c.ty });
    }
    if (c.shot === 'smash' && fliesFlat(r, at)) {
      // Really close to the net it is flat and as fast as I can, down the side that I am on, and it flies back.
      fast++;
      expect(rules).toBe(NOW);
      expect([barOf(c), c.power]).toEqual([FLAT, 1]);
      expect(Math.sign(c.tx)).toBe(Math.sign(r.contacts[at]!.x) || 1);
      expect(['does', 'out']).toContain(homeOf(r, c));
    } else if (homeOf(r, c) === 'does' && c.power === 1) {
      seen.home++;
      expect(barOf(c)).toBeCloseTo(KICK, 6);
      expect(runs.length === 0 || overNetOf(r, at) >= FINISH.over).toBe(true);
      // It stays straight on while I turn the spin off it.
      expect(turnBar(r, c, FLAT, false)).toMatchObject({ shot: 'smash', tx: c.tx, ty: c.ty });
    } else if (runs.length < 2) {
      seen.out++;
      expect(barOf(c)).toBeCloseTo(KICK, 6);
      expect(c.power).toBe(FINISH.out);
      if (homeOf(r, c) === 'out') says++;
      if (runs.length) expect(Math.sign(c.tx)).toBe(-runs[0]!);
      if (runs.length) expect(overNetOf(r, at)).toBeLessThan(FINISH.over);
    } else {
      seen.flat++;
      expect([barOf(c), c.power]).toEqual([FLAT, 1]);
    }
  }
  expect(loose).toBeLessThan(0.02 * (seen.home + seen.out + seen.flat));
  expect(seen.home).toBeGreaterThan(20);
  expect(seen.out).toBeGreaterThan(40);
  expect(fast).toBeGreaterThan(4);
  expect(says / seen.out).toBeGreaterThan(0.8);
  expect(seen.flat).toBeGreaterThan(0);
  expect(seen.none).toBeGreaterThan(20);
  expect(started).toBeGreaterThan(20);
  // Somebody weaker has none of that.
  let weak = 0;
  for (const { r, at } of smashes(6, 60, true)) if (punishes(r, at)) weak++;
  // One in 300 does have it, right at the net.
  expect(weak).toBeLessThan(2);
});

test('goes over the side first where no opponent is running to the net', () => {
  const seen = { far: 0, near: 0 };
  for (const { r, at } of smashes(0, 150, true)) {
    const { x } = r.contacts[at]!;
    const first = teamOf(r.hitter) === 0 ? 2 : 0;
    const runs = [r.later[first], r.later[first + 1]].filter((b) => b && Math.abs(b.ty) < FLIES.near);
    const [tx] = plainTarget(r, at, 'kick');
    if (runs.length === 1) {
      expect(Math.sign(tx)).toBe(-Math.sign(runs[0]!.tx));
      seen[Math.sign(tx) === Math.sign(x) ? 'near' : 'far']++;
    } else expect(Math.sign(tx)).toBe(x > 0 ? -1 : 1);
  }
  expect(seen.near).toBeGreaterThan(5);
  expect(seen.far).toBeGreaterThan(0);
});

describe('halfway from flat to a kick', () => {
  test('a smash is slower, whatever the power, and in points of the hours before that only a hard one', () => {
    const at = (power: number, bar: number, rules?: Rules): number => strokeOf(skillsOf(plainPlayer('x', 0).attributes, undefined, null, false, rules), withBar(smash({ power }), bar)).pace;
    for (const power of [-1, 0, 1]) {
      expect(at(power, 0.43)).toBeLessThan(0.95 * at(power, FLAT));
      expect(at(power, 0.43)).toBeGreaterThan(0.75 * at(power, FLAT));
    }
    expect(at(0, 0.43, Rules.Rolled)).toBeGreaterThan(at(0, FLAT, Rules.Rolled));
    for (const bar of [0.6, KICK]) expect(at(0.5, bar)).toBe(at(0.5, bar, Rules.Rolled));
    expect(at(0.5, FLAT, Rules.Rushes)).toBe(at(0.5, FLAT, Rules.Rolled));
    // Jesse: "smashes without topspin should go a lot faster".
    for (const power of [0, 1]) expect(at(power, FLAT) / at(power, FLAT, Rules.Rushes)).toBeCloseTo(BULLET.faster, 2);
  });
});

describe('points from before that', () => {
  test('keep the two strokes that they were played with', () => {
    const k = (rules?: Rules) => skillsOf(plainPlayer('x', 0).attributes, undefined, null, false, rules);
    const before = strokeOf(k(Rules.Ready), smash({ spin: 1 }));
    expect(before.pace).toBeLessThan(0.75 * strokeOf(k(Rules.Ready), smash({ shot: 'kick', spin: 0 })).pace);
    expect(before.pace).toBeLessThan(0.75 * strokeOf(k(), smash({ spin: 1 })).pace);
    // A kick, and a smash that is flat or as usual, are what they were.
    for (const c of [smash({ shot: 'kick', spin: 0.1 }), smash({ shot: 'kick', spin: 1, power: 1 }), smash(), smash({ spin: 0, power: 0.5 })]) expect({ ...strokeOf(k(c.shot === 'kick' ? undefined : Rules.Rushes), c) }).toEqual({ ...strokeOf(k(Rules.Ready), c) });
  });
});
