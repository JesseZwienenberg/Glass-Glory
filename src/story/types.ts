/**
 * The data of the story: what an event looks like in `src/content`, and what a career remembers.
 * Everything under "In the save" is plain JSON. See `docs/STORY.md`.
 */
import type { Trait } from '../sim/traits.ts';
import type { SimPlayer } from '../sim/types.ts';
import type { SessionSave } from '../match/session.ts';
import type { Attribute, Effect, Side } from '../career/types.ts';
import type { Member, Personality, Tactic } from '../team/types.ts';

// ---- What an event is made of -------------------------------------------------------------

/** The parts that can be played by somebody who is around. Effects and texts use these names. */
export const ROLES = ['mate', 'other', 'foe', 'rival'] as const;
export type Role = (typeof ROLES)[number];
/** Player ids by role. */
export type Cast = Partial<Record<Role, string>>;

/** Which team-mate an event is about. */
export type MateRole =
  | 'anyone' | 'benched' | 'unhappy' | 'partner' | 'lostWith' | 'wonWith' | 'friend' | 'stranger'
  | 'young' | 'old' | 'slump' | 'hot' | 'best' | 'weakest' | 'regular'
  /** Only as `other`: the one that `mate` likes to play with. */
  | 'buddy';
/** Which of this week's opponents. Rivals are never a `foe`. */
export type FoeRole = 'anyone' | 'best';
/** Which rival: somebody in particular, this week's opponent, or anybody in our pool. */
export type RivalRole = RivalId | 'next' | 'around';

/** What has to be true before an event can happen. */
export type Need =
  | 'matchDay' | 'tournament' | 'firstWeek' | 'lastDay' | 'home' | 'away' | 'indoor' | 'outdoor' | 'windy' | 'cold' | 'frost' | 'hot' | 'wet'
  | 'winter' | 'spring' | 'summer' | 'autumn'
  | 'derby' | 'oldClub' | 'race' | 'drop' | 'twoUp' | 'wonLast' | 'lostLast' | 'closeLast' | 'streak' | 'slump'
  | 'tired' | 'fresh' | 'newHere' | 'settled' | 'deepSquad' | 'leftSide' | 'rightSide'
  /** How it stands between me and the rival of the event. */
  | 'rivalNext' | 'stopped' | 'metOnce' | 'metTwice' | 'metOften' | 'leads' | 'trails' | 'likes' | 'dislikes' | 'behindRival' | 'canJoin'
  /** A fact in the save, as set by an earlier choice. Facts that were never set are 0. */
  | { fact: string; is: number }
  /** Best level ever reached, from the bottom (8) to the top (1): `[from, to]`. */
  | { level: readonly [from: number, to: number] }
  | { year: number }
  /** How old the rival of the event is by now. */
  | { age: readonly [from: number, to: number] };

/** `Effect` from the career with roles for people, plus what only the story knows. */
export type StoryEffect =
  | Exclude<Effect, { kind: 'attribute' }>
  /** Attribute points. For me, 'coach' is what our trainer is good at; 'best' and 'worst' are my own. */
  | { kind: 'learn'; who: string; what: Attribute | 'coach' | 'best' | 'worst'; by: number }
  /** What the rival thinks of me, -1 to 1. */
  | { kind: 'regard'; by: number }
  /** A team this many divisions up calls after the competition. */
  | { kind: 'offer'; up: number }
  /** The rival will be among the candidates after this competition. */
  | { kind: 'join' };

/** What a promise or a bet comes down to, on this week's match day. */
export type Check =
  /** `mate` plays, or does not have to. */
  | 'starts' | 'rests'
  /** I play with `mate`. */
  | 'withMe'
  /** I win my match, or the team wins the day. */
  | 'win' | 'day'
  /** I beat the rival, in a match against each other. */
  | 'beat';

export interface Ending {
  line: string;
  effects: readonly StoryEffect[];
}

export interface Pledge {
  check: Check;
  /** To remind the player while making the line-up. */
  reminder: string;
  kept: Ending;
  broken: Ending;
  /** When it could not be done: they were away, or you never met on court. Nothing happens without it. */
  void?: Ending;
}

export interface Outcome extends Ending {
  promise?: Pledge;
  /** Effects that come back every week. */
  lasting?: { weeks: number; effects: readonly StoryEffect[]; end: string };
  /** Another event that follows from this one. */
  later?: { event: string; weeks: number };
}

/** What makes a gamble more or less likely to work. An attribute counts against the level you play at. */
export type Lever = Attribute | 'mood' | 'chemistry' | 'bond' | 'regard' | 'fresh';

export interface Gamble {
  /** For somebody average. */
  chance: number;
  lever?: Lever;
  good: Outcome;
  bad: Outcome;
}

export interface EventChoice {
  label: string;
  /** What is good and bad about it, before choosing. Never a surprise that could not be expected. */
  hint: string;
  result: Outcome | Gamble;
}

export interface EventSpec {
  id: string;
  title: string;
  /** Two events about the same thing do not follow each other. */
  theme: 'mates' | 'body' | 'game' | 'club' | 'match' | 'rival';
  text: string;
  mate?: MateRole;
  /** Only team-mates with one of these characters. */
  persona?: readonly Personality[];
  other?: MateRole;
  foe?: FoeRole;
  rival?: RivalRole;
  needs?: readonly Need[];
  /** How often it is chosen when it can happen, 1 is normal. */
  weight?: number;
  /** Weeks before it can return, counted like `Calendar.count`. */
  rest?: number;
  /** Happens once in a career. */
  once?: true;
  /** Goes before everything else as soon as it can happen. */
  first?: true;
  /** Only happens as the result of another event. */
  step?: true;
  choices: readonly [EventChoice, EventChoice, ...EventChoice[]];
}

// ---- Rivals -------------------------------------------------------------------------------

export const RIVAL_IDS = ['rival-merel', 'rival-guus', 'rival-truus', 'rival-evertjan', 'rival-bo', 'rival-mirror'] as const;
export type RivalId = (typeof RIVAL_IDS)[number];

/** How the last matches between us went, for what they say when we meet again. */
export type Terms = 'first' | 'lost' | 'won' | 'close' | 'third' | 'beatenOften' | 'winsOften' | 'longAgo' | 'passing' | 'friend' | 'grudge';

export interface RivalSpec {
  name: string;
  pronoun: 'she' | 'he';
  about: string;
  /** When they turn up, for whom it matters. `{age}` in a text is how old they are by now. */
  age?: number;
  /** The kind of player, and what they are known for. */
  style: SimPlayer['style'];
  traits: readonly Trait[];
  /** 'mine' and 'other' depend on the side of the player. */
  side: Side | 'other';
  personality: Personality;
  /** Attribute points around their own average, instead of what the traits say. */
  shape?: Partial<Record<Attribute, number>>;
  /** Attribute points on top, when a shape wins less than its average promises. Measured with the engine. */
  talent?: number;
  /** Number of finished competitions after which they turn up. The Mirror waits for level 5. */
  from: number;
  /** Their rating compared with mine: when they turn up, and after some years. Negative is stronger. */
  lead: readonly [start: number, later: number];
  /** Levels per year they gain when nobody pushes them. */
  pace: number;
  /** They stop playing when I reach this level. */
  until?: number;
  /** What they say before a match against me. */
  words: Readonly<Partial<Record<Terms, readonly string[]>>> & { first: readonly string[]; lost: readonly string[]; won: readonly string[] };
  /** What they have been working on since the last competition. `{what}` is the skill. */
  works: readonly string[];
  /** What changes from this age on. Lines that are not here stay the same. */
  older?: { age: number; about: string; words: Partial<Record<Terms, readonly string[]>>; works: readonly string[] };
  /** Why you want them in the team, and what it costs. Missing for somebody who will never join. */
  joins?: { pitch: string; catch: string; member: Partial<Pick<Member, 'expects' | 'oneSided' | 'availability' | 'traits'>> };
}

// ---- In the save --------------------------------------------------------------------------

export interface RivalState {
  /** As they were when we last heard of them. While they play for a club that is around, the squad has the truth. */
  member: Member;
  /** What they think of me, -1 to 1. */
  regard: number;
  /** What we knew about their game. */
  known: number;
  /** `Calendar.count` of the last competition they played in our pool. */
  seen: number;
  /** The same for the time before that. */
  before?: number;
  /** What they have been training lately. */
  works?: Attribute;
  /** They have stopped playing. */
  stopped?: true;
}

/** Points to an outcome in `src/content`, so the save holds no texts. */
export interface OutcomeRef {
  event: string;
  choice: number;
  /** For a gamble. */
  good: boolean;
  cast: Cast;
}

export interface OpenPromise extends OutcomeRef {
  /** `Calendar.count` of the match day it is about, and the number of that match day. */
  due: number;
  round: number;
  /** Match days `mate`, or the rival to beat, had played and sat out when it was made. */
  played: number;
  satOut: number;
}

/** A special match that is waiting to be played. */
export interface Showdown {
  rival: RivalId;
  /** `Calendar.count` of the week in which the opponents were last brought up to my level. */
  at?: number;
  seed: number;
  /** Who plays next to them. */
  second: SimPlayer;
  /** Their form that evening. */
  form: number;
  /** Null until it is confirmed. */
  plan: { partner: string; side: Side; tactic: Tactic; target?: 0 | 1 } | null;
  /** The match while it is being played, written by the screen. */
  live?: SessionSave | null;
}

/** Something to tell the player when they come back to the week screen. */
export interface News {
  week: number;
  line: string;
  /** What it did, in words. */
  changes: Change[];
}

export interface Change {
  /** Good or bad news for the player. */
  good: boolean;
  line: string;
}

/** Everything the story adds to `StoryState`. All of it may be missing in older careers. */
export interface StoryMemory {
  /** `Calendar.count` of the last event that was answered. */
  answered?: number;
  promises?: OpenPromise[];
  /** Effects that return every week until `until`. */
  running?: (OutcomeRef & { until: number })[];
  /** Events that will follow at `at`. */
  coming?: { event: string; cast: Cast; at: number }[];
  news?: News[];
  rivals?: Partial<Record<RivalId, RivalState>>;
  showdown?: Showdown | null;
  /** Number of `Career.matches` the rivals have already taken in. */
  read?: number;
  /** `Calendar.count` of the last week with running effects, and of the last new pool. */
  page?: number;
  pool?: number;
}
