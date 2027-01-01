/**
 * Where a puzzle takes place: four invented players, a score, and a rally up to one of my balls.
 * Everything follows from one number, so a puzzle takes a few bytes and always looks the same.
 */
import { FIRST_NAMES } from '../career/content/names.ts';
import { Kind } from '../sim/contact.ts';
import { newMemory } from '../sim/context.ts';
import type { Rules } from '../sim/craft.ts';
import { Match, type MatchSetup, type MatchState } from '../sim/match.ts';
import { levelOf, makePlayer } from '../sim/players.ts';
import { decide } from '../sim/policy.ts';
import { newChoice } from '../sim/rally.ts';
import { Rng, hash } from '../sim/rng.ts';
import { addPoint, newScore, type Score } from '../sim/score.ts';
import { STYLES, type SimPair, type SimPlayer } from '../sim/types.ts';
import { packChoice, rewind, type PointLog } from '../match/session.ts';
import { asSeen } from '../match/review.ts';
import type { Rally } from '../sim/rally.ts';
import { MADE_BY } from './set.ts';
import type { Position } from './types.ts';

/** A score that a real match could have reached. */
function scoreAfter(points: number, rng: Rng, order: [number, number, number, number]): Score {
  let score = newScore(order);
  for (let i = 0; i < points; i++) {
    const next = addPoint(structuredClone(score), rng.next() < 0.5 ? 0 : 1);
    if (next.winner !== null) break;
    score = next;
  }
  return score;
}

/**
 * One point of a match that never took place, played by the engine. Everybody knows everybody:
 * a puzzle may not depend on something the player cannot see. It is played by the rules that the set
 * was made with, so an answer stays right when the engine moves on.
 */
export function pointOf(seed: number, rules: Rules = MADE_BY): Omit<Position, 'at'> {
  const rng = new Rng(hash(seed, 71));
  const level = rng.range(2, 8);
  const names = new Set<string>();
  while (names.size < 4) names.add(rng.pick(FIRST_NAMES));
  const me = rng.int(2);
  const people = [...names].map((name, i): SimPlayer => {
    const id = i === me ? 'you' : `puzzle-${seed}-${i}`;
    const p = makePlayer({
      id: `puzzle-${seed}-${i}`, name, side: i % 2 ? 'right' : 'left', style: rng.pick(STYLES),
      rating: Math.round((level + rng.range(-0.4, 0.4)) * 10) / 10, rules,
    });
    return { ...p, id, level: levelOf(p.attributes, p, rules), ...(i === me ? { name: 'You', leftHanded: false } : {}) };
  });
  const pair = (a: number): SimPair => ({ players: [people[a]!, people[a + 1]!], chemistry: Math.round(rng.range(0.4, 0.9) * 100) / 100, tactic: 'balanced' });
  const order = rng.pick<[number, number, number, number]>([[0, 2, 1, 3], [2, 0, 3, 1], [1, 3, 0, 2], [3, 1, 2, 0]]);
  const setup: MatchSetup = { seed, pairs: [pair(0), pair(2)], serveOrder: order, me };
  const score = scoreAfter(8 + rng.int(110), rng, order);
  const tired = (score.played / 120) * 0.3;
  const { lobRate, zones, aims } = newMemory();
  const before: MatchState = {
    score, keyPoints: 0, fatigue: people.map(() => Math.round(tired * rng.range(0.6, 1.4) * 100) / 100),
    lobRate: [lobRate, lobRate], zones: [zones, [...zones]], known: [[1, 1], [1, 1]], aims: [aims, [...aims]],
  };
  const m = new Match(setup, before);
  const plan = { ...m.plan(), key: true, rules };
  // As in every point of mine: I may set off for a ball before the others know where it goes. Without this the point could go another way than `rallyAt` plays it.
  m.rally.steerable = me;
  const r = m.startPoint(plan);
  const log: PointLog = { number: plan.number, before, plan, steps: [], winner: null };
  while (!r.over) {
    const choice = { ...decide(r, newChoice()) };
    log.steps.push({ hitter: r.hitter, choice: packChoice(choice) });
    r.play(choice);
  }
  return { setup, me, log };
}

/** The moment before one of my strokes in that point. */
export function positionOf(seed: number, at: number): Position {
  const p = pointOf(seed);
  return { ...p, at, log: { ...p.log, steps: p.log.steps.slice(0, at) } };
}

/** The rally at that moment, as my team knows it. Throws when the engine has changed too much. */
export const rallyAt = (p: Position): Rally => asSeen(rewind(p.setup, p.me, p.log, p.at).rally);

/**
 * A number for where everybody and the ball are, to the centimetre. The same position played by a
 * changed engine gets another number, and then the stored answer means nothing any more.
 */
export function printOf(r: Rally): number {
  let h = hash(r.hitter, r.shots);
  const add = (v: number): void => {
    h = hash(h, Math.round(v * 100));
  };
  for (const b of r.bodies) for (const v of [b.x, b.y, b.vx, b.vy]) add(v);
  r.contacts.forEach((c, k) => {
    // Stepping in for a tap and the front tweener came after the set was made: they only count for a position that has them.
    if (c.ok || (k !== Kind.Tap && k !== Kind.Front)) for (const v of c.ok ? [c.t, c.x, c.y, c.z] : [-1]) add(v);
  });
  return h >>> 0;
}
