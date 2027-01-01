/** A match of two team-mates, seen from the bench: the points that matter, and one or two moments to shout something. */
import { useEffect, useMemo, useState } from 'preact/hooks';
import { bench, benchOf, bookMates, keepCalls, now, teamKit, watching } from '../../app/career.ts';
import { filmOf, stakesFor } from '../../app/highlights.ts';
import { settings } from '../../app/settings.ts';
import { wide } from '../../app/shape.ts';
import { castFor, namesOf, settingsOpen, theDirector } from '../../app/state.ts';
import { currentServer } from '../../sim/score.ts';
import { LAYER } from '../../app/back.ts';
import type { Call, Highlight } from '../../team/types.ts';
import type { BenchMatch } from '../../team/watch.ts';
import { useBack } from '../back.ts';
import { Bars } from '../Bars.tsx';
import { Chances } from '../Graph.tsx';
import { Back, Forward, Menu } from '../icons.tsx';
import { ScoreBoard } from '../Score.tsx';
import { Page } from './parts.tsx';
import { setsText } from './words.ts';

/** Points to watch in each part of the match. */
const PART = 3;

/** Seconds between two points while the score runs on, and for the whole of it. */
const TICK = 0.16;
const RUN = 2.6;

/** `run`: what nobody has to see goes by, from point `at` up to point `to`. */
type Scene = { kind: 'run'; at: number; to: number; then: Scene } | { kind: 'film'; list: Highlight[]; at: number; again: boolean } | { kind: 'moment' } | { kind: 'story' };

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
    castFor(b.prepared.setup, -1, {}, teamKit(now()));
    const d = theDirector();
    d.view = wide.peek() ? settings.peek().wideView : 'behind';
    return () => {
      d.on = { ...d.on, end: undefined, over: undefined };
      d.setTags([]);
      bench.value = null;
    };
  }, [b]);
  // Reading the story is not watching: the hall falls silent.
  useEffect(() => {
    if (scene.kind === 'story') bench.value = null;
    else if (scene.kind === 'moment') bench.value = { mood: 'between' };
  }, [scene]);
  useBack(() => (scene.kind === 'story' ? leave() : away()), LAYER.page);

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

  const open = (list: Highlight[]): void => setScene({ kind: 'film', list, at: 0, again: true });

  if (scene.kind === 'run') return <Run b={b} at={scene.at} to={scene.to} names={names} away={away} next={() => setScene(scene.then)} key={`run${scene.at}`} />;
  if (scene.kind === 'film') {
    const seen = b.facts.indexOf(scene.list[scene.at]!.fact) + 1;
    const next = (): void => {
      if (scene.again) setScene({ kind: 'story' });
      else if (scene.at + 1 < scene.list.length) setScene(upTo(b, seen, { ...scene, at: scene.at + 1 }));
      else setScene(upTo(b, seen, b.moment ? { kind: 'moment' } : { kind: 'story' }));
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
      <Chances curve={[b.facts[0]!.before, ...b.facts.map((f) => f.after)]} open={(id) => open([story.highlights[id]!])}
        marks={story.highlights.map((h, id) => ({ i: b.facts.indexOf(h.fact) + 1, tone: h.fact.won ? 'ours' : 'theirs', id }))} />
      <h2>Why</h2>
      <ul class="facts big">{story.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
      <h2>Watch it again</h2>
      <ul class="results">
        {story.highlights.map((h) => (
          <li key={h.fact.number} class={h.fact.won ? 'won' : 'lost'}>
            <button type="button" onClick={() => open([h])}><strong>{h.line}</strong></button>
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
  return upTo(b, from, list.length > 0 ? { kind: 'film', list, at: 0, again: false } : b.moment ? { kind: 'moment' } : { kind: 'story' });
}

/** Lets the score run from point `at` to where the next scene starts. */
function upTo(b: BenchMatch, at: number, then: Scene): Scene {
  const to = then.kind === 'film' ? b.facts.indexOf(then.list[then.at]!.fact) : b.facts.length;
  return to > at ? { kind: 'run', at, to, then } : then;
}

const barsTo = (b: BenchMatch, to: number) => b.facts.slice(0, to).map((f) => ({ ours: f.won, key: false }));

const Head = ({ b, names, score, away, about }: { b: BenchMatch; names: readonly string[]; score: BenchMatch['match']['score']; away: () => void; about?: string }) => (
  <div class="head">
    <div><ScoreBoard score={score} server={currentServer(score)} names={names} me={0} />{about && <p class="moment"><strong>{about}</strong></p>}</div>
    <div class="tools">
      <button type="button" class="tool" aria-label="Settings" onClick={() => { settingsOpen.value = true; }}><Menu /></button>
      <button type="button" class="tool" aria-label="Leave the bench" onClick={away}><Back /></button>
    </div>
    <span class="sr">{b.names.join(', ')}</span>
  </div>
);

/** The points in between: the score and the run of play go by, behind it the end of the last of them. That one only counts once it is over. */
function Run({ b, at, to, names, away, next }: { b: BenchMatch; at: number; to: number; names: readonly string[]; away: () => void; next: () => void }) {
  const [now, setNow] = useState(at);
  const [over, setOver] = useState(false);
  useEffect(() => {
    const d = theDirector();
    d.on = { ...d.on, freeze: undefined, drag: undefined, next: undefined, over: () => setOver(true), end: undefined };
    const film = filmOf(b.prepared, b.point(to - 1));
    d.roll(film, { from: Math.max(0, (film.strokes.at(-4)?.at ?? 0) - 0.3), speed: 1.25, linger: 9, lift: 0.06 });
    d.setTags([]);
    bench.value = { mood: 'between' };
  }, []);
  useEffect(() => {
    if (now === to - 1 && !over) return;
    const step = now === to - 1 ? 0 : Math.min(TICK, RUN / (to - at));
    const timer = setTimeout(() => (now < to ? setNow(now + 1) : next()), now === to ? 1300 : 1000 * (now === at && step ? 0.35 : step));
    return () => clearTimeout(timer);
  }, [now, over]);
  return (
    <Page open>
      <Head b={b} names={names} score={b.scoreBefore(now)} away={away} />
      <button type="button" class="skip" aria-label="Go on" onClick={next} />
      <div class="lower" role="status">
        <p class="auto"><Forward />{to - at === 1 ? 'One point' : `${to - at} points`} in between</p>
        <Bars bars={barsTo(b, now)} />
      </div>
    </Page>
  );
}

function Film({ b, h, names, next, left, away }: { away: () => void; b: BenchMatch; h: Highlight; names: readonly string[]; next: () => void; left: number }) {
  const [over, setOver] = useState(false);
  const i = b.facts.indexOf(h.fact);
  const [about] = useState(() => stakesFor(b.prepared, h));
  useEffect(() => {
    const d = theDirector();
    d.on = { ...d.on, freeze: undefined, drag: undefined, next: undefined, over: () => { setOver(true); bench.value = { mood: 'between', cheer: h.fact.won }; }, end: next };
    bench.value = { mood: 'live' };
    d.roll(filmOf(b.prepared, h), { from: 0.5, linger: 2, lift: 0.06 });
    d.setTags(names.map((text, seat) => ({ seat, text, tone: seat < 2 ? 'us' : 'them' })), true);
  }, []);
  return (
    <Page open>
      <Head b={b} names={names} score={b.scoreBefore(over ? i + 1 : i)} away={away} about={about} />
      <button type="button" class="skip" aria-label="Next" onClick={next} />
      <div class={`lower ${over ? (h.fact.won ? 'ending good' : 'ending') : ''}`} role="status">
        {over ? <><strong class="shout">{h.fact.won ? 'Our point' : 'Their point'}</strong><p class="line">{h.line}</p><Bars bars={barsTo(b, i + 1)} /></> : <p class="line soft">{left > 0 ? `${left} more after this. Tap to go on.` : 'Tap to go on.'}</p>}
      </div>
    </Page>
  );
}
