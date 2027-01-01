/** Reads rallies like somebody on the bench with a notebook: what happened, to whom, how often. */
import { facing, teamOf } from '../sim/court.ts';
import type { Rally } from '../sim/rally.ts';
import { SHOT_SPECS, isLob } from '../sim/shots.ts';
import type { PointFact } from './types.ts';

/** Closer to the net than this counts as "at the net". */
const NET_ZONE = 5;

const OVERHEAD = 2;

/** Describes the point that was just played. The rally must have kept its history. */
export function factOf(r: Rally, number: number, leverage: number, before: number, after: number): PointFact {
  const strokes = r.history;
  const last = strokes?.at(-1);
  if (!strokes || !last || r.winner === -1) throw new Error('A finished rally with its history is needed');
  const won = r.winner === 0;
  const loser = won ? 1 : 0;
  const by = last.hitter;
  const missed = teamOf(by) === loser;

  let victim = by;
  if (!missed) {
    const [a, b] = [loser * 2, loser * 2 + 1];
    const away = (i: number): number => Math.hypot(last.bodies[i]!.x - last.choice.tx, last.bodies[i]!.y - last.choice.ty);
    victim = away(a) <= away(b) ? a : b;
  }

  // The last lob over somebody at the net, unless the losing pair got the net back afterwards.
  let lobbed = -1;
  for (let i = strokes.length - 1; i >= 0 && lobbed < 0; i--) {
    const s = strokes[i]!;
    if (teamOf(s.hitter) === loser) {
      if (i < strokes.length - 1 && Math.abs(s.contact.y) < NET_ZONE) break;
      continue;
    }
    if (!isLob(SHOT_SPECS[s.choice.shot])) continue;
    const under = loser * 2 + (s.choice.tx * facing(loser) < 0 ? 0 : 1);
    if (Math.abs(s.bodies[under]!.y) < NET_ZONE) lobbed = under;
  }

  const previous = strokes.at(-2);
  const shortLob =
    !missed && !!previous && isLob(SHOT_SPECS[previous.choice.shot]) && SHOT_SPECS[last.choice.shot].family === OVERHEAD;

  return {
    number,
    won,
    how: missed ? (r.reason === 'doubleFault' ? 'doubleFault' : 'mistake') : r.reason === 'confusion' ? 'confusion' : 'winner',
    by,
    shot: last.choice.shot,
    atNet: Math.abs(last.contact.y) < NET_ZONE,
    victim,
    lobbed,
    shortLob,
    strokes: r.shots,
    leverage,
    before,
    after,
  };
}

export type FindingKind =
  | 'mistakes'
  | 'lobbedOver'
  | 'weapon'
  | 'confusion'
  | 'targeted'
  | 'netWinners'
  | 'shortLobs'
  | 'doubleFaults'
  | 'bigPoints'
  | 'faded';

/** Something that stood out, in favour of one side. */
export interface Finding {
  kind: FindingKind;
  /** The side it helped: 0 is ours. */
  helps: 0 | 1;
  /** The player it is about, or -1 for the pair. */
  seat: number;
  /** How often, against how often on the other side or by the others. */
  n: number;
  other: number;
  /** For 'weapon': the kind of shot. */
  weapon?: 'overhead' | 'volley' | 'drive' | 'touch';
  /** Standard errors away from "nothing special". */
  z: number;
}

const WEAPON: Record<string, NonNullable<Finding['weapon']>> = {
  smash: 'overhead', kick: 'overhead', bandeja: 'overhead', vibora: 'overhead', rulo: 'overhead',
  volley: 'volley', block: 'volley',
  drop: 'touch', chiquita: 'touch', lob: 'touch', boast: 'touch', tweener: 'touch', sidewall: 'touch', tapout: 'touch', touch: 'touch', hook: 'touch', front: 'touch',
};

/** How surprising it is to count `a` where `b` would have been normal. */
export const surprise = (a: number, b: number): number => (a - b) / Math.sqrt(a + b + 1);

/** Points that decide matches have at least this much leverage. */
export const BIG_POINT = 0.12;

/** Everything that stands out in these points, the most telling first. */
export function findingsIn(facts: readonly PointFact[]): Finding[] {
  const out: Finding[] = [];
  const count = (test: (f: PointFact) => boolean): number => facts.reduce((n, f) => (test(f) ? n + 1 : n), 0);
  const add = (kind: FindingKind, helps: 0 | 1, seat: number, n: number, other: number, z = surprise(n, other)): Finding => {
    const f: Finding = { kind, helps, seat, n, other, z };
    if (z > 0) out.push(f);
    return f;
  };
  const isMistake = (f: PointFact): boolean => f.how === 'mistake' || f.how === 'doubleFault';
  const mistakes = [0, 1, 2, 3].map((s) => count((f) => isMistake(f) && f.by === s));

  for (const helps of [0, 1] as const) {
    const won = helps === 0;
    const mine = (f: PointFact): boolean => f.won === won;
    for (const seat of [2 - helps * 2, 3 - helps * 2]) {
      const mate = seat ^ 1;
      const rest = (mistakes.reduce((a, b) => a + b, 0) - mistakes[seat]!) / 3;
      add('mistakes', helps, seat, mistakes[seat]!, rest);
      const lost = count((f) => mine(f) && f.victim === seat);
      add('targeted', helps, seat, lost, count((f) => mine(f) && f.victim === mate));
      const over = count((f) => mine(f) && f.lobbed === seat);
      add('lobbedOver', helps, seat, over, count((f) => !mine(f) && f.lobbed >= 0) / 2);
    }
    for (const seat of [helps * 2, helps * 2 + 1]) {
      for (const weapon of ['overhead', 'volley', 'drive', 'touch'] as const) {
        const hit = (s: (n: number) => boolean): number => count((f) => f.how === 'winner' && s(f.by) && (WEAPON[f.shot] ?? 'drive') === weapon);
        add('weapon', helps, seat, hit((s) => s === seat), hit((s) => s !== seat) / 3).weapon = weapon;
      }
    }
    add('confusion', helps, -1, count((f) => mine(f) && f.how === 'confusion'), count((f) => !mine(f) && f.how === 'confusion'));
    add('netWinners', helps, -1, count((f) => mine(f) && f.how === 'winner' && f.atNet), count((f) => !mine(f) && f.how === 'winner' && f.atNet));
    add('shortLobs', helps, -1, count((f) => mine(f) && f.shortLob), count((f) => !mine(f) && f.shortLob));
    add('doubleFaults', helps, -1, count((f) => mine(f) && f.how === 'doubleFault'), count((f) => !mine(f) && f.how === 'doubleFault'));

    const share = count(mine) / Math.max(1, facts.length);
    const big = facts.filter((f) => f.leverage >= BIG_POINT);
    const bigWon = big.filter(mine).length;
    if (big.length > 0) add('bigPoints', helps, -1, bigWon, big.length - bigWon, (bigWon - big.length * share) / Math.sqrt(big.length * 0.25));
    const half = facts.length >> 1;
    const early = facts.slice(0, half).filter(mine).length;
    const late = facts.slice(half).filter(mine).length;
    if (half > 20) add('faded', helps, -1, late, early);
  }
  return out.sort((a, b) => b.z - a.z);
}

/** Fewer than this in one match is not worth a sentence. */
export const WORTH_TELLING: Record<FindingKind, number> = {
  mistakes: 8, lobbedOver: 6, weapon: 7, confusion: 3, targeted: 12, netWinners: 8, shortLobs: 6, doubleFaults: 4, bigPoints: 4, faded: 12,
};

/** Drops findings that say the same thing twice, such as "targeted" and "made the mistakes". */
export function distinct(findings: readonly Finding[], least: number, most: number): Finding[] {
  const out: Finding[] = [];
  for (const f of findings) {
    if (out.length >= most) break;
    if (f.z < least) continue;
    const same = out.some((o) => o.kind === f.kind || (o.seat >= 0 && o.seat === f.seat));
    const overheads = (x: Finding): boolean => x.kind === 'shortLobs' || x.kind === 'netWinners' || x.weapon === 'overhead';
    if (same || (overheads(f) && out.some(overheads))) continue;
    out.push(f);
  }
  return out;
}
