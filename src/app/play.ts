/**
 * Leads one match from the first ball to the handshake: it lets the session play, tells the
 * director what to show, and keeps the numbers the interface draws.
 */
import { batch, signal } from '@preact/signals';
import { Kind, type ContactKind } from '../sim/contact.ts';
import { SERVICE_LINE, facing, teamOf } from '../sim/court.ts';
import { previewShot } from '../sim/preview.ts';
import type { Choice } from '../sim/rally.ts';
import { addPoint, cloneScore, currentServer, type Score } from '../sim/score.ts';
import type { Risk, Shot } from '../sim/types.ts';
import { TRAIT_TEXT } from '../data/shots.ts';
import { trace, type Film } from '../match/film.ts';
import { coachLine } from '../match/explain.ts';
import { clampSpot, clampTarget, plainChoice, plainTarget, usualSpot, waysOf, withSpot, type Way } from '../match/options.ts';
import { coverage, coverageStanding, cutOff, newField, theirReach, traitsOf, type Cut } from '../match/read.ts';
import { asSeen, type Weighed } from '../match/review.ts';
import type { QuickPoint, Session } from '../match/session.ts';
import { endingOf, montageOf, stakesOf, type Names } from '../match/story.ts';
import { toScene } from '../view/space.ts';
import type { Director, Tag } from '../view/director.ts';
import { lab } from './lab.ts';
import { buzz, firstTime } from './settings.ts';

export type Phase = 'wait' | 'montage' | 'stakes' | 'live' | 'shot' | 'move' | 'ending';

export interface Decision {
  ways: Way[];
  choice: Choice;
  chance: number;
  cut: Cut | null;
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
  /** The match, or the one point of a second try, is over. */
  done: (won: boolean) => void;
}

const fields = { mine: newField(), partner: newField() };
const foes: [Float32Array, Float32Array] = [newField(), newField()];
const TICK = 0.22;

/** Shown one at a time, at the first few decisions ever. */
const HINTS: [string, string][] = [
  ['aim', 'Drag the yellow target to aim. The bigger it is, the wilder the shot.'],
  ['stand', 'Drag yourself to where you want to be after the shot. Nobody covers the dark stripes.'],
  ['reach', 'The striped floor on their side is what they can reach. Look for the open part.'],
];

export class Play {
  readonly phase = signal<Phase>('wait');
  readonly score = signal<Score>(null!);
  readonly server = signal(0);
  readonly stakes = signal<{ title: string; swing: string } | null>(null);
  readonly caption = signal('');
  readonly shout = signal<{ text: string; good: boolean } | null>(null);
  readonly decision = signal<Decision | null>(null);
  /** One thing to know, for somebody who is new here. */
  readonly hint = signal('');
  readonly bars = signal<Bar[]>([]);
  readonly coach = signal<'ready' | 'asking' | 'used'>('ready');
  readonly names: Names;

  readonly session: Session;
  private readonly director: Director;
  private readonly hooks: Hooks;
  /** A second try from the analysis: one point, nothing is saved. */
  readonly practice: boolean;
  private movedTarget = false;
  private movedSpot = false;
  private spot: [number, number] = [0, 0];
  private timers: number[] = [];
  private next: (() => void) | null = null;
  private stopped = false;

  constructor(session: Session, names: readonly string[], director: Director, hooks: Hooks, practice = false) {
    this.session = session;
    this.director = director;
    this.hooks = hooks;
    this.practice = practice;
    this.names = { me: session.me, names };
    this.score.value = cloneScore(session.score);
    this.server.value = session.over ? 0 : currentServer(session.score);
    this.coach.value = practice || session.save.hintUsed ? 'used' : 'ready';
    this.bars.value = session.save.swings.map((s) => ({ ours: s.winner === teamOf(session.me), key: s.key }));
    director.on.freeze = () => this.decide();
    director.on.over = () => this.ending();
    director.on.end = () => this.goOn();
    director.on.drag = (what, x, y, done) => this.drag(what, x, y, done);
  }

  /** Starts the match, or picks it up where it was left. */
  start(): void {
    if (this.session.rally) {
      this.announce();
      this.stakes.value = this.stakes.peek();
      const film = this.session.film!;
      this.watch(film, Math.max(0, (film.strokes.at(-1)?.at ?? 0) - 0.4));
    } else this.between();
  }

  stop(): void {
    this.stopped = true;
    this.clearTimers();
    this.director.on = { ...this.director.on, freeze: undefined, over: undefined, end: undefined, drag: undefined };
    this.director.target = null;
    this.director.layers(null);
    this.director.setTags([]);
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
    if (this.phase.value === 'montage' || this.phase.value === 'ending') this.goOn();
  }

  private goOn(): void {
    const f = this.next;
    if (!f) return;
    this.next = null;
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
    const { line, show } = montageOf(points, this.names);
    const film = points[show]!.film;
    this.director.target = null;
    const over = this.session.over;
    batch(() => {
      this.phase.value = 'montage';
      this.stakes.value = null;
      this.shout.value = null;
      this.caption.value = line;
      this.score.value = points[0]!.score;
      this.server.value = points[0]!.server;
    });
    const from = film.strokes.at(-4)?.at ?? 0;
    this.director.roll(film, { from: Math.max(0, from - 0.3), speed: 1.25, linger: 1, drama: false });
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
    this.next = () => {
      while (done < points.length) book(done++);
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
      this.caption.value = '';
      this.shout.value = null;
    });
  }

  private keyPoint(): void {
    this.session.begin();
    this.director.target = null;
    this.hooks.changed();
    this.announce();
    buzz(18);
    // The server takes a breath, long enough to read what is at stake.
    this.watch(this.session.film!, -1.15);
    this.phase.value = 'stakes';
    this.later(1.35, () => {
      if (this.phase.value === 'stakes') this.phase.value = 'live';
    });
  }

  /** Runs the film to my next decision, or to the end of the point. */
  private watch(film: Film, from?: number): void {
    this.next = null;
    const s = this.session;
    const m = s.moment();
    const last = film.strokes.at(-1);
    let freezeAt: number | null = null;
    if (m.kind !== 'done') {
      const r = s.rally!;
      const soonest = Math.min(...r.contacts.filter((c) => c.ok).map((c) => c.t));
      if (r.contacts[Kind.Serve]!.ok) freezeAt = last ? last.at + 1.15 : 0.3;
      // Early enough to see the ball come, late enough to know where it goes.
      else freezeAt = last!.at + Math.max(0.1, Math.min(1.1, m.kind === 'shot' ? soonest - 0.45 : soonest * 0.5));
    }
    this.phase.value = 'live';
    this.director.roll(film, { ...(from === undefined ? {} : { from }), freezeAt, drama: true, linger: 1.9 });
    if (m.kind === 'done') this.next = () => this.finishPoint();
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
      this.caption.value = `${line}.`;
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

  /** Time stands still. */
  private decide(): void {
    const s = this.session;
    const r = s.rally!;
    this.movedTarget = false;
    this.movedSpot = false;
    if (s.moment().kind === 'move') {
      const b = r.bodies[s.me]!;
      this.spot = clampSpot(teamOf(s.me), b.tx, b.ty);
      this.phase.value = 'move';
      this.hint.value = '';
      this.showStanding();
      return;
    }
    const choice = plainChoice(r);
    batch(() => {
      this.decision.value = { ways: waysOf(r), choice, chance: 0, cut: null, advice: null };
      this.phase.value = 'shot';
      this.hint.value = choice.shot === 'serve' ? '' : (HINTS.find(([id]) => firstTime(id))?.[1] ?? '');
    });
    this.consider(choice);
  }

  /** Works out what a choice looks like and shows it. */
  private consider(ch: Choice): void {
    const s = this.session;
    const r = s.rally!;
    const d = this.decision.peek()!;
    const choice = this.movedSpot ? ch : withSpot(r, ch);
    const p = previewShot(r, choice);
    const path = trace(p.flight);
    const cov = coverage(r, choice, s.me, fields);
    const cut = cutOff(r, choice, p.flight);
    const serve = choice.shot === 'serve';
    const dir = facing(teamOf(s.me));
    const side = Math.sign(choice.tx);
    const { freeze, incoming, contact } = this.arriving(choice.contact);
    this.director.layers({
      ellipse: p.ellipse,
      box: serve ? { x0: Math.min(0, side * 5), x1: Math.max(0, side * 5), y0: 0, y1: SERVICE_LINE * dir } : { x0: -5, x1: 5, y0: 0, y1: 10 },
      mine: cov.mine, partner: cov.partner,
      foes: serve ? null : theirReach(r, choice, foes),
      me: cov.me, goal: { x: choice.px, y: choice.py }, mate: cov.mate,
      path, landed: p.time, incoming, come: [freeze, contact], cut,
    });
    this.decision.value = { ...d, choice, chance: p.chanceIn, cut };
    this.showTags(choice, p.chanceIn, p.ellipse.short, cut);
  }

  /** The ball that is on its way to me: its path, where it is now, and when I play it. */
  private arriving(kind: ContactKind): { incoming: Film['strokes'][number]['path'] | null; freeze: number; contact: number } {
    const last = this.session.film!.strokes.at(-1);
    if (!last || kind === Kind.Serve) return { incoming: null, freeze: 0, contact: 0 };
    return { incoming: last.path, freeze: this.director.t - last.at, contact: this.session.rally!.contacts[kind]!.t };
  }

  private playerTags(cut: Cut | null = null): Tag[] {
    const s = this.session;
    const { ctx } = this.session.match;
    const team = teamOf(s.me);
    return [0, 1, 2, 3].map((seat) => {
      if (seat === s.me) return { seat, text: 'You', tone: 'us' as const };
      if (teamOf(seat) === team) return { seat, text: this.names.names[seat]!, tone: 'us' as const };
      // What stands out about them, as far as we have found out.
      if (cut?.who === seat) return { seat, text: this.names.names[seat]!, note: 'Can cut this off', tone: 'cut' as const };
      const t = traitsOf(ctx, team, seat, 6)[0];
      return { seat, text: this.names.names[seat]!, tone: 'them' as const, ...(t ? { note: t.strong ? TRAIT_TEXT[t.attribute].strong : TRAIT_TEXT[t.attribute].weak } : {}) };
    });
  }

  private showTags(ch: Choice, chance: number, short: number, cut: Cut | null): void {
    const tags = this.playerTags(cut);
    const at = toScene(ch.tx, ch.ty);
    at.z -= Math.min(1.6, short * 2.1);
    tags.push({ at, text: `In ${Math.round(chance * 100)}%`, tone: 'target', dy: -4 });
    const advice = this.decision.peek()?.advice;
    if (advice) tags.push({ at: toScene(advice.choice.tx, advice.choice.ty), text: 'Coach', tone: 'cut' });
    this.director.setTags(tags);
  }

  private update(o: Partial<Choice>): void {
    this.consider({ ...this.decision.peek()!.choice, ...o });
  }

  pickWay(kind: ContactKind): void {
    const d = this.decision.peek()!;
    if (d.choice.contact === kind) return;
    const way = d.ways.find((w) => w.kind === kind)!;
    this.pick(kind, way.shots.includes(d.choice.shot) ? d.choice.shot : way.shots[0]!);
  }

  pickShot(shot: Shot): void {
    this.pick(this.decision.peek()!.choice.contact, shot);
  }

  private pick(contact: ContactKind, shot: Shot): void {
    const r = this.session.rally!;
    const { choice } = this.decision.peek()!;
    const [tx, ty] = this.movedTarget ? clampTarget(r, shot, choice.tx, choice.ty) : plainTarget(r, contact, shot);
    this.update({ contact, shot, tx, ty });
  }

  pickRisk(risk: Risk): void {
    this.update({ risk });
  }

  /** Serve directions as buttons; dragging works as well. */
  aimServe(across: number, depth: number): void {
    const r = this.session.rally!;
    const side = -Math.sign(r.contacts[Kind.Serve]!.x);
    this.movedTarget = true;
    this.update({ tx: across * side, ty: depth * facing(teamOf(this.session.me)) });
  }

  /** After the serve: up to the net, or stay where I am. */
  followServe(follow: boolean): void {
    const r = this.session.rally!;
    const { choice } = this.decision.peek()!;
    const b = r.bodies[this.session.me]!;
    this.movedSpot = true;
    const [px, py] = follow ? usualSpot(r, choice) : clampSpot(teamOf(this.session.me), b.x * 1.5, b.y - facing(teamOf(this.session.me)) * 1.1);
    this.update({ px, py });
  }

  private drag(what: 'target' | 'spot', x: number, y: number, done: boolean): void {
    if (done) buzz(6);
    if (this.phase.value === 'move') {
      this.spot = clampSpot(teamOf(this.session.me), x, y);
      this.movedSpot = true;
      this.showStanding();
      return;
    }
    if (this.phase.value !== 'shot') return;
    const { choice } = this.decision.peek()!;
    if (what === 'target') {
      this.movedTarget = true;
      const [tx, ty] = clampTarget(this.session.rally!, choice.shot, x, y);
      this.update({ tx, ty });
    } else {
      this.movedSpot = true;
      const [px, py] = clampSpot(teamOf(this.session.me), x, y);
      this.update({ px, py });
    }
  }

  private showStanding(): void {
    const s = this.session;
    const [x, y] = this.spot;
    const cov = coverageStanding(s.rally!, s.me, [x, y], fields);
    const last = s.film!.strokes.at(-1)!;
    const contact = s.film!.pending!.contact;
    this.director.layers({
      ellipse: null, box: { x0: -5, x1: 5, y0: 0, y1: 10 }, mine: cov.mine, partner: cov.partner, foes: null,
      me: { x, y }, goal: { x, y }, mate: cov.mate, path: null, landed: 0,
      incoming: last.path, come: [this.director.t - last.at, contact.t], cut: null,
    });
    this.director.setTags(this.playerTags());
  }

  /** Time starts again. */
  confirm(): void {
    const s = this.session;
    buzz(12);
    if (this.phase.value === 'move') s.move(this.movedSpot ? this.spot : null);
    else if (this.phase.value === 'shot') {
      const { choice } = this.decision.peek()!;
      this.director.target = { x: choice.tx, y: choice.ty, stroke: s.film!.strokes.length };
      s.play(choice, this.director.t);
    } else return;
    this.decision.value = null;
    this.hint.value = '';
    this.director.setTags([]);
    if (!this.practice) this.hooks.changed();
    this.watch(s.film!);
  }

  /** One hint per match. It takes a moment, because the coach thinks it through. */
  async askCoach(): Promise<void> {
    if (this.coach.value !== 'ready' || this.phase.value !== 'shot') return;
    const s = this.session;
    const log = s.save.open!;
    const step = log.steps.length;
    this.coach.value = 'asking';
    s.save.hintUsed = true;
    this.hooks.changed();
    const advice = await lab.advise(s.save.setup, s.me, structuredClone(log));
    this.coach.value = 'used';
    if (!advice || this.stopped || this.phase.value !== 'shot' || s.save.open !== log || log.steps.length !== step) return;
    this.decision.value = { ...this.decision.peek()!, advice };
    this.caption.value = coachLine(advice, this.names, asSeen(s.rally!).ctx);
    this.consider(this.decision.peek()!.choice);
  }
}

