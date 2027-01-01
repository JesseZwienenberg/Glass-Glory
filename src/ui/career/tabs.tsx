/** The team, the league and you: what there is to look at between two weeks. */
import { useState } from 'preact/hooks';
import { leaveCareer, lookBack, styling, tab, teamKit } from '../../app/career.ts';
import { clubOf, meIn, mySquad, strongest } from '../../career/clubs.ts';
import { DIVISIONS, SPIRIT_SPECS } from '../../career/content/league.ts';
import { divisionName, tableOf } from '../../career/league.ts';
import { ME, type Career } from '../../career/types.ts';
import { outfitOf } from '../../data/outfits.ts';
import { shownName } from '../../app/people.ts';
import { knownFor } from '../../data/traits.ts';
import { rivalCards } from '../../story/rivals.ts';
import { chemistryOf } from '../../team/squad.ts';
import { Next } from '../icons.tsx';
import { Outfits } from '../Outfits.tsx';
import { Stats, TraitLines } from '../Players.tsx';
import { ClubSlip, Marks, MemberSlip, RivalSlip, coachLine, recordWith } from './people.tsx';
import { Hint, Meter, Page, SideMark, Top } from './parts.tsx';
import { MyRacket } from './Rackets.tsx';
import { MySigns } from './Signatures.tsx';
import { TabBar } from './TabBar.tsx';
import { SEASON_WORDS, changeWords, nth, rated, setsText, whenWords } from './words.ts';

export function Team({ c }: { c: Career }) {
  const [open, setOpen] = useState<string | null>(null);
  const squad = mySquad(c);
  const club = clubOf(c);
  return (
    <Page top={<Top title={squad.name} sub={`${SPIRIT_SPECS[club.spirit].label}, ${divisionName(club.division)}`} back={leaveCareer} label="Front page" help="team" />} base={<TabBar />}>
      <Hint id="team" />
      <ul class="people">
        {strongest(squad, 9).map((m) => {
          const me = m.player.id === ME;
          return (
            <li key={m.player.id}>
              <button type="button" class={me ? 'mine' : ''} onClick={() => (me ? (tab.value = 'me') : setOpen(m.player.id))}>
                <SideMark side={m.player.side} />
                <span class="about"><strong>{shownName(m.player)}</strong><small>{me ? 'You' : knownFor(m.player)}</small><Marks m={m} /></span>
                {!me && <Meter value={chemistryOf(squad, ME, m.player.id)} />}
                <b class="rating">{rated(m.player.rating)}</b>
              </button>
            </li>
          );
        })}
      </ul>
      <p class="soft">{coachLine(c)}</p>
      {open && <MemberSlip c={c} id={open} close={() => setOpen(null)} />}
    </Page>
  );
}

/** The pool, with who goes up and who goes down. */
export function Table({ c, open }: { c: Career; open: (club: string) => void }) {
  const table = tableOf(c.pool);
  const { division } = c.pool;
  return (
    <>
      <table class="league">
        <thead><tr><th scope="col">Team</th><th scope="col">Played</th><th scope="col">Sets</th><th scope="col">Points</th></tr></thead>
        <tbody>
          {table.map((r, i) => (
            <tr key={r.club} class={`${r.club === c.club ? 'mine' : ''}${i === 0 && division < DIVISIONS - 1 ? ' up' : ''}${i === table.length - 1 && division > 0 ? ' down' : ''}`}>
              <th scope="row"><button type="button" onClick={() => open(r.club)}>{i + 1}. {clubOf(c, r.club).squad.name}</button></th>
              <td>{r.played}</td><td>{r.sets > 0 ? '+' : r.sets < 0 ? '−' : ''}{Math.abs(r.sets)}</td><td><b>{r.points}</b></td>
            </tr>
          ))}
        </tbody>
      </table>
      <p class="legend league-key">{division < DIVISIONS - 1 && <span class="up">Goes up</span>}{division > 0 && <span class="down">Goes down</span>}</p>
    </>
  );
}

export function League({ c }: { c: Career }) {
  const [club, setClub] = useState<string | null>(null);
  const [rival, setRival] = useState<string | null>(null);
  const { division } = c.pool;
  const rivals = rivalCards(c);
  const mine = c.pool.rounds.map((r) => r.find((t) => t.home === c.club || t.away === c.club)).filter((t) => t !== undefined);
  return (
    <Page top={<Top title={divisionName(division)} sub={whenWords(c)} back={leaveCareer} label="Front page" help="league" />} base={<TabBar />}>
      <Table c={c} open={setClub} />
      <h2>Our match days</h2>
      <ol class="days">
        {mine.map((t, i) => {
          const home = t.home === c.club;
          const other = clubOf(c, home ? t.away : t.home);
          const [us, them] = t.result ? (home ? t.result.matches : [t.result.matches[1], t.result.matches[0]]) : [0, 0];
          return (
            <li key={i}>
              <button type="button" onClick={() => setClub(other.squad.id)}>
                <span>{i + 1}</span><strong>{other.squad.name}</strong><small>{home ? 'Home' : 'Away'}</small>
                {t.result ? <b class={us > them ? 'good' : 'bad'}>{us}–{them}</b> : <b class="soft">{i === c.calendar.week ? 'Next' : ''}</b>}
              </button>
            </li>
          );
        })}
      </ol>
      {rivals.length > 0 && (
        <>
          <h2>Rivals</h2>
          <ul class="people">
            {rivals.map((r) => (
              <li key={r.id}>
                <button type="button" onClick={() => setRival(r.id)}>
                  <span class="about"><strong>{r.name}</strong><small>{r.where === 'here' ? r.plays : recordWith(r)}</small></span>
                  <b class="rating">{rated(r.rating)}</b><Next />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {club && <ClubSlip c={c} club={clubOf(c, club)} close={() => setClub(null)} />}
      {rival && <RivalSlip c={c} id={rival} close={() => setRival(null)} />}
    </Page>
  );
}

const W = 380;
const H = 150;

/** My rating after every match. Better is higher, although the number goes down. */
export function RatingLine({ c }: { c: Career }) {
  const list = c.matches.length ? [c.matches[0]!.rating, ...c.matches.map((m) => m.rating + m.change)] : [];
  if (list.length < 3) return <p class="soft">After a few matches this is where you see your rating move.</p>;
  const best = Math.floor((Math.min(...list) - 0.1) * 2) / 2;
  const worst = Math.ceil((Math.max(...list) + 0.1) * 2) / 2;
  const x = (i: number): number => (i / (list.length - 1)) * (W - 44);
  const y = (v: number): number => 10 + ((v - best) / (worst - best)) * (H - 20);
  const grid: number[] = [];
  for (let v = best; v <= worst + 1e-9; v += worst - best > 3 ? 1 : 0.5) grid.push(v);
  return (
    <figure class="graph">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Rating from ${rated(list[0]!)} to ${rated(list.at(-1)!)}`}>
        {grid.map((v) => <g key={v}><path class="grid" d={`M0 ${y(v)}H${W - 44}`} /><text x={W - 38} y={y(v) + 4}>{v.toFixed(1)}</text></g>)}
        <path class="line" d={list.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('')} />
        <circle class="now" cx={x(list.length - 1)} cy={y(list.at(-1)!)} r="4.5" />
      </svg>
    </figure>
  );
}

const OUTCOME = { promoted: 'Promoted', stayed: 'Stayed up', relegated: 'Relegated' } as const;
const CUP = { quarter: 'quarter-final', semi: 'semi-final', final: 'lost the final', won: 'won it' } as const;

export function Me({ c }: { c: Career }) {
  const [all, setAll] = useState(false);
  const { player } = meIn(c);
  const won = c.matches.filter((m) => m.won).length;
  const recent = [...c.matches].reverse().slice(0, all ? 60 : 5);
  const last = c.seasons.at(-1);
  const kit = teamKit(c);
  return (
    <Page top={<Top title={player.name} sub={`${knownFor(player)}, ${player.side} side`} back={leaveCareer} label="Front page" help="me" />} base={<TabBar />}>
      <div class="figures3">
        <div><strong>{rated(player.rating)}</strong><span>Rating</span></div>
        <div><strong>{won}–{c.matches.length - won}</strong><span>Won and lost</span></div>
        <div><strong>{c.bestLevel}</strong><span>Best level</span></div>
      </div>
      <RatingLine c={c} />
      <h2>What you are known for</h2>
      <TraitLines player={player} />
      <h2>Your signatures</h2>
      <MySigns c={c} />
      <h2>Your racket</h2>
      <MyRacket c={c} />
      <h2>Your outfit</h2>
      <Outfits />
      <button type="button" class="wide" onClick={() => { styling.value = true; }}>Change your face and how you look</button>
      {kit && <p class="note">In the league your whole team wears the {outfitOf(kit).name} kit. Everywhere else you wear what you choose here.</p>}
      <h2>What you can do</h2>
      {last && <p class="soft">The yellow part is new since {SEASON_WORDS[last.season]}.</p>}
      <Stats player={player} before={last && { ...player, attributes: last.attributes }} />
      {recent.length > 0 && (
        <>
          <h2>Matches</h2>
          {c.desk?.mine?.live && <button type="button" class="wide" onClick={lookBack}>Analysis of your last match</button>}
          <ul class="results">
            {recent.map((m, i) => {
              const { text, good } = changeWords(m.change);
              return (
                <li key={`${m.week}.${i}`} class={m.won ? 'won' : 'lost'}>
                  <div><strong>{setsText(m.sets)}</strong><small>With {shownName(m.partner)}, against {m.opponents.map(shownName).join(' and ')}</small></div>
                  <b class={good === null ? 'soft' : good ? 'good' : 'bad'}>{text}</b>
                </li>
              );
            })}
          </ul>
          {!all && c.matches.length > 5 && <button type="button" class="wide" onClick={() => setAll(true)}>Show more</button>}
        </>
      )}
      {c.seasons.length > 0 && (
        <>
          <h2>Competitions</h2>
          <ul class="results">
            {[...c.seasons].reverse().map((s) => (
              <li key={`${s.year}${s.season}`} class={s.outcome === 'promoted' ? 'won' : s.outcome === 'relegated' ? 'lost' : ''}>
                <div><strong>{nth(s.place)} in {divisionName(s.division)}</strong><small>{s.clubName}, {SEASON_WORDS[s.season]} of year {s.year}{s.cup ? `. ${s.cup.name}: ${CUP[s.cup.reached]}` : ''}</small></div>
                <b>{OUTCOME[s.outcome]}</b>
              </li>
            ))}
          </ul>
        </>
      )}
    </Page>
  );
}

