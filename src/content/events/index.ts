import type { EventSpec } from '../../story/types.ts';
import { CLUB_EVENTS } from './club.ts';
import { MATCH_EVENTS } from './match.ts';
import { MATE_EVENTS } from './mates.ts';
import { MY_EVENTS } from './me.ts';
import { RIVAL_EVENTS } from './rivals.ts';

/** Every event of the game. An id is forever: saves point to it. */
export const EVENTS: readonly EventSpec[] = [...MATE_EVENTS, ...MY_EVENTS, ...CLUB_EVENTS, ...MATCH_EVENTS, ...RIVAL_EVENTS];
