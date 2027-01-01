"""
Teeth of their own, for likeness.py: a row above and a row below that stand in a bow behind the lips of this one person, where a big smile of theirs shows them.
Those of the library are a few crooked corners that were never meant to be looked at.
"""
import numpy as np
from PIL import Image, ImageDraw

"""From the middle to the back: how wide every tooth is, how high, and how much higher it ends than the first one. A hundredth is about a millimetre."""
ABOVE = [(0.086, 0.108, 0), (0.066, 0.094, 0.009), (0.076, 0.104, 0), (0.07, 0.086, 0.01), (0.068, 0.08, 0.014), (0.1, 0.074, 0.016)]
BELOW = [(0.054, 0.088, 0), (0.059, 0.088, 0), (0.068, 0.096, -0.006), (0.066, 0.082, -0.004), (0.066, 0.078, -0.008), (0.08, 0.07, -0.012)]
"""Where on the picture of a head they are drawn, in dots of 1024, when nothing else of the head uses that place. Left, top, right and bottom."""
ROWS = ((380, 838, 980, 908), (380, 920, 980, 980))
GUM = 0.05


def room(uv, edge=10):
    """Places for both rows on the picture of this one head: a tail or a bun is often drawn where they are for others. `uv` has the corners of all triangles."""
    used = Image.new('L', (1024, 1024))
    pen = ImageDraw.Draw(used)
    for t in uv * 1024:
        pen.polygon([tuple(q) for q in t], fill=1, outline=1)
    used = np.array(used, np.int64)
    used[:edge], used[-edge:], used[:, :edge], used[:, -edge:] = 1, 1, 1, 1

    def free(wide, high, old=None):
        w, h = wide + 2 * edge, high + 2 * edge
        c = np.pad(used.cumsum(0).cumsum(1), ((1, 0), (1, 0)))
        many = c[h:, w:] - c[:-h, w:] - c[h:, :-w] + c[:-h, :-w]
        if old and many[old[1] - edge, old[0] - edge] == 0:
            return old
        y, x = np.nonzero(many == 0)
        return (int(x[-1]) + edge, int(y[-1]) + edge, int(x[-1]) + edge + wide, int(y[-1]) + edge + high) if len(x) else None

    for share in np.arange(1, 0.2, -0.04):
        out = []
        for old in ROWS:
            at = free(round((old[2] - old[0]) * share), round((old[3] - old[1]) * share), old if share == 1 else None)
            if at is None:
                break
            out.append(at)
            used[at[1] - 2:at[3] + 2, at[0] - 2:at[2] + 2] += 1
        if len(out) == 2:
            return tuple(out)
        if out:
            at = out[0]
            used[at[1] - 2:at[3] + 2, at[0] - 2:at[2] + 2] -= 1
    raise ValueError('no room for teeth')


def bow(far, deep):
    """Where somebody is on the bow of teeth, for how far along it they are from the middle: to the side, and to the back."""
    x = np.linspace(0, 0.5, 400)
    long = np.concatenate([[0], np.cumsum(np.hypot(np.diff(x), np.diff(deep * x ** 2)))])
    at = np.interp(np.abs(far), long, x)
    return np.sign(far) * at, deep * at ** 2


def row(teeth, upper, place, edge, arc, front, deep, longer=1.0):
    """Corners, places on the picture and triangles of one row. `edge` is how high the first tooth ends, and `arc` how much higher the row gets to the sides."""
    total = sum(w for w, _, _ in teeth)
    cols = []
    at = 0
    for wide, high, up in teeth:
        # Between two teeth there is a notch, and everything lies a little deeper.
        cols += [(at + 0.001, high, up + 0.011, 0.007), (at + 0.16 * wide, high, up + 0.001, 0.0015), (at + 0.5 * wide, high, up, 0), (at + 0.84 * wide, high, up + 0.001, 0.0015), (at + wide - 0.001, high, up + 0.011, 0.007)]
        at += wide
    cols = [(-s, *more) for s, *more in cols[::-1]] + cols
    side = 1 if upper else -1
    left, top, right, bottom = place
    pos, uv = [], []
    for s, high, up, dent in cols:
        x, back = bow(s, deep)
        end = edge + arc * x ** 2 + side * up
        # From the gum down to the edge, and around it to the back: a tooth is thick.
        for h, out, v in ((high + GUM, -0.012, 0), (high * 0.97, 0, GUM / (high + GUM)), (high * 0.5, 0.006, 1 - high * 0.5 / (high + GUM)), (0.006, 0, 0.965), (0, -0.01, 0.985), (0.012, -0.05, 1)):
            pos.append((x, end + side * h * longer, front - back + out - dent * (v > 0.1)))
            uv.append((left + (s / total + 1) / 2 * (right - left), top + v * (bottom - top) if upper else bottom - v * (bottom - top)))
    n, tri = 6, []
    for c in range(len(cols) - 1):
        for r in range(n - 1):
            a, b = c * n + r, (c + 1) * n + r
            tri += [(a, a + 1, b), (b, a + 1, b + 1)] if upper else [(a, b, a + 1), (b, b + 1, a + 1)]
    return np.array(pos), np.array(uv) / 1024, np.array(tri)


def grow(upper, lower, rows=ROWS, down=0.0, gap=0.05, deep=2.4):
    """
    Both rows, for lips as they are in a big smile: `upper` and `lower` are points along the edge of each. Gives corners (from between the eyes), places on the picture,
    triangles, and how much light gets there. `down` is how much lower both stand, for lips that would show the lower row.
    """
    mid = (upper[:, 0].min() + upper[:, 0].max() + lower[:, 0].min() + lower[:, 0].max()) / 4
    near = lambda p, c: float(np.interp(mid, *p[np.argsort(p[:, 0])][:, [0, c]].T))
    # Heads are not the same on both sides, and the teeth look where the mouth looks.
    both = np.concatenate([upper, lower])
    turn = np.polyfit(both[:, 0] - mid, both[:, 2], 2)[1]
    turn = float(np.clip(turn, -0.1, 0.1))
    edge, front = near(lower, 1) + 0.014 - down, min(near(upper, 2), near(lower, 2)) - gap
    wide = np.abs(lower[:, 0] - mid)
    arc = np.clip(np.median(((lower[:, 1] - near(lower, 1)) / np.maximum(1e-3, wide ** 2))[wide > 0.12]), 0.3, 1.6) if (wide > 0.12).any() else 1
    # The gums stay behind the upper lip, also when somebody looks up at them.
    longer = float(np.clip((near(upper, 1) + 0.025 - edge) / ABOVE[0][1], 1, 1.35))
    out, n = [], 0
    for teeth, up, place, e, z in ((ABOVE, True, rows[0], edge, front), (BELOW, False, rows[1], edge - 0.014 - down, front - 0.04)):
        pos, uv, tri = row(teeth, up, place, e, arc if up else arc * 0.5, z, deep, longer if up else 1.0)
        light = (0.66 if up else 0.42) - 0.3 * np.clip((np.abs(pos[:, 0]) - 0.1) / 0.2, 0, 1)
        pos = np.stack([pos[:, 0] + mid, pos[:, 1], pos[:, 2] + turn * pos[:, 0]], 1)
        out.append((pos, uv, tri + n, light))
        n += len(pos)
    return [np.concatenate(k) for k in zip(*out)]


def sheet(white, rows=ROWS, gum=(186, 112, 104), over=6):
    """Draws both rows: a picture of 1024 with how much of every dot is covered. Lighter in the middle of a tooth, darker at the gum and between two of them."""
    size = 1024
    whole = np.zeros((size, size, 4), np.float32)
    for teeth, upper, (left, top, right, bottom) in ((ABOVE, True, rows[0]), (BELOW, False, rows[1])):
        w, h = (right - left) * over, (bottom - top) * over
        total = sum(t[0] for t in teeth)
        y, x = np.mgrid[0:h, 0:w].astype(np.float32)
        s = (x + 0.5) / w * 2 - 1
        colour = np.ones((h, w, 3), np.float32) * np.array(gum, np.float32)
        colour *= (0.75 + 0.25 * np.clip(y / h * 3, 0, 1))[..., None]
        at = 0
        for i, (wide, high, _) in enumerate(teeth):
            r = (np.abs(s) * total - at) / wide
            at += wide
            on = (r >= 0) & (r < 1)
            # Where the gum ends: a bow over every tooth.
            line = GUM / (high + GUM)
            down = y / h
            root = line + 0.11 * (2 * np.abs(r - 0.5)) ** 2.6
            tooth = on & (down > root)
            d = np.clip((down - root) / (1 - line), 0, 1)
            tone = np.array(white, np.float32)
            # Corner teeth are yellower, and everything gets darker to the back.
            tone = tone * np.array({2: (0.975, 0.95, 0.9)}.get(i, (1, 1, 1))) * (1 - 0.05 * max(0, i - 2))
            shade = (0.88 + 0.12 * np.clip(d / 0.25, 0, 1)) * (1 - 0.24 * np.clip((np.abs(2 * r - 1) - 0.82) / 0.18, 0, 1) ** 1.5) * (1 - 0.07 * np.clip((d - 0.82) / 0.18, 0, 1))
            paint = tone * shade[..., None]
            soft = np.clip((down - root) * h / (over * 1.2), 0, 1)[..., None]
            colour = np.where(tooth[..., None], colour * (1 - soft) + paint * soft, colour)
        small = np.asarray(Image.fromarray(colour.clip(0, 255).astype(np.uint8)).resize((right - left, bottom - top), Image.BOX), np.float32)
        small = small if upper else small[::-1]
        whole[top:bottom, left:right] = np.dstack([small, np.ones(small.shape[:2])])
        # A little around it, so that no other colour comes in when it is drawn small.
        for q in range(1, 9):
            whole[top - q, left:right], whole[bottom - 1 + q, left:right] = whole[top, left:right], whole[bottom - 1, left:right]
        whole[top - 8:bottom + 8, left - 8:left], whole[top - 8:bottom + 8, right:right + 8] = whole[top - 8:bottom + 8, [left]], whole[top - 8:bottom + 8, [right - 1]]
    return whole
