import { useEffect, useRef, useState } from 'preact/hooks';
import { Kind } from '../sim/contact.ts';
import { teamOf } from '../sim/court.ts';
import { SHOT_SPECS, USUAL_SLICE } from '../sim/shots.ts';
import { POWER_TEXT, SHOT_TEXT, SLICE_FAST, SLICE_TEXT } from '../data/shots.ts';
import { FAST } from '../match/explain.ts';
import { describeContact, powerOf, sliceOf } from '../match/options.ts';
import type { Decision, Hint, Play } from '../app/play.ts';
import { change } from '../app/settings.ts';
import { endRetry, goHome, host, play, retry, settingsOpen, theDirector } from '../app/state.ts';
import { goPuzzles, weighing } from '../app/puzzles.ts';
import { unsaved } from '../app/store.ts';
import { LAYER } from '../app/back.ts';
import { useBack } from './back.ts';
import { Bars } from './Bars.tsx';
import { HelpButton } from './Help.tsx';
import { ScoreBoard } from './Score.tsx';
import { VIEWS, type View } from '../view/director.ts';
import { Arrow, Close, Deep, Eye, Flat, Forward, Head, Menu, Whistle } from './icons.tsx';

export function MatchScreen() {
  const p = play.value;
  if (!p) return null;
  return <Court p={p} />;
}

const VIEW_NAMES: Record<View, string> = { behind: 'From behind', head: 'Behind your head', above: 'From above', eyes: 'Through your own eyes' };
const VIEW_ICONS = { behind: Deep, head: Head, above: Flat, eyes: Eye };

function Court({ p }: { p: Play }) {
  const score = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLParagraphElement>(null);
  const breeze = useRef<HTMLParagraphElement>(null);
  const warning = useRef<HTMLParagraphElement>(null);
  const side = useRef<HTMLDivElement>(null);
  const foot = useRef<HTMLDivElement>(null);
  const phase = p.phase.value;
  const stakes = p.stakes.value;
  const shout = p.shout.value;
  const next = p.next.value;
  const wind = p.wind.value;
  const deciding = phase === 'shot' || phase === 'move';
  const view = p.view();
  const { me, names } = p.names;
  useBack(p.quiz ? goPuzzles : retry.value ? endRetry : undefined, LAYER.page);

  useEffect(() => {
    theDirector().view = view;
  }, [view, p]);

  // The camera leaves room for exactly what the interface needs.
  useEffect(() => {
    if (!deciding || !score.current || !foot.current) return;
    const frame = score.current.closest('.match')!.getBoundingClientRect();
    const measure = (): void => {
      const f = foot.current!.getBoundingClientRect();
      // Empty for a moment while one panel makes way for the next.
      if (f.height <= 60) return;
      const taken = [label.current, breeze.current, warning.current, side.current].flatMap((el) => {
        if (!el) return [];
        const r = el.getBoundingClientRect();
        return [{ x0: r.left - frame.left, y0: r.top - frame.top, x1: r.right - frame.left, y1: r.bottom - frame.top }];
      });
      theDirector().setInsets(score.current!.getBoundingClientRect().bottom - frame.top, f.height, taken);
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(score.current);
    watch.observe(foot.current);
    if (side.current) watch.observe(side.current);
    return () => watch.disconnect();
  }, [deciding, phase]);

  const skippable = phase === 'montage' || phase === 'ending' || p.given.value;
  return (
    <div class="match" data-teach={p.hint.value?.at}>
      <div class="head">
        <div>
          <div ref={score}>
            {p.quiz ? <p class="quiz"><strong>{p.quiz.title}</strong><span>{p.quiz.about}</span></p>
              : <ScoreBoard score={p.score.value} server={p.server.value} names={names} me={me} />}
          </div>
          {stakes && !p.quiz && phase !== 'stakes' && phase !== 'montage' && (
            <p class="moment" ref={label}><strong>{stakes.title}</strong></p>
          )}
          {wind && phase !== 'montage' && phase !== 'ending' && (
            <p class="moment wind" ref={breeze} aria-label={`${wind.word}, ${wind.to}`}><span style={{ transform: `rotate(${Math.round(wind.angle)}deg)` }}><Arrow /></span>{wind.word}</p>
          )}
          {unsaved.value && !p.practice && <p class="moment bad" ref={warning} role="status">Not saved: this phone refuses</p>}
        </div>
        <div class="tools" ref={side}>
          {p.quiz && <button type="button" class="tool" aria-label="Back to the puzzles" onClick={goPuzzles}><Close /></button>}
          <button type="button" class="tool" aria-label="Menu" onClick={() => { settingsOpen.value = true; }}><Menu /></button>
          {deciding && p.shows('angle') && (
            <div class="views" role="group" aria-label="Where you look from">
              {VIEWS.map((v) => {
                const Icon = VIEW_ICONS[v];
                // While I only choose where to stand, those two don't see the place.
                if ((v === 'eyes' || v === 'head') && phase === 'move') return null;
                return <button type="button" key={v} class="tool" aria-pressed={view === v} aria-label={VIEW_NAMES[v]} onClick={() => (v === view ? theDirector().straighten() : change({ view: v }))}><Icon /></button>;
              })}
            </div>
          )}
          {phase === 'shot' && p.coach.value !== 'used' && p.shows('coach') && (
            <button type="button" class="tool coach" disabled={p.coach.value === 'asking'} onClick={() => void p.askCoach()}>
              <Whistle /><small>{p.coach.value === 'ready' ? 'Coach' : 'Thinking'}</small>
            </button>
          )}
        </div>
      </div>

      {skippable && <button type="button" class="skip" aria-label="Go on" onClick={() => p.tap()} />}

      {phase === 'stakes' && stakes && (
        <div class="stakes" role="status">
          <strong>{p.lead.value ? 'This one is yours' : stakes.title}</strong>
          <span>{p.lead.value ? 'You play every ball that comes to you.' : stakes.swing}</span>
        </div>
      )}

      {phase === 'live' && !p.practice && next >= 0 && teamOf(next) === teamOf(me) && (
        <p class={next === me ? 'whose mine' : 'whose'} key={next}>{next === me ? 'Your ball' : `${names[next]}'s ball`}</p>
      )}

      {phase === 'montage' && (
        <div class="lower montage" role="status">
          <p class="auto"><Forward />{p.skipped.value === 1 ? 'One point' : `${p.skipped.value} points`} played for you</p>
          <p class="line">{p.caption.value}</p>
          {p.why.value && <p class="hint">{p.why.value}</p>}
          <Bars bars={p.bars.value} />
        </div>
      )}

      {phase === 'ending' && shout && (
        <div class={`lower ending ${shout.good ? 'good' : 'bad'}`} role="status">
          <strong class="shout">{shout.text}</strong>
          <p class="line">{p.caption.value}</p>
          {!p.practice && <Bars bars={p.bars.value} />}
        </div>
      )}

      <div class="foot" ref={foot}>
        {phase === 'shot' && p.decision.value && <Panel p={p} d={p.decision.value} />}
        {phase === 'move' && (
          <div class="panel">
            <div class="says">
              {p.hint.value ? <Lesson hint={p.hint.value} />
                : <p class="ask">{names[p.session.mate]} takes this one too. Drag yourself to where you want to be. You stay there until the play turns.</p>}
              <HelpButton topic="match" />
            </div>
            <button type="button" class="play" onClick={() => p.confirm()}>Play on</button>
          </div>
        )}
      </div>
      {p.quiz && weighing.value && <p class="again" role="status">Weighing your answer</p>}
      {p.practice && !deciding && phase !== 'ending' && retry.value && <p class="again">Second try</p>}
    </div>
  );
}

const Lesson = ({ hint }: { hint: Hint }) => (
  <p class={hint.title ? 'hint lesson' : 'hint'} role="status">{hint.title && <strong>{hint.title}</strong>}{hint.text}</p>
);

function Panel({ p, d }: { p: Play; d: Decision }) {
  const { choice, ways } = d;
  const way = ways.find((w) => w.kind === choice.contact)!;
  const serve = choice.contact === Kind.Serve;
  const hint = p.hint.value;
  // One row: what I can play first, then what is out of the question.
  const blocked = way.blocked.slice(0, Math.max(0, 5 - way.shots.length));
  const cells = way.shots.length + blocked.length;
  return (
    <div class="panel">
      {ways.length > 1 && p.shows('glass') && (
        <div class="ways when" role="group" aria-label="When to take the ball">
          {ways.map((w) => (
            <button type="button" key={w.kind} aria-pressed={w.kind === choice.contact} onClick={() => p.pickWay(w.kind)}>{w.name}</button>
          ))}
        </div>
      )}
      {serve ? p.shows('follow') && <AfterServe p={p} d={d} /> : (
        <div class="shots" style={{ '--cells': cells }} role="group" aria-label="Shot">
          {way.shots.map((s) => (
            <button type="button" key={s} aria-pressed={s === choice.shot} onClick={() => p.pickShot(s)}>
              <strong>{SHOT_TEXT[s].name}</strong>
            </button>
          ))}
          {blocked.map((b) => (
            <div class="blocked" key={b.shot} aria-disabled="true">
              <strong>{SHOT_TEXT[b.shot].name}</strong>
              <small>{b.reason}</small>
            </div>
          ))}
        </div>
      )}
      {d.signs.length > 0 && (
        <ul class="at-work" aria-label="Your signatures">
          {d.signs.map((s) => <li key={s.id}><b>{s.name}</b>{s.gains.length > 0 && <span class="good">{s.gains.join(', ')}</span>}{s.costs.length > 0 && <span class="bad">{s.costs.join(', ')}</span>}</li>)}
        </ul>
      )}
      <div class="says">
        {d.advice ? <p class="advice">“{p.caption.value}”</p>
          : hint ? <Lesson hint={hint} />
            : d.foresee ? <p class={`info ${d.foresee}`}>{d.foresee === 'expected' ? 'They expect it there: you play it a lot.' : 'They don\'t expect it there.'}</p>
              : <p class="info">{serve ? 'Drag the target to where you want it.' : `${SHOT_TEXT[choice.shot].note}. ${describeContact(way.contact)}.`}</p>}
        <HelpButton topic="match" />
      </div>
      <div class="go">
        {p.shows('power') && <Dials p={p} d={d} />}
        <button type="button" class="play" onClick={() => p.confirm()}>{serve ? 'Serve' : 'Play'}</button>
      </div>
    </div>
  );
}

/** How to hit it: the power, and for a volley the slice as well. One line says what the last one I touched does. */
function Dials({ p, d }: { p: Play; d: Decision }) {
  const { choice, up } = d;
  const slicing = choice.shot === 'volley' && p.shows('slice');
  const [last, touch] = useState<'power' | 'slice'>('power');
  const lob = SHOT_SPECS[choice.shot].apex > 0;
  const power = POWER_TEXT.filter((t) => powerOf(choice) >= t.from).at(-1)!;
  const slice = SLICE_TEXT.filter((t) => sliceOf(choice) >= t.from).at(-1)!;
  const incoming = d.ways.find((w) => w.kind === choice.contact)!.contact.speed;
  const say = slicing && last === 'slice' ? (sliceOf(choice) > USUAL_SLICE + 0.1 && incoming > FAST ? SLICE_FAST : slice.text) : lob ? power.lob : power.drive;
  return (
    <div class="dials">
      <Dial
        name="Power" value={p.power.value} from={-1} usual={0} says={say}
        amount={lob ? `${d.height.toFixed(1)} m high` : `${Math.round(d.speed * 3.6)} km/h`}
        set={(v) => { touch('power'); p.setPower(v); }}
      />
      {slicing && (
        <Dial
          name="Slice" value={p.slice.value} from={0} usual={USUAL_SLICE} says={say}
          amount={`${up.z.toFixed(1)} m ${up.at === 'glass' ? 'off the glass' : 'bounce'}`}
          set={(v) => { touch('slice'); p.setSlice(v); }}
        />
      )}
      <span class="effect">{say}</span>
    </div>
  );
}

/** A slider from `from` to 1, with a small mark at what is usual. */
function Dial({ name, value, from, usual, amount, says, set }: { name: 'Power' | 'Slice'; value: number; from: number; usual: number; amount: string; says: string; set: (v: number) => void }) {
  const at = (v: number): number => (v - from) / (1 - from);
  return (
    <label class={`dial ${name.toLowerCase()}`}>
      <span class="amount"><b>{name}</b><output>{amount}</output></span>
      <input
        type="range" min={from * 100} max={100} step={5} value={Math.round(value * 100)} aria-valuetext={`${amount}. ${says}`}
        style={{ '--at': `${at(value) * 100}%`, '--usual': at(usual) }}
        onInput={(e) => set(Number(e.currentTarget.value) / 100)}
      />
    </label>
  );
}

/** Where a serve goes is up to the target on court. What is left to choose is what I do after it. */
function AfterServe({ p, d }: { p: Play; d: Decision }) {
  const forward = Math.abs(d.choice.py) < 5.2;
  return (
    <div class="ways follow" role="group" aria-label="After the serve">
      <button type="button" aria-pressed={forward} onClick={() => p.followServe(true)}>Follow to the net</button>
      <button type="button" aria-pressed={!forward} onClick={() => p.followServe(false)}>Stay back</button>
    </div>
  );
}

export const leaveMatch = (): void => {
  settingsOpen.value = false;
  if (host.value) host.value.leave();
  else goHome();
};
