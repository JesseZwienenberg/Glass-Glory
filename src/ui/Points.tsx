/** After a match: the points that I played, to watch again on court. */
import { useEffect, useState } from 'preact/hooks';
import type { Played } from '../match/played.ts';
import type { Names } from '../match/story.ts';
import { freshEyes, showAgain, type Again } from '../app/again.ts';
import { LAYER } from '../app/back.ts';
import { settings } from '../app/settings.ts';
import { theDirector } from '../app/state.ts';
import { useBack } from './back.ts';
import { Cameras } from './Cameras.tsx';
import { Replay } from './Match.tsx';
import { Back, Close, Next } from './icons.tsx';

interface PointsProps {
  shown: readonly Played[];
  /** How many there are in all, and whether those are the ones that are shown. */
  count: number;
  every: boolean;
  setEvery: (on: boolean) => void;
  open: (p: Played) => void;
}

/** The list on the page after a match. */
export function Points({ shown, count, every, setEvery, open }: PointsProps) {
  if (!count) return null;
  return (
    <section>
      <h2>{every ? 'Every point you played' : 'Watch again'}</h2>
      <ol class="moments">
        {shown.map((p) => (
          <li key={p.key} data-row={`p${p.key}`}>
            <button type="button" onClick={() => open(p)}>
              <span class="what"><strong>{p.line}</strong><small>{p.when}</small></span>
              <span class={p.won ? 'cost won' : 'cost'}>{p.won ? 'Won' : 'Lost'}<small>{p.film.strokes.length === 1 ? '1 shot' : `${p.film.strokes.length} shots`}</small></span>
            </button>
          </li>
        ))}
      </ol>
      {(every || count > shown.length) && <button type="button" class="more" onClick={() => setEvery(!every)}>{every ? 'Only the best ones' : `All ${count} points you played`}</button>}
    </section>
  );
}

/** How far the picture is raised, as a share of the screen: there is a row of buttons under the words. */
const RAISED = 0.1;

/** One of them, back on court, and the others of the list from there. */
export function PointAgain({ p, among, names, go }: { p: Played; among: readonly Played[]; names: Names; go: (p: Played | null) => void }) {
  const [again, say] = useState<Again>({ what: '', who: '' });
  const leave = (): void => go(null);
  useBack(leave, LAYER.page);
  const run = (whole: boolean): void => showAgain(theDirector(), p.film, names, whole, say, RAISED);
  // The camera stays for all points that I look at now.
  useEffect(() => {
    freshEyes(theDirector());
    return () => { theDirector().on.takes = undefined; };
  }, []);
  useEffect(() => {
    const d = theDirector();
    d.on = { ...d.on, freeze: undefined, over: undefined, end: undefined, drag: undefined, undrag: undefined, swipe: undefined };
    d.view = settings.value.view;
    run(false);
    return () => { d.on = { ...d.on, again: undefined }; };
  }, [p]);
  const at = among.indexOf(p);
  const [was, next] = [among[at - 1], among[at + 1]];
  return (
    <div class="moment-view">
      <div class="top">
        <button type="button" class="tool" aria-label="Back to the overview" onClick={leave}><Close /></button>
        <p class="moment">{p.when}</p>
        <div class="tools"><Cameras /></div>
      </div>
      <Replay again={again} whole={() => run(true)}>
        <div class="go">
          <button type="button" class="tool" aria-label="Previous point" disabled={!was} onClick={() => go(was!)}><Back /></button>
          <button type="button" class="play" onClick={() => run(false)}>Watch again</button>
          <button type="button" class="tool" aria-label="Next point" disabled={!next} onClick={() => go(next!)}><Next /></button>
        </div>
      </Replay>
    </div>
  );
}
