/** Which part of our own half a pair covers. Uses the legs and places of the engine. */
import { STRETCH } from '../sim/contact.ts';
import { contextOf } from '../sim/context.ts';
import { HALF_LENGTH, HALF_WIDTH } from '../sim/court.ts';
import { BACK, NET, lineDepth, spotX } from '../sim/formation.ts';
import { timeToReach, type Body } from '../sim/movement.ts';
import { mindOf } from '../sim/players.ts';
import type { SimPair } from '../sim/types.ts';

export interface CoverageCell {
  /** Across, from -5 (our left) to 5, and distance from the net. */
  x: number;
  depth: number;
  /** Seconds until the first of the two gets there. */
  time: number;
  /** Who that is: 0 left, 1 right. */
  by: 0 | 1;
  /** Seconds until the other one gets there too. A small number means "yours or mine?". */
  gap: number;
  /** Nobody gets there in time. */
  open: boolean;
}

export interface Coverage {
  columns: number;
  rows: number;
  /** Row by row, from the net to the back glass. */
  cells: CoverageCell[];
  /** Share of the court where the left player is first. */
  leftShare: number;
  /** Share of the court that nobody reaches in time. */
  open: number;
  /** Share of the court where both arrive at almost the same moment. */
  shared: number;
}

const CELL = 0.5;
/** Average speed over the ground of a firm drive from the other back line, in m/s. */
const DRIVE = 15;
const FROM = 8;

/**
 * Seconds a pair usually has for a ball that comes down at this depth. Over the heads of a pair at
 * the net only a lob gets there, and a lob takes its time. Deep balls can be played off the glass.
 */
export function timeAllowed(line: 'net' | 'back', depth: number): number {
  if (line === 'net' && depth > 5) return 1.7;
  return (FROM + depth) / DRIVE + (depth > 5 ? 0.25 : 0);
}

const SHARED_BELOW = 0.12;

/** The court as this pair covers it, standing at the net or at the back glass. */
export function coverageOf(pair: SimPair, line: 'net' | 'back'): Coverage {
  const ctx = contextOf([pair, pair], mindOf);
  const at = line === 'net' ? NET : BACK;
  const bodies = [0, 1].map((i): Body => {
    const x = spotX(ctx, i, at, 0);
    const y = -lineDepth(ctx, i, at);
    return { x, y, vx: 0, vy: 0, delay: ctx.seats[i]!.legs.reaction, tx: x, ty: y };
  });
  const columns = (2 * HALF_WIDTH) / CELL;
  const rows = HALF_LENGTH / CELL;
  const cells: CoverageCell[] = [];
  let left = 0;
  let open = 0;
  let shared = 0;
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < columns; c++) {
      const x = -HALF_WIDTH + (c + 0.5) * CELL;
      const depth = (r + 0.5) * CELL;
      const [a, b] = [0, 1].map((i) => timeToReach(bodies[i]!, ctx.seats[i]!.legs, x, -depth, STRETCH)) as [number, number];
      const cell: CoverageCell = { x, depth, time: Math.min(a, b), by: a <= b ? 0 : 1, gap: Math.abs(a - b), open: Math.min(a, b) > timeAllowed(line, depth) };
      cells.push(cell);
      if (cell.by === 0) left++;
      if (cell.open) open++;
      if (cell.gap < SHARED_BELOW) shared++;
    }
  const n = cells.length;
  return { columns, rows, cells, leftShare: left / n, open: open / n, shared: shared / n };
}
