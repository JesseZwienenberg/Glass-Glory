"""
Makes heads that look like somebody who isn't in the library: python3 tools/bodies/likeness.py <folder of microsoft-rocketbox> <what rocketbox.py wrote> [names]

For the professionals, see `LIKENESSES` in likenesses.py. All heads of the library lie on their pictures in the same way, so the face of one can go under
the hair of another, and what makes somebody who they are is said in words and numbers there: a longer chin, thicker brows, a short beard. Somebody who was
measured has the shape and the skin of photos instead (`measured/`; who took them is in public/LICENSES.txt), and teeth of their own (teeth.py). Writes src/view/bodies/pros/: a picture, a picture of the hair, folds and a small .bin for everybody, and pros.json.

Every head goes with the collar and the neck of the bodies in bake.py: after a change to those, make these again as well.
"""
import fcntl
import gzip
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage, sparse
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree

import bake
import locks
import pictures
import teeth
from bake import BONES, EYE, LOOSE, MOUTH, Part, Somebody, faces_out, smooth01, unit
from likenesses import LIKENESSES
from people import MOODS, picture
from pictures import GREY, HEAD, around, linear, screen, smooth
from shape import moved

OUT = Path(__file__).resolve().parents[2] / 'src/view/bodies/pros'

"""Faces that were measured on photos: where points of the head of `who` have to go, at rest and with a smile (.npz), and the skin, brows, beard and hair of those photos without their light (-skin.png), or a skin that is mixed out of the library (-skin.webp)."""
MEASURED = Path(__file__).parent / 'measured'
CREST, CREST_WIDE = (0, 0.35, -0.75), np.radians(17)


def own_skin(name):
    return Image.open(next(p for p in (MEASURED / f'{name}-skin.webp', MEASURED / f'{name}-skin.png') if p.exists())).convert('RGBA')

BROWN = '#432a1b'

"""So many places on a map of where everything on a head is."""
MAP = 512

"""Where the lips touch on the picture of a head, in dots from the top."""
SEAM = 413.2


def own_hair(name):
    """Where the picture of somebody who is painted whole has hair, 0 to 1."""
    f = next((f for f in (MEASURED / f'{name}-hair.png', MEASURED / f'{name}-hair.webp') if f.exists()), None)
    return None if f is None else np.asarray(Image.open(f).convert('L'), np.float32) / 255


def crest(pos, uv, eyes, m):
    """
    The hair of somebody stands out as far as on their photos: `crest` says how much for directions from the middle of the head, `crest_on` where there is hair on the picture.
    """
    k, d, c = m['crest_k'][0], m['crest_k'][1:4], m['crest_k'][4:7]
    p = (pos - eyes - d) / k + c
    way = p - np.array(CREST)
    far = np.linalg.norm(way, axis=1)
    way = way / np.maximum(1e-6, far)[:, None]
    near = np.arccos(np.clip(way @ m['crest_to'].T, -1, 1))
    much = np.exp(-((near / CREST_WIDE) ** 2) / 2) @ m['crest']
    on = m['crest_on'].astype(np.float32)
    at = np.clip(uv, 0, 0.9999) * on.shape[1] - 0.5
    here = ndimage.map_coordinates(on, [at[:, 1], at[:, 0]], order=1, mode='nearest') * (uv[:, 1] < 0.55)
    _, same = np.unique(pos.round(3), axis=0, return_inverse=True)
    same = same.ravel()
    here = (np.bincount(same, here) / np.bincount(same))[same]
    return pos + way * (much * here * k)[:, None]


def untied(part, eyes):
    """
    The bun or the ponytail of a head of the library goes, so that there is room for hair of their own: what hangs on the head as a piece apart, at the back. Gives the edge of the hole that it leaves as well.
    """
    n = len(part.pos)
    p = part.pos - eyes
    skin = part.fade[part.tri].max(1) <= 200
    tri = part.tri[skin]
    link = sparse.coo_matrix((np.ones(3 * len(tri)), (tri.ravel(), np.roll(tri, 1, 1).ravel())), (n, n))
    _, piece = connected_components(link, directed=False)
    gone = np.zeros(n, bool)
    for i in np.unique(piece[tri]):
        at = piece == i
        if p[at, 2].max() < -1.2 and np.abs(p[at, 0]).max() < 0.95:
            gone |= at
    _, same = np.unique(part.pos.round(3), axis=0, return_inverse=True)
    same = same.ravel()

    def edges(tri):
        e = np.sort(np.stack([same[tri], np.roll(same[tri], -1, 1)], -1).reshape(-1, 2), 1)
        one, many = np.unique(e, axis=0, return_counts=True)
        return {tuple(x) for x in one[many == 1]}

    left = tri[~gone[tri].any(1)]
    first = {k: i for i, k in reversed(list(enumerate(same)))}
    rim = [e for e in edges(left) if all(p[first[i], 2] < -1.0 and p[first[i], 1] > -1.2 for i in e)]
    part.tri = part.tri[~gone[part.tri].any(1)]
    next_ = {}
    for i, j in rim:
        next_.setdefault(i, []).append(j)
        next_.setdefault(j, []).append(i)
    loops, seen = [], set()
    for i in next_:
        loop = []
        while i is not None and i not in seen:
            seen.add(i)
            loop.append(i)
            i = next((j for j in next_[i] if j not in seen), None)
        if len(loop) > 5:
            loops.append(part.pos[[first[j] for j in loop]])
    return part, loops


def lid(loop, eyes, flat):
    """Closes the hole where hair was tied: first in one colour (`flat` is its place on the picture), and over that a layer of hair. As `locks.grow` gives it."""
    c = loop.mean(0)
    u, _, v = np.linalg.svd(loop - c)
    n = v[2] * np.sign(v[2] @ (c - eyes - [0, 0.3, -0.9]))
    up = unit(np.array([0, 1, 0]) - n * n[1])
    side = np.cross(up, n)
    far = np.linalg.norm(loop - c, axis=1)
    bulge = np.mean(far) ** 2 / 1.9
    pos, uv, tri, light = [], [], [], []
    for layer, (out, wide) in enumerate(((0.0, 1.06), (0.014, 1.3))):
        base = len(pos)
        rings = (0.0, 0.4, 0.75, 1.0)
        for f in rings:
            for q in loop:
                p = c + (q - c) * f * wide + n * (bulge * (1 - f ** 2) + out)
                pos.append(p)
                a, b = (p - c) @ side / far.max(), (p - c) @ up / far.max()
                uv.append(flat if layer == 0 else ((0.5 + 0.28 * a) / locks.ACROSS, (0.42 - 0.3 * b) / locks.DOWN))
                light.append(0.72)
        m = len(loop)
        for r in range(len(rings) - 1):
            for i in range(m):
                j = (i + 1) % m
                q = [base + r * m + i, base + r * m + j, base + (r + 1) * m + j, base + (r + 1) * m + i]
                tri += [(q[0], q[1], q[2]), (q[0], q[2], q[3])]
    pos, tri = np.array(pos), np.array(tri)
    face = np.cross(pos[tri[:, 1]] - pos[tri[:, 0]], pos[tri[:, 2]] - pos[tri[:, 0]]) @ n
    tri[face < 0] = tri[face < 0][:, ::-1]
    return pos, np.array(uv), tri, np.array(light)


def middle(who):
    """Between the eyes."""
    return (who.bones['LEye'] + who.bones['REye']) / 2


def map_of(who):
    """Where every place on the picture of a head is in space, from the middle between the eyes. Not a number where nothing is."""
    tris = np.nonzero(who.of == who.stuff.index('head'))[0]
    t = who.tri[tris]
    uv = who.uv[tris]
    part = Part('head', who.pos[t].reshape(-1, 3) - middle(who), np.stack([uv[..., 0].ravel(), 1 - uv[..., 1].ravel()], 1), np.zeros((t.size, 1)), np.arange(t.size).reshape(-1, 3))
    return bake.paint(part, (MAP, MAP), part.pos, over=2)


def look_up(map_, uv):
    """What a map says at these places (from 0 to 1, from the left top)."""
    known = ~np.isnan(map_[..., 0])
    at = [np.clip(uv[:, 1], 0, 1) * MAP - 0.5, np.clip(uv[:, 0], 0, 1) * MAP - 0.5]
    much = ndimage.map_coordinates(known.astype(np.float32), at, order=1, mode='nearest')
    out = np.stack([ndimage.map_coordinates(np.where(known, map_[..., c], 0), at, order=1, mode='nearest') for c in range(3)], 1)
    return out / np.maximum(1e-3, much)[:, None], much > 0.35


def is_face(p):
    """1 on the face itself, 0 where the hair and the back of the head are, softly in between. From the middle between the eyes."""
    x, y, z = np.abs(p[..., 0]), p[..., 1], p[..., 2]
    up = 1 - smooth01((y - 0.42) / 0.4)
    side = smooth01((z + 0.95) / 0.45)
    return up * side


def bump(p, at, size):
    """A soft hill around a place on both sides of the face."""
    q = np.stack([np.abs(p[:, 0]), p[:, 1], p[:, 2]], 1)
    return np.exp(-(((q - at) / size) ** 2).sum(1))


def sculpt(p, hair, o):
    """
    Another shape for a head. `p` is from the middle between the eyes, in decimetres, `hair` how much of a corner is hair. The eyes stay where they are, and
    everything is the same on both sides.
    """
    p = p.copy()
    x, y, z = p.T
    side = np.sign(x)
    front = smooth01((z + 1.2) / 0.7)
    eyes = np.clip(1.5 * np.exp(-(((np.abs(x) - 0.32) / 0.26) ** 2 + (y / 0.17) ** 2)), 0, 1) * smooth01((z + 0.5) / 0.3)
    g = lambda *a: bump(p, np.array(a[:3]), np.array(a[3:]))
    dx, dy, dz = np.zeros((3, len(p)))
    # A longer or shorter lower half of the face; under the chin it goes back to nothing.
    down = smooth01((-0.12 - y) / 1.0) * smooth01((y + 1.95) / 0.75)
    dy -= o.get('long', 0) * down * front
    dx += side * o.get('wide', 0) * np.abs(x) * front * smooth01((0.75 - y) / 0.4) * smooth01((y + 1.7) / 0.5) * (1 - eyes)
    dx += side * o.get('jaw', 0) * g(0.6, -0.85, -0.45, 0.35, 0.3, 0.5)
    dx += side * o.get('chin', 0) * smooth01(np.abs(x) / 0.12) * g(0.2, -1.12, 0.25, 0.22, 0.2, 0.4)
    if 'line' in o:
        # The outline from under the ears down to the chin, as seen from the front: how much wider at six heights. Not the neck, and not the ears.
        row = np.interp(-y, [0.26, 0.5, 0.68, 0.84, 1.0, 1.12, 1.2, 1.34], [0, *o['line'], 0])
        out_ = np.interp(-y, [0.9, 1.05], [0.3, 0.06])
        dx += side * row * smooth01((np.abs(x) - out_) / 0.32) * smooth01((z + 1.12) / 0.3)
    dz += o.get('chinOut', 0) * g(0, -1.1, 0.35, 0.3, 0.22, 0.4)
    dx += side * o.get('cheekbone', 0) * g(0.62, -0.28, -0.1, 0.25, 0.2, 0.4)
    k = o.get('cheek', 0) * g(0.45, -0.58, 0.02, 0.22, 0.22, 0.35)
    dx += side * k
    dz += 0.6 * k
    # The nose: wider at its wings, longer, further out, and a hump on its bridge.
    dx += side * o.get('nose', 0) * smooth01(np.abs(x) / 0.06) * g(0.13, -0.46, 0.3, 0.1, 0.11, 0.3)
    dy -= o.get('noseLong', 0) * g(0, -0.48, 0.45, 0.17, 0.17, 0.35)
    dz += o.get('noseOut', 0) * g(0, -0.4, 0.5, 0.12, 0.22, 0.3)
    dz += o.get('hump', 0) * g(0, -0.17, 0.35, 0.09, 0.12, 0.3)
    dx += side * o.get('bridge', 0) * smooth01(np.abs(x) / 0.05) * g(0.09, -0.15, 0.2, 0.08, 0.16, 0.25)
    # The mouth: wider, and fuller lips.
    lips = np.exp(-((x / 0.34) ** 2 + ((y + 0.74) / 0.16) ** 2)) * smooth01((z - 0.0) / 0.2)
    dx += o.get('mouth', 0) * x * lips
    dy += o.get('lips', 0) * (y + 0.72) * lips
    dz += 0.35 * abs(o.get('lips', 0)) * np.sign(o.get('lips', 0)) * 0.1 * lips
    dz += o.get('brow', 0) * g(0.25, 0.24, 0.3, 0.35, 0.12, 0.3)
    dx += side * o.get('ears', 0) * smooth01((np.abs(x) - 0.7) / 0.12) * np.exp(-(((y + 0.15) / 0.45) ** 2)) * smooth01((-0.35 - z) / 0.15)
    # Hair that starts lower on the forehead, or higher.
    dy -= o.get('low', 0) * np.exp(-(((y - 0.62) / 0.26) ** 2)) * smooth01((z + 0.55) / 0.5) * smooth01((0.75 - np.abs(x)) / 0.2)
    dx -= side * o.get('narrow', 0) * np.abs(x) * smooth01((y + 1.3) / 0.4) * (1 - eyes) * (1 - 0.5 * front)
    out = p + np.stack([dx, dy, dz], 1)
    if 'skull' in o:
        # The head above and behind the face: as a share of how wide, how high and how deep it was, and how much lower its crown is.
        w, h, d, *crown = o['skull']
        out[:, 0] *= 1 + (w - 1) * smooth01((y - 0.1) / 0.45)
        out[:, 1] += (h - 1) * np.maximum(0, y - 0.5) * smooth01((y - 0.5) / 0.3)
        out[:, 1] -= (crown or [0])[0] * smooth01((-0.3 - z) / 0.7) * smooth01((y - 0.4) / 0.6)
        out[:, 2] += (d - 1) * np.minimum(0, z + 0.6) * smooth01((-0.6 - z) / 0.3) * smooth01((y + 1.3) / 0.6)
    if 'ear' in o:
        # Ears that sit lower or further to the front, and the back of the head comes along.
        low, ahead = o['ear']
        back = smooth01((-0.15 - z) / 0.5) * smooth01((y + 1.5) / 0.5)
        out[:, 1] -= low * back * smooth01((np.abs(x) - 0.62) / 0.14) * np.exp(-(((y + 0.1) / 0.5) ** 4))
        out[:, 2] += ahead * back
    # Hair stands out from the head: on top, at the sides, and in front over the forehead.
    if hair is not None:
        centre = np.array([0, 0.1, -0.75])
        way = unit(p - centre)
        top = smooth01((way[:, 1] - 0.25) / 0.55)
        ahead = smooth01((way[:, 2] - 0.1) / 0.5) * smooth01((y - 0.45) / 0.3)
        more = o.get('top', 0) * top + o.get('sides', 0) * (1 - top) * smooth01((y + 0.35) / 0.4) + o.get('front', 0) * ahead
        if o.get('curl'):
            much, long_ = o['curl']
            q = p / long_
            wave = sum(np.sin(q @ np.array(a) + b) for a, b in (((6.1, 1.3, 2.2), 0.4), ((-2.4, 5.7, 1.9), 1.7), ((1.7, -2.8, 6.3), 2.9), ((4.2, 4.4, -3.7), 0.9), ((-4.9, 3.1, 4.5), 4.1))) / 5
            more = more + much * wave * (0.35 + 0.65 * top)
        out = out + way * (more * hair)[:, None]
        out[:, 1] += o.get('high', 0) * hair * top
    return out


def level(p, tri, times):
    """A forehead without edges: between the brows and the crown every corner goes towards the middle of those around it, straight in or out, so many times."""
    _, one, same = np.unique(p.round(4), axis=0, return_index=True, return_inverse=True)
    same = same.ravel()
    q, t = p[one].copy(), same[tri]
    a, b = np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]], t[:, [1, 0]], t[:, [2, 1]], t[:, [0, 2]]]).T
    count = np.maximum(1, np.bincount(a, minlength=len(q)))
    x, y, z = np.abs(q[:, 0]), q[:, 1], q[:, 2]
    w = smooth01((y - 0.2 + 0.1 * smooth01((x - 0.5) / 0.15)) / 0.12) * smooth01((1.0 - y) / 0.2) * smooth01((0.95 - x) / 0.15) * smooth01((z + 0.9) / 0.4)
    way = unit(q - np.array([0, 0.1, -0.75]))
    for _ in range(times):
        mean = np.stack([np.bincount(a, q[b, c], minlength=len(q)) for c in range(3)], 1) / count[:, None]
        q += way * (((mean - q) * way).sum(1) * w * 0.5)[:, None]
    return p + (q - p[one])[same]


def smile(folder, who, one):
    """
    How far every corner of a face goes for the smile of somebody, from a photo of it: `joyGo` says how far places of the face at rest go, for everything but the
    lower lip, and `joyGo2` for everything but the upper one. The eyes, and how far everything goes back into the head, stay those of the library.
    """
    m = np.load(MEASURED / f"{one['measured']}.npz")
    parts = np.load(folder / f"{one['who']}-moods.npz")['AU_25_LipsPart']
    n = len(who.pos)
    head = np.nonzero(who.of == who.stuff.index('head'))[0]
    t, uv = who.tri[head].ravel(), who.uv[head].reshape(-1, 2) * [1, -1] + [0, 1]
    on = (uv[:, 1] < 0.6) & (np.abs(uv[:, 0] - 0.5) < 0.3)
    count = np.bincount(t[on], minlength=n)
    row = np.bincount(t[on], uv[on, 1], minlength=n) / np.maximum(1, count) * HEAD
    mouth = np.bincount(t, (uv[:, 0] * HEAD < 199) & np.where(uv[:, 0] * HEAD > 131, uv[:, 1] * HEAD > 845, np.abs(uv[:, 1] * HEAD - 831.8) > 84) & (uv[:, 1] * HEAD > 630), minlength=n) > 0

    def go(rest, way):
        p = who.pos - middle(who) + rest
        k = (count > 0) & (p[:, 2] > -1.1) & (p[:, 1] > -1.6) & (p[:, 1] < 0.6)
        up, low = (moved(p[k], m['joySrc' + i], m['joySrc' + i] + m['joyGo' + i], np.full(len(m['joySrc' + i]), 2e-3)) - p[k] for i in ('', '2'))
        # Where the lips touch, the library knows which corner belongs to which of the two.
        lower = np.where((np.abs(row[k] - SEAM) < 9) & (np.abs(parts[k, 1]) > 0.02), parts[k, 1] < 0, row[k] > SEAM)[:, None]

        # What touches there goes as far as the edge of the lips at that place.
        def edge(i):
            src, far = m['joySrc' + i], m['joyGo' + i]
            to = lambda c, a: np.interp(p[k][:, 0], src[:, 0], a[:, c])
            return np.stack([to(0, far), to(1, src + far) - p[k][:, 1], to(2, far)], 1)
        seam = np.where(lower[:, 0], smooth01((424 - row[k]) / 6), smooth01((row[k] - 399) / 7)) * smooth01((0.36 - np.abs(p[k][:, 0])) / 0.06)
        seam = seam[:, None]
        up, low = up * (1 - seam) + edge('3') * seam, low * (1 - seam) + edge('4') * seam
        x, y, z = p[k].T
        eyes = np.clip(1.5 * np.exp(-(((np.abs(x) - 0.32) / 0.2) ** 2 + (y / 0.12) ** 2)), 0, 1)[:, None]
        new = np.where(lower, low, up) * [1, 1, 0] + way[k] * [0, 0, 1]
        out = way.copy()
        out[k] = new * (1 - eyes) + way[k] * eyes
        # Lids that close further than those of the library stay in front of the eyeball, at the outer corner too.
        out[k] += np.exp(-(((np.abs(x) - 0.47) / 0.07) ** 2) - ((y + 0.03) / 0.06) ** 2)[:, None] * [0, 0, 0.025]
        # The inside of the lower lip goes along with what is in front of it, and a little further back, so that it never comes through.
        within = (count == 0) & mouth & (np.abs(p[:, 0]) < 0.45) & (p[:, 1] > -1.2) & (p[:, 1] < -0.4) & (p[:, 2] > -0.6)
        if within.any():
            near, which = cKDTree(p[k]).query(p[within])
            out[within] += np.where(lower[which], out[k][which] - out[within] - [0, 0, 0.05], [0, 0, -0.02]) * smooth01((0.3 - near) / 0.2)[:, None]
        return out * one['smile']
    return go


def bite(part, eyes, wide=1.0, down=0.0):
    """Takes the teeth of the library out of a head, and puts a row of their own behind the lips, where a big smile shows them."""
    u, row = (part.uv[part.tri].mean(1) * [wide, 1]).T * HEAD
    tongue = (u > 39) & (np.abs(row - 831.8) < 32) & (u < 100)
    part.tri = part.tri[~((u < 145) & (np.abs(row - 831.8) < 84)) | tongue]
    skin = part.uv[part.tri] * [wide, 1]
    rows = teeth.room(skin[(skin[..., 0] < 1.02).all(1)])
    u, row = (part.uv * [wide, 1]).T * HEAD
    at = part.pos - eyes + part.moods[:, :3]
    lip = (part.fade != MOUTH) & (np.abs(row - SEAM) < 9) & (np.abs(u - 512) < 52)
    # The corners of the mouth belong to both lips.
    edge = lambda k: at[lip & (k | (np.abs(u - 512) > 44))]
    pos, uv, tri, light = teeth.grow(edge(row < SEAM), edge(row > SEAM), rows, down)
    # The inside of the mouth makes room for them: what hangs from the upper lip goes up behind it, and what hangs from the lower one goes down.
    inside = part.fade == MOUTH
    _, same = np.unique(part.pos.round(3), axis=0, return_inverse=True)
    same = same.ravel()
    to = np.zeros(same.max() + 1)
    to[same[lip]] = np.where(row[lip] < SEAM, 1, -1)
    fixed = to != 0
    ends = same[part.tri[inside[part.tri].any(1)]]
    a, b = np.concatenate([ends[:, [0, 1]], ends[:, [1, 2]], ends[:, [2, 0]], ends[:, [1, 0]], ends[:, [2, 1]], ends[:, [0, 2]]]).T
    for _ in range(60):
        mean = np.bincount(a, to[b], minlength=len(to)) / np.maximum(1, np.bincount(a, minlength=len(to)))
        to = np.where(fixed, to, mean)
    part.pos[:, 1] += np.where(inside & ~fixed[same], 0.14 * np.sign(to[same]) * np.minimum(1, np.abs(to[same]) * 4), 0)
    # And it stays behind the skin, also of a small chin.
    skin = (part.fade != MOUTH) & (part.fade < 200) & (at[:, 2] > -0.3) & (np.abs(at[:, 0]) < 0.6) & (at[:, 1] < -0.3) & (at[:, 1] > -1.3) & ~lip
    far, near = cKDTree(part.pos[skin][:, :2]).query(part.pos[:, :2], k=3)
    front = part.pos[skin][near, 2].min(1) - 0.05
    part.pos[:, 2] = np.where(inside & ~fixed[same], np.minimum(part.pos[:, 2], front), part.pos[:, 2])
    w = np.zeros((len(pos), part.w.shape[1]))
    w[:, BONES.index('head')] = 1
    whole = bake.join(part, Part('head', pos + eyes, uv / [wide, 1], w, tri, np.full(len(pos), float(MOUTH))))
    whole.moods = np.concatenate([part.moods, np.zeros((len(pos), part.moods.shape[1]))])
    return whole, light, rows


def grin(part, eyes, wide, out, up, down, flat=0):
    """A smile as on the photos: how much further the corners of the mouth go out, the upper lip up and the lower lip down, for whoever is as happy as can be."""
    x, y, z = (part.pos - eyes).T
    col, row = (part.uv * [wide, 1]).T * HEAD
    skin = (part.fade < 200) & (z > -0.6) & (np.abs(col - 512) < 130) & (row < 520) & (row > 330)
    middle_ = smooth01((0.3 - np.abs(x)) / 0.16)
    part.moods[:, 1] += skin * middle_ * np.where(row < SEAM, up * smooth01((row - 366) / 24), -down * smooth01((470 - row) / 32))
    part.moods[:, 0] += skin * np.sign(x) * out * np.exp(-(((np.abs(x) - 0.28) / 0.13) ** 2) - ((y + 0.74) / 0.17) ** 2)
    if flat:
        # No point in the middle of the upper lip: there its edge goes up towards the bow through the rest of it (`flat`: how far).
        lip = np.nonzero(skin & (row < SEAM) & (row > SEAM - 9) & (np.abs(col - 512) < 51))[0]
        at, high = x[lip] + part.moods[lip, 0], y[lip] + part.moods[lip, 1]
        low = np.array([h == high[np.abs(at - a) < 0.03].min() for a, h in zip(at, high)])
        bow = np.polyfit(at[low & (np.abs(at) > 0.15)], high[low & (np.abs(at) > 0.15)], 2)
        order = np.argsort(x[lip[low]])
        more = np.maximum(0, np.polyval(bow, at[low]) - 0.01 - high[low])[order]
        part.moods[:, 1] += skin * (row < SEAM) * flat * np.interp(x, x[lip[low]][order], more) * smooth01((row - 372) / 30)
        # The lining of the mouth hangs on the edges of the lips and goes along with them.
        _, first, same = np.unique(part.pos[np.r_[np.nonzero(skin)[0], np.nonzero(~skin)[0]]].round(3), axis=0, return_index=True, return_inverse=True)
        order, same = np.r_[np.nonzero(skin)[0], np.nonzero(~skin)[0]], same.ravel()
        near = np.abs(row - SEAM) < 9
        twin = np.empty(len(order), int)
        twin[order] = order[first][same]
        part.moods = np.where((~skin & skin[twin] & near[twin] & (part.fade == MOUTH))[:, None], part.moods[twin], part.moods)


def closed(new, tri, uv, past):
    """Lips that touch along one smooth line, from corner to corner: the edges of both go there, and `past` each other."""
    new = new.copy()
    n, t = len(new), tri.ravel()
    uv = uv.reshape(-1, 2) * [1, -1] + [0, 1]
    skin = (uv[:, 1] < 0.6) & (np.abs(uv[:, 0] - 0.5) < 0.06)
    many = np.bincount(t[skin], minlength=n)
    col, row = (np.bincount(t[skin], uv[skin, c], minlength=n) / np.maximum(1, many) * HEAD for c in (0, 1))
    x, y = new[:, 0].copy(), new[:, 1].copy()
    edges = []
    for way in (-1, 1):
        lip = np.nonzero((many > 0) & (np.sign(row - SEAM) == way) & (np.abs(col - 512) < 51))[0]
        # The last corners of this lip before the other one begins.
        edge = np.array([a for a in lip if abs(row[a] - SEAM) < 9 and not ((np.abs(col[lip] - col[a]) < 7) & (way * (row[lip] - row[a]) < -0.01)).any()])
        edges.append(edge[np.argsort(x[edge])])
    at = np.linspace(x[edges[0]].min(), x[edges[0]].max(), 41)
    line = np.polyfit(at, np.mean([np.interp(at, x[e], y[e]) for e in edges], 0), 4)
    for way, e in zip((-1, 1), edges):
        go = np.interp(x, x[e], np.polyval(line, x[e]) + way * past * (0.5 - 0.3 * smooth01((np.abs(x[e]) - 0.17) / 0.08)) - y[e])
        far = way * (row - np.interp(x, x[e], row[e]))
        new[:, 1] += (many > 0) * (np.sign(row - SEAM) == way) * go * np.exp(-((np.maximum(0, far) / 10) ** 2)) * smooth01((0.37 - np.abs(x)) / 0.08)
    return new


def rounded(part, eyes, far):
    """A skull without corners: where its triangles are large, every edge longer than `far` gets a corner in its middle, on the curve between its ends. The face stays as it is."""
    n = bake.faces_out(part.pos, part.tri)
    p, t = part.pos - eyes, part.tri
    skin = part.fade[t].max(1) <= 200
    e = np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1)
    pairs, back = np.unique(e, axis=0, return_inverse=True)
    back = back.reshape(3, -1).T
    i, j = pairs.T
    mid = (p[i] + p[j]) / 2
    on = np.zeros(len(pairs), bool)
    on[back[skin].ravel()] = True
    on &= (np.linalg.norm(p[i] - p[j], axis=1) > far) & ((mid[:, 1] > 0.5) | (mid[:, 2] < -0.95)) & (mid[:, 1] > -1.1) & ((n[i] * n[j]).sum(1) > 0.3)
    a = np.concatenate([part.stack(), part.moods], 1)
    i, j = i[on], j[on]
    half = (a[i] + a[j]) / 2
    flat = lambda k: half[:, :3] - ((half[:, :3] - a[k, :3]) * n[k]).sum(1, keepdims=True) * n[k]
    half[:, :3] += 0.75 * ((flat(i) + flat(j)) / 2 - half[:, :3])
    new = np.full(len(pairs), -1)
    new[on] = np.arange(on.sum()) + len(a)
    out = []
    for c, m in zip(t, new[back]):
        k = (m >= 0).sum()
        if k == 0:
            out.append(c)
        elif k == 3:
            out += [(c[0], m[0], m[2]), (m[0], c[1], m[1]), (m[2], m[1], c[2]), (m[0], m[1], m[2])]
        elif k == 1:
            r = int(np.argmax(m >= 0))
            x, y, z = np.roll(c, -r)
            out += [(x, m[r], z), (m[r], y, z)]
        else:
            # The edge without a new corner comes last.
            r = (int(np.argmin(m >= 0)) + 1) % 3
            x, y, z = np.roll(c, -r)
            one, two = np.roll(m, -r)[:2]
            out += [(one, y, two), (x, one, two), (x, two, z)]
    moods = part.moods.shape[1]
    a = np.concatenate([a, half])
    # No corner is lost, so everything keeps its number.
    whole = Part(part.stuff, a[:, :3], a[:, 3:5], a[:, 5:-1 - moods], np.array(out), a[:, -1 - moods])
    whole.moods = a[:, -moods:]
    # And then everything there goes towards the middle of its neighbours and back again: that takes the edges away, not the size.
    _, one, same = np.unique(whole.pos.round(3), axis=0, return_index=True, return_inverse=True)
    same = same.ravel()
    q, t = whole.pos[one] - eyes, same[whole.tri[whole.fade[whole.tri].max(1) <= 200]]
    i, j = np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]], t[:, [1, 0]], t[:, [2, 1]], t[:, [0, 2]]]).T
    count = np.bincount(i, minlength=len(q))
    w = smooth01((q[:, 1] - 0.62 + 0.9 * smooth01((-0.5 - q[:, 2]) / 0.5)) / 0.3) * smooth01((q[:, 2] + 2.1) / 0.3) * (count > 0) * smooth01((0.98 - np.abs(q[:, 0])) / 0.1)
    for much in (0.6, -0.62) * 20:
        mean = np.stack([np.bincount(i, q[j, c], minlength=len(q)) for c in range(3)], 1) / np.maximum(1, count)[:, None]
        q += (mean - q) * (w * much)[:, None]
    go = (q + eyes - whole.pos[one])[same]
    whole.pos += go * (whole.fade <= 200)[:, None]
    return whole


def like_hair(lin, skin, hair):
    line = np.log(np.maximum(hair, 1e-3)) - np.log(skin)
    like = (np.log(np.maximum(lin, 1e-3)) - np.log(skin)) @ line / max(1e-3, line @ line)
    return np.clip((around(like.astype(np.float32), 1.2) - 0.25) / 0.45, 0, 1)


class Maker:
    def __init__(self, library, folder):
        self.library, self.folder = library, folder
        self.maps, self.photos = {}, {}

    def get(self, name, man=False):
        who = Somebody(self.folder, name, bake.upright if 'Female' in name else None)
        if man and 'Female' in name:
            # The head of a woman for a man: on his height.
            his = self.get('Male_Adult_11')
            go = middle(his) - middle(who)
            who.pos = who.pos + go
            who.bones = {k: v + go if k in ('LEye', 'REye') else his.bones.get(k, v) for k, v in who.bones.items()}
        return who

    def map(self, name):
        if name not in self.maps:
            self.maps[name] = map_of(self.get(name))
        return self.maps[name]

    def photo(self, name):
        """The picture of a head in light, what its skin and hair are like, and where it has hair."""
        if name not in self.photos:
            lin = linear(np.asarray(Image.open(picture(self.library, name, 'head_color')).convert('RGB').resize((HEAD, HEAD), Image.LANCZOS)))
            at = np.asarray([ndimage.zoom(np.nan_to_num(self.map(name)[..., c], nan=9), HEAD / MAP, order=1) for c in range(3)]).transpose(1, 2, 0)
            x, y, z = np.abs(at[..., 0]), at[..., 1], at[..., 2]
            skin = np.median(lin[(y < -0.15) & (y > -0.45) & (x > 0.25) & (x < 0.5) & (z > -0.4)], 0)
            hair = np.median(lin[(z < -1.35) & (y > -0.35) & (y < 3) | (y > 0.85) & (y < 3) & (z < -0.7)], 0)
            self.photos[name] = lin, skin, hair, like_hair(lin, skin, hair), at
        return self.photos[name]

    def body(self, one, man=False):
        """Whoever has the hair, with the face that goes under it, in the shape that was asked for."""
        who = self.get(one['who'], man)
        mid = middle(who)
        if 'trim' in one:
            # Loose hair below this height, from the eyes, was cut off.
            keep = (who.of != who.stuff.index('opacity')) | (who.pos[who.tri].mean(1)[:, 1] - mid[1] > one['trim'])
            who.tri, who.uv, who.of = who.tri[keep], who.uv[keep], who.of[keep]
        head = np.nonzero(who.of == who.stuff.index('head'))[0]
        t = who.tri[head]
        uv = who.uv[head].reshape(-1, 2) * [1, -1] + [0, 1]
        eyeball = np.repeat((np.abs(uv - [0.265, 0.93]).max(1) < 0.062).reshape(-1, 3).all(1), 3)
        faces = one.get('shape', {one.get('face', one['who']): 1})
        goal, sure = np.zeros((len(uv), 3)), np.ones(len(uv), bool)
        for name, much in faces.items():
            p, ok = look_up(self.map(name), uv)
            # Both eyes are in one place on the picture, so the map can't say where they are: they move along with the sockets.
            other = self.get(name)
            own = who.pos[t.ravel()]
            for bone in ('LEye', 'REye'):
                k = eyeball & (np.sign(own[:, 0] - mid[0]) == np.sign(who.bones[bone][0] - mid[0]))
                p[k] = own[k] - who.bones[bone] + other.bones[bone] - middle(other)
                ok = ok | k
            goal += much / sum(faces.values()) * p
            sure &= ok
        n = len(who.pos)
        count = np.bincount(t.ravel()[sure], minlength=n)
        mean = np.stack([np.bincount(t.ravel()[sure], goal[sure, c], minlength=n) for c in range(3)], 1) / np.maximum(1, count)[:, None]
        p = who.pos - mid
        much = is_face(p) * (count > 0)
        if man and 'Female' in one['who']:
            # His neck and his jaw as well.
            much = np.maximum(much, smooth01((-0.55 - p[:, 1]) / 0.3) * (count > 0))
        # The eyes and what is in the mouth belong to the face as well, and everything of them.
        flat = np.zeros(n)
        np.maximum.at(flat, t.ravel(), (eyeball | (uv[:, 0] < 0.17) & (uv[:, 1] > 0.695)).astype(float))
        much = np.maximum(much, flat * (count > 0))
        far = np.linalg.norm(mean - p, axis=1)
        much = np.where(far > 0.7, 0, much)
        mine = np.zeros(n, bool)
        mine[np.unique(t)] = True
        new = np.where(mine[:, None], p + (mean - p) * much[:, None], p)
        hairy = np.zeros(n)
        lin, skin, hair, like, at = self.photo(one['who'])
        px = np.clip((uv * HEAD).astype(int), 0, HEAD - 1)
        soft = ndimage.gaussian_filter(like, 5)
        np.maximum.at(hairy, t.ravel(), soft[px[:, 1], px[:, 0]])
        x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
        hairy *= smooth01((y - 0.42) / 0.18 + 1.2 * smooth01((-0.45 - z) / 0.2)) * (flat == 0)
        if 'opacity' in who.stuff:
            hairy[np.unique(who.tri[who.of == who.stuff.index('opacity')])] = 1
        if one.get('hairline'):
            hairy = np.maximum(hairy, smooth01((y - 0.7) / 0.2) * mine)
        moving = mine.copy()
        moving[hairy > 0] = True
        high = new[:, 1] > -2.2
        k = moving & high
        if one.get('measured'):
            # The eyes stay round, and below the collar nothing moves.
            ball = np.zeros(n, bool)
            ball[np.unique(t.ravel()[eyeball])] = True
            m = np.load(MEASURED / f"{one['measured']}.npz")
            q = k & ~ball
            go = (moved(new[q], m['src'], m['goal'], m['soft']) - new[q]) * np.clip((new[q, 1:2] + 2.4) / 0.6, 0, 1)
            # Teeth go along in one piece, a little further back.
            teeth = (uv[:, 0] < 0.17) & (np.abs(uv[:, 1] - 0.82) < 0.05)
            tooth = (mine & (np.bincount(t.ravel(), ~teeth, minlength=n) == 0))[q]
            go[tooth] = go[tooth].mean(0) * [0, 1, 1] - [0, 0, 0.012]
            new[q] += go
            if one.get('slit'):
                # Eyes that are open further to both sides than those of the library: only the lids go, over the eyeball.
                px, py, pz = new[q].T
                d = np.abs(px) - 0.319
                go = one['slit'] * d * np.exp(-((d / 0.19) ** 4) - ((py + 0.01) / 0.11) ** 2) * smooth01((pz + 0.15) / 0.2)
                new[q] += np.stack([np.sign(px) * go, 0 * go, -0.8 * np.abs(go)], 1)
            if one.get('lip'):
                # A thinner upper lip: its edge comes down, and where the lips touch goes up a little.
                thin, line = one['lip']
                skin = (uv[:, 1] < 0.6) & (np.abs(uv[:, 0] - 0.5) < 0.09)
                row = (np.bincount(t.ravel()[skin], uv[skin, 1], minlength=n) / np.maximum(1, np.bincount(t.ravel()[skin], minlength=n)) * HEAD)[q]
                near = (row > 0) * smooth01((0.36 - np.abs(new[q, 0])) / 0.2)
                new[q, 1] += near * (line * np.exp(-(((row - SEAM) / 9) ** 2)) - thin * np.exp(-(((row - one.get('edge', 392)) / 11) ** 2)))
            if one.get('shut') and one.get('level') != 2:
                # Lips that touch, so that no teeth are seen between them.
                skin = (uv[:, 1] < 0.6) & (np.abs(uv[:, 0] - 0.5) < 0.06)
                row = np.bincount(t.ravel()[skin], uv[skin, 1], minlength=n) / np.maximum(1, np.bincount(t.ravel()[skin], minlength=n)) * HEAD
                lip = (row > 0) & (np.abs(new[:, 0]) < 0.3)
                new[:, 1] += lip * one['shut'] * np.where(row < SEAM, -1, 1) * np.exp(-(((row - SEAM) / 7) ** 2)) * smooth01((0.3 - np.abs(new[:, 0])) / 0.1)
            if one.get('notch'):
                # Where the lips touch in the middle goes up: an upper lip that hangs down there touches the lower one in the middle of a smile.
                skin = (uv[:, 1] < 0.6) & (np.abs(uv[:, 0] - 0.5) < 0.06)
                row = np.bincount(t.ravel()[skin], uv[skin, 1], minlength=n) / np.maximum(1, np.bincount(t.ravel()[skin], minlength=n)) * HEAD
                new[:, 1] += (row > 0) * one['notch'] * np.exp(-(((row - SEAM) / 14) ** 2) - (new[:, 0] / 0.06) ** 2)
        new[k] = sculpt(new[k], hairy[k], one.get('sculpt', {}))
        if one.get('measured') and 'src2' in m:
            # Measured once more, on the head as it is now: what was still not where the photos have it.
            px, py, pz = new[q].T
            w = np.clip((py + 2.4) / 0.6, 0, 1) * (1 - np.clip(1.5 * np.exp(-(((np.abs(px) - 0.32) / 0.2) ** 2 + (py / 0.1) ** 2)), 0, 1))
            new[q] += (moved(new[q], m['src2'], m['goal2'], m['soft2']) - new[q]) * w[:, None]
        if one.get('level'):
            new = level(new, who.tri[head], one['level'])
            if one.get('shut') and one['level'] == 2:
                new = closed(new, who.tri[head], who.uv[head], one['shut'])
            if one.get('slim'):
                # Cheeks and a jaw that were measured on smiles are a little too wide for a face that is calm.
                px, py, pz = new.T
                new[:, 0] *= 1 - mine * one['slim'] * smooth01((-0.25 - py) / 0.45) * smooth01((py + 1.9) / 0.5) * smooth01((pz + 1.0) / 0.5)
            if one.get('corners'):
                # The corners of a mouth that is calm go up, or down.
                px, py, pz = new.T
                new[:, 1] += mine * one['corners'] * np.exp(-(((np.abs(px) - 0.26) / 0.13) ** 2) - ((py + 0.72) / 0.13) ** 2) * smooth01((pz + 0.6) / 0.3)
            # Lids and the skin beside them stay in front of the eyeball, as far as they were.
            for bone in ('LEye', 'REye'):
                c = who.bones[bone] - mid
                mine_ = ball & (np.sign(p[:, 0]) == np.sign(c[0]))
                r = np.linalg.norm(new[mine_] - new[mine_].mean(0), axis=1).max()
                c = new[mine_].mean(0) if np.ptp(new[mine_][:, 2]) > r else c
                was, now = np.linalg.norm(p - c, axis=1), np.linalg.norm(new - c, axis=1)
                k = ~ball & mine & (was > r) & (was < r * 1.8) & (now < np.minimum(was, r * 1.06)) & (new[:, 2] > c[2] - 0.3 * r)
                new[k] = c + unit(new[k] - c) * np.minimum(was, r * 1.06)[k][:, None]
                print('  lids in front of the eye', bone, k.sum(), round(float(r), 3), c.round(2)) if k.any() else None
        who.pos = new + mid
        return who

    def face_photo(self, one, where):
        """The face of one and the hair of another on one picture."""
        lin, skin, hair, like, _ = self.photo(one['who'])
        name = one.get('face', one['who'])
        if name == one['who']:
            return lin
        his, his_skin, his_hair, his_like, _ = self.photo(name)
        at, what = where
        much = is_face(at) * (what == 1)
        x, y, z = np.abs(at[..., 0]), at[..., 1], at[..., 2]
        wide = lambda a, s: np.clip(2.5 * ndimage.gaussian_filter(a.astype(np.float32), s), 0, 1)
        edge = np.maximum(smooth01((y - 0.36) / 0.12), smooth01((x - 0.6) / 0.08))
        # Not where hair hangs over the forehead, and not where the other one has hair.
        much = much * (1 - wide(like * edge, 6)) * (1 - wide(his_like * edge, 6))
        if 'within' in one:
            # Hair of the other one hangs beside the face or over the forehead: no further than this from the middle.
            much = much * smooth01((one['within'][0] - x) / 0.08) * smooth01((one['within'][1] - y) / 0.06) * smooth01((z + 0.55) / 0.2)
        if 'shave' in one:
            # The sides are those of the other one, up to this height.
            much = np.maximum(much, (what == 1) * smooth01((one['shave'] - y) / 0.15) * smooth01((z + 1.5) / 0.3))
        much = np.where(what >= 3, 1, much)
        much = ndimage.gaussian_filter(much.astype(np.float32), 5)
        much = np.where(what >= 3, 1, much)[..., None]
        tone = np.where((what == 3)[..., None], 0, np.log(skin) - np.log(his_skin))
        return np.exp(np.log(np.maximum(lin, 1e-3)) * (1 - much) + (np.log(np.maximum(his, 1e-3)) + tone) * much)

    def paint(self, one, picture_, info, where):
        """What was said about somebody on their picture: brows, a beard, the colour of the eyes, of the skin and of the hair."""
        at, what = where
        x, y, z = np.abs(at[..., 0]), at[..., 1], at[..., 2]
        lin = linear(picture_[..., :3])
        hair_ = picture_[..., 3].astype(np.float32) / 255
        skin, hair = np.array(info['skin'], np.float32), np.array(info['hair_'], np.float32)
        head, loose = lin[:, :HEAD].copy(), lin[:, HEAD:].copy()
        # No hair grows on the front of a neck.
        mask = hair_[:, :HEAD] * (1 - smooth(-y, 1.15, 1.3) * smooth(z, -1.1, -0.8))
        on = what == 1
        logs = np.log(np.maximum(head, 1e-3))
        rnd = np.random.default_rng(3)
        want = lambda c: linear(np.array([int(c[i:i + 2], 16) for i in (1, 3, 5)], np.float32))
        colour = want(one['hair_']) if one.get('hair_') else hair

        # Brows: as thick and as dark as they were asked for, in the colour of the hair.
        spot = on & (x < 0.66) & (y > 0.08) & (y < 0.44) & (z > -0.55)
        near = np.clip(ndimage.gaussian_filter(spot.astype(np.float32), 4) * 1.1, 0, 1)
        dark = np.clip(np.log(skin @ GREY) - logs @ GREY - 0.12, 0, None) * near
        thick, much = one.get('brows', (0, 1))
        wider = np.maximum(dark, ndimage.gaussian_filter(ndimage.grey_dilation(dark, size=(1 + 2 * int(thick), 1 + int(thick))), 1.2) * 0.85) if thick else dark
        amount = np.clip(wider * much / max(0.4, np.log((skin @ GREY) / (colour @ GREY))), 0, 1)[..., None] * (near > 0.02)[..., None]
        browless = logs + dark[..., None] * np.clip(near, 0, 1)[..., None]
        painted = browless * (1 - amount) + np.log(np.maximum(colour, [0.02, 0.0115, 0.008])) * amount
        logs = np.where((near > 0.02)[..., None], painted, logs)

        # A beard is somebody else's: how much darker than their skin it is.
        if one.get('beard'):
            for name, much, *more in one['beard']:
                b, b_skin, _, _, b_at = self.photo(name)
                bx, by, bz = np.abs(b_at[..., 0]), b_at[..., 1], b_at[..., 2]
                rel = np.log(np.maximum(b, 1e-3)) @ GREY - np.log(b_skin) @ GREY
                # From the ears down to the corners of the mouth, and a moustache.
                line = -0.66 + 0.7 * smooth01((0.12 - bz) / 0.95) ** 1.4
                area = np.maximum(smooth01((line - by) / 0.16), smooth01((-0.5 - by) / 0.06) * smooth01((0.42 - bx) / 0.1)) * smooth01((by + 1.42) / 0.3) * smooth01((bz + 1.1) / 0.3) * (np.abs(b_at).max(2) < 8)
                area = area * (1 - np.clip(1.5 - np.hypot(bx / 0.27, (by + 0.72) / 0.085), 0, 1)) * (what == 1)
                if more:
                    # Only as far down or as far to the side as was said.
                    low, wide_ = more
                    area = area * smooth01((y - low) / 0.12) * smooth01((wide_ - x) / 0.12)
                hold = np.clip(-(rel + 0.1), 0, 2.2) * area
                share = np.clip(much * hold / max(0.5, np.log((skin @ GREY) / (colour @ GREY))), 0, 0.97)[..., None]
                tint = np.log(np.maximum(colour * 0.9 + 0.1 * skin * 0.3, 2e-3))
                logs = logs * (1 - share) + tint * share
                mask = np.maximum(mask, 0.5 * share[..., 0])
        head = np.where(on[..., None], np.exp(logs), head)

        # Another skin: mostly lighter or darker, and the colour along with it.
        if one.get('skin'):
            goal = want(one['skin'])
            bare = (1 - np.clip(np.maximum(mask, np.where(on, amount[..., 0], 0)), 0, 1))[..., None]
            head = np.where((on | (what == 0))[..., None], head * (goal / skin) ** bare, head)
            skin = goal
        # Stubble in the picture is hair and skin through each other: this much of it, in the colour of the hair instead of that of the skin. With 0 it is shaved off.
        if 'stubble' in one:
            line = -0.60 + 0.72 * smooth01((0.12 - z) / 0.95) ** 1.4
            area = np.maximum(smooth01((line - y) / 0.2), smooth01((-0.48 - y) / 0.05) * smooth01((0.42 - x) / 0.1)) * smooth01((y + 1.5) / 0.3) * smooth01((z + 1.0) / 0.25) * on
            area = area * (1 - np.clip(3 - 2.5 * np.hypot(x / 0.24, (y + 0.735) / 0.075), 0, 1))
            deep = np.log((skin @ GREY) / (colour @ GREY))
            s = np.clip((np.log(skin @ GREY) - np.log(np.maximum(head, 1e-3) @ GREY)) / deep, 0, 1)
            k = np.clip(s * one['stubble'], 0, 0.97)
            k = (k * area)[..., None]
            plain = np.log(skin) + (np.log(np.maximum(head, 1e-3)) - np.log(skin)) * (1 - smooth(s, 0.05, 0.3) * area)[..., None]
            head = np.where(on[..., None], np.exp(plain * (1 - k) + np.log(np.maximum(colour, 2e-3)) * k), head)
            mask = np.maximum(mask, 0.5 * k[..., 0])
        # Skin that was taken from photos: as much of it as its last channel says, and dark hair of it shines like hair.
        if one.get('skinned'):
            own = np.asarray(own_skin(one['skinned']), np.float32)
            k = own[..., 3:] / 255 * on[..., None]
            head = np.exp(np.log(np.maximum(head, 2e-3)) * (1 - k) + np.log(np.maximum(linear(own[..., :3]), 2e-3)) * k)
            if one.get('level'):
                # Where this hair begins, it shines like hair, and the forehead beside it like skin.
                dark = np.log(skin @ GREY) - np.log(np.maximum(ndimage.gaussian_filter(head @ GREY, 1.5), 2e-3))
                over = own[..., 3] / 255 * on * np.maximum(smooth(y, 0.42, 0.5), smooth(x, 0.64, 0.74) * smooth(y, -0.35, -0.2))
                mask = mask * (1 - over) + np.clip((dark - 0.7) / 0.6, 0, 1) * over
                # The brows are where his skin has them: hair, and not wet skin with the sky in it.
                spot_ = on * smooth(y, 0.04, 0.1) * (1 - smooth(y, 0.44, 0.54)) * (1 - smooth(x, 0.66, 0.74)) * smooth(z, -0.6, -0.5) * (1 - smooth(0.19 - y, 0.0, 0.1) * (1 - smooth(x, 0.5, 0.58)))
                lum_ = np.log(np.maximum(ndimage.gaussian_filter(head @ GREY, 1.0), 2e-3))
                brow_ = np.clip((ndimage.gaussian_filter(ndimage.maximum_filter(lum_, 41), 10) - lum_ - 0.45) / 0.5, 0, 1)
                mask = mask * (1 - spot_) + brow_ * spot_
                if one.get('ears'):
                    # An ear can have the colour of the hair of the library: there is no hair on it.
                    cx, cy, rx, ry = one['ears']
                    u_, v_ = np.meshgrid(np.arange(HEAD), np.arange(HEAD))
                    mask = mask * np.prod([smooth(((u_ - c) / rx) ** 2 + ((v_ - cy) / ry) ** 2, 0.9, 1.15) for c in (cx, HEAD - cx)], 0)
                # Hair keeps some light from the skin beside it.
                near_ = ndimage.gaussian_filter(mask * smooth(y, 0.3, 0.4), 11) * (1 - mask) * smooth(y, 0.3, 0.42)
                head = head * np.exp(-0.9 * near_[..., None] * np.array([0.9, 1.0, 1.05], np.float32))
        if one.get('lashes'):
            k = (lashes() * one['lashes'] * on)[..., None]
            head = np.exp(np.log(np.maximum(head, 2e-3)) * (1 - k) + np.log(want('#120a07')) * k)
        if one.get('iris'):
            # An iris that is larger or smaller in its eye, as on the photos.
            cx, cy, iris, _ = [k * HEAD / 1000 for k in pictures.IRIS]
            v, u = np.mgrid[0:HEAD, 0:HEAD] + 0.5
            r = np.hypot(u - cx, v - cy)
            edge = 0.064 * HEAD
            from_ = np.interp(r, [0, iris * one['iris'], edge], [0, iris, edge]) / np.maximum(r, 1e-3)
            eye = np.stack([ndimage.map_coordinates(head[..., c], [cy + (v - cy) * from_ - 0.5, cx + (u - cx) * from_ - 0.5], order=1) for c in range(3)], -1)
            head = np.where((r < edge)[..., None], eye, head)
        # Dark brown, when nothing was said about them.
        if one.get('eyes', BROWN):
            cx, cy, iris, _ = [k * HEAD / 1000 for k in pictures.IRIS]
            v, u = np.mgrid[0:HEAD, 0:HEAD] + 0.5
            r = np.hypot(u - cx, v - cy)
            k = (smooth(r, iris * 0.36, iris * 0.5) * (1 - smooth(r, iris * 0.92, iris * 1.02)))[..., None]
            lum = (head @ GREY)[..., None]
            head = head * (1 - k) + k * want(one.get('eyes', BROWN)) * np.clip(lum / np.median(lum[(r > iris * 0.5) & (r < iris * 0.9)]), 0.4, 2)
        if one.get('whites'):
            # The white of an eye is never white, and the lid above it throws a shadow on it.
            cx, cy, iris, _ = [k * HEAD / 1000 for k in pictures.IRIS]
            r = np.hypot(u - cx, v - cy)
            ball = 1 - smooth(r, 0.060 * HEAD, 0.064 * HEAD)
            k = (ball * smooth(r, iris * 0.96, iris * 1.06))[..., None]
            head = head * (1 - k + k * want(one['whites']) / np.maximum(0.05, np.quantile(head[(r > iris * 1.1) & (r < iris * 2)], 0.85, 0)))
            shadow = smooth(cy - v, iris * -0.3, iris * 1.0) * 0.55 + smooth(np.abs(u - cx), iris * 1.0, iris * 2.2) * 0.45
            head = head * (1 - ball * np.clip(shadow, 0, 0.75))[..., None]
        # Another colour of hair keeps the light and dark of every hair, and can be lighter at the ends.
        if one.get('hair_'):
            strong = (mask > 0.75) & on & (y > -0.2)
            base = float(np.median((head @ GREY)[strong])) if strong.sum() > 2000 else float(hair @ GREY)

            def dye(a, k, height, base=base):
                lum = np.clip((a @ GREY) / base, 0.2, 2.2)[..., None] ** one.get('depth', 0.75)
                to = colour
                if one.get('streaks'):
                    other, share, low, high = one['streaks']
                    v, u = np.mgrid[0:a.shape[0], 0:a.shape[1]]
                    lines = ndimage.gaussian_filter(rnd.normal(size=a.shape[:2]), (14, 1.6)) * 9
                    s = np.clip(share + 0.9 * lines * share, 0, 1) * smooth(height, low, high)
                    to = colour * (1 - s[..., None]) + want(other) * s[..., None]
                return a * (1 - k[..., None]) + to * lum * k[..., None]
            beardless = np.where((y < -0.42) & (z > -0.6) | ((near > 0.02) & (z > -0.4)), 0, mask)
            # A parting is a line of hair as well, not a patch of the old colour.
            whole = np.where((y > 0.45) & on, ndimage.grey_closing(beardless, size=(41, 41)), beardless)
            # The back of the head is hair, and a band around it gets the same colour.
            whole = np.maximum(whole, smooth(-z, 1.0, 1.25) * smooth(y, -0.3, 0.0) * on)
            head = dye(head, np.where(what == 3, 0, whole), y)
            if one.get('skinned'):
                # Hair from a photo has its own colour already.
                k = own[..., 3:] / 255 * (on * smooth(y, 0.4, 0.5))[..., None]
                head = np.exp(np.log(np.maximum(head, 2e-3)) * (1 - k) + np.log(np.maximum(linear(own[..., :3]), 2e-3)) * k)
            if one.get('even'):
                # Hair from photos ends at a line around the head: what lies below it gets the same colour, or there would be a band around the head.
                strand = np.where(what == 3, 0, whole) * (on & (y > -1.2))
                above = np.median(head[(strand > 0.8) & (y > 0.5)], 0)
                blur = lambda a: ndimage.gaussian_filter(a.astype(np.float32), 18)
                much_ = np.maximum(blur(strand), 1e-3)
                mean = np.stack([blur(head[..., c] * strand) for c in range(3)], -1) / much_[..., None]
                head = head * np.clip(above / np.maximum(mean, 1e-4), 0.2, 4) ** (one['even'] * strand * np.minimum(1, much_ * 4) * (1 - 0.7 * smooth(y, 0.5, 0.9)))[..., None]
            if loose.size:
                there = hair_[:, HEAD:] > 0.5
                loose = dye(loose, np.ones(loose.shape[:2]), np.full(loose.shape[:2], one.get('ends', 0.9)), float(np.median((loose @ GREY)[there])))
            hair = colour
        if one.get('skinned'):
            # Beside the skin lies the skin beside it: the picture is cut above the middle of the forehead, and the old hair in that cut shone through as a dark notch.
            far, at_ = ndimage.distance_transform_edt(~on, return_indices=True)
            beside = (what == 0) & (far < 14)
            head[beside], mask[beside] = head[tuple(at_)][beside], mask[tuple(at_)][beside]
            whole_ = own_hair(one['skinned'])
            if whole_ is not None:
                # Painted whole, skin and hair and all: nothing of the library is left but the eyes and the mouth.
                k = (own[..., 3] > 128) & (what != 3) & (what != 4)
                k &= ~((lashes() > 0.02) & on)
                head[k], mask[k] = np.maximum(linear(own[..., :3]), 2e-3)[k], whole_[k]
        out = picture_.copy()
        out[..., :3] = screen(np.concatenate([head, loose], 1)).round().clip(0, 255).astype(np.uint8)
        out[:, :HEAD, 3] = (np.clip(mask, 0, 1) * 255).round().astype(np.uint8)
        light = lambda v: [round(float(c), 4) for c in v]
        return out, {**info, 'skin': light(skin), 'hair_': light(hair)}


def lashes(hole=(46, 98, 279, 301)):
    """A dark line on the edge of the upper lid, and a thin one below. `hole` is where the eye is on the picture: from, to, top, bottom."""
    a, b, top, low = hole
    v, u = np.mgrid[0:HEAD, 0:HEAD] + 0.5
    d = np.abs(u - HEAD / 2)
    t = (d - (a + b) / 2) / ((b - a) / 2)
    curve = np.sqrt(np.clip(1 - t ** 2, 0, 1))
    mid = (top + low) / 2 + 1.5 * t
    upper = np.exp(-(((v - (mid - (mid - top) * curve)) / 2.0) ** 2)) * np.clip((1.12 - np.abs(t)) / 0.15, 0, 1) * (0.7 + 0.3 * np.clip(t, 0, 1))
    under = np.exp(-(((v - (mid + (low - mid) * curve)) / 1.6) ** 2)) * np.clip((1.05 - np.abs(t)) / 0.2, 0, 1) * (0.25 + 0.3 * np.clip(t, 0, 1))
    return np.maximum(upper, under)


def main(library, folder, names):
    OUT.mkdir(parents=True, exist_ok=True)
    make = Maker(library, folder)
    dressed = {sex: bake.dress(folder, sex)[:2] for sex in ('man', 'woman') if any((n[0] == 'm') == (sex == 'man') for n in names)}
    known = {}
    for key in names:
        one = LIKENESSES[key]
        sex = 'man' if key[0] == 'm' else 'woman'
        parts, joints = dressed[sex]
        who = make.body(one, sex == 'man')
        face = {k: one[k] for k in ('who', 'hair', 'beard_', 'old', 'pale', 'hairline', 'rest', 'joy', 'keeps') if k in one}
        if one.get('smile'):
            face['smile'] = smile(folder, who, one)
        part = bake.with_moods(folder, who, face, lambda: bake.head_of(who, who.bones, parts['shirt'], joints, 14.55 if sex == 'man' else None), make.get(one['who'], sex == 'man').pos if one.get('measured') else None)
        eyes = (joints['eyeL'] + joints['eyeR']) / 2
        # The map is of the head as it was before it was sculpted: a brow is a brow, however low it hangs.
        plain = make.get(one['who'], sex == 'man')
        flat = bake.with_moods(folder, plain, face, lambda: bake.head_of(plain, plain.bones, parts['shirt'], joints, 14.55 if sex == 'man' else None))
        wide = 1.5 if 'opacity' in who.stuff else 1.0
        flat.uv = flat.uv * [wide, 1]
        flat.tri = flat.tri[flat.fade[flat.tri].max(1) <= 200]
        where = bake.paint(flat, (HEAD, HEAD), flat.pos - eyes, over=4)
        x, y = where[..., 0], where[..., 1]
        row, col = np.mgrid[0:HEAD, 0:HEAD] / HEAD
        what = np.where(np.isnan(x), 0, np.where((row > 0.6) & (col < 0.35) & bake.at_mouth(where), 4, np.where((row > 0.6) & ((y > -1.2) | (where[..., 2] < -1.3)), 2, 1)))
        iris = np.hypot(row - pictures.IRIS[1] / 1000, col - pictures.IRIS[0] / 1000) < 0.036
        spots = (np.nan_to_num(where, nan=9), what)
        photo = make.face_photo(one, (spots[0], np.where(iris, 3, what)))
        picture_, bump_, info = pictures.head(library, key, spots, face, screen(photo).round().astype(np.uint8))
        picture_, info = make.paint(one, picture_, info, (spots[0], np.where(iris, 3, what)))
        if one.get('skinned'):
            # The folds of the library are of somebody else: a good part of them goes where the skin is from a photo.
            own = own_skin(one['skinned']).getchannel('A').resize((HEAD // 2, HEAD // 2), Image.LANCZOS)
            k = np.asarray(own, np.float32)[..., None] / 255 * 0.65
            bump_[:, :HEAD // 2] = (bump_[:, :HEAD // 2] * (1 - k) + np.array([128, 128, 255]) * k).round().astype(np.uint8)
        if one.get('measured'):
            m = np.load(MEASURED / f"{one['measured']}.npz")
            if 'crest' in m:
                part.pos = crest(part.pos, part.uv * [wide, 1], eyes, m)
        if {'knots', 'tails'} & set(one.get('locks', {})):
            part, open_ = untied(part, eyes)
        if one.get('round'):
            part = rounded(part, eyes, one['round'])
        if one.get('grin'):
            grin(part, eyes, wide, *one['grin'])
        bitten = None
        if one.get('teeth'):
            part, bitten, rows = bite(part, eyes, wide, one.get('bite', 0))
            own = teeth.sheet([int(one['teeth'][i:i + 2], 16) for i in (1, 3, 5)], rows)
            on = own[..., 3] > 0
            picture_[:, :HEAD][on] = np.dstack([own[..., :3].round().astype(np.uint8), np.zeros(on.shape, np.uint8)])[on]
            bump_[:, :HEAD // 2][on[::2, ::2]] = (128, 128, 255)
            bitten = (len(part.pos) - len(bitten), bitten)
        more = None
        if wide != 1 and 'flow' in one.get('locks', {}):
            # The loose hair of the library goes, for locks of their own.
            part.uv, part.tri = part.uv * [wide, 1], part.tri[part.fade[part.tri].max(1) != LOOSE]
            picture_, bump_, wide = picture_[:, :HEAD], bump_[:, :HEAD // 2], 1.0
        if one.get('locks') and wide == 1:
            # Locks of their own, with their pictures next to that of the head.
            wide = 1.5
            how = one['locks']
            if 'flow' in how:
                picture_ = np.concatenate([picture_, locks.fine_sheet(how['colour'], *how.get('tones', (1, 1)), curl=how.get('curl', 0), wave=how.get('wave', 70), tip=how.get('tip', 0.9))], 1)
            else:
                tone = [screen(np.array(c) * np.array(info['hair_'])) for c in how.get('tones', (0.6, 3.2))]
                picture_ = np.concatenate([picture_, locks.sheet(*tone, curl=how.get('curl', 0.0))], 1)
            bump_ = np.concatenate([bump_, np.full((HEAD // 2, pictures.LOOSE // 2, 3), (128, 128, 255), np.uint8)], 1)
            info['wide'] = wide
            part.uv = part.uv / [wide, 1]
            skin_ = part.tri[part.fade[part.tri].max(1) <= 200]
            if 'flow' in how:
                bare_ = Part(part.stuff, part.pos, part.uv * [wide, 1], part.w, skin_)
                surface = bake.paint(bare_, (512, 512), part.pos, over=1)
                grown = [locks.flow(surface, m['comb'], m['thick'], f, seed=11 + i, tint=m['tint'] if 'tint' in m.files and np.ndim(how['colour']) > 1 else None, eyes=eyes) for i, f in enumerate(how['flow'])]
                grown += [locks.knot(eyes + np.array(k['at']), k, seed=5 + i) for i, k in enumerate(how.get('knots', []))]
                if 'knots' in how or 'tails' in how:
                    grown += [lid(loop, eyes, ((36 / HEAD - 1) / 0.5, 12 / HEAD)) for loop in open_]
                    picture_[:24, 24:48] = (*screen(np.exp(np.atleast_2d(how['colour'])[0]) * 0.8).round().astype(np.uint8), 255)
                if how.get('hoops'):
                    # Their colour is in a corner of the picture where nothing else is.
                    grown.append(locks.hoops(surface, how['hoops'], ((12 / HEAD - 1) / 0.5, 12 / HEAD)))
                    picture_[:24, :24] = (*[int(how['hoops'].get('colour', '#d9a648')[i:i + 2], 16) for i in (1, 3, 5)], 255)
                grown += [locks.tail(eyes + np.array(k['at']), k) for k in how.get('tails', [])]
                pos, uv, tri, more = [], [], [], []
                for a, b, c, d in grown:
                    tri.append(c + sum(map(len, pos)))
                    pos.append(a), uv.append(b), more.append(d)
                pos, uv, tri, more = [np.concatenate(v) for v in (pos, uv, tri, more)]
            else:
                pos, uv, tri, more = locks.grow(locks.Scalp(part.pos, skin_, eyes + [0, 0.15, -0.75], one['locks'].get('crown', (0, 0.9, -0.42))), one['locks']['tufts'])
            w = np.zeros((len(pos), part.w.shape[1]))
            w[:, BONES.index('head')] = 1
            hair = Part('head', pos, (uv * [0.5, 1] + [1, 0]) / [wide, 1], w, tri, np.full(len(pos), float(LOOSE)))
            bare, part = part, bake.join(part, hair)
            part.moods = np.concatenate([bare.moods, np.zeros((len(pos), bare.moods.shape[1]))])
        pictures.save(picture_, OUT / f'{key}.webp', OUT / f'{key}-hair.webp', 74, 70)
        if 'flow' in one.get('locks', {}):
            # Every hair of its own is in the colours; where there is hair may be a bit softer, and that is half of the file.
            soft = Image.fromarray(ndimage.gaussian_filter(picture_[..., 3].astype(np.float32), 1.2).round().astype(np.uint8)).convert('RGB')
            soft.save(OUT / f'{key}-hair.webp', quality=45, method=6)
        for quality in (64, 56, 48, 40):
            Image.fromarray(bump_).save(OUT / f'{key}-folds.webp', quality=quality, method=6)
            if (OUT / f'{key}-folds.webp').stat().st_size < 84_000:
                break
        known[key] = {'hair': one['hair'], **({'beard': True} if one.get('beard_') else {}), **({'old': True} if one.get('old') else {}), **info}
        light = lit(part, parts['shirt'], joints, np.asarray(Image.open(OUT / f'{key}-hair.webp').convert('L'), np.float32) / 255)
        if more is not None:
            light[-len(more):] = np.clip(0.35 + 0.65 * more, 0, 1)
        if bitten:
            light[bitten[0]:bitten[0] + len(bitten[1])] = bitten[1]
        write(OUT / f'{key}.bin', part, light, joints, wide)
        print(key, len(part.pos), 'corners', len(part.tri), 'triangles', *(f.stat().st_size for f in sorted(OUT.glob(f'{key}[.-]*'))), flush=True)
    # Several of these can run at the same time, each with their own names.
    with open(OUT / 'pros.json', 'a+') as f:
        fcntl.flock(f, fcntl.LOCK_EX)
        f.seek(0)
        all_ = {**json.loads(f.read() or '{}'), **known}
        f.truncate(0)
        f.write(json.dumps({k: v for k, v in sorted(all_.items()) if k in LIKENESSES}, separators=(',', ':')) + '\n')


LIDS = 0.95


def lit(part, shirt, joints, sheet):
    """How much light every corner gets: as in bake.py."""
    whole = bake.join(part, shirt)
    light = bake.shade(whole.pos, whole.tri)(part)
    x, y = [np.clip((part.uv[:, i] * sheet.shape[1 - i]).astype(int), 0, sheet.shape[1 - i] - 1) for i in (0, 1)]
    light = light + (0.5 - 0.5 * light) * np.where(part.fade > 0, 0, sheet[y, x])
    light = np.where(part.fade == EYE, np.maximum(light, 0.72), np.where(part.fade == LOOSE, 0.55 + 0.45 * light, light))
    light = np.where(part.fade == MOUTH, 0.1, light)
    eyes = (joints['eyeL'] + joints['eyeR']) / 2
    front = (part.fade < 200) * smooth01(1.6 - np.linalg.norm((part.pos - eyes) / [0.75, 0.45, 0.8], axis=1))
    # Under his brows nobody is as dark as the corners there say: a lid is thin and bright, and light comes off the cheeks.
    lids = (part.fade < 200) * sum(smooth01(1.9 - np.linalg.norm((part.pos - joints[k] - [0, 0.06, 0.12]) / [0.26, 0.17, 0.3], axis=1)) for k in ('eyeL', 'eyeR'))
    return 1 - (1 - light) * (1 - np.maximum(0.55 * front, LIDS * np.clip(lids, 0, 1)))


def write(path, part, light, joints, wide):
    """One head, in the same measures as bodies.bin."""
    uv = part.uv[part.tri].mean(1) * [wide, 1]
    at = part.pos[part.tri].mean(1)
    solid = part.tri[(part.fade[part.tri].max(1) <= 200) & ~((uv[:, 0] < 0.36) & (uv[:, 1] > 0.6) & (at[:, 2] > -0.5 + joints['head'][2]) & (at[:, 1] > joints['head'][1]) & (np.abs(at[:, 0]) < 0.5))]
    few = Part(part.stuff, part.pos, part.uv, part.w, solid).simplify(bake.FEW['head'], 1.0)
    _, weld = np.unique(part.pos.round(3), axis=0, return_inverse=True)
    weld = weld.ravel()
    total = np.bincount(weld)[:, None]
    same = lambda v: (np.stack([np.bincount(weld, c) for c in v.T], 1) / total)[weld]
    w, pos, moods = same(part.w), same(part.pos), same(part.moods)
    order = np.argsort(-w, 1, kind='stable')[:, :4]
    four = np.take_along_axis(w, order, 1)
    four = np.round(four / four.sum(1, keepdims=True) * 255)
    four[:, 0] += 255 - four.sum(1)
    size = float(np.abs(pos).max())
    blobs, at_ = [], 0

    def put(a, kind):
        nonlocal at_
        b = np.ascontiguousarray(a.astype(kind)).tobytes()
        b += b'\0' * (-len(b) % 4)
        blobs.append(b)
        at_ += len(b)
        return at_ - len(b)

    head = {'n': len(pos), 'size': size, 'tri': [put(part.tri, '<u2'), 3 * len(part.tri)], 'few': [put(few, '<u2'), 3 * len(few)], 'pos': put(np.round(pos / size * 32767), '<i2'),
            'uv': put(np.clip(np.round(part.uv * 65535), 0, 65535), '<u2'), 'weld': put(weld, '<u2'), 'bone': put(order, 'u1'), 'weight': put(four, 'u1'),
            'fade': put(np.round(part.fade), 'u1'), 'light': put(np.round(light * 255), 'u1'), 'moods': {}}
    for i, name in enumerate(MOODS):
        d = moods[:, 3 * i:3 * i + 3]
        m = float(np.abs(d).max())
        head['moods'][name] = {'at': put(np.round(d / m * 127), 'i1'), 'size': m}
    text = json.dumps(head, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    path.write_bytes(gzip.compress(len(text).to_bytes(4, 'little') + text + b''.join(blobs), 9, mtime=0))


if __name__ == '__main__':
    main(Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3].split(',') if len(sys.argv) > 3 else list(LIKENESSES))
