import { describe, expect, test } from 'vitest';
import { newCareer } from '../src/career/create.ts';
import { inventPerson } from '../src/career/people.ts';
import { ME, type Career } from '../src/career/types.ts';
import { mySquad } from '../src/career/clubs.ts';
import { InventedPlayerSource, type Listing, type PlayerSource } from '../src/players/source.ts';
import { idsIn, newcomers, peopleFor, playerFrom, retouch } from '../src/players/people.ts';
import { start } from './career/helpers.ts';

/** A list of people, the way a later source will work. All of them are made up here. */
class ListSource implements PlayerSource {
  private readonly list: Listing[];
  constructor(list: Listing[]) {
    this.list = list;
  }
  find(place: { rating: number }, taken: ReadonlySet<string>): Listing | null {
    const near = this.list.filter((p) => !taken.has(p.id) && Math.abs(p.rating - place.rating) < 0.4);
    near.sort((a, b) => Math.abs(a.rating - place.rating) - Math.abs(b.rating - place.rating));
    return near[0] ?? null;
  }
}
const crowd = (n: number, from: number, step: number): Listing[] => Array.from({ length: n }, (_, i) => ({ id: `list-${i}`, name: `Test${i} Person${i}`, rating: from + i * step }));
const everybody = (c: Career) => Object.values(c.clubs).flatMap((x) => x.squad.members.map((m) => m.player));

describe('people from a source', () => {
  test('the invented source gives the same people as the career itself', () => {
    const invent = newcomers(new InventedPlayerSource());
    for (const want of [{ id: 'a', rating: 7.1 }, { id: 'b', rating: 3, side: 'left' as const }, { id: 'c', rating: 5, style: 'wall' as const }]) expect(invent(want)).toEqual(inventPerson(want));
    expect(newCareer(5, { name: 'Robin', side: 'left', style: 'allRounder' }, peopleFor(start()))).toEqual(start());
  });

  test('somebody always plays the same way, also at another rating', () => {
    const who: Listing = { id: 'list-7', name: 'Somebody', rating: 6 };
    expect(playerFrom(who)).toEqual(playerFrom({ ...who }));
    const later = playerFrom({ ...who, rating: 5 });
    const now = playerFrom(who);
    expect([later.style, later.side, later.leftHanded]).toEqual([now.style, now.side, now.leftHanded]);
    expect(later.attributes.lob).toBeGreaterThan(now.attributes.lob);
  });

  test('nobody is in a career twice, and invented people fill up', () => {
    const c = newCareer(3, { name: 'Robin', side: 'left', style: 'wall' }, newcomers(new ListSource(crowd(12, 8, 0.05))));
    const ids = everybody(c).map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    const listed = ids.filter((id) => id.startsWith('list-'));
    expect(listed.length).toBeGreaterThan(5);
    expect(ids.length - listed.length).toBeGreaterThan(20);
    // Those who are around already do not come again.
    const more = peopleFor(c, new ListSource(crowd(12, 8, 0.05)));
    for (let i = 0; i < 20; i++) expect(idsIn(c)).not.toContain(more({ id: `x${i}`, rating: 8.3 }).id);
  });

  test('a place for one side or one style gets somebody who fits', () => {
    const people = newcomers(new ListSource(crowd(40, 6, 0.005)));
    for (let i = 0; i < 6; i++) {
      expect(people({ id: `l${i}`, rating: 6.1, side: 'left' }).side).toBe('left');
      expect(people({ id: `w${i}`, rating: 6.1, style: 'wall' }).style).toBe('wall');
    }
  });

  test('what I decide by hand wins', () => {
    const p = playerFrom({ id: 'list-1', name: 'Somebody', rating: 6, side: 'left' }, { name: 'The Wall', side: 'right', style: 'wall', attributes: { lob: 90, smash: 200 } });
    expect(p).toMatchObject({ name: 'The Wall', side: 'right', style: 'wall', rating: 6 });
    expect([p.attributes.lob, p.attributes.smash]).toEqual([90, 99]);
    const c = start();
    const mate = mySquad(c).members.find((m) => m.player.id !== ME)!.player;
    const next = retouch(c, mate.id, { name: 'Renamed' });
    expect(everybody(next).filter((x) => x.name === 'Renamed').map((x) => x.id)).toEqual([mate.id]);
    expect(everybody(c).some((x) => x.name === 'Renamed')).toBe(false);
  });
});
