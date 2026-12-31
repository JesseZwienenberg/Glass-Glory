/** Who is on court: what everybody is known for, and how good they are at everything. From the match sheet all of it can be changed. */
import { useState } from 'preact/hooks';
import { STAT_GROUPS, extremes, statName, statsOf, type StatId } from '../data/stats.ts';
import { STYLE_TEXT } from '../data/shots.ts';
import { MY_TRAITS, TRAIT_GROUPS, TRAIT_TEXT, byTelling, tapped, knownFor, traitNames, traitsChosen } from '../data/traits.ts';
import { MOST_TRAITS, goTogether, type Trait } from '../sim/traits.ts';
import type { SimPlayer } from '../sim/types.ts';
import { LAYER } from '../app/back.ts';
import type { OnCourt } from '../app/state.ts';
import { knownBy, shownName } from '../app/people.ts';
import { useBack } from './back.ts';
import { Picker } from './Picker.tsx';
import { Next } from './icons.tsx';
import { Meter, SideMark, Slip } from './career/parts.tsx';

/** Everything somebody is known for, and what that means. */
export function TraitLines({ player }: { player: SimPlayer }) {
  const { traits, style } = player;
  if (traits?.length) return <ul class="trait-lines">{byTelling(player).map((t) => <li key={t}><b>{TRAIT_TEXT[t].name}.</b> {TRAIT_TEXT[t].line}</li>)}</ul>;
  const { name, line } = STYLE_TEXT[traits ? 'allRounder' : style];
  return <ul class="trait-lines"><li><b>{name}.</b> {line}</li></ul>;
}

/** All stats from 0 to 100. `before` shows where they came from. */
export function Stats({ player, before }: { player: SimPlayer; before?: SimPlayer | undefined }) {
  const now = statsOf(player);
  const old = before && statsOf(before);
  return (
    <div class="stats">
      {STAT_GROUPS.map(({ title, stats }) => (
        <section key={title}>
          <h3>{title}</h3>
          <ul class="skills">
            {stats.map(({ id, name }) => {
              const was = old ? old[id] : now[id];
              const d = now[id] - was;
              return (
                <li key={id}>
                  <span>{name}</span>
                  <Meter value={Math.min(was, now[id]) / 100} then={old ? Math.max(was, now[id]) / 100 : undefined} />
                  <b>{now[id]}</b>
                  {old && <small class={d > 0 ? 'good' : d < 0 ? 'bad' : ''}>{d ? `${d > 0 ? '+' : '−'}${Math.abs(d)}` : ''}</small>}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** Every trait there is, with what it does. A tap takes it or drops it. */
export function TraitChoice({ has, from, set }: { has: readonly Trait[]; from?: readonly Trait[]; set: (next: Trait[]) => void }) {
  return (
    <>
      {TRAIT_GROUPS.map(({ title, traits }) => {
        const list = from ? traits.filter((t) => from.includes(t)) : traits;
        return list.length > 0 && (
          <section key={title}>
            <h3>{title}</h3>
            <div class="trait-choice">
              {list.map((t) => {
                const clash = !has.includes(t) && has.filter((x) => !goTogether(x, t));
                return (
                  <button type="button" key={t} aria-pressed={has.includes(t)} onClick={() => set(tapped(has, t, MOST_TRAITS))}>
                    <strong>{TRAIT_TEXT[t].name}</strong>
                    <small>{TRAIT_TEXT[t].line}{clash && clash.length > 0 ? ` Not together with ${traitNames(clash)}.` : ''}</small>
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
    </>
  );
}

const ROLE = { me: 'You', us: 'Your partner', them: 'Opponent' } as const;

/** On a page there is room for more of a name than on court. */
const nameOf = (p: OnCourt): string => (p.role === 'me' ? p.name : shownName(p.player));

const few = (p: SimPlayer, ids: readonly StatId[]): string => {
  const all = statsOf(p);
  return ids.map((id) => `${statName(id)} ${all[id]}`).join(', ');
};

/** The four on court. `change` is there when it can still be chosen what they are known for, and `usual` when that has happened. */
export function PlayersSlip({ people, change, swap, usual, close }: {
  people: readonly OnCourt[];
  change?: ((id: string, traits: Trait[]) => void) | undefined;
  /** Puts somebody else in the place of `id`. */
  swap?: ((id: string, next: string) => void) | undefined;
  usual?: (() => void) | undefined;
  close: () => void;
}) {
  const [id, setId] = useState<string | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [swapping, setSwapping] = useState(false);
  const who = people.find((p) => p.player.id === id);
  const up = (): void => (choosing ? setChoosing(false) : swapping ? setSwapping(false) : setId(null));
  useBack(who ? up : undefined, LAYER.menu);
  if (!who)
    return (
      <Slip title="The players" close={close} part="all">
        {change && <p class="note">{new Set(people.map((p) => p.player.rating)).size === 1 ? 'Everybody is about equally good. ' : ''}What they are known for decides how they play. Tap somebody for all stats, or to change them.</p>}
        {people.map((p) => {
          const { best, worst } = extremes(p.player);
          return (
            <button type="button" key={p.player.id} class={`player-card ${p.role}`} onClick={() => setId(p.player.id)}>
              <span class="who"><SideMark side={p.player.side} /><strong>{nameOf(p)}</strong><small>{p.role === 'me' ? '' : ROLE[p.role]}</small><Next /></span>
              <b>{knownFor(p.player)}</b>
              <small>Best: {few(p.player, best)}</small>
              <small>Weakest: {few(p.player, worst.slice(0, 2))}</small>
            </button>
          );
        })}
        {usual && <button type="button" class="wide" onClick={usual}>Everybody as they usually are</button>}
      </Slip>
    );
  const { player } = who;
  const has = player.traits ?? [];
  if (choosing && change)
    return (
      <Slip title={who.role === 'me' ? 'What are you known for?' : `What is ${who.name} known for?`} close={close} part={`choose ${player.id}`}
        base={<button type="button" class="play" onClick={() => setChoosing(false)}>{traitsChosen(has)}</button>}>
        <p class="note">At most {MOST_TRAITS}. {who.role === 'me' ? 'You steer yourself, so here is only what changes your shots and your legs.' : 'The level stays the same: only the way of playing changes.'}</p>
        <TraitChoice has={has} {...(who.role === 'me' ? { from: MY_TRAITS } : {})} set={(next) => change(player.id, next)} />
      </Slip>
    );
  if (swapping && swap)
    return (
      <Slip title={who.role === 'us' ? 'Who is your partner?' : `Who plays instead of ${who.name}?`} close={close} part={`swap ${player.id}`}>
        <Picker not={new Set(people.map((p) => p.player.id))} choose={(next) => { swap(player.id, next); setSwapping(false); setId(next); }} />
      </Slip>
    );
  const known = knownBy(player.id);
  const about = [known?.rank ? `Number ${known.rank} of the world` : '', known?.club ?? ''].filter(Boolean).join(', ');
  return (
    <Slip title={nameOf(who)} close={close} part={player.id}
      base={<div class="ways"><button type="button" onClick={() => setId(null)}>All players</button>{change && <button type="button" onClick={() => setChoosing(true)}>{swap ? 'Traits' : 'Change traits'}</button>}{swap && who.role !== 'me' && <button type="button" onClick={() => setSwapping(true)}>Somebody else</button>}</div>}>
      <p class="who big"><SideMark side={player.side} /><strong>{ROLE[who.role]}{player.leftHanded ? ', left-handed' : ''}</strong><b>{player.rating.toFixed(1)}</b></p>
      {about && <p class="soft">{about}</p>}
      <TraitLines player={player} />
      <Stats player={player} />
    </Slip>
  );
}
