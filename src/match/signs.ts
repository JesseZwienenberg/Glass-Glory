/** Which of my signatures matter for the ball in front of me, and how. */
import { signOf } from '../data/signatures.ts';
import { withKit } from '../data/kit.ts';
import { BEHIND, Contact, DIVES, Kind, spare } from '../sim/contact.ts';
import { seatOf, type Seat } from '../sim/context.ts';
import { timeToReach } from '../sim/movement.ts';
import { surpriseOf } from '../sim/preview.ts';
import { strainOf, type Choice, type Rally } from '../sim/rally.ts';
import { SHOT_SPECS, dropsFrom, gauge, legalShots, paceOf, spreadFactor, strokeOf } from '../sim/shots.ts';
import { powerOf, spinOf } from './options.ts';

export interface AtWork {
  id: string;
  name: string;
  gains: string[];
  costs: string[];
}

/** Smaller differences than this are there, but nobody would choose another ball for them. */
const WORTH_SAYING = 0.02;

/** What more spin does to the bounce, for each kind of shot. */
const bounce = (ch: Choice): string =>
  ch.shot === 'kick' ? 'jumps higher' : ch.shot === 'rulo' ? 'grips the fence' : ch.shot === 'drop' || ((ch.shot === 'volley' || (ch.shot === 'ground' && spinOf(ch) < 0)) && powerOf(ch) <= -0.5) ? 'dies sooner' : SHOT_SPECS[ch.shot].top > 0 ? 'dips more' : 'stays low';

/** More than this about one signature is not read in the middle of a rally. The first ones explain the rest. */
const MOST_SAID = 2;
/** A ball this much between the two of us could be anybody's. */
const BETWEEN = 0.3;

interface Effect {
  spread: number;
  pace: number;
  spin: number;
  read: number;
  recovery: number;
  loft: number;
  /** How much of the time I would like to have there is. */
  time: number;
  dip: number;
  possible: boolean;
}

/** Everything about this stroke that a signature can touch, with the ball and the legs of `me` as they are now. */
function effectOf(r: Rally, s: Seat, ch: Choice, me: Seat): Effect {
  const c = new Contact();
  c.copy(r.contacts[ch.contact]!);
  const serve = ch.shot === 'serve';
  const needs = (who: Seat): number => {
    const b = r.bodies[me.index]!;
    // The delay that is left was my own. Other legs would have left sooner or later.
    const starts = ({ legs, flair }: Seat): number => legs.reaction * (r.surprise > 1 ? 1 + (r.surprise - 1) * (flair?.guess ?? 1) : 1);
    return timeToReach({ ...b, delay: (b.delay * starts(who)) / starts(me) }, who.legs, c.x, c.y, who.legs.stretch);
  };
  // At full stretch there is no time to spare, only the part of the last long step that is left.
  const { lunge } = me.legs;
  const step = c.dive > 0 ? (1 - c.dive) * me.legs.dive / DIVES.speed : c.lunge > 0 ? ((1 - c.lunge) * lunge * (c.kind === Kind.Behind ? BEHIND.lunge : 1)) / me.legs.topSpeed : 0;
  const time = serve ? 1 : c.slack + step + needs(me) - needs(s);
  c.slack = c.lunge > 0 ? 0 : Math.max(0, time);
  gauge(s.player, c, r.ctx.rules);
  const stroke = strokeOf(s.skills, ch, undefined, dropsFrom(c));
  return {
    spread: spreadFactor(stroke, c, strainOf(r, s, ch.tx), ch.tx, ch.ty), pace: paceOf(stroke, c), spin: stroke.top || stroke.side ? stroke.spin : 1,
    read: stroke.read * surpriseOf(r, ch, s.flair?.habits ?? 1), recovery: stroke.recovery, loft: ch.shot === 'lob' ? (s.flair?.loft ?? 1) : 1,
    time: spare(ch.contact, c.slack), dip: stroke.dip, possible: serve || (legalShots(c, r.isReturn).includes(stroke.spec) && (time > 0 || (c.lunge > 0 && time >= 0))),
  };
}

/** My signatures at work in this choice, compared with playing the same ball without them. */
export function signsAtWork(r: Rally, ch: Choice): AtWork[] {
  const me = r.ctx.seats[r.hitter]!;
  const list = me.player.signatures ?? [];
  if (list.length === 0) return [];
  const now = effectOf(r, me, ch, me);
  return list.flatMap((sign): AtWork[] => {
    const player = withKit(me.player, { racket: me.player.racket, signatures: list.filter((x) => x !== sign) });
    const without = effectOf(r, seatOf(player, me.index, me.mind, me.fatigue, r.ctx.pressure, r.ctx.rules), ch, me);
    const gains: string[] = [];
    const costs: string[] = [];
    const note = (k: Exclude<keyof Effect, 'dip' | 'possible'>, more: string, less: string, moreIsBetter: boolean): void => {
      const by = now[k] / without[k] - 1;
      if (Math.abs(by) > WORTH_SAYING) (by > 0 === moreIsBetter ? gains : costs).push(by > 0 ? more : less);
    };
    // What it did before the stroke: whose ball it is, and how it was reached.
    if (sign.voice && r.between > BETWEEN) gains.push('you called it');
    if (sign.bond && r.between > BETWEEN) gains.push('no doubt whose it is');
    if (sign.eye?.blur && ch.shot !== 'serve') gains.push('you see them sharper');
    if (!now.possible) return [];
    if (!without.possible) gains.push(ch.shot === 'drop' ? 'from this far' : 'you get there');
    else note('time', 'more time', 'less time', true);
    note('spread', 'less precise', 'more precise', false);
    note('loft', 'higher', 'lower', true);
    if (ch.shot !== 'lob') note('pace', 'faster', 'slower', true);
    note('spin', bounce(ch), 'less spin', true);
    note('read', 'harder to read', 'easier to read', true);
    note('recovery', 'ready later', 'ready sooner', false);
    if (now.dip > without.dip) costs.push('misses go into the net');
    // A price that is the same on every ball says nothing about this one, unless there is something in return.
    if (gains.length === 0 && (sign.read || sign.recovery || sign.spread)) return [];
    return gains.length + costs.length ? [{ id: sign.id, name: signOf(sign.id)?.name ?? '', gains: gains.slice(0, MOST_SAID), costs: costs.slice(0, MOST_SAID) }] : [];
  });
}
