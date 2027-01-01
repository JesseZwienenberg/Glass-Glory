/**
 * Small pictures of faces, for a row of people to choose from. Those of everybody who is in this repository were made beforehand, by `tools/portraits.cjs`. Somebody from my own
 * list has one made on the phone, a moment after the first time that they are in such a row: it is made by what draws the match, one at a time and only while nothing moves.
 */
import { signal, type ReadonlySignal, type Signal } from '@preact/signals';
import sheetUrl from '../ui/portraits/portraits.webp?url';
import ids from '../ui/portraits/portraits.json';
import { fetchHeads } from '../view/bodies.ts';
import { faceOf } from '../view/faces.ts';
import { isWoman } from '../view/figure.ts';
import { faceThere } from '../view/skin.ts';
import { candidate, screen, theDirector } from './state.ts';

/** Pixels of one picture: twice what it is on the screen. */
export const PORTRAIT = { wide: 112, tall: 128, row: 12, ground: '#4a5468' } as const;
/** Milliseconds between two of them. */
const PAUSE = 140;
/** So many made on the phone are kept. */
const KEEP = 400;

const PLACES: ReadonlyMap<string, number> = new Map((ids as string[]).map((id, i) => [id, i]));
const ROWS = Math.ceil(ids.length / PORTRAIT.row);

/** One of them as the background of something that is as wide and as tall as `PORTRAIT`, or in proportion. */
const onSheetOf = (i: number): string => {
  const [x, y] = [i % PORTRAIT.row, Math.floor(i / PORTRAIT.row)];
  return `url("${sheetUrl}") ${(100 * x) / (PORTRAIT.row - 1)}% ${ROWS > 1 ? (100 * y) / (ROWS - 1) : 0}% / ${100 * PORTRAIT.row}% ${100 * ROWS}%`;
};

const made = new Map<string, Signal<string>>();
let queue: string[] = [];
let busy = false;
/** Somebody is swiping: pictures can wait. */
let until = 0;
export const waitWithFaces = (ms: number): void => { until = Math.max(until, performance.now() + ms); };

/** Draws somebody's face now. */
export async function drawFace(id: string, quality = 0.85): Promise<string> {
  const { look, player } = candidate(id, false);
  if (look.face) await fetchHeads([look.face]);
  await faceThere(faceOf(look, isWoman(look)));
  return theDirector().portrait(look, player.leftHanded, PORTRAIT.ground, PORTRAIT.wide, PORTRAIT.tall).toDataURL('image/webp', quality);
}

async function work(): Promise<void> {
  if (busy) return;
  busy = true;
  while (queue.length) {
    await new Promise((r) => setTimeout(r, Math.max(PAUSE, until - performance.now())));
    if (screen.peek() !== 'sheet') {
      queue = [];
      break;
    }
    if (performance.now() < until) continue;
    const id = queue.shift();
    const to = id === undefined ? undefined : made.get(id);
    if (!to || to.peek()) continue;
    const url = await drawFace(id!).catch(() => '');
    if (url) to.value = `url("${url}") center / cover`;
  }
  busy = false;
}

/** The background with somebody's face on it. Empty until there is one. */
export function faceFor(id: string): ReadonlySignal<string> {
  let has = made.get(id);
  if (!has) {
    const i = PLACES.get(id);
    made.set(id, (has = signal(i === undefined ? '' : onSheetOf(i))));
    // Whoever was asked for first has gone by longest ago.
    if (made.size > KEEP) for (const old of made.keys()) {
      if (made.size <= KEEP) break;
      if (!PLACES.has(old)) made.delete(old);
    }
  }
  return has;
}

/** These are in the picture now, the most wanted first. */
export function wantFaces(list: readonly string[]): void {
  queue = list.filter((id) => !faceFor(id).peek());
  void work();
}
