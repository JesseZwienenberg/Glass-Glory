/** Says in one or two sentences why a choice was good or what it gave away. */
import { SHOT_SPECS } from '../sim/shots.ts';
import { facing, partnerOf, teamOf } from '../sim/court.ts';
import type { Choice, Rally } from '../sim/rally.ts';
import type { Shot } from '../sim/types.ts';
import type { PointContext } from '../sim/context.ts';
import { SHOT_TEXT } from '../data/shots.ts';
import type { Judgement, Weighed } from './review.ts';
import type { Names } from './story.ts';
import { powerOf } from './options.ts';
import { foresee, traitsOf } from './read.ts';

const pct = (v: number): string => `${Math.round(v * 100)}%`;
const lower = (c: Choice): string => SHOT_TEXT[c.shot].name.toLowerCase();

/** Which opponent a target belongs to, or the middle between them. */
export function sideOf(c: Choice, team: number, n: Names): string {
  const first = team === 0 ? 2 : 0;
  // The opponents' left player stands on my right.
  const across = c.tx * facing(team);
  if (Math.abs(c.tx) < 1.2) return 'through the middle';
  return `${Math.abs(c.tx) > 3.2 ? 'wide ' : ''}on ${n.names[across > 0 ? first : first + 1]}'s side`;
}

const depthOf = (c: Choice): string => (Math.abs(c.ty) > 6.6 ? 'deep' : Math.abs(c.ty) < 3.8 ? 'short' : '');

const WAYS = ['overhead', 'out of the air', 'after the bounce', 'off the glass', 'high after the bounce', ''];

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
  const p = powerOf(c);
  if (Math.abs(p) < 0.25) return '';
  const [less, more] = SHOT_SPECS[c.shot].apex > 0 ? ['high', 'low'] : TOUCH.includes(c.shot) ? ['soft', 'quick'] : ['soft', 'hard'];
  return `${Math.abs(p) > 0.75 ? 'very ' : ''}${p < 0 ? less : more} `;
}
/** The same in the middle of a sentence: "a low lob, deep on Ruben's side". */
const inline = (c: Choice, team: number, n: Names): string => {
  const s = describe(c, team, n);
  return `a ${s[0]!.toLowerCase()}${s.slice(1)}`;
};

/** Where I went to stand, as a line on the court. */
const lineOf = (c: Choice): 'net' | 'middle' | 'back' => (Math.abs(c.py) < 4.6 ? 'net' : Math.abs(c.py) < 6.8 ? 'middle' : 'back');

/** The reason behind a judgement. `r` is the moment as my team knew it. */
export function explain(j: Judgement, n: Names, r: Rally): string {
  const { ctx } = r;
  const team = teamOf(n.me);
  const a = j.mine;
  const b = j.best;
  const first = team === 0 ? 2 : 0;
  if (j.label === 'Brilliant') return `Not the obvious ball, and the right one. The plain shot wins this point far less often.`;
  if (j.label === 'Best') return praise(a, n, first);
  if (j.label === 'Good') return `Fine. ${cap(inline(b.choice, team, n))}, is about as good.`;

  const sameShot = a.choice.shot === b.choice.shot && a.choice.contact === b.choice.contact;
  const near = Math.hypot(a.choice.tx - b.choice.tx, a.choice.ty - b.choice.ty) < 1.3;
  const better = `Better: ${inline(b.choice, team, n)}.`;
  const miss = a.after.miss - b.after.miss;
  const who = a.after.next[0] >= a.after.next[1] ? first : first + 1;
  const name = n.names[who]!;
  const share = Math.max(a.after.next[0], a.after.next[1]) / Math.max(0.01, a.after.next[0] + a.after.next[1]);

  const more = powerOf(b.choice) - powerOf(a.choice);
  if (sameShot && near && Math.abs(more) < 0.2) {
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
  if (sameShot && near) {
    const lob = SHOT_SPECS[a.choice.shot].apex > 0;
    if (more > 0) return `Right shot, too careful. ${lob ? 'Lower' : 'Harder'} gives them less time, and you had the ball for it.`;
    return miss > 0.02
      ? `Right shot, too much power. It misses ${pct(a.after.miss)} of the time, ${lob ? 'higher' : 'softer'} only ${pct(b.after.miss)}.`
      : `Right shot, too much power. ${lob ? 'Higher' : 'Softer'} gives you the time to get into place.`;
  }

  const intro = sameShot ? `Your ${lower(a.choice)} was fine, but the target was not: ` : '';
  const end = sameShot ? ` ${cap(place(b.choice, team, n))} was the spot.` : ` ${better}`;
  const say = (s: string): string => (intro ? intro + s : cap(s)) + end;

  if (miss > 0.09) return say(`${intro ? 'from there it' : `this ${lower(a.choice)}`} misses ${pct(a.after.miss)} of the time.`);
  if (a.after.overhead - b.after.overhead > 0.18) {
    const smash = traitsOf(ctx, team, who).find((t) => t.strong && (t.attribute === 'smash' || t.attribute === 'overhead'));
    const weak = a.choice.shot === 'lob' && Math.abs(a.choice.ty) < 7.4;
    if (smash) return say(`${name}'s ${smash.attribute === 'smash' ? 'smash' : 'overhead'} is their best shot and you fed it.`);
    return say(weak ? `the lob was too short, and ${name} gets it above the head.` : `${name} gets it above the head.`);
  }
  if (a.after.volley - b.after.volley > 0.15) return say(`${name} is at the net and takes it out of the air.`);
  if (a.choice.contact !== b.choice.contact) {
    return b.choice.contact === 3
      ? `You hurried. Off the glass this ball gives you more time. ${better}`
      : `You waited too long. Taken ${WAYS[b.choice.contact]}, it puts them in trouble. ${better}`;
  }
  if (share > 0.68 && a.after.comfort - b.after.comfort > 0.06) return say(`it lands in ${name}'s hands with time to spare.`);
  if (a.after.comfort - b.after.comfort > 0.06) return say('they have all the time they need for the answer.');
  if (b.after.winner - a.after.winner > 0.08) return say('it lets them stay in the point.');
  if (lineOf(a.choice) !== lineOf(b.choice) && lineOf(b.choice) === 'net') return say('it leaves the net to them.');
  // It costs a little time, so it only explains what nothing else does.
  if (foresee(r, a.choice) === 'expected' && foresee(r, b.choice) !== 'expected') return say('they were waiting for it there, because you play it a lot.');
  return say('it asks them nothing difficult.');
}

function place(c: Choice, team: number, n: Names): string {
  const d = depthOf(c);
  const side = sideOf(c, team, n);
  return d ? `${d} ${side}` : side.replace(/^on /, '');
}

function praise(a: Weighed, n: Names, first: number): string {
  const { after, choice } = a;
  const shot = lower(choice);
  if (after.winner > 0.3) return `Nobody gets this ${shot} back ${pct(after.winner)} of the time.`;
  if (choice.shot === 'serve') return 'A good way to start the point.';
  if (SHOT_SPECS[choice.shot].apex > 0 && after.overhead < 0.3) return 'Over their heads, and they have to turn around.';
  if (after.glass > 0.45) return `It makes ${n.names[after.next[0] > after.next[1] ? first : first + 1]} play from the glass.`;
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
