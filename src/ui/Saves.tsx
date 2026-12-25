import { useEffect, useRef, useState } from 'preact/hooks';
import { loadBook } from '../app/book.ts';
import { file, loadMatch } from '../app/state.ts';
import { backup, contents, download, restore } from '../save/backup.ts';
import { unpack, type Problem, type Saves as Found } from '../save/file.ts';

const NO: Record<Problem, string> = {
  notOurs: 'This is not a file from Glass & Glory. Nothing has changed.',
  newer: 'This file comes from a newer version of the game. Close the game, open it again with a connection, and try once more.',
  damaged: 'This file is damaged, so nothing was loaded. What is on this phone is still there.',
};

const today = (): string => {
  const d = new Date();
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
};

/** On a short phone the answer would be below the edge. */
const show = (e: Element | null): void => e?.scrollIntoView({ block: 'nearest' });

/** Saving everything to a file and loading it again. Only shown between matches. */
export function Saves() {
  const [mine, setMine] = useState<string | null>(null);
  const [found, setFound] = useState<Found | null>(null);
  const [said, setSaid] = useState('');
  const pick = useRef<HTMLInputElement>(null);
  const refresh = (): Promise<void> => backup().then(setMine);
  useEffect(() => void refresh(), []);

  const save = (): void => {
    download(mine!, `glass-and-glory-${today()}.json`);
    setSaid('Saved with your downloads.');
  };
  const read = async (from: HTMLInputElement): Promise<void> => {
    const f = from.files?.[0];
    if (!f) return;
    // Choosing the same file again has to count as a choice.
    const got = unpack(await f.text());
    from.value = '';
    setFound(got.ok ? got.saves : null);
    setSaid(got.ok ? '' : NO[got.problem]);
  };
  const load = async (): Promise<void> => {
    await restore(found!);
    file.value = null;
    await Promise.all([loadMatch(), loadBook()]);
    await refresh();
    setFound(null);
    setSaid('Loaded. You can go on where the file left off.');
  };

  return (
    <div class="saves">
      <span>Your game as a file</span>
      {found ? (
        <>
          {contents(found).map((line) => <strong key={line}>{line}</strong>)}
          <p class="note">{mine ? 'Loading this replaces what is on this phone.' : 'Load this onto this phone?'}</p>
          <div class="ways" ref={show}>
            <button type="button" onClick={() => setFound(null)}>{mine ? 'Keep mine' : 'Leave it'}</button>
            <button type="button" class="yes" onClick={load}>Load it</button>
          </div>
        </>
      ) : (
        <div class="ways">
          {mine && <button type="button" onClick={save}>Save to a file</button>}
          <button type="button" onClick={() => pick.current!.click()}>Load from a file</button>
        </div>
      )}
      {/* No filter on the kind of file: some Android file pickers then grey out our own. */}
      <input ref={pick} type="file" hidden onChange={(e) => void read(e.currentTarget)} />
      <p class="note" role="status">{said}</p>
    </div>
  );
}
