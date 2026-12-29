"""
How different people walk and stand, out of recordings: python3 tools/bodies/manners.py <100STYLE>

Needs numpy and scipy. Writes src/view/manners.ts; src/view/manner.ts says who gets what. The legs of everybody come from moves.bin. What is here goes on
top of that: how the hips, the back and the arms of somebody who walks like this differ from those of the same person when they walk like anybody, at
every moment of a left and a right step. An average of a minute or two of walking, so nothing in it is there by chance.
"""
import sys
from pathlib import Path

import numpy as np

from moves import FINE, STYLE, body, bvh

OUT = Path(__file__).resolve().parents[2] / 'src/view/manners.ts'
"""What it is called in the game, and in the recordings."""
WALKS = {'proud': 'Proud', 'swagger': 'SwingShoulders', 'cool': 'Strutting', 'heavy': 'Heavyset', 'stiff': 'Stiff', 'weary': 'Depressed', 'wide': 'LegsApart'}
PARTS = 12
"""Hips up, their turn, the turn of the chest, the back forward and to the side, and the left arm. The right arm does the same half a round later."""
HIP, LEFT, RIGHT = slice(3, 8), slice(8, 14), slice(14, 20)
FLIP = np.array([1, -1, -1, 1, -1], float)
ARM = np.array([-1, 1, 1, -1, 1, 1], float)


def take(folder, cuts, style, kind):
    row = next(r for r in cuts if r[0] == style)
    at, fps = bvh(folder / style / f'{style}_{kind}.bvh')
    a, b = (int(float(row[cuts[0].index(kind + e)])) for e in ('_START', '_STOP'))
    return body({j + s: at[side + name][a:b] / 100 for j, name in STYLE.items() for s, side in (('L', 'Left'), ('R', 'Right'))}, fps)


def rounds(rows, ups):
    """One round of a walk, from the moment that the left foot comes down. Seen in a mirror it begins with the right one."""
    all_ = []
    for foot, near, far, side, arm in ((0, LEFT, RIGHT, np.ones(5), np.ones(6)), (1, RIGHT, LEFT, FLIP, ARM)):
        downs = [b for _, b in ups[foot] if b < len(rows)]
        for a, b in zip(downs, downs[1:]):
            if not 0.6 * FINE < b - a < 2.6 * FINE:
                continue
            at = np.linspace(a, b, PARTS, endpoint=False)
            see = lambda c: np.stack([np.interp(at, np.arange(a, b + 1), rows[a:b + 1, k]) for k in range(c.start, c.stop)], 1)
            one = np.concatenate([see(HIP) * side, see(near) * arm], 1)
            other = np.roll(see(far) * arm * ARM, PARTS // 2, 0)
            all_.append((one, other))
    # Both arms count as much, or a hand that is always in one place would be on one side only.
    one = np.median([a for a, _ in all_], 0)
    one[:, 5:] = (one[:, 5:] + np.median([b for _, b in all_], 0)) / 2
    return one, len(all_)


def stands(rows):
    mean = np.median(rows, 0)
    return np.concatenate([[mean[3], 0, 0, mean[6], 0], (mean[LEFT] + mean[RIGHT] * ARM) / 2])


def main():
    folder = Path(sys.argv[1])
    cuts = [line.split(',') for line in (folder / 'Frame_Cuts.csv').read_text().strip().split('\n')]
    usual, _ = rounds(*take(folder, cuts, 'Neutral', 'FW'))
    still = stands(take(folder, cuts, 'Neutral', 'ID')[0])
    out = []
    for name, style in WALKS.items():
        walk, n = rounds(*take(folder, cuts, style, 'FW'))
        walk, stand = walk - usual, stands(take(folder, cuts, style, 'ID')[0]) - still
        print(name, n, 'rounds; pitch', walk[:, 3].mean().round(2), 'twist', np.ptp(walk[:, 2]).round(2), 'arm', np.ptp(walk[:, 10]).round(2), 'stands', stand.round(2))
        text = lambda r: '[' + ', '.join(f'{x:.3f}'.rstrip('0').rstrip('.').replace('-0', '0') if abs(x) < 5e-4 else f'{x:.3f}'.rstrip('0').rstrip('.') for x in r) + ']'
        out.append(f'  {name}: {{\n    stand: {text(stand)},\n    walk: [\n' + ''.join(f'      {text(r)},\n' for r in walk) + '    ],\n  },')
    OUT.write_text('/** How different people walk and stand, from recordings. Made by `tools/bodies/manners.py`: don\'t change it by hand. `manner.ts` says what is in it. */\n'
                   "import type { Way } from './manner.ts';\n\nexport type Walks = " + ' | '.join(f"'{k}'" for k in WALKS) + ';\n\nexport const WAYS: Record<Walks, Way> = {\n' + '\n'.join(out) + '\n};\n')


if __name__ == '__main__':
    main()
