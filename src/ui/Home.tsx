import { useState } from 'preact/hooks';
import { goSheet, resume, saved, settingsOpen } from '../app/state.ts';
import { canInstall, install } from '../app/update.ts';
import { scoreText } from '../sim/score.ts';
import { Menu } from './icons.tsx';

export function Home() {
  const m = saved.value;
  const [sure, setSure] = useState(false);
  const s = m?.save.state.score;
  const over = s?.winner !== null && s?.winner !== undefined;
  const now = s ? [scoreText(s), over ? '' : `${s.games[0]}-${s.games[1]}`].filter(Boolean).join(' ') : '';
  return (
    <div class="home">
      <button type="button" class="tool corner-tool" aria-label="Settings" onClick={() => { settingsOpen.value = true; }}><Menu /></button>
      <h1><span>Glass</span><span>&amp; Glory</span></h1>
      <div class="actions">
        {m && (
          <button type="button" class="play" onClick={resume}>
            {over ? 'Last match' : 'Continue'}
            <small>{m.title}, {now}</small>
          </button>
        )}
        {/* A running match is only replaced after a second tap. */}
        <button type="button" class={m ? 'quiet' : 'play'} onClick={() => (m && !over && !sure ? setSure(true) : goSheet())}>
          {!m ? 'Play a match' : sure ? 'Leave the running match behind?' : 'New match'}
        </button>
        {canInstall() && <button type="button" class="quiet small" onClick={install}>Put the game on your home screen</button>}
      </div>
    </div>
  );
}
