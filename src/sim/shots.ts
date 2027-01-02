import { GATE, GATE_HEIGHT, HALF_LENGTH, HALF_WIDTH, facing, netHeight, sideFenceHeight, sideGlassHeight } from './court.ts';
import { ARM, BY_NET, FRESH, HOOK, Kind, LEAP, PREPARED, atFoot, awkwardOf, boastable, hardOf, jamOf, lowOf, midwayOf, pinnedOf, pressedOf, rushOf, scrambled, type Contact, type ContactKind } from './contact.ts';
import { CRAFT, NOW, Rules, averageOf, besides, dialsOf, greenIn, greenOf } from './craft.ts';
import { freeFlight, type Launch, type Physics } from './physics.ts';
import { NONE, qualitiesOf, qualityIn, type Qualities } from './qualities.ts';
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
  /**
   * How many times wider than for any other stroke the errors are, in speed, in height and in direction. For balls that are hit so close to where
   * they have to go that a little off in the angle would hardly matter.
   */
  rough?: readonly [number, number, number];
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
    targets: [[-3.2, 8.3], [3.2, 8.3], [0, 8.2], [-2.8, 7.3], [2.8, 7.3], [0, 7.3]] },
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
    targets: [[-2.8, 5.6], [2.8, 5.6], [0, 5.2], [-3.8, 7], [3.8, 7], [0, 8]] },
  kick: { pace: [20.5, 28.5], top: 300, side: 0, margin: 0.38, spread: 1.15, skill: [['smash', 0.8], ['touch', 0.2]], recovery: 0.42, read: 1.1, disguise: 0.4,
    targets: [[-3.8, 4.2], [3.8, 4.2], [-3.2, 5.6], [3.2, 5.6]] },
  drop: { pace: [6, 7.4], top: -70, side: 0, margin: 0.24, spread: 1.05, skill: [['touch', 1]], recovery: 0.12, read: 1.6, disguise: 0.6,
    targets: [[-3.8, 2.2], [3.8, 2.2], [0, 2.2]] },
  // An easy swing with a lot of spin, that bounces right in front of the side fence. The rest is up to the wire: see `holdOf`.
  // Everybody sees it coming, and nobody knows whether the ball will come back.
  rulo: { pace: [13.5, 17], top: 275, side: 0, margin: 0.5, spread: 1.06, skill: [['overhead', 0.7], ['touch', 0.3]], recovery: 0.34, read: 0.9, disguise: 0.2,
    targets: [[-4.2, 3.2], [4.2, 3.2], [-4.1, 4.2], [4.1, 4.2]] },
  // Between the legs, with the back to the net: all wrist, and nobody sees where it goes.
  tweener: { pace: [10, 14], top: 0, side: 0, margin: 0.45, spread: 1.25, skill: [['touch', 1]], recovery: 0.3, read: 2.2, disguise: 0.6,
    targets: [[-3, 6.4], [3, 6.4], [0, 6.2]] },
  // Off the own side glass and across the court. Where that sends the ball is hard to say for whoever hits it and for whoever has to read it.
  sidewall: { pace: [11.5, 13.8], top: 0, side: 0, margin: 0.5, spread: 1, skill: [['glass', 0.5], ['touch', 0.5]], recovery: 0.2, read: 1.3, disguise: 0.4,
    targets: [] },
  // A smash that goes back over the net by itself. Well above it: firmly down behind the net with the back of the hand, so that it bounces out over the side.
  // For these three `pace` is the speed of the ball itself and not that over the ground. See `tapAim` and `hookAim` for where they go.
  tapout: { pace: [19.5, 23.6], top: 0, side: 0, margin: 0.2, spread: 1.05, skill: [['net', 0.5], ['touch', 0.5]], recovery: 0.4, read: 1.8, disguise: 0.2,
    targets: [[0, 0.7]] },
  // Barely reached: the racket only just gets in the way, and nobody knows where that ball goes.
  touch: { pace: [6, 6.6], top: 0, side: 0, margin: 0.5, spread: 1.5, skill: [['touch', 1]], recovery: 0.4, read: 1.5, disguise: 0,
    targets: [[0, 2.6]], rough: [6, 10, 8] },
  // Past the net: they reach over it and hook the ball back into it from the other side.
  hook: { pace: [5, 5.5], top: 0, side: 0, margin: 0, spread: 1, skill: [['touch', 1]], recovery: 0.3, read: 2, disguise: 0,
    targets: [[0, 0.06]], rough: [3, 30, 5] },
  // Between the legs with the face to the net: from behind the knees, so it goes up before it goes anywhere, and nobody sees which way.
  front: { pace: [10.5, 14], top: 0, side: 0, margin: 0.35, spread: 1.15, skill: [['touch', 1]], recovery: 0.34, read: 1.2, disguise: 0.2,
    targets: [[-3.2, 6.6], [3.2, 6.6], [0, 6.4]] },
};

const smashed = (s: Shot): boolean => s === 'smash' || s === 'kick';
const OVERHEADS: readonly Shot[] = ['bandeja', 'vibora', 'rulo', 'smash', 'kick'];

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

/** The whole dial, from soft to full in steps of a half, as it was before there was one for spin. */
const DIAL: readonly RiskSpec[] = [
  { name: 'safe', pace: 0.72, margin: 2.2, apex: 1.34, spread: 0.84 },
  RISK_SPECS.safe,
  RISK_SPECS.normal,
  RISK_SPECS.bold,
  { name: 'bold', pace: 1.34, margin: 0.4, apex: 0.7, spread: 1.6 },
];

/**
 * Full power for every choice since then. The ball keeps getting lower over the net: from below the tape that
 * decides how fast it can go at all, so with more room it would be slower than at half power. What it costs is
 * mostly that room; the spread only adds a little. An overhead comes from above and has room enough, and a lob
 * goes over everything, so there the price is spread.
 */
const FULL: RiskSpec = { name: 'bold', pace: 1.34, margin: 0.45, apex: 0.7, spread: 1.2 };
const WILD: Partial<Record<Shot, number>> = { lob: 1.4, boast: 1.4, bandeja: 1.5, vibora: 1.5, smash: 1.7, kick: 1.7 };
/**
 * What a bandeja is since `Rules.Pinned`: how wide it goes and how fast it is along the dial of power, and how much of their reaction time the others need to read it. All of its slice used to be
 * free: it was as fast as without, dead a quarter of a second after the glass, and won 67 points in 100 at level 0 where one with the usual slice won 53.
 */
export const BANDEJA = { spread: [0.84, 0.89, 1, 1.25, 1.7], pace: [0.74, 0.86, 1, 1.09, 1.16], read: 0.8 };
/** The same for a víbora since `Rules.Viper`. */
export const VIBORA = { spread: [0.84, 0.89, 1, 1.25, 1.7], pace: [0.72, 0.84, 1, 1.1, 1.18], read: 1 };
/** What the others saw of a front tweener before `Rules.Seen`. */
const FRONT_WAS = { read: 2, disguise: 0.6 };
type Dials = Readonly<Record<Shot, readonly RiskSpec[]>>;
const DIALS_BEFORE = Object.fromEntries(SHOTS.map((s) => [s, [...DIAL.slice(0, 4), { ...FULL, spread: WILD[s] ?? FULL.spread }]])) as unknown as Dials;
/** The same dials with other prices, from soft to full. */
const priced = (s: Shot, spread: readonly number[], pace: readonly number[] = []): readonly RiskSpec[] =>
  DIALS_BEFORE[s].map((d, i) => ({ ...d, spread: spread[i]!, pace: pace[i] ?? d.pace }));
/**
 * What it costs to hit as hard as you can, where the dials above asked too little: with those, the same hard kick
 * smash through the middle on every high ball won two matches out of three, and the same sky-high lob four out of
 * five. Now a smash with everything in it is for an easy ball or for somebody very good, and a lob gets harder to
 * place the higher it goes.
 */
export const DIALS: Dials = {
  ...DIALS_BEFORE,
  kick: priced('kick', [0.84, 0.89, 1, 2.1, 4.5], [0.72, 0.84, 1, 1.13, 1.24]),
  smash: priced('smash', [0.84, 0.89, 1, 1.45, 3.2]),
  rulo: priced('rulo', [0.84, 0.89, 1, 1.3, 2]),
  lob: priced('lob', [1.9, 1.4, 1, 1.19, 1.4]),
  // They always hit it as hard as they can: anything less stays in the court.
  tapout: DIALS_BEFORE.tapout.map(() => RISK_SPECS.normal),
  // A cut under the ball with a short swing: whoever wants to hit it hard plays a smash.
  bandeja: priced('bandeja', BANDEJA.spread, BANDEJA.pace),
  vibora: priced('vibora', VIBORA.spread, VIBORA.pace),
};
/** Before `Rules.Pinned` a bandeja could be hit a third harder as well. */
const DIALS_HARD: Dials = { ...DIALS, vibora: DIALS_BEFORE.vibora, bandeja: DIALS_BEFORE.bandeja };
/** And before `Rules.Viper` a víbora. */
const DIALS_SHARP: Dials = { ...DIALS, vibora: DIALS_BEFORE.vibora };

/** The preset closest to a point on the dial. */
export const riskAt = (power: number): Risk => (power < -0.25 ? 'safe' : power > 0.25 ? 'bold' : 'normal');

/** The part of a choice that says how the ball is hit. */
export interface Swing {
  shot: Shot;
  risk: Risk;
  /** From -1 (soft) to 1 (full). Takes the place of `risk` when it is given. */
  power?: number | undefined;
  /** How much spin, on the dial of this shot: see `SPINS`. */
  spin?: number | undefined;
}

const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
/** Finds a point on a dial of five steps: `i` is the step below it, `k` how far it is to the next one. */
const place = { i: 0, k: 0 };
function find(power: number): typeof place {
  const at = 2 * (Math.max(-1, Math.min(1, power)) + 1);
  place.i = Math.min(3, Math.floor(at));
  place.k = at - place.i;
  return place;
}

/** What a choice does to pace, net clearance and spread. */
export function swingOf(ch: Swing, rules: Rules = NOW): RiskSpec {
  if (ch.power === undefined) return RISK_SPECS[ch.risk];
  const { i, k } = find(ch.power);
  const steps = ch.spin === undefined ? DIAL : (rules < Rules.Fence ? DIALS_BEFORE : rules < Rules.Pinned ? DIALS_HARD : rules < Rules.Viper ? DIALS_SHARP : DIALS)[ch.shot];
  const a = steps[i]!;
  const b = steps[i + 1]!;
  return {
    name: riskAt(ch.power),
    pace: mix(a.pace, b.pace, k),
    margin: mix(a.margin, b.margin, k),
    apex: mix(a.apex, b.apex, k),
    spread: mix(a.spread, b.spread, k),
  };
}

/**
 * A volley is one stroke. On its dial of power lie three things that have a name of
 * their own: the firm volley in the middle, the block at half, and the drop volley at the soft end.
 * `as` says whose numbers count at that point, so soft hands decide the soft half.
 */
const PUNCH: readonly { as: Shot; pace: number; margin: number; spread: number }[] = [
  { as: 'drop', pace: 1, margin: 1.75, spread: 0.85 },
  { as: 'block', pace: 1, margin: 1, spread: 1 },
  { as: 'volley', pace: 1, margin: 1, spread: 1 },
  // From this close a lower ball mostly means one more in the net, so a hard volley stays higher than a hard drive.
  { as: 'volley', pace: RISK_SPECS.bold.pace, margin: 0.85, spread: 1.25 },
  { as: 'volley', pace: 1.42, margin: 0.65, spread: 1.35 },
];
/**
 * Since `Rules.Force`. Most volleys are hit from below the height of the net, and there only the room they leave above it decides how fast they can go and still
 * come down in the court. So whoever hits one hard lets it skim the net.
 */
export const PUNCH_NOW: typeof PUNCH = [
  PUNCH[0]!,
  PUNCH[1]!,
  PUNCH[2]!,
  { as: 'volley', pace: 1.22, margin: 0.6, spread: 1.25 },
  { as: 'volley', pace: 1.5, margin: 0.35, spread: 1.35 },
];
/** The share of its usual slice that a volley at full power loses, because the arm goes through the ball and not under it, and of the pace that it otherwise loses from far back. */
export const THROUGH = { slice: 0.8, far: 0.7 };

/** The spin of a shot as something to choose. Rad/s at the ends of the dial. */
export interface SpinDial {
  /** Slice, sidespin and topspin run from 0 to 1; `both` runs from -1 (all slice) to 1 (all topspin). */
  kind: 'slice' | 'side' | 'topspin' | 'both';
  /** What the shot gets when nobody thinks about it. */
  usual: number;
  /**
   * Topspin and sidespin at 1, and topspin at -1. Sidespin is seen from above and for a right hand: above zero
   * turns against the clock, as an overhead does that goes around the outside of the ball. A serve is cut from
   * the outside in, below the waist, and turns the other way.
   */
  top: number;
  side: number;
  back: number;
  /** Topspin at 0, for a shot that is nothing without it. */
  least: number;
  /** What a full step away from the usual spin does to the spread: how much less saves, and how much more costs. */
  cost: number;
  dear: number;
  /** The same for more spin, through the pace of the incoming ball. */
  soak: number;
  /** Share of the pace that a full step more takes: work that goes into the spin does not go into the ball. */
  drain: number;
  /** Other amounts worth trying in a search. */
  tries: readonly number[];
}

const dial = (kind: SpinDial['kind'], usual: number, top: number, o: Partial<SpinDial> = {}): SpinDial => ({
  kind, usual, top, side: 0, back: 0, least: 0, cost: 0.3, dear: o.cost ?? 0.3, soak: 0.6, drain: 0.08, tries: kind === 'both' ? [-0.6, 0.85] : [0.1, 1], ...o,
});

/** At the usual amount every shot has the spin that stands in `DATA`. */
export const SPINS: Record<Shot, SpinDial> = {
  serve: dial('slice', 0.4, -150, { side: -150 }),
  return: dial('both', 0.25, 120, { back: -130, cost: 0.5 }),
  ground: dial('both', 0.35, 171.5, { back: -150, cost: 0.5 }),
  chiquita: dial('both', 0.35, 143, { back: -120, cost: 0.45 }),
  lob: dial('both', 0.15, 133.5, { back: -130, dear: 0.8 }),
  bajada: dial('both', 0.15, 133.5, { back: -150 }),
  boast: dial('both', 0, 90, { back: -90 }),
  volley: dial('slice', 0.25, -200, { cost: 0.04, soak: 3, drain: 0, tries: [0, 0.5, 1] }),
  block: dial('slice', 0.25, -100),
  bandeja: dial('slice', 0.5, -240, { side: 80, cost: 0.42, dear: 0.8, drain: 0.3 }),
  vibora: dial('side', 0.6, -183.5, { side: 316.5, cost: 0.48, dear: 0.8, drain: 0.22 }),
  smash: dial('topspin', 0.1, 200, { cost: 0.45, dear: 0.7, drain: 0.24 }),
  kick: dial('topspin', 0.75, 300, { least: 200, cost: 0.4, dear: 3, drain: 0.06 }),
  drop: dial('slice', 0.4, -175),
  rulo: dial('topspin', 0.5, 400, { least: 150, dear: 0.6, tries: [0, 1] }),
  tweener: dial('both', 0, 80, { back: -80 }),
  sidewall: dial('both', 0, 100, { back: -100 }),
  tapout: dial('slice', 0, -60, { tries: [] }),
  touch: dial('slice', 0, -60, { tries: [] }),
  hook: dial('slice', 0, -60, { tries: [] }),
  front: dial('both', 0, 80, { back: -80 }),
};
/** The slice of a drop shot, on the dial of a drive. */
export const DROP_SLICE = -Math.round((100 * SPINS.drop.usual * SPINS.drop.top) / SPINS.ground.back) / 100;
/** When all the spin of a víbora was as good as free. */
const SPINS_SHARP: Readonly<Record<Shot, SpinDial>> = { ...SPINS, vibora: dial('side', 0.6, -183.5, { side: 316.5, cost: 0.48 }) };
/** And all the slice of a bandeja. */
const SPINS_LIGHT: Readonly<Record<Shot, SpinDial>> = { ...SPINS_SHARP, bandeja: dial('slice', 0.5, -260, { side: 80, cost: 0.42 }) };
/** When the dial of a kick smash still went down to no topspin at all, and all that spin cost a lot of pace. */
const SPINS_FLAT: Readonly<Record<Shot, SpinDial>> = { ...SPINS_LIGHT, kick: dial('topspin', 0.75, 350, { cost: 0.4, dear: 3, drain: 0.15 }) };
/** The ones that used to be cheaper. */
const SPINS_BEFORE: Readonly<Record<Shot, SpinDial>> = {
  ...SPINS_LIGHT,
  smash: dial('topspin', 0.1, 200, { cost: 0.45, drain: 0.24 }),
  kick: dial('topspin', 0.75, 400),
  lob: dial('both', 0.15, 133.5, { back: -130 }),
};

/** Topspin that goes with a place on a dial, in rad/s. */
const topAt = (d: SpinDial, spin: number): number => (spin < 0 ? d.back * -spin : d.least * (1 - spin) + d.top * spin);
export const clampSpin = (shot: Shot, spin: number): number => Math.max(SPINS[shot].kind === 'both' ? -1 : 0, Math.min(1, spin));

/** How much harder a ball is to return for every rad/s more than its usual spin, and how much an easy one can help. */
const HEAVY = 0.0014;
const LIGHTEST = -0.15;
/** The same for the spin that the side glass gives a ball that is boasted off it, whoever hits it: it bounces and comes off their glass in another way than it looks. */
const GRIPPED = 1;
/**
 * What risk costs a hand of this skill: the extra spread of more power and of more spin counts this many
 * times. About 1.1 at level 8, a half at level 5 and a quarter at level 2, so a better player can afford
 * more and more of both. It is never free.
 */
const nerveOf = (skill: number): number => Math.min(1.6, Math.max(0.12, Math.exp(-0.065 * (skill - 43))));

/** A volley is a short cut under the ball, so its spin varies less than that of a full swing. */
const STEADY = 0.4;

/** One stroke in the hands of one player, before the ball itself makes it harder. */
export interface Stroke {
  spec: ShotSpec;
  /** Speed over the ground in m/s. Zero for lobbed shots. */
  pace: number;
  margin: number;
  apex: number;
  spread: number;
  absorb: number;
  /** Topspin and sidespin in rad/s, and the share of it that this hand gets on the ball. */
  top: number;
  side: number;
  spin: number;
  /** The topspin somebody counts on when they decide how high over the net it has to go, in rad/s. */
  pull: number;
  /** Share of their reaction time that opponents need to read it. */
  read: number;
  recovery: number;
  dip: number;
  /** How much the spin varies from one try to the next, compared with a full swing. */
  wobble: number;
  /** How much harder than usual the spin makes it for whoever has to return this. 0 is the usual spin. */
  heavy: number;
  /** Which way the sidespin turns: 1 for a right hand, -1 for a left one, and 0 for the old rule in `setSpin`. */
  hand: number;
  /** How many times faster than meant the ball can leave the racket at most: nobody hits harder by accident than they can. */
  most: number;
  /** What a ball out of the air loses with every step back from the net, see `CRAFT.far`; 0 for everything else. */
  far: number;
  /** How much of a full swing it is for somebody who swings through a hard ball, 0 to 1: what that costs is where it goes, not how fast. */
  through: number;
  /** The share of its pace that a volley has because it is hit harder than usual, and since `Rules.Unaided` a drive, a return and a bajada. */
  extra: number;
  /** The share of the pace of a bajada that it has more than a drive, and 0 for everything else. */
  over: number;
  /** How much more slice there is on a volley than usual, from 0 to 1. */
  cut: number;
  /** How much harder than usual a drive is, from 0 to 1. */
  drive: number;
  /** How much of a soft ball it is, that has to come down at the feet of whoever is at the net, from 0 for a drive at the usual power to 1. */
  gentle: number;
  /** How much of everything there is goes into the swing on top of the usual one, from 0 to 1. */
  daring: number;
  /** How much of `top` the ball had already, in rad/s as it leaves the racket: see `LENT`. */
  lent: number;
  /** How much of what a smash loses without the time to get ready for it (`READY`) goes off this one. */
  hurried: number;
  /** See `ShotSpec.rough`. */
  rough: readonly [number, number, number];
  /** How high it goes at the most, in metres: for a volley, see `CALM`. */
  tops: number;
}
/** Every other stroke. */
const FINE = [1, 1, 1] as const;

export const newStroke = (): Stroke => ({ spec: SHOT_SPECS.ground, pace: 0, margin: 0, apex: 0, spread: 1, absorb: 1, top: 0, side: 0, spin: 1, pull: 0, read: 1, recovery: 0, dip: 0, wobble: 1, heavy: 0, hand: 0, most: Infinity, far: 0, through: 0, extra: 0, over: 0, cut: 0, drive: 0, gentle: 0, daring: 0, lent: 0, hurried: 1, rough: FINE, tops: Infinity });

/** What this swing becomes in these hands. `soft` says whether a drive with hardly any power is a drop shot, see `dropsFrom`. */
export function strokeOf(k: Skills, ch: Swing, out: Stroke = newStroke(), soft = false): Stroke {
  // A choice without spin is one from before there was a dial for it, and has to end the way it did.
  if (ch.spin === undefined) return plainStroke(k, SHOT_SPECS[ch.shot], swingOf(ch), out);
  const { id } = SHOT_SPECS[ch.shot];
  const nerve = k.nerve[id]!;
  if (ch.shot === 'volley') {
    const power = ch.power ?? POWER_OF[ch.risk];
    punchOf(k, power, nerve, out);
    if (k.rules >= Rules.Press) out.through = Math.max(0, power);
    if (k.rules >= Rules.Force) out.far *= 1 - THROUGH.far * out.through;
  } else {
    const swing = swingOf(ch, k.rules);
    plainStroke(k, SHOT_SPECS[ch.shot], swing, out);
    const pace = harder(swing.pace, k.stretch[id]!);
    out.pace = k.pace[id]! * pace;
    if (k.rules >= Rules.Unaided && pace > 1 && swings(ch.shot)) out.extra = 1 - 1 / pace;
    if (ch.shot === 'bajada') out.over = Math.max(0, 1 - k.pace[SHOT_SPECS.ground.id]! / k.pace[id]!);
    // The price of a hard smash is for how hard it is, so an arm that does not get that far pays less of it.
    const hard = k.rules >= Rules.Craft && smashed(ch.shot);
    out.spread = k.spread[id]! * dearer(swing.spread, hard ? nerve * k.stretch[id]! : nerve);
    if (hard) out.most = (SWEET * harder(DIALS[ch.shot].at(-1)!.pace, k.stretch[id]!)) / pace;
    if (soft && ch.shot === 'ground' && ch.power !== undefined && ch.power < POWER_OF.safe) soften(k, (POWER_OF.safe - ch.power) / (1 + POWER_OF.safe), out);
  }
  const d = (k.rules < Rules.Fence ? SPINS_BEFORE : k.rules < Rules.Outside ? SPINS_FLAT : k.rules < Rules.Pinned ? SPINS_LIGHT : k.rules < Rules.Viper ? SPINS_SHARP : SPINS)[ch.shot];
  const spin = clampSpin(ch.shot, ch.spin);
  const more = Math.abs(spin) - d.usual;
  out.spread *= 1 + (more > 0 ? d.dear : d.cost) * more * (more > 0 ? nerve : 1);
  out.cut = ch.shot === 'volley' ? Math.max(0, more) : 0;
  out.drive = ch.shot === 'ground' && k.rules >= Rules.Force ? Math.max(0, ch.power ?? POWER_OF[ch.risk]) : 0;
  if (ch.shot === 'ground' || ch.shot === 'return') out.gentle = Math.max(0, Math.min(1, (ch.power ?? POWER_OF[ch.risk]) / POWER_OF.safe));
  out.absorb *= 1 + d.soak * more * (more > 0 ? nerve : 1);
  out.pace *= 1 - d.drain * more;
  if (ch.shot === 'smash' && k.rules >= Rules.Bullet) {
    out.pace *= BULLET.faster;
    out.hurried = BULLET.hurried;
  }
  out.top = topAt(d, spin);
  // Whoever asks for all their slice gets it, also at full power.
  if (ch.shot === 'volley' && k.rules >= Rules.Force) out.top -= THROUGH.slice * out.through * topAt(d, Math.min(d.usual, spin)) * (1 - out.cut / (1 - d.usual));
  // Whoever gets little spin on a ball knows that it will not dive for them.
  out.pull = out.top * (k.rules < Rules.Craft ? 1 : k.spin[id]!);
  out.side = spin < 0 ? 0 : d.side * spin;
  out.hand = k.hand;
  out.heavy = Math.max(LIGHTEST, HEAVY * out.spin * (Math.hypot(out.top, out.side) - Math.hypot(d.top, d.side) * d.usual - d.least * (1 - d.usual)));
  if (ch.shot === 'sidewall') out.heavy += GRIPPED;
  out.heavy += k.heavy[id]!;
  if (ch.shot === 'smash' && more > 0 && k.rules >= Rules.Rolled) roll(k, ch, more / (1 - d.usual), out);
  out.daring = Math.max(0, ch.power ?? POWER_OF[ch.risk]);
  return out;
}

/**
 * A boast gets its spin from the hitter's own back glass (Jesse: "after a backwall boost, a following kick smash should have a lot of added topspin because of the spin that is already on the ball"). The ball goes up that glass, so the glass turns it backwards,
 * about 220 rad/s, and seen from the net that is just the way that a kick turns it: whoever brushes up the back of it doesn't have to stop that spin first. This `share` of it comes on top of what they give the ball themselves. A flat smash goes straight
 * through it and gets none of it (`none`, its topspin in rad/s), and from the lightest kick on it is `all` of that.
 */
export const LENT = { share: 0.5, none: SPINS.smash.usual * SPINS.smash.top, all: SPINS.kick.least };

/** What this swing becomes in these hands with this very ball: `strokeOf`, a drive that is so soft that it is a drop shot from here, and the spin that the ball has already. */
export function strokeAt(k: Skills, ch: Swing, c: Contact, out: Stroke = newStroke()): Stroke {
  strokeOf(k, ch, out, dropsFrom(c));
  if (ch.shot === 'volley') out.tops = c.tops;
  if (c.lent > 0 && smashed(ch.shot)) {
    out.lent = LENT.share * c.lent * unit((out.top - LENT.none) / (LENT.all - LENT.none));
    out.top += out.lent / out.spin;
    out.pull = out.top * out.spin;
    out.heavy += HEAVY * out.lent;
  }
  return out;
}

const flat: Stroke = newStroke();
const kicked: Stroke = newStroke();
/**
 * A smash with more topspin than usual, on its way from the flat one (`share` 0) to a kick with the least that a kick can have (1). There the
 * dial of the kick goes on, so for whoever smashes it is one stroke with one bar, and nothing about it jumps along the way.
 */
function roll(k: Skills, ch: Swing, share: number, out: Stroke): void {
  strokeOf(k, { ...ch, spin: SPINS.smash.usual }, flat);
  strokeOf(k, { ...ch, shot: 'kick', spin: 0 }, kicked);
  for (const part of ['pace', 'margin', 'spread', 'absorb', 'spin', 'read', 'recovery', 'dip', 'heavy', 'most', 'far', 'hurried'] as const) out[part] = mix(flat[part], kicked[part], share);
  out.pace *= 1 - (k.rules >= Rules.Halfway ? MIDWAY * 16 * share * share * (1 - share) * (1 - share) : HALFWAY * Math.max(0, ch.power ?? 0) * 4 * share * (1 - share));
  out.pull = out.top * out.spin;
}
/**
 * What a swing loses that goes half through the ball and half up it. A ball with that much topspin comes back over the net the easiest: it climbs the
 * glass already, and keeps more speed than a kick. For a level 0 on real balls, deep and straight ahead with the usual power, that is 40 times in 100
 * from 3 to 4 metres, 31 from 4 to 5 and 5 from further. Without this it was 58, 47 and 28, and Jesse wants it to be rare.
 */
const MIDWAY = 0.17;
/** The same in points from before `Rules.Halfway`: only for a swing with more than the usual power. */
const HALFWAY = 0.15;

/** A smash without topspin goes this much faster than it did before `Rules.Bullet`. With more topspin on it that runs down to the pace of a kick, see `roll`. */
export const BULLET = { faster: 1.2, hurried: 0.5 };

/** A ball that is hit just right goes this much faster than the hardest swing somebody plans. */
export const SWEET = 1.04;

/** How much faster than usual this swing is, for an arm that gets this far. */
const harder = (pace: number, stretch: number): number => (pace > 1 && stretch < 1 ? 1 + (pace - 1) * stretch : pace);

/** The part of a spread that comes from taking a risk, for this hand. */
const dearer = (spread: number, nerve: number): number => (spread > 1 ? 1 + (spread - 1) * nerve : spread);

export function plainStroke(k: Skills, spec: ShotSpec, swing: RiskSpec, out: Stroke): Stroke {
  const { id } = spec;
  out.spec = spec;
  out.pace = k.pace[id]! * (k.rules < Rules.Reach ? swing.pace : harder(swing.pace, k.stretch[id]!));
  out.margin = spec.margin * swing.margin;
  out.apex = spec.apex * swing.apex;
  out.spread = k.spread[id]! * swing.spread;
  out.absorb = spec.absorb;
  out.top = spec.top;
  out.pull = spec.top;
  out.side = spec.side;
  out.spin = k.spin[id]!;
  out.read = k.read[id]!;
  out.recovery = k.recovery[id]!;
  out.dip = k.dip[id]!;
  out.wobble = 1;
  out.hurried = 1;
  out.heavy = (spec.name === 'sidewall' ? GRIPPED : 0) + k.heavy[id]!;
  out.hand = 0;
  out.most = Infinity;
  out.far = dialsOf(k.rules).far.less[spec.name] ?? 0;
  out.through = 0;
  out.extra = 0;
  out.over = 0;
  out.cut = 0;
  out.drive = 0;
  out.gentle = spec.name === 'chiquita' || spec.name === 'drop' ? 1 : 0;
  out.daring = 0;
  out.lent = 0;
  out.rough = spec.rough ?? FINE;
  out.tops = Infinity;
  return out;
}

/**
 * The soft end of a drive, without its spin: from an easy swing (`share` 0) to a drop shot (1), as the volley has on its own dial. So
 * nobody has to look for the drop shot on the list, and there is every ball in between.
 */
function soften(k: Skills, share: number, out: Stroke): void {
  const { id: from } = SHOT_SPECS.ground;
  const { id: to, margin, absorb } = SHOT_SPECS.drop;
  const easy = RISK_SPECS.safe;
  out.pace = mix(k.pace[from]! * easy.pace, k.pace[to]!, share);
  out.margin = mix(SHOT_SPECS.ground.margin * easy.margin, margin, share);
  out.spread = mix(k.spread[from]! * easy.spread, k.spread[to]!, share);
  out.absorb = mix(SHOT_SPECS.ground.absorb, absorb, share);
  out.spin = mix(k.spin[from]!, k.spin[to]!, share);
  out.read = mix(k.read[from]!, k.read[to]!, share);
  out.recovery = mix(k.recovery[from]!, k.recovery[to]!, share);
  out.dip = mix(k.dip[from]!, k.dip[to]!, share);
}

/** The volley at one place on the dial of power, without its spin. */
function punchOf(skills: Skills, power: number, nerve: number, out: Stroke): void {
  const { i, k } = find(power);
  const punches = skills.rules >= Rules.Force ? PUNCH_NOW : PUNCH;
  const a = punches[i]!;
  const b = punches[i + 1]!;
  const p = SHOT_SPECS[a.as];
  const q = SHOT_SPECS[b.as];
  const of = (list: Float64Array): number => mix(list[p.id]!, list[q.id]!, k);
  out.spec = SHOT_SPECS.volley;
  out.pace = mix(skills.pace[p.id]! * harder(a.pace, skills.stretch[p.id]!), skills.pace[q.id]! * harder(b.pace, skills.stretch[q.id]!), k);
  out.margin = mix(p.margin * a.margin, q.margin * b.margin, k);
  out.apex = 0;
  out.spread = mix(skills.spread[p.id]! * dearer(a.spread, nerve), skills.spread[q.id]! * dearer(b.spread, nerve), k);
  out.absorb = mix(p.absorb, q.absorb, k);
  out.spin = of(skills.spin);
  out.read = of(skills.read);
  out.recovery = of(skills.recovery);
  out.dip = of(skills.dip);
  out.wobble = STEADY;
  out.most = Infinity;
  out.far = dialsOf(skills.rules).far.less.volley ?? 0;
  out.through = 0;
  out.gentle = 0;
  out.lent = 0;
  out.over = 0;
  out.extra = Math.max(0, 1 - (skills.pace[SHOT_SPECS.volley.id]! * punches[2]!.pace) / out.pace);
  out.rough = FINE;
  out.tops = Infinity;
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
  /** How much harder than usual it is to control for whoever gets it. */
  heavy: Float64Array;
  /** What more power and more spin than usual cost: see `nerveOf`. */
  nerve: Float64Array;
  /** How far the arm gets from the usual swing to the hardest one there is, 0 to 1. */
  stretch: Float64Array;
  /** 1 for a right-hander, -1 for a left-hander. */
  hand: number;
  /** What these were worked out for. */
  rules: Rules;
}

/**
 * How much of a racket's power ends up in each shot. In a volley there is no swing, so the racket does
 * all the work; in a smash the arm does a part. Shots that are about placing the ball take nothing.
 */
const SWING: Record<Shot, number> = {
  volley: 1, block: 1, smash: 0.75, kick: 0.75, bajada: 0.75, vibora: 0.75, serve: 0.7, ground: 0.7, return: 0.7, bandeja: 0.5, rulo: 0.5,
  chiquita: 0, lob: 0, boast: 0, drop: 0, tweener: 0, sidewall: 0, tapout: 0.5, touch: 0, hook: 0, front: 0,
};

/** How much faster a point of power makes every shot: most in a real swing, and less in a smash, which is a skill of its own. A ball that has to land softly gets nothing. */
const MIGHT: Record<Shot, number> = {
  volley: 0.0035, block: 0.0015, smash: 0.0018, kick: 0.0018, bajada: 0.0035, vibora: 0.0025, serve: 0.003, ground: 0.004, return: 0.0035, bandeja: 0.002, rulo: 0.0015,
  chiquita: 0, lob: 0, boast: 0, drop: 0, tweener: 0, sidewall: 0, tapout: 0, touch: 0, hook: 0, front: 0,
};
/** And how much more of the spin that they mean to give a ball a point of spin gets on it. */
const BRUSH = 0.006;
/** What a point of consistency takes off the spread of a ball that asks nothing of them. One that is `hard` times as difficult as that is another matter: there it counts for nothing. */
const STEADY_HAND = { by: 0.011, hard: 2.2 };
/** What a point of getting smashes back takes off the trouble that such a ball gives. */
const UNSMASHED = 0.012;

/** From this much in `CRAFT.muscle` a shot is a real swing. */
const SWUNG = 0.12;

/** The pace of a level 0. */
const masterly = (spec: ShotSpec): number => spec.pace[0] + 0.75 * (spec.pace[1] - spec.pace[0]);
/** How far somebody is past the knee of a shot, see `CRAFT.knee`: 0 before it. */
const past = (green: number, knee: { from: number } | undefined): number => (knee ? Math.max(0, green - knee.from) : 0);

export function skillsOf(a: Attributes, racket?: Racket, flair: Flair | null = null, leftHanded = false, rules: Rules = NOW, q: Qualities = NONE): Skills {
  const n = SHOTS.length;
  const dials = dialsOf(rules);
  const out: Skills = {
    spread: new Float64Array(n),
    pace: new Float64Array(n),
    spin: new Float64Array(n),
    read: new Float64Array(n),
    recovery: new Float64Array(n),
    dip: new Float64Array(n),
    heavy: new Float64Array(n),
    nerve: new Float64Array(n),
    stretch: new Float64Array(n).fill(1),
    hand: leftHanded ? -1 : 1,
    rules,
  };
  for (const name of SHOTS) {
    const spec = SHOT_SPECS[name];
    const seen = name === 'front' && rules < Rules.Seen ? FRONT_WAS : spec;
    const skill = skillFor(a, spec);
    let gain = 0;
    for (const [attribute, share] of spec.skill) gain += SLOPES[attribute] * share * (a[attribute] - 50 - (rules >= Rules.Craft ? (1 - dials.steady) * (averageOf(a) - 50) : 0));
    out.spread[spec.id] = spec.spread * Math.exp(-gain);
    out.spin[spec.id] = 0.7 + 0.006 * skill;
    out.read[spec.id] = (name === 'bandeja' && rules >= Rules.Pinned ? BANDEJA.read : name === 'vibora' && rules >= Rules.Viper ? VIBORA.read : seen.read) * (1 + (seen.disguise * (skill - 50)) / 100);
    out.pace[spec.id] = spec.pace[0] + ((spec.pace[1] - spec.pace[0]) * skill) / 100;
    out.recovery[spec.id] = spec.recovery;
    out.nerve[spec.id] = nerveOf(skill);
    if (rules >= Rules.Craft) {
      const good = qualityIn(q, name);
      const green = greenIn(a, skill + good);
      const raw = Math.max(0, green);
      const knee = dials.knee[name];
      const over = past(green, knee);
      // Pushing a soft ball a little harder is not a matter of strength.
      out.stretch[spec.id] = 1 - dials.stretch * raw * Math.min(1, dials.muscle[name] / SWUNG);
      out.pace[spec.id] = masterly(spec) * (dials.heavy[name] ?? 1) * (1 - dials.muscle[name] * ((dials.roof.share[name] ? Math.max(dials.roof.strong, green) : green) - (1 - (knee?.rest ?? 1)) * over));
      out.spin[spec.id] = dials.spin.most - dials.spin.lacks * green;
      out.spread[spec.id]! *= (1 + dials.tricky[name] * raw * Math.sqrt(raw) + (knee ? (knee.wild * over) / (1 - knee.from) : 0)) * Math.exp((dials.hands[name] ?? 0) * (2 * green - 1) - (name === 'serve' ? 0 : dials.precise.plain) - dials.precise.fine * Math.max(0, 1 - green) ** 2 - dials.precise.master * Math.max(0, 1 - raw) ** 4 - dials.quality.shot * good);
      const { slope, one, most, least } = dials.nerve;
      const mean = 72.6 - 31.6 * greenOf(a);
      out.nerve[spec.id] = Math.min(most, Math.max(least, Math.exp(-slope * (mean + dials.ownNerve * (skill + good - mean) - one))));
    }
    out.pace[spec.id]! *= 1 + MIGHT[name] * q.power;
    out.spin[spec.id]! *= 1 + BRUSH * q.spin;
    if (racket) {
      out.spread[spec.id]! *= 1 - racket.control;
      out.pace[spec.id]! *= 1 + SWING[name] * racket.power;
    }
    if (flair) {
      for (const k of ['spread', 'pace', 'spin', 'read', 'recovery'] as const) out[k][spec.id]! *= flair[k][spec.id]!;
      out.dip[spec.id] = flair.dip[spec.id]!;
      if (rules >= Rules.Planted) out.heavy[spec.id] = flair.heavy[spec.id]!;
    }
    const { from, more, share, left } = dials.roof;
    if (rules >= Rules.Craft && share[name]) {
      const roof = masterly(spec) * (dials.heavy[name] ?? 1) * (share[name] + more * Math.max(0, from - greenOf(a)));
      if (out.pace[spec.id]! > roof) out.pace[spec.id] = roof + left * (out.pace[spec.id]! - roof);
    }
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
export function gauge(p: SimPlayer, c: Contact, rules: Rules = NOW): Contact {
  c.trouble = 1;
  c.paceTrouble = 0;
  c.room = 1;
  c.rush = 0;
  c.jam = 0;
  c.hard = 0;
  c.low = 0;
  c.pinned = 0;
  c.pressed = 0;
  c.kept = 1;
  c.eased = 1;
  c.unready = 0;
  c.loaded = 0;
  c.dead = 0;
  c.weak = 0;
  c.rise = 0;
  c.midway = 0;
  c.stiff = 0;
  c.loose = 0;
  c.hasty = 0;
  c.floats = 0;
  c.calm = 0;
  c.tops = Infinity;
  c.moved = 0;
  c.flair = flairOf(p);
  if (c.kind === Kind.Serve) return c;
  const a = p.attributes;
  const dials = dialsOf(rules);
  const own = c.flair?.ball;
  c.rush = rushOf(c.kind, c.slack);
  const now = rules >= Rules.Craft;
  const green = now ? greenOf(a) : 0;
  /** Whether they have seen it coming, how hard it is for them then, and the share that it still costs. */
  const seen = c.kind === Kind.Volley ? Math.min(1, Math.max(0, (c.time - dials.seen.none) / (dials.seen.all - dials.seen.none))) : 0;
  const seems = c.speed - dials.seen.faster * seen;
  const costs = 1 - dials.seen.eases * seen;
  let m = 1 + 1.7 * (1 + dials.ball.rush * green) * c.rush * (own ? own.hurried : 1);
  const over = c.speed - 9;
  if (over > 0) c.paceTrouble = c.kind === Kind.Volley ? 0.018 * over * (1.2 - 0.004 * a.net) * (own ? own.fast : 1) : 0.05 * over * (1.6 - 0.012 * a.ground);
  c.paceTrouble *= 1 + dials.ball.fast * green;
  // Off the glass it is a ball off the glass, however high it comes.
  const glassy = c.kind === Kind.Glass || (rules >= Rules.Climb && c.kind === Kind.High && c.walls > 0);
  if (glassy) m *= 1.7 - 0.0088 * a.glass + dials.ball.glass * green;
  // A ball that is still racing towards the glass is hard to time. Leaving it is a skill too.
  else if (c.kind === Kind.Ground && Math.abs(c.y) > 7.6) m *= 1.22;
  if (now) {
    const q = qualitiesOf(p, rules);
    m *= suits(p, c, q, dials.quality, glassy);
    // A smash that has only just bounced is a hard ball at the feet, also for whoever turns around with it.
    const turned = c.kind === Kind.Behind && rules >= Rules.Passed;
    const kind = turned ? Kind.Ground : c.kind;
    if (dials.jam.wide) {
      c.jam = jamOf(kind, c.speed, c.z, c.beside, c.slack, c.halfVolley, dials.jam) * (turned ? TURNED : 1) * Math.exp(-dials.jam.block * q.blocking);
      m *= 1 + dials.jam.wide * (1 - dials.jam.weak * green) * c.jam;
    }
    if (rules >= Rules.Press) {
      c.hard = hardOf(kind, c.speed, Math.hypot(c.vx, c.vy), dials.hard) * Math.exp(-dials.hard.block * q.blocking);
      c.low = lowOf(c.kind, c.z, dials.low);
      const [stuck, wild] = [dials.jam.wide * (1 - dials.jam.weak * green) * c.jam, dials.hard.wide * (1 - dials.hard.weak * green) * c.hard];
      m *= 1 + wild;
      if (c.kind === Kind.Volley && dials.tempo.keep < 1) {
        const { keep, from, to, slower } = dials.tempo;
        c.kept = costs * keep + (1 - costs * keep) * Math.min(1, Math.max(0, (seems - from + slower[0] * green) / (to - from - (slower[1] - slower[0]) * green)));
        c.eased = ((1 + c.kept * stuck) * (1 + c.kept * wild)) / ((1 + stuck) * (1 + wild));
      }
    }
  }
  if (rules >= Rules.Rise) {
    const { rise } = dials;
    const q = qualitiesOf(p, rules);
    const less = Math.exp(-rise.block * (c.kind === Kind.Volley ? q.blocking : c.kind === Kind.Glass ? q.offGlass : q.beforeGlass));
    c.rise = rise.most * (1 + rise.more * green) * less * Math.min(1.3, awkwardOf(c, rise, Math.min(1, costs * rise.plain * less * (1 + rise.green * green))));
    if (rules >= Rules.Earned) {
      const { midway } = dials;
      c.midway = midwayOf(c, midway);
      c.rise = Math.max(c.rise, midway.rise * rise.most * (1 + rise.more * green) * less * c.midway);
      m *= 1 + midway.wide * c.midway;
    }
  }
  if (rules >= Rules.Reflex) {
    const { rise, reflex, turn, scant } = dials;
    const { blocking } = qualitiesOf(p, rules);
    const { beat, slice } = dials;
    const beaten = c.kind !== Kind.Volley || beat.wide === 0 ? 0 : Math.min(1.2, Math.max(0, (seems + beat.slower * green - beat.from) / (beat.to - beat.from))) * Math.exp(-beat.block * blocking);
    m *= 1 + beat.wide * beaten;
    if (c.kind === Kind.Volley && slice.wide) c.hasty = slice.wide * Math.min(1.5, Math.max(0, (c.speed + slice.slower * green - slice.from) / (slice.to - slice.from))) * Math.exp(-dials.hard.block * blocking);
    if (c.reflex > 0) {
      const much = c.reflex ** reflex.bend;
      c.loose = reflex.wide * much * Math.exp(-reflex.block * blocking) * (1 + dials.beat.loose * beaten);
      if (rules >= Rules.Surer && !c.smashed) c.loose *= 1 - CALM.loose.less * unit(1 - green / CALM.green) * unit((CALM.loose.to - c.speed) / (CALM.loose.to - CALM.loose.from));
      c.rise = Math.max(c.rise, reflex.rise * rise.most * (1 + rise.more * green) * much * Math.exp(-rise.block * blocking));
    }
    if (c.fooled > 0) c.loose = Math.max(c.loose, FOOLED.least + (FOOLED.wide - FOOLED.least) * c.fooled);
    if (c.shaken > 0) {
      c.loose = Math.max(c.loose, FOOLED.shaken * c.shaken);
      c.rise = Math.max(c.rise, FOOLED.up * c.shaken);
    }
    if (c.kind !== Kind.Glass && c.kind !== Kind.Outside && !c.walls) c.stiff = Math.min(turn.most, Math.max(costs * c.hard, c.reflex));
    m *= 1 + scant * c.scant;
  }
  if (c.lunge > 0) {
    const { lunge } = dials;
    const much = lungeOf(c);
    c.loose = Math.max(c.loose, lunge.wide * much);
    c.floats = lunge.up * much;
    c.rise = Math.max(c.rise, lunge.rise * much);
    if (c.dive > 0) {
      c.loose *= 1 + dials.dive.wide * c.dive;
      c.floats += dials.dive.up;
    }
  }
  if (rules >= Rules.Pinned && !c.served) {
    const { pinned } = dials;
    c.pinned = pinnedOf(c.kind, c.z, Math.abs(c.y), pinned) * Math.exp(-pinned.glass * qualitiesOf(p, rules).offGlass);
    c.floats = Math.max(c.floats, pinned.up * c.pinned);
    c.rise = Math.max(c.rise, pinned.rise * c.pinned);
  }
  if (rules >= Rules.Patient) {
    const { pressed } = dials;
    c.pressed = pressedOf(c.kind, c.z, Math.abs(c.y), c.speed, c.heavy, pressed) * (c.served ? pressed.served : 1) * Math.exp(-pressed.glass * qualitiesOf(p, rules).offGlass);
  }
  if (rules >= Rules.Tapped && c.worn > WORN.first) {
    const nth = c.worn - WORN.first;
    const much = nth * Math.min(1, scrambled(c));
    c.pressed = Math.min(1, c.pressed * (1 + WORN.more * nth));
    const { up, wide } = rules >= Rules.Moved ? WORN : WORN.before;
    c.floats = Math.max(c.floats, up * much);
    m *= 1 + wide * much;
  }
  const runs = rules < Rules.Moved || c.served || atFoot(c) ? 0 : runsFor(c.kind, Math.abs(c.y));
  if (runs > 0) {
    c.moved = runs * movedOf(c.ran + MOVED.walks * c.walk, c.slack, c.walk > 0 ? Math.max(0, c.chased) : c.chased);
    const eased = c.kind === Kind.Volley ? 1 : 1 - MOVED.stands * standsOf(c.ran, c.slack);
    c.floats = Math.max(c.floats, MOVED.up * c.moved);
    c.rise = Math.max(c.rise * eased, dials.pinned.rise * c.pinned, MOVED.rise * c.moved);
    c.pressed = Math.max(c.pressed * eased, Math.min(1, MOVED.pressed * c.moved));
    // Time makes a hard ball easy. For whoever plays one better than others anyway, like a Glass Whisperer, it stays at least that easy.
    m = (p.traits && m < 1 ? m : 1 + (m - 1) * eased) * (1 + MOVED.wide * c.moved);
  }
  if (rules >= Rules.Home && c.kind === Kind.Overhead) c.unready = Math.min(1, Math.max(0, (READY.from - c.comfort) / (READY.from - READY.to), c.scant / READY.scant));
  if (rules >= Rules.Hammer && c.kind === Kind.Overhead) c.loaded = (rules >= Rules.Returns ? LOADED.more : LOADED.before) * (Math.max(0, 1 - green / LOADED.green) * (1 - c.unready));
  if (rules >= Rules.Unaided && (c.kind === Kind.Ground || c.kind === Kind.Glass || c.kind === Kind.High)) {
    c.dead = deadOf(c);
    c.limp = rules >= Rules.Wears ? UNAIDED.backhand[1] : UNAIDED.before;
    c.weak = c.forehand ? 0 : Math.min(UNAIDED.weak[1], Math.max(UNAIDED.weak[0], 1 + UNAIDED.gap * (gapOf(p, qualitiesOf(p, rules)) - UNAIDED.usual)));
  }
  if (c.flair) m *= signed(c, c.flair);
  if (now) {
    const q = qualitiesOf(p, rules);
    if (c.smashed && q.smashDefence !== 0) m *= Math.exp(-UNSMASHED * q.smashDefence);
    if (q.consistency !== 0) m *= Math.exp(-STEADY_HAND.by * q.consistency * Math.max(0, Math.min(1, (STEADY_HAND.hard - m) / (STEADY_HAND.hard - 1))));
  }
  if (c.heavy !== 0) m *= 1 + c.heavy;
  const z = c.z;
  if (caught(c)) {
    // The way that the ball flies away from them is in `rough` and in how steep it can go. What is left is the jump.
    if (c.kind !== Kind.Tap) c.paceTrouble = 0;
    c.trouble = 1 + (m * (1 + (c.kind !== Kind.Over ? ARM.wild * Math.max(0, z - ARM.best) : 0)) - 1) * (1 - (p.racket?.sweet ?? 0));
    return c;
  }
  // Overheads get harder with every step back from the net.
  if (!glassy && (c.kind === Kind.Overhead || c.kind === Kind.High)) m *= 1 + 0.5 * Math.max(0, (c.arm ? ARM.from : 2.35) - z) + (c.arm ? ARM.wild * Math.max(0, z - ARM.best) : 0) + 0.07 * Math.max(0, Math.abs(c.y) - (c.arm ? ARM.back : 0) - 4);
  else if (z < 0.55) m *= 1 + 1.3 * (0.55 - z);
  else if (z > 1.55) m *= 1 + 0.3 * (z - 1.55);
  m *= 1 + 0.6 * c.halfVolley;
  const beyond = c.kind === Kind.Outside;
  const back = HALF_LENGTH - Math.abs(c.y);
  if (back < 0.7 && !beyond) c.room = 1 + 2.6 * (0.7 - back);
  if (atFoot(c)) c.room = 1 + BY_NET.tight * (1 - Math.abs(c.y) / BY_NET.foot);
  if (beyond) m *= STRANGE;
  if (beyond && rules >= Rules.Follow) c.pressed = OUT_OF_BREATH.short;
  if (c.kind === Kind.Behind || c.kind === Kind.Legs) m *= BLIND;
  const side = Math.abs(HALF_WIDTH - Math.abs(c.x));
  if (side < 0.4) m *= 1 + 0.5 * (0.4 - side);
  if (!c.forehand && !now) m *= 1 + p.backhandGap;
  c.trouble = m;
  if (rules >= Rules.Surer && calms(c)) {
    c.calm = unit(1 - green / CALM.green) * (1 - CALM.worn * unit(c.worn - WORN.first));
    const much = c.calm * unit((m * c.room - CALM.from) / (CALM.to - CALM.from));
    c.floats = Math.max(c.floats, CALM.up * much);
    c.rise = Math.max(c.rise, CALM.rise * much);
  }
  if (rules >= Rules.Surer && c.kind === Kind.Volley) c.tops = Math.max(CALM.volley.top, z + CALM.volley.over);
  if (p.racket) {
    // A big sweet spot forgives. It cannot make an easy ball easier.
    const left = 1 - p.racket.sweet;
    if (m > 1) c.trouble = 1 + (m - 1) * left;
    c.paceTrouble *= left;
    c.room = 1 + (c.room - 1) * left;
  }
  return c;
}

/**
 * One strong ball that they can only just get back is one thing, but by the third in a row they are always too late: they never get back to where they should be (Jesse: "after like the third strong volley it's either such a good volley that it is
 * a point, or that they force such a bad return that it is an easy tap out or easy smash"). `Rally.worn` counts them, up to `most`: a ball that is a scramble for less than `from` starts all over, and one for more than `to` counts in full. The second one is
 * still theirs (`first`); for every one after that the next is that much `more` of a scramble, comes `up` metres higher over the net, and is `wide` harder to hit well.
 */
export const WORN = { from: 0.15, to: 0.45, most: 3, first: 1, more: 0.8, before: { up: 0.8, wide: 2.5 }, up: 0.6, wide: 1 };
/**
 * Whoever has to run for a ball plays it on the run, and whoever has it come to them has all the time to set themselves (Jesse: "it should be made strong to play where the opponent is not standing, because he has to move before he can play the ball"). A run
 * counts `from` so many metres and in full from `to`, as long as they are only just there: with `ample` seconds to spare they have stopped again, with `scant` or less they are still going. Every ball in a row that the same one has to run for counts that much
 * `more`, up to `most` ("and then to the corner again because then he will need to move again"), and it counts for nothing when their partner played the last one, because then they had the time to get set. What it costs in full: that much `wide`r, `up` metres
 * higher over the net every time and up to `rise` more by bad luck, and as much of a scramble as a ball that is `pressed` so much. A ball within `still` metres of where they stand is an easy one, when they have `calm` seconds for it: it is what they make of it.
 * Out of the air it only counts away from the net, `air` times. Whoever is still walking up to the net is on the run too, as if they had come `walks` metres more: without that it paid to walk up behind every return, because then nobody has to run for balls after the bounce.
 */
export const MOVED = { from: 1.4, to: 2.7, scant: 0.7, ample: 1.4, wide: 1, up: 1, rise: 1.1, pressed: 0.8, stands: 1, still: 1.2, calm: 0.4, more: 0.5, most: 1.6, counts: 0.3, air: 1, walks: 3 };
export const movedOf = (ran: number, slack: number, chased: number): number =>
  chased === FRESH ? 0 : Math.min(MOVED.most, unit((ran - MOVED.from) / (MOVED.to - MOVED.from)) * unit((MOVED.ample - slack) / (MOVED.ample - MOVED.scant)) * (1 + MOVED.more * chased));
/** How much they could stay where they were for it, 0 to 1. */
export const standsOf = (ran: number, slack: number): number => unit((MOVED.from - ran) / (MOVED.from - MOVED.still)) * unit(slack / MOVED.calm);
const unit = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
/** For how much a run to such a ball counts: in full after the bounce, and out of the air as far as they are away from the net. */
export const runsFor = (kind: ContactKind, depth: number): number =>
  kind === Kind.Ground || kind === Kind.Glass || kind === Kind.High ? 1 : kind === Kind.Volley ? MOVED.air * unit((depth - 4) / 1.6) : 0;
/** The spread of a stroke at a ball that clipped the tape right in front of them: `least` for one that is hardly off its way, and `wide` for one that they just still get the edge of the racket on. `shaken` is for one that went another way altogether, and that they have to hit the moment they see where, and `up` is how many metres higher than they mean that one can go over the net. */
export const FOOLED = { least: 5, wide: 14, shaken: 8, up: 1.6 };
/** How much a last long step costs: what it asks of them at the least, up to all of it at the end of their reach. */
export const lungeOf = (c: Contact): number => (c.lunge > 0 ? CRAFT.lunge.least + (1 - CRAFT.lunge.least) * c.lunge : 0);
/** Outside nobody has a line to go by, and they come running. */
const STRANGE = 1.15;
/** And a lob on the run from out there, back over the fence, easily falls short, so they can smash it again: `short` is what `Contact.pressed` is then, and only for a lob. */
export const OUT_OF_BREATH = { short: 1.3 };
/** Whoever plays a ball that has passed them has their back to the net. */
const BLIND = 1.6;
/** They hit a hard ball on the way that it goes already, so less of it counts than for whoever has to stop it. */
const TURNED = 0.4;

/** What this player's own qualities make of a ball like this. */
function suits(p: SimPlayer, c: Contact, q: Qualities, by: (typeof CRAFT)['quality'], glassy: boolean): number {
  let hands = 1;
  if (c.kind === Kind.Volley) {
    c.paceTrouble *= Math.exp(-by.blocking * q.blocking);
    // Soft hands take the pace off a ball, but not the fright.
    hands = Math.exp(-by.hard * q.blocking * Math.min(1, Math.max(0, (c.speed - SOON) / (HARD - SOON))));
  }
  const side = c.forehand ? Math.exp(-by.forehand * q.forehand) : 1 + gapOf(p, q);
  if (!glassy && (c.kind === Kind.Overhead || c.kind === Kind.High)) return 1;
  return side * (glassy ? Math.exp(-by.offGlass * q.offGlass) : c.kind === Kind.Ground ? Math.exp(-by.beforeGlass * q.beforeGlass) : hands);
}

/** Metres per second at the racket from which blocking counts, and from which it counts for all it is worth: the hardest ball in five. */
const SOON = 9;
const HARD = 15;

/** Extra spread on the backhand. Some people have none, and with others you wait for it. */
export const gapOf = (p: SimPlayer, q: Qualities): number => Math.max(NO_GAP, p.backhandGap - CRAFT.quality.backhand * q.backhand);
const NO_GAP = -0.08;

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

/**
 * What good players do with a ball that is difficult, but not crazy (Jesse: "Level 0 players should be way better accuracy on a bit difficult balls [...] on strong volleys the spread was across the entire field. Like on some crazy volleys that
 * are hard and not where I am standing, I get it. But on just good volleys, the spread should be a bit lower. It is just that the balls should be a bit higher over the net, so it can easily be punished"): they don't go for more than there is
 * in it, and keep it under control by giving it height.
 *
 * Of the trouble between `from` and `to` only `keep` counts for where the ball goes, and of what a crazy ball has on top of that `beyond`. What a harder swing or a lot of slice costs on top of the ball itself stays what it was. Instead it goes up to `up` metres higher over the net every time,
 * and `rise` more now and then, both in full at `to`. A reflex on a ball of up to `loose.from` m/s is `loose.less` more accurate, and one on a ball of `loose.to` not at all. Whoever is as `green` as this has none of it yet, and a level 0 all.
 * From the third strong ball in a row on (`WORN`) they are too late for it, and the share `worn` is gone.
 *
 * And a volley stays a volley ("they were kind of looking like lobs instead of volleys. Like that should not happen"): `volley.up` and `volley.rise` are the most that one goes higher over the net than it was meant, and none is meant to get higher
 * than `volley.top` metres, or than `volley.over` above the racket for one that is hit up there, with up to `volley.luck` more for one that goes wrong.
 */
export const CALM = {
  from: 1.5, to: 9, keep: 0.42, beyond: 0.15, up: 0.4, rise: 0.55, green: 0.7, worn: 0.5,
  loose: { less: 0.35, from: 15, to: 25 },
  volley: { up: 0.6, rise: 1, top: 2.7, over: 0.8, luck: 0.4 },
};
/** The balls that it goes for: the ones that they play from the back, and volleys. A hard smash stays as hard as it is, and right at the net a ball just has to get over it. */
const calms = (c: Contact): boolean => !c.smashed && !atFoot(c) && (c.kind === Kind.Volley || c.kind === Kind.Ground || c.kind === Kind.Glass);
/** What is left of the trouble `t`. */
function calmed(t: number, calm: number): number {
  const { from, to, keep, beyond } = CALM;
  return t <= from ? t : t - calm * ((Math.min(t, to) - from) * (1 - keep) + Math.max(0, t - to) * (1 - beyond));
}

/** The trouble a ball gives for one particular shot. 1 is a training ball. */
export function troubleFor(c: Contact, s: Pick<Stroke, 'spec' | 'absorb' | 'through' | 'cut' | 'drive'>): number {
  const all = allTrouble(c, s);
  // A lob has all the height that there is already, and a boast first has to find their own glass.
  if (c.calm === 0 || s.spec.name === 'lob' || s.spec.name === 'boast' || s.spec.name === 'sidewall') return all;
  // What a harder swing or more slice costs on top of that is their own choice, and that still costs as much.
  const ball = allTrouble(c, { spec: s.spec, absorb: s.absorb, through: 0, cut: 0, drive: 0 });
  return calmed(ball, c.calm) * (all / ball);
}
/** All of the trouble of a ball, also what they keep under control. */
export const allTrouble = (c: Contact, { spec, absorb, through, cut, drive }: Pick<Stroke, 'spec' | 'absorb' | 'through' | 'cut' | 'drive'>): number =>
  c.trouble *
  (spec.name === 'lob' ? 1 : paid(c.eased, through)) *
  // Swinging at a hard ball with everything there is.
  (1 + CRAFT.hard.wild * through * c.hard) *
  (1 + c.hasty * cut) *
  (1 + drive * (CRAFT.drive.wide + CRAFT.drive.low * c.low)) *
  (1 + c.paceTrouble * absorb) *
  (spec.name === 'boast' ? 1 : c.room) *
  // Lifting a ball over them without a bounce is a matter of feeling, and one that comes hard or low hardly lets itself be lifted.
  (spec.name === 'lob' ? (c.kind === Kind.Volley ? LOB_VOLLEY : 1) * (1 + CRAFT.hard.lob * c.hard + CRAFT.low.lob * c.low + CRAFT.pinned.lob * c.pinned) : 1) *
  (c.kind !== Kind.Outside ? 1 : intoNet(c, spec.name) ? NARROW : c.slam && spec.name === 'ground' ? SLAM_WILD : 1);

/** From what a volley at the usual power pays for a hard ball to all of it for one with everything in it. */
const paid = (least: number, through: number): number => (least === 1 ? 1 : least + (1 - least) * through ** CRAFT.tempo.bend);

const LOB_VOLLEY = 1.35;
/** Between the post and the fence, turned around and on the run: what that asks of somebody. */
const NARROW = 3.5;
/** And a smash out of a jump, on the run, down through a gate of two metres high and wide. */
const SLAM_WILD = 3.5;

/** Nerves and tired legs. */
export function strainFactor(a: Attributes, s: Strain, rules: Rules = NOW): number {
  return (1 + 0.36 * s.fatigue) * (1 + s.pressure * (0.4 - 0.004 * (rules >= Rules.Craft ? besides(a, 'composure') : a.composure)));
}

export interface Spread {
  speed: number;
  lift: number;
  aim: number;
  spin: number;
  /** How far the average stroke is too low, in units of `lift`. */
  dip: number;
  /** See `Stroke.most`. */
  most: number;
  /** See `Stroke.tops`. */
  tops: number;
}

/**
 * Overall size of the error for a stroke, before it is split over speed, height and direction. Where it goes only counts for a ball that comes hard or that leaves no time:
 * see `turned`.
 */
export function spreadFactor(s: Stroke, c: Contact, strain: number, tx?: number, ty?: number): number {
  const f = s.spread * troubleFor(c, s) * strain;
  // Off their own glass there is no way that it came from.
  if (s.spec.name === 'boast' || s.spec.name === 'sidewall') return c.lunge > 0 || c.shaken > 0 ? Math.hypot(f, c.loose * CRAFT.lunge.boast) : f;
  if (c.stiff === 0) return c.lunge > 0 || c.shaken > 0 ? Math.hypot(f, c.loose * (s.spec.name === 'lob' ? CRAFT.lunge.lob : 1)) : f;
  const turn = tx === undefined || ty === undefined ? 1 : turned(c, tx, ty);
  if (c.loose === 0) return f * turn;
  // Two things that go wrong apart from each other: what these hands do with a ball like this, and that they had no time to use them.
  return Math.hypot(f, c.loose * (s.spec.name === 'lob' ? CRAFT.reflex.lob : 1)) * turn;
}

/** What it costs to send this ball to (tx, ty), as a factor: below 1 for straight back where it came from, and more and more above it the further from there. */
export function turned(c: Pick<Contact, 'x' | 'y' | 'vx' | 'vy' | 'stiff'>, tx: number, ty: number): number {
  const { dear, even } = CRAFT.turn;
  return c.stiff === 0 ? 1 : 1 + dear * c.stiff * (turnOf(c, tx, ty) - even);
}
/** From how hard a ball is to send another way (`Contact.stiff`) everybody also thinks of straight back, `deep` metres from the net. */
export const STRAIGHT: { from: number; deep: number; shots: readonly Shot[] } = { from: 0.3, deep: 7.2, shots: ['volley', 'ground', 'return'] };
/** Where a ball that goes back the way it came is `deep` metres from the net, but not in the side fence. */
export const straightBack = (c: Pick<Contact, 'x' | 'y' | 'vx' | 'vy'>, deep: number): number =>
  Math.max(-STRAIGHT_IN, Math.min(STRAIGHT_IN, c.x + (c.vx / (Math.abs(c.vy) || 1)) * -(Math.abs(c.y) + deep)));
const STRAIGHT_IN = 3.7;
/** How far (tx, ty) is from where the ball came from, seen from the racket: 0 up to `CRAFT.turn.from` degrees, 1 at `to`. */
export function turnOf(c: Pick<Contact, 'x' | 'y' | 'vx' | 'vy'>, tx: number, ty: number): number {
  const [dx, dy] = [tx - c.x, ty - c.y];
  const cos = -(c.vx * dx + c.vy * dy) / (Math.sqrt((c.vx * c.vx + c.vy * c.vy) * (dx * dx + dy * dy)) || 1);
  const { from, to } = CRAFT.turn;
  return Math.max(0, Math.min(1.5, (Math.acos(Math.max(-1, Math.min(1, cos))) / DEG - from) / (to - from)));
}

export function spreadOf(factor: number, out: Spread, s: Pick<Stroke, 'dip' | 'wobble' | 'most' | 'rough' | 'tops'> = PLAINLY): Spread {
  // Past a certain point a worse ball leads to a worse swing, not to a random one.
  const f = factor < 2.6 ? factor : 2.6 + (factor - 2.6) * 0.4;
  out.speed = SPEED_SIGMA * f * s.rough[0];
  out.lift = LIFT_SIGMA * f * s.rough[1];
  out.aim = AIM_SIGMA * f * s.rough[2];
  out.spin = SPIN_SIGMA * f * s.wobble;
  out.dip = s.dip;
  out.most = s.most;
  out.tops = s.tops;
  return out;
}
const PLAINLY = { dip: 0, wobble: 1, most: Infinity, rough: FINE, tops: Infinity };

/** The same on the backhand in points from before `Rules.Unaided`: only for a bajada, and for every ball the same. */
const HIGH_BACKHAND = 0.78;

/**
 * What a drive, a return or a bajada loses on a ball that brings no pace of its own (Jesse: "players should not be able to generate so much power out of nothing with a backhand bajada"). A ball that comes at them at `from` m/s or
 * less gives nothing, and one that comes at `to` gives back the share `gives` of the loss. Off the back glass it goes the same way as the stroke, so there it never gives anything.
 *
 * Every pair is what goes off the usual pace, and what goes off everything that they hit it harder than that. On the forehand there is a full swing in any ball, `forehand`, and for a bajada from `above` on, where it is hit down from
 * over the shoulder; `level` is what goes off that further down. On the backhand it depends on the height: `backhand` up to the first height of `hip` (of a harder swing only `before` in points from before `Rules.Wears`), `chest` from the second one up, where a one-handed arm has the least. There a
 * bajada is a high drive with hardly more behind it, so `flat` of what it is faster than a drive is gone as well. A ball of `push` m/s takes no arm at all, so nothing goes off that, and the first of a pair counts in full from `swung`.
 *
 * Whoever has a bigger gap between the two sides than `usual` loses more, `gap` times as much for every point of it, and a player with a good backhand less, but never less or more than the two of `weak`. And a bit of what a harder
 * swing gives is always left: nobody loses more of it than `most`, so the bar of the power never does nothing.
 */
export const UNAIDED = {
  from: 5, to: 12, gives: 0.7,
  forehand: [0, 0.12], level: [0.08, 0.3], above: 1.9,
  backhand: [0.05, 0.7], before: 0.5, chest: [0.18, 0.75], hip: [0.85, 1.2], flat: 0.8, push: 9, swung: 18,
  gap: 1.2, usual: 0.2, weak: [0.6, 1.3], most: 0.85,
} as const;

/** From this high off the glass it can be a bajada. */
const BAJADA_FROM = 1.25;

/** How little pace a ball brings that they can use, 0 to 1. */
function deadOf(c: Contact): number {
  const comes = c.vy * Math.sign(c.y);
  return 1 - UNAIDED.gives * Math.min(1, Math.max(0, (comes - UNAIDED.from) / (UNAIDED.to - UNAIDED.from)));
}

/** The strokes that are a full swing at a ball after the bounce. */
const swings = (shot: Shot): boolean => shot === 'ground' || shot === 'return' || shot === 'bajada';

/** What a ball that brings too little pace of its own takes off a stroke, as a share: off a usual swing (`i` 0), or off all that they hit it harder than that (1). */
export function lacking(c: Contact, shot: Shot, i: 0 | 1): number {
  if (c.dead === 0 || !swings(shot)) return 0;
  const { forehand, level, above, backhand, chest, hip, most } = UNAIDED;
  if (c.forehand) return c.dead * mix(forehand[i], level[i], shot === 'bajada' ? Math.min(1, Math.max(0, (above - c.z) / (above - BAJADA_FROM))) : 0);
  return Math.min(most, c.dead * c.weak * mix(i ? c.limp : backhand[0], chest[i], Math.min(1, Math.max(0, (c.z - hip[0]) / (hip[1] - hip[0])))));
}
/** Outside they come running, and hit it as they pass it. */
const ON_THE_RUN = 0.75;
/** And out of a jump, down through the gate, they hit it as hard as they can. */
export const SLAMMED = 1;
/** Into the net from behind it is a punch, because the net stops the ball: this many times as fast as a drop shot. */
const INTO_NET = 1.5;

/** What a volley with the arm stretched all the way out loses of the pace that it has more than a usual one. */
export const STRAIN = { pace: 0.85 };

/** A smash with everything behind it takes somebody who is under the ball in time: with a `comfort` below `from` it loses pace, up to the share `less` at `to`, and just as much for a ball that is as `scant` as this: it came fast, or it hardly drops yet. Then it seldom flies home or out any more, see `KICK`. */
export const READY = { from: 0.65, to: 0.42, scant: 0.4, less: 0.22 };

/**
 * And the best get more behind one that they are ready for: this share more (`before` until `Rules.Returns`), all of it at level 0, a little on top of that for whoever smashes even better, and
 * nothing for whoever is as `green` as this (about level 3). So from halfway up the court a kick still flies home or out for them.
 */
export const LOADED = { more: 0.12, before: 0.05, green: 0.4 };

/** A tap out with a step into it is this many times as fast as one out of a jump, after a ball that flies away from them. */
const STEPPED_IN = 1.15;

/** Speed over the ground this player gives the shot, in m/s. */
export function paceOf({ spec, pace, far, through, extra, over, hurried }: Stroke, c: Contact): number {
  // An arm that is stretched all the way out can't swing, so more than the usual pace is not in it.
  let v = c.strained > 0 ? pace * (1 - STRAIN.pace * c.strained * extra) : pace;
  // No time means no swing, but a volley with everything in it hardly needs one.
  v *= 1 - 0.35 * c.rush * (1 - through);
  const full = c.arm ? ARM.from : 2.5;
  if (c.z < full && smashed(spec.name)) v *= 1 - 0.35 * (full - c.z);
  if (c.unready > 0 && smashed(spec.name)) v *= 1 - READY.less * hurried * c.unready;
  if (c.loaded > 0 && smashed(spec.name)) v *= 1 + c.loaded;
  // Whoever is on the way back hits it from behind the head.
  if (far) v -= far * Math.max(0, v - CRAFT.far.above) * Math.max(0, Math.min(CRAFT.far.to, Math.abs(c.y) - (c.arm && c.kind !== Kind.Volley ? ARM.back : 0)) - CRAFT.far.from);
  if (c.dead > 0) {
    const swing = pace * (1 - extra);
    const { push, swung } = UNAIDED;
    v *= (1 - (1 - extra) * lacking(c, spec.name, 0) * Math.min(1, Math.max(0, (swing - push) / (swung - push))) - extra * lacking(c, spec.name, 1)) * (c.forehand ? 1 : 1 - UNAIDED.flat * over);
  }
  else if (c.skims && !c.forehand && spec.name === 'bajada') v *= HIGH_BACKHAND;
  if (c.flair && c.kind === Kind.Volley && Math.abs(c.y) < AT_NET) v *= c.flair.net.pace;
  if (c.kind === Kind.Outside) v *= intoNet(c, spec.name) ? INTO_NET : c.slam ? SLAMMED : ON_THE_RUN;
  if (c.kind === Kind.Tap) v *= STEPPED_IN;
  // Without the time to swing, how fast it goes back is up to the ball and not to the arm.
  if (c.reflex > 0) v = mix(v, Math.min(v, CRAFT.reflex.pace + CRAFT.reflex.back * Math.max(0, c.speed - CRAFT.reflex.from)), c.reflex);
  if (c.lunge > 0) v = mix(v, Math.min(v, c.dive > 0 ? CRAFT.dive.pace : CRAFT.lunge.pace), lungeOf(c));
  return v;
}

const G = 9.81;
/** How much topspin pulls the ball down and slice holds it up, in m/s2 for every rad/s. */
export const LIFT = 0.02;

/**
 * Where a straight ball from outside the court to (tx, ty) comes in: how far along the way that is, as a share, and how far along the
 * court. Null for a ball that is hit inside.
 */
export function entryOf(c: Pick<Contact, 'x' | 'y'>, tx: number, ty: number): { share: number; y: number } | null {
  const beyond = Math.abs(c.x) - HALF_WIDTH;
  if (beyond <= 0) return null;
  entry.share = beyond / (Math.abs(c.x) - tx * Math.sign(c.x));
  entry.y = c.y + (ty - c.y) * entry.share;
  return entry;
}
const entry = { share: 0, y: 0 };
/** Metres over the fence for a lob from outside. */
const OVER_FENCE = 0.55;
/** Nobody hits a ball higher than this many seconds of flight, however close to the fence they are. */
const HIGHEST = 3;

/** How high a boast may get to the glass, in metres: above the glass is wire, and there it drops dead. */
const UNDER_WIRE = 2.4;
/** Share of its speed that a boast keeps at the glass. */
const KEEPS = 0.66;
/** The longest flight of a boast that still meets the glass and not the wire above it: from far away it cannot go as high. */
function onGlass(c: Contact, ty: number): number {
  const there = HALF_LENGTH - Math.abs(c.y);
  const share = there / (there + (HALF_LENGTH + Math.abs(ty)) / KEEPS);
  return Math.sqrt((2 * (UNDER_WIRE - c.z * (1 - share))) / (G * share * (1 - share)));
}

/**
 * Flight time to the target: as fast as the pace allows, but long enough to clear the net.
 * Works on a drag-free path; the launch solver corrects for the air afterwards.
 */
export function flightTime(c: Contact, s: Stroke, tx: number, ty: number): number {
  if (s.apex > 0) {
    // A better lobber can afford a lower, faster lob. Never below racket height.
    const top = Math.max(c.z + 1, s.apex * (c.flair && s.spec.name === 'lob' ? c.flair.loft : 1));
    const usual = Math.sqrt((2 * (top - c.z)) / G) + Math.sqrt((2 * top) / G);
    if (atFoot(c)) return Math.max(usual, overOwn(c, Math.abs(c.y) / Math.abs(ty - c.y), c.x, LOB_ROOM));
    if (c.kind === Kind.Behind) return Math.min(usual, onGlass(c, ty));
    const over = entryOf(c, tx, ty);
    if (!over) return usual;
    const { share } = over;
    const need = sideFenceHeight(Math.abs(over.y)) + OVER_FENCE - c.z * (1 - share);
    return Math.max(usual, Math.min(HIGHEST, Math.sqrt((2 * need) / (G * share * (1 - share)))));
  }
  const from = startX(c, s.spec.name);
  const dx = tx - from;
  const dy = ty - c.y;
  const dist = Math.sqrt(dx * dx + dy * dy);
  // Steep down from close by: then most of the way is down.
  if (caught(c) && s.spec.name !== 'touch') return Math.hypot(dist, c.z - (intoNet(c, s.spec.name) ? netSpot(c) : 0)) / paceOf(s, c);
  if (c.slam && s.spec.name === 'ground') return Math.hypot(dist, c.z) / paceOf(s, c);
  const g = G + LIFT * s.pull;
  let time = dist / paceOf(s, c);
  // Slower than this takes a higher ball and a harder swing: that is a lob. `hand` is 0 in points from before there was a dial for spin.
  if (s.hand) time = Math.min(time, Math.sqrt((2 * Math.hypot(dist, c.z)) / Math.max(G, g)));
  // Clearing the net: solve z_net >= height + margin for the flight time.
  if (c.past) return time;
  const share = Math.abs(c.y) / Math.abs(dy);
  const atNet = from + dx * share;
  // Whoever goes around the post from outside the court has nothing to go over.
  if (Math.abs(atNet) > HALF_WIDTH) return time;
  const need = netHeight(atNet) + s.margin * (1 - CRAFT.hard.flat * s.through * c.hard) - c.z * (1 - share);
  if (s.tops < Infinity) time = Math.min(time, upTo(c.z, s.tops));
  if (need > 0) {
    const min = Math.sqrt((2 * need) / (g * share * (1 - share)));
    if (min > time) time = min;
  }
  if (from !== c.x) time = Math.min(time, underWire(c, tx, ty));
  // Whoever only just gets the racket in the way does not hit it: it floats back. Unless they swing at it anyway.
  if (c.jam && s.through < 1) {
    const before = time;
    const slowest = Math.sqrt((2 * Math.hypot(dist, c.z)) / Math.max(G, g));
    if (slowest > time) time += (slowest - time) * Math.min(CRAFT.jam.most, CRAFT.jam.loose * c.jam * c.kept) * (1 - s.through);
    // Off their own side glass it may not float over the glass and into the wire. That was forgotten before `Rules.Reflex`.
    if (from !== c.x && c.time < Infinity) time = Math.min(time, underWire(c, tx, ty));
    if (s.tops < Infinity) time = Math.min(time, Math.max(before, upTo(c.z, s.tops)));
  }
  return time;
}
/** How long a ball is in the air that gets `top` metres high, from a racket at `z`. */
const upTo = (z: number, top: number): number => Math.sqrt((2 * Math.max(0, top - z)) / G) + Math.sqrt((2 * top) / G);

/** A ball that goes off the own side glass first may not float higher than this after a few strong volleys in a row (see `WORN`), or it only gets to the wire above that glass. */
const UNDER_THE_FENCE = 0.8;
/** How many metres higher over the net this stroke goes every time: see `Contact.floats`. */
export const floatOf = (c: Contact, s: Stroke): number =>
  s.apex > 0 ? 0 : s.tops < Infinity ? Math.min(c.floats, CALM.volley.up) : s.spec.name === 'sidewall' && c.worn > 0 ? Math.min(c.floats, UNDER_THE_FENCE) : c.floats;
/** How much higher over the net than it was meant this stroke comes up, in metres, for a standard normal draw. */
export const comesUp = (c: Contact, s: Stroke, luck: number): number => {
  const soft = Math.max(s.gentle, s.spec.name === 'ground' || s.spec.name === 'return' ? CRAFT.pressed.drive : 0);
  const rise = c.pressed > 0 && c.kind !== Kind.Outside ? Math.max(c.rise, CRAFT.pressed.up * c.pressed * soft) : c.rise;
  return rise === 0 || s.apex > 0 ? 0 : Math.min(s.tops < Infinity ? CALM.volley.rise : HIGHEST_RISE, floatOf(c, s) + rise * (1 - CRAFT.rise.through * s.through) * Math.max(0, luck));
};
/** How many metres further than it was meant this ball comes down, for a standard normal draw: a lob off a ball that keeps coming falls short, and a soft ball goes long. See `CRAFT.pressed`. */
export const strays = (c: Contact, s: Stroke, luck: number): number =>
  c.pressed === 0 || luck <= 0 ? 0 : s.spec.name === 'lob' ? -Math.min(SHORTEST, CRAFT.pressed.short * c.pressed * luck) : c.kind === Kind.Outside ? 0 : Math.min(LONGEST, CRAFT.pressed.long * c.pressed * s.gentle * luck);
const SHORTEST = 4;
const LONGEST = 3;
const HIGHEST_RISE = 1.8;
/** The flight time to the same place for a ball that goes over the net `up` metres higher than one of `time` seconds. */
export function raised(time: number, c: Contact, s: Stroke, ty: number, up: number): number {
  if (up <= 0 || c.past) return time;
  const share = Math.abs(c.y) / Math.abs(ty - c.y);
  const longer = Math.sqrt(time * time + (2 * up) / (Math.max(G / 2, G + LIFT * s.pull) * share * (1 - share)));
  return s.tops < Infinity ? Math.min(longer, Math.max(time, upTo(c.z, s.tops))) : longer;
}

/** The shortest flight that is `room` metres above their own net when it gets there, at `x`, with this `share` of its way behind it. */
const overOwn = (c: Contact, share: number, x: number, room: number): number => Math.sqrt((2 * Math.max(0, netHeight(x) + room - c.z * (1 - share))) / (G * share * (1 - share)));
const LOB_ROOM = 0.35;

/** Spin vector for a shot that travels in direction (dx, dy). */
function setSpin(l: Launch, s: Stroke, dx: number, dy: number): void {
  const d = Math.sqrt(dx * dx + dy * dy);
  const top = s.top * s.spin;
  // Topspin turns the front of the ball down: axis is (-dy, dx) for direction (dx, dy).
  l.wx = (-top * dy) / d;
  l.wy = (top * dx) / d;
  // Sidespin belongs to the arm: it turns the same way wherever the ball goes, and the other way for a left-hander.
  // Until the end of 2026 it followed the corner the ball was heading for. Old points still go that way.
  l.wz = s.side * s.spin * (s.hand || (dx >= 0 ? 1 : -1) * Math.sign(dy));
}

/** Solves the launch that lands on the target in `time` seconds. Writes it to `l`. */
export function solveLaunch(ph: Physics, s: Stroke, c: Contact, time: number, tx: number, ty: number, l: Launch): void {
  l.x = c.x;
  l.y = c.y;
  l.z = c.z;
  l.lent = s.lent;
  const dx = tx - c.x;
  const dy = ty - c.y;
  if (s.spec.name === 'boast') {
    solveBoast(ph, s, c, time, tx, ty, l);
    return;
  }
  if (s.spec.name === 'sidewall') {
    solveSide(ph, s, c, time, tx, ty, l);
    return;
  }
  setSpin(l, s, dx, dy);
  l.vx = dx / time;
  l.vy = dy / time;
  const up = intoNet(c, s.spec.name) ? netSpot(c) : 0;
  l.vz = 0.5 * G * time - (c.z - up) / time;
  // Rough steps first: only the last correction has to be exact.
  for (let i = 0; i < 3; i++) {
    const e = freeFlight(ph, l, time, null, i === 2 ? 0.05 : 0.1);
    l.vx += ((tx - e.x) / time) * 1.08;
    l.vy += ((ty - e.y) / time) * 1.08;
    l.vz += (((up || 0.033) - e.z) / time) * 1.04;
  }
}

/** Off the own back glass, up and over the net. */
function solveBoast(ph: Physics, s: Stroke, c: Contact, time: number, tx: number, ty: number, l: Launch): void {
  const back = Math.sign(c.y);
  const toWall = HALF_LENGTH - Math.abs(c.y);
  const toTarget = HALF_LENGTH + Math.abs(ty);
  l.wx = 0;
  l.wy = 0;
  l.wz = 0;
  if (s.top !== 0) setSpin(l, s, tx - c.x, back * (toWall + toTarget));
  // Before the wall the ball is faster than after it.
  l.vx = (tx - c.x) / time;
  l.vy = (back * (toWall + toTarget / KEEPS)) / time;
  l.vz = 0.5 * G * time - c.z / time + 0.8;
  for (let i = 0; i < 7; i++) {
    const e = freeFlight(ph, l, time, 'back', STEP_BOAST);
    l.vx += ((tx - e.x) / time) * 1.05;
    l.vy += ((e.y - ty) / time) * 1.35;
    l.vz += ((0.033 - e.z) / time) * 1.02;
  }
}
const STEP_BOAST = 0.02;

/** Off the own side glass and across the court. */
function solveSide(ph: Physics, s: Stroke, c: Contact, time: number, tx: number, ty: number, l: Launch): void {
  const side = Math.sign(c.x);
  l.wx = 0;
  l.wy = 0;
  l.wz = 0;
  if (s.top !== 0) setSpin(l, s, tx - c.x, ty - c.y);
  l.vx = (startX(c, 'sidewall') - tx) / (time * BACK_ACROSS);
  l.vy = (ty - c.y) / time;
  l.vz = 0.5 * G * time - c.z / time;
  // At least this fast across, or it never gets to the glass.
  const least = (1.5 * (HALF_WIDTH - Math.abs(c.x))) / time;
  for (let i = 0; i < 7; i++) {
    const e = freeFlight(ph, l, time, 'side', STEP_BOAST);
    l.vx = side * Math.max(least, side * (l.vx - (tx - e.x) / (time * BACK_ACROSS)));
    l.vy += ((ty - e.y) / time) * 1.1;
    l.vz += ((0.033 - e.z) / time) * 1.02;
  }
}
/** The longest flight off the own side glass that meets it below the wire of an older court. Nobody plays it higher than that now that the glass goes on: it only saves the ones that went wrong. */
function underWire(c: Contact, tx: number, ty: number): number {
  const share = shareToSide(c, tx);
  const glass = sideGlassHeight(Math.abs(c.y) - share * (Math.abs(c.y) + Math.abs(ty)), false) - WIRE_ROOM;
  return Math.sqrt((2 * Math.max(0.1, glass - c.z * (1 - share))) / (G * share * (1 - share)));
}
const WIRE_ROOM = 0.35;
/** The part of its way to `tx` that a ball has behind it when it gets to the own side glass. */
export function shareToSide(c: Pick<Contact, 'x'>, tx: number): number {
  const before = (HALF_WIDTH - Math.abs(c.x)) * BACK_ACROSS;
  return before / (before + HALF_WIDTH - tx * Math.sign(c.x));
}
/** Share of its speed across the court that a ball keeps at the own side glass, on average. */
const BACK_ACROSS = 0.72;
/**
 * Where a ball seems to come from, across the court. One off the own side glass flies on as if it was hit from behind that glass, which is all
 * that everything about its way over the net has to know.
 */
export const startX = (c: Pick<Contact, 'x'>, shot: Shot): number =>
  shot === 'sidewall' ? Math.sign(c.x) * (HALF_WIDTH + (HALF_WIDTH - Math.abs(c.x)) * BACK_ACROSS) : c.x;

/** Applies execution error: `e*` are standard normal draws. */
export function perturb(l: Launch, s: Spread, eSpeed: number, eLift: number, eAim: number, eSpin: number): void {
  const flat = Math.sqrt(l.vx * l.vx + l.vy * l.vy);
  const speed = Math.sqrt(flat * flat + l.vz * l.vz) * Math.min(s.most, Math.max(0.35, 1 + s.speed * eSpeed));
  const lift = Math.atan2(l.vz, flat) + s.lift * (eLift - s.dip);
  const aim = Math.atan2(l.vx, l.vy) + s.aim * eAim;
  const h = speed * Math.cos(lift);
  l.vx = h * Math.sin(aim);
  l.vy = h * Math.cos(aim);
  l.vz = speed * Math.sin(lift);
  if (s.tops < Infinity) l.vz = Math.min(l.vz, Math.sqrt(2 * G * Math.max(0, s.tops + CALM.volley.luck - l.z)));
  const k = Math.max(0, 1 + s.spin * eSpin);
  l.wx *= k;
  l.wy *= k;
  l.wz *= k;
}

/** Shots that make sense for a contact. The order is the order on screen. */
const specs = (names: Shot[]): readonly ShotSpec[] => names.map((n) => SHOT_SPECS[n]);

const SERVE = specs(['serve']);
const RETURN = specs(['return', 'chiquita', 'lob']);
const HIGH = specs(['bandeja', 'vibora', 'rulo', 'smash', 'kick']);
const JUMP = specs(['bandeja', 'rulo', 'smash', 'kick']);
/** Without the time to get ready for more. */
const HASTY = specs(['smash']);
/** With the time for a full swing, but for a ball that doesn't drop from high enough to get under it and place it. */
const BRISK = specs(['smash', 'kick']);
/** How hard and with how much spin is up to whoever hits it: a block and a drop volley are volleys too. */
const VOLLEYS = specs(['volley', 'lob']);
const JUST_BLOCK = specs(['volley']);
const GROUNDS = specs(['ground', 'chiquita', 'lob']);
const SHORT_GROUNDS = specs(['ground', 'chiquita', 'drop', 'lob']);
const GLASS = specs(['ground', 'chiquita', 'lob']);
const GLASS_HIGH = specs(['bajada', 'ground', 'chiquita', 'lob']);
const GLASS_TIGHT = specs(['ground', 'chiquita', 'lob', 'boast']);
/** From outside the court: through the gate, or back over the fence. */
const OUTSIDE = specs(['ground', 'lob']);
/** With everything stretched, after the bounce: get under it, and send it back low or high. */
const DUG = specs(['ground', 'lob']);
const DUG_RETURN = specs(['return', 'lob']);
/** For whoever has been passed. */
const PASSED = specs(['boast']);
/** And for whoever has caught up with it, and likes to show off. */
const BETWEEN_LEGS = specs(['tweener']);
const WILLY = specs(['front']);
/** For a smash that goes back over the net by itself: before it does, when they barely get to it, and once it has. */
const TAPPED = specs(['tapout']);
const TOUCHED = specs(['touch']);
const HOOKED = specs(['hook']);
/** From past the net: into it from behind as well, and through the gate only from right beside it. */
const JUST_PAST = specs(['drop', 'ground', 'lob']);
const FAR_PAST = specs(['drop', 'lob']);
/** Where no way leads through it. */
const OVER = specs(['lob']);
/** For a ball that lies right in front of their own net: just over it, and only from a bit further away over them as well. */
const JUST_LIFT = specs(['drop']);
const LIFTS = specs(['drop', 'lob']);
/** The longest that a lob from there may be in the air, in seconds: a longer one would have to go straight up. */
const STEEPEST = 2.5;
const lobable = (c: Contact): boolean => overOwn(c, Math.abs(c.y) / (Math.abs(c.y) + LOB_DEEP), c.x, LOB_ROOM) < STEEPEST;
const LOB_DEEP = 7.5;
/** Metres from the net from which a drop shot is out of reach for most people. */
const DROP_FROM = 6;
/** Whether a drive with hardly any power is a drop shot from here: after the bounce, and not too far back, unless somebody is known for it. */
export const dropsFrom = (c: Contact): boolean =>
  c.tidy && c.lunge === 0 && (c.kind === Kind.Ground || c.kind === Kind.Glass || c.kind === Kind.High) && Math.abs(c.y) < Math.max(DROP_FROM, c.flair?.dropFrom ?? 0);
/** What a choice comes down to for where people go afterwards: a drive that soft is a drop shot. */
export const meant = (ch: Swing, c: Contact): Shot => (ch.shot === 'ground' && (ch.power ?? 0) <= -0.75 && dropsFrom(c) ? 'drop' : ch.shot);
/** For whoever can play a drop shot from the back. */
const DROPS = new Map([GROUNDS, GLASS, GLASS_HIGH, GLASS_TIGHT].map((list) => [list, [...list.slice(0, 2), SHOT_SPECS.drop, ...list.slice(2)] as readonly ShotSpec[]]));

/**
 * The most topspin that a smash can get, on its own dial. Up the back of the ball is a swing that has to be prepared, so without the time for a
 * kick it doesn't get anywhere near one.
 */
export const mostRoll = (c: Contact): number => (overheads(c) === HASTY ? HASTY_ROLL : 1);
const HASTY_ROLL = 0.55;

export function legalShots(c: Contact, isReturn: boolean): readonly ShotSpec[] {
  if (c.lunge > 0 && c.kind !== Kind.Behind) return c.kind === Kind.Volley ? (c.stops ? JUST_BLOCK : VOLLEYS) : isReturn ? DUG_RETURN : DUG;
  const usual = usualShots(c, isReturn);
  const list = c.flair && !isReturn && Math.abs(c.y) < c.flair.dropFrom ? (DROPS.get(usual) ?? usual) : usual;
  return besideGlass(c) ? withSide(list) : list;
}
/** The same list with a boast off the side glass at the end. */
function withSide(list: readonly ShotSpec[]): readonly ShotSpec[] {
  let longer = SIDES.get(list);
  if (!longer) SIDES.set(list, (longer = [...list, SHOT_SPECS.sidewall]));
  return longer;
}
const SIDES = new Map<readonly ShotSpec[], readonly ShotSpec[]>();

const overheads = (c: Contact): readonly ShotSpec[] =>
  c.time < PREPARED.calm || (c.time < Infinity && c.kind === Kind.Overhead && -c.vz < PREPARED.drops) ? HASTY : c.brisk ? BRISK : c.arm && c.z > ARM.side ? JUMP : HIGH;

/** Whether there is time to turn around with it and hit it into the glass. */
const turnsAway = (c: Contact): boolean => !c.braced || boastable(c.speed, c.time);

function usualShots(c: Contact, isReturn: boolean): readonly ShotSpec[] {
  const depth = Math.abs(c.y);
  if (atFoot(c)) return lobable(c) ? LIFTS : JUST_LIFT;
  switch (c.kind) {
    case Kind.Serve:
      return SERVE;
    case Kind.Overhead:
      return overheads(c);
    case Kind.High:
      // Off the glass there is no overhead, however high it comes.
      return c.aside ? GLASS : c.walls ? GLASS_HIGH : overheads(c);
    case Kind.Volley:
      return c.stops ? JUST_BLOCK : VOLLEYS;
    case Kind.Outside:
      if (c.slam) return slamOpen(c) ? OUTSIDE : OVER;
      if (netOpen(c)) return gateOpen(c) ? JUST_PAST : FAR_PAST;
      return gateOpen(c) ? OUTSIDE : OVER;
    case Kind.Behind:
      return PASSED;
    case Kind.Legs:
      return BETWEEN_LEGS;
    case Kind.Front:
      return WILLY;
    case Kind.Tap:
      return TAPPED;
    case Kind.Leap:
      return c.barely ? TOUCHED : TAPPED;
    case Kind.Over:
      return HOOKED;
    case Kind.Ground:
      if (isReturn) return RETURN;
      if (depth > 8.4) return turnsAway(c) ? GLASS_TIGHT : GROUNDS;
      return depth < DROP_FROM ? SHORT_GROUNDS : GROUNDS;
    default:
      if (isReturn) return RETURN;
      // A bajada is for a ball that comes back high off the glass behind them.
      if (c.z > BAJADA_FROM && depth < 8.6 && !c.aside) return GLASS_HIGH;
      return depth > 8.4 && turnsAway(c) ? GLASS_TIGHT : GLASS;
  }
}

/** One way to play a shot that comes to mind: how to hit it, and where people usually aim it. */
export interface Idea extends Swing {
  spec: ShotSpec;
  /** What it is a matter of, for whoever likes one thing more than another: see `PUNCH`. */
  as: ShotSpec;
  targets: ShotSpec['targets'];
}

const idea = (shot: Shot, as: Shot, power: number, spin: number): Idea => ({ shot, risk: riskAt(power), power, spin, spec: SHOT_SPECS[shot], as: SHOT_SPECS[as], targets: SHOT_SPECS[as].targets });
/** A flat smash with everything behind it: the first thing that comes to mind really close to the net, since `Rules.Bullet`. Not through the middle, where whoever runs in for it is waiting. */
export const HARD_FLAT: Idea = { ...idea('smash', 'smash', 1, SPINS.smash.usual), targets: SHOT_SPECS.smash.targets.filter(([across]) => across !== 0) };
const PLAIN: readonly (readonly Idea[])[] = SHOTS.map((shot) => [idea(shot, shot, 0, SPINS[shot].usual), ...(shot === 'kick' ? [idea(shot, shot, 0.5, 1), idea(shot, shot, 1, SPINS.kick.usual)] : []), ...(shot === 'smash' ? [HARD_FLAT] : []), ...(shot === 'rulo' ? [idea(shot, shot, 0.25, 1)] : [])]);
const PUNCHES: readonly Idea[] = [idea('volley', 'volley', 0, SPINS.volley.usual), idea('volley', 'block', -0.5, SPINS.volley.usual), idea('volley', 'drop', -1, 0.5)];

/** The first thoughts about a shot. Nobody thinks of a drop volley from far away or from the ankles. */
export const ideasFor = (spec: ShotSpec, c: Contact): readonly Idea[] =>
  atFoot(c) ? overNet(PLAIN[spec.id]!, c) : spec.name === 'sidewall' ? offTheSide(PLAIN[spec.id]!, c) : spec.name !== 'volley' ? (c.kind === Kind.Outside ? throughGate(PLAIN[spec.id]!, c) : caught(c) ? upClose(PLAIN[spec.id]!, c) : PLAIN[spec.id]!) : dropable(c) ? PUNCHES : FAR_PUNCHES;
const FAR_PUNCHES = PUNCHES.slice(0, 2);
const dropable = (c: Contact): boolean => c.z > 0.6 && Math.abs(c.y) < 5.5;

/** Every power with the usual spin, and the ends of the dial of spin for a full, a normal and an easy swing. */
const WIDE: readonly (readonly Idea[])[] = SHOTS.map((shot) => {
  const { usual, tries } = SPINS[shot];
  const as = (power: number): Shot => (shot !== 'volley' ? shot : power === -1 ? 'drop' : power === -0.5 ? 'block' : 'volley');
  return [
    ...(shot === 'volley' ? [-1, -0.5, 0, 0.5, 1] : [-0.5, 0, 0.5, 1]).map((p) => idea(shot, as(p), p, usual)),
    ...(shot === 'volley' ? [-1, -0.5, 0] : [-0.5, 0]).flatMap((p) => tries.map((s) => idea(shot, as(p), p, s))),
    idea(shot, as(1), 1, tries.at(-1)!),
  ];
});
/** The drop shot as the soft end of a drive: with the slice of a drop shot, and with all of it. */
const SOFT_DRIVES: readonly Idea[] = [...WIDE[SHOT_SPECS.ground.id]!, idea('ground', 'drop', -1, DROP_SLICE), idea('ground', 'drop', -1, -1)];
/** Everything about a shot that is worth trying in a search: from soft to hard, and with less and more spin. */
export const allIdeasFor = (spec: ShotSpec, c: Contact): readonly Idea[] =>
  atFoot(c) ? overNet(WIDE[spec.id]!, c) : spec.name === 'sidewall' ? offTheSide(WIDE[spec.id]!, c) : spec.name === 'volley' && !dropable(c) ? WIDE_FAR : c.kind === Kind.Outside ? throughGate(WIDE[spec.id]!, c) : caught(c) ? upClose(WIDE[spec.id]!, c) : spec.name === 'ground' && dropsFrom(c) ? SOFT_DRIVES : spec.name === 'smash' && mostRoll(c) < 1 ? HASTY_SMASHES : WIDE[spec.id]!;
const HASTY_SMASHES = WIDE[SHOT_SPECS.smash.id]!.map((i) => ({ ...i, spin: Math.min(i.spin!, HASTY_ROLL) }));
const WIDE_FAR = WIDE[SHOT_SPECS.volley.id]!.filter((i) => i.power! > -1);

/** Where along the gate a ball can come in, from the net: around the post on their side, or over the net from ours. */
const LINES = [0.3, 0.68, -0.5] as const;
const DEPTHS = [3.4, 5.4, 7.6] as const;
/** Metres from the edge of the gate that somebody aims for at the most, with the ball. */
export const GATE_EDGE = GATE - 0.14;

type Place = Pick<Contact, 'x' | 'y'> & Partial<Pick<Contact, 'past' | 'posts'>>;
/** Which way along the court the opponents are, for whoever hits this ball: 1 or -1. */
const theirs = (c: Place): number => (c.past ? 1 : -1) * Math.sign(c.y);
/** Metres from the net on the side of whoever hits it, less than 0 past it. */
const short = (c: Place): number => (c.past ? -1 : 1) * Math.abs(c.y);

/** The place nearest to (x, y) that a straight ball from here can get to through the gate, on the other side of the net from `c`. */
export function gateAim(c: Place, x: number, y: number): [number, number] {
  const side = Math.sign(c.x);
  const far = Math.abs(c.x);
  const dir = theirs(c);
  const from = short(c);
  const across = (depth: number, line: number): number => far - ((far - HALF_WIDTH) * (depth + from)) / (line + from);
  const line = Math.max(-GATE_EDGE, 0.15 - from);
  // From far out every line through it goes to the other side fence, so deep is out of reach. From close to the fence short is.
  let depth = Math.max(NEAREST, Math.min(DEEPEST, y * dir));
  // Between just inside the post and well outside it there is no aim: that ball goes into the post, or so close past it that it seems to go through the net.
  const wide = c.posts && !c.past ? aroundPost(far, from) : 0;
  const last = wide > GATE_EDGE ? INSIDE_POST : GATE_EDGE;
  while (depth > NEAREST && across(depth, last) < 0.5 - HALF_WIDTH) depth -= 0.2;
  while (depth < DEEPEST && across(depth, line) > HALF_WIDTH - 0.3) depth += 0.2;
  const least = Math.max(0.3 - HALF_WIDTH, across(depth, line));
  const most = Math.min(HALF_WIDTH - 0.3, across(depth, GATE_EDGE));
  let to = Math.max(Math.min(least, most), Math.min(most, x * side));
  if (wide > 0) {
    const [inside, around] = [across(depth, INSIDE_POST), wide > GATE_EDGE ? Infinity : across(depth, wide)];
    if (to > inside && to < around) to = around === Infinity || (to - inside < around - to && inside >= least) ? Math.max(least, inside) : around;
  }
  return [side * to, dir * depth];
}
/** How far past the net a ball from this far across and in front of it has to come in at the least, to go wide of the post. */
const aroundPost = (far: number, from: number): number => (far - HALF_WIDTH > WIDE_OF_POST ? (WIDE_OF_POST * from) / (far - HALF_WIDTH - WIDE_OF_POST) : Infinity);
/** Metres beside the post that everybody aims for at the least when they play around it, and where a ball comes in that goes over the net right beside it, in metres past the net. */
const WIDE_OF_POST = 0.3;
const INSIDE_POST = -0.1;
const NEAREST = 1.2;
const DEEPEST = HALF_LENGTH - 0.4;
/** Whether any straight line leads through the gate from here. Not from well past the net, where the gate is behind them, and not from right against the fence. */
function gateOpen(c: Contact): boolean {
  if (c.past && (!c.netCounts || Math.abs(c.y) > PAST_IT)) return false;
  const [tx, ty] = gateAim(c, 0, 5 * theirs(c));
  return Math.abs(entryOf(c, tx, ty)!.y) <= GATE_EDGE + 0.01;
}
/** Whether a smash from outside gets through the gate and comes down on the side of the others: past the net it has to come down before it gets to that, see `slamAim`. */
const slamOpen = (c: Contact): boolean => slamAim(c, 0, 0)[1] * Math.sign(c.y) > SLAM_DOWN.net - 1e-6;
/** Metres from the net at which such a smash comes down at the least, metres from the fence, and how far under the top of the gate and from its end it comes in. */
const SLAM_DOWN = { net: 0.2, least: 0.5, most: 3.2, under: 0.2, side: 0.2 };
/** The place nearest to (x, y) that a smash from there can come down through the gate, when the ball is past the net: in between it is under the top of the gate and beside neither of its posts. */
export function slamAim(c: Pick<Contact, 'x' | 'y' | 'z'>, x: number, y: number): [number, number] {
  const side = Math.sign(c.x);
  const dir = Math.sign(c.y);
  const out = Math.abs(c.x) - HALF_WIDTH;
  const past = Math.abs(c.y);
  // A ball from this high is under the top of the gate when it has done that share of the way, or more.
  const share = Math.max(0.05, 1 - (GATE_HEIGHT - SLAM_DOWN.under) / c.z);
  const most = Math.min(SLAM_DOWN.most, out / share - out);
  const inside = Math.max(SLAM_DOWN.least, Math.min(most, HALF_WIDTH - x * side));
  const on = out / (out + inside);
  const end = GATE - SLAM_DOWN.side;
  const furthest = past + (end - past) / on;
  const nearest = Math.max(SLAM_DOWN.net, past + (SLAM_DOWN.side - past) / on);
  return [side * (HALF_WIDTH - inside), dir * Math.min(furthest, Math.max(nearest, y * dir))];
}
/** Where it goes, in metres from the fence and from the net: between that and whoever waits there, and further into the court. */
export const SLAM_TO = [[1.6, 0.3], [2.4, 0.4]] as const;
function slamTargets(c: Contact): ShotSpec['targets'] {
  const dir = theirs(c);
  const side = Math.sign(c.x);
  return SLAM_TO.map(([inside, y]) => {
    const [tx, ty] = slamAim(c, side * (HALF_WIDTH - inside), y * dir);
    return [tx * dir, ty * dir] as const;
  });
}
/** Metres past the net from which a ball can still go into the court through the gate. */
const PAST_IT = 0.55;

/** The part of the net, from `least` to `most` across the court on the side of the ball, that a straight ball from here gets to through the gate of the opponents. */
function netFrom(c: Place): { least: number; most: number } {
  const far = Math.abs(c.x);
  const y = Math.abs(c.y);
  // Closest to the post it only just gets past that, and furthest away it only just gets in.
  netSpan.most = Math.min(HALF_WIDTH - 0.3, (HALF_WIDTH * y - CLEAR_POST * far) / (y - CLEAR_POST));
  netSpan.least = Math.max(FARTHEST, y <= GATE_EDGE ? FARTHEST : (HALF_WIDTH * y - GATE_EDGE * far) / (y - GATE_EDGE));
  return netSpan;
}
const netSpan = { least: 0, most: 0 };
/** Metres from the net at which a ball that has to get into it from behind comes in at the least: the post is there. */
const CLEAR_POST = 0.16;
/** Just over the middle: a ball that goes further than this flies along the net instead of into it. */
const FARTHEST = -0.5;
/** Whether this ball can be hit into the net from behind: only when it has come past it. */
export function netOpen(c: Contact): boolean {
  if (!c.past || !c.netCounts || Math.abs(c.y) < PAST_FROM) return false;
  const { least, most } = netFrom(c);
  return most - least > (c.strewn ? ROOM.now : ROOM.before);
}
const PAST_FROM = 0.25;
/**
 * Metres of the net that somebody has to see through the gate to aim at it. Past the gate that is less and less, so from there only the lob is left.
 * It was `before` until `Rules.Strewn`.
 */
const ROOM = { now: 2.5, before: 0.2 };
/** The place at the foot of the net, on the side of the opponents, that is nearest to `x` and can be hit from here. */
export function netAim(c: Place, x: number): [number, number] {
  const side = Math.sign(c.x);
  const { least, most } = netFrom(c);
  return [side * Math.max(least, Math.min(most, x * side)), theirs(c) * FOOT];
}
/** Metres from the net to its foot, where the aim of a ball into it is shown, and how high in the net it should come. */
const FOOT = 0.06;
const IN_THE_NET = 0.42;
/** How high it is aimed there. Whoever reaches over the net gets it from close by, so just below where the ball is. */
export const netSpot = (c: Pick<Contact, 'kind' | 'z'>): number => (c.kind === Kind.Over ? Math.min(HOOK.aim, c.z - 0.1) : IN_THE_NET);

/**
 * A ball this close to the own side glass can be boasted off it, in metres: not so close that there is nothing to swing at. It has to meet
 * the glass at least `from` metres from the net, because in front of that there is only wire, and no higher than `high` when they hit it.
 */
export const BESIDE = { near: 1, tight: 0.12, from: 6.5, high: 1.4 };
/** Whether whoever takes this ball can play it off the glass beside them. */
export function besideGlass(c: Contact): boolean {
  if (!c.angles || c.lunge > 0 || (c.kind !== Kind.Ground && c.kind !== Kind.Glass && c.kind !== Kind.Behind)) return false;
  const room = HALF_WIDTH - Math.abs(c.x);
  return room <= BESIDE.near && room >= BESIDE.tight && c.z <= BESIDE.high && offSide(c, SHORT_SIDE) >= -WIDE_SIDE;
}
/** The nearest to the own side that a ball this deep on their half can come down off the own side glass, seen from that side: 5 is the fence on that side, -5 the one across. */
function offSide(c: Pick<Contact, 'x' | 'y'>, depth: number): number {
  const d = Math.abs(c.y);
  if (d <= BESIDE.from) return -Infinity;
  return HALF_WIDTH - (HALF_WIDTH - Math.abs(c.x)) * BACK_ACROSS * ((d + depth) / (d - BESIDE.from) - 1);
}
/** The place nearest to (x, y) that a ball off the own side glass can get to. */
export function sideAim(c: Pick<Contact, 'x' | 'y'>, x: number, y: number): [number, number] {
  const side = Math.sign(c.x);
  let depth = Math.max(NEAREST, Math.min(DEEPEST, Math.abs(y)));
  while (depth > NEAREST && offSide(c, depth) < -WIDE_SIDE) depth -= 0.2;
  return [side * Math.max(-MOST_WIDE, Math.min(MOST_WIDE, x * side, Math.max(-WIDE_SIDE, offSide(c, depth)))), -Math.sign(c.y) * depth];
}
/** Metres from the net of the shortest ball that has to be possible, and from the middle of the court of the widest one that anybody aims for. */
const SHORT_SIDE = 4;
const WIDE_SIDE = 3.4;
const MOST_WIDE = 4.7;
/** Across the court, deep and short, and to the middle: as far to their own side as the glass lets them. */
function sideTargets(c: Contact): ShotSpec['targets'] {
  const dir = theirs(c);
  const side = Math.sign(c.x);
  return ([[-WIDE_SIDE, 6.8], [-3.7, 4], [-0.5, 6.8], [2.8, 6.8]] as const).map(([x, y]) => {
    const [tx, ty] = sideAim(c, x * side, y);
    return [tx * dir, ty * dir] as const;
  });
}

/** Whether this one goes into the net from behind. */
export const intoNet = (c: Pick<Contact, 'kind'>, shot: Shot): boolean => c.kind === Kind.Over || (c.kind === Kind.Outside && shot === 'drop');
/** A smash that goes back over the net by itself, just before or after it does, and a weak ball that hangs above it: for those there is one thing to do. */
export const caught = (c: Pick<Contact, 'kind'>): boolean => flewBack(c) || c.kind === Kind.Tap;
/** Only the first of those: a ball that was on its way home. */
export const flewBack = (c: Pick<Contact, 'kind'>): boolean => c.kind === Kind.Leap || c.kind === Kind.Over;

/**
 * Where a ball from here has to come down to go out over the side that is nearest: as close behind the net as it can, and that much to the side
 * that it is at the fence when it is at its highest. `way` is -1 for the other side.
 */
export function tapAim(c: Place & Pick<Contact, 'z'>, way: 1 | -1 = 1): [number, number] {
  const side = c.x < 0 ? -way : way;
  const depth = (Math.abs(c.y) * LEAP.net) / Math.max(0.2, c.z - LEAP.net);
  return [c.x + side * ASIDE * (HALF_WIDTH - side * c.x), theirs(c) * Math.max(TAP.least, Math.min(TAP.most, depth))];
}
const ASIDE = 0.27;
/** Metres from the net at which a tap comes down at the least and at the most. */
const TAP = { least: 0.4, most: 1.1 };
/** The place at the foot of the net for a ball that somebody reaches over it for: hardly anything to choose there. */
export const hookAim = (c: Place, x: number): [number, number] => [Math.max(-4.7, Math.min(4.7, Math.max(c.x - HOOKS, Math.min(c.x + HOOKS, x)))), theirs(c) * FOOT];
const HOOKS = 0.5;

/** Where a ball that goes back over the net by itself is sent, each way of taking it. */
export const caughtAim = (c: Contact, shot: Shot): [number, number] =>
  shot === 'tapout' ? tapAim(c) : shot === 'hook' ? hookAim(c, c.x) : [c.x * 0.8, theirs(c) * 2.6];
/** What there is to think about such a ball: there is one way to hit it, and one place to aim for. */
function upClose(ideas: readonly Idea[], c: Contact): readonly Idea[] {
  const dir = theirs(c);
  const [x, y] = caughtAim(c, ideas[0]!.spec.name);
  return [{ ...(ideas.find((i) => i.power === 0) ?? ideas[0]!), targets: [[x * dir, y * dir]] }];
}

/** The same ideas for a ball that has to go through the gate: which places can be hit that way depends on where the ball is. A lob goes over the fence, so for that nothing changes. */
function throughGate(ideas: readonly Idea[], c: Contact): readonly Idea[] {
  const { name } = ideas[0]!.spec;
  if (name === 'lob') return ideas;
  const targets = name === 'drop' ? netTargets(c) : c.slam ? slamTargets(c) : gateTargets(c);
  return ideas.map((i) => ({ ...i, targets }));
}
/** For one that lies in front of the own net: it has to go up so steeply that it comes down close behind it, wherever that is across the court. */
function overNet(ideas: readonly Idea[], c: Contact): readonly Idea[] {
  if (ideas[0]!.spec.name === 'lob') return ideas;
  const own = c.x * theirs(c);
  const targets = [...[-LIFT_WIDE, 0, LIFT_WIDE].filter((x) => Math.abs(x - own) > 1.2), own].map((x) => [x, LIFT_DEEP] as const);
  return ideas.map((i) => ({ ...i, targets }));
}
/** Metres from the middle of the court and from the net at which that comes down. */
const LIFT_WIDE = 3.6;
export const LIFT_DEEP = 0.7;
/** And for one off the own side glass: which places it can get to depends on where the ball is as well. */
function offTheSide(ideas: readonly Idea[], c: Contact): readonly Idea[] {
  const targets = sideTargets(c);
  return ideas.map((i) => ({ ...i, targets }));
}
function gateTargets(c: Contact): ShotSpec['targets'] {
  const dir = theirs(c);
  const side = Math.sign(c.x);
  const out: [number, number][] = [];
  for (const line of LINES) {
    // It has to go on from the ball towards them.
    if (line + short(c) < 0.1) continue;
    if (c.posts && !c.past && line > 0 && line < aroundPost(Math.abs(c.x), short(c))) continue;
    // Straight on from the ball through this place in the gate.
    const slope = (side * HALF_WIDTH - c.x) / (dir * line - c.y);
    for (const depth of DEPTHS) {
      const x = c.x + slope * (dir * depth - c.y);
      // Seen from behind whoever hits it.
      if (Math.abs(x) < HALF_WIDTH - 0.5) out.push([dir * x, depth]);
    }
  }
  // From right beside the net every line is a wide one: then across is all there is.
  if (!out.length) out.push([dir * side * 2, 4]);
  return out;
}
/** Close to the post, in the middle and at the far end of what can be hit. */
function netTargets(c: Contact): ShotSpec['targets'] {
  const { least, most } = netFrom(c);
  const dir = theirs(c);
  const side = Math.sign(c.x);
  return [0.9, 0.5, 0.15].map((k) => [dir * side * (least + (most - least) * k), FOOT] as const);
}

/**
 * Where a kick has to bounce to leave the court over the side it goes to (1 or -1 across) once it has been to the glass: this deep, and
 * the more to the middle the more it goes across, because then it gets to the fence by itself.
 */
export const OVER_SIDE = 8.4;
export const overSide = (x: number, side: 1 | -1): number => side * Math.max(2.7, Math.min(4, 3.15 + 0.22 * side * x));

/** The same since `Rules.Home`, as `[across, deep]`: less deep, because it has to get to the glass in the corner with speed along it, and not to the fence by itself. */
export const outOver = (x: number, side: 1 | -1): [number, number] => [side * Math.max(1.9, Math.min(3.8, 2.55 + (x * side > 0 ? 0.32 : 0.16) * x * side)), 6.6];
/** And where one has to bounce to fly back over the net from the glass: this deep, straight on, and not into a corner. */
export const HOMEWARD = 7.6;
export const homeward = (x: number): number => Math.max(-2, Math.min(2, x));

/** Every place worth aiming an idea at, on the court itself: the usual targets, and for a kick where it goes out over the side, and with `homes` (`Rules.Home`) where it flies home. */
export function spotsFor({ shot, targets }: Idea, c: Contact, homes = false): [number, number][] {
  const dir = (c.past ? 1 : -1) * Math.sign(c.y);
  const out = targets.map(([x, y]): [number, number] => [x * dir, y * dir]);
  if (shot !== 'kick') return out;
  for (const side of [1, -1] as const) {
    const [x, deep] = homes ? outOver(c.x, side) : [overSide(c.x, side), OVER_SIDE];
    out.push([x, deep * dir]);
  }
  if (homes) out.push([homeward(c.x), HOMEWARD * dir]);
  return out;
}

/** Serve targets in depth and distance from the centre line: the T, the body, the side glass. */
export const SERVE_TARGETS: readonly (readonly [number, number])[] = [[0.75, 5.7], [2.4, 5.8], [4, 5.6]];

export const toCourt = (team: number, across: number, depth: number): [number, number] => [
  across * facing(team),
  depth * facing(team),
];
