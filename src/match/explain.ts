/** Says in one or two sentences why a choice was good or what it gave away. */
import { Kind, type Contact } from '../sim/contact.ts';
import { SHOT_SPECS, SPINS, lacking, legalShots, straightBack, turnOf } from '../sim/shots.ts';
import { facing, partnerOf, teamOf } from '../sim/court.ts';
import type { ShotPreview } from '../sim/preview.ts';
import type { Choice, Rally } from '../sim/rally.ts';
import type { Shot } from '../sim/types.ts';
import type { PointContext } from '../sim/context.ts';
import { SOFT_TEXT, SPIN_CUT, SPIN_FAST, SPIN_FLAT, SPIN_TEXT, SPIN_UP, shotNoun } from '../data/shots.ts';
import type { Judgement, Weighed } from './review.ts';
import type { Names } from './story.ts';
import { PRESSED, RAN } from './height.ts';
import { ANOTHER_WAY, FIRM, noTime, powerOf, spinOf, wantsEasier } from './options.ts';
import { foresee, traitsOf } from './read.ts';

const pct = (v: number): string => `${Math.round(v * 100)}%`;
const lower = (c: Choice): string => (isDrop(c) ? (c.shot === 'volley' ? 'drop volley' : 'drop shot') : shotNoun(c.shot, c.contact));
/** A volley or a drive with hardly any power, just over the net. Through the gate it is something else. */
const isDrop = (c: Choice): boolean => (c.shot === 'volley' || (c.shot === 'ground' && c.contact !== Kind.Outside && spinOf(c) <= 0.1)) && powerOf(c) <= -0.75 && Math.abs(c.ty) < 3.8;

/** Which opponent a target belongs to, or the middle between them. */
export function sideOf(c: Choice, team: number, n: Names): string {
  const first = team === 0 ? 2 : 0;
  // The opponents' left player stands on my right.
  const across = c.tx * facing(team);
  if (Math.abs(c.tx) < 1.2) return 'through the middle';
  return `${Math.abs(c.tx) > 3.2 ? 'wide ' : ''}on ${n.names[across > 0 ? first : first + 1]}'s side`;
}

const depthOf = (c: Choice): string => (Math.abs(c.ty) > 6.6 ? 'deep' : Math.abs(c.ty) < 3.8 ? 'short' : '');

/** Why a hard swing does not give a hard ball, or nothing. */
export const slowSays = (r: Rally, ch: Choice, { slowed }: ShotPreview): string =>
  r.contacts[ch.contact]!.lunge === 0 && powerOf(ch) >= 0.4 && slowed > 0.3 && r.contacts[ch.contact]!.z < 1 ? 'Too low to hit it hard: it has to get up over the net first.' : '';

/** From how often a ball only just comes back that is worth saying, and from how much power on it is the swing that leaves no way back. */
const WEAKLY = { often: 0.12, hard: 0.25 };
/** What becomes of this ball when it goes wrong (`Rules.Kept`), as it really is: it comes back more often than not, or it doesn't. */
export function weakSays(ch: Choice, { chanceIn, weak }: Pick<ShotPreview, 'chanceIn' | 'weak'>): string {
  if (weak < WEAKLY.often) return '';
  // A volley stays a volley: it never becomes a short lob.
  const how = ch.shot === 'volley' ? 'high' : 'high or short';
  if (weak > 1 - chanceIn) return `Difficult ball: when it goes wrong it mostly still comes back, but ${how}.`;
  return powerOf(ch) >= WEAKLY.hard ? 'With this much power a ball that goes wrong is mostly a miss. A softer swing saves more.' : `Difficult ball: when it goes wrong it is a miss, or it comes back ${how}.`;
}

/** From how hard a ball it is worth a word that it goes another way. */
const HARD = 0.5;
/** From how much wider a volley goes for its slice that is worth one. */
const SLICES = 0.25;
/** From how much of a volley from halfway up the court is worth one. */
const HALFWAY_UP = 0.5;
/** Why this much power gives no more speed than this (in m/s), or nothing. */
export function softSays(ch: Choice, c: Contact, speed: number): string {
  if (powerOf(ch) < 0.4 || SHOT_SPECS[ch.shot].apex > 0) return '';
  if (c.dive > 0) return SOFT_TEXT.dive;
  if (c.lunge > 0) return SOFT_TEXT.reach;
  if (noTime(c)) return SOFT_TEXT.hurry;
  if (!c.forehand && lacking(c, ch.shot, 1) >= FEEBLE) return SOFT_TEXT.weak;
  if (ch.shot !== 'volley' || c.z >= 0.95 || speed >= SOFT) return '';
  return Math.abs(ch.ty) < DEEP ? SOFT_TEXT.short : SOFT_TEXT.low;
}
/** A volley below this speed is no hard one, and a target closer to the net than this takes speed off a low ball. */
const SOFT = 19.5;
/** And from here on nearly all that a harder swing has more than the usual one is gone. */
const FEEBLE = 0.6;
const DEEP = 6.5;
/** A ball that I only get to with a dive. */
const diveSays = (ch: Choice): string =>
  SHOT_SPECS[ch.shot].apex > 0 ? 'Only with a dive: a lob gives you time to get up again, but it can land anywhere.'
    : 'Only with a dive: it comes back soft and high, and you lie on the floor for a moment.';
/** A ball that I only get to with a last long step. */
const stretchSays = (ch: Choice): string =>
  ch.shot === 'boast' ? 'At full stretch: you can only flick it into the glass, and hope that it comes over.'
    : SHOT_SPECS[ch.shot].apex > 0 ? 'At full stretch: a lob gives you time to get back, but it can land anywhere.'
      : powerOf(ch) >= 0.4 ? 'At full stretch there is no swing in it, so more power hardly makes it faster.'
        : 'At full stretch: you only just get under it, so it goes loose and high over the net.';
/** From how little time to set myself on, see `Contact.shaken`, it is worth a word. */
const UNSET = 0.35;
/** What a ball that comes hard, or too soon, does to this choice, or nothing. */
export function hurrySays(r: Rally, ch: Choice): string {
  const c = r.contacts[ch.contact]!;
  if (c.dive > 0) return diveSays(ch);
  if (c.lunge > 0) return stretchSays(ch);
  if (c.fooled > 0) return 'It clipped the tape: you only just get your racket on it.';
  if (c.shaken > UNSET) return 'It clipped the tape and went another way: you are not set for it.';
  if (c.kind === Kind.Overhead && c.time < Infinity && legalShots(c, r.isReturn).length === 1) return 'You are not ready for a bandeja or a víbora yet: only a quick smash.';
  if (c.kind === Kind.Overhead && c.brisk) return 'Too fast for a bandeja or a víbora: those are for a ball that drops from high up.';
  if (ch.shot === 'boast' || ch.shot === 'sidewall') return '';
  const low = c.midway >= HALFWAY_UP && ch.shot !== 'lob' ? 'From this far back a low ball is hard to keep down: it may come up for them.' : '';
  if (c.kind === Kind.Outside && ch.shot === 'lob' && c.pressed > PRESSED) return 'The lob is the safest way back in, but on the run it easily falls short.';
  // Not in the words of the button that waits for the glass: off the glass it is hardly ever an easier one. And no word that sounds like more power: that loses points here.
  if (wantsEasier(c, ch) && c.moved > RAN) return ch.shot === 'lob' ? 'On the run a lob easily falls short. Keep it low now, and lob an easier one.' : 'On the run a chiquita easily comes up. Your usual drive is better off this one.';
  if (wantsEasier(c, ch)) return ch.shot === 'lob' ? 'It comes low and fast: a lob easily falls short. Keep it low now, and lob an easier one.' : 'It comes low and fast: a chiquita easily comes up. Your usual drive is better off this one.';
  if (c.stiff === 0) return low;
  // A ball from far aside can't go back quite the way it came: that would be into the side fence.
  const away = turnOf(c, ch.tx, ch.ty) > Math.max(ANOTHER_WAY, 0.05 + turnOf(c, straightBack(c, Math.abs(ch.ty)), ch.ty));
  if (!noTime(c) && ch.shot === 'volley' && c.hasty * (Math.abs(ch.spin ?? 0) - SPINS.volley.usual) > SLICES) return 'A ball this hard is past before the racket comes down behind it: this much slice costs accuracy.';
  if (!noTime(c)) return c.stiff >= HARD && away ? 'A hard ball is difficult to send another way. Straight back costs the least accuracy.' : low;
  if (powerOf(ch) >= 0.4) return 'No time to swing, so more power hardly makes it faster.';
  return away ? 'No time to swing. Straight back where it came from is the safest.' : 'No time to swing: you can only block it.';
}

/** When a ball is taken, in the order of `Kind`. */
export const WAYS = ['overhead', 'out of the air', 'after the bounce', 'off the glass', 'high after the bounce', '', 'once it is out of the court', 'off your own back glass', 'between the legs', 'out of a jump', 'once it is past the net', 'right behind the net', 'between the legs'];

/** "Low lob, deep on Ruben's side" */
export function describe(c: Choice, team: number, n: Names): string {
  if (c.shot === 'serve') {
    const x = Math.abs(c.tx);
    return cap(`${force(c)}serve ${x < 1.4 ? 'down the middle' : x > 3.2 ? 'to the glass' : 'at the body'}`);
  }
  const d = depthOf(c);
  const spot = `${d ? `${d} ` : ''}${sideOf(c, team, n)}`;
  return cap(`${force(c)}${lower(c)}, ${spot}`);
}

const TOUCH: readonly Shot[] = ['drop', 'chiquita', 'block'];
/** The power in a word, for whatever is not my usual swing. */
function force(c: Choice): string {
  if (isDrop(c)) return '';
  const p = powerOf(c) - (c.shot === 'chiquita' ? FIRM.power / 2 : 0);
  if (Math.abs(p) < 0.25) return cut(c);
  const [less, more] = SHOT_SPECS[c.shot].apex > 0 ? ['high', 'low'] : TOUCH.includes(c.shot) ? ['soft', 'quick'] : ['soft', 'hard'];
  return `${Math.abs(p) > 0.75 ? 'very ' : ''}${p < 0 ? less : more} ${cut(c)}`;
}
/** The spin in a word, when it is clearly more or less than usual. */
function cut(c: Choice): string {
  if (c.spin === undefined) return '';
  const { kind, usual } = SPINS[c.shot];
  const { spin } = c;
  const more = Math.abs(spin) - usual;
  if (kind === 'both' && spin <= -0.2) return spin < -0.8 ? 'heavily sliced ' : 'sliced ';
  if (Math.abs(spin) < 0.1 && usual >= 0.2 && !SPINS[c.shot].least) return 'flat ';
  if (Math.abs(more) < 0.2) return '';
  if (kind === 'slice') return more < 0 ? 'light ' : spin > 0.8 ? 'heavily sliced ' : 'sliced ';
  if (kind === 'side') return more < 0 ? 'light ' : 'heavy ';
  return more < 0 ? 'flatter ' : c.shot === 'kick' || c.shot === 'rulo' ? 'heavy ' : 'topspin ';
}
/** What the dial of spin is called for this choice. */
export function spinName(c: Choice): 'Slice' | 'Side spin' | 'Topspin' | 'Flat' {
  const { kind } = SPINS[c.shot];
  if (kind === 'side') return 'Side spin';
  if (kind !== 'both') return kind === 'slice' ? 'Slice' : 'Topspin';
  const spin = spinOf(c);
  return spin < -0.04 ? 'Slice' : spin > 0.04 ? 'Topspin' : 'Flat';
}
/** What this much spin does, in one line. `usual` is what goes with this ball, `speed` that of the incoming ball. */
export function spinSays(c: Choice, usual: number, speed: number): string {
  const { kind } = SPINS[c.shot];
  const spin = spinOf(c);
  const text = SPIN_TEXT[kind];
  if (Math.abs(spin - usual) < 0.12) return Math.abs(spin) < 0.05 ? SPIN_FLAT : usual < 0 ? SPIN_TEXT.slice.usual : text.usual;
  if (Math.abs(spin) > Math.abs(usual) + 0.1 && speed > FAST) return SPIN_FAST;
  if (kind === 'both') {
    if (spin <= -0.85) return SPIN_CUT;
    if (Math.abs(spin) < 0.1) return SPIN_FLAT;
  }
  if (kind === 'both' && spin > 0 && spin <= SPINS[c.shot].usual) return SPIN_UP;
  return spin < usual ? text.less : spin >= 0.9 ? text.all : text.more;
}
/** The same in the middle of a sentence: "a low lob, deep on Ruben's side". */
const inline = (c: Choice, team: number, n: Names): string => {
  const s = describe(c, team, n);
  return `a ${s[0]!.toLowerCase()}${s.slice(1)}`;
};

/** Speed of an incoming ball in m/s from which spin costs a lot. */
const FAST = 15;

/** Where I went to stand, as a line on the court. */
const lineOf = (c: Choice): 'net' | 'middle' | 'back' => (Math.abs(c.py) < 4.6 ? 'net' : Math.abs(c.py) < 6.8 ? 'middle' : 'back');

/** The reason behind a judgement. `r` is the moment as my team knew it. */
export function explain(j: Judgement, n: Names, r: Rally): string {
  const { ctx } = r;
  const team = teamOf(n.me);
  const a = j.mine;
  const b = j.best;
  if (j.label === 'Brilliant') return `Not the obvious ball, and the right one. The plain shot wins this point far less often.`;
  if (j.label === 'Best') return praise(a, n);
  if (j.label === 'Good') return `Fine. ${cap(inline(b.choice, team, n))}, is about as good.`;

  const sameShot = a.choice.shot === b.choice.shot && a.choice.contact === b.choice.contact;
  const apart = Math.hypot(a.choice.tx - b.choice.tx, a.choice.ty - b.choice.ty);
  const near = apart < 1.3;
  const flaw = flawOf(a, b, j.loss, n);
  const better = `Better: ${inline(b.choice, team, n)}.`;
  const lob = SHOT_SPECS[a.choice.shot].apex > 0;
  const more = powerOf(b.choice) - powerOf(a.choice);
  const [mySpin, itsSpin] = [spinOf(a.choice), spinOf(b.choice)];
  if (sameShot && near && Math.abs(itsSpin - mySpin) >= 0.3 && Math.abs(itsSpin - mySpin) > Math.abs(more)) {
    const turned = mySpin * itsSpin < 0;
    const extra = Math.abs(itsSpin) > Math.abs(mySpin);
    const name = spinName(extra || turned ? b.choice : a.choice).toLowerCase();
    const verdict = turned ? `Right shot, better with ${name}. ` : `Right shot, too ${extra ? 'little' : 'much'} ${name}. `;
    if (flaw?.kind === 'miss') return `${verdict}It misses ${pct(a.after.miss)} of the time, ${turned ? 'that way' : extra ? 'with more' : 'with less'} only ${pct(b.after.miss)}.`;
    if (extra) return `${verdict}${name === 'slice' ? 'It stays lower that way, and lower still off the glass' : 'That makes it a lot harder to return'}.`;
    return `${verdict}${r.contacts[a.choice.contact]!.speed > FAST ? 'On a ball this fast that costs too much control' : 'It does more for your control than it takes from the ball'}.`;
  }
  if (sameShot && near && Math.abs(more) < 0.2) {
    // Half a metre is a lot when somebody stands next to it.
    if (flaw && apart > 0.4) return `The ${lower(a.choice)} was right, but ${flaw.text}. ${spotOf(a.choice, b.choice, team, n)}`;
    // In matches from before I chose that later, the place I went to is part of it.
    if (!Number.isNaN(b.choice.px) && !Number.isNaN(a.choice.px)) {
      const mine = lineOf(a.choice);
      const best = lineOf(b.choice);
      if (mine !== best) {
        return best === 'net'
          ? `The ${lower(a.choice)} was right, but you stayed away from the net. It was there to be taken.`
          : best === 'back'
            ? `The ${lower(a.choice)} was right, but you ran in behind a ball that gave you no time.`
            : `The ${lower(a.choice)} was right. Halfway was the place to wait for the answer.`;
      }
      return `The ${lower(a.choice)} was right, the place you went to left too much open.`;
    }
  }

  if (sameShot && near) {
    const verdict = `Right shot, too ${more > 0 ? 'careful' : 'much power'}. `;
    const other = more > 0 ? (lob ? 'lower' : 'harder') : lob ? 'higher' : 'softer';
    if (flaw?.kind === 'miss') return `${verdict}It misses ${pct(a.after.miss)} of the time, ${other} only ${pct(b.after.miss)}.`;
    if (flaw) return `${verdict}${cap(flaw.text)}.`;
    return `${verdict}${cap(other)} gives ${more > 0 ? 'them less time, and you had the ball for it' : 'you the time to get into place'}.`;
  }

  const intro = sameShot ? `Your ${lower(a.choice)} was fine, but the target was not: ` : '';
  // The same shot can be there earlier and later, so then it says when.
  const when = a.choice.contact !== b.choice.contact && b.choice.contact > 1 ? `, ${WAYS[b.choice.contact]}` : '';
  const end = sameShot ? ` ${spotOf(a.choice, b.choice, team, n)}` : ` Better${when}: ${inline(b.choice, team, n)}.`;
  const say = (s: string): string => `${intro ? intro + s : cap(s)}.${end}`;

  if (flaw?.kind === 'miss') return say(`${intro ? 'from there it' : `this ${lower(a.choice)}`} misses ${pct(a.after.miss)} of the time`);
  if (flaw?.kind === 'overhead') {
    const { seat, name } = answerer(a, n);
    const smash = name && traitsOf(ctx, team, seat).find((t) => t.strong && (t.attribute === 'smash' || t.attribute === 'overhead'));
    if (smash) return say(`${name}'s ${smash.attribute === 'smash' ? 'smash' : 'overhead'} is their best shot and you fed it`);
    if (a.choice.shot === 'lob' && Math.abs(a.choice.ty) < 7.4) return say(`the lob was too short, and ${flaw.text}`);
  }
  // Before what follows from it, such as a ball that they take off the glass or have all the time for: this is what to do about it.
  const [stands, open] = [nearestTo(r, a.choice), nearestTo(r, b.choice)];
  if (stands && open && stands.away < STANDS && open.away > stands.away + STEP && (!flaw || (flaw.kind === 'reach' && a.after.glass > 0.5))) {
    const runs = answerer(b, n);
    const other = runs.name === null ? 'nobody does where the better one goes' : runs.seat === stands.seat ? 'would have to run for the better one' : `the better one makes ${runs.name} run`;
    return say(`${n.names[stands.seat]} already stands there, and ${other}`);
  }
  if (flaw) return say(flaw.text);
  if (a.choice.contact !== b.choice.contact) {
    const later = r.contacts[b.choice.contact]!.t > r.contacts[a.choice.contact]!.t;
    return later
      ? `You hurried. ${cap(WAYS[b.choice.contact]!)} this ball gives you more time. ${better}`
      : `You waited too long. Taken ${WAYS[b.choice.contact]}, it puts them in trouble. ${better}`;
  }
  if (a.after.comfort - b.after.comfort > 0.06) {
    const { name } = answerer(a, n);
    return say(name ? `it lands in ${name}'s hands with time to spare` : 'they have all the time they need for the answer');
  }
  if (!Number.isNaN(b.choice.px) && lineOf(a.choice) !== lineOf(b.choice) && lineOf(b.choice) === 'net') return say('it leaves the net to them');
  // It costs a little time, so it only explains what nothing else does.
  if (foresee(r, a.choice) === 'expected' && foresee(r, b.choice) !== 'expected') return say('they were waiting for it there, because you play it a lot');
  return say('it asks them nothing difficult');
}

/** The opponent at the back who is nearest to where a volley goes, and how far to the side it is for them. */
function nearestTo(r: Rally, ch: Choice): { seat: number; away: number } | null {
  if (ch.shot !== 'volley') return null;
  const first = teamOf(r.hitter) === 0 ? 2 : 0;
  const [one, two] = [first, first + 1].map((seat) => {
    const { x, y } = r.bodyOf(seat, r.contacts[ch.contact]!.t);
    return { seat, away: Math.abs(x - ch.tx), y };
  }) as [{ seat: number; away: number; y: number }, { seat: number; away: number; y: number }];
  const near = one.away < two.away ? one : two;
  return Math.abs(near.y) > 5.5 ? near : null;
}
/** Metres across the court that are only a step. */
const STANDS = 1.2;
/** So much further is the better one at least, or it is about something else. */
const STEP = 0.8;

/** Who plays most of the answers to this ball. No name when they share them. */
export function answerer(w: Weighed, n: Names): { seat: number; name: string | null } {
  const first = teamOf(n.me) === 0 ? 2 : 0;
  const [left, right] = w.after.next;
  const seat = left >= right ? first : first + 1;
  return { seat, name: Math.max(left, right) > 0.65 * (left + right) ? n.names[seat]! : null };
}

export interface Flaw {
  kind: 'miss' | 'overhead' | 'volley' | 'reach';
  text: string;
}

/**
 * What goes wrong with ball `a` that goes right with ball `b`, or null when no single thing does. Something
 * that happens in so many more points out of a hundred can cost at most that many, so it is only the
 * reason when that covers half of the loss.
 */
export function flawOf(a: Weighed, b: Weighed, loss: number, n: Names): Flaw | null {
  const covers = (more: number): boolean => more > 0.02 && more >= loss / 2;
  const x = a.after;
  const y = b.after;
  // A ball that misses would have been worth what the good one is worth when it goes in.
  if (covers(((x.miss - y.miss) * b.value) / Math.max(0.01, 1 - y.miss))) return { kind: 'miss', text: `it misses ${pct(x.miss)} of the time` };
  const who = answerer(a, n).name ?? 'one of them';
  const over = x.overhead > 0.1 && covers(x.overhead - y.overhead);
  const volley = x.volley > 0.1 && covers(x.volley - y.volley);
  if (over && x.overhead > 0.5) return { kind: 'overhead', text: `${who} gets it above the head` };
  if (volley && x.volley > 0.5) return { kind: 'volley', text: `${who} is at the net and takes it out of the air` };
  if (covers(y.winner - x.winner)) {
    const [mine, best] = [x, y].map((w) => w.next[0] + w.next[1]) as [number, number];
    // Mostly the same story, so it is told in the words that fit this ball.
    if (x.glass > 0.5) return { kind: 'reach', text: `${who} can play it off the glass, and the better one is ${y.winner > 0.975 ? 'almost always a winner' : `a winner ${pct(y.winner)} of the time`}` };
    const often = mine > 0.975 ? 'almost every time' : `${pct(mine)} of the time`;
    return { kind: 'reach', text: `they reach it ${often}, ${best < 0.025 ? 'and the better one almost never' : `the better one only ${pct(best)}`}` };
  }
  if (over) return { kind: 'reach', text: `${who} gets it above the head ${pct(x.overhead)} of the time` };
  if (volley) return { kind: 'reach', text: `${who} takes it out of the air ${pct(x.volley)} of the time` };
  return null;
}

/** Where the same shot should have gone, seen from where it went. */
function spotOf(mine: Choice, best: Choice, team: number, n: Names): string {
  const more = powerOf(best) - powerOf(mine);
  const lob = SHOT_SPECS[best.shot].apex > 0;
  const force = Math.abs(more) < 0.35 ? '' : more > 0 ? (lob ? 'lower' : 'harder') : lob ? 'higher' : 'softer';
  if (sideOf(mine, team, n) !== sideOf(best, team, n)) return `${cap(place(best, team, n))}${force && `, and ${force},`} was the spot.`;
  const deep = Math.abs(best.ty) - Math.abs(mine.ty);
  const wide = Math.abs(best.tx) - Math.abs(mine.tx);
  const move = Math.abs(deep) >= Math.abs(wide) || sideOf(best, team, n) === 'through the middle'
    ? (deep > 0 ? 'deeper' : 'shorter') : wide > 0 ? 'closer to the side' : 'more to the middle';
  return `${cap(move)}${force && ` and ${force}`} was better.`;
}

function place(c: Choice, team: number, n: Names): string {
  const d = depthOf(c);
  const side = sideOf(c, team, n);
  return d ? `${d} ${side}` : side.replace(/^on /, '');
}

function praise(a: Weighed, n: Names): string {
  const { after, choice } = a;
  const shot = lower(choice);
  if (after.winner > 0.3) return `Nobody gets this ${shot} back ${pct(after.winner)} of the time.`;
  if (choice.shot === 'serve') return 'A good way to start the point.';
  if (SHOT_SPECS[choice.shot].apex > 0 && after.overhead < 0.3) return 'Over their heads, and they have to turn around.';
  if (after.glass > 0.45) return `It makes ${answerer(a, n).name ?? 'them'} play from the glass.`;
  if (after.miss < 0.08) return 'Solid. It keeps the point in your hands.';
  return 'Nothing better on offer here.';
}

const cap = (s: string): string => s[0]!.toUpperCase() + s.slice(1);

/** The coach, who watches from the bench and keeps it short. */
export function coachLine(w: Weighed, n: Names, ctx: PointContext): string {
  const team = teamOf(n.me);
  const c = w.choice;
  const first = team === 0 ? 2 : 0;
  const across = c.tx * facing(team);
  const target = Math.abs(c.tx) < 1.2 ? null : across > 0 ? first : first + 1;
  const weak = target === null ? undefined : traitsOf(ctx, team, target).find((t) => !t.strong && ['glass', 'net', 'overhead', 'speed', 'ground'].includes(t.attribute));
  const base = describe(c, team, n);
  if (weak && target !== null) return `${base}. ${n.names[target]} does not like that.`;
  if (c.shot === 'lob') return `${base}. And then go forward, with ${n.names[partnerOf(n.me)]}.`;
  if (w.after.winner > 0.3) return `${base}. Finish it.`;
  return `${base}. Then get ready for the next one.`;
}
