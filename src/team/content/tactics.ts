import type { Style, Tactic } from '../../sim/types.ts';

export interface TacticSpec {
  label: string;
  /** What the pair will do, for the line-up screen. */
  about: string;
  /** What you shout from the bench to get it. */
  shout: string;
}

export const TACTIC_SPECS: Record<Tactic, TacticSpec> = {
  balanced: { label: 'Play your game', about: 'No plan, just the best ball each time.', shout: 'Play your own game!' },
  netEarly: { label: 'Take the net early', about: 'Lob or dip the ball from the back and follow it in.', shout: 'Get to the net!' },
  lobFirst: { label: 'Lob first', about: 'Lob at every chance and make them run back.', shout: 'Lob them! Over the top!' },
  targetOne: { label: 'Target one opponent', about: 'As many balls as possible to the same player.', shout: 'Everything on that one!' },
  playMiddle: { label: 'Play the middle', about: 'Between the two of them, and let them sort it out.', shout: 'Down the middle!' },
  slowDown: { label: 'Slow it down', about: 'High, soft and patient. Take the pace away.', shout: 'Slow it down, no rush!' },
  protectPartner: { label: 'Protect my partner', about: 'Stand closer together and steer the ball away from the weaker half.', shout: 'Stay together! Help each other!' },
};

/** Plans that a pair with somebody of this style likes to choose. */
export const STYLE_TACTICS: Record<Style, readonly Tactic[]> = {
  wall: ['slowDown', 'lobFirst'],
  netHunter: ['netEarly', 'balanced'],
  lobber: ['lobFirst', 'slowDown'],
  bomber: ['netEarly', 'balanced'],
  exTennis: ['balanced', 'targetOne'],
  counterpuncher: ['playMiddle', 'balanced'],
  magician: ['playMiddle', 'targetOne'],
  allRounder: ['balanced', 'targetOne'],
};
