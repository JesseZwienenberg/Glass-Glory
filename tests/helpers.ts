/** A match between made-up players, for tests of what is built on top of the engine. */
import type { MatchSetup } from '../src/sim/match.ts';
import { makePlayer } from '../src/sim/players.ts';
import type { SimPlayer } from '../src/sim/types.ts';
import type { Film } from '../src/match/film.ts';
import { plainChoice } from '../src/match/options.ts';
import { Session, newSave } from '../src/match/session.ts';

/** `plain` is for people without traits. */
export const setupFor = (seed: number, rating = 7.5, plain = false): MatchSetup => {
  const player = (id: string, side: 'left' | 'right'): SimPlayer => makePlayer({ id, name: id.toUpperCase(), rating, side, ...(plain && { traits: null }) });
  return {
    seed,
    pairs: [
      { players: [player('a', 'left'), player('b', 'right')], chemistry: 0.5, tactic: 'balanced' },
      { players: [player('c', 'left'), player('d', 'right')], chemistry: 0.5, tactic: 'balanced' },
    ],
    serveOrder: seed % 2 ? [2, 0, 3, 1] : [0, 2, 1, 3],
  };
};

/** One step of a key point with the choice the game puts ready. False when the point is over. */
export function stepOn(s: Session): boolean {
  const { kind } = s.moment();
  if (kind === 'shot') s.play({ ...plainChoice(s.rally!), px: NaN, py: NaN });
  else s.run();
  return kind !== 'done';
}

/** Plays a match to the end and reports every key point. */
export function playMatch(seed: number, onPoint: (s: Session) => void = () => {}): Session {
  const s = new Session(newSave(setupFor(seed), 0));
  for (;;) {
    s.skip();
    if (s.over) return s;
    s.begin();
    while (stepOn(s));
    onPoint(s);
    s.finish();
  }
}

/** Points of whole matches, one match after the other. */
export function* films(rating: number): Generator<Film> {
  for (let seed = 1; ; seed++) {
    const s = new Session(newSave(setupFor(seed, rating), 0));
    for (;;) {
      for (const p of s.skip()) yield p.film;
      if (s.over) break;
      s.begin();
      while (stepOn(s));
      yield s.film!;
      s.finish();
    }
  }
}
