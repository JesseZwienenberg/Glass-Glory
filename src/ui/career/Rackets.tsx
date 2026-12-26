/** The bag, the club shop and the workshop, and the choice of a racket before a match. */
import { useEffect, useState } from 'preact/hooks';
import { buyRacket, improveRacket, note, paintRacket, shopping, takeRacket, weighRacket } from '../../app/career.ts';
import { meIn } from '../../career/clubs.ts';
import { feelLine } from '../../career/feel.ts';
import {
  NAME_LENGTH, inHand, nameOf, ownedOf, paintOf, racketFrom, powerNote, racketNote, racketsOf, shopOf, stepsOf, stepsOn, vouchersOf, workshopFor, type Offer,
} from '../../career/rackets.ts';
import type { Career, Owned } from '../../career/types.ts';
import { JOBS, LOANER, PAINTS, TRAITS, TRAIT_WORDS, WEIGHTS, WEIGHT_SPECS, modelOf, type RacketKind, type Steps, type Trait } from '../../data/rackets.ts';
import type { Conditions } from '../../sim/physics.ts';
import { racketOn } from '../../sim/racket.ts';
import type { Estimate } from '../../team/estimate.ts';
import { HEAD_MIDDLE, HOLE, HOLES, headOutline } from '../../view/racket.ts';
import { Next } from '../icons.tsx';
import { Hint, Page, Slip, Top } from './parts.tsx';
import { Chance } from './tactics.tsx';

export const vouchers = (n: number): string => `${n} ${n === 1 ? 'voucher' : 'vouchers'}`;
const signed = (v: number): string => (v > 0 ? `+${v}` : v < 0 ? `−${-v}` : '0');
const LABEL: Record<RacketKind, string> = { power: 'Power', allround: 'All-round', control: 'Control' };

/** Millimetres, with the hand at zero and the head up. */
const edge = (kind: RacketKind, scale: number): string => `M${headOutline(kind, 36, scale).map(([x, y]) => `${(1000 * x).toFixed(0)} ${(-1000 * y).toFixed(0)}`).join('L')}Z`;

/** The racket as it looks on court. */
export function Picture({ r }: { r: Owned }) {
  const { kind, frame } = modelOf(r.model);
  return (
    <svg class="racket" viewBox="-150 -430 300 515" aria-hidden="true">
      <path class="grip" d="M-19 75L-16 -72H16L19 75Z" />
      <path stroke={frame} d="M-10 -55L-52 -135M10 -55L52 -135" />
      <path class="edge" fill={frame} d={edge(kind, 1)} />
      <path fill={paintOf(r)} d={edge(kind, 0.86)} />
      {HOLES.map(([x, y]) => <circle key={`${x}.${y}`} cx={1000 * x * HOLE.gap} cy={-1000 * (HOLE.middle + y * HOLE.gap)} r={1000 * HOLE.radius} />)}
      <circle class="shine" cx="-48" cy={-1000 * HEAD_MIDDLE - 72} r="16" />
    </svg>
  );
}

/** The scale of the bars, in steps: a little wider than anything the workshop can make. */
const SCALE = { from: -9, to: 21 };
const place = (v: number): number => (100 * (v - SCALE.from)) / (SCALE.to - SCALE.from);

/** Power, control and sweet spot against an ordinary club racket. The dark line is that racket. */
function Traits({ steps, line }: { steps: Steps; line?: (t: Trait) => string }) {
  return (
    <ul class="traits">
      {TRAITS.map((t) => {
        const v = steps[t];
        return (
          <li key={t}>
            <span>{TRAIT_WORDS[t].name}</span>
            <i class="scale" aria-hidden="true">
              <i class={v < 0 ? 'loss' : 'gain'} style={{ left: `${place(Math.min(0, v))}%`, width: `${place(Math.abs(v)) - place(0)}%` }} />
              <i class="zero" style={{ left: `${place(0)}%` }} />
            </i>
            <b>{signed(v)}</b>
            {line && <small>{line(t)}</small>}
          </li>
        );
      })}
    </ul>
  );
}

const words = (s: Steps): string => TRAITS.filter((t) => s[t]).map((t) => `${signed(s[t])} ${TRAIT_WORDS[t].name.toLowerCase()}`).join(', ');

/** Everything about rackets that is not a match. */
export function Rackets({ c }: { c: Career }) {
  const [open, setOpen] = useState<string | null>(null);
  const has = vouchersOf(c);
  const offers = shopOf(c);
  // What has been looked at is no longer news.
  useEffect(() => note({ offers: offers.filter(within).map((o) => o.model.id) }), []);
  const price = (o: Offer): string => o.locked ?? (o.price ? vouchers(o.price) : 'Yours to collect');
  return (
    <Page top={<Top title="Rackets" sub={`${vouchers(has)} for the club shop`} back={() => { shopping.value = false; }} help="rackets" />}>
      <Hint id="rackets" />
      <h2>In your bag</h2>
      <ul class="bag">
        {newestFirst(c).map((r) => {
          const mine = inHand(c).model === r.model;
          return (
            <li key={r.model}>
              <button type="button" class={mine ? 'mine' : ''} onClick={() => setOpen(r.model)}>
                <Picture r={r} />
                <span class="about"><strong>{nameOf(r)}</strong><small>{mine ? 'You play with this one' : LABEL[modelOf(r.model).kind]}</small><Traits steps={stepsOf(r)} /></span>
              </button>
            </li>
          );
        })}
      </ul>
      {offers.length > 0 && <h2>In the club shop</h2>}
      <ul class="bag">
        {offers.map((o) => (
          <li key={o.model.id}>
            <button type="button" class={o.locked ? 'locked' : ''} onClick={() => setOpen(o.model.id)}>
              <Picture r={{ model: o.model.id, jobs: [], weight: 'even' }} />
              <span class="about"><strong>{o.model.name}</strong><small class={within(o) ? 'can' : ''}>{price(o)}</small><Traits steps={o.model.steps} /></span>
            </button>
          </li>
        ))}
      </ul>
      {open && <One c={c} id={open} key={open} close={() => setOpen(null)} />}
    </Page>
  );
}

const newestFirst = (c: Career): Owned[] => racketsOf(c).reverse();
const within = (o: Offer): boolean => !o.locked && o.affordable;

/** One racket: to buy, or to take in hand and make better. */
function One({ c, id, close }: { c: Career; id: string; close: () => void }) {
  const model = modelOf(id);
  const mine = ownedOf(c, id);
  const r = mine ?? { model: id, jobs: [], weight: 'even' as const };
  const offer = shopOf(c).find((o) => o.model.id === id);
  const using = inHand(c).model === id;
  const has = vouchersOf(c);
  const { attributes, style } = meIn(c).player;
  const hint = powerNote(style, stepsOf(r));
  const base = mine
    ? using ? undefined : <button type="button" class="play" onClick={() => takeRacket(id)}>Play with this one</button>
    : <button type="button" class="play" disabled={!within(offer!)} onClick={() => buyRacket(id)}>{offer!.locked ?? (offer!.affordable ? (offer!.price ? `Buy it for ${vouchers(offer!.price)}` : 'Take it home') : `${vouchers(offer!.price - has)} short`)}</button>;
  return (
    <Slip title={nameOf(r)} close={close} base={base}>
      <div class="showcase">
        <Picture r={r} />
        <div>
          <p class="line">{model.about}</p>
          <p class="soft">{using ? 'You play with this one.' : mine ? 'In your bag.' : `${LABEL[model.kind]} racket.${offer!.price ? ` ${vouchers(offer!.price)}, and you have ${has}.` : ''}`}</p>
        </div>
      </div>
      <Traits steps={stepsOf(r)} line={(t) => feelLine(t, attributes, racketFrom(r))} />
      {hint && <p class="note">{hint}</p>}
      {mine && id !== LOANER && <>
        <Weights r={mine} />
        <Workshop c={c} r={mine} />
        <Yours r={mine} />
      </>}
    </Slip>
  );
}

function Weights({ r }: { r: Owned }) {
  return (
    <section class="weights">
      <h3>Weights in the frame</h3>
      <div class="ways" role="group" aria-label="Weights in the frame">
        {WEIGHTS.map((w) => <button type="button" key={w} aria-pressed={r.weight === w} onClick={() => weighRacket(r.model, w)}>{WEIGHT_SPECS[w].name}</button>)}
      </div>
      <p class="note">{words(WEIGHT_SPECS[r.weight].steps) || 'As it came from the shop.'}</p>
    </section>
  );
}

function Workshop({ c, r }: { c: Career; r: Owned }) {
  const [job, setJob] = useState<Trait | null>(null);
  const shop = workshopFor(c, r);
  const has = vouchersOf(c);
  if (shop.price === null)
    return <section><h3>Workshop</h3><p class="note">All three jobs are done: {TRAITS.filter((t) => r.jobs.includes(t)).map((t) => `${JOBS[t].toLowerCase()}${r.jobs.filter((j) => j === t).length > 1 ? ' twice' : ''}`).join(', ')}.</p></section>;
  const picked = job && shop.open.includes(job) ? job : null;
  return (
    <section class="workshop">
      <h3>Workshop, job {r.jobs.length + 1} of 3</h3>
      <div class="parts">
        {TRAITS.map((t) => (
          <button type="button" key={t} disabled={!shop.open.includes(t)} aria-pressed={picked === t} onClick={() => setJob(picked === t ? null : t)}>
            <strong>{JOBS[t]}</strong><small>{shop.open.includes(t) ? `+1 ${TRAIT_WORDS[t].name.toLowerCase()}` : 'Done twice'}</small>
          </button>
        ))}
      </div>
      <button type="button" class="wide" disabled={!picked || !shop.affordable} onClick={() => { improveRacket(r.model, picked!); setJob(null); }}>
        {!shop.affordable ? `${vouchers(shop.price)}, and you have ${has}` : picked ? `Have it done for ${vouchers(shop.price)}` : `Choose a job, ${vouchers(shop.price)}`}
      </button>
    </section>
  );
}

function Yours({ r }: { r: Owned }) {
  const [name, setName] = useState(nameOf(r));
  const model = modelOf(r.model);
  return (
    <section class="yours">
      <h3>Make it yours</h3>
      <div class="paints" role="group" aria-label="Colour">
        {[model.face, ...PAINTS.filter((p) => p !== model.face)].map((p, i) => (
          <button type="button" key={p} aria-label={i ? `Colour ${i}` : 'As it came'} aria-pressed={paintOf(r) === p} onClick={() => paintRacket(r.model, { paint: p })}><i style={{ background: p }} /></button>
        ))}
      </div>
      <form class="rename" onSubmit={(e) => { e.preventDefault(); paintRacket(r.model, { name }); if (!name.trim()) setName(model.name); (document.activeElement as HTMLElement | null)?.blur(); }}>
        <label><span>Name on the frame</span><input type="text" maxLength={NAME_LENGTH} value={name} placeholder={model.name} autoComplete="off" spellcheck={false} onInput={(e) => setName(e.currentTarget.value)} /></label>
        <button type="submit" disabled={name.trim() === nameOf(r)}>Save</button>
      </form>
    </section>
  );
}

// ---- Before a match ------------------------------------------------------------------------

/** The racket for the match that is coming, with what the evening leaves of it. Not there as long as there is nothing to choose. */
export function RacketPick({ c, evening, chance }: { c: Career; evening: Conditions; chance?: Estimate | undefined }) {
  const [open, setOpen] = useState(false);
  const r = inHand(c);
  const all = newestFirst(c);
  if (all.length === 1 && !shopOf(c).some(within)) return null;
  const left = stepsOn(stepsOf(r), evening);
  const racket = racketFrom(r);
  const { attributes, style } = meIn(c).player;
  const hint = powerNote(style, stepsOf(r));
  return (
    <>
      <button type="button" class="strip-button racket-strip" onClick={() => setOpen(true)}>
        <Picture r={r} /><span><strong>{nameOf(r)}</strong><small>{summary(r, left)}</small></span><Next />
      </button>
      {open && (
        <Slip title="Your racket" close={() => setOpen(false)} base={<button type="button" class="play" onClick={() => setOpen(false)}>Play with the {nameOf(r)}</button>}>
          <p class="line">{racketNote(evening)}</p>
          {chance && <Chance e={chance} full />}
          <div class="rack" role="group" aria-label="Your rackets">
            {all.map((x) => <button type="button" key={x.model} aria-pressed={x.model === r.model} onClick={() => takeRacket(x.model)}><Picture r={x} /><small>{nameOf(x)}</small></button>)}
          </div>
          {r.model !== LOANER && <h3>What it does tonight</h3>}
          <Traits steps={left} line={(t) => feelLine(t, attributes, racket && racketOn(racket, evening))} />
          {hint && <p class="note">{hint}</p>}
          {r.model !== LOANER && <Weights r={r} />}
          <button type="button" class="wide" onClick={() => { shopping.value = true; }}>Club shop, {vouchers(vouchersOf(c))}</button>
        </Slip>
      )}
    </>
  );
}

const summary = (r: Owned, left: Steps): string => (r.model === LOANER ? 'Your racket tonight' : `Tonight ${words(left) || 'like the loaner'}`);

/** Something in the shop that you can have now and have not looked at yet. */
export function ShopNews({ c }: { c: Career }) {
  const fresh = shopOf(c).filter((o) => within(o) && !c.desk?.offers?.includes(o.model.id)).at(-1);
  if (!fresh) return null;
  return (
    <button type="button" class="strip-button event" onClick={() => { shopping.value = true; }}>
      <span><strong>{fresh.model.prize ? 'You won a racket' : 'The club shop'}</strong><small>{fresh.model.prize ? 'It is waiting for you in the club shop.' : `${vouchers(vouchersOf(c))}: enough for ${racketsOf(c).length === 1 ? 'a racket of your own' : `the ${fresh.model.name}`}.`}</small></span><Next />
    </button>
  );
}

/** The one I play with, on the page about me. */
export function MyRacket({ c }: { c: Career }) {
  const r = inHand(c);
  return (
    <ul class="bag">
      <li>
        <button type="button" class="mine" onClick={() => { shopping.value = true; }}>
          <Picture r={r} /><span class="about"><strong>{nameOf(r)}</strong><small>{vouchers(vouchersOf(c))} for the club shop</small><Traits steps={stepsOf(r)} /></span><Next />
        </button>
      </li>
    </ul>
  );
}
