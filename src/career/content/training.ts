import type { Attribute } from '../../sim/types.ts';
import type { Effect, Session } from '../types.ts';

export interface SessionSpec {
  label: string;
  /** Where it goes on the screen. */
  group: 'body' | 'head' | 'net' | 'back';
  about: string;
  /** Share of a full training per attribute. The first is what it is for. */
  trains: readonly (readonly [Attribute, number])[];
  /** Fatigue it leaves behind. */
  load: number;
  after: readonly string[];
}

export const SESSION_SPECS: Record<Session, SessionSpec> = {
  legs: {
    label: 'Sprints', group: 'body', about: 'Short runs, quick turns. Speed.', load: 0.22,
    trains: [['speed', 1], ['stamina', 0.35]],
    after: ['The stairs at home were a problem.', 'You ran from cone to cone until the cones looked tired.'],
  },
  endurance: {
    label: 'Long rallies', group: 'body', about: 'Fifty balls without a miss, again and again. Stamina.', load: 0.2,
    trains: [['stamina', 1], ['ground', 0.35]],
    after: ['Nobody missed. That was the problem.', 'You counted to fifty eleven times.'],
  },
  reading: {
    label: 'Video evening', group: 'head', about: 'Watch, pause, guess where it goes. Reading: you see sharper where they are open.', load: 0.03,
    trains: [['anticipation', 1], ['touch', 0.15]],
    after: ['Pause. Guess. Wrong. Pause. Guess. Right.', 'You now see the lob coming on television too.'],
  },
  nerves: {
    label: 'Pressure games', group: 'head', about: 'Every point is match point, and the loser buys drinks. Nerves.', load: 0.08,
    trains: [['composure', 1], ['serve', 0.2]],
    after: ['It cost you four drinks and taught you something.', 'Your hands stayed quiet at 9-9. Mostly.'],
  },
  volley: {
    label: 'Volleys', group: 'net', about: 'Two metres from the net, no time to think.', load: 0.14,
    trains: [['net', 1], ['anticipation', 0.2]],
    after: ['Three hundred volleys and one bruise.', 'You stopped swinging and started blocking.'],
  },
  overhead: {
    label: 'Bandeja and víbora', group: 'net', about: 'Keep the net without smashing. Overheads with spin.', load: 0.16,
    trains: [['overhead', 1], ['net', 0.2]],
    after: ['The ball hissed once. You heard it.', 'Side on, high elbow, no hurry.'],
  },
  smash: {
    label: 'Smashes', group: 'net', about: 'Hit it hard, and hit it in. Smash.', load: 0.18,
    trains: [['smash', 1], ['overhead', 0.15]],
    after: ['Two balls are still on the roof.', 'It left the court four times, twice on purpose.'],
  },
  touch: {
    label: 'Soft hands', group: 'net', about: 'Chiquitas, drops and everything gentle. Touch.', load: 0.1,
    trains: [['touch', 1], ['net', 0.15]],
    after: ['The ball died on the net cord and you did not say sorry.', 'Less grip, more feeling.'],
  },
  lob: {
    label: 'Lobs', group: 'back', about: 'High, deep and away from the smasher. Lob.', load: 0.12,
    trains: [['lob', 1], ['touch', 0.15]],
    after: ['The trainer stood on a chair and still could not reach it.', 'Up, over, down in the corner.'],
  },
  glass: {
    label: 'Back glass', group: 'back', about: 'Let it pass, wait, play. Glass defence.', load: 0.14,
    trains: [['glass', 1], ['anticipation', 0.2]],
    after: ['Waiting is a skill. You waited all evening.', 'The glass gives the ball back. You believe it now.'],
  },
  drive: {
    label: 'Groundstrokes', group: 'back', about: 'Low and through the middle. Drives from the back.', load: 0.14,
    trains: [['ground', 1], ['serve', 0.15]],
    after: ['Low over the net, two hundred times.', 'The net got hit less often than you did.'],
  },
  serve: {
    label: 'Serve and return', group: 'back', about: 'The two shots nobody practises. Serve and return.', load: 0.1,
    trains: [['serve', 1], ['ground', 0.2]],
    after: ['A bucket of serves, then another bucket.', 'The one into the side glass is starting to work.'],
  },
};

/** A tempting offer that comes by now and then. The effects are applied as they are. */
export interface Special {
  id: string;
  title: string;
  text: string;
  /** The other side of the bargain. Always say it. */
  catch: string;
  /** Like a session, but usually more than a full one. */
  trains: readonly (readonly [Attribute, number])[];
  load: number;
  effects: readonly Effect[];
}

export const SPECIALS: readonly Special[] = [
  {
    id: 'smashClinic', title: 'Smash clinic', load: 0.45, effects: [],
    text: 'A former pro is in town for one evening of nothing but smashes.',
    catch: 'Your arm will feel it on match day.',
    trains: [['smash', 2.4]],
  },
  {
    id: 'bootcamp', title: 'Boot camp in the dunes', load: 0.6, effects: [{ kind: 'mood', who: 'me', by: -0.1 }],
    text: 'Sand, hills and a man with a whistle.',
    catch: 'You will arrive at the match day empty.',
    trains: [['speed', 1.7], ['stamina', 1.5]],
  },
  {
    id: 'privateLesson', title: 'Private lesson', load: 0.14, effects: [{ kind: 'mood', who: 'everybody', by: -0.08 }],
    text: 'The trainer has an hour just for you, on the back glass.',
    catch: 'It is the hour the whole team wanted.',
    trains: [['glass', 2]],
  },
  {
    id: 'newRacket', title: 'Rebuild your víbora', load: 0.18, effects: [{ kind: 'form', who: 'me', by: -0.6 }],
    text: 'New grip, new swing, new shot. The trainer promises it is worth it.',
    catch: 'It feels terrible at first. Your form will suffer for a few weeks.',
    trains: [['overhead', 2.6]],
  },
  {
    id: 'mentalCoach', title: 'A morning with the mental coach', load: 0, effects: [{ kind: 'form', who: 'me', by: -0.25 }],
    text: 'Breathe in, breathe out, and talk about that tiebreak.',
    catch: 'You will think about your swing all week, and thinking does not help a swing.',
    trains: [['composure', 2.2]],
  },
  {
    id: 'oldMaster', title: 'The old man at court 4', load: 0.05, effects: [{ kind: 'bond', by: -0.05 }],
    text: 'Seventy-three years old, never runs, never loses. He will show you how.',
    catch: 'He plays at another club, and here they will hear about it.',
    trains: [['touch', 1.5], ['anticipation', 1]],
  },
  {
    id: 'marathon', title: 'Twelve-hour padel for charity', load: 0.5, effects: [{ kind: 'mood', who: 'everybody', by: 0.12 }],
    text: 'The whole team joins in. There will be soup.',
    catch: 'Twelve hours is twelve hours.',
    trains: [['stamina', 1.6], ['ground', 0.5]],
  },
  {
    id: 'lobMachine', title: 'The ball machine is free', load: 0.3, effects: [{ kind: 'form', who: 'me', by: -0.2 }],
    text: 'Four hundred lobs, no small talk.',
    catch: 'Four hundred times the same ball makes you slow to see a different one.',
    trains: [['lob', 2.2]],
  },
  {
    id: 'strongPair', title: 'Fill in for a stronger team', load: 0.3, effects: [{ kind: 'mood', who: 'everybody', by: -0.12 }],
    text: 'Two levels up they need a fourth player for training.',
    catch: 'Your own team trains with three people that evening, and will mention it.',
    trains: [['net', 1.3], ['anticipation', 1], ['serve', 0.5]],
  },
  {
    id: 'tennis', title: 'Back to tennis for a night', load: 0.2, effects: [{ kind: 'form', who: 'me', by: -0.35 }],
    text: 'A friend needs a partner. Big swings, no walls.',
    catch: 'Big swings, no walls. It takes a while to get rid of them.',
    trains: [['ground', 1.6], ['serve', 1.1]],
  },
];

export const REST_LINES = ['You did nothing, and you did it well.', 'Sofa, pasta, early night.', 'Your racket had a lie-in.'] as const;
export const SCOUT_LINES = [
  'You sat in the stands with a notebook and a coffee. Subtle it was not.',
  'You watched two of their matches. They waved.',
  'Pages of notes, one of them useful.',
] as const;
export const PRACTISE_LINES = [
  'You and {name} agreed who takes the middle. Three times.',
  '{name} calls the ball a little earlier now.',
  'An hour on court with {name}, an hour in the bar. Both helped.',
] as const;
