/** What I can do with the ball in front of me, and what the screen starts with. */
import { Kind, atFoot, LEAP, OVERHEAD_FROM, steepOf, type Contact, type ContactKind } from '../sim/contact.ts';
import { HALF_WIDTH, SERVICE_LINE, facing, teamOf } from '../sim/court.ts';
import { lineAfter, lineDepth, spotX } from '../sim/formation.ts';
import { outerX, outerY } from '../sim/movement.ts';
import type { Choice, Rally } from '../sim/rally.ts';
import { LIFT_DEEP, OVER_SIDE, POWER_OF, SERVE_TARGETS, SHOT_SPECS, SPINS, caught, caughtAim, clampSpin, dropsFrom, flightTime, gateAim, hookAim, intoNet, legalShots, meant, netAim, netOpen, overSide, riskAt, sideAim, strokeOf } from '../sim/shots.ts';
import type { Shot } from '../sim/types.ts';

export interface Blocked {
  shot: Shot;
  reason: string;
}

/** One way of taking the ball, with the shots that go with it. */
export interface Way {
  kind: ContactKind;
  name: string;
  contact: Contact;
  shots: Shot[];
  /** Tempting, but it cannot be done. */
  blocked: Blocked[];
}

const WAY_NAMES: Record<ContactKind, string> = {
  [Kind.Overhead]: 'Overhead',
  [Kind.Volley]: 'Volley',
  [Kind.Ground]: 'Bounce',
  [Kind.Glass]: 'Glass',
  [Kind.High]: 'High bounce',
  [Kind.Serve]: 'Serve',
  [Kind.Outside]: 'Outside',
  [Kind.Behind]: 'Behind you',
  [Kind.Legs]: 'Between the legs',
  [Kind.Leap]: 'Jump for it',
  [Kind.Over]: 'Over the net',
};

/** The ways to take a ball that has gone by: off the own glass, or between the legs. */
const passed = (kind: ContactKind): boolean => kind === Kind.Behind || kind === Kind.Legs;

const height = (z: number): string => `${z.toFixed(1)}\u00a0m`;

function blockedFor(c: Contact, isReturn: boolean, legal: readonly Shot[]): Blocked[] {
  const out: Blocked[] = [];
  const no = (shot: Shot, reason: string): void => {
    if (!legal.includes(shot)) out.push({ shot, reason });
  };
  const depth = Math.abs(c.y);
  if (c.kind === Kind.High && c.walls > 0) no('smash', 'Not off the glass');
  else if (c.kind === Kind.Overhead || c.kind === Kind.High) {
    if (!c.tidy) no('drop', 'Too high to drop');
    no('vibora', `Too high, ${height(c.z)}`);
  } else if (c.kind === Kind.Volley) no('smash', `Too low, ${height(c.z)}`);
  else if (passed(c.kind)) no('ground', 'It is behind you');
  else if (c.kind === Kind.Leap) no('tapout', c.slack < LEAP.time ? 'You barely reach it' : steepOf(depth, c.z) < LEAP.steep ? 'Too low for that far from the net' : 'Too high to hit it');
  else if (c.kind === Kind.Over) return out;
  else if (c.kind !== Kind.Outside) {
    if (isReturn) return out;
    if (c.z < OVERHEAD_FROM) no('smash', `Too low, ${height(c.z)}`);
    if (c.kind === Kind.Glass && !c.aside && !legal.includes('boast')) no('bajada', c.z <= 1.25 ? 'Too low for it' : 'Too deep for it');
    else if (depth >= 6 && !c.tidy) no('drop', 'Too far back');
  }
  return out.slice(0, 2);
}

/**
 * What the list on screen has for a ball that I take like this. From past the net hardly any ball through the gate wins the point,
 * and the one into their net nearly always does, so the first is not on it. A drop shot is not on it either: it is the soft end of a
 * drive, as it is of a volley. Except right in front of my own net, where nothing else gets the ball over it.
 */
export const listed = (c: Contact, isReturn: boolean): Shot[] =>
  legalShots(c, isReturn).map((s) => s.name).filter((s) => !(isGate(c.kind, s) && netOpen(c)) && (s !== 'drop' || !c.tidy || c.kind === Kind.Outside || atFoot(c)));

/** The ones that can be ready when time stops. From outside the court that is the lob: the others have to go through the gate, and that is a risk to take myself. */
export const ready = (c: Contact, isReturn: boolean): Shot[] => (c.kind === Kind.Outside ? ['lob'] : listed(c, isReturn));

/** The ways to take this ball, earliest first. */
export function waysOf(r: Rally): Way[] {
  return r.contacts
    .filter((c) => c.ok)
    .sort((a, b) => a.t - b.t)
    .map((c) => {
      const shots = listed(c, r.isReturn);
      return { kind: c.kind, name: WAY_NAMES[c.kind === Kind.High && c.walls > 0 ? Kind.Glass : c.kind], contact: c, shots, blocked: c.kind === Kind.Serve ? [] : blockedFor(c, r.isReturn, shots) };
    });
}

/** When I can take a ball: out of the air, after the bounce, off my own glass, or once it is out of the court. */
export type When = 'air' | 'bounce' | 'glass' | 'outside';
/** In the order in which they come by. */
export const WHENS: readonly When[] = ['air', 'bounce', 'glass', 'outside'];
export const whenOf = (c: Contact): When =>
  c.kind === Kind.Outside ? 'outside' : c.kind === Kind.Overhead || c.kind === Kind.Volley ? 'air' : c.walls > 0 ? 'glass' : 'bounce';

/** Metres per second down: this fast, a ball has come from high above. */
const FALLING = -3.5;
/** A ball that can still be driven or lobbed wins more points that way, so a boast only comes to mind first when there is nothing else. Between the legs never does. */
const LAST = 0.01;
const NEVER = 0.001;
/** Whoever reaches over the net hardly ever misses, so that comes to mind before a jump. */
const FIRST = 3;
/** Under a lob nobody waits until it is low enough for a volley, unless that is a lot easier. */
const eased = (c: Contact): number => c.comfort * (c.kind === Kind.Legs ? NEVER : c.kind === Kind.Behind ? LAST : c.kind === Kind.Over ? FIRST : c.kind === Kind.Overhead && c.vz < FALLING ? 1.2 : 1);

/** One moment to take the ball, with everything I can do at that moment. */
export interface Chance {
  when: When;
  ways: Way[];
  /** The way that comes to mind first: the most comfortable one, and under a lob the one above the head. */
  best: Contact;
  /** Seconds after their hit that the first way comes by that is worth something. */
  from: number;
}

/** Comfort of a ball that I can hardly touch. */
const HARDLY = 0.25;
/** A way like that is only worth being early for when it has at least this share of the comfort of the best one. */
const NEARLY = 0.55;

/** The moments that are left to take this ball, earliest first. `gone` are the ones I let go by. */
export function chancesOf(r: Rally, gone: ReadonlySet<When> = new Set()): Chance[] {
  const out: Chance[] = [];
  for (const w of waysOf(r)) {
    const when = whenOf(w.contact);
    if (gone.has(when)) continue;
    const same = out.find((c) => c.when === when);
    if (!same) out.push({ when, ways: [w], best: w.contact, from: 0 });
    else {
      same.ways.push(w);
      if (eased(w.contact) > eased(same.best)) same.best = w.contact;
    }
  }
  // A boast is always worth it: it is only there when nothing else is easy.
  for (const c of out) c.from = Math.min(...c.ways.filter((w) => passed(w.kind) || w.contact.comfort >= Math.min(HARDLY, NEARLY * c.best.comfort)).map((w) => w.contact.t));
  return out;
}

/** How much better a later moment has to be to wait for it without asking. */
const CLEARLY = 0.15;

/** Without the moments that nobody would stop for: a racket that just gets to it, while the same ball is a lot easier a little later. */
export const worthWaiting = (all: readonly Chance[]): Chance[] =>
  all.filter((c, i) => c.best.comfort >= HARDLY || !all.slice(i + 1).some((x) => x.best.comfort > c.best.comfort + CLEARLY));

/** Whether I am asked about a ball taken this way: what I am never offered cannot be the answer to a puzzle. */
export const offered = (r: Rally, kind: ContactKind): boolean =>
  worthWaiting(chancesOf(r)).some((c) => c.ways.some((w) => w.kind === kind && w.contact.t >= c.from));

/** The way to take the ball for this shot: as it was chosen if that can be, and otherwise the most comfortable one. */
export function wayFor(ways: readonly Way[], shot: Shot, now: ContactKind): Way {
  const can = ways.filter((w) => w.shots.includes(shot));
  return can.find((w) => w.kind === now) ?? can.reduce((a, b) => (b.contact.comfort > a.contact.comfort ? b : a));
}

/** Everything I can play at one moment, what comes to mind first in front, and what is out of the question. */
export function shotsAt(ways: readonly Way[]): { shots: Shot[]; blocked: Blocked[] } {
  const order = [...ways].sort((a, b) => eased(b.contact) - eased(a.contact));
  const shots = [...new Set(order.flatMap((w) => w.shots))];
  const blocked = order.flatMap((w) => w.blocked).filter((b, i, all) => !shots.includes(b.shot) && all.findIndex((x) => x.shot === b.shot) === i);
  return { shots, blocked };
}

/** With this shot I get the ball from right in front of my own net. */
export const fromFoot = (ways: readonly Way[], shot: Shot): boolean => ways.some((w) => w.shots.includes(shot) && atFoot(w.contact));

/** The ball has gone so far past the gate that a lob is the only way back in. */
export const onlyLob = (ways: readonly Way[], contact: ContactKind): boolean => contact === Kind.Outside && shotsAt(ways).shots.length === 1;

/** From outside the court a straight ball has to come in through the gate, so it cannot go everywhere. */
export const isGate = (contact: ContactKind, shot: Shot): boolean => contact === Kind.Outside && shot === 'ground';

/** Into the net from outside the court. */
const isGateNet = (c: Contact, shot: Shot): boolean => c.kind === Kind.Outside && intoNet(c, shot);

/** Up and just over the net, from right in front of it. Any further than `LIFT_MOST` metres behind it is a lob. */
export const isLift = (c: Contact, shot: Shot): boolean => shot === 'drop' && atFoot(c);
export const LIFT_MOST = 3;

/** Deep through the middle: never silly, seldom the best. */
export function plainTarget(r: Rally, contact: ContactKind, shot: Shot): [number, number] {
  const dir = facing(teamOf(r.hitter));
  if (shot === 'serve') {
    const side = -Math.sign(r.contacts[contact]!.x);
    const [across, depth] = SERVE_TARGETS[1]!;
    return [across * side, depth * dir];
  }
  // Short and down the side that I am on: to the middle it comes to them at the net, at ease.
  if (isGate(contact, shot)) return gateAim(r.contacts[contact]!, 3.4 * Math.sign(r.contacts[contact]!.x), 4 * dir);
  // From there a lob goes along the fence, over whoever waits at the net. Across the court it comes off the glass there, at ease.
  if (contact === Kind.Outside && shot === 'lob') return [3 * Math.sign(r.contacts[contact]!.x), 8 * dir];
  if (isGateNet(r.contacts[contact]!, shot)) return netAim(r.contacts[contact]!, 3 * Math.sign(r.contacts[contact]!.x));
  if (caught(r.contacts[contact]!)) return caughtAim(r.contacts[contact]!, shot);
  if (isLift(r.contacts[contact]!, shot)) return [0, LIFT_DEEP * dir];
  if (shot === 'sidewall') return sideAim(r.contacts[contact]!, -2.8 * Math.sign(r.contacts[contact]!.x), 6);
  // A kick smash goes to where it leaves over the side, on the far side of the court.
  if (shot === 'kick') {
    const { x } = r.contacts[contact]!;
    return [overSide(x, x > 0 ? -1 : 1), OVER_SIDE * dir];
  }
  const t = SHOT_SPECS[shot].targets;
  // Shots without a middle target go across the court, over the low part of the net.
  const middle = t.find(([x]) => x === 0) ?? [...t].sort((a, b) => a[0] * dir * r.contacts[contact]!.x - b[0] * dir * r.contacts[contact]!.x)[0]!;
  return [middle[0] * dir, middle[1] * dir];
}

export function flightTimeOf(r: Rally, ch: Choice): number {
  const seat = r.ctx.seats[r.hitter]!;
  return flightTime(r.contacts[ch.contact]!, strokeOf(seat.skills, ch, undefined, dropsFrom(r.contacts[ch.contact]!)), ch.tx, ch.ty);
}

/** Where most players would go after this shot. */
export function usualSpot(r: Rally, ch: Choice): [number, number] {
  const h = r.hitter;
  const team = teamOf(h);
  const first = team === 0 ? 2 : 0;
  const up = (Math.abs(r.bodies[first]!.y) + Math.abs(r.bodies[first + 1]!.y)) / 2 < 5;
  const line = lineAfter(r.ctx, team, meant(ch, r.contacts[ch.contact]!), Math.abs(r.contacts[ch.contact]!.y), Math.abs(ch.ty), flightTimeOf(r, ch), up);
  return [spotX(r.ctx, h, line, ch.tx), -facing(team) * lineDepth(r.ctx, h, line)];
}

/** Where a sensible pair goes after the ball that is now on its way to the other side, for one of the two. */
export const usualLine = (r: Rally, seat: number): [number, number] =>
  clampSpot(teamOf(seat), spotX(r.ctx, seat, r.line, r.landX), -facing(teamOf(seat)) * lineDepth(r.ctx, seat, r.line));

/** The usual spot of my partner after my shot. They decide for themselves, so this is a guess. */
export function mateSpot(r: Rally, ch: Choice): [number, number] {
  const h = r.hitter;
  const team = teamOf(h);
  const first = team === 0 ? 2 : 0;
  const up = (Math.abs(r.bodies[first]!.y) + Math.abs(r.bodies[first + 1]!.y)) / 2 < 5;
  const line = lineAfter(r.ctx, team, meant(ch, r.contacts[ch.contact]!), Math.abs(r.contacts[ch.contact]!.y), Math.abs(ch.ty), flightTimeOf(r, ch), up);
  const mate = h ^ 1;
  return [spotX(r.ctx, mate, line, ch.tx), -facing(team) * lineDepth(r.ctx, mate, line)];
}

export function withSpot(r: Rally, ch: Choice): Choice {
  const [px, py] = usualSpot(r, ch);
  return { ...ch, px, py };
}

/** How hard I hit: -1 is soft, 0 is my usual swing, 1 is everything I have. */
export const powerOf = (c: Choice): number => c.power ?? POWER_OF[c.risk];
export const withPower = (c: Choice, power: number): Choice => ({ ...c, risk: riskAt(power), power });

/** How much spin, on the dial of this shot. A choice from before there was one has the usual spin. */
export const spinOf = (c: Choice): number => c.spin ?? SPINS[c.shot].usual;
/** Slice off our own glass, on the dial of spin. */
const SLICED = -0.2;
/** What most people do with this ball. Off our own glass it already turns the way slice does, so there a shot that is usually hit with topspin is sliced. */
export const usualSpin = (shot: Shot, c: Contact): number => (SPINS[shot].kind === 'both' && SPINS[shot].usual > 0 && c.walls > 0 ? SLICED : SPINS[shot].usual);
/** What there is to set for a shot. Nothing for a ball that goes back over the net: a tap out is always as hard as they can, and the others are too short for it. */
export const dialsOn = (shot: Shot): boolean => shot !== 'tapout' && shot !== 'touch' && shot !== 'hook';
export const withSpin = (c: Choice, spin: number): Choice => ({ ...c, spin: clampSpin(c.shot, spin) });

/**
 * A choice from a match before there was a dial for spin, in the words of now: a block was a volley at
 * half power and a drop out of the air one with hardly any. Only for showing it as an option to play.
 * What has been played stays as it was, and still ends the same way.
 */
export function asPlayedNow(c: Choice): Choice {
  if (c.spin !== undefined) return c;
  if (c.contact === Kind.Volley && c.shot === 'block') return withSpin({ ...withPower(c, -0.5 + 0.25 * powerOf(c)), shot: 'volley' }, SPINS.volley.usual);
  if (c.contact === Kind.Volley && c.shot === 'drop') return withSpin({ ...withPower(c, -1 + 0.25 * Math.max(0, powerOf(c))), shot: 'volley' }, 0.4);
  return withSpin(withPower(c, powerOf(c)), spinOf(c));
}

/** The first thing that comes to mind: the comfortable ball, the plain shot, through the middle. `contacts` are the ones to choose from. */
export function plainChoice(r: Rally, contacts: readonly Contact[] = r.contacts): Choice {
  let best: Contact | null = null;
  for (const c of contacts) if (c.ok && (!best || eased(c) > eased(best))) best = c;
  const contact = best!.kind;
  const shot = ready(best!, r.isReturn)[0]!;
  const [tx, ty] = plainTarget(r, contact, shot);
  return withSpot(r, { contact, shot, risk: 'normal', power: 0, spin: usualSpin(shot, best!), tx, ty, px: NaN, py: NaN });
}

/** Keeps a target inside what a shot can sensibly aim for. `contact` is how the ball is taken. */
export function clampTarget(r: Rally, shot: Shot, x: number, y: number, contact?: ContactKind): [number, number] {
  const dir = facing(teamOf(r.hitter));
  if (contact !== undefined && isGate(contact, shot)) return gateAim(r.contacts[contact]!, x, y);
  if (contact !== undefined && isGateNet(r.contacts[contact]!, shot)) return netAim(r.contacts[contact]!, x);
  if (contact === Kind.Over) return hookAim(r.contacts[contact]!, x);
  // From a jump at the net it goes down at once.
  if (contact === Kind.Leap) return [Math.max(-4.7, Math.min(4.7, x)), dir * Math.max(0.3, Math.min(5, y * dir))];
  if (contact !== undefined && shot === 'sidewall') return sideAim(r.contacts[contact]!, x, y);
  if (shot === 'serve') {
    const side = -Math.sign(r.contacts[Kind.Serve]!.x);
    const across = Math.max(0.15, Math.min(4.7, x * side));
    return [across * side, dir * Math.max(3, Math.min(SERVICE_LINE - 0.1, y * dir))];
  }
  if (contact !== undefined && isLift(r.contacts[contact]!, shot)) return [Math.max(-4.7, Math.min(4.7, x)), dir * Math.max(0.4, Math.min(LIFT_MOST, y * dir))];
  const lob = SHOT_SPECS[shot].apex > 0;
  return [Math.max(-4.7, Math.min(4.7, x)), dir * Math.max(lob ? 4 : 1.2, Math.min(9.6, y * dir))];
}

/** Keeps a place to stand inside my own half, or on the free floor beside it when I may go out on that `side`: -1, 1, or 0 for neither. */
export function clampSpot(team: number, x: number, y: number, side = 0): [number, number] {
  const dir = facing(team);
  if (x * side > HALF_WIDTH) return [outerX(x), outerY(y)];
  return [Math.max(-4.4, Math.min(4.4, x)), -dir * Math.max(0.9, Math.min(9.4, -y * dir))];
}

/** From here on a block comes back so loose that somebody should know why. */
export const JAMMED = 0.3;
/** And from here on a ball comes so hard that the circle is a lot bigger, wherever it comes. */
const FAST = 0.5;
/** And from here on it has the spin of a side glass, which no racket gives it. */
const SPUN = 0.7;

/** How the ball feels, from the time to spare and everything else that makes it hard. */
export function feelOf(c: Contact): 'Comfortable' | 'Hurried' | 'Stretched' | 'Very fast' | 'Full of spin' | 'Hard at your feet' | 'Hard at your body' {
  if (c.jam >= JAMMED) return c.z < 0.8 || c.kind === Kind.Ground ? 'Hard at your feet' : 'Hard at your body';
  if (c.slack < 0.12 || c.barely) return 'Stretched';
  if (c.hard >= FAST) return 'Very fast';
  if (c.heavy >= SPUN) return 'Full of spin';
  return c.rush > 0.35 ? 'Hurried' : 'Comfortable';
}

export function describeContact(c: Contact): string {
  if (c.kind === Kind.Serve) return '';
  if (c.kind === Kind.Over) return `Just past the net, ${feelOf(c).toLowerCase()}`;
  const side = c.kind === Kind.Overhead || (c.kind === Kind.High && !c.walls) ? 'Above your head' : passed(c.kind) ? 'Behind you' : c.kind === Kind.Leap ? 'With a jump' : c.forehand ? 'Forehand' : 'Backhand';
  const where = c.z < 0.5 ? 'very low' : c.z < 0.85 ? 'low' : c.z > 1.5 && c.z <= OVERHEAD_FROM ? 'shoulder high' : height(c.z);
  return `${side}, ${where}, ${feelOf(c).toLowerCase()}`;
}
