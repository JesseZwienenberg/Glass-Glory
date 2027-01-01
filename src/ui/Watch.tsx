/** A match that the computer plays, for whoever just wants to look. Nothing here has to be touched. */
import { useEffect } from 'preact/hooks';
import { LAYER } from '../app/back.ts';
import { exhibition, leaveExhibition, shownLevel, watchAt, type Exhibition } from '../app/exhibition.ts';
import { letCall } from '../app/let.ts';
import { change, settings } from '../app/settings.ts';
import { wide } from '../app/shape.ts';
import { bendsTo, fourNow, settingsOpen, theDirector } from '../app/state.ts';
import { FRIENDLY_LEVELS } from '../match/friendly.ts';
import { useBack } from './back.ts';
import { Cameras, Views } from './Cameras.tsx';
import { Back, Forward, Go, Menu, Next, Pause, Rewind } from './icons.tsx';
import { Replay, Words } from './Match.tsx';
import { ScoreBoard } from './Score.tsx';

export function WatchScreen() {
  const e = exhibition.value;
  return e && <Court e={e} />;
}

/** Two arrows with the level in between: the match starts over with everybody at that level who has none of their own. */
function Level() {
  const now = shownLevel();
  const i = Math.max(0, FRIENDLY_LEVELS.findIndex((l) => l.level === now));
  const to = (by: number) => () => watchAt(FRIENDLY_LEVELS[i + by]!.level);
  return (
    <div class="grade" role="group" aria-label="Everybody plays at">
      <button type="button" class="tool" aria-label="Weaker players" disabled={i === 0} onClick={to(-1)}><Back /></button>
      <span aria-live="polite"><small>Level</small><strong>{now}</strong></span>
      <button type="button" class="tool" aria-label="Better players" disabled={i === FRIENDLY_LEVELS.length - 1} onClick={to(1)}><Next /></button>
    </div>
  );
}

function Court({ e }: { e: Exhibition }) {
  const phase = e.phase.value;
  const shout = e.shout.value;
  const paused = e.paused.value;
  const big = wide.value;
  const view = big ? settings.value.wideView : settings.value.view;
  const replays = phase === 'replay';
  const over = e.score.value.winner !== null;
  const menu = settingsOpen.value;
  useEffect(() => { theDirector().view = view; }, [view, e]);
  useEffect(() => e.hold(menu), [menu, e]);
  useBack(replays ? () => e.leaveReplay() : undefined, LAYER.page);
  return (
    <div class={phase === 'live' ? 'match watch running' : 'match watch'}>
      <div class="head">
        <div class="corner">
          <ScoreBoard score={e.score.value} server={e.server.value} names={e.names.names} me={e.names.me} slim={phase === 'live' && !big} />
          {e.about.value && (phase === 'walk' || phase === 'live') && <p class="moment"><strong>{e.about.value}</strong></p>}
        </div>
        <div class="tools">
          <button type="button" class="tool" aria-label="Stop watching" onClick={leaveExhibition}><Back /></button>
          <button type="button" class="tool" aria-label="Menu" onClick={() => { settingsOpen.value = true; }}><Menu /></button>
          {replays ? <Cameras /> : <Views view={view} pick={(v) => change(big ? { wideView: v } : { view: v })} />}
          {!replays && e.asks.value && <button type="button" class="tool named" aria-label="Watch the last point again" onClick={() => e.askAgain()}><Rewind /><small>Replay</small></button>}
        </div>
      </div>
      {letCall.value > 0 && phase !== 'ending' && <p class="said" key={`let ${letCall.value}`} role="status">Let</p>}
      {phase === 'ending' && shout && (
        <div class={`lower ending ${shout.good ? 'good' : 'bad'}`} role="status">
          <strong class="shout">{shout.text}</strong>
          <p class="line">{e.caption.value}</p>
        </div>
      )}
      {phase === 'encore' && <div class="lower replay encore" role="status"><Words again={e.again.value} /></div>}
      {replays ? (
        <Replay again={e.again.value} whole={() => e.fromStart()}>
          <div class="go"><button type="button" class="play" onClick={() => e.leaveReplay()}>{over ? 'Rematch' : 'Back to the match'}</button></div>
        </Replay>
      ) : (
        <div class="controls">
          {bendsTo(fourNow()) && <Level />}
          <button type="button" class="tool" aria-label={paused ? 'Play' : 'Pause'} onClick={() => e.pause()}>{paused ? <Go /> : <Pause />}</button>
          <button type="button" class="onward" onClick={() => e.skip()}>{over ? 'Rematch' : 'Next point'}<Forward /></button>
        </div>
      )}
    </div>
  );
}
