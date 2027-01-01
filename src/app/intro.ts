/** The clip before a match: what is in it, where it is now, and how to leave it. `src/match/intro.ts` puts it together, and the director films it. */
import { signal, type ReadonlySignal } from '@preact/signals';
import { boom, chink, shutter, tune, whoosh } from '../audio/intro.ts';
import { crowd } from '../audio/sound.ts';
import { courtFor, courtOf } from '../data/courts.ts';
import { introFor, nameOf, roundFor, type Take } from '../match/intro.ts';
import type { Nation } from '../players/known.ts';
import type { MatchSetup } from '../sim/match.ts';
import type { Director } from '../view/director.ts';
import type { Portrait } from '../view/opening/opening.ts';
import { isWoman, type Look } from '../view/figure.ts';
import { callThem, knownBy } from './people.ts';
import { settings } from './settings.ts';
import { song } from './song.ts';

export interface Clip {
  /** On an arena of the tour, and not at a club. */
  tour: boolean;
  /** The tournament, or the club. */
  place: string;
  /** What this match is called, and who plays in it: "Men's" for example. */
  badge: string;
  kind: string;
  /** Seat by seat. */
  names: readonly string[];
  nations: readonly (Nation | undefined)[];
  takes: readonly Take[];
  /** Which one is on now, and -1 before the first one. */
  at: ReadonlySignal<number>;
  portraits: ReadonlySignal<readonly [Portrait, Portrait] | null>;
  /** Who walks in now, from left to right. */
  walkers: ReadonlySignal<readonly number[]>;
  /** So many photos have been taken. */
  flashes: ReadonlySignal<number>;
  skip: () => void;
}

/** The one that is on, if any. */
export const intro = signal<Clip | null>(null);
/** Whoever drives the picture from outside wants a match at once, or to see these takes. */
export const showsIntros: { on: boolean; takes: readonly Take[] | null } = { on: true, takes: null };

/** What came last time. */
let last = '';
/** Leaves it, without going on with what would come after it. */
let leave: () => void = () => {};
export const endIntro = (): void => leave();

/** Shows one for this match, with whoever is on court already, and then goes on. `title` is for a match that has a name of its own. */
export function introduce(setup: MatchSetup, looks: readonly Look[], director: Director, then: () => void, title?: string): void {
  endIntro();
  if (!showsIntros.on) {
    then();
    return;
  }
  const court = courtOf(courtFor(settings.peek().court, setup.conditions?.indoor ?? true));
  const tour = court.tour ?? false;
  const seed = (Math.random() * 0x7fffffff) | 0;
  const takes = showsIntros.takes ?? introFor({ tour, seed, last });
  last = nameOf(takes);
  const people = setup.pairs.flatMap((p) => p.players);
  const called = callThem(people);
  const names = people.map((p) => called[p.id]!);
  const nations = people.map((p) => knownBy(p.id)?.nation);
  const women = looks.filter(isWoman).length;
  const [at, portraits, flashes, walkers] = [signal(-1), signal<Clip['portraits']['value']>(null), signal(0), signal<readonly number[]>([])];
  /** Somebody in the stands came for one of them: with a flag, if there is one, and otherwise with a name on a banner. "You" is no name. */
  const order = [0, 1, 2, 3].map((i) => (i + seed) % 4);
  const fan = order.find((i) => nations[i]) ?? order.find((i) => names[i] !== 'You')!;
  const music = tune(takes, tour, seed, tour ? song.peek()?.url : null);
  let gone = false;
  const ends = (): boolean => {
    if (gone) return false;
    gone = true;
    music.done();
    intro.value = null;
    leave = () => {};
    return true;
  };
  leave = () => {
    if (ends()) music.stop(0.2);
  };
  const goOn = (): void => {
    if (gone) return;
    director.skip(() => {
      if (ends()) then();
    });
  };
  intro.value = {
    tour, place: court.name, badge: title ?? (tour ? roundFor(seed) : 'Friendly match'), kind: women === 0 ? 'Men’s' : women === looks.length ? 'Women’s' : 'Mixed',
    names, nations, takes, at, portraits, flashes, walkers,
    skip: () => {
      music.stop(0.4);
      goOn();
    },
  };
  director.open({ takes, tour, event: court.name.toUpperCase(), flag: nations[fan] ?? null, cheers: names[fan]!.toUpperCase() }, {
    take: (i, seats) => {
      if (gone) return;
      walkers.value = seats;
      at.value = i;
      const { sight } = takes[i]!;
      // The music has a drum of its own for every cut.
      const played = music.cut(i);
      if (!tour) return;
      if (sight === 'sign') whoosh(1.1);
      else if (!played) boom(sight === 'board' ? 1 : 0.6);
      if (sight === 'board') whoosh(0.5);
      if (sight === 'walk') crowd(true, 1);
      if (sight === 'fans' || sight === 'photo') crowd(true, 0.7);
    },
    portraits: (both) => { portraits.value = both; },
    flash: () => {
      flashes.value++;
      shutter();
    },
    coin: chink,
    end: goOn,
  });
}
