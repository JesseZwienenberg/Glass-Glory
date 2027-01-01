import { useEffect, useState } from 'preact/hooks';
import { goSlots, newSeed, startCareer } from '../../app/career.ts';
import { castMe, theDirector } from '../../app/state.ts';
import { START_POINTS, START_POINTS_EACH, firstPlayer } from '../../career/create.ts';
import { FIRST_NAMES } from '../../career/content/names.ts';
import type { NewPlayer } from '../../career/types.ts';
import { bodyFrom, complete, type Looks } from '../../data/looks.ts';
import { shown } from '../../data/stats.ts';
import { MY_TRAITS, TRAIT_TEXT, traitNames, traitsChosen } from '../../data/traits.ts';
import { MOST_TRAITS, type Trait } from '../../sim/traits.ts';
import { ATTRIBUTES, type Attribute, type Attributes, type Side } from '../../sim/types.ts';
import { TraitChoice } from '../Players.tsx';
import { Next } from '../icons.tsx';
import { Parts } from './Looks.tsx';
import { Meter, Page, Slip, Top } from './parts.tsx';
import { SKILL_LABELS } from '../../content/skills.ts';
import { SKILL_ORDER } from './words.ts';

/** What stands there until something else is chosen. */
const AT_FIRST: readonly Trait[] = ['counterpuncher'];
/** Points per tap. */
const TAP = 2;

const any = <T,>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!;

/** A new player is good at two things. That is a start; change it as you like. */
function usual(seed: number, traits: readonly Trait[]): Partial<Attributes> {
  const a = firstPlayer(seed, { name: '', side: 'left', traits }).attributes;
  const [first, second] = [...ATTRIBUTES].sort((x, y) => a[y] - a[x]);
  return { [first!]: START_POINTS_EACH, [second!]: START_POINTS_EACH };
}

/** A new career: who you are, and how you play. */
export function Create() {
  const [part, setPart] = useState<'who' | 'how'>('who');
  const [name, setName] = useState('');
  const [seed] = useState(newSeed);
  /** The name on the shirt. It changes when the name is done, not with every letter. */
  const [printed, setPrinted] = useState('');
  const [idea] = useState(() => any(FIRST_NAMES));
  const [look, setLook] = useState<Looks>(() => complete({}));
  const [near, setNear] = useState(false);
  const [side, setSide] = useState<Side>('left');
  const [left, setLeft] = useState(false);
  const [traits, setTraits] = useState<readonly Trait[]>(AT_FIRST);
  const [choosing, setChoosing] = useState(false);
  const [points, setPoints] = useState<Partial<Attributes>>(() => usual(seed, AT_FIRST));

  useEffect(() => {
    const d = theDirector();
    castMe(printed || idea, bodyFrom(look), left);
    const close = near && part === 'who';
    d.parade(0, { solo: true, near: close, lift: close ? 0.24 : part === 'who' ? 0.19 : 0.29 });
  }, [look, near, left, part, printed]);

  const spent = Object.values(points).reduce((s, v) => s + v, 0);
  const who: NewPlayer = { name: name.trim() || idea, side, traits, leftHanded: left, points, look };
  const now = firstPlayer(seed, { ...who, points: {} }).attributes;
  const add = (k: Attribute): void => {
    const has = points[k] ?? 0;
    // Full, or nothing left to give: the tap takes the points back.
    if (has >= START_POINTS_EACH || spent >= START_POINTS) setPoints({ ...points, [k]: 0 });
    else setPoints({ ...points, [k]: has + TAP });
  };
  const known = (next: readonly Trait[]): void => {
    setTraits(next);
    setPoints(usual(seed, next));
  };

  if (part === 'who')
    return (
      <Page key="who" open top={<Top title="Who are you?" back={goSlots} />}
        base={<button type="button" class="play" onClick={() => setPart('how')}>That is me</button>}>
        <div class="maker">
          <label class="name"><span>Name</span><input type="text" maxLength={16} value={name} placeholder={idea} autoComplete="off" spellcheck={false} onInput={(e) => setName(e.currentTarget.value)} onBlur={() => setPrinted(name.trim())} /></label>
          <Parts look={look} set={(l, n) => { setLook(l); setNear(n); }} />
        </div>
      </Page>
    );
  return (
    <Page key="how" open top={<Top title="How do you play?" back={() => setPart('who')} />}
      base={<button type="button" class="play" disabled={spent < START_POINTS} onClick={() => startCareer(seed, who)}>{spent < START_POINTS ? `${START_POINTS - spent} points left to spend` : 'Join the club'}</button>}>
      <div class="maker">
        <button type="button" class="row whole" onClick={() => setChoosing(true)}>
          <div>
            <span class="label">What are you known for?</span>
            <strong>{traitNames(traits)}</strong>
            <small>{traits.length > 3 ? 'Tap to see what they do.' : traits.length ? traits.map((t) => TRAIT_TEXT[t].line).join(' ') : 'A bit of everything.'}</small>
          </div>
          <Next />
        </button>
        <div class="two">
          <div class="ways" role="group" aria-label="Side">
            {(['left', 'right'] as const).map((s) => <button type="button" key={s} aria-pressed={side === s} onClick={() => setSide(s)}>{s === 'left' ? 'Left side' : 'Right side'}</button>)}
          </div>
          <div class="ways" role="group" aria-label="Hand">
            {[false, true].map((l) => <button type="button" key={`${l}`} aria-pressed={left === l} onClick={() => setLeft(l)}>{l ? 'Left hand' : 'Right hand'}</button>)}
          </div>
        </div>
        <p class="note">You have {START_POINTS} extra points. Tap to give or take back.</p>
        <div class="tiles">
          {SKILL_ORDER.map((k) => {
            const extra = points[k] ?? 0;
            return (
              <button type="button" key={k} class="tile" aria-pressed={extra > 0} onClick={() => add(k)}>
                <span>{SKILL_LABELS[k]}</span><b>{Math.round(shown(now[k] + extra))}</b>
                <Meter value={shown(now[k]) / 100} then={shown(now[k] + extra) / 100} />
              </button>
            );
          })}
        </div>
      </div>
      {choosing && (
        <Slip title="What are you known for?" close={() => setChoosing(false)} base={<button type="button" class="play" onClick={() => setChoosing(false)}>{traitsChosen(traits)}</button>}>
          <p class="note">At most {MOST_TRAITS}, for your whole career. They change your shots and your legs: where you stand and what you play stays up to you.</p>
          <TraitChoice has={traits} from={MY_TRAITS} set={known} />
        </Slip>
      )}
    </Page>
  );
}
