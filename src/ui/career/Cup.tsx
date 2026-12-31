/** The knock-out weekend: a partner, the draw, and up to three matches. */
import { callThem, shownName } from '../../app/people.ts';
import { useEffect, useState } from 'preact/hooks';
import { busy, endCup, enter, leaveCareer, lookBack, playCup, pullOut, seeTheRest, spendBreather } from '../../app/career.ts';
import { estimate, estimates, keyFor } from '../../app/backstage.ts';
import { forecastOf } from '../../career/conditions.ts';
import { BREATHER_SPECS, ROUND_NAMES } from '../../career/content/tournaments.ts';
import { firstName } from '../../career/people.ts';
import { championsOf, cupMatchOf, drawOf, fixtureOf, partnersFor, reachedIn, tournamentOf, usualSide, type CupPlan, type Partner } from '../../career/tournament.ts';
import { BREATHERS, ME, type Career, type Side, type Tournament } from '../../career/types.ts';
import { greetingOf, isRival, rivalsAround } from '../../story/rivals.ts';
import { Scouted } from './people.tsx';
import { Meter, Page, SideMark, Top, useMe } from './parts.tsx';
import { RacketPick } from './Rackets.tsx';
import { SignPick } from './Signatures.tsx';
import { Sides } from './Special.tsx';
import { Chance, Tactics, type Plan } from './tactics.tsx';
import { chemistryWords, legsWords, rated, setsText, short, whenWords } from './words.ts';

export function Cup({ c }: { c: Career }) {
  const t = drawOf(c);
  if (!t) return <Partners c={c} />;
  return reachedIn(t) ? <Over c={c} t={t} /> : <Fixture c={c} t={t} key={t.rounds.length} />;
}

const top = (c: Career) => <Top title={tournamentOf(c)!.name} sub={whenWords(c)} back={leaveCareer} label="Front page" help="cup" />;

function Partners({ c }: { c: Career }) {
  const [picked, setPicked] = useState<string | null>(null);
  const options = partnersFor(c, rivalsAround(c)).sort((a, b) => a.member.player.rating - b.member.player.rating);
  const chosen = options.find((p) => p.member.player.id === picked);
  const row = (p: Partner) => {
    const { player } = p.member;
    const on = picked === player.id;
    return (
      <li key={player.id}>
        <button type="button" class="offer-card" aria-pressed={on} onClick={() => setPicked(on ? null : player.id)}>
          <span class="who"><SideMark side={player.side} /><strong>{shownName(player)}</strong><b>{rated(player.rating)}</b></span>
          <small>{p.outside ? `${p.club.squad.name}. ` : ''}{chemistryWords(p.chemistry)}.</small>
          <span class="plus">{p.pitch}</span><span class="minus">{p.catch}</span>
          {p.hopes && <span class="quote">{p.hopes}</span>}
        </button>
      </li>
    );
  };
  const { conditions, host } = tournamentOf(c)!;
  return (
    <Page top={top(c)} base={<>
      <button type="button" class="play" disabled={!chosen} onClick={() => enter(picked!)}>{chosen ? `Enter with ${firstName(chosen.member.player.name)}` : 'Choose a partner'}</button>
      <button type="button" class="quiet small" disabled={busy.value} onClick={() => void endCup()}>Stay at home this weekend</button>
    </>}>
      <p class="weather"><b>Eight pairs, three rounds.</b> At {host.squad.name}. {forecastOf(conditions).title}.</p>
      <h2>From your team</h2>
      <ul class="cards">{options.filter((p) => !p.outside).map(row)}</ul>
      {options.some((p) => p.outside) && <><h2>From other teams</h2><ul class="cards">{options.filter((p) => p.outside).map(row)}</ul></>}
    </Page>
  );
}

const nameIn = (c: Career, id: string): string => {
  for (const x of Object.values(c.clubs)) for (const m of x.squad.members) if (m.player.id === id) return shownName(m.player);
  return 'Somebody';
};

function Draw({ c, t }: { c: Career; t: Tournament }) {
  const names = callThem(t.pairs.flatMap((p) => p.players).filter((id) => id !== ME).map((id) => ({ id, name: nameIn(c, id) })));
  const pairName = (i: number): string => t.pairs[i]!.players.map((id) => (id === ME ? 'You' : names[id])).join(' / ');
  return (
    <div class="draw">
      {t.rounds.map((round, r) => (
        <section key={r}>
          <h3>{ROUND_NAMES[r]}</h3>
          {round.map((m, i) => (
            <div class={`bout${m.pairs.includes(t.mine) ? ' mine' : ''}`} key={i}>
              {m.pairs.map((p, s) => <p key={p} class={`${p === t.mine ? 'us' : ''}${m.result ? (m.result.winner === s ? ' won' : ' lost') : ''}`}><span>{pairName(p)}</span><b>{m.result ? m.result.sets.map((x) => x[s]).join(' ') : ''}</b></p>)}
            </div>
          ))}
        </section>
      )).reverse()}
    </div>
  );
}

function Fixture({ c, t }: { c: Career; t: Tournament }) {
  const f = fixtureOf(c)!;
  const running = !!t.live;
  const over = running && t.live!.state.score.winner !== null;
  const [side, setSide] = useState<Side>(() => (t.live ? (t.live.me === 0 ? 'left' : 'right') : usualSide(t)));
  const [plan, setPlan] = useState<Plan>({ tactic: t.pairs[t.mine]!.tactic });
  const [said, setSaid] = useState('');
  const [leaving, setLeaving] = useState(false);
  const cup: CupPlan = { side, tactic: plan.tactic, ...(plan.tactic === 'targetOne' ? { target: plan.target ?? 0 } : {}) };
  const { day, lineUp, match } = cupMatchOf(c, cup);
  const key = keyFor(day, lineUp, match);
  useEffect(() => {
    if (!running) estimate(day, lineUp, [match]);
  }, [key, running]);
  const e = estimates.value[key];
  const rival = f.opponents.find((m) => isRival(m.player.id));
  const known = (id: string): number => day.knowledge[id] ?? 0;
  const legs: [string, number][] = [['Your legs', f.legs.me], [`${short(f.partner)}'s legs`, f.legs.partner], ['Their legs', (f.legs.opponents[0] + f.legs.opponents[1]) / 2]];
  const tired = legs.some(([, v]) => v >= 0.05);
  return (
    <Page top={top(c)} base={<button type="button" class="play" disabled={busy.value} onClick={() => playCup(cup)}>{busy.value ? 'The other matches are finishing' : over ? 'Back to the analysis' : running ? 'Go on with your match' : `Play the ${f.title.toLowerCase()}`}</button>}>
      <h2 class="round">{f.title}</h2>
      <div class="two-up">{f.opponents.map((m) => <Scouted key={m.player.id} m={m} known={known(m.player.id)} />)}</div>
      <p class="line">{f.line}</p>
      {rival && isRival(rival.player.id) && <p class="quote"><b>{short(rival)}</b> {greetingOf(c, rival.player.id)}</p>}
      {!running && <Chance e={e} full />}
      {!running && e?.notes.map((n) => <p class="soft" key={n}>{n}</p>)}
      {f.breather && (
        <section>
          <h2>You have an hour</h2>
          <div class="choices">
            {BREATHERS.map((b) => <button type="button" key={b} onClick={() => setSaid(spendBreather(b))}><strong>{BREATHER_SPECS[b].label}</strong><small>{BREATHER_SPECS[b].about}</small></button>)}
          </div>
        </section>
      )}
      {said && <p class="hint">{said}</p>}
      <div class="fact"><span>You and {short(f.partner)}</span><Meter value={f.chemistry} /><b>{chemistryWords(f.chemistry)}</b></div>
      {tired && legs.map(([who, v]) => <div class="fact" key={who}><span>{who}</span><Meter value={1 - v} tone={v > 0.45 ? 'legs heavy' : 'legs'} /><b>{legsWords(v)}</b></div>)}
      {!running && (
        <>
          <RacketPick c={c} evening={day.conditions} chance={e} />
          <SignPick c={c} />
          <h2>Your side</h2>
          <Sides side={side} set={setSide} />
          <h2>The plan</h2>
          <Tactics value={plan} set={setPlan} foes={[short(f.opponents[0]), short(f.opponents[1])]} />
        </>
      )}
      <h2>The draw</h2>
      <Draw c={c} t={t} />
      {!running && t.rounds.length > 1 && c.desk?.mine?.live && <button type="button" class="wide" onClick={lookBack}>Analysis of your last match</button>}
      {!running && !leaving && <button type="button" class="wide" onClick={() => setLeaving(true)}>Go home before this match</button>}
      {leaving && !running && (
        <>
          <p class="note">The other pair goes through without playing. Your rating stays as it is, and a team-mate will not like it.</p>
          <button type="button" class="wide" onClick={() => setLeaving(false)}>We play</button>
          <button type="button" class="wide danger" onClick={pullOut}>Go home</button>
        </>
      )}
    </Page>
  );
}

const REACHED = { quarter: 'Out in the quarter-final', semi: 'Out in the semi-final', final: 'Lost the final', won: 'You won the tournament' } as const;

function Over({ c, t }: { c: Career; t: Tournament }) {
  const reached = reachedIn(t)!;
  const champions = championsOf(t);
  const last = [...t.rounds].reverse().flatMap((r) => r).find((m) => m.pairs.includes(t.mine))!;
  const seat = last.pairs.indexOf(t.mine);
  const won = reached === 'won';
  useMe(c, won ? 1 : null);
  return (
    <Page open={won} top={top(c)} base={<button type="button" class="play" disabled={busy.value} onClick={() => void endCup()}>{busy.value ? 'The last matches are being played' : 'Go home'}</button>}>
      {won && <div class="hole stage" />}
      <div class={won ? 'over-court' : 'plain'}>
      <p class={won ? 'verdict won' : 'verdict'}><strong>{last.result!.sets.length ? REACHED[reached] : 'You went home early'}</strong><span>{setsText(last.result!.sets.map((s): [number, number] => [s[seat]!, s[1 - seat]!]))}</span></p>
      {champions && !won && <p class="line">{champions.players.map((id) => nameIn(c, id)).join(' and ')} won it.</p>}
      {!champions && <button type="button" class="wide" disabled={busy.value} onClick={() => void seeTheRest()}>Stay and see who wins</button>}
      {last.result!.sets.length > 0 && c.desk?.mine?.live && <button type="button" class="wide" onClick={lookBack}>Analysis of your last match</button>}
      <Draw c={c} t={t} />
      </div>
    </Page>
  );
}
