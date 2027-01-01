/**
 * The state of a career. Everything in this file is plain JSON: save it as it is.
 * Functions in `src/career` return a new `Career` and never change the one they get.
 * See `docs/CAREER.md` for the order in which they are called.
 */
import type { Conditions } from '../sim/physics.ts';
import type { Format } from '../sim/score.ts';
import type { SessionSave } from '../match/session.ts';
import type { StoryMemory } from '../story/types.ts';
import type { Trait as KnownFor } from '../sim/traits.ts';
import type { Attribute, Attributes, Style, Tactic } from '../sim/types.ts';
import type { Trait, Weight } from '../data/rackets.ts';
import type { Desk } from './desk.ts';
import type { Trial } from './trial.ts';
import type { Calls, Candidate, DayResult, Knowledge, LineUp, MatchResult, Side, Squad, SquadNews } from '../team/types.ts';

/** Raise this when an existing field changes meaning. New fields only need a default in the migration. */
export const CAREER_VERSION = 2;

/** Id of the player's own character in every squad they ever join. */
export const ME = 'me';

export const SEASONS = ['winter', 'spring', 'summer', 'autumn'] as const;
export type Season = (typeof SEASONS)[number];

/**
 * Where the career is waiting for a decision.
 * - `week`: choose a training. A match day follows, or the tournament after the last one.
 * - `matchDay`: make the line-up and play.
 * - `tournament`: the knock-out weekend after the last match day.
 * - `break`: between two competitions, when people come and go.
 */
export type Phase = 'week' | 'matchDay' | 'tournament' | 'break';

export interface Calendar {
  /** The first year of the career is 1. */
  year: number;
  season: Season;
  /** 0 to 4 are the weeks before the five match days, 5 is the week before the tournament. */
  week: number;
  /** Weeks since the start of the career. Never goes back, so use it to measure how long ago something was. */
  count: number;
}

/** The place a team calls home. Away matches are played on the other team's court. */
export interface HomeCourt {
  indoor: boolean;
  /** -1 is slow, sandy turf; +1 is fast and worn. */
  turfSpeed: number;
  /** How long they use the same balls: 0 opens a new can every time, 1 never does. */
  thrift: number;
  /** 0 is sheltered, 1 is next to the dyke. Only felt outdoors. */
  exposed: number;
}

export const SPIRITS = ['family', 'hungry', 'academy', 'oldBoys', 'social', 'chaos'] as const;
/** The personality of a team. It decides what kind of people play there. */
export type Spirit = (typeof SPIRITS)[number];

export interface Club {
  /** `squad.id` is the id of the club. */
  squad: Squad;
  /** 0 is the bottom of the league. See `content/league.ts`. */
  division: number;
  spirit: Spirit;
  /** What their trainer is best at. Training this goes a little faster. */
  coach: Attribute;
  court: HomeCourt;
  /** `Calendar.count` of the last time they were in the player's pool, or 0. */
  met: number;
}

/** One tie between two teams of the pool. */
export interface Tie {
  home: string;
  away: string;
  /** Null as long as it has not been played. All numbers are [home, away]. */
  result: { points: [number, number]; matches: [number, number]; sets: [number, number]; games: [number, number] } | null;
}

export interface Pool {
  division: number;
  /** Ids of the six teams, the player's own included. */
  clubs: string[];
  /** Five match days of three ties. */
  rounds: Tie[][];
}

/** A row in the table, best first. Made by `tableOf`, never saved. */
export interface TableRow {
  club: string;
  played: number;
  points: number;
  matches: number;
  /** Won minus lost. */
  sets: number;
  games: number;
}

/** What has been decided on this match day so far. */
export interface DayProgress {
  /** How the matches of this day are scored. Chosen with the line-up, because a team-mate's match is played back from the start every time. */
  format?: Format;
  /** Null until it is confirmed. */
  lineUp: LineUp | null;
  /** The player's own match while it is being played. `src/match` makes it and reads it. */
  live: SessionSave | null;
  /** Finished matches, by number. */
  results: [MatchResult | null, MatchResult | null, MatchResult | null];
  /** Instructions from the bench per match, for `new BenchMatch(prepared, calls)`. */
  calls: [Calls, Calls, Calls];
}

export const SESSIONS = [
  'legs', 'reading', 'endurance', 'nerves', 'volley', 'lob', 'glass', 'drive', 'overhead', 'smash', 'serve', 'touch',
] as const;
export type Session = (typeof SESSIONS)[number];

/** What to do with a week. */
export type WeekPlan =
  | { kind: 'train'; session: Session }
  /** The tempting offer of this week, if there is one. See `specialOf`. */
  | { kind: 'special' }
  | { kind: 'rest' }
  /** Watch the next opponents. */
  | { kind: 'scout' }
  | { kind: 'practise'; with: string };

/** A match of the player's own, kept for the story, the rivals and the statistics. */
export interface MatchRecord {
  /** `Calendar.count` of the week it was played in. */
  week: number;
  kind: 'league' | 'tournament' | 'special';
  partner: Person;
  opponents: [Person, Person];
  won: boolean;
  /** Sets as [mine, theirs]. */
  sets: [number, number][];
  /** My rating before the match, and what the match did to it. */
  rating: number;
  change: number;
}

/** Enough to talk about somebody who may no longer be around. */
export interface Person {
  id: string;
  name: string;
  rating: number;
}

/** One finished competition. */
export interface SeasonRecord {
  year: number;
  season: Season;
  club: string;
  clubName: string;
  division: number;
  /** 1 is first. */
  place: number;
  outcome: Outcome;
  /** My own matches in the competition. */
  won: number;
  lost: number;
  /** At the end. */
  rating: number;
  attributes: Attributes;
  /** The tournament at the end of it. Missing when the player did not enter, and in older careers. */
  cup?: { name: string; partner: Person; reached: CupResult };
}

export type Outcome = 'promoted' | 'stayed' | 'relegated';

/** The last round somebody played in a tournament, or `won`. */
export type CupResult = 'quarter' | 'semi' | 'final' | 'won';

/** Two people who entered a tournament together. */
export interface CupPair {
  /** Player ids, left and right. The player's own pair may change sides per match. */
  players: [left: string, right: string];
  tactic: Tactic;
}

export interface CupMatch {
  /** Places in `Tournament.pairs`. */
  pairs: [number, number];
  /** Null until it has been played. `winner` is 0 or 1, and sets are in the order of `pairs`. */
  result: { winner: 0 | 1; sets: [number, number][] } | null;
}

export const BREATHERS = ['rest', 'watch', 'talk'] as const;
/** What to do with the hours between two rounds. */
export type Breather = (typeof BREATHERS)[number];

/** The knock-out weekend, from the draw to the final. */
export interface Tournament {
  /** `Calendar.count` of its week. A tournament of another week is over. */
  week: number;
  /** Eight pairs, in the order of the draw. */
  pairs: CupPair[];
  /** Place of the player's own pair. */
  mine: number;
  partner: string;
  /** Quarter-finals, semi-finals, final. A round is added when the one before it is complete. */
  rounds: CupMatch[][];
  /** Tired legs per player id at the start of their next match, 0 to 1. Fresh when missing. */
  legs: Record<string, number>;
  /** What the player did before the semi-final and the final. Null when they did nothing. */
  breathers: (Breather | null)[];
  /** The player's own match while it is being played, like `DayProgress.live`. */
  live: SessionSave | null;
}

/** A better team that wants the player. */
export interface TeamOffer {
  club: Club;
  /** Where the player would rank in the new team by rating, from 1. */
  rank: number;
  role: 'leader' | 'regular' | 'newcomer';
  /** The player's side, when they have too few people for it. */
  lacks: Side | null;
  /** What is good about it, and what is not. */
  pitch: string;
  catch: string;
}

/** Everything that has to be decided between two competitions. */
export interface Break {
  outcome: Outcome;
  place: number;
  news: SquadNews[];
  /** Team-mates with an offer from elsewhere, waiting for `answerMate`. */
  asking: string[];
  /** Teams that want the player. Taking one ends the break for the old team. */
  offers: TeamOffer[];
  /**
   * People who want to join. Null once chosen, or while somebody is still asking. A full squad sees
   * them too: `letGo` makes room.
   */
  candidates: Candidate[] | null;
}

/**
 * Memory of the events, the rivals and other things that are told. `src/story` owns what is in it;
 * the rest of the career only carries it along.
 */
export interface StoryState extends StoryMemory {
  /** Week (`Calendar.count`) in which each event was last seen, by id. */
  seen: Record<string, number>;
  /** Small facts to remember, by name. */
  facts: Record<string, number>;
}

export interface Career {
  version: number;
  seed: number;
  calendar: Calendar;
  phase: Phase;
  /** How the next matches are scored. The settings decide it; missing is how it was before there was a choice. */
  format?: Format;
  /** Choices about appearance. The match decides what the keys mean. */
  look: Record<string, string | number>;
  /** Every club that is around, by id: the pool, and some the player has met before. */
  clubs: Record<string, Club>;
  /** Id of the player's club. The player is a member of its squad with id `ME`. */
  club: string;
  pool: Pool;
  /** Set during `matchDay`. */
  day: DayProgress | null;
  /** The draw, from entering the tournament until the break. */
  tournament?: Tournament | null;
  /** Set during `break`. */
  break: Break | null;
  /** 0 is fresh, 1 is empty. Starts the next match with tired legs and makes training less useful. */
  fatigue: number;
  /** 0 is new here, 1 is part of the furniture. Grows with every competition for the same team. */
  bond: number;
  /**
   * What the player has been working on: the share of recent trainings per attribute, 0 to 1.
   * Missing in careers from before it existed, which is the same as empty.
   */
  habits?: Partial<Record<Attribute, number>>;
  knowledge: Knowledge;
  /** Best level ever reached: 8 at the start, 1 is the top. */
  bestLevel: number;
  signatures: {
    owned: string[];
    /** At most four. */
    equipped: string[];
    /** Levels reached for which no signature has been chosen yet. */
    toChoose: number[];
    /** Offered before and not taken. Missing until the first choice. */
    seen?: string[];
    /** The three on the table, for the first of `toChoose`. */
    offer?: string[] | undefined;
  };
  /** Missing until the first racket is bought, and in careers from before there were rackets. */
  bag?: Bag;
  story: StoryState;
  /** The match before the career, for somebody who is new to the game. Gone once it is played or skipped. */
  trial?: Trial;
  /** What is still open on the screens. The logic never reads it. */
  desk?: Desk;
  /** Oldest first. */
  matches: MatchRecord[];
  seasons: SeasonRecord[];
}

/** A racket of the player's own. What it is like stands in `src/data/rackets.ts`. */
export interface Owned {
  /** Id of the model. Nobody has the same one twice. */
  model: string;
  /** What the workshop did to it, in order. */
  jobs: Trait[];
  /** Where the weights sat last time. */
  weight: Weight;
  /** What the player calls it, and the colour they gave it. */
  name?: string;
  paint?: string;
}

/** See `src/career/rackets.ts`. */
export interface Bag {
  /** The loaner is not in it: that one is always there. */
  rackets: Owned[];
  /** Model of the racket the player plays with. */
  inHand: string;
  /** Vouchers for the club shop. What matches and competitions earn is worked out from the career itself. */
  spent: number;
  given: number;
}

/**
 * A change to the career from outside: an event, a sponsor, a tempting training. Apply them with
 * `applyEffects`, so every part of the game means the same by "tired" or "in a good mood".
 * `who` is a player id; `ME`, 'everybody' (all team-mates) also work.
 */
export type Effect =
  | { kind: 'fatigue'; by: number }
  /** -1 to 1, like in `Member`. */
  | { kind: 'mood' | 'form'; who: string; by: number }
  /** Attribute points for good. One level is about 6 points on every attribute. */
  | { kind: 'attribute'; who: string; attribute: Attribute; by: number }
  | { kind: 'chemistry'; a: string; b: string; by: number }
  | { kind: 'bond'; by: number }
  /** What we know about an opponent, 0 to 1. */
  | { kind: 'knowledge'; who: string; by: number }
  /** How much of the match days somebody expects to play. */
  | { kind: 'expects'; who: string; by: number }
  /** For the club shop. */
  | { kind: 'vouchers'; by: number }
  | { kind: 'fact'; name: string; value: number };

/** The first choices of a new player. */
export interface NewPlayer {
  name: string;
  side: Side;
  /** What they are known for, or only the kind of player: then it is what goes with that. */
  traits?: readonly KnownFor[];
  style?: Style;
  leftHanded?: boolean;
  /** Extra attribute points, at most `START_POINTS` in total. */
  points?: Partial<Attributes>;
  look?: Record<string, string | number>;
}

export type { Attribute, Attributes, Conditions, DayResult, LineUp, MatchResult, Side, Squad, Style };
