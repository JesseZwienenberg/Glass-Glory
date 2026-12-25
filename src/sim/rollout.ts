import { KINDS, Kind, type ContactKind } from './contact.ts';
import { facing, teamOf } from './court.ts';
import { BACK, MID, NET, lineDepth, spotX, type Line } from './formation.ts';
import { estimate, openTarget, playOut } from './policy.ts';
import { Rally, newChoice, type Choice } from './rally.ts';
import { hash } from './rng.ts';
import { SERVE_TARGETS, legalShots } from './shots.ts';
import { RISKS } from './types.ts';

/** Every shot, target and risk that makes sense for the ball in front of the hitter. */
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
    for (const spec of legalShots(c, r.isReturn)) {
      const { name: shot, targets } = spec;
      const add = (tx: number, ty: number): void => {
        for (const risk of RISKS) out.push({ contact: k as ContactKind, shot, risk, tx, ty, px: NaN, py: NaN });
      };
      for (const [across, depth] of targets) add(across * dir, depth * dir);
      const open = openTarget(r, k as ContactKind, spec);
      if (open) add(open[0], open[1]);
    }
  }
  return out;
}

/** The same shot, followed by a run to the net, the middle or the back wall. */
export function withLine(r: Rally, ch: Choice, line: Line): Choice {
  const h = r.hitter;
  return { ...ch, px: spotX(r.ctx, h, line, ch.tx), py: -facing(teamOf(h)) * lineDepth(r.ctx, h, line) };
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
