/**
 * What a signature does in your own hands, in numbers that mean something on court. Every number
 * comes out of the engine's own functions, once with and once without the signature.
 */
import { newIn, signatureFrom, withKit } from '../data/kit.ts';
import { type Sign } from '../data/signatures.ts';
import { Contact, Kind, type ContactKind } from '../sim/contact.ts';
import { seatOf, type Seat } from '../sim/context.ts';
import { timeToReach } from '../sim/movement.ts';
import { NORMAL_CONDITIONS, End, Flight, physicsOf, simulate, type Conditions, type Launch } from '../sim/physics.ts';
import { mindOf } from '../sim/players.ts';
import { doubtOf, readiness } from '../sim/rally.ts';
import { Rng } from '../sim/rng.ts';
import { AIM_SIGMA, SHOT_SPECS, SPINS, flightTime, gauge, paceOf, perturb, solveLaunch, spreadFactor, spreadOf, strokeOf, type Stroke } from '../sim/shots.ts';
import { rhythmOf, signaturesOn } from '../sim/signature.ts';
import type { Shot, SimPlayer } from '../sim/types.ts';

/** One thing that changes: how it was, how it is, and whether that is good news. */
export interface Feel {
  label: string;
  was: string;
  now: string;
}
export interface SignFeel {
  gain: Feel;
  price: Feel;
}

/** A ball in front of me: on the forehand, at a nice height, with time. */
type Ball = Partial<Pick<Contact, 'x' | 'y' | 'z' | 'vx' | 'slack' | 'walls'>> & { kind: ContactKind };
const DRIVE: Ball = { kind: Kind.Ground, y: -5, z: 1, slack: 1 };
const VOLLEY: Ball = { kind: Kind.Volley, y: -2.5, z: 1.2, slack: 0.2 };
const HIGH: Ball = { kind: Kind.Overhead, x: -2, y: -3.5, z: 2.5, slack: 1 };

interface Moment {
  fatigue?: number;
  pressure?: number;
  /** Strokes in the rally so far. */
  shots?: number;
  /** To the side of my last ball, or to another one. */
  side?: 'same' | 'other';
  conditions?: Conditions;
}

function seatFor(p: SimPlayer, { fatigue = 0, pressure = 0, conditions = NORMAL_CONDITIONS }: Moment = {}): Seat {
  const tonight = p.signatures ? { ...p, signatures: signaturesOn(p.signatures, conditions) } : p;
  return seatOf(tonight, 0, mindOf(tonight), fatigue, pressure);
}
const ballFor = (s: Seat, b: Ball): Contact => gauge(s.player, Object.assign(new Contact(), { ok: true, ...b }));

/** The usual way to hit a shot, or a volley with only half the power. */
type Hit = Shot | 'soft volley';
const hit = (s: Seat, shot: Hit): Stroke =>
  strokeOf(s.skills, shot === 'soft volley' ? { shot: 'volley', risk: 'safe', spin: SPINS.volley.usual } : { shot, risk: 'normal', spin: SPINS[shot].usual });

/** Metres across in which nineteen of twenty balls land, ten metres away. */
function within(p: SimPlayer, shot: Hit, ball: Ball, m: Moment = {}): number {
  const s = seatFor(p, m);
  const rhythm = s.flair ? rhythmOf(s.flair, m.shots ?? 5, m.side ? 1 : -1, m.side === 'other' ? 0 : 1) : 1;
  const { aim } = spreadOf(spreadFactor(hit(s, shot), ballFor(s, ball), s.strain * rhythm), { speed: 0, lift: 0, aim: 0, spin: 0, dip: 0, most: Infinity, tops: Infinity });
  return 4 * 10 * Math.tan(aim || AIM_SIGMA);
}
const speed = (p: SimPlayer, shot: Hit, ball: Ball): number => {
  const s = seatFor(p);
  return 3.6 * paceOf(hit(s, shot), ballFor(s, ball));
};
/** Seconds that opponents like me need before they move. */
const read = (p: SimPlayer, shot: Shot): number => seatFor(withKit(p)).legs.reaction * seatFor(p).skills.read[SHOT_SPECS[shot].id]!;
const busy = (p: SimPlayer, shot: Shot): number => seatFor(p).skills.recovery[SHOT_SPECS[shot].id]!;

const physics = physicsOf(NORMAL_CONDITIONS);
/** Plays the shot and returns the flight. `luck` adds an ordinary error. */
function flown(p: SimPlayer, shot: Hit, ball: Ball, to: readonly [number, number], luck: Rng | null = null): Flight {
  const s = seatFor(p);
  const c = ballFor(s, ball);
  const stroke = hit(s, shot);
  const l = {} as Launch;
  solveLaunch(physics, stroke, c, flightTime(c, stroke, to[0], to[1]), to[0], to[1], l);
  if (luck) perturb(l, spreadOf(spreadFactor(stroke, c, s.strain), { speed: 0, lift: 0, aim: 0, spin: 0, dip: 0, most: Infinity, tops: Infinity }, stroke), luck.gauss(), luck.gauss(), luck.gauss(), luck.gauss());
  return simulate(new Flight(), physics, 0, l, new Rng(1));
}
/** Centimetres above the floor that the ball still reaches: after the bounce, or after the glass. */
function top(f: Flight, after: 'bounce' | 'glass'): number {
  let best = 0;
  for (let i = 0; i < f.n; i++) if (after === 'bounce' ? f.stage[i]! >= 1 : f.stage[i]! >= 2) best = Math.max(best, f.z[i]!);
  return 100 * best;
}
/** Out of a hundred tries, how many end in the net. */
function netted(p: SimPlayer, shot: Shot, ball: Ball, to: readonly [number, number]): number {
  const luck = new Rng(7);
  let net = 0;
  for (let i = 0; i < 400; i++) if (flown(p, shot, ball, to, luck).end === End.Net) net++;
  return Math.round(net / 4);
}
/** Seconds to a ball this far away, straight ahead or straight back. */
function run(p: SimPlayer, metres: number, back = false): number {
  const s = seatFor(p);
  return timeToReach({ x: 0, y: back ? -2 : -8, vx: 0, vy: 0, delay: s.legs.reaction, tx: 0, ty: 0, since: 0 }, s.legs, 0, back ? -2 - metres : -8 + metres);
}
/** Seconds before opponents move to my favourite side, or to the one I hardly use. */
function lean(p: SimPlayer, side: 0 | 2): number {
  const at = (x: number) => ({ x, y: 3, vx: 0, vy: 0 });
  return read(p, 'ground') * readiness([0.7, 0.2, 0.1], 0, at(-2.4), at(2.4), new Float64Array(3), seatFor(p).flair?.habits)[side]!;
}

const metres = (v: number): string => `${v.toFixed(2)} m`;
const seconds = (v: number): string => `${v.toFixed(2)} s`;
/** A thousandth of a second: what they need to read a ball is a matter of these. */
const ms = (v: number): string => `${Math.round(1000 * v)} ms`;
const kmh = (v: number): string => `${Math.round(v)} km/h`;
const cm = (v: number): string => `${Math.round(v)} cm`;
const percent = (v: number): string => `${Math.round(v)}%`;

type Line = [label: string, value: (p: SimPlayer) => string];
const lands = (label: string, shot: Hit, ball: Ball, m?: Moment): Line => [`${label} lands within`, (p) => metres(within(p, shot, ball, m))];
const goes = (label: string, shot: Shot, ball: Ball): Line => [`${label} goes`, (p) => kmh(speed(p, shot, ball))];
const seen = (label: string, shot: Shot): Line => [`They read ${label} in`, (p) => ms(read(p, shot))];
const free = (label: string, shot: Shot): Line => [`Ready again after ${label}`, (p) => seconds(busy(p, shot))];

const HALL: Conditions = { ...NORMAL_CONDITIONS, indoor: true, temperature: 20, damp: 0.05, windX: 0, windY: 0 };
const STORM: Conditions = { ...NORMAL_CONDITIONS, indoor: false, temperature: 6, damp: 0.6, windX: 4, windY: 2 };
const KICK: Ball = { ...HIGH, y: -5, z: 2.7 };
/** Far from the net and a little late: where a víbora goes wrong. */
const FAR: Ball = { ...HIGH, y: -6, z: 2.35, slack: 0.3 };
/** Later still and lower: the ball that even the best can put in the net. */
const LATE: Ball = { ...HIGH, y: -8.5, z: 1.9, slack: 0 };

/** What to look at for each signature: first what it brings, then what it costs. */
const LINES: Readonly<Record<string, readonly [Line, Line]>> = {
  whisperer: [lands('Off the glass, a drive', 'ground', { ...DRIVE, kind: Kind.Glass, y: -8, walls: 1 }), lands('Before the glass it', 'ground', { ...DRIVE, y: -8 })],
  moonball: [['Highest point of a lob', (p) => metres(SHOT_SPECS.lob.apex * (seatFor(p).flair?.loft ?? 1))], lands('A drive', 'ground', DRIVE)],
  story: [lands('After ten strokes a drive', 'ground', DRIVE, { shots: 10 }), lands('As third stroke it', 'ground', DRIVE, { shots: 2 })],
  hands: [lands('A volley on a hard ball', 'volley', { ...VOLLEY, vx: 24 }), lands('An easy volley', 'volley', { ...VOLLEY, slack: 0.6 })],
  nose: [goes('A volley at the net', 'volley', { ...VOLLEY, y: -2 }), ['Six metres back for a lob', (p) => seconds(run(p, 6, true))]],
  fish: [['After the bounce your soft volley reaches', (p) => cm(top(flown(p, 'soft volley', { ...VOLLEY, x: -2, y: -3.2, z: 1 }, [3.8, 3.6]), 'bounce'))], goes('A volley', 'volley', VOLLEY)],
  corner: [['After the glass your víbora reaches', (p) => cm(top(flown(p, 'vibora', FAR, [4, 7.6]), 'glass'))], ['Into the net, of a hundred late ones:', (p) => `${netted(p, 'vibora', LATE, [4, 7.6])}`]],
  swing: [seen('a smash', 'smash'), goes('A smash', 'smash', HIGH)],
  still: [free('a bandeja', 'bandeja'), goes('A smash', 'smash', HIGH)],
  // How high it comes off the glass only starts to differ around level 6: a beginner hits it too softly for that. And they gain little on it.
  fence: [['A kick smash goes', (p) => `${speed(p, 'kick', KICK).toFixed(1)} km/h`], free('a smash', 'smash')],
  heavy: [goes('A smash', 'smash', HIGH), lands('A soft volley', 'soft volley', VOLLEY)],
  first: [lands('As third stroke a drive', 'ground', DRIVE, { shots: 2 }), lands('After ten strokes it', 'ground', DRIVE, { shots: 10 })],
  arm: [['You reach', (p) => metres(seatFor(p).legs.stretch)], lands('A drive in a hurry', 'ground', { ...DRIVE, slack: 0.15 })],
  start: [['You leave after', (p) => ms(seatFor(p).legs.reaction)], ['Wrong-footed, after', (p) => ms(seatFor(p).legs.reaction * (1 + 0.35 * (seatFor(p).flair?.guess ?? 1)))]],
  diesel: [lands('After a long evening a drive', 'ground', DRIVE, { fatigue: 0.7 }), ['Ten metres', (p) => seconds(run(p, 10))]],
  vanish: [['A drop from up to', (p) => metres(Math.max(6, seatFor(p).flair?.dropFrom ?? 0))], seen('a drive', 'ground')],
  low: [goes('A chiquita', 'chiquita', { ...DRIVE, y: -8 }), lands('A lob', 'lob', DRIVE)],
  con: [['To the side you use least they leave after', (p) => ms(lean(p, 2))], lands('A drive', 'ground', DRIVE)],
  ice: [lands('At match point a drive', 'ground', DRIVE, { pressure: 1 }), lands('With nothing at stake it', 'ground', DRIVE)],
  eye: [['The green light is smeared by', (p) => percent(100 * (seatFor(p).flair?.blur ?? 1))], free('a drive', 'ground')],
  record: [lands('To the same side again, a drive', 'ground', DRIVE, { side: 'same' }), lands('To another side it', 'ground', DRIVE, { side: 'other' })],
  mouth: [['Both of you wait, of a hundred balls in between:', (p) => `${Math.round(100 * doubtOf(0, 0.5) * (1 - (seatFor(p).flair?.voice ?? 0)))}`], seen('a drive', 'ground')],
  shadow: [['Six metres back for a lob', (p) => seconds(run(p, 6, true))], ['You leave after', (p) => ms(seatFor(p).legs.reaction)]],
  foul: [lands('In wind and rain a drive', 'ground', DRIVE, { conditions: STORM }), lands('In a hall it', 'ground', DRIVE, { conditions: HALL })],
};

/** What it brings somebody who has the first thing already, as the trait that is like it. A Dropshot King plays a drop from there without it. */
const KNOWN: Readonly<Record<string, Line>> = { vanish: seen('a drop', 'drop') };

/** This signature on top of what I already have on court. */
export function signFeel(sign: Sign, me: SimPlayer): SignFeel | null {
  const usual = LINES[sign.id];
  if (!usual) return null;
  const lines = [(newIn(sign, me) < 1 && KNOWN[sign.id]) || usual[0], usual[1]];
  const others = (me.signatures ?? []).filter((s) => s.id !== sign.id);
  const without = withKit(me, { racket: me.racket, signatures: others });
  const having = withKit(me, { racket: me.racket, signatures: [...others, signatureFrom(sign, me)] });
  const [gain, price] = lines.map(([label, value]): Feel => ({ label, was: value(without), now: value(having) }));
  return { gain: gain!, price: price! };
}
