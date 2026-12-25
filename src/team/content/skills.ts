import type { Attribute } from '../../sim/types.ts';

/** How people at the club call the attributes, for sentences such as "... is where it hurts". */
export const SKILL_WORDS: Record<Attribute, string> = {
  speed: 'running',
  anticipation: 'reading the game',
  stamina: 'a long match',
  composure: 'pressure',
  net: 'the volley',
  lob: 'the lob',
  glass: 'the back glass',
  ground: 'a drive from the back',
  overhead: 'the bandeja',
  smash: 'the smash',
  serve: 'the serve',
  touch: 'anything soft',
};
