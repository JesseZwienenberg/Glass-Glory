/** Looking back from the top: what a career was like when level 1 is reached. */
import type { Page } from './desk.ts';
import { firstName } from './people.ts';
import type { Career, MatchRecord, Person } from './types.ts';

/** The best level there is. */
export const TOP_LEVEL = 1;

/** Is this the page after which level 1 has been reached for the first time? */
export function reachedTop(page: Page | undefined): boolean {
  const mine = page?.kind === 'day' || page?.kind === 'round' ? page.report.mine : page?.kind === 'special' ? page.mine : null;
  return mine !== null && mine.levels.includes(TOP_LEVEL);
}

export interface Summit {
  won: number;
  lost: number;
  cups: number;
  promotions: number;
  /** What there is to tell, one thing per line. */
  lines: string[];
}

/** The person who is in most of the matches, the latest name first. Null when nobody came back often enough to remember. */
function mostSeen(matches: readonly MatchRecord[], of: (m: MatchRecord) => readonly Person[], least: number): { person: Person; in: MatchRecord[] } | null {
  const seen = new Map<string, { person: Person; in: MatchRecord[] }>();
  for (const m of matches) for (const p of of(m)) seen.set(p.id, { person: p, in: [...(seen.get(p.id)?.in ?? []), m] });
  const best = [...seen.values()].sort((a, b) => b.in.length - a.in.length)[0];
  return best && best.in.length >= least ? best : null;
}

const inSets = (m: MatchRecord): string => m.sets.map(([a, b]) => `${a}-${b}`).join(' ');

export function summitOf(c: Career): Summit {
  const { matches, seasons } = c;
  const won = matches.filter((m) => m.won).length;
  const lines: string[] = [];

  const first = matches[0];
  if (first && matches.length > 1) {
    lines.push(`You ${first.won ? 'won' : 'lost'} your first match ${inSets(first)}, with a rating of ${first.rating.toFixed(2)}. ${first.won ? 'You thought it would be easy.' : 'You went home and nearly took up tennis.'}`);
  }
  const mate = mostSeen(matches, (m) => [m.partner], 5);
  if (mate) lines.push(`${mate.person.name} stood next to you in ${mate.in.length} matches, and has said "mine" in most of them.`);
  const foe = mostSeen(matches, (m) => m.opponents, 3);
  if (foe) {
    const beaten = foe.in.filter((m) => m.won).length;
    lines.push(`${foe.person.name} stood on the other side ${foe.in.length} times. ${beaten === 0 ? `You never won. ${firstName(foe.person.name)} brings it up.` : beaten === foe.in.length ? 'You won every time, and nobody has mentioned it since.' : `You won ${beaten} of those.`}`);
  }
  return {
    won, lost: matches.length - won, lines,
    cups: seasons.filter((s) => s.cup?.reached === 'won').length,
    promotions: seasons.filter((s) => s.outcome === 'promoted').length,
  };
}
