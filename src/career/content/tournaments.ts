/** Everything the tournament weekend says. `{name}` is a first name, `{side}` the side they like. */
import type { Breather, CupResult, Season } from '../types.ts';

export const TOURNAMENT_NAMES: Record<Season, readonly string[]> = {
  winter: ['The Pea Soup Open', 'The Frozen Glass', 'The Oliebollen Cup', 'The Thermal Underwear Trophy'],
  spring: ['The Tulip Trophy', 'The Spring Cleaning', 'The First Terrace Open', 'The Hay Fever Classic'],
  summer: ['The Sunburn Open', 'The Barbecue Bowl', 'The Longest Day', 'The Warm Beer Invitational'],
  autumn: ['The Wet Leaves Cup', 'The Raincoat Open', 'The Mushroom Trophy', 'The Early Dark'],
};

export const ROUND_NAMES = ['Quarter-final', 'Semi-final', 'Final'] as const;

/** Why somebody is a good idea. Every line is true when it is said. */
export const PARTNER_PITCH = {
  /** From outside, and stronger than every team-mate who is free. */
  star: [
    'Better than anybody in your team. {name} is between partners.', 'Stronger than all your team-mates, and free this weekend.',
    'None of your own people is this good. {name} heard you hit a decent lob.', 'The best player who would say yes to you. By some distance.',
    'Would be the first name on the sheet in your team. Is not in your team.', '{name} wants to win this thing and is looking for company.',
  ],
  /** From outside, and better on their side than anybody you have there. */
  missing: [
    'Better on the {side} than anybody your team has free.', 'Your team is short of a good {side}-side player. Here is one.',
    'Plays the {side} the way your team wishes somebody did.', 'A real {side}-side player. Your own team is still looking for one this good.',
    'The {side} side is where your team has a hole, and where {name} lives.',
  ],
  /** `{n}` matches together, `{w}` of them won. */
  together: [
    '{n} matches together, {w} of them won. You know what you get.', 'You have won {w} of your {n} matches together.',
    '{w} wins in {n} matches side by side. The numbers speak for themselves, more or less.', 'You have shared a court {n} times, and won {w} times.',
    'Match {n} together is behind you. {w} of them ended well.',
  ],
  settled: [
    'You know each other well by now. That saves a lot of shouting.', 'You two hardly need words any more.',
    'You both know who takes the middle. That is rare.', 'No introductions needed, and no beer mat either.',
  ],
  stronger: [
    'Clearly better than you, and asked anyway.', 'A better player than you. {name} did not even bring it up.',
    'The strong one of the two would be {name}. You would be the other one.', 'Better than you, and too polite to say it.',
    'Hits the ball a level cleaner than you do. Nobody has to know.', 'With {name} next to you, you may watch a little more often.',
  ],
  /** You won the last time you met on opposite sides of the net. */
  lost: [
    'You beat {name} the last time. {name} would rather have you on the same side.', 'Lost to you the last time you met, and took it well.',
    '{name} has thought about that defeat against you, and has a better idea.', 'If you cannot beat them, says {name}, call them.',
    'You sent {name} home the last time. Apparently that makes an impression.', '{name} remembers how you won. {name} would like to see it from closer by.',
  ],
  won: [
    '{name} beat you the last time and still remembers your name.', 'Won against you the last time. No hard feelings, on one side at least.',
    'You could not find a hole in {name} the last time. Now the others may look for it.', 'Better to have {name} next to you than across the net again.',
    '{name} says you were the hardest pair to beat. {name} probably says that to everybody.', 'Beat you the last time, and offers to make up for it.',
  ],
  side: [
    'Plays on the other side, so nobody has to explain anything.', 'Likes the side that you do not. Half the work is done.',
    'Prefers the {side}. That is exactly the half you have left.', 'A {side}-side player. You fit together, on paper at least.',
    'You take your side, {name} takes the {side}. Done.',
    'Your forehands do not get in each other\'s way.', 'Feels at home on the {side}, and you do not. Good.', 'Has a reason to stay on the {side}, and will stay there.',
  ],
  keen: [
    '{name} said yes before you had finished asking.', '{name} has nothing else on this weekend, and says so proudly.',
    '{name} would love to. The bag is already in the car.', '{name} is in, and brings sandwiches.',
    '{name} moved a birthday party for this. Not their own.', '{name} has new grips and wants to show them to somebody.',
    '{name} says yes to everything, and this time to you.', '{name} will drive, and knows a place to eat on the way back.', '{name} was hoping for an excuse not to paint the shed.',
  ],
} as const;

/** What is wrong with it. */
export const PARTNER_CATCH = {
  sameSide: [
    'You both want to play on the {side}. One of you will not.', 'Another {side}-side player. The other half is still free.',
    '{name} plays on the {side}, just like you.', 'Two people for the {side}, nobody for the rest.', 'Somebody will have to move over, and {name} is looking at you.',
    '{name} has played on the {side} for years. So have you.', 'On the {side} you would be great. Both of you. At the same time.',
    'One of you plays on the wrong side all weekend. You can toss for it.', 'The {side} is taken twice, and there is only one of it.',
  ],
  stranger: [
    'You have never really played together. Expect some "yours!" in the middle.', 'Strangers. The ball in the middle is going to be interesting.',
    'You do not know yet who takes the middle. Neither does {name}.', 'It will take a set before you understand each other.',
    'You hardly know how {name} plays. {name} hardly knows how you do.', 'You have not agreed on anything yet, except the starting time.',
    'No signals, no habits, no idea. You will find out during the match.', 'You will have to introduce yourselves between the points.',
    'Good player, no history with you. The first lob over your heads will tell.', 'You will both say "yours" and you will both be polite about it.',
    'Playing with somebody new takes time, and a knock-out does not give you any.', 'Nobody knows what you two look like as a pair. You do not either.',
  ],
  form: ['Has not hit a clean ball in two weeks.', 'Is out of form and knows it.', 'Lost the feeling for the ball somewhere last week.', 'Plays below their level at the moment. Do not mention it.'],
  sore: ['Is still sore about the blame after your last defeat together.', 'Has not forgotten what was said after your last defeat.'],
  weaker: [
    'A level of patience is required: the others will play on {name}.', 'The weaker one of the two of you. The others will notice as well.',
    'Most balls will go to {name}. That is not a compliment.', 'You will have to carry this one a little.',
  ],
  rating: [
    'The better your partner, the less a win does for your rating.', 'Win with {name} and everybody will say it was {name}.',
    'With a partner like this you are expected to win. The rating thinks so too.', 'A narrow win with {name} may earn you nothing.',
  ],
  none: ['Nothing wrong with this plan. Suspicious.', 'No objections. Not even from {name}.', 'You could do a lot worse.', 'If this goes wrong, it is not because of the plan.'],
} as const;

/** A team-mate who counts on being asked. */
export const HOPES_LINES = [
  '{name} has already told people that you two are playing.',
  '{name} asked twice whether you had a partner yet.',
  '{name} kept the weekend free, and mentioned it.',
  '{name} sent you the address of the courts. Just in case.',
  '{name} asked which shirt you are going to wear.',
  '{name} says it is fine if you ask somebody else. It is not fine.',
] as const;

/** About the pair across the net, from what they did in the round before. */
export const OPPONENT_LINES = {
  first: [
    'Nobody has hit a ball yet. Everybody is still going to win.', 'First match of the day. The coffee is not ready.',
    'They warm up on the court next to yours and look better than you do.', 'You have seen their names on the sheet. They have seen yours.',
    'Everybody is fresh, and nobody knows how the glass plays today.', 'They were here before you. That does not count as a point.',
    'The first round. Most people here have only paid for one match.', 'Two rackets, two bags, one plan. You hope they do not have one.',
  ],
  easy: [
    'They were done in no time and have been sitting down ever since.', 'They hardly had to run. That is about to change, or not.',
    'They won so quickly that they had time for lunch.', 'Their last match was over before the coffee was. They look fresh.',
  ],
  normal: [
    'They got through without much drama.', 'They won in two sets and did not look tired.',
    'Two sets, no trouble worth telling.', 'They did what they had to do, and nothing more.',
  ],
  hard: [
    'They needed three sets, and one of them is stretching a lot.', 'They only got through at the very end. Their legs will remember it.',
    'It took them a third set. They are still talking about it.', 'They survived by a few points and have not sat down for long.',
  ],
  mates: [
    'These are your own team-mates. Next week you share a car again.', 'Your own team. Somebody will be quiet on the way home.',
    'You know everything about them, and they know everything about you.', 'Two people from your own team. The team app is very quiet.',
  ],
} as const;

export const BREATHER_SPECS: Record<Breather, { label: string; about: string; done: readonly string[] }> = {
  rest: {
    label: 'Lie down', about: 'Legs up, shoes off. The more tired you both are, the more it helps.',
    done: [
      'You found a quiet bench and nobody found you.', 'Shoes off, legs up. The people next to you moved.',
      'You closed your eyes for a minute. It was twenty.', 'You lay down behind court four. Somebody asked if you were all right.',
    ],
  },
  watch: {
    label: 'Watch them play', about: 'See what your next opponents can do, and what they cannot.',
    done: [
      'You watched from behind the glass and pretended to read your phone.', 'You saw enough. One of them saw you too.',
      'You watched a full set and wrote two things on your hand.', 'You stood next to their friends and clapped for the wrong pair.',
    ],
  },
  talk: {
    label: 'Talk with your partner', about: 'Who takes the middle, who goes back for the lob. The less you know each other, the more it helps this weekend.',
    done: [
      'You drew a court on a beer mat. It helped.', 'The middle is sorted. Everything else can be shouted.',
      'You agreed on three signals and will remember one.', 'You talked about the lob for half an hour. The table next to you left.',
    ],
  },
};

/** After a match of your own. */
export const AFTER_LINES: Record<'through' | CupResult, readonly string[]> = {
  through: [
    'Through to the next round. The shirt has to last another match.', 'Still in. You move your bag to another court.',
    'You are through. Somebody writes your names one line further.', 'Won, and the day is getting longer. In a good way.',
    'Next round. You tell home that it is going to be later.', 'Two fewer pairs in the way. You order something with salt.',
    'Still here. The parking meter is starting to matter.',
  ],
  quarter: [
    'Out in the first round. There is still soup.', 'One match, and the parking was paid for the whole day.',
    'Out already. You know the way to the bar.', 'That was the weekend. It took less time than the drive.',
    'First round, last round. You offer to keep score for the others.', 'Out. You stay to watch, and see how it should be done.',
  ],
  semi: [
    'Out in the semi-final. Good weekend, bad last hour.', 'One round short of the final. You did see the cup, from quite close.',
    'The last four. It sounds better every time you tell it.', 'Out in the semi-final. You get a hand and a bottle of something.',
  ],
  final: [
    'Lost the final. The other pair was very nice about it, which did not help.', 'Second. The flowers are the same, the photo is not.',
    'Second of eight. You practise saying it with a smile.', 'The final was lost, and everybody saw it. Everybody also saw you get there.',
  ],
  won: [
    'You won the tournament. The cup leaks, but it is yours.', 'Champions. Somebody at the bar asks for your name and writes it down wrong.',
    'You won. The cup does not fit in the bag, so everybody in the car park sees it.', 'First. The speech is short, because nobody had prepared one.',
  ],
};

/** You stopped before your next match. */
export const WITHDRAWN_LINES = [
  'You shake hands without playing. The other pair gets a free afternoon.',
  'You pull out. The lady at the desk crosses out your names, slowly.',
  'You go home early. Nobody says anything, which says enough.',
] as const;
