/**
 * What there is to learn about a match, one thing at a time. A lesson waits for a ball that shows
 * what it is about, so it works in every match and with every version of the engine.
 */
import { Kind } from '../sim/contact.ts';
import { facing, partnerOf, teamOf } from '../sim/court.ts';
import { previewShot } from '../sim/preview.ts';
import type { Choice, Rally } from '../sim/rally.ts';
import type { Shot } from '../sim/types.ts';
import { isSmash } from './smash.ts';
import { JAMMED, dialsOn, noTime, shotsAt, withSpot, type Way } from './options.ts';
import { WINDY, windOf } from './wind.ts';
import { blurFor, dangerOf, lightOf, newField, newLight, takenBy, theirReach, traitsOf } from './read.ts';

/** The part of the screen a lesson points at. */
export type Spot = 'shots' | 'later' | 'power' | 'spin' | 'views' | 'turn' | 'coach' | 'menu';

/** What a guided match leaves out until the lesson with that name. */
export type Extra = 'danger' | 'power' | 'spin' | 'open' | 'them' | 'angle' | 'turn' | 'coach' | 'later' | Stop;

/** What is told while the ball is in the air, once: time stands still for it. `after` is what somebody new has to know first. */
export type Stop = 'swipe';
export const STOPS: Record<Stop, { title: string; text: string; after: readonly string[] }> = {
  swipe: { title: 'Swipe to move', text: 'Try it: up and you both go to the net, down and you both stay back, sideways and you swap. It holds until the point ends.', after: ['aim'] },
};

export interface Lesson {
  /** Remembered in the settings, so never rename one. */
  id: string;
  title: string;
  /** `{mate}` becomes the name of my partner, `{them}` that of the opponent who gets the ball. */
  text: string;
  /** What to say once it has been tried. */
  tried?: string;
  at?: Spot;
  fits: (x: Situation) => boolean;
  /** A shot that it says nothing true about. It waits for another one, also when it was already on its way. */
  not?: (shot: Shot) => boolean;
}

export interface Situation {
  rally: Rally;
  ways: readonly Way[];
  /** What the screen starts with. */
  choice: Choice;
  /** I may also let the ball go by and take it later inside the court. */
  later: boolean;
  /** A puzzle: one ball, no coach and no partner to get to know. */
  quiz: boolean;
}

const serving = (x: Situation): boolean => x.choice.shot === 'serve';
const playing = (x: Situation): boolean => !serving(x);
const dialled = (x: Situation): boolean => playing(x) && dialsOn(x.choice.shot);
/** From here a pair owns the net. */
const NET = 5;
/** What somebody has to stand out by, in points, before the menu says so. */
export const STANDS_OUT = 6;

const canPlay = (x: Situation, ...shots: Choice['shot'][]): boolean =>
  shots.every((s) => x.ways.find((w) => w.kind === x.choice.contact)!.shots.includes(s));

function theyHoldTheNet({ rally: r }: Situation): boolean {
  const first = teamOf(r.hitter) === 0 ? 2 : 0;
  return [first, first + 1].every((i) => Math.abs(r.bodies[i]!.y) < NET);
}

/** They can put this one away before it bounces. */
function easyForThem({ rally: r, choice }: Situation): boolean {
  const c = withSpot(r, choice);
  return dangerOf(takenBy(r, c, previewShot(r, c).flight)) !== '';
}

const reach = [newField(), newField()] as const;
const light = newLight();
/** There is green on their half: with some balls they get everywhere in time. */
function somethingOpen({ rally: r, choice }: Situation): boolean {
  theirReach(r, withSpot(r, choice), reach);
  return lightOf(reach[0], reach[1], blurFor(r.ctx.seats[r.hitter]!), facing(teamOf(r.hitter)), light).spot !== null;
}

/** Enough to be called wind in the forecast. */
function blowing({ rally: r }: Situation): boolean {
  const { windX: x, windY: y } = r.ctx.physics;
  return (windOf({ x, y }, facing(teamOf(r.hitter)))?.speed ?? 0) >= WINDY;
}

function someoneStandsOut({ rally: r }: Situation): boolean {
  const team = teamOf(r.hitter);
  const first = team === 0 ? 2 : 0;
  return [first, first + 1].some((seat) => traitsOf(r.ctx, team, seat, STANDS_OUT).length > 0);
}

/** In order: the first one that fits and is new is told. */
export const LESSONS: readonly Lesson[] = [
  {
    id: 'serve', title: 'You serve', fits: serving,
    text: 'Drag the yellow target to where you want it. The ball lands somewhere in the ring.',
    tried: 'Like that. Nine out of ten land in the ring, and what is striped red is out.',
  },
  {
    id: 'aim', title: 'This ball is yours', fits: playing,
    text: 'Time waits for you. Drag the yellow target to where you want it, then press Play.',
    tried: 'Like that. Nine out of ten land in the ring. Striped red is out, and on the net it is in the net.',
  },
  {
    id: 'shot', title: 'Other shots', at: 'shots', fits: (x) => playing(x) && shotsAt(x.ways).length > 1,
    text: 'Tap one to see what it is for. Each has its own path and its own ring.',
  },
  {
    id: 'danger', title: 'Too easy for them', fits: (x) => playing(x) && easyForThem(x),
    text: '{them} gets this one out of the air, at ease. Try another spot, or another shot.',
    tried: 'Now nobody gets it that easily. Check the ring too: is it still mostly in?',
  },
  {
    id: 'power', title: 'Power', at: 'power', fits: dialled,
    text: 'Slide it up for a faster ball. They get less time, and you get a bigger ring.',
    tried: 'You see it in the ring. The small mark is your usual swing.',
  },
  {
    // Not with a weak ball that hangs above the net: that is the one to take at once.
    id: 'later', title: 'You can wait', at: 'later', fits: (x) => playing(x) && x.later && !x.ways.some((w) => w.kind === Kind.Tap),
    text: 'Let it go by, and you hit it after the bounce or the glass. More time for you, and for them.',
  },
  {
    id: 'reflex', title: 'No time to swing', fits: (x) => playing(x) && noTime(x.rally.contacts[x.choice.contact]!),
    text: 'This close you can only block it. Straight back is the safest, or let it go to the glass.',
  },
  {
    id: 'jam', title: 'Hard at you', fits: (x) => playing(x) && x.rally.contacts[x.choice.contact]!.jam >= JAMMED,
    text: 'At your feet or body, a hard ball comes back high and loose: see the ring. Or let it go by.',
  },
  {
    // The bar of a smash has no slice, and two marks.
    id: 'spin', title: 'Spin', at: 'spin', fits: dialled, not: isSmash,
    text: 'Slice stays low, topspin jumps. More spin is harder to return, and harder to control.',
    tried: 'See the line after the bounce, and the ring. The small mark is your usual spin.',
  },
  {
    id: 'lob', title: 'Both at the net', at: 'shots', fits: (x) => playing(x) && canPlay(x, 'lob') && theyHoldTheNet(x),
    text: 'Nobody is behind them. A deep lob goes over their heads, and only that gives you time to come up.',
  },
  {
    id: 'high', title: 'A high ball', at: 'shots', fits: (x) => canPlay(x, 'smash', 'bandeja'),
    text: 'A smash wins the point or gives it away. A bandeja pins them back, for an easier next ball.',
  },
  {
    id: 'mate', title: 'You are one of two', fits: (x) => playing(x) && !x.quiz && x.rally.hits[partnerOf(x.rally.hitter)]! > 0,
    text: '{mate} plays the other balls, without asking. Time waits for you when you can hit one.',
  },
  {
    id: 'them', title: 'What they are like', at: 'menu', fits: (x) => playing(x) && !x.quiz && someoneStandsOut(x),
    text: 'In the menu you read what the others are known for, good or bad. Use it.',
  },
  {
    id: 'open', title: 'Green floor', fits: (x) => playing(x) && somethingOpen(x),
    text: 'That is where they arrive late, as far as you can tell. The brighter, the later.',
  },
  {
    id: 'wind', title: 'It blows', fits: (x) => playing(x) && blowing(x),
    text: 'The arrow at the top shows where to. Ring and paths count with it. High balls drift most.',
  },
  {
    id: 'angle', title: 'Look around', at: 'views', fits: playing,
    text: 'This button changes where you look from, such as from above or behind your head.',
  },
  {
    id: 'coach', title: 'Your coach', at: 'coach', fits: (x) => playing(x) && !x.quiz,
    text: 'Stuck? The whistle asks for the best shot. That works once in every match.',
  },
  {
    id: 'turn', title: 'See more depth', at: 'turn', fits: playing,
    text: 'Drag left or right along the bottom of the court to turn the camera. Anywhere else you aim.',
  },
];

/** Told outside a rally: the first time the match skips points, and the first analysis. */
export const ELSEWHERE = {
  skipped: 'The points in between play themselves, with you in them. You get the ones that matter most.',
  review: 'This judges what you chose, and not whether the ball went in. Tap a moment to see it on court.',
};

export const LESSON_IDS: readonly string[] = [...LESSONS.map((l) => l.id), ...Object.keys(STOPS), ...Object.keys(ELSEWHERE)];

/** What is told before the list of shots, and that list. */
const BEFORE_SHOTS = new Set(['serve', 'aim', 'shot', 'danger']);
export const lessonFor = (x: Situation, seen: readonly string[]): Lesson | undefined => {
  const l = LESSONS.find((q) => !seen.includes(q.id) && !q.not?.(x.choice.shot) && q.fits(x));
  // The list of shots comes before everything about one shot, also when my second ball can only be played one way: then that one is just played.
  return l && !seen.includes('shot') && !BEFORE_SHOTS.has(l.id) ? undefined : l;
};
