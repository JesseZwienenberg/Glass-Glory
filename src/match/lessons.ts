/**
 * What there is to learn about a match, one thing at a time. A lesson waits for a ball that shows
 * what it is about, so it works in every match and with every version of the engine.
 */
import { Kind } from '../sim/contact.ts';
import { partnerOf, teamOf } from '../sim/court.ts';
import type { Choice, Rally } from '../sim/rally.ts';
import type { Way } from './options.ts';

/** The part of the screen a lesson points at. */
export type Spot = 'shots' | 'when' | 'follow' | 'power' | 'views' | 'coach';

export interface Lesson {
  /** Remembered in the settings, so never rename one. */
  id: string;
  title: string;
  /** `{mate}` becomes the name of my partner. */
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

const canPlay = (x: Situation, ...shots: Choice['shot'][]): boolean =>
  shots.every((s) => x.ways.find((w) => w.kind === x.choice.contact)!.shots.includes(s));

function theyHoldTheNet({ rally: r }: Situation): boolean {
  const first = teamOf(r.hitter) === 0 ? 2 : 0;
  return [first, first + 1].every((i) => Math.abs(r.bodies[i]!.y) < NET);
}

/** In order: the first one that fits and is new is told. */
export const LESSONS: readonly Lesson[] = [
  {
    id: 'serve', title: 'You serve', at: 'shots', fits: serving,
    text: 'Choose where it goes and press Serve. The ball lands somewhere in the yellow ring.',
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
    text: 'Tap another shot to see what it does. This ball is not right for the ones crossed out.',
    tried: 'Every shot has its own path and its own ring.',
  },
  {
    id: 'power', title: 'Power', at: 'power', fits: playing,
    text: 'Slide it up for a faster ball. They get less time, and you get a bigger ring.',
    tried: 'You see it in the ring. In the middle is your usual swing.',
  },
  {
    id: 'lob', title: 'Both at the net', at: 'shots', fits: (x) => playing(x) && canPlay(x, 'lob') && theyHoldTheNet(x),
    text: 'So nobody is behind them. A lob goes over their heads and gives you time to come forward.',
  },
  {
    id: 'glass', title: 'Let it pass', at: 'when', fits: (x) => x.choice.contact === Kind.Glass && x.ways.length > 1,
    text: 'Off the glass the ball is slower, and easier to play. The top row is for when you hit it.',
  },
  {
    id: 'high', title: 'A high ball', at: 'shots', fits: (x) => canPlay(x, 'smash', 'bandeja'),
    text: 'A smash wins the point or gives it away. A bandeja is calmer, and keeps you at the net.',
  },
  {
    id: 'mate', title: 'You are one of two', fits: (x) => playing(x) && !x.quiz && x.rally.hits[partnerOf(x.rally.hitter)]! > 0,
    text: '{mate} plays the other balls, without asking. Time only stops when the ball is yours.',
  },
  {
    id: 'open', title: 'Green floor', fits: playing,
    text: 'That is where they arrive late, as far as you can tell. Train Reading to see it sharper.',
  },
  {
    id: 'run', title: 'Where you go next', fits: (x) => playing(x) && x.floor,
    text: 'The orange line is your run after this shot. Drag its end to stand somewhere else.',
    tried: 'Red is floor the two of you leave open. Some of it always is.',
  },
  {
    id: 'angle', title: 'Look around', at: 'views', fits: playing,
    text: 'These buttons change where you look from, such as from above or behind your head.',
  },
  {
    id: 'coach', title: 'Your coach', at: 'coach', fits: (x) => playing(x) && !x.quiz,
    text: 'Stuck? The whistle asks for the best shot. That works once in every match.',
  },
];

/** Told outside a decision: the first time the match skips points, and the first analysis. */
export const ELSEWHERE = {
  skipped: 'The points in between play themselves, with you in them. You get the ones that matter most.',
  review: 'This judges what you chose, and not whether the ball went in. Tap a moment to see it on court.',
};

export const LESSON_IDS: readonly string[] = [...LESSONS.map((l) => l.id), ...Object.keys(ELSEWHERE)];

export const lessonFor = (x: Situation, seen: readonly string[]): Lesson | undefined =>
  LESSONS.find((l) => !seen.includes(l.id) && l.fits(x));
