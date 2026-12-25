import type { Attribute, Risk, Shot, Style, Tactic } from '../sim/types.ts';

/** Names and one-line purposes. The purpose says what a shot is for, never whether it is right. */
export const SHOT_TEXT: Record<Shot, { name: string; note: string; verb: string }> = {
  serve: { name: 'Serve', note: 'Start the point', verb: 'served' },
  return: { name: 'Return', note: 'Deep and solid', verb: 'returned' },
  ground: { name: 'Drive', note: 'Hard and deep', verb: 'drove' },
  chiquita: { name: 'Chiquita', note: 'Slow, at their feet', verb: 'played a chiquita' },
  lob: { name: 'Lob', note: 'Over them, up to the net', verb: 'lobbed' },
  bajada: { name: 'Bajada', note: 'Attack it off the glass', verb: 'hit a bajada' },
  boast: { name: 'Boast', note: 'Rescue off your own glass', verb: 'played it off the back glass' },
  volley: { name: 'Volley', note: 'Firm and deep', verb: 'volleyed' },
  block: { name: 'Block', note: 'Takes the pace off', verb: 'blocked' },
  bandeja: { name: 'Bandeja', note: 'Sliced, keeps the net', verb: 'hit a bandeja' },
  vibora: { name: 'Víbora', note: 'Sidespin into the corner', verb: 'hit a víbora' },
  smash: { name: 'Smash', note: 'Flat, as hard as you can', verb: 'smashed' },
  kick: { name: 'Kick smash', note: 'Jumps for the side fence', verb: 'hit a kick smash' },
  drop: { name: 'Drop shot', note: 'Just over the net', verb: 'dropped it short' },
};

export const RISK_TEXT: Record<Risk, { name: string; note: string }> = {
  safe: { name: 'Safe', note: 'Slower, higher over the net' },
  normal: { name: 'Normal', note: 'Your usual pace' },
  bold: { name: 'Bold', note: 'Faster, lower, wilder' },
};

/** What somebody with a lot or very little of this is known for. Fits under a name on court. */
export const TRAIT_TEXT: Record<Attribute, { strong: string; weak: string }> = {
  speed: { strong: 'Very quick', weak: 'Slow to move' },
  anticipation: { strong: 'Reads everything', weak: 'Reacts late' },
  stamina: { strong: 'Never tires', weak: 'Runs out of breath' },
  composure: { strong: 'Ice cold', weak: 'Gets nervous' },
  net: { strong: 'Great volleys', weak: 'Shaky volleys' },
  lob: { strong: 'Precise lobs', weak: 'Short lobs' },
  glass: { strong: 'Loves the glass', weak: 'Lost at the glass' },
  ground: { strong: 'Heavy drives', weak: 'Soft drives' },
  overhead: { strong: 'Sharp bandeja', weak: 'Loose bandeja' },
  smash: { strong: 'Huge smash', weak: 'No smash' },
  serve: { strong: 'Good serve', weak: 'Easy serve' },
  touch: { strong: 'Soft hands', weak: 'Heavy hands' },
};

export const STYLE_TEXT: Record<Style, { name: string; line: string }> = {
  allRounder: { name: 'All-rounder', line: 'Does everything, nothing special.' },
  wall: { name: 'The wall', line: 'Lives off the back glass. Rarely misses, rarely finishes.' },
  netHunter: { name: 'Net hunter', line: 'Wants every ball out of the air. Not fond of the glass.' },
  lobber: { name: 'The lobber', line: 'Lobs until you have a stiff neck.' },
  bomber: { name: 'The bomber', line: 'Sees a smash in every ball.' },
  exTennis: { name: 'Ex-tennis player', line: 'Heavy drives, and a deep mistrust of glass.' },
  counterpuncher: { name: 'Counterpuncher', line: 'Runs everything down and sends it back.' },
  magician: { name: 'The magician', line: 'Soft hands, sharp angles, short breath.' },
};

export const TACTIC_TEXT: Record<Tactic, { name: string; line: string }> = {
  balanced: { name: 'Play it as it comes', line: 'No plan is also a plan.' },
  netEarly: { name: 'Take the net early', line: 'Lobs and chiquitas to get forward at once.' },
  lobFirst: { name: 'Lob first', line: 'Up and over, and make them run back.' },
  targetOne: { name: 'Pick on one', line: 'Every ball to the same opponent.' },
  playMiddle: { name: 'Play the middle', line: 'Between them. Let them sort it out.' },
  slowDown: { name: 'Slow it down', line: 'Lobs, blocks and bandejas. No gifts of pace.' },
  protectPartner: { name: 'Cover your partner', line: 'You close the middle and take more balls.' },
};
