/** A point once more, for whoever asked for it: right after it in a match, or from the page after a match. */
import { signal } from '@preact/signals';
import { shotText } from '../data/shots.ts';
import type { Film } from '../match/film.ts';
import { momentName, rerunOf, type Moment } from '../match/replay.ts';
import { endingOf, type Names } from '../match/story.ts';
import type { Director, Watch } from '../view/director.ts';
import { change, settings } from './settings.ts';

/** The words that go with a replay. */
export interface Again {
  /** Empty while nothing special happens. */
  what: string;
  who: string;
  /** There was more of this point before what is shown now. */
  more?: boolean;
}

/** How a replay is watched: who films it, slowly from beginning to end or not, and whether it stands still. */
export interface Watching {
  who: Watch;
  slow: boolean;
  paused: boolean;
  /** It is mine to turn, and I have not done that yet. */
  tip: boolean;
}
export const watching = signal<Watching>({ who: 'film', slow: false, paused: false, tip: false });

/** Changes how the replay on screen is watched. */
export function watchWith(d: Director, o: Partial<Watching>): void {
  watching.value = { ...watching.peek(), ...o };
  const { who, slow, paused } = watching.peek();
  Object.assign(d, { watch: who, slowly: slow, paused });
  d.wake();
}

/** Somebody picks a camera, for this replay and for all that follow. A finger that turns the picture takes over only once: that also happens by accident. */
export function pickCamera(d: Director, who: Watch): void {
  change({ watch: who });
  watchWith(d, { who, tip: who === 'free' });
}

/** Right before a replay, or a row of them: with the camera that I picked. */
export function freshEyes(d: Director): void {
  watchWith(d, { who: settings.peek().watch, slow: false, paused: false, tip: false });
  d.on.takes = () => watchWith(d, { who: 'free', tip: false });
}

/** How far the picture of a replay is raised, as a share of the screen: the words and the button to leave it are at the bottom. */
export const RAISED = 0.05;

/** Shows what was special about a point again, and nothing else. It goes on over and over until whoever watches leaves, or comes by only `once`: then the director says when it has ended. */
export function showMoments(d: Director, film: Film, moments: readonly Moment[], { names }: Names, say: (a: Again) => void, once = false): void {
  d.on.again = (m) => {
    if (m) say({ what: momentName(film, m), who: names[film.strokes[m.stroke]!.hitter]! });
  };
  d.replay(film, moments, RAISED, once);
}

/** Starts it. `whole`: from the serve and not only the end. `say` gets the words. It goes on over and over, until whoever watches leaves. */
export function showAgain(d: Director, film: Film, names: Names, whole: boolean, say: (a: Again) => void): void {
  const what = rerunOf(film, whole);
  const more = what.from > 0;
  const { shout, line } = endingOf(film, names);
  const last = film.strokes.length - 1;
  let [ended, was] = [false, false];
  d.target = null;
  d.marks = null;
  d.on.again = (m, none, end, first) => {
    if (first) [ended, was] = [false, false];
    // How it ended is for the last ball, or for what comes after the last thing from close by. When the other side still got a racket on the deciding ball, that comes first,
    // unless nothing comes after it any more.
    ended ||= end || (m ? m.stroke === last : was);
    was = m !== null && none;
    if (ended) say({ what: m && !m.plain ? momentName(film, m) : shout, who: line, more });
    else if (!m) say({ what: '', who: '', more });
    else {
      const { hitter, shot, contact } = film.strokes[m.stroke]!;
      say({ what: m.plain ? shotText(shot, contact.kind, false, contact.slam).name : momentName(film, m), who: names.names[hitter]!, more });
    }
  };
  d.rerun(film, what, RAISED);
  // It starts right away, however the last one was left.
  if (watching.peek().paused) watchWith(d, { paused: false });
}
