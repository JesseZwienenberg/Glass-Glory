/** Finds a place for every name on court, so that none of them covers a player, the target or another name. */
import { clamp } from './space.ts';

/** A rectangle on screen, in pixels. */
export interface Rect { x0: number; y0: number; x1: number; y1: number }

export interface Label {
  w: number;
  h: number;
  /** What the label belongs to: it goes above, beside or below this. */
  of: Rect;
  /** Where it was in the last picture, to keep it from jumping. */
  was: Side | null;
}

export type Side = 'above' | 'left' | 'right' | 'below';
export interface Placed { side: Side; x: number; y: number }

const GAP = 4;
/** Being further from the natural place costs as much as covering this many square pixels. */
const TASTE: Record<Side, number> = { above: 0, left: 60, right: 60, below: 260 };
const HABIT = 160;

const overlap = (a: Rect, b: Rect): number =>
  Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));

/** Places the labels in order; `keep` is what must stay visible, `room` the part of the screen that is free. */
export function arrange(labels: readonly Label[], keep: readonly Rect[], room: Rect): Placed[] {
  const taken = [...keep];
  return labels.map(({ w, h, of, was }) => {
    const mx = (of.x0 + of.x1) / 2;
    const my = (of.y0 + of.y1) / 2;
    const spots: [Side, number, number][] = [
      ['above', mx - w / 2, of.y0 - GAP - h],
      ['left', of.x0 - GAP - w, my - h / 2],
      ['right', of.x1 + GAP, my - h / 2],
      ['below', mx - w / 2, of.y1 + GAP],
    ];
    let best: Placed = { side: 'above', x: 0, y: 0 };
    let least = Infinity;
    let box: Rect = { x0: 0, y0: 0, x1: 0, y1: 0 };
    for (const [side, wishX, wishY] of spots) {
      const x = clamp(wishX, room.x0, Math.max(room.x0, room.x1 - w));
      const y = clamp(wishY, room.y0, Math.max(room.y0, room.y1 - h));
      const at = { x0: x, y0: y, x1: x + w, y1: y + h };
      let cost = TASTE[side] - (side === was ? HABIT : 0) + (Math.abs(x - wishX) + Math.abs(y - wishY)) * 3;
      for (const r of taken) cost += overlap(at, r);
      if (cost >= least) continue;
      least = cost;
      best = { side, x, y };
      box = at;
    }
    taken.push(box);
    return best;
  });
}
