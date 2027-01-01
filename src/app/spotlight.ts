/**
 * One player at a time, big, with the ones before and after them at the edges. There are four seats on court and three of them are in the picture, so whoever comes next has
 * their place already when the row moves, and only one body has to be made for it.
 */
import { hasHead, fetchHeads } from '../view/bodies.ts';
import { candidate, letStand, onSheet, theDirector } from './state.ts';

/** Milliseconds after which the row stands still, so that nobody sees the picture wait for a new body. */
const SETTLES = 260;

interface Seat { key: string; at: number | null }
let seats: Seat[] = [];
/** Another choice has been made since. */
let turn = 0;
let timer = 0;

const keyOf = (id: string, front: boolean): string => `${id} ${front ? 'front' : 'back'}`;
/** How many seats there are. */
const SEATS = 4;

/** The four of the match sheet are on court, and from here on one of them is looked at. */
export function openSpotlight(): void {
  letStand();
  // Whoever still waits for their own head comes on court once more.
  seats = onSheet().map(({ player: { id } }, i) => {
    const { face } = candidate(id, i < 2).look;
    return { key: !face || hasHead(face) ? keyOf(id, i < 2) : '', at: null };
  });
  theDirector().parade(0, { row: seats.map(() => null) });
}

export function closeSpotlight(): void {
  turn++;
  clearTimeout(timer);
  seats = [];
}

const settle = (): void => theDirector().row(seats.map((s) => s.at));

/** Somebody in a free seat, as soon as their head is there. Nobody sees them without it: after a while they come with one that looks like it. */
async function seat(id: string, front: boolean, at: number, mine: number): Promise<void> {
  const { player, look } = candidate(id, front);
  if (look.face && !hasHead(look.face)) await fetchHeads([look.face]);
  if (mine !== turn) return;
  const free = seats.findIndex((s) => s.at === null || Math.abs(s.at) > 1);
  if (free < 0) return;
  // The row must not take along whoever was here before.
  seats[free] = { key: '', at: null };
  settle();
  theDirector().replace(free, look, player.leftHanded);
  seats[free] = { key: keyOf(id, front), at };
  settle();
}

/** Nobody to look at: the row goes out of the picture. */
export function lightOut(): void {
  turn++;
  clearTimeout(timer);
  seats = seats.map((s) => ({ ...s, at: null }));
  settle();
}

/** Looks at `id`, who stands between `before` and `after`. The heads of `soon` are fetched as well, so that whoever swipes on doesn't wait for them. */
export function lightUp(id: string, before: string | undefined, after: string | undefined, front: boolean, soon: readonly string[] = []): void {
  const mine = ++turn;
  clearTimeout(timer);
  const wanted = new Map<string, number>([[keyOf(id, front), 0]]);
  if (before !== undefined) wanted.set(keyOf(before, front), -1);
  if (after !== undefined && !wanted.has(keyOf(after, front))) wanted.set(keyOf(after, front), 1);
  const there = new Set<string>();
  seats = seats.slice(0, SEATS).map((s) => {
    const at = wanted.get(s.key);
    if (at !== undefined && !there.has(s.key)) {
      there.add(s.key);
      return { ...s, at };
    }
    return { ...s, at: s.at === null || Math.abs(s.at) > 1 ? null : s.at > 0 ? 2 : s.at < 0 ? -2 : null };
  });
  settle();
  if (!there.has(keyOf(id, front))) void seat(id, front, 0, mine);
  timer = window.setTimeout(() => {
    for (const [who, at] of [[after, 1], [before, -1]] as const) if (who !== undefined && !there.has(keyOf(who, front))) void seat(who, front, at, mine);
    void fetchHeads(soon.map((who) => candidate(who, front).look.face));
  }, SETTLES);
}
