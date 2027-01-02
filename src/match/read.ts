/**
 * What I can see while time stands still: who covers which part of the court, who can cut the
 * ball off, and what I know about the other pair. Everything asks the engine's own functions.
 */
import { Contact, KINDS, Kind, findContacts } from '../sim/contact.ts';
import type { PointContext, Seat } from '../sim/context.ts';
import { Rules } from '../sim/craft.ts';
import { HALF_LENGTH, HALF_WIDTH, facing, partnerOf, teamOf, type Team } from '../sim/court.ts';
import { goesFor, hunterOf } from '../sim/formation.ts';
import type { Body } from '../sim/movement.ts';
import { Flight, losesPoint, simulate, type Launch } from '../sim/physics.ts';
import { attributeLevel } from '../sim/players.ts';
import { acrossFrom, estimateCalmly, estimateTwice, eyeOf } from '../sim/policy.ts';
import { bodiesAfter, perfectFlight, previewShot, surpriseOf } from '../sim/preview.ts';
import { advance, awaited, readDelay, type Choice, type Rally } from '../sim/rally.ts';
import { Rng } from '../sim/rng.ts';
import { aimed } from '../sim/rollout.ts';
import { SHOT_SPECS, SPINS, allIdeasFor, caught, flightTime, gauge, ideasFor, intoNet, isLob, legalShots, solveLaunch, strokeOf } from '../sim/shots.ts';
import { ATTRIBUTES, type Attribute } from '../sim/types.ts';
import { LIFT_MOST, isLift, listed, mateSpot, noTime, plainChoice, plainTarget, ready, usualPower, usualSpin, wantsEasier, withSpot } from './options.ts';
import { isSmash, punishes } from './smash.ts';

/** Grid over one half of the court, for the zones that are drawn on it. */
export const GRID_X = 28;
export const GRID_Y = 28;
export const gridX = (i: number): number => ((i + 0.5) / GRID_X - 0.5) * 2 * HALF_WIDTH;
/** Distance from the net of a grid row. */
export const gridDepth = (j: number): number => ((j + 0.5) / GRID_Y) * HALF_LENGTH;

/**
 * How well a player can play a ball that is meant for each part of the court: the comfort the
 * engine gives it, counted from the edge of an easy ball. Positive is easy, negative is hurried,
 * and below `HARD` they hardly get there.
 */
export type Field = Float32Array;
export const newField = (): Field => new Float32Array(GRID_X * GRID_Y);

/** From this comfort on, a ball is on a plate. Below it, the answer gets weaker and weaker. */
const EASY = 0.5;
/** Below this the player is stretched, and what comes back is weak if it comes back at all. */
export const HARD = 0.3 - EASY;

/** The engine is asked for fewer targets than are drawn: in between, the answer hardly changes. */
const ASK_X = 13;
const ASK_Y = 13;
const EDGE_X = 4.7;
const NEAREST = 1.2;
const FURTHEST = 9.6;
const askX = (i: number): number => (i / (ASK_X - 1) - 0.5) * 2 * EDGE_X;
const askDepth = (j: number): number => NEAREST + (j / (ASK_Y - 1)) * (FURTHEST - NEAREST);

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

/** Fills in what lies between the targets that were asked. */
function spreadOut(asked: Float32Array, out: Field): Field {
  for (let j = 0; j < GRID_Y; j++) {
    const v = clamp(((gridDepth(j) - NEAREST) / (FURTHEST - NEAREST)) * (ASK_Y - 1), 0, ASK_Y - 1);
    const j0 = Math.min(ASK_Y - 2, Math.floor(v));
    const fy = v - j0;
    for (let i = 0; i < GRID_X; i++) {
      const u = clamp((gridX(i) / EDGE_X / 2 + 0.5) * (ASK_X - 1), 0, ASK_X - 1);
      const i0 = Math.min(ASK_X - 2, Math.floor(u));
      const fx = u - i0;
      const k = j0 * ASK_X + i0;
      const near = asked[k]! * (1 - fx) + asked[k + 1]! * fx;
      const far = asked[k + ASK_X]! * (1 - fx) + asked[k + ASK_X + 1]! * fx;
      out[j * GRID_X + i] = near * (1 - fy) + far * fy;
    }
  }
  return out;
}

const askedA = new Float32Array(ASK_X * ASK_Y);
const askedB = new Float32Array(ASK_X * ASK_Y);
const contacts = (): Contact[] => Array.from({ length: KINDS + 1 }, () => new Contact());
const listA = contacts();
const listB = contacts();
const trial = new Flight();
const launch: Launch = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0 };
const luck = new Rng();

/** How much less a ball is worth to them when it leaves them no time at all. */
const BLOCKED = 0.6;
/** How well this player can play this flight, in the way that suits them best. */
const comfort = (r: Rally, f: Flight, seat: number, b: Body, serve: boolean, list: Contact[]): number => {
  const { legs, player } = r.ctx.seats[seat]!;
  const best = findContacts(f, teamOf(seat), b, legs, player.leftHanded, 0, serve ? 1 : 0, list);
  // A ball that they can only block is not one that they play well, however near it is.
  let much = 0;
  for (const c of list) if (c.ok) much = Math.max(much, c.reflex);
  if (much === 0) return best;
  let left = 0;
  for (const c of list) if (c.ok) left = Math.max(left, c.comfort * (1 - BLOCKED * c.reflex));
  return Math.min(best, left);
};

/** Per opponent: how well they can play this same shot if I aim it at each part of their half. */
export function theirReach(r: Rally, ch: Choice, out: readonly [Field, Field]): readonly [Field, Field] {
  const team = teamOf(r.hitter);
  const first = team === 0 ? 2 : 0;
  const aim = { ...ch };
  const beyond = ch.contact === Kind.Outside;
  const most = isLift(r.contacts[ch.contact]!, ch.shot) ? LIFT_MOST : FURTHEST;
  // A ball into the net goes nowhere on the floor, so there is nothing to show.
  if (intoNet(r.contacts[ch.contact]!, ch.shot)) return [out[0].fill(1), out[1].fill(1)];
  // They are quicker to a side where I always aim, so where they stand and start depends on the target.
  const ready = Array.from({ length: ASK_X }, (_, i) => bodiesAfter(r, { ...ch, tx: askX(i) }));
  for (let j = 0; j < ASK_Y; j++)
    for (let i = 0; i < ASK_X; i++) {
      const bodies = ready[i]!;
      aim.tx = askX(i);
      aim.ty = askDepth(j) * facing(team);
      if (askDepth(j) > most) {
        askedA[j * ASK_X + i] = askedB[j * ASK_X + i] = 1;
        continue;
      }
      const f = perfectFlight(r, aim, trial);
      if (beyond && losesPoint(f.end)) {
        // From outside the court a straight ball doesn't get everywhere, and where it can't go nothing is open.
        askedA[j * ASK_X + i] = askedB[j * ASK_X + i] = 1;
        continue;
      }
      const { hold } = f;
      let a = comfort(r, f, first, bodies[first]!, false, listA);
      let b = comfort(r, f, first + 1, bodies[first + 1]!, false, listB);
      // And what the wire can do to a ball is in how much they like it already.
      if (hold > 0 && !f.rattles) {
        // The wire may hold this one, and then it drops right there.
        perfectFlight(r, aim, trial, true);
        a += hold * (comfort(r, trial, first, bodies[first]!, false, listA) - a);
        b += hold * (comfort(r, trial, first + 1, bodies[first + 1]!, false, listB) - b);
      }
      askedA[j * ASK_X + i] = a - EASY;
      askedB[j * ASK_X + i] = b - EASY;
    }
  return [spreadOut(askedA, out[0]), spreadOut(askedB, out[1])];
}

/** The best way for them to take a ball: who, and where. */
export interface Take {
  seat: number;
  comfort: number;
  contact: Contact;
}

/** Who will play a perfect version of this shot, and how. Null when nobody gets there. */
export function takenBy(r: Rally, ch: Choice, f: Flight): Take | null {
  const them = (1 - teamOf(r.hitter)) as Team;
  const serve = ch.shot === 'serve';
  const bodies = bodiesAfter(r, ch);
  let best: Take | null = null;
  const hunter = isLob(SHOT_SPECS[ch.shot]) ? hunterOf(r.ctx, them) : -1;
  for (const seat of serve ? [r.receiver] : hunter < 0 ? [them * 2, them * 2 + 1] : [partnerOf(hunter), hunter]) {
    const list = seat % 2 ? listB : listA;
    const u = comfort(r, f, seat, bodies[seat]!, serve, list);
    const high = list[Kind.Overhead]!;
    const tap = list[Kind.Tap]!;
    const most: number = best?.comfort ?? 0;
    // Whoever can step in and tap it out does that, also when they could wait for an easier ball off the glass.
    if (tap.ok && best?.contact.kind !== Kind.Tap) {
      best = { seat, comfort: Math.max(u, most), contact: tap };
      continue;
    }
    if (best?.contact.kind === Kind.Tap) {
      if (tap.ok && tap.comfort > best.contact.comfort) best = { seat, comfort: Math.max(u, most), contact: tap };
      continue;
    }
    // Some run across for a lob that their partner could have put away as well, and it is no less of a danger for that.
    if (seat === hunter && goesFor(r.ctx, seat, high, r.called[them].crossed, 0)) best = { seat, comfort: Math.max(u, most), contact: high };
    else if (u > most) best = { seat, comfort: u, contact: list.reduce((a, c) => (c.ok && (!a.ok || c.comfort > a.comfort) ? c : a)) };
  }
  if (!best) return null;
  const contact = new Contact();
  contact.copy(best.contact);
  return { ...best, contact: gauge(r.ctx.seats[best.seat]!.player, contact, r.ctx.rules) };
}

/** What to be warned of: a ball they can put away before it bounces. */
export function dangerOf(t: Take | null): string {
  if (t?.contact.kind === Kind.Tap) return 'Easy tap out';
  if (!t || t.comfort < EASY || noTime(t.contact)) return '';
  if (t.contact.kind === Kind.Overhead) return 'Easy overhead';
  return t.contact.kind === Kind.Volley && t.contact.z > 1 ? 'Easy volley' : '';
}

/** How often a shot has to land in before the game puts it ready. */
const FAIRLY_SURE = 0.7;
/**
 * From this many metres wide, as one standard deviation, a lob out of the air lands anywhere, and then the plain volley stands ready, also when they can volley that one at ease. It was the other way around, so a hard ball low at the feet had a lob
 * ready with a ring over the whole court (Jesse: "some volleys had the spread of the entire field, and then when I did them, they were kind of looking like lobs instead of volleys").
 */
const ANYWHERE = 1.6;

/** What stands ready: with `time` for it and no further than `far` from the net a smash that can win the point goes before anything calmer. The better my own `eye`, the more it goes by what wins, and otherwise by the `order` of the list. */
export const STANDS = { time: 0.3, far: 6, eye: 1, order: 0.02 };

/**
 * What the screen starts with, so that one tap is always a sensible way to go on: the plain choice,
 * unless they would get that one out of the air at ease. Then it is the first ball that they don't,
 * at another usual target or with another shot, but no lob or chiquita off a ball that they come up short or high from. Never silly and seldom the best: that part is mine.
 * Somebody with a master's eye (`Rules.Sharp`) thinks of the better ones first, or it would fall behind what the computer players do.
 */
export function startChoice(r: Rally, contacts: readonly Contact[] = r.contacts): Choice {
  const plain = plainChoice(r, contacts);
  if (plain.shot === 'serve') return plain;
  const c = r.contacts[plain.contact]!;
  // At full stretch every target is a gift to them. Then it is about getting the ball back, and the plain choice does that most often.
  if (c.lunge > 0) return plain;
  const finish = c.kind === Kind.Overhead && c.unready < STANDS.time && Math.abs(c.y) < STANDS.far ? punishes(r, c.kind) : null;
  if (finish) return withSpot(r, finish);
  const dir = facing(teamOf(r.hitter));
  const eye = eyeOf(r) * STANDS.eye;
  const all: { ch: Choice; worth: number; sure: boolean }[] = [];
  const add = (ch: Choice, sure = false): void => {
    all.push({ ch, sure, worth: (eye === 0 ? 0 : eye * (r.ctx.rules >= Rules.Lofts ? estimateCalmly : estimateTwice)(r, ch)) - (1 - eye) * STANDS.order * all.length });
  };
  for (const shot of ready(c, r.isReturn)) {
    const hard = isSmash(shot) ? punishes(r, c.kind) : null;
    if (hard) {
      // A kick is the same button, so that goes with it.
      if (shot === 'smash') add(withSpot(r, hard), true);
      continue;
    }
    const spec = SHOT_SPECS[shot];
    const first = plainTarget(r, c.kind, shot);
    const others = ideasFor(spec, c)[0]!.targets.map(([x, y]): [number, number] => [x * dir, y * dir]).filter(([x, y]) => x !== first[0] || y !== first[1]);
    // The víbora that good players play from far back goes across the court and short, so that one counts here too.
    const far = shot === 'vibora' && c.kind === Kind.Overhead && r.ctx.rules >= Rules.Lofts ? [acrossFrom(r, c)] : [];
    for (const [tx, ty] of [first, ...others, ...far]) {
      const ch = withSpot(r, { ...plain, shot, power: usualPower(r, shot), spin: usualSpin(shot, c), tx, ty });
      if (wantsEasier(c, ch)) break;
      add(ch);
    }
  }
  let safest: Choice | null = null;
  let most = 0;
  // The ones that come to mind first are looked at first, because it takes a while to see whether somebody gets to a ball at ease.
  for (const { ch, sure } of all.sort((a, b) => b.worth - a.worth)) {
    if (sure) return ch;
    const { flight, chanceIn, weak, ellipse } = previewShot(r, ch);
    const good = chanceIn - weak;
    if (good <= most || (ch.shot === 'lob' && c.kind === Kind.Volley && ellipse.long > ANYWHERE) || dangerOf(takenBy(r, ch, flight))) continue;
    if (good >= FAIRLY_SURE) return ch;
    [safest, most] = [ch, good];
  }
  return safest ?? plain;
}

/** Whether a shot lands in often enough and is no gift to them. Nothing is safe in a dive. From outside the court that is always the lob, because nothing else gives me the time to come back in. */
export function isSafe(r: Rally, ch: Choice): boolean {
  if (ch.contact === Kind.Outside) return ch.shot === 'lob';
  if (r.contacts[ch.contact]!.dive > 0) return false;
  const { flight, chanceIn, weak } = previewShot(r, ch);
  return chanceIn - weak >= FAIRLY_SURE && !wantsEasier(r.contacts[ch.contact]!, ch) && !dangerOf(takenBy(r, ch, flight));
}

/**
 * Whether they are waiting for a ball on that side. They remember where I aim, so a side I choose
 * two times out of three is no news to them, and one I hardly ever choose is.
 */
export function foresee(r: Rally, ch: Choice): 'expected' | 'surprise' | null {
  if (ch.shot === 'serve') return null;
  const late = surpriseOf(r, ch);
  return late < 0.85 ? 'expected' : late > 1.09 ? 'surprise' : null;
}

/**
 * The same, but only when it is worth saying. A ball that is easy for them is easy without a warning
 * too, and one they don't get to was no use to wait for. `take` is what `takenBy` says about it.
 */
export function remark(r: Rally, ch: Choice, take: Take | null): 'expected' | 'surprise' | null {
  const f = foresee(r, ch);
  return f === 'expected' && (!take || take.comfort >= EASY) ? null : f;
}

/**
 * How far the light on their side is smeared out, in metres. A good reader of the game sees the
 * gap itself; a beginner sees that there is something to win over there, and part of what they see
 * green is not open at all. The puzzles are chosen for this blur: with less of it, the light gives
 * some of them away.
 */
export const blurOf = (anticipation: number): number => clamp(4.2 - 0.04 * anticipation, 0.8, 3);
/** The same for somebody on court, who may have an eye for it. */
export const blurFor = ({ player, flair }: Seat): number => Math.max(SHARP, blurOf(player.attributes.anticipation) * (flair ? flair.blur : 1));
/** My own half, where I only have to look around me, and the analysis afterwards. */
export const SHARP = 0.8;

/** A metre inside the lines and not on top of the net: aiming any closer mostly misses. */
function inside(k: number): boolean {
  const y = gridDepth(Math.floor(k / GRID_X));
  return Math.abs(gridX(k % GRID_X)) < HALF_WIDTH - 1 && y > 1.5 && y < HALF_LENGTH - 1;
}

export interface Light {
  /** From 0 to 1, over the same grid as the fields. */
  field: Field;
  /** The brightest place that is not right against a line, or null when nothing is open. */
  spot: { x: number; y: number } | null;
}

export const newLight = (): Light => ({ field: newField(), spot: null });

const raw = newField();
const halfway = newField();

/** Turns what two players cover on one half into light where neither of them gets there well. */
export function lightOf(a: Field, b: Field, blur: number, sign: number, out: Light): Light {
  for (let k = 0; k < raw.length; k++) raw[k] = clamp((HARD + 0.1 - Math.max(a[k]!, b[k]!)) / 0.35, 0, 1);
  const cell = (2 * HALF_WIDTH) / GRID_X;
  const reach = Math.ceil((2.5 * blur) / cell);
  const weights = Array.from({ length: reach + 1 }, (_, d) => Math.exp(-((d * cell) ** 2) / (2 * blur * blur)));
  const smear = (from: Field, to: Field, step: number, along: number): void => {
    for (let k = 0; k < from.length; k++) {
      const at = Math.floor(k / step) % along;
      let sum = 0;
      let weight = 0;
      for (let d = -Math.min(reach, at); d <= Math.min(reach, along - 1 - at); d++) {
        const w = weights[Math.abs(d)]!;
        sum += w * from[k + d * step]!;
        weight += w;
      }
      to[k] = sum / weight;
    }
  };
  smear(raw, halfway, 1, GRID_X);
  smear(halfway, out.field, GRID_X, GRID_Y);
  let peak = 0;
  let top = -1;
  for (let k = 0; k < raw.length; k++) {
    const v = out.field[k]!;
    peak = Math.max(peak, v);
    if (inside(k) && (top < 0 || v > out.field[top]!)) top = k;
  }
  if (peak < 0.05) {
    out.field.fill(0);
    out.spot = null;
    return out;
  }
  // A pool of light with a soft edge. The more there is to win, the brighter it gets.
  const power = 0.55 + 0.45 * clamp(peak / 0.6, 0, 1);
  for (let k = 0; k < raw.length; k++) {
    const u = clamp((out.field[k]! / peak - 0.35) / 0.6, 0, 1);
    out.field[k] = u * u * (3 - 2 * u) * power;
  }
  out.spot = { x: gridX(top % GRID_X), y: gridDepth(Math.floor(top / GRID_X)) * sign };
  return out;
}

/** Every shot I can play now and every way to hit it, each at the place where they are least at ease. */
export function openOptions(r: Rally): Choice[] {
  const sign = facing(teamOf(r.hitter));
  const out: Choice[] = [];
  const fields = [newField(), newField()] as const;
  for (const c of r.contacts) {
    if (!c.ok || c.kind === Kind.Serve) continue;
    for (const shot of listed(c, r.isReturn))
      for (const idea of allIdeasFor(SHOT_SPECS[shot], c)) {
        const ch = aimed(idea, c.kind, 0, 7 * sign);
        if (intoNet(c, shot) || caught(c)) {
          [ch.tx, ch.ty] = plainTarget(r, c.kind, shot);
          out.push(ch);
          continue;
        }
        const [a, b] = theirReach(r, ch, fields);
        let least = Infinity;
        for (let k = 0; k < a.length; k++) {
          const v = Math.max(a[k]!, b[k]!);
          if (v >= least || !inside(k)) continue;
          least = v;
          ch.tx = gridX(k % GRID_X);
          ch.ty = gridDepth(Math.floor(k / GRID_X)) * sign;
        }
        out.push(ch);
      }
  }
  return out;
}

export interface Coverage {
  /** Where I will really be when they hit the ball, and where my partner will probably be. */
  me: { x: number; y: number; late: boolean };
  mate: { x: number; y: number };
}

/** Somebody who is always there in time, for a ball nobody gets to. */
function anyway(r: Rally, f: Flight, serve: boolean): Take {
  const seat = serve ? r.receiver : (1 - teamOf(r.hitter)) * 2;
  const b: Body = { x: f.bounceX, y: f.bounceY, vx: 0, vy: 0, delay: 0, tx: f.bounceX, ty: f.bounceY, since: 0 };
  comfort(r, f, seat, b, true, listA);
  const c = listA.find((x) => x.ok);
  const contact = new Contact();
  if (c) contact.copy(c);
  else Object.assign(contact, { ok: true, kind: Kind.Ground, t: f.bounceT + 0.35, x: f.bounceX, y: f.bounceY * 1.08, z: 0.6, slack: 0.3 });
  return { seat, comfort: 0, contact: gauge(r.ctx.seats[seat]!.player, contact, r.ctx.rules) };
}

/**
 * Where my pair is after this choice, when they get to my ball. Pass `fields` to learn which balls are easy for me and for
 * my partner if they play an ordinary shot from there: that takes a lot longer.
 */
export function coverage(r: Rally, ch: Choice, me: number, fields: readonly [Field, Field] | null): Coverage {
  const mate = partnerOf(me);
  const to: readonly [number, number] = [ch.px, ch.py];
  const serve = ch.shot === 'serve';
  const f = perfectFlight(r, ch, trial);
  const take = takenBy(r, ch, f) ?? anyway(r, f, serve);
  const bodies = bodiesAfter(r, ch);
  const goals = { [me]: to, [mate]: me === r.hitter ? mateSpot(r, ch) : [ch.px, ch.py] } as Record<number, readonly [number, number]>;
  for (const i of [me, mate]) {
    const b = bodies[i]!;
    [b.tx, b.ty] = goals[i]! as [number, number];
  }
  const { seat, contact: c } = take;
  const { seats, physics } = r.ctx;
  const { name: shot } = legalShots(c, serve)[0]!;
  const stroke = strokeOf(seats[seat]!.skills, { shot, risk: 'normal', spin: SPINS[shot].usual });
  for (const i of [me, mate]) {
    const b = bodies[i]!;
    advance(b, seats[i]!.legs, c.t);
    b.delay = readDelay(r.ctx, i, b, seat, awaited(r.ctx, c, b, stroke.read));
  }
  const mine = bodies[me]!;
  const his = bodies[mate]!;
  const where = { me: { x: mine.x, y: mine.y, late: Math.hypot(mine.x - to[0], mine.y - to[1]) > 0.35 }, mate: { x: his.x, y: his.y } };
  if (!fields) return where;
  const sign = facing(teamOf(seat));
  for (let j = 0; j < ASK_Y; j++)
    for (let i = 0; i < ASK_X; i++) {
      const x = askX(i);
      const y = askDepth(j) * sign;
      solveLaunch(physics, stroke, c, flightTime(c, stroke, x, y), x, y, launch);
      luck.reseed(0);
      simulate(trial, physics, teamOf(seat), launch, luck);
      askedA[j * ASK_X + i] = comfort(r, trial, me, mine, false, listA) - EASY;
      askedB[j * ASK_X + i] = comfort(r, trial, mate, his, false, listB) - EASY;
    }
  spreadOut(askedA, fields[0]);
  spreadOut(askedB, fields[1]);
  return where;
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
