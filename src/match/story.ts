/** Turns what the engine played into a few honest words: the montage, the end of a point, the stakes. */
import { Kind } from '../sim/contact.ts';
import { partnerOf, teamOf, type Team } from '../sim/court.ts';
import type { PointPlan } from '../sim/match.ts';
import { addPoint, cloneScore, gamesTotal, isGoldenPoint, pointsText, setsWon, type Score } from '../sim/score.ts';
import type { Shot } from '../sim/types.ts';
import { SHOT_TEXT } from '../data/shots.ts';
import { finishOf, type Film } from './film.ts';
import { TRICK_TEXT } from './tricks.ts';
import type { QuickPoint } from './session.ts';
import { WATCH, worthOf, type Worth } from './worth.ts';

export interface Names {
  /** Seat of the player with the phone, called "you". */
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
  /** Empty when there is nothing to say. */
  line: string;
  /** Index of the point that is worth seeing, and the stroke from which. -1 when none of them is: then the match goes straight on. */
  show: number;
  from: number;
  /** What the line is about, so the next one can be about something else. */
  about: string;
}

interface Idea {
  about: string;
  line: string;
  weight: number;
  points: number[];
}

const NET_SHOTS: readonly Shot[] = ['volley', 'block', 'drop', 'bandeja', 'vibora', 'rulo', 'smash', 'kick'];

/**
 * What went on between two key points, in one line, and the best point of them if that is good enough to watch. `told`
 * is what the earlier lines of this match were about: something new is worth more than the same again. `tricks`: whether
 * a trick is going to be seen.
 */
export function montageOf(points: readonly QuickPoint[], n: Names, told: readonly string[] = [], tricks = false): Montage {
  if (!points.length) return { line: '', show: -1, from: 0, about: '' };
  const us = teamOf(n.me);
  const ideas: Idea[] = [];
  const add = (about: string, line: string, weight: number, list: number[]): void => {
    const again = told.slice(-5).filter((t) => t === about).length;
    ideas.push({ about, line, weight: weight * 0.45 ** again, points: list });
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
        if (list === made) add(`${s} wins`, `${whose(n, p)} ${plural(s)} are finding the floor`, at.length * 1.25, at);
        else if (s === 'serve') add('serve', `${who(n, p)} ${p === n.me ? 'are' : 'is'} giving points away on serve`, at.length * 1.2 * blame, at);
        else add(`${s} fails`, `${who(n, p)} missed ${count(at.length)} ${plural(s)}`, at.length * 1.1 * blame, at);
      }
    }
    if (made.length >= 3) add('finisher', `${who(n, p)} finished ${count(made.length)} of these`, made.length, made);
    if (gave.length >= 3) {
      const line = p === n.me ? 'They keep the ball coming until it goes wrong'
        : teamOf(p) === us ? `${n.names[p]} is having a hard time`
          : `${n.names[p]} is handing you points`;
      add('mistakes', line, gave.length * 0.8 * blame, gave);
    }
  }

  // Games tell the story best: a break, a love game, a serve that holds.
  for (const g of gamesIn(points)) {
    const mine = g.winner === us;
    const held = teamOf(g.server) === g.winner;
    if (!held) add('break', mine ? `You break ${n.names[g.server]}` : g.server === n.me ? 'They break your serve' : `They break ${n.names[g.server]}`, 3.1, g.points);
    else if (g.love) add('love game', mine ? `A love game on ${g.server === n.me ? 'your' : whose(n, g.server)} serve` : `${n.names[g.server]} serves a love game`, 2.7, g.points);
    else add('hold', mine ? `${who(n, g.server)} ${g.server === n.me ? 'hold' : 'holds'} serve` : `${n.names[g.server]} holds serve`, 1.4, g.points);
  }

  // Who owns the net.
  for (const t of [us, (1 - us) as Team]) {
    const net = all.filter((i) => points[i]!.winner === t && teamOf(points[i]!.last.hitter) === t && NET_SHOTS.includes(points[i]!.last.shot));
    if (net.length >= 3 && net.length > all.length * 0.35) add('net', t === us ? 'You own the net' : 'They own the net', net.length * 0.95, net);
  }

  // Who has to run back for the lobs, and what comes of it.
  for (let p = 0; p < 4; p++) {
    const chased = all.filter((i) => {
      const s = points[i]!.film.strokes;
      return s.some((x, k) => k > 0 && x.hitter === p && s[k - 1]!.shot === 'lob' && teamOf(s[k - 1]!.hitter) !== teamOf(p) && Math.abs(x.contact.y) > 6.5);
    });
    const hurt = chased.filter((i) => points[i]!.winner !== teamOf(p));
    if (hurt.length >= 2 && hurt.length > chased.length / 2) {
      add('lobs', teamOf(p) === us ? `They keep lobbing over ${whom(n, p)}` : `Lobbing over ${n.names[p]} works`, hurt.length * 1.3, hurt);
    }
  }

  const doubt = all.filter((i) => points[i]!.reason === 'confusion' && points[i]!.winner !== us);
  if (doubt.length) add('doubt', doubt.length > 1 ? 'Yours, mine, nobody\'s. Again' : 'Yours? Mine? Nobody took it', 1.6 + doubt.length, doubt);

  const mean = points.reduce((sum, p) => sum + p.shots, 0) / points.length;
  if (points.length >= 5 && mean < 4.2) add('short', 'Short points, nobody finds a rhythm', 2.2, all.filter((i) => points[i]!.shots < 6));
  if (points.length >= 5 && mean > 9.5) add('long', 'Long rallies, heavy legs on both sides', 2.2, all.filter((i) => points[i]!.shots > 8));

  let run = 1;
  for (let i = points.length - 1; i > 0 && points[i]!.winner === points[i - 1]!.winner; i--) run++;
  if (run >= 4) add('run', `${cap(count(run))} in a row for ${points.at(-1)!.winner === us ? 'you' : 'them'}`, run * 0.8, all.slice(-run));

  if (won.length >= lost.length * 2 && won.length > 2) add('on top', 'You are on top of them', 1.5, won);
  if (lost.length >= won.length * 2 && lost.length > 2) add('on top', 'They have the upper hand', 1.5, lost);

  const worth = points.map((p) => worthOf(p.film, tricks));
  const top = all.reduce((a, b) => (worth[b]!.value > worth[a]!.value ? b : a), 0);
  const shown = worth[top]!.value >= WATCH;
  if (shown) {
    const about = `see ${worth[top]!.about}`;
    add(about, watchLine(worth[top]!, points[top]!, n, told.filter((t) => t === about).length), 1 + worth[top]!.value / 3, [top]);
  }
  // With a film the line is about what is on screen.
  const best = ideas.filter((x) => !shown || x.points.includes(top)).sort((a, b) => b.weight - a.weight)[0];
  return { line: best?.line ?? '', show: shown ? top : -1, from: shown ? worth[top]!.from : 0, about: best?.about ?? '' };
}

/** What to look for in a point, without telling how it ends. `again`: how often there was such a line before. */
function watchLine({ about, seat, saves }: Worth, p: QuickPoint, n: Names, again: number): string {
  const me = seat === n.me;
  const [name, whom] = [who(n, seat), me ? 'yourself' : n.names[seat]!];
  const lines = {
    rally: [`${cap(count(p.shots))} shots in one rally`, 'A rally that will not end', `The end of a rally of ${p.shots} shots`],
    save: saves > 1 ? ['Nobody gives up on a ball here', 'Everything comes back in this one', 'This ball refuses to die', 'Look at the ground they cover']
      : [`${name} just ${me ? 'get' : 'gets'} to this one`, `Watch ${whom} run for this one`],
    trick: [`${name} ${me ? 'show' : 'shows'} off`],
    finish: [`Keep an eye on ${whom}`, `Watch how ${me ? 'you end' : `${name} ends`} this`, ...(p.shots > 7 ? [`${name} ${me ? 'have' : 'has'} seen enough of this rally`] : [])],
  }[about];
  return lines[again % lines.length]!;
}

interface GameWon {
  winner: Team;
  server: number;
  /** The other side did not get a point. */
  love: boolean;
  points: number[];
}

/** The games that were won within these points. */
function gamesIn(points: readonly QuickPoint[]): GameWon[] {
  const out: GameWon[] = [];
  let from = 0;
  points.forEach((p, i) => {
    if (p.score.mode !== 'game') return;
    const next = addPoint(cloneScore(p.score), p.winner);
    const same = next.mode === 'game' && next.points[0] + next.points[1] > 0;
    if (same) return;
    const against = p.score.points[(1 - p.winner) as Team];
    out.push({ winner: p.winner, server: p.server, love: against === 0, points: points.slice(from, i + 1).map((_, k) => from + k) });
    from = i + 1;
  });
  return out;
}

const cap = (s: string): string => s[0]!.toUpperCase() + s.slice(1);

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
  const { trick } = s;
  const shot = SHOT_TEXT[s.shot].name.toLowerCase() + (trick ? ` ${TRICK_TEXT[trick].how}` : '');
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
    case 'dropped':
      return { shout: 'Down the fence!', line: `${whose(n, p)} ${shot} drops straight down the wire` };
    case 'confusion':
      return { shout: 'Nobody\'s ball', line: teamOf(p) === teamOf(n.me) ? 'They both left it' : `You and ${n.names[partnerOf(n.me)]} both left it` };
    case 'winner': {
      const c = s.contact;
      const over = c.kind === Kind.Overhead || c.kind === Kind.High;
      return { shout: teamOf(p) === teamOf(n.me) ? (trick ? 'Magic!' : 'Winner') : 'Too good', line: `${whose(n, p)} ${shot} ${over ? 'does not come back' : 'finds the gap'}` };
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
