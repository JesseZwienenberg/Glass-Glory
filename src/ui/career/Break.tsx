/** Between two competitions: how it went, who wants you, who goes and who comes. */
import { shownName } from '../../app/people.ts';
import { useState } from 'preact/hooks';
import { choose, leaveCareer, move, nextCompetition, note, talkTo } from '../../app/career.ts';
import { clubOf, mySquad, strongest } from '../../career/clubs.ts';
import { COACH_WORDS, SPIRIT_SPECS } from '../../career/content/league.ts';
import { divisionName } from '../../career/league.ts';
import { firstName } from '../../career/people.ts';
import { ME, type Break as Between, type Career } from '../../career/types.ts';
import { knownFor } from '../../data/traits.ts';
import { picksFor } from '../../team/recruit.ts';
import { chemistryOf } from '../../team/squad.ts';
import { TRAIT_SPECS } from '../../team/content/traits.ts';
import { PERSONALITY_SPECS } from '../../team/content/personalities.ts';
import { ClubSlip, Marks, MemberSlip } from './people.tsx';
import { SignNews } from './Signatures.tsx';
import { Table } from './tabs.tsx';
import { Changes, Meter, Page, SideMark, Top, useMe } from './parts.tsx';
import { chemistryWords, nth, rated, whenWords } from './words.ts';

const top = (c: Career, title: string) => <Top title={title} sub={whenWords(c)} back={leaveCareer} label="Front page" help="break" />;

export function Break({ c }: { c: Career }) {
  const b = c.break!;
  if (!c.desk?.read) return <HowItWent c={c} b={b} />;
  if (b.offers.length > 0 && !c.desk.staying) return <Offers c={c} b={b} />;
  if (b.asking.length > 0) return <Asking c={c} id={b.asking[0]!} key={b.asking[0]} />;
  if (b.candidates) return <Candidates c={c} b={b} key={mySquad(c).members.length} />;
  return <Ready c={c} />;
}

const VERDICT = { promoted: 'Promoted', stayed: 'Staying put', relegated: 'Relegated' } as const;

function HowItWent({ c, b }: { c: Career; b: Between }) {
  const [club, setClub] = useState<string | null>(null);
  const up = b.outcome === 'promoted';
  useMe(c, up ? 1 : null);
  const s = c.seasons.at(-1)!;
  const GOOD = { improved: true, slipped: false, leaves: false, offer: false } as const;
  return (
    <Page open={up} top={top(c, s.clubName)} base={<button type="button" class="play" onClick={() => note({ read: true })}>{b.offers.length ? 'Your phone rings' : 'Go on'}</button>}>
      {up && <div class="hole stage" />}
      <div class={up ? 'over-court' : 'plain'}>
      <SignNews c={c} />
      <p class={up ? 'verdict won' : 'verdict'}><strong>{VERDICT[b.outcome]}</strong><span>{nth(b.place)} in {divisionName(s.division)}{b.outcome === 'stayed' ? '' : `, next: ${divisionName(clubOf(c).division)}`}</span></p>
      <div class="figures3">
        <div><strong>{s.won}–{s.lost}</strong><span>Your league matches</span></div>
        <div><strong>{rated(s.rating)}</strong><span>Your rating</span></div>
      </div>
      {s.cup && <p class="line">{s.cup.name}, with {shownName(s.cup.partner)}: {{ quarter: 'out in the quarter-final', semi: 'out in the semi-final', final: 'lost the final', won: 'you won it' }[s.cup.reached]}.</p>}
      {b.news.length > 0 && <><h2>In the team</h2><Changes list={b.news.map((n) => ({ good: GOOD[n.kind], line: n.line }))} /></>}
      <h2>The final table</h2>
      <Table c={c} open={setClub} />
      </div>
      {club && <ClubSlip c={c} club={clubOf(c, club)} close={() => setClub(null)} />}
    </Page>
  );
}

function Offers({ c, b }: { c: Career; b: Between }) {
  const [picked, setPicked] = useState<string | null>(null);
  const [look, setLook] = useState<Career['clubs'][string] | null>(null);
  const chosen = b.offers.find((o) => o.club.squad.id === picked);
  const { squad, division } = clubOf(c);
  return (
    <Page top={top(c, 'They want you')} base={<>
      {chosen && <button type="button" class="play" onClick={() => move(chosen.club.squad.id)}>Move to {chosen.club.squad.name}</button>}
      <button type="button" class={chosen ? 'quiet' : 'play'} onClick={() => note({ staying: true })}>Stay with {squad.name}</button>
    </>}>
      <SignNews c={c} />
      <p class="line">You play in {divisionName(division)}. Staying makes your team-mates happier and your training better.</p>
      <ul class="cards">
        {b.offers.map((o) => {
          const { club } = o;
          const { id, name, members } = club.squad;
          return (
            <li key={id}>
              <button type="button" class="offer-card" aria-pressed={picked === id} onClick={() => setPicked(picked === id ? null : id)}>
                <span class="who"><strong>{name}</strong><b>{divisionName(club.division)}</b></span>
                <small>{SPIRIT_SPECS[club.spirit].label}, {nth(o.rank)} of {members.length + 1} by rating. Their trainer is good at {COACH_WORDS[club.coach]}.</small>
                <span class="plus">{o.pitch}</span><span class="minus">{o.catch}</span>
              </button>
              <button type="button" class="wide" onClick={() => setLook(club)}>See who plays there</button>
            </li>
          );
        })}
      </ul>
      {look && <ClubSlip c={c} club={look} joining close={() => setLook(null)} />}
    </Page>
  );
}

function Asking({ c, id }: { c: Career; id: string }) {
  const squad = mySquad(c);
  const m = squad.members.find((x) => x.player.id === id)!;
  const name = firstName(m.player.name);
  const k = chemistryOf(squad, ME, id);
  return (
    <Page top={top(c, `${name} has an offer`)}>
      <SignNews c={c} />
      <div class="told">
        <p class="who big"><SideMark side={m.player.side} /><strong>{shownName(m.player)}</strong><b>{rated(m.player.rating)}</b></p>
        <Marks m={m} />
        <p class="line">Another club has called, and {name} wants to hear what you think.</p>
        <p class="line"><b>{PERSONALITY_SPECS[m.personality].label}.</b> {PERSONALITY_SPECS[m.personality].about}</p>
        <div class="fact"><span>You and {name}</span><Meter value={k} /><b>{chemistryWords(k)}</b></div>
        <div class="choices">
          <button type="button" onClick={() => talkTo(id, true)}><strong>Ask {name} to stay</strong><small>It may work. Whoever stays for you expects something back.</small></button>
          <button type="button" onClick={() => talkTo(id, false)}><strong>Wish {name} luck</strong><small>A free place for somebody new.</small></button>
        </div>
      </div>
    </Page>
  );
}

function Candidates({ c, b }: { c: Career; b: Between }) {
  const [picked, setPicked] = useState<string[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [team, setTeam] = useState(false);
  const squad = mySquad(c);
  const { min, max } = picksFor(squad);
  const toggle = (id: string): void => setPicked(picked.includes(id) ? picked.filter((x) => x !== id) : picked.length < max ? [...picked, id] : max === 1 ? [id] : picked);
  const names = picked.map((id) => firstName(b.candidates!.find((x) => x.member.player.id === id)!.member.player.name));
  const room = max === 0 ? 'The team is full. Somebody has to go first.' : `You are with ${squad.members.length}. ${min > 0 ? `You need at least ${min} more.` : `There is room for ${max}.`}`;
  return (
    <Page top={top(c, 'Who wants to join')} base={<button type="button" class="play" disabled={picked.length < min} onClick={() => choose(picked)}>{names.length ? `Welcome ${names.join(' and ')}` : min > 0 ? `Choose ${min === 1 ? 'one' : 'two'}` : 'Nobody this time'}</button>}>
      <SignNews c={c} />
      <p class="line">{room} More people means more help when somebody is away, and more people on the bench.</p>
      <ul class="cards">
        {b.candidates!.map(({ member: m, pitch, catch: less, knows }) => {
          const { player: p } = m;
          const friends = Object.keys(knows).flatMap((id) => squad.members.find((x) => x.player.id === id)?.player.name.split(' ')[0] ?? []);
          return (
            <li key={p.id}>
              <button type="button" class="offer-card" disabled={max === 0} aria-pressed={picked.includes(p.id)} onClick={() => toggle(p.id)}>
                <span class="who"><SideMark side={p.side} /><strong>{shownName(p)}</strong><b>{rated(p.rating)}</b></span>
                <small>{knownFor(p)}, {PERSONALITY_SPECS[m.personality].label.toLowerCase()}{friends.length ? `. Knows ${friends.join(' and ')}` : ''}.</small>
                <span class="plus">{pitch}</span><span class="minus">{less}</span>
                {(m.traits ?? []).map((t) => <span class="minus" key={t}><b>{TRAIT_SPECS[t].label}.</b> {TRAIT_SPECS[t].about}</span>)}
              </button>
            </li>
          );
        })}
      </ul>
      {team || max === 0 ? <><h2>The team now</h2><Squad c={c} open={setOpen} /></> : <button type="button" class="wide" onClick={() => setTeam(true)}>Look at the team</button>}
      {open && <MemberSlip c={c} id={open} close={() => setOpen(null)} />}
    </Page>
  );
}

const Squad = ({ c, open }: { c: Career; open: (id: string) => void }) => (
  <ul class="people">
    {strongest(mySquad(c), 9).map((m) => {
      const me = m.player.id === ME;
      const inside = <><SideMark side={m.player.side} /><span class="about"><strong>{shownName(m.player)}</strong><small>{me ? 'You' : knownFor(m.player)}</small><Marks m={m} /></span><b class="rating">{rated(m.player.rating)}</b></>;
      return <li key={m.player.id}>{me ? <div class="mine">{inside}</div> : <button type="button" onClick={() => open(m.player.id)}>{inside}</button>}</li>;
    })}
  </ul>
);

function Ready({ c }: { c: Career }) {
  const [open, setOpen] = useState<string | null>(null);
  const { squad, division } = clubOf(c);
  return (
    <Page top={top(c, squad.name)} base={<button type="button" class="play" onClick={nextCompetition}>Start in {divisionName(division)}</button>}>
      <SignNews c={c} />
      <p class="line">This is the team for the next competition.</p>
      <Squad c={c} open={setOpen} />
      {open && <MemberSlip c={c} id={open} close={() => setOpen(null)} />}
    </Page>
  );
}
