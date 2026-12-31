import { describe, expect, test } from 'vitest';
import { makePlayer } from '../../src/sim/players.ts';
import { coverageOf } from '../../src/team/coverage.ts';
import { DEALS } from '../../src/team/content/candidates.ts';
import { LINES, speak, say, type Topic } from '../../src/team/content/lines.ts';
import { prepareMatch, settleDay } from '../../src/team/day.ts';
import { Estimator, firstIdea, rangeFor } from '../../src/team/estimate.ts';
import { matchOf, naiveLineUp } from '../../src/team/lineup.ts';
import { opinionsOn } from '../../src/team/opinions.ts';
import { answerOffer, betweenCompetitions, candidatesFor, picksFor, welcome } from '../../src/team/recruit.ts';
import { AT_HOME, learned, notesOn, pictured } from '../../src/team/scouting.ts';
import { POINTS_PER_LEVEL, SQUAD_MAX, SQUAD_MIN, chemistryOf, shifted, trueLevel } from '../../src/team/squad.ts';
import { PERSONALITIES, type Squad } from '../../src/team/types.ts';
import { dayOf, squad } from './helpers.ts';

describe('estimates', () => {
  const day = dayOf(4);
  const lineUp = naiveLineUp(day.us, day.me, day.absent);
  const all = Object.fromEntries(day.them.members.map((m) => [m.player.id, 1]));

  test('narrow with scouting and never look like an exact answer', () => {
    const blind = new Estimator(day, lineUp, 1).step(8);
    const sure = new Estimator({ ...day, knowledge: all }, lineUp, 1).step(8);
    expect(sure.doubt).toBeLessThan(blind.doubt);
    for (const e of [blind.estimate, sure.estimate]) {
      expect(e.high - e.low).toBeGreaterThanOrEqual(10);
      expect(e.low).toBeGreaterThanOrEqual(0);
      expect(e.high).toBeLessThanOrEqual(100);
      expect(e.label).not.toBe('');
    }
  });

  test('narrow with more simulations', () => {
    const e = new Estimator({ ...day, knowledge: all }, lineUp, 1).step(2);
    const early = e.doubt;
    expect(e.step(10).doubt).toBeLessThan(early);
    expect(e.matches).toBe(12);
  });

  test('do not depend on what we could not know', () => {
    const secret = structuredClone(day);
    for (const m of secret.them.members) m.player.attributes.smash = 99;
    expect(new Estimator(secret, lineUp, 0).step(2).chance).toBe(new Estimator(day, lineUp, 0).step(2).chance);
  });

  test('ranges are at least ten wide and stay between 0 and 100', () => {
    expect(rangeFor(0.6, 0.02)).toEqual({ low: 55, high: 65, label: 'Slight favourites' });
    expect(rangeFor(0.999, 0)).toMatchObject({ low: 90, high: 100 });
    expect(rangeFor(0.001, 0)).toMatchObject({ low: 0, high: 10 });
    for (let c = 0; c <= 1; c += 0.01) {
      const { low, high } = rangeFor(c, 0.08);
      expect(high - low).toBe(20);
      expect(low <= 100 * c + 1e-6 && 100 * c <= high + 1e-6).toBe(true);
    }
  });

  test('another racket moves the estimate by what it is worth, not by luck', () => {
    const e = new Estimator(day, naiveLineUp(day.us, day.me, day.absent), Math.max(0, lineUp.findIndex((p) => [p.left, p.right].includes(day.me)))).step(4);
    const without = e.chance;
    const good = e.bring({ racket: { id: 'print', power: 0, control: 0.09, sweet: 0.06 } }).chance;
    expect(good).toBeGreaterThan(without);
    expect(good - without).toBeLessThan(0.25);
    expect(e.bring({ racket: { id: 'bad', power: 0, control: -0.05, sweet: 0 } }).chance).toBeLessThan(without);
    expect(e.bring(undefined).chance).toBe(without);
    expect(e.matches).toBe(4);
  });

  test('the first idea follows strength, not the rating', () => {
    const [a, b] = prepareMatch(day, lineUp, 1).setup.pairs;
    const underrated = { ...a, players: a.players.map((p) => ({ ...p, rating: p.rating + 1 })) as typeof a.players };
    expect(firstIdea([underrated, b])).toBe(firstIdea([a, b]));
    const better = { ...a, players: a.players.map((p) => shifted(p, 6)) as typeof a.players };
    expect(firstIdea([better, b])).toBeGreaterThan(firstIdea([a, b]) + 0.02);
  });
});

describe('scouting', () => {
  const p = makePlayer({ id: 'somebody', rating: 5, style: 'exTennis', traits: ['tennisPlayer', 'glassShy'] });

  test('fills in the picture step by step', () => {
    expect(notesOn(p, 0)).toEqual([]);
    expect(notesOn(p, 1).length).toBe(4);
    expect(notesOn(p, 1)[0]).toEqual({ attribute: 'glass', strong: false });
    expect(pictured(p, 0)).toMatchObject({ style: 'allRounder', leftHanded: false });
    // As strong as the rating says, without a hint that somebody is better than that.
    const secret = { ...shifted(p, 6), level: 4 };
    expect(trueLevel(pictured(secret, 0))).toBeCloseTo(5 - AT_HOME / POINTS_PER_LEVEL, 1);
    expect(pictured(secret, 0).level).toBe(5);
    expect(pictured(secret, 0).attributes).toEqual(pictured(p, 0).attributes);
    const full = pictured(p, 1);
    expect(full.style).toBe('exTennis');
    expect(full.attributes.glass).toBeCloseTo(p.attributes.glass, 6);
  });

  test('knowledge grows towards 1', () => {
    let k = learned({}, 'x', 0.5);
    expect(k.x).toBe(0.5);
    k = learned(k, 'x', 0.5);
    expect(k.x).toBe(0.75);
  });
});

describe('court coverage', () => {
  const pair = (left: number, right: number) => {
    const p = { ...makePlayer({ id: 'p', rating: 5, style: 'allRounder' }), leftHanded: false };
    const at = (speed: number): typeof p => ({ ...p, attributes: { ...p.attributes, speed } });
    return { players: [at(left), at(right)] as [typeof p, typeof p], chemistry: 0.5, tactic: 'balanced' as const };
  };

  test('a quick player covers what a slow one leaves', () => {
    const even = coverageOf(pair(50, 50), 'back');
    expect(even.leftShare).toBeCloseTo(0.5, 1);
    expect(coverageOf(pair(90, 20), 'back').leftShare).toBeGreaterThan(even.leftShare);
    expect(coverageOf(pair(90, 90), 'back').open).toBeLessThan(coverageOf(pair(20, 20), 'back').open);
    expect(even.cells.length).toBe(even.columns * even.rows);
  });
});

describe('opinions', () => {
  test('come from people with a reason, never from me', () => {
    for (let seed = 0; seed < 25; seed++) {
      const day = dayOf(seed, 8);
      const l = naiveLineUp(day.us, day.me, day.absent);
      const list = opinionsOn(day, l);
      expect(list.length).toBeLessThanOrEqual(4);
      expect(new Set(list.map((o) => o.from)).size).toBe(list.length);
      for (const o of list) {
        expect(o.from).not.toBe(day.me);
        expect(o.line).not.toMatch(/[{}]|undefined/);
        if (o.topic === 'benched' || o.topic === 'benchedAgain') expect(matchOf(l, o.from)).toBe(-1);
        if (o.topic === 'cannonFodder' || o.topic === 'matchOne') expect(matchOf(l, o.from)).toBe(0);
      }
    }
  });

  test('every topic has a clean line for every character', () => {
    const words = { side: 'left', partner: 'you', match: '1', tactic: 'Lob first', opponent: 'X', weak: 'the lob' };
    for (const topic of Object.keys(LINES) as Topic[])
      for (const who of PERSONALITIES)
        for (let seed = 0; seed < 10; seed++) {
          const line = say(topic, who, seed, words);
          expect(line).not.toMatch(/[{}]|\s{2}/);
          expect(line).toMatch(/^[A-Z"]/);
        }
  });
});

describe('what people said', () => {
  test('nobody repeats a line while there is another one', () => {
    for (const topic of Object.keys(LINES) as Topic[])
      for (const who of PERSONALITIES) {
        const said: string[] = [];
        const own = (LINES[topic] as Record<string, readonly string[]>)[who]?.length ?? 0;
        for (let seed = 0; seed < own + LINES[topic].any.length; seed++) said.push(speak(topic, who, seed, {}, said).key);
        expect(new Set(said).size).toBe(said.length);
        // Everything has been said: the oldest line comes back first.
        expect(speak(topic, who, 99, {}, said).key).toBe(said[0]);
      }
  });

  test('is remembered when the day is settled', () => {
    const day = dayOf(3);
    const l = naiveLineUp(day.us, day.me, day.absent);
    const results = [0, 1, 2].map((match) => ({
      match, won: true, sets: [[6, 3], [6, 3]] as [number, number][],
      ours: [l[match]!.left, l[match]!.right] as [string, string],
      theirs: [day.theirLineUp[match]!.left, day.theirLineUp[match]!.right] as [string, string],
    }));
    const { us } = settleDay(day, l, results);
    for (const o of opinionsOn(day, l)) expect(us.members.find((m) => m.player.id === o.from)!.said).toContain(o.key);
  });
});

describe('changes between competitions', () => {
  test('there are always enough people for the next one', () => {
    for (let seed = 0; seed < 60; seed++) {
      let s: Squad = squad('a', 6 + (seed % 4));
      for (const m of s.members) Object.assign(m, { mood: -1, satOut: 5 });
      const { squad: after, news } = betweenCompetitions(s, 'a2', seed);
      s = after;
      const offer = news.find((n) => n.kind === 'offer');
      if (offer) s = answerOffer(s, offer.id, false, seed).squad;
      expect(s.members.some((m) => m.player.id === 'a2')).toBe(true);
      expect(news.some((n) => n.id === 'a2')).toBe(false);
      const candidates = candidatesFor(s, 'a2', seed);
      const { min, max } = picksFor(s);
      expect(min).toBeLessThanOrEqual(candidates.length);
      s = welcome(s, candidates.slice(0, Math.max(min, Math.min(1, max))));
      expect(s.members.length).toBeGreaterThanOrEqual(SQUAD_MIN);
      expect(s.members.length).toBeLessThanOrEqual(SQUAD_MAX);
      const ids = s.members.map((m) => m.player.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const m of s.members) if (m.favourite) expect(ids).toContain(m.favourite);
    }
  });

  test('happy people stay and unhappy people sometimes leave', () => {
    const leavers = (mood: number): number => {
      let n = 0;
      for (let seed = 0; seed < 40; seed++) {
        const s = squad('a', 9);
        for (const m of s.members) Object.assign(m, { mood, played: 5 });
        n += betweenCompetitions(s, 'a2', seed).news.filter((x) => x.kind === 'leaves').length;
      }
      return n;
    };
    expect(leavers(0.3)).toBe(0);
    expect(leavers(-0.8)).toBeGreaterThan(20);
  });

  test('leaving has nothing to do with the place in the squad', () => {
    const n = [0, 0];
    for (let seed = 0; seed < 400; seed++) {
      const s = squad('a', 7);
      for (const m of s.members) Object.assign(m, { mood: -0.9, personality: 'calm', favourite: null });
      const gone = betweenCompetitions(s, 'a2', seed).news.filter((x) => x.kind === 'leaves').map((x) => x.id);
      if (gone.includes('a0')) n[0]!++;
      if (gone.includes('a6')) n[1]!++;
    }
    expect(Math.abs(n[0]! - n[1]!)).toBeLessThan(60);
  });

  test('somebody in demand gets calls and rarely listens', () => {
    const count = (traits: ('courted')[]): { calls: number; stays: number } => {
      const out = { calls: 0, stays: 0 };
      for (let seed = 0; seed < 300; seed++) {
        const s = squad('a', 8);
        Object.assign(s.members[3]!, { traits, personality: 'ambitious', mood: 0.1 });
        const { squad: after, news } = betweenCompetitions(s, 'a2', seed);
        if (!news.some((x) => x.kind === 'offer' && x.id === 'a3')) continue;
        out.calls++;
        if (answerOffer(after, 'a3', true, seed).stayed) out.stays++;
      }
      return out;
    };
    const courted = count(['courted']);
    const quiet = count([]);
    expect(courted.calls).toBeGreaterThan(90);
    expect(courted.calls).toBeGreaterThan(2.5 * quiet.calls);
    expect(courted.stays / courted.calls).toBeLessThan(0.5);
  });

  test('growth changes true strength and leaves the rating alone', () => {
    const s = squad('a');
    const before = s.members[0]!.player;
    s.members[0]!.growth = 1;
    s.members[0]!.mood = 0.5;
    const after = betweenCompetitions(s, 'a2', 1).squad.members[0]!.player;
    expect(after.rating).toBe(before.rating);
    expect(trueLevel(before) - trueLevel(after)).toBeGreaterThan(0.1);
  });

  test('candidates have two sides, and a friend brings chemistry', () => {
    const seen = new Set<string>();
    for (let seed = 0; seed < 80; seed++) {
      const s = squad('a', 7);
      const list = candidatesFor(s, 'a2', seed);
      expect([2, 3]).toContain(list.length);
      expect(new Set(list.map((c) => c.deal)).size).toBe(list.length);
      for (const c of list) {
        seen.add(c.deal);
        // Whoever is clearly better than the team comes with something that costs you.
        const { traits, availability, growth, oneSided } = c.member;
        if (['star', 'mercenary', 'hidden', 'shift', 'veteran', 'oneSide'].includes(c.deal))
          expect((traits?.length ?? 0) > 0 || availability < 0.7 || growth < -0.3 || oneSided === 1).toBe(true);
        expect(`${c.pitch}${c.catch}`).not.toMatch(/[{}]/);
        if (c.deal !== 'friend') continue;
        const joined = welcome(s, [c]);
        expect(chemistryOf(joined, c.member.player.id, c.member.favourite!)).toBeGreaterThan(0.5);
      }
    }
    expect(seen.size).toBe(DEALS.length);
  });
});
