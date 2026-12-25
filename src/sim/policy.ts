import { sideOf, zoneOf, type PointContext, type Seat } from './context.ts';
import { Contact, KINDS, Kind, roomScore, rushOf, type ContactKind } from './contact.ts';
import { HALF_LENGTH, HALF_WIDTH, facing, netHeight, teamOf } from './court.ts';
import { bodyAt, type Body, type Spot } from './movement.ts';
import { WEIGHTS } from './policyWeights.ts';
import { CAUGHT, readiness, type Choice, type Rally } from './rally.ts';
import { foreseeReply, reply, type Arc } from './reply.ts';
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
  swingOf,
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
  'winner',
  'hurried',
  'volley',
  'volleyHigh',
  'overhead',
  'overheadClose',
  'smashable',
  'glass',
  'skill',
  'backhand',
  'pace',
  'low',
  'tight',
  'depth',
  'time',
  'liftsThem',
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

const shotWeights = new Float64Array(SHOTS.length);
/** Call this after changing `WEIGHTS`. */
export function loadWeights(): void {
  for (const name of SHOTS) shotWeights[SHOT_SPECS[name].id] = WEIGHTS.shot[name] ?? 0;
}
loadWeights();

/** Shape of a shot on paper: a drag-free arc from contact to target. */
const arc: Arc = { time: 0, vx: 0, vy: 0, vz: 0, inChance: 0 };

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

/**
 * Judges the arc in `arc`: who can reach it, how, and how good that ball is for them.
 * Fills F and returns the expected chance to win the point.
 */
function judge(ctx: PointContext, seat: Seat, team: number, c: Contact, spec: ShotSpec, kind: ContactKind, tx: number, ty: number): number {
  const seats = ctx.seats;
  const read = seat.skills.read[spec.id]! * ready[sideOf(team, tx)]!;
  const first = team === 0 ? 2 : 0;
  foes[0].delay = seats[first]!.legs.reaction * read + CAUGHT * (Math.abs(foes[0].vx) + Math.abs(foes[0].vy));
  foes[1].delay = seats[first + 1]!.legs.reaction * read + CAUGHT * (Math.abs(foes[1].vx) + Math.abs(foes[1].vy));
  const land = Math.abs(ty);
  foreseeReply(seats, foes, team, c.x, c.y, c.z, arc, tx, land, spec.top * seat.skills.spin[spec.id]!);

  const p = arc.inChance;
  const q = p * reply.reach;
  const known = ctx.beliefs[team as 0 | 1][reply.who]!;
  const them = foes[(reply.who - first) as 0 | 1];
  const { z, depth } = reply;
  F.fill(0);
  F[0] = p;
  F[1] = p - q;
  F[2] = q * rushOf(reply.kind, reply.slack);
  let skill: number;
  switch (reply.kind) {
    case Kind.Volley:
      F[3] = q;
      F[4] = q * Math.max(-1, Math.min(1, (z - 0.95) * 1.3));
      skill = known.net;
      break;
    case Kind.Overhead:
      F[5] = q;
      F[6] = q * Math.max(0, 1 - depth / 7.5);
      skill = (known.smash + known.overhead) * 0.5;
      break;
    case Kind.High:
      F[7] = q * Math.max(0, 1 - depth / 9);
      skill = known.smash;
      break;
    case Kind.Glass:
      F[8] = q;
      skill = known.glass;
      break;
    default:
      skill = known.ground;
  }
  F[9] = q * (skill - 50) * 0.02;
  // Seen from behind the player who has to answer: is the ball on the backhand side?
  const right = facing(1 - team) * (seats[reply.who]!.player.leftHanded ? -1 : 1);
  F[10] = (reply.x - them.x) * right < -0.5 && reply.kind !== Kind.Overhead && reply.kind !== Kind.High ? q : 0;
  F[11] = reply.speed > 9 ? q * (reply.speed - 9) * 0.1 : 0;
  F[12] = q * ((z < 0.7 ? 0.7 - z : 0) + 0.5 * reply.halfVolley);
  F[13] = reply.kind === Kind.Ground || reply.kind === Kind.Glass ? q * (1 - roomScore(reply.x, depth)) : 0;
  F[14] = q * depth * 0.1;
  F[15] = p * Math.min(2, arc.time) * (Math.abs(c.y) > 5.5 ? 1 : 0.3);
  // A lob over somebody who holds the net takes the net away, whatever they do with the ball.
  F[16] = isLob(spec) ? p * ((Math.abs(foes[0].y) < 5 ? 0.5 : 0) + (Math.abs(foes[1].y) < 5 ? 0.5 : 0)) : 0;
  F[17] = p * Math.max(0, 1 - Math.abs(tx) * 0.7);

  let v = p * (shotWeights[spec.id]! + WEIGHTS.kind[kind]!);
  const w = WEIGHTS.features[spec.family]!;
  for (let j = 0; j < FEATURE_COUNT; j++) v += w[j]! * F[j]!;
  return v;
}

/** How ready the opponents are per side, for `judge`. */
const ready = new Float64Array(3);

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
  readiness(r.aims, r.hitter, foes[0], foes[1], ready);
}

/** Across the court, seen from the hitter: where a gap can be. */
const ACROSS = [-3.9, -2.6, -1.3, 0, 1.3, 2.6, 3.9] as const;
export const openFloor: [number, number] = [0, 0];

/**
 * The place for this shot that is furthest from both opponents, at one of the depths the shot is
 * made for. Writes court coordinates to `openFloor`. False when it is a usual target anyway.
 */
function findOpenFloor(spec: ShotSpec, team: number): boolean {
  const dir = facing(team);
  let shallow = 10;
  let deep = 0;
  for (const [, depth] of spec.targets) {
    if (depth < shallow) shallow = depth;
    if (depth > deep) deep = depth;
  }
  let best = -1;
  let across = 0;
  let depth = 0;
  for (let k = 0; k < 2; k++) {
    const d = k === 0 ? deep : shallow;
    if (k === 1 && deep - shallow < 1) break;
    for (const a of ACROSS) {
      let room = 99;
      for (const f of foes) {
        // Where they are heading counts, and a ball they have to go back for is as far as one to the side.
        const dx = a * dir - f.x - 0.3 * f.vx;
        const dy = d * dir - f.y - 0.3 * f.vy;
        room = Math.min(room, dx * dx + 0.7 * dy * dy);
      }
      if (room > best) {
        best = room;
        across = a;
        depth = d;
      }
    }
  }
  openFloor[0] = across * dir;
  openFloor[1] = depth * dir;
  for (const [a, d] of spec.targets) if (Math.abs(a - across) < 0.7 && Math.abs(d - depth) < 0.7) return false;
  return true;
}

/** The open floor for a shot in the position of `r`, or null when a usual target covers it. */
export function openTarget(r: Rally, kind: ContactKind, spec: ShotSpec): readonly [number, number] | null {
  const team = teamOf(r.hitter);
  foresee(r, team, r.contacts[kind]!.t);
  return findOpenFloor(spec, team) ? openFloor : null;
}

/** The AI's own estimate for one option: the chance to win the point with it. */
export function estimate(r: Rally, ch: Choice): number {
  const seat = r.ctx.seats[r.hitter]!;
  const team = teamOf(r.hitter);
  const c = r.contacts[ch.contact]!;
  foresee(r, team, c.t);
  const spec = SHOT_SPECS[ch.shot];
  const risk = swingOf(ch);
  const time = flightTime(c, spec, risk, paceOf(seat.skills, c, spec, risk), ch.tx, ch.ty);
  spreadOf(spreadFactor(seat.skills, c, spec, risk, seat.strain), spread);
  estimateIn(c, ch.tx, ch.ty, time, spread);
  return judge(r.ctx, seat, team, c, spec, ch.contact, ch.tx, ch.ty);
}

const shotNoise = new Float64Array(SHOTS.length);

/** No ball that lands in is worth more than this to the AI, not even one that nobody can reach. */
const BEST_CASE = 0.78;

const TOP = 3;
const topValue = new Float64Array(TOP);
const topNoise = new Float64Array(TOP);
const topKind = new Int32Array(TOP);
const topShot: ShotSpec[] = [SHOT_SPECS.ground, SHOT_SPECS.ground, SHOT_SPECS.ground];
const topX = new Float64Array(TOP);
const topY = new Float64Array(TOP);

/** How a team's plan for the match changes the appeal of the option in `reply`. */
function tacticBonus(ctx: PointContext, team: 0 | 1, spec: ShotSpec, tx: number, contactDepth: number): number {
  const shot = spec.name;
  switch (ctx.tactic[team]) {
    case 'balanced':
      return 0;
    case 'netEarly':
      return contactDepth > 5.5 && (shot === 'lob' || shot === 'chiquita') ? 0.03 : 0;
    case 'lobFirst':
      return shot === 'lob' ? 0.06 : 0;
    case 'targetOne':
      // Not a side of the court but a person: the ball they will have to answer themselves.
      return reply.who === ctx.target[team] ? 0.03 : 0;
    case 'playMiddle':
      return Math.abs(tx) < 1.3 ? 0.03 : 0;
    case 'slowDown':
      return shot === 'lob' || shot === 'block' || shot === 'bandeja' || shot === 'chiquita' ? 0.025 : -0.01;
    case 'protectPartner':
      // This one is about who takes the ball, not about where it goes: see `guard`.
      return 0;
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
  out.power = undefined;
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
      const gap = findOpenFloor(spec, team);
      for (let i = 0; i <= targets.length; i++) {
        if (rng.next() > mind.sight) continue;
        const open = i === targets.length;
        if (open && !gap) continue;
        const tx = open ? openFloor[0] : targets[i]![0] * facing(team);
        const ty = open ? openFloor[1] : targets[i]![1] * facing(team);
        estimateIn(c, tx, ty, flightTime(c, spec, base, pace, tx, ty), spread);
        let own =
          taste +
          noise * 0.45 * rng.tri() +
          memory.zones[zoneOf(team, tx, lob)]!;
        // Even a perfect answer to this ball would not make up for the chance to miss it.
        if (arc.inChance * BEST_CASE + own <= topValue[TOP - 1]!) continue;
        const worth = judge(ctx, seat, team, c, spec, k as ContactKind, tx, ty);
        own += execution * tacticBonus(ctx, team, spec, tx, depth);
        const v = worth + own;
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

