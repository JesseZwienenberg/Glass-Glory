/**
 * What the "?" on a screen says. Short, and only what somebody would ask there. The hint is also
 * shown by itself the first time the screen opens.
 */
import { SHELVES } from '../career/rackets.ts';
import { ON_COURT } from '../career/signatures.ts';
import { TRAIT_WORDS } from '../data/rackets.ts';
import { shotText } from '../data/shots.ts';
import type { Extra } from '../match/lessons.ts';
import type { Label } from '../match/review.ts';
import { Kind, type ContactKind } from '../sim/contact.ts';
import type { Shot } from '../sim/types.ts';

export type Topic = 'match' | 'review' | 'week' | 'team' | 'league' | 'me' | 'rackets' | 'signatures' | 'lineup' | 'day' | 'cup' | 'break' | 'special';

/** How something looks on court, drawn small in front of its name. */
export type Sign = 'ring' | 'out' | 'cut' | 'come' | 'open' | 'me' | 'stand' | 'wild' | 'turn';

/** The match has too much for one page. */
export const PARTS = { ball: 'This ball', court: 'Court', buttons: 'Buttons', match: 'Match' } as const;
export type Part = keyof typeof PARTS;

export interface Entry {
  name: string;
  text: string;
  sign?: Sign;
  /** The labels of the analysis it is about. */
  marks?: readonly Label[];
  part?: Part;
  /** The lesson that brings it on screen, in the first match of somebody new. */
  needs?: Extra;
}

export interface Help {
  title: string;
  hint?: string;
  entries: readonly Entry[];
}

/** When each shot is worth a thought. What it is called and what it does stands in `SHOT_TEXT`. */
const WHEN: Partial<Record<Shot, string>> = {
  return: 'The safe answer to a serve.',
  ground: 'For a ball at a nice height. Near the net a very soft one with slice is a drop shot.',
  chiquita: 'Against two at the net: they must play it up, and you come forward.',
  lob: 'Against two people at the net. Too short and they smash it.',
  bajada: 'When their lob comes high off your back glass.',
  boast: 'When the ball is already behind you.',
  sidewall: 'For a ball tight against it. Harder to aim, for you and then for them.',
  volley: 'Firm pushes them back, very soft drops it short.',
  bandeja: 'Against a lob. Deep and sliced, for an easier next ball.',
  vibora: 'Like the bandeja with more venom. Harder to control.',
  rulo: 'Across the court, firm, with spin: the fence sends it anywhere.',
  smash: 'For a short, high ball. From far back their glass makes it a gift.',
  drop: 'When they are both deep, and the ball is easy.',
  tweener: 'Back to the net, and straight over it.',
  front: 'Face to the net, racket from behind, and mostly for show.',
  tapout: 'A weak ball above the net. Close behind it is best.',
  touch: 'Nobody knows where it goes, but you may stay in the point.',
  hook: 'It counts once it has passed the net: it falls on their side.',
};
/** The same from outside the court. */
const WHEN_OUTSIDE: typeof WHEN = {
  ground: 'Hard to place, but nobody expects it.',
  drop: 'It counts: off the net it falls on their side, and only somebody who waits there gets it. But the post is close, and over the net the point is gone.',
  lob: 'You need the time: your half is open until you are back.',
};

/** And for one out there that still hangs above my head. */
const WHEN_HUNG: typeof WHEN = {
  ground: 'It wins more than a lob from there, but it has to fit through the gate.',
};

/** And for a ball that lies right in front of my own net. */
const WHEN_LOW: typeof WHEN = {
  drop: 'Aim away from them: it has to go up first, so they have a moment.',
  lob: 'It goes up nearly straight, so they have the time to get there.',
};

export const HELP: Record<Topic, Help> = {
  match: {
    title: 'How it works',
    entries: [
      { part: 'court', name: 'Yellow ring', sign: 'ring', text: 'Nine out of ten good balls land inside. It grows with power, a hard ball or tired legs.' },
      { part: 'court', name: 'Red stripes', sign: 'out', text: 'What is out. In the ring: too far, or for a serve on into the side fence. On the net: there it may stay in the net, and the brighter, the more often.' },
      { part: 'court', name: 'Yellow arrows on the fence', sign: 'wild', text: 'The fence sends your ball left or right, up or down, and nobody knows which. The more arrows, the further. Now and then it drops straight down.' },
      { part: 'court', needs: 'danger', name: 'Crossed circle', sign: 'cut', text: 'There they get your ball out of the air, at ease. Try another spot or another shot until it is gone.' },
      { part: 'buttons', needs: 'coach', name: 'Your signatures', text: 'Under the shots you read which ones matter for this ball: green helps, red is the price.' },
      { part: 'court', name: 'White line', sign: 'come', text: 'The ball on its way to you. The small yellow circle is where you hit it.' },
      { part: 'court', needs: 'open', name: 'Green floor', sign: 'open', text: 'They arrive late there, as far as you can tell. Your Reading decides how sharp you see it.' },
      { part: 'court', name: 'Orange ring', sign: 'me', text: 'You. Just after a swipe a dashed line shows where you go, and a white one where your partner goes.' },
      { part: 'court', name: 'Yellow circle on your side', sign: 'stand', text: 'Where you take their lob, when the outer ring meets the inner one. At the net: for a smash that flies back, or for a ball into your net from outside.' },
      { part: 'court', name: 'Yellow circle beside the court', sign: 'stand', text: 'Their ball left the court and still counts, so you run after it. Lob it back in, or hit it through the gate or into their net. Past the gate only the lob is left.' },
      { part: 'court', needs: 'open', name: 'They expect it', text: 'Opponents remember where you aim. The side you use least surprises them.' },
      { part: 'court', name: 'Wind', text: 'The arrow under the score shows where it blows to, seen from where you stand. Ring and paths already count with it. It turns when you change ends.' },
      { part: 'buttons', name: 'The list', text: 'What you can play from here. Pick one, then drag the target and set power and spin. You can also tap your target first. The bar with its name takes you back.' },
      { part: 'buttons', name: 'Safe', text: 'With this one they don\'t get an easy ball. It is seldom the best one.' },
      { part: 'buttons', needs: 'later', name: 'Let it bounce', text: 'You let the ball go by and hit it after the bounce or the glass. More time for you and for them. Do that with a really hard ball.' },
      { part: 'buttons', needs: 'power', name: 'Power', text: 'Harder gives them less time, and you a bigger ring. For a lob it is the height. The small mark is your usual swing.' },
      { part: 'buttons', needs: 'spin', name: 'Spin', text: 'Slice stays low, topspin jumps, side spin turns off the glass to your racket side. More is harder to control, above all on a fast ball.' },
      { part: 'buttons', needs: 'spin', name: 'Smash or kick', text: 'One shot, one bar. Flat, it is hard to dig out of the corner. With topspin it becomes a kick: it jumps off the glass and over the side, if you stand close to the net.' },
      { part: 'buttons', needs: 'spin', name: 'Safe or risky', text: 'Little power and spin nearly always goes in. The better you are at a shot, the less control a risky one costs.' },
      { part: 'buttons', needs: 'angle', name: 'Where you look from', text: 'From behind, low as on TV, behind your head, from above, or through your own eyes. Tap the button below the menu, also during the rally.' },
      { part: 'buttons', needs: 'turn', name: 'A little from the side', sign: 'turn', text: 'While time stands still, drag left or right along the bottom of the court to turn the camera. Pick the same view again to look straight.' },
      { part: 'buttons', needs: 'coach', name: 'Coach', text: 'The whistle asks for the best shot. Once in every match.' },
      { part: 'match', needs: 'swipe', name: 'Swipe up or down', text: 'While the ball flies, or before the serve. Up: you both jog to the net, ball by ball. Down: you both stay back. It holds until you swipe again or the point ends.' },
      { part: 'match', needs: 'swipe', name: 'Swipe sideways', text: 'You change sides, once there is time. Best while a ball pulls one of you across: then your partner covers the side that is free. Swipe again to change back.' },
      { part: 'match', needs: 'swipe', name: 'When to go up', text: 'After a deep lob, or a ball that gets past them, you both go up by yourselves. Swiping up every time wins nothing extra. When good players get to smash, stay back.' },
      { part: 'match', name: 'Without a swipe', text: 'You two go where good players would. A ball of your own you always fetch by yourself.' },
      { part: 'match', name: 'The round stick', text: 'Put your thumb on "Look" and move it to turn the camera a little during the rally. Let go and it swings back.' },
      { part: 'match', name: 'When time stands still', text: 'Only when you can hit the ball, and when you serve. The rest of the rally runs on.' },
      { part: 'match', name: 'No time to swing', text: 'A ball from close by can only be blocked, by them and by you. Straight back is safest, another corner is hard. A bandeja or víbora needs time, and a ball that drops.' },
      { part: 'match', name: 'A difficult ball', text: 'When it goes wrong it is not always out. Often you only just get it back, high over the net or as a short lob, and they can punish that. The same goes for them.' },
      { part: 'match', name: 'Your ball or not', text: 'Whoever can take it best plays it. You both run for your own balls by yourselves.' },
      { part: 'match', needs: 'them', name: 'What they are like', text: 'The menu says what the others are known for, good or bad, as far as you know. Keep the ball away from a "Huge smash".' },
      { part: 'match', name: 'Showing off', text: 'Whoever has very soft hands sometimes plays one through the legs or behind the back, you too. It is only for show: the ball does what you chose.' },
      { part: 'match', name: 'Points you don\'t play', text: 'A match has far more points than you would want to play. You get the ones that matter most, and the rest play themselves with the same four people.' },
      { part: 'match', name: 'Yellow points on the board', text: 'This point decides the game: a golden point or a star point. What happens at deuce and at one set all is up to you, under "Scoring" in the settings on the front page.' },
      { part: 'match', name: 'Watch again', text: 'After every point, over and over until you go back to the match. While the next point runs the button is at the top, and that point waits. "From the serve" shows it all.' },
      { part: 'match', name: 'Your own camera', text: 'In a replay, "Camera" lets you pick who films: TV, one of your views, or a free one. Drag over the court to turn it, pinch to zoom. You can also pause or slow it down.' },
      { part: 'match', name: 'Afterwards', text: 'The analysis shows which choices were good and which were not, and lets you try them again.' },
    ],
  },
  review: {
    title: 'The analysis',
    entries: [
      { name: 'Decisions', text: 'How close your choices came to the best ones, out of 100. Whether the ball went in makes no difference.' },
      { name: 'Luck', text: 'Points you won or lost beyond what the play deserved.' },
      { name: 'The line', text: 'Your chance to win the match, after every point. Slide over it to read it. Tap a dot to see that moment.' },
      { name: 'Watch again', text: 'The points you played, back on court. First the ones that are nicest to watch, and below them all the others. "Camera" lets you pick who films.' },
      { name: 'Brilliant', marks: ['Brilliant'], text: 'The best ball, and far better than the obvious one.' },
      { name: 'Best, good', marks: ['Best', 'Good'], text: 'Nothing was better, or hardly anything.' },
      { name: 'Inaccuracy, mistake, blunder', marks: ['Inaccuracy', 'Mistake', 'Blunder'], text: 'Another ball wins this point more often: a bit, clearly, or by a lot.' },
      { name: 'The percentage', text: 'What it cost of your chance to win the match. The same slip costs more in a point that matters.' },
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
      { name: 'Signatures', text: 'What makes you different from everybody else. One of three at every new level.' },
      { name: 'Rating', text: 'Lower is better. It only changes through results, and a narrow win against a weaker pair can earn nothing.' },
      { name: 'What you can do', text: 'This is your real strength. Training changes it, and your rating follows when you win.' },
    ],
  },
  rackets: {
    title: 'Rackets',
    hint: 'Every match earns a voucher, and a win earns two. The club shop turns them into rackets.',
    entries: [
      { name: 'Vouchers', text: 'One for every match, one more for a win. Going up and doing well in a tournament earn extra.' },
      { name: 'Power', text: `${TRAIT_WORDS.power.about} Worth most on a warm evening and to somebody who smashes a lot, less when it is cold or wet.` },
      { name: 'Control', text: `${TRAIT_WORDS.control.about} Worth most when it is dry: a wet face does not grip.` },
      { name: 'Sweet spot', text: `${TRAIT_WORDS.sweet.about} Worth most in wind, cold and rain.` },
      { name: 'The numbers', text: 'Compared with the loaner, which is zero on everything. On an average evening one step of each is worth about the same. Above a match you see what is left tonight.' },
      { name: 'Better rackets', text: `The shop has better ones from level ${SHELVES[2].level}, and the best from level ${SHELVES[3].level}.` },
      { name: 'Weights', text: 'They cost nothing. In the head for power, in the sides for a bigger sweet spot, in the grip for control. Move them before any match.' },
      { name: 'Workshop', text: 'Three jobs per racket, for good. The same job twice at most.' },
    ],
  },
  signatures: {
    title: 'Signatures',
    hint: 'A signature changes how you play, and it always costs something. These three are worth about the same to you: choose how you want to play.',
    entries: [
      { name: 'A new level', text: 'Every time you reach a new level you choose one of three. It is yours for good. What you leave may come back later, but not often.' },
      { name: `${ON_COURT} on court`, text: `You can own more, but no more than ${ON_COURT} come along. Change them before any match, for free.` },
      { name: 'Leans on', text: 'Every signature leans on one skill. It brings more if that stands out in your game more than in most, and less if it is a weak spot. The price stays the same.' },
      { name: 'The numbers', text: 'Measured in your own hands: with this signature, and as you play now.' },
      { name: 'In the match', text: 'When a signature matters for the ball in front of you, you read it under the shots.' },
    ],
  },
  lineup: {
    title: 'The line-up',
    hint: 'Tap one of ours, then another, and they change places. Match 1 is against their best pair.',
    entries: [
      { name: 'The day', text: 'Three matches, and two win the day. You may give one away to win the other two.' },
      { name: 'The range', text: 'Where our chance to win probably is. Scouting makes it narrower.' },
      { name: 'Tap a match', text: 'For the plan, both pairs and what may decide it.' },
      { name: 'Your racket', text: 'Under your own match, once you have more than one. Choose it for the evening and for who you are.' },
      { name: 'Your signatures', text: `Under your own match as well. Take the ${ON_COURT} that fit the evening and the pair on the other side.` },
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

/** What there is to know about a serve. */
export const SERVE_HELP: readonly Entry[] = [
  { name: 'Aim', text: 'Drag the target anywhere in the box. At their body is safest. Close to the middle line, or wide against the side glass, is harder to return and out more often.' },
  { name: 'Second serve', text: 'The first may miss. If the second one misses as well, the point is gone.' },
];

/** What a shot is, and when it is worth a thought. */
export const shotLine = (s: Shot, contact: ContactKind = Kind.Ground, foot = false, slam = false): string => `${shotText(s, contact, foot, slam).note}. ${(contact === Kind.Outside && slam && WHEN_HUNG[s] ? WHEN_HUNG : contact === Kind.Outside ? WHEN_OUTSIDE : foot ? WHEN_LOW : WHEN)[s] ?? ''}`;

/** What the "?" says about the shots on screen. */
export const shotHelp = (shots: readonly Shot[], contact: ContactKind, foot = false, slam = false): Entry[] =>
  shots.map((s) => ({ name: shotText(s, contact, foot, slam).name, text: shotLine(s, contact, foot, slam) }));

/** Hints that belong to one part of a screen. */
export const PART_HINTS = {
  bench: 'From the bench you see the points that matter, and once or twice they look at you for help.',
  scout: 'New: Scout. You spend the week watching the next opponents, and their weak spots stand in the line-up.',
  together: 'New: Together. A week with one team-mate, so you no longer both leave the ball in the middle.',
} as const;
