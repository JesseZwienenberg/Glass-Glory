import type { TeamOffer } from '../types.ts';

/** Why a team calls. `{team}` is their name, `{side}` the side they lack. */
export const OFFER_LINES = {
  lacks: ['{team} is short of people for the {side} side. You like it there.', '{team} is one {side}-side player short of a good team.'],
  leader: ['{team} needs somebody to lead the way.', '{team} is looking for a first player and thinks it is you.'],
  regular: ['{team} has seen your results and would like more of them.', 'You would fit right into {team}, says {team}.'],
  newcomer: ['{team} thinks you will be ready before you do.', '{team} has room for somebody who learns fast.'],
} as const;

/** What the place in the squad means. */
export const ROLE_LINES: Record<TeamOffer['role'], string> = {
  leader: 'You would be one of their two best players.',
  regular: 'You would be in the middle of the squad.',
  newcomer: 'You would be one of the weakest there. Good for learning, hard on match day.',
};
