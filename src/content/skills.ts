import type { Attribute } from '../sim/types.ts';

/** What an attribute is called on a label. */
export const SKILL_LABELS: Record<Attribute, string> = {
  speed: 'Speed', anticipation: 'Anticipation', stamina: 'Stamina', composure: 'Composure', net: 'Net play', lob: 'Lob',
  glass: 'Back glass', ground: 'Groundstrokes', overhead: 'Bandeja and víbora', smash: 'Smash', serve: 'Serve and return', touch: 'Touch',
};

/** In a sentence, after "at" or "work on". */
export const SKILL_OBJECTS: Record<Attribute, string> = {
  speed: 'sprinting', anticipation: 'reading the game', stamina: 'long rallies', composure: 'staying calm', net: 'volleys', lob: 'lobs',
  glass: 'the back glass', ground: 'groundstrokes', overhead: 'bandejas', smash: 'smashes', serve: 'serves and returns', touch: 'soft shots',
};
