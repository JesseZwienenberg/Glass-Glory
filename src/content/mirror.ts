/** Around the special match against The Mirror. The events that lead to it are in `events/rivals.ts`. */
import type { Ending } from '../story/types.ts';
import { club, form, learn, mood, regard, tired, together } from './effects.ts';

/** Who plays next to him. */
export const MIRROR_SECOND = { id: 'mirror-second', name: 'Meindert Stil', style: 'wall', traits: ['wall', 'tame'], side: 'right' } as const;

export const AFTER_MIRROR: Record<'win' | 'closeWin' | 'closeLoss' | 'loss', Ending> = {
  win: {
    line: '{rival} looks at you through the net for a while. "So that is how you beat me," he says. "I should write it down."',
    effects: [regard(0.15), learn('composure', 1), club(0.06), mood('everybody', 0.15), together('mate', 0.08)],
  },
  closeWin: {
    line: 'Two hundred people, one tiebreak, and at the end you both sit on the same bench with the same look. He pays for the drinks. "Next time you do."',
    effects: [regard(0.3), learn('composure', 1.3), club(0.08), mood('everybody', 0.2), together('mate', 0.1), tired(0.05)],
  },
  closeLoss: {
    line: 'You lost to somebody who missed what you would have missed, two balls less often. "Again?" he asks. He means it.',
    effects: [regard(0.3), learn('anticipation', 0.8), learn('composure', 0.5), club(0.05), together('mate', 0.08), tired(0.05)],
  },
  loss: {
    line: '"It was one of my good evenings," says {rival}. "You should have come yesterday." You drive home and know exactly what to train.',
    effects: [regard(0.1), learn('worst', 1.3), form('me', -0.15), together('mate', 0.05)],
  },
};
