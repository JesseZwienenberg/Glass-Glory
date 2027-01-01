/** The places to play. Only what they look like: size, bounce and glass are the same everywhere. */

export type CourtId =
  | 'padelcasa' | 'plaza' | 'tch' | 'floodlight' | 'abudhabi' | 'asuncion' | 'barcelona' | 'bordeaux' | 'brussels' | 'buenosaires' | 'cancun' | 'dubai' |
  'durban' | 'germany' | 'gijon' | 'italy' | 'kuwait' | 'london' | 'madrid' | 'malaga' | 'mexico' | 'miami' | 'milano' | 'munich' | 'newgiza' | 'paris'
  | 'pretoria' | 'qatar' | 'riyadh' | 'ahoy' | 'valencia' | 'valladolid';

export interface Court {
  id: CourtId;
  name: string;
  line: string;
  /** Under a roof, in the open air, or both. */
  roof: 'always' | 'never' | 'either';
  /** Of the floor, for the little picture next to its name. */
  color: string;
  /** An arena of the Premier Padel tour. */
  tour?: true;
}

export const COURTS: readonly Court[] = [
  { id: 'padelcasa', name: 'Padelcasa', line: 'Grey, in a hall with curtains', roof: 'always', color: '#77787c' },
  { id: 'plaza', name: 'Plaza Padel', line: 'Blue, in a big dark hall', roof: 'always', color: '#1a4fa8' },
  { id: 'tch', name: 'TCH', line: 'Green, outside between the trees', roof: 'never', color: '#5f8f3a' },
  { id: 'floodlight', name: 'Floodlight', line: 'Glowing blue, at night', roof: 'either', color: '#1f66ff' },
  // The tour, from A to Z, as Jesse listed it on 1 January.
  { id: 'abudhabi', name: 'Abu Dhabi P1', line: 'A wall of white arches and gold light', roof: 'always', color: '#1467cc', tour: true },
  { id: 'asuncion', name: 'Asunción P2', line: 'A bright hall in red, white and blue', roof: 'always', color: '#1f6ad0', tour: true },
  { id: 'barcelona', name: 'Barcelona Finals', line: 'Deep blue light and purple boards', roof: 'always', color: '#1458b8', tour: true },
  { id: 'bordeaux', name: 'Bordeaux P2', line: 'On an ice rink, in the red of wine', roof: 'always', color: '#1c66cc', tour: true },
  { id: 'brussels', name: 'Brussels P2', line: 'A black court on red clay, in a tent by day', roof: 'always', color: '#2b3032', tour: true },
  { id: 'buenosaires', name: 'Buenos Aires P1', line: 'Sky blue and white, and full to the roof', roof: 'always', color: '#1763c8', tour: true },
  { id: 'cancun', name: 'Cancún P2', line: 'Outside between the palms', roof: 'never', color: '#2a72dc', tour: true },
  { id: 'dubai', name: 'Dubai P1', line: 'Gold, with the city at night behind you', roof: 'always', color: '#1763c8', tour: true },
  { id: 'durban', name: 'Durban P1', line: 'Green and gold on a sea-green floor', roof: 'always', color: '#1a6ccc', tour: true },
  { id: 'germany', name: 'Germany P2', line: 'Bright blue in the dark', roof: 'always', color: '#0a74ec', tour: true },
  { id: 'gijon', name: 'Gijón P2', line: 'A light sports hall in sea green', roof: 'always', color: '#1f6acb', tour: true },
  { id: 'italy', name: 'Italy Major', line: 'In the open stadium in Rome, by day', roof: 'never', color: '#2347c9', tour: true },
  { id: 'kuwait', name: 'Kuwait Major', line: 'White robes in front, orange light behind', roof: 'always', color: '#2a63dd', tour: true },
  { id: 'london', name: 'London P1', line: 'A grey court in a full arena', roof: 'always', color: '#3a4142', tour: true },
  { id: 'madrid', name: 'Madrid P1', line: 'The big arena, all in red', roof: 'always', color: '#1a5fc0', tour: true },
  { id: 'malaga', name: 'Málaga P1', line: 'Dark, with violet light on the stands', roof: 'always', color: '#1d62ad', tour: true },
  { id: 'mexico', name: 'Mexico Major', line: 'In the open air at night', roof: 'never', color: '#1066e0', tour: true },
  { id: 'miami', name: 'Miami P1', line: 'Pink, turquoise and a sunset', roof: 'always', color: '#1767d4', tour: true },
  { id: 'milano', name: 'Milano P1', line: 'Purple light and full stands', roof: 'always', color: '#0a55bd', tour: true },
  { id: 'munich', name: 'Munich P2', line: 'Steep stands in white and blue', roof: 'always', color: '#1766d0', tour: true },
  { id: 'newgiza', name: 'NewGiza P2', line: 'In the desert, in sight of the pyramids', roof: 'never', color: '#2c6fd8', tour: true },
  { id: 'paris', name: 'Paris Major', line: 'In the tennis stadium, in the sun', roof: 'never', color: '#2a50cf', tour: true },
  { id: 'pretoria', name: 'Pretoria P1', line: 'Warm light with the purple of jacarandas', roof: 'always', color: '#1764ca', tour: true },
  { id: 'qatar', name: 'Qatar Major', line: 'A wall with golden letters, and flowers', roof: 'always', color: '#2d6fe6', tour: true },
  { id: 'riyadh', name: 'Riyadh Season P1', line: 'A show in purple and green', roof: 'always', color: '#1a62cc', tour: true },
  { id: 'ahoy', name: 'Rotterdam P2', line: 'Bright blue, in the full Ahoy', roof: 'always', color: '#1282dc', tour: true },
  { id: 'valencia', name: 'Valencia P1', line: 'Sea-green light on full stands', roof: 'always', color: '#0c57c4', tour: true },
  { id: 'valladolid', name: 'Valladolid P2', line: 'On the Plaza Mayor, between the old houses', roof: 'never', color: '#2767d2', tour: true },
];

export const HOME_COURT: CourtId = 'padelcasa';

/** Also for a name that this version doesn't know. */
export const courtOf = (id: string): Court => COURTS.find((c) => c.id === id) ?? COURTS[0]!;

/** Where a match is really played: wind and rain don't come into a hall, so a match in the open air goes to TCH. */
export const courtFor = (chosen: CourtId, indoor: boolean): CourtId => (!indoor && courtOf(chosen).roof === 'always' ? 'tch' : chosen);
