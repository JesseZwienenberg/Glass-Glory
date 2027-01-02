/** What I can do with the ball in front of me, and what the screen starts with. */
import { Kind, atFoot, awaits, OVERHEAD_FROM, type Contact, type ContactKind } from '../sim/contact.ts';
import { HALF_WIDTH, SERVICE_LINE, facing, teamOf } from '../sim/court.ts';
import { Rules } from '../sim/craft.ts';
import { SHORT_LOB, heldLine, lineAfter, lineDepth, spotX } from '../sim/formation.ts';
import { outerX, outerY } from '../sim/movement.ts';
import type { Choice, Rally } from '../sim/rally.ts';
import { LIFT_DEEP, OVER_SIDE, POWER_OF, SERVE_TARGETS, SHOT_SPECS, SLAM_TO, SPINS, STRAIGHT, caught, caughtAim, clampSpin, flightTime, gateAim, hookAim, intoNet, isLob, legalShots, meant, netAim, netOpen, outOver, overSide, riskAt, sideAim, slamAim, straightBack, strokeAt, turnOf } from '../sim/shots.ts';
import type { Shot } from '../sim/types.ts';
import { PRESSED } from './height.ts';

/** One way of taking the ball, with the shots that go with it. */
export interface Way {
  kind: ContactKind;
  name: string;
  contact: Contact;
  shots: Shot[];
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
  [Kind.Tap]: 'Step in',
  [Kind.Front]: 'At your feet',
};

/** The ways to take a ball that has gone by: off the own glass, or between the legs. */
const passed = (kind: ContactKind): boolean => kind === Kind.Behind || kind === Kind.Legs;

const height = (z: number): string => `${z.toFixed(1)}\u00a0m`;

/**
 * What the list on screen has for a ball that I take like this. From past the net hardly any ball through the gate wins the point,
 * and the one into their net nearly always does, so the first is not on it, unless it is a smash. A drop shot is not on it either: it is the soft end of a
 * drive, as it is of a volley. Except right in front of my own net, where nothing else gets the ball over it.
 */
export const listed = (c: Contact, isReturn: boolean): Shot[] =>
  legalShots(c, isReturn).map((s) => s.name).filter((s) => !(isGate(c, s) && netOpen(c) && !c.slam) && (s !== 'drop' || !c.tidy || c.kind === Kind.Outside || atFoot(c)));

/** The ones that can be ready when time stops. From outside the court that is the lob: the others have to go through the gate, and that is a risk to take myself. */
export const ready = (c: Contact, isReturn: boolean): Shot[] => (c.kind === Kind.Outside ? ['lob'] : listed(c, isReturn));

/** The ways to take this ball, earliest first. */
export function waysOf(r: Rally): Way[] {
  return r.contacts
    .filter((c) => c.ok)
    .sort((a, b) => a.t - b.t)
    .map((c) => {
      // A kick is a smash with a lot of topspin, so it is on the bar of the smash: see `smash.ts`.
      const shots = listed(c, r.isReturn).filter((s) => s !== 'kick');
      return { kind: c.kind, name: c.dive > 0 ? 'Dive' : WAY_NAMES[c.kind === Kind.High && c.walls > 0 ? Kind.Glass : c.kind], contact: c, shots };
    });
}

/** When I can take a ball: out of the air, after the bounce, off my own glass, or once it is out of the court. */
export type When = 'air' | 'bounce' | 'glass' | 'outside';
/** In the order in which they come by. */
export const WHENS: readonly When[] = ['air', 'bounce', 'glass', 'outside'];
export const whenOf = (c: Contact): When =>
  c.kind === Kind.Outside ? 'outside' : c.kind === Kind.Overhead || c.kind === Kind.Volley || c.kind === Kind.Tap || (c.kind === Kind.Front && !c.bounced) ? 'air' : c.walls > 0 ? 'glass' : 'bounce';

/** Metres per second down: this fast, a ball has come from high above. */
const FALLING = -3.5;
/** A ball that can still be driven or lobbed wins more points that way, so a boast only comes to mind first when there is nothing else. Between the legs never does. */
const LAST = 0.01;
const NEVER = 0.001;
/** Whoever reaches over the net hardly ever misses, so that comes to mind before a jump. And a weak ball that hangs above it is one to step in for at once, however soon it comes: waiting for it is never better. */
const FIRST = 3;
const AT_ONCE = 20;
/** How much less a ball comes to mind that leaves no time to do anything with it. */
const HASTE = 0.4;
/** Under a lob nobody waits until it is low enough for a volley, unless that is a lot easier. */
const eased = (c: Contact): number => c.comfort * (1 - HASTE * c.reflex) * (c.kind === Kind.Legs || c.kind === Kind.Front ? NEVER : c.kind === Kind.Behind ? LAST : c.kind === Kind.Over ? FIRST : c.kind === Kind.Tap ? AT_ONCE : c.kind === Kind.Overhead && c.vz < FALLING ? 1.2 : 1);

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

/** A weak ball that I can tap out: there is little time for it, so it never looks easy, and still nothing that comes later is as good. */
export const isTap = (c: Chance): boolean => c.best.kind === Kind.Tap;
/** Without the moments that nobody would stop for: a racket that just gets to it, while the same ball is a lot easier a little later, or one where there is nothing but showing off. */
export const worthWaiting = (all: readonly Chance[]): Chance[] =>
  all.filter((c) => c.best.kind !== Kind.Front || all.length === 1).filter((c, i, all) => c.best.comfort >= HARDLY || isTap(c) || !all.slice(i + 1).some((x) => x.best.comfort > c.best.comfort + CLEARLY));
/** The one of these for somebody who only stops once. */
export const easiestOf = (all: readonly Chance[]): Chance => all.find(isTap) ?? all.reduce((a, b) => (b.best.comfort > a.best.comfort ? b : a));

/** Whether I am asked about a ball taken this way: what I am never offered cannot be the answer to a puzzle. */
export const offered = (r: Rally, kind: ContactKind): boolean =>
  worthWaiting(chancesOf(r)).some((c) => c.ways.some((w) => w.kind === kind && w.contact.t >= c.from));

/** The way to take the ball for this shot: as it was chosen if that can be, and otherwise the most comfortable one. */
export function wayFor(ways: readonly Way[], shot: Shot, now: ContactKind): Way {
  const can = ways.filter((w) => w.shots.includes(shot));
  return can.find((w) => w.kind === now) ?? can.reduce((a, b) => (b.contact.comfort > a.contact.comfort ? b : a));
}

/** Everything I can play at one moment, what comes to mind first in front. */
export const shotsAt = (ways: readonly Way[]): Shot[] => [...new Set([...ways].sort((a, b) => eased(b.contact) - eased(a.contact)).flatMap((w) => w.shots))];

/** With this shot I smash a ball down through the gate from outside the court. */
export const slams = (ways: readonly Way[], shot: Shot): boolean => ways.some((w) => w.contact.slam && w.shots.includes(shot));

/** With this shot I get the ball from right in front of my own net. */
export const fromFoot = (ways: readonly Way[], shot: Shot): boolean => ways.some((w) => w.shots.includes(shot) && atFoot(w.contact));

/** Whether I only get to it with a dive: that is all there is to choose then. */
export const diveOnly = (ways: readonly Way[]): boolean => ways.length > 0 && ways.every((w) => w.contact.dive > 0);

/** The ball has gone so far past the gate that a lob is the only way back in. */
export const onlyLob = (ways: readonly Way[], contact: ContactKind): boolean => contact === Kind.Outside && shotsAt(ways).length === 1;

/** From outside the court a straight ball has to come in through the gate, so it cannot go everywhere. */
const isGate = (c: Contact, shot: Shot): boolean => c.kind === Kind.Outside && shot === 'ground';
/** The place nearest to (x, y) where it can come down then. */
const gateTo = (c: Contact, x: number, y: number): [number, number] => (c.slam ? slamAim : gateAim)(c, x, y);

/** Into the net from outside the court. */
const isGateNet = (c: Contact, shot: Shot): boolean => c.kind === Kind.Outside && intoNet(c, shot);

/** Up and just over the net, from right in front of it. Any further than `LIFT_MOST` metres behind it is a lob. */
export const isLift = (c: Contact, shot: Shot): boolean => shot === 'drop' && atFoot(c);
export const LIFT_MOST = 3;

/** Metres from the middle, at most, for the target that stands ready for a ball that comes hard or soon, and how deep it is. Right at the side line it won 5 points in 100 less. */
const LEANS = { most: 1, deep: 6.5 };
/** Across the court for that target. Only when a ball came in so much from the side that the middle would be another way altogether, it goes further to that side. */
function leaning(c: Contact, dir: number): number {
  const back = straightBack(c, LEANS.deep);
  const side = Math.sign(back);
  let x = Math.min(LEANS.most, Math.abs(back));
  while (x < Math.abs(back) && turnOf(c, x * side, LEANS.deep * dir) > ANOTHER_WAY) x = Math.min(Math.abs(back), x + 0.25);
  return x * side;
}
/** The sides of the court on which opponents are on the way to the net for my smash, see `DASH`: that is also where they run out of the court. */
export function runnersOf(r: Rally): number[] {
  const first = teamOf(r.hitter) === 0 ? 2 : 0;
  return [r.later[first], r.later[first + 1]].flatMap((b) => (b && awaits(true, b) ? [Math.sign(b.tx)] : []));
}
/** Whether one of them is, on this side, and nobody on the other. */
function runsTo(r: Rally, side: number): boolean {
  const runs = runnersOf(r);
  return runs.length === 1 && runs[0] === side;
}

/** Within so many metres of the net a flat smash is the one that flies back over everybody, see `RICOCHET`, for whoever has the time for it. */
const CLOSE = { far: 3, time: 0.3 };
const FLAT_TO = SHOT_SPECS.smash.targets[1]!;
export const fliesFlat = (r: Rally, contact: ContactKind): boolean => r.ctx.physics.drives && Math.abs(r.contacts[contact]!.y) < CLOSE.far && r.contacts[contact]!.unready < CLOSE.time;
/** Deep through the middle, or a little to where it came from when it comes hard: never silly, seldom the best. */
export function plainTarget(r: Rally, contact: ContactKind, shot: Shot): [number, number] {
  const dir = facing(teamOf(r.hitter));
  if (shot === 'serve') {
    const side = -Math.sign(r.contacts[contact]!.x);
    const [across, depth] = SERVE_TARGETS[1]!;
    return [across * side, depth * dir];
  }
  // A smash goes down right behind the net: further on it comes to whoever waits there, and it won 32 points in 100 instead of 63.
  if (isGate(r.contacts[contact]!, shot) && r.contacts[contact]!.slam) return gateTo(r.contacts[contact]!, (HALF_WIDTH - SLAM_TO[0][0]) * Math.sign(r.contacts[contact]!.x), SLAM_TO[0][1] * dir);
  // Short and down the side that I am on: to the middle it comes to them at the net, at ease.
  if (isGate(r.contacts[contact]!, shot)) return gateTo(r.contacts[contact]!, 3.4 * Math.sign(r.contacts[contact]!.x), 4 * dir);
  // From there a lob goes along the fence, over whoever waits at the net. Across the court it comes off the glass there, at ease.
  if (contact === Kind.Outside && shot === 'lob') return [3 * Math.sign(r.contacts[contact]!.x), 8 * dir];
  if (isGateNet(r.contacts[contact]!, shot)) return netAim(r.contacts[contact]!, 3 * Math.sign(r.contacts[contact]!.x));
  if (caught(r.contacts[contact]!)) return caughtAim(r.contacts[contact]!, shot);
  if (isLift(r.contacts[contact]!, shot)) return [0, LIFT_DEEP * dir];
  if (shot === 'sidewall') return sideAim(r.contacts[contact]!, -2.8 * Math.sign(r.contacts[contact]!.x), 6);
  // A kick smash goes to where it leaves over the side, on the far side of the court, unless an opponent is running out there already.
  if (shot === 'kick') {
    const { x } = r.contacts[contact]!;
    const far = x > 0 ? -1 : 1;
    if (r.ctx.rules < Rules.Home) return [overSide(x, far), OVER_SIDE * dir];
    const [tx, deep] = outOver(x, runsTo(r, far) ? (-far as 1 | -1) : far);
    return [tx, deep * dir];
  }
  // A flat smash from really close to the net goes down the side that I am on: through the middle it comes to whoever runs in for it.
  if (shot === 'smash' && fliesFlat(r, contact)) return [FLAT_TO[0] * (Math.sign(r.contacts[contact]!.x) || 1), FLAT_TO[1] * dir];
  // A ball that comes too hard or too soon to do much with goes back towards where it came from, but the circle is too big for the side of the court.
  const c = r.contacts[contact]!;
  if (c.stiff > STRAIGHT.from && STRAIGHT.shots.includes(shot)) return [leaning(c, dir), LEANS.deep * dir];
  const t = SHOT_SPECS[shot].targets;
  // Shots without a middle target go across the court, over the low part of the net.
  const middle = t.find(([x]) => x === 0) ?? [...t].sort((a, b) => a[0] * dir * r.contacts[contact]!.x - b[0] * dir * r.contacts[contact]!.x)[0]!;
  return [middle[0] * dir, middle[1] * dir];
}

export function flightTimeOf(r: Rally, ch: Choice): number {
  const seat = r.ctx.seats[r.hitter]!;
  return flightTime(r.contacts[ch.contact]!, strokeAt(seat.skills, ch, r.contacts[ch.contact]!), ch.tx, ch.ty);
}

/** Where one of the hitting pair goes after this shot: where most players would, or where they have been called to. */
function spotAfter(r: Rally, ch: Choice, seat: number): [number, number] {
  const team = teamOf(seat);
  const first = team === 0 ? 2 : 0;
  const up = (Math.abs(r.bodies[first]!.y) + Math.abs(r.bodies[first + 1]!.y)) / 2 < 5;
  const { line: called, crossed } = r.called[team];
  const usual = lineAfter(r.ctx, team, meant(ch, r.contacts[ch.contact]!), Math.abs(r.contacts[ch.contact]!.y), Math.abs(ch.ty), flightTimeOf(r, ch), up);
  const line = heldLine(called, usual, r.ctx.rules >= Rules.Wish && r.ctx.rules < Rules.Home && isLob(SHOT_SPECS[ch.shot]) && Math.abs(ch.ty) < SHORT_LOB);
  return [spotX(r.ctx, seat, line, ch.tx, crossed), -facing(team) * lineDepth(r.ctx, seat, line, ch.tx, crossed)];
}
export const usualSpot = (r: Rally, ch: Choice): [number, number] => spotAfter(r, ch, r.hitter);

/** Where a sensible pair goes after the ball that is now on its way to the other side, for one of the two. */
export const usualLine = (r: Rally, seat: number): [number, number] => clampSpot(teamOf(seat), ...r.spotOf(seat));

/** The usual spot of my partner after my shot. They decide for themselves, so this is a guess. */
export const mateSpot = (r: Rally, ch: Choice): [number, number] => spotAfter(r, ch, r.hitter ^ 1);

export function withSpot(r: Rally, ch: Choice): Choice {
  const [px, py] = usualSpot(r, ch);
  return { ...ch, px, py };
}

/** How hard I hit: -1 is soft, 0 is my usual swing, 1 is everything I have. */
export const powerOf = (c: Choice): number => c.power ?? POWER_OF[c.risk];
export const withPower = (c: Choice, power: number): Choice => ({ ...c, risk: riskAt(power), power });

/**
 * The power that a shot stands ready with. Good players hit a chiquita a bit firmer than halfway: whoever waits for an easy ball and then plays it like that wins 5 points in 100
 * more at level 0 than with half a swing, and 2 more at level 3. At level 6 it only costs them accuracy.
 */
export function usualPower(r: Rally, shot: Shot): number {
  if (shot !== 'chiquita' || r.ctx.rules < Rules.Patient) return 0;
  return FIRM.power * Math.max(0, Math.min(1, (FIRM.none - r.ctx.seats[r.hitter]!.player.rating) / (FIRM.none - FIRM.full)));
}
/** That power, for whoever has a rating of `full` or better, and from which rating on there is nothing of it. */
export const FIRM = { power: 0.25, full: 3, none: 6 };

/** Whether this is a ball to wait with that shot for an easier one: it comes low and fast, so a lob easily falls short and a chiquita comes up. A soft drive does too, but nothing wins more off such a ball from level 3 on. */
export const wantsEasier = (c: Contact, ch: Choice): boolean =>
  c.lunge === 0 && c.kind !== Kind.Outside && c.pressed > PRESSED && (ch.shot === 'lob' || ch.shot === 'chiquita');

/**
 * Where a power is on the bar, from -1 to 1. A volley is a punch: its pace hardly changes between a drop and a firm one, and most of it is in the last
 * bit of the swing. So the bar gives that more room, and every part of it adds about as many km/h as any other. The bars of the other shots do that by themselves.
 */
const PUNCH_BAR: readonly (readonly [power: number, bar: number])[] = [[-1, -1], [-0.5, -0.7], [0, -0.3], [0.5, 0.25], [1, 1]];
const along = (v: number, from: 0 | 1): number => {
  const i = Math.max(1, PUNCH_BAR.findIndex((p) => v <= p[from] + 1e-9));
  const [a, b] = [PUNCH_BAR[i - 1]!, PUNCH_BAR[i]!];
  return a[1 - from]! + ((b[1 - from]! - a[1 - from]!) * (v - a[from])) / (b[from] - a[from]);
};
export const powerBar = (shot: Shot, power: number): number => (shot === 'volley' ? along(Math.min(1, power), 0) : power);
/** The power at a place on the bar. */
export const powerAt = (shot: Shot, bar: number): number => (shot === 'volley' ? along(Math.min(1, bar), 1) : bar);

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
  return withSpot(r, { contact, shot, risk: 'normal', power: usualPower(r, shot), spin: usualSpin(shot, best!), tx, ty, px: NaN, py: NaN });
}

/** Keeps a target inside what a shot can sensibly aim for. `contact` is how the ball is taken. */
export function clampTarget(r: Rally, shot: Shot, x: number, y: number, contact?: ContactKind): [number, number] {
  const dir = facing(teamOf(r.hitter));
  if (contact !== undefined && isGate(r.contacts[contact]!, shot)) return gateTo(r.contacts[contact]!, x, y);
  if (contact !== undefined && isGateNet(r.contacts[contact]!, shot)) return netAim(r.contacts[contact]!, x);
  if (contact === Kind.Over) return hookAim(r.contacts[contact]!, x);
  // From right behind the net it goes down at once.
  if (contact === Kind.Leap || contact === Kind.Tap) return [Math.max(-4.7, Math.min(4.7, x)), dir * Math.max(0.3, Math.min(5, y * dir))];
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

/** From how far away from straight back, as in `turnOf`, it is another way. */
export const ANOTHER_WAY = 0.3;
/** From this much of a reflex on, somebody has to know that all they can do is block it. */
const REFLEXES = 0.5;
export const noTime = (c: Contact): boolean => c.reflex >= REFLEXES;
/** From here on a block comes back so loose that somebody should know why. */
export const JAMMED = 0.3;
/** And from here on a ball comes so hard that the circle is a lot bigger, wherever it comes. */
const FAST = 0.5;
/** And from here on it has the spin of a side glass, which no racket gives it. */
const SPUN = 0.7;

/** How the ball feels, from the time to spare and everything else that makes it hard. */
export function feelOf(c: Contact): 'Comfortable' | 'In a dive' | 'At full stretch' | 'No time to swing' | 'Hurried' | 'Stretched' | 'Very fast' | 'Full of spin' | 'Hard at your feet' | 'Hard at your body' {
  if (c.dive > 0) return 'In a dive';
  if (c.lunge > 0) return 'At full stretch';
  if (noTime(c)) return 'No time to swing';
  if (c.jam >= JAMMED) return c.z < 0.8 || c.kind === Kind.Ground ? 'Hard at your feet' : 'Hard at your body';
  if (c.slack < 0.12 || c.barely) return 'Stretched';
  if (c.hard >= FAST) return 'Very fast';
  if (c.heavy >= SPUN) return 'Full of spin';
  return c.rush > 0.35 || c.scant > 0.4 ? 'Hurried' : 'Comfortable';
}

/** Metres up to which somebody of about 1.8 m taps a ball out without a jump (`TIPTOE` in `src/view/pose.ts`), so then nothing says that they jump. */
export const FROM_THE_FLOOR = 2.45;
export function describeContact(c: Contact): string {
  if (c.kind === Kind.Serve) return '';
  if (c.kind === Kind.Over) return `Just past the net, ${feelOf(c).toLowerCase()}`;
  const side = c.kind === Kind.Front ? 'Over the ball' : c.kind === Kind.Overhead || (c.kind === Kind.High && !c.walls) ? 'Above your head' : passed(c.kind) ? 'Behind you' : c.kind === Kind.Leap ? (c.z > FROM_THE_FLOOR ? 'With a jump' : 'Above the net') : c.kind === Kind.Tap ? 'Above the net' : c.forehand ? 'Forehand' : 'Backhand';
  const where = c.kind === Kind.Volley && c.z > OVERHEAD_FROM ? 'above your head' : c.z < 0.5 ? 'very low' : c.z < 0.85 ? 'low' : c.z > 1.5 && c.z <= OVERHEAD_FROM ? 'shoulder high' : height(c.z);
  return `${side}, ${where}, ${feelOf(c).toLowerCase()}`;
}
