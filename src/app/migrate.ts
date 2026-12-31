/**
 * Old saves, brought up to date one version at a time. To change the shape of a save: raise its
 * number by adding a step here. A step that returns null means the save cannot be used any more.
 *
 * A match holds a `SessionSave`, and so does a career in every place of `LIVES` in `src/save/file.ts`
 * (`day`, `tournament`, `story.showdown`): a change to that format needs a step in both lists. The number of a career is also `CAREER_VERSION`, and its steps set `version`.
 */
import { withTraits } from '../career/older.ts';
import type { Career } from '../career/types.ts';

type Step = (old: unknown) => unknown;

/** Step i turns version i + 1 into version i + 2. */
const STEPS: Record<string, readonly Step[]> = {
  match: [],
  settings: [],
  career: [(old) => withTraits(old as Career)],
  puzzles: [],
  people: [],
};

/** `career-2` is a save of the kind `career`. */
export const kindOf = (key: string): string => key.split('-')[0]!;

const stepsOf = (key: string): readonly Step[] => STEPS[kindOf(key)] ?? [];

export const newestVersion = (key: string): number => stepsOf(key).length + 1;

/** Written by a newer version of the game than this one. */
export const isNewer = (key: string, version: number): boolean => version > newestVersion(key);

export function upgrade(key: string, version: number, data: unknown): unknown {
  if (isNewer(key, version)) return null;
  const steps = stepsOf(key);
  let now = data;
  for (let v = version; v <= steps.length && now !== null; v++) now = steps[v - 1]!(now);
  return now;
}
