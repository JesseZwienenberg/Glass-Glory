/** A point once more, for whoever asked for it: right after it in a match, or from the page after a match. */
import { shotText } from '../data/shots.ts';
import type { Film } from '../match/film.ts';
import { momentName, rerunOf } from '../match/replay.ts';
import { endingOf, type Names } from '../match/story.ts';
import type { Director } from '../view/director.ts';

/** The words that go with a replay. */
export interface Again {
  /** Empty while nothing special happens. */
  what: string;
  who: string;
  /** There was more of this point before what is shown now. */
  more?: boolean;
}

/** How far the picture of a replay is raised, as a share of the screen: the words are at the bottom. */
export const RAISED = 0.05;

/** Starts it. `whole`: from the serve and not only the end. `say` gets the words, and the director says when it is over (`on.end`). */
export function showAgain(d: Director, film: Film, names: Names, whole: boolean, say: (a: Again) => void, lift = RAISED): void {
  const what = rerunOf(film, whole);
  const more = what.from > 0;
  const { shout, line } = endingOf(film, names);
  const last = film.strokes.length - 1;
  let [ended, was] = [false, false];
  d.target = null;
  d.marks = null;
  d.on.again = (m, none) => {
    // How it ended is for the last ball, or for what comes after the last thing from close by. When the other side still got a racket on the deciding ball, that comes first.
    ended ||= m ? m.stroke === last : was;
    was = m !== null && none;
    if (ended) say({ what: m && !m.plain ? momentName(film, m) : shout, who: line, more });
    else if (!m) say({ what: '', who: '', more });
    else {
      const { hitter, shot, contact } = film.strokes[m.stroke]!;
      say({ what: m.plain ? shotText(shot, contact.kind).name : momentName(film, m), who: names.names[hitter]!, more });
    }
  };
  d.rerun(film, what, lift);
}
