import type { Attribute } from '../sim/types.ts';

/** What an attribute is called on a label, on every screen and in every report. Short enough for a tile. */
export const SKILL_LABELS: Record<Attribute, string> = {
  speed: 'Speed', anticipation: 'Reading', stamina: 'Stamina', composure: 'Nerves', net: 'Volleys', lob: 'Lob',
  glass: 'Glass', ground: 'Drives', overhead: 'Bandeja', smash: 'Smash', serve: 'Serve', touch: 'Touch',
};

/** In a sentence, after "at" or "work on". */
export const SKILL_OBJECTS: Record<Attribute, string> = {
  speed: 'sprinting', anticipation: 'reading the game', stamina: 'long rallies', composure: 'staying calm', net: 'volleys', lob: 'lobs',
  glass: 'the back glass', ground: 'groundstrokes', overhead: 'bandejas', smash: 'smashes', serve: 'serves and returns', touch: 'soft shots',
};
