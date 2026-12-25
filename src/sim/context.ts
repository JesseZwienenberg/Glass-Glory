import { facing, teamOf } from './court.ts';
import { legsOf, type Legs } from './movement.ts';
import { NORMAL_CONDITIONS, physicsOf, type Conditions, type Physics } from './physics.ts';
import { SHOT_SPECS, skillsOf, strainFactor, type Skills } from './shots.ts';
import { SHOTS, type Attributes, type Shot, type SimPair, type SimPlayer, type Tactic } from './types.ts';

/** How somebody thinks. Good players see the right shot more often; styles have a favourite answer. */
export interface Mind {
  /** Size of the misjudgement on every option, in chance to win the point. */
  noise: number;
  /** Share of the possible targets this player even thinks of. */
  sight: number;
  /** Extra appetite per shot, in the same unit. */
  taste: Partial<Record<Shot, number>>;
  /** Appetite for bold shots. */
  bold: number;
  /** Urge to hit a ball that should be left for the glass. */
  rush: number;
  /** Chance to get stuck halfway instead of moving to the net or the back wall. */
  lost: number;
  /** How far this player likes to stand from the net when attacking, in metres. */
  netDepth: number;
}

/** One of the four places on court: 0 and 1 are team 0 (left, right), 2 and 3 are team 1. */
export interface Seat {
  index: number;
  player: SimPlayer;
  legs: Legs;
  mind: Mind;
  skills: Skills;
  /** The appetites from `mind`, by shot id. */
  taste: Float64Array;
  fatigue: number;
  /** Combined effect of tired legs and nerves on spread. */
  strain: number;
  /** Where this player belongs, across the court. */
  homeX: number;
}

/** What a team has noticed about the two opponents during this match. */
export interface Memory {
  /** Share of defensive balls the opponents lob. Good net players take a step back for lobbers. */
  lobRate: number;
  /** How well shots to each part of the court have worked, compared with what was expected. */
  zones: number[];
  /** 0 is a stranger, 1 is an open book. Per opponent. */
  known: [number, number];
}

export const ZONES = 6;
/** Zone of a target: left, middle or right, first for drives and then for lobs. */
export function zoneOf(team: number, tx: number, lob: boolean): number {
  const across = tx * facing(team);
  return (across < -1.6 ? 0 : across > 1.6 ? 2 : 1) + (lob ? 3 : 0);
}

export const newMemory = (): Memory => ({ lobRate: 0.35, zones: new Array<number>(ZONES).fill(0), known: [0, 0] });

/** Everything that stays the same during one point. */
export interface PointContext {
  physics: Physics;
  seats: Seat[];
  chemistry: [number, number];
  tactic: [Tactic, Tactic];
  /** Seat index that each team targets when its tactic is 'targetOne', or -1. */
  target: [number, number];
  memory: [Memory, Memory];
  /** What each team believes about each seat's attributes: beliefs[team][seat]. */
  beliefs: [Attributes[], Attributes[]];
  /** Leverage of this point, 0 to 1. */
  pressure: number;
}

export function seatOf(player: SimPlayer, index: number, mind: Mind, fatigue = 0, pressure = 0): Seat {
  const taste = new Float64Array(SHOTS.length);
  for (const name of SHOTS) taste[SHOT_SPECS[name].id] = mind.taste[name] ?? 0;
  return {
    index,
    player,
    mind,
    skills: skillsOf(player.attributes),
    taste,
    fatigue,
    legs: legsOf(player.attributes, fatigue),
    strain: strainFactor(player.attributes, { fatigue, pressure }),
    homeX: facing(teamOf(index)) * (index % 2 === 0 ? -1 : 1) * 2.4,
  };
}

/** Updates what changes from point to point. */
export function refreshSeat(s: Seat, fatigue: number, pressure: number): void {
  s.fatigue = fatigue;
  s.legs = legsOf(s.player.attributes, fatigue);
  s.strain = strainFactor(s.player.attributes, { fatigue, pressure });
}

export function contextOf(
  pairs: readonly [SimPair, SimPair],
  mindOf: (p: SimPlayer) => Mind,
  conditions: Conditions = NORMAL_CONDITIONS,
): PointContext {
  const players = [...pairs[0].players, ...pairs[1].players];
  const attributes = players.map((p) => p.attributes);
  return {
    physics: physicsOf(conditions),
    seats: players.map((p, i) => seatOf(p, i, mindOf(p))),
    chemistry: [pairs[0].chemistry, pairs[1].chemistry],
    tactic: [pairs[0].tactic, pairs[1].tactic],
    target: [
      pairs[0].tactic === 'targetOne' ? 2 + (pairs[0].target ?? 0) : -1,
      pairs[1].tactic === 'targetOne' ? (pairs[1].target ?? 0) : -1,
    ],
    memory: [newMemory(), newMemory()],
    beliefs: [[...attributes], [...attributes]],
    pressure: 0,
  };
}
