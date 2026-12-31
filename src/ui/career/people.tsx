/** Everything about one person or one club, on a slip that any screen can put up. */
import { shownName } from '../../app/people.ts';
import { rename, sendAway } from '../../app/career.ts';
import { useState } from 'preact/hooks';
import { knownFor } from '../../data/traits.ts';
import { canLetGo } from '../../career/market.ts';
import { clubOf, mySquad, strongest } from '../../career/clubs.ts';
import { COACH_WORDS, SPIRIT_SPECS } from '../../career/content/league.ts';
import { firstName } from '../../career/people.ts';
import { ME, type Career, type Club } from '../../career/types.ts';
import { isRival, rivalCard, type RivalCard } from '../../story/rivals.ts';
import { PERSONALITY_SPECS } from '../../team/content/personalities.ts';
import { TRAIT_SPECS } from '../../team/content/traits.ts';
import { KNOWS_STYLE, notesOn } from '../../team/scouting.ts';
import { chemistryOf } from '../../team/squad.ts';
import type { Member } from '../../team/types.ts';
import { Stats, TraitLines } from '../Players.tsx';
import { Meter, SideMark, Slip } from './parts.tsx';
import { chemistryWords, formWords, knownWords, moodWords, noteWords, rated, short } from './words.ts';

/** Good and bad words behind a name, only when there is something to say. */
export const Marks = ({ m, away = false }: { m: Member; away?: boolean }) => {
  const list = [away ? { text: 'Away', good: false } : null, moodWords(m.mood), formWords(m.form)].filter((x) => x !== null);
  return list.length ? <span class="marks">{list.map((x) => <i key={x.text} class={x.good ? 'good' : 'bad'}>{x.text}</i>)}</span> : null;
};

/** What we know of somebody from another team. */
export function Scouted({ m, known, who }: { m: Member; known: number; who?: string | undefined }) {
  const notes = notesOn(m.player, known);
  return (
    <div class="scouted">
      <p class="who"><SideMark side={m.player.side} /><strong>{shownName(m.player)}</strong><b>{rated(m.player.rating)}</b></p>
      {known >= KNOWS_STYLE && <p>{knownFor(m.player)}{m.player.leftHanded ? ', left-handed' : ''}{who ? `. ${who}` : ''}</p>}
      {notes.length > 0 ? <ul class="notes">{notes.map((n) => <li key={n.attribute} class={n.strong ? 'strong' : 'weak'}>{noteWords(n)}</li>)}</ul> : <p class="soft">{knownWords(known)}</p>}
    </div>
  );
}

export function MemberSlip({ c, id, close }: { c: Career; id: string; close: () => void }) {
  const [sure, setSure] = useState(false);
  const squad = mySquad(c);
  const m = squad.members.find((x) => x.player.id === id);
  if (!m) return null;
  const { player: p } = m;
  const who = PERSONALITY_SPECS[m.personality];
  const name = (x: string | null | undefined): string | null => {
    const found = squad.members.find((y) => y.player.id === x);
    return found ? (x === ME ? 'you' : firstName(found.player.name)) : null;
  };
  const favourite = name(m.favourite);
  const sore = name(m.sore);
  const near = squad.members.filter((x) => x.player.id !== id).map((x) => ({ x, k: chemistryOf(squad, id, x.player.id) })).sort((a, b) => b.k - a.k);
  return (
    <Slip title={shownName(p)} close={close}>
      <p class="who big"><SideMark side={p.side} /><strong>{knownFor(p)}</strong><b>{rated(p.rating)}</b></p>
      <Marks m={m} />
      <TraitLines player={p} />
      <p class="line"><b>{who.label}.</b> {who.about}</p>
      {(m.traits ?? []).map((t) => <p class="line" key={t}><b class="bad">{TRAIT_SPECS[t].label}.</b> {TRAIT_SPECS[t].about}</p>)}
      <ul class="facts">
        <li>{m.oneSided > 0.6 ? `Only at home on the ${p.side} side` : m.oneSided > 0.25 ? `Prefers the ${p.side} side` : 'Plays on either side'}{p.leftHanded ? ', left-handed' : ''}</li>
        <li>{m.expects > 0.75 ? 'Wants to play every match day' : m.expects > 0.45 ? 'Wants to play most match days' : 'Does not mind the bench'}</li>
        {m.availability < 0.8 && <li class="bad">Is often away on match days</li>}
        {favourite && <li>Likes to play with {favourite}</li>}
        {sore && <li class="bad">Is sore about losing with {sore}</li>}
      </ul>
      <h3>With whom it clicks</h3>
      {near.slice(0, 5).map(({ x, k }) => <div class="fact" key={x.player.id}><span>{short(x)}</span><Meter value={k} /><b>{chemistryWords(k)}</b></div>)}
      <h3>What {firstName(p.name)} can do</h3>
      <Stats player={p} />
      {c.phase === 'break' && canLetGo(c) && !sure && <button type="button" class="wide" onClick={() => setSure(true)}>Let {firstName(p.name)} go</button>}
      {sure && (
        <>
          <p class="note">{firstName(p.name)} leaves for good, and the others will remember it for a while.</p>
          <button type="button" class="wide" onClick={() => setSure(false)}>Keep {firstName(p.name)}</button>
          <button type="button" class="wide danger" onClick={() => { close(); sendAway(id); }}>Say goodbye</button>
        </>
      )}
    </Slip>
  );
}

/** `joining`: a team that wants you, and has let you train with them once. */
export function ClubSlip({ c, club, joining = false, close }: { c: Career; club: Club; joining?: boolean; close: () => void }) {
  const { squad, spirit, court } = club;
  return (
    <Slip title={squad.name} close={close}>
      <p class="line"><b>{SPIRIT_SPECS[spirit].label}.</b> {SPIRIT_SPECS[spirit].pitch}</p>
      <p class="soft">{court.indoor ? 'Plays indoors' : court.exposed > 0.6 ? 'Plays outdoors, and it always blows there' : 'Plays outdoors'}, on {court.turfSpeed > 0.35 ? 'fast' : court.turfSpeed < -0.35 ? 'slow' : 'normal'} courts.</p>
      {joining && <p class="soft">You trained with them once, so you know a little about everybody.</p>}
      {strongest(squad, squad.members.length).map((m) => {
        const known = squad.id === c.club ? 1 : (c.knowledge[m.player.id] ?? 0);
        return <Scouted key={m.player.id} m={m} known={joining ? Math.max(0.55, known) : known} who={joining ? PERSONALITY_SPECS[m.personality].label : undefined} />;
      })}
    </Slip>
  );
}

export const coachLine = (c: Career): string => `The trainer here is good at ${COACH_WORDS[clubOf(c).coach]}.`;

const between = ({ tally }: RivalCard): string =>
  tally.won + tally.lost === 0 ? 'You have not met on court yet' : `${tally.won} won, ${tally.lost} lost${tally.together ? `, ${tally.together} together` : ''}`;

export function RivalSlip({ c, id, close }: { c: Career; id: string; close: () => void }) {
  const card = isRival(id) ? rivalCard(c, id) : null;
  const [name, setName] = useState(card?.name ?? '');
  if (!card) return null;
  const mirror = card.id === 'rival-mirror';
  return (
    <Slip title={card.name} close={close}>
      <p class="who big"><strong>{between(card)}</strong><b>{rated(card.rating)}</b></p>
      <p class="line">{card.about}</p>
      <ul class="facts">
        <li>{card.plays}</li>
        <li>{card.regard}</li>
        {card.works && <li>{card.works}</li>}
        {card.tally.last && <li>Last time: {card.tally.last.won ? 'you won' : 'you lost'}, {card.tally.last.sets.map((s) => s.join('-')).join(', ')}</li>}
      </ul>
      {mirror && (
        <form class="rename" onSubmit={(e) => { e.preventDefault(); if (name.trim()) { rename(card.id, name); close(); } }}>
          <label><span>Call them something else</span><input type="text" maxLength={16} value={name} autoComplete="off" onInput={(e) => setName(e.currentTarget.value)} /></label>
          <button type="submit" disabled={!name.trim() || name.trim() === card.name}>Save</button>
        </form>
      )}
    </Slip>
  );
}

export { between as recordWith };
