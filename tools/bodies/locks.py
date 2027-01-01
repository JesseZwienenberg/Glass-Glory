"""
Hair in locks, for likeness.py: ribbons that grow out of a head and fall the way somebody wears their hair, each with a picture of a lock on it. Together with the hair
on the head itself, which stays under it, that is thick hair with an edge of its own.

A place on the head is said from the crown: how many degrees down from there, and which way, 0 to the front and 90 to the left of the body.
"""
import numpy as np
import trimesh
from PIL import Image, ImageDraw
from scipy import ndimage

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
            lift, end = r('lift'), r('end')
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
