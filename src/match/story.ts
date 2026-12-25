/** Turns what the engine played into a few honest words: the montage, the end of a point, the stakes. */
import { Kind } from '../sim/contact.ts';
import { partnerOf, teamOf, type Team } from '../sim/court.ts';
import type { PointPlan } from '../sim/match.ts';
import { gamesTotal, isGoldenPoint, pointsText, setsWon, type Score } from '../sim/score.ts';
import { SHOT_TEXT } from '../data/shots.ts';
import { finishOf, type Film, type Finish } from './film.ts';
import type { QuickPoint } from './session.ts';

export interface Names {
  /** Seat of the player with the phone, called "you". */
  me: number;
  names: readonly string[];
}

const who = (n: Names, i: number): string => (i === n.me ? 'You' : n.names[i]!);
const whom = (n: Names, i: number): string => (i === n.me ? 'you' : n.names[i]!);
const whose = (n: Names, i: number): string => (i === n.me ? 'Your' : `${n.names[i]}'s`);

const PLURAL: Partial<Record<string, string>> = { smash: 'smashes', kick: 'kick smashes', vibora: 'víboras', chiquita: 'chiquitas', serve: 'serves', return: 'returns', ground: 'drives' };
const plural = (shot: keyof typeof SHOT_TEXT): string => PLURAL[shot] ?? `${SHOT_TEXT[shot].name.toLowerCase()}s`;
const NUMBER = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const count = (n: number): string => NUMBER[n] ?? String(n);

export interface Montage {
  line: string;
  /** Index of the point worth seeing, or -1. */
  show: number;
}

interface Idea {
  line: string;
  weight: number;
  points: number[];
}

/** What went on between two key points, in one line, and the point that shows it. */
export function montageOf(points: readonly QuickPoint[], n: Names): Montage {
  if (!points.length) return { line: '', show: -1 };
  const us = teamOf(n.me);
  const ideas: Idea[] = [];
  const add = (line: string, weight: number, list: number[]): void => {
    ideas.push({ line, weight, points: list });
  };
  const all = points.map((_, i) => i);
  const won = all.filter((i) => points[i]!.winner === us);
  const lost = all.filter((i) => points[i]!.winner !== us);

  for (let p = 0; p < 4; p++) {
    const team = teamOf(p);
    // Points this player finished, and points this player gave away.
    const made = all.filter((i) => points[i]!.last.hitter === p && points[i]!.winner === team);
    const gave = all.filter((i) => points[i]!.last.hitter === p && points[i]!.winner !== team);
    for (const list of [made, gave]) {
      const by = new Map<string, number[]>();
      for (const i of list) by.set(points[i]!.last.shot, [...(by.get(points[i]!.last.shot) ?? []), i]);
      for (const [shot, at] of by) {
        if (at.length < 2) continue;
        const s = shot as keyof typeof SHOT_TEXT;
        if (list === made) add(`${whose(n, p)} ${plural(s)} are finding the floor`, at.length * 1.25, at);
        else if (s === 'serve') add(`${who(n, p)} ${p === n.me ? 'are' : 'is'} giving points away on serve`, at.length * 1.2, at);
        else add(`${who(n, p)} missed ${count(at.length)} ${plural(s)}`, at.length * 1.1, at);
      }
    }
    if (made.length >= 3) add(`${who(n, p)} finished ${count(made.length)} of these`, made.length, made);
    if (gave.length >= 3) add(`Too many mistakes from ${whom(n, p)}`, gave.length, gave);
  }

  // Who has to run back for the lobs, and what comes of it.
  for (let p = 0; p < 4; p++) {
    const chased = all.filter((i) => {
      const s = points[i]!.film.strokes;
      return s.some((x, k) => k > 0 && x.hitter === p && s[k - 1]!.shot === 'lob' && teamOf(s[k - 1]!.hitter) !== teamOf(p) && Math.abs(x.contact.y) > 6.5);
    });
    const hurt = chased.filter((i) => points[i]!.winner !== teamOf(p));
    if (hurt.length >= 2 && hurt.length > chased.length / 2) {
      add(teamOf(p) === us ? `They keep lobbing over ${whom(n, p)}` : `Lobbing over ${n.names[p]} works`, hurt.length * 1.3, hurt);
    }
  }

  const doubt = all.filter((i) => points[i]!.reason === 'confusion' && points[i]!.winner !== us);
  if (doubt.length) add(doubt.length > 1 ? 'Yours, mine, nobody\'s. Again' : 'Yours? Mine? Nobody took it', 1.6 + doubt.length, doubt);

  const long = all.reduce((a, b) => (points[b]!.shots > points[a]!.shots ? b : a), 0);
  if (points[long]!.shots >= 14) add(`A rally of ${points[long]!.shots} shots, and ${points[long]!.winner === us ? 'you' : 'they'} won it`, 1.2 + points[long]!.shots / 14, [long]);

  let run = 1;
  for (let i = points.length - 1; i > 0 && points[i]!.winner === points[i - 1]!.winner; i--) run++;
  if (run >= 4) add(`${cap(count(run))} in a row for ${points.at(-1)!.winner === us ? 'you' : 'them'}`, run * 0.8, all.slice(-run));

  if (won.length >= lost.length * 2 && won.length > 2) add('You are on top of them', 1.5, won);
  if (lost.length >= won.length * 2 && lost.length > 2) add('They have the upper hand', 1.5, lost);

  const best = ideas.sort((a, b) => b.weight - a.weight)[0];
  const pool = best?.points ?? all;
  const show = [...pool].sort((a, b) => appeal(points[b]!) - appeal(points[a]!))[0]!;
  return { line: best?.line ?? plainLine(points[show]!, n), show };
}

const cap = (s: string): string => s[0]!.toUpperCase() + s.slice(1);

/** How much a point is worth watching. */
export function appeal(p: QuickPoint): number {
  const finish = finishOf(p.film);
  const bonus: Partial<Record<Finish, number>> = { porTres: 6, porCuatro: 7, cameBack: 7, winner: 3, confusion: 3 };
  return Math.min(12, p.shots) * 0.4 + (bonus[finish] ?? 0) + (p.last.shot === 'smash' || p.last.shot === 'kick' ? 1 : 0);
}

/** The end of one point as a sentence. */
function plainLine(p: QuickPoint, n: Names): string {
  return endingOf(p.film, n).line;
}

export interface Ending {
  /** Two or three words, shown big. */
  shout: string;
  /** Who did what. */
  line: string;
}

/** How a point ended. */
export function endingOf(film: Film, n: Names): Ending {
  const s = film.strokes.at(-1)!;
  const p = s.hitter;
  const finish = finishOf(film);
  const shot = SHOT_TEXT[s.shot].name.toLowerCase();
  const you = p === n.me;
  switch (finish) {
    case 'net':
      return { shout: 'Into the net', line: `${whose(n, p)} ${shot} stays on this side` };
    case 'long':
      return { shout: 'Long', line: `${whose(n, p)} ${shot} hits the glass first` };
    case 'wide':
      return { shout: 'Wide', line: `${whose(n, p)} ${shot} hits the side first` };
    case 'cage':
      return { shout: 'Off the fence', line: `${whose(n, p)} ${shot} never crosses the net` };
    case 'doubleFault':
      return { shout: 'Double fault', line: you ? 'Two serves, no point' : `${who(n, p)} gives it away` };
    case 'porTres':
      return { shout: 'Por tres!', line: `${whose(n, p)} ${shot} leaves over the side` };
    case 'porCuatro':
      return { shout: 'Por cuatro!', line: `${whose(n, p)} ${shot} leaves over the back` };
    case 'cameBack':
      return { shout: 'Back over the net!', line: `${whose(n, p)} ${shot} comes home by itself` };
    case 'confusion':
      return { shout: 'Nobody\'s ball', line: teamOf(p) === teamOf(n.me) ? 'They both left it' : `You and ${n.names[partnerOf(n.me)]} both left it` };
    case 'winner': {
      const c = s.contact;
      const over = c.kind === Kind.Overhead || c.kind === Kind.High;
      return { shout: teamOf(p) === teamOf(n.me) ? 'Winner' : 'Too good', line: `${whose(n, p)} ${shot} ${over ? 'does not come back' : 'finds the gap'}` };
    }
  }
}

/** Why I get to play this point, and what it is worth. */
export function stakesOf(plan: PointPlan, score: Score, server: number, me: number): { title: string; swing: string } {
  const us = teamOf(me);
  const mine = (t: Team): boolean => t === us;
  const receiver = (1 - teamOf(server)) as Team;
  const ahead = leaderIn(plan.why, score, receiver);
  const title =
    plan.why === 'matchPoint' ? (ahead === null ? 'Match point, both ways' : mine(ahead) ? 'Match point' : 'Match point against you')
    : plan.why === 'setPoint' ? (ahead === null ? 'Set point, both ways' : mine(ahead) ? 'Set point' : 'Set point against you')
    : plan.why === 'breakPoint' ? (mine(receiver) ? 'Break point' : 'Break point against you')
    : plan.why === 'goldenPoint' ? 'Golden point'
    : plan.why === 'superTiebreak' ? 'Super tiebreak'
    : plan.why === 'tiebreak' ? 'Tiebreak'
    : standing(score, us, mine(teamOf(server) as Team));
  const golden = isGoldenPoint(score) && score.mode === 'game' ? 'Golden point, s' : 'S';
  return { title, swing: `${golden}wings the match by ${Math.max(1, Math.round(plan.leverage * 100))}%` };
}

/** A point without a name of its own: the score says why it matters. */
function standing(s: Score, us: Team, serving: boolean): string {
  const own = s.points[us];
  const opp = s.points[(1 - us) as Team];
  if (own === 3) return 'Game point';
  if (opp === 3) return 'Game point against you';
  const text = pointsText(s);
  if (own + opp === 0) return serving ? 'Your service game' : 'Their service game';
  return `${own === opp ? `${text[us]} all` : `${text[us]}-${text[1 - us]}`} on ${serving ? 'your' : 'their'} serve`;
}

/** When it happened, for looking back: "Break point, 3-4 in the first set". */
export function whenOf(plan: PointPlan, s: Score, server: number, me: number): string {
  const us = teamOf(me);
  const them = (1 - us) as Team;
  const { title } = stakesOf(plan, s, server, me);
  if (s.mode === 'super') return `${title}, ${s.points[us]}-${s.points[them]}`;
  return `${title}, ${s.games[us]}-${s.games[them]} in the ${s.sets.length ? 'second' : 'first'} set`;
}

/** Which team can close out the set or match with this point; null when both can. */
function leaderIn(why: PointPlan['why'], s: Score, receiver: Team): Team | null {
  if (why !== 'matchPoint' && why !== 'setPoint') return receiver;
  const near = (t: Team): boolean => {
    const own = s.points[t];
    const opp = s.points[(1 - t) as Team];
    if (s.mode === 'super') return own >= 9 && own > opp;
    if (s.mode === 'tiebreak') return own >= 6 && own > opp;
    const g = s.games[t];
    const h = s.games[(1 - t) as Team];
    const set = own === 3 && ((g >= 5 && g - h >= 1) || (g === 6 && h === 5));
    return set && (why === 'setPoint' || setsWon(s, t) === 1);
  };
  const a = near(0);
  const b = near(1);
  return a && b ? null : a ? 0 : 1;
}

export const gamesLine = (s: Score, us: Team): [number, number] => {
  const g = gamesTotal(s);
  return us === 0 ? g : [g[1], g[0]];
};
