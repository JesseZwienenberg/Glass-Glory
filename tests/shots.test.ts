import { describe, expect, test } from 'vitest';
import { Kind } from '../src/sim/contact.ts';
import { contextOf } from '../src/sim/context.ts';
import { facing, teamOf } from '../src/sim/court.ts';
import { makePlayer, mindOf, plainPlayer } from '../src/sim/players.ts';
import { decide } from '../src/sim/policy.ts';
import { perfectFlight } from '../src/sim/preview.ts';
import { Rally, newChoice } from '../src/sim/rally.ts';
import { listOptions } from '../src/sim/rollout.ts';
import { POWER_OF, RISK_SPECS, SHOT_SPECS, legalShots, riskAt, skillsOf, spreadFactor, strainFactor, strokeOf, swingOf, troubleFor } from '../src/sim/shots.ts';
import { ATTRIBUTES, RISKS, SHOTS, type Shot, type Style } from '../src/sim/types.ts';

const context = (rating: number, seed: number, style?: Style): ReturnType<typeof contextOf> => {
  const p = (k: number): ReturnType<typeof makePlayer> => makePlayer({ id: `s${seed}-${k}`, rating, ...(style && { style }) });
  return contextOf(
    [
      { players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' },
      { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' },
    ],
    mindOf,
  );
};

/** For every option in many positions: what it was meant to do and what it does without error. */
const seen = new Map<Shot, { miss: number[]; net: number; n: number; time: number[]; bounceBack: number[] }>();
for (let seed = 1; seed <= 2600; seed++) {
  // After the first sixty only people with flair: nobody else has a shot between the legs.
  const r = new Rally(context(seed > 160 ? 0 : 1.5 + (seed % 7), seed, seed > 60 && seed <= 160 ? 'magician' : undefined)).start(seed, seed % 4, seed % 2 === 0);
  while (!r.over) {
    const back = r.contacts[Kind.Leap]!.ok || r.contacts[Kind.Over]!.ok;
    for (const o of seed <= 160 || back ? listOptions(r) : []) {
      if (o.risk !== 'normal') continue;
      const flight = perfectFlight(r, o);
      const s = seen.get(o.shot) ?? { miss: [], net: 0, n: 0, time: [], bounceBack: [] };
      seen.set(o.shot, s);
      s.n++;
      if (!flight.bounced) s.net++;
      else {
        s.miss.push(Math.hypot(flight.bounceX - o.tx, flight.bounceY - o.ty));
        s.time.push(flight.bounceT);
        const after = flight.stage.indexOf(1);
        s.bounceBack.push((flight.vy[after]! * facing(teamOf(r.hitter))) / Math.max(1, Math.abs(flight.vy[after - 1]!)));
      }
    }
    const own = decide(r, newChoice());
    // In the rest somebody at the net always smashes as hard as they can. Only what the others do with a ball that flies back counts there.
    const c = r.contacts[Kind.Overhead]!;
    if (seed > 160 && own.shot !== 'serve' && c.ok && Math.abs(c.y) < 4) Object.assign(own, { contact: Kind.Overhead, shot: 'kick', risk: 'bold', power: 1, spin: 1, tx: c.x * 0.7, ty: 6.5 * facing(teamOf(r.hitter)) });
    r.play(own);
  }
}
const mean = (v: number[]): number => v.reduce((a, b) => a + b, 0) / v.length;
const time = (s: Shot): number => mean(seen.get(s)!.time);

describe('every shot', () => {
  test('comes up in play, but for the block: that is a volley with half the power now', () => {
    expect([...seen.keys()].sort()).toEqual(SHOTS.filter((s) => s !== 'block').sort());
  });

  test('lands on its target when there is no error', () => {
    for (const [shot, s] of seen) {
      // The hook comes up once or twice in all of these points, and now and then one lands 45 cm further.
      expect(s.net / s.n, `${shot} into the net`).toBeLessThan(0.05);
      expect(mean(s.miss), shot).toBeLessThan(shot === 'boast' ? 0.35 : shot === 'hook' ? 0.5 : 0.12);
    }
  });

  test('has its own character', () => {
    expect(time('lob')).toBeGreaterThan(2 * time('ground') * 0.8);
    expect(time('smash')).toBeLessThan(time('bandeja'));
    expect(time('chiquita')).toBeGreaterThan(time('ground') * 0.95);
    expect(time('boast')).toBeGreaterThan(time('volley'));
    // Slice stays low and slow after the bounce, a kick smash keeps running.
    expect(mean(seen.get('drop')!.bounceBack)).toBeLessThan(mean(seen.get('kick')!.bounceBack));
  });
});

describe('spread', () => {
  const contact = (() => {
    const r = new Rally(context(4.5, 2)).start(5, 0, true);
    while (!r.over && !r.contacts[Kind.Glass]!.ok) r.play(decide(r, newChoice()));
    return r.contacts[Kind.Glass]!.ok ? r.contacts[Kind.Glass]! : r.contacts.find((c) => c.ok)!;
  })();

  test('shrinks with the skill behind the shot', () => {
    const p = plainPlayer('a', 5);
    for (const shot of SHOTS) {
      const spec = SHOT_SPECS[shot];
      const base = skillsOf(p.attributes).spread[spec.id]!;
      const better = skillsOf(Object.fromEntries(ATTRIBUTES.map((k) => [k, p.attributes[k] + 20])) as typeof p.attributes).spread[spec.id]!;
      expect(better, shot).toBeLessThan(base);
    }
  });

  test('grows with nerves, tired legs and risk, and composure helps', () => {
    const a = plainPlayer('a', 5).attributes;
    expect(strainFactor(a, { fatigue: 0.5, pressure: 0 })).toBeGreaterThan(1);
    expect(strainFactor(a, { fatigue: 0, pressure: 1 })).toBeGreaterThan(1);
    expect(strainFactor({ ...a, composure: 90 }, { fatigue: 0, pressure: 1 })).toBeLessThan(strainFactor(a, { fatigue: 0, pressure: 1 }));
    const k = skillsOf(a);
    const f = (power: number): number => spreadFactor(strokeOf(k, { shot: 'ground', risk: 'normal', power }), contact, 1);
    expect(f(0.5)).toBeGreaterThan(f(-0.5));
    expect(troubleFor(contact, strokeOf(k, { shot: 'ground', risk: 'normal' }))).toBeGreaterThan(0.9);
  });
});

describe('power', () => {
  test('the presets are points on the dial, and a choice without power uses its preset', () => {
    for (const risk of RISKS) {
      expect(swingOf({ shot: 'ground', risk })).toEqual(RISK_SPECS[risk]);
      expect(swingOf({ shot: 'ground', risk: 'normal', power: POWER_OF[risk] })).toEqual(RISK_SPECS[risk]);
      expect(riskAt(POWER_OF[risk])).toBe(risk);
    }
  });

  test('runs smoothly from soft to full and stops at the ends', () => {
    let last = swingOf({ shot: 'ground', risk: 'normal', power: -1 });
    for (let p = -0.95; p <= 1.001; p += 0.05) {
      const s = swingOf({ shot: 'ground', risk: 'normal', power: p });
      expect(s.pace).toBeGreaterThan(last.pace);
      expect(s.pace - last.pace).toBeLessThan(0.03);
      expect(s.spread).toBeGreaterThan(last.spread);
      expect(s.margin).toBeLessThan(last.margin);
      last = s;
    }
    expect(swingOf({ shot: 'ground', risk: 'normal', power: 7 })).toEqual(swingOf({ shot: 'ground', risk: 'normal', power: 1 }));
  });
});

test('low balls cannot be smashed and serves cannot be anything else', () => {
  const r = new Rally(context(4, 9)).start(9, 1, false);
  expect(new Set(listOptions(r).map((o) => o.shot))).toEqual(new Set(['serve']));
  const names = (kind: 0 | 1 | 2): string[] => legalShots({ ...r.contacts[5]!, kind, z: 0.9 } as never, false).map((s) => s.name);
  expect(names(0)).toContain('smash');
  expect(names(1)).not.toContain('smash');
  expect(names(2)).not.toContain('kick');
});
