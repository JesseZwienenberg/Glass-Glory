"""
Closes the hands: python3 tools/bodies/grip.py <what rocketbox.py wrote>

`bake.py` uses this too. By itself it only writes the hands in src/view/bodies/bodies.bin again, in a few seconds and without the pictures of the library.
Every finger bends until all three of its bones lie against the handle, and the thumb comes around the other side. Measures are in decimetres.
"""
import gzip
import json
import sys
from pathlib import Path

import numpy as np
from scipy.optimize import minimize
from scipy.spatial import cKDTree

BIN = Path(__file__).resolve().parents[2] / 'src/view/bodies/bodies.bin'

"""How many of our metres there are in a decimetre of theirs, for a body of 1.8 m: see `corners` in src/view/figure.ts."""
METRES = 1.8 * 0.955 / 18
"""The same as in src/view/figure.ts and pose.ts: how far into the palm the middle of the handle is (`PALM`), how far it is turned from the way back to the wrist (`HELD`), and how thick it is."""
PALM = 0.025 / METRES
HELD = np.radians(122)
HANDLE = 0.0155 / METRES
"""Half of how thick a finger is at each of its bones, and the thumb."""
FINGER = np.array([0.0085, 0.0045, 0.0035]) / METRES
THUMB = np.array([0.0125, 0.008, 0.0065]) / METRES
"""A hand without anything in it: how far the bones of the fingers and the thumb bend, in radians."""
FIST = ((1.35, 1.55, 0.9), (0.85, 0.5, 0.75))


def unit(v):
    return v / np.maximum(1e-9, np.linalg.norm(v, axis=-1, keepdims=True))


def turn(p, about, axis, angle):
    """Turns points around an axis."""
    q = p - about
    c, s = np.cos(angle), np.sin(angle)
    return about + q * c + np.cross(axis, q) * s + axis * (q @ axis)[..., None] * (1 - c)


class Hand:
    """The bones of one hand, and where a handle goes through it."""

    def __init__(self, bones, side):
        j = lambda n: bones[f'{side} {n}']
        self.side, self.wrist = side, j('Hand')
        self.palm = unit(np.cross(j('Finger1') - self.wrist, j('Finger4') - self.wrist)) * (-1 if side == 'L' else 1)
        self.fingers = []
        for f in range(5):
            heads = [j(f'Finger{f}'), j(f'Finger{f}1'), j(f'Finger{f}2')]
            self.fingers.append(heads + [heads[2] + (heads[2] - heads[1]) * (0.85 if f else 0.95)])
        index, pinky = j('Finger1'), j('Finger4')
        self.at = (index + pinky) / 2 + self.palm * PALM
        self.at = self.at + (self.wrist - self.at) * -0.03
        back = unit(self.wrist - self.at)
        across = index - pinky
        across = unit(across - back * (across @ back))
        """Towards the face of the racket."""
        self.way = back * np.cos(HELD) + across * np.sin(HELD)
        self.along = unit(j('Finger2') - self.wrist)

    def frames(self, f, angles):
        """Around what each bone of a finger turns and how far, and where its joints are then. `angles`: three to bend, and one aside."""
        now, out = self.fingers[f][:], []
        aside = angles[3] if len(angles) > 3 else 0
        for k in range(3):
            along = unit(now[k + 1] - now[k])
            if f:
                steps = ([(self.palm, aside)] if k == 0 else []) + [(unit(np.cross(along, self.palm if k == 0 else bends)), angles[k])]
            elif k == 0:
                # The thumb comes in front of the palm, and then bends around the handle.
                steps = [(self.palm, aside), (self.along * (1 if self.side == 'L' else -1), angles[0])]
            else:
                steps = [(unit(np.cross(along, bends)), angles[k])]
            for axis, angle in steps:
                out.append((k, now[k].copy(), axis, angle))
                now = now[:k + 1] + [turn(h, now[k], axis, angle) for h in now[k + 1:]]
            if k == 0:
                across = np.cross(unit(now[1] - now[0]), self.palm)
                if f == 0:
                    # It bends over the handle, towards the fingers.
                    bends = unit(self.palm * 0.35 + unit(self.fingers[4][0] - self.fingers[1][0]))
                else:
                    a = steps[-1]
                    bends = turn(self.palm, np.zeros(3), a[0], a[1])
            elif f:
                a = steps[-1]
                bends = turn(bends, np.zeros(3), a[0], a[1])
        return out, now

    def off(self, p):
        """How far points are from the middle of the handle."""
        q = p - self.at
        return np.linalg.norm(q - np.outer(q @ self.way, self.way), axis=1)

    def around(self):
        """How far every bone bends to lie against the handle."""
        t = np.array([0.15, 0.4, 0.65, 0.9])[:, None]
        on = lambda now: np.concatenate([now[k] + (now[k + 1] - now[k]) * t for k in range(3)])
        angles, tips = [None] * 5, []
        for f in (4, 3, 2, 1):
            room = HANDLE + np.repeat(FINGER, 4) * (0.88 if f == 4 else 1)
            weigh = np.array([0.2, 0.5, 1, 1] + [1] * 8)

            def cost(a):
                _, now = self.frames(f, a)
                d = (self.off(on(now)) - room) * METRES * 100
                # Nothing goes through the handle, and no finger through the one beside it.
                gap = (np.linalg.norm(on(now)[:, None] - tips[-1][None], axis=2).min(1) - 0.0145 / METRES) * METRES * 100 if tips else np.zeros(1)
                return (weigh * np.where(d < 0, 6, 1) * d ** 2).sum() + 0.15 * (a[1] - a[0] - 0.2) ** 2 + 0.1 * (a[2] - 0.7 * a[1]) ** 2 + 12 * a[3] ** 2 + 2 * (np.minimum(0, gap) ** 2).sum()
            best = min((minimize(cost, s, method='L-BFGS-B', bounds=[(0, 1.6), (0, 1.9), (0, 1.35), (-0.2, 0.2)]) for s in ([0.6, 1.1, 0.8, 0], [1.0, 1.4, 0.8, 0], [0.3, 0.6, 0.8, 0], [0.1, 0.4, 0.5, 0], [0.5, 0.3, 0.3, 0])), key=lambda r: r.fun)
            angles[f] = best.x
            tips.append(on(self.frames(f, best.x)[1]))
        fingers = np.concatenate(tips)
        room = HANDLE + np.repeat(THUMB, 4)
        weigh = np.array([0, 0, 0.1, 0.4, 0.8, 1, 1, 1, 1, 1, 1, 1])
        goal = self.at + self.way * 0.012 / METRES + self.palm * (HANDLE + THUMB[2])

        def cost(a):
            _, now = self.frames(0, a)
            p = on(now)
            d = (self.off(p) - room) * METRES * 100
            gap = (np.linalg.norm(p[6:, None] - fingers[None], axis=2).min(1) - 0.019 / METRES) * METRES * 100
            far = (now[3] - goal) * METRES * 100
            return (weigh * np.where(d < 0, 6, 0.6) * d ** 2).sum() + 5 * (np.minimum(0, gap) ** 2).sum() + 0.5 * (far ** 2).sum() + 0.4 * (np.minimum(0, a[1:3] - 0.15) ** 2).sum()
        best = min((minimize(cost, s, method='L-BFGS-B', bounds=[(-0.3, 1.6), (-0.1, 1.0), (-0.1, 1.3), (-0.7, 0.7)]) for s in ([0.7, 0.3, 0.5, 0], [1.1, 0.5, 0.7, 0.3], [0.4, 0.2, 0.3, -0.3])), key=lambda r: r.fun)
        angles[0] = best.x
        return angles


def close_hand(who, pos, side, handle=True):
    """Where corners of the arms go when this hand closes: around the handle of a racket, or without anything in it."""
    hand = Hand(who.bones, side)
    angles = hand.around() if handle else [list(FIST[1])] + [[a * (0.92 + 0.04 * f) for a in FIST[0]] for f in range(1, 5)]
    raw = who.raw[cKDTree(who.pos).query(pos)[1]]
    out = pos.copy()
    for f in range(5):
        frames, now = hand.frames(f, angles[f])
        if handle:
            print(side, f, np.degrees(angles[f]).round(), 'mm from the handle', ((hand.off(np.array(now[1:])) - HANDLE) * METRES * 1000).round(1))
        for k, b in enumerate([f'Finger{f}', f'Finger{f}1', f'Finger{f}2']):
            w = raw[:, who.groups.index(f'{side} {b}')]
            hit = w > 0
            q = pos[hit]
            for bone, about, axis, angle in frames:
                if bone <= k:
                    q = turn(q, about, axis, angle)
            out[hit] += (q - pos[hit]) * w[hit][:, None]
    return out


def packed(d, first, put):
    """How far every corner goes, as it is in the file."""
    m = np.abs(d).max()
    hit = np.nonzero(np.abs(d).max(1) > m / 254)[0]
    a, b = int(hit.min()), int(hit.max()) + 1
    return {'from': first + a, 'n': b - a, 'at': put(np.round(d[a:b] / m * 127).astype('i1')), 'size': float(m)}


def main(folder):
    from bake import MAN, WOMAN, Somebody, upright
    file = gzip.decompress(BIN.read_bytes())
    long = int.from_bytes(file[:4], 'little')
    head, data = json.loads(file[4:4 + long]), file[4 + long:]
    fresh = {}
    for sex, of in (('man', MAN), ('woman', WOMAN)):
        body = head['bodies'][sex]
        who = Somebody(folder, of['shirt'], None if sex == 'man' else upright)
        at, size = body['pos']
        arms = body['parts']['arms']
        pos = (np.frombuffer(data, '<i2', 3 * body['n'], at).reshape(-1, 3) * size / 32767)[arms['at']:arms['at'] + arms['n']]
        weld = np.frombuffer(data, '<u2', body['n'], body['weld'])[arms['at']:arms['at'] + arms['n']]
        _, weld = np.unique(weld, return_inverse=True)
        for what, handle in (('grips', True), ('fists', False)):
            for s in 'LR':
                d = close_hand(who, pos, s, handle) - pos
                # Along a seam every corner is there twice.
                d = (np.stack([np.bincount(weld, c) for c in d.T], 1) / np.bincount(weld)[:, None])[weld]
                fresh[sex, what, s] = (d, arms['at'])
    blobs, size = [], 0

    def put(a):
        nonlocal size
        b = a.tobytes()
        b += b'\0' * (-len(b) % 4)
        blobs.append(b)
        size += len(b)
        return size - len(b)
    # Everything else as it is, without the hands that were there.
    for sex, body in head['bodies'].items():
        kinds = {'uv': ('<u2', 2), 'bone': ('u1', 4), 'weight': ('u1', 4), 'fade': ('u1', 1), 'light': ('u1', 1), 'weld': ('<u2', 1)}
        n = body['n']
        old = lambda kind, count, at: np.frombuffer(data, kind, count, at)
        body['pos'][0] = put(old('<i2', 3 * n, body['pos'][0]))
        for what in ('grips', 'fists'):
            body[what] = {s: packed(*fresh[sex, what, s], put) for s in 'LR'}
        for m in body['moods'].values():
            m['at'] = put(old('i1', 3 * m['n'], m['at']))
        for k, (kind, each) in kinds.items():
            body[k] = put(old(kind, each * n, body[k]))
        for k in ('tri', 'few', 'crowd'):
            body[k] = put(old('<u2', max(sum(p[k]) for p in body['parts'].values()), body[k]))
    text = json.dumps(head, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    BIN.write_bytes(gzip.compress(len(text).to_bytes(4, 'little') + text + b''.join(blobs), 9, mtime=0))
    print(BIN.stat().st_size)


if __name__ == '__main__':
    main(Path(sys.argv[1]))
