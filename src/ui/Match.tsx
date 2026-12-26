import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Kind } from '../sim/contact.ts';
import { teamOf } from '../sim/court.ts';
import { SHOT_SPECS, SPINS } from '../sim/shots.ts';
import { POWER_TEXT, SHOT_TEXT } from '../data/shots.ts';
import { spinName, spinSays } from '../match/explain.ts';
import type { Rise } from '../match/film.ts';
import { describeContact, powerOf, shotsAt, whenOf, type When as Moment } from '../match/options.ts';
import type { Decision, Going, Hint, Play, Timing } from '../app/play.ts';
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
  const deciding = phase === 'when' || phase === 'shot' || phase === 'move';
  const view = p.view();
  // The two low views are for aiming. Where I stand and where I take the ball can be behind them.
  const low = (v: View): boolean => v === 'eyes' || v === 'head';
  const aside = phase !== 'shot';
  const from = aside && low(view) ? 'behind' : view;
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
                if (aside && low(v)) return null;
                return <button type="button" key={v} class="tool" aria-pressed={v === from} aria-label={VIEW_NAMES[v]} onClick={() => (v === from ? theDirector().straighten() : change({ view: v }))}><Icon /></button>;
              })}
            </div>
          )}
          {(phase === 'shot' || phase === 'when') && p.coach.value !== 'used' && p.shows('coach') && (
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
        {phase === 'when' && p.timing.value && <When p={p} t={p.timing.value} />}
        {phase === 'move' && p.going.value && <Where p={p} g={p.going.value} />}
      </div>
      {p.quiz && weighing.value && <p class="again" role="status">Weighing your answer</p>}
      {p.practice && !deciding && phase !== 'ending' && retry.value && <p class="again">Second try</p>}
    </div>
  );
}

const Lesson = ({ hint }: { hint: Hint }) => (
  <p class={hint.title ? 'hint lesson' : 'hint'} role="status">{hint.title && <strong>{hint.title}</strong>}{hint.text}</p>
);

/** Taking the ball at this moment, and letting it go by. */
const NOW: Record<Moment, string> = { air: 'Out of the air', bounce: 'Before the glass', glass: 'After the glass' };
const LATER: Record<Moment, string> = { air: 'Let it bounce', bounce: 'After the glass', glass: '' };

/** What was picked, in a line, and the button to go on. It is always in the same corner. */
function GoOn({ p, title, children }: { p: Play; title: string; children: ComponentChildren }) {
  const hint = p.hint.value;
  return (
    <>
      {hint && <Lesson hint={hint} />}
      <div class="go on">
        <div class="says"><p class="info">{!hint?.title && <strong>{title}</strong>}{children}</p><HelpButton topic="match" /></div>
        <button type="button" class="play" onClick={() => p.confirm()}>Go on</button>
      </div>
    </>
  );
}

function When({ p, t }: { p: Play; t: Timing }) {
  const [first] = t.chances;
  const now = t.picked === first!.when;
  const { best } = t.chances.find((c) => c.when === t.picked)!;
  return (
    <div class="panel">
      <div class="ways when" role="group" aria-label="When to take the ball">
        <button type="button" aria-pressed={now} onClick={() => p.pickTime(true)}>{NOW[first!.when]}</button>
        <button type="button" aria-pressed={!now} onClick={() => p.pickTime(false)}>{LATER[first!.when]}</button>
      </div>
      {t.advice && <p class="advice">“{p.caption.value}”</p>}
      <GoOn p={p} title={NOW[t.picked]}>{describeContact(best)}.</GoOn>
    </div>
  );
}

function Where({ p, g }: { p: Play; g: Going }) {
  return (
    <div class="panel">
      <div class="ways" role="group" aria-label="Where you go">
        {g.places.map((x) => <button type="button" key={x.place} aria-pressed={x.place === g.picked} onClick={() => p.pickPlace(x.place)}>{x.name}</button>)}
      </div>
      <GoOn p={p} title={g.last ? 'They are about to hit' : 'Where do you go?'}>
        {g.late ? 'You still run when they hit, so you react later.' : g.last ? 'You stand still when they hit, so you react sooner.' : 'You are there before they hit.'}
      </GoOn>
    </div>
  );
}

function Panel({ p, d }: { p: Play; d: Decision }) {
  const { choice, ways } = d;
  const way = ways.find((w) => w.kind === choice.contact)!;
  const serve = choice.contact === Kind.Serve;
  const hint = p.hint.value;
  // What I can play first, then the ball I can still let go, then what is out of the question. More than five stand in two rows.
  const { shots, blocked: no } = shotsAt(ways);
  const free = shots.length + (d.later ? 1 : 0);
  const columns = free > 5 ? Math.ceil(free / 2) : 5;
  const blocked = no.slice(0, Math.max(0, (free > 5 ? 2 * columns : 5) - free));
  const cells = free > 5 ? columns : free + blocked.length;
  return (
    <div class="panel">
      {!serve && (
        <div class="shots" style={{ '--cells': cells }} role="group" aria-label="Shot">
          {shots.map((s) => (
            <button type="button" key={s} aria-pressed={s === choice.shot} onClick={() => p.pickShot(s)}>
              <strong>{SHOT_TEXT[s].name}</strong>
            </button>
          ))}
          {d.later && <button type="button" class="later" onClick={() => p.letGo()}>{whenOf(way.contact) === 'air' ? 'Let it bounce' : 'Wait for the glass'}</button>}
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

/** What a ball does after the bounce, in a few words. */
const RISES: Record<Rise['at'], (z: string) => string> = {
  glass: (z) => `${z} m off the glass`, bounce: (z) => `bounces ${z} m`, over: () => 'over the fence', back: () => 'back to your side',
};

/** How to hit it: the power and the spin. One line says what the last one I touched does. */
function Dials({ p, d }: { p: Play; d: Decision }) {
  const { choice, up } = d;
  const [last, touch] = useState<'power' | 'spin'>('power');
  const lob = SHOT_SPECS[choice.shot].apex > 0;
  const power = POWER_TEXT.filter((t) => powerOf(choice) >= t.from).at(-1)!;
  const incoming = d.ways.find((w) => w.kind === choice.contact)!.contact.speed;
  const { kind, usual } = SPINS[choice.shot];
  const says = { power: lob ? power.lob : power.drive, spin: spinSays(choice, incoming) };
  return (
    <div class="dials">
      <Dial
        id="power" name="Power" value={p.power.value} usual={0} both says={says.power}
        amount={lob ? `${d.height.toFixed(1)} m high` : `${Math.round(d.speed * 3.6)} km/h`}
        set={(v) => { touch('power'); p.setPower(v); }}
      />
      {p.shows('spin') && (
        <Dial
          id="spin" name={spinName(choice)} value={p.spin.value} usual={usual} both={kind === 'both'} says={says.spin}
          amount={RISES[up.at](up.z.toFixed(1))}
          set={(v) => { touch('spin'); p.setSpin(v); }}
        />
      )}
      <span class="effect">{says[last]}</span>
    </div>
  );
}

/** A slider to 1, from 0 or for `both` from -1, with a small mark at what is usual. */
function Dial({ id, name, value, both, usual, amount, says, set }: { id: 'power' | 'spin'; name: string; value: number; both: boolean; usual: number; amount: string; says: string; set: (v: number) => void }) {
  const at = (v: number): number => (both ? (v + 1) / 2 : v);
  // Spin to both sides fills up from the middle: left of it is slice, right of it topspin.
  const middle = id === 'spin' && both ? 0.5 : 0;
  return (
    <label class={`dial ${id} ${middle ? 'both' : ''}`}>
      <span class="amount"><b>{name}</b><output>{amount}</output></span>
      <span class="track" style={{ '--lo': Math.min(middle, at(value)), '--hi': Math.max(middle, at(value)), '--usual': at(usual) }}>
        <i />
        <input
          type="range" min={both ? -100 : 0} max={100} step={5} value={Math.round(value * 100)} aria-label={id === 'power' ? 'Power' : 'Spin'} aria-valuetext={`${name}, ${amount}. ${says}`}
          onInput={(e) => set(Number(e.currentTarget.value) / 100)}
        />
      </span>
    </label>
  );
}

export const leaveMatch = (): void => {
  settingsOpen.value = false;
  if (host.value) host.value.leave();
  else goHome();
};
