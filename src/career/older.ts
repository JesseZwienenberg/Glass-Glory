/** Careers from before something was in the game, brought up to date. Pure; `src/app/migrate.ts` says when. */
import { RIVALS } from '../content/rivals.ts';
import { MIRROR_SECOND } from '../content/mirror.ts';
import { knownAs } from '../sim/players.ts';
import { PLAINLY, traitsFor, type Trait } from '../sim/traits.ts';
import { ATTRIBUTES, type Attributes, type SimPlayer } from '../sim/types.ts';
import { ME, type Career } from './types.ts';

const isPlayer = (v: object): v is SimPlayer => 'attributes' in v && 'backhandGap' in v && 'style' in v;

/** What somebody turns out to be known for: the same people that they would be in a new career. */
function traitsOf(p: SimPlayer): readonly Trait[] {
  if (p.id === ME) return PLAINLY[p.style];
  if (p.id === MIRROR_SECOND.id) return MIRROR_SECOND.traits;
  return Object.hasOwn(RIVALS, p.id) ? RIVALS[p.id as keyof typeof RIVALS].traits : traitsFor(p.id, p.style);
}

/** Version 1: nobody had traits. Everybody gets them, and stays exactly as good as they were. A match that is being played goes on with the people it started with. */
export function withTraits(old: Career): Career {
  let moved = 0;
  const walk = (v: unknown, key = ''): unknown => {
    if (typeof v !== 'object' || v === null || key === 'live') return v;
    if (Array.isArray(v)) return v.map((x) => walk(x));
    if (isPlayer(v)) {
      if (v.traits) return v;
      // What I have trained stays where I put it, and so does what the story says about somebody.
      const asTheyAre = v.id === ME || (Object.hasOwn(RIVALS, v.id) && RIVALS[v.id as keyof typeof RIVALS].shape !== undefined);
      const next = knownAs(v, traitsOf(v), !asTheyAre);
      if (v.id === ME) moved = next.attributes.stamina - v.attributes.stamina;
      return next;
    }
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x, k)]));
  };
  const next = walk(old) as Career;
  const shift = (a: Attributes): Attributes => Object.fromEntries(ATTRIBUTES.map((k) => [k, Math.round((a[k] + moved) * 10) / 10])) as Attributes;
  // What I could do after every competition, on the same scale as today.
  return { ...next, version: 2, seasons: next.seasons.map((s) => ({ ...s, attributes: shift(s.attributes) })) };
}
