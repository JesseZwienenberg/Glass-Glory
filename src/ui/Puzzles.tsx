import { useEffect, useMemo, useState } from 'preact/hooks';
import { teamOf } from '../sim/court.ts';
import { chanceFor, dayBefore, puzzleOn } from '../puzzles/book.ts';
import { SET } from '../puzzles/set.ts';
import type { Mark } from '../puzzles/types.ts';
import { MARK_TEXT, hardness, verdictLine, whyNot, whyRight } from '../puzzles/words.ts';
import { describe, explain } from '../match/explain.ts';
import { unpackChoice } from '../match/session.ts';
import type { Names } from '../match/story.ts';
import { book } from '../app/book.ts';
import { again, answer, answerOf, failed, goPuzzles, leavePuzzles, playDay, playMore, playOwn, revealed, task, today, type Answer, type Task } from '../app/puzzles.ts';
import { namesOf, play } from '../app/state.ts';
import { MatchScreen } from './Match.tsx';
import { Page, Top } from './career/parts.tsx';
import { showMoment } from './moment.ts';
import { Close } from './icons.tsx';

/** A sign next to the colour, so a mark also reads without it. */
const SIGN: Record<Mark, string> = { solved: '!', close: '≈', missed: '?' };
const SignOf = ({ mark }: { mark: Mark }) => <b class={`badge ${mark}`} aria-hidden="true">{SIGN[mark]}</b>;

export function Puzzles() {
  if (play.value) return <MatchScreen />;
  const t = task.value;
  if (t && failed.value) return <Failed />;
  if (t && answer.value) return <Verdict key={t.tries} t={t} a={answer.value} />;
  return <List />;
}

const dayName = (day: string, o: Intl.DateTimeFormatOptions): string => new Date(`${day}T12:00:00`).toLocaleDateString('en-GB', o);

function List() {
  const b = book.value;
  const now = today();
  const done = b.days[now];
  const own = b.mistakes.length;
  const daily = puzzleOn(SET, now);
  const week = Array.from({ length: 7 }, (_, i) => dayBefore(now, 6 - i));
  return (
    <Page top={<Top title="Puzzles" sub="One ball, one best answer" back={leavePuzzles} label="Front page" />}>
      <section class="puzzle-rating">
        <div><strong>{b.rating}</strong><span>Puzzle rating</span></div>
        <ol aria-label="The last seven days">
          {week.map((d) => (
            <li key={d} class={d === now ? 'now' : ''}>
              <span>{dayName(d, { weekday: 'short' })}</span>
              {b.days[d] ? <><SignOf mark={b.days[d]} /><span class="sr">{MARK_TEXT[b.days[d]]}</span></> : <i />}
            </li>
          ))}
        </ol>
      </section>
      <div class="puzzle-list">
        <button type="button" class={done ? 'slot' : 'play'} onClick={playDay}>
          <strong>{done ? 'Look at today\'s again' : 'Puzzle of the day'}</strong>
          <small>{done ? `${MARK_TEXT[done]}. The next one comes at midnight.` : `${dayName(now, { weekday: 'long', day: 'numeric', month: 'long' })}. ${hardness(chanceFor(b.rating, daily.rating))}.`}</small>
        </button>
        {own > 0 ? (
          <button type="button" class={done ? 'play' : 'slot'} onClick={playOwn}>
            <strong>Your own mistakes</strong>
            <small>{own === 1 ? 'One moment' : `${own} moments`} from your matches. Get it right and it is gone.</small>
          </button>
        ) : (
          <p class="note">{b.repaired ? 'All your mistakes are put right. New ones come from your next match.' : 'Mistakes from your own matches turn up here, so you can put them right.'}</p>
        )}
        <button type="button" class={done && !own ? 'play' : 'slot'} onClick={playMore}>
          <strong>Another puzzle</strong>
          <small>About your level. The first answer counts for your rating.</small>
        </button>
      </div>
      {b.counted > 0 && <p class="note">{Object.values(b.done).filter((m) => m === 'solved').length} solved out of {b.counted}{b.repaired ? `, and ${b.repaired} of your own mistakes put right` : ''}.</p>}
    </Page>
  );
}

const Failed = () => (
  <Page top={<Top title="Puzzles" back={goPuzzles} />}>
    <p class="line">This answer could not be worked out. It does not count.</p>
    <button type="button" class="play" onClick={again}>Try again</button>
  </Page>
);

/** What my answer was worth. The right one stays hidden until I find it or ask for it. */
function Verdict({ t, a }: { t: Task; a: Answer }) {
  const { setup, me } = t.position;
  const names: Names = useMemo(() => ({ me, names: namesOf(setup, me) }), [t]);
  const team = teamOf(me);
  const solved = a.mark === 'solved';
  const show = revealed.value;
  const [why, setWhy] = useState('');
  const { weighed } = a;

  useEffect(() => {
    const mine = unpackChoice(a.mine);
    const best = solved || !show ? mine : answerOf(t);
    const shown = showMoment({ position: t.position, names, mine, best, fine: solved || !show, light: show });
    if (shown && show)
      setWhy(solved
        ? `${whyRight(weighed.mine, names)} ${weighed.tempting ? whyNot(weighed.tempting, weighed.mine, names) : ''}`
        : explain({ key: 0, step: t.position.at, label: 'Mistake', mine: weighed.mine, best: weighed.best, loss: weighed.loss, se: weighed.se, cost: 0, n: 0 }, names, shown.seen));
    return shown?.leave;
  }, [show]);

  const next = t.kind === 'own' && book.value.mistakes.length > (solved ? 0 : 1)
    ? { text: 'Next mistake', go: playOwn } : { text: 'Next puzzle', go: playMore };
  return (
    <div class="moment-view">
      <div class="top">
        <button type="button" class="tool" aria-label="Back to the puzzles" onClick={goPuzzles}><Close /></button>
        <p class="moment">{t.title}{t.mistake ? `, ${t.mistake.title}` : ''}</p>
      </div>
      <div class="card" role="status">
        <div class="title">
          <SignOf mark={a.mark} />
          <strong>{MARK_TEXT[a.mark]}</strong>
          {a.rating && <span>Rating {a.rating.after} <b class={a.rating.after > a.rating.before ? 'up' : 'down'}>{a.rating.after > a.rating.before ? '+' : '−'}{Math.abs(a.rating.after - a.rating.before)}</b></span>}
        </div>
        <p class="choice">You: {describe(unpackChoice(a.mine), team, names)}.</p>
        <p class="why">{verdictLine(a.mark, weighed.mine, weighed.best, a.won)}</p>
        {show && why && <p class="why">{why}</p>}
        <div class="go">
          {show ? (
            <>
              <button type="button" class="second" onClick={again}>Play it again</button>
              <button type="button" class="play" onClick={next.go}>{next.text}</button>
            </>
          ) : (
            <>
              <button type="button" class="second" onClick={() => { revealed.value = true; }}>Show me</button>
              <button type="button" class="play" onClick={again}>Try again</button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
