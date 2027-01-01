/**
 * The coolest moments of matches between the real pairs of the tour, for the front page. Two pairs play point after point, quickly and unseen, until something
 * happens that is worth a film: a smash that leaves the court, a trick or a dive. Pure, so a helper in the background can do it.
 */
import { COURTS, type CourtId } from '../data/courts.ts';
import type { Known } from '../players/known.ts';
import { Roster, pairOf, playerOf, seated } from '../players/roster.ts';
import { Kind } from '../sim/contact.ts';
import { HALF_LENGTH, teamOf } from '../sim/court.ts';
import { Match, type MatchSetup, type MatchState } from '../sim/match.ts';
import { Rng } from '../sim/rng.ts';
import { playPoint } from './auto.ts';
import { finishOf, type Film, type Stroke } from './film.ts';
import { simOf } from './friendly.ts';
import type { Trick } from './tricks.ts';

/** What somebody does in it. Whoever plays without looking does nothing that a camera could show. */
export type Feat = 'smash' | Exclude<Trick, 'blind'>;

/** One moment: everything that is needed to see that point again, and which stroke of it counts. */
export interface Clip {
  setup: MatchSetup;
  /** The match just before this point. */
  state: MatchState;
  stroke: number;
  feat: Feat;
  /** Where they play. */
  court: CourtId;
}

/** How fast a smash has to be, in metres per second, and from how far from the net: closer to it a camera in front of somebody would stand on the other side of it. */
const FAST = 42;
const ROOM = 1.9;
/** Seconds that the ball has to stay in the air beside the court, or there is nothing to see there. */
const FLIES = 0.45;
/** Whoever wins a point with a trick, or at least gets it back: a mistake isn't cool. */
const works = (film: Film, i: number): boolean => i < film.strokes.length - 1 || film.over!.winner === teamOf(film.strokes[i]!.hitter);

function featOf(film: Film, s: Stroke, i: number): Feat | null {
  if (s.trick) return s.trick !== 'blind' && works(film, i) ? s.trick : null;
  const { out, dead } = s.path;
  if (i < film.strokes.length - 1 || (s.shot !== 'smash' && s.shot !== 'kick') || s.contact.kind !== Kind.Overhead || s.speed < FAST || Math.abs(s.contact.y) < ROOM) return null;
  return finishOf(film) === 'porTres' && out && !out.gate && Math.abs(out.y) < HALF_LENGTH && dead - out.t > FLIES ? 'smash' : null;
}

/** Every stroke of this point that is worth a film. */
export const featsOf = (film: Film): { stroke: number; feat: Feat }[] =>
  film.strokes.flatMap((s, stroke) => {
    const feat = featOf(film, s, stroke);
    return feat ? [{ stroke, feat }] : [];
  });

/** What is said about it: who, what, and for a smash how hard. */
const SAYS: Record<Exclude<Feat, 'smash'>, string> = { back: 'behind the back', under: 'under the leg', tweener: 'between the legs', front: 'between the legs', spin: 'a full spin', dive: 'at full stretch' };
export const saysOf = (feat: Feat, speed: number): string => (feat === 'smash' ? `smash, ${Math.round(speed * 3.6)} km/h` : SAYS[feat]);

/** Moments from one match before two other pairs get their turn, and points after which those get it anyway. */
const CLIPS = 3;
const POINTS = 40;
const ARENAS = COURTS.filter((c) => c.tour).map((c) => c.id);

/** Goes from match to match, and always has another moment. */
export class Scout {
  private readonly rng: Rng;
  /** Everybody who plays with somebody who also plays with them, once per pair. */
  private readonly pairs: readonly { id: string; woman: boolean }[];
  private readonly all: Roster;
  private match: Match | null = null;
  private setup!: MatchSetup;
  private court!: CourtId;
  private points = 0;
  private had: Feat[] = [];
  /** Who played last, and where they have been lately: then it is somebody else's turn. */
  private last: readonly string[] = [];
  private lately: CourtId[] = [];

  constructor(people: readonly Known[], seed: number) {
    this.rng = new Rng(seed);
    this.all = new Roster(people);
    const mates = people.flatMap((k) => {
      const mate = k.partner ? this.all.get(k.partner) : undefined;
      return mate?.partner === k.id ? [{ id: seated(playerOf(k), playerOf(mate)), woman: k.woman === true }] : [];
    });
    this.pairs = mates.filter((p, i) => mates.findIndex((q) => q.id === p.id) === i);
  }

  private begin(): void {
    const first = this.rng.pick(this.pairs.filter((p) => !this.last.includes(p.id)));
    const second = this.rng.pick(this.pairs.filter((p) => p.woman === first.woman && p.id !== first.id));
    this.last = [first.id, second.id];
    const sides = this.last.map((id) => pairOf(id, this.all)!);
    const [a, b] = sides.map(({ players, chemistry }) => ({ players: [simOf(players[0], 0), simOf(players[1], 0)] as [ReturnType<typeof simOf>, ReturnType<typeof simOf>], chemistry, tactic: 'balanced' as const }));
    this.setup = { seed: this.rng.int(2 ** 31), pairs: [a!, b!], serveOrder: [0, 2, 1, 3] };
    this.match = new Match(this.setup);
    this.court = this.rng.pick(ARENAS.filter((c) => !this.lately.includes(c)));
    this.lately = [this.court, ...this.lately].slice(0, 6);
    this.points = 0;
    this.had = [];
  }

  /** The next one. In one match nobody sees the same thing twice. */
  next(): Clip {
    for (;;) {
      if (!this.match || this.match.score.winner !== null || this.points >= POINTS || this.had.length >= CLIPS) this.begin();
      const state = this.match!.save();
      const film = playPoint(this.match!);
      this.points++;
      const found = featsOf(film).filter((q) => !this.had.some((feat) => saysOf(feat, 0) === saysOf(q.feat, 0)));
      if (!found.length) continue;
      // What is rarest goes first: everybody can throw themselves at a ball.
      const { stroke, feat } = found.find((q) => q.feat !== 'dive') ?? found[0]!;
      this.had.push(feat);
      return { setup: this.setup, state, stroke, feat, court: this.court };
    }
  }
}

/** The point of a clip, as the scout saw it. */
export const filmOf = ({ setup, state }: Pick<Clip, 'setup' | 'state'>): Film => playPoint(new Match(setup, state));
