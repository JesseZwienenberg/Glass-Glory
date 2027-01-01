/**
 * Clips for the front page (`src/match/reel.ts`). First this looks for moments, and then somebody looks at them (`docs/ARCHITECTURE.md`, "The front page") and keeps the good ones:
 *
 *   npm run clips -- find found.json [seconds] [seed]
 *   npm run clips -- keep found.json 3 17 21 ...    adds these, by their place in that file
 *   npm run clips -- swap found.json 28:3 34:17 ... puts the one at place 3 of that file where number 28 of the front page was, so that the others keep their number
 *   npm run clips -- drop 4 9 ...                   takes these out, by the number that they have on the front page
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { COURTS } from '../src/data/courts.ts';
import { PROFESSIONALS } from '../src/data/professionals.ts';
import { comingUp, newFilm, shoot } from '../src/match/film.ts';
import { simOf } from '../src/match/friendly.ts';
import { featsOf, type Clip, type Feat } from '../src/match/reel.ts';
import { packChoice, type Step } from '../src/match/session.ts';
import { Roster, pairOf, playerOf, seated } from '../src/players/roster.ts';
import { Match, type MatchSetup } from '../src/sim/match.ts';
import { decide } from '../src/sim/policy.ts';
import { newChoice } from '../src/sim/rally.ts';
import { Rng } from '../src/sim/rng.ts';
import type { SimPair } from '../src/sim/types.ts';

const LIST = new URL('../src/data/clips.json', import.meta.url);
/** A point with more strokes than this takes a lot of room for one moment. */
const LONGEST = 16;
/** So many of one kind, and so many of those by the same player. */
const MOST = 14;
const SAME = 2;

const read = (file: string | URL): Clip[] => JSON.parse(readFileSync(file, 'utf8')) as Clip[];
const write = (file: string | URL, clips: readonly Clip[]): void => writeFileSync(file, `[\n${clips.map((c) => JSON.stringify(c)).join(',\n')}\n]\n`);

function find(seconds: number, seed: number): Clip[] {
  const rng = new Rng(seed);
  const all = new Roster(PROFESSIONALS);
  const pairs = PROFESSIONALS.flatMap((k) => {
    const mate = k.partner ? all.get(k.partner) : undefined;
    return mate?.partner === k.id ? [{ id: seated(playerOf(k), playerOf(mate)), woman: k.woman === true }] : [];
  }).filter((p, i, list) => list.findIndex((q) => q.id === p.id) === i);
  const arenas = COURTS.filter((c) => c.tour).map((c) => c.id);
  const found: Clip[] = [];
  const had = new Map<string, number>();
  const end = Date.now() + seconds * 1000;
  while (Date.now() < end) {
    const first = rng.pick(pairs);
    const second = rng.pick(pairs.filter((p) => p.woman === first.woman && p.id !== first.id));
    const [a, b] = [first, second].map(({ id }): SimPair => {
      const { players, chemistry } = pairOf(id, all)!;
      return { players: [simOf(players[0], 0), simOf(players[1], 0)], chemistry, tactic: 'balanced' };
    });
    const setup: MatchSetup = { seed: rng.int(2 ** 31), pairs: [a!, b!], serveOrder: [0, 2, 1, 3] };
    const m = new Match(setup);
    while (m.score.winner === null && Date.now() < end) {
      const before = m.save();
      const plan = m.plan();
      plan.key = false;
      const { rally } = m;
      rally.history = [];
      m.startPoint(plan);
      const film = newFilm(rally, m.turned);
      const steps: Step[] = [];
      while (!rally.over) {
        const choice = { ...decide(rally, newChoice()) };
        steps.push({ hitter: rally.hitter, choice: packChoice(choice) });
        shoot(film, rally, choice);
      }
      m.finishPoint();
      film.next = comingUp(m, film, m.score);
      if (steps.length > LONGEST) continue;
      for (const { stroke, feat } of featsOf(film)) {
        const who = setup.pairs.flatMap((p) => p.players)[film.strokes[stroke]!.hitter]!.id;
        const kind = `${feat} ${first.woman ? 'women' : 'men'}`;
        if ((had.get(kind) ?? 0) >= MOST || (had.get(`${feat} ${who}`) ?? 0) >= SAME) continue;
        for (const k of [kind, `${feat} ${who}`]) had.set(k, (had.get(k) ?? 0) + 1);
        found.push({ setup, log: { before, plan, steps }, stroke, feat, court: rng.pick(arenas) });
      }
    }
  }
  const order: Feat[] = ['smash', 'tap', 'drop', 'outside', 'dive', 'tweener', 'front', 'under', 'back'];
  return found.sort((x, y) => order.indexOf(x.feat) - order.indexOf(y.feat));
}

const [what, ...rest] = process.argv.slice(2);
if (what === 'find') {
  const clips = find(Number(rest[1] ?? 50), Number(rest[2] ?? 1));
  write(rest[0]!, clips);
  const count = new Map<Feat, number>();
  for (const c of clips) count.set(c.feat, (count.get(c.feat) ?? 0) + 1);
  console.log(Object.fromEntries(count));
} else if (what === 'keep') {
  const from = read(rest[0]!);
  write(LIST, [...read(LIST), ...rest.slice(1).map((i) => from[Number(i)]!)]);
} else if (what === 'swap') {
  const from = read(rest[0]!);
  const list = read(LIST);
  for (const [number, place] of rest.slice(1).map((s) => s.split(':').map(Number) as [number, number])) list[number - 1] = from[place]!;
  write(LIST, list);
} else if (what === 'drop') {
  const out = new Set(rest.map(Number));
  write(LIST, read(LIST).filter((_, i) => !out.has(i + 1)));
} else console.log('find, keep, swap or drop: see the top of tools/clips.ts');
