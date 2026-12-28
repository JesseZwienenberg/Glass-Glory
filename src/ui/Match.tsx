import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Kind } from '../sim/contact.ts';
import { teamOf } from '../sim/court.ts';
import { SHOT_SPECS, SPINS, dropsFrom } from '../sim/shots.ts';
import type { Shot } from '../sim/types.ts';
import { DROP_TEXT, HARD_OR_DROP, ONLY_LOB, POWER_TEXT, SHOT_TEXT, laterText, shotText } from '../data/shots.ts';
import { spinName, spinSays } from '../match/explain.ts';
import type { Rise } from '../match/film.ts';
import { describeContact, dialsOn, fromFoot, onlyLob, powerOf, shotsAt, usualSpin } from '../match/options.ts';
import type { Again } from '../app/again.ts';
import { LOOKING, type Decision, type Hint, type Play } from '../app/play.ts';
import { playedFor } from '../match/story.ts';
import { change, settings } from '../app/settings.ts';
import { endRetry, goHome, host, play, retry, settingsOpen, theDirector } from '../app/state.ts';
import { goPuzzles, weighing } from '../app/puzzles.ts';
import { unsaved } from '../app/store.ts';
import { LAYER } from '../app/back.ts';
import { useBack } from './back.ts';
import { Bars } from './Bars.tsx';
import { HelpButton } from './Help.tsx';
import { ScoreBoard } from './Score.tsx';
import { VIEWS, type View } from '../view/director.ts';
import { Arrow, Back, Close, Deep, Eye, Flat, Forward, Head, Menu, Rewind, Whistle } from './icons.tsx';

export function MatchScreen() {
  const p = play.value;
  if (!p) return null;
  return <Court p={p} />;
}

const VIEW_NAMES: Record<View, string> = { behind: 'From behind', head: 'Behind your head', above: 'From above', eyes: 'Through your own eyes' };
const VIEW_ICONS = { behind: Deep, head: Head, above: Flat, eyes: Eye };

function Court({ p }: { p: Play }) {
  const score = useRef<HTMLDivElement>(null);
  const breeze = useRef<HTMLParagraphElement>(null);
  const warning = useRef<HTMLParagraphElement>(null);
  const side = useRef<HTMLDivElement>(null);
  const foot = useRef<HTMLDivElement>(null);
  /** Pixels that the last panel needed after a shot was picked. */
  const panel = useRef(236);
  const phase = p.phase.value;
  const stakes = p.stakes.value;
  const shout = p.shout.value;
  const next = p.next.value;
  const wind = p.wind.value;
  const deciding = phase === 'shot' || phase === 'tell';
  const running = deciding || phase === 'live';
  const view = p.view();
  /** All four views next to each other, or only the one I look from. */
  const [unfolded, unfold] = useState(false);
  const views = unfolded || p.hint.value?.at === 'views';
  useEffect(() => unfold(false), [phase, view]);
  const { me, names } = p.names;
  useBack(p.quiz ? goPuzzles : retry.value ? endRetry : undefined, LAYER.page);

  const sticks = settings.value.controls === 'sticks';
  const { decision } = p;
  const listed = phase === 'shot' && decision.value !== null && !decision.value.picked;

  useEffect(() => {
    theDirector().view = view;
  }, [view, p]);
  const turnable = p.shows('turn');
  useEffect(() => {
    theDirector().turnable = turnable;
    return () => { theDirector().turnable = true; };
  }, [turnable]);
  const { numbers } = settings.value;
  useEffect(() => p.refresh(), [numbers, p]);
  useEffect(() => {
    theDirector().sticks = sticks;
    // Changed while the list was on screen: the other controls have none.
    if (!sticks && listed) p.pickShot(decision.peek()!.choice.shot);
  }, [sticks, listed, p]);

  // The camera leaves room for exactly what the interface needs.
  useEffect(() => {
    if (!deciding || !score.current || !foot.current) return;
    const frame = score.current.closest('.match')!.getBoundingClientRect();
    const measure = (): void => {
      const f = foot.current!.getBoundingClientRect();
      // Empty for a moment while one panel makes way for the next.
      if (f.height <= 60) return;
      const taken = [breeze.current, warning.current, side.current].flatMap((el) => {
        if (!el) return [];
        const r = el.getBoundingClientRect();
        return [{ x0: r.left - frame.left, y0: r.top - frame.top, x1: r.right - frame.left, y1: r.bottom - frame.top }];
      });
      // The list leaves as much room as what comes after it, so the court stays where it is when I pick a shot.
      if (!listed) panel.current = f.height;
      theDirector().setInsets(score.current!.getBoundingClientRect().bottom - frame.top, Math.max(f.height, panel.current), taken);
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(score.current);
    watch.observe(foot.current);
    if (side.current) watch.observe(side.current);
    return () => watch.disconnect();
  }, [deciding, phase, listed]);

  const again = p.again.value;
  const ask = p.asks.value && <button type="button" class="see-again" onClick={() => p.askAgain()}><Rewind />Watch again</button>;
  const skippable = LOOKING.has(phase) || p.given.value;
  return (
    <div class={running ? 'match running' : 'match'} data-teach={p.hint.value?.at} data-controls={settings.value.controls}>
      <div class="head">
        <div class="corner">
          <div ref={score}>
            {p.quiz ? <p class="quiz"><strong>{p.quiz.title}</strong><span>{p.quiz.about}</span></p>
              : <ScoreBoard score={p.score.value} server={p.server.value} names={names} me={me} slim={running} />}
          </div>
          {wind && (deciding || phase === 'stakes') && (
            <p class="moment wind" ref={breeze} aria-label={`${wind.word}, ${wind.to}`}><span style={{ transform: `rotate(${Math.round(wind.angle)}deg)` }}><Arrow /></span>{phase === 'stakes' && wind.word}</p>
          )}
          {unsaved.value && !p.practice && <p class="moment bad" ref={warning} role="status">Not saved: this phone refuses</p>}
        </div>
        <div class="tools" ref={side}>
          {p.quiz && <button type="button" class="tool" aria-label="Back to the puzzles" onClick={goPuzzles}><Close /></button>}
          <button type="button" class="tool menu" aria-label="Menu" onClick={() => { settingsOpen.value = true; }}><Menu /></button>
          {(deciding || phase === 'live' || phase === 'stakes') && p.shows('angle') && (
            <div class="views" role="group" aria-label="Where you look from">
              {(views ? VIEWS : [view]).map((v) => {
                const Icon = VIEW_ICONS[v];
                if (!views) return <button type="button" key="fold" class="tool" aria-expanded={false} aria-label={`${VIEW_NAMES[v]}. Change the view`} onClick={() => unfold(true)}><Icon /></button>;
                return <button type="button" key={v} class="tool" aria-pressed={v === view} aria-label={VIEW_NAMES[v]} onClick={() => { unfold(false); if (v === view) theDirector().straighten(); else change({ view: v }); }}><Icon /></button>;
              })}
            </div>
          )}
          {p.asks.value && (phase === 'live' || phase === 'shot' || (phase === 'montage' && !p.dead.value)) && p.shows('angle') && (
            <button type="button" class="tool named" aria-label="Watch the last point again" disabled={p.coach.value === 'asking'} onClick={() => p.askAgain()}><Rewind /><small>Replay</small></button>
          )}
          {phase === 'shot' && p.coach.value !== 'used' && p.shows('coach') && (
            <button type="button" class="tool named coach" disabled={p.coach.value === 'asking'} onClick={() => void p.askCoach()}>
              <Whistle /><small>{p.coach.value === 'ready' ? 'Coach' : 'Thinking'}</small>
            </button>
          )}
        </div>
      </div>

      {skippable && <button type="button" class="skip" aria-label="Go on" onPointerDown={(e) => theDirector().rests(e)} onClick={() => p.tap()} />}

      {phase === 'stakes' && stakes && (
        <div class="opening" role="status">
          {ask}
          {p.meanwhile.value && <p class="auto"><Forward />{p.meanwhile.value}</p>}
          <div class="stakes">
            <strong>{p.lead.value ? 'This one is yours' : stakes.title}</strong>
            <span>{p.lead.value ? 'You play every ball that comes to you.' : stakes.swing}</span>
          </div>
        </div>
      )}

      {phase === 'live' && !p.practice && next >= 0 && teamOf(next) === teamOf(me) && (
        <p class={next === me ? 'whose mine' : 'whose'} key={next}>{next === me ? 'Your ball' : `${names[next]}'s ball`}</p>
      )}

      {phase === 'live' && p.resumes.value && (
        <div class="lower replay" role="status">
          <p class="auto"><Forward />Get ready</p>
          <p class="line">Your point goes on</p>
        </div>
      )}

      {phase === 'montage' && (
        <div class="lower montage" role="status">
          <div class="rewinds">{p.dead.value && ask}</div>
          <p class="auto"><Forward />{playedFor(p.skipped.value)}</p>
          <p class="line">{p.caption.value}</p>
          {p.why.value && <p class="hint">{p.why.value}</p>}
          <Bars bars={p.bars.value} />
        </div>
      )}

      {phase === 'ending' && shout && (
        <div class={`lower ending ${shout.good ? 'good' : 'bad'}`} role="status">
          <div class="rewinds">{ask}</div>
          <strong class="shout">{shout.text}</strong>
          <p class="line">{p.caption.value}</p>
          {!p.practice && <Bars bars={p.bars.value} />}
        </div>
      )}

      {phase === 'replay' && again && <Replay again={again} whole={() => p.fromStart()} />}

      <div class="foot" ref={foot}>
        {phase === 'shot' && decision.value && (listed && sticks ? <List p={p} d={decision.value} /> : <Panel p={p} d={decision.value} sticks={sticks} />)}
        {phase === 'tell' && p.hint.value && <Tell p={p} hint={p.hint.value} />}
      </div>
      {p.quiz && weighing.value && <p class="again" role="status">Weighing your answer</p>}
      {p.practice && !deciding && phase !== 'ending' && retry.value && <p class="again">Second try</p>}
    </div>
  );
}

/** The words under a replay. */
export const Replay = ({ again, whole, children }: { again: Again; whole: () => void; children?: ComponentChildren }) => (
  <div class="lower replay" role="status">
    {again.more && <div class="rewinds"><button type="button" class="see-again" onClick={whole}><Rewind />From the serve</button></div>}
    <p class="auto"><Rewind />Replay</p>
    {again.what && <strong key={again.what}>{again.what}</strong>}
    <p class="line">{again.who}</p>
    {children}
  </div>
);

const Lesson = ({ hint }: { hint: Hint }) => (
  <p class={hint.title ? 'hint lesson' : 'hint'} role="status">{hint.title && <strong>{hint.title}</strong>}{hint.text}</p>
);

/** Something new about the rally, told once while the ball hangs in the air. */
function Tell({ p, hint }: { p: Play; hint: Hint }) {
  return (
    <div class="panel tell">
      <Lesson hint={hint} />
      <button type="button" class="play" onClick={() => p.confirm()}>Go on</button>
    </div>
  );
}

/** What a shot is called for this ball, and what it is for. */
const calledOf = (d: Decision, s: Shot): { name: string; note: string } => {
  const { name, note } = shotText(s, d.choice.contact, fromFoot(d.ways, s));
  if (s === 'ground' && d.ways.some((w) => w.shots.includes(s) && dropsFrom(w.contact))) return { name, note: HARD_OR_DROP };
  return { name, note: onlyLob(d.ways, d.choice.contact) ? ONLY_LOB : note };
};

/** Time stands still, and first there is only this: what do I play? Where and how come after it. */
function List({ p, d }: { p: Play; d: Decision }) {
  const { shots } = shotsAt(d.ways);
  const hint = p.hint.value;
  const mark = (s: Shot): string => (d.advice?.choice.shot === s ? 'Coach' : !d.advice && d.safe === s ? 'Safe' : '');
  return (
    <div class="panel list">
      {(d.advice || hint) && <div class="says">{d.advice ? <p class="advice">“{p.caption.value}”</p> : <Lesson hint={hint!} />}</div>}
      <div class={`shotlist ${shots.length + d.later.length + (d.mate ? 1 : 0) > 3 ? 'many' : ''}`} role="group" aria-label="What do you play?">
        {shots.map((s) => {
          const { name, note } = calledOf(d, s);
          return <button type="button" key={s} onClick={() => p.pickShot(s)}><strong>{name}{mark(s) && <em>{mark(s)}</em>}</strong><small>{note}</small></button>;
        })}
        {d.later.map((w) => <button type="button" key={w} class="later" onClick={() => p.letGo(w)}><strong>{laterText(w, d.flies).name}</strong><small>{laterText(w, d.flies).note}</small></button>)}
        {d.mate && <button type="button" class="later" onClick={() => p.letGo(null)}><strong>Leave it to {d.mate}</strong><small>It was coming to them</small></button>}
      </div>
    </div>
  );
}

function Panel({ p, d, sticks }: { p: Play; d: Decision; sticks: boolean }) {
  const { choice, ways } = d;
  const way = ways.find((w) => w.kind === choice.contact)!;
  const serve = choice.contact === Kind.Serve;
  const hint = p.hint.value;
  const back = sticks && !serve;
  const called = calledOf(d, choice.shot);
  useBack(back ? () => p.unpick() : undefined, LAYER.slip);
  // What I can play first, then the ball I can still let go, then what is out of the question. More than five stand in two rows.
  const { shots, blocked: no } = shotsAt(ways);
  const free = shots.length + d.later.length + (d.mate ? 1 : 0);
  const columns = free > 5 ? Math.ceil(free / 2) : 5;
  const blocked = no.slice(0, Math.max(0, (free > 5 ? 2 * columns : 5) - free));
  const cells = free > 5 ? columns : free + blocked.length;
  return (
    <div class="panel">
      {back && (
        <button type="button" class="unpick" aria-label={`${called.name}. Back to the list`} onClick={() => p.unpick()}>
          <Back /><strong>{called.name}</strong><small>Other shot</small>
        </button>
      )}
      {!serve && !sticks && (
        <div class="shots" style={{ '--cells': cells }} role="group" aria-label="Shot">
          {shots.map((s) => (
            <button type="button" key={s} aria-pressed={s === choice.shot} onClick={() => p.pickShot(s)}>
              <strong>{calledOf(d, s).name}</strong>
            </button>
          ))}
          {d.later.map((w) => <button type="button" key={w} class="later" onClick={() => p.letGo(w)}>{laterText(w, d.flies).name}</button>)}
          {d.mate && <button type="button" class="later" onClick={() => p.letGo(null)}>Leave it to {d.mate}</button>}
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
            : onlyLob(ways, choice.contact) ? <p class="info">{ONLY_LOB}.</p>
            : d.warning ? <p class="info expected">{d.warning}</p>
            : d.fence ? <p class="info">{d.fence}</p>
            : d.high ? <p class="info">{d.high}</p>
            : d.foresee ? <p class={`info ${d.foresee}`}>{d.foresee === 'expected' ? 'They expect it there: you play it a lot.' : 'They don\'t expect it there.'}</p>
              : <p class="info">{serve ? (d.fenced ? 'From the red part it bounces into the side fence, and that is a fault.' : 'Drag the target to where you want it.') : `${called.note}. ${describeContact(way.contact)}.`}</p>}
        <HelpButton topic="match" />
      </div>
      <div class="go">
        {p.shows('power') && dialsOn(choice.shot) && <Dials p={p} d={d} />}
        <button type="button" class="play" onClick={() => p.confirm()}>{serve ? 'Serve' : 'Play'}</button>
      </div>
    </div>
  );
}

/** What a ball does after the bounce, in a few words. */
const RISES: Record<Rise['at'], (z: string) => string> = {
  glass: (z) => `${z} m off the glass`, fence: () => 'into the side fence', bounce: (z) => `bounces ${z} m`, over: () => 'over the fence', back: () => 'back to your side', net: () => 'drops at the net',
};

/** How to hit it: the power and the spin. One line says what the last one I touched does. */
function Dials({ p, d }: { p: Play; d: Decision }) {
  const { choice, up } = d;
  const [last, touch] = useState<'power' | 'spin'>('power');
  const lob = SHOT_SPECS[choice.shot].apex > 0;
  const power = POWER_TEXT.filter((t) => powerOf(choice) >= t.from).at(-1)!;
  const { contact } = d.ways.find((w) => w.kind === choice.contact)!;
  const { kind } = SPINS[choice.shot];
  const soft = powerOf(choice) <= -0.75 && (choice.shot === 'volley' || (choice.shot === 'ground' && dropsFrom(contact)));
  const usual = usualSpin(choice.shot, contact);
  const says = { power: soft ? DROP_TEXT : lob ? power.lob : power.drive, spin: spinSays(choice, usual, contact.speed) };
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
        {middle > 0 && <span class="ends" aria-hidden="true"><small class={value < 0 ? 'on' : ''}>Slice</small><small class={value > 0 ? 'on' : ''}>Topspin</small></span>}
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
