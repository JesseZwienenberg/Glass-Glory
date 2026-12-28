/**
 * The trial evening: the first match of somebody who has never played. Ten points against a pair
 * that nobody has ever lost sleep over, so there is room to learn. Nothing is booked.
 */
import type { SessionSave } from '../match/session.ts';
import type { PreparedMatch } from '../team/day.ts';
import { fieldedPair } from '../team/comfort.ts';
import type { Member } from '../team/types.ts';
import { TRIAL_PAIR } from '../data/cast.ts';
import { Match, type MatchSetup } from '../sim/match.ts';
import { makePlayer } from '../sim/players.ts';
import { hash } from '../sim/rng.ts';
import type { Score } from '../sim/score.ts';
import type { SimPair } from '../sim/types.ts';
import { clubOf, meIn, mySquad } from './clubs.ts';
import { firstName } from './people.ts';
import { ME, type Career } from './types.ts';

/** The trial of a new career, until it has been played or skipped. */
export interface Trial {
  live: SessionSave | null;
}

/** Of Cor and Hennie: hardly anybody is weaker. */
const RATING = 9.9;

/** One super tiebreak against the trial pair. I serve first, so the first decision comes at once. */
export function trialMatch(ours: SimPair, seat: 0 | 1, seed: number): PreparedMatch {
  const [a, b] = TRIAL_PAIR.players.map((p) => makePlayer({ id: p.id, name: p.name, rating: RATING, side: p.side, style: p.style }));
  const setup: MatchSetup = {
    seed, pairs: [ours, { players: [a!, b!], chemistry: TRIAL_PAIR.chemistry, tactic: 'balanced' }],
    serveOrder: seat === 0 ? [0, 2, 1, 3] : [1, 2, 0, 3],
  };
  const state = new Match(setup).save();
  state.score.mode = 'super';
  return { setup, state };
}

/** Whoever plays on the side I don't, and is closest to me in strength. */
export function trialMate(c: Career): Member {
  const me = meIn(c).player;
  const far = (m: Member): number => Math.abs(m.player.rating - me.rating) + (m.player.side === me.side ? 10 : 0);
  return mySquad(c).members.filter((m) => m.player.id !== ME).reduce((a, m) => (far(m) < far(a) ? m : a));
}

export function careerTrial(c: Career): { made: PreparedMatch; seat: 0 | 1 } {
  const mate = trialMate(c).player.id;
  const seat = meIn(c).player.side === 'left' ? 0 : 1;
  const pair = fieldedPair(mySquad(c), { left: seat ? mate : ME, right: seat ? ME : mate, tactic: 'balanced' });
  return { made: trialMatch(pair, seat, hash(c.seed, 331)), seat };
}

/** Closes the trial. Without a score it was skipped. */
export function finishTrial(c: Career, score: Score | null): { career: Career; line: string } {
  const { trial: _, ...career } = c;
  const mate = firstName(trialMate(c).player.name);
  const [cor, hennie] = TRIAL_PAIR.players.map((p) => p.name);
  const club = clubOf(c).squad.name;
  const line = !score ? `${mate} vouches for you, and that is good enough here. Welcome to ${club}.`
    : score.winner === 0 ? `${cor} blames the balls, ${hennie} cuts you a slice of cake. ${mate} has seen enough: you are in. Welcome to ${club}.`
      : `${cor} will be telling this one until the summer. ${mate} saw how you chose your shots and not just the score: you are in. Welcome to ${club}.`;
  return { career, line };
}
