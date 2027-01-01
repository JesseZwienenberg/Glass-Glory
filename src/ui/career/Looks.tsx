/** Choosing how I look, for a new career and later on. */
import { useEffect, useState } from 'preact/hooks';
import { restyle, styling } from '../../app/career.ts';
import { castMe, theDirector } from '../../app/state.ts';
import { meIn } from '../../career/clubs.ts';
import type { Career } from '../../career/types.ts';
import { meAs } from '../../data/cast.ts';
import { PARTS, bodyFrom, choose, complete, optionsOf, partsFor, type Looks } from '../../data/looks.ts';
import { faceOf } from '../../view/faces.ts';
import { isWoman } from '../../view/figure.ts';
import { NextOutfit } from '../Outfits.tsx';
import { Page, Top } from './parts.tsx';

const any = <T,>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!;
/** What is best seen from nearby. */
const NEAR = ['face', 'hairColor', 'skin', 'facial', 'glasses', 'tattoo', 'extra'];

/** How often the first choice comes: hair and skin are mostly as they are on the picture of a face, which looks best, and most people have nothing special. */
const USUAL: Readonly<Record<string, number>> = { hairColor: 0.6, skin: 0.6, facial: 0.6, glasses: 0.8, tattoo: 0.85, sleeve: 0.85, backhand: 0.8 };
export const surprise = (): Looks => PARTS.reduce<Looks>((l, p) => ({ ...l, [p.key]: (Math.random() < (USUAL[p.key] ?? 0) ? optionsOf(p, l)[0]! : any(optionsOf(p, l))).id }), {});

/** A button for every part: each tap gives the next choice. */
export function Parts({ look, set }: { look: Looks; set: (look: Looks, near: boolean) => void }) {
  return (
    <>
      <div class="parts">
        {partsFor(look).map((p) => {
          const can = optionsOf(p, look);
          const at = Math.max(0, can.findIndex((o) => o.id === look[p.key]));
          return (
            <button type="button" key={p.key} onClick={() => set(choose(look, p.key, can[(at + 1) % can.length]!.id), NEAR.includes(p.key))}>
              <small>{p.label}</small><strong>{can[at]!.name}</strong>
            </button>
          );
        })}
      </div>
      <NextOutfit class="outfit" />
      <button type="button" class="quiet small" onClick={() => set(surprise(), false)}>Surprise me</button>
    </>
  );
}

/** Me as I look now, also in a career from before there were faces to choose. */
function lookOf(c: Career): Looks {
  const me = meAs(bodyFrom(c.look));
  const woman = isWoman(me);
  return complete({ figure: woman ? 'woman' : 'man', face: faceOf(me, woman), ...c.look });
}

export function Styling({ c }: { c: Career }) {
  const [look, setLook] = useState(() => lookOf(c));
  const [near, setNear] = useState(true);
  const { name, leftHanded } = meIn(c).player;
  useEffect(() => {
    castMe(name, bodyFrom(look), leftHanded);
    theDirector().parade(0, { solo: true, near, lift: near ? 0.24 : 0.19 });
  }, [look, near]);
  const close = (): void => { styling.value = false; };
  return (
    <Page open top={<Top title="How you look" back={close} />}
      base={<button type="button" class="play" onClick={() => { restyle(look); close(); }}>That is me</button>}>
      <div class="maker"><Parts look={look} set={(l, n) => { setLook(l); setNear(n); }} /></div>
    </Page>
  );
}
