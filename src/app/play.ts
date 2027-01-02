/**
 * Leads one match from the first ball to the handshake: it lets the session play, tells the
 * director what to show, and keeps the numbers the interface draws.
 */
import { batch, signal } from '@preact/signals';
import { Kind, type ContactKind } from '../sim/contact.ts';
import { SERVICE_LINE, facing, teamOf } from '../sim/court.ts';
import { fenceEdge, previewShot, type ShotPreview } from '../sim/preview.ts';
import { BACK, type Shout } from '../sim/formation.ts';
import type { Choice } from '../sim/rally.ts';
import { addPoint, cloneScore, currentServer, type Score } from '../sim/score.ts';
import { isOutside } from '../sim/movement.ts';
import { flewBack, intoNet } from '../sim/shots.ts';
import type { Shot } from '../sim/types.ts';
import { shotLine } from '../content/help.ts';
import { TAP_TEXT, ATTRIBUTE_TEXT, laterText, outThereText, shotText, waitsText } from '../data/shots.ts';
import { standouts, traitName } from '../data/traits.ts';
import { KNOWS_STYLE } from '../team/scouting.ts';
import { riseOf, trace, type Film, type Rise } from '../match/film.ts';
import { coachLine, describe, hurrySays, slowSays, weakSays } from '../match/explain.ts';
import { FLAT, KICK, barOf, buttonOf, dialOf, isSmash, mostBar, punishes, smashTarget, turnBar, withBar } from '../match/smash.ts';
import { asPlayedNow, clampTarget, dialsOn, diveOnly, fromFoot, onlyLob, plainChoice, plainTarget, powerOf, shotsAt, slams, spinOf, usualPower, usualSpin, wayFor, waysOf, withPower, withSpin, type Chance, type Way, type When } from '../match/options.ts';
import { inTheWay, under } from '../match/overhead.ts';
import { blurFor, dangerOf, isSafe, lightOf, newField, newLight, remark, startChoice, takenBy, theirReach, traitsOf } from '../match/read.ts';
import { ELSEWHERE, STANDS_OUT, STOPS, lessonFor, type Extra, type Lesson as Teaching, type Spot, type Stop } from '../match/lessons.ts';
import { signsAtWork, type AtWork } from '../match/signs.ts';
import { windOf, type Wind } from '../match/wind.ts';
import { heightSays, highOf, overNet } from '../match/height.ts';
import { fenceSays, wildOf, wireSpot } from '../match/wire.ts';
import { momentsOf } from '../match/replay.ts';
import { asSeen, type Weighed } from '../match/review.ts';
import type { QuickPoint, Session } from '../match/session.ts';
import { endingOf, montageOf, playedFor, stakesOf, type Names } from '../match/story.ts';
import { toScene } from '../view/space.ts';
import type { Director, Live, Tag, View } from '../view/director.ts';
import type { Stand } from '../view/guide.ts';
import type { Layers } from '../view/overlay.ts';
import { freshEyes, showAgain, showMoments, type Again } from './again.ts';
import { lab } from './lab.ts';
import { TEMPOS, buzz, early, firstTime, settings } from './settings.ts';
import { rising } from './taps.ts';

/** The rally runs while it is `live`. Time only stands still for my `shot`, and to `tell` something new once. After a special point there is a `replay`, and after any other when I ask for it. */
export type Phase = 'wait' | 'montage' | 'stakes' | 'live' | 'tell' | 'shot' | 'ending' | 'replay';

/** What of my calls still holds: the line, that we are going to change sides as soon as there is time for it, or that we have. */
export type Held = 'up' | 'back' | 'swap' | 'swapped';

export interface Decision {
  /** What I can do with the ball at this moment. */
  ways: Way[];
  /** I have picked a shot, so now it is about where and how. */
  picked: boolean;
  /** One that they don't put away, or null when that would say too much. */
  safe: Shot | null;
  /** When I can still take it if I let it go by now. */
  later: When[];
  /** Whether the one off the glass is a ball that flies back over the net by itself. */
  flies: boolean;
  choice: Choice;
  chance: number;
  /** Whether that is less because of the side fence, behind the box. */
  fenced: boolean;
  /** What is wrong with it that the ring doesn't show, or why it is slower than the swing, or an empty string. */
  warning: string;
  /** That it says that one of them has run out of the court for it already: that goes before what there is to learn. */
  ranOut: boolean;
  /** What the side fence may do with it, or an empty string. */
  fence: string;
  /** Whether it may come up higher over the net than I mean it, and why, or an empty string. */
  high: string;
  /** Speed at the racket in m/s, and for a lob the highest point in metres. */
  speed: number;
  height: number;
  /** What it does after the bounce, if it goes as planned. */
  up: Rise;
  /** Are they waiting for a ball on that side? */
  foresee: 'expected' | 'surprise' | null;
  /** My signatures that matter for this ball. */
  signs: AtWork[];
  /** The coach's answer, once it has been asked. */
  advice: Weighed | null;
}

export interface Bar {
  ours: boolean;
  key: boolean;
}

export interface Hooks {
  /** After every decision and every point: the moment to save. */
  changed: () => void;
  /** After a key point, so the analysis can start. */
  played: (key: number) => void;
  /** The match, or the one point of a second try or a puzzle, is over. */
  done: (won: boolean) => void;
  /** The answer to a puzzle. */
  answered?: (choice: Choice) => void;
}

/** The lessons that make sense before a shot has been picked. */
const BEFORE: ReadonlySet<string> = new Set(['shot', 'later', 'lob', 'high', 'mate', 'them', 'wind', 'angle', 'coach', 'turn']);

const foes = [newField(), newField()] as const;
const theirLight = newLight();
/** From this chance on, a way to miss that the circle on the floor doesn't show is worth telling. */
const UNSEEN = 0.03;
/** From here on the red on the net is put in words as well. */
const LOW = [[0.25, 'Low over the net: it often ends up in it.'], [0.1, 'Low over the net: now and then it ends up in it.']] as const;
/** Seconds after a hit that something new is told: long enough to see what it is about. */
const SHOWN = 0.35;
/** Seconds that the lines to where the two of us go stay on the floor. */
const NEWS = 1.1;
/** Seconds of real time that the big word for a swipe is there. */
const SAID = 1.1;
/** How large the place to stand beside the court is, in metres. */
const BESIDE = 0.8;
/** What the place to stand is called, the first few times. */
const STAND_TEXT = { out: 'Run out', net: 'To the net', under: 'Overhead' } as const;
/** How fast a point goes by that I only watch, and that has to be over soon. */
const BRISKLY = 1.25;
/** Seconds of a point that come by once more when I have looked back at the one before it: the last hit is in it when that was not too long ago. */
const RUN_UP = { least: 1, most: 2.5, hit: 0.4 };
/** Seconds that a walk to the next point has to last longer than the shortest one, or a tap doesn't make the serve come sooner. */
const WORTH = 0.2;
/** Parts of a match in which there is nothing to do but look. */
export const LOOKING: ReadonlySet<Phase> = new Set<Phase>(['montage', 'ending', 'replay']);
/** Far from the court, for what is not drawn yet. */
const AWAY = { x: 0, y: -99 };
/** Nothing to aim yet. */
const BLANK: Layers = {
  ellipse: null, box: { x0: -5, x1: 5, y0: 0, y1: 10 }, focus: 'aim', ours: null, foes: null, from: AWAY, me: AWAY, goal: AWAY,
  path: null, landed: 0, incoming: null, come: [0, 0], contact: null, danger: null,
};
const lower = (s: string): string => s[0]!.toLowerCase() + s.slice(1);

/** Something to know, above the button. */
export interface Hint {
  title?: string;
  text: string;
  /** The part of the screen it is about. */
  at?: Spot | undefined;
}

/** The ball I should have played, for a second try from the analysis. */
export interface Lesson {
  better: Choice;
  /** It was my own choice, and it was fine. */
  fine: boolean;
}

/** One ball to think about: after my answer the engine plays the point to its end. */
export interface Quiz {
  title: string;
  /** What to know about myself before I choose. */
  about: string;
}

export class Play {
  readonly phase = signal<Phase>('wait');
  readonly score = signal<Score>(null!);
  readonly server = signal(0);
  readonly stakes = signal<{ title: string; swing: string } | null>(null);
  /** Null when there is none worth a word. It turns around when the ends change. */
  readonly wind = signal<Wind | null>(null);
  readonly caption = signal('');
  readonly shout = signal<{ text: string; good: boolean } | null>(null);
  /** What the replay shows, and who did it. */
  readonly again = signal<Again | null>(null);
  /** There is a point to see once more: the last one that was in the picture, until the ball of the next one is dead. */
  readonly asks = signal(false);
  /** I have looked back in the middle of a point, and it goes on from film time `at`. What comes before that has already happened. `shot`: I was choosing one, and this was the hint with it. */
  readonly resumes = signal<{ at: number; shot: { hint: Hint | null } | null } | null>(null);
  /** Whether the ball is dead in the point that plays itself. */
  readonly dead = signal(false);
  readonly decision = signal<Decision | null>(null);
  /** One thing to know, for somebody who is new here. */
  readonly hint = signal<Hint | null>(null);
  /** This montage is the first one, and says why there are any. */
  readonly why = signal('');
  readonly bars = signal<Bar[]>([]);
  readonly coach = signal<'ready' | 'asking' | 'used'>('ready');
  /** What I called last in this point, and how many calls that makes. */
  readonly said = signal<{ what: Shout; nth: number } | null>(null);
  /** What we do because I called that, until the end of the point or until I call something else. */
  readonly holds = signal<readonly Held[]>([]);
  private shouts = 0;
  /** Seat the ball is flying to while a key point runs, or -1. */
  readonly next = signal(-1);
  /** How many points the montage is about. */
  readonly skipped = signal(0);
  /** What went on before this point, when there was nothing to see. */
  readonly meanwhile = signal('');
  /** The point that the montage shows has been decided: only now the screen may tell who won it. */
  private reveal: (() => void) | null = null;
  /** How hard I hit, from -1 to 1. The slider stays where my thumb leaves it. */
  readonly power = signal(0);
  /** How much spin, on the dial of the shot. */
  readonly spin = signal(0);
  /** Shown once, at the start of my first point: this one is mine. */
  readonly lead = signal(false);
  readonly names: Names;

  readonly session: Session;
  private readonly director: Director;
  private readonly hooks: Hooks;
  /** One point and nothing is saved: a second try from the analysis, or a puzzle. */
  readonly practice: boolean;
  readonly quiz: Quiz | null;
  /** The answer to a puzzle has been given, so the rest may be skipped. */
  readonly given = signal(false);
  private movedTarget = false;
  /** The power is up because a smash stood ready like that, see `punishes`, and not because I put it there. */
  private raised = false;
  /** Where I wanted this ball to go when I let it come on, for the next time that I can hit it. */
  private meant: { ball: string; x: number; y: number } | null = null;
  /** What the game put ready for this ball. */
  private ready: Choice | null = null;
  /** The ball in the air that we have looked at, by the film time of its hit. */
  private seen = NaN;
  /** Where to stand for an overhead on it, or outside the court when that is where it can be reached. */
  private stand: (Stand & { to: 'out' | 'net' | 'under' }) | null = null;
  /** What there is to tell about it, and the film time for that. */
  private news: { id: Stop; at: number } | null = null;
  /** What there was to say at first about this ball. */
  private first: Hint | null = null;
  /** Told as soon as a shot has been picked. */
  private held: Hint | null = null;
  /** What the coach said about this ball. */
  private advice: Weighed | null = null;
  /** The first few times, the open floor also says so in words, and so does the place to stand. */
  private naming = false;
  private calling = false;
  /** The last ball that went to my partner, by the film time of its hit, and whether that is said. */
  private spared = { at: NaN, say: false };
  /** The last point that was in the picture, and whether I have asked for it before the match went on. */
  private seenLast: Film | null = null;
  private wanted = false;
  /** Puts the point that plays itself back on court, from film time `from` on. */
  private passing: ((from: number) => void) | null = null;
  private timers: number[] = [];
  private then: (() => void) | null = null;
  /** What a second try starts from, until it has been used. */
  private lesson: Lesson | null;
  private stopped = false;
  /** Everybody comes from the last point, so there is a walk that I may not want to wait for. */
  private strolls = false;
  /** The lesson on screen, until it has been tried. */
  private lessonNow: Teaching | null = null;
  /** The lesson of this decision. It counts as told once I have decided, so closing the game doesn't lose it. */
  private telling: string | null = null;
  /** The first match of somebody new: the screen starts almost empty, and grows with every lesson. */
  readonly guided: boolean;
  /** What the last montages were about, so they don't repeat themselves. */
  private readonly told: string[] = [];

  constructor(session: Session, names: readonly string[], director: Director, hooks: Hooks, lesson: Lesson | null = null, quiz: Quiz | null = null, guided = false) {
    this.session = session;
    this.director = director;
    this.hooks = hooks;
    this.practice = lesson !== null || quiz !== null;
    this.quiz = quiz;
    this.guided = guided;
    this.lesson = lesson;
    this.names = { me: session.me, names };
    this.score.value = cloneScore(session.score);
    this.server.value = session.over ? 0 : currentServer(session.score);
    this.coach.value = this.practice || session.save.hintUsed ? 'used' : 'ready';
    this.bars.value = session.save.swings.map((s) => ({ ours: s.winner === teamOf(session.me), key: s.key }));
    director.on.freeze = () => this.decide();
    director.on.over = () => this.ending();
    director.on.end = () => this.goOn();
    director.on.drag = (x, y, done) => this.drag(x, y, done);
    director.on.undrag = () => this.undrag();
    // A puzzle is about one ball.
    director.on.swipe = quiz ? undefined : (what) => this.call(what);
    director.on.tap = () => this.hurry();
    director.me = session.me;
    this.ease();
  }

  /** Starts the match, or picks it up where it was left. */
  start(): void {
    if (this.session.rally) {
      this.announce();
      this.stakes.value = this.stakes.peek();
      this.agree();
      // Somebody who comes in halfway needs a ball more to see what is going on.
      this.watch(Math.max(0, (this.session.film!.strokes.at(this.quiz ? -2 : -1)?.at ?? 0) - 0.4));
    } else this.between();
  }

  stop(): void {
    this.stopped = true;
    this.clearTimers();
    this.director.on = { ...this.director.on, freeze: undefined, over: undefined, end: undefined, again: undefined, takes: undefined, drag: undefined, undrag: undefined, swipe: undefined, tap: undefined };
    this.director.target = null;
    this.director.marks = null;
    this.director.invites = false;
    this.director.layers(null);
    this.director.setTags([]);
  }

  /** Whether this part of the screen is there already. */
  shows(extra: Extra): boolean {
    const { seen } = settings.value;
    return !this.guided || (this.telling === extra && !this.waits) || seen.includes(extra);
  }

  /** What is to be explained says nothing true about the shot that I look at now, so it stays for another one, or for another ball. */
  private get waits(): boolean {
    const shot = this.decision.peek()?.choice.shot;
    return this.held !== null && shot !== undefined && !!this.lessonNow?.not?.(shot);
  }

  private later(seconds: number, f: () => void): void {
    this.timers.push(window.setTimeout(() => !this.stopped && f(), seconds * 1000));
  }

  private clearTimers(): void {
    for (const t of this.timers) clearTimeout(t);
    this.timers = [];
  }

  /** Goes on after whatever is only there to look at, but never skips the point itself. A replay waits for this: by itself it starts over. */
  tap(): void {
    if (LOOKING.has(this.phase.value) || this.given.value) this.goOn();
  }

  private goOn(): void {
    const f = this.then;
    if (!f) return;
    this.then = null;
    this.clearTimers();
    f();
  }

  // --- Between key points ------------------------------------------------------------------------

  private between(): void {
    const s = this.session;
    const quick = s.skip();
    this.meanwhile.value = '';
    this.hooks.changed();
    if (quick.length) this.montage(quick);
    else this.keyPoint(true);
  }

  /** Something else comes on court, and nobody could walk there from where they are now. */
  private skipTo(f: () => void): void {
    this.director.skip(() => !this.stopped && f());
  }

  /** Shows what was special about a point again, if anything was, until I go on with the match. */
  private replay(film: Film, goOn: () => void): void {
    if (this.wanted) {
      this.wanted = false;
      this.rerun(film, false, goOn);
      return;
    }
    const moments = momentsOf(film);
    if (!moments.length) {
      goOn();
      return;
    }
    this.skipTo(() => {
      this.director.target = null;
      this.director.marks = null;
      this.phase.value = 'replay';
      this.then = goOn;
      freshEyes(this.director);
      showMoments(this.director, film, moments, this.names, (a) => { this.again.value = a; });
    });
  }

  /** I want to see that again: the point that has just ended, also when everybody walks to the next one already or when that is being played. */
  askAgain(): void {
    const film = this.seenLast;
    const phase = this.phase.peek();
    if (!film || !this.asks.peek() || phase === 'replay' || phase === 'tell' || this.coach.peek() === 'asking') return;
    buzz(6);
    if (phase === 'ending' || (phase === 'montage' && !this.reveal)) {
      this.wanted = true;
      this.goOn();
    } else if (phase !== 'shot' && phase !== 'montage' && this.director.t <= 0) this.rerun(film, false, () => this.walkOn(false));
    else this.lookBack(film, phase);
  }

  /** The point on court waits, down to where the ball hangs and what I had chosen, and goes on when I have seen the one before it. */
  private lookBack(film: Film, phase: Phase): void {
    const { director, then } = this;
    const { t: at, target } = director;
    if (phase === 'stakes') firstTime('yours');
    // Whoever looks back twice in a row is not back where it was yet.
    const resumes = this.resumes.peek() ?? { at, shot: phase === 'shot' ? { hint: this.hint.peek() } : null };
    this.next.value = -1;
    this.hint.value = null;
    director.setTags([]);
    this.rerun(film, false, () => {
      director.target = target;
      this.then = then;
      if (phase === 'montage') {
        this.phase.value = 'montage';
        this.passing!(Math.max(0, at - RUN_UP.least));
        return;
      }
      batch(() => {
        this.said.value = null;
        this.resumes.value = resumes;
        this.phase.value = 'live';
      });
      // With the ring around me, to find myself again.
      director.marks = { stand: null, going: null };
      this.run(Math.max(0, Math.min(resumes.at - RUN_UP.least, Math.max(this.session.since - RUN_UP.hit, resumes.at - RUN_UP.most))), resumes.at);
    }, true);
  }

  /** And all of it, from the serve. */
  fromStart(): void {
    if (this.phase.peek() !== 'replay' || !this.then || !this.again.peek()?.more) return;
    buzz(6);
    this.rerun(this.seenLast!, true, this.then);
  }

  /** Shows the end of a point again, or the `whole` of it, until I go on. `held`: what is on court stands still from now on. */
  private rerun(film: Film, whole: boolean, goOn: () => void, held = false): void {
    this.clearTimers();
    // Until it starts nothing else may.
    this.then = null;
    this.again.value = { what: '', who: '' };
    this.phase.value = 'replay';
    this.director.skip(() => {
      if (this.stopped) return;
      this.then = goOn;
      if (!whole) freshEyes(this.director);
      showAgain(this.director, film, this.names, whole, (a) => { this.again.value = a; });
    }, held);
  }

  /** The points that played themselves. The best of them comes by when it is worth watching, and otherwise the match goes straight on. */
  private montage(points: QuickPoint[]): void {
    const tricks = this.director.daring;
    const { line, look, show, from, about } = montageOf(points, this.names, this.told, tricks);
    this.told.push(...about);
    const over = this.session.over;
    let booked = 0;
    /** Adds what is known by now to the score: the first `n` of these points. */
    const book = (n: number): void => batch(() => {
      for (; booked < n; booked++) {
        const after = points[booked + 1]?.score ?? cloneScore(this.session.score);
        this.score.value = after;
        if (!over || booked < points.length - 1) this.server.value = currentServer(after);
        this.bars.value = [...this.bars.value, { ours: points[booked]!.winner === teamOf(this.session.me), key: false }];
      }
    });
    const goOn = (): void => {
      book(points.length);
      if (over) this.finishMatch();
      else this.keyPoint(show === points.length - 1);
    };
    if (show < 0) {
      this.meanwhile.value = `${playedFor(points.length)}${line && `. ${line}`}`;
      goOn();
      return;
    }
    const why = settings.value.seen.includes('skipped') ? '' : ELSEWHERE.skipped;
    const { film } = points[show]!;
    this.skipTo(() => {
      this.director.target = null;
      this.director.marks = null;
      // Nothing on the screen may tell how this point ends: not the words, and not the score, the serve or the bars either.
      batch(() => {
        this.phase.value = 'montage';
        this.dead.value = false;
        this.stakes.value = null;
        this.shout.value = null;
        this.caption.value = look;
        this.why.value = why;
        this.skipped.value = points.length;
        this.score.value = points[0]!.score;
        this.server.value = points[0]!.server;
        book(show);
      });
      this.passing = (t) => this.director.roll(film, { from: t, speed: BRISKLY, linger: why ? 5 : 1.4, drama: true, tricks });
      this.passing(Math.max(0, film.strokes[from]!.at - 0.3));
      this.reveal = () => {
        this.reveal = null;
        this.dead.value = true;
        this.director.brief = momentsOf(film).length > 0;
        this.caption.value = `${endingOf(film, this.names).line}${film.next?.change ? '. You change ends' : ''}`;
        this.askable(film);
        book(show + 1);
      };
      this.then = () => {
        if (why) firstTime('skipped');
        this.meanwhile.value = line;
        // Whoever taps before the ball is dead has seen enough of this point.
        if (this.reveal) goOn();
        else this.replay(film, goOn);
      };
    });
  }

  private announce(): void {
    const s = this.session;
    const server = currentServer(s.score);
    batch(() => {
      this.score.value = cloneScore(s.score);
      this.server.value = server;
      this.stakes.value = stakesOf(s.plan!, s.score, server, s.me);
      // The name of the thing comes later, in a match that has one.
      if (this.guided && s.plan!.why === 'superTiebreak') this.stakes.value = { ...this.stakes.value, title: 'First to ten' };
      this.wind.value = windOf(s.film!.wind, facing(teamOf(s.me)));
      this.caption.value = '';
      this.shout.value = null;
    });
  }

  /** `follows`: the point before this one has just been in the picture. */
  private keyPoint(follows: boolean): void {
    if (follows && this.director.flows) this.opens(true);
    else this.skipTo(() => this.opens(false));
  }

  private opens(follows: boolean): void {
    this.session.begin();
    this.agree();
    this.lead.value = !settings.value.seen.includes('yours');
    this.director.target = null;
    this.hooks.changed();
    this.announce();
    buzz(18);
    this.walkOn(follows);
  }

  /** Seconds before a point in which I can read what is at stake. */
  private get breath(): number {
    return this.lead.value ? 3.6 : this.meanwhile.value ? 2 : 1.4;
  }

  /** Everybody walks to their places, and the server takes a breath, for at least that long. */
  private walkOn(follows: boolean): void {
    this.strolls = follows;
    this.director.target = null;
    const film = this.session.film!;
    const breath = this.director.approach(film, this.breath, follows);
    this.watch(-breath);
    this.phase.value = 'stakes';
    this.later(breath + 0.2, () => {
      firstTime('yours');
      if (this.phase.value === 'stakes') this.phase.value = 'live';
    });
  }

  /** Whoever taps doesn't want to see everybody walk back and somebody bring the ball: the next serve comes right away. */
  private hurry(): void {
    if (this.phase.peek() !== 'stakes' || !this.strolls || this.director.t > -this.breath - WORTH) return;
    this.strolls = false;
    buzz(6);
    this.clearTimers();
    this.skipTo(() => this.walkOn(false));
  }

  /** The rally runs, until I can hit the ball or the point is over. */
  private watch(from?: number): void {
    this.then = null;
    this.said.value = null;
    this.resumes.value = null;
    this.phase.value = 'live';
    this.run(from);
    this.look();
  }

  private run(from?: number, opens = 0): void {
    this.director.roll(this.session.film!, { ...(from === undefined ? {} : { from }), opens, live: this.clock, speed: this.quiz ? 1 : TEMPOS[settings.value.tempo].speed, drama: true, linger: 1.5 });
  }

  // --- While it runs -----------------------------------------------------------------------------

  /** What the director's clock has to know. */
  private readonly clock: Live = ((play: Play): Live => ({
    get due() {
      const back = play.resumes.peek();
      return back?.shot ? back.at : Math.min(play.session.due, play.news?.at ?? Infinity);
    },
    get pause() {
      const back = play.resumes.peek();
      if (back?.shot) return back.at;
      const { pause } = play.session;
      return play.news ? Math.min(play.news.at, pause ?? Infinity) : pause;
    },
    tick: (t) => play.tick(t),
    drive: (t) => play.drive(t),
  }))(this);

  private tick(t: number): boolean {
    if (this.resumes.peek()?.shot) return true;
    const s = this.session;
    if (this.news && t >= this.news.at && t < s.due) return true;
    const stop = s.tick(t);
    this.agree();
    this.look();
    return stop;
  }

  /** I swipe: up, back or swap. Returns whether that counts, because then the finger has done its work. */
  private call(what: Shout): boolean {
    const phase = this.phase.peek();
    // Before the serve as well, as a plan for the point.
    if (this.resumes.peek() || (phase !== 'live' && phase !== 'stakes' && this.telling !== 'swipe')) return false;
    // It has just been explained, and here it is.
    if (phase === 'tell') this.confirm();
    if (!this.session.call(this.director.t, what)) return false;
    buzz(12);
    firstTime('swipe');
    this.news = null;
    const nth = ++this.shouts;
    batch(() => {
      this.said.value = { what, nth };
      this.agree();
    });
    this.later(SAID, () => {
      if (this.said.peek()?.nth === nth) this.said.value = null;
    });
    // Also for whoever closes the game before the next hit.
    this.hooks.changed();
    return true;
  }

  private agree(): void {
    const { line, crossed, waits } = this.session.agreed;
    const now: Held[] = line === null ? [] : [line === BACK ? 'back' : 'up'];
    if (waits) now.push('swap');
    else if (crossed) now.push('swapped');
    if (now.join() !== this.holds.peek().join()) this.holds.value = now;
  }

  /** The clock is about to go on. */
  private drive(t: number): void {
    const back = this.resumes.peek();
    if (back) {
      if (back.shot || t < back.at) return;
      this.resumes.value = null;
      this.look();
    }
    const s = this.session;
    // It is nobody's ball any more as soon as everybody sees that it flies far out.
    if ((this.stand ? t > this.stand.at : s.guards(t)) || (this.next.peek() >= 0 && s.taker < 0 && s.chaser(t) < 0)) this.look();
    const going = s.going(t);
    this.director.marks = { stand: this.stand, going: going && t - going.since < NEWS ? going : null };
  }

  /** Looks again at the ball that is in the air: whose it is, and whether it is one to run under. */
  private look(): void {
    const s = this.session;
    const { taker } = s;
    // Whose ball it is, also when it is going out: the word on screen should not be the first to know.
    const whose = Math.max(taker, s.chaser(this.director.t));
    let now = this.phase.peek() === 'live' && this.director.t >= s.since && teamOf(whose) === teamOf(s.me) ? whose : -1;
    // That one is for my partner is only news at first, or when they come over to my side for it.
    if (now === s.mate) {
      if (this.spared.at !== s.since) this.spared = { at: s.since, say: s.comesOver || early('mates', 4) };
      if (!this.spared.say) now = -1;
    }
    if (this.next.peek() !== now) this.next.value = now;
    if (s.moment().kind === 'done') {
      if (!this.practice) s.settle();
      this.then ??= () => this.finishPoint();
    }
    const stroke = s.film!.strokes.at(-1);
    const mine = taker === s.me && stroke && !s.rally!.contacts[Kind.Serve]!.ok;
    const [first] = mine ? s.chances() : [];
    const out = first?.when === 'outside' ? first.best : null;
    // Their smash flies back to them, and I have to be there before it does.
    const net = first && flewBack(first.best) ? first.best : null;
    // Also for a lob that is on its way out: without the circle everybody would know.
    const above = mine || s.chaser(this.director.t) === s.me;
    // One of them is out of the court for our ball, and I am the one to wait at the net.
    const post = s.guards(this.director.t);
    const spot = out ? { x: out.x, y: out.y, r: BESIDE, t: out.t } : post ? { x: post.x, y: post.y, r: BESIDE, t: stroke!.at - s.since } : net ? inTheWay(net, s.me) : above && stroke ? under(s.rally!, stroke, s.me, this.director.t - s.since) : null;
    if (this.seen !== s.since) this.calling = false;
    if (spot && !this.stand && !this.calling) this.calling = early(out || post?.out ? 'runOut' : net || post ? 'toNet' : 'stand', 6);
    this.stand = spot && { ...spot, at: s.since + spot.t, to: out || post?.out ? 'out' : net || post ? 'net' : 'under' };
    if (this.seen !== s.since) {
      this.seen = s.since;
      this.hooks.changed();
      this.news = null;
      const id = this.newsOf();
      if (id && !this.practice && !settings.value.seen.includes(id) && (!this.guided || STOPS[id].after.every((x) => settings.value.seen.includes(x)))) this.news = { id, at: s.since + SHOWN };
      this.ease();
    }
    if (this.phase.peek() === 'live') this.nameStand();
  }

  /** What there is to tell about the ball that has just been hit, to somebody who has not heard it yet. */
  private newsOf(): Stop | null {
    const s = this.session;
    return s.taker >= 0 && teamOf(s.taker) !== teamOf(s.me) ? 'swipe' : null;
  }

  /** The word next to the place to stand. */
  private nameStand(): void {
    this.director.setTags(this.stand && this.calling ? [{ at: toScene(this.stand.x, this.stand.y), text: STAND_TEXT[this.stand.to], tone: 'target', size: this.stand.r }] : [], true);
  }

  private ending(): void {
    if (this.phase.value === 'montage') this.reveal?.();
    if (this.phase.value !== 'live' && this.phase.value !== 'stakes') return;
    this.next.value = -1;
    const film = this.session.film!;
    const { shout, line } = endingOf(film, this.names);
    const won = film.over!.winner === teamOf(this.session.me);
    const after = addPoint(cloneScore(this.session.score), film.over!.winner);
    batch(() => {
      this.phase.value = 'ending';
      this.shout.value = { text: shout, good: won };
      this.caption.value = `${line}.${film.strokes.some((x) => x.hitter === this.session.me) ? '' : ' The ball never came to you.'}${film.next?.change ? ' You change ends.' : ''}`;
      if (!this.practice) {
        this.score.value = after;
        this.bars.value = [...this.bars.value, { ours: won, key: true }];
        this.director.brief = momentsOf(film).length > 0;
        this.askable(film);
      }
    });
    buzz(won ? [14, 50, 24] : 30);
  }

  private askable(film: Film): void {
    this.seenLast = film;
    this.asks.value = true;
  }

  private finishPoint(): void {
    const film = this.session.film!;
    const won = film.over!.winner === teamOf(this.session.me);
    if (this.practice) {
      this.hooks.done(won);
      return;
    }
    // Skipped before the ball was dead: the score still has to follow.
    if (this.phase.value === 'live') this.ending();
    this.session.finish();
    // The film runs on for a moment while the picture goes dark, and nothing about this ball is worth looking at again.
    this.stand = null;
    this.news = null;
    this.hooks.played(this.session.save.keys.length - 1);
    this.hooks.changed();
    this.replay(film, () => {
      if (this.session.over) this.finishMatch();
      else this.between();
    });
  }

  private finishMatch(): void {
    this.hooks.changed();
    this.hooks.done(this.session.score.winner === teamOf(this.session.me));
  }

  // --- Deciding ----------------------------------------------------------------------------------

  /** The first few times, the open floor also says so in words. */
  private name(shows: boolean): void {
    this.naming = shows && early('floor', 6);
  }

  /** Time stands still. */
  private decide(): void {
    // I have just asked for the last point again, and this one waits.
    if (this.phase.peek() === 'replay') return;
    rising();
    const back = this.resumes.peek();
    if (back?.shot) this.chooseOn(back.shot.hint);
    else if (this.session.moment().kind === 'shot') this.choose();
    else if (this.news) this.tell(this.news.id);
  }

  /** Something new, told once while the ball hangs in the air. */
  private tell(id: Stop): void {
    this.news = null;
    batch(() => {
      this.telling = id;
      this.hint.value = { title: STOPS[id].title, text: STOPS[id].text };
      this.phase.value = 'tell';
    });
    this.director.invites = id === 'swipe';
  }

  /** I let the ball go by, and take it at `when`. */
  letGo(when: When): void {
    if (this.phase.value !== 'shot') return;
    buzz(6);
    const { tx, ty } = this.decision.peek()!.choice;
    this.meant = this.movedTarget ? { ball: this.ball, x: tx, y: ty } : null;
    this.session.letGo(when);
    // Only then: for somebody new it can take the later chances away.
    this.learned();
    this.clear();
    this.watch();
  }

  // --- The shot ----------------------------------------------------------------------------------

  private lessonHint(): Hint | null {
    const { lesson } = this;
    if (!lesson) return null;
    const { better, fine } = lesson;
    const wait = this.waitFor(better.contact);
    const what = `${fine ? 'What you played' : 'The better choice'}: ${lower(describe(better, teamOf(this.session.me), this.names))}.`;
    return { text: wait ? `${wait} first. ${what}` : `${what} Play it, or try your own.` };
  }

  /** What to do first for a way to take the ball that only comes later, or null when it is there now. */
  private waitFor(contact: ContactKind): string | null {
    if (contact === Kind.Serve) return null;
    const [now, ...rest] = this.session.chances();
    const has = (c: Chance | undefined): boolean => c !== undefined && c.ways.some((w) => w.kind === contact);
    const later = has(now) ? undefined : rest.find(has);
    return later ? laterText(later.when, flewBack(later.best)).name : null;
  }

  /** I can hit the ball: what do I play? */
  private choose(): void {
    const s = this.session;
    const r = s.rally!;
    const serve = r.contacts[Kind.Serve]!.ok;
    const [now, ...rest] = serve ? [] : s.chances();
    const ways = now ? now.ways.filter((w) => w.contact.t >= now.from) : waysOf(r);
    const hint = this.lessonHint();
    const better = this.lesson?.better;
    const mine = better && ways.some((w) => w.kind === better.contact) ? asPlayedNow(better) : null;
    this.movedTarget = mine !== null;
    // Where I go afterwards is up to me when the ball is on its way.
    // Somebody new has to see once what an easy ball for them looks like: that lesson needs one.
    const start = this.guided && !settings.value.seen.includes('danger') ? plainChoice : startChoice;
    const choice = { ...(mine ?? start(r, ways.map((w) => w.contact))), px: NaN, py: NaN };
    this.ready = choice;
    this.raised = !mine && isSmash(choice.shot) && powerOf(choice) !== 0;
    this.hooks.changed();
    batch(() => {
      this.next.value = -1;
      // Only the ring around my feet: that says which one I am.
      this.director.marks = { stand: null, going: null };
      this.power.value = powerOf(choice);
      this.spin.value = dialOf(choice);
      this.decision.value = { ways, picked: false, safe: this.quiz || mine || start !== startChoice || !isSafe(r, choice) ? null : buttonOf(choice.shot), later: [], flies: false, choice, chance: 0, fenced: false, warning: '', ranOut: false, fence: '', high: '', speed: 0, height: 0, up: { at: 'bounce', z: 0 }, foresee: null, signs: [], advice: this.advice };
      this.phase.value = 'shot';
      this.telling = null;
      // Why there is nothing to choose goes before what there is to learn.
      const lesson = (this.practice && !this.quiz) || onlyLob(ways, choice.contact) || diveOnly(ways) ? null : this.teach(ways, choice, rest.some((c) => c.when !== 'outside'));
      const later = this.shows('later') ? rest.map((c) => c.when) : [];
      const only = shotsAt(ways).length + later.length < 2;
      // The very first ball is about aiming, and a second try starts from the better shot.
      const picked = serve || only || mine !== null || this.telling === 'aim';
      this.held = null;
      this.hint.value = hint ?? lesson;
      // What is about aiming can wait until there is something to aim.
      if (!picked && !hint && !BEFORE.has(this.telling ?? '')) [this.held, this.hint.value] = [lesson, null];
      this.first = this.hint.peek();
      this.decision.value = { ...this.decision.peek()!, picked, later, flies: rest.some((c) => flewBack(c.best)) };
    });
    // After the lesson, because that may be the one that brings the light.
    this.name(this.shows('open'));
    this.consider(choice);
    const { meant } = this;
    this.meant = null;
    if (meant?.ball === this.ball && !mine) this.drag(meant.x, meant.y, false);
  }

  /** I am back at the shot that I was choosing, with everything as I left it. */
  private chooseOn(hint: Hint | null): void {
    this.resumes.value = null;
    batch(() => {
      this.director.marks = { stand: null, going: null };
      this.hint.value = hint;
      this.phase.value = 'shot';
    });
    this.consider(this.decision.peek()!.choice);
  }

  /** Which ball of the match this is. */
  private get ball(): string {
    return `${this.session.save.keys.length} ${this.session.rally!.shots}`;
  }

  /** The next thing to know, if there is one that goes with this ball. */
  private teach(ways: Way[], choice: Choice, later: boolean): Hint | null {
    const { seen } = settings.value;
    const l = lessonFor({ rally: this.session.rally!, ways, choice, later, quiz: this.quiz !== null }, seen);
    this.lessonNow = l ?? null;
    this.telling = l?.id ?? null;
    return l ? { title: l.title, text: this.fill(l.text), at: l.at } : null;
  }

  private fill(text: string, them = -1): string {
    return text.replace('{mate}', this.names.names[this.session.mate]!).replace('{them}', this.names.names[them] ?? 'Somebody');
  }

  /** Where I look from. A guided match keeps to the clearest view until I can change it. */
  view(): View {
    return this.shows('angle') ? settings.value.view : 'behind';
  }

  /** I did what the lesson was about, so it says what to make of it. */
  private tried(id: string): void {
    const l = this.lessonNow;
    if (l?.id !== id || !l.tried || !this.hint.peek()) return;
    this.lessonNow = null;
    this.hint.value = { title: l.title, text: l.tried };
  }

  /** Works out what a choice looks like and shows it. */
  private consider(choice: Choice): void {
    const s = this.session;
    const r = s.rally!;
    const d = this.decision.peek()!;
    const p = previewShot(r, choice);
    const path = trace(p.flight);
    const light = this.shows('open');
    const take = takenBy(r, choice, p.flight);
    const danger = this.shows('danger') ? dangerOf(take) : '';
    const { lessonNow } = this;
    if (lessonNow?.id === 'danger' && d.picked) this.hint.value = { title: lessonNow.title, text: danger ? this.fill(lessonNow.text, take!.seat) : lessonNow.tried! };
    const serve = choice.shot === 'serve';
    const dir = facing(teamOf(s.me));
    const side = Math.sign(choice.tx);
    const { freeze, incoming, contact } = this.arriving(choice.contact);
    // What they reach does not depend on where I aim, so dragging the target leaves it alone.
    const asked = [s.save.keys.length, r.shots, choice.contact, choice.shot, powerOf(choice), choice.spin].join();
    if (!serve && asked !== this.asked) {
      theirReach(r, choice, foes);
      lightOf(foes[0], foes[1], blurFor(r.ctx.seats[s.me]!), dir, theirLight);
    }
    this.asked = asked;
    const start = r.contacts[choice.contact]!;
    const [wire, wild] = [wireSpot(p.flight), wildOf(p)];
    const [net, high] = [overNet(p.flight), highOf(p)];
    this.director.layers(!d.picked ? {
      ...BLANK, incoming, come: [freeze, contact], beyond: this.seesGlass() ? (incoming?.dead ?? null) : null, contact: start,
      wish: this.movedTarget ? { x: choice.tx, y: choice.ty } : null, mine: this.movedTarget,
    } : {
      ellipse: p.ellipse, mine: this.movedTarget, toNet: intoNet(start, choice.shot),
      box: serve ? { x0: Math.min(0, side * 5), x1: Math.max(0, side * 5), y0: 0, y1: SERVICE_LINE * dir } : { x0: -5, x1: 5, y0: 0, y1: 10 },
      fence: serve ? fenceEdge(r, choice) : null,
      focus: 'aim', ours: null, foes: serve || !light ? null : theirLight.field, from: AWAY, me: AWAY, goal: AWAY,
      path, landed: p.time, onward: !serve && this.shows('spin'), incoming, come: [freeze, contact], beyond: this.seesGlass() ? (incoming?.dead ?? null) : null,
      contact: start,
      danger: danger ? take!.contact : null,
      low: p.net >= UNSEEN ? { ...p.low, often: p.net } : null,
      wild: wire && wild ? { ...wire, far: wild } : null,
      high: net && high ? { ...net, far: high } : null,
    });
    const { flight } = p;
    // Whatever goes up from there is easy for the others, so that is not the news.
    const stretched = start.lunge > 0 ? hurrySays(r, choice) : '';
    /** One of them is out there for this tap already. */
    const ranOut = choice.shot === 'tapout' && !!take && isOutside(r.later[take.seat]?.tx ?? 0);
    this.decision.value = { ...d, choice, chance: p.chanceIn, fenced: p.fence >= UNSEEN, ranOut, warning: intoNet(start, choice.shot) && take ? waitsText(this.names.names[take.seat]!) : ranOut ? outThereText(this.names.names[take!.seat]!) : stretched || (danger ? `${this.names.names[take!.seat]} gets this one out of the air, at ease.` : hurrySays(r, choice) || slowSays(r, choice, p) || (LOW.find(([from]) => p.net >= from)?.[1] ?? weakSays(choice, p))), fence: choice.shot === 'tapout' ? (flight.leftT < Infinity ? TAP_TEXT.out : TAP_TEXT.stays) : fenceSays(r, choice, p, !this.quiz), high: heightSays(start, p), speed: p.speed, height: Math.max(...flight.z.subarray(0, flight.n)), up: riseOf(flight), foresee: light && dialsOn(choice.shot) ? remark(r, choice, take) : null, signs: signsAtWork(r, choice) };
    this.showTags(choice, p);
  }
  private asked = '';

  /** Shows the same choice again: something in the settings changed. */
  refresh(): void {
    if (this.phase.peek() === 'shot') this.consider(this.decision.peek()!.choice);
  }

  /** Whether I see where the ball goes after the glass, also when I don't let it. */
  private readonly seesGlass = (): boolean => this.session.rally!.ctx.seats[this.session.me]!.flair?.path ?? false;

  /** The ball that is on its way to me: its path, where it is now, and when I play it. */
  private arriving(kind: ContactKind): { incoming: Film['strokes'][number]['path'] | null; freeze: number; contact: number } {
    const last = this.session.film!.strokes.at(-1);
    if (!last || kind === Kind.Serve) return { incoming: null, freeze: 0, contact: 0 };
    return { incoming: last.path, freeze: this.director.t - last.at, contact: this.session.rally!.contacts[kind]!.t };
  }

  /** The other three, what they are known for and what else stands out about them, as far as we have found out. It stands in the menu, because names on court are in the way. */
  others(): { seat: number; name: string; us: boolean; traits: string[] }[] {
    const s = this.session;
    const team = teamOf(s.me);
    const { ctx } = s.match;
    return [s.mate, ...[0, 1, 2, 3].filter((seat) => teamOf(seat) !== team)].map((seat) => {
      const us = teamOf(seat) === team;
      const { player } = ctx.seats[seat]!;
      const seen = us || ctx.memory[team].known[(seat % 2) as 0 | 1] >= KNOWS_STYLE;
      const known = seen ? standouts(player).map(traitName) : [];
      const more = traitsOf(ctx, team, seat, STANDS_OUT).slice(0, 3 - known.length).map((t) => ATTRIBUTE_TEXT[t.attribute][t.strong ? 'strong' : 'weak']);
      return { seat, name: this.names.names[seat]!, us, traits: [...known, ...more] };
    });
  }

  /** Words on the court. As few as possible: the ring, the lines and the light have to tell it. */
  private showTags(ch: Choice, { chanceIn, weak, net, fence, ellipse }: ShotPreview): void {
    const tags: Tag[] = [];
    if (!this.decision.peek()!.picked) {
      this.director.setTags(tags);
      return;
    }
    if (settings.peek().numbers) {
      const why = [['fence', fence], ['net', net], ['weak', weak]] as const;
      const note = why.filter(([, p]) => p >= UNSEEN).sort((a, b) => b[1] - a[1]).map(([name, p]) => `${name} ${Math.round(p * 100)}%`).join(', ');
      tags.push({ at: toScene(ch.tx, ch.ty), text: `In ${Math.round(chanceIn * 100)}%`, note, tone: 'target', size: Math.min(1.7, Math.max(ellipse.short, ellipse.long) * 1.6) });
    }
    if (ch.shot !== 'serve') tags.push(...this.floorTag(theirLight, 'open'));
    const advice = this.decision.peek()?.advice;
    if (advice) tags.push({ at: toScene(advice.choice.tx, advice.choice.ty), text: 'Coach', tone: 'note' });
    this.director.setTags(tags);
  }

  /** The word on the biggest open patch, for somebody who is new here. */
  private floorTag({ spot }: typeof theirLight, tone: 'open' | 'weak'): Tag[] {
    return this.naming && spot ? [{ at: toScene(spot.x, spot.y), text: 'Open', tone, size: 0 }] : [];
  }

  private update(o: Partial<Choice>): void {
    this.consider({ ...this.decision.peek()!.choice, ...o });
  }

  pickShot(shot: Shot): void {
    const d = this.decision.peek()!;
    const { ways, choice, picked } = d;
    batch(() => {
      if (!picked) this.decision.value = { ...d, picked: true };
      this.pick(this.ready && shot === buttonOf(this.ready.shot) ? this.ready.contact : wayFor(ways, shot, choice.contact).kind, shot);
      // Whatever was being explained: now I want to know about this shot. Unless it waited for me to pick one, and this is one that it is about.
      if (this.held) {
        if (this.waits) return;
        [this.hint.value, this.held] = [this.hint.peek() ?? this.held, null];
      } else if (this.telling) {
        const { contact } = this.decision.peek()!.choice;
        const foot = fromFoot(ways, shot);
        const slam = slams(ways, shot);
        this.hint.value = { title: shotText(shot, contact, foot, slam).name, text: shotLine(shot, contact, foot, slam) };
      }
    });
  }

  /** Back to the list. */
  unpick(): void {
    const d = this.decision.peek();
    if (!d?.picked) return;
    batch(() => {
      this.decision.value = { ...d, picked: false };
      this.hint.value = this.first;
      this.consider(d.choice);
    });
  }

  private pick(contact: ContactKind, shot: Shot): void {
    const r = this.session.rally!;
    // The power that a shot stood ready with is only for that shot. What I set myself stays.
    const { choice: was } = this.decision.peek()!;
    if (was.shot !== shot && (this.raised ? shot !== 'smash' : powerOf(was) === usualPower(r, was.shot))) this.standReady(usualPower(r, shot));
    const { choice, advice } = this.decision.peek()!;
    const { ready } = this;
    if (shot === 'smash') {
      // As I left it, or as it was ready. Otherwise it starts flat, unless there is time for a hard one or the coach thinks of a kick.
      const from = [choice, ready].find((c) => c && isSmash(c.shot) && c.contact === contact);
      const hard = from === choice || this.movedTarget || powerOf(choice) !== 0 ? null : punishes(r, contact);
      if (hard) {
        this.raised = true;
        this.power.value = powerOf(hard);
        this.spin.value = barOf(hard);
        this.update(hard);
        return;
      }
      const bar = Math.min(from ? barOf(from) : advice?.choice.shot === 'kick' ? KICK : FLAT, mostBar(r, contact));
      const smash = withBar({ ...choice, contact }, bar);
      const [tx, ty] = this.movedTarget ? clampTarget(r, smash.shot, choice.tx, choice.ty, contact) : from ? [from.tx, from.ty] : smashTarget(r, contact, bar);
      this.spin.value = barOf(smash);
      this.update({ ...smash, tx, ty });
      return;
    }
    // The shot that was ready comes with its own target: in the middle it may be a gift to them.
    const [tx, ty] = this.movedTarget ? clampTarget(r, shot, choice.tx, choice.ty, contact)
      : ready?.shot === shot && ready.contact === contact ? [ready.tx, ready.ty] : plainTarget(r, contact, shot);
    // Every shot has its own dial, so this one starts where that shot usually is.
    const spin = shot === choice.shot ? spinOf(choice) : usualSpin(shot, r.contacts[contact]!);
    this.spin.value = spin;
    this.update({ contact, shot, spin, tx, ty });
  }

  private standReady(power: number): void {
    this.raised = false;
    this.power.value = power;
    this.decision.value = { ...this.decision.peek()!, choice: withPower(this.decision.peek()!.choice, power) };
  }

  /** How hard: -1 is soft, 1 is everything I have. */
  setPower(power: number): void {
    this.tried('power');
    this.raised = false;
    this.power.value = power;
    this.update(withPower(this.decision.peek()!.choice, power));
  }

  /** How much spin, on the dial of this shot. */
  setSpin(spin: number): void {
    this.tried('spin');
    const { choice } = this.decision.peek()!;
    const next = isSmash(choice.shot) ? turnBar(this.session.rally!, choice, spin, this.movedTarget) : withSpin(choice, spin);
    this.spin.value = dialOf(next);
    this.update(next);
  }

  private drag(x: number, y: number, done: boolean): void {
    if (this.phase.value !== 'shot') return;
    this.movedTarget = true;
    const { picked, choice: { shot, contact } } = this.decision.peek()!;
    if (done && picked) this.tried(shot === 'serve' ? 'serve' : 'aim');
    // In the list no shot has been picked yet, so there the target may be wherever any of them goes.
    const [tx, ty] = clampTarget(this.session.rally!, picked ? shot : 'ground', x, y, picked ? contact : undefined);
    this.update({ tx, ty });
    if (done) buzz(6);
  }

  /** The target that had just been put down in the list goes away again. */
  private undrag(): void {
    const d = this.decision.peek();
    if (this.phase.value !== 'shot' || !d || d.picked || !this.ready) return;
    this.movedTarget = false;
    this.update({ tx: this.ready.tx, ty: this.ready.ty });
  }

  /** Go on with what is chosen. */
  confirm(): void {
    const s = this.session;
    const phase = this.phase.value;
    if (phase !== 'shot' && phase !== 'tell') return;
    buzz(12);
    this.learned();
    if (phase === 'shot') {
      const { choice } = this.decision.peek()!;
      this.director.target = { x: choice.tx, y: choice.ty, stroke: s.film!.strokes.length };
      s.play(choice);
      this.advice = null;
      this.lesson = null;
      if (this.quiz) {
        s.rest();
        this.given.value = true;
        this.hooks.answered?.(choice);
      }
      if (!this.practice) this.hooks.changed();
    }
    this.clear();
    this.watch();
  }

  /** What was being explained has been read. */
  private learned(): void {
    if (this.telling && !this.held) firstTime(this.telling);
    this.ease();
  }

  /** Until they know a little more, time only stands still for the easiest way to take a ball, but always where the floor says that it will. */
  private ease(): void {
    this.session.simple = this.guided && !this.stand && !settings.value.seen.includes('power');
  }

  /** Takes the questions off the screen. */
  private clear(): void {
    this.director.invites = false;
    batch(() => {
      this.telling = null;
      this.lessonNow = null;
      this.decision.value = null;
      this.hint.value = null;
    });
    this.director.setTags([]);
  }

  /** One hint per match. It takes a moment, because the coach thinks it through. */
  async askCoach(): Promise<void> {
    if (this.coach.value !== 'ready' || this.phase.value !== 'shot') return;
    const s = this.session;
    const asked = this.decision.peek()!.ways;
    this.coach.value = 'asking';
    s.save.hintUsed = true;
    this.hooks.changed();
    const advice = await lab.advise(s.save.setup, s.me, structuredClone(s.save.open!), s.passed);
    if (!advice || this.stopped || this.phase.value !== 'shot' || this.decision.peek()!.ways !== asked) {
      // I played on before the coach was ready, so there is still one to ask.
      this.coach.value = 'ready';
      s.save.hintUsed = false;
      if (!this.stopped) this.hooks.changed();
      return;
    }
    this.coach.value = 'used';
    this.advice = advice;
    const wait = this.waitFor(advice.choice.contact);
    this.caption.value = `${wait ? `${wait}. ` : ''}${coachLine(advice, this.names, asSeen(s.rally!).ctx)}`;
    this.decision.value = { ...this.decision.peek()!, advice };
    this.consider(this.decision.peek()!.choice);
  }
}

