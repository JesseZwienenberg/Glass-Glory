/** What is shown behind the front page: one highlight after the other of the best pairs in the world against each other, filmed like the trailer of an action movie. */
import { batch, signal } from '@preact/signals';
import { bodyOf, dress } from '../data/cast.ts';
import type { CourtId } from '../data/courts.ts';
import { NAME, type Clothes } from '../data/outfits.ts';
import { PROFESSIONALS } from '../data/professionals.ts';
import { looksOf, type Known } from '../players/known.ts';
import { filmOf, pickOf, saysOf, type Clip } from '../match/reel.ts';
import { fetchHeads } from '../view/bodies.ts';
import type { Director } from '../view/director.ts';
import { faceOf } from '../view/faces.ts';
import { isWoman } from '../view/figure.ts';
import { faceThere } from '../view/skin.ts';
import { takesOf } from '../view/trailer.ts';

/** What there is to read next to the highlight: what happens, and who plays. */
export const caption = signal<{ what: string; who: string } | null>(null);
/** Where it is played. Only the front page goes there, every other page has the court from the settings. */
export const arena = signal<CourtId | null>(null);

// ---- Which ones ----------------------------------------------------------------------------

/**
 * Until Jesse is satisfied with the clips, the front page goes through all of them and says which one it is. After that this can go: three of them keep repeating
 * (`PICKS`), others every time, and without a word.
 */
const JUDGING = true;
/** Where it was in the list, so that somebody who comes back sees the rest as well. */
const PLACE = 'glass-glory-clip';
const placeIn = (list: readonly Clip[]): number => {
  try {
    return (Number(localStorage.getItem(PLACE)) || 0) % list.length;
  } catch {
    return 0;
  }
};
const keepPlace = (i: number): void => {
  try {
    localStorage.setItem(PLACE, String(i));
  } catch {
    // Then it starts from the first one again.
  }
};

/** The list is only fetched for the front page. */
const clips = async (): Promise<readonly Clip[]> => (await import('../data/clips.json')).default as unknown as readonly Clip[];

// ---- Who and where -------------------------------------------------------------------------

const KNOWN: ReadonlyMap<string, Known> = new Map(PROFESSIONALS.map((k) => [k.id, k]));
const seatsOf = (c: Clip): Known[] => c.setup.pairs.flatMap((p) => p.players.map((q) => KNOWN.get(q.id)!));
const bodiesOf = (people: readonly Known[]): ReturnType<typeof bodyOf>[] => people.map((k) => bodyOf(k.id, k.first, looksOf(k)));

/** A shirt with the name of whoever wears it on the back, in this colour. */
const named = (clothes: Clothes, ink: string): Clothes => ({ ...clothes, print: { front: [], back: [{ text: NAME, fill: ink, x: 50, y: 30, size: 22, width: 66 }] } });
const ORANGE = named({ shirt: '#ff5a36', trim: '#ffffff', shorts: '#10131b', socks: '#ffffff' }, '#ffffff');
const WHITE = named({ shirt: '#f3f6fb', trim: '#18233f', shorts: '#18233f', socks: '#ffffff' }, '#18233f');
const MINT = named({ shirt: '#2fd6b5', trim: '#0d2b3a', shorts: '#0d2b3a', socks: '#ffffff' }, '#0d2b3a');
const YELLOW = named({ shirt: '#f2d63c', trim: '#17191d', shorts: '#17191d', socks: '#ffffff' }, '#17191d');
/** Bright ones, because the light comes from behind them as often as not, and never two that look alike. */
const KITS: readonly (readonly [Clothes, Clothes])[] = [[ORANGE, WHITE], [WHITE, MINT], [MINT, ORANGE], [YELLOW, WHITE], [WHITE, ORANGE]];

/** Milliseconds that the front page waits for heads that have to be fetched. */
const PATIENCE = 6000;

/** What is ready to be shown: the clip with the heads of everybody in it, and its place in the list. A head that doesn't come is replaced by one that is there. */
interface Ready { clip: Clip; place: number; people: Known[]; film: ReturnType<typeof filmOf> }
async function prepare(clip: Clip, place: number): Promise<Ready> {
  const people = seatsOf(clip);
  await Promise.race([fetchHeads(bodiesOf(people).map((b) => b.face)).catch(() => false), new Promise((done) => setTimeout(done, PATIENCE))]);
  return { clip, place, people, film: filmOf(clip) };
}

// ---- Showing them --------------------------------------------------------------------------

/** Counts how often somebody came to the front page: whatever was on its way for an earlier time is not shown any more. */
let visit = 0;
/** The clip whose people and arena are in the picture, and during which visit they came there. */
let shown = '';

async function show(d: Director, { clip, place, people, film }: Ready, stays: () => boolean): Promise<void> {
  const key = `${place} ${visit}`;
  const s = film.strokes[clip.stroke]!;
  const who = people.map((k) => k.last);
  if (key !== shown) {
    shown = key;
    const kits = KITS[place % KITS.length]!;
    const looks = bodiesOf(people).map((b, i) => ({ ...dress(who[i]!, b, i < 2, kits[i < 2 ? 0 : 1]), wearer: who[i]! }));
    // It stays dark until everybody has their face and hair: those are pictures, which take a moment.
    d.blackout();
    batch(() => {
      arena.value = clip.court;
      caption.value = null;
    });
    d.cast(looks, people.map((k) => k.leftHanded === true));
    d.evening();
    await Promise.all(looks.map((x) => faceThere(faceOf(x, isWoman(x)))));
    if (!stays()) return;
  }
  if (JUDGING) {
    caption.value = { what: `${place + 1}. ${who[s.hitter]}, ${saysOf(clip.feat, s.speed)}`, who: `${who[0]} & ${who[1]} v ${who[2]} & ${who[3]}` };
    keepPlace(place);
  }
  d.covered = false;
  d.trailer(film, (aspect) => takesOf(film, clip.stroke, clip.feat, aspect, people[s.hitter]!.woman === true, d.still));
}

/** Starts the highlights. They go on until `stays` says that the front page isn't there any more. */
export function attract(d: Director, stays: () => boolean): void {
  const mine = ++visit;
  const here = (): boolean => mine === visit && stays();
  d.on = { ...d.on, freeze: undefined, over: undefined, drag: undefined, again: undefined, end: undefined };
  d.setTags([]);
  d.blackout();
  caption.value = null;
  arena.value = null;
  void (async () => {
    const list = await clips();
    const order = JUDGING ? list.map((_, i) => i) : pickOf(list.length, Math.random);
    let turn = JUDGING ? placeIn(list) : 0;
    const following = async (): Promise<Ready | null> => {
      // A clip that can't be played any more, or has somebody in it who isn't on the tour any more, is left out.
      for (let i = 0; i < order.length; i++) {
        const place = order[turn++ % order.length]!;
        const ready = await prepare(list[place]!, place).catch(() => null);
        if (ready) return ready;
      }
      return null;
    };
    let coming = following();
    const next = async (): Promise<void> => {
      const ready = await coming;
      if (!here() || !ready) return;
      d.on.end = () => void next();
      // The next one gets ready while this one plays.
      coming = following();
      await show(d, ready, here);
    };
    await next();
  })();
}
