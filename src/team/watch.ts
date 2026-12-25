/** A team-mate's match, with one or two moments where you can shout something from the bench. */
import { Match, type MatchState } from '../sim/match.ts';
import type { Rally } from '../sim/rally.ts';
import type { Score } from '../sim/score.ts';
import { cloneScore, gamesTotal } from '../sim/score.ts';
import type { Tactic } from '../sim/types.ts';
import { KEEP_GOING, MOMENT_LINES, SHOUT_REASONS } from './content/shouts.ts';
import { headlineText, pointText, reasonText, type Names } from './content/stories.ts';
import { TACTIC_SPECS } from './content/tactics.ts';
import type { PreparedMatch } from './day.ts';
import { WORTH_TELLING, distinct, factOf, findingsIn } from './facts.ts';
import type { Call, Calls, Highlight, PointFact, Story } from './types.ts';

export interface CallOption {
  /** null leaves everything as it is. */
  call: Call | null;
  shout: string;
  reason: string;
}

export interface Moment {
  why: 'slipping' | 'set' | 'closing';
  line: string;
  score: Score;
  options: CallOption[];
}

export const MOMENTS_MAX = 2;
/** Games between two moments. */
const PAUSE = 4;
/** Chance to win lost over the last few games before the pair looks at the bench. */
const SLIP = 0.2;
const HIGHLIGHTS = 5;

export class BenchMatch {
  readonly prepared: PreparedMatch;
  readonly match: Match;
  readonly names: Names;
  readonly facts: PointFact[] = [];
  /** What was shouted so far. Save this, and pass it to the constructor to get back here. */
  readonly calls: Calls = [];
  /** The moment that waits for an answer, or null. */
  moment: Moment | null = null;
  private readonly states: MatchState[] = [];
  private readonly plans: Call[] = [];
  /** Our chance at the start of every game. */
  private readonly chances: number[] = [];
  private lastMoment = -PAUSE;

  constructor(prepared: PreparedMatch, calls: Calls = []) {
    this.prepared = prepared;
    this.match = new Match(prepared.setup, prepared.state);
    this.match.rally.history = [];
    this.names = prepared.setup.pairs.flatMap((p) => p.players.map((x) => x.name)) as unknown as Names;
    for (const call of calls) {
      if (!this.play()) throw new Error('There were fewer moments in this match');
      this.answer(call);
    }
  }

  /** Plays on until somebody looks at the bench or the match is over. Returns the open moment. */
  play(): Moment | null {
    const m = this.match;
    while (!this.moment && !m.over) {
      const s = m.score;
      if (s.points[0] + s.points[1] === 0 && this.chances.length === s.gameIndex) {
        this.chances.push(m.winChance);
        this.moment = this.lookAtBench();
        if (this.moment) break;
      }
      const plan = m.plan();
      plan.key = false;
      this.states.push(m.save());
      this.plans.push(this.current());
      const before = m.winChance;
      const rally = m.autoPoint(plan);
      this.facts.push(factOf(rally, plan.number, plan.leverage, before, m.winChance));
    }
    return this.moment;
  }

  /** Answers the open moment. The pair plays the new tactic from the next point on. */
  answer(call: Call | null): void {
    if (!this.moment) throw new Error('Nobody is looking at the bench');
    this.moment = null;
    this.lastMoment = this.match.score.gameIndex;
    this.calls.push(call);
    if (call) apply(this.match, call);
  }

  /** The tactic our pair is playing now. */
  private current(): Call {
    const { tactic, target } = this.match.ctx;
    return tactic[0] === 'targetOne' ? { tactic: 'targetOne', target: target[0] === 3 ? 1 : 0 } : { tactic: tactic[0] };
  }

  private lookAtBench(): Moment | null {
    const s = this.match.score;
    const game = s.gameIndex;
    if (this.calls.length >= MOMENTS_MAX || game - this.lastMoment < PAUSE) return null;
    const newSet = s.games[0] + s.games[1] === 0;
    const ago = this.chances[Math.max(0, game - 4)]!;
    let why: Moment['why'];
    if (newSet && s.sets.length === 1) why = 'set';
    else if (s.mode === 'super') why = 'closing';
    else if (s.mode === 'game' && game >= 5 && ago - this.match.winChance >= SLIP) why = 'slipping';
    else return null;
    return { why, line: MOMENT_LINES[why], score: cloneScore(s), options: optionsFor(this.facts, this.names, this.current()) };
  }

  /** Why the match went the way it did. Only after the last point. */
  story(): Story {
    const s = this.match.score;
    if (s.winner === null) throw new Error('This match is still being played');
    const won = s.winner === 0;
    const [ours, theirs] = gamesTotal(s);
    const found = findingsIn(this.facts).filter((f) => f.helps === s.winner && f.n >= WORTH_TELLING[f.kind]);
    const reasons = distinct(found, 1, 3).map((f) => reasonText(f, this.names));
    if (reasons.length < 2) {
      const points = this.facts.filter((f) => f.won).length;
      reasons.push(`${points} points for us, ${this.facts.length - points} for them.`);
    }
    return {
      headline: headlineText(won, s.sets, Math.abs(ours - theirs)),
      reasons,
      highlights: this.highlights(),
    };
  }

  private highlights(): Highlight[] {
    const last = this.facts.length - 1;
    return this.facts
      .map((f, i) => ({ i, swing: i === last ? Infinity : Math.abs(f.after - f.before) * (1 + 0.02 * Math.min(20, f.strokes)) }))
      .sort((a, b) => b.swing - a.swing)
      .slice(0, HIGHLIGHTS)
      .map(({ i }) => i)
      .sort((a, b) => a - b)
      .map((i) => ({
        state: this.states[i]!,
        call: this.plans[i]!,
        fact: this.facts[i]!,
        line: pointText(this.facts[i]!, this.names),
      }));
  }
}

function apply(m: Match, call: Call): void {
  m.ctx.tactic[0] = call.tactic;
  m.ctx.target[0] = call.tactic === 'targetOne' ? 2 + (call.target ?? 0) : -1;
}

/** Plays a highlight again. The rally comes back finished, with every stroke in `history`. */
export function replayPoint({ setup }: PreparedMatch, h: Pick<Highlight, 'state' | 'call'>): Rally {
  const m = new Match(setup, h.state);
  apply(m, h.call);
  m.rally.history = [];
  const plan = m.plan();
  plan.key = false;
  return m.autoPoint(plan);
}

/** The order on screen. Fixed, so it says nothing about what is best. */
const ORDER: readonly Tactic[] = ['netEarly', 'lobFirst', 'playMiddle', 'targetOne', 'slowDown', 'protectPartner', 'balanced'];

/** Three things you could shout, each with something that really happened. Plus "keep going". */
function optionsFor(facts: readonly PointFact[], names: Names, now: Call): CallOption[] {
  const count = (test: (f: PointFact) => boolean): number => facts.filter(test).length;
  const mistakes = [0, 1, 2, 3].map((s) => count((f) => (f.how === 'mistake' || f.how === 'doubleFault') && f.by === s));
  const lost = [0, 1].map((s) => count((f) => !f.won && f.victim === s));
  const theirNet = count((f) => !f.won && f.how === 'winner' && f.atNet);
  const ourNet = count((f) => f.won && f.how === 'winner' && f.atNet);
  const ourLobs = count((f) => f.won && f.lobbed >= 0);
  const muddle = count((f) => f.won && f.how === 'confusion');
  const weak = mistakes[2]! >= mistakes[3]! ? 2 : 3;
  const chased = lost[0]! >= lost[1]! ? 0 : 1;
  const say = SHOUT_REASONS;
  const n = Math.max(1, facts.length);

  // How much each fact stands out decides which three are worth mentioning.
  const ideas: { call: Call; reason: string; weight: number }[] = [
    { call: { tactic: 'netEarly' }, reason: say.netEarly(ourNet), weight: (3 * ourNet) / n },
    ourLobs >= theirNet * 0.6
      ? { call: { tactic: 'lobFirst' }, reason: say.lobFirstWorks(ourLobs), weight: (4 * ourLobs) / n }
      : { call: { tactic: 'lobFirst' }, reason: say.lobFirst(theirNet), weight: (3 * theirNet) / n },
    { call: { tactic: 'playMiddle' }, reason: say.playMiddle(muddle), weight: muddle > 0 ? (12 * muddle) / n : 0 },
    {
      call: { tactic: 'targetOne', target: weak === 2 ? 0 : 1 },
      reason: say.targetOne(mistakes[weak]!, names, weak),
      weight: (3 * mistakes[weak]!) / n + (mistakes[weak]! - mistakes[weak ^ 1]!) / n,
    },
    { call: { tactic: 'slowDown' }, reason: say.slowDown(mistakes[0]! + mistakes[1]!), weight: (2 * (mistakes[0]! + mistakes[1]!)) / n },
    {
      call: { tactic: 'protectPartner' },
      reason: say.protectPartner(lost[chased]!, names, chased),
      weight: (3 * (lost[chased]! - lost[1 - chased]!)) / n,
    },
    { call: { tactic: 'balanced' }, reason: say.balanced(), weight: now.tactic === 'balanced' ? 0 : 0.35 },
  ];
  const chosen = ideas
    .filter((o) => o.weight > 0 && !(o.call.tactic === now.tactic && o.call.target === now.target))
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 3)
    .sort((a, b) => ORDER.indexOf(a.call.tactic) - ORDER.indexOf(b.call.tactic));
  return [
    ...chosen.map(({ call, reason }) => ({ call, reason, shout: TACTIC_SPECS[call.tactic].shout })),
    { call: null, ...KEEP_GOING },
  ];
}
