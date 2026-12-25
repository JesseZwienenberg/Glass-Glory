import { zoneOf, type PointContext, type Seat } from './context.ts';
import { Contact, HURRY, KINDS, Kind, MAX_HEIGHT, STRETCH, type ContactKind } from './contact.ts';
import { HALF_LENGTH, HALF_WIDTH, facing, netHeight, partnerOf, teamOf } from './court.ts';
import { bodyAt, timeToReach, type Body, type Spot } from './movement.ts';
import { WEIGHTS } from './policyWeights.ts';
import type { Choice, Rally } from './rally.ts';
import { Rng, hash } from './rng.ts';
import {
  RISK_SPECS,
  SERVE_TARGETS,
  SHOT_SPECS,
  flightTime,
  isLob,
  legalShots,
  paceOf,
  spreadFactor,
  spreadOf,
  type RiskSpec,
  type ShotSpec,
  type Spread,
} from './shots.ts';
import { SHOTS } from './types.ts';

const G = 9.81;

/** The normal distribution function, to three decimals and without an exponential (A&S 26.2.18). */
function cdf(x: number): number {
  const a = x < 0 ? -x : x;
  let q = 1 + a * (0.196854 + a * (0.115194 + a * (0.000344 + a * 0.019527)));
  q *= q;
  q = 0.5 / (q * q);
  return x < 0 ? q : 1 - q;
}

/** Names of the features behind every estimate, in the order of `WEIGHTS.features`. */
export const FEATURES = [
  'landsIn',
  'volleyTime',
  'volleyHigh',
  'volleySkill',
  'overheadTime',
  'overheadClose',
  'overheadSkill',
  'groundTime',
  'groundSkill',
  'unreachable',
  'airTime',
  'depth',
  'lobOverNet',
  'backhand',
  'middle',
] as const;
export const FEATURE_COUNT = FEATURES.length;

/** Features of the option evaluated last, already multiplied by the chance to land in. */
export const F = new Float64Array(FEATURE_COUNT);

const rng = new Rng();
const spread: Spread = { speed: 0, lift: 0, aim: 0, spin: 0 };
const spot: Spot = { x: 0, y: 0, vx: 0, vy: 0 };
const foes: [Body, Body] = [
  { x: 0, y: 0, vx: 0, vy: 0, delay: 0, tx: 0, ty: 0 },
  { x: 0, y: 0, vx: 0, vy: 0, delay: 0, tx: 0, ty: 0 },
];

const CHIQUITA = SHOT_SPECS.chiquita;
const shotWeights = new Float64Array(SHOTS.length);
/** Call this after changing `WEIGHTS`. */
export function loadWeights(): void {
  for (const name of SHOTS) shotWeights[SHOT_SPECS[name].id] = WEIGHTS.shot[name] ?? 0;
}
loadWeights();

/** Shape of a shot on paper: a drag-free arc from contact to target. */
const arc = { time: 0, vx: 0, vy: 0, vz: 0, inChance: 0 };

/** Chance that a stroke clears the net and stays in, from the same spread the stroke will get. */
export function estimateIn(c: Contact, tx: number, ty: number, time: number, s: Spread): number {
  const dx = tx - c.x;
  const dy = ty - c.y;
  const dist = Math.sqrt(dx * dx + dy * dy);
  const flat = dist / time;
  const up = 0.5 * G * time - c.z / time;
  const fall = Math.sqrt(up * up + 2 * G * c.z);
  arc.time = time;
  arc.vx = dx / time;
  arc.vy = dy / time;
  arc.vz = up;
  const bySpeed = dist * (1 + up / fall) * s.speed;
  const byLift = time * ((flat * flat) / fall - up) * s.lift;
  // The air takes some of the error out of long balls.
  const long = 0.86 * Math.sqrt(bySpeed * bySpeed + byLift * byLift);
  const wide = dist * s.aim;
  const ux = Math.abs(dx) / dist;
  const uy = Math.abs(dy) / dist;
  const sy = Math.sqrt(long * long * uy * uy + wide * wide * ux * ux) + 0.05;
  const sx = Math.sqrt(long * long * ux * ux + wide * wide * uy * uy) + 0.05;

  const share = Math.abs(c.y) / Math.abs(dy);
  const tn = share * time;
  const height = c.z + up * tn - 0.5 * G * tn * tn;
  const reach = share * dist;
  const nLift = reach * s.lift * (1 + (up * up) / (flat * flat));
  const nSpeed = G * tn * tn * s.speed;
  const sn = Math.sqrt(nLift * nLift + nSpeed * nSpeed) + 0.03;
  const over = cdf((height - netHeight(c.x + dx * share)) / sn);
  const deep = cdf((HALF_LENGTH - Math.abs(ty)) / sy);
  const inside = cdf((HALF_WIDTH - tx) / sx) - cdf((-HALF_WIDTH - tx) / sx);
  arc.inChance = over * deep * inside;
  return arc.inChance;
}

const spare = (slack: number): number => (slack <= 0 ? 0 : slack / (slack + HURRY));

/**
 * Judges the arc in `arc`: who can reach it, how, and how good that ball is for them.
 * Fills F and returns the expected chance to win the point.
 */
function judge(ctx: PointContext, seat: Seat, team: number, c: Contact, spec: ShotSpec, kind: ContactKind, tx: number, ty: number): number {
  const seats = ctx.seats;
  const beliefs = ctx.beliefs[team as 0 | 1];
  const first = team === 0 ? 2 : 0;
  const { time, vx, vy, vz } = arc;
  const land = Math.abs(ty);
  const read = seat.skills.read[spec.id]!;
  let volley = 0;
  let volleyHigh = 0;
  let volleySkill = 0;
  let over = 0;
  let overClose = 0;
  let overSkill = 0;
  let ground = 0;
  let groundSkill = 0;
  let up = 0;

  // Where the ball comes down to racket height, if it goes over their heads at all.
  const peak = c.z + (vz > 0 ? (vz * vz) / (2 * G) : 0);
  let dropT = -1;
  if (peak > 2.6) {
    dropT = (vz + Math.sqrt(vz * vz + 2 * G * (c.z - 2.55))) / G;
    const y = Math.abs(c.y) - Math.abs(vy) * dropT;
    if (y > -0.5) dropT = -1;
  }

  // After the bounce the ball runs on, or comes back off the glass.
  const later = time + 0.5;
  let gx = tx + vx * 0.33;
  let gy = land + Math.abs(vy) * 0.33;
  if (gy > 9.3) gy = 9.3 - Math.min(2.4, (gy - 9.3) * 0.75);
  if (gx > 4.4) gx = 4.4 - (gx - 4.4) * 0.6;
  else if (gx < -4.4) gx = -4.4 - (gx + 4.4) * 0.6;
  const sign = facing(team);

  for (let k = 0; k < 2; k++) {
    const b = foes[k as 0 | 1];
    const i = first + k;
    const legs = seats[i]!.legs;
    b.delay = legs.reaction * read;
    const known = beliefs[i]!;
    const depth = Math.abs(b.y);
    if (depth < 5) up += 0.5;

    // Out of the air, on the line where this player stands.
    if (depth < land - 0.4) {
      const t = (Math.abs(c.y) + depth) / Math.abs(vy);
      const z = c.z + vz * t - 0.5 * G * t * t;
      if (z < MAX_HEIGHT - 0.4 && z > 0.15) {
        const s = spare(t - timeToReach(b, legs, c.x + vx * t, b.y, STRETCH));
        if (s > volley) {
          volley = s;
          volleyHigh = s * Math.max(-0.7, Math.min(1, (z - 1) / 0.8)) * (1.25 - 0.1 * depth);
          volleySkill = s * (known.net - 50) * 0.02;
        }
      }
    }
    if (dropT > 0) {
      const y = Math.abs(vy) * dropT - Math.abs(c.y);
      if (y < 9.2) {
        const s = spare(dropT - timeToReach(b, legs, c.x + vx * dropT, y * sign, STRETCH));
        if (s > over) {
          over = s;
          overClose = s * Math.max(0, 1 - y / 7.5);
          overSkill = s * (known.smash * 0.5 + known.overhead * 0.5 - 50) * 0.02;
        }
      }
    }
    const s = spare(later - timeToReach(b, legs, gx, gy * sign, STRETCH));
    if (s > ground) {
      ground = s;
      groundSkill = s * ((land > 6.3 ? known.glass : known.ground) - 50) * 0.02;
    }
  }

  const p = arc.inChance;
  const lob = isLob(spec);
  F[0] = p;
  F[1] = p * volley;
  F[2] = p * volleyHigh;
  F[3] = p * volleySkill;
  F[4] = p * over;
  F[5] = p * overClose;
  F[6] = p * overSkill;
  F[7] = p * ground;
  F[8] = p * groundSkill;
  F[9] = p * (1 - volley) * (1 - over) * (1 - ground);
  F[10] = p * Math.min(2, time) * (Math.abs(c.y) > 5.5 ? 1 : 0.3);
  F[11] = p * land * 0.1;
  F[12] = lob ? p * up : 0;
  F[13] = p * (c.forehand ? 0 : 1) * (lob || spec === CHIQUITA ? 0 : 1);
  F[14] = p * Math.max(0, 1 - Math.abs(tx) * 0.7);

  let v = p * (shotWeights[spec.id]! + WEIGHTS.kind[kind]!);
  const w = WEIGHTS.features[spec.family]!;
  for (let j = 0; j < FEATURE_COUNT; j++) v += w[j]! * F[j]!;
  return v;
}

/** Puts the opponents where the hitter will see them at the moment of contact. */
function foresee(r: Rally, team: number, t: number): void {
  const first = team === 0 ? 2 : 0;
  for (let k = 0; k < 2; k++) {
    const i = first + k;
    const legs = r.ctx.seats[i]!.legs;
    bodyAt(r.bodies[i]!, legs, t, spot);
    const f = foes[k as 0 | 1];
    f.x = spot.x;
    f.y = spot.y;
    f.vx = spot.vx;
    f.vy = spot.vy;
  }
}

/** The AI's own estimate for one option: the chance to win the point with it. */
export function estimate(r: Rally, ch: Choice): number {
  const seat = r.ctx.seats[r.hitter]!;
  const team = teamOf(r.hitter);
  const c = r.contacts[ch.contact]!;
  foresee(r, team, c.t);
  const spec = SHOT_SPECS[ch.shot];
  const risk = RISK_SPECS[ch.risk];
  const time = flightTime(c, spec, risk, paceOf(seat.skills, c, spec, risk), ch.tx, ch.ty);
  spreadOf(spreadFactor(seat.skills, c, spec, risk, seat.strain), spread);
  estimateIn(c, ch.tx, ch.ty, time, spread);
  return judge(r.ctx, seat, team, c, spec, ch.contact, ch.tx, ch.ty);
}

const shotNoise = new Float64Array(SHOTS.length);

const TOP = 3;
const topValue = new Float64Array(TOP);
const topNoise = new Float64Array(TOP);
const topKind = new Int32Array(TOP);
const topShot: ShotSpec[] = [SHOT_SPECS.ground, SHOT_SPECS.ground, SHOT_SPECS.ground];
const topX = new Float64Array(TOP);
const topY = new Float64Array(TOP);

/** How a team's plan for the match changes the appeal of an option. */
function tacticBonus(ctx: PointContext, seat: Seat, team: 0 | 1, spec: ShotSpec, tx: number, ty: number, contactDepth: number): number {
  const shot = spec.name;
  switch (ctx.tactic[team]) {
    case 'balanced':
      return 0;
    case 'netEarly':
      return contactDepth > 5.5 && (shot === 'lob' || shot === 'chiquita') ? 0.045 : 0;
    case 'lobFirst':
      return shot === 'lob' ? 0.09 : 0;
    case 'targetOne': {
      const i = ctx.target[team];
      if (i < 0) return 0;
      return ctx.seats[i]!.homeX * tx > 0 && Math.abs(tx) > 1 ? 0.075 : 0;
    }
    case 'playMiddle':
      return Math.abs(tx) < 1.3 ? 0.075 : 0;
    case 'slowDown':
      return shot === 'lob' || shot === 'block' || shot === 'bandeja' || shot === 'chiquita' ? 0.05 : -0.02;
    case 'protectPartner':
      // Deep and across from the partner, so the reply comes back to the stronger half.
      return ctx.seats[partnerOf(seat.index)]!.homeX * tx < 0 && Math.abs(ty) > 6.5 ? 0.05 : 0;
  }
}

const { safe: SAFE, normal: NORMAL, bold: BOLD } = RISK_SPECS;
const SECOND_RISKS: readonly RiskSpec[] = [SAFE, BOLD];

/** Limits a player to some shots or to one risk. Used by the bots that test for dominant habits. */
export interface Habit {
  shots?: readonly ShotSpec[];
  risk?: RiskSpec;
}

/** Chooses the way a player of this skill, style and state of mind would. */
export function decide(r: Rally, out: Choice, habit: Habit | null = null): Choice {
  const { ctx } = r;
  const seat = ctx.seats[r.hitter]!;
  const { player, mind } = seat;
  const team = teamOf(r.hitter);
  out.px = NaN;
  out.py = NaN;
  rng.reseed(hash(r.seed, r.strokes, 2));
  if (r.contacts[Kind.Serve]!.ok) return decideServe(r, seat, team, out, habit?.risk);

  const memory = ctx.memory[team];
  const execution = 0.55 + 0.45 * ctx.chemistry[team];
  // Nerves blur the picture.
  const noise = mind.noise * (1 + ctx.pressure * (0.6 - 0.006 * player.attributes.composure));
  // A misjudgement is about a shot, a moment or a spot. Drawing it per option would favour the
  // shots with the most options.
  for (let i = 0; i < shotNoise.length; i++) shotNoise[i] = noise * 0.9 * rng.tri();
  topValue.fill(-9);
  const base = habit?.risk ?? NORMAL;

  for (let k = 0; k < KINDS; k++) {
    const c = r.contacts[k]!;
    if (!c.ok) continue;
    foresee(r, team, c.t);
    const depth = Math.abs(c.y);
    // Beginners hit the ball as soon as they can, also when the glass would give them time.
    const rush = k === Kind.Ground && depth > 6.8 && r.contacts[Kind.Glass]!.ok ? mind.rush : 0;
    const moment = rush + noise * 0.6 * rng.tri();
    const shots = legalShots(c, r.isReturn);
    for (let s = 0; s < shots.length; s++) {
      const spec = shots[s]!;
      if (habit?.shots && !habit.shots.includes(spec)) continue;
      const pace = paceOf(seat.skills, c, spec, base);
      spreadOf(spreadFactor(seat.skills, c, spec, base, seat.strain), spread);
      const taste = seat.taste[spec.id]! + shotNoise[spec.id]! + moment;
      const lob = isLob(spec);
      const targets = spec.targets;
      for (let i = 0; i < targets.length; i++) {
        if (rng.next() > mind.sight) continue;
        const tx = targets[i]![0] * facing(team);
        const ty = targets[i]![1] * facing(team);
        estimateIn(c, tx, ty, flightTime(c, spec, base, pace, tx, ty), spread);
        const own =
          taste +
          noise * 0.45 * rng.tri() +
          memory.zones[zoneOf(team, tx, lob)]! +
          execution * tacticBonus(ctx, seat, team, spec, tx, ty, depth);
        const v = judge(ctx, seat, team, c, spec, k as ContactKind, tx, ty) + own;
        if (v <= topValue[TOP - 1]!) continue;
        let at = TOP - 1;
        while (at > 0 && v > topValue[at - 1]!) {
          topValue[at] = topValue[at - 1]!;
          topNoise[at] = topNoise[at - 1]!;
          topKind[at] = topKind[at - 1]!;
          topShot[at] = topShot[at - 1]!;
          topX[at] = topX[at - 1]!;
          topY[at] = topY[at - 1]!;
          at--;
        }
        topValue[at] = v;
        topNoise[at] = own;
        topKind[at] = k;
        topShot[at] = spec;
        topX[at] = tx;
        topY[at] = ty;
      }
    }
  }

  let best = topValue[0]!;
  // Nothing came to mind, or the habit does not fit this ball: take any sensible option.
  if (best <= -9) return habit ? decide(r, out) : firstThought(r, out);
  out.contact = topKind[0]! as ContactKind;
  out.shot = topShot[0]!.name;
  out.risk = base.name;
  out.tx = topX[0]!;
  out.ty = topY[0]!;
  if (habit?.risk) return out;
  for (let i = 0; i < TOP && topValue[i]! > -9; i++) {
    const k = topKind[i]! as ContactKind;
    const c = r.contacts[k]!;
    foresee(r, team, c.t);
    const spec = topShot[i]!;
    const tx = topX[i]!;
    const ty = topY[i]!;
    for (const risk of SECOND_RISKS) {
      spreadOf(spreadFactor(seat.skills, c, spec, risk, seat.strain), spread);
      estimateIn(c, tx, ty, flightTime(c, spec, risk, paceOf(seat.skills, c, spec, risk), tx, ty), spread);
      const v =
        judge(ctx, seat, team, c, spec, k, tx, ty) +
        topNoise[i]! +
        (risk === BOLD ? mind.bold : -mind.bold * 0.5) +
        noise * 0.35 * rng.tri();
      if (v > best) {
        best = v;
        out.contact = k;
        out.shot = spec.name;
        out.risk = risk.name;
        out.tx = tx;
        out.ty = ty;
      }
    }
  }
  return out;
}

/** The safest version of the first shot in the book. Only when a player sees no option at all. */
function firstThought(r: Rally, out: Choice): Choice {
  const team = teamOf(r.hitter);
  let k = 0;
  while (!r.contacts[k]!.ok) k++;
  const spec = legalShots(r.contacts[k]!, r.isReturn)[0]!;
  out.contact = k as ContactKind;
  out.shot = spec.name;
  out.risk = 'safe';
  out.tx = spec.targets[2]![0] * facing(team);
  out.ty = spec.targets[2]![1] * facing(team);
  return out;
}

const SERVE = SHOT_SPECS.serve;
const SERVE_RISKS: readonly RiskSpec[] = [SAFE, NORMAL, BOLD];

function decideServe(r: Rally, seat: Seat, team: number, out: Choice, only?: RiskSpec): Choice {
  const { ctx } = r;
  const c = r.contacts[Kind.Serve]!;
  const receiver = ctx.seats[r.receiver]!;
  const side = -Math.sign(c.x) as 1 | -1;
  // Which way is the receiver's backhand, seen in court coordinates?
  const back = -facing(1 - team) * (receiver.player.leftHanded ? -1 : 1);
  let best = -9;
  out.contact = Kind.Serve;
  out.shot = 'serve';
  for (const risk of SERVE_RISKS) {
    if (only && risk !== only) continue;
    const pace = paceOf(seat.skills, c, SERVE, risk);
    spreadOf(spreadFactor(seat.skills, c, SERVE, risk, seat.strain), spread);
    for (let i = 0; i < SERVE_TARGETS.length; i++) {
      const tx = SERVE_TARGETS[i]![0] * side;
      const ty = SERVE_TARGETS[i]![1] * facing(team);
      const time = flightTime(c, SERVE, risk, pace, tx, ty);
      estimateIn(c, tx, ty, time, spread);
      // The box ends at the service line and at the centre line, not at the glass.
      const p =
        arc.inChance *
        cdf((6.95 - Math.abs(ty)) / (Math.abs(ty) * 0.09 * (spread.speed / 0.04))) *
        cdf(Math.abs(tx) / (13 * spread.aim));
      const toBackhand = (tx - receiver.homeX * 1.12) * back > 0 ? receiver.player.backhandGap * 0.12 : 0;
      const gain = 0.53 + toBackhand + (risk === BOLD ? 0.045 : risk === SAFE ? -0.03 : 0) + (i === 2 ? 0.012 : 0);
      const v = p * gain + (r.second ? 0 : (1 - p) * 0.44) + seat.mind.noise * 0.35 * rng.tri();
      if (v > best) {
        best = v;
        out.risk = risk.name;
        out.tx = tx;
        out.ty = ty;
      }
    }
  }
  return out;
}

/** Plays the rally to its end with the AI in charge of everybody. */
export function playOut(r: Rally, ch: Choice): Rally {
  while (r.winner === -1) {
    decide(r, ch);
    r.play(ch);
  }
  return r;
}

