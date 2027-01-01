/** Before a friendly: who plays, all four on court, and whether I play or only watch. A tap on somebody puts somebody else there: see `Spotlight.tsx`. */
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { watchMatch } from '../app/exhibition.ts';
import { letGo, odds } from '../app/odds.ts';
import { wantFaces } from '../app/portraits.ts';
import { settings } from '../app/settings.ts';
import { low, wide } from '../app/shape.ts';
import { askOdds, bendsTo, choose, fourNow, friendlyLevel, giveUp, goHome, newMatch, onSheet, pick, placeOf, saved, showFour, stuck, theDirector } from '../app/state.ts';
import { courtOf } from '../data/courts.ts';
import { TACTIC_TEXT } from '../data/shots.ts';
import { knownFor } from '../data/traits.ts';
import { FRIENDLY_LEVELS, USUAL, YOU, type Four } from '../match/friendly.ts';
import type { Trait } from '../sim/traits.ts';
import type { Tactic } from '../sim/types.ts';
import { Slip } from './career/parts.tsx';
import { CourtSlip } from './Courts.tsx';
import { Back, Eye, Next, Pad } from './icons.tsx';
import { NextOutfit } from './Outfits.tsx';
import { PlayersSlip } from './Players.tsx';
import { FaceOf, Spotlight, brief, standingOf } from './Spotlight.tsx';

const MY_TACTICS: Tactic[] = ['balanced', 'netEarly', 'lobFirst', 'playMiddle', 'slowDown', 'protectPartner'];

const step = <T,>(list: readonly T[], now: T, by: number): T => list[(list.indexOf(now) + by + list.length) % list.length]!;

interface RowProps {
  label: string;
  value: string;
  children: ComponentChildren;
  back: () => void;
  next: () => void;
}

function Row({ label, value, children, back, next }: RowProps) {
  return (
    <div class="row" role="group" aria-label={label}>
      <button type="button" class="tool" aria-label={`Previous: ${label}`} onClick={back}><Back /></button>
      <div aria-live="polite">
        <span class="label">{label}</span>
        <strong>{value}</strong>
        <small>{children}</small>
      </div>
      <button type="button" class="tool" aria-label={`Next: ${label}`} onClick={next}><Next /></button>
    </div>
  );
}

const gradeNow = (): (typeof FRIENDLY_LEVELS)[number] => FRIENDLY_LEVELS.find((l) => l.level === friendlyLevel()) ?? FRIENDLY_LEVELS.find((l) => l.level === USUAL)!;

/** What most people leave as it is: the level, the plan, what everybody is known for, and my shirt. */
function Details({ four, close, look }: { four: Four; close: () => void; look: () => void }) {
  const p = pick.value;
  const level = gradeNow();
  const grade = (by: number) => () => { pick.value = { ...p, level: step(FRIENDLY_LEVELS, level, by).level }; };
  const plan = (by: number) => () => { pick.value = { ...p, tactic: step(MY_TACTICS, p.tactic, by) }; };
  const bend = onSheet().filter((x) => bendsTo([x.player.id]));
  const names = bend.map((x) => x.name);
  const plays = bend.length === 4 ? 'Everybody plays at' : names.length === 1 ? `${names[0]} ${names[0] === 'You' ? 'play' : 'plays'} at` : `${names.slice(0, -1).join(', ')} and ${names.at(-1)} play at`;
  return (
    <Slip title="Details" close={close}>
      {bendsTo(four) && <Row label={plays} value={`Level ${level.level}`} back={grade(-1)} next={grade(1)}>{level.line}</Row>}
      {p.plays && <Row label="Your plan" value={TACTIC_TEXT[p.tactic].name} back={plan(-1)} next={plan(1)}>{TACTIC_TEXT[p.tactic].line}</Row>}
      <button type="button" class="row whole" onClick={look}><div><strong>Stats and traits</strong><small>What everybody is good at, and what they are known for</small></div><Next /></button>
      {four.includes(YOU) && <NextOutfit class="where outfit" />}
    </Slip>
  );
}

/** The name of everybody where they stand. The whole body can be tapped. */
function Names({ four, go }: { four: Four; go: (place: number) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const people = onSheet();
  useEffect(() => {
    let frame = 0;
    const follow = (): void => {
      frame = requestAnimationFrame(follow);
      const d = theDirector();
      if (!box.current) return;
      const at = people.map((_, seat) => d.seenAt(seat));
      // What is at the bottom never covers a name. In a wide window it stands beside them.
      const end = wide.peek() ? Infinity : (box.current.parentElement!.querySelector('.chances')?.getBoundingClientRect().top ?? Infinity) - 8;
      [...box.current.children].forEach((el, seat) => {
        const { x, top, feet } = at[seat]!;
        // Behind somebody else only the head and the shoulders are there to touch.
        const low = seat < 2 ? Math.min(end, top + (feet - top) * 0.62) : at[seat - 2]!.top;
        const wide = Math.max(96, (feet - top) * 0.42);
        Object.assign((el as HTMLElement).style, { transform: `translate(${(x - wide / 2).toFixed(1)}px, ${(top - 34).toFixed(1)}px)`, width: `${wide.toFixed(0)}px`, height: `${Math.max(48, low - top + 34).toFixed(0)}px` });
      });
    };
    follow();
    return () => cancelAnimationFrame(frame);
  }, [four]);
  return (
    <div class="on-court" ref={box}>
      {people.map(({ player: { id }, name }, seat) => (
        <button type="button" key={id} class={seat < 2 ? 'us' : 'them'} aria-label={`${name}: put somebody else there`} onClick={() => go(four.indexOf(id))}><span>{name}</span></button>
      ))}
    </div>
  );
}

/** The four once more beside the court, for a wide window: who they are, and a button to put somebody else there. */
function Lineup({ four, go }: { four: Four; go: (place: number) => void }) {
  const people = onSheet();
  useEffect(() => wantFaces(four), [four.join()]);
  return (
    <div class="lineup">
      <div>
        {[0, 2].map((from) => (
          <div key={from} class={from ? 'them' : 'us'} role="group" aria-label={from ? 'The pair at the back' : 'The pair in front'}>
            {people.slice(from, from + 2).map(({ player, name }) => (
              <button type="button" key={player.id} aria-label={`Change ${name}`} onClick={() => go(four.indexOf(player.id))}>
                <FaceOf id={player.id} />
                <span><strong>{name}</strong><small>{standingOf(player.id) ?? `Level ${friendlyLevel()}`}</small><small class="for">{knownFor(player)}</small></span>
                <em>Change<Next /></em>
              </button>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/** How likely it is that the pair in front wins, and so the other one. */
function Chances() {
  const now = odds.value;
  const us = now && Math.round((now.low + now.high) / 2);
  return (
    <div class="chances" role="group" aria-label={us === null ? 'Working out the chances' : `${us}% to win for the pair in front`}>
      <b>{us ?? '··'}<small>%</small></b>
      <i style={{ '--us': `${us ?? 50}%` }} />
      <b>{us === null ? '··' : 100 - us}<small>%</small></b>
    </div>
  );
}

/** In the order in which they stand on court, from the left. */
const tidyUp = (): void => { if (pick.value.four) choose(onSheet().map((x) => x.player.id) as unknown as Four); };

/** What stands in the way of a new match, for the second tap. */
const inTheWay = (): string => (stuck.value ? 'Throw the old match away?' : saved.value && saved.value.save.state.score.winner === null ? 'Leave your running match?' : '');

export function Sheet() {
  const [place, setPlace] = useState<number | null>(null);
  const [open, setOpen] = useState<'court' | 'details' | 'players' | null>(null);
  const [sure, setSure] = useState(false);
  const p = pick.value;
  const four = fourNow();
  const court = courtOf(settings.value.court);
  const level = friendlyLevel();
  const { scoring } = settings.value;
  useEffect(askOdds, [four.join(), p.traits, p.changed, level, scoring]);
  useEffect(() => letGo, []);
  if (place !== null) return <Spotlight key="spotlight" start={place} close={() => { tidyUp(); setPlace(null); showFour(); }} />;

  const mine = placeOf(four);
  const people = onSheet();
  const change = (id: string, traits: Trait[]): void => { pick.value = id === YOU ? { ...p, traits } : { ...p, changed: { ...p.changed, [id]: traits } }; };
  const start = (): void => {
    if (!p.plays) watchMatch();
    else if (inTheWay() && !sure) setSure(true);
    else if (stuck.value) void giveUp().then(newMatch);
    else newMatch();
  };
  const plays = (on: boolean) => () => { pick.value = { ...p, plays: on }; setSure(false); };
  return (
    <div class="sheet">
      <div class="top">
        <button type="button" class="tool" aria-label="Front page" onClick={goHome}><Back /></button>
        <h1>Friendly match<small>{wide.value && !low.value ? 'Click' : 'Tap'} a player to change them</small></h1>
        <button type="button" class="where" aria-haspopup="dialog" onClick={() => setOpen('court')}><span><small>Court</small>{court.name}</span><Next /></button>
      </div>
      <Names four={four} go={setPlace} />
      {wide.value && <Lineup four={four} go={setPlace} />}
      <div class="rows">
        <Chances />
        <div class="ways two" role="group" aria-label="Play or simulate">
          <button type="button" aria-pressed={p.plays} onClick={plays(true)}><Pad /><span><strong>Play</strong><small>{four.includes(YOU) ? 'As yourself' : `You are ${brief(four[mine]!)}`}</small></span></button>
          <button type="button" aria-pressed={!p.plays} onClick={plays(false)}><Eye /><span><strong>Simulate</strong><small>You only watch</small></span></button>
        </div>
        {p.plays && !four.includes(YOU) && (
          <div class="ways who" role="group" aria-label="Who you are">
            {four.map((id, i) => <button type="button" key={id} class={i < 2 ? 'us' : 'them'} aria-pressed={i === mine} onClick={() => { pick.value = { ...p, as: id }; }}><FaceOf id={id} /><span>{brief(id)}</span></button>)}
          </div>
        )}
        <button type="button" class="details" onClick={() => setOpen('details')}>
          <span>Details<small>{[bendsTo(four) ? `Level ${level}` : '', p.plays ? TACTIC_TEXT[p.tactic].name : '', 'stats and traits'].filter(Boolean).join(', ').replace(/^s/, 'S')}</small></span><Next />
        </button>
        <button type="button" class="play" onClick={start}>{p.plays ? (sure && inTheWay() ? inTheWay() : 'Walk on court') : 'Simulate the match'}</button>
      </div>
      {open === 'court' && <CourtSlip close={() => setOpen(null)} />}
      {open === 'details' && <Details four={four} close={() => setOpen(null)} look={() => setOpen('players')} />}
      {open === 'players' && (
        <PlayersSlip people={people} change={change} close={() => setOpen(null)}
          usual={Object.keys(p.changed).length ? () => { pick.value = { ...p, changed: {} }; } : undefined} />
      )}
    </div>
  );
}
