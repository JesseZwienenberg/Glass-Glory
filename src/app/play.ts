/**
 * Leads one match from the first ball to the handshake: it lets the session play, tells the
 * director what to show, and keeps the numbers the interface draws.
 */
import { batch, signal } from '@preact/signals';
import { Kind, type Contact, type ContactKind } from '../sim/contact.ts';
import { SERVICE_LINE, facing, teamOf } from '../sim/court.ts';
import { previewShot } from '../sim/preview.ts';
import { SPINS } from '../sim/shots.ts';
import type { Choice } from '../sim/rally.ts';
import { addPoint, cloneScore, currentServer, type Score } from '../sim/score.ts';
import type { Shot } from '../sim/types.ts';
import { shotLine } from '../content/help.ts';
import { SHOT_TEXT, TRAIT_TEXT } from '../data/shots.ts';
import { place, rather, riseOf, trace, type Film, type Rise } from '../match/film.ts';
import { coachLine, describe } from '../match/explain.ts';
import { asPlayedNow, chancesOf, clampSpot, clampTarget, lastSteps, linesFor, plainChoice, plainTarget, powerOf, spinOf, wayFor, waysOf, whenOf, withPower, withSpin, type Chance, type Place, type Spot as Stand, type Way, type When } from '../match/options.ts';
import { SHARP, blurFor, dangerOf, lightOf, newField, newLight, remark, standing, startChoice, takenBy, theirReach, traitsOf, type Take } from '../match/read.ts';
import { ELSEWHERE, FIRST, STANDS_OUT, TITLES, lessonFor, type Extra, type Lesson as Teaching, type Spot, type Stop } from '../match/lessons.ts';
import { signsAtWork, type AtWork } from '../match/signs.ts';
import { windOf, type Wind } from '../match/wind.ts';
import { asSeen, type Weighed } from '../match/review.ts';
import type { QuickPoint, Session } from '../match/session.ts';
import { endingOf, montageOf, stakesOf, type Names } from '../match/story.ts';
import { toScene } from '../view/space.ts';
import type { Director, Tag, View } from '../view/director.ts';
import { lab } from './lab.ts';
import { buzz, early, firstTime, settings } from './settings.ts';

/** Time stands still three times for a ball: `when` to take it, the `shot`, and where to `move` after it (twice). */
export type Phase = 'wait' | 'montage' | 'stakes' | 'live' | 'when' | 'shot' | 'move' | 'ending';

/** The ball comes: take it now, or let it go by for later. */
export interface Timing {
  /** The first moment is now. */
  chances: Chance[];
  picked: When;
  advice: Weighed | null;
}

/** Our ball is on its way to them, and I choose where to go. */
export interface Going {
  /** Just before they hit. */
  last: boolean;
  places: Stand[];
  /** Null when I dragged myself somewhere else. */
  picked: Place | null;
  /** I am still running when they hit. */
  late: boolean;
}

export interface Decision {
  /** What I can do with the ball at this moment. */
  ways: Way[];
  /** I can still let it go by. */
  later: boolean;
  choice: Choice;
  chance: number;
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

const ours = [newField(), newField()] as const;
const foes = [newField(), newField()] as const;
const ourLight = newLight();
const theirLight = newLight();
const TICK = 0.22;
/** Seconds before I can hit the ball that time stands still. */
const LEAD = 0.42;
/** Far from the court, for what is not drawn yet. */
const AWAY = { x: 0, y: -99 };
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
  readonly decision = signal<Decision | null>(null);
  readonly timing = signal<Timing | null>(null);
  readonly going = signal<Going | null>(null);
  /** One thing to know, for somebody who is new here. */
  readonly hint = signal<Hint | null>(null);
  /** This montage is the first one, and says why there are any. */
  readonly why = signal('');
  readonly bars = signal<Bar[]>([]);
  readonly coach = signal<'ready' | 'asking' | 'used'>('ready');
  /** Seat the ball is flying to while a key point runs, or -1. */
  readonly next = signal(-1);
  /** How many points the montage shows. */
  readonly skipped = signal(0);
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
  /** Where I go. */
  private spot: [number, number] = [0, 0];
  /** The moments to take this ball that I let go by. */
  private readonly gone = new Set<When>();
  /** What the coach said about this ball. */
  private advice: Weighed | null = null;
  /** The first few times, the open floor also says so in words. */
  private naming = false;
  private timers: number[] = [];
  private then: (() => void) | null = null;
  /** What a second try starts from, until it has been used. */
  private lesson: Lesson | null;
  private stopped = false;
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
    director.on.drag = (what, x, y, done) => this.drag(what, x, y, done);
    director.on.next = (seat) => {
      this.next.value = this.phase.peek() === 'live' ? seat : -1;
    };
    director.me = session.me;
  }

  /** Starts the match, or picks it up where it was left. */
  start(): void {
    if (this.session.rally) {
      this.announce();
      this.stakes.value = this.stakes.peek();
      const film = this.session.film!;
      // Somebody who comes in halfway needs a ball more to see what is going on.
      this.watch(film, Math.max(0, (film.strokes.at(this.quiz ? -2 : -1)?.at ?? 0) - 0.4));
    } else this.between();
  }

  stop(): void {
    this.stopped = true;
    this.clearTimers();
    this.director.on = { ...this.director.on, freeze: undefined, over: undefined, end: undefined, drag: undefined, next: undefined };
    this.director.target = null;
    this.director.layers(null);
    this.director.setTags([]);
  }

  /** Whether this part of the screen is there already. */
  shows(extra: Extra): boolean {
    const { seen } = settings.value;
    return !this.guided || this.telling === extra || seen.includes(extra) || (extra in FIRST && FIRST[extra as Stop].every((id) => seen.includes(id)));
  }

  private later(seconds: number, f: () => void): void {
    this.timers.push(window.setTimeout(() => !this.stopped && f(), seconds * 1000));
  }

  private clearTimers(): void {
    for (const t of this.timers) clearTimeout(t);
    this.timers = [];
  }

  /** A tap skips whatever is only there to look at, but never the point itself. */
  tap(): void {
    if (this.phase.value === 'montage' || this.phase.value === 'ending' || this.given.value) this.goOn();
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
    this.hooks.changed();
    if (quick.length) this.montage(quick);
    else this.keyPoint();
  }

  private montage(points: QuickPoint[]): void {
    const { line, show, about } = montageOf(points, this.names, this.told);
    this.told.push(about);
    const why = settings.value.seen.includes('skipped') ? '' : ELSEWHERE.skipped;
    const film = points[show]!.film;
    this.director.target = null;
    const over = this.session.over;
    batch(() => {
      this.phase.value = 'montage';
      this.stakes.value = null;
      this.shout.value = null;
      this.caption.value = line;
      this.why.value = why;
      this.skipped.value = points.length;
      this.score.value = points[0]!.score;
      this.server.value = points[0]!.server;
    });
    const from = film.strokes.at(-4)?.at ?? 0;
    this.director.roll(film, { from: Math.max(0, from - 0.3), speed: 1.25, linger: why ? 5 : 1, drama: false });
    const tick = Math.max(0.07, Math.min(TICK, 5 / points.length));
    const book = (i: number): void => {
      const after = points[i + 1]?.score ?? cloneScore(this.session.score);
      batch(() => {
        this.score.value = after;
        this.server.value = this.session.over && i === points.length - 1 ? this.server.value : currentServer(after);
        this.bars.value = [...this.bars.value, { ours: points[i]!.winner === teamOf(this.session.me), key: false }];
      });
    };
    let done = 0;
    points.forEach((_, i) => this.later(0.35 + i * tick, () => {
      book(i);
      done = i + 1;
    }));
    this.then = () => {
      while (done < points.length) book(done++);
      if (why) firstTime('skipped');
      if (over) this.finishMatch();
      else this.keyPoint();
    };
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

  private keyPoint(): void {
    this.session.begin();
    this.lead.value = !settings.value.seen.includes('yours');
    this.director.target = null;
    this.hooks.changed();
    this.announce();
    buzz(18);
    // The server takes a breath, long enough to read what is at stake.
    const breath = this.lead.value ? 3.4 : 1.15;
    this.watch(this.session.film!, -breath);
    this.phase.value = 'stakes';
    this.later(breath + 0.2, () => {
      firstTime('yours');
      if (this.phase.value === 'stakes') this.phase.value = 'live';
    });
  }

  /** Runs the film to my next decision, or to the end of the point. */
  private watch(film: Film, from?: number): void {
    this.then = null;
    this.next.value = -1;
    const s = this.session;
    // Somebody new gets their own balls first, and the smaller choices one by one.
    for (let m = s.moment(); m.kind === 'move' && !this.shows(m.last ? 'ready' : 'go'); m = s.moment()) s.move(null);
    const m = s.moment();
    const last = film.strokes.at(-1);
    let freezeAt: number | null = null;
    if (m.kind === 'move') freezeAt = last!.at + m.at;
    else if (m.kind === 'shot') {
      if (s.rally!.contacts[Kind.Serve]!.ok) freezeAt = last ? last.at + 1.15 : 0.3;
      else {
        // Early enough to see the ball come, late enough to know where it goes.
        const soonest = last!.at + Math.max(0.1, this.chances()[0]!.ways[0]!.contact.t - LEAD);
        freezeAt = this.gone.size ? Math.max(soonest, this.director.t + 0.05) : soonest;
      }
    }
    this.phase.value = 'live';
    this.director.roll(film, { ...(from === undefined ? {} : { from }), freezeAt, drama: true, linger: 1.9 });
    if (m.kind === 'done') this.then = () => this.finishPoint();
  }

  private ending(): void {
    if (this.phase.value !== 'live' && this.phase.value !== 'stakes') return;
    const film = this.session.film!;
    const { shout, line } = endingOf(film, this.names);
    const won = film.over!.winner === teamOf(this.session.me);
    const after = addPoint(cloneScore(this.session.score), film.over!.winner);
    batch(() => {
      this.phase.value = 'ending';
      this.shout.value = { text: shout, good: won };
      this.caption.value = `${line}.${film.strokes.some((x) => x.hitter === this.session.me) ? '' : ' The ball never came to you.'}`;
      if (!this.practice) {
        this.score.value = after;
        this.bars.value = [...this.bars.value, { ours: won, key: true }];
      }
    });
    buzz(won ? [14, 50, 24] : 30);
  }

  private finishPoint(): void {
    const won = this.session.film!.over!.winner === teamOf(this.session.me);
    if (this.practice) {
      this.hooks.done(won);
      return;
    }
    // Skipped before the ball was dead: the score still has to follow.
    if (this.phase.value === 'live') this.ending();
    this.session.finish();
    this.hooks.played(this.session.save.keys.length - 1);
    this.hooks.changed();
    if (this.session.over) this.finishMatch();
    else this.between();
  }

  private finishMatch(): void {
    this.hooks.changed();
    this.hooks.done(this.session.score.winner === teamOf(this.session.me));
  }

  // --- Deciding ----------------------------------------------------------------------------------

  /** The moments to take this ball that are left. Somebody new only gets the most comfortable one. */
  private chances(): Chance[] {
    const r = this.session.rally!;
    const all = chancesOf(r, this.gone);
    if (all.length < 2 || this.shows('when')) return all;
    const easy = this.easiest(all);
    return all.filter((c) => c.when === easy);
  }

  private easiest(all: readonly Chance[]): When {
    return all.reduce((a, b) => (b.best.comfort > a.best.comfort ? b : a)).when;
  }

  /** The first few times, the open floor also says so in words. */
  private name(shows: boolean): void {
    this.naming = shows && early('floor', 6);
  }

  /** Time stands still. */
  private decide(): void {
    const s = this.session;
    const m = s.moment();
    if (m.kind === 'move') this.stand(m.at, m.last);
    else if (s.rally!.contacts[Kind.Serve]!.ok) this.choose(waysOf(s.rally!), false);
    else {
      const chances = this.chances();
      if (chances.length > 1) this.time(chances);
      else this.choose(chances[0]!.ways, false);
    }
  }

  /** One of the smaller choices. It explains itself the first time. */
  private ask(phase: 'when' | 'move', id: Stop, hint: Hint | null = null): void {
    const told = this.practice || settings.value.seen.includes(id);
    this.telling = told ? null : id;
    this.hint.value = hint ?? (told ? null : { title: TITLES[id], text: ELSEWHERE[id] });
    this.phase.value = phase;
  }

  // --- When to take the ball ---------------------------------------------------------------------

  private time(chances: Chance[]): void {
    const better = this.lesson && this.session.rally!.contacts[this.lesson.better.contact];
    const picked = better?.ok && !this.gone.has(whenOf(better)) ? whenOf(better) : this.easiest(chances);
    batch(() => {
      this.timing.value = { chances, picked, advice: this.advice };
      this.ask('when', 'when', this.lessonHint());
    });
    this.showTiming();
  }

  pickTime(now: boolean): void {
    const t = this.timing.peek()!;
    const later = t.chances.slice(1);
    const when = now ? t.chances[0]!.when : t.picked === t.chances[0]!.when ? this.easiest(later) : t.picked;
    this.timing.value = { ...t, picked: when };
    this.showTiming();
  }

  private showTiming(): void {
    const { chances, picked } = this.timing.peek()!;
    const contact = chances.find((c) => c.when === picked)!.best;
    const { incoming, freeze } = this.arriving(contact.kind);
    this.director.layers({
      ellipse: null, box: { x0: -5, x1: 5, y0: 0, y1: 10 }, focus: 'aim', ours: null, foes: null, from: AWAY, me: AWAY, goal: AWAY,
      path: null, landed: 0, incoming, come: [freeze, contact.t], contact, whole: true, danger: null,
    });
    this.director.setTags(this.playerTags());
  }

  /** After all: let it go by. */
  letGo(): void {
    if (this.phase.value !== 'shot' || !this.decision.peek()!.later) return;
    this.wait(chancesOf(this.session.rally!, this.gone)[0]!.when);
  }

  private wait(when: When): void {
    this.gone.add(when);
    const film = this.session.film!;
    const rest = this.chances();
    rather(film, rest.reduce((a, b) => (b.best.comfort > a.best.comfort ? b : a)).best, this.director.t);
    this.clear();
    this.watch(film);
  }

  // --- The shot ----------------------------------------------------------------------------------

  private lessonHint(): Hint | null {
    const { lesson } = this;
    if (!lesson) return null;
    return { text: `${lesson.fine ? 'What you played' : 'The better choice'}: ${lower(describe(lesson.better, teamOf(this.session.me), this.names))}. Play it, or try your own.` };
  }

  /** The shot, with these ways to take the ball. */
  private choose(ways: Way[], later: boolean): void {
    const s = this.session;
    const r = s.rally!;
    const hint = this.lessonHint();
    const better = this.lesson?.better;
    this.lesson = null;
    const mine = better && ways.some((w) => w.kind === better.contact) ? asPlayedNow(better) : null;
    this.movedTarget = mine !== null;
    // Where I go afterwards is up to me when the ball is on its way.
    // Somebody new has to see once what an easy ball for them looks like: that lesson needs one.
    const start = this.guided && !settings.value.seen.includes('danger') ? plainChoice : startChoice;
    const choice = { ...(mine ?? start(r, ways.map((w) => w.contact))), px: NaN, py: NaN };
    batch(() => {
      this.timing.value = null;
      this.power.value = powerOf(choice);
      this.spin.value = spinOf(choice);
      this.decision.value = { ways, later, choice, chance: 0, speed: 0, height: 0, up: { at: 'bounce', z: 0 }, foresee: null, signs: [], advice: this.advice };
      this.phase.value = 'shot';
      this.telling = null;
      this.hint.value = hint ?? (this.practice && !this.quiz ? null : this.teach(ways, choice));
    });
    // After the lesson, because that may be the one that brings the light.
    this.name(this.shows('open'));
    this.consider(choice);
  }

  /** The next thing to know, if there is one that goes with this ball. */
  private teach(ways: Way[], choice: Choice): Hint | null {
    const { seen } = settings.value;
    const l = lessonFor({ rally: this.session.rally!, ways, choice, quiz: this.quiz !== null }, seen);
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
    if (lessonNow?.id === 'danger') this.hint.value = { title: lessonNow.title, text: danger ? this.fill(lessonNow.text, take!.seat) : lessonNow.tried! };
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
    this.director.layers({
      ellipse: p.ellipse,
      box: serve ? { x0: Math.min(0, side * 5), x1: Math.max(0, side * 5), y0: 0, y1: SERVICE_LINE * dir } : { x0: -5, x1: 5, y0: 0, y1: 10 },
      focus: 'aim', ours: null, foes: serve || !light ? null : theirLight.field, from: AWAY, me: AWAY, goal: AWAY,
      path, landed: p.time, onward: !serve && this.shows('spin'), incoming, come: [freeze, contact], beyond: this.seesGlass() ? (incoming?.dead ?? null) : null,
      contact: start,
      danger: danger ? take!.contact : null,
    });
    const { flight } = p;
    this.decision.value = { ...d, choice, chance: p.chanceIn, speed: p.speed, height: Math.max(...flight.z.subarray(0, flight.n)), up: riseOf(flight), foresee: light ? remark(r, choice, take) : null, signs: signsAtWork(r, choice) };
    this.showTags(choice, p.chanceIn, Math.max(p.ellipse.short, p.ellipse.long) * 1.6, take, danger);
  }
  private asked = '';

  /** Whether I see where the ball goes after the glass, also when I don't let it. */
  private readonly seesGlass = (): boolean => this.session.rally!.ctx.seats[this.session.me]!.flair?.path ?? false;

  /** The ball that is on its way to me: its path, where it is now, and when I play it. */
  private arriving(kind: ContactKind): { incoming: Film['strokes'][number]['path'] | null; freeze: number; contact: number } {
    const last = this.session.film!.strokes.at(-1);
    if (!last || kind === Kind.Serve) return { incoming: null, freeze: 0, contact: 0 };
    return { incoming: last.path, freeze: this.director.t - last.at, contact: this.session.rally!.contacts[kind]!.t };
  }

  private playerTags(take: Take | null = null, danger = ''): Tag[] {
    const s = this.session;
    const { ctx } = this.session.match;
    const team = teamOf(s.me);
    return [0, 1, 2, 3].map((seat) => {
      if (seat === s.me) return { seat, text: 'You', tone: 'us' as const };
      if (teamOf(seat) === team) return { seat, text: this.names.names[seat]!, tone: 'us' as const };
      // What stands out about them, as far as we have found out.
      const t = this.shows('them') ? traitsOf(ctx, team, seat, STANDS_OUT)[0] : undefined;
      return { seat, text: this.names.names[seat]!, tone: 'them' as const, ...(t ? { note: t.strong ? TRAIT_TEXT[t.attribute].strong : TRAIT_TEXT[t.attribute].weak } : {}), ...(danger && take?.seat === seat ? { warning: danger } : {}) };
    });
  }

  private showTags(ch: Choice, chance: number, size: number, take: Take | null, danger: string): void {
    const tags = this.playerTags(take, danger);
    tags.push({ at: toScene(ch.tx, ch.ty), text: `In ${Math.round(chance * 100)}%`, tone: 'target', size: Math.min(1.7, size) });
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
    const { ways, choice } = this.decision.peek()!;
    this.pick(wayFor(ways, shot, choice.contact).kind, shot);
    // Whatever was being explained: now I want to know about this shot.
    if (this.telling) this.hint.value = { title: SHOT_TEXT[shot].name, text: shotLine(shot) };
  }

  private pick(contact: ContactKind, shot: Shot): void {
    const r = this.session.rally!;
    const { choice } = this.decision.peek()!;
    const [tx, ty] = this.movedTarget ? clampTarget(r, shot, choice.tx, choice.ty) : plainTarget(r, contact, shot);
    // Every shot has its own dial, so this one starts where that shot usually is.
    const spin = shot === choice.shot ? spinOf(choice) : SPINS[shot].usual;
    this.spin.value = spin;
    this.update({ contact, shot, spin, tx, ty });
  }

  /** How hard: -1 is soft, 1 is everything I have. */
  setPower(power: number): void {
    this.tried('power');
    this.power.value = power;
    this.update(withPower(this.decision.peek()!.choice, power));
  }

  /** How much spin, on the dial of this shot. */
  setSpin(spin: number): void {
    this.tried('spin');
    this.spin.value = spin;
    this.update(withSpin(this.decision.peek()!.choice, spin));
  }

  private drag(what: 'target' | 'spot', x: number, y: number, done: boolean): void {
    const phase = this.phase.value;
    if (phase === 'move' && what === 'spot') this.head(clampSpot(teamOf(this.session.me), x, y), null);
    else if (phase === 'shot' && what === 'target') {
      this.movedTarget = true;
      const { shot } = this.decision.peek()!.choice;
      if (done) this.tried(shot === 'serve' ? 'serve' : 'aim');
      const [tx, ty] = clampTarget(this.session.rally!, shot, x, y);
      this.update({ tx, ty });
    } else return;
    if (done) buzz(6);
  }

  // --- Where to go -------------------------------------------------------------------------------

  /** Our ball is on its way, `at` seconds after the hit. */
  private stand(at: number, last: boolean): void {
    const s = this.session;
    const { heading } = s;
    const places = last ? lastSteps(s.me, this.now(), heading) : linesFor(s.rally!, s.me);
    this.at = at;
    const near = (p: Stand): boolean => Math.hypot(p.at[0] - heading[0], p.at[1] - heading[1]) < 0.05;
    batch(() => {
      this.going.value = { last, places, picked: places.find(near)?.place ?? null, late: false };
      this.ask('move', last ? 'ready' : 'go');
    });
    this.name(this.shows('open'));
    this.head(heading, this.going.peek()!.picked);
  }
  /** Seconds after our hit that I choose where to go. */
  private at = 0;

  /** Where I am while time stands still. */
  private readonly now = (): { x: number; y: number; vx: number; vy: number } => place(this.session.film!, this.session.me, this.director.t, { x: 0, y: 0, vx: 0, vy: 0 });

  pickPlace(place: Place): void {
    const p = this.going.peek()!.places.find((x) => x.place === place)!;
    this.head(p.at, place);
  }

  private head(to: [number, number], picked: Place | null): void {
    const s = this.session;
    const r = s.rally!;
    this.spot = to;
    const contact: Contact = s.film!.pending!.contact;
    const { me } = standing(r, s.me, this.at, to, contact, ours);
    lightOf(ours[0], ours[1], SHARP, -facing(teamOf(s.me)), ourLight);
    this.going.value = { ...this.going.peek()!, picked, late: me.late };
    this.director.layers({
      ellipse: null, box: { x0: -5, x1: 5, y0: 0, y1: 10 }, focus: 'stand', ours: ourLight.field, foes: null,
      from: this.now(), me, goal: { x: to[0], y: to[1] }, path: null, landed: 0,
      incoming: s.film!.strokes.at(-1)!.path, come: [this.at, contact.t], contact: null, theirs: contact, danger: null,
    });
    this.director.setTags([...this.playerTags(), ...this.floorTag(ourLight, 'weak')]);
  }

  /** Go on with what is chosen. */
  confirm(): void {
    const s = this.session;
    const phase = this.phase.value;
    if (phase !== 'when' && phase !== 'shot' && phase !== 'move') return;
    buzz(12);
    if (this.telling) firstTime(this.telling);
    if (phase === 'when') {
      const { chances, picked } = this.timing.peek()!;
      const [first] = chances;
      // Taking it now is the start of the next choice, so time doesn't move.
      if (picked === first!.when) this.choose(first!.ways, true);
      else this.wait(first!.when);
      return;
    }
    if (phase === 'move') s.move(this.spot);
    else {
      const { choice } = this.decision.peek()!;
      this.director.target = { x: choice.tx, y: choice.ty, stroke: s.film!.strokes.length };
      s.play(choice, this.director.t);
      this.gone.clear();
      this.advice = null;
      if (this.quiz) {
        s.rest();
        this.given.value = true;
        this.hooks.answered?.(choice);
      }
    }
    this.clear();
    if (!this.practice) this.hooks.changed();
    this.watch(s.film!);
  }

  /** Takes the questions off the screen. */
  private clear(): void {
    batch(() => {
      this.telling = null;
      this.lessonNow = null;
      this.decision.value = null;
      this.timing.value = null;
      this.going.value = null;
      this.hint.value = null;
    });
    this.director.setTags([]);
  }

  /** One hint per match. It takes a moment, because the coach thinks it through. */
  async askCoach(): Promise<void> {
    const asking = (): boolean => this.phase.value === 'shot' || this.phase.value === 'when';
    if (this.coach.value !== 'ready' || !asking()) return;
    const s = this.session;
    const log = s.save.open!;
    const step = log.steps.length;
    const gone = waysOf(s.rally!).filter((w) => this.gone.has(whenOf(w.contact))).map((w) => w.kind);
    this.coach.value = 'asking';
    s.save.hintUsed = true;
    this.hooks.changed();
    const advice = await lab.advise(s.save.setup, s.me, structuredClone(log), gone);
    this.coach.value = 'used';
    if (!advice || this.stopped || !asking() || s.save.open !== log || log.steps.length !== step) return;
    this.advice = advice;
    this.caption.value = coachLine(advice, this.names, asSeen(s.rally!).ctx);
    if (this.phase.value === 'when') {
      const t = this.timing.peek()!;
      const when = whenOf(s.rally!.contacts[advice.choice.contact]!);
      this.timing.value = { ...t, advice, picked: t.chances.some((c) => c.when === when) ? when : t.picked };
      this.showTiming();
      return;
    }
    this.decision.value = { ...this.decision.peek()!, advice };
    this.consider(this.decision.peek()!.choice);
  }
}

