import { Contact, KINDS, Kind, findContacts, type ContactKind } from './contact.ts';
import { facing, teamOf, type Team } from './court.ts';
import { BACK, MID, NET, lineDepth, spotX, type Line } from './formation.ts';
import { estimate, playOut } from './policy.ts';
import { Flight, losesPoint } from './physics.ts';
import { bodiesAfter, perfectFlight } from './preview.ts';
import { Rally, newChoice, type Choice } from './rally.ts';
import { hash } from './rng.ts';
import { Rules } from './craft.ts';
import { SERVE_TARGETS, allIdeasFor, intoNet, legalShots, spotsFor, type Idea } from './shots.ts';
import { RISKS } from './types.ts';

/** An idea, aimed at a place on the court. */
export const aimed = (i: Idea, contact: ContactKind, tx: number, ty: number): Choice => ({
  contact, shot: i.shot, risk: i.risk, power: i.power, spin: i.spin, tx, ty, px: NaN, py: NaN,
});

/** Every shot, target and way to hit it that makes sense for the ball in front of the hitter. */
export function listOptions(r: Rally): Choice[] {
  const out: Choice[] = [];
  const dir = facing(teamOf(r.hitter));
  const serve = r.contacts[Kind.Serve]!;
  if (serve.ok) {
    const side = -Math.sign(serve.x);
    for (const risk of RISKS)
      for (const [across, depth] of SERVE_TARGETS)
        out.push({ contact: Kind.Serve, shot: 'serve', risk, tx: across * side, ty: depth * dir, px: NaN, py: NaN });
    return out;
  }
  for (let k = 0; k < KINDS; k++) {
    const c = r.contacts[k]!;
    if (!c.ok) continue;
    for (const spec of legalShots(c, r.isReturn))
      for (const idea of allIdeasFor(spec, c))
        for (const [x, y] of spotsFor(idea, c, r.ctx.rules >= Rules.Home)) out.push(aimed(idea, k as ContactKind, x, y));
  }
  return out;
}

const reachable = Array.from({ length: KINDS + 1 }, () => new Contact());
const trial = new Flight();
const LANES = [-4, -2.7, -1.35, 0, 1.35, 2.7, 4] as const;

/**
 * For every shot and every way to hit it: the place where the best answer is the least
 * comfortable. The usual targets are where people aim by habit; these come from looking at who
 * stands where. About 10 ms, so for searches and not for the AI on court.
 */
export function weakSpots(r: Rally): Choice[] {
  const out: Choice[] = [];
  if (r.contacts[Kind.Serve]!.ok) return out;
  const team = teamOf(r.hitter);
  const dir = facing(team);
  const them = [2 * (1 - team), 2 * (1 - team) + 1];
  for (let k = 0; k < KINDS; k++) {
    const c = r.contacts[k]!;
    if (!c.ok) continue;
    for (const spec of legalShots(c, r.isReturn)) {
      // Into the net from behind it hardly matters where it goes, and the usual places have been looked at already.
      if (intoNet(c, spec.name)) continue;
      for (const idea of allIdeasFor(spec, c)) {
        const depths = idea.targets.map(([, d]) => d);
        const near = Math.min(...depths);
        const far = Math.max(...depths);
        let least = 9;
        const best = aimed(idea, k as ContactKind, 0, far * dir);
        for (const across of LANES) {
          const aim: Choice = { ...best, tx: across * dir };
          const bodies = bodiesAfter(r, aim);
          for (const depth of far - near < 1 ? [far] : [near, (near + far) / 2, far]) {
            aim.ty = depth * dir;
            const f = perfectFlight(r, aim, trial);
            if (losesPoint(f.end)) continue;
            const easeOf = (): number => Math.max(...them.map((i) => {
              const { legs, player } = r.ctx.seats[i]!;
              return findContacts(f, (1 - team) as Team, bodies[i]!, legs, player.leftHanded, 0, 0, reachable);
            }));
            const { hold } = f;
            let ease = easeOf();
            if (hold > 0) {
              // The wire may hold this one, and then it drops right there.
              perfectFlight(r, aim, trial, true);
              ease += hold * (easeOf() - ease);
            }
            if (ease >= least) continue;
            least = ease;
            best.tx = aim.tx;
            best.ty = aim.ty;
          }
        }
        if (least < 9) out.push(best);
      }
    }
  }
  return out;
}

/** The same shot, followed by a run to the net, the middle or the back wall. */
export function withLine(r: Rally, ch: Choice, line: Line): Choice {
  const h = r.hitter;
  const { crossed } = r.called[teamOf(h)];
  return { ...ch, px: spotX(r.ctx, h, line, ch.tx, crossed), py: -facing(teamOf(h)) * lineDepth(r.ctx, h, line, ch.tx, crossed) };
}

export const LINES: readonly Line[] = [NET, MID, BACK];

const work = new Map<Rally['ctx'], Rally>();
const scratch = newChoice();

function workspace(r: Rally): Rally {
  let w = work.get(r.ctx);
  if (!w) {
    work.clear();
    w = new Rally(r.ctx);
    work.set(r.ctx, w);
  }
  return w;
}

/** Plays one option once and finishes the point with the AI. Returns 1 if the hitter's team wins it. */
export function rollOnce(r: Rally, ch: Choice, seed: number): 0 | 1 {
  const w = workspace(r).copyFrom(r);
  w.seed = seed;
  w.play(ch);
  playOut(w, scratch);
  return w.winner === teamOf(r.hitter) ? 1 : 0;
}

export interface Judged {
  choice: Choice;
  /** The AI's own estimate, which is worth about as much as a few dozen rollouts. */
  prior: number;
  n: number;
  wins: number;
  /** One result per seed, for paired comparisons. */
  results: Uint8Array;
}

export interface SearchPlan {
  /** Rollouts per option in each round. */
  rounds: readonly number[];
  /** How many options survive each round. */
  keep: readonly number[];
  /** Try different places to stand with the options that survive the first round. */
  lines: boolean;
}

export const FULL_SEARCH: SearchPlan = { rounds: [16, 32, 96, 160], keep: [12, 6, 3, 1], lines: true };

const PRIOR_WEIGHT = 24;

/** Best guess for an option: what the rollouts say, leaning on the estimate while they are few. */
export const verdict = (j: Judged): number => (j.wins + PRIOR_WEIGHT * j.prior) / (j.n + PRIOR_WEIGHT);

/**
 * Compares options with common random numbers: every option meets the same luck.
 * Weak options drop out early, so the time goes to the close calls. The best option comes first.
 */
export function search(r: Rally, options: Choice[], seed: number, plan: SearchPlan = FULL_SEARCH): Judged[] {
  const total = plan.rounds.reduce((a, b) => a + b, 0);
  const fresh = (choice: Choice, prior: number): Judged => ({ choice, prior, n: 0, wins: 0, results: new Uint8Array(total) });
  // The estimate is about rallies. Serves start level and are judged by rollouts alone.
  let field = options.map((o) => fresh(o, o.shot === 'serve' ? 0.5 : estimate(r, o)));
  const out: Judged[] = [];
  let from = 0;
  for (let i = 0; i < plan.rounds.length; i++) {
    const to = from + plan.rounds[i]!;
    for (const j of field) {
      for (let k = j.n; k < to; k++) {
        const win = rollOnce(r, j.choice, hash(seed, k));
        j.results[k] = win;
        j.wins += win;
      }
      j.n = to;
    }
    if (i === 0) {
      // The estimate ranks options well but its level is off, so it is moved to the level found here.
      const shift = field.reduce((s, j) => s + j.wins / j.n - j.prior, 0) / field.length;
      for (const j of field) j.prior += shift;
    }
    field.sort((a, b) => verdict(b) - verdict(a));
    out.push(...field.splice(plan.keep[i]!));
    if (i === 0 && plan.lines) {
      const best = field.splice(Math.max(1, Math.ceil(field.length / 2)));
      field = [...field.flatMap((j) => [j, ...LINES.map((line) => fresh(withLine(r, j.choice, line), j.prior))]), ...best];
    }
    from = to;
  }
  out.push(...field);
  return out.sort((a, b) => b.n - a.n || verdict(b) - verdict(a));
}
