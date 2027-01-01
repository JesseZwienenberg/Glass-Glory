/** Signatures: choosing one at a new level, and which four come along on court. */
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { learnSign, note, wearSign } from '../../app/career.ts';
import { meIn } from '../../career/clubs.ts';
import { signFeel, type Feel } from '../../career/signFeel.ts';
import { ON_COURT, isOnCourt, offerOf, signsOf, signsOnCourt, type SignOffer } from '../../career/signatures.ts';
import type { Career } from '../../career/types.ts';
import { SKILL_LABELS } from '../../content/skills.ts';
import { attributeShown } from '../../data/stats.ts';
import { fitOf, newIn } from '../../data/kit.ts';
import { WAY_NAMES, signOf, type Sign } from '../../data/signatures.ts';
import { Next } from '../icons.tsx';
import { Hint, Page, Slip, Top } from './parts.tsx';

export const Emblem = ({ s }: { s: Sign }) => <svg class="emblem" viewBox="0 0 24 24" aria-hidden="true"><path d={s.icon} /></svg>;

/** Only breaks before a number, never between a number and its unit. */
const whole = (text: string): string => text.replaceAll(' ', '\u00a0');
const told = ({ label, was, now }: Feel): string => `${label} ${whole(now)}${was === now ? '' : `, ${whole(`was ${was}`)}`}.`;

/** What it does and what it costs, also in numbers for how I play now. */
function Card({ s, c, under }: { s: Sign; c: Career; under?: ComponentChildren }) {
  const { player } = meIn(c);
  const feel = signFeel(s, player);
  const fit = fitOf(s, player);
  const [tone, point] = fit >= 1.2 ? ['good', 'a strong point'] : fit <= 0.8 ? ['bad', 'a weak spot'] : ['', ''];
  return (
    <>
      <Emblem s={s} />
      <span class="about">
        <strong>{s.name}</strong>
        <small>{WAY_NAMES[s.way]}</small>
        <span class={`leans ${tone}`}>Leans on {SKILL_LABELS[s.leansOn]} {attributeShown(player.attributes, s.leansOn)}{point && <>, <b>{point}</b></>}</span>
        {newIn(s, player) < 1 && <span class="leans">You are known for this already, so it adds less.</span>}
        <span class="plus">{s.gain}{feel && <em>{told(feel.gain)}</em>}</span>
        <span class="minus">{s.price}{feel && <em>{told(feel.price)}</em>}</span>
        {under}
      </span>
    </>
  );
}

/** A new level: one of three, for good. */
export function Choose({ c, offer }: { c: Career; offer: SignOffer }) {
  const [id, setId] = useState<string | null>(null);
  const picked = offer.signs.find((s) => s.id === id);
  const full = signsOnCourt(c).length >= ON_COURT;
  return (
    <Page top={<Top title={`Level ${offer.level}`} sub="One of these three, for good" back={() => note({ later: offer.level })} label="Decide later" help="signatures" />}
      base={<button type="button" class="play" disabled={!picked} onClick={() => learnSign(picked!.id)}>{picked ? `Make it yours: ${picked.name}` : 'Choose one of the three'}</button>}>
      <Hint id="signatures" />
      <div class="signs">
        {offer.signs.map((s) => (
          <button type="button" key={s.id} aria-pressed={id === s.id} onClick={() => setId(s.id)}>
            <Card s={s} c={c} under={<i class="quote">{s.about}</i>} />
          </button>
        ))}
      </div>
      {full && <p class="note">You have {ON_COURT} on court already, so this one waits at home. You can change them before any match.</p>}
    </Page>
  );
}

/** All of mine, to take along or to leave at home. */
function Mine({ c, close }: { c: Career; close: () => void }) {
  const [said, setSaid] = useState(false);
  const mine = signsOf(c);
  const on = signsOnCourt(c).length;
  const tap = (s: Sign): void => {
    const wearing = isOnCourt(c, s.id);
    setSaid(!wearing && on >= ON_COURT);
    if (wearing || on < ON_COURT) wearSign(s.id, !wearing);
  };
  return (
    <Slip title="Your signatures" close={close} base={(
      <>
        <p class={said ? 'hint' : 'note'} role="status">{said ? `${ON_COURT} is the most. Leave one at home first.` : `${on} of ${ON_COURT} on court. Tap to take one along or to leave it at home.`}</p>
        <button type="button" class="play" onClick={close}>{on === 0 ? 'Play without' : `Play with ${on === 1 ? 'this one' : `these ${on}`}`}</button>
      </>
    )}>
      <div class="signs">
        {mine.map((s) => (
          <button type="button" key={s.id} aria-pressed={isOnCourt(c, s.id)} onClick={() => tap(s)}><Card s={s} c={c} /></button>
        ))}
      </div>
    </Slip>
  );
}

const names = (list: readonly Sign[]): string => list.map((s) => s.name).join(', ');

/** The ones that come along, as a button that opens all of mine. Not there without any. */
export function SignPick({ c }: { c: Career }) {
  const [open, setOpen] = useState(false);
  const mine = signsOf(c);
  const on = signsOnCourt(c);
  return (
    <>
      <SignNews c={c} />
      {mine.length > 0 && (
        <button type="button" class="strip-button sign-strip" onClick={() => setOpen(true)}>
          <span><strong>{names(on) || 'No signature'}</strong><small>{on.length < mine.length ? `${on.length} of your ${mine.length} signatures` : mine.length === 1 ? 'Your signature' : 'Your signatures'}</small></span><Next />
        </button>
      )}
      {open && <Mine c={c} close={() => setOpen(false)} />}
    </>
  );
}

/** A choice that was put off, or the one I just made. */
export function SignNews({ c }: { c: Career }) {
  const offer = offerOf(c);
  const { learned } = c.desk ?? {};
  const yours = learned?.count === c.calendar.count ? signOf(learned.id) : undefined;
  return (
    <>
      {yours && <div class="news" role="status"><p><b>{yours.name}</b> is yours. {isOnCourt(c, yours.id) ? 'It comes along to your next match.' : `You have ${ON_COURT} on court already, so it waits at home.`}</p></div>}
      {offer && (
        <button type="button" class="strip-button event" onClick={() => note({ later: undefined })}>
          <span><strong>Choose a signature</strong><small>You reached level {offer.level}. Three are waiting for you.</small></span><Next />
        </button>
      )}
    </>
  );
}

/** On the page about me: mine, or how to get one. */
export function MySigns({ c }: { c: Career }) {
  return (
    <>
      <SignPick c={c} />
      {signsOf(c).length === 0 && !offerOf(c) && <p class="soft">At every new level you choose one of three, for good. {c.bestLevel > 1 ? `The next one is at level ${c.bestLevel - 1}.` : ''}</p>}
    </>
  );
}
