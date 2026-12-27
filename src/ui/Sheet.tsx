import type { ComponentChildren } from 'preact';
import { useEffect } from 'preact/hooks';
import type { Style, Tactic } from '../sim/types.ts';
import { STYLE_TEXT, TACTIC_TEXT } from '../data/shots.ts';
import { COURTS, courtOf } from '../data/courts.ts';
import { change, settings } from '../app/settings.ts';
import { RIVALS } from '../data/cast.ts';
import { letGo, odds } from '../app/odds.ts';
import { FRIENDLY_LEVELS } from '../match/friendly.ts';
import { askOdds, friendlyLevel, goHome, newMatch, pick, rivalsOf, showRivals } from '../app/state.ts';
import { Back, Next } from './icons.tsx';
import { NextOutfit } from './Outfits.tsx';

const MY_STYLES: Style[] = ['counterpuncher', 'wall', 'netHunter', 'lobber', 'bomber', 'magician', 'exTennis', 'allRounder'];
const MY_TACTICS: Tactic[] = ['balanced', 'netEarly', 'lobFirst', 'playMiddle', 'slowDown', 'protectPartner'];

const step = <T,>(list: readonly T[], now: T, by: number): T => list[(list.indexOf(now) + by + list.length) % list.length]!;

interface RowProps {
  label: string;
  value: string;
  children: ComponentChildren;
  back: () => void;
  next: () => void;
}

export function Row({ label, value, children, back, next }: RowProps) {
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

/** Before the match: against whom, at which level, as what kind of player, and with which plan. */
export function Sheet() {
  const p = pick.value;
  const r = rivalsOf(p.rivals);
  const level = FRIENDLY_LEVELS.find((l) => l.level === friendlyLevel()) ?? FRIENDLY_LEVELS[1]!;
  const chance = odds.value;
  const court = courtOf(settings.value.court);
  useEffect(askOdds, [p.rivals, p.style, level]);
  useEffect(() => letGo, []);
  const rival = (by: number): void => {
    const next = step(RIVALS, r, by);
    pick.value = { ...p, rivals: next.id };
    showRivals();
  };
  const grade = (by: number): void => {
    pick.value = { ...p, level: step(FRIENDLY_LEVELS, level, by).level };
  };
  return (
    <div class="sheet">
      <div class="top"><button type="button" class="tool" aria-label="Front page" onClick={goHome}><Back /></button>
        <NextOutfit class="where" />
        <button type="button" class="where" onClick={() => change({ court: step(COURTS, court, 1).id })}><span><small>Court</small>{court.name}</span><Next /></button>
      </div>
      <div class="rows">
        <Row label="Against" value={r.title} back={() => rival(-1)} next={() => rival(1)}>
          {r.line}<em>{chance && `${chance.label}, ${chance.low} to ${chance.high}% to win`}</em>
        </Row>
        <Row label="Everybody plays at" value={`Level ${level.level}`} back={() => grade(-1)} next={() => grade(1)}>{level.line}</Row>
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
