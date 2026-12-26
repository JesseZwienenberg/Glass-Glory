/** Every signature in the game: what it does, what it costs, and how it is told. */
import { strayOn } from '../sim/racket.ts';
import type { Conditions } from '../sim/physics.ts';
import { STYLES, type Shot, type Signature, type SimPlayer, type Style, type Twist } from '../sim/types.ts';
import { EXTRA, WORTH } from './signatureWorth.ts';

/** Ways to play. Three signatures each, so a career can go somewhere. */
export const WAYS = ['back', 'net', 'above', 'power', 'legs', 'touch', 'head', 'team'] as const;
export type Way = (typeof WAYS)[number];
export const WAY_NAMES: Record<Way, string> = {
  back: 'From the back', net: 'At the net', above: 'From above', power: 'Power', legs: 'Legs', touch: 'Touch', head: 'Head', team: 'Together',
};

export interface Sign {
  /** A career keeps this, so never change or reuse it. */
  id: string;
  name: string;
  way: Way;
  /** What it brings and what it costs, in words that somebody can check on court. */
  gain: string;
  price: string;
  about: string;
  /** Drawn in a square of 24 by 24, as a line. */
  icon: string;
  does: Omit<Signature, 'id'>;
}

const each = (shots: readonly Shot[], t: Twist): Partial<Record<Shot, Twist>> => Object.fromEntries(shots.map((s) => [s, t]));
const DRIVES = ['ground', 'return', 'bajada'] as const;
const SMASHES = ['smash', 'kick'] as const;
const OVERHEADS = ['bandeja', 'vibora', ...SMASHES] as const;

/**
 * The numbers are chosen so that every signature wins a little on average, clearly more for whoever it
 * suits, and never without a price (`npm run calibrate:signatures`). After changing one, run that.
 */
export const SIGNS: readonly Sign[] = [
  {
    id: 'whisperer', name: 'Glass Whisperer', way: 'back',
    gain: 'Balls off the back glass come easy to you, and you see their whole path after the glass.',
    price: 'A deep ball that you take before the glass goes wilder.',
    about: 'You and the glass have an understanding.',
    icon: 'M20 3v18M4 6l16 6-13 6M7 18l1-4M7 18l4 1',
    does: { ball: { offGlass: 0.84, twoWalls: 0.8, beforeGlass: 1.25 } },
  },
  {
    id: 'moonball', name: 'Moonball', way: 'back',
    gain: 'Your lobs go higher and land closer to where you want them.',
    price: 'Your drives are slower.',
    about: 'Low clouds are a problem.',
    icon: 'M3 21C5 6 19 6 21 21M15 3a4 4 0 1 0 4 6 5 5 0 0 1-4-6z',
    does: { loft: 1.12, shots: { lob: { spread: 0.91 }, ...each(DRIVES, { pace: 0.92 }) } },
  },
  {
    id: 'story', name: 'Long Story', way: 'back',
    gain: 'The longer the rally lasts, the steadier your hand.',
    price: 'In the first strokes you are a bit loose.',
    about: 'You begin at the beginning, and nobody gets to leave.',
    icon: 'M3 9l3 6 3-6 3 6 3-6 3 6 3-6',
    does: { rally: { early: 1.1, late: 0.8 } },
  },
  {
    id: 'hands', name: 'Fast Hands', way: 'net',
    gain: 'At the net a hard ball hardly bothers you, and neither does a lack of time.',
    price: 'An easy volley goes a little wilder.',
    about: 'Quick as long as you don\'t think about it.',
    icon: 'M13 2L5 13h6l-1 9 9-12h-6z',
    does: { ball: { fast: 0.25, hurried: 0.85, easy: 1.06 } },
  },
  {
    id: 'nose', name: 'Nose to the Net', way: 'net',
    gain: 'Close to the net your volleys are harder and more precise.',
    price: 'Running back for a lob takes you longer.',
    about: 'You know every knot in that net.',
    icon: 'M3 9h18M3 9v12M21 9v12M9 9v12M15 9v12M3 15h18M12 2v4M10 4l2 2 2-2',
    does: { net: { pace: 1.18, spread: 0.72 }, legs: { retreat: 1.25 }, step: 0.5 },
  },
  {
    id: 'fish', name: 'Dead Fish', way: 'net',
    gain: 'Your block lands where you want it and hardly comes up again.',
    price: 'Your normal volley is softer.',
    about: 'It lands, and that is the last thing it does.',
    icon: 'M3 12c4-6 10-6 14 0-4 6-10 6-14 0zM17 12l4-4v8zM7 10.5l2 2M9 10.5l-2 2',
    does: { shots: { block: { pace: 0.94, spin: 2.6, spread: 0.72 }, volley: { pace: 0.98 } } },
  },
  {
    id: 'corner', name: 'Dead Corner', way: 'above',
    gain: 'Your víbora is precise, hard to read, and stays low after the glass.',
    price: 'When it goes wrong, it goes into the net.',
    about: 'It goes into the corner and stays there.',
    icon: 'M4 3v17h17M20 4C14 5 9 10 7 17M7 17l-1-4M7 17l4-2',
    does: { shots: { vibora: { spin: 2, pace: 1.05, read: 1.25, spread: 0.8, dip: 0.35 } } },
  },
  {
    id: 'swing', name: 'Same Old Swing', way: 'above',
    gain: 'Your overheads all start the same, so they see late which one it is.',
    price: 'All of them are a little slower.',
    about: 'They have seen it a hundred times. It does not help.',
    icon: 'M4 20C4 10 10 4 20 4M20 4l-5-1M20 4l-3 4M4 20h6M4 20l3-5',
    does: { shots: each(OVERHEADS, { read: 1.35, pace: 0.97 }) },
  },
  {
    id: 'still', name: 'Still Here', way: 'above',
    gain: 'Your bandeja is heavier and more precise, and you are ready again at once.',
    price: 'Your smashes are softer.',
    about: 'They lob. You are still there. They lob again.',
    icon: 'M12 3a6 6 0 0 1 6 6c0 5-6 12-6 12S6 14 6 9a6 6 0 0 1 6-6zM12 7a2 2 0 1 1 0 4 2 2 0 0 1 0-4z',
    does: { shots: { bandeja: { recovery: 0.2, spread: 0.68, spin: 1.5, pace: 1.1 }, ...each(SMASHES, { pace: 0.98 }) } },
  },
  {
    id: 'fence', name: 'Over the Fence', way: 'power',
    gain: 'Your kick smash jumps higher off the glass, so it leaves the court from further back.',
    price: 'After every smash you need longer to be ready again.',
    about: 'The car park has asked you to stop.',
    icon: 'M12 9v12M12 9h9M12 15h9M18 9v12M3 20l5-4C9 8 13 4 20 4M20 4l-4-2M20 4l-3 3',
    does: { shots: { kick: { spin: 1.25, pace: 1.12, recovery: 1.6 }, smash: { recovery: 1.6 } } },
  },
  {
    id: 'heavy', name: 'Heavy Hand', way: 'power',
    gain: 'Your drives, volleys and smashes go faster.',
    price: 'Everything soft is less precise.',
    about: 'You close doors the same way.',
    icon: 'M5 4h9v7H5zM14 7h5M9 11v10M7 21h4',
    does: { shots: { ...each([...DRIVES, 'volley', ...SMASHES], { pace: 1.08 }), ...each(['chiquita', 'drop', 'block'], { spread: 1.07 }), lob: { spread: 1.03 } } },
  },
  {
    id: 'first', name: 'First Strike', way: 'power',
    gain: 'In the first strokes of a rally you are sharper.',
    price: 'In a long rally your hand gets looser.',
    about: 'You would like to be home before eight.',
    icon: 'M12 5a8 8 0 1 1 0 16 8 8 0 0 1 0-16zM12 13V8M12 13l3 2M9 2h6',
    does: { rally: { early: 0.84, late: 1.15 } },
  },
  {
    id: 'arm', name: 'Long Arm', way: 'legs',
    gain: 'You reach balls that others only look at.',
    price: 'What you hit in a hurry goes wilder.',
    about: 'Shirts are a problem. Passing shots are not.',
    icon: 'M3 21L14 10M14 10a4.5 4.5 0 1 1 6-6 4.5 4.5 0 0 1-6 6zM3 13v8h8',
    does: { legs: { reach: 0.17 }, ball: { hurried: 1.8 } },
  },
  {
    id: 'start', name: 'Head Start', way: 'legs',
    gain: 'You leave earlier for every ball.',
    price: 'A ball to the side you did not expect hurts more.',
    about: 'Usually right. When you are wrong, everybody sees it.',
    icon: 'M4 4v17M8 21l4-6 4 2 2 4M12 15l1-5 4 1 3-2M13 6a2 2 0 1 1 4 0 2 2 0 0 1-4 0z',
    does: { legs: { reaction: 0.86 }, guess: 3.5 },
  },
  {
    id: 'diesel', name: 'Diesel', way: 'legs',
    gain: 'Being tired costs you much less, in your legs and in your hand.',
    price: 'With fresh legs you are a little slower than you could be.',
    about: 'Slow to start. Nobody has ever seen it stop.',
    icon: 'M4 21V5h9v16M3 21h11M6 8h5v4H6zM13 11h3v6a2 2 0 0 0 4 0V8l-3-3',
    does: { legs: { tired: 0.6, speed: 0.957 } },
  },
  {
    id: 'vanish', name: 'Vanishing Act', way: 'touch',
    gain: 'You can play a drop from almost anywhere, and it hardly comes up.',
    price: 'They read your drives earlier, because now they look twice.',
    about: 'Now you see it. Now it lies next to the net.',
    icon: 'M6 13L8 3h8l2 10M3 13h18M8 17v.5M12 18v.5M16 17v.5M10 21v.5M14 21v.5',
    does: { dropFrom: 8.6, shots: { drop: { read: 1.2, spin: 2, spread: 0.85 }, ...each(DRIVES, { read: 0.95 }) } },
  },
  {
    id: 'low', name: 'Low Blow', way: 'touch',
    gain: 'Your chiquita is faster, dips more and lands where you want it.',
    price: 'Your drives are a bit less precise.',
    about: 'Straight at the shoelaces. Nothing personal.',
    icon: 'M3 7c6-3 11 0 13 9M16 16l-4-2M16 16l2-4M4 21h16l-1-3',
    does: { shots: { chiquita: { spin: 1.6, pace: 1.15, spread: 0.8 }, ground: { spread: 1.04 } } },
  },
  {
    id: 'con', name: 'Con Artist', way: 'touch',
    gain: 'They read your shots later, and believe your habits: the side you use least really surprises them.',
    price: 'The side you use most they cover much faster.',
    about: 'Everything so far was preparation.',
    icon: 'M3 8c3-2 6-2 9 0 3-2 6-2 9 0 0 6-3 8-6 7l-3-2-3 2C6 16 3 14 3 8zM6.5 10.5h3M14.5 10.5h3',
    does: { habits: 2.5, read: 1.04 },
  },
  {
    id: 'ice', name: 'Ice Cold', way: 'head',
    gain: 'The bigger the point, the steadier your hand.',
    price: 'When little is at stake you get careless.',
    about: 'Your pulse is fine. Theirs is visible from here.',
    icon: 'M12 2v20M3.5 7l17 10M20.5 7l-17 10M9.5 3.5L12 6l2.5-2.5M9.5 20.5L12 18l2.5 2.5',
    does: { nerves: { quiet: 1.06, big: 0.75 } },
  },
  {
    id: 'eye', name: 'Eagle Eye', way: 'head',
    gain: 'You see sharper where they are open, and after the warm-up you know what they can do.',
    price: 'After every stroke you stand and look a moment longer.',
    about: 'You saw it coming. You are still looking at it.',
    icon: 'M2 13c5-8 15-8 20 0-5 6-15 6-20 0zM12 10a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM3 6l5-3M21 6l-5-3',
    does: { eye: { noise: 0.82, scout: 0.8 }, recovery: 1.5 },
  },
  {
    id: 'record', name: 'Broken Record', way: 'head',
    gain: 'Playing to the same side again is more precise.',
    price: 'Changing sides is less precise.',
    about: 'There. There. There. There.',
    icon: 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zM12 9.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM12 3l1.5 3-2 1.5',
    does: { groove: { same: 0.84, other: 1.07 } },
  },
  {
    id: 'mouth', name: 'Big Mouth', way: 'team',
    gain: 'You call every ball: no doubt in the middle, and more of the middle is yours.',
    price: 'They hear you as well, and read your shots earlier.',
    about: 'On court four they now know whose ball it was.',
    icon: 'M3 9v6h4l7 5V4L7 9zM17 9c1.5 2 1.5 4 0 6M20 6c3 4 3 8 0 12',
    does: { voice: true, read: 0.955 },
  },
  {
    id: 'shadow', name: 'Shadow', way: 'team',
    gain: 'With any partner you move as if you have played together for years, also on the way back.',
    price: 'You look at your partner first, and start for the ball a little later.',
    about: 'You have never met. It does not show.',
    icon: 'M8 4a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM4 21c0-11 8-11 8 0M16 4a2.5 2.5 0 1 1 0 5M15 12c3 0 5 3 5 9',
    does: { bond: 1, legs: { reaction: 1.02, retreat: 0.5 } },
  },
  {
    id: 'foul', name: 'Foul Weather', way: 'team',
    gain: 'The more wind, cold and rain, the steadier your hand.',
    price: 'In a quiet, warm hall you are a little wild.',
    about: 'You look at the forecast and smile.',
    icon: 'M7 13a4 4 0 0 1 .5-8 5.5 5.5 0 0 1 10.3 1.5A3.4 3.4 0 0 1 17.500 13zM8 16l-1.500 4M12.500 16L11 20M17 16l-1.500 4',
    does: { weather: 0.3 },
  },
];

const BY_ID = new Map(SIGNS.map((s) => [s.id, s]));
/** Undefined for one that no longer exists. */
export const signOf = (id: string): Sign | undefined => BY_ID.get(id);
/** The signature as the engine wants it. */
export const signatureFrom = (s: Sign): Signature => ({ id: s.id, ...s.does });

/** What one level is worth in points out of a hundred, when one of a pair has it. */
const LEVEL = 2.4;

/** What an evening asks of somebody, as far as signatures care. */
export interface Evening {
  conditions?: Conditions | undefined;
  /** How tired they start, 0 to 1. */
  fatigue?: number | undefined;
}

/**
 * What a signature is worth to somebody with this style, in levels. Measured with thousands of
 * matches by the standard AI, so it is a rule of thumb: how you play decides the rest.
 */
export function signLevels(id: string, style: Style, { conditions, fatigue }: Evening = {}): number {
  const extra = EXTRA[id];
  const now = extra && (extra.by === 'stray' ? conditions && strayOn(conditions) : fatigue);
  return ((WORTH[id]?.[STYLES.indexOf(style)] ?? 0) + (extra && now !== undefined ? extra.worth * (now - extra.usual) : 0)) / LEVEL;
}
/** All signatures somebody takes on court together. */
export const signaturesWorth = (p: SimPlayer, evening?: Evening): number =>
  (p.signatures ?? []).reduce((t, s) => t + signLevels(s.id, p.style, evening), 0);
