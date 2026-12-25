/** What the team thinks of a line-up. Feelings and habits, not calculations: they can be wrong. */
import { hash, hashText } from '../sim/rng.ts';
import { ATTRIBUTES, type Attribute } from '../sim/types.ts';
import { say, type Topic } from './content/lines.ts';
import { PERSONALITY_SPECS } from './content/personalities.ts';
import { SKILL_WORDS } from './content/skills.ts';
import { STYLE_TACTICS, TACTIC_SPECS } from './content/tactics.ts';
import { matchOf, pairRating } from './lineup.ts';
import { notesOn } from './scouting.ts';
import { chemistryOf, memberOf } from './squad.ts';
import type { LineUp, MatchDay, Member } from './types.ts';

export interface Opinion {
  from: string;
  topic: Topic;
  /** -1 is furious, 1 is delighted. */
  tone: number;
  line: string;
}

const STRANGERS = 0.12;
const SETTLED = 0.55;
/** A skill this far below somebody's own average is something they know about themselves. */
const KNOWN_WEAKNESS = -8;

/** The loudest opinions about this line-up, one per person. A complete line-up is needed. */
export function opinionsOn(day: MatchDay, lineUp: LineUp, most = 4): Opinion[] {
  const { us, me } = day;
  const ratings = lineUp.map((p) => pairRating(us, p));
  const weakest = ratings[0]! > ratings[1]! && ratings[0]! > ratings[2]!;
  const byRating = [...us.members].filter((m) => !day.absent.includes(m.player.id)).sort((a, b) => a.player.rating - b.player.rating);
  const stars = byRating.slice(0, 2).map((m) => m.player.id);
  const starMatch = matchOf(lineUp, stars[0]!);
  const starsTogether = starMatch >= 0 && starMatch === matchOf(lineUp, stars[1]!);

  const loudest: { opinion: Opinion; weight: number }[] = [];
  for (const m of us.members) {
    const id = m.player.id;
    if (id === me || day.absent.includes(id)) continue;
    const spec = PERSONALITY_SPECS[m.personality];
    let best: { topic: Topic; tone: number; weight: number; words: Record<string, string> } | null = null;
    const think = (topic: Topic, tone: number, words: Record<string, string> = {}, extra = 0): void => {
      const weight = Math.abs(tone) + extra;
      if (weight > 0 && (!best || weight > best.weight)) best = { topic, tone: Math.max(-1, Math.min(1, tone)), weight, words };
    };

    const match = matchOf(lineUp, id);
    if (match < 0) {
      const asked = day.requests.some((r) => r.from === id && r.kind === 'rest');
      if (!asked) think(m.benchRun > 0 ? 'benchedAgain' : 'benched', -spec.bench * (0.3 + 0.4 * m.expects + 0.25 * m.benchRun));
    } else {
      const plan = lineUp[match]!;
      const side = plan.left === id ? 'left' : 'right';
      const mate = memberOf(us, side === 'left' ? plan.right : plan.left);
      const mateId = mate.player.id;
      const partner = mateId === me ? 'you' : mate.player.name;
      const chemistry = chemistryOf(us, id, mateId);

      if (side !== m.player.side) {
        think('wrongSide', -0.2 - 0.6 * m.oneSided, { side });
        if (mate.player.side === m.player.side && mateId !== me) think('sameSide', -0.35 - 0.3 * m.oneSided, { side: m.player.side, partner });
      }
      if (m.favourite === mateId) think('favourite', 0.55, { partner });
      else if (mateId === me) think('withYou', 0.3);
      else if (chemistry < STRANGERS) think('stranger', -0.35, { partner });
      else if (chemistry > SETTLED) think('settled', 0.35, { partner });

      if (match === 0) {
        if (weakest) think('cannonFodder', -0.45 - 4 * Math.max(0, spec.top));
        else if (spec.top > 0) think('matchOne', 0.4 + 2 * spec.top);
        else if (spec.top < 0) think('matchOneScared', -0.5);
      }
      if (starsTogether && match !== starMatch) think('bestTogether', -0.3, { match: String(starMatch + 1) });

      const off = offsets(m);
      if (plan.tactic === 'lobFirst' && off.lob < KNOWN_WEAKNESS) think('noLob', -0.55);
      if (plan.tactic === 'netEarly' && off.net < KNOWN_WEAKNESS) think('noNet', -0.5);
      if (plan.tactic !== 'balanced' && STYLE_TACTICS[m.player.style].includes(plan.tactic)) think('planFits', 0.32, { tactic: TACTIC_SPECS[plan.tactic].label });

      const theirs = day.theirLineUp[match]!;
      for (const o of [theirs.left, theirs.right]) {
        const player = memberOf(day.them, o).player;
        const weak = notesOn(player, day.knowledge[o] ?? 0).find((n) => !n.strong);
        if (weak) think('weakSpot', 0.1, { opponent: player.name, weak: SKILL_WORDS[weak.attribute] }, 0.35);
      }
    }
    if (best === null) continue;
    const { topic, tone, weight, words } = best as { topic: Topic; tone: number; weight: number; words: Record<string, string> };
    const line = say(topic, m.personality, hash(day.seed, hashText(id), hashText(topic)), words);
    loudest.push({ opinion: { from: id, topic, tone, line }, weight });
  }

  // Four people saying the same thing is one opinion.
  const out: Opinion[] = [];
  for (const { opinion } of loudest.sort((a, b) => b.weight - a.weight)) {
    if (out.length >= most) break;
    if (out.some((o) => o.line === opinion.line)) continue;
    if (!out.some((o) => o.topic === opinion.topic) || opinion.topic === 'benched') out.push(opinion);
  }
  return out;
}

function offsets(m: Member): Record<Attribute, number> {
  const a = m.player.attributes;
  const mean = ATTRIBUTES.reduce((s, k) => s + a[k], 0) / ATTRIBUTES.length;
  return Object.fromEntries(ATTRIBUTES.map((k) => [k, a[k] - mean])) as Record<Attribute, number>;
}
