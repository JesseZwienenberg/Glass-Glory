/** What a puzzle says: who I am today, how it went, and why the answer is the answer. */
import { facing, partnerOf, teamOf } from '../sim/court.ts';
import type { Rally } from '../sim/rally.ts';
import { SHOT_SPECS } from '../sim/shots.ts';
import { levelOf } from '../sim/levels.ts';
import { TRAIT_TEXT } from '../data/shots.ts';
import { describe } from '../match/explain.ts';
import { traitsOf } from '../match/read.ts';
import type { Weighed } from '../match/review.ts';
import type { Names } from '../match/story.ts';
import { unpackChoice } from '../match/session.ts';
import type { Mark } from './types.ts';

const pct = (v: number): string => `${Math.round(v * 100)}%`;
const small = (s: string): string => s[0]!.toLowerCase() + s.slice(1);

export const MARK_TEXT: Record<Mark, string> = { solved: 'Solved', close: 'Close', missed: 'Not this one' };

/** "Level 5. You: huge smash, lost at the glass." What is right depends on who I am. */
export function aboutMe(r: Rally, me: number): string {
  const traits = traitsOf(r.ctx, teamOf(me) as 0 | 1, me, 5);
  const said = [traits.find((t) => t.strong), traits.find((t) => !t.strong)].flatMap((t) => (t ? [small(TRAIT_TEXT[t.attribute][t.strong ? 'strong' : 'weak'])] : []));
  return `Level ${levelOf(r.ctx.seats[me]!.player.rating)}. You: ${said.length ? said.join(', ') : 'a bit of everything'}.`;
}

/** Who plays most of the answers to this ball. */
function answerer(w: Weighed, n: Names): { name: string; share: number } {
  const first = facing(teamOf(n.me)) > 0 ? 2 : 0;
  const [a, b] = w.after.next;
  return { name: n.names[a >= b ? first : first + 1]!, share: Math.max(a, b) / Math.max(0.01, a + b) };
}

/** What the right ball does to them. */
export function whyRight(best: Weighed, n: Names): string {
  const { after, choice } = best;
  const lob = SHOT_SPECS[choice.shot].apex > 0;
  const { name, share } = answerer(best, n);
  if (after.winner > 0.3) return `Nobody touches it ${pct(after.winner)} of the time.`;
  if (lob && after.overhead < 0.35) return `It gets over them, they turn around, and you and ${n.names[partnerOf(n.me)]} take the net.`;
  if (after.glass > 0.5) return `It makes ${share > 0.65 ? name : 'them'} play from the glass.`;
  if (after.comfort < 0.4) return `${share > 0.65 ? `${name} gets` : 'They get'} there late and can only just return it.`;
  if (after.miss < 0.08) return 'It hardly ever misses, and it gives them nothing to attack.';
  return 'It gives them the hardest ball of all.';
}

/** Why the ball that most people play here is not the one. */
export function whyNot(wrong: Weighed, best: Weighed, n: Names): string {
  const a = wrong.after;
  const b = best.after;
  const { name, share } = answerer(wrong, n);
  const who = share > 0.65 ? name : 'one of them';
  const intro = `Tempting: a ${small(describe(unpackChoice(wrong.choice), teamOf(n.me), n))}. `;
  if (a.miss - b.miss > 0.09) return `${intro}But it misses ${pct(a.miss)} of the time.`;
  if (a.overhead - b.overhead > 0.18) return `${intro}But ${who} gets it above the head.`;
  if (a.volley - b.volley > 0.15) return `${intro}But ${who} is at the net and takes it out of the air.`;
  if (b.winner - a.winner > 0.12) return `${intro}But they reach it, and this one they often don't.`;
  if (a.comfort - b.comfort > 0.06) return `${intro}But it gives ${share > 0.65 ? name : 'them'} time to do what they like.`;
  return `${intro}But it asks them nothing difficult.`;
}

const chances = (mine: Weighed, best: Weighed): string => `Yours wins the point ${pct(mine.value)} of the time, the best one ${pct(best.value)}.`;

/** The line under the verdict. */
export function verdictLine(mark: Mark, mine: Weighed, best: Weighed, won: boolean): string {
  if (mark === 'solved') {
    const v = `It wins the point ${pct(mine.value)} of the time.`;
    return won ? v : `${v} Not this time, but the choice was right.`;
  }
  return mark === 'close' ? `The idea is close. ${chances(mine, best)}` : `${won ? 'You won the point, but there is something much better.' : 'There is something much better.'} ${chances(mine, best)}`;
}

/** How hard it is for me, in two words. */
export const hardness = (chance: number): string => (chance > 0.62 ? 'Should be easy for you' : chance > 0.4 ? 'About your level' : 'A hard one for you');
