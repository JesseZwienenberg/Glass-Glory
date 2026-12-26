import { HALF_LENGTH, HALF_WIDTH, facing, netHeight } from './court.ts';
import { Kind, rushOf, type Contact } from './contact.ts';
import { freeFlight, type Launch, type Physics } from './physics.ts';
import { flairOf, type Flair } from './signature.ts';
import { SHOTS, type Attribute, type Attributes, type Racket, type Risk, type Shot, type SimPlayer } from './types.ts';

const DEG = Math.PI / 180;

export interface ShotSpec {
  id: number;
  name: Shot;
  /** Index in `FAMILIES`. */
  family: Family;
  /** Average speed over the ground in m/s for skill 0 and skill 100. Zero for lobbed shots. */
  pace: readonly [number, number];
  /** Topspin in rad/s; negative is slice. */
  top: number;
  /** Sidespin in rad/s. */
  side: number;
  /** Intended clearance above the net in metres, at normal risk. */
  margin: number;
  /** Highest point of a lobbed shot in metres, at normal risk. Zero for everything else. */
  apex: number;
  /** Spread compared with a plain groundstroke. */
  spread: number;
  /** How much the pace of the incoming ball disturbs this shot. */
  absorb: number;
  /** Which attributes decide the quality, with their share. */
  skill: readonly (readonly [Attribute, number])[];
  /** Seconds the stroke takes the player out of the game. */
  recovery: number;
  /**
   * How long opponents need to read the shot, as a share of their reaction time, and how much
   * a skilled hand adds to that by hiding it.
   */
  read: number;
  disguise: number;
  /** Targets worth considering, as [across, depth] from the hitter's point of view. */
  targets: readonly (readonly [number, number])[];
}

type ShotData = Omit<ShotSpec, 'id' | 'name' | 'family' | 'apex' | 'absorb'> & { apex?: number; absorb?: number };

const DATA: Record<Shot, ShotData> = {
  serve: { pace: [12, 19.5], top: -60, side: 60, margin: 0.32, spread: 0.54, skill: [['serve', 1]], recovery: 0.12, read: 0.7, disguise: 0.1,
    targets: [] },
  return: { pace: [12, 18], top: 30, side: 0, margin: 0.4, spread: 0.84, skill: [['serve', 0.7], ['ground', 0.3]], recovery: 0.18, read: 1, disguise: 0.1,
    targets: [[-3.4, 7.2], [3.4, 7.2], [0, 7], [-3.6, 4.6], [3.6, 4.6]] },
  ground: { pace: [13.5, 20.6], top: 60, side: 0, margin: 0.42, spread: 1, skill: [['ground', 1]], recovery: 0.2, read: 1, disguise: 0.15,
    targets: [[-3.6, 7.5], [3.6, 7.5], [0, 7.3], [-4, 5], [4, 5]] },
  chiquita: { pace: [9.5, 12.5], top: 50, side: 0, margin: 0.3, spread: 0.8, skill: [['touch', 0.5], ['ground', 0.5]], recovery: 0.14, read: 1.05, disguise: 0.4,
    targets: [[-3, 3.4], [3, 3.4], [0, 3.2]] },
  lob: { pace: [0, 0], top: 20, side: 0, margin: 1.5, apex: 5.4, spread: 1.07, skill: [['lob', 1]], recovery: 0.16, read: 1, disguise: 0.9, absorb: 1.4,
    targets: [[-3.2, 8.3], [3.2, 8.3], [0, 8.2], [-2.8, 7.3], [2.8, 7.3]] },
  bajada: { pace: [17, 23.5], top: 20, side: 0, margin: 0.34, spread: 1.08, skill: [['ground', 0.5], ['glass', 0.5]], recovery: 0.26, read: 1.05, disguise: 0.2,
    targets: [[-3.6, 7.4], [3.6, 7.4], [0, 6.8], [-3.8, 4.8], [3.8, 4.8]] },
  boast: { pace: [0, 0], top: 0, side: 0, margin: 1.2, apex: 5.2, spread: 0.6, skill: [['glass', 1]], recovery: 0.24, read: 0.9, disguise: 0.2,
    targets: [[-2.4, 6.8], [2.4, 6.8], [0, 7]] },
  volley: { pace: [14.8, 18.6], top: -50, side: 0, margin: 0.3, spread: 0.84, skill: [['net', 1]], recovery: 0.14, read: 1, disguise: 0.2,
    targets: [[-3.8, 8], [3.8, 8], [0, 7.8], [-4.2, 4.6], [4.2, 4.6]] },
  block: { pace: [8.5, 11], top: -25, side: 0, margin: 0.42, spread: 0.78, skill: [['net', 0.75], ['touch', 0.25]], recovery: 0.08, read: 0.95, disguise: 0.2, absorb: 0.35,
    targets: [[-3.2, 7], [3.2, 7], [0, 6.6], [-3.8, 3.6], [3.8, 3.6]] },
  bandeja: { pace: [15.2, 18.6], top: -130, side: 40, margin: 0.42, spread: 0.72, skill: [['overhead', 1]], recovery: 0.2, read: 0.95, disguise: 0.3,
    targets: [[-3.8, 8], [3.8, 8], [0, 8], [-4.2, 6.2], [4.2, 6.2]] },
  vibora: { pace: [19.2, 23.4], top: -110, side: 190, margin: 0.3, spread: 0.94, skill: [['overhead', 1]], recovery: 0.26, read: 1.05, disguise: 0.4,
    targets: [[-4, 7.6], [4, 7.6], [0, 7.6], [-4.3, 6], [4.3, 6]] },
  smash: { pace: [25.5, 33.5], top: 20, side: 0, margin: 0.28, spread: 1.05, skill: [['smash', 1]], recovery: 0.42, read: 1.05, disguise: 0.3,
    targets: [[-2.8, 5.6], [2.8, 5.6], [0, 5.2], [-3.8, 7], [3.8, 7]] },
  kick: { pace: [20.5, 28.5], top: 300, side: 0, margin: 0.38, spread: 1.15, skill: [['smash', 0.8], ['touch', 0.2]], recovery: 0.42, read: 1.1, disguise: 0.4,
    targets: [[-3.8, 4.2], [3.8, 4.2], [-3.2, 5.6], [3.2, 5.6]] },
  drop: { pace: [6, 7.4], top: -70, side: 0, margin: 0.24, spread: 1.05, skill: [['touch', 1]], recovery: 0.12, read: 1.6, disguise: 0.6,
    targets: [[-3.8, 2.2], [3.8, 2.2], [0, 2.2]] },
};

const OVERHEADS: readonly Shot[] = ['bandeja', 'vibora', 'smash', 'kick'];

export const SHOT_SPECS = Object.fromEntries(
  SHOTS.map((name, id): [Shot, ShotSpec] => {
    const d = DATA[name];
    const family = d.apex ? 1 : OVERHEADS.includes(name) ? 2 : 0;
    return [name, { ...d, id, name, family, apex: d.apex ?? 0, absorb: d.absorb ?? 1 }];
  }),
) as Record<Shot, ShotSpec>;

export const isLob = (s: ShotSpec): boolean => s.apex > 0;

/** Shots that ask for the same kind of judgement: along the ground, over their heads, from above. */
export const FAMILIES = ['drive', 'lob', 'overhead'] as const;
export type Family = 0 | 1 | 2;

export interface RiskSpec {
  name: Risk;
  pace: number;
  margin: number;
  apex: number;
  spread: number;
}

/**
 * How hard somebody swings. More power is faster and lower over the net, and it costs control,
 * more and more towards full power. For a lob it is height: soft is high and slow, full low and fast.
 */
export const RISK_SPECS: Record<Risk, RiskSpec> = {
  safe: { name: 'safe', pace: 0.84, margin: 1.7, apex: 1.18, spread: 0.89 },
  normal: { name: 'normal', pace: 1, margin: 1, apex: 1, spread: 1 },
  bold: { name: 'bold', pace: 1.2, margin: 0.55, apex: 0.8, spread: 1.19 },
};

/** Where the three presets sit on the dial from -1 (soft) to 1 (full power). */
export const POWER_OF: Record<Risk, number> = { safe: -0.5, normal: 0, bold: 0.5 };

/** The whole dial, from soft to full in steps of a half. */
const DIAL: readonly RiskSpec[] = [
  { name: 'safe', pace: 0.72, margin: 2.2, apex: 1.34, spread: 0.84 },
  RISK_SPECS.safe,
  RISK_SPECS.normal,
  RISK_SPECS.bold,
  { name: 'bold', pace: 1.34, margin: 0.4, apex: 0.7, spread: 1.6 },
];

/** The preset closest to a point on the dial. */
export const riskAt = (power: number): Risk => (power < -0.25 ? 'safe' : power > 0.25 ? 'bold' : 'normal');

/** What a choice does to pace, net clearance and spread. */
export function swingOf(ch: { risk: Risk; power?: number | undefined }): RiskSpec {
  if (ch.power === undefined) return RISK_SPECS[ch.risk];
  const at = 2 * (Math.max(-1, Math.min(1, ch.power)) + 1);
  const i = Math.min(3, Math.floor(at));
  const k = at - i;
  const a = DIAL[i]!;
  const b = DIAL[i + 1]!;
  const mix = (x: number, y: number): number => x + (y - x) * k;
  return {
    name: riskAt(ch.power),
    pace: mix(a.pace, b.pace),
    margin: mix(a.margin, b.margin),
    apex: mix(a.apex, b.apex),
    spread: mix(a.spread, b.spread),
  };
}

/** Standard deviation of one stroke at skill 50 on a comfortable ball. */
const SPEED_SIGMA = 0.033;
const LIFT_SIGMA = 1.27 * DEG;
export const AIM_SIGMA = 3.0 * DEG;
const SPIN_SIGMA = 0.12;
/**
 * How quickly spread shrinks per point of each attribute: the dials for what training is worth.
 * Shots that come up often need less, or groundstrokes would be the only thing worth training.
 */
const SLOPES: Record<Attribute, number> = {
  ground: 0.014,
  net: 0.0025,
  touch: 0.0055,
  glass: 0.0132,
  lob: 0.0085,
  overhead: 0.0108,
  smash: 0.0138,
  serve: 0.032,
  speed: 0,
  anticipation: 0,
  stamina: 0,
  composure: 0,
};

export function skillFor(a: Attributes, spec: ShotSpec): number {
  let v = 0;
  for (const [attribute, share] of spec.skill) v += a[attribute] * share;
  return v;
}

/** Per shot id: what this player makes of it. Worked out once per player. */
export interface Skills {
  spread: Float64Array;
  pace: Float64Array;
  /** Share of the full spin. Good hands put more work on the ball. */
  spin: Float64Array;
  /** Share of their reaction time that opponents need to read it. */
  read: Float64Array;
  /** Seconds the stroke takes the player out of the game. */
  recovery: Float64Array;
  /** How far the average miss is too low, in standard deviations. */
  dip: Float64Array;
}

/**
 * How much of a racket's power ends up in each shot. In a volley there is no swing, so the racket does
 * all the work; in a smash the arm does a part. Shots that are about placing the ball take nothing.
 */
const SWING: Record<Shot, number> = {
  volley: 1, block: 1, smash: 0.75, kick: 0.75, bajada: 0.75, vibora: 0.75, serve: 0.7, ground: 0.7, return: 0.7, bandeja: 0.5,
  chiquita: 0, lob: 0, boast: 0, drop: 0,
};

export function skillsOf(a: Attributes, racket?: Racket, flair: Flair | null = null): Skills {
  const n = SHOTS.length;
  const out: Skills = {
    spread: new Float64Array(n),
    pace: new Float64Array(n),
    spin: new Float64Array(n),
    read: new Float64Array(n),
    recovery: new Float64Array(n),
    dip: new Float64Array(n),
  };
  for (const name of SHOTS) {
    const spec = SHOT_SPECS[name];
    const skill = skillFor(a, spec);
    let gain = 0;
    for (const [attribute, share] of spec.skill) gain += SLOPES[attribute] * share * (a[attribute] - 50);
    out.spread[spec.id] = spec.spread * Math.exp(-gain);
    out.spin[spec.id] = 0.7 + 0.006 * skill;
    out.read[spec.id] = spec.read * (1 + (spec.disguise * (skill - 50)) / 100);
    out.pace[spec.id] = spec.pace[0] + ((spec.pace[1] - spec.pace[0]) * skill) / 100;
    out.recovery[spec.id] = spec.recovery;
    if (racket) {
      out.spread[spec.id]! *= 1 - racket.control;
      out.pace[spec.id]! *= 1 + SWING[name] * racket.power;
    }
    if (!flair) continue;
    for (const k of ['spread', 'pace', 'spin', 'read', 'recovery'] as const) out[k][spec.id]! *= flair[k][spec.id]!;
    out.dip[spec.id] = flair.dip[spec.id]!;
  }
  return out;
}

/** What makes this moment harder than a training ball. 1 is neutral. */
export interface Strain {
  /** 0 is fresh, 1 is empty. */
  fatigue: number;
  /** Leverage of the point, 0 to 1. */
  pressure: number;
}

/**
 * Works out how much this ball itself widens the spread for this player: time, balance, height,
 * pace and glass. The same numbers are used by the AI, the ellipse on screen and the stroke.
 */
export function gauge(p: SimPlayer, c: Contact): Contact {
  c.trouble = 1;
  c.paceTrouble = 0;
  c.room = 1;
  c.rush = 0;
  c.flair = flairOf(p);
  if (c.kind === Kind.Serve) return c;
  const a = p.attributes;
  const own = c.flair?.ball;
  c.rush = rushOf(c.kind, c.slack);
  let m = 1 + 1.7 * c.rush * (own ? own.hurried : 1);
  const over = c.speed - 9;
  if (over > 0) c.paceTrouble = c.kind === Kind.Volley ? 0.018 * over * (1.2 - 0.004 * a.net) * (own ? own.fast : 1) : 0.05 * over * (1.6 - 0.012 * a.ground);
  if (c.kind === Kind.Glass) m *= 1.7 - 0.0088 * a.glass;
  // A ball that is still racing towards the glass is hard to time. Leaving it is a skill too.
  else if (c.kind === Kind.Ground && Math.abs(c.y) > 7.6) m *= 1.22;
  if (c.flair) m *= signed(c, c.flair);
  const z = c.z;
  // Overheads get harder with every step back from the net.
  if (c.kind === Kind.Overhead || c.kind === Kind.High) m *= 1 + 0.5 * Math.max(0, 2.35 - z) + 0.07 * Math.max(0, Math.abs(c.y) - 4);
  else if (z < 0.55) m *= 1 + 1.3 * (0.55 - z) * (own ? own.low : 1);
  else if (z > 1.55) m *= 1 + 0.3 * (z - 1.55);
  m *= 1 + 0.6 * c.halfVolley * (own ? own.low : 1);
  const back = HALF_LENGTH - Math.abs(c.y);
  if (back < 0.7) c.room = 1 + 2.6 * (0.7 - back);
  const side = HALF_WIDTH - Math.abs(c.x);
  if (side < 0.4) m *= 1 + 0.5 * (0.4 - side);
  if (!c.forehand) m *= 1 + p.backhandGap;
  c.trouble = m;
  if (p.racket) {
    // A big sweet spot forgives. It cannot make an easy ball easier.
    const left = 1 - p.racket.sweet;
    if (m > 1) c.trouble = 1 + (m - 1) * left;
    c.paceTrouble *= left;
    c.room = 1 + (c.room - 1) * left;
  }
  return c;
}

/** From this deep, a ball that is taken before the glass counts as one that could have been left. */
export const LEAVE_FROM = 6.8;
/** Metres from the net within which a volley is one from right at the net. */
export const AT_NET = 2.7;
/** Time to spare from which a volley is an easy one. */
export const EASY_FROM = 0.3;

/** What signatures make of this kind of ball. */
function signed(c: Contact, { ball, net }: Flair): number {
  const depth = Math.abs(c.y);
  switch (c.kind) {
    case Kind.Glass:
      return ball.offGlass * (c.walls > 1 ? ball.twoWalls : 1);
    case Kind.Ground:
      return depth > LEAVE_FROM ? ball.beforeGlass : 1;
    case Kind.Volley:
      return (c.slack > EASY_FROM ? ball.easy : 1) * (depth < AT_NET ? net.spread : 1);
    default:
      return 1;
  }
}

/** The trouble a ball gives for one particular shot. 1 is a training ball. */
export const troubleFor = (c: Contact, spec: ShotSpec): number =>
  c.trouble *
  (1 + c.paceTrouble * spec.absorb) *
  (spec.name === 'boast' ? 1 : c.room) *
  // Lifting a ball over them without a bounce is a matter of feeling.
  (spec.name === 'lob' && c.kind === Kind.Volley ? LOB_VOLLEY : 1);

const LOB_VOLLEY = 1.35;

/** Nerves and tired legs. */
export function strainFactor(a: Attributes, s: Strain): number {
  return (1 + 0.36 * s.fatigue) * (1 + s.pressure * (0.4 - 0.004 * a.composure));
}

export interface Spread {
  speed: number;
  lift: number;
  aim: number;
  spin: number;
  /** How far the average stroke is too low, in units of `lift`. */
  dip: number;
}

/** Overall size of the error for a stroke, before it is split over speed, height and direction. */
export const spreadFactor = (k: Skills, c: Contact, spec: ShotSpec, risk: RiskSpec, strain: number): number =>
  k.spread[spec.id]! * risk.spread * troubleFor(c, spec) * strain;

export function spreadOf(factor: number, out: Spread, dip = 0): Spread {
  // Past a certain point a worse ball leads to a worse swing, not to a random one.
  const f = factor < 2.6 ? factor : 2.6 + (factor - 2.6) * 0.4;
  out.speed = SPEED_SIGMA * f;
  out.lift = LIFT_SIGMA * f;
  out.aim = AIM_SIGMA * f;
  out.spin = SPIN_SIGMA * f;
  out.dip = dip;
  return out;
}

/** Speed over the ground this player gives the shot, in m/s. */
export function paceOf(k: Skills, c: Contact, spec: ShotSpec, risk: RiskSpec): number {
  // No time means no swing.
  let v = k.pace[spec.id]! * risk.pace * (1 - 0.35 * c.rush);
  if (c.z < 2.5 && (spec.name === 'smash' || spec.name === 'kick')) v *= 1 - 0.35 * (2.5 - c.z);
  if (c.flair && c.kind === Kind.Volley && Math.abs(c.y) < AT_NET) v *= c.flair.net.pace;
  return v;
}

const G = 9.81;

/**
 * Flight time to the target: as fast as the pace allows, but long enough to clear the net.
 * Works on a drag-free path; the launch solver corrects for the air afterwards.
 */
export function flightTime(c: Contact, spec: ShotSpec, r: RiskSpec, pace: number, tx: number, ty: number): number {
  if (spec.apex > 0) {
    // A better lobber can afford a lower, faster lob. Never below racket height.
    const top = Math.max(c.z + 1, spec.apex * r.apex * (c.flair && spec.name === 'lob' ? c.flair.loft : 1));
    return Math.sqrt((2 * (top - c.z)) / G) + Math.sqrt((2 * top) / G);
  }
  const dx = tx - c.x;
  const dy = ty - c.y;
  const dist = Math.sqrt(dx * dx + dy * dy);
  let time = dist / pace;
  // Clearing the net: solve z_net >= height + margin for the flight time.
  const share = Math.abs(c.y) / Math.abs(dy);
  const need = netHeight(c.x + dx * share) + spec.margin * r.margin - c.z * (1 - share);
  if (need > 0) {
    const g = G + 0.02 * spec.top;
    const min = Math.sqrt((2 * need) / (g * share * (1 - share)));
    if (min > time) time = min;
  }
  return time;
}

/** Spin vector for a shot that travels in direction (dx, dy). */
function setSpin(l: Launch, spec: ShotSpec, spin: number, dx: number, dy: number): void {
  const d = Math.sqrt(dx * dx + dy * dy);
  const top = spec.top * spin;
  // Topspin turns the front of the ball down: axis is (-dy, dx) for direction (dx, dy).
  l.wx = (-top * dy) / d;
  l.wy = (top * dx) / d;
  // Sidespin that carries the ball further into the corner it is heading for.
  l.wz = spec.side * spin * (dx >= 0 ? 1 : -1) * Math.sign(dy);
}

/** Solves the launch that lands on the target in `time` seconds. Writes it to `l`. */
export function solveLaunch(ph: Physics, k: Skills, c: Contact, spec: ShotSpec, time: number, tx: number, ty: number, l: Launch): void {
  l.x = c.x;
  l.y = c.y;
  l.z = c.z;
  const dx = tx - c.x;
  const dy = ty - c.y;
  if (spec.name === 'boast') {
    solveBoast(ph, c, time, tx, ty, l);
    return;
  }
  setSpin(l, spec, k.spin[spec.id]!, dx, dy);
  l.vx = dx / time;
  l.vy = dy / time;
  l.vz = 0.5 * G * time - c.z / time;
  // Rough steps first: only the last correction has to be exact.
  for (let i = 0; i < 3; i++) {
    const e = freeFlight(ph, l, time, false, i === 2 ? 0.05 : 0.1);
    l.vx += ((tx - e.x) / time) * 1.08;
    l.vy += ((ty - e.y) / time) * 1.08;
    l.vz += ((0.033 - e.z) / time) * 1.04;
  }
}

/** Off the own back glass, up and over the net. */
function solveBoast(ph: Physics, c: Contact, time: number, tx: number, ty: number, l: Launch): void {
  const back = Math.sign(c.y);
  const toWall = HALF_LENGTH - Math.abs(c.y);
  const toTarget = HALF_LENGTH + Math.abs(ty);
  l.wx = 0;
  l.wy = 0;
  l.wz = 0;
  // Before the wall the ball is faster than after it.
  l.vx = (tx - c.x) / time;
  l.vy = (back * (toWall + toTarget / 0.66)) / time;
  l.vz = 0.5 * G * time - c.z / time + 0.8;
  for (let i = 0; i < 7; i++) {
    const e = freeFlight(ph, l, time, true, STEP_BOAST);
    l.vx += ((tx - e.x) / time) * 1.05;
    l.vy += ((e.y - ty) / time) * 1.35;
    l.vz += ((0.033 - e.z) / time) * 1.02;
  }
}
const STEP_BOAST = 0.02;

/** Applies execution error: `e*` are standard normal draws. */
export function perturb(l: Launch, s: Spread, eSpeed: number, eLift: number, eAim: number, eSpin: number): void {
  const flat = Math.sqrt(l.vx * l.vx + l.vy * l.vy);
  const speed = Math.sqrt(flat * flat + l.vz * l.vz) * Math.max(0.35, 1 + s.speed * eSpeed);
  const lift = Math.atan2(l.vz, flat) + s.lift * (eLift - s.dip);
  const aim = Math.atan2(l.vx, l.vy) + s.aim * eAim;
  const h = speed * Math.cos(lift);
  l.vx = h * Math.sin(aim);
  l.vy = h * Math.cos(aim);
  l.vz = speed * Math.sin(lift);
  const k = Math.max(0, 1 + s.spin * eSpin);
  l.wx *= k;
  l.wy *= k;
  l.wz *= k;
}

/** Shots that make sense for a contact. The order is the order on screen. */
const specs = (names: Shot[]): readonly ShotSpec[] => names.map((n) => SHOT_SPECS[n]);

const SERVE = specs(['serve']);
const RETURN = specs(['return', 'chiquita', 'lob']);
const HIGH = specs(['bandeja', 'vibora', 'smash', 'kick']);
const VOLLEYS = specs(['volley', 'block', 'drop', 'lob']);
const LOW_VOLLEYS = specs(['volley', 'block', 'lob']);
const GROUNDS = specs(['ground', 'chiquita', 'lob']);
const SHORT_GROUNDS = specs(['ground', 'chiquita', 'drop', 'lob']);
const GLASS = specs(['ground', 'chiquita', 'lob']);
const GLASS_HIGH = specs(['bajada', 'chiquita', 'lob']);
const GLASS_TIGHT = specs(['ground', 'chiquita', 'lob', 'boast']);
/** For whoever can play a drop shot from the back. */
const DROPS = new Map([GROUNDS, GLASS, GLASS_HIGH, GLASS_TIGHT].map((list) => [list, [...list.slice(0, 2), SHOT_SPECS.drop, ...list.slice(2)] as readonly ShotSpec[]]));

export function legalShots(c: Contact, isReturn: boolean): readonly ShotSpec[] {
  const list = usualShots(c, isReturn);
  return c.flair && !isReturn && Math.abs(c.y) < c.flair.dropFrom ? (DROPS.get(list) ?? list) : list;
}

function usualShots(c: Contact, isReturn: boolean): readonly ShotSpec[] {
  const depth = Math.abs(c.y);
  switch (c.kind) {
    case Kind.Serve:
      return SERVE;
    case Kind.Overhead:
    case Kind.High:
      return HIGH;
    case Kind.Volley:
      return c.z > 0.6 && depth < 5.5 ? VOLLEYS : LOW_VOLLEYS;
    case Kind.Ground:
      if (isReturn) return RETURN;
      if (depth > 8.4) return GLASS_TIGHT;
      return depth < 6 ? SHORT_GROUNDS : GROUNDS;
    default:
      if (isReturn) return RETURN;
      if (c.z > 1.25 && depth < 8.6) return GLASS_HIGH;
      return depth > 8.4 ? GLASS_TIGHT : GLASS;
  }
}

/** Serve targets in depth and distance from the centre line: the T, the body, the side glass. */
export const SERVE_TARGETS: readonly (readonly [number, number])[] = [[0.75, 5.7], [2.4, 5.8], [4, 5.6]];

export const toCourt = (team: number, across: number, depth: number): [number, number] => [
  across * facing(team),
  depth * facing(team),
];
