/**
 * A match that I only watch: the four of a friendly, with the computer in my place as well. Every point comes by from the serve to
 * the last ball, at the speed and from the view that I play with, and one match follows the other until I leave. Something special comes
 * by once more by itself (Jesse, 1 January), and only once, because nobody is there to press a button. Nothing is saved.
 */
import { batch, signal } from '@preact/signals';
import { RIVALS, type Rivals } from '../data/cast.ts';
import { playPoint } from '../match/auto.ts';
import type { Film } from '../match/film.ts';
import { friendly } from '../match/friendly.ts';
import { momentsOf } from '../match/replay.ts';
import { endingOf, stakesOf, type Names } from '../match/story.ts';
import { Match, type MatchSetup, type PointPlan } from '../sim/match.ts';
import { cloneScore, currentServer, type Score } from '../sim/score.ts';
import type { Director } from '../view/director.ts';
import { freshEyes, showAgain, showMoments, watchWith, type Again } from './again.ts';
import { endIntro, introduce } from './intro.ts';
import { pairsFor } from './people.ts';
import { TEMPOS, settings } from './settings.ts';
import { ME, castFor, friendlyLevel, goHome, lastLooks, mateOf, myTraits, namesOf, onlyWhoJoins, pick, rivalsOf, screen, theDirector } from './state.ts';

/** They walk to their places, the ball is in play, the point is over, something special in it comes by once more, or I look at it again for as long as I want. */
export type Stage = 'walk' | 'live' | 'ending' | 'encore' | 'replay';

/** Seconds to stay after a point, and after the last one of a match: long enough to read who has won. */
const LINGER = 1.5;
const LAST = 7;
/** Seconds that the walk to the next point takes at least. */
const BREATH = 1.4;
/** Seconds before the start of a point from which the way through the dark doesn't make the serve come sooner any more. */
const NEARLY = 0.4;
/** Seconds of a point that come by once more after I have looked back at the one before it. */
const RUN_UP = 1;
/** Seconds before the last ball is dead at which I come in when I skip the point that decides the match. */
const FINALE = 1.2;
/** Milliseconds without a tap after which the level that was chosen counts: whoever goes from 8 to 0 passes all the others. */
const SETTLES = 600;

export class Exhibition {
  readonly phase = signal<Stage>('walk');
  readonly score = signal<Score>(null!);
  readonly server = signal(0);
  /** What this point is about when it has a name, such as a set point. */
  readonly about = signal('');
  /** Why it matters, as the plan of the point has it. */
  why: PointPlan['why'] = 'swing';
  readonly shout = signal<{ text: string; good: boolean } | null>(null);
  readonly caption = signal('');
  readonly paused = signal(false);
  /** The words of the replay. */
  readonly again = signal<Again>({ what: '', who: '' });
  /** There is a point to see once more: the last one that ended, until the next one does. */
  readonly asks = signal(false);
  readonly names: Names;

  private readonly match: Match;
  private readonly director: Director;
  /** The match is over and has been looked at long enough. */
  private readonly done: () => void;
  /** The point on court, and whether its score has been told. */
  private film: Film | null = null;
  private told = false;
  /** They come from the last point, so there is a walk that I may not want to wait for. */
  private strolls = false;
  /** The last point that ended. */
  private seen: Film | null = null;
  /** Where a replay goes on when I have seen enough of it. */
  private then: (() => void) | null = null;
  private stopped = false;
  /** It only stands still because of the menu. */
  private held = false;

  constructor(setup: MatchSetup, names: readonly string[], director: Director, done: () => void) {
    this.match = new Match(setup);
    this.names = { me: ME, names };
    this.director = director;
    this.done = done;
    this.score.value = cloneScore(this.match.score);
    this.server.value = currentServer(this.match.score);
  }

  /** Who plays. */
  get setup(): MatchSetup {
    return this.match.setup;
  }

  /** `enter` puts the four on court, once nobody can see that, and `before` shows what there is to see before the first point. */
  start(enter: () => void, before: (then: () => void) => void = (then) => then()): void {
    const { director } = this;
    director.on = {
      ...director.on, freeze: undefined, drag: undefined, undrag: undefined, swipe: undefined,
      next: () => {
        if (this.phase.peek() === 'walk') this.phase.value = 'live';
      },
      over: () => this.ending(),
      end: () => this.goOn(),
    };
    this.cut(() => {
      director.me = ME;
      enter();
      before(() => {
        if (!this.stopped) this.point(false);
      });
    });
  }

  stop(): void {
    this.stopped = true;
    const { director } = this;
    director.on = { ...director.on, next: undefined, over: undefined, end: undefined, again: undefined, takes: undefined };
    director.paused = false;
    director.marks = null;
  }

  /** Something else comes on court, through the dark. */
  private cut(f: () => void, held = false): void {
    this.rest(false);
    this.director.skip(() => {
      if (!this.stopped) f();
    }, held);
  }

  private rest(paused: boolean): void {
    this.paused.value = paused;
    this.director.paused = paused;
    this.director.wake();
  }

  /** `follows`: they walk on from where the last point has left them. */
  private point(follows: boolean): void {
    const { match } = this;
    const { score } = match;
    const server = currentServer(score);
    const plan = match.plan();
    this.why = plan.why;
    batch(() => {
      this.score.value = cloneScore(score);
      this.server.value = server;
      this.about.value = plan.why === 'swing' ? '' : stakesOf(plan, score, server, ME).title;
      this.shout.value = null;
      this.caption.value = '';
    });
    this.told = false;
    this.film = playPoint(match);
    this.walk(follows);
  }

  private walk(follows: boolean): void {
    this.phase.value = 'walk';
    this.strolls = follows;
    this.roll(-this.director.approach(this.film!, BREATH, follows));
  }

  private roll(from: number): void {
    const { director } = this;
    // The ring says which one is my own player, as it does when I play.
    director.marks = { stand: null, going: null };
    director.roll(this.film!, { from, speed: TEMPOS[settings.peek().tempo].speed, drama: true, linger: this.match.over ? LAST : LINGER, mine: true });
    // Every film starts running, also when I asked for a pause while it was still dark.
    this.rest(this.paused.peek());
  }

  private ending(): void {
    if (this.told) return;
    const film = this.film!;
    const { score } = this.match;
    const { shout, line } = endingOf(film, this.names);
    const good = film.over!.winner === 0;
    const last = score.winner !== null;
    batch(() => {
      this.book();
      this.shout.value = { text: last ? (good ? 'Your match' : 'Their match') : shout, good };
      this.caption.value = `${line}.${film.next?.change ? ' You change ends.' : last ? ' The next match starts by itself.' : ''}`;
      this.phase.value = 'ending';
    });
    this.director.brief = momentsOf(film).length > 0;
  }

  /** From now on the score may tell who has won this point. */
  private book(): void {
    const { score } = this.match;
    this.told = true;
    this.seen = this.film;
    this.asks.value = true;
    this.score.value = cloneScore(score);
    if (score.winner === null) this.server.value = currentServer(score);
  }

  private goOn(): void {
    if (this.phase.peek() === 'ending' && momentsOf(this.film!).length) {
      this.encore();
      return;
    }
    if (this.match.over) this.done();
    else if (this.director.flows) this.point(true);
    else this.cut(() => this.point(false));
  }

  /** What was special about this point comes by once more, and then the match goes on. */
  private encore(): void {
    this.cut(() => {
      const { director } = this;
      const film = this.film!;
      freshEyes(director);
      director.on.takes = () => this.stay();
      showMoments(director, film, momentsOf(film), this.names, (a) => { this.again.value = { ...a, more: this.phase.peek() === 'replay' }; }, true);
      this.phase.value = 'encore';
      this.rest(this.paused.peek());
    });
  }

  /** Whoever turns the camera of that wants to have a good look: then it is as if I had asked for it. */
  private stay(): void {
    watchWith(this.director, { who: 'free', tip: false });
    if (this.phase.peek() !== 'encore') return;
    this.director.once = false;
    this.then = () => this.goOn();
    batch(() => {
      this.again.value = { ...this.again.peek(), more: true };
      this.phase.value = 'replay';
    });
  }

  /** Stands still, or goes on. */
  pause(): void {
    if (this.phase.peek() !== 'replay') this.rest(!this.paused.peek());
  }

  /** Stands still for as long as the menu is open, and then goes on, unless it stood still already. */
  hold(on: boolean): void {
    if (on === this.held || (on && (this.paused.peek() || this.phase.peek() === 'replay'))) return;
    this.held = on;
    this.rest(on);
  }

  /** On to the next point: while they still walk to it that is the one they walk to, and whoever asks again goes past it. Of the one that decides the match I still see the end. */
  skip(): void {
    if (this.phase.peek() === 'replay' || !this.film) return;
    if (this.phase.peek() === 'walk' && this.strolls) {
      // There is nothing to read here, so the server stands ready to serve.
      if (this.director.t < -NEARLY) this.cut(() => {
        this.strolls = false;
        this.roll(0);
      });
      else {
        this.strolls = false;
        this.rest(false);
      }
      return;
    }
    if (this.match.over) {
      if (this.told) this.done();
      else this.cut(() => {
        this.phase.value = 'live';
        this.roll(Math.max(0, this.film!.over!.at - FINALE));
      });
      return;
    }
    if (!this.told) this.book();
    this.cut(() => this.point(false));
  }

  /** The last point that ended comes by once more. The one on court waits for it. */
  askAgain(): void {
    if (!this.seen || !this.asks.peek() || this.phase.peek() === 'replay') return;
    const { t } = this.director;
    const ended = this.phase.peek() === 'ending' || this.phase.peek() === 'encore';
    const back = ended ? () => this.goOn() : () => this.cut(() => {
      if (t <= 0) {
        this.walk(false);
        return;
      }
      this.phase.value = 'live';
      this.roll(Math.max(0, t - RUN_UP));
    });
    this.show(false, back);
  }

  /** And all of it, from the serve. */
  fromStart(): void {
    if (this.then && this.again.peek().more) this.show(true, this.then);
  }

  private show(whole: boolean, back: () => void): void {
    // Until it starts there is nothing to leave.
    this.then = null;
    batch(() => {
      this.again.value = { what: '', who: '' };
      this.phase.value = 'replay';
    });
    this.cut(() => {
      this.then = back;
      if (!whole) freshEyes(this.director);
      showAgain(this.director, this.seen!, this.names, whole, (a) => { this.again.value = a; });
    }, true);
  }

  /** Out of the replay, back to the match. */
  leaveReplay(): void {
    const { then } = this;
    this.then = null;
    then?.();
  }
}

/** The match that I watch, if any. */
export const exhibition = signal<Exhibition | null>(null);
/** The level that was chosen here. Until then it is that of a friendly. */
const chosen = signal<number | null>(null);
export const shownLevel = (): number => chosen.value ?? friendlyLevel();
let rivals: Rivals = RIVALS[0]!;
let settles = 0;

/** `again`: the same match with something else about it, so nobody has to be introduced. */
function open(again = false): void {
  clearTimeout(settles);
  endIntro();
  exhibition.peek()?.stop();
  const { tactic, mate, changed } = pick.peek();
  const setup = friendly(rivals, myTraits(), tactic, (Date.now() ^ (Math.random() * 0x7fffffff)) | 0, shownLevel(), changed, mateOf(mate), settings.peek().scoring);
  const e = new Exhibition(setup, namesOf(setup, ME), theDirector(), () => {
    // Somebody else has a turn.
    const pairs = pairsFor(shownLevel());
    rivals = rivalsOf(pairs[(pairs.indexOf(rivals.id) + 1) % pairs.length]!);
    open();
  });
  exhibition.value = e;
  e.start(() => castFor(setup, ME), (then) => (again ? then() : introduce(setup, lastLooks(), theDirector(), then)));
}

/** From the front page: straight on court. */
export function watchMatch(): void {
  onlyWhoJoins();
  rivals = rivalsOf(pick.peek().rivals);
  // The pair from the match sheet when that was chosen there, and otherwise anybody who plays at this level.
  if (!rivals.players.some((p) => p.known)) {
    const pairs = pairsFor(shownLevel());
    rivals = rivalsOf(pairs[Math.floor(Math.random() * pairs.length)]!);
  }
  batch(() => {
    open();
    screen.value = 'watch';
  });
}

/** Everybody plays at this level, in a new match. */
export function watchAt(level: number): void {
  chosen.value = level;
  // Whoever comes from a group doesn't go along to another level: somebody from there takes over.
  if (rivals.players.some((p) => p.known)) rivals = rivalsOf(pairsFor(level).find((id) => rivalsOf(id).players.some((p) => p.known)) ?? RIVALS[0]!.id);
  clearTimeout(settles);
  settles = window.setTimeout(() => open(true), SETTLES);
}

export function leaveExhibition(): void {
  clearTimeout(settles);
  exhibition.peek()?.stop();
  exhibition.value = null;
  goHome();
}
