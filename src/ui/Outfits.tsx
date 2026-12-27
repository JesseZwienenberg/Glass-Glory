/** Choosing what I wear. */
import { change, settings } from '../app/settings.ts';
import { NAME, OUTFITS, outfitOf, type Outfit } from '../data/outfits.ts';

/** The front of a shirt, with the same print as on court. */
export function Shirt({ o }: { o: Outfit }) {
  return (
    <svg class="shirt" viewBox="-34 -14 168 132" aria-hidden="true">
      <path fill={o.shirt} d="M28 -10L-2 0L-30 44L-8 56L-2 46V114H102V46L108 56L130 44L102 0L72 -10Q50 8 28 -10Z" />
      <path class="fold" d="M-2 46L4 26M102 46L96 26" />
      <path class="collar" stroke={o.collar ?? o.trim} d="M28 -10Q50 8 72 -10" />
      {o.print?.front.map((m, i) => 'path' in m
        ? <path key={i} fill={m.fill} d={m.path} transform={m.at && `translate(${m.at[0]} ${m.at[1]}) scale(${m.at[2]})`} />
        : m.text !== NAME && <text key={i} fill={m.fill} x={m.x} y={m.y} font-size={m.size} text-anchor="middle" textLength={m.width} lengthAdjust="spacingAndGlyphs">{m.text}</text>)}
    </svg>
  );
}

export function Outfits() {
  const now = outfitOf(settings.value.outfit);
  return (
    <>
      <div class="outfits" role="group" aria-label="Your outfit">
        {OUTFITS.map((o) => (
          <button type="button" key={o.id} aria-pressed={o.id === now.id} onClick={() => change({ outfit: o.id })}><Shirt o={o} />{o.name}</button>
        ))}
      </div>
      <p class="note">{now.line}.</p>
    </>
  );
}

/** One button that goes to the next outfit. */
export function NextOutfit({ class: name = '' }: { class?: string }) {
  const now = outfitOf(settings.value.outfit);
  const next = OUTFITS[(OUTFITS.indexOf(now) + 1) % OUTFITS.length]!;
  return <button type="button" class={name} onClick={() => change({ outfit: next.id })}><Shirt o={now} /><span><small>Outfit</small><strong>{now.name}</strong></span></button>;
}
