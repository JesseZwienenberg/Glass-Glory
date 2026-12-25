import { useState } from 'preact/hooks';
import { giveUp, goSheet, notice, resume, saved, settingsOpen, stuck } from '../app/state.ts';
import { unsaved } from '../app/store.ts';
import { canInstall, install } from '../app/update.ts';
import { scoreText } from '../sim/score.ts';
import { Menu } from './icons.tsx';

const STUCK = {
  newer: 'The match on this phone was played in a newer version of the game. Close the game and open it again with a connection.',
  damaged: 'The match on this phone cannot be opened any more.',
};

export function Home() {
  const m = saved.value;
  const [sure, setSure] = useState(false);
  const s = m?.save.state.score;
  const over = s?.winner !== null && s?.winner !== undefined;
  const bad = stuck.value;
  const running = (m && !over) || bad;
  const now = s ? [scoreText(s), over ? '' : `${s.games[0]}-${s.games[1]}`].filter(Boolean).join(' ') : '';
  return (
    <div class="home">
      <button type="button" class="tool corner-tool" aria-label="Settings" onClick={() => { settingsOpen.value = true; }}><Menu /></button>
      <h1><span>Glass</span><span>&amp; Glory</span></h1>
      {(bad || notice.value) && <p class="notice" role="status">{bad ? STUCK[bad] : notice.value}</p>}
      {unsaved.value && <p class="notice bad" role="status">This phone refuses to save. If you close the game, your match is gone.</p>}
      <div class="actions">
        {m && (
          <button type="button" class="play" onClick={resume}>
            {over ? 'Last match' : 'Continue'}
            <small>{m.title}, {now}</small>
          </button>
        )}
        {/* A running match is only replaced after a second tap. */}
        <button type="button" class={m ? 'quiet' : 'play'} onClick={() => (running && !sure ? setSure(true) : bad ? void giveUp().then(goSheet) : goSheet())}>
          {sure ? (bad ? 'Throw that match away?' : 'Leave the running match behind?') : m ? 'New match' : 'Play a match'}
        </button>
        {canInstall() && <button type="button" class="quiet small" onClick={install}>Put the game on your home screen</button>}
      </div>
    </div>
  );
}
