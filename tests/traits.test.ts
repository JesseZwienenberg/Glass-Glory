import { describe, expect, test } from 'vitest';
import { STAT_GROUPS, shown, statsOf } from '../src/data/stats.ts';
import { MY_TRAITS, TRAIT_GROUPS, TRAIT_TEXT, byTelling, knownFor, standouts, tapped } from '../src/data/traits.ts';
import { PARTNER, RIVALS, TRIAL_PAIR } from '../src/data/cast.ts';
import { RIVALS as STORY } from '../src/content/rivals.ts';
import { friendly, mySelf } from '../src/match/friendly.ts';
import type { Stroke } from '../src/match/film.ts';
import { plainChoice } from '../src/match/options.ts';
import { Session, newSave } from '../src/match/session.ts';
import { withTraits } from '../src/career/older.ts';
import { mySquad } from '../src/career/clubs.ts';
import type { Career } from '../src/career/types.ts';
import { trueLevel } from '../src/team/squad.ts';
import { Contact, Kind } from '../src/sim/contact.ts';
import { contextOf, refreshSeat, seatOf, type PointContext } from '../src/sim/context.ts';
import { Rules } from '../src/sim/craft.ts';
import { goesFor, homeOf, hunterOf } from '../src/sim/formation.ts';
import { bodyAt, type Spot } from '../src/sim/movement.ts';
import { makePlayer, mindOf } from '../src/sim/players.ts';
import { decide } from '../src/sim/policy.ts';
import { QUALITIES, qualitiesOf, worthAt } from '../src/sim/qualities.ts';
import { Rally, newChoice } from '../src/sim/rally.ts';
import { hash } from '../src/sim/rng.ts';
import { strokeOf } from '../src/sim/shots.ts';
import { MOST_TRAITS, TRAITS, goTogether, styleFrom, traitsFor, type Trait } from '../src/sim/traits.ts';
import { STYLES, type Shot, type SimPlayer } from '../src/sim/types.ts';
import { start } from './career/helpers.ts';
import { setupFor } from './helpers.ts';

const LEVELS = [0, 1, 2.5, 4, 6, 7.6, 9];

describe('traits', () => {
  test('all have words, and a place in the list', () => {
    const listed = TRAIT_GROUPS.flatMap((g) => g.traits);
    expect([...listed].sort()).toEqual([...TRAITS].sort());
    for (const t of TRAITS) expect(`${TRAIT_TEXT[t].name}: ${TRAIT_TEXT[t].line}`).toMatch(/^[A-Z][\w ]+: [A-Z].+\.$/);
    expect(new Set(TRAITS.map((t) => TRAIT_TEXT[t].name)).size).toBe(TRAITS.length);
    // Whoever is played by hand can only be known for what does not choose for them.
    for (const t of ['aggressive', 'stationary', 'tame'] as const) expect(MY_TRAITS).not.toContain(t);
  });

  test('belong to a person: the same ones every time, one to three, and never two that contradict each other', () => {
    const many = [0, 0, 0, 0];
    for (let i = 0; i < 600; i++) {
      const traits = traitsFor(`p${i}`, STYLES[i % STYLES.length]!);
      expect(traitsFor(`p${i}`, STYLES[i % STYLES.length]!)).toEqual(traits);
      many[traits.length]!++;
      traits.forEach((a, k) => traits.slice(k + 1).forEach((b) => expect(goTogether(a, b), `${a} and ${b}`).toBe(true)));
    }
    expect(many[0]).toBe(0);
    // Most people have one or two.
    expect(many[1]! + many[2]!).toBeGreaterThan(480);
    expect(many[3]).toBeGreaterThan(20);
  });

  test('everybody by name has some, that go together', () => {
    const people = [PARTNER, ...TRIAL_PAIR.players, ...RIVALS.flatMap((r) => r.players), ...Object.values(STORY)];
    for (const { name, traits } of people) {
      expect(traits.length, name).toBeGreaterThan(0);
      expect(traits.length, name).toBeLessThanOrEqual(MOST_TRAITS);
      traits.forEach((a, k) => traits.slice(k + 1).forEach((b) => expect(goTogether(a, b), `${name}: ${a} and ${b}`).toBe(true)));
    }
  });

  test('a wall can be tame, and does not have to be', () => {
    expect(goTogether('wall', 'tame')).toBe(true);
    const both = makePlayer({ id: 'w', rating: 3, traits: ['wall', 'tame'] });
    const wall = makePlayer({ id: 'w', rating: 3, traits: ['wall'] });
    expect(statsOf(both).smash).toBeLessThan(statsOf(wall).smash - 15);
    expect(statsOf(wall).offGlass).toBeGreaterThan(70);
    expect(statsOf(both).offGlass).toBeGreaterThan(70);
  });

  test('leave a level what it is', () => {
    for (const rating of LEVELS)
      for (let i = 0; i < 40; i++) {
        const p = makePlayer({ id: `l${i}`, rating });
        expect(trueLevel(p), `${p.traits} at ${rating}`).toBeCloseTo(rating, 0);
        // And whoever is better at one thing is worse at another.
        const worth = worthAt(rating);
        const q = qualitiesOf(p);
        const whole = QUALITIES.reduce((s, k) => s + worth[k], 0);
        expect(Math.abs(QUALITIES.reduce((s, k) => s + worth[k] * q[k], 0) / whole)).toBeLessThan(2);
      }
  });

  test('come down to the two that describe somebody best, whoever has more of them', () => {
    const made = (traits: Trait[], id = 'x'): SimPlayer => makePlayer({ id, rating: 0, traits });
    let clear = 0;
    for (let i = 0; i < 40; i++) {
      const p = made(['aggressive', 'quick', 'smasher', 'flair'], `s${i}`);
      const two = standouts(p);
      expect(two).toHaveLength(2);
      if (two.includes('smasher') && two.includes('quick')) clear++;
      expect(knownFor(p).split(', ')).toHaveLength(2);
      // On their own page they have all of them.
      expect([...byTelling(p)].sort()).toEqual([...p.traits!].sort());
      expect(byTelling(p).slice(0, 2)).toEqual(two);
    }
    expect(clear).toBeGreaterThan(30);
    // Something that nobody sees comes after something that everybody sees, and otherwise the first of the list comes first.
    expect(standouts(made(['targetFinder', 'iceCold', 'lobber']))).toContain('lobber');
    expect(standouts(made(['lobber', 'stationary']))).toHaveLength(2);
    expect(standouts(made(['choker']))).toEqual(['choker']);
    expect(knownFor(made([]))).toBe('All-rounder');
    // Whoever slices every ball is known for that, and not for what shows on a few points.
    for (let i = 0; i < 20; i++) expect(standouts(made(['dropshotKing', 'counterpuncher', 'hothead', 'slicer'], `c${i}`))).toContain('slicer');
  });

  test('leave somebody who stands still slow, and not the best there is at everything else', () => {
    const [still, plain] = [['stationary'], []].map((traits) => {
      const all = Array.from({ length: 60 }, (_, i) => statsOf(makePlayer({ id: `st${i}`, rating: 0, traits: traits as Trait[] })));
      const mean = (of: (s: (typeof all)[number]) => number): number => all.reduce((a, s) => a + of(s), 0) / all.length;
      return { speed: mean((s) => s.speed), all: mean((s) => Object.values(s).reduce((a, b) => a + b, 0) / Object.values(s).length) };
    }) as [{ speed: number; all: number }, { speed: number; all: number }];
    // It was 93 before `Rules.Planted`, with a speed of 70.
    expect(still.all).toBeLessThan(88);
    expect(still.speed).toBeLessThan(60);
    expect(plain.speed).toBeGreaterThan(70);
  });

  test('do what they do now only in points of now', () => {
    const at = (traits: Trait[], rules: Rules): ReturnType<typeof seatOf> => {
      const p = makePlayer({ id: 'then', rating: 2, traits });
      return seatOf(p, 0, mindOf(p), 0, 0, rules);
    };
    const [then, now] = [at(['stationary'], Rules.Crossed), at(['stationary'], Rules.Planted)];
    expect(now.legs.reaction).toBeCloseTo(0.8 * then.legs.reaction, 6);
    expect(now.legs.stretch).toBeGreaterThan(then.legs.stretch);
    expect(at(['quick'], Rules.Planted).legs).toEqual(at(['quick'], Rules.Crossed).legs);
    const heavy = (rules: Rules, traits: Trait[] = ['serviceMaster']): number => strokeOf(at(traits, rules).skills, { shot: 'serve', risk: 'normal' }).heavy;
    expect(heavy(Rules.Planted)).toBeGreaterThan(0.3);
    expect(heavy(Rules.Crossed)).toBe(0);
    expect(heavy(Rules.Planted, [])).toBe(0);
  });

  test('can be up to six, and the level stays what it is', () => {
    expect(MOST_TRAITS).toBe(6);
    const many: Trait[] = ['aggressive', 'quick', 'smasher', 'flair', 'poacher', 'iceCold'];
    for (const rating of LEVELS) expect(trueLevel(makePlayer({ id: 'm', rating, traits: many })), `${rating}`).toBeCloseTo(rating, 0);
    expect(many.reduce((list: Trait[], t) => tapped(list, t, MOST_TRAITS), [])).toEqual(many);
  });

  test('can be chosen up to a number, and the opposite makes place', () => {
    expect(tapped(['wall'], 'tame', 3)).toEqual(['wall', 'tame']);
    expect(tapped(['wall', 'tame'], 'wall', 3)).toEqual(['tame']);
    expect(tapped(['wall', 'tame'], 'smasher', 3)).toEqual(['wall', 'smasher']);
    expect(tapped(['wall', 'quick', 'flair'], 'smasher', 3)).toEqual(['quick', 'flair', 'smasher']);
    const [ours, theirs] = friendly(RIVALS[0]!, ['flair'], 'balanced', 1, 2, { 'wim-blom': ['quick'] }).pairs;
    expect([ours, theirs].flatMap((p) => p.players.map((x) => x.traits))).toEqual([['flair'], PARTNER.traits, ['quick'], RIVALS[0]!.players[1].traits]);
  });

  test('say what kind of player somebody is, for whatever still asks for that', () => {
    expect(styleFrom([])).toBe('allRounder');
    expect(styleFrom(['lobber', 'stationary'])).toBe('lobber');
    expect(styleFrom(['smasher'])).toBe('bomber');
    expect(styleFrom(['wall', 'tame'])).toBe('wall');
  });
});

describe('stats', () => {
  test('run from 0 to 100, and all of it is used', () => {
    let [low, high] = [100, 0];
    for (const rating of LEVELS)
      for (let i = 0; i < 100; i++)
        for (const v of Object.values(statsOf(makePlayer({ id: `s${i}`, rating })))) {
          expect(v).toBeGreaterThanOrEqual(0);
          expect(v).toBeLessThanOrEqual(100);
          low = Math.min(low, v);
          high = Math.max(high, v);
        }
    expect(low).toBeLessThan(5);
    expect(high).toBeGreaterThan(95);
  });

  test('rise with the level, on average about 26 for a beginner, 54 for a level 4 and 79 for the best', () => {
    const mean = (rating: number): number => {
      const all = Array.from({ length: 150 }, (_, i) => Object.values(statsOf(makePlayer({ id: `m${i}`, rating })))).flat();
      return all.reduce((s, v) => s + v, 0) / all.length;
    };
    expect(Math.abs(mean(8) - 26)).toBeLessThan(4);
    expect(Math.abs(mean(4) - 54)).toBeLessThan(4);
    expect(Math.abs(mean(0) - 79)).toBeLessThan(4);
  });

  test('show what somebody is known for', () => {
    // Me: nobody rolled the dice for what I am good at.
    const of = (...traits: Trait[]) => statsOf(mySelf(traits, 4));
    const plain = of();
    expect(of('smasher').smash).toBeGreaterThan(plain.smash + 15);
    expect(of('quick').speed).toBeGreaterThan(plain.speed + 15);
    expect(of('serviceMaster').serve).toBeGreaterThan(plain.serve + 15);
    expect(of('dropshotKing').drop).toBeGreaterThan(plain.drop + 15);
    expect(of('hardHitter').power).toBeGreaterThan(plain.power + 15);
    expect(of('iceCold').composure).toBeGreaterThan(of('choker').composure + 40);
    expect(new Set(STAT_GROUPS.flatMap((g) => g.stats.map((s) => s.name))).size).toBe(Object.keys(plain).length);
    expect(shown(57)).toBe(50);
  });
});

/** What somebody with these traits does in a number of points, in a pair with somebody plain, against two others. The same four people without and with them. */
interface Habits {
  shots: Partial<Record<Shot, number>>;
  back: number;
  offGlass: number;
  overheads: number;
  strokes: number;
  hard: number;
  middle: number;
  spun: number;
  atNet: number;
  looks: number;
  run: number;
}
function habitsOf(traits: Trait[], level: number, points = 240, course = { played: 60, lost: [0, 0] as [number, number] }): Habits {
  const h: Habits = { shots: {}, back: 0, offGlass: 0, overheads: 0, strokes: 0, hard: 0, middle: 0, spun: 0, atNet: 0, looks: 0, run: 0 };
  const ch = newChoice();
  for (let n = 0; n < points; n++) {
    const g = Math.floor(n / 40);
    const p = (k: number): SimPlayer => makePlayer({ id: `h${g}-${k}`, rating: level, side: k % 2 ? 'right' : 'left', style: 'allRounder', traits: k ? [] : traits });
    const ctx = contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf);
    ctx.course = course;
    ctx.seats.forEach((s) => refreshSeat(s, 0.1, 0, course));
    const r = new Rally(ctx);
    r.history = [];
    r.start(hash(n, 61), [0, 2, 1, 3][n % 4]!, n % 8 < 4);
    while (r.winner === -1) {
      decide(r, ch);
      r.play(ch);
    }
    h.run += r.run[0]!;
    r.history.forEach((s, i) => {
      if (i > 0 && s.hitter >= 2) {
        const me = r.history![i + 1]?.bodies[0];
        if (me) {
          h.looks++;
          if (Math.abs(me.y) < 4.8) h.atNet++;
        }
      }
      if (s.hitter !== 0 || s.choice.shot === 'serve') return;
      const { shot, power = 0, spin = 0, tx } = s.choice;
      h.strokes++;
      h.shots[shot] = (h.shots[shot] ?? 0) + 1;
      if (power >= 0.5) h.hard++;
      if (Math.abs(tx) < 1.3) h.middle++;
      if (['bandeja', 'vibora', 'rulo', 'smash', 'kick'].includes(shot)) {
        h.overheads++;
        if (spin > 0.05) h.spun++;
      }
      if (Math.abs(s.contact.y) > 5.5) {
        h.back++;
        if (s.contact.kind === Kind.Glass) h.offGlass++;
      }
    });
  }
  return h;
}

describe('on court', () => {
  const LEVEL = 3;
  const plain = habitsOf([], LEVEL);
  const share = (h: Habits, of: 'back' | 'strokes' | 'overheads', ...shots: Shot[]): number => shots.reduce((s, k) => s + (h.shots[k] ?? 0), 0) / h[of];

  test('a lobber lobs, a chiquita artist plays at the feet, a boaster boasts and a dropshot king drops', () => {
    expect(share(habitsOf(['lobber'], LEVEL), 'back', 'lob')).toBeGreaterThan(share(plain, 'back', 'lob') + 0.3);
    expect(share(habitsOf(['chiquitaArtist'], LEVEL), 'back', 'chiquita')).toBeGreaterThan(share(plain, 'back', 'chiquita') + 0.25);
    expect(share(habitsOf(['boaster'], LEVEL), 'back', 'boast', 'sidewall')).toBeGreaterThan(share(plain, 'back', 'boast', 'sidewall') + 0.15);
    expect(share(habitsOf(['dropshotKing'], LEVEL), 'strokes', 'drop')).toBeGreaterThan(share(plain, 'strokes', 'drop') * 2);
  });

  test('a blocker hardly uses the glass, and a glass whisperer wants nothing else', () => {
    const [blocker, whisperer] = [habitsOf(['blocker'], LEVEL), habitsOf(['glassWhisperer'], LEVEL)];
    expect(blocker.offGlass / blocker.back).toBeLessThan(0.65 * (plain.offGlass / plain.back));
    expect(whisperer.offGlass / whisperer.back).toBeGreaterThan(1.15 * (plain.offGlass / plain.back));
  });

  test('a smasher smashes, somebody tame does not, and a flat overhead has no spin', () => {
    const smashes = (h: Habits): number => share(h, 'overheads', 'smash', 'kick');
    // Over 2,400 points it is 0.97, and 0.65 for somebody without it.
    expect(smashes(habitsOf(['smasher'], LEVEL))).toBeGreaterThan(Math.max(0.9, smashes(plain)));
    const tame = habitsOf(['tame'], LEVEL);
    expect(smashes(tame)).toBeLessThan(smashes(plain) / 2);
    expect(tame.hard / tame.strokes).toBeLessThan((plain.hard / plain.strokes) * 0.75);
    const flat = habitsOf(['flatOverhead'], LEVEL);
    expect(flat.spun).toBe(0);
    expect(share(flat, 'overheads', 'vibora', 'rulo', 'kick')).toBeLessThan(0.02);
  });

  test('a net rusher is at the net, a backline player is not, and somebody stationary hardly runs', () => {
    const near = (h: Habits): number => h.atNet / h.looks;
    // Somebody at the back is there 0.19 less: that takes more points than the rest to see.
    const often = near(habitsOf([], LEVEL, 960));
    expect(near(habitsOf(['netRusher'], LEVEL, 960))).toBeGreaterThan(often + 0.08);
    expect(near(habitsOf(['backliner'], LEVEL, 960))).toBeLessThan(often - 0.15);
    expect(habitsOf(['stationary'], LEVEL).run).toBeLessThan(0.7 * plain.run);
  });

  test('a middle man plays between the two of them, and a hothead hits harder after a few lost points', () => {
    const middle = habitsOf(['middleMan'], LEVEL);
    // In 2,000 strokes it is 0.2 more, and here there are 450.
    expect(middle.middle / middle.strokes).toBeGreaterThan(plain.middle / plain.strokes + 0.12);
    const [cool, hot] = [habitsOf(['hothead'], LEVEL), habitsOf(['hothead'], LEVEL, 240, { played: 60, lost: [4, 0] })];
    expect(hot.hard / hot.strokes).toBeGreaterThan(cool.hard / cool.strokes + 0.1);
  });
});

/** What becomes of lobs that come down on the side of the partner of somebody with these traits: how many there were, how many that one smashed, and where the partner was when the others had to play that. */
function lobsOver(traits: Trait[], points: number): { lobs: number; taken: number; played: number; covered: number } {
  const out = { lobs: 0, taken: 0, played: 0, covered: 0 };
  const ch = newChoice();
  for (let n = 0; n < points; n++) {
    const p = (k: number): SimPlayer => makePlayer({ id: `l${n}-${k}`, rating: 3, side: k % 2 ? 'right' : 'left', traits: k ? [] : traits });
    const r = new Rally(contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf));
    r.start(hash(n, 62), [0, 2, 1, 3][n % 4]!, n % 8 < 4);
    let over = 0;
    while (r.winner === -1) {
      decide(r, ch);
      const o = r.contacts[ch.contact]!;
      if (over && r.hitter >= 2) {
        const mate = bodyAt(r.bodyOf(1, o.t), r.ctx.seats[1]!.legs, o.t, { x: 0, y: 0, vx: 0, vy: 0 });
        out.played++;
        if (mate.x * over < 0) out.covered++;
      }
      over = 0;
      if (r.incoming === 'lob' && r.hitter < 2) {
        // When they have just changed sides for this ball, it was on the side of the other one.
        const { crossed, covers } = r.called[0];
        const beyond = -Math.sign(homeOf(r.ctx, 0, covers === r.strokes ? !crossed : crossed)) * o.x;
        if (beyond > 0.3) {
          out.lobs++;
          if (r.hitter === 0 && ch.contact === Kind.Overhead) {
            out.taken++;
            if (beyond > 1.2) over = Math.sign(o.x);
          }
        }
      }
      r.play(ch);
    }
  }
  return out;
}

describe('a lob hunter', () => {
  const seat = (traits: Trait[][]): PointContext => {
    const p = (k: number): SimPlayer => makePlayer({ id: `h${k}`, rating: 3, side: k % 2 ? 'right' : 'left', traits: traits[k] ?? [] });
    return contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf);
  };

  test('runs across to smash lobs that go over the partner, who covers the side that is left open', () => {
    const [hunter, plain] = [lobsOver(['lobHunter'], 900), lobsOver([], 900)];
    expect(hunter.lobs).toBeGreaterThan(60);
    // In 3,000 points it is 50 in 100 of them, and 20 without the trait.
    expect(hunter.taken / hunter.lobs).toBeGreaterThan(1.3 * (plain.taken / plain.lobs));
    expect(hunter.played).toBeGreaterThan(10);
    expect(hunter.covered / hunter.played).toBeGreaterThan(0.7);
  });

  test('only goes when there is time for a real smash', () => {
    const ctx = seat([['lobHunter']]);
    const side = -Math.sign(homeOf(ctx, 0, false));
    const ball = (over: Partial<Contact>): Contact => Object.assign(new Contact(), { ok: true, kind: Kind.Overhead, x: side * 2, y: -5, z: 2.6, t: 1.6, comfort: 0.6, scant: 0, ...over });
    expect(goesFor(ctx, 0, ball({}), false, 0.5)).toBe(true);
    expect(goesFor(ctx, 0, ball({ comfort: 0.3 }), false, 0.5)).toBe(false);
    expect(goesFor(ctx, 0, ball({ scant: 0.4 }), false, 0.5)).toBe(false);
    expect(goesFor(ctx, 0, ball({ y: -8 }), false, 0.5)).toBe(false);
    expect(goesFor(ctx, 0, ball({ ok: false }), false, 0.5)).toBe(false);
    // What comes on their own side is theirs anyway, and once they have changed sides that is the other one.
    expect(goesFor(ctx, 0, ball({ x: -side * 2 }), false, 0.5)).toBe(false);
    expect(goesFor(ctx, 0, ball({ x: -side * 2 }), true, 0.5)).toBe(true);
    expect(goesFor(seat([]), 0, ball({}), false, 0)).toBe(false);
  });

  test('is told about on the screen whenever they come over to my side for a lob', () => {
    /** Lobs that my partner takes on the side where I stand, and how many of those and of all others the screen says something about. */
    const heard = (seed: number, traits: Trait[]): [number, number, number] => {
      const setup = setupFor(seed, 0, true);
      const [me, mate] = setup.pairs[0].players;
      const s = new Session(newSave({ ...setup, pairs: [{ ...setup.pairs[0], players: [me, makePlayer({ id: mate.id, rating: 0, side: 'right', traits })] }, setup.pairs[1]] }, 0));
      const balls = new Set<number>();
      let [over, told, other] = [0, 0, 0];
      for (let point = 0; point < 60 && !s.over; point++) {
        s.begin();
        balls.clear();
        for (let { kind } = s.moment(); kind !== 'done'; { kind } = s.moment()) {
          if (kind === 'shot') s.play({ ...plainChoice(s.rally!), px: NaN, py: NaN });
          else s.tick(s.due);
          if (s.taker !== s.mate || balls.has(s.since) || s.film!.strokes.length < 2) continue;
          balls.add(s.since);
          const [lob, theirs] = s.film!.strokes.slice(-2) as [Stroke, Stroke];
          const [mine, his] = [s.me, s.mate].map((i) => lob.before[i]!.x) as [number, number];
          const { x } = theirs.contact;
          const overMe = ['lob', 'boast', 'tweener'].includes(lob.shot) && Math.abs(x) > 1 && mine * his < 0 && x * mine > 0;
          if (overMe) over++;
          if (s.comesOver) overMe ? told++ : other++;
        }
        s.finish();
      }
      return [over, told, other];
    };
    const sum = (traits: Trait[], seeds: number[]): number[] => seeds.map((seed) => heard(seed, traits)).reduce<number[]>((n, h) => n.map((v, i) => v + h[i]!), [0, 0, 0]);
    const [over, told, other] = sum(['lobHunter'], [1, 2, 3, 4]) as [number, number, number];
    expect(over).toBeGreaterThan(10);
    // It was 3 in 4 of them: the others were for my partner anyway, because I was further away.
    expect(told / over).toBeGreaterThan(0.9);
    // And nothing about all the others, apart from a few that come down close to the middle or that I have just walked away from.
    expect(other).toBeLessThan(over / 2);
    // Without the trait it is about 1 in 100 points.
    const [, once, now] = sum([], [1, 2]) as [number, number, number];
    expect(once + now).toBeLessThan(over / 4);
  });

  test('leaves the lobs of somebody else who does that alone', () => {
    expect(hunterOf(seat([['lobHunter']]), 0)).toBe(0);
    expect(hunterOf(seat([[], ['lobHunter']]), 0)).toBe(1);
    expect(hunterOf(seat([['lobHunter'], ['lobHunter', 'smasher']]), 0)).toBe(-1);
    expect(hunterOf(seat([['lobHunter']]), 1)).toBe(-1);
  });
});

describe('somebody who was running to the net', () => {
  test('goes on without a jump when they walk calmly from there', () => {
    let calm = 0;
    for (let seed = 1; seed <= 500; seed++) {
      const p = (k: number): SimPlayer => makePlayer({ id: `w${seed}-${k}`, rating: 0 });
      const r = new Rally(contextOf([{ players: [p(0), p(1)], chemistry: 0.5, tactic: 'balanced' }, { players: [p(2), p(3)], chemistry: 0.5, tactic: 'balanced' }], mindOf)).start(seed, seed % 4, seed % 2 === 0);
      while (!r.over) {
        r.play(decide(r, newChoice()));
        for (const { seat, b } of r.bodies.map((b, seat) => ({ seat, b }))) {
          if (!b.on || !b.over) continue;
          calm++;
          const at = (t: number): Spot => bodyAt(b, r.ctx.seats[seat]!.legs, b.since + b.delay + t, { x: 0, y: 0, vx: 0, vy: 0 });
          const [before, after] = [at(-1e-5), at(1e-5)];
          // It was up to 0.7 metres.
          expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeLessThan(0.01);
        }
      }
    }
    expect(calm).toBeGreaterThan(20);
  });
});

describe('a career from before there were traits', () => {
  const c = start(3);
  const old = JSON.parse(JSON.stringify({ ...c, version: 1 }), (k, v: unknown) => (k === 'traits' && Array.isArray(v) && v.every((t) => (TRAITS as readonly unknown[]).includes(t)) ? undefined : v)) as Career;

  test('gives everybody theirs, and leaves them as good as they were', () => {
    const now = withTraits(old);
    expect(now.version).toBe(2);
    for (const [id, club] of Object.entries(old.clubs))
      club.squad.members.forEach((m, i) => {
        const p = now.clubs[id]!.squad.members[i]!.player;
        expect(m.player.traits).toBeUndefined();
        expect(p.traits, p.name).toBeDefined();
        expect(trueLevel(p), `${p.traits}`).toBeCloseTo(trueLevel(m.player), 1);
      });
    expect(mySquad(now).members).toHaveLength(mySquad(c).members.length);
  });

  test('does nothing to somebody who has them already', () => {
    expect(withTraits(c)).toEqual(c);
  });
});
