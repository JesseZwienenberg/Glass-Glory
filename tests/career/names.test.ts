import { describe, expect, it } from 'vitest';
import { firstPlayer, newCareer } from '../../src/career/create.ts';
import { callNames, firstName } from '../../src/career/people.ts';
import { meIn } from '../../src/career/clubs.ts';
import type { NewPlayer } from '../../src/career/types.ts';

const who: NewPlayer = { name: 'Robin', side: 'left', style: 'wall', points: { lob: 6, glass: 6 } };

describe('names', () => {
  it('stay apart when two people share one', () => {
    const list = [{ id: 'a', name: 'Sem Punter' }, { id: 'b', name: 'Sem van der Lob' }, { id: 'c', name: 'Roos Bakvis' }, { id: 'd', name: 'Eva Punter' }, { id: 'e', name: 'Eva Polderman' }];
    expect(callNames(list)).toEqual({ a: 'Sem P.', b: 'Sem L.', c: 'Roos', d: 'Eva Punter', e: 'Eva Polderman' });
  });

  it('hardly ever return in the pool of a new career', () => {
    let doubles = 0;
    for (let seed = 0; seed < 40; seed++) {
      const firsts = Object.values(newCareer(seed, who).clubs).flatMap((x) => x.squad.members.map((m) => firstName(m.player.name)));
      doubles += firsts.length - new Set(firsts).size;
    }
    // Forty careers of about 45 people. Without looking for other names it would be about 13 a career.
    expect(doubles / 40).toBeLessThan(2);
  });
});

it('the player on the creation screen is the player of the career', () => {
  for (const seed of [1, 77, -5]) expect(meIn(newCareer(seed, who)).player.attributes).toEqual(firstPlayer(seed, who).attributes);
});
