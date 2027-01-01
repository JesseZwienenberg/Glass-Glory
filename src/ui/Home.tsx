import type { ComponentChildren, RefObject } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { goCareer, goCreate, goSlots, slots } from '../app/career.ts';
import { book } from '../app/book.ts';
import { caption } from '../app/front.ts';
import { shownIn } from '../app/people.ts';
import { watchMatch } from '../app/exhibition.ts';
import { goPuzzles, today } from '../app/puzzles.ts';
import { giveUp, goSheet, notice, resume, saved, seatsOf, settingsOpen, stuck } from '../app/state.ts';
import { unsaved } from '../app/store.ts';
import { canInstall, install } from '../app/update.ts';
import { scoreText } from '../sim/score.ts';
import { Menu, Next } from './icons.tsx';

const STUCK = {
  newer: 'The match on this phone was played in a newer version of the game. Close the game and open it again with a connection.',
  damaged: 'The match on this phone cannot be opened any more.',
};

/** One of the big ways in, below the one that moves the game forward. */
function Way({ line, go, children }: { line: ComponentChildren; go: () => void; children: ComponentChildren }) {
  return (
    <button type="button" class="way" onClick={go}>
      <span>{children}<small>{line}</small></span>
      <Next />
    </button>
  );
}

/** What is going on in the highlight above the menu. Nobody has to hear that every few seconds. */
function Caption() {
  const now = caption.value;
  return now && <p class="caption" aria-hidden="true" key={now.what}><strong>{now.what}</strong><span>{now.who}</span></p>;
}

/** The film above the menu gets all the height that the menu leaves. */
function useFilm(): RefObject<HTMLDivElement | null> {
  const front = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const look = (): void => document.documentElement.style.setProperty('--film', `${front.current!.offsetTop + 14}px`);
    look();
    const watch = new ResizeObserver(look);
    watch.observe(front.current!);
    watch.observe(front.current!.parentElement!);
    return () => watch.disconnect();
  }, []);
  return front;
}

export function Home() {
  const front = useFilm();
  const m = saved.value;
  const [sure, setSure] = useState(false);
  const s = m?.save.state.score;
  const over = s?.winner !== null && s?.winner !== undefined;
  const bad = stuck.value;
  const running = (m && !over) || bad;
  const now = s ? [scoreText(s), over ? '' : `${s.games[0]}-${s.games[1]}`].filter(Boolean).join(' ') : '';
  const all = slots.value;
  const last = all.flatMap((x) => (x.state === 'ready' ? [x] : [])).sort((a, b) => b.card.at - a.card.at)[0];
  const none = all.every((x) => x.state === 'empty');
  return (
    <div class="home">
      <button type="button" class="tool corner-tool" aria-label="Settings" onClick={() => { settingsOpen.value = true; }}><Menu /></button>
      <Caption />
      <div class="front" ref={front}>
        <h1><span>Glass</span> <span>&amp; Glory</span></h1>
        {(bad || notice.value) && <p class="notice" role="status">{bad ? STUCK[bad] : notice.value}</p>}
        {unsaved.value && <p class="notice bad" role="status">This phone refuses to save. If you close the game, your career is gone.</p>}
        {/* The career that was played last, or an empty place to start one. */}
        {last ? (
          <button type="button" class="play" onClick={() => void goCareer(last.slot)}>
            Continue
            <small>{last.card.name}, {last.card.club}, {last.card.division}</small>
          </button>
        ) : (
          <button type="button" class="play" onClick={() => (none ? goCreate(1) : goSlots())}>Start a career</button>
        )}
        {/* A running match is only replaced after a second tap. */}
        <Way line={sure ? 'Tap again to start a new one' : 'One match, no strings attached'} go={() => (running && !sure ? setSure(true) : bad ? void giveUp().then(goSheet) : goSheet())}>
          {sure ? (bad ? 'Throw that match away?' : 'Leave the running match?') : 'Friendly match'}
        </Way>
        <Way line={book.value.days[today()] ? 'Today\'s is done, there are more' : 'Today\'s is waiting'} go={goPuzzles}>Puzzles</Way>
        <div class="others">
          {m && (
            <button type="button" class="quiet" onClick={resume}>
              {over ? 'Last friendly' : 'Go on with the friendly'}
              <small>{shownIn(m.title, seatsOf(m.save.setup))}, <span class="nowrap">{now}</span></small>
            </button>
          )}
          <button type="button" class="quiet" onClick={watchMatch}>Watch a match</button>
          {!none && <button type="button" class="quiet" onClick={goSlots}>All careers</button>}
        </div>
        {canInstall() && <button type="button" class="quiet small" onClick={install}>Put the game on your home screen</button>}
      </div>
    </div>
  );
}
