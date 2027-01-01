"""
Draws what goes over any face: facial hair, hair by hair, and a tattoo in the neck. `python3 tools/bodies/marks.py` writes `src/view/bodies/marks.webp`. Needs numpy and
Pillow, and takes a few seconds. Everything is drawn here, so there is no licence to keep.

All heads share one layout (see `pictures.py`), so one drawing fits everybody, and the shape of a head bends it along. The picture is grey, because a colour would be kept at
half the sharpness. It has six parts of 512 x 256, and `MARKS` in `src/view/skin.ts` has to know the same places:

    moustache | goatee                         how much of the skin they cover, at `FACE` in the layout
    cheeks    | how light every hair is
    the neck  | nothing                        ink, on the left half the one side and on the right half the other, both at `NECK`
"""
import numpy as np
from PIL import Image, ImageDraw

OUT = 'src/view/bodies/marks.webp'
# In dots of the 1024 x 1024 with the face.
FACE = (256, 316)
NECK = (612, 476)
W, H = 512, 256
BIG = 4
rng = np.random.default_rng(7)


def smooth(q):
    q = np.clip(q, 0, 1)
    return q * q * (3 - 2 * q)


def line(x, points):
    xs, ys = zip(*points)
    return np.interp(x, xs, ys)


def moustache(x, v):
    """`x` is how far to the side of the middle, `v` down. Hardly anything comes closer to the lips than six dots: that is inside the mouth when somebody smiles."""
    top = line(x, [(0, 373), (7, 369), (22, 367), (38, 371), (52, 384), (62, 402)])
    low = line(x, [(0, 394), (10, 395), (25, 397.5), (40, 403), (52, 410), (64, 418)])
    return smooth((v - top) / 9) * smooth((low - v) / 2.5) * smooth((65 - x) / 11)


def goatee(x, v):
    inner = line(v, [(398, 57), (425, 57), (440, 50), (450, 38), (459, 0), (462, -20)])
    outer = line(v, [(396, 71), (430, 79), (470, 82), (500, 74), (530, 44)])
    ring = smooth((x - inner) / 9) * smooth((outer - x) / 16) * smooth((v - 398) / 10) * smooth((528 - v) / 26)
    tuft = 0.85 * smooth((15 - x) / 8) * smooth((v - 436) / 5) * smooth((468 - v) / 8)
    return np.maximum(ring, tuft)


def cheeks(x, v):
    """Along the jaw, and up in front of the ears to where the hair of the head begins."""
    top = line(x, [(0, 462), (60, 428), (80, 428), (110, 424), (140, 408), (162, 384), (176, 350), (186, 300), (230, 300)])
    low = line(x, [(0, 556), (60, 550), (110, 534), (150, 508), (185, 472), (205, 432), (214, 400), (230, 340)])
    side = smooth((line(v, [(330, 214), (400, 216), (440, 212), (470, 196), (540, 160)]) - x) / 14)
    return smooth((v - top) / 30) * smooth((low - v) / 34) * smooth((v - 318) / 26) * side


def way(part, x):
    """Which way a hair grows there: to the side and down, for the right half of the picture."""
    if part == 0:
        a = np.interp(x, [0, 20, 60], [0.25, 0.85, 0.95])
    elif part == 1:
        a = np.interp(x, [0, 60], [0, -0.1])
    else:
        a = np.interp(x, [0, 80, 210], [0.0, -0.35, -0.5])
    return np.array([np.sin(a), np.cos(a)])


def small(im):
    return np.asarray(im.resize((W, H), Image.LANCZOS), float) / 255


def hairs(part, mask, count, long, under):
    alpha = Image.new('L', (W * BIG, H * BIG))
    light = Image.new('L', (W * BIG, H * BIG), 128)
    da, dl = ImageDraw.Draw(alpha), ImageDraw.Draw(light)
    done = 0
    while done < count:
        u, v = rng.uniform(FACE[0], FACE[0] + W), rng.uniform(FACE[1], FACE[1] + H)
        side, x = (1 if u > 512 else -1), abs(u - 512)
        if rng.uniform() > mask(x, v):
            continue
        done += 1
        d = way(part, x) + rng.normal(0, 0.24, 2)
        d /= np.hypot(*d)
        bend = rng.normal(0, 0.25) / 4
        n = long * rng.uniform(0.6, 1.2)
        p, points = np.array([x, v]) - d * n / 2, []
        for _ in range(5):
            # A hair doesn't grow over the edge onto the lips.
            if points and mask(abs(p[0]), p[1]) < 0.03:
                break
            points.append(((512 + side * p[0] - FACE[0]) * BIG, (p[1] - FACE[1]) * BIG))
            p = p + d * n / 4
            d = np.array([d[0] * np.cos(bend) - d[1] * np.sin(bend), d[0] * np.sin(bend) + d[1] * np.cos(bend)])
        if len(points) > 1:
            da.line(points, fill=int(rng.uniform(140, 255)), width=int(rng.integers(3, 6)))
            dl.line(points, fill=int(np.clip(rng.normal(128, 40), 40, 235)), width=6)
    u, v = np.meshgrid(np.arange(W) + FACE[0] + 0.5, np.arange(H) + FACE[1] + 0.5)
    area = mask(np.abs(u - 512), v)
    # Under the hairs that are seen one by one lie more of them.
    return 1 - (1 - small(alpha)) * (1 - under * area), small(light), area


def curve(points, n=24):
    """A smooth closed line through these points."""
    p = np.array(points, float)
    k = len(p)
    out = []
    for i in range(k):
        a, b, c, d = p[i - 1], p[i], p[(i + 1) % k], p[(i + 2) % k]
        for t in np.linspace(0, 1, n, endpoint=False):
            out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return [tuple(q) for q in out]


def stroke(draw, points, width, fill=235):
    """A line that is thin at both ends."""
    p = np.array(points, float)
    far = np.linspace(0, 1, 60)
    at = np.linspace(0, 1, len(p))
    xy = np.stack([np.interp(far, at, p[:, 0]), np.interp(far, at, p[:, 1])], 1)
    for _ in range(6):
        xy[1:-1] = (xy[:-2] + xy[1:-1] + xy[2:]) / 3
    for (x, y), t in zip(xy, far):
        r = width * (0.25 + 0.75 * np.sin(np.pi * t) ** 0.6) / 2
        draw.ellipse([x - r, y - r, x + r, y + r], fill=fill)


def swallow(draw, at, size, turn):
    c, s = np.cos(turn), np.sin(turn)
    to = lambda pts: [(at[0] + size * (x * c - y * s), at[1] + size * (x * s + y * c)) for x, y in pts]
    body = [(-0.62, -0.1), (-0.5, -0.19), (-0.3, -0.16), (0.05, -0.08), (0.32, 0.02), (0.1, 0.12), (-0.2, 0.13), (-0.45, 0.04)]
    near = [(-0.32, -0.12), (-0.2, -0.45), (0.08, -0.78), (0.5, -1.0), (0.36, -0.68), (0.2, -0.36), (0.06, -0.06)]
    far = [(-0.3, 0.06), (-0.34, 0.34), (-0.18, 0.66), (0.14, 0.92), (0.1, 0.6), (0.04, 0.32), (0.02, 0.08)]
    for shape, ink in ((far, 205), (near, 225), (body, 235)):
        draw.polygon(curve(to(shape)), fill=ink)
    for tail in ([(0.2, 0), (0.55, 0.02), (0.98, -0.12)], [(0.2, 0.04), (0.5, 0.16), (0.86, 0.34)]):
        stroke(draw, to(tail), size * 0.13)
    # Skin that stays open: feathers, the throat and the eye.
    for feather in ([(-0.12, -0.3), (0.1, -0.56), (0.36, -0.82)], [(-0.04, -0.2), (0.14, -0.4), (0.28, -0.58)], [(-0.2, 0.3), (-0.08, 0.56), (0.08, 0.76)], [(-0.12, 0.2), (-0.02, 0.38), (0.05, 0.55)]):
        stroke(draw, to(feather), size * 0.045, 40)
    draw.polygon(curve(to([(-0.5, 0.0), (-0.3, 0.0), (-0.1, 0.07), (-0.28, 0.1)])), fill=50)
    (x, y), = to([(-0.5, -0.1)])
    draw.ellipse([x - size * 0.03, y - size * 0.03, x + size * 0.03, y + size * 0.03], fill=20)


def rose(draw, at, size):
    to = lambda a, r: (at[0] + size * r * np.cos(a), at[1] + size * r * np.sin(a))
    for a in (0.5, 2.5, -1.2):
        tip, left, right = to(a, 1.18), to(a - 0.36, 0.72), to(a + 0.36, 0.72)
        draw.polygon(curve([to(a, 0.45), left, tip, right]), fill=225)
        stroke(draw, [to(a, 0.6), to(a, 1.08)], size * 0.05, 50)
    # Petals from the outside in, each with an open edge.
    for count, r, wide, off in ((5, 0.5, 0.4, 0.2), (5, 0.32, 0.31, 0.8), (3, 0.16, 0.22, 0.3)):
        for i in range(count):
            a = off + i * 2 * np.pi / count
            x, y = to(a, r)
            for w, ink in ((wide, 40), (wide * 0.88, 225), (wide * 0.6, 150)):
                k = size * w
                dx, dy = -np.cos(a) * size * (wide - w) * 0.9, -np.sin(a) * size * (wide - w) * 0.9
                draw.ellipse([x + dx - k, y + dy - k, x + dx + k, y + dy + k], fill=ink)
    stroke(draw, [to(a, 0.02 + 0.02 * i) for i, a in enumerate(np.linspace(0, 9, 12))], size * 0.06, 50)


def neck():
    im = Image.new('L', (W * BIG, H * BIG))
    d = ImageDraw.Draw(im)
    at = lambda half, u, v: ((half * 256 + u - NECK[0]) * BIG, (v - NECK[1]) * BIG)
    # The side of the neck, between the jaw and the collar. Their left is on the right of the picture. Lower there is no neck left on the shortest ones.
    swallow(d, at(1, 702, 560), 47 * BIG, -0.3)
    rose(d, at(0, 700, 560), 38 * BIG)
    return small(im)


def main():
    parts = [hairs(0, moustache, 1900, 11, 0.45), hairs(1, goatee, 3000, 11, 0.45), hairs(2, cheeks, 8000, 9, 0.3)]
    areas = [m + 1e-4 for _, _, m in parts]
    light = sum(t * m for (_, t, _), m in zip(parts, areas)) / sum(areas)
    grey = np.block([[parts[0][0], parts[1][0]], [parts[2][0], light], [neck(), np.zeros((H, W))]])
    Image.fromarray((np.clip(grey, 0, 1) * 255 + 0.5).astype(np.uint8)).convert('RGB').save(OUT, quality=84, method=6)


main()
