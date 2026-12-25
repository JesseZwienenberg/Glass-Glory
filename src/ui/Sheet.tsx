import type { ComponentChildren } from 'preact';
import type { Style, Tactic } from '../sim/types.ts';
import { STYLE_TEXT, TACTIC_TEXT } from '../data/shots.ts';
import { RIVALS } from '../data/cast.ts';
import { castFor, goHome, nameTags, newMatch, oddsOf, pick, rivalsOf, theDirector } from '../app/state.ts';
import { Back, Next } from './icons.tsx';

const MY_STYLES: Style[] = ['counterpuncher', 'wall', 'netHunter', 'lobber', 'bomber', 'magician', 'exTennis', 'allRounder'];
const MY_TACTICS: Tactic[] = ['balanced', 'netEarly', 'lobFirst', 'playMiddle', 'slowDown', 'protectPartner'];

const step = <T,>(list: readonly T[], now: T, by: number): T => list[(list.indexOf(now) + by + list.length) % list.length]!;

function odds(p: number): string {
  const r = Math.round((p * 100) / 5) * 5;
  const who = r >= 58 ? 'You are favourites' : r <= 42 ? 'They are favourites' : 'An even match';
  return `${who}, ${r}% on paper`;
}

interface RowProps {
  label: string;
  value: string;
  children: ComponentChildren;
  back: () => void;
  next: () => void;
}

function Row({ label, value, children, back, next }: RowProps) {
  return (
    <div class="row" role="group" aria-label={label}>
      <button type="button" class="tool" aria-label={`Previous: ${label}`} onClick={back}><Back /></button>
      <div aria-live="polite">
        <span class="label">{label}</span>
        <strong>{value}</strong>
        <small>{children}</small>
      </div>
      <button type="button" class="tool" aria-label={`Next: ${label}`} onClick={next}><Next /></button>
    </div>
  );
}

/** Before the match: against whom, as what kind of player, and with which plan. */
export function Sheet() {
  const p = pick.value;
  const r = rivalsOf(p.rivals);
  const rival = (by: number): void => {
    const next = step(RIVALS, r, by);
    pick.value = { ...p, rivals: next.id };
    castFor(next.id);
    theDirector().parade();
    nameTags();
  };
  return (
    <div class="sheet">
      <div class="top"><button type="button" class="tool" aria-label="Front page" onClick={goHome}><Back /></button></div>
      <div class="rows">
        <Row label="Against" value={r.title} back={() => rival(-1)} next={() => rival(1)}>
          {r.line}<em>{odds(oddsOf(r))}</em>
        </Row>
        <Row label="You play as" value={STYLE_TEXT[p.style].name} back={() => { pick.value = { ...p, style: step(MY_STYLES, p.style, -1) }; }} next={() => { pick.value = { ...p, style: step(MY_STYLES, p.style, 1) }; }}>
          {STYLE_TEXT[p.style].line}
        </Row>
        <Row label="The plan" value={TACTIC_TEXT[p.tactic].name} back={() => { pick.value = { ...p, tactic: step(MY_TACTICS, p.tactic, -1) }; }} next={() => { pick.value = { ...p, tactic: step(MY_TACTICS, p.tactic, 1) }; }}>
          {TACTIC_TEXT[p.tactic].line}
        </Row>
        <button type="button" class="play" onClick={newMatch}>Walk on court</button>
      </div>
    </div>
  );
}
