/** Turns what a story says into changes of the career. */
import { hash } from '../sim/rng.ts';
import { applyEffects } from '../career/effects.ts';
import type { Career, Effect } from '../career/types.ts';
import { clamp, round3 } from '../team/squad.ts';
import { mySquad } from '../career/clubs.ts';
import { EVENTS } from '../content/events/index.ts';
import { isRival, regardOf, rivalIn, withRival } from './rivals.ts';
import { RIVAL_IDS, type Cast, type Change, type EventSpec, type Outcome, type OutcomeRef, type RivalId, type StoryEffect } from './types.ts';
import { attributeOf, changeOf, lessonOf, whoIs } from './words.ts';

/** Name of the fact that remembers how many divisions up a team is going to call from. */
export const OFFER = 'offerUp';
/** The same for the rival who is going to join us: the place in `RIVAL_IDS`, from 1, or 0 for nobody. */
export const JOINING = 'joining';

const BY_ID: ReadonlyMap<string, EventSpec> = new Map(EVENTS.map((e) => [e.id, e]));
export const eventSpec = (id: string): EventSpec | undefined => BY_ID.get(id);

/** Applies effects with the parts filled in. People who are no longer around are skipped. */
export function applyStory(c: Career, effects: readonly StoryEffect[], cast: Cast): Career {
  let next = c;
  for (const e of effects) {
    if (e.kind === 'regard') {
      const id = cast.rival;
      if (id && isRival(id)) next = withRival(next, id, { regard: round3(clamp(regardOf(next, id) + e.by, -1, 1)) });
    } else if (e.kind === 'offer') next = applyEffects(next, [{ kind: 'fact', name: OFFER, value: e.up }]);
    else if (e.kind === 'join') next = applyEffects(next, [{ kind: 'fact', name: JOINING, value: 1 + (RIVAL_IDS as readonly string[]).indexOf(cast.rival ?? '') }]);
    else next = applyEffects(next, [plain(next, e, cast)]);
  }
  return next;
}

/** An effect of the career itself, with ids instead of roles. */
function plain(c: Career, e: Exclude<StoryEffect, { kind: 'regard' | 'offer' | 'join' }>, cast: Cast): Effect {
  switch (e.kind) {
    case 'learn':
      return { kind: 'attribute', who: whoIs(e.who, cast), attribute: attributeOf(c, e.what), by: lessonOf(e, cast) };
    case 'chemistry':
      return { ...e, a: whoIs(e.a, cast), b: whoIs(e.b, cast) };
    case 'mood':
    case 'form':
    case 'knowledge':
    case 'expects':
      return { ...e, who: whoIs(e.who, cast) };
    default:
      return e;
  }
}

export const changesOf = (c: Career, effects: readonly StoryEffect[], cast: Cast): Change[] => effects.flatMap((e) => changeOf(c, e, cast) ?? []);

/** The outcome a save points to, or null when the content has changed since. */
export function outcomeAt(ref: OutcomeRef): Outcome | null {
  const result = eventSpec(ref.event)?.choices[ref.choice]?.result;
  if (!result) return null;
  return 'good' in result ? (ref.good ? result.good : result.bad) : result;
}

/** Carries out everything an outcome says, now and later. */
export function carryOut(c: Career, ref: OutcomeRef, outcome: Outcome): Career {
  const { count, week } = c.calendar;
  let next = applyStory(c, outcome.effects, ref.cast);
  if (outcome.promise) {
    const about = outcome.promise.check === 'beat' ? rivalIn(c, ref.cast.rival as RivalId) : mySquad(c).members.find((m) => m.player.id === ref.cast.mate);
    const open = { ...ref, due: count, round: week, played: about?.played ?? 0, satOut: about?.satOut ?? 0 };
    next = { ...next, story: { ...next.story, promises: [...(next.story.promises ?? []), open] } };
  }
  if (outcome.lasting) {
    const run = { ...ref, until: count + outcome.lasting.weeks };
    // It starts next week, so this week counts as done.
    next = { ...next, story: { ...next.story, running: [...(next.story.running ?? []), run], page: count } };
  }
  if (outcome.later) {
    const { event, weeks } = outcome.later;
    next = { ...next, story: { ...next.story, coming: [...(next.story.coming ?? []), { event, cast: ref.cast, at: count + weeks }] } };
  }
  return next;
}

export const storySeed = (c: Career, tag: number): number => hash(c.seed, c.calendar.count, tag);
