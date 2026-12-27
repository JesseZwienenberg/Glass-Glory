/**
 * What the screens still have to show or finish. It is saved with the career, so the game opens
 * exactly where it was put away. The logic of the career never looks at it.
 */
import type { OutfitId } from '../data/outfits.ts';
import type { Judgement } from '../match/review.ts';
import type { SessionSave } from '../match/session.ts';
import type { EventAnswer } from '../story/events.ts';
import type { Change, News } from '../story/types.ts';
import type { LineUp } from '../team/types.ts';
import type { DayReport, OwnResult } from './day.ts';
import type { RoundReport } from './tournament.ts';
import type { WeekReport } from './training.ts';
import type { WeekPlan } from './types.ts';

/** Something to read before the career goes on. */
export type Page =
  | { kind: 'week'; report: WeekReport }
  | { kind: 'event'; title: string; answer: EventAnswer }
  /** People who only filled in for a day are gone by now, so their names come along. */
  | { kind: 'day'; report: DayReport; them: string; names: Record<string, string> }
  | { kind: 'round'; report: RoundReport }
  | { kind: 'special'; mine: OwnResult; line: string; changes: Change[] }
  /** Level 1, right after the match that did it. */
  | { kind: 'top' }
  /** Somebody has something to say. With `next` it is the welcome after the trial, with me on court. */
  | { kind: 'talk'; title: string; line: string; next?: string };

export interface Desk {
  page?: Page;
  /** News of this week, until the week is spent. */
  news?: News[];
  /** The line-up that is being made, for the match day of week `draftFor`. */
  draft?: LineUp;
  draftFor?: number;
  /** The last line-up that was played, to start the next one from. */
  lineUp?: LineUp;
  /** What the analysis has found so far about the player's own match. */
  study?: Judgement[];
  /** The player's last match with its analysis, to look at once more. */
  mine?: { title: string; live: SessionSave | null; study: Judgement[]; kit?: OutfitId | undefined };
  /** What was done with the last week, to start the next one from. */
  plan?: WeekPlan;
  /** How far the player is in the break: read how it went, turned down the offers. */
  read?: boolean;
  /** Rackets the player could buy when they last looked in the shop. */
  offers?: string[];
  /** The level whose signature the player wants to choose later. */
  later?: number | undefined;
  /** The signature I just made mine, and when: said once. */
  learned?: { id: string; count: number } | undefined;
  /** The first career of somebody new: parts of the week are introduced one by one. */
  first?: boolean;
  staying?: boolean;
}
