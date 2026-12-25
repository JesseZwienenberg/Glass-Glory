/**
 * What I can see while time stands still: who covers which part of the court, who can cut the
 * ball off, and what I know about the other pair. Everything asks the engine's own functions.
 */
import { MAX_HEIGHT, STRETCH } from '../sim/contact.ts';
import { HALF_LENGTH, HALF_WIDTH, facing, partnerOf, teamOf } from '../sim/court.ts';
import { bodyAt, timeToReach, type Body, type Legs } from '../sim/movement.ts';
import { attributeLevel } from '../sim/players.ts';
import type { Flight } from '../sim/physics.ts';
import { bodiesAfter } from '../sim/preview.ts';
import type { Choice, Rally } from '../sim/rally.ts';
import { ATTRIBUTES, type Attribute } from '../sim/types.ts';
import type { PointContext } from '../sim/context.ts';
import { flightTimeOf, mateSpot } from './options.ts';

/** Grid over one half of the court, for the zones that are drawn on it. */
export const GRID_X = 22;
export const GRID_Y = 22;
export const gridX = (i: number): number => ((i + 0.5) / GRID_X - 0.5) * 2 * HALF_WIDTH;
/** Distance from the net of a grid row. */
export const gridDepth = (j: number): number => ((j + 0.5) / GRID_Y) * HALF_LENGTH;

/** Seconds to spare per grid cell, positive when the player is there in time. */
export type Field = Float32Array;
export const newField = (): Field => new Float32Array(GRID_X * GRID_Y);

/** A ball that comes back at a normal pace gives about this much time. */
const REPLY_TIME = 0.95;
/** Most balls are taken a little after they bounce. */
const AFTER_BOUNCE = 0.38;

function fill(out: Field, sign: number, time: (x: number, y: number) => number): Field {
  for (let j = 0; j < GRID_Y; j++) {
    const y = gridDepth(j) * sign;
    for (let i = 0; i < GRID_X; i++) out[j * GRID_X + i] = time(gridX(i), y);
  }
  return out;
}

export interface Coverage {
  /** Where I will really be when they hit the ball, and where my partner will probably be. */
  me: { x: number; y: number; late: boolean };
  mate: { x: number; y: number };
  mine: Field;
  partner: Field;
}

/** Their contact, seconds after my hit: about when they will play the ball. */
export const replyMoment = (r: Rally, ch: Choice): number => flightTimeOf(r, ch) + AFTER_BOUNCE;

const cover = (at: { x: number; y: number }, legs: Legs, out: Field, sign: number): Field => {
  const b: Body = { x: at.x, y: at.y, vx: 0, vy: 0, delay: legs.reaction, tx: at.x, ty: at.y };
  return fill(out, sign, (x, y) => REPLY_TIME - timeToReach(b, legs, x, y, STRETCH));
};

/** What my pair covers after this choice, from where we get to in time. */
export function coverage(r: Rally, ch: Choice, me: number, fields: { mine: Field; partner: Field }): Coverage {
  const { seats } = r.ctx;
  const mate = partnerOf(me);
  const sign = -facing(teamOf(me));
  const bodies = bodiesAfter(r, ch);
  const when = replyMoment(r, ch);
  const spot = { x: 0, y: 0, vx: 0, vy: 0 };
  const go = (i: number, to: [number, number]): { x: number; y: number } => {
    const b = bodies[i]!;
    b.tx = to[0];
    b.ty = to[1];
    bodyAt(b, seats[i]!.legs, when, spot);
    return { x: spot.x, y: spot.y };
  };
  const mine = go(me, [ch.px, ch.py]);
  const his = go(mate, mateSpot(r, ch));
  return {
    me: { ...mine, late: Math.hypot(mine.x - ch.px, mine.y - ch.py) > 0.35 },
    mate: his,
    mine: cover(mine, seats[me]!.legs, fields.mine, sign),
    partner: cover(his, seats[mate]!.legs, fields.partner, sign),
  };
}

/** The same picture while my partner plays the ball and I only choose where to stand. */
export function coverageStanding(r: Rally, me: number, to: [number, number], fields: { mine: Field; partner: Field }): Coverage {
  const { seats } = r.ctx;
  const mate = partnerOf(me);
  const sign = -facing(teamOf(me));
  const c = r.contacts.find((x) => x.ok)!;
  const his = { x: c.x, y: c.y };
  return {
    me: { x: to[0], y: to[1], late: false },
    mate: his,
    mine: cover({ x: to[0], y: to[1] }, seats[me]!.legs, fields.mine, sign),
    partner: cover(his, seats[mate]!.legs, fields.partner, sign),
  };
}

/** Per opponent: seconds to spare if this same shot went to each part of their half. */
export function theirReach(r: Rally, ch: Choice, out: [Field, Field]): [Field, Field] {
  const team = teamOf(r.hitter);
  const first = team === 0 ? 2 : 0;
  const bodies = bodiesAfter(r, ch);
  const sign = facing(team);
  const aim = { ...ch };
  const time = new Float32Array(GRID_X * GRID_Y);
  fill(time, sign, (x, y) => {
    aim.tx = x;
    aim.ty = y;
    return flightTimeOf(r, aim) + AFTER_BOUNCE;
  });
  for (const k of [0, 1] as const) {
    const legs = r.ctx.seats[first + k]!.legs;
    let n = 0;
    fill(out[k], sign, (x, y) => time[n++]! - timeToReach(bodies[first + k]!, legs, x, y, STRETCH));
  }
  return out;
}

export interface Cut {
  /** Seat of the opponent who can take the ball out of the air. */
  who: number;
  t: number;
  x: number;
  y: number;
  z: number;
  high: boolean;
}

/** The first moment an opponent can take a perfect version of this shot out of the air. */
export function cutOff(r: Rally, ch: Choice, f: Flight): Cut | null {
  if (ch.shot === 'serve') return null;
  const team = teamOf(r.hitter);
  const first = team === 0 ? 2 : 0;
  const dir = facing(team);
  const bodies = bodiesAfter(r, ch);
  let best: Cut | null = null;
  let most = 0.06;
  for (let i = 2; i < f.n; i++) {
    if (f.stage[i] !== 0) break;
    const depth = f.y[i]! * dir;
    const z = f.z[i]!;
    if (depth < 0.3 || z > MAX_HEIGHT || z < 0.25) continue;
    for (const who of [first, first + 1]) {
      const spare = f.t[i]! - timeToReach(bodies[who]!, r.ctx.seats[who]!.legs, f.x[i]!, f.y[i]!, STRETCH);
      if (spare > most) {
        most = spare;
        best = { who, t: f.t[i]!, x: f.x[i]!, y: f.y[i]!, z, high: z > 2.05 };
      }
    }
  }
  return best;
}

export interface Trait {
  attribute: Attribute;
  strong: boolean;
  /** Points above or below the average of the level. */
  by: number;
}

/** What stands out about a player, as far as my team knows by now. The clearest trait first. */
export function traitsOf(ctx: PointContext, team: 0 | 1, seat: number, from = 5): Trait[] {
  const p = ctx.seats[seat]!.player;
  const own = teamOf(seat) === team;
  const believed = own ? p.attributes : ctx.beliefs[team][seat]!;
  const base = attributeLevel(p.rating);
  return ATTRIBUTES.map((attribute) => ({ attribute, by: believed[attribute] - base }))
    .filter((t) => Math.abs(t.by) >= from)
    .sort((a, b) => Math.abs(b.by) - Math.abs(a.by))
    .map((t) => ({ ...t, strong: t.by > 0 }));
}
