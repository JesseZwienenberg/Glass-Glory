/** One week: train, rest, scout or practise. This is where strength comes from. */
import { legsOf } from '../sim/movement.ts';
import { attributeLevel, levelOf, talentOf } from '../sim/players.ts';
import { Rng, hash, hashText } from '../sim/rng.ts';
import { AIM_SIGMA, SHOT_SPECS, skillsOf, strainFactor } from '../sim/shots.ts';
import { bumpsOf } from '../sim/traits.ts';
import { ATTRIBUTES, type Attribute, type Attributes, type Racket, type Shot, type Plays, type SimPlayer } from '../sim/types.ts';
import { SHOT_TEXT } from '../data/shots.ts';
import { learned } from '../team/scouting.ts';
import { POINTS_PER_LEVEL, chemistryOf, clamp, memberOf, passWeek, practise, round3 } from '../team/squad.ts';
import { PRACTISE_LINES, REST_LINES, SCOUT_LINES, SESSION_SPECS, SPECIALS, type Special } from './content/training.ts';
import { bestSix, clubOf, meIn, mySquad, strongest, withMe, withSquad } from './clubs.ts';
import { opponentOf } from './day.ts';
import { applyEffects } from './effects.ts';
import { ME, type Career, type Effect, type WeekPlan } from './types.ts';

/** The dials of a career's pace. Set with `npm run calibrate:career`. */
export const TRAINING = {
  /** Attribute points for a full training when fresh, before all corrections. */
  gain: 0.85,
  /** Your best things: up to `free` points above your own average they grow as quickly as the rest, then slower, to nothing after `fades` more. */
  free: 10,
  fades: 36,
  /** The same for your average against that of the team: a team far below you has little left to teach. */
  school: { free: 1.4, fades: 24, least: 0.15 },
  /** From this attribute on every point is harder than the last, and at `limit` nobody gets any further. For a style of average talent, like `upkeep`. */
  hard: 63,
  limit: 98,
  /** Extra for what you keep working on: this much per share of recent trainings, at most `most`. */
  habit: { per: 1.2, most: 0.3, memory: 0.88 },
  /** Share of the points above `from` that is lost in a week. The top is hard to reach and hard to keep. */
  upkeep: { from: 66, share: 0.02 },
  /** Up to `fresh` fatigue costs nothing. Above it every point takes away `slope` of what you learn, so a week of rest pays for itself. */
  tired: { fresh: 0.2, slope: 1.5, least: 0.1 },
  /** Points on every attribute for playing a match, before the same corrections. */
  match: 0.034,
  /** Share of the fatigue that is still there a week later, normally and after a week of rest. */
  carry: 0.7,
  rested: 0.2,
  coach: 0.25,
  bond: 0.15,
} as const;

/**
 * Some traits need more attribute points than others to play at the same level, and at the top even
 * more. Without this somebody who barely moves would need years longer than somebody quick for the same climb.
 */
const talentIn = (plays: Plays, level = 1): { pace: number; crest: number } => {
  // From here to a level better: how much more they need for it than the usual number of points.
  const from = Math.max(1, Math.min(8, level));
  return { pace: Math.max(0.4, 1 + (talentOf(plays, from - 1) - talentOf(plays, from)) / POINTS_PER_LEVEL), crest: talentOf(plays, 2) };
};

/** What somebody is known for comes naturally: there the top is as much further away, and so is where it begins to fade. */
const gifted = ({ traits = [] }: Pick<SimPlayer, 'traits'>, attribute: Attribute): number => Math.max(0, bumpsOf(traits, 'attributes')[attribute] ?? 0);

const averageOf = (a: Attributes): number => ATTRIBUTES.reduce((s, k) => s + a[k], 0) / ATTRIBUTES.length;

/**
 * How much of a training sticks. You learn from people who are better at something than you, so
 * the same hour is worth less the further you are above your team.
 * What you keep working on goes faster, so a plan beats patching whatever is weakest.
 */
export function receptive(c: Career, attribute: Attribute, me: Attributes = meIn(c).player.attributes): number {
  const { school } = TRAINING;
  const { player } = meIn(c);
  const level = levelOf(me, player);
  const { pace, crest } = talentIn(player, level);
  const mean = averageOf(me);
  const ahead = attributeLevel(level) - attributeLevel(bestSix(mySquad(c)));
  const teaches = clamp(1 - (ahead - school.free) / school.fades, school.least, 1);
  const now = me[attribute];
  const room = clamp(1 - (now - mean - TRAINING.free) / TRAINING.fades, 0.08, 1);
  const top = clamp((TRAINING.limit + crest + gifted(player, attribute) - now) / (TRAINING.limit - TRAINING.hard), 0, 1);
  const habit = 1 + Math.min(TRAINING.habit.most, TRAINING.habit.per * (c.habits?.[attribute] ?? 0));
  const { fresh, slope, least } = TRAINING.tired;
  const sharp = clamp(1 - slope * (c.fatigue - fresh), least, 1);
  const coach = clubOf(c).coach === attribute ? 1 + TRAINING.coach : 1;
  return pace * teaches * room * top * habit * coach * (1 + TRAINING.bond * c.bond) * sharp * (1 + 0.1 * meIn(c).form);
}

/** The tempting offer of this week, or null. */
export function specialOf(c: Career): Special | null {
  if (c.phase !== 'week') return null;
  const rng = new Rng(hash(c.seed, c.calendar.count, 341));
  if (c.calendar.count < 3 || rng.next() > 0.3) return null;
  return rng.pick(SPECIALS);
}

/** A change in one attribute. At the very top it can be a small loss. */
export interface Gain {
  attribute: Attribute;
  from: number;
  to: number;
}

/** Something to draw: the same number for the old and the new player, from the engine's own functions. */
export interface Proof {
  /** `reach`: metres covered in time for a ball. `spread`: width of the ellipse in metres. */
  kind: 'reach' | 'spread';
  /** For 'spread': the shot to draw. */
  shot: Shot | null;
  before: number;
  after: number;
  line: string;
}

export interface WeekReport {
  title: string;
  line: string;
  gains: Gain[];
  proof: Proof | null;
  fatigue: { from: number; to: number };
  /** Set after practising with somebody. */
  chemistry: { with: string; from: number; to: number } | null;
  /** Opponents we know better now: the next team, or the best of the pool before a tournament. */
  scouted: string[];
}

const PROOF_SHOT: Partial<Record<Attribute, Shot>> = {
  net: 'volley', lob: 'lob', glass: 'bajada', ground: 'ground', overhead: 'vibora', smash: 'smash', serve: 'serve', touch: 'chiquita',
};

/** Metres somebody gets to in the time a normal ball leaves them. */
function reachOf(a: Attributes, fatigue: number): number {
  const legs = legsOf(a, fatigue);
  const time = 1.3 - legs.reaction;
  const speeding = legs.topSpeed / legs.acceleration;
  if (time <= speeding) return 0.5 * legs.acceleration * time * time;
  return legs.topSpeed * (time - 0.5 * speeding);
}

/** Width at ten metres of two standard deviations of the direction, as in the engine. */
export const widthOf = (a: Attributes, shot: Shot, strain = 1, racket?: Racket): number =>
  2 * 2 * 10 * Math.tan(AIM_SIGMA) * skillsOf(a, racket).spread[SHOT_SPECS[shot].id]! * strain;

export function proofOf(before: Attributes, after: Attributes, attribute: Attribute): Proof {
  const cm = (a: number, b: number): string => `${Math.max(1, Math.round(100 * Math.abs(a - b)))} cm`;
  if (attribute === 'speed' || attribute === 'anticipation' || attribute === 'stamina') {
    // Stamina shows at the end of a match: tired legs follow the engine's own cost of running.
    const tired = (a: Attributes): number => (attribute === 'stamina' ? 0.6 * (1.45 - 0.011 * a.stamina) : 0);
    const from = reachOf(before, tired(before));
    const to = reachOf(after, tired(after));
    return { kind: 'reach', shot: null, before: from, after: to, line: `You get ${cm(from, to)} further${attribute === 'stamina' ? ' in the third set' : ''}` };
  }
  const shot = PROOF_SHOT[attribute] ?? 'volley';
  const strain = (a: Attributes): number => (attribute === 'composure' ? strainFactor(a, { fatigue: 0, pressure: 1 }) : 1);
  const from = widthOf(before, shot, strain(before));
  const to = widthOf(after, shot, strain(after));
  return { kind: 'spread', shot, before: from, after: to, line: `Your ${SHOT_TEXT[shot].name.toLowerCase()} is ${cm(from, to)} more precise${attribute === 'composure' ? ' when it matters' : ''}` };
}

/** Attribute points this training would give now, for the screen and for `spendWeek`. */
export const gainsOf = (c: Career, trains: readonly (readonly [Attribute, number])[]): [Attribute, number][] =>
  trains.map(([k, share]) => [k, TRAINING.gain * share * receptive(c, k)]);

/** Every part of the game gets a little better by playing matches. */
export function learnFromMatch(c: Career, share = 1): Career {
  const own = meIn(c).player.attributes;
  const names = Object.keys(own) as Attribute[];
  return applyEffects(c, names.map((k) => ({ kind: 'attribute', who: ME, attribute: k, by: TRAINING.match * share * receptive(c, k, own) })));
}

/** The habits after another training of `attribute`. */
function practised(c: Career, attribute: Attribute): NonNullable<Career['habits']> {
  const { memory } = TRAINING.habit;
  const out: NonNullable<Career['habits']> = {};
  for (const [k, v] of Object.entries(c.habits ?? {}) as [Attribute, number][]) if (v > 0.01) out[k] = round3(v * memory);
  out[attribute] = round3((out[attribute] ?? 0) + 1 - memory);
  return out;
}

/** What a week does to somebody at the top who does not practise it. */
function fading(p: SimPlayer): Effect[] {
  const { attributes: a } = p;
  const { crest } = talentIn(p);
  const over = (k: Attribute): number => a[k] - TRAINING.upkeep.from - crest - gifted(p, k);
  return (Object.keys(a) as Attribute[]).filter((k) => over(k) > 0).map((attribute) => ({ kind: 'attribute', who: ME, attribute, by: -TRAINING.upkeep.share * over(attribute) }));
}

/** Spends the week before a match day or the tournament. */
export function spendWeek(c: Career, plan: WeekPlan): { career: Career; report: WeekReport } {
  if (c.phase !== 'week') throw new Error('There is nothing to train for now');
  const special = specialOf(c);
  if (plan.kind === 'special' && !special) throw new Error('There is no special training this week');
  if (plan.kind === 'practise' && plan.with === ME) throw new Error('Practise with somebody else');
  const rng = new Rng(hash(c.seed, c.calendar.count, 343));
  const before = meIn(c).player.attributes;
  const report: WeekReport = {
    title: '', line: '', gains: [], proof: null, fatigue: { from: c.fatigue, to: 0 }, chemistry: null, scouted: [],
  };
  let load = 0;
  let next = applyEffects(c, fading(meIn(c).player));
  const train = (trains: readonly (readonly [Attribute, number])[]): void => {
    next = applyEffects(next, gainsOf(c, trains).map(([attribute, by]) => ({ kind: 'attribute', who: ME, attribute, by })));
  };
  /** A real training, which counts as working on something. */
  const workOn = (trains: readonly (readonly [Attribute, number])[]): void => {
    train(trains);
    next = { ...next, habits: practised(c, trains[0]![0]) };
  };
  switch (plan.kind) {
    case 'train': {
      const spec = SESSION_SPECS[plan.session];
      workOn(spec.trains);
      load = spec.load;
      Object.assign(report, { title: spec.label, line: rng.pick(spec.after) });
      break;
    }
    case 'special': {
      workOn(special!.trains);
      load = special!.load;
      Object.assign(report, { title: special!.title, line: special!.catch });
      break;
    }
    case 'rest':
      next = applyEffects(next, [{ kind: 'form', who: ME, by: 0.15 }]);
      Object.assign(report, { title: 'Rest', line: rng.pick(REST_LINES) });
      break;
    case 'scout': {
      const them = opponentOf(c);
      let knowledge = c.knowledge;
      // Before the tournament there is no next opponent, so you watch the best four of every rival.
      const watched = them ? them.squad.members : c.pool.clubs.filter((id) => id !== c.club).flatMap((id) => strongest(clubOf(c, id).squad, 4));
      for (const m of watched) {
        knowledge = learned(knowledge, m.player.id, them ? 0.5 : 0.3);
        report.scouted.push(m.player.id);
      }
      next = { ...next, knowledge };
      load = 0.02;
      Object.assign(report, { title: them ? `Scouting ${them.squad.name}` : 'Scouting the tournament', line: rng.pick(SCOUT_LINES) });
      break;
    }
    case 'practise': {
      const squad = mySquad(c);
      const mate = memberOf(squad, plan.with);
      const better = practise(squad, ME, plan.with);
      next = withSquad(next, better);
      // Playing together is a light training as well.
      train([['net', 0.15], ['ground', 0.15], ['lob', 0.15]]);
      load = 0.08;
      report.chemistry = { with: plan.with, from: chemistryOf(squad, ME, plan.with), to: chemistryOf(better, ME, plan.with) };
      Object.assign(report, { title: `Practice with ${mate.player.name}`, line: rng.pick(PRACTISE_LINES).replace('{name}', mate.player.name) });
      break;
    }
  }
  const carried = c.fatigue * (plan.kind === 'rest' ? TRAINING.rested : TRAINING.carry);
  next = { ...next, fatigue: round3(clamp(carried + load, 0, 1)), phase: c.calendar.week < 5 ? 'matchDay' : 'tournament' };
  if (next.phase === 'matchDay') next.day = { lineUp: null, live: null, results: [null, null, null], calls: [[], [], []] };
  // Every team has had a week, not only ours.
  const clubs = Object.fromEntries(
    Object.entries(next.clubs).map(([id, club]) => [
      id,
      c.pool.clubs.includes(id) ? { ...club, squad: passWeek(club.squad, hash(c.seed, c.calendar.count, hashText(id))) } : club,
    ]),
  );
  next = { ...next, clubs };
  // Tired people lose their shape. This comes after the week, so a special can cost form right away.
  if (next.fatigue > 0.6) next = withMe(next, (m) => ({ ...m, form: round3(clamp(m.form - 0.4 * (next.fatigue - 0.6), -1, 1)) }));
  if (plan.kind === 'special') next = applyEffects(next, special!.effects);

  const after = meIn(next).player.attributes;
  report.gains = (Object.keys(after) as Attribute[])
    .filter((k) => Math.abs(after[k] - before[k]) >= 0.05)
    .map((attribute) => ({ attribute, from: before[attribute], to: after[attribute] }))
    .sort((a, b) => b.to - b.from - (a.to - a.from));
  if (report.gains[0] && report.gains[0].to > report.gains[0].from && plan.kind !== 'practise') report.proof = proofOf(before, after, report.gains[0].attribute);
  report.fatigue.to = next.fatigue;
  return { career: next, report };
}
