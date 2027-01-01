import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { Trait } from '../sim/traits.ts';
import type { Tactic } from '../sim/types.ts';
import { TACTIC_TEXT } from '../data/shots.ts';
import { knownFor } from '../data/traits.ts';
import { courtOf } from '../data/courts.ts';
import { settings } from '../app/settings.ts';
import { pairsFor } from '../app/people.ts';
import { seated } from '../players/roster.ts';
import { letGo, odds } from '../app/odds.ts';
import { FRIENDLY_LEVELS, USUAL } from '../match/friendly.ts';
import { ME, askOdds, friendlyLevel, goHome, mateOf, newMatch, onSheet, pick, rivalsOf, showRivals } from '../app/state.ts';
import { Back, Next } from './icons.tsx';
import { CourtSlip } from './Courts.tsx';
import { NextOutfit } from './Outfits.tsx';
import { PlayersSlip } from './Players.tsx';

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

/** The four who are going to play, and what they are known for. */
function Players() {
  const [open, setOpen] = useState(false);
  const p = pick.value;
  const people = onSheet();
  const change = (id: string, traits: Trait[]): void => {
    pick.value = id === people[ME]!.player.id ? { ...p, traits } : { ...p, changed: { ...p.changed, [id]: traits } };
  };
  const swap = (id: string, next: string): void => {
    // Whoever comes in is themselves, and whoever leaves is as they were.
    const { [id]: _, ...changed } = p.changed;
    if (id === people[1]!.player.id) pick.value = { ...p, mate: next, changed };
    else {
      // Everybody stands on the side where they play.
      const [a, b] = [people[2]!, people[3]!].map((x) => (x.player.id === id ? mateOf(next) : x.player));
      pick.value = { ...p, rivals: seated(a!, b!), changed };
    }
    showRivals();
  };
  const others = people.filter((x) => x.role !== 'me');
  return (
    <>
      <button type="button" class="row whole" onClick={() => setOpen(true)}>
        <div>
          <span class="label">You play as</span>
          <strong>{knownFor(people[ME]!.player)}</strong>
          <small>{others.map((x) => <span key={x.player.id}><b>{x.name}</b> {knownFor(x.player)}</span>)}</small>
        </div>
        <Next />
      </button>
      {open && (
        <PlayersSlip people={people} change={change} swap={swap} close={() => setOpen(false)}
          usual={Object.keys(p.changed).length ? () => { pick.value = { ...p, changed: {} }; } : undefined} />
      )}
    </>
  );
}

/** Before the match: against whom, at which level, as what kind of player, and with which plan. */
export function Sheet() {
  const p = pick.value;
  const r = rivalsOf(p.rivals);
  const level = FRIENDLY_LEVELS.find((l) => l.level === friendlyLevel()) ?? FRIENDLY_LEVELS.find((l) => l.level === USUAL)!;
  const chance = odds.value;
  const mate = mateOf(p.mate);
  // The regulars go along with the level. Whoever comes from a group has their own.
  const plays = mate.known ? 'You play at' : r.players.some((x) => x.known) ? `You and ${mate.name} play at` : 'Everybody plays at';
  const court = courtOf(settings.value.court);
  const [moving, setMoving] = useState(false);
  useEffect(askOdds, [p.rivals, p.mate, p.traits, p.changed, level]);
  useEffect(() => letGo, []);
  const rival = (by: number): void => {
    const pairs = pairsFor(level.level);
    const at = pairs.indexOf(r.id);
    // From somebody of another level the arrows lead back to who is near this one.
    pick.value = { ...p, rivals: at < 0 ? pairs.at(by > 0 ? 0 : -1)! : step(pairs, r.id, by) };
    showRivals();
  };
  const grade = (by: number): void => {
    const next = step(FRIENDLY_LEVELS, level, by).level;
    const [from, to] = [pairsFor(level.level), pairsFor(next)];
    // Who came by with the arrows makes place for somebody of the new level. Whoever was picked by name stays, and so do the regulars, who play at any level.
    const moves = r.players.some((x) => x.known) && from.includes(r.id) && !to.includes(r.id);
    pick.value = { ...p, level: next, ...(moves ? { rivals: to[Math.min(from.indexOf(r.id), to.length - 1)]! } : {}) };
    if (moves) showRivals();
  };
  return (
    <div class="sheet">
      <div class="top"><button type="button" class="tool" aria-label="Front page" onClick={goHome}><Back /></button>
        <NextOutfit class="where" />
        <button type="button" class="where" aria-haspopup="dialog" onClick={() => setMoving(true)}><span><small>Court</small>{court.name}</span><Next /></button>
      </div>
      <div class="rows">
        <Row label="Against" value={r.title} back={() => rival(-1)} next={() => rival(1)}>
          {r.line}<em>{chance && `${chance.label}, ${chance.low} to ${chance.high}% to win`}</em>
        </Row>
        <Row label={plays} value={`Level ${level.level}`} back={() => grade(-1)} next={() => grade(1)}>{level.line}</Row>
        <Players />
        <Row label="The plan" value={TACTIC_TEXT[p.tactic].name} back={() => { pick.value = { ...p, tactic: step(MY_TACTICS, p.tactic, -1) }; }} next={() => { pick.value = { ...p, tactic: step(MY_TACTICS, p.tactic, 1) }; }}>
          {TACTIC_TEXT[p.tactic].line}
        </Row>
        <button type="button" class="play" onClick={newMatch}>Walk on court</button>
      </div>
      {moving && <CourtSlip close={() => setMoving(false)} />}
    </div>
  );
}
