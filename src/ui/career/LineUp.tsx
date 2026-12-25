/** The puzzle of the day: six people, three matches, and what the others have put on paper. */
import { useEffect, useState } from 'preact/hooks';
import { confirm, draftOf, keepDraft, leaveCareer } from '../../app/career.ts';
import { estimate, estimates, keyFor } from '../../app/backstage.ts';
import { forecastOf } from '../../career/conditions.ts';
import { matchDayOf, opponentOf } from '../../career/day.ts';
import { exchanged, sideOf, swapped, withPlan } from '../../career/lineup.ts';
import { firstName } from '../../career/people.ts';
import { ME, type Career } from '../../career/types.ts';
import { remindersOf } from '../../story/events.ts';
import { comfortOf, fieldedPair } from '../../team/comfort.ts';
import { benchOf, matchOf } from '../../team/lineup.ts';
import { opinionsOn } from '../../team/opinions.ts';
import { chemistryOf, memberOf } from '../../team/squad.ts';
import type { LineUp as Three, MatchDay, Member, Side } from '../../team/types.ts';
import { Next } from '../icons.tsx';
import { MemberSlip, Scouted } from './people.tsx';
import { Hint, Meter, Page, Slip, Top } from './parts.tsx';
import { Chance, Coverage, Tactics, planName } from './tactics.tsx';
import { chemistryWords, pairNames, rated, short, whenWords } from './words.ts';

const SIDES = ['left', 'right'] as const;
const idAt = (p: Three[number], side: Side): string => (side === 'left' ? p.left : p.right);

export function LineUp({ c }: { c: Career }) {
  const day = matchDayOf(c);
  const l = draftOf(c, day);
  const [picked, setPicked] = useState<string | null>(null);
  const [open, setOpen] = useState<number | 'team' | null>(null);
  const [person, setPerson] = useState<string | null>(null);
  const them = opponentOf(c)!;
  const forecast = forecastOf(day.conditions);
  const reminders = remindersOf(c);
  const key = JSON.stringify(l);
  useEffect(() => estimate(day, l, [0, 1, 2]), [key]);

  const tap = (id: string): void => {
    if (!picked) setPicked(id);
    else {
      if (picked !== id) keepDraft(swapped(l, picked, id));
      setPicked(null);
    }
  };
  // You always play, so the bench cannot take your place.
  const blocked = (id: string): boolean => !!picked && picked !== id && ((picked === ME && matchOf(l, id) < 0) || (id === ME && matchOf(l, picked) < 0));
  const asks = new Set(day.requests.map((r) => r.from));
  const voices = opinionsOn(day, l);
  const first = day.requests[0] ? { from: day.requests[0].from, line: day.requests[0].line } : voices[0];
  const nameOf = (id: string): string => short(memberOf(day.us, id));
  const bench = benchOf(day, l);

  return (
    <Page top={<Top title={them.squad.name} sub={whenWords(c)} back={leaveCareer} label="Front page" />}
      base={<button type="button" class="play" onClick={() => confirm(l)}>This is the team</button>}>
      <p class="weather"><b>{forecast.title}.</b> {forecast.notes[0]!.line}</p>
      {reminders.map((r) => <p class="hint" key={r}>{r}</p>)}
      <Hint id="lineup">Tap one of ours, then another, and they change places. Match 1 is against their best pair.</Hint>
      {l.map((p, i) => {
        const theirs = day.theirLineUp[i]!;
        const foes = [memberOf(day.them, theirs.left), memberOf(day.them, theirs.right)] as const;
        return (
          <section class="tie" key={i}>
            <header><h2>Match {i + 1}</h2><Chance e={estimates.value[keyFor(day, l, i)]} /></header>
            <button type="button" class="pair them" aria-label={`Their pair in match ${i + 1}`} onClick={() => setOpen(i)}>
              {foes.map((m) => <span key={m.player.id}><strong>{short(m)}</strong><b>{rated(m.player.rating)}</b></span>)}
            </button>
            <div class="pair us">
              {SIDES.map((s) => <Slot key={s} m={memberOf(day.us, idAt(p, s))} side={s} picked={picked} blocked={blocked(idAt(p, s))} asks={asks.has(idAt(p, s))} tap={tap} />)}
            </div>
            <button type="button" class="plan" onClick={() => setOpen(i)}><span>{planName(p, [short(foes[0]), short(foes[1])])}</span><Next /></button>
          </section>
        );
      })}
      <section class="bench">
        <h2>Bench</h2>
        <div class="chips">
          {bench.map((m) => (
            <button type="button" key={m.player.id} class="slot-button" aria-pressed={picked === m.player.id} disabled={blocked(m.player.id)} onClick={() => tap(m.player.id)}>
              <strong>{short(m)}{asks.has(m.player.id) && <i class="asks" role="img" aria-label="wants something">!</i>}<b>{rated(m.player.rating)}</b></strong><small>{m.player.side === 'left' ? 'Left side' : 'Right side'}</small>
            </button>
          ))}
          {bench.length === 0 && <p class="soft">Nobody. Everybody plays.</p>}
        </div>
        {day.absent.length > 0 && <p class="soft">Away today: {day.absent.map((id) => firstName(c.clubs[c.club]!.squad.members.find((m) => m.player.id === id)!.player.name)).join(', ')}.</p>}
      </section>
      {first && (
        <button type="button" class="voice" onClick={() => setOpen('team')}>
          <span><b>{nameOf(first.from)}:</b> “{first.line}”</span><Next />
        </button>
      )}
      {picked && picked !== ME && <button type="button" class="wide" onClick={() => { setPerson(picked); setPicked(null); }}>More about {nameOf(picked)}</button>}

      {typeof open === 'number' && <MatchSlip day={day} l={l} i={open} close={() => setOpen(null)} />}
      {person && <MemberSlip c={c} id={person} close={() => setPerson(null)} />}
      {open === 'team' && (
        <Slip title="What the team says" close={() => setOpen(null)}>
          {day.requests.length > 0 && <h3>Before you decide</h3>}
          {day.requests.map((r) => <p class="quote" key={r.from + r.kind}><b>{nameOf(r.from)}</b> “{r.line}”</p>)}
          {voices.length > 0 && <h3>About this line-up</h3>}
          {voices.map((v) => <p class={`quote ${v.tone > 0.15 ? 'good' : v.tone < -0.15 ? 'bad' : ''}`} key={v.from + v.key}><b>{nameOf(v.from)}</b> “{v.line}”</p>)}
        </Slip>
      )}
    </Page>
  );
}

interface SlotProps { m: Member; side: Side; picked: string | null; blocked: boolean; asks: boolean; tap: (id: string) => void }

function Slot({ m, side, picked, blocked, asks, tap }: SlotProps) {
  const { id } = m.player;
  const off = m.player.side !== side;
  return (
    <button type="button" class={`slot-button${id === ME ? ' mine' : ''}`} aria-pressed={picked === id} disabled={blocked} onClick={() => tap(id)}>
      <strong>{short(m)}{asks && <i class="asks" role="img" aria-label="wants something">!</i>}<b>{rated(m.player.rating)}</b></strong>
      {off && <small class="off">{m.oneSided > 0.6 ? `Lost on the ${side}` : `Prefers the ${m.player.side}`}</small>}
    </button>
  );
}

/** One match up close: them, us, the plan and what may decide it. */
function MatchSlip({ day, l, i, close }: { day: MatchDay; l: Three; i: number; close: () => void }) {
  const p = l[i]!;
  const theirs = day.theirLineUp[i]!;
  const foes = [memberOf(day.them, theirs.left), memberOf(day.them, theirs.right)] as const;
  const ours = [memberOf(day.us, p.left), memberOf(day.us, p.right)] as const;
  const e = estimates.value[keyFor(day, l, i)];
  const chem = chemistryOf(day.us, p.left, p.right);
  const known = (m: Member): number => day.knowledge[m.player.id] ?? 0;
  return (
    <Slip title={`Match ${i + 1}`} close={close} base={<button type="button" class="play" onClick={close}>Done</button>}>
      <Chance e={e} full />
      {e && e.notes.length > 0 ? <ul class="facts">{e.notes.map((n) => <li key={n}>{n}</li>)}</ul> : <p class="soft">{e ? 'Nothing stands out yet.' : 'Working it out…'}</p>}
      {Math.min(known(foes[0]), known(foes[1])) < 0.4 && <p class="soft">Scouting them makes this more certain.</p>}
      <h3>The plan</h3>
      <Tactics value={p} foes={[short(foes[0]), short(foes[1])]} set={(x) => keepDraft(withPlan(l, i, { tactic: x.tactic, ...(x.target === undefined ? {} : { target: x.target }) }))} />
      <h3>Them</h3>
      <div class="two-up">{foes.map((m) => <Scouted key={m.player.id} m={m} known={known(m)} />)}</div>
      <h3>Us</h3>
      <div class="fact"><span>{pairNames(short(ours[0]), short(ours[1]))}</span><Meter value={chem} /><b>{chemistryWords(chem)}</b></div>
      <div class="two-up">
        {ours.map((m, s) => (
          <div class="scouted" key={m.player.id}>
            <p class="who"><strong>{short(m)}</strong><b>{rated(m.player.rating)}</b></p>
            <ul class="notes">{comfortOf(m, sideOf(p, m.player.id), ours[1 - s]!.player.id).map((x) => <li key={x.line} class={x.points > 0 ? 'strong' : 'weak'}>{x.line}</li>)}</ul>
          </div>
        ))}
      </div>
      <div class="ways">
        <button type="button" onClick={() => keepDraft(swapped(l, p.left, p.right))}>Change sides</button>
        {[0, 1, 2].filter((o) => o !== i).map((o) => <button type="button" key={o} onClick={() => { keepDraft(exchanged(l, i, o)); close(); }}>To match {o + 1}</button>)}
      </div>
      <Coverage pair={fieldedPair(day.us, p)} names={[short(ours[0]), short(ours[1])]} />
    </Slip>
  );
}
