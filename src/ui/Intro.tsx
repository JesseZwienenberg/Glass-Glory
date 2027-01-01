/** What is written over the clip before a match, as on television: the tour, the tournament, who plays. At a club it is a card on the table. */
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { LAYER } from '../app/back.ts';
import type { Clip } from '../app/intro.ts';
import { cameOut } from '../app/taps.ts';
import type { Take } from '../match/intro.ts';
import type { Nation } from '../players/known.ts';
import { PHOTO, type Portrait } from '../view/opening/opening.ts';
import { FLAGS } from '../view/opening/sets.ts';
import { brand, shapeOf, type Brand } from '../view/venues/brands.ts';
import { useBack } from './back.ts';
import { Forward } from './icons.tsx';
import './intro.css';

export function Intro({ clip }: { clip: Clip }) {
  useBack(clip.skip, LAYER.page);
  useLayoutEffect(() => cameOut, []);
  const i = clip.at.value;
  const take = clip.takes[i];
  return (
    <div class={clip.tour ? 'intro in-tour' : 'intro in-club'}>
      {/* A tap anywhere does the same, for whoever is in a hurry. */}
      <button type="button" class="intro-all" aria-hidden="true" tabIndex={-1} onClick={clip.skip} />
      {take && <Words key={i} clip={clip} take={take} />}
      <button type="button" class="intro-skip" onClick={clip.skip}>Skip<Forward /></button>
    </div>
  );
}

function Words({ clip, take }: { clip: Clip; take: Take }) {
  switch (take.sight) {
    case 'sign': return (
      <div class="in-ident">
        <p>Qatar Airways</p>
        <strong>Premier Padel<br />Tour</strong>
      </div>
    );
    case 'place': return clip.tour ? (
      <div class="in-lower">
        <p>{clip.place}</p>
        <Mark id={`event:${clip.place.toUpperCase()}`} />
      </div>
    ) : (
      <div class="in-note">
        <strong>{clip.badge}</strong>
        <p>{clip.place}</p>
      </div>
    );
    case 'board': return <Board clip={clip} take={take} />;
    case 'walk': return <Names clip={clip} seats={clip.walkers.value} />;
    case 'face':
    case 'warms': return <Names clip={clip} seats={[take.seat!]} />;
    case 'photo': return <Photo clip={clip} />;
    default: return null;
  }
}

/** A sign of a tournament or a sponsor, as it is on the boards. */
function Mark({ id }: { id: Brand }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = ref.current!;
    [el.width, el.height] = [640, Math.round(640 / shapeOf(id))];
    brand(el.getContext('2d')!, id, 320, el.height / 2, 640, el.height);
  }, [id]);
  return <canvas ref={ref} role="img" aria-label={id.slice(6)} />;
}

function Flag({ of }: { of: Nation | undefined }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (of) FLAGS[of](ref.current!.getContext('2d')!, 48, 32);
  }, [of]);
  return of ? <canvas class="in-flag" ref={ref} width={48} height={32} aria-hidden="true" /> : null;
}

function Names({ clip, seats }: { clip: Clip; seats: readonly number[] }) {
  return (
    <ul class="in-strap">
      {seats.map((seat) => <li key={seat}><Flag of={clip.nations[seat]} />{clip.names[seat]}</li>)}
    </ul>
  );
}

/** Both pairs, one above the other, with what it is about in between. */
function Board({ clip, take }: { clip: Clip; take: Take }) {
  const taken = clip.portraits.value;
  return (
    <div class={`in-board in-way${take.way}${take.flip ? ' flip' : ''}`}>
      <Pair clip={clip} pair={0} of={taken?.[0]} />
      <div class="in-middle">
        {clip.tour && <small>{clip.kind}</small>}
        <em>{clip.badge}</em>
        <strong>VS</strong>
      </div>
      <Pair clip={clip} pair={1} of={taken?.[1]} />
    </div>
  );
}

function Pair({ clip, pair, of }: { clip: Clip; pair: 0 | 1; of: Portrait | undefined }) {
  const picture = of?.picture;
  // Of the pair below, or on the right, the upper name is the one further to the right.
  const [left, right] = of?.seats ?? [2 * pair, 2 * pair + 1];
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (picture) ref.current!.replaceChildren(picture);
  }, [picture]);
  return (
    <section class={`in-pair in-pair${pair}`}>
      <div class="in-stack">
        <i /><i /><i />
        <div class="in-picture" ref={ref} />
      </div>
      <Names clip={clip} seats={pair ? [right, left] : [left, right]} />
    </section>
  );
}

/** The light of the flash, and for as long as the picture stands still it is a photo. */
function Photo({ clip }: { clip: Clip }) {
  const before = useRef(clip.flashes.peek()).current;
  if (clip.flashes.value === before) return null;
  return (
    <div class="in-photo" style={{ '--holds': `${PHOTO.holds}s` }}>
      <p>{clip.tour ? clip.place : clip.badge}</p>
      <i />
    </div>
  );
}
