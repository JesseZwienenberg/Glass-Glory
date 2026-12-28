import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { teamOf } from '../sim/court.ts';
import { currentServer } from '../sim/score.ts';
import { describe, explain } from '../match/explain.ts';
import { nicest, playedIn, type Played } from '../match/played.ts';
import { accuracy, luckOf, mySteps, type Judgement, type Label } from '../match/review.ts';
import { unpackChoice, type SessionSave } from '../match/session.ts';
import { whenOf, type Names } from '../match/story.ts';
import { endRetry, file, goHome, goSheet, host, judgements, lost, namesOf, play, retry, theDirector, tryAgain } from '../app/state.ts';
import { firstTime } from '../app/settings.ts';
import { ELSEWHERE } from '../match/lessons.ts';
import { LAYER } from '../app/back.ts';
import { useBack } from './back.ts';
import { Badge } from './Badge.tsx';
import { Graph } from './Graph.tsx';
import { HelpButton } from './Help.tsx';
import { MatchScreen } from './Match.tsx';
import { PointAgain, Points } from './Points.tsx';
import { showMoment } from './moment.ts';
import { Back, Close, Next } from './icons.tsx';

/** How many of the points I played there are at first: the ones that are nicest to watch. */
const FEW = 3;

/** Where somebody was on the page when they went to the court, and which row they have looked at last: they come back to that one. */
interface Spot {
  top: number;
  row: string;
  y: number;
}

const MANY: Partial<Record<Label, string>> = { Inaccuracy: 'inaccuracies', Mistake: 'mistakes', Blunder: 'blunders' };

export function Review() {
  const f = file.value!;
  const [open, setOpen] = useState<number | null>(null);
  const [outcome, setOutcome] = useState<boolean | null>(null);
  const [point, setPoint] = useState<Played | null>(null);
  const [every, setEvery] = useState(false);
  const [points, setPoints] = useState(false);
  const spot = useRef<Spot>({ top: 0, row: '', y: NaN });
  const names: Names = useMemo(() => ({ me: f.save.me, names: namesOf(f.save.setup, f.save.me) }), [f]);
  const all = judgements.value;
  const played = useMemo(() => playedIn(f.save, names), [f, names]);
  const best = useMemo(() => nicest(played, FEW), [played]);
  const listed = points ? played : best;
  const look = (i: number | null): void => {
    if (i !== null) spot.current.row = `d${i}`;
    setOpen(i);
  };
  const watch = (p: Played | null): void => {
    if (p) spot.current.row = `p${p.key}`;
    setPoint(p);
  };

  if (retry.value && play.value) return <MatchScreen />;
  if (open !== null && all[open]) {
    return (
      <Moment
        index={open} j={all[open]} count={all.length} save={f.save} names={names} outcome={outcome}
        go={(i) => { setOutcome(null); look(i); }}
        again={() => tryAgain(open, (won) => { endRetry(); setOutcome(won); })}
      />
    );
  }
  if (point) return <PointAgain p={point} among={listed} names={names} go={watch} />;
  return (
    <Overview save={f.save} names={names} open={look} every={every} setEvery={setEvery} spot={spot.current}>
      <Points shown={listed} count={played.length} every={points} setEvery={setPoints} open={watch} />
    </Overview>
  );
}

interface OverviewProps {
  save: SessionSave;
  names: Names;
  open: (i: number) => void;
  /** Every decision, and not only the ones that are worth another look. */
  every: boolean;
  setEvery: (on: boolean) => void;
  spot: Spot;
  children: ComponentChildren;
}

function Overview({ save, names, open, every, setEvery, spot, children }: OverviewProps) {
  const all = judgements.value;
  const us = teamOf(save.me);
  const { score } = save.state;
  const won = score.winner === us;
  const total = save.keys.reduce((n, k) => n + mySteps(k, save.me).length, 0);
  const ready = all.length + lost.value >= total;
  const page = useRef<HTMLDivElement>(null);
  const [fresh] = useState(() => firstTime('review'));
  const { tally } = save;

  const rowAt = (row: string): number => page.current!.querySelector(`[data-row="${row}"]`)?.getBoundingClientRect().top ?? NaN;
  useLayoutEffect(() => {
    const p = page.current!;
    p.scrollTop = spot.top;
    // The row they have looked at last is where the one was that they tapped. More decisions may have come in above it, too.
    const off = rowAt(spot.row) - spot.y;
    if (off) p.scrollTop += off;
  }, []);
  /** Just before anything on the page is tapped. */
  const mark = (e: MouseEvent): void => {
    const row = (e.target as Element).closest<HTMLElement>('[data-row]')?.dataset['row'] ?? '';
    spot.top = page.current!.scrollTop;
    spot.y = rowAt(row);
  };

  useEffect(() => {
    // The pair that won takes the applause.
    theDirector().parade(won === (us === 0) ? 0 : 1, { mood: 1, lift: 0.25 });
  }, []);

  const luck = luckOf(save.swings, save.keys, all, save.me);
  const worth = all
    .map((j, index) => ({ j, index }))
    .filter(({ j }) => j.label === 'Brilliant' || j.cost > 0)
    .sort((a, b) => (b.j.label === 'Brilliant' ? 0.05 : b.j.cost) - (a.j.label === 'Brilliant' ? 0.05 : a.j.cost));
  const shown = every ? all.map((j, index) => ({ j, index })) : worth.slice(0, 4);
  const counts = (['Brilliant', 'Best', 'Good', 'Inaccuracy', 'Mistake', 'Blunder'] as Label[]).map((label) => [label, all.filter((j) => j.label === label).length] as const);

  return (
    <div class="review" ref={page} onClickCapture={mark}>
      <header class={won ? 'won' : 'lost'}>
        <HelpButton topic="review" />
        <h1>{won ? 'You win' : 'They win'}</h1>
        <p class="sets">{score.sets.map((s, i) => <span key={i} class={s[us]! > s[1 - us]! ? 'won' : ''}>{s[us]}-{s[1 - us]}</span>)}</p>
      </header>

      <div class="figures">
        <div>
          <strong class={ready ? '' : 'busy-value'}>{all.length ? accuracy(all) : '-'}</strong>
          <span>Decisions</span>
          <small>How close you came to the best choice, out of 100</small>
        </div>
        <div>
          <strong class={ready ? '' : 'busy-value'}>{`${luck.points > 0 ? '+' : ''}${luck.points.toFixed(1)}`}</strong>
          <span>Luck</span>
          <small>{!ready ? 'Points above or below what the play deserved' : Math.abs(luck.points) < 1 ? 'The ball rolled both ways' : luck.points > 0 ? 'Points the ball gave you' : 'Points the ball took from you'}</small>
        </div>
      </div>
      {!ready && <p class="busy" role="status">Going through your decisions: {all.length} of {total}<i style={{ width: `${(100 * all.length) / Math.max(1, total)}%` }} /></p>}

      <Graph save={save} judgements={all} open={open} />

      <section>
        <h2>{every ? 'Every decision' : 'Worth another look'}</h2>
        {fresh && <p class="hint">{ELSEWHERE.review}</p>}
        {ready && !worth.length && !every && <p class="none">Nothing to be ashamed of. Look through all of them below.</p>}
        <ol class="moments">
          {shown.map(({ j, index }) => {
            const log = save.keys[j.key]!;
            const s = log.before.score;
            return (
              <li key={`${j.key}-${j.step}`} data-row={`d${index}`}>
                <button type="button" onClick={() => open(index)}>
                  <Badge label={j.label} />
                  <span class="what">
                    <strong>{describe(unpackChoice(j.mine.choice), us, names)}</strong>
                    <small>{whenOf(log.plan, s, currentServer(s), save.me)}</small>
                  </span>
                  <span class="cost">{j.cost > 0.002 ? `−${(j.cost * 100).toFixed(1)}%` : j.label}</span>
                </button>
              </li>
            );
          })}
        </ol>
        {all.length > 0 && <button type="button" class="more" onClick={() => setEvery(!every)}>{every ? 'Only the important ones' : `All ${all.length} decisions`}</button>}
      </section>

      {children}

      <section>
        <h2>The match in numbers</h2>
        <table>
          <thead><tr><th scope="col"><span class="sr">What</span></th>{names.names.map((n) => <th scope="col" key={n}>{n}</th>)}</tr></thead>
          <tbody>
            <tr><th scope="row">Winners</th>{tally.winners.map((v, i) => <td key={i}>{v}</td>)}</tr>
            <tr><th scope="row">Mistakes</th>{tally.errors.map((v, i) => <td key={i}>{v}</td>)}</tr>
            <tr><th scope="row">Ran</th>{tally.metres.map((v, i) => <td key={i}>{(v / 1000).toFixed(1)} km</td>)}</tr>
          </tbody>
        </table>
        <p class="counts">{counts.filter(([, n]) => n > 0).map(([label, n]) => <span key={label}><Badge label={label} /> {n} {n === 1 || !MANY[label] ? label.toLowerCase() : MANY[label]}</span>)}</p>
        <p class="none">You won {tally.points[us]} of {tally.points[0] + tally.points[1]} points. The longest rally had {tally.longest} shots.</p>
      </section>

      <div class={host.value ? 'actions stay' : 'actions'}>
        {host.value ? <button type="button" class="play" onClick={host.value.next.go}>{host.value.next.label}</button> : (
          <>
            <button type="button" class="play" onClick={goSheet}>New match</button>
            <button type="button" class="quiet" onClick={goHome}>Front page</button>
          </>
        )}
      </div>
    </div>
  );
}

interface MomentProps {
  index: number;
  j: Judgement;
  count: number;
  save: SessionSave;
  names: Names;
  outcome: boolean | null;
  go: (i: number | null) => void;
  again: () => void;
}

/** One decision, back on court: what I chose, what was better, and why. */
function Moment({ index, j, count, save, names, outcome, go, again }: MomentProps) {
  const team = teamOf(save.me) as 0 | 1;
  const log = save.keys[j.key]!;
  const s = log.before.score;
  const fine = j.label === 'Best' || j.label === 'Brilliant';
  const [text, setText] = useState('');
  useBack(() => go(null), LAYER.page);

  useEffect(() => {
    const shown = showMoment({
      position: { setup: save.setup, me: save.me, log, at: j.step }, names, fine, light: true,
      mine: unpackChoice(j.mine.choice), best: unpackChoice(j.best.choice),
    });
    setText(shown ? explain(j, names, shown.seen) : 'The game was updated after this match, so this moment cannot be shown on court any more.');
    return shown?.leave;
  }, [index, j]);

  return (
    <div class="moment-view">
      <div class="top">
        <button type="button" class="tool" aria-label="Back to the overview" onClick={() => go(null)}><Close /></button>
        <p class="moment">{whenOf(log.plan, s, currentServer(s), save.me)}</p>
        <HelpButton topic="review" />
      </div>
      <div class="card">
        <div class="title">
          <Badge label={j.label} />
          <strong>{j.label}</strong>
          {j.cost > 0.002 && <span>−{(j.cost * 100).toFixed(1)}% chance to win the match</span>}
        </div>
        <p class="choice">You: {describe(unpackChoice(j.mine.choice), team, names)}. Wins the point {Math.round(j.mine.value * 100)}% of the time{fine ? '.' : `, the better one ${Math.round(j.best.value * 100)}%.`}</p>
        <p class="why">{text}</p>
        {outcome !== null && <p class="outcome">{outcome ? 'This time you won the point.' : 'You lost the point again. A good choice can still lose.'}</p>}
        <div class="go">
          <button type="button" class="tool" aria-label="Previous decision" disabled={index === 0} onClick={() => go(index - 1)}><Back /></button>
          <button type="button" class="play" onClick={again}>Try it again</button>
          <button type="button" class="tool" aria-label="Next decision" disabled={index >= count - 1} onClick={() => go(index + 1)}><Next /></button>
        </div>
      </div>
    </div>
  );
}
