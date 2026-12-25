/** Everything the tournament weekend says. `{name}` is a first name, `{club}` a team. */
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
  /** `{n}` matches together, `{w}` of them won. */
  together: ['{n} matches together, {w} of them won. You know what you get.', 'You have won {w} of your {n} matches together.'],
  settled: ['You know each other well by now. That saves a lot of shouting.', 'You two hardly need words any more.'],
  stronger: [
    'Clearly better than you, and asked anyway.', 'A better player than you. {name} did not even bring it up.',
    'The strong one of the two would be {name}. You would be the other one.', 'Better than you, and too polite to say it.',
  ],
  /** They have met on opposite sides of the net. */
  lost: ['You beat {name} the last time. {name} would rather have you on the same side.'],
  won: ['{name} beat you the last time and still remembers your name.'],
  side: [
    'Plays on the other side, so nobody has to explain anything.', 'Likes the side that you do not. Half the work is done.',
    'Prefers the {side}. That is exactly the half you have left.', 'A {side}-side player. You fit together, on paper at least.',
  ],
  keen: [
    '{name} said yes before you had finished asking.', '{name} has nothing else on this weekend, and says so proudly.',
    '{name} would love to. The bag is already in the car.', '{name} is in, and brings sandwiches.',
  ],
} as const;

/** What is wrong with it. */
export const PARTNER_CATCH = {
  sameSide: [
    'You both want to play on the {side}. One of you will not.', 'Another {side}-side player. The other half is still free.',
    '{name} plays on the {side}, just like you.', 'Two people for the {side}, nobody for the rest.',
  ],
  stranger: [
    'You have never really played together. Expect some "yours!" in the middle.', 'Strangers. The ball in the middle is going to be interesting.',
    'You do not know yet who takes the middle. Neither does {name}.', 'It will take a set before you understand each other.',
    'You hardly know how {name} plays. {name} hardly knows how you do.',
  ],
  form: ['Has not hit a clean ball in two weeks.', 'Is out of form and knows it.'],
  weaker: ['A level of patience is required: the others will play on {name}.', 'The weaker one of the two of you. The others will notice as well.'],
  rating: ['The better your partner, the less a win does for your rating.', 'Win with {name} and everybody will say it was {name}.'],
  none: ['Nothing wrong with this plan. Suspicious.', 'No objections. Not even from {name}.'],
} as const;

/** A team-mate who counts on being asked. */
export const HOPES_LINES = [
  '{name} has already told people that you two are playing.',
  '{name} asked twice whether you had a partner yet.',
  '{name} kept the weekend free, and mentioned it.',
] as const;

/** About the pair across the net, from what they did in the round before. */
export const OPPONENT_LINES = {
  first: ['Nobody has hit a ball yet. Everybody is still going to win.', 'First match of the day. The coffee is not ready.'],
  easy: ['They were done in no time and have been sitting down ever since.', 'They hardly had to run. That is about to change, or not.'],
  normal: ['They got through without much drama.', 'They won in two sets and did not look tired.'],
  hard: ['They needed three sets, and one of them is stretching a lot.', 'They came through a super tiebreak. Their legs will remember it.'],
  mates: ['These are your own team-mates. Next week you share a car again.', 'Your own team. Somebody will be quiet on the way home.'],
} as const;

export const BREATHER_SPECS: Record<Breather, { label: string; about: string; done: readonly string[] }> = {
  rest: {
    label: 'Lie down', about: 'Legs up, shoes off. You both start the next match fresher.',
    done: ['You found a quiet bench and nobody found you.', 'Shoes off, legs up. The people next to you moved.'],
  },
  watch: {
    label: 'Watch them play', about: 'See what your next opponents can do, and what they cannot.',
    done: ['You watched from behind the glass and pretended to read your phone.', 'You saw enough. One of them saw you too.'],
  },
  talk: {
    label: 'Talk with your partner', about: 'Who takes the middle, who goes back for the lob. You will understand each other better.',
    done: ['You drew a court on a beer mat. It helped.', 'The middle is sorted. Everything else can be shouted.'],
  },
};

/** After a match of your own. */
export const AFTER_LINES: Record<'through' | CupResult, readonly string[]> = {
  through: ['Through to the next round. The shirt has to last another match.', 'Still in. You move your bag to another court.'],
  quarter: ['Out in the first round. There is still soup.', 'One match, and the parking was paid for the whole day.'],
  semi: ['Out in the semi-final. Good weekend, bad last hour.', 'One round short of the final. You did see the cup, from quite close.'],
  final: ['Lost the final. The other pair was very nice about it, which did not help.', 'Second. The flowers are the same, the photo is not.'],
  won: ['You won the tournament. The cup leaks, but it is yours.', 'Champions. Somebody at the bar asks for your name and writes it down wrong.'],
};
