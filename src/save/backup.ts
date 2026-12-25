/** Everything on the phone in one file, and back again. */
import { getEntry, putEntry } from '../app/store.ts';
import type { MatchFile } from '../app/state.ts';
import type { Book } from '../puzzles/types.ts';
import { scoreText } from '../sim/score.ts';
import { SLOTS, careersIn, slotKey } from './careers.ts';
import { pack, renew, type Saves } from './file.ts';

const KEYS = ['match', 'puzzles', ...SLOTS.map(slotKey)];

/** All saves on this phone, or null when there are none. */
export async function backup(): Promise<string | null> {
  const saves: Saves = {};
  for (const key of KEYS) {
    const e = await getEntry(key);
    if (e) saves[key] = e;
  }
  // A match that is broken would make the file useless for the careers in it.
  const { match, ...careers } = saves;
  if (match && Object.keys(careers).length && renew('match', match) === 'damaged') return pack(careers);
  return Object.keys(saves).length ? pack(saves) : null;
}

/** Puts the saves of a file on the phone. What the file does not hold stays as it is. */
export async function restore(saves: Saves): Promise<void> {
  for (const [key, e] of Object.entries(saves)) await putEntry(key, e);
}

/** What is in a file, in words, one line for each save. */
export function contents(saves: Saves): string[] {
  const out: string[] = [];
  if (saves.match) {
    const f = saves.match.data as MatchFile;
    const { score } = f.save.state;
    const games = score.winner === null ? `${score.games[0]}-${score.games[1]}` : '';
    out.push(`${f.title}, ${[scoreText(score), games].filter(Boolean).join(' ')}`);
  }
  if (saves.puzzles) out.push(`Puzzle rating ${(saves.puzzles.data as Book).rating}`);
  for (const { card } of careersIn(saves)) out.push(`${card.name} at ${card.club}, year ${card.year}, rating ${card.rating.toFixed(2)}`);
  return out;
}

/** Hands a text to the browser as a download. On a phone it ends up under Downloads. */
export function download(text: string, name: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
