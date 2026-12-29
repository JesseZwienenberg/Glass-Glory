/** What somebody who watches a replay can do with it: choose who films, stand still and slow down. */
import { useState } from 'preact/hooks';
import { pickCamera, watchWith, watching } from '../app/again.ts';
import { theDirector } from '../app/state.ts';
import { VIEWS, type View, type Watch } from '../view/director.ts';
import { Deep, Eye, Flat, Free, Go, Head, Pause, Reel } from './icons.tsx';

export const VIEW_NAMES: Record<View, string> = { behind: 'From behind', head: 'Behind your head', above: 'From above', eyes: 'Through your own eyes' };
export const VIEW_ICONS = { behind: Deep, head: Head, above: Flat, eyes: Eye };

const ALL: readonly Watch[] = ['film', ...VIEWS, 'free'];
const NAMES: Record<Watch, string> = { film: 'TV cameras', ...VIEW_NAMES, free: 'Free camera' };
const SHORT: Record<Watch, string> = { film: 'TV', behind: 'Behind', head: 'Head', above: 'Above', eyes: 'Eyes', free: 'Free' };
const ICONS = { film: Reel, ...VIEW_ICONS, free: Free };

/** One button with the camera of now, and all of them next to each other once that has been tapped. Then they stay, to try them out. */
export function Cameras() {
  const [open, setOpen] = useState(false);
  const { who } = watching.value;
  return (
    <div class="views" role="group" aria-label="Who films the replay">
      {(open ? ALL : [who]).map((w) => {
        const Icon = ICONS[w];
        if (!open) return <button type="button" key="fold" class="tool named" aria-expanded={false} aria-label={`Camera: ${NAMES[w]}. Change it`} onClick={() => { theDirector().stay(); setOpen(true); }}><Icon /><small>Camera</small></button>;
        return <button type="button" key={w} class="tool named" aria-pressed={w === who} aria-label={NAMES[w]} onClick={() => { if (w === who) theDirector().reset(); else pickCamera(theDirector(), w); }}><Icon /><small>{SHORT[w]}</small></button>;
      })}
    </div>
  );
}

/** For whoever has chosen a camera: with the film crew it only keeps the picture calm to leave these out. */
export function Clockwork() {
  const { who, slow, paused } = watching.value;
  if (who === 'film' && !paused && !slow) return null;
  return (
    <>
      <button type="button" class="see-again" aria-pressed={slow} onClick={() => watchWith(theDirector(), { slow: !slow })}>Slow</button>
      <button type="button" class="see-again" aria-label={paused ? 'Go on' : 'Pause'} onClick={() => watchWith(theDirector(), { paused: !paused })}>{paused ? <Go /> : <Pause />}</button>
    </>
  );
}
