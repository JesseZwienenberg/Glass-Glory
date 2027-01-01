/** The words for what `facts.ts` finds. */
import { wasSuper } from '../../sim/score.ts';
import type { Finding } from '../facts.ts';
import type { PointFact } from '../types.ts';

export type Names = readonly [string, string, string, string];

const times = (n: number): string => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
const WEAPONS = { overhead: 'overheads', volley: 'volleys', drive: 'drives', touch: 'soft hands' } as const;

/** A finding about a match that was played. */
export function reasonText(f: Finding, names: Names): string {
  const us = f.helps === 0;
  const who = names[f.seat] ?? '';
  const mate = names[f.seat ^ 1] ?? '';
  const n = Math.round(f.n);
  const m = Math.round(f.other);
  switch (f.kind) {
    case 'mistakes':
      return `${who} made ${n} mistakes. The others averaged ${m}.`;
    case 'targeted':
      return us ? `Our pair kept finding ${who}: ${n} points were won there, against ${m} past ${mate}.` : `They played on ${who}: ${n} points went there, against ${m} past ${mate}.`;
    case 'lobbedOver':
      return us ? `We kept lobbing over ${who}, and it cost them ${n} points.` : `They kept lobbing over ${who}. It cost us ${n} points.`;
    case 'weapon':
      return `${who} finished ${n} points with ${WEAPONS[f.weapon ?? 'drive']}.`;
    case 'confusion':
      return us ? `"Yours!" "Mine!" They left ${n} balls to each other.` : `"Yours!" "Mine!" Our pair left ${n} balls to each other.`;
    case 'netWinners':
      return us ? `We owned the net: ${n} winners from there, against ${m} by them.` : `They owned the net: ${n} winners from there, against ${m} by us.`;
    case 'shortLobs':
      return us ? `Their lobs were too short. We put ${n} of them away.` : `Our lobs were too short. They put ${n} of them away.`;
    case 'doubleFaults':
      return us ? `They gave us ${n} points with double faults.` : `We gave away ${n} points with double faults.`;
    case 'bigPoints':
      return us ? `We won ${n} of the ${n + m} points that really mattered.` : `They won ${n} of the ${n + m} points that really mattered.`;
    case 'faded':
      return us ? `We grew into it: ${m} points in the first half, ${n} in the second.` : `It slipped away: they won ${m} points in the first half and ${n} in the second.`;
  }
}

/** The same finding as something to expect, from simulated matches. Numbers are per match. The name "you" is me. */
export function forecastText(f: Finding, names: Names): string | null {
  const us = f.helps === 0;
  const who = names[f.seat] ?? '';
  const mate = names[f.seat ^ 1] ?? '';
  const n = Math.round(f.n);
  switch (f.kind) {
    case 'mistakes':
      return `${who} ${who === 'you' ? 'are' : 'is'} likely to miss most: about ${times(n)} a match.`;
    case 'targeted':
      return us ? `Most of our points should come past ${who}, not ${mate}.` : `They will find ${who} more often than ${mate}.`;
    case 'lobbedOver':
      return us ? `Lobs over ${who} should work.` : `Expect lobs over ${who}: about ${n} points a match.`;
    case 'weapon':
      return us ? `${who} should win points with ${WEAPONS[f.weapon ?? 'drive']}.` : `Watch out for ${who} and those ${WEAPONS[f.weapon ?? 'drive']}.`;
    case 'confusion':
      return us ? 'They are not sure who takes the middle.' : 'Our pair is not sure who takes the middle.';
    case 'netWinners':
      return us ? 'We should win the fight for the net.' : 'They are likely to win the fight for the net.';
    case 'shortLobs':
      return us ? 'Their short lobs are there to be smashed.' : 'They will punish our short lobs.';
    case 'doubleFaults':
    case 'bigPoints':
    case 'faded':
      return null;
  }
}

const SHOT_WORDS: Record<PointFact['shot'], string> = {
  serve: 'serve', return: 'return', ground: 'drive', chiquita: 'chiquita', lob: 'lob', bajada: 'bajada', boast: 'shot off the glass',
  volley: 'volley', block: 'block', bandeja: 'bandeja', vibora: 'víbora', smash: 'smash', kick: 'kick smash', drop: 'drop shot', rulo: 'rulo', tweener: 'shot between the legs', sidewall: 'shot off the side glass', tapout: 'tap out', touch: 'touch at the net', hook: 'ball into the net from above', front: 'shot between the legs',
};

/** One line for a point in the montage or the replay. */
export function pointText(f: PointFact, names: Names): string {
  const by = names[f.by]!;
  const victim = names[f.victim]!;
  const shot = SHOT_WORDS[f.shot];
  switch (f.how) {
    case 'doubleFault':
      return `Double fault by ${by}.`;
    case 'confusion':
      return `Nobody takes the ${shot} from ${by}. Both look at each other.`;
    case 'mistake':
      if (f.lobbed === f.by) return `A lob over ${by}, who has to run back and misses.`;
      if (f.lobbed >= 0) return `A lob over ${names[f.lobbed]!}, and ${by} cannot repair it.`;
      return f.strokes > 14 ? `${f.strokes} shots, and then ${by} misses the ${shot}.` : `${by} misses the ${shot}.`;
    case 'winner':
      if (f.shot === 'serve') return `${by} serves past ${victim}.`;
      if (f.shortLob) return `Short lob. ${by} says thank you with the ${shot}.`;
      if (f.strokes > 14) return `${f.strokes} shots, and ${by} ends it with the ${shot}.`;
      return `The ${shot} from ${by} is too good for ${victim}.`;
  }
}

/** Headline of a match report. `margin` is games won minus games lost by the winner. */
export function headlineText(won: boolean, sets: readonly (readonly [number, number])[], margin: number): string {
  const lostFirst = sets[0]![won ? 0 : 1] < sets[0]![won ? 1 : 0];
  if (sets.length === 3) {
    const [a, b] = sets[2]!;
    const short = wasSuper([a, b]);
    const last = short ? 'super tiebreak' : 'third set';
    const close = short ? Math.abs(a - b) === 2 : Math.max(a, b) === 7;
    if (won) return lostFirst ? 'Back from a set down' : close ? 'Stolen at the very end' : `Won in the ${last}`;
    return lostFirst ? 'A set up, and still lost' : close ? (short ? 'Two points short' : 'One game short') : `Lost in the ${last}`;
  }
  if (margin >= 8) return won ? 'Home before the coffee was cold' : 'A long walk to the changing room';
  if (margin <= 4) return won ? 'Close, but ours' : 'Close, but theirs';
  return won ? 'A solid win' : 'They were better';
}
