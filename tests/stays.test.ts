/** One of a pair at the net is lobbed, and the other one stays there (`Rules.Stays`, `STAYS`). */
import { describe, expect, test } from 'vitest';
import { Contact, Kind } from '../src/sim/contact.ts';
import { contextOf, playBy, type PointContext } from '../src/sim/context.ts';
import { partnerOf, teamOf } from '../src/sim/court.ts';
import { NOW, Rules } from '../src/sim/craft.ts';
import { FURTHER, MID_DEPTH, NET, STAYS } from '../src/sim/formation.ts';
import { bodyAt } from '../src/sim/movement.ts';
import { makePlayer, mindOf } from '../src/sim/players.ts';
import { decide } from '../src/sim/policy.ts';
import { Rally, newChoice } from '../src/sim/rally.ts';

/** The rules of the points from right before this. */
const BEFORE = Rules.Kept;
const LEVELS = [0, 3, 6];

interface Lobbed {
  /** How it is played, and from how far from the net. */
  kind: number;
  from: number;
  /** How far from the net the partner is by then, and both of them when they were lobbed. */
  partner: number;
  /** Whether the others have walked up behind their lob. */
  up: boolean;
  won: boolean;
  /** How far from the net the partner is when the others play the next ball, and how hard that is for them: only after an overhead. */
  then?: number;
  pinned?: number;
}

const contextAt = (rating: number, seed: number, rules: Rules = NOW): PointContext => {
  const p = (k: number) => makePlayer({ id: `n${seed >> 2}-${k}`, rating, traits: null });
  const ctx = contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf);
  if (rules !== NOW) playBy(ctx, rules);
  return ctx;
};
const spot = { x: 0, y: 0, vx: 0, vy: 0 };
const depthOf = (r: Rally, i: number, t: number): number => Math.abs(bodyAt(r.bodyOf(i, t), r.ctx.seats[i]!.legs, t, spot).y);

function lobbed(rating: number, points: number, rules: Rules = NOW): Lobbed[] {
  const out: Lobbed[] = [];
  const ch = newChoice();
  for (let seed = 1; seed <= points; seed++) {
    const r = new Rally(contextAt(rating, seed, rules)).start(seed, seed % 4, seed % 2 === 0);
    const here: [number, Lobbed][] = [];
    while (!r.over) {
      decide(r, ch);
      const c = r.contacts[ch.contact]!;
      const h = r.hitter;
      const mate = partnerOf(h);
      let one: Lobbed | null = null;
      if (r.incoming === 'lob' && [h, mate].every((i) => Math.abs(r.bodies[i]!.y) < 4.6)) {
        one = { kind: c.kind, from: Math.abs(c.y), partner: depthOf(r, mate, c.t), up: r.line === NET, won: false };
        here.push([teamOf(h), one]);
      }
      r.play(ch);
      if (one && !r.over && one.kind === Kind.Overhead) {
        const o = r.contacts.reduce<Contact | null>((best, k) => (k.ok && (!best || k.comfort > best.comfort) ? k : best), null)!;
        one.then = depthOf(r, mate, o.t);
        one.pinned = Math.max(o.pressed, o.pinned);
      }
    }
    for (const [team, one] of here) out.push({ ...one, won: r.winner === team });
  }
  return out;
}
const share = <T>(all: T[], is: (one: T) => boolean): number => all.filter(is).length / all.length;
const mean = (all: number[]): number => all.reduce((a, b) => a + b, 0) / all.length;
/** They have left the net. */
const gone = (l: Lobbed): boolean => l.partner > 4.6;
/** An overhead from so far back that the partner used to go along, and not so far that they should. */
const usual = (all: Lobbed[]): Lobbed[] => all.filter((l) => l.kind === Kind.Overhead && l.from > 5 && l.from < STAYS.deep);

const balls = new Map(LEVELS.map((level) => [level, { now: lobbed(level, 360), before: lobbed(level, 360, BEFORE) }]));

describe.each(LEVELS)('a pair at the net of which one is lobbed, at level %s', (rating) => {
  const { now, before } = balls.get(rating)!;
  test('the other one stays at the net for an overhead that is not from very deep', () => {
    expect(usual(now).length).toBeGreaterThan(50);
    expect(share(usual(now), gone)).toBeLessThan(0.12);
    expect(share(usual(before), gone)).toBeGreaterThan(0.5);
  });
  test('and is still there when the others play the next ball', () => {
    const next = (all: Lobbed[]): number[] => usual(all).flatMap((l) => l.then ?? []);
    // At the net everybody stands `FURTHER` from it since `Rules.Measured`, also those who stay.
    expect(mean(next(now))).toBeLessThan(3.6 + FURTHER);
    expect(mean(next(now))).toBeLessThan(mean(next(before)) - 0.4 + FURTHER);
  });
});

test('that costs them nothing', () => {
  const won = (when: 'now' | 'before'): number => share([...balls.values()].flatMap((b) => b[when]), (l) => l.won);
  // Over 3,600 points at every level it is a bit more than before at levels 0 and 3, and the same at level 6.
  expect(won('now')).toBeGreaterThan(won('before') - 0.06);
});

test('they go back together when the lob is very deep and the others walk up behind it, or when it is left for the glass', () => {
  const all = lobbed(0, 2200);
  const deep = all.filter((l) => l.kind === Kind.Overhead && l.from > STAYS.deep + 0.3 && l.up);
  expect(deep.length).toBeGreaterThan(20);
  expect(share(deep, gone)).toBeGreaterThan(0.6);
  const glass = all.filter((l) => l.kind === Kind.Glass);
  expect(glass.length).toBeGreaterThan(30);
  expect(share(glass, gone)).toBeGreaterThan(0.6);
  // And after an overhead that the others only just get to, whoever stayed steps in.
  const good = usual(all).filter((l) => (l.pinned ?? 0) > 0.6);
  const easy = usual(all).filter((l) => l.pinned !== undefined && l.pinned < 0.2);
  expect(Math.min(good.length, easy.length)).toBeGreaterThan(30);
  expect(mean(good.map((l) => l.then!))).toBeLessThan(mean(easy.map((l) => l.then!)) - 0.5);
});

test('whoever has called "back" goes back', () => {
  let n = 0;
  for (let seed = 1; seed <= 400 && n < 12; seed++) {
    const r = new Rally(contextAt(0, seed)).start(seed, seed % 4, seed % 2 === 0);
    while (!r.over) {
      const ch = { ...decide(r, newChoice()) };
      const h = r.hitter;
      const mate = partnerOf(h);
      const c = r.contacts[ch.contact]!;
      if (r.incoming === 'lob' && c.kind === Kind.Overhead && Math.abs(c.y) > 6 && Math.abs(c.y) < STAYS.deep && [h, mate].every((i) => Math.abs(r.bodies[i]!.y) < 4.6) && depthOf(r, mate, c.t) < 4) {
        n++;
        r.call(teamOf(h), 0.3, 'back');
        expect(Math.abs(r.bodyOf(mate, 9).ty)).toBeGreaterThanOrEqual(MID_DEPTH);
        break;
      }
      r.play(ch);
    }
  }
  expect(n).toBe(12);
});
