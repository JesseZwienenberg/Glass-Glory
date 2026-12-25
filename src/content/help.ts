/**
 * What the "?" on a screen says. Short, and only what somebody would ask there. The hint is also
 * shown by itself the first time the screen opens.
 */
import { SHOT_TEXT } from '../data/shots.ts';
import type { Shot } from '../sim/types.ts';

export type Topic = 'match' | 'week' | 'team' | 'league' | 'me' | 'lineup' | 'day' | 'cup' | 'break' | 'special';

/** How something looks on court, drawn small in front of its name. */
export type Sign = 'ring' | 'out' | 'open' | 'run' | 'weak';

export interface Entry {
  name: string;
  text: string;
  sign?: Sign;
}

export interface Help {
  title: string;
  hint?: string;
  entries: readonly Entry[];
}

/** When each shot is worth a thought. What it is called and what it does stands in `SHOT_TEXT`. */
const WHEN: Partial<Record<Shot, string>> = {
  ground: 'For a ball at a nice height, with time to swing.',
  chiquita: 'Against two people at the net. They have to play it up, and you come forward.',
  lob: 'Against two people at the net. Too short and they smash it.',
  bajada: 'When their lob comes high off your back glass.',
  boast: 'When the ball is already behind you.',
  volley: 'At the net, when the ball is not too low.',
  block: 'At the net, against a ball that comes in hard.',
  bandeja: 'Against a lob, when you want to stay at the net.',
  vibora: 'Like the bandeja with more venom. Harder to control.',
  smash: 'For a short, high ball. From far back it comes off their glass as a gift.',
  kick: 'For a short, high ball, when your smash is good enough to clear the fence.',
  drop: 'When they are both deep, and the ball is easy.',
};

export const HELP: Record<Topic, Help> = {
  match: {
    title: 'How it works',
    entries: [
      { name: 'Yellow ring', sign: 'ring', text: 'Nine out of ten balls land inside. It grows with power, a hard ball or tired legs.' },
      { name: 'Red stripes', sign: 'out', text: 'The part of the ring that is out. The label says how often you keep it in.' },
      { name: 'Green floor', sign: 'open', text: 'They arrive late there, as far as you can tell. Train Reading to see it sharper.' },
      { name: 'Orange line', sign: 'run', text: 'Your run after the shot. Dashed is where you come too late. Drag its end to stand elsewhere.' },
      { name: 'Red floor', sign: 'weak', text: 'What you and your partner leave open. You see it while you choose where to stand.' },
      { name: 'Your ball or not', text: 'Your partner plays their own balls. Time stops only when the ball comes to you, and sometimes to let you move.' },
      { name: 'Points you don\'t play', text: 'A match has far more points than you would want to play. You get the ones that matter most, and the rest play themselves with the same four people.' },
      { name: 'They expect it', text: 'Opponents remember where you aim. The side you use least surprises them.' },
    ],
  },
  week: {
    title: 'The week',
    hint: 'One thing a week. Green is what you would learn. Tired legs learn less and play worse.',
    entries: [
      { name: 'Training', text: 'What you keep working on grows faster than something new every week.' },
      { name: 'Rest', text: 'The only thing that really gets your legs fresh. One week in three or four is about right.' },
      { name: 'Scout', text: 'Shows what the next opponents can and cannot do, before you make the line-up.' },
      { name: 'Together', text: 'Practise with a team-mate. Pairs who know each other leave fewer balls in the middle.' },
    ],
  },
  team: {
    title: 'The team',
    hint: 'A lower rating is a stronger player. The bar shows how well you know each other.',
    entries: [
      { name: 'L and R', text: 'The side somebody likes to play on. On the other side they are a little weaker.' },
      { name: 'Moods', text: 'People want to play, and to win. Whoever sits out too often may leave.' },
    ],
  },
  league: {
    title: 'The league',
    entries: [
      { name: 'Points', text: 'One for every match your team wins, and one more for winning the day.' },
      { name: 'Up and down', text: 'Six teams, five match days. The first goes up, the last goes down.' },
      { name: 'After that', text: 'A tournament weekend, then the break, and a new competition. Four times a year.' },
    ],
  },
  me: {
    title: 'You',
    entries: [
      { name: 'Rating', text: 'Lower is better. It only changes through results, and a narrow win against a weaker pair can earn nothing.' },
      { name: 'What you can do', text: 'This is your real strength. Training changes it, and your rating follows when you win.' },
    ],
  },
  lineup: {
    title: 'The line-up',
    hint: 'Tap one of ours, then another, and they change places. Match 1 is against their best pair.',
    entries: [
      { name: 'The day', text: 'Three matches, and two win the day. You may give one away to win the other two.' },
      { name: 'The range', text: 'Where our chance to win probably is. Scouting makes it narrower.' },
      { name: 'Tap a match', text: 'For the plan, both pairs and what may decide it.' },
      { name: 'Exclamation mark', text: 'Somebody wants something. You decide, and they remember.' },
    ],
  },
  day: {
    title: 'Match day',
    entries: [
      { name: 'Your match', text: 'You can leave it at any moment and go on later.' },
      { name: 'The bench', text: 'Watch the others and shout something when they look at you, or just take the result.' },
    ],
  },
  cup: {
    title: 'The tournament',
    entries: [
      { name: 'Eight pairs', text: 'Lose once and you are out. Win three times and it is yours.' },
      { name: 'Your partner', text: 'Somebody from your team, or a stronger stranger you have never played with.' },
      { name: 'Legs', text: 'Whatever you run today, you feel in the next round.' },
    ],
  },
  break: {
    title: 'The break',
    entries: [
      { name: 'Offers', text: 'A better team teaches you more. Staying makes people happier, and you learn faster where you feel at home.' },
      { name: 'New people', text: 'Everybody has something good and something that you find out later.' },
    ],
  },
  special: {
    title: 'Friday night',
    entries: [{ name: 'One match', text: 'Outside the league, with a partner of your choice. It does count for your rating.' }],
  },
};

/** What the "?" says about the shots on screen. */
export const shotHelp = (shots: readonly Shot[]): Entry[] =>
  shots.flatMap((s) => (WHEN[s] ? [{ name: SHOT_TEXT[s].name, text: `${SHOT_TEXT[s].note}. ${WHEN[s]}` }] : []));

/** Hints that belong to one part of a screen. */
export const PART_HINTS = {
  bench: 'From the bench you see the points that matter, and once or twice they look at you for help.',
  scout: 'New: Scout. You spend the week watching the next opponents, and their weak spots stand in the line-up.',
  together: 'New: Together. A week with one team-mate, so you no longer both leave the ball in the middle.',
} as const;
