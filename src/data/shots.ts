import { Kind, type ContactKind } from '../sim/contact.ts';
import type { SpinDial } from '../sim/shots.ts';
import type { Attribute, Shot, Style, Tactic } from '../sim/types.ts';

/** Names and one-line purposes. The purpose says what a shot is for, never whether it is right. */
export const SHOT_TEXT: Record<Shot, { name: string; note: string; verb: string }> = {
  serve: { name: 'Serve', note: 'Start the point', verb: 'served' },
  return: { name: 'Return', note: 'Deep and solid', verb: 'returned' },
  ground: { name: 'Drive', note: 'Hard and deep', verb: 'drove' },
  chiquita: { name: 'Chiquita', note: 'Slow, at their feet', verb: 'played a chiquita' },
  lob: { name: 'Lob', note: 'Over them, up to the net', verb: 'lobbed' },
  bajada: { name: 'Bajada', note: 'Attack it off the glass', verb: 'hit a bajada' },
  boast: { name: 'Boast', note: 'Rescue off your own glass', verb: 'played it off the back glass' },
  volley: { name: 'Volley', note: 'Out of the air, soft or firm', verb: 'volleyed' },
  block: { name: 'Block', note: 'Takes the pace off', verb: 'blocked' },
  bandeja: { name: 'Bandeja', note: 'Low at their glass, keeps the net', verb: 'hit a bandeja' },
  vibora: { name: 'Víbora', note: 'Side spin, turns off the glass', verb: 'hit a víbora' },
  smash: { name: 'Smash', note: 'Flat, or a kick with topspin', verb: 'smashed' },
  kick: { name: 'Kick smash', note: 'Jumps for the side fence', verb: 'hit a kick smash' },
  drop: { name: 'Drop shot', note: 'Just over the net', verb: 'dropped it short' },
  rulo: { name: 'Rulo', note: 'Spins into the side fence', verb: 'hit a rulo' },
  sidewall: { name: 'Side wall boast', note: 'Off your own side glass', verb: 'played it off the side glass' },
  tweener: { name: 'Between the legs', note: 'With flair, for a ball past you', verb: 'hit it between the legs' },
  front: { name: 'Front tweener', note: 'With flair, for a ball at your legs', verb: 'hit it between the legs' },
  tapout: { name: 'Tap out', note: 'Straight down, and out over the side', verb: 'tapped it out' },
  touch: { name: 'Just touch it', note: 'You barely reach it: hope it lands in', verb: 'only just touched it' },
  hook: { name: 'Into their net', note: 'Let it pass the net and reach over', verb: 'reached over the net' },
};

/** The same strokes from outside the court, where they are something else altogether, with the word for them in a sentence. */
const OUTSIDE_TEXT: Partial<Record<Shot, { name: string; note: string; noun: string }>> = {
  ground: { name: 'Through the gate', note: 'Low and straight, past the end of the net', noun: 'ball through the gate' },
  drop: { name: 'Into their net', note: 'From their side, and it drops there', noun: 'ball into the net from their side' },
  lob: { name: 'Lob back in', note: 'Over the fence, and time to get back', noun: 'lob from outside' },
};
/** And a ball out there that still hangs above their head. */
const SLAM_TEXT: typeof OUTSIDE_TEXT = {
  ground: { name: 'Smash through the gate', note: 'Jump, and down past the end of the net', noun: 'smash through the gate' },
};
/** And when the ball lies right in front of the own net, and has to go up and over it. */
const FOOT_TEXT: Partial<Record<Shot, { name: string; note: string }>> = {
  drop: { name: 'Just over the net', note: 'Up, and short on their side' },
  lob: { name: 'Lob', note: 'Steep, over the net and over them' },
};
/** What a shot is called when the ball is taken like this, `foot` when it lies right in front of the own net, and `slam` when it still hangs high outside the court. */
export const shotText = (shot: Shot, contact: ContactKind, foot = false, slam = false): { name: string; note: string } =>
  (contact === Kind.Outside && slam && SLAM_TEXT[shot]) || (contact === Kind.Outside && OUTSIDE_TEXT[shot]) || (foot && FOOT_TEXT[shot]) || SHOT_TEXT[shot];
/** What the lob is for when the ball has come so far past the net that no other shot gets it back in. */
export const ONLY_LOB = 'Past the gate: a lob is the only way back in';
/** What a ball is for that I only get to with a dive, low or as a lob. */
export const DIVE_NOTE = { low: 'Only with a dive: soft and high', lob: 'Only with a dive: wins you time' };
/** What a drive is for from close enough to the net: whoever wants a drop shot has to find it here. */
export const HARD_OR_DROP = 'Hard, or soft as a drop shot';
/** When one of them stands ready for a ball into their net. */
export const waitsText = (name: string): string => `${name} waits for it at the net.`;
/** For the ones that are not called after what they are. */
const NOUNS: Partial<Record<Shot, string>> = { touch: 'touch', hook: 'reach over the net', tweener: 'shot between the legs' };
/** The same in the middle of a sentence. */
export const shotNoun = (shot: Shot, contact: ContactKind, slam = false): string => (contact === Kind.Outside && slam && SLAM_TEXT[shot]?.noun) || (contact === Kind.Outside && OUTSIDE_TEXT[shot]?.noun) || NOUNS[shot] || SHOT_TEXT[shot].name.toLowerCase();

/** What more or less power does, for a ball along the ground and for a lob. Soft first. */
export const POWER_TEXT: readonly { from: number; drive: string; lob: string }[] = [
  { from: -1, drive: 'Soft: easy to control, but it gives them all the time.', lob: 'Sky high: time to reach the net, but hard to place.' },
  { from: -0.7, drive: 'Easy: more control for you, more time for them.', lob: 'High: more time for you and for them.' },
  { from: -0.15, drive: 'Your usual swing.', lob: 'Your usual height.' },
  { from: 0.15, drive: 'Hard: less time for them, less control for you.', lob: 'Low: behind them sooner, if it gets over them.' },
  { from: 0.7, drive: 'Full power: least time for them, least control for you.', lob: 'Very low: it has to be perfect to get past them.' },
];

/** When one of them has walked out of the court for a tap to this side before it was hit. */
export const outThereText = (name: string): string => `${name} has run out for this one already.`;
/** A tap out has no dial: it is always as hard as they can, and where it comes down decides how high it jumps. */
export const TAP_TEXT = { out: 'From there it jumps out over the side.', stays: 'From there it stays in the court. Closer to the net it jumps higher.' };

/** The soft end of a volley, and of a drive from close enough to the net: there is no other button for a drop shot. */
export const DROP_TEXT = 'Hardly any: with slice and aimed short it is a drop shot.';

/** What more power does when something keeps the ball soft all the same. */
export const SOFT_TEXT = {
  reach: 'At full stretch it stays soft.',
  dive: 'In a dive it stays soft.',
  hurry: 'Without the time to swing it stays soft.',
  /** From so low that the net decides how fast it can go. */
  low: 'Below the net it has to go up first, so it stays soft.',
  /** The same with a target that leaves it even less room. */
  short: 'Below the net it stays soft. Aim deeper for more speed.',
  /** A ball that has lost its pace, high on the backhand. */
  weak: 'Your backhand gets little pace out of a ball this slow.',
};

/** What less and more spin than usual does, for every kind of dial. Each fits on two short lines. */
export const SPIN_TEXT: Record<SpinDial['kind'], { less: string; usual: string; more: string; all: string }> = {
  slice: {
    less: 'Little slice: safer, but it comes up off the glass.', usual: 'Your usual slice.',
    more: 'More slice: lower off the glass, less control.', all: 'All your slice: very low off the glass, if you keep it in.',
  },
  side: {
    less: 'Little side spin: safer, and easier for them.', usual: 'Your usual side spin.',
    more: 'More side spin: off the glass it turns to your racket side.', all: 'All your side spin: turns a lot off the glass, hard to control.',
  },
  topspin: {
    less: 'Flatter: faster, and it jumps less.', usual: 'Your usual topspin.',
    more: 'More topspin: it jumps higher, less control.', all: 'All your topspin: it jumps the highest, if you keep it in.',
  },
  // From usual towards flat and slice, and from usual towards more topspin.
  both: {
    less: 'Slice: lower and slower after the bounce.', usual: 'Your usual topspin.',
    more: 'More topspin: dips in and jumps up, less control.', all: 'All your topspin: jumps up high, hard to control.',
  },
};
/** Exceptions: no spin at all, and all of the slice on a dial that has both. */
export const SPIN_FLAT = 'Flat: no tricks, and the most control.';
export const SPIN_CUT = 'All your slice: stays low and slow, hard to control.';
/** Topspin on a ball that most people slice. */
export const SPIN_UP = 'Topspin: dips in, and comes up higher after the bounce.';
/** With a hard ball coming in, that is what counts. */
export const SPIN_FAST = 'This ball comes in fast: more spin costs a lot of control.';

/** What somebody with a lot or very little of this is known for. Fits behind a name in the menu. */
export const ATTRIBUTE_TEXT: Record<Attribute, { strong: string; weak: string }> = {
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
  magician: { name: 'The magician', line: 'Soft hands, short breath, and fond of showing off.' },
};

/** The buttons to let the ball go by, by the moment that it is hit at instead. */
const LATER_TEXT: Record<'air' | 'bounce' | 'glass' | 'outside', string> = { air: '', bounce: 'Let it bounce', glass: 'Wait for the glass', outside: 'Run out for it' };
const LATER_NOTE: typeof LATER_TEXT = { air: '', bounce: 'More time, for them as well', glass: 'It comes back to you, slower', outside: 'It leaves the court, and so do you' };
/** The same buttons for a ball. Off the glass it may be one that `flies` back over the net by itself. */
export const laterText = (when: keyof typeof LATER_TEXT, flies: boolean): { name: string; note: string } =>
  flies && when === 'glass' ? { name: 'Catch it at the net', note: 'It flies back to them, and you run along' } : { name: LATER_TEXT[when], note: LATER_NOTE[when] };

export const TACTIC_TEXT: Record<Tactic, { name: string; line: string }> = {
  balanced: { name: 'Play it as it comes', line: 'No plan is also a plan.' },
  netEarly: { name: 'Take the net early', line: 'Lobs and chiquitas to get forward at once.' },
  lobFirst: { name: 'Lob first', line: 'Up and over, and make them run back.' },
  targetOne: { name: 'Pick on one', line: 'Every ball to the same opponent.' },
  playMiddle: { name: 'Play the middle', line: 'Between them. Let them sort it out.' },
  slowDown: { name: 'Slow it down', line: 'Lobs, blocks and bandejas. No gifts of pace.' },
  protectPartner: { name: 'Cover your partner', line: 'You close the middle and take more balls.' },
};
