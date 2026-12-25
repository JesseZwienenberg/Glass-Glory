import { useEffect, useRef } from 'preact/hooks';
import { signal } from '@preact/signals';
import { Kind } from '../sim/contact.ts';
import { RISKS } from '../sim/types.ts';
import { SERVE_TARGETS } from '../sim/shots.ts';
import { RISK_TEXT, SHOT_TEXT } from '../data/shots.ts';
import { describeContact } from '../match/options.ts';
import type { Decision, Play } from '../app/play.ts';
import { goHome, play, retry, settingsOpen, theDirector } from '../app/state.ts';
import { Bars } from './Bars.tsx';
import { ScoreBoard } from './Score.tsx';
import { Deep, Flat, Menu, Whistle } from './icons.tsx';

export const flatView = signal(false);

export function MatchScreen() {
  const p = play.value;
  if (!p) return null;
  return <Court p={p} />;
}

function Court({ p }: { p: Play }) {
  const head = useRef<HTMLDivElement>(null);
  const foot = useRef<HTMLDivElement>(null);
  const phase = p.phase.value;
  const stakes = p.stakes.value;
  const shout = p.shout.value;
  const deciding = phase === 'shot' || phase === 'move';

  // The camera leaves room for exactly what the interface needs.
  useEffect(() => {
    if (!deciding || !head.current || !foot.current) return;
    const measure = (): void => {
      const f = foot.current!.getBoundingClientRect();
      // Empty for a moment while one panel makes way for the next.
      if (f.height > 60) theDirector().setInsets(head.current!.getBoundingClientRect().bottom, f.height);
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(head.current);
    watch.observe(foot.current);
    return () => watch.disconnect();
  }, [deciding, phase]);

  const skippable = phase === 'montage' || phase === 'ending';
  return (
    <div class="match">
      <div class="head">
        <div class="corner" ref={head}>
          <ScoreBoard score={p.score.value} server={p.server.value} names={p.names.names} me={p.names.me} />
          {stakes && phase !== 'stakes' && phase !== 'montage' && (
            <p class="moment"><strong>{stakes.title}</strong></p>
          )}
        </div>
        <div class="tools">
          <button type="button" class="tool" aria-label="Menu" onClick={() => { settingsOpen.value = true; }}><Menu /></button>
          <button
            type="button" class="tool" aria-pressed={flatView.value} aria-label="View from above"
            onClick={() => { flatView.value = !flatView.value; theDirector().flat = flatView.value; }}
          >{flatView.value ? <Deep /> : <Flat />}</button>
        </div>
      </div>

      {skippable && <button type="button" class="skip" aria-label="Go on" onClick={() => p.tap()} />}

      {phase === 'stakes' && stakes && (
        <div class="stakes" role="status">
          <strong>{stakes.title}</strong>
          <span>{stakes.swing}</span>
        </div>
      )}

      {phase === 'montage' && (
        <div class="lower montage" role="status">
          <p class="line">{p.caption.value}</p>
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
            <p class="ask">{p.names.names[p.session.mate]} takes this one too. Drag yourself to where you want to be.</p>
            <button type="button" class="play" onClick={() => p.confirm()}>Play on</button>
          </div>
        )}
      </div>
      {p.practice && !deciding && phase !== 'ending' && retry.value && <p class="again">Second try</p>}
    </div>
  );
}

function Panel({ p, d }: { p: Play; d: Decision }) {
  const { choice, ways } = d;
  const way = ways.find((w) => w.kind === choice.contact)!;
  const serve = choice.contact === Kind.Serve;
  const risk = RISK_TEXT[choice.risk];
  const coach = p.coach.value;
  const blocked = way.blocked.slice(0, way.shots.length > 3 ? 1 : 2);
  return (
    <div class="panel">
      {p.hint.value && <p class="hint">{p.hint.value}</p>}
      {d.advice && <p class="advice">“{p.caption.value}”</p>}
      {ways.length > 1 && (
        <div class="ways" role="group" aria-label="When to take the ball">
          {ways.map((w) => (
            <button type="button" key={w.kind} aria-pressed={w.kind === choice.contact} onClick={() => p.pickWay(w.kind)}>{w.name}</button>
          ))}
        </div>
      )}
      {serve ? <ServeRow p={p} d={d} /> : (
        <div class={way.shots.length + blocked.length === 4 ? 'shots four' : 'shots'} role="group" aria-label="Shot">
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
      <p class="info">
        <span>{serve ? risk.note : `${SHOT_TEXT[choice.shot].note}. ${describeContact(way.contact)}.`}</span>
        <button type="button" class="coach" disabled={coach !== 'ready'} onClick={() => void p.askCoach()}>
          <Whistle />{coach === 'ready' ? 'Coach' : coach === 'asking' ? 'Thinking' : 'Used'}
        </button>
      </p>
      <div class="go">
        <div class="risks" role="group" aria-label="Risk">
          {RISKS.map((r) => (
            <button type="button" key={r} aria-pressed={r === choice.risk} onClick={() => p.pickRisk(r)}>{RISK_TEXT[r].name}</button>
          ))}
        </div>
        <button type="button" class="play" onClick={() => p.confirm()}>{serve ? 'Serve' : 'Play'}</button>
      </div>
    </div>
  );
}

const DIRECTIONS = ['Middle', 'Body', 'Glass'];

function ServeRow({ p, d }: { p: Play; d: Decision }) {
  const { choice } = d;
  const closest = SERVE_TARGETS.reduce((a, t, i) => (Math.abs(t[0] - Math.abs(choice.tx)) < Math.abs(SERVE_TARGETS[a]![0] - Math.abs(choice.tx)) ? i : a), 0);
  const forward = Math.abs(choice.py) < 5.2;
  return (
    <div class="serve">
      <div class="shots" role="group" aria-label="Direction">
        {SERVE_TARGETS.map(([across, depth], i) => (
          <button type="button" key={i} aria-pressed={i === closest} onClick={() => p.aimServe(across, depth)}><strong>{DIRECTIONS[i]}</strong></button>
        ))}
      </div>
      <div class="ways" role="group" aria-label="After the serve">
        <button type="button" aria-pressed={forward} onClick={() => p.followServe(true)}>Follow to the net</button>
        <button type="button" aria-pressed={!forward} onClick={() => p.followServe(false)}>Stay back</button>
      </div>
    </div>
  );
}

export const leaveMatch = (): void => {
  settingsOpen.value = false;
  goHome();
};
