/**
 * Old saves, brought up to date one version at a time. To change the shape of a save: raise its
 * number by adding a step here. A step that returns null means the save cannot be used any more.
 */
type Step = (old: unknown) => unknown;

/** Step i turns version i + 1 into version i + 2. */
const STEPS: Record<string, readonly Step[]> = {
  match: [],
  settings: [],
};

export const newestVersion = (key: string): number => (STEPS[key]?.length ?? 0) + 1;

export function upgrade(key: string, version: number, data: unknown): unknown {
  const steps = STEPS[key] ?? [];
  // Written by a newer version of the game than this one.
  if (version > steps.length + 1) return null;
  let now = data;
  for (let v = version; v <= steps.length && now !== null; v++) now = steps[v - 1]!(now);
  return now;
}
