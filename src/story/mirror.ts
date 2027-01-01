/**
 * The Mirror: a player who is modelled on you. He starts as good as you are on the evening you
 * meet, with a shape of his own, and it is one special match in the middle of a normal week.
 */
import { Rng, hash } from '../sim/rng.ts';
import type { Conditions } from '../sim/physics.ts';
import type { Score } from '../sim/score.ts';
import type { SimPair, SimPlayer } from '../sim/types.ts';
import { makePlayer } from '../sim/players.ts';
import { Match, type MatchSetup, type MatchState } from '../sim/match.ts';
import { meIn, mySquad, strongest } from '../career/clubs.ts';
import { kitOf, withKit } from '../data/kit.ts';
import { bookOwnMatch, startFatigue, type OwnResult } from '../career/day.ts';
import { ME, type Career, type Side } from '../career/types.ts';
import { fieldedPlayer } from '../team/comfort.ts';
import { chemistryOf, clamp, memberOf, newMember, POINTS_PER_LEVEL, round3, shifted, trueLevel } from '../team/squad.ts';
import type { Member, Tactic } from '../team/types.ts';
import { AFTER_MIRROR, MIRROR_SECOND } from '../content/mirror.ts';
import { applyStory, changesOf } from './apply.ts';
import { makeRival, rivalLevel, withRival } from './rivals.ts';
import type { Change, Ending, Showdown } from './types.ts';
import { told } from './words.ts';

const MIRROR = 'rival-mirror';

/** Centre court on a Friday: no wind, new balls, no excuses. */
const FRIDAY: Conditions = { indoor: true, temperature: 19, windX: 0, windY: 0, damp: 0, turfSpeed: 0, ballWear: 0 };
/** Good evenings and bad evenings lie far apart for him. */
const MOODY = 0.6;

/** Levels his partner is behind yours. With this the standard AI wins a little less than half of the time. */
const SECOND_GAP = 0.2;

/** The Mirror as strong as I am now. The rating is what people see, the rest is what he can do. */
function mirrorNow(c: Career): Member {
  const me = meIn(c).player;
  const made = makeRival(MIRROR, me.rating, me.side);
  return { ...made, player: shifted(made.player, (rivalLevel(MIRROR, made.player) - trueLevel(me)) * POINTS_PER_LEVEL) };
}

/** He exists from the moment people start talking about him. */
export function meetMirror(c: Career): Career {
  if (c.story.rivals?.[MIRROR]) return c;
  const state = { member: mirrorNow(c), regard: 0, known: 0, seen: -99 };
  return { ...c, story: { ...c.story, rivals: { ...c.story.rivals, [MIRROR]: state } } };
}

/** The two of them as strong as I am and as the people I could bring, this week. */
function opposition(c: Career): { career: Career; second: SimPlayer } {
  const now = mirrorNow(c);
  const { name } = c.story.rivals![MIRROR]!.member.player;
  const career = withRival(c, MIRROR, { member: { ...now, player: { ...now.player, name } } });
  const mates = strongest({ ...mySquad(c), members: mySquad(c).members.filter((m) => m.player.id !== ME) }, 3);
  const mean = (of: (m: Member) => number): number => mates.reduce((t, m) => t + of(m), 0) / mates.length;
  const made = makePlayer({ ...MIRROR_SECOND, rating: Math.round(mean((m) => m.player.rating) * 100) / 100 });
  return { career, second: shifted(made, (trueLevel(made) - mean((m) => trueLevel(m.player)) - SECOND_GAP) * POINTS_PER_LEVEL) };
}

/** Sets the date. From here on the match waits until it is played. */
export function openShowdown(c: Career): Career {
  if (c.story.showdown) return c;
  // Time has passed since the first rumours, and he has not been sitting still either.
  const { career, second } = opposition(meetMirror(c));
  const seed = hash(c.seed, c.calendar.count, 541);
  const showdown: Showdown = { rival: MIRROR, at: c.calendar.count, seed, second, form: round3(clamp(MOODY * new Rng(seed).gauss(), -1, 1)), plan: null };
  return { ...career, story: { ...career.story, showdown } };
}

/** While the match waits he trains as hard as I do, so waiting does not make it easier. */
export function keepUp(c: Career): Career {
  const { showdown } = c.story;
  // A match that has begun stays as it is.
  if (!showdown || showdown.live || showdown.at === c.calendar.count) return c;
  const { career, second } = opposition(c);
  const here = mySquad(c).members.some((m) => m.player.id === showdown.plan?.partner);
  return { ...career, story: { ...career.story, showdown: { ...showdown, at: c.calendar.count, second, plan: here ? showdown.plan : null } } };
}

export interface ShowdownView {
  opponents: [SimPlayer, SimPlayer];
  conditions: Conditions;
  /** Everybody you can bring. */
  partners: Member[];
  plan: Showdown['plan'];
}

/** The special match that is waiting, or null. It can be played in the phase `week`. */
export function showdownOf(c: Career): ShowdownView | null {
  const { showdown } = c.story;
  if (!showdown) return null;
  const mirror = c.story.rivals![showdown.rival]!.member;
  return { opponents: [mirror.player, showdown.second], conditions: FRIDAY, partners: mySquad(c).members.filter((m) => m.player.id !== ME), plan: showdown.plan };
}

const waiting = (c: Career): Showdown => {
  if (!c.story.showdown) throw new Error('There is no special match now');
  return c.story.showdown;
};

/** Chooses who comes along, on which side I play, and how. */
export function planShowdown(c: Career, plan: { partner: string; side: Side; tactic: Tactic; target?: 0 | 1 }): Career {
  const showdown = waiting(c);
  if (plan.partner === ME) throw new Error('Bring somebody else');
  memberOf(mySquad(c), plan.partner);
  if (plan.tactic === 'targetOne' && plan.target === undefined) throw new Error('Choose who to target');
  return { ...c, story: { ...c.story, showdown: { ...showdown, plan } } };
}

/** The match for the engine: always the same for the same plan. We are team 0. */
export function showdownMatch(c: Career): { setup: MatchSetup; state: MatchState; seat: 0 | 1 } {
  const { plan, seed, second, form, rival } = waiting(c);
  if (!plan) throw new Error('Choose a partner first');
  const squad = mySquad(c);
  const mate = memberOf(squad, plan.partner);
  const seat = plan.side === 'left' ? 0 : 1;
  const [left, right] = seat === 0 ? [meIn(c), mate] : [mate, meIn(c)];
  const ours: SimPair = {
    players: [fieldedPlayer(left, 'left', right.player.id), fieldedPlayer(right, 'right', left.player.id)],
    chemistry: chemistryOf(squad, ME, plan.partner),
    tactic: plan.tactic,
    ...(plan.target === undefined ? {} : { target: plan.target }),
  };
  const him = c.story.rivals![rival]!.member;
  // Whatever I bring, he has the same racket and the same signatures.
  const mirror = { ...him, form, player: withKit(him.player, kitOf(meIn(c).player)) };
  const theirs: SimPair = {
    players: [fieldedPlayer(mirror, 'left', second.id), fieldedPlayer(newMember(second, { mood: 0 }), 'right', rival)],
    chemistry: 0.45,
    tactic: 'balanced',
  };
  const fatigue: [number, number, number, number] = [0, 0, 0, 0];
  fatigue[seat] = startFatigue(c.fatigue);
  const setup: MatchSetup = { seed, pairs: [ours, theirs], conditions: FRIDAY, fatigue, serveOrder: seed & 1 ? [2, 0, 3, 1] : [0, 2, 1, 3], ...(c.format && { format: c.format }) };
  const state = new Match(setup).save();
  const know = c.knowledge[rival] ?? 0;
  // He has watched you as well.
  state.known = [[know, 0], seat === 0 ? [0.4, 0.15] : [0.15, 0.4]];
  return { setup, state, seat };
}

/** Books the result and everything that comes with it. */
export function finishShowdown(c: Career, score: Pick<Score, 'winner' | 'sets'>): { career: Career; mine: OwnResult; line: string; changes: Change[] } {
  const { plan, second, rival } = waiting(c);
  if (!plan || score.winner === null) throw new Error('This match has not been played yet');
  const won = score.winner === 0;
  const booked = bookOwnMatch(
    { ...c, story: { ...c.story, showdown: null } },
    {
      kind: 'special',
      partner: memberOf(mySquad(c), plan.partner).player,
      opponents: [c.story.rivals![rival]!.member.player, second],
      won,
      sets: score.sets.map(([a, b]) => [a, b]),
    },
  );
  const cast = { rival, mate: plan.partner };
  const ending: Ending = AFTER_MIRROR[score.sets.length === 3 ? (won ? 'closeWin' : 'closeLoss') : won ? 'win' : 'loss'];
  const career = applyStory(withRival(booked.career, rival, { seen: c.calendar.count }), ending.effects, cast);
  return { career, mine: booked.mine, line: told(career, ending.line, cast), changes: changesOf(c, ending.effects, cast) };
}
