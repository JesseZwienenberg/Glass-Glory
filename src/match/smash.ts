/**
 * For me a smash is one stroke with one bar of topspin: flat on the left, and with a lot of it a kick that jumps over the side. The engine has
 * two kinds with a dial of their own, and those meet in the middle of the bar (`Rules.Rolled`), so nothing jumps while I slide along it.
 */
import { Kind, type ContactKind } from '../sim/contact.ts';
import { climberOf } from '../sim/physics.ts';
import { facing, teamOf } from '../sim/court.ts';
import { perfectFlight } from '../sim/preview.ts';
import type { Choice, Rally } from '../sim/rally.ts';
import { HOMEWARD, SPINS, homeward, mostRoll, strokeAt } from '../sim/shots.ts';
import type { Shot } from '../sim/types.ts';
import { clampTarget, fliesFlat, plainTarget, runnersOf, spinOf, withSpin } from './options.ts';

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

/** How much a smash with this place on the bar climbs their glass, from 0 to 1: that takes topspin, and not everybody gets a lot of it on the ball. */
export function climbOf(r: Rally, contact: ContactKind, bar: number): number {
  const { top, spin } = strokeAt(r.ctx.seats[r.hitter]!.skills, withBar({ ...ANY, contact }, bar), r.contacts[contact]!);
  return climberOf(top * spin);
}

/** My usual kick straight on and deep: that is how one comes home. */
const homeShot = (r: Rally, contact: ContactKind, power: number): Choice => ({ ...withBar({ ...ANY, contact }, KICK), power, tx: homeward(r.contacts[contact]!.x), ty: HOMEWARD * facing(teamOf(r.hitter)) });

/** Whether that one flies all the way back to our half with this much power: it takes a strong player, close to the net and with time for it. */
export const comesHome = (r: Rally, contact: ContactKind, power = 1): boolean => r.ctx.physics.homes && mostBar(r, contact) === 1 && perfectFlight(r, homeShot(r, contact, power)).backT < Infinity;

/** My usual kick to where it leaves over the side, away from somebody who runs in there. */
function sideShot(r: Rally, contact: ContactKind, power: number): Choice {
  const [tx, ty] = smashTarget(r, contact, KICK);
  return { ...withBar({ ...ANY, contact }, KICK), power, tx, ty };
}
/** And whether that one jumps out over the side. */
export const goesOut = (r: Rally, contact: ContactKind, power = 1): boolean => r.ctx.physics.homes && mostBar(r, contact) === 1 && perfectFlight(r, sideShot(r, contact, power)).leftT < Infinity;

/** How high a smash that flies home is when it is over the net again, in metres. 0 when it doesn't get there. */
function heightOver(r: Rally, c: Choice): number {
  const { backT, t, z, n } = perfectFlight(r, c);
  return backT < Infinity ? z[t.subarray(0, n).findIndex((at) => at >= backT)] ?? 0 : 0;
}
/** And my hardest kick. */
export const overNetOf = (r: Rally, contact: ContactKind): number => (!r.ctx.physics.homes || mostBar(r, contact) < 1 ? 0 : heightOver(r, homeShot(r, contact, 1)));

/** How a smash stands ready that can win the point at once: `over` is how high over the net one that flies home goes over whoever runs in, in metres, `out` how hard one over the side goes and `far` from where they stand waiting for that one as well. */
export const FINISH = { sure: 0.5, over: 3.3, out: 0.75, far: 7 };
/** My usual flat one. */
function flatShot(r: Rally, contact: ContactKind, power: number): Choice {
  const [tx, ty] = smashTarget(r, contact, FLAT);
  return { ...withBar({ ...ANY, contact }, FLAT), power, tx, ty };
}
/**
 * The smash that stands ready when I have the time for a hard one, and nothing when it wins no more than a flat one. Only when one at half power would get there as well, because then this one nearly always does.
 * Really close to the net that is a flat one, as fast as I can. Further back: when nobody runs in, or when it flies over whoever does, it flies home. When it comes low enough for the one who runs in, it goes out over the other side. When both do, it is hard and flat.
 */
export function punishes(r: Rally, contact: ContactKind): Choice | null {
  const runs = runnersOf(r).length;
  const far = Math.abs(r.contacts[contact]!.y);
  if (far > FINISH.far) return null;
  if (fliesFlat(r, contact) && flies(r, flatShot(r, contact, FINISH.sure))) {
    const flat = flatShot(r, contact, 1);
    if (perfectFlight(r, flat).leftT < Infinity || heightOver(r, flat) >= FINISH.over) return flat;
  }
  const home = comesHome(r, contact, FINISH.sure);
  if (runs === 0 ? home : overNetOf(r, contact) >= FINISH.over) return homeShot(r, contact, 1);
  if (runs < 2) return home || goesOut(r, contact, FINISH.sure) ? sideShot(r, contact, FINISH.out) : null;
  return home ? flatShot(r, contact, 1) : null;
}

/** What `smashSays` wants to know about where a smash ends up: it `does` come home, it does but so `low` that whoever runs in can reach it, it goes `out` over the side, or it `could` come home when it is hit hard. */
type Ends = 'does' | 'low' | 'out' | 'could' | null;
/** Whether it comes home or leaves over the side. */
function flies(r: Rally, c: Choice): boolean {
  const { backT, leftT } = perfectFlight(r, c);
  return backT < Infinity || leftT < Infinity;
}
export function homeOf(r: Rally, c: Choice): Ends {
  const { backT, leftT } = perfectFlight(r, c);
  if (backT < Infinity) return runnersOf(r).length && heightOver(r, c) < FINISH.over ? 'low' : 'does';
  return (c.shot === 'kick' || r.ctx.physics.drives) && leftT < Infinity ? 'out' : comesHome(r, c.contact) ? 'could' : null;
}

/**
 * From how much it climbs the target goes to the side, and where it is there. Before that the ball stays in the court, and after it one in three
 * or more jumps over the side. Halfway between the two targets it comes to somebody at ease, so that is a short stretch.
 */
const SIDE = { from: 0.4, to: 0.7 };

/**
 * Where a smash goes when I don't aim it, for a place on the bar. It moves from where a flat one goes to where a kick leaves over the side, once
 * the ball climbs their glass well enough. So a strong player gets there around the middle of the bar, and for
 * a weak one, whose kick never leaves, it doesn't move.
 */
export function smashTarget(r: Rally, contact: ContactKind, bar: number): [number, number] {
  const [x, y] = plainTarget(r, contact, 'smash');
  const [kx, ky] = plainTarget(r, contact, 'kick');
  const k = Math.max(0, Math.min(1, (climbOf(r, contact, bar) - SIDE.from) / (SIDE.to - SIDE.from)));
  const much = k * k * (3 - 2 * k);
  return [x + (kx - x) * much, y + (ky - y) * much];
}

const ANY: Choice = { contact: Kind.Overhead, shot: 'smash', risk: 'normal', power: 0, spin: usual, tx: 0, ty: 0, px: NaN, py: NaN };

/** Turns the bar of a smash, no further than this ball allows. Unless I have `aimed` it myself, the target moves along. */
export function turnBar(r: Rally, c: Choice, bar: number, aimed: boolean): Choice {
  const next = withBar(c, Math.min(bar, mostBar(r, c.contact)));
  const home = homeShot(r, c.contact, 1);
  if (aimed || (c.tx === home.tx && c.ty === home.ty)) return next;
  const [x0, y0] = smashTarget(r, c.contact, barOf(c));
  const [x1, y1] = smashTarget(r, c.contact, barOf(next));
  const [tx, ty] = clampTarget(r, next.shot, c.tx + x1 - x0, c.ty + y1 - y0, c.contact);
  return { ...next, tx, ty };
}

/** Whether the ball has the spin of a boast off their back glass on it, which comes on top of mine when I kick it: see `LENT` in `shots.ts`. */
export const spunBy = (r: Rally, contact: ContactKind): boolean => r.contacts[contact]!.lent > 0;

/** What the smash is with this much topspin, in a few words. `climb` is what the ball does with it, see `climbOf`, and `home` and `boast` as for `smashSays`. */
export const smashNote = (bar: number, climb: number, home: Ends = null, boast = false): string =>
  home === 'does' ? 'Hard enough to come back to your side' : home === 'low' ? 'It comes back to your side, but low' : bar < 0.12 ? 'Flat, to finish the point' : bar <= TURNS ? 'Between flat and a kick' : boast ? 'A kick, with the spin of their boast on top' : climb < SIDE.from ? 'A kick: better players jump it over the side' : 'A kick: it jumps for the side fence';

/** What this place on the bar does, in one line. `most` is how far it goes for this ball, `home` where this one ends up, see `homeOf`, and `boast` whether it has the spin of one, see `spunBy`. */
export function smashSays(bar: number, most: number, climb: number, home: Ends = null, boast = false): string {
  if (most < 1 && bar >= most - 0.01) return 'No time for a kick: you have to be under a ball that drops.';
  if (home === 'low') return 'Hit well, it flies home, but low: whoever runs in can reach it.';
  if (boast) return boastSays(bar, home);
  if (home === 'does') return 'Hit well, it flies home: off their glass and back over the net.';
  if (home === 'out') return 'Hit well, it jumps out: off their glass and over the side fence.';
  if (bar < 0.08) return 'Flat: straight through, and it hardly jumps.';
  if (bar < 0.12) return 'Your usual flat smash.';
  if (bar <= TURNS) return climb <= 0 ? 'More topspin: safer over the net.' : climb < SIDE.from ? 'It climbs off the glass, but seldom over the side yet.' : 'Nearly a kick: it can jump over the side already.';
  const [light, full] = [bar < KICK - 0.02, bar > KICK + 0.02];
  if (climb < SIDE.from) return `${light ? 'A light kick' : full ? 'All your topspin' : 'Your usual kick'}: too little spin yet to jump over the side.`;
  if (light) return 'A light kick: it jumps for the side, and it is easier to aim.';
  if (full) return 'All your topspin: it jumps the highest, if you keep it in.';
  return home === 'could' ? 'Your usual kick: out over the side, or home hard through the middle.' : 'Your usual kick: it jumps for the side.';
}
/** The same for a ball that comes off their own back glass: that spin is there for whoever goes along with it. */
function boastSays(bar: number, home: Ends): string {
  if (home === 'does') return 'Hit well, the spin of their boast brings it home over the net.';
  if (home === 'out') return 'Hit well, the spin of their boast takes it out over the side.';
  if (bar < 0.12) return 'Flat: the spin of their boast is no use to you. A kick takes it along.';
  return bar <= TURNS ? 'More topspin takes more of the spin of their boast along.' : 'The spin of their boast comes on top of yours: it jumps higher.';
}
