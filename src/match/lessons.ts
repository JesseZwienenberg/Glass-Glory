/**
 * What there is to learn about a match, one thing at a time. A lesson waits for a ball that shows
 * what it is about, so it works in every match and with every version of the engine.
 */
import { Kind } from '../sim/contact.ts';
import { facing, partnerOf, teamOf } from '../sim/court.ts';
import { previewShot } from '../sim/preview.ts';
import type { Choice, Rally } from '../sim/rally.ts';
import { withSpot, type Way } from './options.ts';
import { WINDY, windOf } from './wind.ts';
import { blurFor, dangerOf, lightOf, newField, newLight, takenBy, theirReach, traitsOf } from './read.ts';

/** The part of the screen a lesson points at. */
export type Spot = 'shots' | 'when' | 'follow' | 'power' | 'slice' | 'views' | 'coach';

/** What a guided match leaves out until the lesson with that name. */
export type Extra = 'follow' | 'danger' | 'glass' | 'power' | 'slice' | 'open' | 'run' | 'them' | 'angle' | 'coach';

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
  /** The view shows my own half, so my run can be seen and dragged. */
  floor: boolean;
  /** A puzzle: one ball, no coach and no partner to get to know. */
  quiz: boolean;
}

const serving = (x: Situation): boolean => x.choice.shot === 'serve';
const playing = (x: Situation): boolean => !serving(x);
/** From here a pair owns the net. */
const NET = 5;
/** What somebody has to stand out by, in points, before it is written under their name. */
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

/** Far enough to see it as a line. */
function runsSomewhere({ rally: r, choice }: Situation): boolean {
  const { x, y } = r.contacts[choice.contact]!;
  const { px, py } = withSpot(r, choice);
  return Math.hypot(px - x, py - y) > 1;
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
    text: 'Drag the yellow target to where you want it, then press Serve. The ball lands somewhere in the ring.',
    tried: 'Like that. Close to a line it goes out more often: the label says how often it is in.',
  },
  {
    id: 'follow', title: 'After the serve', at: 'follow', fits: serving,
    text: 'You can run to the net or stay back. Most points are won at the net.',
  },
  {
    id: 'aim', title: 'This ball is yours', fits: playing,
    text: 'Time waits for you. Drag the yellow target to where you want it, then press Play.',
    tried: 'Like that. The bigger the ring, the wilder the shot.',
  },
  {
    id: 'shot', title: 'Other shots', at: 'shots', fits: playing,
    text: 'Tap one to see what it is for. Each has its own path and its own ring.',
  },
  {
    id: 'danger', title: 'Too easy for them', fits: (x) => playing(x) && easyForThem(x),
    text: '{them} gets this one out of the air, at ease. Try another spot, or another shot.',
    tried: 'Now nobody gets it that easily. Check the ring too: is it still mostly in?',
  },
  {
    id: 'power', title: 'Power', at: 'power', fits: playing,
    text: 'Slide it up for a faster ball. They get less time, and you get a bigger ring.',
    tried: 'You see it in the ring. In the middle is your usual swing.',
  },
  {
    id: 'slice', title: 'Slice', at: 'slice', fits: (x) => x.choice.shot === 'volley',
    text: 'More slice keeps your volley low off their glass. It costs control, most of all against a fast ball.',
    tried: 'Look at the line after the bounce, and at the ring. The small mark is your usual slice.',
  },
  {
    id: 'lob', title: 'Both at the net', at: 'shots', fits: (x) => playing(x) && canPlay(x, 'lob') && theyHoldTheNet(x),
    text: 'So nobody is behind them. A lob goes over their heads and gives you time to come forward.',
  },
  {
    id: 'glass', title: 'Let it pass', at: 'when', fits: (x) => x.choice.contact === Kind.Glass && x.ways.length > 1,
    text: 'The top row is for when you hit it. Off the glass the ball is slower. Compare the rings.',
    tried: 'Earlier gives them less time. Later gives you more.',
  },
  {
    id: 'high', title: 'A high ball', at: 'shots', fits: (x) => canPlay(x, 'smash', 'bandeja'),
    text: 'A smash wins the point or gives it away. A bandeja is calmer, and keeps you at the net.',
  },
  {
    id: 'mate', title: 'You are one of two', fits: (x) => playing(x) && !x.quiz && x.rally.hits[partnerOf(x.rally.hitter)]! > 0,
    text: '{mate} plays the other balls, without asking. Time stops when the ball is yours.',
  },
  {
    id: 'open', title: 'Green floor', fits: (x) => playing(x) && somethingOpen(x),
    text: 'That is where they arrive late, as far as you can tell. The brighter, the later.',
  },
  {
    id: 'run', title: 'Where you go next', fits: (x) => playing(x) && x.floor && runsSomewhere(x),
    text: 'The orange line is your run after this shot. Drag its end to stand somewhere else.',
    tried: 'Red is floor the two of you leave open. Some of it always is.',
  },
  {
    id: 'them', title: 'What they are like', fits: (x) => playing(x) && !x.quiz && someoneStandsOut(x),
    text: 'Under a name stands what that player is known for, good or bad. Use it.',
  },
  {
    id: 'wind', title: 'It blows', fits: (x) => playing(x) && blowing(x),
    text: 'The arrow at the top shows where to. Ring and paths count with it. High balls drift most.',
  },
  {
    id: 'angle', title: 'Look around', at: 'views', fits: playing,
    text: 'These buttons change where you look from, such as from above or behind your head.',
  },
  {
    id: 'coach', title: 'Your coach', at: 'coach', fits: (x) => playing(x) && !x.quiz,
    text: 'Stuck? The whistle asks for the best shot. That works once in every match.',
  },
  {
    id: 'turn', title: 'See more depth', at: 'views', fits: playing,
    text: 'Swipe left or right over the court to turn the camera. Tap its button again to look straight.',
  },
];

/** Told outside a decision: the first time I may only move, the match skips points, and the first analysis. */
export const ELSEWHERE = {
  stand: '{mate} plays again, so you can move. Drag the orange spot. Red is what you leave open.',
  skipped: 'The points in between play themselves, with you in them. You get the ones that matter most.',
  review: 'This judges what you chose, and not whether the ball went in. Tap a moment to see it on court.',
};

export const LESSON_IDS: readonly string[] = [...LESSONS.map((l) => l.id), ...Object.keys(ELSEWHERE)];

export const lessonFor = (x: Situation, seen: readonly string[]): Lesson | undefined =>
  LESSONS.find((l) => !seen.includes(l.id) && l.fits(x));
