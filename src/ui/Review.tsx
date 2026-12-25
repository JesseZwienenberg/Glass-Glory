import { useEffect, useMemo, useState } from 'preact/hooks';
import { Kind } from '../sim/contact.ts';
import { SERVICE_LINE, facing, teamOf } from '../sim/court.ts';
import { perfectFlight, previewShot } from '../sim/preview.ts';
import { currentServer } from '../sim/score.ts';
import { trace } from '../match/film.ts';
import { describe, explain } from '../match/explain.ts';
import { SHARP, coverage, lightOf, newField, newLight, theirReach } from '../match/read.ts';
import { accuracy, asSeen, luckOf, mySteps, type Judgement, type Label } from '../match/review.ts';
import { rewind, unpackChoice, type SessionSave } from '../match/session.ts';
import { whenOf, type Names } from '../match/story.ts';
import { endRetry, file, goHome, goSheet, host, judgements, lost, namesOf, play, retry, theDirector, tryAgain } from '../app/state.ts';
import type { Tag } from '../view/director.ts';
import { toScene } from '../view/space.ts';
import { Graph } from './Graph.tsx';
import { MatchScreen } from './Match.tsx';
import { Back, Close, Next } from './icons.tsx';

/** Chess notation, so a label also reads without its colour. */
const GLYPH: Record<Label, string> = { Brilliant: '!!', Best: '!', Good: '=', Inaccuracy: '?!', Mistake: '?', Blunder: '??' };

const MANY: Partial<Record<Label, string>> = { Inaccuracy: 'inaccuracies', Mistake: 'mistakes', Blunder: 'blunders' };

const Badge = ({ label }: { label: Label }) => <b class={`badge ${label.toLowerCase()}`} aria-hidden="true">{GLYPH[label]}</b>;

export function Review() {
  const f = file.value!;
  const [open, setOpen] = useState<number | null>(null);
  const [outcome, setOutcome] = useState<boolean | null>(null);
  const names: Names = useMemo(() => ({ me: f.save.me, names: namesOf(f.save.setup, f.save.me) }), [f]);
  const all = judgements.value;

  if (retry.value && play.value) return <MatchScreen />;
  if (open !== null && all[open]) {
    return (
      <Moment
        index={open} j={all[open]} count={all.length} save={f.save} names={names} outcome={outcome}
        go={(i) => { setOutcome(null); setOpen(i); }}
        again={() => tryAgain(open, (won) => { endRetry(); setOutcome(won); })}
      />
    );
  }
  return <Overview save={f.save} names={names} open={setOpen} />;
}

function Overview({ save, names, open }: { save: SessionSave; names: Names; open: (i: number) => void }) {
  const all = judgements.value;
  const us = teamOf(save.me);
  const { score } = save.state;
  const won = score.winner === us;
  const total = save.keys.reduce((n, k) => n + mySteps(k, save.me).length, 0);
  const ready = all.length + lost.value >= total;
  const [every, setEvery] = useState(false);
  const { tally } = save;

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
    <div class="review">
      <header class={won ? 'won' : 'lost'}>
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
        {ready && !worth.length && !every && <p class="none">Nothing to be ashamed of. Look through all of them below.</p>}
        <ol class="moments">
          {shown.map(({ j, index }) => {
            const log = save.keys[j.key]!;
            const s = log.before.score;
            return (
              <li key={`${j.key}-${j.step}`}>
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

  useEffect(() => {
    const d = theDirector();
    let back: ReturnType<typeof rewind>;
    try {
      back = rewind(save.setup, save.me, log, j.step, true);
    } catch {
      setText('The game was updated after this match, so this moment cannot be shown on court any more.');
      return;
    }
    const { rally, film } = back;
    const seen = asSeen(rally);
    setText(explain(j, names, seen));
    const mine = unpackChoice(j.mine.choice);
    const best = unpackChoice(j.best.choice);
    const contact = rally.contacts[best.contact]!;
    film!.pending = { hitter: rally.hitter, contact };
    const last = film!.strokes.at(-1);
    const serve = contact.kind === Kind.Serve;
    const at = !last ? 0.2 : serve ? last.at + 1.15 : last.at + Math.max(0.1, contact.t - 0.3);
    d.on = { ...d.on, freeze: undefined, over: undefined, end: undefined, drag: undefined };
    d.view = 'behind';
    d.roll(film!, { from: at - 0.02, freezeAt: at });
    const p = previewShot(rally, best);
    const other = perfectFlight(rally, mine);
    const dir = facing(team);
    const side = Math.sign(best.tx);
    const close = Math.hypot(mine.tx - best.tx, mine.ty - best.ty) < 1.2;
    // The same ball from the same place in time: then it was about where I went afterwards.
    const stand = !fine && close && mine.shot === best.shot && mine.contact === best.contact && !Number.isNaN(best.px);
    const ours = [newField(), newField()] as const;
    const spot = Number.isNaN(best.px) ? contact : { x: best.px, y: best.py };
    if (stand) coverage(rally, best, save.me, ours);
    d.layers({
      ellipse: p.ellipse,
      box: serve ? { x0: Math.min(0, side * 5), x1: Math.max(0, side * 5), y0: 0, y1: SERVICE_LINE * dir } : { x0: -5, x1: 5, y0: 0, y1: 10 },
      focus: stand ? 'stand' : 'aim', ours: stand ? lightOf(ours[0], ours[1], SHARP, -dir, newLight()).field : null, foes: serve ? null : lightOf(...theirReach(rally, best, [newField(), newField()]), SHARP, dir, newLight()).field,
      from: contact, me: spot, goal: spot,
      path: trace(p.flight), landed: p.time, incoming: last?.path ?? null,
      come: last ? [at - last.at, contact.t] : [0, 0], contact, danger: null,
      other: fine ? null : { path: trace(other), landed: other.bounced ? other.bounceT : other.endT, spot: Number.isNaN(mine.px) ? { x: contact.x, y: contact.y } : { x: mine.px, y: mine.py } },
    });
    const tags: Tag[] = names.names.map((text, seat) => ({ seat, text, tone: teamOf(seat) === team ? 'us' : 'them' }));
    tags.push({ at: toScene(best.tx, best.ty), text: fine ? 'Your choice' : 'Better', tone: 'target', size: 1 });
    if (!fine && !close) tags.push({ at: toScene(mine.tx, mine.ty), text: 'Your choice', tone: 'note', size: 0.4 });
    d.setTags(tags);
    d.setInsets(84, 292);
    return () => {
      // A second try has already taken over the court.
      if (play.value) return;
      d.layers(null);
      d.setTags([]);
    };
  }, [index, j]);

  return (
    <div class="moment-view">
      <div class="top">
        <button type="button" class="tool" aria-label="Back to the overview" onClick={() => go(null)}><Close /></button>
        <p class="moment">{whenOf(log.plan, s, currentServer(s), save.me)}</p>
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
