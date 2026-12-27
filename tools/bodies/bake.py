"""
Makes the players: python3 tools/bodies/bake.py <folder of ara3d-data/assets>

Needs numpy, pillow, meshoptimizer, trimesh and embreex. Writes src/view/bodies/ (see SOURCE.txt there). What is in the file and how it is
used: src/view/bodies.ts.
"""
import copy
import gzip
import json
import sys
from pathlib import Path

import meshoptimizer
import numpy as np
import trimesh

import pictures
from makehuman import SKIN, VERTS, MakeHuman, Proxy, quads

OUT = Path(__file__).resolve().parents[2] / 'src/view/bodies'

BONES = ['pelvis', 'spine', 'chest', 'neck', 'head', 'racket'] + [b + s for s in 'LR' for b in (
    'clav', 'armA', 'armB', 'foreA', 'foreB', 'hand', 'thigh', 'shin', 'foot', 'toe')]
"""Which of the 163 bones goes with which of ours. Whatever is not here belongs to the head."""
OURS = {
    'root': 'pelvis', 'pelvis': 'pelvis', 'spine05': 'pelvis', 'spine04': 'spine', 'spine03': 'spine', 'spine02': 'chest', 'spine01': 'chest', 'breast': 'chest',
    'neck01': 'neck', 'neck02': 'neck', 'clavicle': 'clav', 'shoulder01': 'clav', 'upperarm01': 'armA', 'upperarm02': 'armB', 'lowerarm01': 'foreA', 'lowerarm02': 'foreB',
    'wrist': 'hand', 'metacarpal': 'hand', 'finger': 'hand', 'upperleg01': 'thigh', 'upperleg02': 'thigh', 'lowerleg01': 'shin', 'lowerleg02': 'shin', 'foot': 'foot', 'toe': 'toe',
}
JOINTS = {
    'hip': 'upperleg01.{}____head', 'knee': 'lowerleg01.{}____head', 'ankle': 'foot.{}____head', 'ball': 'toe2-1.{}____head',
    'clav': 'clavicle.{}____head', 'shoulder': 'upperarm01.{}____head', 'elbow': 'lowerarm01.{}____head', 'wrist': 'wrist.{}____head',
    'index': 'finger2-1.{}____head', 'middle': 'finger3-1.{}____head', 'pinky': 'finger5-1.{}____head',
}
MIDDLE = {'pelvis': 'spine05____head', 'spine': 'spine04____head', 'chest': 'spine02____head', 'neck': 'neck01____head', 'head': 'neck03____head'}

"""What kind of stuff a corner belongs to: tells the game which colour it gets."""
STUFF = ['skin', 'sock', 'shirt', 'shorts', 'shoe', 'eye', 'hair']


def unit(v):
    return v / np.maximum(1e-9, np.linalg.norm(v, axis=-1, keepdims=True))


def turn(p, about, axis, angle):
    """Turns points around an axis."""
    q = p - about
    c, s = np.cos(angle), np.sin(angle)
    return about + q * c + np.cross(axis, q) * s + axis * (q @ axis)[..., None] * (1 - c)


class Hands:
    """Bends the fingers, with the weights that MakeHuman gives them."""

    def __init__(self, mh, names, w):
        self.mh, self.names, self.w = mh, names, w

    def chain(self, side, f):
        return [f'finger{f}-{k}.{side}' for k in (1, 2, 3)]

    def bend(self, p, side, curls, thumb):
        mh = self.mh
        j = lambda n: mh.joint(p, n)
        wrist = j(f'wrist.{side}____head')
        palm = unit(np.cross(j(f'finger2-1.{side}____head') - wrist, j(f'finger5-1.{side}____head') - wrist)) * (-1 if side == 'L' else 1)
        out = p.copy()
        for f in range(1, 6):
            bones = self.chain(side, f)
            heads = [j(b + '____head') for b in bones] + [j(bones[2] + '____tail')]
            now = heads[:]
            frames = []
            for k in range(3):
                along = unit(now[k + 1] - now[k])
                if f > 1:
                    axis, angle = unit(np.cross(along, palm)), curls[k] * (0.92 + 0.05 * f)
                elif k == 0:
                    # The thumb comes in front of the palm, and then bends around the grip.
                    axis, angle = unit(j(f'finger3-1.{side}____head') - wrist) * (1 if side == 'L' else -1), thumb[0]
                else:
                    axis, angle = unit(np.cross(along, unit(palm * 0.45 + unit(j(f'finger5-1.{side}____head') - j(f'finger2-1.{side}____head'))))), thumb[k]
                frames.append((now[k].copy(), axis, angle))
                now = now[:k + 1] + [turn(h, now[k], axis, angle) for h in now[k + 1:]]
            # Every bone goes along with the ones before it.
            for k, b in enumerate(bones):
                w = self.w[:, self.names.index(b)]
                hit = w > 0
                q = p[hit]
                for about, axis, angle in frames[:k + 1]:
                    q = turn(q, about, axis, angle)
                out[hit] += (q - p[hit]) * w[hit][:, None]
        return out


class Part:
    """A piece of a player: in every shape, `pos[shape][corner]`."""

    def __init__(self, name, stuff, pos, uv, w, tri, bump=None, band=None):
        self.name, self.stuff, self.pos, self.uv, self.w, self.tri = name, stuff, pos, uv, w, tri
        n = pos.shape[1]
        self.bump = np.full((n, 2), pictures.PLAIN) if bump is None else bump
        self.band = np.full(n, 0.5) if band is None else band

    def stack(self):
        k, n, _ = self.pos.shape
        return np.concatenate([self.pos.transpose(1, 0, 2).reshape(n, -1), self.uv, self.bump, self.w, self.band[:, None]], 1)

    def unstack(self, a, tri):
        k = self.pos.shape[0]
        n = len(a)
        used, back = np.unique(tri, return_inverse=True)
        a = a[used]
        self.pos = a[:, :3 * k].reshape(len(a), k, 3).transpose(1, 0, 2)
        o = 3 * k
        self.uv, self.bump, self.w, self.band = a[:, o:o + 2], a[:, o + 2:o + 4], a[:, o + 4:-1], a[:, -1]
        self.tri = back.reshape(-1, 3)
        return self

    def keep(self, tri):
        return self.unstack(self.stack(), self.tri[tri])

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

    def simplify(self, to, error=0.2, rough=False, edges=False):
        """At most this many triangles, with the corners that are left where they were. `rough` also joins loose pieces, and `edges` keeps every
        corner of an open edge."""
        p = self.pos[0].astype(np.float32).copy()
        idx = self.tri.astype(np.uint32).ravel()
        out = np.zeros_like(idx)
        if rough:
            n = meshoptimizer.simplify_sloppy(out, idx, p, target_index_count=3 * to, target_error=error)
        else:
            n = meshoptimizer.simplify(out, idx, p, target_index_count=3 * to, target_error=error, options=meshoptimizer.SIMPLIFY_LOCK_BORDER if edges else 0)
        return out[:n].reshape(-1, 3).astype(np.int64)


def loops(tri, pos):
    """How far every corner is from an open edge, and which edges those are: pairs of corners. Corners in the same place count as one."""
    _, same = np.unique(pos.round(4), axis=0, return_inverse=True)
    same = same.ravel()
    e = np.sort(np.concatenate([tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]]), 1)
    k = np.sort(same[e], 1)
    _, first, count = np.unique(k, axis=0, return_index=True, return_counts=True)
    return e[first[count == 1]]


def away(p, a, b):
    """Shortest distance from every point to a set of line pieces."""
    d = b - a
    best = np.full(len(p), 9.0)
    for i in range(len(a)):
        t = np.clip(((p - a[i]) @ d[i]) / max(1e-9, d[i] @ d[i]), 0, 1)
        best = np.minimum(best, np.linalg.norm(p - a[i] - t[:, None] * d[i], axis=1))
    return best


def shapes(mh, sex):
    """The body as it is, and everything that can be added to it. A shape is what changes at 1."""
    man = sex == 'male'
    usual = dict(muscle=0.72 if man else 0.62, weight=0.5 if man else 0.48, prop=0.6)
    make = lambda **k: mh.human(sex, **{**usual, **k})
    base = make()
    both = lambda n, v: {f'{s}-{n}': v for s in 'lr'}
    add = {
        'light': make(weight=0.0) - base,
        'heavy': make(weight=1.0) - base,
        'strong': make(muscle=1.0) - base,
        'belly': make(muscle=0.3, weight=1.0, extra={'stomach/stomach-pregnant-incr': 0.45}) - make(weight=1.0),
        'old': make(age='old') - base,
        'african': make(race='african') - base,
        'asian': make(race='asian') - base,
        'wide': make(extra={'torso/torso-vshape-incr': 0.6, 'torso/torso-scale-horiz-incr': 0.6}) - base,
        'jaw': make(extra={'chin/chin-bones-incr': 0.6, 'chin/chin-width-incr': 0.7, 'head/head-square': 0.5, 'chin/chin-prominent-incr': 0.3}) - base,
        'long': make(extra={'head/head-rectangular': 0.5, 'chin/chin-height-incr': 0.6, 'nose/nose-scale-vert-incr': 0.4, 'cheek/' + 'l-cheek-volume-decr': 0.7, 'cheek/' + 'r-cheek-volume-decr': 0.7}) - base,
        'nose': make(extra={'nose/nose-hump-incr': 0.7, 'nose/nose-scale-depth-incr': 0.5, 'nose/nose-point-down': 0.4, 'nose/nose-width2-incr': 0.4}) - base,
        'soft': make(extra={'head/head-round': 0.6, 'cheek/l-cheek-volume-incr': 0.6, 'cheek/r-cheek-volume-incr': 0.6, 'nose/nose-point-up': 0.5, 'chin/chin-height-decr': 0.4}) - base,
    }
    return base, add


def bake(mh, sex):
    names, w = mh.weights()
    to = np.zeros((len(names), len(BONES)))
    for i, n in enumerate(names):
        stem = n.split('.')[0].split('-')[0].rstrip('0123456789') if n.startswith(('finger', 'metacarpal', 'toe')) else n.split('.')[0]
        ours = OURS.get(stem, 'head')
        to[i, BONES.index(ours if ours in BONES else ours + n[-1])] = 1
    bones = w @ to
    hands = Hands(mh, names, w)
    region = mh.base['regions']

    base, add = shapes(mh, sex)
    loose = lambda p: hands.bend(hands.bend(p, 'L', (0.28, 0.4, 0.25), (0.15, 0.1, 0.1)), 'R', (0.28, 0.4, 0.25), (0.15, 0.1, 0.1))
    fist = ((1.05, 1.3, 0.75), (0.75, 0.35, 0.65))
    all_shapes = [loose(base)] + [loose(base + d) for d in add.values()]
    grips = [np.where((base[:, 0] > 0)[:, None] == (s == 'L'), hands.bend(base, s, *fist), all_shapes[0]) for s in 'LR']
    keys = list(add) + ['gripL', 'gripR']
    P = np.stack(all_shapes + grips)
    P[1:] -= P[0]

    # The middle of the hips is x = z = 0, and the floor is under the shoes.
    shoes = Proxy(mh, 'shoes_shoes05')
    floors = [shoes.fit(P[0] + (P[k] if k else 0))[:, 1].min() for k in range(len(P))]
    where = [np.array([0, floors[k], mh.joint(P[0] + (P[k] if k else 0), JOINTS['hip'].format('L'))[2]]) for k in range(len(P))]
    P[0] -= where[0]
    for k in range(1, len(P)):
        P[k] -= where[k] - where[0]
    each = lambda f: np.stack([f(P[0])] + [f(P[0] + P[k]) - f(P[0]) for k in range(1, len(P))])

    joints = {n: each(lambda p: mh.joint(p, j)) for n, j in MIDDLE.items()}
    for n, j in JOINTS.items():
        for s in 'LR':
            joints[n + s] = each(lambda p: mh.joint(p, j.format(s)))
    crown = each(lambda p: np.array([0, p[:SKIN, 1].max(), 0]))
    joints['crown'] = crown

    # --- The skin, as far as it shows ---
    tri, uvi = quads(mh.base)
    uv = mh.base['uvs'].reshape(-1, 2)
    corner = tri.astype(np.int64).ravel() * 100000 + uvi.ravel()
    key, back = np.unique(corner, return_inverse=True)
    vi, ui = key // 100000, key % 100000
    back = back.reshape(-1, 3)
    of = region[vi]
    y0 = P[0][:, 1]
    worn = np.zeros(VERTS, bool)
    worn[Proxy(mh, 'outfit_male_casualsuit06').a['deleteVerts']] = True

    def skin(name, where_, limit=None):
        ok = where_[back].all(1)
        part = Part(name, 'skin', P[:, vi], pictures.skin(uv[ui], sex, name), bones[vi], back[ok])
        part = part.keep(np.arange(len(part.tri)))
        if limit is not None:
            part = part.cut(limit(part.pos[0]))
        return part

    collar = joints['neck'][0][1]
    hem = joints['kneeL'][0][1] + 0.55
    shoulder, elbow = joints['shoulderL'][0], joints['elbowL'][0]
    down = unit(elbow - shoulder)
    ankle = joints['ankleL'][0][1]
    mirror = lambda p: np.abs(p) * [1, 0, 0] + p * [0, 1, 1]
    parts = {
        'head': skin('head', np.isin(of, [0, 1, 2]) & (y0[vi] > collar - 0.9) & ~(worn[vi] & (np.abs(P[0][vi, 0]) > 1.35)), lambda p: p[:, 1] - collar + 0.75 - 0.1 * np.abs(p[:, 0])),
        'arms': skin('arms', np.isin(of, [4, 5]) | ((of == 6)), lambda p: (mirror(p) - shoulder) @ down - 0.95),
    }
    eyes = Proxy(mh, 'eyes_low-poly')

    def worn_part(proxy, name, stuff, tri_ok=None, uvs=None, bumps=None, shape=None):
        t, u = proxy.tri, proxy.uvi
        if tri_ok is not None:
            t, u = t[tri_ok], u[tri_ok]
        key, back = np.unique(t.ravel() * 100000 + u.ravel(), return_inverse=True)
        vi, ui = key // 100000, key % 100000
        fit = (lambda p: shape(proxy.fit(p), p)) if shape else proxy.fit
        q = proxy.uv[ui]
        weights = proxy.carry(bones)[vi]
        return Part(name, stuff, each(fit)[:, vi], uvs(q) if uvs else q, weights, back.reshape(-1, 3), bumps(q) if bumps else None)

    parts['eyes'] = worn_part(eyes, 'eyes', 'eye', uvs=pictures.eyes)
    parts['eyes'].w[:] = 0
    parts['eyes'].w[:, BONES.index('head')] = 1

    # --- The shirt: a loose one, that hangs a little lower and wider than the T-shirt it is made of ---
    suit = Proxy(mh, 'outfit_male_casualsuit06')
    is_shirt = (suit.uv[suit.uvi][:, :, 1].min(1) > 0.6) | (suit.fit(P[0])[suit.tri][:, :, 1].min(1) > joints['chest'][0][1] - 0.5)

    def smooth01(x):
        x = np.clip(x, 0, 1)
        return x * x * (3 - 2 * x)

    def drape(tri_):
        """Pushes cloth away from the body, more where it hangs."""
        def go(q, p):
            n = np.zeros_like(q)
            f = np.cross(q[tri_[:, 1]] - q[tri_[:, 0]], q[tri_[:, 2]] - q[tri_[:, 0]])
            for k in range(3):
                np.add.at(n, tri_[:, k], f)
            n = unit(n)
            hip = mh.joint(p, JOINTS['hip'].format('L'))[1]
            chest = mh.joint(p, MIDDLE['neck'])[1] - 1.2
            low = smooth01((chest - q[:, 1]) / (chest - hip))
            arm = smooth01((np.abs(q[:, 0]) - 2.0) / 0.9) * (q[:, 1] > chest - 1.5)
            out = q + n * (0.03 + 0.17 * low + 0.1 * arm)[:, None] * [1, 0.4, 1]
            out[:, 1] -= (0.75 if sex == 'male' else 0.3) * low ** 1.5
            return out
        return go

    shirt = worn_part(suit, 'shirt', 'shirt', is_shirt, lambda q: np.full((len(q), 2), pictures.WHITE), pictures.cloth, drape(suit.tri[is_shirt]))
    edges = loops(shirt.tri, shirt.pos[0])
    p0 = shirt.pos[0]
    middle = p0[edges].mean(1)
    neck = middle[:, 1] > collar - 0.9
    neck &= np.abs(middle[:, 0]) < 1.6
    # Only the sleeves and the collar have an edge of their own.
    sleeve = ~neck & (np.abs(middle[:, 0]) > 2.0) & (middle[:, 1] > joints['chest'][0][1] - 0.6)
    shirt.band = np.minimum(away(p0, p0[edges[sleeve, 0]], p0[edges[sleeve, 1]]), 0.5)
    ring = np.minimum(away(p0, p0[edges[neck, 0]], p0[edges[neck, 1]]), 0.5)
    shirt.band = np.where(ring < 0.5, 1 - ring, shirt.band)
    parts['shirt'] = shirt

    # --- The shorts: the trousers of the same suit, cut above the knee and made wide ---
    is_legs = ~is_shirt

    def shorts(wide):
        def go(q, p):
            out = q.copy()
            for s in 'LR':
                a, b = mh.joint(p, JOINTS['hip'].format(s)), mh.joint(p, JOINTS['knee'].format(s))
                side = (q[:, 0] > 0) == (s == 'L')
                t = np.clip((a[1] - q[:, 1]) / (a[1] - b[1]), 0, 1)
                axis = a + (b - a) * t[:, None]
                r = q - axis
                r[:, 1] = 0
                out[side] += (unit(r) * (wide * (0.06 + smooth01(t / 0.7)))[:, None])[side]
            # The top is under the shirt, so it is out of the way there.
            n = unit((q - [0, 0, q[:, 2].mean()]) * [1, 0, 1])
            out -= n * (0.3 * smooth01((q[:, 1] - a[1] + 0.1) / 0.6))[:, None]
            return out
        return go

    # Under the shirt there is nothing: it would only come through when somebody moves.
    p0 = shirt.pos[0]
    around = np.arctan2(p0[:, 2], p0[:, 0])
    hang = max(p0[np.abs(np.angle(np.exp(1j * (around - a)))) < 0.3][:, 1].min() for a in np.linspace(0, 2 * np.pi, 24)) + 0.5
    for name, wide, low in (('shorts', 0.36, hem), ('under', 0.03, hem + 0.95)):
        part = worn_part(suit, name, 'shorts', is_legs, lambda q: np.full((len(q), 2), pictures.WHITE), pictures.cloth, shorts(wide))
        part = part.cut(part.pos[0][:, 1] - low)
        parts[name] = part

    # --- The skirt: pleats around the hips, over tight shorts ---
    parts['skirt'] = skirt(parts['shorts'], joints)
    whole = parts['shorts']
    over(parts['shirt'], (parts['shorts'], parts['skirt']), joints['hipL'][0][1] + 2.4)
    # The end of the shirt goes along with the legs below it.
    hip = joints['hipL'][0][1]
    for i in np.nonzero(shirt.pos[0][:, 1] < hip + 0.9)[0]:
        near = np.argsort(np.linalg.norm(whole.pos[0] - shirt.pos[0][i], axis=1))[:8]
        t = 0.8 * smooth01((hip + 0.9 - shirt.pos[0][i, 1]) / 1.3)
        shirt.w[i] = shirt.w[i] * (1 - t) + whole.w[near].mean(0) * t
    # The tight shorts are only seen below the skirt. Higher up they are well inside it, whatever shape somebody has.
    under = parts['under']
    middle_z = under.pos[0][:, 2].mean()
    thin = 1 - 0.22 * smooth01((under.pos[0][:, 1] - hip + 1.7) / 0.9)[:, None]
    under.pos[0] = (under.pos[0] - [0, 0, middle_z]) * np.concatenate([thin, thin * 0 + 1, thin], 1) + [0, 0, middle_z]
    under.pos[1:] *= np.concatenate([thin, thin * 0 + 1, thin], 1)
    for name in ('shorts', 'under', 'skirt'):
        parts[name] = parts[name].cut(hang - parts[name].pos[0][:, 1])

    # --- Shoes with their socks ---
    foot = worn_part(shoes, 'shoes', 'shoe', uvs=pictures.shoes)
    tall = shoes_split(foot)
    parts['shoes'], parts['socks'] = tall
    # The leg goes on just below the top of the sock, and ends inside the tight shorts.
    top = parts['socks'].pos[0][:, 1].max() - 0.3
    parts['legs'] = skin('legs', np.isin(of, [7, 8, 9]), lambda p: np.minimum(hem + 1.2 - p[:, 1], p[:, 1] - top))

    # --- Hair ---
    for name, file in pictures.HAIR.items():
        part = worn_part(Proxy(mh, file), 'hair-' + name, 'hair', uvs=lambda q, n=name: pictures.hair(q, n))
        part.w[:] = 0
        part.w[:, BONES.index('head')] = 1
        if name == 'curls':
            part.pos[0] += (joints['head'][0] + [0, 0.7, 0] - part.pos[0]) * np.array([0.05, 0.05, 0.05])
        parts['hair-' + name] = part
    return parts, joints, keys


def over(shirt, below, high):
    """Makes the shirt hang around what is worn below it, in every shape."""
    k = len(shirt.pos)
    low = np.nonzero(shirt.pos[0][:, 1] < high)[0]
    full = lambda part, i: part.pos[0] + (part.pos[i] if i else 0)
    new = []
    for i in range(k):
        q = full(shirt, i)[low]
        c = np.array([0, q[:, 2].mean()])
        around = lambda p: (np.arctan2(p[:, 2] - c[1], p[:, 0]), np.hypot(p[:, 0], p[:, 2] - c[1]))
        a, rad = around(q)
        need = np.zeros(len(low))
        for part in below:
            b, far = around(full(part, i))
            near = np.exp(-(np.angle(np.exp(1j * (a[:, None] - b[None]))) / 0.2) ** 2 - ((shirt.pos[0][low][:, None, 1] - part.pos[0][None, :, 1]) / 0.35) ** 2)
            need = np.maximum(need, np.where(near > 0.2, far[None], 0).max(1))
        t = np.clip((high - shirt.pos[0][low][:, 1]) / 1.6, 0, 1)
        push = np.maximum(0, need + 0.13 - rad) * t
        # The corners around it go along, or a dent would be left between them.
        d = np.linalg.norm(q[:, None] - q[None], axis=2)
        for wide in (0.4, 0.9, 1.4):
            w = np.exp(-(d / wide) ** 2)
            push = np.maximum(push, (w @ push) / w.sum(1))
        q = q + push[:, None] * np.stack([np.cos(a), 0 * a, np.sin(a)], 1)
        new.append(q)
    shirt.pos[0][low] = new[0]
    for i in range(1, k):
        shirt.pos[i][low] = new[i] - new[0]


def skirt(shorts_, joints):
    n, rows = 64, 10
    k = len(shorts_.pos)
    hip, waist = joints['hipL'][0][1], shorts_.pos[0][:, 1].max() - 0.15
    low = hip - 2.35
    src = shorts_.pos
    pos, w, band = [], [], []
    a = np.linspace(0, 2 * np.pi, n, endpoint=False)
    for r in range(rows):
        t = r / (rows - 1)
        y = waist + (low - waist) * t
        ring = []
        for shape in range(k):
            full = src[0] + (src[shape] if shape else 0)
            near = np.abs(src[0][:, 1] - min(waist, max(y, hip - 0.35))) < 0.45
            q = full[near]
            lift = src[shape][near][:, 1].mean() if shape else 0
            c = np.array([0, q[:, 2].mean()])
            ang = np.arctan2(q[:, 2] - c[1], q[:, 0])
            rad = np.hypot(q[:, 0], q[:, 2] - c[1])
            far = np.abs(np.angle(np.exp(1j * (ang[None] - a[:, None]))))
            got = np.array([rad[f <= max(0.35, np.sort(f)[2])].max() for f in far])
            got = np.real(np.fft.ifft(np.fft.fft(got) * np.exp(-(np.fft.fftfreq(n, 1 / n) / 4) ** 2)))
            down = max(0, (hip - 0.2 - y) / 2)
            # Tight as far as the shirt hangs over it, and then wider.
            wide = np.clip((hip - 0.55 - y) / (hip - 0.55 - low), 0, 1)
            got = got * (1 + 0.4 * wide ** 1.2) + 0.04 + 0.13 * wide ** 0.8 * np.cos(a * 16) + 0.05 * down - 0.3 * np.clip((y - hip + 0.1) / 0.6, 0, 1)
            ring.append(np.stack([np.cos(a) * got, np.full(n, y + lift), c[1] + np.sin(a) * got], 1))
        ring = np.stack(ring)
        ring[1:] -= ring[0]
        pos.append(ring)
        # It moves like the shorts would at the same place, evenly around the body, so a leg that comes up takes it along.
        row = np.stack([shorts_.w[np.argsort(np.linalg.norm(src[0] - p, axis=1))[:10]].mean(0) for p in ring[0]])
        row = np.real(np.fft.ifft(np.fft.fft(row, axis=0) * np.exp(-(np.fft.fftfreq(n, 1 / n) / 5) ** 2)[:, None], axis=0))
        row = np.maximum(row, 0)
        row /= row.sum(1, keepdims=True)
        w.append(row)
        band.append(np.full(n, min(0.5, (y - low))))
    tri = []
    for r in range(rows - 1):
        for i in range(n):
            j = (i + 1) % n
            q = [r * n + i, r * n + j, (r + 1) * n + i, (r + 1) * n + j]
            tri += [(q[0], q[1], q[2]), (q[1], q[3], q[2])]
    m = n * rows
    return Part('skirt', 'shorts', np.concatenate(pos, 1), np.full((m, 2), pictures.WHITE), np.concatenate(w), np.array(tri), band=np.concatenate(band))


def shoes_split(part):
    """The sock is a piece of its own in the same mesh."""
    n = part.pos.shape[1]
    _, same = np.unique(part.pos[0].round(4), axis=0, return_inverse=True)
    same = same.ravel()
    label = np.arange(same.max() + 1)
    while True:
        old = label.copy()
        for a, b in ((0, 1), (1, 2), (2, 0)):
            i, j = same[part.tri[:, a]], same[part.tri[:, b]]
            m = np.minimum(label[i], label[j])
            np.minimum.at(label, i, m)
            np.minimum.at(label, j, m)
        if (label == old).all():
            break
    groups = label[same]
    tops = {g: part.pos[0][groups == g][:, 1].max() for g in np.unique(groups)}
    high = max(tops.values())
    sock = np.array([tops[g] > high - 0.3 for g in groups])
    a, b = copy.deepcopy(part), copy.deepcopy(part)
    a.keep(~sock[part.tri[:, 0]])
    b.keep(sock[part.tri[:, 0]])
    b.name, b.stuff = 'socks', 'sock'
    b.uv = np.full((b.pos.shape[1], 2), pictures.WHITE)
    # A little wider than the leg in it.
    for side in (1, -1):
        mine = np.sign(b.pos[0][:, 0]) == side
        q = b.pos[0][mine]
        out = (q - q.mean(0)) * [1, 0, 1]
        b.pos[0][mine] = q + unit(out) * 0.05
    return a, b


"""Triangles of every part, and how many of those are left in a mirror and in a shadow."""
SIZE = {
    'head': (2600, 260), 'arms': (1500, 260), 'legs': (520, 120), 'eyes': (90, 0), 'shirt': (2300, 260), 'shorts': (620, 90), 'under': (260, 0), 'skirt': (1100, 120),
    'shoes': (1100, 90), 'socks': (240, 40), 'hair-crop': (1900, 120), 'hair-short': (1900, 120), 'hair-ponytail': (2100, 160), 'hair-bun': (2100, 160), 'hair-curls': (2100, 140),
}
"""Triangles of whoever watches from the side."""
CROWD = {
    'head': 200, 'arms': 90, 'hands': 60, 'legs': 80, 'eyes': 16, 'shirt': 180, 'under': 60, 'shoes': 44, 'socks': 40,
    'hair-crop': 90, 'hair-short': 90, 'hair-ponytail': 90, 'hair-bun': 90, 'hair-curls': 90,
}


def shade(parts, wear):
    """How much light reaches every corner of what is worn together."""
    pos, tri, n = [], [], 0
    for name in wear:
        p = parts[name]
        pos.append(p.pos[0])
        tri.append(p.tri + n)
        n += p.pos.shape[1]
    ray = trimesh.ray.ray_pyembree.RayMeshIntersector(trimesh.Trimesh(np.concatenate(pos), np.concatenate(tri), process=False))
    rnd = np.random.default_rng(1)
    dirs = unit(rnd.normal(size=(96, 3)))

    def light(p):
        q = p.pos[0]
        _, same = np.unique(q.round(4), axis=0, return_inverse=True)
        same = same.ravel()
        f = np.cross(q[p.tri[:, 1]] - q[p.tri[:, 0]], q[p.tri[:, 2]] - q[p.tri[:, 0]])
        weld = np.zeros((same.max() + 1, 3))
        for k in range(3):
            np.add.at(weld, same[p.tri[:, k]], f)
        nor = unit(weld[same])
        got, total = np.zeros(len(q)), np.zeros(len(q))
        for d in dirs:
            c = nor @ d
            on = c > 0.05
            # More light comes from above than from below.
            much = c * (0.65 + 0.35 * d[1])
            hit = np.zeros(len(q), bool)
            hit[on] = ray.intersects_any(q[on] + nor[on] * 0.03 + d * 0.01, np.repeat(d[None], on.sum(), 0))
            got += np.where(on & ~hit, much, 0)
            total += np.where(on, much, 0)
        return np.clip(got / np.maximum(1e-6, total), 0, 1)
    return light


def main(assets):
    mh = MakeHuman(assets)
    OUT.mkdir(parents=True, exist_ok=True)
    head = {'bones': BONES, 'stuff': STUFF, 'bodies': {}}
    blobs, at = [], 0

    def put(a, kind):
        nonlocal at
        b = np.ascontiguousarray(a.astype(kind)).tobytes()
        b += b'\0' * (-len(b) % 4)
        blobs.append(b)
        at += len(b)
        return at - len(b)

    baked = [bake(mh, sex) for sex in ('male', 'female')]
    if '--same-pictures' not in sys.argv:
        pictures.draw(mh, OUT, [b[0] for b in baked])
    for name, (parts, joints, keys) in zip(('man', 'woman'), baked):
        dressed = shade(parts, ['head', 'arms', 'legs', 'shirt', 'shorts', 'shoes', 'socks', 'eyes'])
        # What is dark under an arm that hangs down comes into the light when it goes up.
        light = {k: (shade(parts, ['head', k]) if p.stuff == 'hair' else dressed)(p) for k, p in parts.items()}
        rows, idx, small, watch, ranges, n = [], [], [], [], {}, 0
        for part_name, part in parts.items():
            many, few = SIZE[part_name]
            crowd = CROWD.get(part_name, 0)
            part.light = 0.5 + 0.5 * light[part_name] if part.stuff == 'shirt' else light[part_name]
            t = part.simplify(many, edges=part.stuff in ('shirt', 'shorts', 'sock')) if len(part.tri) > many else part.tri
            used, back = np.unique(t, return_inverse=True)
            whole = Part(part_name, part.stuff, part.pos[:, used], part.uv[used], part.w[used], back.reshape(-1, 3))
            less = lambda to: whole.simplify(to, 1.0, part.stuff == 'hair') + n if to else np.zeros((0, 3), int)
            tiny, least = less(few), less(crowd)
            if part_name == 'arms':
                # A sleeve ends at the wrist, so nothing goes from the arm to the hand.
                hand = whole.w[:, [BONES.index('handL'), BONES.index('handR')]].sum(1)[whole.tri].min(1) > 0.5
                cut = lambda t, to: Part(part_name, part.stuff, whole.pos, whole.uv, whole.w, t).simplify(to, 1.0, edges=True)
                least = np.concatenate([cut(whole.tri[~hand], crowd), cut(whole.tri[hand], CROWD['hands'])]) + n
            rows.append({k: getattr(part, k)[:, used] if k == 'pos' else getattr(part, k)[used] for k in ('pos', 'uv', 'bump', 'w', 'band', 'light')})
            ranges[part_name] = {'stuff': STUFF.index(part.stuff), 'at': n, 'n': len(used), 'tri': [sum(map(len, idx)) * 3, len(t) * 3], 'few': [sum(map(len, small)) * 3, len(tiny) * 3],
                                 'crowd': [sum(map(len, watch)) * 3, len(least) * 3]}
            idx.append(back.reshape(-1, 3) + n)
            small.append(tiny)
            watch.append(least)
            n += len(used)
            print(name, part_name, len(t), len(tiny), len(least), len(used))
        cat = lambda k, axis=0: np.concatenate([r[k] for r in rows], axis)
        pos = cat('pos', 1)
        w = cat('w')
        place = np.concatenate([np.full(len(r['uv']), i) for i, r in enumerate(rows)])
        _, weld = np.unique(np.concatenate([pos[0].round(3), place[:, None]], 1), axis=0, return_inverse=True)
        weld = weld.ravel()
        # Along a seam every corner is there twice. Both have to go exactly the same way, or light gets through.
        total = np.bincount(weld)[:, None]
        same = lambda v: (np.stack([np.bincount(weld, c) for c in v.T], 1) / total)[weld]
        if '--check' in sys.argv:
            print('largest gap', np.abs(same(w) - w).max(), [float(np.abs(same(d) - d).max()) for d in pos])
        w = same(w)
        pos = np.stack([same(d) for d in pos])
        order = np.argsort(-w, 1, kind='stable')[:, :4]
        four = np.take_along_axis(w, order, 1)
        four = np.round(four / four.sum(1, keepdims=True) * 255)
        four[:, 0] += 255 - four.sum(1)
        body = {'n': n, 'parts': ranges, 'joints': {k: np.round(v, 4).tolist() for k, v in joints.items()}, 'shapes': []}
        size = np.abs(pos[0]).max()
        body['pos'] = [put(np.round(pos[0] / size * 32767), '<i2'), float(size)]
        for k, key in enumerate(keys):
            d = pos[k + 1]
            m = np.abs(d).max() or 1
            hit = np.nonzero(np.abs(d).max(1) > m / 254)[0]
            a, b = int(hit.min()), int(hit.max()) + 1
            body['shapes'].append({'name': key, 'from': a, 'n': b - a, 'at': put(np.round(d[a:b] / m * 127), 'i1'), 'size': float(m)})
        body['uv'] = put(np.clip(np.round(cat('uv') * 65535), 0, 65535), '<u2')
        body['bump'] = put(np.clip(np.round(cat('bump') * 65535), 0, 65535), '<u2')
        body['bone'] = put(order, 'u1')
        body['weight'] = put(four, 'u1')
        body['band'] = put(np.round(np.clip(cat('band'), 0, 1) * 255), 'u1')
        body['light'] = put(np.round(cat('light') * 255), 'u1')
        body['weld'] = put(weld, '<u2')
        body['tri'] = put(np.concatenate(idx), '<u2')
        body['few'] = put(np.concatenate(small), '<u2')
        body['crowd'] = put(np.concatenate(watch), '<u2')
        head['bodies'][name] = body
        print(name, n, 'corners', at, 'bytes')
    text = json.dumps(head, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    (OUT / 'bodies.bin').write_bytes(gzip.compress(len(text).to_bytes(4, 'little') + text + b''.join(blobs), 9, mtime=0))
    print((OUT / 'bodies.bin').stat().st_size)


if __name__ == '__main__':
    main(sys.argv[1])
