/** The places to play. Only what they look like: size, bounce and glass are the same everywhere. */

export type CourtId = 'padelcasa' | 'plaza' | 'tch' | 'ahoy' | 'floodlight';

export interface Court {
  id: CourtId;
  name: string;
  line: string;
  /** Under a roof, in the open air, or both. */
  roof: 'always' | 'never' | 'either';
}

export const COURTS: readonly Court[] = [
  { id: 'padelcasa', name: 'Padelcasa', line: 'Grey, in a hall with curtains', roof: 'always' },
  { id: 'plaza', name: 'Plaza Padel', line: 'Blue, in a big dark hall', roof: 'always' },
  { id: 'tch', name: 'TCH', line: 'Green, outside between the trees', roof: 'never' },
  { id: 'ahoy', name: 'Rotterdam Ahoy', line: 'Blue, in a full arena', roof: 'always' },
  { id: 'floodlight', name: 'Floodlight', line: 'Glowing blue, at night', roof: 'either' },
];

export const HOME_COURT: CourtId = 'padelcasa';

/** Also for a name that this version doesn't know. */
export const courtOf = (id: string): Court => COURTS.find((c) => c.id === id) ?? COURTS[0]!;

/** Where a match is really played: wind and rain don't come into a hall, so a match in the open air goes to TCH. */
export const courtFor = (chosen: CourtId, indoor: boolean): CourtId => (!indoor && courtOf(chosen).roof === 'always' ? 'tch' : chosen);
