import type { Bar } from '../app/play.ts';

/** The run of play: one tick per point, ours up and theirs down. */
export function Bars({ bars, last = 44 }: { bars: readonly Bar[]; last?: number }) {
  const shown = bars.slice(-last);
  const ours = shown.filter((b) => b.ours).length;
  return (
    <div class="bars" role="img" aria-label={`Of the last ${shown.length} points, ${ours} went your way`}>
      {shown.map((b, i) => (
        <i key={bars.length - shown.length + i} class={`${b.ours ? 'up' : 'down'}${b.key ? ' key' : ''}`} />
      ))}
    </div>
  );
}
