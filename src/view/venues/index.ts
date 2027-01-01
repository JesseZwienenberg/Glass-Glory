import type { CourtId } from '../../data/courts.ts';
import { ahoy } from './ahoy.ts';
import { ARENAS } from './arenas.ts';
import { floodlight } from './floodlight.ts';
import { padelcasa } from './padelcasa.ts';
import { plaza } from './plaza.ts';
import { tch } from './tch.ts';
import type { Venue } from './venue.ts';

/** Builds a place. Only the one that is played at exists. */
export const VENUES: Record<CourtId, () => Venue> = { ahoy, floodlight, padelcasa, plaza, tch, ...ARENAS };
