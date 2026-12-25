import { useEffect, useRef, useState } from 'preact/hooks';
import { goCareer, goCreate, leaveCareer, loadSlots, slots } from '../../app/career.ts';
import { download } from '../../save/backup.ts';
import { careerToFile, careersIn, keepCareer, removeCareer, type Card, type Slot, type SlotView } from '../../save/careers.ts';
import { unpack, type Saves } from '../../save/file.ts';
import { Page, Slip, Top } from './parts.tsx';
import { SEASON_WORDS, rated } from './words.ts';

const played = (at: number): string => {
  const days = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 86_400_000);
  return days <= 0 ? 'today' : days === 1 ? 'yesterday' : new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
};

const About = ({ card }: { card: Card }) => (
  <>
    <strong>{card.name}</strong>
    <span>{card.club}, {card.division}</span>
    <small>Year {card.year}, {SEASON_WORDS[card.season]}. Played {played(card.at)}.</small>
  </>
);

/** The three careers. */
export function Slots() {
  const [open, setOpen] = useState<SlotView | null>(null);
  const [offer, setOffer] = useState<{ slot: Slot; saves: Saves } | null>(null);
  const [said, setSaid] = useState('');
  const picker = useRef<HTMLInputElement>(null);
  const into = useRef<Slot>(1);
  useEffect(() => void loadSlots(), []);

  const ask = (slot: Slot): void => {
    into.current = slot;
    picker.current!.click();
  };
  const read = async (from: HTMLInputElement): Promise<void> => {
    const f = from.files?.[0];
    if (!f) return;
    const got = unpack(await f.text());
    // Choosing the same file again has to count as a choice.
    from.value = '';
    if (!got.ok) setSaid(got.problem === 'newer' ? 'That file comes from a newer version of the game.' : 'There is no career in that file that this game can open.');
    else if (!careersIn(got.saves).length) setSaid('There is no career in that file.');
    else setOffer({ slot: into.current, saves: got.saves });
  };

  return (
    <Page top={<Top title="Careers" back={leaveCareer} label="Front page" />}>
      <ol class="slots">
        {slots.value.map((s) => (
          <li key={s.slot}>
            {s.state === 'empty' ? (
              <>
                <button type="button" class="slot empty" onClick={() => goCreate(s.slot)}><strong>New career</strong><small>Start at the bottom, in 8B.</small></button>
                <button type="button" class="quiet small" onClick={() => ask(s.slot)}>Load one from a file</button>
              </>
            ) : s.state === 'ready' ? (
              <div class="taken">
                <button type="button" class="slot" onClick={() => void goCareer(s.slot)}>
                  <b class="rating">{rated(s.card.rating)}</b><span class="about"><About card={s.card} /></span>
                </button>
                <button type="button" class="more" aria-label={`More about ${s.card.name}`} onClick={() => setOpen(s)}>···</button>
              </div>
            ) : (
              <button type="button" class="slot broken" onClick={() => setOpen(s)}>
                <strong>{s.state === 'newer' ? 'From a newer version' : 'This career cannot be opened'}</strong>
                <small>{s.state === 'newer' ? 'Close the game and open it again with a connection.' : 'It is still on this phone. Tap for what you can do.'}</small>
              </button>
            )}
          </li>
        ))}
      </ol>
      {said && <p class="note" role="status">{said}</p>}
      <input ref={picker} type="file" hidden onChange={(e) => void read(e.currentTarget)} />
      {open && <More s={open} close={() => setOpen(null)} />}
      {offer && (
        <Slip title="Which career?" close={() => setOffer(null)}>
          {careersIn(offer.saves).map(({ career, card }) => (
            <button type="button" class="slot" key={`${card.name}${card.at}`} onClick={() => void keepCareer(offer.slot, career).then(loadSlots).then(() => setOffer(null))}>
              <b class="rating">{rated(card.rating)}</b><span class="about"><About card={card} /></span>
            </button>
          ))}
        </Slip>
      )}
    </Page>
  );
}

function More({ s, close }: { s: SlotView; close: () => void }) {
  const [sure, setSure] = useState(false);
  const name = s.state === 'ready' ? s.card.name : `Career ${s.slot}`;
  const save = async (): Promise<void> => {
    const text = await careerToFile(s.slot);
    if (text) download(text, `glass-and-glory-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`);
    close();
  };
  return (
    <Slip title={name} close={close}>
      <button type="button" class="wide" onClick={() => void save()}>Save to a file</button>
      {/* A career is years of evenings, so this takes two different buttons. */}
      {!sure && <button type="button" class="wide" onClick={() => setSure(true)}>Delete this career</button>}
      {sure && (
        <>
          <p class="note">Everything about {name} disappears from this phone. There is no way back, except from a file.</p>
          <button type="button" class="wide" onClick={() => setSure(false)}>Keep it</button>
          <button type="button" class="wide danger" onClick={() => void removeCareer(s.slot).then(loadSlots).then(close)}>Delete {name} for good</button>
        </>
      )}
    </Slip>
  );
}
