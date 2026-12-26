import { describe, expect, test } from 'vitest';
import { signatureFrom } from '../../src/data/kit.ts';
import { signOf } from '../../src/data/signatures.ts';
import { compare } from '../../src/match/review.ts';
import { chancesOf, clampTarget, withSpot, worthWaiting } from '../../src/match/options.ts';
import { blurOf, lightOf, newField, newLight, startChoice, theirReach } from '../../src/match/read.ts';
import { facing, teamOf } from '../../src/sim/court.ts';
import { pointOf, positionOf, printOf, rallyAt } from '../../src/puzzles/position.ts';
import { NORMAL_CONDITIONS } from '../../src/sim/physics.ts';
import { SET } from '../../src/puzzles/set.ts';
import { weighAnswer } from '../../src/puzzles/worker.ts';
import { markOf } from '../../src/puzzles/types.ts';
import { aboutMe, whyNot, whyRight } from '../../src/puzzles/words.ts';

test('the same number always gives the same position', () => {
  expect(pointOf(12)).toEqual(pointOf(12));
  const p = positionOf(12, 2);
  expect(printOf(rallyAt(p))).toBe(printOf(rallyAt(positionOf(12, 2))));
  expect(printOf(rallyAt(p))).not.toBe(printOf(rallyAt(positionOf(12, 3))));
});

describe('the set', () => {
  test('still belongs to this engine; if not, run `npm run puzzles`', () => {
    const moved = SET.filter((p) => {
      try {
        return printOf(rallyAt(positionOf(p.seed, p.at))) !== p.print;
      } catch {
        return true;
      }
    });
    expect(moved.length).toBe(0);
  });

  test('asks me about a ball that is mine, with an answer I can play', () => {
    for (const p of SET) {
      const position = positionOf(p.seed, p.at);
      const r = rallyAt(position);
      expect(r.hitter).toBe(position.me);
      expect(r.contacts[p.best.contact]!.ok).toBe(true);
      // Time stands still for it, sooner or later.
      if (p.best.shot !== 'serve') expect(worthWaiting(chancesOf(r)).some((c) => c.ways.some((w) => w.kind === p.best.contact && w.contact.t >= c.from))).toBe(true);
      expect(aboutMe(r, position.me)).toMatch(/^Level \d\. You: /);
    }
  });

  test('says what the weather was, because it changes what is right', () => {
    const p = positionOf(SET[0]!.seed, SET[0]!.at);
    const about = aboutMe(rallyAt(p), p.me, { ...NORMAL_CONDITIONS, indoor: false, temperature: 6, windX: 4, windY: 0, damp: 0 });
    expect(about).toMatch(/ Outdoors, 6 degrees, windy\.$/);
  });

  test('names my signatures, because they change it as well', () => {
    const p = positionOf(SET[0]!.seed, SET[0]!.at);
    const r = rallyAt(p);
    expect(aboutMe(r, p.me)).not.toContain('With ');
    const { player } = r.ctx.seats[p.me]!;
    r.ctx.seats[p.me]!.player = { ...player, signatures: ['corner', 'arm'].map((id) => signatureFrom(signOf(id)!, player)) };
    expect(aboutMe(r, p.me)).toMatch(/\. With Dead Corner, Long Arm\.$/);
  });

  test('gives the answer full marks, and not the tempting ball, just pressing play, or following the light', () => {
    for (const p of SET.filter((_, i) => i % Math.ceil(SET.length / 5) === 0)) {
      const position = positionOf(p.seed, p.at);
      const r = rallyAt(position);
      const best = withSpot(r, p.best);
      const right = weighAnswer({ position, mine: best, best: p.best, tempting: p.tempting });
      expect(markOf(right.loss, right.se, p.room)).toBe('solved');
      const names = { me: position.me, names: ['A', 'B', 'C', 'D'] };
      expect(whyRight(right.best, names)).toMatch(/\.$/);
      expect(whyNot(right.tempting!, right.best, names)).toMatch(/^Tempting: a /);
      const plain = startChoice(r);
      const blur = blurOf(r.ctx.seats[position.me]!.player.attributes.anticipation);
      const { spot } = lightOf(...theirReach(r, plain, [newField(), newField()]), blur, facing(teamOf(position.me)), newLight());
      const [tx, ty] = clampTarget(r, plain.shot, spot?.x ?? plain.tx, spot?.y ?? plain.ty);
      for (const wrong of [withSpot(r, p.tempting), plain]) {
        const { gain, se } = compare(r, best, wrong, 3, 400);
        expect(markOf(gain, se, p.room)).not.toBe('solved');
      }
      // This one may be close, so other luck may tip it over: it only must not be clearly right.
      const light = compare(r, best, withSpot(r, { ...plain, tx, ty }), 3, 600);
      expect(light.gain + 2 * light.se).toBeGreaterThan(p.room);
    }
  });
});
