/** What I can do with the ball in front of me, and what the screen starts with. */
import { Kind, OVERHEAD_FROM, type Contact, type ContactKind } from '../sim/contact.ts';
import { SERVICE_LINE, facing, teamOf } from '../sim/court.ts';
import { lineAfter, lineDepth, spotX } from '../sim/formation.ts';
import type { Choice, Rally } from '../sim/rally.ts';
import { RISK_SPECS, SERVE_TARGETS, SHOT_SPECS, flightTime, legalShots, paceOf } from '../sim/shots.ts';
import type { Risk, Shot } from '../sim/types.ts';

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
};

const height = (z: number): string => `${z.toFixed(1)}\u00a0m`;

function blockedFor(c: Contact, isReturn: boolean, legal: readonly Shot[]): Blocked[] {
  const out: Blocked[] = [];
  const no = (shot: Shot, reason: string): void => {
    if (!legal.includes(shot)) out.push({ shot, reason });
  };
  const depth = Math.abs(c.y);
  if (c.kind === Kind.Overhead || c.kind === Kind.High) no('drop', 'Too high to drop');
  else if (c.kind === Kind.Volley) no('smash', `Too low, ${height(c.z)}`);
  else {
    if (isReturn) return out;
    if (c.z < OVERHEAD_FROM) no('smash', `Too low, ${height(c.z)}`);
    if (c.kind === Kind.Glass && !legal.includes('boast')) no('bajada', c.z <= 1.25 ? 'Too low for it' : 'Too deep for it');
    else if (depth >= 6) no('drop', 'Too far back');
  }
  return out.slice(0, 2);
}

/** The ways to take this ball, earliest first. */
export function waysOf(r: Rally): Way[] {
  return r.contacts
    .filter((c) => c.ok)
    .sort((a, b) => a.t - b.t)
    .map((c) => {
      const shots = legalShots(c, r.isReturn).map((s) => s.name);
      return { kind: c.kind, name: WAY_NAMES[c.kind], contact: c, shots, blocked: c.kind === Kind.Serve ? [] : blockedFor(c, r.isReturn, shots) };
    });
}

/** Deep through the middle: never silly, seldom the best. */
export function plainTarget(r: Rally, contact: ContactKind, shot: Shot): [number, number] {
  const dir = facing(teamOf(r.hitter));
  if (shot === 'serve') {
    const side = -Math.sign(r.contacts[contact]!.x);
    const [across, depth] = SERVE_TARGETS[1]!;
    return [across * side, depth * dir];
  }
  const t = SHOT_SPECS[shot].targets;
  // Shots without a middle target go across the court, over the low part of the net.
  const middle = t.find(([x]) => x === 0) ?? [...t].sort((a, b) => a[0] * dir * r.contacts[contact]!.x - b[0] * dir * r.contacts[contact]!.x)[0]!;
  return [middle[0] * dir, middle[1] * dir];
}

export function flightTimeOf(r: Rally, ch: Choice): number {
  const seat = r.ctx.seats[r.hitter]!;
  const c = r.contacts[ch.contact]!;
  const spec = SHOT_SPECS[ch.shot];
  const risk = RISK_SPECS[ch.risk];
  return flightTime(c, spec, risk, paceOf(seat.skills, c, spec, risk), ch.tx, ch.ty);
}

/** Where most players would go after this shot. */
export function usualSpot(r: Rally, ch: Choice): [number, number] {
  const h = r.hitter;
  const team = teamOf(h);
  const first = team === 0 ? 2 : 0;
  const up = (Math.abs(r.bodies[first]!.y) + Math.abs(r.bodies[first + 1]!.y)) / 2 < 5;
  const line = lineAfter(r.ctx, team, ch.shot, Math.abs(r.contacts[ch.contact]!.y), Math.abs(ch.ty), flightTimeOf(r, ch), up);
  return [spotX(r.ctx, h, line, ch.tx), -facing(team) * lineDepth(r.ctx, h, line)];
}

/** The usual spot of my partner after my shot. They decide for themselves, so this is a guess. */
export function mateSpot(r: Rally, ch: Choice): [number, number] {
  const h = r.hitter;
  const team = teamOf(h);
  const first = team === 0 ? 2 : 0;
  const up = (Math.abs(r.bodies[first]!.y) + Math.abs(r.bodies[first + 1]!.y)) / 2 < 5;
  const line = lineAfter(r.ctx, team, ch.shot, Math.abs(r.contacts[ch.contact]!.y), Math.abs(ch.ty), flightTimeOf(r, ch), up);
  const mate = h ^ 1;
  return [spotX(r.ctx, mate, line, ch.tx), -facing(team) * lineDepth(r.ctx, mate, line)];
}

export function withSpot(r: Rally, ch: Choice): Choice {
  const [px, py] = usualSpot(r, ch);
  return { ...ch, px, py };
}

/** How hard I hit: -1 is soft, 0 is my usual swing, 1 is everything I have. */
const POWER_OF: Record<Risk, number> = { safe: -0.5, normal: 0, bold: 0.5 };
export const powerOf = (c: Choice): number => POWER_OF[c.risk];
export const withPower = (c: Choice, power: number): Choice => ({ ...c, risk: power < -0.25 ? 'safe' : power > 0.25 ? 'bold' : 'normal' });

/** What the screen starts with: the comfortable ball, the plain shot, through the middle. */
export function plainChoice(r: Rally): Choice {
  let best: Contact | null = null;
  for (const c of r.contacts) if (c.ok && (!best || c.comfort > best.comfort)) best = c;
  const contact = best!.kind;
  const shot = legalShots(best!, r.isReturn)[0]!.name;
  const [tx, ty] = plainTarget(r, contact, shot);
  return withSpot(r, { contact, shot, risk: 'normal', tx, ty, px: NaN, py: NaN });
}

/** Keeps a target inside what a shot can sensibly aim for. */
export function clampTarget(r: Rally, shot: Shot, x: number, y: number): [number, number] {
  const dir = facing(teamOf(r.hitter));
  if (shot === 'serve') {
    const side = -Math.sign(r.contacts[Kind.Serve]!.x);
    const across = Math.max(0.15, Math.min(4.7, x * side));
    return [across * side, dir * Math.max(3, Math.min(SERVICE_LINE - 0.1, y * dir))];
  }
  const lob = SHOT_SPECS[shot].apex > 0;
  return [Math.max(-4.7, Math.min(4.7, x)), dir * Math.max(lob ? 4 : 1.2, Math.min(9.6, y * dir))];
}

/** Keeps a place to stand inside my own half. */
export function clampSpot(team: number, x: number, y: number): [number, number] {
  const dir = facing(team);
  return [Math.max(-4.4, Math.min(4.4, x)), -dir * Math.max(0.9, Math.min(9.4, -y * dir))];
}

/** How the ball feels, from the time to spare and everything else that makes it hard. */
export function feelOf(c: Contact): 'Comfortable' | 'Hurried' | 'Stretched' {
  if (c.slack < 0.12) return 'Stretched';
  return c.rush > 0.35 ? 'Hurried' : 'Comfortable';
}

export function describeContact(c: Contact): string {
  if (c.kind === Kind.Serve) return '';
  const side = c.kind === Kind.Overhead || c.kind === Kind.High ? 'Above your head' : c.forehand ? 'Forehand' : 'Backhand';
  const where = c.z < 0.5 ? 'very low' : c.z < 0.85 ? 'low' : c.z > 1.5 && c.z <= OVERHEAD_FROM ? 'shoulder high' : height(c.z);
  return `${side}, ${where}, ${feelOf(c).toLowerCase()}`;
}
