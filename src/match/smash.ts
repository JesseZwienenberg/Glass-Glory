/**
 * For me a smash is one stroke with one bar of topspin: flat on the left, and with a lot of it a kick that jumps over the side. The engine has
 * two kinds with a dial of their own, and those meet in the middle of the bar (`Rules.Rolled`), so nothing jumps while I slide along it.
 */
import { Kind, type ContactKind } from '../sim/contact.ts';
import { climberOf } from '../sim/physics.ts';
import type { Choice, Rally } from '../sim/rally.ts';
import { SPINS, mostRoll, strokeOf } from '../sim/shots.ts';
import type { Shot } from '../sim/types.ts';
import { clampTarget, plainTarget, spinOf, withSpin } from './options.ts';

/** Places on the bar, from 0 to 1: a flat smash as it is usually hit, where it becomes a kick, and a kick as it is usually hit. */
export const FLAT = 0.1;
const TURNS = 0.6;
export const KICK = 0.9;

/** The shot that a button on the list stands for: a kick has none of its own. */
export const buttonOf = (shot: Shot): Shot => (shot === 'kick' ? 'smash' : shot);
export const isSmash = (shot: Shot): boolean => buttonOf(shot) === 'smash';

const usual = SPINS.smash.usual;
/** Where the topspin of this smash stands on the bar. */
export function barOf(c: Choice): number {
  const spin = spinOf(c);
  if (c.shot === 'kick') return TURNS + (1 - TURNS) * spin;
  return spin <= usual ? (spin / usual) * FLAT : FLAT + ((spin - usual) / (1 - usual)) * (TURNS - FLAT);
}

/** Where the dial of spin stands on the screen, for any shot. */
export const dialOf = (c: Choice): number => (isSmash(c.shot) ? barOf(c) : spinOf(c));

/** The same smash with this place on the bar. */
export function withBar(c: Choice, bar: number): Choice {
  const at = Math.max(0, Math.min(1, bar));
  if (at > TURNS) return withSpin({ ...c, shot: 'kick' }, cents((at - TURNS) / (1 - TURNS)));
  return withSpin({ ...c, shot: 'smash' }, cents(at <= FLAT ? (at / FLAT) * usual : usual + ((at - FLAT) / (TURNS - FLAT)) * (1 - usual)));
}
const cents = (v: number): number => Math.round(v * 100) / 100;

/** How far the bar goes for this ball: without the time to get ready there is no kick, and nothing that comes close to one. */
export function mostBar(r: Rally, contact: ContactKind): number {
  const most = mostRoll(r.contacts[contact]!);
  return most < 1 ? FLAT + ((most - usual) / (1 - usual)) * (TURNS - FLAT) : 1;
}

/**
 * Where a smash goes when I don't aim it, for a place on the bar. It moves from where a flat one goes to where a kick leaves over the side, as far
 * as the ball climbs their glass with the topspin that I really get on it. So a strong player gets there soon after the middle of the bar, and for
 * a weak one, whose kick never leaves, it hardly moves.
 */
export function smashTarget(r: Rally, contact: ContactKind, bar: number): [number, number] {
  const [x, y] = plainTarget(r, contact, 'smash');
  const [kx, ky] = plainTarget(r, contact, 'kick');
  const { top, spin } = strokeOf(r.ctx.seats[r.hitter]!.skills, withBar({ ...ANY, contact }, bar));
  const k = climberOf(top * spin);
  const much = k * k * (3 - 2 * k);
  return [x + (kx - x) * much, y + (ky - y) * much];
}

const ANY: Choice = { contact: Kind.Overhead, shot: 'smash', risk: 'normal', power: 0, spin: usual, tx: 0, ty: 0, px: NaN, py: NaN };

/** Turns the bar of a smash, no further than this ball allows. Unless I have `aimed` it myself, the target moves along. */
export function turnBar(r: Rally, c: Choice, bar: number, aimed: boolean): Choice {
  const next = withBar(c, Math.min(bar, mostBar(r, c.contact)));
  if (aimed) return next;
  const [x0, y0] = smashTarget(r, c.contact, barOf(c));
  const [x1, y1] = smashTarget(r, c.contact, barOf(next));
  const [tx, ty] = clampTarget(r, next.shot, c.tx + x1 - x0, c.ty + y1 - y0, c.contact);
  return { ...next, tx, ty };
}

/** What the smash is with this much topspin, in a few words. */
export const smashNote = (bar: number): string =>
  bar < 0.12 ? 'Flat, to finish the point' : bar <= TURNS ? 'Between flat and a kick' : 'A kick: it jumps for the side fence';

/** What this place on the bar does, in one line. `most` is how far it goes for this ball. */
export function smashSays(bar: number, most: number): string {
  if (most < 1 && bar >= most - 0.01) return 'No time for a kick: you have to be under a ball that drops.';
  if (bar < 0.08) return 'Flat: straight through, and it hardly jumps.';
  if (bar < 0.12) return 'Your usual flat smash.';
  if (bar < 0.4) return 'More topspin: safer over the net.';
  if (bar <= TURNS) return 'More topspin: it starts to climb off the glass.';
  if (bar < KICK - 0.02) return 'A light kick: it jumps for the side, and it is easier to aim.';
  if (bar < KICK + 0.02) return 'Your usual kick: it jumps for the side.';
  return 'All your topspin: it jumps the highest, if you keep it in.';
}
