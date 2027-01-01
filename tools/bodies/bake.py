"""
Makes the players: python3 tools/bodies/bake.py <folder of microsoft-rocketbox> <what rocketbox.py wrote>

Needs numpy, scipy, pillow, meshoptimizer, trimesh and embreex. Writes src/view/bodies/ (see SOURCE.txt there). What is in the files and how they
are used: src/view/bodies.ts. Measures are in decimetres: x to the left of the body, y up, z forward.
"""
import gzip
import json
import sys
from pathlib import Path

import meshoptimizer
import numpy as np
import trimesh
from PIL import Image
from scipy.spatial import cKDTree

import pictures
from people import FACES, MAN, MOODS, REST, WOMAN

OUT = Path(__file__).resolve().parents[2] / 'src/view/bodies'

BONES = ['pelvis', 'spine', 'chest', 'neck', 'head', 'racket'] + [b + s for s in 'LR' for b in (
    'clav', 'armA', 'armB', 'foreA', 'foreB', 'hand', 'thigh', 'shin', 'foot', 'toe')] + ['eyeL', 'eyeR', 'lids', 'jaw']
"""Which of their bones goes with which of ours. Whatever is not here belongs to the head."""
OURS = {
    'Pelvis': 'pelvis', 'Spine': 'spine', 'Spine2': 'chest', 'Neck': 'neck', 'LEye': 'eyeL', 'REye': 'eyeR', 'LEyeBlinkTop': 'lids', 'REyeBlinkTop': 'lids',
    'MJaw': 'jaw', 'MBottomLip': 'jaw', 'MTongue': 'jaw', 'LMouthBottom': 'jaw', 'RMouthBottom': 'jaw',
    **{f'{s} {a}': b + s for s in 'LR' for a, b in {'Clavicle': 'clav', 'UpperArm': 'armA', 'Forearm': 'foreA', 'Hand': 'hand', 'Thigh': 'thigh', 'Calf': 'shin', 'Foot': 'foot', 'Toe0': 'toe'}.items()},
    **{f'{s} Finger{f}{k}': 'hand' + s for s in 'LR' for f in range(5) for k in ('', '1', '2')},
}
JOINTS = {
    'pelvis': 'Pelvis', 'spine': 'Spine', 'chest': 'Spine1', 'neck': 'Neck', 'head': 'Head', 'eyeL': 'LEye', 'eyeR': 'REye', 'jaw': 'MJaw',
    **{a + s: f'{s} {b}' for s in 'LR' for a, b in {
        'clav': 'Clavicle', 'shoulder': 'UpperArm', 'elbow': 'Forearm', 'wrist': 'Hand', 'index': 'Finger1', 'middle': 'Finger2', 'pinky': 'Finger4',
        'hip': 'Thigh', 'knee': 'Calf', 'ankle': 'Foot', 'ball': 'Toe0'}.items()},
}

"""What kind of stuff a part is made of: tells the game which colour it gets."""
STUFF = ['skin', 'sock', 'shirt', 'shorts', 'shoe', 'head']
"""On a head: loose hair, an eye, what is in the mouth, and from 0 to 200 how much of the skin of the body there is instead of the picture."""
LOOSE, EYE, MOUTH = 255, 250, 240


def unit(v):
    return v / np.maximum(1e-9, np.linalg.norm(v, axis=-1, keepdims=True))


def smooth01(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


def turn(p, about, axis, angle):
    """Turns points around an axis."""
    q = p - about
    c, s = np.cos(angle), np.sin(angle)
    return about + q * c + np.cross(axis, q) * s + axis * (q @ axis)[..., None] * (1 - c)


class Somebody:
    """A person from the library, with our bones and standing straight."""

    def __init__(self, folder, name, straight=None):
        d = np.load(folder / f'{name}.npz')
        self.name, self.tri, self.uv, self.of, self.stuff = name, d['tri'], d['uv'], d['of'], d['stuff'].tolist()
        self.bones = dict(zip(d['bones'].tolist(), d['at']))
        self.groups, self.raw = d['groups'].tolist(), d['w']
        self.pos = d['pos']
        w = np.zeros((len(self.pos), len(BONES)))
        for i, g in enumerate(self.groups):
            if g == 'Spine1':
                w[:, BONES.index('spine')] += 0.5 * self.raw[:, i]
                w[:, BONES.index('chest')] += 0.5 * self.raw[:, i]
            else:
                w[:, BONES.index(OURS.get(g, 'head'))] += self.raw[:, i]
        # A few corners in the library don't belong to any bone: they go along with the nearest one that does.
        lost = w.sum(1) < 1e-6
        if lost.any():
            w[lost] = w[~lost][cKDTree(self.pos[~lost]).query(self.pos[lost])[1]]
        w /= w.sum(1, keepdims=True)
        # The arms are cut in two halves that twist one after the other.
        for s in 'LR':
            for bone, a, b in (('arm', 'UpperArm', 'Forearm'), ('fore', 'Forearm', 'Hand')):
                p, q = self.bones[f'{s} {a}'], self.bones[f'{s} {b}']
                t = (self.pos - p) @ (q - p) / ((q - p) @ (q - p))
                k = smooth01((t - 0.12) / 0.76)
                i, j = BONES.index(f'{bone}A{s}'), BONES.index(f'{bone}B{s}')
                w[:, j] = w[:, i] * k
                w[:, i] *= 1 - k
        self.w = w
        if straight:
            move = straight(self.bones)
            self.pos = move(self.pos, w)
            for n in self.bones:
                self.bones[n] = move(self.bones[n][None], None, n)[0]


def upright(bones):
    """The women in the library lean back with their hips to the front. This puts knees, hips and neck above each other."""
    hip, neck, ankle = bones['L Thigh'], bones['Neck'], bones['L Foot']
    shoulder = bones['L UpperArm'][1]

    def shift(y):
        up = smooth01((y - hip[1]) / (neck[1] - hip[1])) * (hip[2] - neck[2]) * 0.8
        down = np.clip((hip[1] - y) / (hip[1] - ankle[1]), 0, 1) ** 0.8 * (hip[2] - ankle[2]) * 0.8
        return up + down

    arms = [BONES.index(b + s) for s in 'LR' for b in ('armA', 'armB', 'foreA', 'foreB', 'hand')]

    def move(p, w, name=None):
        arm = w[:, arms].sum(1) if w is not None else np.array([1.0 if any(k in name for k in ('UpperArm', 'Forearm', 'Hand', 'Finger')) else 0.0])
        out = p.copy()
        out[:, 2] += shift(p[:, 1]) * (1 - arm) + shift(np.array([shoulder])) * arm
        return out
    return move


class Part:
    """A piece of a player."""

    def __init__(self, stuff, pos, uv, w, tri, fade=None, fingers=None):
        self.stuff, self.pos, self.uv, self.w, self.tri = stuff, pos, uv, w, tri
        self.fade = np.zeros(len(pos)) if fade is None else fade
        self.moods = None

    def stack(self):
        return np.concatenate([self.pos, self.uv, self.w, self.fade[:, None]], 1)

    def unstack(self, a, tri):
        used, back = np.unique(tri, return_inverse=True)
        a = a[used]
        self.pos, self.uv, self.w, self.fade = a[:, :3], a[:, 3:5], a[:, 5:-1], a[:, -1]
        self.tri = back.reshape(-1, 3)
        return self

    def copy(self):
        return Part(self.stuff, self.pos.copy(), self.uv.copy(), self.w.copy(), self.tri.copy(), self.fade.copy())

    def cut(self, side):
        """Throws away what lies where `side` (a number per corner) is negative, and cuts the triangles on the edge in two."""
        a = self.stack()
        rows, made, out = [a], {}, []
        n = len(a)

        def edge(i, j):
            nonlocal n
            key = (min(i, j), max(i, j))
            if key not in made:
                t = side[key[0]] / (side[key[0]] - side[key[1]])
                rows.append((a[key[0]] * (1 - t) + a[key[1]] * t)[None])
                made[key] = n
                n += 1
            return made[key]

        for t in self.tri:
            poly = []
            for i, j in zip(t, np.roll(t, -1)):
                if side[i] >= 0:
                    poly.append(i)
                if (side[i] >= 0) != (side[j] >= 0):
                    poly.append(edge(i, j))
            out += [(poly[0], poly[k], poly[k + 1]) for k in range(1, len(poly) - 1)]
        return self.unstack(np.concatenate(rows), np.array(out))

    def simplify(self, to, error=0.2, edges=False):
        """At most this many triangles, with the corners that are left where they were. `edges` keeps every corner of an open edge."""
        idx = self.tri.astype(np.uint32).ravel()
        out = np.zeros_like(idx)
        n = meshoptimizer.simplify(out, idx, self.pos.astype(np.float32).copy(), target_index_count=3 * to, target_error=error, options=meshoptimizer.SIMPLIFY_LOCK_BORDER if edges else 0)
        return out[:n].reshape(-1, 3).astype(np.int64)


def take(who, stuff, tris, uv, w=None):
    """The triangles of somebody that `tris` says, with places on our picture."""
    t, u = who.tri[tris], uv(who.uv[tris].reshape(-1, 2))
    key, back = np.unique(np.concatenate([t.reshape(-1, 1), u.round(6)], 1), axis=0, return_inverse=True)
    v = key[:, 0].astype(int)
    return Part(stuff, who.pos[v], key[:, 1:], who.w[v], back.reshape(-1, 3))


def area(who, name):
    """Which triangles of somebody's body lie in this area of the picture, for both sides of the body: everything that hangs together there."""
    _, (u0, v0, u1, v1), both, _, _ = pictures.AREAS[name]
    body = np.nonzero(who.of == who.stuff.index('body'))[0]
    uv = who.uv[body]
    flat = np.concatenate([uv, np.zeros_like(uv[..., :1])], 2).reshape(-1, 3)
    piece = pieces(np.arange(len(flat)).reshape(-1, 3), flat, 4)
    out = np.zeros(len(who.of), bool)
    for k in np.unique(piece):
        mine = uv[piece == k].reshape(-1, 2)
        if both and mine[:, 0].mean() > 0.5:
            mine = mine * [-1, 1] + [1, 0]
        (a, b), (c, d) = mine.min(0), mine.max(0)
        out[body[piece == k]] = a > u0 and b > v0 and c < u1 and d < v1
    return out


def join(*parts):
    n = np.cumsum([0] + [len(p.pos) for p in parts])
    cat = lambda k: np.concatenate([getattr(p, k) for p in parts])
    return Part(parts[0].stuff, cat('pos'), cat('uv'), cat('w'), np.concatenate([p.tri + k for p, k in zip(parts, n)]), cat('fade'))


def cutout(who, stuff, *names):
    return join(*[take(who, stuff, area(who, n), pictures.inside(n)) for n in names])


def rim(tri, pos):
    """The open edges: pairs of corners. Corners in the same place count as one."""
    _, same = np.unique(pos.round(3), axis=0, return_inverse=True)
    same = same.ravel()
    e = np.concatenate([tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]])
    k = np.sort(same[e], 1)
    _, first, count = np.unique(k, axis=0, return_index=True, return_counts=True)
    return e[first[count == 1]]


def pieces(tri, pos, digits=3):
    """The number of the loose piece that every triangle belongs to."""
    _, same = np.unique(pos.round(digits), axis=0, return_inverse=True)
    t = same.ravel()[tri]
    label = np.arange(t.max() + 1)
    while True:
        old = label.copy()
        low = label[t].min(1)
        for k in range(3):
            np.minimum.at(label, t[:, k], low)
        label = label[label]
        if (label == old).all():
            return label[t[:, 0]]


def away(p, a, b):
    """Shortest distance from every point to a set of line pieces."""
    d = b - a
    best = np.full(len(p), 9.0)
    for i in range(len(a)):
        t = np.clip(((p - a[i]) @ d[i]) / max(1e-9, d[i] @ d[i]), 0, 1)
        best = np.minimum(best, np.linalg.norm(p - a[i] - t[:, None] * d[i], axis=1))
    return best


def faces_out(pos, tri):
    """Which way every corner looks. Corners in the same place look the same way."""
    _, same = np.unique(pos.round(3), axis=0, return_inverse=True)
    same = same.ravel()
    f = np.cross(pos[tri[:, 1]] - pos[tri[:, 0]], pos[tri[:, 2]] - pos[tri[:, 0]])
    sum_ = np.zeros((same.max() + 1, 3))
    for k in range(3):
        np.add.at(sum_, same[tri[:, k]], f)
    return unit(sum_)[same]


def outside(part, others, margin, where=None, rounds=4):
    """Pushes a piece of clothing out until it is `margin` outside of what is under it."""
    spots, ways = [], []
    for o in others:
        n = faces_out(o.pos, o.tri)
        for k in (np.eye(3), (1 - np.eye(3)) / 2, np.full((1, 3), 1 / 3)):
            for row in np.atleast_2d(k):
                spots.append(np.einsum('k,nkc->nc', row, o.pos[o.tri]))
                ways.append(unit(np.einsum('k,nkc->nc', row, n[o.tri])))
    spots, ways = np.concatenate(spots), np.concatenate(ways)
    tree = cKDTree(spots)
    _, same = np.unique(part.pos.round(3), axis=0, return_inverse=True)
    same = same.ravel()
    much = np.bincount(same)
    e = np.concatenate([part.tri[:, [0, 1]], part.tri[:, [1, 2]], part.tri[:, [2, 0]]])
    a, b = same[e[:, 0]], same[e[:, 1]]
    start = part.pos.copy()
    for r in range(rounds):
        far, i = tree.query(part.pos, k=6)
        d = np.einsum('nkc,nkc->nk', part.pos[:, None] - spots[i], ways[i])
        need = np.where(far < 1.2, margin - d, 0).max(1).clip(0)
        way = unit(np.einsum('nk,nkc->nc', 1 / (far + 0.05), ways[i]))
        if where is not None:
            need = need * where
        move = np.stack([np.bincount(same, c) for c in (way * need[:, None]).T], 1) / much[:, None]
        # The corners around it go along for a part, or a dent would be left between them.
        for _ in range(2):
            near = np.zeros_like(move)
            count = np.zeros(len(move))
            for p, q in ((a, b), (b, a)):
                np.add.at(near, p, move[q])
                np.add.at(count, p, 1)
            near /= np.maximum(1, count)[:, None]
            move = np.where((np.linalg.norm(near, axis=1) > np.linalg.norm(move, axis=1))[:, None], 0.5 * near + 0.5 * move, move)
        part.pos = part.pos + move[same]
    return np.linalg.norm(part.pos - start, axis=1).max()


def close_hand(who, part, side, curls, thumb):
    """Where the corners of a part go when this hand closes around a handle."""
    j = lambda n: who.bones[f'{side} {n}']
    find = cKDTree(who.pos)
    of = find.query(part.pos)[1]
    raw = who.raw[of]
    wrist = j('Hand')
    palm = unit(np.cross(j('Finger1') - wrist, j('Finger4') - wrist)) * (-1 if side == 'L' else 1)
    out = part.pos.copy()
    for f in range(5):
        bones = [f'Finger{f}', f'Finger{f}1', f'Finger{f}2']
        heads = [j(b) for b in bones]
        heads.append(heads[2] + (heads[2] - heads[1]) * 0.8)
        now, frames = heads[:], []
        for k in range(3):
            along = unit(now[k + 1] - now[k])
            if f:
                axis, angle = unit(np.cross(along, palm)), curls[k] * (0.9 + 0.05 * f)
            elif k == 0:
                # The thumb comes in front of the palm, and then bends around the grip.
                axis, angle = unit(j('Finger2') - wrist) * (1 if side == 'L' else -1), thumb[0]
            else:
                axis, angle = unit(np.cross(along, unit(palm * 0.45 + unit(j('Finger4') - j('Finger1'))))), thumb[k]
            frames.append((now[k].copy(), axis, angle))
            now = now[:k + 1] + [turn(h, now[k], axis, angle) for h in now[k + 1:]]
        for k, b in enumerate(bones):
            w = raw[:, who.groups.index(f'{side} {b}')]
            hit = w > 0
            q = part.pos[hit]
            for about, axis, angle in frames[:k + 1]:
                q = turn(q, about, axis, angle)
            out[hit] += (q - part.pos[hit]) * w[hit][:, None]
    return out


def head_of(who, bones, shirt, joints, low=None):
    """The head of somebody with the hair and the eyes, and a rim of skin that goes on under the collar. `low` is where the neck ends at the latest."""
    main = who.of == who.stuff.index('head')
    has_loose = 'opacity' in who.stuff
    wide = 1.5 if has_loose else 1.0
    sheet = lambda uv: np.stack([uv[:, 0] / wide, 1 - uv[:, 1]], 1)
    tris = np.nonzero(main)[0]
    piece = pieces(who.tri[tris], who.pos)
    eye = np.isin(piece, [k for k in np.unique(piece) if np.abs(who.uv[tris][piece == k].reshape(-1, 2).mean(0) - [0.265, 0.07]).max() < 0.03])
    parts = []
    # No earrings and necklaces: only the head itself.
    size = {k: (piece == k).sum() for k in np.unique(piece)}
    skin = take(who, 'head', tris[piece == max(size, key=size.get)], sheet)
    if low is not None:
        skin = skin.cut(skin.pos[:, 1] - low)
    # The lowest open edge is where the neck ends.
    edges = rim(skin.tri, skin.pos)
    low_ = lambda p, less: p[:, 1] < bones['Head'][1] - np.where(p[:, 2] < -0.1, -0.1, less)
    edges = edges[low_(skin.pos[edges].mean(1), 0.25)]
    d = away(skin.pos, skin.pos[edges[:, 0]], skin.pos[edges[:, 1]])
    skin.fade = 200 * (1 - smooth01((d - 0.04) / 0.42)) * low_(skin.pos, 0.2)
    wide_, high, middle = opening(shirt, joints)
    tuck(skin, wide_, high, middle, bones['Head'][1])
    # From where the neck ends the skin goes on to under the collar, so nobody looks into a shirt.
    ring = np.unique(edges)
    a = skin.stack()
    p = skin.pos[ring]
    r = np.hypot(p[:, 0], p[:, 2] - middle)
    to = np.maximum(wide_(p) + 0.11, r + 0.05)
    down = np.minimum(high(p) - 0.35, p[:, 1] - 0.12)
    _, near = cKDTree(shirt.pos).query(p + (high(p) - p[:, 1])[:, None] * [0, 1, 0], k=6)
    cloth = shirt.w[near].mean(1)
    # Whatever else goes along with the corners of a head stays where it is there.
    cloth = np.pad(cloth, ((0, 0), (0, skin.w.shape[1] - cloth.shape[1])))
    new, rows = {}, [a]
    above = p[:, 1] > high(p) - 0.06
    for k, (t, fall) in enumerate(((0.5, 0.62), (1, 1))):
        row = a[ring].copy()
        out, low_ = r + (to - r) * t, p[:, 1] + (down - p[:, 1]) * fall
        if k == 0:
            # First straight down to the collar, where the neck ends above it.
            out = np.where(above, np.minimum(np.maximum(r, wide_(p) - 0.3), wide_(p) - 0.07), out)
            low_ = np.where(above, high(p) - 0.03, low_)
        s = out / np.maximum(r, 0.1)
        row[:, 0] = p[:, 0] * s
        row[:, 1] = low_
        row[:, 2] = middle + (p[:, 2] - middle) * s
        row[:, 5:-1] = row[:, 5:-1] * (1 - t) + cloth * t
        row[:, -1] = 200
        rows.append(row)
        for q, c in enumerate(ring):
            new[(c, k)] = len(a) + k * len(ring) + q
    more = []
    for p0, q0 in edges:
        line = [(p0, q0), (new[(p0, 0)], new[(q0, 0)]), (new[(p0, 1)], new[(q0, 1)])]
        for (a0, b0), (a1, b1) in zip(line, line[1:]):
            more += [(b0, a0, a1), (b0, a1, b1)]
    skin = skin.unstack(np.concatenate(rows), np.concatenate([skin.tri, np.array(more)]))
    # The teeth, and what is around them. Nothing of it shows until the lips part.
    u, v = skin.uv.T * [[wide], [1]]
    inside = (u < 0.17) & (v > 0.695)
    skin.fade[inside] = MOUTH
    # Where the lips meet there is a dark line on the photo, and it would go along with both of them when they part: they take the picture from
    # a little above and below it.
    d, twin = cKDTree(skin.pos[inside]).query(skin.pos)
    lip = ~inside & (d < 1e-4)
    skin.uv[lip, 1] += np.where(u[inside][twin[lip]] < 0.07, -0.004, 0.004)
    parts.append(skin)
    eyes = take(who, 'head', tris[eye], sheet)
    eyes.fade[:] = EYE
    parts.append(eyes)
    if has_loose:
        loose = take(who, 'head', np.nonzero(who.of == who.stuff.index('opacity'))[0], lambda uv: np.stack([(1 + uv[:, 0] * 0.5) / wide, 1 - uv[:, 1]], 1))
        loose.fade[:] = LOOSE
        # In the library a lock of hair is there twice, once for each side. The game draws both sides of one.
        _, same = np.unique(loose.pos.round(3), axis=0, return_inverse=True)
        _, once = np.unique(np.sort(same.ravel()[loose.tri], 1), axis=0, return_index=True)
        loose.unstack(loose.stack(), loose.tri[np.sort(once)])
        parts.append(loose)
    whole = join(*parts)
    whole.solid = len(parts[0].tri)
    return whole


def with_moods(folder, who, face, make, at=None):
    """A head as `make` cuts it out of somebody, with the face that they have at rest, and in `moods` how far every corner goes for each mood.
    `at` is where everything was before the head got another shape, when that isn't the same on both sides."""
    at = who.pos if at is None else at
    ways = np.load(folder / f"{face['who']}-moods.npz")
    # Some expressions of the library go further on one side, and that makes a smirk of a smile: both sides get the middle of the two.
    # The lips touch: which way a corner looks tells the one from the other.
    a, b, c = (at[who.tri[:, i]] for i in range(3))
    looks = np.zeros_like(at)
    for i in range(3):
        np.add.at(looks, who.tri[:, i], np.cross(b - a, c - a))
    d, twin = cKDTree(np.hstack([at, 0.1 * unit(looks)])).query(np.hstack([at, 0.1 * unit(looks)]) * [-1, 1, 1, -1, 1, 1])
    even = lambda go: np.where(d[:, None] < 0.06, (go + go[twin] * [-1, 1, 1]) / 2, go)
    of = lambda mix: even(sum(much * ways[k] for k, much in mix.items()))
    rest = of({**REST, **face.get('rest', {})})
    # Whoever smiles more at rest has less to go: a full smile is as wide for everybody.
    ways_ = [of({**MOODS[k], **face.get(k, {})}) - (rest - of(REST) if k == 'joy' else 0) for k in MOODS]
    if face.get('smile'):
        # Somebody whose own smile was measured.
        ways_[0] = even(face['smile'](rest, ways_[0]))
    bones = who.w.shape[1]
    # As if they were bones, so that they go along with every cut.
    who.w = np.concatenate([who.w, rest, *ways_], 1)
    part = make()
    part.w, more = part.w[:, :bones], part.w[:, bones:]
    part.pos = part.pos + more[:, :3]
    part.moods = more[:, 3:]
    return part


def paint(part, size, value, over=3):
    """Draws a number per corner on our picture, and a little outside of every triangle."""
    w, h = size
    k = value.shape[1]
    out = np.full((h, w, k), np.nan, np.float32)
    p = part.uv * [w, h] - 0.5
    for t in part.tri:
        q = p[t]
        x0, y0 = np.maximum(0, np.floor(q.min(0)).astype(int) - over)
        x1, y1 = np.minimum([w - 1, h - 1], np.ceil(q.max(0)).astype(int) + over)
        if x1 < x0 or y1 < y0:
            continue
        m = np.array([[q[0, 0] - q[2, 0], q[1, 0] - q[2, 0]], [q[0, 1] - q[2, 1], q[1, 1] - q[2, 1]]])
        det = np.linalg.det(m)
        if abs(det) < 1e-6:
            continue
        gx, gy = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
        inv = np.linalg.inv(m)
        a = inv[0, 0] * (gx - q[2, 0]) + inv[0, 1] * (gy - q[2, 1])
        b = inv[1, 0] * (gx - q[2, 0]) + inv[1, 1] * (gy - q[2, 1])
        c = 1 - a - b
        got = a[..., None] * value[t[0]] + b[..., None] * value[t[1]] + c[..., None] * value[t[2]]
        there = out[y0:y1 + 1, x0:x1 + 1]
        real = (a >= -1e-3) & (b >= -1e-3) & (c >= -1e-3)
        slack = over / max(1.0, np.sqrt(abs(det)))
        close = (a >= -slack) & (b >= -slack) & (c >= -slack) & np.isnan(there[..., 0])
        there[real | close] = got[real | close]
    return out


def rounder(part):
    """Four triangles for every one, with the new corners on the curve between the old ones."""
    n = faces_out(part.pos, part.tri)
    a = part.stack()
    e = np.concatenate([part.tri[:, [0, 1]], part.tri[:, [1, 2]], part.tri[:, [2, 0]]])
    pairs, back = np.unique(np.sort(e, 1), axis=0, return_inverse=True)
    i, j = pairs.T
    half = (a[i] + a[j]) / 2
    middle = half[:, :3]
    flat = lambda k: middle - ((middle - a[k, :3]) * n[k]).sum(1, keepdims=True) * n[k]
    half[:, :3] = middle + 0.8 * ((flat(i) + flat(j)) / 2 - middle)
    m = back.reshape(3, -1).T + len(a)
    t = part.tri
    tri = np.concatenate([np.stack([t[:, 0], m[:, 0], m[:, 2]], 1), np.stack([m[:, 0], t[:, 1], m[:, 1]], 1), np.stack([m[:, 2], m[:, 1], t[:, 2]], 1), m])
    return part.unstack(np.concatenate([a, half]), tri)


def collar(shirt, joints):
    """The corners of the opening for the neck, and which edges they make."""
    edges = rim(shirt.tri, shirt.pos)
    middle = shirt.pos[edges].mean(1)
    return edges[(middle[:, 1] > joints['shoulderL'][1] - 1.6) & (np.abs(middle[:, 0]) < 1.3) & (np.hypot(middle[:, 0], middle[:, 2]) < 1.5)]


def opening(shirt, joints):
    """Where the collar is, seen from the middle of the neck: how far away and how high for any point, and that middle."""
    loop = shirt.pos[np.unique(collar(shirt, joints))]
    middle = loop[:, 2].mean()
    way = lambda p: np.arctan2(p[:, 0], p[:, 2] - middle)
    order = np.argsort(way(loop))
    angles = way(loop)[order]
    wide = lambda p: np.interp(way(p), angles, np.hypot(loop[:, 0], loop[:, 2] - middle)[order], period=2 * np.pi)
    high = lambda p: np.interp(way(p), angles, loop[order, 1], period=2 * np.pi)
    return wide, high, middle


def tuck(skin, wide, high, middle, top=99):
    """Below the collar the skin stays under the shirt."""
    r = np.hypot(skin.pos[:, 0], skin.pos[:, 2] - middle)
    under = high(skin.pos) - skin.pos[:, 1]
    most = wide(skin.pos) + 0.3 * under - 0.07 + 0.7 * np.maximum(0, -under)
    fit = np.where((under > -0.1) & (skin.pos[:, 1] < top), np.minimum(1, most / np.maximum(r, 0.1)), 1)
    skin.pos[:, 0] *= fit
    skin.pos[:, 2] = middle + (skin.pos[:, 2] - middle) * fit


def neckline(shirt, joints):
    """A sports shirt closes higher than what the woman in the library wears: its collar goes up over the chest, and the front along with it."""
    ring = np.unique(collar(shirt, joints))
    p = shirt.pos[ring]
    middle = 0.04
    way = np.arctan2(p[:, 0], p[:, 2] - middle)
    goal = np.stack([0.78 * np.sin(way), 14.72 - 0.74 * ((1 + np.cos(way)) / 2) ** 2, middle + 0.69 * np.cos(way)], 1)
    move = goal - p
    far = np.linalg.norm(shirt.pos[:, None] - p[None], axis=2)
    w = np.exp(-(far / 0.35) ** 2) + 1e-9 / (far + 0.01) ** 2
    share = smooth01(1 - far.min(1) / 1.9) * smooth01((1.85 - np.abs(shirt.pos[:, 0])) / 0.8)
    share[ring] = 1
    pull = (w[..., None] * move[None]).sum(1) / w.sum(1, keepdims=True)
    pull[ring] = move
    shirt.pos = shirt.pos + pull * share[:, None]
    near = smooth01(1 - far.min(1) / 0.8)
    near[ring] = 0
    return near


def skirt(shorts_, joints):
    """Pleats around the hips, over tight shorts."""
    n, rows = 64, 10
    hip, waist = joints['hipL'][1], shorts_.pos[:, 1].max() - 0.15
    low = hip - 2.5
    src = shorts_.pos
    pos, w, uv = [], [], []
    a = np.linspace(0, 2 * np.pi, n + 1)
    x0, y0, wide_, high = pictures.SKIRT
    for r in range(rows):
        t = r / (rows - 1)
        y = waist + (low - waist) * t
        near = np.abs(src[:, 1] - min(waist, max(y, hip - 0.35))) < 0.45
        q = src[near]
        c = np.array([0, (q[:, 2].max() + q[:, 2].min()) / 2])
        ang = np.arctan2(q[:, 2] - c[1], q[:, 0])
        rad = np.hypot(q[:, 0], q[:, 2] - c[1])
        far = np.abs(np.angle(np.exp(1j * (ang[None] - a[:-1, None]))))
        got = np.array([rad[f <= max(0.35, np.sort(f)[2])].max() for f in far])
        got = np.real(np.fft.ifft(np.fft.fft(got) * np.exp(-(np.fft.fftfreq(n, 1 / n) / 4) ** 2)))
        got = np.append(got, got[0])
        down = max(0, (hip - 0.2 - y) / 2)
        # Tight as far as the shirt hangs over it, and then wider.
        wide = np.clip((hip - 0.3 - y) / (hip - 0.3 - low), 0, 1)
        got = got * (1 + 0.32 * wide ** 1.2) + 0.04 + 0.11 * wide ** 0.8 * np.cos(a * 16) + 0.05 * down - 0.3 * np.clip((y - hip + 0.1) / 0.6, 0, 1)
        ring = np.stack([np.cos(a) * got, np.full(n + 1, y), c[1] + np.sin(a) * got], 1)
        pos.append(ring)
        # It moves like the shorts would at the same place, evenly around the body, so a leg that comes up takes it along.
        row = np.stack([shorts_.w[np.argsort(np.linalg.norm(src - p, axis=1))[:10]].mean(0) for p in ring[:-1]])
        row = np.real(np.fft.ifft(np.fft.fft(row, axis=0) * np.exp(-(np.fft.fftfreq(n, 1 / n) / 5) ** 2)[:, None], axis=0)).clip(0)
        row = np.append(row, row[:1], 0)
        w.append(row / row.sum(1, keepdims=True))
        uv.append(np.stack([(x0 + 1 + (wide_ - 2) * a / (2 * np.pi)) / pictures.SIZE[0], np.full(n + 1, (y0 + 2 + (high - 4) * t) / pictures.SIZE[1])], 1))
    tri = []
    for r in range(rows - 1):
        for i in range(n):
            q = [r * (n + 1) + i, r * (n + 1) + i + 1, (r + 1) * (n + 1) + i, (r + 1) * (n + 1) + i + 1]
            tri += [(q[0], q[1], q[2]), (q[1], q[3], q[2])]
    return Part('shorts', np.concatenate(pos), np.concatenate(uv), np.concatenate(w), np.array(tri))


def plain(part):
    """Without anything on it."""
    x, y, w, h = pictures.PLAIN
    part.uv = np.tile([(x + w / 2) / pictures.SIZE[0], (y + h / 2) / pictures.SIZE[1]], (len(part.uv), 1))
    return part


def dress(folder, sex):
    man = sex == 'man'
    of = MAN if man else WOMAN
    get = lambda name: Somebody(folder, name, None if man else upright)
    top, bare = get(of['shirt']), get(of['bare'])
    low = Somebody(folder, MAN['legs'])
    bones = top.bones
    joints = {k: bones[b].copy() for k, b in JOINTS.items()}
    # The rig has the ball of the foot on the floor.
    for s in 'LR':
        joints['ball' + s][1] = 0.32
    joints['crown'] = np.array([0, 18.0 if man else 17.15, 0])
    hip, knee, ankle = joints['hipL'], joints['kneeL'], joints['ankleL']

    parts = {}
    legs_up = cutout(bare, 'skin', 'w-leg') if not man else None
    if man:
        # Without the hem that is folded inwards.
        v = top.uv.mean(1)[:, 1]
        parts['shirt'] = join(take(top, 'shirt', area(top, 'm-shirt') & (v > 0.166) & (v < 0.912), pictures.inside('m-shirt')), cutout(top, 'shirt', 'm-sleeve'))
        parts['arms'] = cutout(top, 'skin', 'm-arm')
        parts['shorts'] = cutout(low, 'shorts', 'shorts')
        parts['legs'] = cutout(low, 'skin', 'm-leg')
        # The same legs as far as the hips, for under a skirt.
        legs_up = cutout(bare, 'skin', 'm-bare')
        parts['socks'] = cutout(low, 'sock', 'sock')
        parts['shoes'] = cutout(low, 'shoe', 'shoe', 'sole')
    else:
        parts['shirt'] = cutout(top, 'shirt', 'w-back', 'w-front')
        # What is under it: the chest as far as it shows, and the neck of the same person.
        bust = cutout(top, 'skin', 'w-chest')
        chest = join(bust, take(top, 'skin', (top.of == top.stuff.index('head')) & (top.pos[top.tri].mean(1)[:, 1] < 14.9), lambda uv: uv))
        near = neckline(parts['shirt'], joints)
        print('collar out', outside(parts['shirt'], [chest], 0.06, near))
        tuck(bust, *opening(parts['shirt'], joints))
        parts['bust'] = bust.cut(bust.pos[:, 1] - 13.6)
        parts['arms'] = cutout(top, 'skin', 'w-arm', 'w-hand')
        parts['legs'] = legs_up.copy()
        theirs = {k: low.bones[b] for k, b in JOINTS.items()}
        shorts = cutout(low, 'shorts', 'shorts')
        y = shorts.pos[:, 1]
        t = theirs['hipL'][1] - y
        shorts.pos[:, 1] = hip[1] - np.where(t > 1.15, 1.15 + (t - 1.15) * 0.58, t)
        shorts.pos[:, 0] *= 0.95
        shorts.pos[:, 2] += legs_up.pos[np.abs(legs_up.pos[:, 1] - hip[1]) < 1][:, 2].mean() - shorts.pos[np.abs(shorts.pos[:, 1] - hip[1]) < 1][:, 2].mean()
        print('shorts out', outside(shorts, [legs_up], 0.1))
        parts['shorts'] = shorts
        for name, stuff, areas in (('socks', 'sock', ['sock']), ('shoes', 'shoe', ['shoe', 'sole'])):
            p = cutout(low, stuff, *areas)
            for s, sign in (('L', 1), ('R', -1)):
                mine = np.sign(p.pos[:, 0]) == sign
                p.pos[mine] = (p.pos[mine] - theirs['ankle' + s] * [1, 0, 1]) * [0.92, 0.98, 0.92] + joints['ankle' + s] * [1, 0, 1]
            parts[name] = p
        print('socks out', outside(parts['socks'], [legs_up], 0.05))

    # Tight shorts under a skirt, a hand shorter than it is: the skin of the leg, a little thicker.
    hem = hip[1] - 1.8 if not man else 6.7
    under = legs_up.copy()
    under.stuff = 'shorts'
    under.pos = under.pos + faces_out(under.pos, under.tri) * 0.05
    parts['under'] = plain(under.cut(under.pos[:, 1] - hem))
    parts['legs'] = parts['legs'].cut((hem + 0.35 if not man else 99) - parts['legs'].pos[:, 1])

    shirt = parts['shirt']
    parts['skirt'] = skirt(parts['shorts'], joints)
    waist = hip[1] + 1.6
    print('shirt out', outside(shirt, [parts['shorts'], parts['skirt']], 0.09, smooth01((waist - shirt.pos[:, 1]) / 1.0)))
    # The end of the shirt goes along with what is below it.
    for i in np.nonzero(shirt.pos[:, 1] < hip[1] + 0.9)[0]:
        near = np.argsort(np.linalg.norm(parts['shorts'].pos - shirt.pos[i], axis=1))[:8]
        t = 0.8 * smooth01((hip[1] + 0.9 - shirt.pos[i, 1]) / 1.3)
        shirt.w[i] = shirt.w[i] * (1 - t) + parts['shorts'].w[near].mean(0) * t
    # Under the shirt there is nothing: it would only come through when somebody moves.
    hang = shirt.pos[:, 1].min() + 0.75
    for name in ('shorts', 'under', 'skirt'):
        parts[name] = parts[name].cut(hang - parts[name].pos[:, 1])

    for name in ('shirt', 'shorts'):
        parts[name] = rounder(parts[name])

    # And no arms in the sleeves.
    down = unit(joints['elbowL'] - joints['shoulderL'])
    along = lambda p: (p * np.where(p[:, :1] < 0, [-1, 1, 1], [1, 1, 1]) - joints['shoulderL']) @ down
    end = along(parts['shirt'].pos[np.abs(parts['shirt'].pos[:, 0]) > 2.2]).max()
    parts['arms'] = parts['arms'].cut(along(parts['arms'].pos) - end + 1.1)

    fist = ((1.05, 1.25, 0.8), (0.75, 0.35, 0.65))
    grips = {s: close_hand(top, parts['arms'], s, *fist) - parts['arms'].pos for s in 'LR'}
    return parts, joints, grips, get


def borders(parts, joints, man):
    """How far every place on the picture is from the end of a sleeve or a skirt (from 0 up to a half) and from the collar (from 1 down)."""
    w, h = pictures.SIZE
    out = np.full((h, w), 0.5, np.float32)
    for (shirt, bust), j, is_man in zip(parts, joints, man):
        at = paint(shirt, pictures.SIZE, shirt.pos)
        ok = ~np.isnan(at[..., 0])
        p = at[ok]
        mirror = lambda q: q * [1, 1, 1] * np.where(q[:, :1] < 0, [-1, 1, 1], [1, 1, 1])
        shoulder, elbow = j['shoulderL'], j['elbowL']
        down = unit(elbow - shoulder)
        along = lambda q: (mirror(q) - shoulder) @ down
        on_sleeve = lambda q: np.abs(q[:, 0]) > (2.35 if is_man else 2.0)
        end = along(shirt.pos[on_sleeve(shirt.pos)]).max()
        sleeve = np.where(on_sleeve(p), np.clip(end - along(p), 0, 0.5), 0.5)
        edges = rim(shirt.tri, shirt.pos)
        middle = shirt.pos[edges].mean(1)
        neck = (middle[:, 1] > j['shoulderL'][1] - (0.2 if is_man else 1.6)) & (np.abs(middle[:, 0]) < 1.3)
        ring = np.clip(away(p, shirt.pos[edges[neck, 0]], shirt.pos[edges[neck, 1]]), 0, 0.5)
        out[ok] = np.where(ring < 0.5, 1 - ring, sleeve)
    x, y, ww, hh = pictures.SKIRT
    out[y:y + hh, x:x + ww] = np.clip(np.linspace(3.5, 0, hh), 0, 0.5)[:, None]
    return out


"""Triangles that are left in a mirror and in a shadow, and of whoever watches from the side. Without a number: all of them, and none."""
FEW = {'head': 420, 'arms': 300, 'legs': 90, 'shirt': 260, 'shorts': 90, 'under': 0, 'skirt': 120, 'shoes': 110, 'socks': 24}
CROWD = {'head': 230, 'arms': 90, 'hands': 60, 'legs': 80, 'shirt': 180, 'bust': 16, 'under': 40, 'shoes': 60, 'socks': 24}


def shade(pos, tri):
    """How much light reaches every corner of what is worn together."""
    ray = trimesh.ray.ray_pyembree.RayMeshIntersector(trimesh.Trimesh(pos, tri, process=False))
    rnd = np.random.default_rng(1)
    dirs = unit(rnd.normal(size=(128, 3)))

    def light(p):
        nor = faces_out(p.pos, p.tri)
        got, total = np.zeros(len(p.pos)), np.zeros(len(p.pos))
        for d in dirs:
            c = nor @ d
            on = c > 0.05
            # More light comes from above than from below.
            much = c * (0.65 + 0.35 * d[1])
            hit = np.zeros(len(p.pos), bool)
            hit[on] = ray.intersects_any(p.pos[on] + nor[on] * 0.03 + d * 0.01, np.repeat(d[None], on.sum(), 0))
            got += np.where(on & ~hit, much, 0)
            total += np.where(on, much, 0)
        return np.clip(got / np.maximum(1e-6, total), 0, 1)
    return light


def main(library, folder):
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / 'faces').mkdir(exist_ok=True)
    draw = '--same-pictures' not in sys.argv
    blobs, at = [], 0

    def put(a, kind):
        nonlocal at
        b = np.ascontiguousarray(a.astype(kind)).tobytes()
        b += b'\0' * (-len(b) % 4)
        blobs.append(b)
        at += len(b)
        return at - len(b)

    head = {'bones': BONES, 'stuff': STUFF, 'bodies': {}, 'faces': {}}
    whole = {}
    sheets = {}
    for sex in ('man', 'woman'):
        parts, joints, grips, get = dress(folder, sex)
        whole[sex] = (parts, joints, grips)
        for key, face in FACES.items():
            if (key[0] == 'm') != (sex == 'man'):
                continue
            who = get(face['who'])
            part = parts[f'head-{key}'] = with_moods(folder, who, face, lambda: head_of(who, who.bones, parts['shirt'], joints, 14.55 if sex == 'man' else None))
            eyes = (joints['eyeL'] + joints['eyeR']) / 2
            flat = part.copy()
            wide = 1.5 if 'opacity' in who.stuff else 1.0
            flat.uv = flat.uv * [wide, 1]
            keep = part.fade[part.tri].max(1) <= 200
            flat.tri = part.tri[keep]
            info = head['faces'][key] = {k: v for k, v in face.items() if k != 'who'}
            if draw:
                where = paint(flat, (pictures.HEAD, pictures.HEAD), flat.pos - eyes, over=4)
                x, y = where[..., 0], where[..., 1]
                row, col = np.mgrid[0:pictures.HEAD, 0:pictures.HEAD] / pictures.HEAD
                what = np.where(np.isnan(x), 0, np.where((row > 0.6) & (y > -1.2) & (col < 0.35), 4, np.where((row > 0.6) & ((y > -1.2) | (where[..., 2] < -1.3)), 2, 1)))
                picture, bump, more = pictures.head(library, key, (np.nan_to_num(where, nan=9), what))
                info.update(more)
                pictures.save(picture, OUT / f'faces/{key}.webp', OUT / f'faces/{key}-hair.webp', 72, 70)
                Image.fromarray(bump).save(OUT / f'faces/{key}-folds.webp', quality=64, method=6)
                sheets[key] = picture
                print(key, info, *((OUT / f'faces/{key}{k}.webp').stat().st_size for k in ('', '-hair', '-folds')), flush=True)
    if draw:
        band = borders([(whole[s][0]['shirt'], whole[s][0].get('bust')) for s in whole], [whole[s][1] for s in whole], [s == 'man' for s in whole])
        pictures.bodies(library, band, OUT)
        head['crowd'] = pictures.crowd(sheets, OUT)
        (folder / 'faces.json').write_text(json.dumps({'faces': head['faces'], 'crowd': head['crowd']}))
    else:
        old = json.loads((folder / 'faces.json').read_text())
        head['faces'], head['crowd'] = old['faces'], old['crowd']

    for sex, (parts, joints, grips) in whole.items():
        first = next(k for k in parts if k.startswith('head-'))
        worn = ['shirt', 'arms', 'shorts', 'legs', 'socks', 'shoes', first] + (['bust'] if 'bust' in parts else [])
        dressed = shade(*(lambda p: (p.pos, p.tri))(join(*[parts[k] for k in worn])))
        rows, idx, small, watch, ranges, n = [], [], [], [], {}, 0
        for name, part in parts.items():
            is_head = name.startswith('head-')
            light = shade(*(lambda p: (p.pos, p.tri))(join(part, parts['shirt'])))(part) if is_head else dressed(part)
            if part.stuff == 'shirt':
                light = 0.4 + 0.6 * light
            if is_head:
                # Hair lets light through, also where one lock lies over another.
                sheet = np.asarray(Image.open(OUT / f'faces/{name[5:]}-hair.webp').convert('L'), np.float32) / 255
                x, y = [np.clip((part.uv[:, i] * sheet.shape[1 - i]).astype(int), 0, sheet.shape[1 - i] - 1) for i in (0, 1)]
                light = light + (0.5 - 0.5 * light) * np.where(part.fade > 0, 0, sheet[y, x])
                light = np.where(part.fade == EYE, np.maximum(light, 0.72), np.where(part.fade == LOOSE, 0.55 + 0.45 * light, light))
                light = np.where(part.fade == MOUTH, 0.1, light)
                # The pictures have the shadows around the eyes already.
                eyes = (joints['eyeL'] + joints['eyeR']) / 2
                off = (part.pos - eyes) / [0.75, 0.45, 0.8]
                front = (part.fade < 200) * smooth01(1.6 - np.linalg.norm(off, axis=1))
                light = 1 - (1 - light) * (1 - 0.55 * front)
            kind = 'head' if is_head else name
            # Few triangles: no loose hair and no eyes on a head, and nothing of what is in the mouth.
            solid = part.tri
            if is_head:
                uv = part.uv[part.tri].mean(1) * [1.5 if head['faces'][name[5:]]['wide'] > 1 else 1, 1]
                solid = part.tri[(part.fade[part.tri].max(1) <= 200) & ~((uv[:, 0] < 0.36) & (uv[:, 1] > 0.6) & (part.pos[part.tri].mean(1)[:, 2] > -0.5 + joints['head'][2]) & (part.pos[part.tri].mean(1)[:, 1] > joints['head'][1]))]
            less = lambda t, to, edges=False: Part(part.stuff, part.pos, part.uv, part.w, t).simplify(to, 1.0, edges) if to else np.zeros((0, 3), int)
            tiny = less(solid, FEW.get(kind, 0))
            if name == 'arms':
                # A sleeve ends at the wrist, so nothing goes from the arm to the hand.
                hand = part.w[:, [BONES.index('handL'), BONES.index('handR')]].sum(1)[part.tri].min(1) > 0.5
                least = np.concatenate([less(part.tri[~hand], CROWD['arms'], True), less(part.tri[hand], CROWD['hands'], True)])
            else:
                least = less(solid, CROWD.get(kind, 0))
            rows.append({'pos': part.pos, 'uv': part.uv, 'w': part.w, 'fade': part.fade, 'light': light, 'moods': part.moods if is_head else np.zeros((len(part.pos), 3 * len(MOODS)))})
            ranges[name] = {'stuff': STUFF.index(part.stuff), 'at': n, 'n': len(part.pos), 'tri': [sum(map(len, idx)) * 3, len(part.tri) * 3],
                            'few': [sum(map(len, small)) * 3, len(tiny) * 3], 'crowd': [sum(map(len, watch)) * 3, len(least) * 3]}
            idx.append(part.tri + n)
            small.append(tiny + n)
            watch.append(least + n)
            n += len(part.pos)
            print(sex, name, len(part.tri), len(tiny), len(least), len(part.pos), flush=True)
        cat = lambda k: np.concatenate([r[k] for r in rows])
        pos, w = cat('pos'), cat('w')
        place = np.concatenate([np.full(len(r['uv']), i) for i, r in enumerate(rows)])
        _, weld = np.unique(np.concatenate([pos.round(3), place[:, None]], 1), axis=0, return_inverse=True)
        weld = weld.ravel()
        # Along a seam every corner is there twice. Both have to go exactly the same way, or light gets through.
        total = np.bincount(weld)[:, None]
        same = lambda v: (np.stack([np.bincount(weld, c) for c in v.T], 1) / total)[weld]
        w, pos, moods = same(w), same(pos), same(cat('moods'))
        order = np.argsort(-w, 1, kind='stable')[:, :4]
        four = np.take_along_axis(w, order, 1)
        four = np.round(four / four.sum(1, keepdims=True) * 255)
        four[:, 0] += 255 - four.sum(1)
        body = {'n': n, 'parts': ranges, 'joints': {k: np.round(v, 4).tolist() for k, v in joints.items()}, 'grips': {}}
        size = np.abs(pos).max()
        body['pos'] = [put(np.round(pos / size * 32767), '<i2'), float(size)]
        first = ranges['arms']['at']
        for s, d in grips.items():
            m = np.abs(d).max()
            hit = np.nonzero(np.abs(d).max(1) > m / 254)[0]
            a, b = int(hit.min()), int(hit.max()) + 1
            body['grips'][s] = {'from': first + a, 'n': b - a, 'at': put(np.round(d[a:b] / m * 127), 'i1'), 'size': float(m)}
        # The heads are the last parts, and only they have moods.
        start = min(r['at'] for k, r in ranges.items() if k.startswith('head-'))
        body['moods'] = {}
        for i, name in enumerate(MOODS):
            d = moods[start:, 3 * i:3 * i + 3]
            m = np.abs(d).max()
            body['moods'][name] = {'from': start, 'n': len(d), 'at': put(np.round(d / m * 127), 'i1'), 'size': float(m)}
        body['uv'] = put(np.clip(np.round(cat('uv') * 65535), 0, 65535), '<u2')
        body['bone'] = put(order, 'u1')
        body['weight'] = put(four, 'u1')
        body['fade'] = put(np.round(cat('fade')), 'u1')
        body['light'] = put(np.round(cat('light') * 255), 'u1')
        body['weld'] = put(weld, '<u2')
        # The shape of a head without hair, for whatever goes around it.
        skull = Somebody(folder, (MAN if sex == 'man' else WOMAN)['skull'], None if sex == 'man' else upright)
        only = take(skull, 'head', skull.of == skull.stuff.index('head'), lambda uv: uv)
        eye = joints['eyeL'][1]
        body['skull'] = np.round(np.unique(only.pos[(only.pos[:, 1] > eye - 0.3) & (only.uv[:, 1] > 0.4)].round(2), axis=0), 2).ravel().tolist()
        body['tri'] = put(np.concatenate(idx), '<u2')
        body['few'] = put(np.concatenate(small), '<u2')
        body['crowd'] = put(np.concatenate(watch), '<u2')
        head['bodies'][sex] = body
        print(sex, n, 'corners', at, 'bytes')
    text = json.dumps(head, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    (OUT / 'bodies.bin').write_bytes(gzip.compress(len(text).to_bytes(4, 'little') + text + b''.join(blobs), 9, mtime=0))
    print((OUT / 'bodies.bin').stat().st_size)


if __name__ == '__main__':
    main(Path(sys.argv[1]), Path(sys.argv[2]))
