/** Taking the net (`Rules.Patient`): a ball that keeps coming, low and fast, is hard to lob or to play softly, so whoever is at the back waits for an easier one before they walk up. */
import { beforeAll, describe, expect, test } from 'vitest';
import { hurrySays } from '../src/match/explain.ts';
import { heightSays } from '../src/match/height.ts';
import { usualPower, wantsEasier } from '../src/match/options.ts';
import { isSafe, startChoice } from '../src/match/read.ts';
import { Contact, Kind, pressedOf, type ContactKind } from '../src/sim/contact.ts';
import { contextOf, playBy, type PointContext } from '../src/sim/context.ts';
import { teamOf } from '../src/sim/court.ts';
import { CRAFT, NOW, Rules } from '../src/sim/craft.ts';
import { HOLDS, BACK, MID, NET, type Line } from '../src/sim/formation.ts';
import { bodyAt } from '../src/sim/movement.ts';
import { Flight, simulate } from '../src/sim/physics.ts';
import { makePlayer, mindOf } from '../src/sim/players.ts';
import { decide } from '../src/sim/policy.ts';
import { previewShot } from '../src/sim/preview.ts';
import { PATIENT, Rally, newChoice, type Choice } from '../src/sim/rally.ts';
import { Rng, hash } from '../src/sim/rng.ts';
import { gauge } from '../src/sim/shots.ts';
import type { Shot } from '../src/sim/types.ts';

const context = (rating: number, seed = 1, rules: Rules = NOW): PointContext => {
  const p = (k: number) => makePlayer({ id: `n${seed}-${k}`, rating });
  const ctx = contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf);
  if (rules !== NOW) playBy(ctx, rules);
  return ctx;
};
const ball = (ctx: PointContext, z: number, speed: number, heavy = 0.3, kind: ContactKind = Kind.Glass, more: Partial<Contact> = {}): Contact => {
  const c = new Contact();
  Object.assign(c, { ok: true, kind, x: 1, y: 8, z, vy: -speed, heavy, slack: 0.6, time: 1.6, ...more });
  return gauge(ctx.seats[2]!.player, c, ctx.rules);
};
const lob = (ty: number): Choice => ({ ...newChoice(), shot: 'lob', risk: 'normal', power: 0, spin: 0, tx: 0, ty });
const soft = (ty: number): Choice => ({ ...lob(ty), shot: 'chiquita' });
const drive = (ty: number): Choice => ({ ...lob(ty), shot: 'ground' });

describe('a ball that keeps coming', () => {
  test('is a low, fast one that has bounced, above all with a lot of slice', () => {
    const ctx = context(0);
    expect(ball(ctx, 0.3, 8).pressed).toBeGreaterThan(0.6);
    expect(ball(ctx, 0.3, 8, 0).pressed).toBeLessThan(0.8 * ball(ctx, 0.3, 8).pressed);
    expect(ball(ctx, 0.3, 8, 0.3, Kind.Glass, { served: true }).pressed).toBeLessThan(0.7 * ball(ctx, 0.3, 8).pressed);
    for (const easy of [ball(ctx, 0.9, 8), ball(ctx, 0.3, 3.5), ball(ctx, 0.3, 8, 0.3, Kind.Volley)]) expect(easy.pressed).toBe(0);
    expect(ball(context(0, 1, Rules.Prompt), 0.3, 8).pressed).toBe(0);
  });

  /** The first moments in rallies at this level at which somebody at the back has to play a ball that presses more than `from` and less than `to`, out of the usual spots. */
  const moments = (rating: number, from: number, to: number, n: number): Rally[] => {
    const out: Rally[] = [];
    const ch = newChoice();
    for (let g = 0; out.length < n; g++) {
      const ctx = context(rating, g);
      const r = new Rally(ctx).start(hash(g, 52), g % 4, g % 2 === 0);
      for (let met = false; !r.over && !met; ) {
        decide(r, ch);
        const c = r.contacts[ch.contact]!;
        if (r.shots > 1 && Math.abs(c.y) > 7 && c.kind === Kind.Glass && c.pressed >= from && c.pressed < to) {
          const at = new Rally(ctx).copyFrom(r);
          at.steerable = ch.contact;
          out.push(at);
          met = true;
        } else r.play(ch);
      }
    }
    return out;
  };
  const from = (r: Rally, ch: Choice): Choice => ({ ...ch, contact: Kind.Glass, ty: -Math.sign(r.contacts[Kind.Glass]!.y) * Math.abs(ch.ty), px: NaN, py: NaN });

  test('makes a lob fall short and a soft ball go long and high, and hardly touches a drive', () => {
    const [hard, easy] = [moments(0, 0.5, 2, 12), moments(0, 0, 0.02, 12)];
    const mean = (rs: Rally[], ch: Choice, of: (v: ReturnType<typeof previewShot>) => number): number => rs.reduce((s, r) => s + of(previewShot(r, from(r, ch))), 0) / rs.length;
    const deep = (v: ReturnType<typeof previewShot>): number => Math.abs(v.ellipse.y);
    expect(mean(easy, lob(8.4), deep)).toBeGreaterThan(8.2);
    expect(mean(hard, lob(8.4), deep)).toBeLessThan(7.8);
    expect(mean(hard, soft(3.4), deep)).toBeGreaterThan(mean(easy, soft(3.4), deep) + 0.3);
    expect(mean(hard, soft(3.4), (v) => v.rise)).toBeGreaterThan(mean(easy, soft(3.4), (v) => v.rise) + 0.4);
    expect(mean(hard, drive(7.5), deep)).toBeCloseTo(7.5, 1);
  });

  test('is on the screen as it is', () => {
    const rng = new Rng();
    const f = new Flight();
    for (const ch of [lob(6), soft(3.4)]) {
      let [said, was, good, promised, n] = [0, 0, 0, 0, 0];
      for (const r of moments(3, 0.4, 2, 6)) {
        const mine = from(r, ch);
        const p = previewShot(r, mine);
        said += Math.abs(p.ellipse.y) / 6;
        promised += p.chanceIn / 6;
        for (let i = 0; i < 250; i++) {
          const q = new Rally(r.ctx).copyFrom(r);
          q.seed = hash(r.seed, i);
          q.history = [];
          q.play(mine);
          const { launch, seed } = q.history[0]!;
          simulate(f, r.ctx.physics, teamOf(r.hitter), launch, rng.reseed(seed), null);
          if (q.over && q.winner !== teamOf(r.hitter)) continue;
          good++;
          if (!f.bounced) continue;
          was += Math.abs(f.bounceY);
          n++;
        }
      }
      expect(Math.abs(good / 1500 - promised)).toBeLessThan(0.04);
      // What flies out isn't in this mean, and those are the longest.
      expect(Math.abs(was / n - said)).toBeLessThan(0.45);
    }
  });

  test('gets a line on the screen for a lob and a chiquita, and none for a drive', () => {
    const [r] = moments(0, 0.5, 2, 1) as [Rally];
    const said = (ch: Choice): string => hurrySays(r, from(r, ch));
    expect(said(lob(8))).toContain('falls short');
    expect(said(soft(3.4))).toContain('comes up');
    for (const power of [-0.6, 0]) expect(said({ ...drive(7), power })).toBe('');
    // Some of the best keep it low even then.
    const high = moments(0, 0.5, 2, 12).map((q) => heightSays(Object.assign(new Contact(), q.contacts[Kind.Glass]!, { pinned: 0, moved: 0 }), previewShot(q, from(q, soft(3.4)))));
    expect(high.filter((line) => line.includes('low and fast')).length).toBeGreaterThan(4);
  });

  test('never has a shot ready, or marked as safe, that the line is about, and the line is not there for most returns', () => {
    const [seen, lines] = [{ hard: 0, returns: 0 }, { returns: 0 }];
    for (const rating of [0, 3]) for (let g = 0; g < 60; g++) {
      const r = new Rally(context(rating, g)).start(hash(g, 53), g % 4, g % 2 === 0);
      while (!r.over) {
        const c = r.contacts[decide(r, newChoice()).contact]!;
        if (r.shots > 0 && c.lunge === 0 && (c.kind === Kind.Ground || c.kind === Kind.Glass) && Math.abs(c.y) > 5) {
          const [high, low] = [lob(8), soft(3.4)].map((ch) => from(r, { ...ch, contact: c.kind }));
          const said = hurrySays(r, high!).includes('falls short');
          if (r.isReturn) {
            seen.returns++;
            if (said) lines.returns++;
          }
          if (said) {
            seen.hard++;
            expect(isSafe(r, high!) || isSafe(r, low!)).toBe(false);
            // "Wait for the glass" is a button on the same list.
            expect(hurrySays(r, high!) + hurrySays(r, low!)).not.toMatch(/wait/i);
            const ready = startChoice(r, [c]);
            expect(wantsEasier(c, ready), ready.shot).toBe(false);
          }
        }
        r.play(decide(r, newChoice()));
      }
    }
    expect(seen.hard).toBeGreaterThan(15);
    expect(seen.returns).toBeGreaterThan(40);
    expect(lines.returns / seen.returns).toBeLessThan(0.3);
  });

  test('a chiquita stands ready firmer for good players, and as it was in older points and for beginners', () => {
    const power = (rating: number, rules: Rules = NOW): number => usualPower(new Rally(context(rating, 1, rules)).start(1, 0, true), 'chiquita');
    expect([power(0), power(3), power(6), power(8), power(0, Rules.Prompt)]).toEqual([0.25, 0.25, 0, 0, 0]);
    expect(usualPower(new Rally(context(0)).start(1, 0, true), 'ground')).toBe(0);
  });
});

interface Played {
  /** What a pair at the back does behind its own ball while the others hold the net. */
  walks: { shot: Shot; line: Line; from: number; pressed: number }[];
  /** How often such a pair gets to the net, per stroke: later rules made the points longer. */
  taken: number;
  /** How much the volleys of a pair at the net press the others, on average. */
  presses: number;
  served: number;
}
function played(rules: Rules, rating: number, points: number): Played {
  const walks: Played['walks'] = [];
  const spot = { x: 0, y: 0, vx: 0, vy: 0 };
  const ch = newChoice();
  let [taken, strokes, press, volleys, served] = [0, 0, 0, 0, 0];
  for (let g = 0; g < points; g++) {
    const ctx = context(rating, g, rules);
    const r = new Rally(ctx).start(hash(g, 7), g % 4, g % 2 === 0);
    const was = [false, false];
    while (!r.over) {
      strokes++;
      decide(r, ch);
      const c = r.contacts[ch.contact]!;
      const me = teamOf(r.hitter);
      const deep = [0, 1].map((team) => Math.max(...[2 * team, 2 * team + 1].map((i) => (bodyAt(r.bodyOf(i, c.t), ctx.seats[i]!.legs, c.t, spot), Math.abs(spot.y)))));
      const up = deep.map((d) => d < 5);
      if (r.shots > 0) for (const t of [0, 1]) if (up[t] && !was[t] && (was[1 - t] || up[1 - t])) taken++;
      if (r.shots > 1 && r.incoming === 'volley' && up[1 - me] && !up[me]) {
        volleys++;
        press += pressedOf(c.kind, c.z, Math.abs(c.y), c.speed, c.heavy, CRAFT.pressed);
      }
      [was[0], was[1]] = [up[0]!, up[1]!];
      const look = r.shots > 0 && deep[1 - me]! < 4.6;
      const { shot } = ch;
      const from = Math.abs(c.y);
      const { pressed } = c;
      r.play(ch);
      if (look && !r.over) walks.push({ shot, line: r.line, from, pressed });
    }
    if (r.winner === teamOf(r.server)) served++;
  }
  return { walks, taken: taken / strokes, presses: press / volleys, served: served / points };
}

describe('taking the net', () => {
  let now: Played;
  let then: Played;
  beforeAll(() => {
    now = played(NOW, 0, 1500);
    then = played(Rules.Prompt, 0, 1500);
  });

  test('takes a quarter less often at the top, and whoever serves gets only a little more out of it', () => {
    // It was four in ten until `Rules.Gains`: whoever is up the court already goes on behind a good lob now, instead of back.
    // Over 8,000 points it is 0.76 of what it was.
    expect(now.taken).toBeLessThan(0.87 * then.taken);
    expect(now.served).toBeGreaterThan(0.58);
    // Since `Rules.Moved` it is 0.69 to 0.7: whoever has to run at the back wins less.
    expect(now.served).toBeLessThan(0.72);
  });

  test('has to wait after a ball that kept coming, and from far back it goes in two steps', () => {
    const drives = now.walks.filter((w) => (['ground', 'return', 'chiquita', 'volley'] as Shot[]).includes(w.shot));
    // From outside the court it only says something about a lob, see `OUT_OF_BREATH`.
    // And who is at the net already stays there behind a low one, see `HOLDS`. They can hit it more than a metre behind them.
    const hard = drives.filter((w) => w.pressed > PATIENT.pressed && w.pressed <= 1 && w.from > HOLDS.near + 1.5);
    expect(hard.length).toBeGreaterThan(100);
    expect(hard.filter((w) => w.line === NET)).toEqual([]);
    const far = drives.filter((w) => w.shot === 'chiquita' && w.pressed <= PATIENT.pressed && w.from > PATIENT.near);
    expect(far.length).toBeGreaterThan(40);
    expect(far.filter((w) => w.line === NET)).toEqual([]);
    expect(far.filter((w) => w.line === MID).length).toBeGreaterThan(0.5 * far.length);
    expect(hard.filter((w) => w.line === BACK).length).toBeGreaterThan(0.5 * hard.length);
  });

  test('still works behind a deep lob, and behind a chiquita from close enough', () => {
    const lobs = now.walks.filter((w) => w.shot === 'lob');
    expect(lobs.filter((w) => w.line === NET).length).toBeGreaterThan(0.12 * lobs.length);
    const close = now.walks.filter((w) => w.shot === 'chiquita' && w.pressed < 0.1 && w.from < PATIENT.near);
    expect(close.length).toBeGreaterThan(20);
    expect(close.filter((w) => w.line === NET).length).toBeGreaterThan(0.6 * close.length);
  });

  test('is harder because computer players at the net press more', () => {
    expect(now.presses).toBeGreaterThan(1.45 * then.presses);
  });
});
