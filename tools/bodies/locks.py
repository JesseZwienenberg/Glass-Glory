"""
Hair in locks, for likeness.py: ribbons that grow out of a head and fall the way somebody wears their hair, each with a picture of a lock on it. Together with the hair
on the head itself, which stays under it, that is thick hair with an edge of its own.

A place on the head is said from the crown: how many degrees down from there, and which way, 0 to the front and 90 to the left of the body.
"""
import numpy as np
import trimesh
from PIL import Image, ImageDraw
from scipy import ndimage

import strands

"""The picture of the locks: so many next to each other and under each other, on 512 by 1024 dots."""
ACROSS, DOWN = 4, 4
WIDE, HIGH = 512, 1024
FINE = 3


def unit(v):
    return v / np.maximum(1e-9, np.linalg.norm(v, axis=-1, keepdims=True))


def sheet(colour, light, seed=4, curl=0.0):
    """Sixteen locks, root above and points below, as colour and how much of it is there; with `curl` they wind. `colour` and `light` are dark and lit hair, 0 to 255."""
    rng = np.random.default_rng(seed)
    w, h = WIDE // ACROSS, HIGH // DOWN
    rgb = Image.new('RGB', (WIDE * FINE, HIGH * FINE), tuple(int(c) for c in colour))
    alpha = Image.new('L', (WIDE * FINE, HIGH * FINE))
    pens = ImageDraw.Draw(rgb), ImageDraw.Draw(alpha)
    colour, light = np.array(colour, float), np.array(light, float)
    for k in range(ACROSS * DOWN):
        x0, y0 = k % ACROSS * w, k // ACROSS * h
        # A lock comes together in one, two or three points.
        ends = np.sort(rng.uniform(0.3, 0.7, rng.integers(1, 4)))
        bend = rng.uniform(-0.16, 0.16)
        hairs = 260
        ring = rng.uniform(1.6, 2.6)
        for i in range(hairs):
            a = rng.uniform(0.07, 0.93)
            end = ends[np.argmin(np.abs(ends - a))]
            to = end + (a - end) * rng.uniform(0.0, 0.4)
            far = 1 - 0.32 * abs(a - 0.5) - rng.uniform(0, 0.2) ** 1.0
            t = np.linspace(0, far, 25 if curl else 9)
            x = a + (to - a) * t ** 1.6 + bend * np.sin(np.pi * t)
            if curl:
                # Curls keep to the lock: they are smaller at its edges.
                x = 0.5 + (x - 0.5) * (1 - curl) + curl * 0.5 * np.sin(2 * np.pi * ring * t + 2.5 * a) * np.minimum(1, t * 4)
            tone = colour + (light - colour) * rng.random() ** 2.2 * (0.45 + 0.55 * np.sin(np.pi * (i / hairs)))
            for j in range(len(t) - 1):
                line = [((x0 + x[j] * w) * FINE, (y0 + 2 + t[j] * (h - 6)) * FINE), ((x0 + x[j + 1] * w) * FINE, (y0 + 2 + t[j + 1] * (h - 6)) * FINE)]
                thick = max(2, int(round(FINE * (1.7 - 0.9 * t[j]))))
                pens[0].line(line, fill=tuple(int(c) for c in tone), width=thick)
                pens[1].line(line, fill=255, width=thick)
    rgb = np.asarray(rgb.resize((WIDE, HIGH), Image.BOX), np.float32)
    alpha = np.asarray(alpha.resize((WIDE, HIGH), Image.BOX), np.float32)
    # Between the hairs their colour goes on, for the small copies of the picture.
    there = (alpha > 60).astype(np.float32)
    soft = np.stack([ndimage.gaussian_filter(rgb[..., c] * there, 4) for c in range(3)], 2) / np.maximum(1e-3, ndimage.gaussian_filter(there, 4))[..., None]
    rgb = np.where(there[..., None] > 0, rgb, np.where(soft.max(2, keepdims=True) > 1, soft, colour))
    return np.dstack([rgb, alpha]).clip(0, 255).round().astype(np.uint8)


class Scalp:
    """The surface that hair grows on, as rays from the middle of a head."""

    def __init__(self, pos, tri, middle, crown):
        self.mesh = trimesh.Trimesh(pos, tri, process=False)
        self.middle = middle
        self.up = unit(np.array(crown, float))
        self.front = unit(np.array([0, 0, 1.0]) - self.up * self.up[2])
        self.left = np.cross(self.up, self.front)

    def at(self, down, way):
        """Places on the head and which way is out there, for degrees from the crown and around it."""
        r, a = np.radians(down), np.radians(way)
        d = np.cos(r)[:, None] * self.up + np.sin(r)[:, None] * (np.cos(a)[:, None] * self.front + np.sin(a)[:, None] * self.left)
        start = self.middle + d * 6
        hit, ray, _ = self.mesh.ray.intersects_location(start, -d, multiple_hits=False)
        out = np.tile(self.middle, (len(d), 1)) + d * 1.0
        out[ray] = hit
        return out, d


def grow(scalp, tufts, seed=11, steps=7):
    """
    `tufts` are kinds of locks: how many, from where (down and way, from and to), how far they go down and around, how wide, how far they stand out in the middle and at the
    end, and how much they wave. Locks that are `combed` back have their points at the root: the fine hairs of a hairline. Gives corners, places on the sheet (0 to 1), triangles and light.
    """
    rng = np.random.default_rng(seed)
    pos, uv, tri, light = [], [], [], []
    for one in tufts:
        for i in range(one['many']):
            r = lambda key: rng.uniform(*one[key])
            down0 = r('down')
            # Evenly around, with some disorder.
            a, b = one['way']
            way0 = a + (b - a) * (i + rng.uniform(0.1, 0.9)) / one['many']
            t = np.linspace(0, 1, steps + 1)
            go, turn = r('go'), r('turn')
            wave, phase = r('wave'), rng.uniform(0, 2 * np.pi)
            down = down0 + go * t
            round_ = np.maximum(0.25, np.sin(np.radians(down)))
            way = way0 + (turn * t ** 1.4 + wave * np.sin(phase + 4.2 * t)) / round_
            p, out = scalp.at(down, way)
            # Smooth the way over bumps of the head.
            p[1:-1] = 0.5 * p[1:-1] + 0.25 * (p[:-2] + p[2:])
            lift, end = r('lift') * low, r('end') * low
            high = -0.03 + (lift + 0.03) * np.sin(np.pi * np.minimum(1, t * 1.15) ** 0.8) * (1 - t ** 3) + (end + 0.03) * t ** 2
            p = p + out * high[:, None]
            along = np.gradient(p, axis=0)
            flat = unit(np.cross(along, out))
            roll = np.radians(rng.normal(0, 12))
            flat = flat * np.cos(roll) + out * np.sin(roll)
            half = r('wide') / 2 * (1 - 0.35 * t ** 2)
            base = len(pos)
            cell = rng.integers(ACROSS * DOWN)
            cx, cy = cell % ACROSS / ACROSS, cell // ACROSS / DOWN
            tone = rng.uniform(0.82, 1.08)
            for k in range(steps + 1):
                for s in (-1, 1):
                    pos.append(p[k] + flat[k] * s * half[k])
                    uv.append([cx + (0.5 + 0.485 * s) / ACROSS, cy + (0.012 + 0.976 * (1 - t[k] if one.get('combed') else t[k])) / DOWN])
                    light.append(tone * (0.5 + 0.5 * min(1, t[k] * 1.6)))
            for k in range(steps):
                q = base + 2 * k
                tri += [(q, q + 1, q + 3), (q, q + 3, q + 2)]
    return np.array(pos), np.array(uv), np.array(tri), np.array(light)


def fine_sheet(bases, dark, light, seed=4, curl=0.0, wave=70, tip=0.9, many=7):
    """Sixteen locks as in `sheet`, but hair by hair (strands.py): thin at the points, with gaps and with depth. `bases` is the colour of the hair in logs of light, or two of them (the first eight locks and the others), `dark` and `light` how far it goes down and up from there."""
    from pictures import screen
    rng = np.random.default_rng(seed)
    w, h = WIDE // ACROSS, HIGH // DOWN
    rgb, alpha = np.zeros((HIGH, WIDE, 3), np.float32), np.zeros((HIGH, WIDE), np.float32)
    down = np.zeros((h, h, 2), np.float32)
    down[..., 1] = 1
    bases = np.atleast_2d(np.asarray(bases, np.float32))
    for k in range(ACROSS * DOWN):
        x0, y0 = k % ACROSS * w, k // ACROSS * h
        dens, stop = np.zeros((h, h), np.float32), np.zeros((h, h), np.float32)
        a = (h - w) // 2
        side = 0.16 + 0.10 * (curl > 0)
        dens[2:int(h * 0.16), a + int(w * side):a + int(w * (1 - side))] = 1
        stop[1:h - 2, a + 4:a + w - 4] = 1
        c, high, tone = strands.strands(dens, down, rng, size=h, over=2, locks=many, each=30, length=(h * 0.55, h * 0.93), wide=w * 0.19, curl=curl * w * 0.16, wave=wave, mess=0.10, thin=1.5, tip=tip, stop=stop)
        s = strands.shade(c, high, tone)
        s = np.where(s < 0, s * dark, s * light)
        # Under the hair there, darker, so that the small copies of the picture have no holes of another colour.
        there = (c > 0.15).astype(np.float32)
        soft = ndimage.gaussian_filter(s * there, 3) / np.maximum(1e-3, ndimage.gaussian_filter(there, 3))
        s = np.where(there > 0, s, soft)
        base = bases[k * len(bases) // (ACROSS * DOWN)]
        if k * len(bases) // (ACROSS * DOWN):
            # A light lock starts in the colour of the others, and dark hairs run through it.
            hair = ndimage.gaussian_filter1d(rng.normal(size=w), 1.6)
            share = (smooth_(np.arange(h) / h / 0.45 + 0.1)[:, None] * (0.72 + 0.28 * np.tanh(hair / hair.std() * 1.2))[None]).clip(0, 1)[..., None]
            base = bases[0] * (1 - share) + base * share
        rgb[y0:y0 + h, x0:x0 + w] = np.exp(base + s[:, a:a + w, None])
        alpha[y0:y0 + h, x0:x0 + w] = np.clip(c[:, a:a + w] * 1.35, 0, 1)
    return np.dstack([screen(rgb), alpha * 255]).clip(0, 255).round().astype(np.uint8)


def flow(where, comb, thick, one, seed=11, steps=7, tint=None, eyes=(0, 0, 0)):
    """
    Locks that lie the way the hair of somebody was combed. `where` is the place of every dot of the picture of the head, `comb` the way the hair goes there (across and down the picture), `thick` how much loose
    hair there is (0 to 1). `one` says how many, how long, wide and high (`lift` in the middle, `end` at the point), how far they turn away (`mess`) and wind (`curl`, over `wave`), and where most of them are
    (`top`: how much more on top than at the sides; `front`: at the front; `box`: only between these places, from `eyes`). Straight hair needs fewer `steps` than curls. Gives the same as `grow`.
    """
    steps = one.get('steps', 7 if one.get('curl', 0) > 0.25 else 5)
    from scipy.spatial import cKDTree
    rng = np.random.default_rng(seed)
    there = ~np.isnan(where[..., 0])
    size = where.shape[0]
    zoom = lambda a: np.stack([ndimage.zoom(a[..., c].astype(np.float32), size / a.shape[0], order=1) for c in range(a.shape[-1])], -1)
    comb, thick = zoom(comb), zoom(thick[..., None])[..., 0]
    k = there.astype(np.float32)
    soft = lambda a, s: ndimage.gaussian_filter(a, s)
    flat = np.where(there[..., None], where, 0)
    place = np.stack([soft(flat[..., c], 1.5) for c in range(3)], -1) / np.maximum(1e-3, soft(k, 1.5))[..., None]
    pu, pv = np.gradient(place, axis=1), np.gradient(place, axis=0)
    way = unit(pu * comb[..., :1] + pv * comb[..., 1:])
    out = unit(np.cross(pv, pu))
    middle = np.nanmean(where[there & (np.arange(size)[:, None] < size * 0.35)], 0)
    out = out * np.sign((out * (place - middle)).sum(-1, keepdims=True))
    inner = ndimage.binary_erosion(there, iterations=2)
    pick = np.argwhere(inner & (np.arange(size)[:, None] < size * 0.56))
    at = where[pick[:, 0], pick[:, 1]]
    tree = cKDTree(at)
    ways, outs = way[pick[:, 0], pick[:, 1]], out[pick[:, 0], pick[:, 1]]
    much = thick[pick[:, 0], pick[:, 1]].astype(float)
    hairy = much.copy()
    tints = None if tint is None else zoom(tint[..., None])[pick[:, 0], pick[:, 1], 0]
    y = at[:, 1] - middle[1]
    much = much * (1 + one.get('top', 0) * smooth_((y - 0.2) / 0.5) + one.get('front', 0) * smooth_((at[:, 2] - middle[2] - 0.2) / 0.4))
    # A place on the picture stands for more or less of the head.
    area = np.linalg.norm(np.cross(pu, pv), axis=-1)[pick[:, 0], pick[:, 1]]
    much = much * area
    if 'box' in one:
        # Only from here: between these places across, up and to the front, from the middle between the eyes.
        for axis, (low_, high_) in enumerate(one['box']):
            much = much * ((at[:, axis] - eyes[axis] > low_) & (at[:, axis] - eyes[axis] < high_))
    start = rng.choice(len(at), one['many'], p=much / much.sum())
    pos, uv, tri, light = [], [], [], []
    for i in start:
        r = lambda key: rng.uniform(*one[key])
        long_, turn = r('long'), np.radians(rng.normal(one.get('turn', 0), one.get('mess', 16)))
        p, v = at[i].copy(), None
        line, outs_ = [p], [outs[i]]
        phase, wind = rng.uniform(0, 2 * np.pi), one.get('curl', 0) * rng.uniform(0.6, 1.3)
        for s in range(steps):
            d, j = tree.query(line[-1], k=6)
            w = np.exp(-d / 0.05)[:, None]
            o, g = unit((outs[j] * w).sum(0)), unit((ways[j] * w).sum(0))
            g = g * np.cos(turn) + np.cross(o, g) * np.sin(turn)
            if wind:
                a = wind * np.cos(phase + 2 * np.pi * s / one.get('wave', 5))
                g = g * np.cos(a) + np.cross(o, g) * np.sin(a)
            v = g if v is None else unit(v + g)
            q = line[-1] + v * long_ / steps
            d, j = tree.query(q, k=4)
            w = np.exp(-d / 0.04)[:, None]
            o = unit((outs[j] * w).sum(0))
            q = q - o * ((q - (at[j] * w).sum(0) / w.sum()) * o).sum()
            line.append(q)
            outs_.append(o)
        p, o = np.array(line), np.array(outs_)
        # Not further over the bare skin than `past`: a fringe ends where theirs does.
        low = 1
        d, j = tree.query(p)
        over = np.cumsum((hairy[j] < 0.25) | (d > 0.05)) * long_ / steps
        keep = np.searchsorted(over, one.get('past', 9) * rng.uniform(0.5, 1.5), side='right') / (steps + 1)
        if d.max() > 0.05:
            # Nor into the air under the nape.
            keep = min(keep, np.argmax(d > 0.05) / (steps + 1))
        if keep < 1:
            keep = max(keep, one.get('least', 0.25))
            low = 0.4 + 0.6 * keep
            a = np.linspace(0, steps * keep, steps + 1)
            b = np.minimum(a.astype(int), steps - 1)
            f = (a - b)[:, None]
            p, o = p[b] * (1 - f) + p[b + 1] * f, unit(o[b] * (1 - f) + o[b + 1] * f)
        p[1:-1] = 0.5 * p[1:-1] + 0.25 * (p[:-2] + p[2:])
        t = np.linspace(0, 1, steps + 1)
        lift, end = r('lift') * low, r('end') * low
        high = -0.02 + (lift + 0.02) * np.sin(np.pi * np.minimum(1, t * 1.1) ** 0.8) * (1 - t ** 3) + (end + 0.02) * t ** 2
        p = p + o * high[:, None]
        side = unit(np.cross(np.gradient(p, axis=0), o))
        roll = np.radians(rng.normal(0, 10))
        side = side * np.cos(roll) + o * np.sin(roll)
        half = r('wide') / 2 * (1 - 0.2 * t ** 2)
        base = len(pos)
        cell = rng.integers(ACROSS * DOWN)
        if tint is not None:
            # The other colour where the hair has that one.
            cell = cell % (ACROSS * DOWN // 2) + (rng.uniform() < one.get('tinted', tints[tree.query(p)[1]].mean())) * (ACROSS * DOWN // 2)
        cx, cy = cell % ACROSS / ACROSS, cell // ACROSS / DOWN
        flip = rng.choice([-1, 1])
        tone = rng.uniform(*one.get('light', (0.66, 1.0)))
        for n in range(steps + 1):
            for s in (-1, 1):
                pos.append(p[n] + side[n] * s * half[n])
                uv.append([cx + (0.5 + 0.485 * s * flip) / ACROSS, cy + (0.012 + 0.976 * t[n]) / DOWN])
                light.append(tone * (0.5 + 0.5 * min(1, t[n] * 2.5)))
        for n in range(steps):
            q = base + 2 * n
            tri += [(q, q + 1, q + 3), (q, q + 3, q + 2)]
    return np.array(pos), np.array(uv), np.array(tri), np.array(light)


def knot(at, one, seed=5, steps=9):
    """
    A bun, or hair tied up on top: locks wound around a ball with its middle at `at`. `size` is how far it goes to the sides, up and back, `wide` and `many` are about its locks, `mess` how crooked they lie, `lean` how
    far the knot hangs back. `spray` are the curls that fall out of it, `long` and `curl` are theirs.
    """
    rng = np.random.default_rng(seed)
    size = np.array(one['size'], float)
    lean = one.get('lean', 0.3)
    pos, uv, tri, light = [], [], [], []

    def strip(p, side, half, tone):
        base, n = len(pos), len(p)
        cell = rng.integers(ACROSS * DOWN)
        if 'light_ends' in one:
            cell = cell % (ACROSS * DOWN // 2) + (rng.uniform() < one['light_ends']) * (ACROSS * DOWN // 2)
        cx, cy = cell % ACROSS / ACROSS, cell // ACROSS / DOWN
        flip = rng.choice([-1, 1])
        for i in range(n):
            t = i / (n - 1)
            for s in (-1, 1):
                pos.append(p[i] + side[i] * s * half[i])
                uv.append([cx + (0.5 + 0.485 * s * flip) / ACROSS, cy + (0.012 + 0.976 * t) / DOWN])
                light.append(tone[i])
        for i in range(n - 1):
            q = base + 2 * i
            tri.extend([(q, q + 1, q + 3), (q, q + 3, q + 2)])

    t = np.linspace(0, 1, steps)
    for i in range(one['many']):
        axis = unit(np.array([0, np.cos(lean), -np.sin(lean)]) + rng.normal(0, one.get('mess', 0.35), 3))
        u = unit(np.cross(axis, rng.normal(size=3)))
        v = np.cross(axis, u)
        high = np.clip(rng.uniform(-0.85, 0.85) + rng.normal(0, 0.25) * (t - 0.5), -0.95, 0.95)
        turn = rng.uniform(1.6, 3.6) * t
        ball = (np.cos(turn)[:, None] * u + np.sin(turn)[:, None] * v) * np.sqrt(1 - high ** 2)[:, None] + axis * high[:, None]
        far = rng.uniform(0.84, 1.04) + 0.05 * np.sin(np.pi * t) - 0.16 * (np.abs(t - 0.5) * 2) ** 4
        p = at + ball * size * far[:, None]
        out = unit(ball / size)
        side = unit(np.cross(np.gradient(p, axis=0), out))
        roll = rng.normal(0, 0.3)
        side = side * np.cos(roll) + out * np.sin(roll)
        # Deep between the locks, and under the ball, it is dark.
        strip(p, side, np.full(steps, rng.uniform(*one['wide']) / 2), np.clip(rng.uniform(0.7, 1.05) * (0.45 + 0.6 * smooth_((far - 0.78) / 0.24)) * (0.72 + 0.28 * smooth_((ball[:, 1] + 0.8) / 1.1)), 0, 1))
    for i in range(one.get('spray', 0)):
        a = rng.uniform(0, 2 * np.pi)
        way = unit(np.array([np.cos(a), rng.uniform(*one.get('rise', (-0.1, 0.7))), np.sin(a)]))
        long_ = rng.uniform(*one.get('long', (0.3, 0.7)))
        p = at + way * size * 0.85 + way * (long_ * t)[:, None] + np.array([0, -1, 0]) * (long_ * one.get('fall', 0.7) * t ** 1.8)[:, None]
        u = unit(np.cross(way, rng.normal(size=3)))
        v = np.cross(way, u)
        wind = rng.uniform(0, 2 * np.pi) + t * long_ * one.get('turns', 14) * rng.uniform(0.7, 1.3)
        r = one.get('curl', 0.05) * smooth_(t * 2)
        p = p + (np.cos(wind) * r)[:, None] * u + (np.sin(wind) * r)[:, None] * v
        # Not into the skull: a curl that falls comes to lie on it.
        line = unit(np.gradient(p, axis=0))
        side = unit(np.cross(line, unit(np.cross(line, rng.normal(size=3)))))
        strip(p, side, rng.uniform(*one.get('thin', (0.05, 0.09))) / 2 * (1 - 0.5 * t ** 2), np.full(steps, rng.uniform(0.8, 1.05)))
    return np.array(pos), np.array(uv), np.array(tri), np.array(light)


def tail(at, one, seed=3, steps=10):
    """
    A ponytail out of locks that is tied at `at`. It goes back (`out`), and then hangs `long` down; `wide` is how far it goes to the sides halfway, `end` how far at the end, `deep` how thick it is, `off` how far it
    hangs to one side and `wave` how much it waves. `light_ends` is how many of its locks have the second colour.
    """
    rng = np.random.default_rng(seed)
    pos, uv, tri, light = [], [], [], []
    plait = one.get('braid', 0)
    steps = one.get('steps', round(4.2 * plait) if plait else 8)
    t = np.linspace(0, 1, steps)
    out_, off = one.get('out', 0.4), one.get('off', 0)
    half = np.interp(t, [0, 0.08, 0.45, 1], [0.1, 0.16, one.get('wide', 0.34), one.get('end', 0.3)])
    deep = np.interp(t, [0, 0.08, 0.45, 1], [0.1, 0.15, one.get('deep', 0.24), 0.14])
    for i in range(one['many']):
        long_ = one['long'] * (1 - 0.3 * rng.uniform() ** 1.7)
        # First up and back from the head, then down.
        fall = smooth_((t - 0.06) / 0.5)
        y = at[1] + one.get('up', 0.1) * np.sin(np.pi * np.minimum(1, t * 3)) * (t < 1 / 3) - long_ * (t * fall)
        z = at[2] - out_ * smooth_(t * 2.8) + one.get('fore', 0.25) * t ** 2
        a = rng.uniform(0, 2 * np.pi)
        far = np.sqrt(rng.uniform(0.25, 1))
        phase, drift = rng.uniform(0, 2 * np.pi), rng.normal(0, 0.35)
        swing = one.get('wave', 0.03) * smooth_(t * 1.6) * np.sin(phase * 0.35 + t * one.get('waves', 9))
        x = at[0] + off * smooth_(t * 1.5) + half * far * np.cos(a + drift * t) + swing
        z = z + deep * far * np.sin(a + drift * t) + swing * 0.5
        if plait:
            # Three strands that go over and under each other, each with its own locks, and loose at the end.
            b = 2 * np.pi * (i % 3) / 3 + 2 * np.pi * plait * t
            held = smooth_(t * 8) * (1 - 0.75 * smooth_((t - 0.9) / 0.1))
            thin = (1 - 0.35 * t) * one.get('wide', 0.2)
            x = at[0] + off * smooth_(t * 1.5) + thin * (0.62 * np.sin(b) * held + 0.5 * far * np.cos(a))
            z = at[2] - out_ * smooth_(t * 2.8) + one.get('fore', 0.25) * t ** 2 + thin * (0.55 * np.sin(2 * b) * held + 0.45 * far * np.sin(a))
            y = at[1] + one.get('up', 0.1) * np.sin(np.pi * np.minimum(1, t * 3)) * (t < 1 / 3) - one['long'] * (1 - 0.06 * rng.uniform()) * (t * fall)
        p = np.stack([x, y, z], 1)
        line = unit(np.gradient(p, axis=0))
        out = unit(np.stack([np.cos(a) * np.ones(steps) * 0.8, np.full(steps, 0.02), np.sin(a) * np.ones(steps) - 0.25], 1))
        side = unit(np.cross(line, out))
        roll = rng.normal(0, 0.35)
        side = side * np.cos(roll) + out * np.sin(roll)
        wide = rng.uniform(*one.get('lock', (0.13, 0.24))) / 2 * np.interp(t, [0, 0.12, 0.7, 1], [0.6, 1, 0.9, 0.55])
        base = len(pos)
        cell = rng.integers(ACROSS * DOWN)
        if 'light_ends' in one:
            cell = cell % (ACROSS * DOWN // 2) + (rng.uniform() < one['light_ends']) * (ACROSS * DOWN // 2)
        cx, cy = cell % ACROSS / ACROSS, cell // ACROSS / DOWN
        flip = rng.choice([-1, 1])
        tone = rng.uniform(0.72, 1.05) * (0.5 + 0.5 * far)
        for n in range(steps):
            for s in (-1, 1):
                pos.append(p[n] + side[n] * s * wide[n])
                uv.append([cx + (0.5 + 0.485 * s * flip) / ACROSS, cy + (0.03 + 0.95 * t[n]) / DOWN])
                light.append(tone * (0.6 + 0.4 * min(1, t[n] * 4)))
        for n in range(steps - 1):
            q = base + 2 * n
            tri += [(q, q + 1, q + 3), (q, q + 3, q + 2)]
    return np.array(pos), np.array(uv), np.array(tri), np.array(light)


def hoops(surface, one, gold):
    """Rings in both ears: `size` is how large, `thick` how thick the wire is. `surface` is the place of every dot of the picture of the head, `gold` where their colour is on it."""
    n = surface.shape[0]
    v, u = (np.mgrid[0:n, 0:n] + 0.5) * 1024 / n
    pos, uv, tri, light = [], [], [], []
    for s in (-1, 1):
        ear = (np.hypot(((u - 512) * s - 262) / 44, (v - 352) / 66) < 1) & ~np.isnan(surface[..., 0])
        p = surface[ear]
        low = p[p[:, 1] < np.percentile(p[:, 1], 30)]
        low = low[low[:, 0] * s > np.percentile(low[:, 0] * s, 55)]
        lobe = low[low[:, 1] < np.percentile(low[:, 1], 40)].mean(0)
        r, thick = one['size'], one.get('thick', 0.012)
        turn = one.get('turn', 0.6)
        across = np.array([s * np.sin(turn), 0, np.cos(turn)])
        middle_ = lobe + np.array([s * 0.012, 0.02 - r, 0])
        base, k, m = len(pos), 16, 5
        for a in np.arange(k) * 2 * np.pi / k:
            way = across * np.sin(a) + np.array([0, np.cos(a), 0])
            turned = np.cross(way, across * np.cos(a) - np.array([0, np.sin(a), 0]))
            for b in np.arange(m) * 2 * np.pi / m:
                pos.append(middle_ + way * (r + thick * np.cos(b)) + turned * thick * np.sin(b))
                uv.append(gold)
                light.append(0.8 + 0.2 * np.cos(a) + 0.15 * np.cos(b))
        for i in range(k):
            for j in range(m):
                q = [base + i * m + j, base + (i + 1) % k * m + j, base + (i + 1) % k * m + (j + 1) % m, base + i * m + (j + 1) % m]
                tri += [(q[0], q[1], q[2]), (q[0], q[2], q[3]), (q[0], q[2], q[1]), (q[0], q[3], q[2])][:2]
    return np.array(pos), np.array(uv), np.array(tri), np.array(light)


def smooth_(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)
