import { describe, expect, test } from 'vitest';
import { finishOf, type Film } from '../src/match/film.ts';
import { endingOf } from '../src/match/story.ts';
import { Session, newSave } from '../src/match/session.ts';
import { Restraint, TRICK_TEXT, realTrick, trickFor, tricksFor, type Occasion, type Trick } from '../src/match/tricks.ts';
import { Kind } from '../src/sim/contact.ts';
import type { MatchSetup } from '../src/sim/match.ts';
import { flairIn, makePlayer } from '../src/sim/players.ts';
import { TRAITS } from '../src/sim/traits.ts';
import type { Shot, SimPlayer } from '../src/sim/types.ts';
import { setupFor, stepOn } from './helpers.ts';

const names = { me: 0, names: ['You', 'Bea', 'Cas', 'Dee'] };

/** The key points of a match, by default choices. */
function films(setup: MatchSetup): Film[] {
  const out: Film[] = [];
  const s = new Session(newSave(setup, 0));
  for (;;) {
    s.skip();
    if (s.over) return out;
    s.begin();
    while (stepOn(s));
    out.push(s.film!);
    s.finish();
  }
}
const everybody = (seed: number, change: (p: SimPlayer) => SimPlayer): MatchSetup => {
  const setup = setupFor(seed);
  const [a, b] = setup.pairs;
  const pair = (p: typeof a): typeof a => ({ ...p, players: [change(p.players[0]), change(p.players[1])] });
  return { ...setup, pairs: [pair(a), pair(b)] };
};
const magician = (p: SimPlayer): SimPlayer => makePlayer({ id: p.id, name: p.name, rating: 6.5, side: p.side, traits: ['flair'] });
const shows = Array.from({ length: 12 }, (_, i) => i + 1).map((seed) => films(everybody(seed, magician)));
/** What is only for show. A ball between the legs is a shot of its own: see `legs.test.ts`. */
const tricksIn = (f: Film): Trick[] => f.strokes.flatMap((s) => (realTrick(s.shot, s.contact) ? [] : s.trick ?? []));

describe('who shows off', () => {
  test('whoever is known for it always has flair, and nobody else without a touch far above the rest', () => {
    for (const t of TRAITS) {
      const p = makePlayer({ id: 'p', name: 'P', rating: 6.5, side: 'left', traits: [t] });
      if (t === 'flair') expect(flairIn(p)).toBeGreaterThan(0.7);
      const plain = { ...p, attributes: { ...p.attributes, touch: 40 } };
      if (t !== 'flair') expect(flairIn(plain)).toBe(0);
      expect(flairIn({ ...p, attributes: { ...p.attributes, touch: 100 } })).toBeGreaterThan(0.5);
    }
  });

  test('players without flair never do it', () => {
    // One of the four is a magician by nature, and those keep some flair even with poor hands.
    const plain = everybody(5, (p) => ({ ...p, style: 'allRounder', attributes: { ...p.attributes, touch: 30 } }));
    for (const p of plain.pairs.flatMap((pair) => pair.players)) expect(flairIn(p)).toBe(0);
    expect(films(plain).flatMap(tricksIn)).toEqual([]);
  });
});

describe('when they show off', () => {
  const ball: Occasion['contact'] = { kind: Kind.Glass, t: 1.8, x: 1, y: -8, z: 0.5, forehand: true, slack: 0.8, speed: 8 };
  const o = (contact: Partial<Occasion['contact']>, more: Partial<Occasion> = {}): Occasion => ({ contact: { ...ball, ...contact }, shot: 'lob', back: 0, ...more });

  test('only with a ball that allows it', () => {
    expect(tricksFor(o({}))).toEqual(['under']);
    // Running back for it, between the legs is a shot of its own.
    expect(tricksFor(o({}, { back: 3 }))).toEqual([]);
    // Nobody runs for a ball to take it from under a leg.
    expect(tricksFor(o({}, { aside: 0.7, away: 0.8 }))).toEqual(['under']);
    expect(tricksFor(o({}, { aside: 1.4, away: 1.5 }))).toEqual([]);
    expect(tricksFor(o({}, { aside: 0.2, away: 3 }))).toEqual([]);
    expect(tricksFor(o({ forehand: false, z: 1 }))).toContain('back');
    expect(tricksFor(o({ kind: Kind.Volley, y: -2.5, z: 1.2 }, { shot: 'volley' }))).toEqual(['blind']);
    // Too fast, in a hurry, or a ball for a real swing.
    expect(tricksFor(o({ speed: 24 }))).toEqual([]);
    expect(tricksFor(o({ slack: 0.1 }))).toEqual([]);
    expect(tricksFor(o({ kind: Kind.Overhead, z: 2.6 }, { shot: 'smash' }))).toEqual([]);
    expect(tricksFor(o({ kind: Kind.Serve }, { shot: 'serve' }))).toEqual([]);
  });

  test('the same stroke always gets the same answer', () => {
    for (let i = 0; i < 200; i++) {
      const it = o({ x: i / 100 });
      expect(trickFor(1, it, false)).toBe(trickFor(1, it, false));
      expect(trickFor(0, it, true)).toBeNull();
    }
  });

  test('at most once in a point, and never to lose the point themselves on our side', () => {
    for (const f of shows.flat()) {
      expect(tricksIn(f).length).toBeLessThan(2);
      const last = f.strokes.at(-1)!;
      if (last.trick && !realTrick(last.shot, last.contact) && last.hitter < 2) expect(f.over!.winner).toBe(0);
    }
    expect(shows.flat().some((f) => tricksIn(f).length)).toBe(true);
  });
});

describe('keeping it rare', () => {
  const stroke = (trick: Trick | null, shot: Shot = 'lob'): { trick: Trick | null; shot: Shot } => ({ trick, shot });
  const film = (trick: Trick | null = 'under', shot?: Shot): { strokes: ReturnType<typeof stroke>[] } => ({ strokes: [stroke(null), stroke(trick, shot)] });

  test('never right after each other, and at most three in a match', () => {
    const rest = new Restraint();
    const kept = Array.from({ length: 40 }, () => {
      const f = film();
      rest.hold(f, true);
      return f.strokes[1]!.trick !== null;
    });
    const at = kept.flatMap((k, i) => (k ? [i] : []));
    expect(at).toHaveLength(3);
    expect(Math.min(...at.slice(1).map((x, i) => x - at[i]!))).toBeGreaterThan(3);
    rest.reset();
    const f = film();
    rest.hold(f, true);
    expect(f.strokes[1]!.trick).toBe('under');
  });

  test('a film that grows is counted once, and a summary has none', () => {
    const rest = new Restraint();
    const f = film();
    rest.hold(f, true);
    f.strokes.push(stroke(null));
    rest.hold(f, true);
    expect(f.strokes[1]!.trick).toBe('under');
    const skipped = film();
    new Restraint().hold(skipped, false);
    expect(skipped.strokes[1]!.trick).toBeNull();
  });

  test('a ball between the legs stays one, and after it there is nothing for show for a while', () => {
    const rest = new Restraint();
    for (let i = 0; i < 6; i++) {
      const f = film('tweener', 'tweener');
      rest.hold(f, i % 2 === 0);
      expect(f.strokes[1]!.trick).toBe('tweener');
    }
    const f = film();
    rest.hold(f, true);
    expect(f.strokes[1]!.trick).toBeNull();
  });
});

describe('how it is told', () => {
  test('the end of the point says how, a summary does not', () => {
    const won = shows.flat().filter((f) => f.over!.winner === 0 && finishOf(f) === 'winner');
    expect(won.length).toBeGreaterThan(0);
    for (const f of won) {
      const s = f.strokes.at(-1)!;
      const was = s.trick;
      s.trick = 'tweener';
      const told = endingOf(f, names);
      s.trick = null;
      const plain = endingOf(f, names);
      s.trick = was;
      expect(plain.line).not.toContain(TRICK_TEXT.tweener.how);
      expect(told).toMatchObject({ shout: 'Magic!', line: expect.stringContaining(TRICK_TEXT.tweener.how) });
    }
  });
});
