/** Which of my signatures matter for the ball in front of me, and how. */
import { signOf } from '../data/signatures.ts';
import { withKit } from '../data/kit.ts';
import { Contact } from '../sim/contact.ts';
import { seatOf, type Seat } from '../sim/context.ts';
import { timeToReach } from '../sim/movement.ts';
import { strainOf, type Choice, type Rally } from '../sim/rally.ts';
import { SHOT_SPECS, gauge, legalShots, paceOf, spreadFactor, swingOf, type ShotSpec } from '../sim/shots.ts';

export interface AtWork {
  id: string;
  name: string;
  gains: string[];
  costs: string[];
}

/** Smaller differences than this are there, but nobody would choose another ball for them. */
const WORTH_SAYING = 0.02;

/** What more spin does to the bounce, for each kind of shot. */
const bounce = (s: ShotSpec): string => (s.name === 'kick' ? 'jumps higher' : s.name === 'drop' || s.name === 'block' ? 'dies sooner' : s.top > 0 ? 'dips more' : 'stays low');

/** Everything about this stroke that a signature can touch. */
function strokeOf(r: Rally, s: Seat, ch: Choice): Record<'spread' | 'pace' | 'spin' | 'read' | 'recovery' | 'dip' | 'loft', number> & { possible: boolean } {
  const c = new Contact();
  c.copy(r.contacts[ch.contact]!);
  gauge(s.player, c);
  const spec = SHOT_SPECS[ch.shot];
  const swing = swingOf(ch);
  const { skills } = s;
  const { id } = spec;
  return {
    spread: spreadFactor(skills, c, spec, swing, strainOf(r, s, ch.tx)), pace: paceOf(skills, c, spec, swing), spin: skills.spin[id]!, read: skills.read[id]!, recovery: skills.recovery[id]!,
    dip: skills.dip[id]!, loft: ch.shot === 'lob' ? (s.flair?.loft ?? 1) : 1,
    possible: legalShots(c, r.isReturn).includes(spec) && (ch.shot === 'serve' || timeToReach(r.bodies[s.index]!, s.legs, c.x, c.y, s.legs.stretch) < c.t),
  };
}

/** My signatures at work in this choice, compared with playing the same ball without them. */
export function signsAtWork(r: Rally, ch: Choice): AtWork[] {
  const me = r.ctx.seats[r.hitter]!;
  const list = me.player.signatures ?? [];
  if (list.length === 0) return [];
  const now = strokeOf(r, me, ch);
  return list.flatMap((sign): AtWork[] => {
    const player = withKit(me.player, { racket: me.player.racket, signatures: list.filter((x) => x !== sign) });
    const without = strokeOf(r, seatOf(player, me.index, me.mind, me.fatigue, r.ctx.pressure), ch);
    const gains: string[] = [];
    const costs: string[] = [];
    const note = (k: 'spread' | 'pace' | 'spin' | 'read' | 'recovery' | 'loft', more: string, less: string, moreIsBetter: boolean): void => {
      const by = now[k] / without[k] - 1;
      if (Math.abs(by) > WORTH_SAYING) (by > 0 === moreIsBetter ? gains : costs).push(by > 0 ? more : less);
    };
    if (now.possible && !without.possible) gains.push(ch.shot === 'drop' ? 'from this far' : 'you get there');
    note('spread', 'less precise', 'more precise', false);
    note('loft', 'higher', 'lower', true);
    if (ch.shot !== 'lob') note('pace', 'faster', 'slower', true);
    note('spin', bounce(SHOT_SPECS[ch.shot]), 'less spin', true);
    note('read', 'harder to read', 'easier to read', true);
    note('recovery', 'ready later', 'ready sooner', false);
    if (now.dip > without.dip) costs.push('misses go into the net');
    return gains.length + costs.length ? [{ id: sign.id, name: signOf(sign.id)?.name ?? '', gains, costs }] : [];
  });
}
