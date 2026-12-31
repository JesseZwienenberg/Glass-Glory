/** What a puzzle says: who I am today, how it went, and why the answer is the answer. */
import { partnerOf, teamOf } from '../sim/court.ts';
import { forecastOf } from '../career/conditions.ts';
import type { Conditions } from '../sim/physics.ts';
import type { Rally } from '../sim/rally.ts';
import { SHOT_SPECS } from '../sim/shots.ts';
import { levelOf } from '../sim/levels.ts';
import { modelOf, type RacketKind } from '../data/rackets.ts';
import { signOf } from '../data/signatures.ts';
import { ATTRIBUTE_TEXT } from '../data/shots.ts';
import { answerer, describe, flawOf } from '../match/explain.ts';
import { traitsOf } from '../match/read.ts';
import type { Weighed } from '../match/review.ts';
import type { Names } from '../match/story.ts';
import { unpackChoice } from '../match/session.ts';
import type { Mark } from './types.ts';

const RACKET_WORDS: Record<RacketKind, string> = { power: 'power', allround: 'forgiving', control: 'control' };

const pct = (v: number): string => `${Math.round(v * 100)}%`;
/** Nothing in padel is certain, whatever 600 play-outs say. */
const often = (v: number): string => (v > 0.975 ? 'almost every time' : `${pct(v)} of the time`);
const small = (s: string): string => s[0]!.toLowerCase() + s.slice(1);

export const MARK_TEXT: Record<Mark, string> = { solved: 'Solved', close: 'Close', missed: 'Not this one' };

/** "Level 5. You: huge smash, lost at the glass. Outdoors, 6 degrees, windy." What is right depends on it. */
export function aboutMe(r: Rally, me: number, weather?: Conditions): string {
  const traits = traitsOf(r.ctx, teamOf(me) as 0 | 1, me, 5);
  const said = [traits.find((t) => t.strong), traits.find((t) => !t.strong)].flatMap((t) => (t ? [small(ATTRIBUTE_TEXT[t.attribute][t.strong ? 'strong' : 'weak'])] : []));
  const { racket, signatures } = r.ctx.seats[me]!.player;
  if (racket) said.push(`${RACKET_WORDS[modelOf(racket.id).kind]} racket`);
  const signs = (signatures ?? []).flatMap((s) => signOf(s.id)?.name ?? []);
  return `Level ${levelOf(r.ctx.seats[me]!.player.rating)}. You: ${said.length ? said.join(', ') : 'a bit of everything'}.${signs.length ? ` With ${signs.join(', ')}.` : ''}${weather ? ` ${forecastOf(weather).title}.` : ''}`;
}

/** What the right ball does to them. */
export function whyRight(best: Weighed, n: Names): string {
  const { after, choice } = best;
  const lob = SHOT_SPECS[choice.shot].apex > 0;
  const { name } = answerer(best, n);
  if (after.winner > 0.9) return 'Nobody gets a racket on it.';
  if (after.winner > 0.3) return `Nobody touches it ${often(after.winner)}.`;
  if (lob && after.overhead < 0.35) return `It gets over them, they turn around, and you and ${n.names[partnerOf(n.me)]} take the net.`;
  if (after.glass > 0.5) return `It makes ${name ?? 'them'} play from the glass.`;
  if (after.comfort < 0.4) return `${name ? `${name} gets` : 'They get'} there late and can only just return it.`;
  if (after.miss < 0.08) return 'It hardly ever misses, and it gives them nothing to attack.';
  return 'It gives them the hardest ball of all.';
}

/** Why the ball that most people play here is not the one. `mine` is when I played it myself, in the match. */
export function whyNot(wrong: Weighed, best: Weighed, n: Names, mine = false): string {
  const intro = `${mine ? 'In the match you played' : 'Tempting:'} a ${small(describe(unpackChoice(wrong.choice), teamOf(n.me), n))}. `;
  const flaw = flawOf(wrong, best, best.value - wrong.value, n);
  if (flaw) return `${intro}But ${flaw.text}.`;
  if (wrong.after.comfort - best.after.comfort > 0.06) return `${intro}But it gives ${answerer(wrong, n).name ?? 'them'} time to do what they like.`;
  return `${intro}But it asks them nothing difficult.`;
}

const chances = (mine: Weighed, best: Weighed): string => `Yours wins the point ${often(mine.value)}, the best one ${best.value > 0.975 ? 'almost always' : pct(best.value)}.`;

/** The line under the verdict. `shown` is when the answer is on court as well. */
export function verdictLine(mark: Mark, mine: Weighed, best: Weighed, won: boolean, shown: boolean): string {
  if (mark === 'solved') {
    const v = `It wins the point ${often(mine.value)}.`;
    return won ? v : `${v} Not this time, but the choice was right.`;
  }
  if (shown) return chances(mine, best);
  return mark === 'close' ? `The idea is close. ${chances(mine, best)}` : `${won ? 'You won the point, but there is something much better.' : 'There is something much better.'} ${chances(mine, best)}`;
}

/** How hard it is for me, in two words. */
export const hardness = (chance: number): string => (chance > 0.62 ? 'Should be easy for you' : chance > 0.4 ? 'About your level' : 'A hard one for you');
