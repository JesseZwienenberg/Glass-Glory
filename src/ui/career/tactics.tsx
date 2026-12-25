/** Choosing a plan for a pair, and what we expect of it. Used by every kind of match. */
import { useState } from 'preact/hooks';
import type { SimPair, Tactic } from '../../sim/types.ts';
import { coverageOf, type CoverageCell } from '../../team/coverage.ts';
import { TACTIC_SPECS } from '../../team/content/tactics.ts';
import type { Estimate } from '../../team/estimate.ts';

const TACTICS: readonly Tactic[] = ['balanced', 'netEarly', 'lobFirst', 'playMiddle', 'slowDown', 'protectPartner', 'targetOne'];

export interface Plan {
  tactic: Tactic;
  target?: 0 | 1 | undefined;
}

/** `foes` are their first names, left and right. */
export function Tactics({ value, foes, set, locked = false }: { value: Plan; foes: readonly [string, string]; set: (p: Plan) => void; locked?: boolean }) {
  return (
    <div class="tactics">
      <div class="options" role="group" aria-label="Tactic">
        {TACTICS.map((t) => (
          <button type="button" key={t} disabled={locked} aria-pressed={value.tactic === t} onClick={() => set(t === 'targetOne' ? { tactic: t, target: value.target ?? 0 } : { tactic: t })}>{TACTIC_SPECS[t].label}</button>
        ))}
      </div>
      {value.tactic === 'targetOne' && (
        <div class="ways" role="group" aria-label="Whom to target">
          {foes.map((name, i) => <button type="button" key={name + i} disabled={locked} aria-pressed={(value.target ?? 0) === i} onClick={() => set({ tactic: 'targetOne', target: i as 0 | 1 })}>{name}</button>)}
        </div>
      )}
      <p class="note">{TACTIC_SPECS[value.tactic].about}</p>
    </div>
  );
}

export const planName = (p: Plan, foes: readonly [string, string]): string => (p.tactic === 'balanced' ? 'No special plan' : p.tactic === 'targetOne' ? `Target ${foes[p.target ?? 0]}` : TACTIC_SPECS[p.tactic].label);

/** Our chance to win: a bar from the lowest to the highest number we believe in. */
export function Chance({ e, full = false }: { e: Estimate | undefined; full?: boolean }) {
  return (
    <div class={full ? 'chance full' : 'chance'}>
      <span class="track" role="img" aria-label={e ? `Chance to win between ${e.low} and ${e.high} percent` : 'Thinking about our chances'}>
        {e && <i class={e.low >= 50 ? 'up' : e.high <= 50 ? 'down' : ''} style={{ left: `${e.low}%`, width: `${e.high - e.low}%` }} />}
      </span>
      <b>{e ? `${e.low}–${e.high}%` : '…'}</b>
      {full && e && <span class="label">{e.label}</span>}
    </div>
  );
}

const cellClass = (c: CoverageCell): string => (c.open ? 'open' : c.gap < 0.12 ? 'shared' : '');

/** Our half of the court seen from above, with what the two of them can get to. */
export function Coverage({ pair, names }: { pair: SimPair; names: readonly [string, string] }) {
  const [line, setLine] = useState<'net' | 'back'>('net');
  const map = coverageOf(pair, line);
  const y = line === 'net' ? 2.6 : 7.6;
  return (
    <section class="coverage">
      <div class="head2">
        <h3>Who gets where</h3>
        <div class="ways" role="group" aria-label="Where the pair stands">
          <button type="button" aria-pressed={line === 'net'} onClick={() => setLine('net')}>At the net</button>
          <button type="button" aria-pressed={line === 'back'} onClick={() => setLine('back')}>At the back</button>
        </div>
      </div>
      <svg viewBox="-5.1 -0.35 10.2 10.45" role="img" aria-label={`${Math.round(map.open * 100)} percent of the court is open, ${Math.round(map.shared * 100)} percent belongs to both`}>
        <rect class="floor" x="-5" y="0" width="10" height="10" />
        {map.cells.map((c) => (cellClass(c) ? <rect key={`${c.x},${c.depth}`} class={cellClass(c)} x={c.x - 0.25} y={c.depth - 0.25} width="0.51" height="0.51" /> : null))}
        <path class="lines" d="M-5 6.95H5M0 0V6.95M-5 0V10H5V0" />
        <path class="net" d="M-5 0H5" />
        {names.map((n, i) => (
          <g key={n + i} transform={`translate(${i ? 2.5 : -2.5} ${y})`}><circle r="0.42" /><text y="1.15">{n}</text></g>
        ))}
      </svg>
      <p class="legend"><span class="open">Open</span><span class="shared">Yours or mine?</span></p>
    </section>
  );
}
