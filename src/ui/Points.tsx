/** After a match: the points that I played, to watch again on court. */
import { useEffect, useMemo, useState } from 'preact/hooks';
import type { Film } from '../match/film.ts';
import { nicest, playedIn, type Played } from '../match/played.ts';
import type { SessionSave } from '../match/session.ts';
import type { Names } from '../match/story.ts';
import { showAgain, type Again } from '../app/again.ts';
import { LAYER } from '../app/back.ts';
import { settings } from '../app/settings.ts';
import { theDirector } from '../app/state.ts';
import { useBack } from './back.ts';
import { Replay } from './Match.tsx';
import { Close } from './icons.tsx';

/** How many there are at first: the ones that are nicest to watch. */
const FEW = 3;

/** The points that I played, to watch again. */
export function Points({ save, names, open }: { save: SessionSave; names: Names; open: (p: Played) => void }) {
  const all = useMemo(() => playedIn(save, names), [save, names]);
  const [every, setEvery] = useState(false);
  const best = useMemo(() => nicest(all, FEW), [all]);
  if (!all.length) return null;
  return (
    <section>
      <h2>{every ? 'Every point you played' : 'Watch again'}</h2>
      <ol class="moments">
        {(every ? all : best).map((p) => (
          <li key={p.key}>
            <button type="button" onClick={() => open(p)}>
              <span class="what"><strong>{p.line}</strong><small>{p.when}</small></span>
              <span class={p.won ? 'cost won' : 'cost'}>{p.won ? 'Won' : 'Lost'}<small>{p.film.strokes.length === 1 ? '1 shot' : `${p.film.strokes.length} shots`}</small></span>
            </button>
          </li>
        ))}
      </ol>
      {all.length > FEW && <button type="button" class="more" onClick={() => setEvery(!every)}>{every ? 'Only the best ones' : `All ${all.length} points you played`}</button>}
    </section>
  );
}

/** One of them, back on court. */
export function PointAgain({ film, when, names, leave }: { film: Film; when: string; names: Names; leave: () => void }) {
  const [again, say] = useState<Again>({ what: '', who: '' });
  const [over, setOver] = useState(false);
  useBack(leave, LAYER.page);
  const run = (whole: boolean): void => {
    setOver(false);
    showAgain(theDirector(), film, names, whole, say);
  };
  useEffect(() => {
    const d = theDirector();
    d.on = { ...d.on, freeze: undefined, over: undefined, drag: undefined, undrag: undefined, steer: undefined, end: () => setOver(true) };
    d.view = settings.value.view;
    run(false);
    return () => { d.on = { ...d.on, again: undefined, end: undefined }; };
  }, [film]);
  return (
    <div class="moment-view">
      <div class="top">
        <button type="button" class="tool" aria-label="Back to the overview" onClick={leave}><Close /></button>
        <p class="moment">{when}</p>
      </div>
      <Replay again={again} whole={() => run(true)} once={over ? () => run(false) : undefined} />
    </div>
  );
}
