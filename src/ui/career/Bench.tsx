/** A match of two team-mates, seen from the bench: the points that matter, and one or two moments to shout something. */
import { useEffect, useMemo, useState } from 'preact/hooks';
import { benchOf, bookMates, keepCalls, now, watching } from '../../app/career.ts';
import { filmOf } from '../../app/highlights.ts';
import { castFor, namesOf, settingsOpen, theDirector } from '../../app/state.ts';
import { currentServer } from '../../sim/score.ts';
import type { Call, Highlight } from '../../team/types.ts';
import type { BenchMatch } from '../../team/watch.ts';
import { Back, Menu } from '../icons.tsx';
import { ScoreBoard } from '../Score.tsx';
import { Page } from './parts.tsx';
import { setsText } from './words.ts';

/** Points to watch in each part of the match. */
const PART = 3;

type Scene = { kind: 'film'; list: Highlight[]; at: number; again: boolean } | { kind: 'moment' } | { kind: 'story' };

export function Bench({ match }: { match: number }) {
  const b = useMemo<BenchMatch>(() => benchOf(now(), match), [match]);
  const [scene, setScene] = useState<Scene>(() => {
    // The story of a match that was booked: everything that was shouted is in the calls.
    if (now().day!.results[match]) {
      while (b.play()) b.answer(null);
      return { kind: 'story' };
    }
    return onwards(b);
  });
  const names = namesOf(b.prepared.setup, -1);

  useEffect(() => {
    castFor(b.prepared.setup, -1);
    const d = theDirector();
    d.view = 'behind';
    return () => {
      d.on = { ...d.on, end: undefined, over: undefined };
      d.setTags([]);
    };
  }, [b]);

  const leave = (): void => {
    if (b.match.over) bookMates(match, b);
    watching.value = null;
  };
  /** Away from the court before the end. A match that is over still has a story to read. */
  const away = (): void => (b.match.over ? setScene({ kind: 'story' }) : leave());
  const say = (call: Call | null): void => {
    b.answer(call);
    keepCalls(match, b.calls);
    setScene(onwards(b));
  };

  if (scene.kind === 'film') {
    const next = (): void => {
      if (scene.at + 1 < scene.list.length) setScene({ ...scene, at: scene.at + 1 });
      else setScene(b.moment && !scene.again ? { kind: 'moment' } : { kind: 'story' });
    };
    return <Film away={away} b={b} h={scene.list[scene.at]!} names={names} key={`${scene.list[scene.at]!.fact.number}.${scene.at}`} next={next} left={scene.list.length - scene.at - 1} />;
  }
  if (scene.kind === 'moment') {
    const m = b.moment!;
    return (
      <Page open base={null}>
        <Head b={b} names={names} score={m.score} away={away} />
        <div class="hole" />
        <div class="shouting">
          <p class="line"><b>{m.line}</b></p>
          <div class="choices">
            {m.options.map((o) => <button type="button" key={o.shout} onClick={() => say(o.call)}><strong>{o.shout}</strong><small>{o.reason}</small></button>)}
          </div>
        </div>
      </Page>
    );
  }
  const story = b.story();
  const { sets, winner } = b.match.score;
  return (
    <Page base={<button type="button" class="play" onClick={leave}>Back to the others</button>}>
      <p class={winner === 0 ? 'verdict won first' : 'verdict first'}><strong>{story.headline}</strong><span>{names[0]} and {names[1]}, {setsText(sets)}</span></p>
      <h2>Why</h2>
      <ul class="facts big">{story.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
      <h2>Watch it again</h2>
      <ul class="results">
        {story.highlights.map((h) => (
          <li key={h.fact.number} class={h.fact.won ? 'won' : 'lost'}>
            <button type="button" onClick={() => setScene({ kind: 'film', list: [h], at: 0, again: true })}><strong>{h.line}</strong></button>
          </li>
        ))}
      </ul>
    </Page>
  );
}

/** Plays on until they look at the bench, and picks what to show of it. */
function onwards(b: BenchMatch): Scene {
  const from = b.facts.length;
  b.play();
  const list = b.highlightsFrom(from, PART);
  return list.length > 0 ? { kind: 'film', list, at: 0, again: false } : b.moment ? { kind: 'moment' } : { kind: 'story' };
}

const Head = ({ b, names, score, away }: { b: BenchMatch; names: readonly string[]; score: BenchMatch['match']['score']; away: () => void }) => (
  <div class="head">
    <div><ScoreBoard score={score} server={currentServer(score)} names={names} me={0} /></div>
    <div class="tools">
      <button type="button" class="tool" aria-label="Settings" onClick={() => { settingsOpen.value = true; }}><Menu /></button>
      <button type="button" class="tool" aria-label="Leave the bench" onClick={away}><Back /></button>
    </div>
    <span class="sr">{b.names.join(', ')}</span>
  </div>
);

function Film({ b, h, names, next, left, away }: { away: () => void; b: BenchMatch; h: Highlight; names: readonly string[]; next: () => void; left: number }) {
  const [over, setOver] = useState(false);
  const i = b.facts.indexOf(h.fact);
  useEffect(() => {
    const d = theDirector();
    d.on = { ...d.on, freeze: undefined, drag: undefined, next: undefined, over: () => setOver(true), end: next };
    d.roll(filmOf(b.prepared, h), { from: 0.5, linger: 2, lift: 0.06 });
    d.setTags(names.map((text, seat) => ({ seat, text, tone: seat < 2 ? 'us' : 'them' })), true);
  }, []);
  return (
    <Page open>
      <Head b={b} names={names} score={b.scoreBefore(over ? i + 1 : i)} away={away} />
      <button type="button" class="skip" aria-label="Next" onClick={next} />
      <div class={`lower ${over ? (h.fact.won ? 'ending good' : 'ending') : ''}`} role="status">
        {over ? <><strong class="shout">{h.fact.won ? 'Our point' : 'Their point'}</strong><p class="line">{h.line}</p></> : <p class="line soft">{left > 0 ? `${left} more after this. Tap to go on.` : 'Tap to go on.'}</p>}
      </div>
    </Page>
  );
}
