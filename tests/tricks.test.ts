import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { finishOf, type Film } from '../src/match/film.ts';
import { endingOf } from '../src/match/story.ts';
import { Session, newSave } from '../src/match/session.ts';
import { Restraint, TRICK_TEXT, flairIn, trickFor, tricksFor, type Occasion, type Trick } from '../src/match/tricks.ts';
import { Kind } from '../src/sim/contact.ts';
import type { MatchSetup } from '../src/sim/match.ts';
import { makePlayer } from '../src/sim/players.ts';
import { STYLES, type SimPlayer } from '../src/sim/types.ts';
import { paceOf, sceneAt, scenesOf } from '../src/view/cinema.ts';
import type { Shot } from '../src/view/camera.ts';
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
const magician = (p: SimPlayer): SimPlayer => makePlayer({ id: p.id, name: p.name, rating: 6.5, side: p.side, style: 'magician' });
const shows = Array.from({ length: 12 }, (_, i) => i + 1).map((seed) => films(everybody(seed, magician)));
const tricksIn = (f: Film): Trick[] => f.strokes.flatMap((s) => s.trick ?? []);

describe('who shows off', () => {
  test('magicians always have flair, and nobody else without a touch far above the rest', () => {
    for (const style of STYLES) {
      const p = makePlayer({ id: 'p', name: 'P', rating: 6.5, side: 'left', style });
      if (style === 'magician') expect(flairIn(p)).toBeGreaterThan(0.7);
      const plain = { ...p, attributes: { ...p.attributes, touch: 40 } };
      if (style !== 'magician') expect(flairIn(plain)).toBe(0);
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
    expect(tricksFor(o({}))).toEqual(['under', 'spin']);
    expect(tricksFor(o({}, { back: 3 }))).toEqual(['tweener']);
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
      if (last.trick && last.hitter < 2) expect(f.over!.winner).toBe(0);
    }
    expect(shows.flat().some((f) => tricksIn(f).length)).toBe(true);
  });
});

describe('keeping it rare', () => {
  const film = (trick: Trick | null = 'under'): { strokes: { trick: Trick | null }[] } => ({ strokes: [{ trick: null }, { trick }] });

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
    f.strokes.push({ trick: null });
    rest.hold(f, true);
    expect(f.strokes[1]!.trick).toBe('under');
    const skipped = film();
    new Restraint().hold(skipped, false);
    expect(skipped.strokes[1]!.trick).toBeNull();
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

describe('the film crew', () => {
  const reel = shows.flat();

  test('scenes last a moment, follow each other, and the camera is always somewhere sensible', () => {
    const shot: Shot = { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 40 };
    let filmed = 0;
    for (const f of reel) {
      for (const aspect of [0.45, 1.8]) {
        const scenes = scenesOf(f, aspect);
        for (const [i, s] of scenes.entries()) {
          filmed++;
          expect(s.to).toBeGreaterThan(s.from);
          if (i) expect(s.from).toBeGreaterThanOrEqual(scenes[i - 1]!.from);
          for (let t = s.from; t < s.to; t += 0.05) {
            if (!s.shoot) continue;
            s.shoot(t, shot);
            expect([...shot.pos.toArray(), ...shot.look.toArray(), shot.fov].every(Number.isFinite)).toBe(true);
            expect(shot.pos.y).toBeGreaterThan(0.5);
            // The hall is only worth looking at from our side of it.
            expect(shot.pos.z).toBeGreaterThan(shot.look.z - 0.5);
            expect(shot.pos.distanceTo(shot.look)).toBeGreaterThan(1.5);
          }
        }
      }
    }
    expect(filmed).toBeGreaterThan(0);
  });

  test('time slows down for a trick, and runs on as usual afterwards', () => {
    const f = reel.find((x) => x.strokes.at(-1)!.trick === null && x.strokes.some((s) => s.trick && s.hitter < 2))!;
    const scenes = scenesOf(f, 0.45);
    const s = f.strokes.find((x) => x.trick && x.hitter < 2)!;
    expect(sceneAt(scenes, s.at)).not.toBeNull();
    expect(paceOf(scenes, s.at)).toBeLessThan(0.5);
    expect(sceneAt(scenes, s.at - 2)).toBeNull();
    expect(paceOf(scenes, s.at - 2)).toBe(1);
  });

  test('in the middle of a rally their trick is only slow, because I am running for the next ball', () => {
    let seen = 0;
    for (const f of reel) {
      f.strokes.forEach((s, i) => {
        if (!s.trick || s.hitter < 2 || i === f.strokes.length - 1) return;
        seen++;
        expect(paceOf(scenesOf(f, 0.45), s.at)).toBeLessThan(0.5);
        expect(sceneAt(scenesOf(f, 0.45), s.at)).toBeNull();
      });
    }
    expect(seen).toBeGreaterThan(0);
  });

  test('the ordinary camera never comes back for a blink between two scenes of theirs', () => {
    for (const f of reel) {
      if (f.over!.winner !== 1) continue;
      const scenes = scenesOf(f, 0.45).filter((x) => x.shoot);
      for (const [i, s] of scenes.entries()) if (i) expect(s.from - scenes[i - 1]!.to > 0.7 || s.from <= scenes[i - 1]!.to).toBe(true);
    }
  });
});
