/**
 * What there is to learn about a match, one thing at a time. A lesson waits for a ball that shows
 * what it is about, so it works in every match and with every version of the engine.
 */
import { facing, partnerOf, teamOf } from '../sim/court.ts';
import { previewShot } from '../sim/preview.ts';
import type { Choice, Rally } from '../sim/rally.ts';
import { JAMMED, dialsOn, shotsAt, withSpot, type Way } from './options.ts';
import { WINDY, windOf } from './wind.ts';
import { blurFor, dangerOf, lightOf, newField, newLight, takenBy, theirReach, traitsOf } from './read.ts';

/** The part of the screen a lesson points at. */
export type Spot = 'shots' | 'later' | 'power' | 'spin' | 'views' | 'turn' | 'coach' | 'menu';

/** What a guided match leaves out until the lesson with that name. */
export type Extra = 'danger' | 'power' | 'spin' | 'open' | 'them' | 'angle' | 'turn' | 'coach' | 'later' | Stop;

/** What is told while the ball is in the air, once: time stands still for it. `after` is what somebody new has to know first. */
export type Stop = 'steer' | 'sticks' | 'fetch' | 'under' | 'outside';
export const STOPS: Record<Stop, { title: string; text: string; after: readonly string[] }> = {
  steer: { title: 'Now you run', text: 'Put your thumb anywhere and push, and you run that way. Or tap a place. Do nothing, and you find your own way.', after: ['aim'] },
  sticks: { title: 'Two joysticks', text: 'Left to run, right to turn the camera a little. Leave the left one alone and you walk by yourself, but slowly.', after: ['aim'] },
  fetch: { title: 'Your ball', text: 'You set off for it by yourself, to the yellow ring. Push that way, or do nothing. Push another way, and you go there.', after: ['aim'] },
  under: { title: 'A lob', text: 'Stand in the yellow circle for an overhead: push that way, or do nothing. The ball is there when the rings meet.', after: ['aim'] },
  outside: { title: 'Por tres', text: 'This one leaves over the side, and you may go after it. Run out beside the net: push that way, or do nothing.', after: ['aim'] },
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
    id: 'shot', title: 'Other shots', at: 'shots', fits: (x) => playing(x) && shotsAt(x.ways).shots.length > 1,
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
    tried: 'You see it in the ring. In the middle is your usual swing.',
  },
  {
    id: 'later', title: 'You can wait', at: 'later', fits: (x) => playing(x) && x.later,
    text: 'Let it go by, and you hit it after the bounce or the glass. More time for you, and for them.',
  },
  {
    id: 'jam', title: 'Hard at you', fits: (x) => playing(x) && x.rally.contacts[x.choice.contact]!.jam >= JAMMED,
    text: 'At your feet or body, a hard ball comes back high and loose: see the ring. Or let it go by.',
  },
  {
    id: 'spin', title: 'Spin', at: 'spin', fits: dialled,
    text: 'Slice stays low, topspin jumps. More spin is harder to return, and harder to control.',
    tried: 'See the line after the bounce, and the ring. The small mark is your usual spin.',
  },
  {
    id: 'lob', title: 'Both at the net', at: 'shots', fits: (x) => playing(x) && canPlay(x, 'lob') && theyHoldTheNet(x),
    text: 'So nobody is behind them. A deep lob goes over their heads, and only then you have time to come forward.',
  },
  {
    id: 'high', title: 'A high ball', at: 'shots', fits: (x) => canPlay(x, 'smash', 'bandeja'),
    text: 'A smash wins the point or gives it away. A bandeja is calmer, and keeps you at the net.',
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

export const lessonFor = (x: Situation, seen: readonly string[]): Lesson | undefined =>
  LESSONS.find((l) => !seen.includes(l.id) && l.fits(x));
