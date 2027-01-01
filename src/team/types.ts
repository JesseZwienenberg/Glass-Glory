/**
 * The team's data. Everything in this file is plain JSON, so a career can save it as it is.
 * Behaviour lives in the files next to this one; see `docs/TEAM.md` for who does what.
 */
import type { Format } from '../sim/score.ts';
import type { MatchState } from '../sim/match.ts';
import type { Conditions } from '../sim/physics.ts';
import type { Shot, Side, SimPlayer, Tactic } from '../sim/types.ts';

export const PERSONALITIES = ['calm', 'fiery', 'joker', 'proud', 'grafter', 'loyal', 'worrier', 'ambitious'] as const;
export type Personality = (typeof PERSONALITIES)[number];

/** A side effect of having somebody in the team. What each one does is in `content/traits.ts`. */
export const TRAITS = ['courted', 'headliner', 'loud'] as const;
export type Trait = (typeof TRAITS)[number];

/** Somebody in a squad: the player the engine knows, plus everything that only matters off court. */
export interface Member {
  /** True attributes. Mood, form and preferences are added when a line-up is fielded, never here. */
  player: SimPlayer;
  personality: Personality;
  /** How much the favourite side (`player.side`) matters: 0 plays anywhere, 1 is lost on the other side. */
  oneSided: number;
  /** Id of the team-mate they would pick themselves, or null. */
  favourite: string | null;
  /** Id of the partner who blamed them for a defeat. Forgotten after a win together, or in the break. */
  sore?: string;
  /** -1 wants to leave, 0 is fine, 1 would drive the team bus. */
  mood: number;
  /** -1 cannot hit a barn door, 1 cannot miss. Drifts back to 0. */
  form: number;
  /** Share of the match days they expect to play, 0 to 1. */
  expects: number;
  /** Chance to be free on a match day, 0 to 1. */
  availability: number;
  /** Levels gained per year; negative for somebody on the way down. */
  growth: number;
  /** Match days played and sat out in this competition. */
  played: number;
  satOut: number;
  /** Match days in a row on the bench. */
  benchRun: number;
  traits?: Trait[];
  /** The last things they said, so that nobody tells the same joke twice. */
  said?: string[];
  /** Somebody who fills in for one day because too many people are away. Leaves again afterwards. */
  guest?: true;
}

/** Two player ids in alphabetical order, joined by '|'. Make one with `pairKey`. */
export type PairKey = string;

export interface Squad {
  id: string;
  name: string;
  /** 6 to 9 people. The player's own character is one of them. */
  members: Member[];
  /** 0 is a first meeting, 1 is years together. Pairs that are missing here have never played. */
  chemistry: Record<PairKey, number>;
}

/** One pair in a line-up. */
export interface PairPlan {
  left: string;
  right: string;
  tactic: Tactic;
  /** For 'targetOne': which opponent, 0 (their left) or 1 (their right). */
  target?: 0 | 1;
}

/** The three pairs of a match day. The index is the match: 0 meets the opponents' strongest pair. */
export type LineUp = [PairPlan, PairPlan, PairPlan];

/** What the team knows per opponent id: 0 is only a name and a rating, 1 is an open book. */
export type Knowledge = Record<string, number>;

/** A team-mate who wants something before the line-up is made. */
export interface Request {
  from: string;
  /** 'top' wants match 1 and 'avoidTop' would rather not. 'apart' wants anybody but that partner. */
  kind: 'start' | 'rest' | 'side' | 'partner' | 'apart' | 'top' | 'avoidTop';
  /** The partner, for 'partner' and 'apart'. */
  partner?: string;
  line: string;
  /** Which line it is, for `Member.said`. */
  key?: string;
}

/** Everything about a match day before the first ball. */
export interface MatchDay {
  seed: number;
  /** Id of the player's own character. They must play. */
  me: string;
  us: Squad;
  them: Squad;
  /** The opponents' line-up, strongest pair first. Visible in advance. */
  theirLineUp: LineUp;
  conditions: Conditions;
  knowledge: Knowledge;
  /** Ids of our people who cannot play today. */
  absent: string[];
  /** Ids of their people who are not there. */
  theirAbsent?: string[];
  requests: Request[];
  /** Tired legs at the start of the day per player id, 0 to 1. Nobody is tired when this is missing. */
  fatigue?: Record<string, number>;
  /** How the matches are scored, see `MatchSetup.format`. */
  format?: Format;
}

/** An instruction from the bench: from now on the pair plays another tactic. */
export interface Call {
  tactic: Tactic;
  target?: 0 | 1;
}

/**
 * What you did at each live moment of a team-mate's match, in order; null is "carry on".
 * Together with the match day this is enough to play the whole match back.
 */
export type Calls = (Call | null)[];

/** One finished match, from our side. */
export interface MatchResult {
  /** 0, 1 or 2. */
  match: number;
  ours: [string, string];
  theirs: [string, string];
  won: boolean;
  /** Sets as [ours, theirs]; a super tiebreak instead of a third set is in points, see `wasSuper`. */
  sets: [number, number][];
}

export interface MoodChange {
  id: string;
  delta: number;
  /** Short reason for the screen: "Second match day on the bench". */
  why: string;
}

/** The outcome of a match day. `settleDay` makes it and applies it to our squad. */
export interface DayResult {
  matches: [MatchResult, MatchResult, MatchResult];
  matchesWon: number;
  dayWon: boolean;
  /** One per match won, plus one for the day. */
  points: { us: number; them: number };
  /** Change in rating per player id, for both teams. Lower is better, so a negative number is good news. */
  ratings: Record<string, number>;
  moods: MoodChange[];
  chemistry: { pair: PairKey; from: number; to: number }[];
}

/** What a point was about, kept for the story. Players are seats: 0 and 1 are ours, 2 and 3 theirs. */
export interface PointFact {
  number: number;
  won: boolean;
  how: 'winner' | 'mistake' | 'doubleFault' | 'confusion';
  /** Who made the last stroke, and which one. */
  by: number;
  shot: Shot;
  /** That stroke was played from the net half of the court. */
  atNet: boolean;
  /** Who lost the point: the one who missed, or the one the last ball went past. */
  victim: number;
  /** Somebody of the losing pair whose place at the net was taken away by a lob, or -1. */
  lobbed: number;
  /** The losing pair fed the winning shot with a lob that was too short. */
  shortLob: boolean;
  strokes: number;
  /** How much the point mattered for the match, 0 to 1. */
  leverage: number;
  /** Our chance to win the match before and after, from the score alone. */
  before: number;
  after: number;
}

/** A point worth watching again. `replayPoint` plays it back exactly. */
export interface Highlight {
  /** The state of the match just before the point. */
  state: MatchState;
  /** What our pair was trying to do at that moment. */
  call: Call;
  fact: PointFact;
  line: string;
}

export interface Story {
  headline: string;
  /** Up to three reasons, the most important first. */
  reasons: string[];
  /** In the order they were played. */
  highlights: Highlight[];
}

/** Somebody who would like to join between two competitions. */
export interface Candidate {
  member: Member;
  /** Id of the trade-off in `content/candidates.ts`. */
  deal: string;
  pitch: string;
  catch: string;
  /** Chemistry they bring along with people already in the squad. */
  knows: Record<string, number>;
}

/** What happens to a squad between two competitions. */
export interface SquadNews {
  id: string;
  kind: 'improved' | 'slipped' | 'leaves' | 'offer';
  line: string;
}

export type { Side, SimPlayer, Tactic };
