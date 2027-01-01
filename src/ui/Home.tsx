import { useState } from 'preact/hooks';
import { goCareer, goCreate, goSlots, slots } from '../app/career.ts';
import { book } from '../app/book.ts';
import { shownIn } from '../app/people.ts';
import { watchMatch } from '../app/exhibition.ts';
import { goPuzzles, today } from '../app/puzzles.ts';
import { giveUp, goSheet, notice, resume, saved, seatsOf, settingsOpen, stuck } from '../app/state.ts';
import { unsaved } from '../app/store.ts';
import { canInstall, install } from '../app/update.ts';
import { scoreText } from '../sim/score.ts';
import { Menu } from './icons.tsx';

const STUCK = {
  newer: 'The match on this phone was played in a newer version of the game. Close the game and open it again with a connection.',
  damaged: 'The match on this phone cannot be opened any more.',
};

/** The career that was played last, or an empty place to start one. Below it the way to the others, and the puzzles. */
function CareerButton() {
  const all = slots.value;
  const last = all.flatMap((s) => (s.state === 'ready' ? [s] : [])).sort((a, b) => b.card.at - a.card.at)[0];
  const none = all.every((s) => s.state === 'empty');
  return (
    <>
      {last ? (
        <button type="button" class="play" onClick={() => void goCareer(last.slot)}>
          Continue
          <small>{last.card.name}, {last.card.club}, {last.card.division}</small>
        </button>
      ) : (
        <button type="button" class="play" onClick={() => (none ? goCreate(1) : goSlots())}>Start a career</button>
      )}
      <div class="friendly">
        {!none && <button type="button" class="quiet" onClick={goSlots}>All careers</button>}
        <button type="button" class="quiet" onClick={goPuzzles}>
          Puzzles
          <small>{book.value.days[today()] ? 'Today\'s is done, there are more' : 'Today\'s is waiting'}</small>
        </button>
      </div>
    </>
  );
}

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
      {unsaved.value && <p class="notice bad" role="status">This phone refuses to save. If you close the game, your career is gone.</p>}
      <div class="actions">
        <CareerButton />
        <div class="friendly">
          {m && (
            <button type="button" class="quiet" onClick={resume}>
              {over ? 'Last friendly' : 'Go on with the friendly'}
              <small>{shownIn(m.title, seatsOf(m.save.setup))}, <span class="nowrap">{now}</span></small>
            </button>
          )}
          {/* A running match is only replaced after a second tap. */}
          <button type="button" class="quiet" onClick={() => (running && !sure ? setSure(true) : bad ? void giveUp().then(goSheet) : goSheet())}>
            {sure ? (bad ? 'Throw that match away?' : 'Leave the running match behind?') : m ? 'New friendly' : 'Play a friendly'}
            {!m && !sure && <small>One match, no strings attached</small>}
          </button>
        </div>
        <div class="friendly">
          <button type="button" class="quiet" onClick={watchMatch}>
            Watch a match
            <small>The computer plays all four</small>
          </button>
        </div>
        {canInstall() && <button type="button" class="quiet small" onClick={install}>Put the game on your home screen</button>}
      </div>
    </div>
  );
}
