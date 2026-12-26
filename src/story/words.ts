/** Names in texts, and effects in words. */
import { levelOf } from '../sim/levels.ts';
import { ATTRIBUTES, type Attribute } from '../sim/types.ts';
import { clubOf, meIn, mySquad } from '../career/clubs.ts';
import { COACH_WORDS } from '../career/content/league.ts';
import { conditionsOf, opponentOf } from '../career/day.ts';
import { firstName } from '../career/people.ts';
import { ME, type Career } from '../career/types.ts';
import { SKILL_LABELS, SKILL_OBJECTS } from '../content/skills.ts';
import { RIVALS } from '../content/rivals.ts';
import { inWords } from './numbers.ts';
import { ageOf, isRival, rivalIn, tallyWith } from './rivals.ts';
import { ROLES, type Cast, type Change, type Role, type StoryEffect } from './types.ts';

const isRole = (who: string): who is Role => (ROLES as readonly string[]).includes(who);

/** The player id behind a role. Ids, 'me' and 'everybody' stay what they are. */
export const whoIs = (who: string, cast: Cast): string => (isRole(who) ? (cast[who] ?? '') : who);

/** What people call somebody, wherever they play. */
export function nameOf(c: Career, id: string): string {
  if (id === ME) return 'you';
  for (const club of Object.values(c.clubs)) {
    const m = club.squad.members.find((x) => x.player.id === id);
    if (m) return firstName(m.player.name);
  }
  return isRival(id) ? firstName(rivalIn(c, id)?.player.name ?? RIVALS[id].name) : 'Somebody';
}

const PRONOUNS = { she: { they: 'she', them: 'her', their: 'her' }, he: { they: 'he', them: 'him', their: 'his' } } as const;

/** Fills in the names. A name at the start of a sentence gets its capital by itself. */
export function told(c: Career, text: string, cast: Cast): string {
  const words: Record<string, string> = {
    us: mySquad(c).name,
    opponents: opponentOf(c)?.squad.name ?? 'the opponents',
    coach: COACH_WORDS[clubOf(c).coach],
    best: SKILL_OBJECTS[bestOf(c)],
    worst: SKILL_OBJECTS[worstOf(c)],
    degrees: inWords(conditionsOf(c)?.temperature ?? 19),
    level: `${levelOf(meIn(c).player.rating)}`,
  };
  for (const role of ROLES) if (cast[role]) words[role] = nameOf(c, cast[role]);
  if (cast.rival && isRival(cast.rival)) {
    Object.assign(words, PRONOUNS[RIVALS[cast.rival].pronoun]);
    const { won, lost } = tallyWith(c, cast.rival);
    const age = ageOf(c, cast.rival);
    if (age !== undefined) words.age = inWords(age);
    Object.assign(words, { won: `${won}`, lost: `${lost}` });
  }
  return text
    // Not after `?"`: there the sentence goes on, as in "Really?" asks Bo.
    .replace(/(^['"“‘]?|\.['"”’]? +['"“‘]?|[!?…] +['"“‘]?)?\{(\w+)\}/g, (_, start: string | undefined, k: string, at: number) => {
      const word = words[k] ?? '';
      return start === undefined && at > 0 ? word : (start ?? '') + word.charAt(0).toUpperCase() + word.slice(1);
    });
}

const sorted = (c: Career): Attribute[] => {
  const a = meIn(c).player.attributes;
  return [...ATTRIBUTES].sort((x, y) => a[y] - a[x]);
};
/** What I do best and worst, for effects that depend on who I am. */
export const bestOf = (c: Career): Attribute => sorted(c)[0]!;
export const worstOf = (c: Career): Attribute => sorted(c).at(-1)!;

/**
 * What a lesson in the story is worth to me. The events were written when a week of training gave
 * about two points; now it gives less than one, and an evening of advice should not beat it.
 */
const LESSON = 0.5;

/** Points somebody learns from an effect: mine follow the pace of training. */
export const lessonOf = (e: Extract<StoryEffect, { kind: 'learn' }>, cast: Cast): number => (whoIs(e.who, cast) === ME ? Math.round(100 * LESSON * e.by) / 100 : e.by);

/** What an effect does, for the player to read. Null for things that are only remembered. */
export function changeOf(c: Career, e: StoryEffect, cast: Cast): Change | null {
  const up = 'by' in e ? e.by > 0 : true;
  const name = (who: string): string => nameOf(c, whoIs(who, cast));
  const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
  const say = (good: boolean, line: string): Change => ({ good, line: cap(line) });
  const a = Math.abs('by' in e ? e.by : 0);
  switch (e.kind) {
    case 'fact':
      return null;
    case 'fatigue':
      return say(!up, up ? (a >= 0.15 ? 'You are a lot more tired' : 'You are a bit more tired') : a >= 0.15 ? 'You are a lot fresher' : 'You are a bit fresher');
    case 'bond':
      return say(up, up ? 'The club likes having you' : 'The club likes you a little less');
    case 'mood':
      if (e.who === 'everybody') return say(up, up ? 'The team is happier' : 'The team is grumpier');
      if (e.who === ME) return say(up, up ? 'You feel good' : 'It bothers you');
      return say(up === (e.who !== 'foe' && e.who !== 'rival'), `${name(e.who)} is ${up ? (a >= 0.2 ? 'very happy' : 'happier') : a >= 0.2 ? 'hurt' : 'annoyed'}`);
    case 'form':
      if (e.who === 'everybody') return say(up, up ? 'The team is in better form' : 'The team is out of rhythm');
      if (e.who === ME) return say(up, up ? 'Your form goes up' : 'Your form goes down');
      return say(up === (e.who !== 'foe' && e.who !== 'rival'), `${name(e.who)} is ${up ? 'playing better' : 'out of rhythm'}`);
    case 'learn': {
      const what = attributeOf(c, e.what);
      if (whoIs(e.who, cast) === ME) return say(up, `${SKILL_LABELS[what]} ${up ? '+' : '−'}${Math.max(0.1, Math.abs(lessonOf(e, cast))).toFixed(1)}`);
      return say(up === (e.who !== 'foe' && e.who !== 'rival'), `${name(e.who)} gets ${up ? 'better' : 'worse'} at ${SKILL_OBJECTS[what]}`);
    }
    case 'chemistry': {
      const pair = [e.a, e.b].map((x) => name(x)).sort((x) => (x === 'you' ? -1 : 1));
      return say(up, `${pair[0]} and ${pair[1]} understand each other ${up ? 'better' : 'less'}`);
    }
    case 'knowledge':
      return say(up, `You know ${up ? 'more' : 'less'} about ${name(e.who)}`);
    case 'expects':
      return say(!up, `${name(e.who)} expects to play ${up ? 'more' : 'less'}`);
    case 'vouchers':
      return say(up, `${a} ${a === 1 ? 'voucher' : 'vouchers'} ${up ? 'for' : 'gone at'} the club shop`);
    case 'regard':
      return say(up, `${name('rival')} thinks ${up ? 'better' : 'less'} of you`);
    case 'offer':
      return say(true, 'A better team will call after this competition');
    case 'join':
      return say(true, `${name('rival')} wants to join after this competition`);
  }
}

export function attributeOf(c: Career, what: Attribute | 'coach' | 'best' | 'worst'): Attribute {
  return what === 'coach' ? clubOf(c).coach : what === 'best' ? bestOf(c) : what === 'worst' ? worstOf(c) : what;
}
