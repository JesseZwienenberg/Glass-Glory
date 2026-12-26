/** Pieces that every career screen uses. */
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { bodyIn } from '../../app/career.ts';
import { firstTime } from '../../app/settings.ts';
import { settingsOpen, theDirector } from '../../app/state.ts';
import type { Attributes } from '../../sim/types.ts';
import { meIn } from '../../career/clubs.ts';
import { SHELVES, VOUCHERS } from '../../career/rackets.ts';
import type { Career } from '../../career/types.ts';
import { YOU, dress } from '../../data/cast.ts';
import { conditionsOf, type OwnResult } from '../../career/day.ts';
import { tournamentOf } from '../../career/tournament.ts';
import type { Change } from '../../story/types.ts';
import { unsaved } from '../../app/store.ts';
import { Back, Close, Menu } from '../icons.tsx';
import { HELP, PART_HINTS, type Topic } from '../../content/help.ts';
import { LAYER } from '../../app/back.ts';
import { useBack } from '../back.ts';
import { HelpButton } from '../Help.tsx';
import { SKILL_LABELS } from '../../content/skills.ts';
import { SKILL_ORDER, changeWords, rated } from './words.ts';

/** The strip at the top: where you are, a way back, and the settings. */
export function Top({ title, sub, back, label = 'Back', help }: { title: string; sub?: string | undefined; back?: (() => void) | undefined; label?: string; help?: Topic }) {
  // The way to the front page belongs to the whole screen, see `UP` in `src/main.tsx`.
  useBack(label === 'Front page' ? undefined : back, LAYER.page);
  return (
    <header class="strip">
      {back && <button type="button" class="tool" aria-label={label} onClick={back}><Back /></button>}
      <div><h1>{title}</h1>{sub && <p>{sub}</p>}</div>
      {help && <HelpButton topic={help} />}
      <button type="button" class="tool" aria-label="Settings" onClick={() => { settingsOpen.value = true; }}><Menu /></button>
    </header>
  );
}

/** A whole screen: the strip, what scrolls, and what a thumb needs at the bottom. */
export function Page({ top, children, base, open = false }: { top?: ComponentChildren; children: ComponentChildren; base?: ComponentChildren; open?: boolean }) {
  // A screen that covers the court lets it rest.
  useEffect(() => {
    theDirector().covered = !open;
  }, [open]);
  return (
    <div class={open ? 'career open' : 'career'}>
      {top}
      {unsaved.value && <p class="notice bad" role="status">This phone refuses to save. If you close the game now, what you do here is gone.</p>}
      <div class="body">{children}</div>
      {base && <div class="base">{base}</div>}
    </div>
  );
}

/** Puts me on court behind an open page. `mood` runs from 0, waiting, to 1, a party. Null is for a page without me. */
export function useMe(c: Career, mood: number | null, lift = 0.27): void {
  useEffect(() => {
    if (mood === null) return;
    const d = theDirector();
    const { name, leftHanded } = meIn(c).player;
    const mine = dress(name, { ...YOU, ...bodyIn(c) }, true);
    d.cast([mine, mine, mine, mine], [leftHanded, false, false, false]);
    // In the week you already stand in the weather of the coming match.
    d.evening((c.phase === 'week' && (conditionsOf(c) ?? tournamentOf(c)?.conditions)) || undefined);
    d.parade(0, { solo: true, mood, lift });
  }, []);
}

/** Something on top of the screen, closed by tapping next to it. `part` is for one that shows several things in turn: each of them starts at its top. */
export function Slip({ title, close, children, base, part }: { title: string; close: () => void; children: ComponentChildren; base?: ComponentChildren; part?: string }) {
  useBack(close, LAYER.slip);
  return (
    <div class="overlay" onClick={(e) => e.target === e.currentTarget && close()}>
      <div class="slip" role="dialog" aria-modal="true" aria-label={title}>
        <header><h2>{title}</h2><button type="button" class="tool" aria-label="Close" onClick={close}><Close /></button></header>
        <div class="inside" key={part}>{children}</div>
        {base && <div class="base">{base}</div>}
      </div>
    </div>
  );
}

/** Said once, the first time somebody gets here. */
export function Hint({ id }: { id: Topic | keyof typeof PART_HINTS }) {
  const [show] = useState(() => firstTime(`career-${id}`));
  return show ? <p class="hint">{id in HELP ? HELP[id as Topic].hint : PART_HINTS[id as keyof typeof PART_HINTS]}</p> : null;
}

/** A bar from 0 to 1, with a second value behind it. */
export const Meter = ({ value, then, tone = '' }: { value: number; then?: number | undefined; tone?: string }) => (
  <span class={`meter ${tone}`} aria-hidden="true">
    {then !== undefined && <i class="then" style={{ width: `${100 * Math.max(value, then)}%` }} />}
    <i class="now" style={{ width: `${100 * (then === undefined ? value : Math.min(value, then))}%` }} />
  </span>
);

/** Preferred side, as a letter on the half of the court it means. */
export const SideMark = ({ side }: { side: 'left' | 'right' }) => <b class={`side ${side}`} role="img" aria-label={`Plays on the ${side}`}>{side === 'left' ? 'L' : 'R'}</b>;

export const Changes = ({ list }: { list: readonly Change[] }) => (
  <ul class="changes">
    {list.map((x) => <li key={x.line} class={x.good ? 'good' : 'bad'}><b aria-hidden="true">{x.good ? '+' : '−'}</b>{x.line}</li>)}
  </ul>
);

/** All twelve attributes. `before` shows where they came from. */
export const Skills = ({ now, before }: { now: Attributes; before?: Attributes | undefined }) => (
  <ul class="skills">
    {SKILL_ORDER.map((k) => {
      const d = before ? now[k] - before[k] : 0;
      return (
        <li key={k}>
          <span>{SKILL_LABELS[k]}</span>
          <Meter value={(before ? Math.min(before[k], now[k]) : now[k]) / 100} then={before ? Math.max(before[k], now[k]) / 100 : undefined} />
          <b>{Math.round(now[k])}</b>
          {before && <small class={d >= 0.5 ? 'good' : d <= -0.5 ? 'bad' : ''}>{Math.abs(d) >= 0.5 ? `${d > 0 ? '+' : '−'}${Math.abs(d).toFixed(0)}` : ''}</small>}
        </li>
      );
    })}
  </ul>
);

/** What a match did to my rating, and why. */
export function RatingCard({ mine }: { mine: OwnResult }) {
  const { story, levels } = mine;
  const { text, good } = changeWords(story.change);
  return (
    <section class="rating-card">
      <h2>Your rating</h2>
      <p class="big"><span>{rated(story.before)}</span><i aria-label="becomes">→</i><strong class={good === null ? '' : good ? 'good' : 'bad'}>{rated(story.after)}</strong><small class={good === null ? '' : good ? 'good' : 'bad'}>{text}</small></p>
      <p class="note">{story.lines.join(' ')}</p>
      {levels.map((l) => <p class="reached" key={l}>Level {l} reached</p>)}
      {levels.length > 0 && <p class="note">A new level is a new signature. You choose it next.</p>}
      {levels.some((l) => Object.values(SHELVES).some((s) => s.level === l)) && <p class="note">The club shop has better rackets for you now.</p>}
      <p class="note">{mine.record.won ? VOUCHERS.match + VOUCHERS.won : VOUCHERS.match} {mine.record.won ? 'vouchers' : 'voucher'} for the club shop.</p>
    </section>
  );
}

