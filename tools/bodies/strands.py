"""
Hair, hair by hair. `strands` lays thousands of hairs in locks on a picture along a field of ways, and says how much hair there is at every dot, how high it lies and how light it is; `shade` makes light and dark of that.
Everything here is drawn from numbers; nothing is copied from a photo.
"""
import numpy as np
from scipy import ndimage


def soft(a, far):
    return ndimage.gaussian_filter(a.astype(np.float32), far)


def at(field, x, y):
    """What a picture says between its dots."""
    one = lambda f: ndimage.map_coordinates(f.astype(np.float32), [y.ravel(), x.ravel()], order=1, mode='nearest').reshape(x.shape)
    return one(field) if field.ndim == 2 else np.stack([one(field[..., c]) for c in range(field.shape[2])], -1)


def trace(x, y, way, length, steps, bend):
    """From every place along the field, `length` dots far; `bend` is how far each turns away from it."""
    xs, ys = np.empty((len(x), steps)), np.empty((len(x), steps))
    xs[:, 0], ys[:, 0] = x, y
    step = length / (steps - 1)
    px = py = None
    for i in range(1, steps):
        vx, vy = at(way, xs[:, i - 1], ys[:, i - 1]).T
        c, s = np.cos(bend * i / steps), np.sin(bend * i / steps)
        vx, vy = vx * c - vy * s, vx * s + vy * c
        if px is not None:
            vx, vy = 0.5 * vx + 0.5 * px, 0.5 * vy + 0.5 * py
        n = np.maximum(1e-6, np.hypot(vx, vy))
        px, py = vx / n, vy / n
        xs[:, i], ys[:, i] = xs[:, i - 1] + px * step, ys[:, i - 1] + py * step
    return xs, ys


def strands(dens, way, rng, size=1024, over=2, locks=2600, each=16, length=(50, 90), wide=9, curl=0, wave=60, mess=0.25, thin=1.15, late=0.22, tip=0.75, stop=None):
    """
    `dens` is how much hair grows at a place (0 to 1) and `way` how it lies there (unit vectors). `locks` and `each`: how many locks, and hairs in one; `length` and `wide`: of a lock, in dots; `curl`: how far it winds,
    over `wave` dots; `mess`: how far it turns away; `tip`: how much narrower it is at the end; `stop`: where hair may lie (1) or not. Gives how much hair there is (0 to 1), its height and its tone (-1 to 1).
    """
    big = size * over
    p = np.clip(dens.ravel().astype(np.float64), 0, 1) ** 0.7
    cy, cx = np.divmod(rng.choice(len(p), locks, p=p / p.sum()), size)
    cx, cy = cx + rng.random(locks), cy + rng.random(locks)
    long_ = rng.uniform(*length, locks)
    steps = int(max(10, length[1] / 3.5))
    t = np.linspace(0, 1, steps)
    gx, gy = trace(cx, cy, way, long_, steps, rng.normal(0, mess, locks))
    dx, dy = np.gradient(gx, axis=1), np.gradient(gy, axis=1)
    n = np.maximum(1e-6, np.hypot(dx, dy))
    nx, ny = -dy / n, dx / n
    phase = rng.uniform(0, 2 * np.pi, locks)
    waves = wave * rng.uniform(0.8, 1.25, locks)
    far = curl * rng.uniform(0.6, 1.3, locks)
    half = wide * rng.uniform(0.6, 1.35, locks)
    top = rng.random(locks) * 0.35
    # Every hair: of which lock, and how far from the middle of it.
    lock = np.repeat(np.arange(locks), each)
    m = len(lock)
    r = rng.uniform(-1, 1, m) * np.sqrt(rng.random(m)) ** 0.3
    own = rng.normal(0, 1, (m, 3))
    half, turn = half[lock][:, None], 2 * np.pi * long_[lock][:, None] * t[None] / waves[lock][:, None] + phase[lock][:, None]
    off = r[:, None] * half * (1 - tip * t[None] ** 1.6) + own[:, :1] * half * 0.18 * t[None] + own[:, 1:2] * half * 0.10 * np.sin(3 * t[None] + own[:, 2:])
    off = off + far[lock][:, None] * np.sin(turn + r[:, None] * 0.35) * np.minimum(1, t[None] * 3)
    face = np.cos(turn) if curl else 0
    ends = rng.uniform(0.7, 1.0, m)
    x, y = gx[lock] + nx[lock] * off, gy[lock] + ny[lock] * off
    z = top[lock][:, None] + 0.22 * (1 - r[:, None] ** 2) * np.sin(np.pi * np.clip(t[None] * 0.9 + 0.08, 0, 1)) + 0.05 * face + rng.random(m)[:, None] * 0.05
    keep = (t[None] <= ends[:, None]) & (t[None] >= rng.uniform(0, late, m)[:, None])
    keep &= at(dens, x, y) > 0.02 if stop is None else at(stop, x, y) > 0.5
    tone = 0.55 * (1 - r[:, None] ** 2) - 0.30 + 0.30 * face + 0.28 * rng.normal(0, 1, m)[:, None] + 0.18 * rng.normal(0, 1, locks)[lock][:, None]
    tone = tone - 0.55 * np.exp(-t[None] * 6) + 0.25 * np.sin(np.pi * t[None])
    # In fine steps along each hair, on a picture that is `over` times as large.
    fine = max(1, int(np.ceil(length[1] / (steps - 1) * over / 1.3)))
    a = np.arange(fine) / fine
    between = lambda q: (q[:, :-1, None] * (1 - a) + q[:, 1:, None] * a).reshape(m, -1)
    on = np.repeat(keep[:, :-1] & keep[:, 1:] & (np.abs(np.diff(x, axis=1)) < 20), fine, axis=1)
    xs, ys, zs, tones = between(x)[on] * over, between(y)[on] * over, between(z)[on], between(tone)[on]
    thick = np.clip(thin * over / 2 * (1.15 - 0.75 * between(np.broadcast_to(t[None], x.shape))), 0.5, 3)[on]
    reach = int(np.ceil(thick.max())) if len(thick) else 1
    dots = []
    for oy in range(-reach, reach + 1):
        for ox in range(-reach, reach + 1):
            ix, iy = np.floor(xs).astype(np.int64) + ox, np.floor(ys).astype(np.int64) + oy
            d = np.hypot(ix + 0.5 - xs, iy + 0.5 - ys)
            g = (d <= thick) & (ix >= 0) & (iy >= 0) & (ix < big) & (iy < big)
            dots.append((iy[g] * big + ix[g], (zs - 0.02 * d / np.maximum(thick, 0.5))[g], tones[g]))
    dot, height, light = (np.concatenate(v) for v in zip(*dots))
    # What lies highest is seen.
    order = np.argsort(height, kind='stable')
    high, shown = np.full(big * big, -9.0, np.float32), np.zeros(big * big, np.float32)
    high[dot[order]], shown[dot[order]] = height[order], light[order]
    there = (high > -5).astype(np.float32)
    small = lambda q: q.reshape(size, over, size, over).mean((1, 3))
    cover = small(there)
    share = np.maximum(1e-3, cover)
    return cover, (small(high * there) / share).astype(np.float32), (small(shown * there) / share).astype(np.float32)


def shade(cover, high, tone, deep=1.6):
    """Light in the locks: what lies lower than what is around it is in their shadow."""
    f = np.where(cover > 0.05, high, 0)
    w = np.maximum(1e-3, cover)
    around = lambda far: soft(f * w, far) / np.maximum(1e-3, soft(w, far))
    return tone * 0.42 + np.clip((f - around(7)) * deep, -1, 0.8) + np.clip((f - around(2.2)) * deep * 0.8, -0.6, 0.4)
