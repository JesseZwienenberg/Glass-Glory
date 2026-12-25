/**
 * The team's data. Everything in this file is plain JSON, so a career can save it as it is.
 * Behaviour lives in the files next to this one; see `docs/TEAM.md` for who does what.
 */
import type { MatchState } from '../sim/match.ts';
import type { Conditions } from '../sim/physics.ts';
import type { Side, SimPlayer, Tactic } from '../sim/types.ts';

export const PERSONALITIES = ['calm', 'fiery', 'joker', 'proud', 'grafter', 'loyal', 'worrier', 'ambitious'] as const;
export type Personality = (typeof PERSONALITIES)[number];

/** Somebody in a squad: the player the engine knows, plus everything that only matters off court. */
export interface Member {
  /** True attributes. Mood, form and preferences are added when a line-up is fielded, never here. */
  player: SimPlayer;
  personality: Personality;
  /** How much the favourite side (`player.side`) matters: 0 plays anywhere, 1 is lost on the other side. */
  oneSided: number;
  /** Id of the team-mate they would pick themselves, or null. */
  favourite: string | null;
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
  /** 'top' wants match 1 and 'avoidTop' would rather not. */
  kind: 'start' | 'rest' | 'side' | 'partner' | 'top' | 'avoidTop';
  /** The partner, for 'partner'. */
  partner?: string;
  line: string;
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
  requests: Request[];
}

/** An instruction from the bench: from this point on the pair plays another tactic. */
export interface Shout {
  /** Number of the first point played with it. */
  at: number;
  tactic: Tactic;
  target?: 0 | 1;
}

/** One finished match, from our side. */
export interface MatchResult {
  /** 0, 1 or 2. */
  match: number;
  ours: [string, string];
  theirs: [string, string];
  won: boolean;
  /** Sets as [ours, theirs]; a third set is a super tiebreak in points. */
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

/** What a point was about, kept for the story afterwards. Players are seats: 0 and 1 ours, 2 and 3 theirs. */
export interface PointFact {
  number: number;
  won: boolean;
  how: 'winner' | 'mistake' | 'doubleFault' | 'confusion';
  /** Who made the last stroke. */
  by: number;
  /** The last stroke. */
  shot: string;
  /** The player on the losing side the point was lost by or won past. */
  victim: number;
  /** Where the last ball was played from. */
  atNet: boolean;
  strokes: number;
  leverage: number;
  /** Our chance to win the match after this point, from the score alone. */
  chance: number;
}

/** A point worth watching again. `replayPoint` plays it back exactly. */
export interface Highlight {
  point: number;
  /** The state of the match just before it. */
  before: MatchState;
  shoutsBefore: number;
  line: string;
}

export interface Story {
  headline: string;
  /** Two or three reasons, the most important first. */
  reasons: string[];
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
