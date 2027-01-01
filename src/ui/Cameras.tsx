/** What somebody who watches a replay can do with it: choose who films, stand still and slow down. */
import { useEffect, useState } from 'preact/hooks';
import { pickCamera, watchWith, watching } from '../app/again.ts';
import { change } from '../app/settings.ts';
import { theDirector } from '../app/state.ts';
import { VIEWS, type View, type Watch } from '../view/director.ts';
import { Deep, Eye, Flat, Free, Go, Head, Pause, Reel, Screen } from './icons.tsx';

export const VIEW_NAMES: Record<View, string> = { behind: 'From behind', tv: 'From behind, low as on TV', head: 'Behind your head', above: 'From above', eyes: 'Through your own eyes' };
export const VIEW_ICONS = { behind: Deep, tv: Screen, head: Head, above: Flat, eyes: Eye };

const ALL: readonly Watch[] = ['film', ...VIEWS, 'free'];
const NAMES: Record<Watch, string> = { film: 'TV cameras', ...VIEW_NAMES, free: 'Free camera' };
const SHORT: Record<Watch, string> = { film: 'TV', behind: 'Behind', tv: 'Low', head: 'Head', above: 'Above', eyes: 'Eyes', free: 'Free' };
const ICONS = { film: Reel, ...VIEW_ICONS, free: Free };

/** Where I look from in a rally: all of them next to each other, or only the one of now until I tap it. They fold up again when I pick one, and in every new `phase` if there is one. */
export function Views({ view, all = false, phase, pick = (v) => change({ view: v }) }: { view: View; all?: boolean; phase?: string; pick?: (v: View) => void }) {
  const [unfolded, unfold] = useState(false);
  useEffect(() => unfold(false), [phase, view]);
  const open = unfolded || all;
  return (
    <div class={open ? 'views open' : 'views'} role="group" aria-label="Where you look from">
      {(open ? VIEWS : [view]).map((v) => {
        const Icon = VIEW_ICONS[v];
        if (!open) return <button type="button" key="fold" class="tool" aria-expanded={false} aria-label={`${VIEW_NAMES[v]}. Change the view`} onClick={() => unfold(true)}><Icon /></button>;
        return <button type="button" key={v} class="tool" aria-pressed={v === view} aria-label={VIEW_NAMES[v]} onClick={() => { unfold(false); if (v === view) theDirector().straighten(); else pick(v); }}><Icon /></button>;
      })}
    </div>
  );
}

/** One button with the camera of now, and all of them next to each other once that has been tapped. Then they stay, to try them out. */
export function Cameras() {
  const [open, setOpen] = useState(false);
  const { who } = watching.value;
  return (
    <div class="views" role="group" aria-label="Who films the replay">
      {(open ? ALL : [who]).map((w) => {
        const Icon = ICONS[w];
        if (!open) return <button type="button" key="fold" class="tool named" aria-expanded={false} aria-label={`Camera: ${NAMES[w]}. Change it`} onClick={() => { theDirector().wake(); setOpen(true); }}><Icon /><small>Camera</small></button>;
        return <button type="button" key={w} class="tool named" aria-pressed={w === who} aria-label={NAMES[w]} onClick={() => { if (w === who) theDirector().reset(); else pickCamera(theDirector(), w); }}><Icon /><small>{SHORT[w]}</small></button>;
      })}
    </div>
  );
}

/** The film crew slows down by itself where that is worth it, so "Slow" is only there for whoever has a camera of their own. */
export function Clockwork() {
  const { who, slow, paused } = watching.value;
  return (
    <>
      {(who !== 'film' || slow) && <button type="button" class="see-again" aria-pressed={slow} onClick={() => watchWith(theDirector(), { slow: !slow })}>Slow</button>}
      <button type="button" class="see-again" aria-label={paused ? 'Play' : 'Pause'} onClick={() => watchWith(theDirector(), { paused: !paused })}>{paused ? <Go /> : <Pause />}</button>
    </>
  );
}
