/** Who plays in one of the four places: one player at a time, big on court. Swipe, tap a face below, or type a name. Whoever usually plays with the other one of the pair comes first. */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { LAYER } from '../app/back.ts';
import { TAB_NAMES, calledIn, matesOf, peopleIn, sizeOf, tabOf, tabs, wholeNameOf, type Tab } from '../app/find.ts';
import { knownBy } from '../app/people.ts';
import { faceFor, waitWithFaces, wantFaces } from '../app/portraits.ts';
import { low, wide } from '../app/shape.ts';
import { closeSpotlight, lightOut, lightUp, openSpotlight } from '../app/spotlight.ts';
import { candidate, choose, fourNow, friendlyLevel, putIn, theDirector } from '../app/state.ts';
import { threeOf } from '../data/stats.ts';
import { knownFor } from '../data/traits.ts';
import { YOU, type Four } from '../match/friendly.ts';
import { CROWN } from '../view/director.ts';
import { useBack } from './back.ts';
import { Back, Close, Find, Link, Next } from './icons.tsx';

/** Share of the width that a finger goes for the next one, of at most so many pixels, and how fast a shorter swipe has to be, in pixels per millisecond. */
const FAR = 0.22;
const WIDEST = 560;
const FAST = 0.35;
/** So many faces on both sides of the one in the middle are made ready. */
const AROUND = 7;

/** Somebody's face. */
export function FaceOf({ id }: { id: string }) {
  const background = faceFor(id).value;
  return <i class="face" style={background ? { background } : {}}>{background ? '' : calledIn(id)[0]}</i>;
}

/** "You" is somebody else in a sentence. */
const inWords = (id: string): string => (id === YOU ? 'you' : calledIn(id));
/** On a button the letter of a last name only takes room: the whole name is right above it. */
export const brief = (id: string): string => calledIn(id).replace(/ \p{L}\.$/u, '');

/** How good somebody from a group is, in the words of that group. */
export function standingOf(id: string): string | undefined {
  const known = knownBy(id);
  return known && (known.rank ? `World No. ${known.rank}` : `Rating ${known.rating.toFixed(1)}`);
}

/** Who there is to see: whoever belongs with the partner first. `now` is who stands there, when I came for that one. */
function listFor(tab: Tab, query: string, four: Four, place: number, now: string | undefined): { list: string[]; all: number } {
  const mate = four[place ^ 1]!;
  const { list, all } = peopleIn(tab, { query, not: mate, beside: mate === YOU ? undefined : mate, level: friendlyLevel() });
  if (query.trim()) return { list, all };
  const front = [now, ...matesOf(mate).map((m) => m.id)].filter((id): id is string => id !== undefined && id !== mate && tabOf(id) === tab);
  return { list: [...new Set([...front, ...list])], all };
}

function Steps({ four, place, go }: { four: Four; place: number; go: (place: number) => void }) {
  return (
    <div class="steps" role="group" aria-label="Places">
      {four.map((id, i) => (
        <button type="button" key={i} class={i < 2 ? 'us' : 'them'} aria-pressed={i === place} onClick={() => go(i)}><FaceOf id={id} /><span>{calledIn(id)}</span></button>
      ))}
    </div>
  );
}

/** The faces of everybody in the list, with the one that is looked at in the middle. */
function Strip({ list, at, go, more }: { list: readonly string[]; at: number; go: (i: number) => void; more: number }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current?.children[at] as HTMLElement | undefined;
    const { clientWidth, clientHeight } = box.current!;
    if (el) box.current!.scrollTo({ left: el.offsetLeft - (clientWidth - el.offsetWidth) / 2, top: el.offsetTop - (clientHeight - el.offsetHeight) / 2, behavior: 'smooth' });
  }, [at, list]);
  useEffect(() => {
    // From the middle outwards.
    wantFaces(list.map((id, i) => ({ id, off: Math.abs(i - at) })).filter((x) => x.off <= AROUND).sort((a, b) => a.off - b.off).map((x) => x.id));
  }, [at, list]);
  const looksAt = (): void => {
    const el = box.current!;
    // Whoever is in sight, and who is next. In a wide window they stand in rows.
    const near = (at: number, from: number, size: number): boolean => at > from - 260 && at < from + size + 200;
    waitWithFaces(200);
    wantFaces(list.filter((_, i) => {
      const { offsetLeft, offsetTop } = el.children[i] as HTMLElement;
      return near(offsetLeft, el.scrollLeft, el.clientWidth) && near(offsetTop, el.scrollTop, el.clientHeight);
    }));
  };
  useEffect(() => { if (wide.value) looksAt(); }, [list, wide.value]);
  return (
    <div class="strip-of-faces" ref={box} onScroll={looksAt}>
      {list.map((id, i) => <button type="button" key={id} aria-pressed={i === at} aria-label={wholeNameOf(id)} onClick={() => go(i)}><FaceOf id={id} /><span>{calledIn(id)}</span></button>)}
      {more > 0 && <p>And {more.toLocaleString('en')} more. Type a name.</p>}
    </div>
  );
}

/** The room that a keyboard leaves. */
function useRoom(on: boolean): number {
  const [under, setUnder] = useState(0);
  useEffect(() => {
    const view = window.visualViewport;
    if (!on || !view) return setUnder(0);
    const look = (): void => setUnder(Math.max(0, Math.round(window.innerHeight - view.height - view.offsetTop)));
    look();
    view.addEventListener('resize', look);
    view.addEventListener('scroll', look);
    return () => {
      view.removeEventListener('resize', look);
      view.removeEventListener('scroll', look);
    };
  }, [on]);
  return under;
}

/** `follows`: somebody has just been chosen for the other place of this pair, so the one who belongs with them comes first. */
export function Spotlight({ start, close }: { start: number; close: () => void }) {
  const [{ place, follows }, setStep] = useState({ place: start, follows: false });
  const [four, setFour] = useState(fourNow);
  const mate = four[place ^ 1]!;
  const now = four[place]!;
  const usual = matesOf(mate);
  const first = (): Tab => tabOf(follows && usual[0] ? usual[0].id : now);
  const [tab, setTab] = useState<Tab>(first);
  /** Whoever was found by name, who stays first in the list. */
  const [found, setFound] = useState<string>();
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const { list, all } = useMemo(() => listFor(tab, query, four, place, found ?? (follows ? undefined : now)), [tab, query, four, place, follows, found]);
  const [at, setAt] = useState(0);
  const i = Math.min(at, list.length - 1);
  const id = list[i];
  const ours = place < 2;
  const name = id === undefined ? '' : calledIn(id);
  const under = useRoom(searching);
  // What a keyboard leaves decides what is there besides the face and the button.
  const left = innerHeight - under;
  const room = !searching ? '' : low.value ? (under ? ' typing' : '') : wide.value || left >= 620 ? '' : left >= 420 ? ' tight' : ' tight tiny';
  const field = useRef<HTMLInputElement>(null);
  // Right after the tap, or a phone keeps its keyboard away.
  useLayoutEffect(() => { if (searching) field.current!.focus(); }, [searching]);

  useLayoutEffect(() => {
    openSpotlight();
    return closeSpotlight;
  }, []);
  useEffect(() => {
    waitWithFaces(700);
    if (id !== undefined) lightUp(id, list[i - 1], list[i + 1], ours, list.slice(i + 2, i + 5));
    else lightOut();
  }, [id, list[i - 1], list[i + 1], ours]);
  // The head is right under the name, however much there is above it.
  const title = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    const { bottom } = title.current!.getBoundingClientRect();
    // In a wide window the name is beside them. When a phone has just been turned, the director only hears of the new height after this.
    theDirector().raise(wide.value ? CROWN - 0.2 : CROWN - bottom / innerHeight);
  }, [searching, under, room, name.length, wide.value]);

  /** How many people in a group have this name. */
  const count = (t: Tab, name: string): number => peopleIn(t, { query: name, not: mate, level: friendlyLevel() }).all;
  const counts = useMemo(() => (query.trim() ? tabs.value.map((t) => count(t, query)) : null), [query, mate, tabs.value]);
  /** Whoever types a name needn't know which group it is in: where nobody here has it, the first group that does comes up. */
  const look = (name: string): void => {
    setQuery(name);
    setAt(0);
    if (name.trim() && !count(tab, name)) setTab(tabs.value.find((t) => count(t, name)) ?? tab);
  };
  const show = (next: Tab): void => { setTab(next); setAt(0); setFound(undefined); };
  const stopSearching = (): void => {
    // Whoever was found stays in the picture.
    setSearching(false);
    setQuery('');
    if (query.trim()) {
      setFound(id);
      setAt(0);
    }
  };
  useBack(searching ? stopSearching : close, LAYER.page);

  /** On to another place, where the picture starts over. */
  const goTo = (to: number, after: boolean, now: Four): void => {
    const [best] = matesOf(now[to ^ 1]!);
    setFour(now);
    setStep({ place: to, follows: after });
    setTab(tabOf(after && best ? best.id : now[to]!));
    setFound(undefined);
    setAt(0);
    setSearching(false);
    setQuery('');
  };
  /** Who would come along, when that isn't the partner already. */
  const [best] = id === undefined ? [] : matesOf(id);
  const along = best && best.id !== mate ? best : undefined;
  const take = (both: boolean): void => {
    if (id === undefined) return;
    let next = putIn(four, place, id);
    const fits = next.four[next.place ^ 1] === best?.id;
    if (both && best) next = { ...next, four: putIn(next.four, next.place ^ 1, best.id).four };
    choose(next.four);
    // Whoever plays with somebody most is the next one to look at. After that, and for whoever has nobody, the pair is complete. So it is with me in it: I chose who plays with me.
    const withMe = id === YOU || next.four[next.place ^ 1] === YOU;
    if (!both && !follows && best && !fits && !withMe) goTo(next.place ^ 1, true, next.four);
    else close();
  };

  // A finger pulls the row along.
  const pull = useRef<{ x: number; at: number } | null>(null);
  const step = (by: number): void => { if (list[i + by] !== undefined) setAt(i + by); };
  // With a keyboard the arrows do the same.
  useEffect(() => {
    const key = (e: KeyboardEvent): void => {
      if (!(e.target instanceof HTMLInputElement) && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) step(e.key === 'ArrowLeft' ? -1 : 1);
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  });
  const drag = {
    onPointerDown: (e: PointerEvent) => { pull.current = { x: e.clientX, at: e.timeStamp }; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); },
    onPointerMove: (e: PointerEvent) => {
      if (!pull.current) return;
      const dx = (e.clientX - pull.current.x) / theDirector().width;
      waitWithFaces(300);
      // Where there is nobody the row gives a little.
      theDirector().pull = dx * (list[i - Math.sign(dx)] === undefined ? 0.25 : 1);
    },
    onPointerUp: (e: PointerEvent) => {
      const from = pull.current;
      pull.current = null;
      theDirector().pull = 0;
      if (!from) return;
      const dx = e.clientX - from.x;
      if (Math.abs(dx) > FAR * Math.min(WIDEST, theDirector().width) || (Math.abs(dx) > 14 && Math.abs(dx) / Math.max(1, e.timeStamp - from.at) > FAST)) step(dx > 0 ? -1 : 1);
    },
    onPointerCancel: () => { pull.current = null; theDirector().pull = 0; },
  };

  const player = id === undefined ? null : candidate(id, ours).player;
  const three = player && threeOf(player);
  const played = id === undefined ? undefined : usual.find((m) => m.id === id);
  const most = played !== undefined && played.id === usual[0]!.id;
  const level = (id !== undefined && standingOf(id)) || 'Any level';
  return (
    <div class={`spotlight${searching ? ' searching' : ''}${room}`} style={{ '--kb': `${under}px` }}>
      <div class="pull" {...drag} />
      <div class="over">
        {searching ? (
          <div class="top">
            <button type="button" class="tool" aria-label="Stop searching" onClick={stopSearching}><Back /></button>
            <label class="find"><Find /><input type="text" ref={field} value={query} placeholder="Find a name" aria-label="Find a name" autoComplete="off" spellcheck={false} enterKeyHint="search"
              onInput={(e) => look(e.currentTarget.value)} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
              <small>{query.trim() ? `${all.toLocaleString('en')} of ${sizeOf(tab).toLocaleString('en')}` : sizeOf(tab).toLocaleString('en')}</small>
              {query && <button type="button" aria-label="Clear" onClick={() => { setQuery(''); setAt(0); }}><Close /></button>}
            </label>
          </div>
        ) : (
          <div class="top">
            <button type="button" class="tool" aria-label="Back to the match" onClick={close}><Back /></button>
            <h1>Who plays with {inWords(mate)}?</h1>
            <button type="button" class="where" onClick={() => setSearching(true)}><Find />Find</button>
          </div>
        )}
        {!searching && <Steps four={four} place={place} go={(to) => goTo(to, false, four)} />}
        <div class="ways groups" role="group" aria-label="Group">
          {tabs.value.map((t, n) => <button type="button" key={t} aria-pressed={t === tab} onClick={() => show(t)}>{TAB_NAMES[t]}{counts && <small>{counts[n]!.toLocaleString('en')}</small>}</button>)}
        </div>
        <h2 ref={title} aria-live="polite" style={{ '--n': Math.max(5, name.length) }}>{name || 'Nobody'}</h2>
      </div>
      {id !== undefined && list[i - 1] !== undefined && <button type="button" class="aside left" aria-label="The one before" onClick={() => step(-1)}><Back /></button>}
      {id !== undefined && list[i + 1] !== undefined && <button type="button" class="aside right" aria-label="The next one" onClick={() => step(1)}><Next /></button>}
      <div class="under">
        {id === undefined || !player || !three ? <p class="about">Nobody in this group has that name.</p> : (
          <>
            {most ? <p class="usual"><Link />{played.times ? `${played.times} matches with ${inWords(mate)}` : `Plays most with ${inWords(mate)}`}</p>
              : along && <p class="about">Mostly with <b>{inWords(along.id)}</b>{along.times ? `, ${along.times} ${along.times === 1 ? 'match' : 'matches'}` : ''}</p>}
            <p class="about">{level}, {player.side} side. <span>{knownFor(player)}</span></p>
            <dl>{(['attack', 'defence', 'speed'] as const).map((k) => <div key={k}><dt>{k[0]!.toUpperCase() + k.slice(1)}</dt><dd>{three[k]}</dd></div>)}</dl>
            <Strip list={list} at={i} go={setAt} more={query.trim() || list.length < all ? all - list.length : 0} />
            <div class="go">
              <button type="button" class="play" onClick={() => take(false)}>Choose {id === YOU ? 'yourself' : brief(id)}</button>
              {along && !follows && <button type="button" class="second" onClick={() => take(true)}>{brief(id)} and {along.id === YOU ? 'you' : brief(along.id)}</button>}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
