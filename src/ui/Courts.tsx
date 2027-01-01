/** Choosing where I play. */
import { change, settings } from '../app/settings.ts';
import { COURTS, courtOf, type Court } from '../data/courts.ts';
import { Slip } from './career/parts.tsx';
import { Next } from './icons.tsx';

const Mark = ({ c }: { c: Court }) => <i aria-hidden="true" style={{ '--turf': c.color }} />;

/** All of them: the clubs first, and then the tour from A to Z. A tap is a choice, and then the court itself is what there is to see. */
export function CourtSlip({ close }: { close: () => void }) {
  const now = courtOf(settings.value.court);
  return (
    <Slip title="Where you play" close={close}>
      {([['Clubs', COURTS.filter((c) => !c.tour)], ['Premier Padel', COURTS.filter((c) => c.tour)]] as const).map(([name, list]) => (
        <div key={name} class="courts" role="group" aria-label={name}>
          <h3>{name}</h3>
          {list.map((c) => (
            <button type="button" key={c.id} aria-pressed={c.id === now.id} onClick={() => { change({ court: c.id }); close(); }}>
              <Mark c={c} /><span><strong>{c.name}</strong><small>{c.line}</small></span>
            </button>
          ))}
        </div>
      ))}
      <p class="note">Career matches in the open air are at TCH when you choose a hall.</p>
    </Slip>
  );
}

/** Where I play now, and the way to all the others. */
export function CourtButton({ open }: { open: () => void }) {
  const now = courtOf(settings.value.court);
  return (
    <div class="courts one">
      <button type="button" aria-haspopup="dialog" onClick={open}><Mark c={now} /><span><strong>{now.name}</strong><small>{now.line}</small></span><Next /></button>
    </div>
  );
}
