"""
Draws hair on the picture of a head, hair by hair, for likeness.py: brows, a beard, lashes. Places are dots on a picture of 1024, how far from the middle and how
far from the top, as in shape.py, and everything is drawn on both sides, never exactly the same.
"""
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

SIDE = 1024
"""So much larger it is drawn, and then made smaller: a hair is thinner than a dot."""
FINE = 3


def between(x, points):
    """What a line through these points (x, value) says at x."""
    p = np.array(points, float)
    return np.interp(x, p[:, 0], p[:, 1])


class Sheet:
    """How much of every dot is covered by hair."""

    def __init__(self):
        self.image = Image.new('L', (SIDE * FINE, SIDE * FINE))
        self.pen = ImageDraw.Draw(self.image)

    def hair(self, x, y, angle, length, wide, dark, bend=0.0):
        """From its root to its point, thinner and thinner."""
        steps = 4
        px, py = x, y
        for i in range(steps):
            a = angle + bend * (i / steps)
            qx, qy = px + np.cos(a) * length / steps, py + np.sin(a) * length / steps
            w = max(1, int(round(wide * FINE * (1 - 0.55 * i / steps))))
            self.pen.line([(px * FINE, py * FINE), (qx * FINE, qy * FINE)], fill=int(dark * (1 - 0.35 * i / steps)), width=w)
            px, py = qx, qy

    def done(self):
        return np.asarray(self.image.resize((SIDE, SIDE), Image.BOX), np.float32) / 255


def brows(low, high, much=1.0, seed=5, count=460, fill=0.45):
    """`low` and `high` are the lower and the upper edge of a brow, as points (from the middle, from the top)."""
    rng = np.random.default_rng(seed)
    sheet = Sheet()
    x0, x1 = low[0][0], low[-1][0]
    soft = np.zeros((SIDE, SIDE), np.float32)
    v, u = np.mgrid[0:SIDE, 0:SIDE] + 0.5
    for side in (-1, 1):
        d = (u - SIDE / 2) * side
        top, end = between(d, high), between(d, low)
        inside = np.clip((v - top) / 7 + 0.1, 0, 1) * np.clip((end - v) / 4 + 0.2, 0, 1) * np.clip((d - x0) / 16, 0, 1) * np.clip((x1 - d) / 6, 0, 1)
        soft = np.maximum(soft, inside)
        for _ in range(count):
            t = rng.random() ** 0.9
            x = x0 + (x1 - x0) * t
            a, b = between(x, high), between(x, low)
            k = rng.random()
            y = a + (b - a) * (0.08 + 0.92 * k)
            # At the nose they stand up, further out they lie down, and those of the upper edge point down.
            angle = -1.25 * max(0, 1 - t / 0.28) - 0.42 * (k - 0.25) + (0.5 if t > 0.7 else 0) * (1 - k) + 0.25 * max(0, t - 0.55) + rng.normal(0, 0.2)
            length = rng.uniform(8, 14) * (1 - 0.35 * t)
            sheet.hair(SIDE / 2 + side * x, y, angle if side > 0 else np.pi - angle, length, 1.05, 235 * rng.uniform(0.6, 1), 0.25 * side)
    return np.clip(np.maximum(sheet.done(), fill * ndimage.gaussian_filter(soft, 1.6)) * much, 0, 0.96)


def beard(edge, low=((0, 560), (90, 552), (140, 540), (190, 500), (214, 470)), seed=8, much=1.0, count=15000, bare=(), length=(2.5, 5), wide=0.6, fill=0.3, soft=40, lip=0.85, patchy=0.25):
    """
    `edge` says for every distance from the middle where the beard starts, and `low` where it ends, as points; `soft` over how many dots it gets full. `lip` is how
    full the moustache is, and `bare` are ovals with less (x, y, wide, high, how much less).
    """
    rng = np.random.default_rng(seed)
    v, u = np.mgrid[0:SIDE, 0:SIDE] + 0.5
    d = np.abs(u - SIDE / 2)
    ease = lambda a: np.clip(a, 0, 1) ** 2 * (3 - 2 * np.clip(a, 0, 1))
    thick = ease((v - between(d, edge)) / soft + 0.25) * ease((between(d, low) - v) / 26 + 0.5) * np.clip((216 - d) / 10, 0, 1)
    # A moustache, fuller to the sides, and from its ends down to the chin.
    over = ease((v - 368 - 0.06 * d) / 11) * np.clip((408 + 0.10 * d - v) / 4, 0, 1) * (0.5 + 0.5 * np.clip(d / 24, 0, 1)) * ease((80 - d) / 22)
    down = ease(1 - np.abs(d - 72 - 0.10 * (v - 410)) / 15) * ease((v - 392) / 14) * ease((490 - v) / 40) * 0.8
    thick = np.maximum(thick, lip * np.maximum(over, down))
    # Not on the lips.
    thick = thick * np.clip((np.hypot(d / 58, (v - 416) / 18.5) - 1) * 6, 0, 1)
    for x, y, w, h, less in bare:
        thick = thick * (1 - less * ease(1.5 - np.hypot((d - x) / w, (v - y) / h)))
    noise = ndimage.gaussian_filter(rng.normal(size=thick.shape), 5) * 11
    grown = np.clip(thick * (1 + patchy * noise), 0, 1)
    sheet = Sheet()
    ys, xs = np.nonzero(grown > 0.03)
    pick = rng.choice(len(ys), size=count, p=grown[ys, xs] / grown[ys, xs].sum())
    for i in pick:
        x, y = xs[i] - SIDE / 2, ys[i]
        s = np.sign(x) or 1
        # Down, and a little to the side: away from the middle on the lip, back along the jaw, and to the middle under the chin.
        out = 0.7 * np.clip(abs(x) / 50, 0.1, 1) if y < 412 else 0.3 - 0.75 * np.clip((y - 500) / 60, 0, 1)
        angle = np.pi / 2 - s * out + rng.normal(0, 0.25)
        sheet.hair(xs[i], y, angle, rng.uniform(*length), wide, 255 * rng.uniform(0.4, 0.95), rng.normal(0, 0.2))
    cover = sheet.done() * (0.3 + 0.7 * grown)
    return np.clip(1 - (1 - cover) * (1 - fill * ndimage.gaussian_filter(grown, 2.5)), 0, 0.95) * much, grown


def glow(spots, much=1.0):
    """Soft ovals, on both sides: where from the middle and from the top, how wide and high, and how much."""
    v, u = np.mgrid[0:SIDE, 0:SIDE] + 0.5
    d = np.abs(u - SIDE / 2)
    out = np.zeros((SIDE, SIDE), np.float32)
    for x, y, w, h, k in spots:
        out = np.maximum(out, k * np.exp(-((d - x) / w) ** 2 - ((v - y) / h) ** 2))
    return out * much


def moles(spots):
    """Little dark spots, each on one side only: a distance from the middle below zero is to the left on the picture."""
    v, u = np.mgrid[0:SIDE, 0:SIDE] + 0.5
    return np.max([k * np.exp(-(((u - SIDE / 2 - x) ** 2 + (v - y) ** 2) / r ** 2) ** 2) for x, y, r, k in spots], 0)


def lashes(hole=(46, 98, 279, 301), much=1.0):
    """A dark line on the edge of the upper lid, and a thin one below. `hole` is where the eye is on the picture: from, to, top, bottom."""
    a, b, top, low = hole
    v, u = np.mgrid[0:SIDE, 0:SIDE] + 0.5
    d = np.abs(u - SIDE / 2)
    t = (d - (a + b) / 2) / ((b - a) / 2)
    curve = np.sqrt(np.clip(1 - t ** 2, 0, 1))
    mid = (top + low) / 2 + 1.5 * t
    upper = np.exp(-(((v - (mid - (mid - top) * curve)) / 2.0) ** 2)) * np.clip((1.12 - np.abs(t)) / 0.15, 0, 1) * (0.7 + 0.3 * np.clip(t, 0, 1))
    under = np.exp(-(((v - (mid + (low - mid) * curve)) / 1.6) ** 2)) * np.clip((1.05 - np.abs(t)) / 0.2, 0, 1) * (0.25 + 0.3 * np.clip(t, 0, 1))
    return np.clip(np.maximum(upper, under) * much, 0, 0.9)
