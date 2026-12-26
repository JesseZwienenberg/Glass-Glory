import { useState } from 'preact/hooks';
import type { Judgement } from '../match/review.ts';
import type { SessionSave } from '../match/session.ts';
import { teamOf } from '../sim/court.ts';

interface Props {
  /** Our chance before the first point and after every point. */
  curve: readonly number[];
  marks: readonly Mark[];
  open: (id: number) => void;
}

/** Something to tap, after point `i`. */
interface Mark { i: number; tone: string; id: number }

const W = 380;
const H = 132;
const PAD = { left: 0, right: 34, top: 8, bottom: 8 };

const WORST = ['Blunder', 'Mistake', 'Inaccuracy', 'Brilliant'];

/** My own match, with one mark per key point: the decision that mattered most. */
export function Graph({ save, judgements, open }: { save: SessionSave; judgements: readonly Judgement[]; open: (index: number) => void }) {
  const us = teamOf(save.me);
  const marks = save.keys.flatMap((k, key) => {
    const mine = judgements.map((j, index) => ({ j, index })).filter((q) => q.j.key === key && WORST.includes(q.j.label));
    const worst = mine.sort((a, b) => WORST.indexOf(a.j.label) - WORST.indexOf(b.j.label))[0];
    return worst ? [{ i: k.number + 1, tone: worst.j.label.toLowerCase(), id: worst.index }] : [];
  });
  return <Chances curve={save.curve.map((v) => (us === 0 ? v : 1 - v))} marks={marks} open={open} />;
}

/** Chance to win a match after every point. Slide a finger over it to read it. */
export function Chances({ curve, marks, open }: Props) {
  const [at, setAt] = useState<number | null>(null);
  const n = curve.length - 1;
  const x = (i: number): number => PAD.left + (i / Math.max(1, n)) * (W - PAD.left - PAD.right);
  const y = (v: number): number => PAD.top + (1 - v) * (H - PAD.top - PAD.bottom);
  const line = curve.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('');
  const area = `${line}L${x(n)} ${y(0.5)}L${x(0)} ${y(0.5)}Z`;
  const slide = (e: PointerEvent): void => {
    const r = (e.currentTarget as SVGElement).getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    setAt(Math.max(0, Math.min(n, Math.round(((px - PAD.left) / (W - PAD.left - PAD.right)) * n))));
  };
  const read = at ?? n;
  return (
    <figure class="graph">
      <figcaption>
        <span>Chance to win the match</span>
        <output>{at === null ? '' : `after point ${read}: ${Math.round(curve[read]! * 100)}%`}</output>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Chance to win, from ${Math.round(curve[0]! * 100)} percent at the start to ${Math.round(curve[n]! * 100)} percent at the end`}
        onPointerDown={slide} onPointerMove={(e) => e.buttons && slide(e)} onPointerLeave={() => setAt(null)} onPointerUp={() => setAt(null)}>
        <defs>
          <clipPath id="above"><rect x="0" y="0" width={W} height={y(0.5)} /></clipPath>
          <clipPath id="below"><rect x="0" y={y(0.5)} width={W} height={H} /></clipPath>
        </defs>
        <path class="area ours" d={area} clip-path="url(#above)" />
        <path class="area theirs" d={area} clip-path="url(#below)" />
        {[1, 0.5, 0].map((v) => (
          <g key={v}>
            <path class={v === 0.5 ? 'half' : 'grid'} d={`M0 ${y(v)}H${W - PAD.right}`} />
            <text x={W - PAD.right + 6} y={y(v) + 4}>{v * 100}%</text>
          </g>
        ))}
        <path class="line" d={line} />
        {marks.map((m) => (
          <circle key={m.id} class={`mark ${m.tone}`} cx={x(m.i)} cy={y(curve[m.i] ?? 0.5)} r="5" />
        ))}
        {at !== null && <path class="cursor" d={`M${x(at)} ${PAD.top}V${H - PAD.bottom}`} />}
        {at !== null && <circle class="now" cx={x(at)} cy={y(curve[at]!)} r="4" />}
        {marks.map((m) => (
          <circle key={`hit${m.id}`} class="hit" cx={x(m.i)} cy={y(curve[m.i] ?? 0.5)} r="16" onClick={() => open(m.id)} />
        ))}
      </svg>
    </figure>
  );
}
