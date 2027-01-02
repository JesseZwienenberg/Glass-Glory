/** Turns what the engine played into a few honest words: the montage, the end of a point, the stakes. */
import { Kind } from '../sim/contact.ts';
import { partnerOf, teamOf, type Team } from '../sim/court.ts';
import type { PointPlan } from '../sim/match.ts';
import { intoNet } from '../sim/shots.ts';
import { addPoint, cloneScore, deciderOf, deuceOf, gamesTotal, pointsText, type Score } from '../sim/score.ts';
import type { Shot } from '../sim/types.ts';
import { SHOT_TEXT, shotNoun } from '../data/shots.ts';
import { clipOf, finishOf, offFence, type Film } from './film.ts';
import { FROM_THE_FLOOR } from './options.ts';
import { momentsOf, type Moment } from './replay.ts';
import { TRICK_TEXT } from './tricks.ts';
import type { QuickPoint } from './session.ts';
import { WATCH, worthOf, type Worth } from './worth.ts';

export interface Names {
  /** Seat of the player with the phone, called "you", or -1 when I watch four others: then nobody is, and the words take no side. */
  me: number;
  names: readonly string[];
}

const who = (n: Names, i: number): string => (i === n.me ? 'You' : n.names[i]!);
const whom = (n: Names, i: number): string => (i === n.me ? 'you' : n.names[i]!);
const whose = (n: Names, i: number): string => (i === n.me ? 'Your' : `${n.names[i]}'s`);

const PLURAL: Partial<Record<string, string>> = { smash: 'smashes', kick: 'kick smashes', vibora: 'víboras', rulo: 'rulos', chiquita: 'chiquitas', serve: 'serves', return: 'returns', ground: 'drives' };
const plural = (shot: keyof typeof SHOT_TEXT): string => PLURAL[shot] ?? `${SHOT_TEXT[shot].name.toLowerCase()}s`;
const NUMBER = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const count = (n: number): string => NUMBER[n] ?? String(n);

/** How many points went by without me choosing anything. */
export const playedFor = (n: number): string => `${n === 1 ? 'One point' : `${n} points`} played for you`;

export interface Montage {
  /** What went on in all of these points together. Only for when they are over, because it gives away who won them. Empty when there is nothing to say. */
  line: string;
  /** What to look for in the point that is shown. It never says how that ends, or for whom. */
  look: string;
  /** Index of the point that is worth seeing, and the stroke from which. -1 when none of them is: then the match goes straight on. */
  show: number;
  from: number;
  /** What these lines are about, so the next ones can be about something else. */
  about: string[];
}

interface Idea {
  about: string;
  line: string;
  weight: number;
}

/** How far back in the lines of this match something counts as told. */
const RECENT = 8;

const NET_SHOTS: readonly Shot[] = ['volley', 'block', 'drop', 'bandeja', 'vibora', 'rulo', 'smash', 'kick', 'tapout', 'hook'];

/**
 * What went on between two key points, in one line, and the best point of them if that is good enough to watch. One with something in it that gets a replay always is. `told`
 * is what the earlier lines of this match were about: something new is worth more than the same again. `tricks`: whether
 * a trick is going to be seen.
 */
export function montageOf(points: readonly QuickPoint[], n: Names, told: readonly string[] = [], tricks = false): Montage {
  if (!points.length) return { line: '', look: '', show: -1, from: 0, about: [] };
  const us = teamOf(n.me);
  const ideas: Idea[] = [];
  const add = (about: string, line: string, weight: number): void => {
    const again = told.slice(-RECENT).filter((t) => t === about).length;
    ideas.push({ about, line, weight: weight * 0.45 ** again });
  };
  const all = points.map((_, i) => i);
  const won = all.filter((i) => points[i]!.winner === us);
  const lost = all.filter((i) => points[i]!.winner !== us);

  for (let p = 0; p < 4; p++) {
    const team = teamOf(p);
    // Points this player finished, and points this player gave away.
    const made = all.filter((i) => points[i]!.last.hitter === p && points[i]!.winner === team);
    const gave = all.filter((i) => points[i]!.last.hitter === p && points[i]!.winner !== team);
    // The game played these for me: it is not up to me to be blamed for them.
    const blame = p === n.me ? 0.45 : 1;
    for (const list of [made, gave]) {
      const by = new Map<string, number[]>();
      for (const i of list) by.set(points[i]!.last.shot, [...(by.get(points[i]!.last.shot) ?? []), i]);
      for (const [shot, at] of by) {
        if (at.length < 2) continue;
        const s = shot as Shot;
        if (list === made) add(`${s} wins`, `${whose(n, p)} ${plural(s)} are finding the floor`, at.length * 1.25);
        else if (s === 'serve') add('serve', `${who(n, p)} ${p === n.me ? 'are' : 'is'} giving points away on serve`, at.length * 1.2 * blame);
        else add(`${s} fails`, `${who(n, p)} missed ${count(at.length)} ${plural(s)}`, at.length * 1.1 * blame);
      }
    }
    if (made.length >= 3) add('finisher', `${who(n, p)} finished ${count(made.length)} of these`, made.length);
    if (gave.length >= 3) {
      const line = p === n.me ? 'They keep the ball coming until it goes wrong'
        : teamOf(p) === us ? `${n.names[p]} is having a hard time`
          : `${n.names[p]} is handing you points`;
      add('mistakes', line, gave.length * 0.8 * blame);
    }
  }

  // Games tell the story best: a break, a love game, a serve that holds.
  for (const g of gamesIn(points)) {
    const mine = g.winner === us;
    const held = teamOf(g.server) === g.winner;
    if (!held) add('break', mine ? `You break ${n.names[g.server]}` : g.server === n.me ? 'They break your serve' : `They break ${n.names[g.server]}`, 3.1);
    else if (g.love) add('love game', mine ? `A love game on ${g.server === n.me ? 'your' : whose(n, g.server)} serve` : `${n.names[g.server]} serves a love game`, 2.7);
    else add('hold', mine ? `${who(n, g.server)} ${g.server === n.me ? 'hold' : 'holds'} serve` : `${n.names[g.server]} holds serve`, 1.4);
  }

  // Who owns the net.
  for (const t of [us, (1 - us) as Team]) {
    const net = all.filter((i) => points[i]!.winner === t && teamOf(points[i]!.last.hitter) === t && NET_SHOTS.includes(points[i]!.last.shot));
    if (net.length >= 3 && net.length > all.length * 0.35) add('net', t === us ? 'You own the net' : 'They own the net', net.length * 0.95);
  }

  // Who has to run back for the lobs, and what comes of it.
  for (let p = 0; p < 4; p++) {
    const chased = all.filter((i) => {
      const s = points[i]!.film.strokes;
      return s.some((x, k) => k > 0 && x.hitter === p && s[k - 1]!.shot === 'lob' && teamOf(s[k - 1]!.hitter) !== teamOf(p) && Math.abs(x.contact.y) > 6.5);
    });
    const hurt = chased.filter((i) => points[i]!.winner !== teamOf(p));
    if (hurt.length >= 2 && hurt.length > chased.length / 2) {
      add('lobs', teamOf(p) === us ? `They keep lobbing over ${whom(n, p)}` : `Lobbing over ${n.names[p]} works`, hurt.length * 1.3);
    }
  }

  const doubt = all.filter((i) => points[i]!.reason === 'confusion' && points[i]!.winner !== us);
  if (doubt.length) add('doubt', doubt.length > 1 ? 'Yours, mine, nobody\'s. Again' : 'Yours? Mine? Nobody took it', 1.6 + doubt.length);

  const mean = points.reduce((sum, p) => sum + p.shots, 0) / points.length;
  if (points.length >= 5 && mean < 4.2) add('short', 'Short points, nobody finds a rhythm', 2.2);
  if (points.length >= 5 && mean > 9.5) add('long', 'Long rallies, heavy legs on both sides', 2.2);

  let run = 1;
  for (let i = points.length - 1; i > 0 && points[i]!.winner === points[i - 1]!.winner; i--) run++;
  if (run >= 4) add('run', `${cap(count(run))} in a row for ${points.at(-1)!.winner === us ? 'you' : 'them'}`, run * 0.8);

  if (won.length >= lost.length * 2 && won.length > 2) add('on top', 'You are on top of them', 1.5);
  if (lost.length >= won.length * 2 && lost.length > 2) add('on top', 'They have the upper hand', 1.5);

  const worth = points.map((p) => worthOf(p.film, tricks));
  // Something that gets a replay is what everybody would talk about, so that one is always shown.
  const special = points.map((p) => momentsOf(p.film, tricks));
  const value = all.map((i) => worth[i]!.value + (special[i]!.length ? SPECIAL : 0));
  const top = all.reduce((a, b) => (value[b]! > value[a]! ? b : a), 0);
  const best = ideas.sort((a, b) => b.weight - a.weight)[0];
  const { line = '', about = '' } = best ?? {};
  if (value[top]! < WATCH) return { line, look: '', show: -1, from: 0, about: [about] };
  const see = `see ${worth[top]!.about}`;
  return { line, look: watchLine(worth[top]!, told.filter((t) => t === see).length), show: top, from: fromWhere(worth[top]!.from, points[top]!.film, special[top]!), about: [about, see] };
}

/** More than any point is worth without it. */
const SPECIAL = 20;
/** Strokes before the end of a point from which something special is still seen on the way. What was longer ago only comes in the replay. */
const AGO = 11;

/** Where to come in: whatever is special about this point is part of it. */
const fromWhere = (from: number, { strokes }: Film, special: readonly Moment[]): number => {
  const first = special.find((m) => m.stroke > strokes.length - AGO);
  return first ? Math.max(0, Math.min(from, first.stroke - 1)) : from;
};

/** What to look for in a point. Who wins it is for the last ball to tell, so there is never a name in it: too often that is the one of the winner. `again`: how often there was such a line before. */
function watchLine({ about, saves }: Worth, again: number): string {
  const lines = {
    rally: ['A rally that will not end', 'Nobody lets go in this one', 'Both pairs hang on here', 'This one has been going on for a while'],
    save: saves > 1 ? ['Nobody gives up on a ball here', 'Everything comes back in this one', 'This ball refuses to die', 'Look at the ground they cover', 'One save after the other', 'It is not over until it bounces twice', 'Count the balls that looked like winners', 'They run for everything here']
      : ['Somebody only just gets to this one', 'Watch the legs in this one', 'This ball looks gone, but it is not'],
    trick: ['Somebody shows off here', 'Somebody feels like a trick'],
    finish: ['Watch how this one ends', 'Keep an eye on the ball', 'Stay for the last ball', 'The end is the best part of this one'],
  }[about];
  return lines[again % lines.length]!;
}

interface GameWon {
  winner: Team;
  server: number;
  /** The other side did not get a point. */
  love: boolean;
}

/** The games that were won within these points. */
function gamesIn(points: readonly QuickPoint[]): GameWon[] {
  const out: GameWon[] = [];
  for (const p of points) {
    if (p.score.mode !== 'game') continue;
    const next = addPoint(cloneScore(p.score), p.winner);
    const same = next.mode === 'game' && next.points[0] + next.points[1] > 0;
    if (same) continue;
    const against = p.score.points[(1 - p.winner) as Team];
    out.push({ winner: p.winner, server: p.server, love: against === 0 });
  }
  return out;
}

const cap = (s: string): string => s[0]!.toUpperCase() + s.slice(1);

export interface Ending {
  /** Two or three words, shown big. */
  shout: string;
  /** Who did what. */
  line: string;
}

/** A ball off the tape that bounces within this many metres of the net just dropped over it. */
const SHORT = 2;
/** How a point ended. */
export function endingOf(film: Film, n: Names): Ending {
  const s = film.strokes.at(-1)!;
  const p = s.hitter;
  const finish = finishOf(film);
  const { trick, contact: c } = s;
  const shot = shotNoun(s.shot, s.contact.kind, s.contact.slam) + (trick && trick !== s.shot ? ` ${TRICK_TEXT[trick].how}` : '');
  const you = p === n.me;
  const ours = n.me < 0 || teamOf(p) === teamOf(n.me);
  const clipped = clipOf(s.path) !== undefined;
  switch (finish) {
    case 'theirNet':
      if (s.contact.kind === Kind.Over) return { shout: ours ? 'Into their net!' : 'Into your net!', line: you ? 'You reach over the net and put it in there' : `${who(n, p)} reaches over the net and puts it in there` };
      return ours ? { shout: 'Into their net!', line: `${whose(n, p)} ball hits ${n.me < 0 ? 'the other' : 'their'} side of the net and drops dead` }
        : { shout: 'Into your net!', line: `${whose(n, p)} ball hits your side of the net and drops dead` };
    case 'net':
      if (s.contact.kind === Kind.Over) return { shout: 'Over the net', line: you ? 'You reach over it, but the ball comes back with you' : `${who(n, p)} reaches over it, but the ball comes back` };
      if (intoNet(s.contact, s.shot)) return { shout: 'Over the net', line: `${whose(n, p)} ball flies over it, back to where it came from` };
      if (clipped) return { shout: 'Off the tape', line: `${whose(n, p)} ${shot} clips the tape and drops back` };
      return { shout: 'Into the net', line: `${whose(n, p)} ${shot} stays on this side` };
    case 'long':
      return { shout: 'Long', line: `${whose(n, p)} ${shot} ${clipped ? 'clips the tape and flies out' : 'hits the glass first'}` };
    case 'wide':
      return { shout: 'Wide', line: `${whose(n, p)} ${shot} ${clipped ? 'clips the tape and flies out' : 'hits the side first'}` };
    case 'cage':
      return s.contact.kind === Kind.Outside ? { shout: 'Into the fence', line: `${whose(n, p)} ${shot} does not make it back in` }
        : { shout: 'Off the fence', line: `${whose(n, p)} ${shot} never crosses the net` };
    case 'doubleFault':
      return { shout: 'Double fault', line: you ? 'Two serves, no point' : `${who(n, p)} gives it away` };
    case 'porTres':
      return { shout: 'Por tres!', line: `${whose(n, p)} ${shot} leaves over the side` };
    case 'overSide':
    case 'byGate': {
      const way = finish === 'byGate' ? 'through the gate' : 'over the side';
      if (s.shot === 'tapout') return { shout: 'Tapped out!', line: s.contact.kind === Kind.Tap ? (you ? `You step in and tap it out ${way}` : `${who(n, p)} steps in and taps it out ${way}`) : s.contact.z > FROM_THE_FLOOR ? (you ? `You jump and tap it out ${way}` : `${who(n, p)} jumps and taps it out ${way}`) : you ? `You reach up and tap it out ${way}` : `${who(n, p)} reaches up and taps it out ${way}` };
      // That one is called a ball through the gate already.
      if (finish === 'byGate' && c.kind === Kind.Outside && s.shot === 'ground') return { shout: 'In and out!', line: `${whose(n, p)} ball goes in through one gate and out through the other` };
      return { shout: finish === 'byGate' ? 'Out the gate!' : 'Over the side!', line: `${whose(n, p)} ${shot} bounces and leaves ${way}` };
    }
    case 'porCuatro':
      return { shout: 'Por cuatro!', line: `${whose(n, p)} ${shot} leaves over the back` };
    case 'cameBack':
      return { shout: 'Back over the net!', line: `${whose(n, p)} ${shot} comes home by itself` };
    case 'dropped':
      return { shout: 'Down the fence!', line: `${whose(n, p)} ${shot} drops straight down the wire` };
    case 'confusion':
      return { shout: 'Nobody\'s ball', line: ours ? 'They both left it' : `You and ${n.names[partnerOf(n.me)]} both left it` };
    case 'winner': {
      const over = c.kind === Kind.Overhead || (c.kind === Kind.High && !c.walls);
      if (c.slam && s.shot === 'ground') return { shout: 'From outside!', line: `${whose(n, p)} smash comes down through the gate` };
      if (c.kind === Kind.Outside) return { shout: 'From outside!', line: `${whose(n, p)} ${shot} does not come back` };
      if (!trick && clipped) return { shout: ours ? 'Off the tape!' : 'Unlucky', line: `${whose(n, p)} ${shot} clips the tape and ${s.path.marks.some((m) => m.on === 'turf' && Math.abs(m.y) < SHORT) ? 'drops over' : 'hops away'}` };
      if (!trick && offFence(s)) return { shout: ours ? 'Off the fence!' : 'Too good', line: `${whose(n, p)} ${shot} jumps off the fence, out of reach` };
      return { shout: ours ? (trick ? 'Magic!' : 'Winner') : 'Too good', line: `${whose(n, p)} ${shot} ${over ? 'does not come back' : 'finds the gap'}` };
    }
  }
}

/** Why I get to play this point, and what it is worth. */
export function stakesOf(plan: PointPlan, score: Score, server: number, me: number): { title: string; swing: string } {
  const us = teamOf(me);
  const mine = (t: Team): boolean => me < 0 || t === us;
  const receiver = (1 - teamOf(server)) as Team;
  const ahead = leaderIn(plan.why, score, receiver);
  const title =
    plan.why === 'matchPoint' ? (ahead === null ? 'Match point, both ways' : mine(ahead) ? 'Match point' : 'Match point against you')
    : plan.why === 'setPoint' ? (ahead === null ? 'Set point, both ways' : mine(ahead) ? 'Set point' : 'Set point against you')
    : plan.why === 'breakPoint' ? (mine(receiver) ? 'Break point' : 'Break point against you')
    : plan.why === 'goldenPoint' ? 'Golden point'
    : plan.why === 'starPoint' ? 'Star point'
    : plan.why === 'superTiebreak' ? 'Super tiebreak'
    : plan.why === 'tiebreak' ? 'Tiebreak'
    : me < 0 ? '' : standing(score, us, mine(teamOf(server) as Team));
  // What else it is, when the title only tells half of it.
  const decider = deciderOf(score);
  const also = !decider ? '' : plan.why === 'goldenPoint' || plan.why === 'starPoint' ? (mine(receiver) ? 'Break point' : 'Break point against you') : DECIDER_NAMES[decider];
  return { title, swing: `${also ? `${also}, s` : 'S'}wings the match by ${Math.max(1, Math.round(plan.leverage * 100))}%` };
}
const DECIDER_NAMES = { golden: 'Golden point', star: 'Star point' } as const;

/** A point without a name of its own: the score says why it matters. */
function standing(s: Score, us: Team, serving: boolean): string {
  const own = s.points[us];
  const opp = s.points[(1 - us) as Team];
  const deuce = deuceOf(s);
  if (deuce) return `${deuce === 1 ? 'Deuce' : deuce === 2 ? 'Second deuce' : 'Deuce again'} on ${serving ? 'your' : 'their'} serve`;
  const wins = (t: Team): boolean => addPoint(cloneScore(s), t).gameIndex > s.gameIndex;
  if (wins(us)) return 'Game point';
  if (wins((1 - us) as Team)) return 'Game point against you';
  const text = pointsText(s);
  if (own + opp === 0) return serving ? 'Your service game' : 'Their service game';
  return `${own === opp ? `${text[us]} all` : `${text[us]}-${text[1 - us]}`} on ${serving ? 'your' : 'their'} serve`;
}

const NTH = ['first', 'second', 'third'] as const;

/** When it happened, for looking back: "Break point, 3-4 in the first set". */
export function whenOf(plan: PointPlan, s: Score, server: number, me: number): string {
  const us = teamOf(me);
  const them = (1 - us) as Team;
  const { title } = stakesOf(plan, s, server, me);
  if (s.mode === 'super') return `${title}, ${s.points[us]}-${s.points[them]}`;
  return `${title}, ${s.games[us]}-${s.games[them]} in the ${NTH[s.sets.length]} set`;
}

/** Which team can close out the set or match with this point; null when both can. */
function leaderIn(why: PointPlan['why'], s: Score, receiver: Team): Team | null {
  if (why !== 'matchPoint' && why !== 'setPoint') return receiver;
  const near = (t: Team): boolean => {
    const next = addPoint(cloneScore(s), t);
    return why === 'matchPoint' ? next.winner === t : next.sets.length > s.sets.length;
  };
  const a = near(0);
  const b = near(1);
  return a && b ? null : a ? 0 : 1;
}

export const gamesLine = (s: Score, us: Team): [number, number] => {
  const g = gamesTotal(s);
  return us === 0 ? g : [g[1], g[0]];
};
