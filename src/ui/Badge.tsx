import type { Label } from '../match/review.ts';

/** Chess notation, so a label also reads without its colour. */
const GLYPH: Record<Label, string> = { Brilliant: '!!', Best: '!', Good: '=', Inaccuracy: '?!', Mistake: '?', Blunder: '??' };

export const Badge = ({ label }: { label: Label }) => <b class={`badge ${label.toLowerCase()}`} aria-hidden="true">{GLYPH[label]}</b>;
