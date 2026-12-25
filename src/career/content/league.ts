import type { Attribute } from '../../sim/types.ts';
import type { Personality } from '../../team/types.ts';
import type { Season, Spirit } from '../types.ts';

/** Two divisions per level, from 8B at the bottom to 1A at the top. */
export const DIVISIONS = 16;

export const POOL_SIZE = 6;
export const MATCH_DAYS = 5;

export interface SpiritSpec {
  label: string;
  /** What is good about playing here, and what is not. For the offer. */
  pitch: string;
  catch: string;
  personalities: readonly Personality[];
  /** Number of players, lowest and highest. */
  size: readonly [number, number];
  /** Spread of the ratings around the average of the team. */
  spread: number;
  /** Levels a team-mate gains per year, added to what is normal. */
  growth: number;
  /** Chance that somebody can come on a match day. */
  availability: number;
  /** Share of match days people expect to play. */
  expects: number;
  mood: number;
}

export const SPIRIT_SPECS: Record<Spirit, SpiritSpec> = {
  family: {
    label: 'Family club',
    pitch: 'Everybody stays for dinner, and hardly anybody ever leaves.',
    catch: 'Nobody here has ever been in a hurry to get promoted.',
    personalities: ['loyal', 'calm', 'joker', 'grafter'],
    size: [7, 8], spread: 0.4, growth: -0.05, availability: 0.97, expects: 0.6, mood: 0.3,
  },
  hungry: {
    label: 'Hungry team',
    pitch: 'They want to go up and train like they mean it.',
    catch: 'Everybody wants to play every match day. Everybody.',
    personalities: ['ambitious', 'proud', 'fiery'],
    size: [7, 8], spread: 0.3, growth: 0.12, availability: 0.99, expects: 0.9, mood: 0,
  },
  academy: {
    label: 'Young team',
    pitch: 'Average age twenty-one. Next year they will be a lot better.',
    catch: 'Next year. For now they hit the ball as hard as they think it needs.',
    personalities: ['ambitious', 'fiery', 'worrier', 'joker'],
    size: [6, 7], spread: 0.45, growth: 0.3, availability: 0.96, expects: 0.8, mood: 0.1,
  },
  oldBoys: {
    label: 'Old hands',
    pitch: 'Forty years of padel tricks, and pairs who know each other blind.',
    catch: 'Their knees know the weather forecast before you do.',
    personalities: ['calm', 'joker', 'loyal', 'proud'],
    size: [7, 9], spread: 0.35, growth: -0.25, availability: 0.94, expects: 0.5, mood: 0.2,
  },
  social: {
    label: 'Third-half team',
    pitch: 'The best bar in the league. Nobody minds a week on the bench.',
    catch: 'On match day two or three of them will have a reason not to come.',
    personalities: ['joker', 'calm', 'grafter', 'loyal'],
    size: [8, 9], spread: 0.45, growth: -0.02, availability: 0.84, expects: 0.35, mood: 0.35,
  },
  chaos: {
    label: 'Loose cannons',
    pitch: 'Two or three players who can beat anybody on a good day.',
    catch: 'And two or three who can lose to anybody on the same day.',
    personalities: ['fiery', 'proud', 'joker', 'worrier'],
    size: [6, 8], spread: 0.65, growth: 0.05, availability: 0.92, expects: 0.75, mood: -0.05,
  },
};

/** What a trainer is known for, to put after "The trainer is good at ...". */
export const COACH_WORDS: Record<Attribute, string> = {
  speed: 'getting people to run',
  anticipation: 'reading the game',
  stamina: 'long, sweaty sessions',
  composure: 'keeping heads cool',
  net: 'volleys',
  lob: 'lobs',
  glass: 'the back glass',
  ground: 'drives from the back',
  overhead: 'bandejas and víboras',
  smash: 'smashes',
  serve: 'serves and returns',
  touch: 'the soft hand',
};

export const SEASON_NAMES: Record<Season, string> = { winter: 'Winter', spring: 'Spring', summer: 'Summer', autumn: 'Autumn' };

/** Invented clubs. The first word that matters is used on small screens. */
export const CLUB_NAMES = [
  'De Dode Hoek', 'Het Natte Glas', 'Achterwand', 'Kooi en Co', 'De Laatste Lob', 'Netkoord', 'Gouden Punt',
  'De Bandeja Boeren', 'Dubbelfout', 'Polder Padel', 'De Derde Helft', 'Tegen het Hek', 'Glasbak', 'De Viboranen',
  'Smash en Bitterbal', 'Uit de Hoek', 'De Lange Rally', 'Zijwand', 'Lob en Liefde', 'Wind Mee', 'De Stuiterbal',
  'Het Vierde Glas', 'Chiquita Banana', 'De Muurbloempjes', 'Raak', 'Onder de Lat', 'De Nachtploeg', 'Ballenvangers',
  'Tiebreak Twente', 'De Glaszetters', 'Zandhappers', 'Net Niet', 'Net Wel', 'De Servicelijn', 'Kunstgras',
  'Dijkzicht', 'De Koude Kooi', 'Matchpoint Maas', 'De Omloop', 'Buiten de Lijn', 'Hekwerk', 'De Blauwe Baan',
] as const;
