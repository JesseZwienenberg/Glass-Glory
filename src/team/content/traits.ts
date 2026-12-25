import type { Member, Trait } from '../types.ts';

/** What a trait does. Numbers are added to what everybody has, 0 is no effect. */
export interface TraitSpec {
  label: string;
  /** One line for the squad screen. */
  about: string;
  /** Chance per break that another club calls. */
  offers: number;
  /** How much less it helps to ask them to stay. */
  deaf: number;
  /** How much sooner a bad mood makes them leave. */
  patience: number;
  /** Mood on a day outside match 1. */
  notTop: number;
  /** Mood of the partner after losing together. The partner also stays sore about it (`Member.sore`). */
  blame: number;
  /** How much slower chemistry grows, as a share. */
  distance: number;
}

export const TRAIT_SPECS: Record<Trait, TraitSpec> = {
  courted: { label: 'In demand', about: 'The phone never stops. One day it will be answered.', offers: 0.35, deaf: 0.25, patience: 0, notTop: 0, blame: 0, distance: 0.3 },
  headliner: { label: 'Headliner', about: 'Plays match 1, or plays somewhere else next season.', offers: 0, deaf: 0, patience: 0.35, notTop: -0.16, blame: 0, distance: 0.4 },
  loud: { label: 'Loud', about: 'Every lost point is somebody’s fault. Guess whose.', offers: 0, deaf: 0, patience: 0, notTop: 0, blame: -0.16, distance: 0.5 },
};

type Effect = Exclude<keyof TraitSpec, 'label' | 'about'>;

export const traitSum = (m: Pick<Member, 'traits'>, effect: Effect): number =>
  (m.traits ?? []).reduce((s, t) => s + TRAIT_SPECS[t][effect], 0);
