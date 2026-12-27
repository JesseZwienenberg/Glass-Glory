"""The pictures that lie on the players: skin, eyes and shoes on one, folds of cloth on another, and all hair on a third."""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

SIZE = (2048, 1536)
"""Pieces of the first picture: from where in the MakeHuman picture (0 to 1, from the top left), and to where, in pixels."""
MAN = ((0.630, 0.150, 1.0, 0.860), (0, 0, 756, 1454))
WOMAN = ((0.630, 0.150, 1.0, 0.860), (758, 0, 756, 1454))
BODY = ((0.0, 0.0, 0.763, 0.880), (1518, 0, 530, 611))
HANDS = ((0.35, 0.80, 0.77, 1.0), (1518, 614, 530, 252))
SHOES = ((0.0, 0.0, 1.0, 1.0), (1518, 870, 530, 530))
EYES = ((0.0, 0.0, 1.0, 1.0), (1518, 1404, 128, 128))
WHITE = ((1518 + 180) / SIZE[0], 1470 / SIZE[1])
"""A place without folds on the picture with folds."""
PLAIN = (0.47, 0.985)

HAIR_SIZE = (1024, 1536)
HAIR = {'crop': 'hair_culturalibre_hair_02', 'short': 'hair_short01', 'ponytail': 'hair_ponytail01', 'bun': 'hair_rehmanpolanski_hair_bun_brown', 'curls': 'hair_afro01'}
HAIR_AT = {'crop': (0, 0, 512, 512), 'short': (512, 0, 512, 512), 'ponytail': (0, 512, 512, 512), 'bun': (512, 512, 512, 512), 'curls': (0, 1024, 512, 512)}

"""The skin on the picture is this light on average, in linear light. The game divides the colour somebody has by it."""
SKIN_IS = 0.5
HAIR_IS = 0.3


def move(uv, piece, size=SIZE):
    (x0, y0, x1, y1), (px, py, w, h) = piece
    x = (uv[:, 0] - x0) / (x1 - x0)
    y = (1 - uv[:, 1] - y0) / (y1 - y0)
    return np.stack([(px + np.clip(x, 0.002, 0.998) * w) / size[0], (py + np.clip(y, 0.002, 0.998) * h) / size[1]], 1)


def skin(uv, sex, part):
    head = MAN if sex == 'male' else WOMAN
    body = move(uv, BODY)
    if part == 'head':
        return np.where((uv[:, 0] > 0.63)[:, None], move(uv, head), body)
    if part == 'arms':
        return np.where((uv[:, 1] < 0.5)[:, None], move(uv, HANDS), body)
    return body


def eyes(uv):
    return move(uv, EYES)


def shoes(uv):
    return move(uv, SHOES)


def cloth(uv):
    return np.stack([uv[:, 0], 1 - uv[:, 1]], 1)


def hair(uv, name):
    return move(uv, ((0, 0, 1, 1), HAIR_AT[name]), HAIR_SIZE)


def lin(a):
    a = np.asarray(a, float) / 255
    return np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)


def srgb(a):
    a = np.clip(a, 0, 1)
    return np.round(255 * np.where(a <= 0.0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - 0.055)).astype(np.uint8)


def paint(uv, tri, values, size):
    """Draws triangles with a value at each corner: a list of pictures, and where something was drawn."""
    w, h = size
    out = np.zeros((h, w, values.shape[1]))
    hit = np.zeros((h, w), bool)
    p = uv * [w, h]
    for t in tri:
        a, b, c = p[t]
        lo = np.maximum(0, np.floor(np.minimum(np.minimum(a, b), c)).astype(int) - 1)
        hi = np.minimum([w - 1, h - 1], np.ceil(np.maximum(np.maximum(a, b), c)).astype(int) + 1)
        if (hi < lo).any():
            continue
        d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(d) < 1e-9:
            continue
        x, y = np.meshgrid(np.arange(lo[0], hi[0] + 1) + 0.5, np.arange(lo[1], hi[1] + 1) + 0.5)
        k1 = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / d
        k2 = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / d
        k0 = 1 - k1 - k2
        on = (k0 > -0.02) & (k1 > -0.02) & (k2 > -0.02)
        v = k0[..., None] * values[t[0]] + k1[..., None] * values[t[1]] + k2[..., None] * values[t[2]]
        s = (slice(lo[1], hi[1] + 1), slice(lo[0], hi[0] + 1))
        out[s][on] = v[on]
        hit[s] |= on
    return out, hit


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def face(mh, sex, tex):
    """The picture of a head, with eyebrows and lashes on it, and in the fourth channel where hair can grow: more is hair, less is a beard."""
    from makehuman import Proxy, quads
    who = f'skin_young_caucasian_{sex}'
    bare = Image.open(tex / f'{who}_bare.jpg').convert('RGB')
    full = Image.open(tex / f'{who}.jpg').convert('RGB')
    piece = MAN if sex == 'male' else WOMAN
    (x0, y0, x1, y1), (_, _, w, h) = piece
    n = bare.width
    box = [round(v * n) for v in (x0, y0, x1, y1)]
    b, f = (lin(i.crop(box).resize((w, h), Image.LANCZOS)) for i in (bare, full))
    scalp = np.clip((b.mean(2) - f.mean(2)) / 0.12, 0, 1)
    scalp = np.asarray(Image.fromarray((scalp * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(9)), float) / 255
    scalp = smooth(0.15, 0.6, scalp)

    p = mh.human(sex, 0.7, 0.5, 0.6)
    tri, uvi = quads(mh.base)
    uv = mh.base['uvs'].reshape(-1, 2)
    keep = (mh.base['regions'][tri] <= 1).all(1) & (uv[uvi][:, :, 0] > 0.63).all(1) & (uv[uvi][:, :, 1] > 0.14).all(1) & (uv[uvi][:, :, 1] < 0.85).all(1)
    at = lambda q: (np.stack([q[:, 0], 1 - q[:, 1]], 1) - [x0, y0]) / [x1 - x0, y1 - y0]
    order = tri[keep].ravel()
    place, on = paint(at(uv[uvi[keep].ravel()]), np.arange(len(order)).reshape(-1, 3), p[order], (w, h))

    # Eyebrows and lashes hang on corners of the face, so it is known where they are on the picture.
    where = np.zeros((len(p), 2))
    where[tri[keep].ravel()] = at(uv[uvi[keep].ravel()])
    known = np.zeros(len(p), bool)
    known[tri[keep].ravel()] = True
    dark = np.ones((h, w))
    for file, much in (('eyebrows_eyebrow001' if sex == 'male' else 'eyebrows_eyebrow009', 0.72), ('eyelashes_eyelashes01', 0.6)):
        q = Proxy(mh, file)
        ok = known[q.refs].all(1)
        flat = (where[q.refs] * q.w[..., None]).sum(1)
        t = ok[q.tri].all(1)
        coords, got = paint(flat, q.tri[t], np.zeros((len(flat), 1)), (w, h))
        corners = q.tri[t].ravel()
        pic, got = paint(flat[corners], np.arange(len(corners)).reshape(-1, 3), q.uv[q.uvi[t].ravel()], (w, h))
        img = np.asarray(Image.open(tex / f'{file}.png').convert('RGBA'), float)[:, :, 3] / 255
        a = img[np.clip(((1 - pic[..., 1]) * img.shape[0]).astype(int), 0, img.shape[0] - 1), np.clip((pic[..., 0] * img.shape[1]).astype(int), 0, img.shape[1] - 1)]
        dark *= 1 - much * a * got
    dark = np.asarray(Image.fromarray((dark * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8)), float) / 255
    b = b * dark[..., None] ** np.array([0.85, 1.0, 1.1])

    return b, scalp, place, on, dark


def used(parts, size=SIZE):
    """Where on the first picture something lies on a player, with a little around it."""
    w, h = size
    img = Image.new('L', size, 0)
    d = ImageDraw.Draw(img)
    for part in parts:
        for t in part.uv[part.tri] * [w, h]:
            d.polygon([tuple(p) for p in t], fill=255)
    return np.asarray(img.filter(ImageFilter.MaxFilter(9))) > 0


def draw(mh, out, bodies):
    """`bodies` are the baked parts of the man and the woman."""
    tex = mh.folder / 'textures'
    canvas = np.full((SIZE[1], SIZE[0], 3), SKIN_IS)
    mask = np.full((SIZE[1], SIZE[0]), 192, np.uint8)
    body = lin(Image.open(tex / 'skin_young_caucasian_male_bare.jpg').convert('RGB').resize((1024, 1024), Image.LANCZOS))

    def level(a, spot):
        """Makes the skin as light as it should be, by the look of one spot."""
        return a / np.median(a[spot].reshape(-1, 3), 0) * SKIN_IS

    def lay(a, piece):
        x, y, w, h = piece[1]
        canvas[y:y + h, x:x + w] = a

    def crop(a, piece, soft=0):
        (x0, y0, x1, y1), (_, _, w, h) = piece
        n = a.shape[0]
        i = Image.fromarray(srgb(a[round(y0 * n):round(y1 * n), round(x0 * n):round(x1 * n)] * 0.7)).resize((w, h), Image.LANCZOS)
        return lin(i) / 0.7

    for sex, piece in (('male', MAN), ('female', WOMAN)):
        b, scalp, place, on, dark = face(mh, sex, tex)
        cheek = on & (np.abs(place[..., 0]) > 0.35) & (np.abs(place[..., 0]) < 0.6) & (place[..., 2] > 0.9)
        y = place[..., 1]
        eye = mh.joint(mh.human(sex, 0.7, 0.5, 0.6), 'eye.L____head')[1]
        cheek &= (y < eye - 0.25) & (y > eye - 0.55)
        b = level(b, cheek)
        # A bald head has the colour of the face, and nobody wears lipstick.
        top = scalp > 0.9
        b = b * (1 + scalp[..., None] * (SKIN_IS * 0.96 / np.median(b[top & on], 0) - 1))
        grey = b.mean(2, keepdims=True)
        b = grey + (b - grey) * 0.72
        lay(b, piece)
        px, py, w, h = piece[1]
        beard = beard_of(place, on, eye, b)
        m = 192 + 63 * scalp * on - 63 * beard * (1 if sex == 'male' else 0)
        mask[py:py + h, px:px + w] = np.round(m)

    # Arms, hands and legs, each as light as the face. What the clothes cover is left out.
    whole = canvas.copy()
    for piece in (BODY, HANDS):
        x, y, w, h = piece[1]
        whole[y:y + h, x:x + w] = crop(body, piece)
    for name, piece in (('arms', BODY), ('arms', HANDS), ('legs', BODY)):
        x, y, w, h = piece[1]
        here = np.zeros(canvas.shape[:2], bool)
        here[y:y + h, x:x + w] = used([b[name] for b in bodies])[y:y + h, x:x + w]
        canvas[here] = whole[here] / np.median(whole[here], 0) * SKIN_IS
    for piece, b in zip((MAN, WOMAN), bodies):
        x, y, w, h = piece[1]
        empty = ~used([b['head']])[y:y + h, x:x + w]
        canvas[y:y + h, x:x + w][empty] = SKIN_IS

    s = lin(Image.open(tex / 'outfit_shoes05.jpg').convert('RGB').resize((530, 530), Image.LANCZOS)).mean(2)
    s = np.clip(s / np.percentile(s, 90), 0, 1.15)
    lay(np.repeat((0.06 + 0.9 * s)[..., None], 3, 2), SHOES)
    e = lin(Image.open(tex / 'eyes_brown.png').convert('RGB').resize((128, 128), Image.LANCZOS))
    # Brown, but not red.
    lay(e.mean(2, keepdims=True) * 0.45 + e * 0.55, EYES)
    canvas[1410:1530, 1660:1740] = 1
    rgba = np.concatenate([srgb(canvas), mask[..., None]], 2)
    Image.fromarray(rgba, 'RGBA').save(out / 'skin.webp', quality=84, alpha_quality=70, method=6, exact=True)

    Image.open(tex / 'outfit_male_casualsuit06_normal.jpg').convert('RGB').resize((1024, 1024), Image.LANCZOS).save(out / 'folds.webp', quality=88, method=6)

    hairs = Image.new('RGBA', HAIR_SIZE, (128, 128, 128, 0))
    for name, file in HAIR.items():
        x, y, w, h = HAIR_AT[name]
        a = np.asarray(Image.open(tex / f'{file}.png').convert('RGBA'), float)
        solid = a[..., 3] > 200
        l = lin(a[..., :3]).mean(2)
        l = l / l[solid].mean() * HAIR_IS
        # Hair that has no colour of its own next to it would get a light edge.
        l = np.where(a[..., 3] > 20, l, HAIR_IS * 0.7)
        g = Image.fromarray(srgb(np.clip(l, 0, 1))).resize((w, h), Image.LANCZOS)
        al = Image.fromarray(a[..., 3].astype(np.uint8)).resize((w, h), Image.LANCZOS)
        hairs.paste(Image.merge('RGBA', (g, g, g, al)), (x, y))
    hairs.save(out / 'hair.webp', quality=66, alpha_quality=50, method=6, exact=True)


def beard_of(place, on, eye, b):
    x, y, z = np.abs(place[..., 0]), place[..., 1] - eye, place[..., 2]
    # From in front of the ear down to the corner of the mouth, along the jaw and a little under it.
    line = -0.30 - 0.42 * smooth(0.75, 0.25, x)
    cheek = smooth(0.09, -0.12, y - line)
    lips = np.hypot(x / 0.27, (y + 0.72) / 0.115)
    around = smooth(0.95, 1.2, lips)
    under = smooth(-1.42, -1.22, y)
    ear = smooth(-0.05, 0.12, z)
    lip = smooth(0.42, 0.3, x) * smooth(-0.46, -0.53, y)
    # Thinner here and there, or it would look like paint.
    rnd = np.random.default_rng(3)
    noise = lambda n: np.asarray(Image.fromarray((rnd.random((x.shape[0] // n, x.shape[1] // n)) * 255).astype(np.uint8)).resize(x.shape[::-1], Image.BICUBIC), float) / 255
    much = np.clip(np.maximum(cheek, lip) * around * under * ear, 0, 1)
    return np.clip(much * (0.72 + 0.5 * noise(2) * noise(9) + 0.12 * noise(5)), 0, 1) * on

