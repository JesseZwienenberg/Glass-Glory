/** Somebody else on court: everybody of the groups that are on, and the regulars of the club, who play at any level. */
import { computed } from '@preact/signals';
import { useState } from 'preact/hooks';
import { shownName, takingPart } from '../app/people.ts';
import { friendlyLevel } from '../app/state.ts';
import { PARTNER, RIVALS } from '../data/cast.ts';
import { knownFor } from '../data/traits.ts';
import { simOf } from '../match/friendly.ts';
import { GROUPS, nameIn, type Group, type Known } from '../players/known.ts';
import { playerOf } from '../players/roster.ts';
import type { SimPlayer } from '../sim/types.ts';
import { SideMark } from './career/parts.tsx';

export const GROUP_NAMES: Readonly<Record<Group, string>> = { pros: 'Professionals', own: 'People you know', random: 'Random players' };

type Tab = Group | 'club';
const TAB_NAMES: Readonly<Record<Tab, string>> = { pros: 'Pros', own: 'You know', random: 'Random', club: 'Club' };

/** So many at a time: whoever is further down is found by name. */
const MOST = 40;
/** The same letters without their accents, so that a phone keyboard finds everybody. */
const plain = (s: string): string => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** What there is to find of somebody in a group. Made once for a list, because it can be long and every letter asks for it. */
const index = computed((): Readonly<Record<Group, readonly { k: Known; name: string; find: string }[]>> => {
  const out: Record<Group, { k: Known; name: string; find: string }[]> = { pros: [], own: [], random: [] };
  for (const k of takingPart.value.people) {
    // By name in what is on the screen: a last name that isn't shown isn't found either.
    const name = shownName({ id: k.id, name: nameIn(k) });
    out[k.group].push({ k, name, find: plain(name) });
  }
  return out;
});

/** The `n` that come first, in order. Sorting a list of 100,000 for 40 of them takes a phone too long. */
function firstOf<T>(list: readonly T[], n: number, worth: (x: T) => number): T[] {
  const best: { x: T; at: number }[] = [];
  for (const x of list) {
    const at = worth(x);
    if (best.length === n && at >= best[n - 1]!.at) continue;
    let i = best.length;
    while (i > 0 && best[i - 1]!.at > at) i--;
    best.splice(i, 0, { x, at });
    if (best.length > n) best.pop();
  }
  return best.map(({ x }) => x);
}

interface Choice { id: string; name: string; player: SimPlayer; rating: string; club?: string }

function choicesIn(tab: Tab, query: string, not: ReadonlySet<string>, level: number): { list: Choice[]; more: number } {
  const words = plain(query).split(/\s+/).filter(Boolean);
  const fits = (name: string): boolean => words.every((w) => plain(name).includes(w));
  if (tab === 'club') {
    const list = [PARTNER, ...RIVALS.flatMap((r) => r.players)].filter((p) => !not.has(p.id) && fits(p.name));
    return { list: list.map((p) => ({ id: p.id, name: p.name, player: simOf(p, level), rating: 'Any level' })), more: 0 };
  }
  const all = index.value[tab].filter(({ k, find }) => words.every((w) => find.includes(w)) && !not.has(k.id));
  const near = firstOf(all, MOST, ({ k }) => (tab === 'pros' ? (k.rank ?? 999) : Math.abs(k.rating - level)));
  return {
    list: near.map(({ k, name }) => ({ id: k.id, name, player: playerOf(k), rating: k.rank ? `${k.woman ? 'Women' : 'Men'} No. ${k.rank}` : k.rating.toFixed(1), ...(k.club ? { club: k.club } : {}) })),
    more: all.length - near.length,
  };
}

export function Picker({ not, choose }: { not: ReadonlySet<string>; choose: (id: string) => void }) {
  const tabs: Tab[] = [...GROUPS.filter((g) => index.value[g].length > 0), 'club'];
  const [tab, setTab] = useState<Tab>(tabs[0]!);
  const [query, setQuery] = useState('');
  const { list, more } = choicesIn(tab, query, not, friendlyLevel());
  return (
    <div class="picker">
      {tabs.length > 1 && (
        <div class="ways" role="group" aria-label="Group">
          {tabs.map((t) => <button type="button" key={t} aria-pressed={t === tab} onClick={() => setTab(t)}>{TAB_NAMES[t]}</button>)}
        </div>
      )}
      <input type="text" value={query} placeholder="Find a name" aria-label="Find a name" autoComplete="off" spellcheck={false} enterKeyHint="search" onInput={(e) => setQuery(e.currentTarget.value)} />
      {list.map(({ id, name, player, rating, club }) => (
        <button type="button" key={id} class="pick" onClick={() => choose(id)}>
          <SideMark side={player.side} /><span><strong>{name}</strong><small>{knownFor(player)}{club ? `, ${club}` : ''}</small></span><b>{rating}</b>
        </button>
      ))}
      {list.length === 0 && <p class="note">Nobody here has that name.</p>}
      {more > 0 && <p class="note">And {more.toLocaleString('en')} more. Type a name to find them.</p>}
    </div>
  );
}

