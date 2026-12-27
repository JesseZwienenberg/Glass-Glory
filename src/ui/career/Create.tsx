import { useEffect, useState } from 'preact/hooks';
import { goSlots, newSeed, startCareer } from '../../app/career.ts';
import { castMe, theDirector } from '../../app/state.ts';
import { START_POINTS, START_POINTS_EACH, firstPlayer } from '../../career/create.ts';
import { FIRST_NAMES } from '../../career/content/names.ts';
import type { NewPlayer } from '../../career/types.ts';
import { LOOKS, bodyFrom, type Looks } from '../../data/looks.ts';
import { STYLE_TEXT } from '../../data/shots.ts';
import { ATTRIBUTES, type Attribute, type Attributes, type Side, type Style } from '../../sim/types.ts';
import { Row } from '../Sheet.tsx';
import { NextOutfit } from '../Outfits.tsx';
import { Meter, Page, Top } from './parts.tsx';
import { SKILL_LABELS } from '../../content/skills.ts';
import { SKILL_ORDER } from './words.ts';

const STYLES_HERE: Style[] = ['counterpuncher', 'wall', 'netHunter', 'lobber', 'bomber', 'magician', 'exTennis', 'allRounder'];
/** Points per tap. */
const TAP = 2;

const any = <T,>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!;
const step = <T,>(list: readonly T[], at: T, by: number): T => list[(list.indexOf(at) + by + list.length) % list.length]!;

/** A new player is good at two things. That is a start; change it as you like. */
function usual(seed: number, style: Style): Partial<Attributes> {
  const a = firstPlayer(seed, { name: '', side: 'left', style }).attributes;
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
  const [look, setLook] = useState<Looks>(() => Object.fromEntries(LOOKS.map((p) => [p.key, p.options[p.key === 'build' ? 1 : 0]!.id])));
  const [side, setSide] = useState<Side>('left');
  const [left, setLeft] = useState(false);
  const [style, setStyle] = useState<Style>('counterpuncher');
  const [points, setPoints] = useState<Partial<Attributes>>(() => usual(seed, 'counterpuncher'));

  useEffect(() => {
    const d = theDirector();
    castMe(printed || idea, bodyFrom(look), left);
    d.parade(0, { solo: true, lift: part === 'who' ? 0.19 : 0.29 });
  }, [look, left, part, printed]);

  const spent = Object.values(points).reduce((s, v) => s + v, 0);
  const who: NewPlayer = { name: name.trim() || idea, side, style, leftHanded: left, points, look };
  const now = firstPlayer(seed, { ...who, points: {} }).attributes;
  const add = (k: Attribute): void => {
    const has = points[k] ?? 0;
    // Full, or nothing left to give: the tap takes the points back.
    if (has >= START_POINTS_EACH || spent >= START_POINTS) setPoints({ ...points, [k]: 0 });
    else setPoints({ ...points, [k]: has + TAP });
  };
  const pickStyle = (by: number): void => {
    const next = step(STYLES_HERE, style, by);
    setStyle(next);
    setPoints(usual(seed, next));
  };

  if (part === 'who')
    return (
      <Page key="who" open top={<Top title="Who are you?" back={goSlots} />}
        base={<button type="button" class="play" onClick={() => setPart('how')}>That is me</button>}>
        <div class="maker">
          <label class="name"><span>Name</span><input type="text" maxLength={16} value={name} placeholder={idea} autoComplete="off" spellcheck={false} onInput={(e) => setName(e.currentTarget.value)} onBlur={() => setPrinted(name.trim())} /></label>
          <div class="parts">
            {LOOKS.map((p) => {
              const ids = p.options.map((o) => o.id);
              const at = p.options.find((o) => o.id === look[p.key])!;
              return (
                <button type="button" key={p.key} onClick={() => setLook({ ...look, [p.key]: step(ids, at.id, 1) })}>
                  <small>{p.label}</small><strong>{at.name}</strong>
                </button>
              );
            })}
          </div>
          <NextOutfit class="outfit" />
          <button type="button" class="quiet small" onClick={() => setLook(Object.fromEntries(LOOKS.map((p) => [p.key, any(p.options).id])))}>Surprise me</button>
        </div>
      </Page>
    );
  return (
    <Page key="how" open top={<Top title="How do you play?" back={() => setPart('who')} />}
      base={<button type="button" class="play" disabled={spent < START_POINTS} onClick={() => startCareer(seed, who)}>{spent < START_POINTS ? `${START_POINTS - spent} points left to spend` : 'Join the club'}</button>}>
      <div class="maker">
        <Row label="Style" value={STYLE_TEXT[style].name} back={() => pickStyle(-1)} next={() => pickStyle(1)}>{STYLE_TEXT[style].line}</Row>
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
                <span>{SKILL_LABELS[k]}</span><b>{Math.round(now[k] + extra)}</b>
                <Meter value={now[k] / 100} then={(now[k] + extra) / 100} />
              </button>
            );
          })}
        </div>
      </div>
    </Page>
  );
}
