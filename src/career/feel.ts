/** What a racket does in your own hands, in numbers that mean something on court. */
import type { Trait } from '../data/rackets.ts';
import { SHOT_SPECS, skillsOf } from '../sim/shots.ts';
import type { Attributes, Racket } from '../sim/types.ts';
import { widthOf } from './training.ts';

/** A ball that is late and low: what a sweet spot is for. As `trouble` in the engine, where 1 is a training ball. */
const LATE = 2.2;

/** Kilometres an hour of a free smash, and metres within which a drive lands: a good ball and a late one. */
export function feelWith(a: Attributes, racket: Racket | undefined): Record<Trait, number> {
  const late = 1 + (LATE - 1) * (1 - (racket?.sweet ?? 0));
  return {
    power: Math.round(skillsOf(a, racket).pace[SHOT_SPECS.smash.id]! * 3.6),
    control: widthOf(a, 'ground', 1, racket),
    sweet: widthOf(a, 'ground', late, racket),
  };
}

/** One line per trait, compared with the loaner when that is another number. */
export function feelLine(trait: Trait, a: Attributes, racket: Racket | undefined): string {
  const [now, plain] = [feelWith(a, racket)[trait], feelWith(a, undefined)[trait]];
  if (trait === 'power') return `A free smash: ${now} km/h${now === plain ? '' : `, ${plain} with the loaner`}`;
  const m = (v: number): string => v.toFixed(2);
  return `${trait === 'control' ? 'A drive lands within' : 'A late one within'} ${m(now)} m${m(now) === m(plain) ? '' : `, ${m(plain)} with the loaner`}`;
}
