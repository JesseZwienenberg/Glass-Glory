/** Where and in what weather a match is played. */
import type { Conditions } from '../sim/physics.ts';
import { Rng, hash } from '../sim/rng.ts';
import { HARD_WIND, WINDY } from '../match/wind.ts';
import { clamp } from '../team/squad.ts';
import { CONDITION_NOTES, HALL, WEATHER, type ConditionNote } from './content/conditions.ts';
import type { HomeCourt, Season } from './types.ts';

const round = (v: number, d = 1): number => Math.round(v * 10 ** d) / 10 ** d;

/** The conditions on this court in this season. The same seed always gives the same evening. */
export function conditionsOn(court: HomeCourt, season: Season, seed: number): Conditions {
  const rng = new Rng(hash(seed, 351));
  const w = WEATHER[season];
  const angle = rng.range(0, 2 * Math.PI);
  const wind = court.indoor ? 0 : w.wind * (0.4 + 3.2 * court.exposed) * (0.4 + 0.9 * rng.next());
  // Some evenings are simply wet, most are not.
  const wet = court.indoor ? 0 : clamp(w.damp * 1.6 * rng.next() + (rng.next() < w.damp * 0.4 ? 0.4 : 0), 0, 1);
  const temperature = court.indoor
    ? HALL[season] + 2 * rng.tri()
    : clamp(w.temperature[0] + w.temperature[1] * rng.gauss(), 0, 35);
  return {
    indoor: court.indoor,
    temperature: Math.round(temperature),
    windX: round(wind * Math.cos(angle)) || 0,
    windY: round(wind * Math.sin(angle)) || 0,
    damp: round(wet, 2),
    turfSpeed: court.turfSpeed,
    ballWear: round(clamp(0.05 + 0.8 * court.thrift * rng.range(0.5, 1.1), 0, 1), 2),
  };
}

export interface Forecast {
  /** "Outdoors, 6 degrees, windy". */
  title: string;
  /** What to think about, the most important first. At most three. */
  notes: { id: ConditionNote; line: string }[];
}

/** The conditions in words, to show before the line-up is made. */
export function forecastOf(c: Conditions): Forecast {
  const wind = c.indoor ? 0 : Math.hypot(c.windX, c.windY);
  const weights: [ConditionNote, number][] = [
    ['wind', wind / WINDY],
    ['cold', (14 - c.temperature) / 5],
    ['hot', (c.temperature - 23) / 4],
    ['damp', c.damp / 0.3],
    ['fastTurf', c.turfSpeed / 0.5],
    ['slowTurf', -c.turfSpeed / 0.5],
    ['oldBalls', (c.ballWear - 0.25) / 0.35],
    ['newBalls', (0.2 - c.ballWear) / 0.12],
  ];
  const notes = weights
    .filter(([, v]) => v >= 1)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([id]) => ({ id, line: CONDITION_NOTES[id] }));
  const words = [c.indoor ? 'Indoors' : 'Outdoors', `${c.temperature} ${c.temperature === 1 ? 'degree' : 'degrees'}`];
  if (wind >= WINDY) words.push(wind >= HARD_WIND ? 'hard wind' : 'windy');
  if (c.damp >= 0.3) words.push(c.damp >= 0.6 ? 'wet' : 'damp');
  return { title: words.join(', '), notes: notes.length > 0 ? notes : [{ id: 'normal', line: CONDITION_NOTES.normal }] };
}
