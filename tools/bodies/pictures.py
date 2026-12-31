"""The pictures on the players: what is on their bodies and clothes, a face for everybody, and all faces small for whoever watches."""
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

from people import BEARDS, FACES, HAIRLINE, picture

"""
The picture of the bodies: from which part of whose picture, and to where. Left and right arms and legs share a place.
Skin and cloth have no colour of their own: twice the picture times their colour is what shows.
"""
SIZE = (2048, 1024)
AREAS = {
    # whose, from u, v to u, v, both sides, to x, y, wide, high, what
    'm-shirt': ('Male_Adult_16', (0.352, 0.135, 0.648, 0.940), False, (0, 0, 356, 976), 'shirt'),
    'm-sleeve': ('Male_Adult_16', (0.004, 0.432, 0.280, 0.562), True, (1620, 566, 336, 156), 'shirt'),
    'm-arm': ('Male_Adult_16', (0.004, 0.004, 0.274, 0.422), True, (904, 0, 344, 534), 'skin'),
    'shorts': ('Sports_Male_04', (0.002, 0.808, 0.276, 0.980), True, (1252, 786, 336, 214), 'shorts'),
    'm-leg': ('Sports_Male_04', (0.004, 0.567, 0.276, 0.814), True, (904, 538, 344, 330), 'skin'),
    'sock': ('Sports_Male_04', (0.004, 0.532, 0.276, 0.565), True, (904, 872, 344, 40), 'sock'),
    'shoe': ('Sports_Male_04', (0.209, 0.007, 0.391, 0.141), True, (1620, 302, 364, 260), 'shoe'),
    'sole': ('Sports_Male_04', (0.245, 0.143, 0.299, 0.271), True, (1840, 0, 100, 248), 'shoe'),
    'w-back': ('Female_Adult_17', (0.275, 0.490, 0.725, 0.965), False, (360, 0, 540, 574), 'shirt'),
    'w-front': ('Female_Adult_17', (0.365, 0.192, 0.635, 0.526), False, (360, 578, 324, 404), 'shirt'),
    'w-chest': ('Female_Adult_17', (0.435, 0.465, 0.565, 0.544), False, (1620, 726, 164, 100), 'skin'),
    'w-arm': ('Female_Adult_17', (0.025, 0.522, 0.279, 0.692), True, (1252, 568, 328, 214), 'skin'),
    'w-hand': ('Female_Adult_17', (0.005, 0.761, 0.175, 0.996), True, (1620, 0, 216, 298), 'skin'),
    'w-leg': ('Sports_Female_01', (0.013, 0.014, 0.299, 0.452), True, (1252, 0, 364, 564), 'skin'),
    # Only the shape: it is not on the picture.
    'm-bare': ('Sports_Male_01', (0.004, 0.565, 0.276, 0.982), True, (0, 0, 1, 1), None),
}
"""Our own: pleats, and cloth or paint without anything on it."""
SKIRT = (688, 578, 212, 120)
PLAIN = (1800, 740, 200, 80)

"""A face is a picture with the head on the left and loose hair on the right, and the same as folds in half that size."""
HEAD = 1024
LOOSE = 512


def linear(a):
    a = np.asarray(a, np.float32) / 255
    return np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)


def screen(a):
    a = np.clip(a, 0, 1)
    return np.where(a <= 0.0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - 0.055) * 255


GREY = np.array([0.2126, 0.7152, 0.0722], np.float32)


def inside(name):
    """From places on the picture somebody comes with to places on ours, both from 0 to 1. Ours counts from the top."""
    _, (u0, v0, u1, v1), both, (x, y, w, h), _ = AREAS[name]

    def go(uv):
        u = np.where(uv[:, 0] > 0.5, 1 - uv[:, 0], uv[:, 0]) if both else uv[:, 0]
        return np.stack([(x + (u - u0) / (u1 - u0) * w) / SIZE[0], (y + (v1 - uv[:, 1]) / (v1 - v0) * h) / SIZE[1]], 1)
    return go


def around(a, sigma, mask=None):
    """Blurred, only with what `mask` allows."""
    if mask is None:
        return ndimage.gaussian_filter(a, sigma, mode='nearest')
    return ndimage.gaussian_filter(a * mask, sigma, mode='nearest') / np.maximum(1e-4, ndimage.gaussian_filter(mask.astype(np.float32), sigma, mode='nearest'))


def cloth(rgb, folds, name):
    """How light the cloth is, without what is printed on it."""
    lum = rgb @ GREY
    if name == 'm-shirt':
        # The print on the chest goes: what is left of the light there comes from around it, and the folds from the relief.
        h, w = lum.shape
        y, x = np.mgrid[0:h, 0:w]
        ok = ~((y > 0.545 * h) & (y < 0.845 * h) & (x > 0.24 * w) & (x < 0.76 * w)) & ~((y > 0.44 * h) & (y < 0.48 * h) & (x > 0.45 * w) & (x < 0.55 * w))
        soft = around(lum, 0.05 * h, ok)
        near = around(ok.astype(np.float32), 9)
        lum = np.where(ok, lum, soft)
        lum = lum * near + soft * (1 - near)
    if name.startswith('w-'):
        # The light border has the colour of the rest.
        grey = (rgb.max(2) - rgb.min(2)) / np.maximum(1e-4, rgb.max(2)) < 0.3
        for part in (grey, ~grey):
            if part.sum() > 50 and np.median(lum[part]) > 0:
                lum = np.where(part, lum / np.median(lum[part]), lum)
    # Where the relief goes in, less light gets.
    dx, dy = folds[..., 0] - 0.5, folds[..., 1] - 0.5
    deep = sum(np.gradient(around(dx, s), axis=1) + np.gradient(around(dy, s), axis=0) for s in (3, 8)) * 9
    much = np.percentile(lum, 72 if name in ('shorts', 'sock') else 50)
    return np.clip((lum / much) ** 0.8 * (1 - np.clip(deep, -0.35, 0.18)), 0.25, 1.5)


def relief(path, box):
    """The folds in a part of a picture, with y down as on our pictures."""
    a = np.asarray(Image.open(path).convert('RGB').crop(box), np.float32) / 255
    a[..., 1] = 1 - a[..., 1]
    return a


def save(picture, color, fourth, good, fourth_good):
    """
    The fourth number of every place goes into a picture of its own, never into the see-through part of the first: many phones forget the colour of
    what is see-through, and everybody there had a black face.
    """
    Image.fromarray(picture[..., :3]).save(color, quality=good, method=6)
    Image.fromarray(picture[..., 3]).convert('RGB').save(fourth, quality=fourth_good, method=6)


def bodies(library, band, out):
    """`band` says for every place of ours how far the edge of the clothes is, from bake.py."""
    color = np.full((SIZE[1], SIZE[0], 3), 0.5, np.float32)
    bump = np.full((SIZE[1], SIZE[0], 3), (0.5, 0.5, 1), np.float32)
    tone = {}
    for name, (who, (u0, v0, u1, v1), _, (x, y, w, h), what) in AREAS.items():
        if not what:
            continue
        whole = Image.open(picture(library, who, 'body_color')).convert('RGB')
        n = whole.size[0]
        box = tuple(int(round(k * n)) for k in (u0, 1 - v1, u1, 1 - v0))
        rgb = linear(whole.crop(box))
        folds = relief(picture(library, who, 'body_normal'), box)
        if what == 'skin':
            # Compared with the skin of the same person.
            lit = rgb @ GREY
            tone.setdefault(who, np.median(rgb[lit > np.percentile(lit, 25)], 0))
            # Without the light it was photographed in, as on the faces.
            wide = rgb.shape[0] / 9
            logs = np.log(np.maximum(rgb / tone[who], 0.05))
            # Next to it on the photo are clothes and nothing at all, and those get the colour of the skin beside them.
            lum = logs @ GREY
            mine = (np.abs(lum) < 0.9) & (np.abs(logs[..., 0] - logs[..., 2]) < 0.7) & (np.abs(logs[..., 0] - logs[..., 1]) < 0.5)
            mine = ndimage.binary_erosion(mine, iterations=3, border_value=1)
            far, near = (np.stack([around(logs[..., c], s, mine) for c in range(3)], 2) for s in (wide, 3))
            sure = np.clip(2 * ndimage.gaussian_filter(mine.astype(np.float32), 4) - 1, 0, 1)[..., None]
            rel = np.exp(0.25 * far + sure * (0.5 * (near - far) + 0.5 * (logs - near)))
        elif what == 'shoe':
            lum = rgb @ GREY
            rel = (0.25 * rgb + 0.75 * lum[..., None]) / 0.62
        else:
            rel = np.repeat(cloth(rgb, folds, name)[..., None], 3, 2)
        small = lambda a: np.stack([np.asarray(Image.fromarray(a[..., k]).resize((w, h), Image.LANCZOS)) for k in range(3)], 2)
        color[y:y + h, x:x + w] = small(rel.astype(np.float32)) / 2
        bump[y:y + h, x:x + w] = small(folds)
    x, y, w, h = SKIRT
    a = np.arange(w) / w * 2 * np.pi * 16
    down = np.linspace(0, 1, h)[:, None]
    color[y:y + h, x:x + w] = (0.5 * (1 + (0.1 * np.cos(a) + 0.05 * np.cos(2 * a + 0.6)) * down))[..., None]
    bump[y:y + h, x:x + w, 0] = 0.5 + 0.12 * np.sin(a) * down
    alpha = np.asarray(band, np.float32) * 255
    save(np.dstack([screen(color), alpha]).round().astype(np.uint8), out / 'bodies.webp', out / 'edge.webp', 82, 92)
    Image.fromarray((np.clip(bump, 0, 1) * 255).round().astype(np.uint8)).save(out / 'folds.webp', quality=80, method=6)


"""Where the iris is on every picture of a head, how large it is and how large its pupil was, all in thousandths of the picture."""
IRIS = (263.5, 931.5, 16.6, 5.1)


def alive(lin):
    """
    Everybody was photographed in a bright light, so they have tiny pupils in pale eyes, and that is a stare. This gives them the pupils that people
    have in a hall, a darker iris around them, and the shadow of the upper lid. The lamps of the studio go out of the iris: from a few metres such a white
    point is as large as one dot of the screen, and twinkles. The lamps of the game shine in the eyes as well, and those stay where they are.
    """
    cx, cy, iris, pupil = [k * HEAD / 1000 for k in IRIS]
    wide = pupil * 1.55
    y, x = np.mgrid[0:HEAD, 0:HEAD].astype(np.float32)
    dx, dy = x + 0.5 - cx, y + 0.5 - cy
    r = np.maximum(1e-3, np.hypot(dx, dy))
    from_ = np.where(r < wide, r * pupil / wide, pupil + (r - wide) * (iris - pupil) / (iris - wide))
    k = np.where(r < iris, from_ / r, 1)
    out = np.stack([ndimage.map_coordinates(lin[..., c], [cy - 0.5 + dy * k, cx - 0.5 + dx * k], order=1, mode='nearest') for c in range(3)], 2)
    ring = (r > wide * 1.15) & (r < iris * 0.9)
    for lo in np.arange(0, iris, 1.0):
        here = (r >= lo) & (r < lo + 1)
        usual = np.percentile(out[here & (dy > 0)], 40, axis=0)
        k = np.clip((out @ GREY)[here] / max(1e-4, usual @ GREY) - 1, 0, 1)[:, None]
        out[here] += (usual - out[here]) * k
    pale = float(np.median((out @ GREY)[ring]))
    much = np.clip((0.022 / pale) ** 0.7, 0.3, 1)
    inside_ = np.clip((iris * 1.04 - r) / 1.5, 0, 1)
    shadow = 1 - 0.45 * np.clip((-dy - 0.15 * iris) / (0.8 * iris), 0, 1) * (r < 3.4 * iris)
    return out * (1 - inside_ * (1 - much))[..., None] * shadow[..., None]


def behind_lips(lin):
    """What is behind the edge of the lips is nearly black on the pictures, which shows as a gap above the teeth. This makes it as red as the lips are."""
    v, u = (np.mgrid[0:HEAD, 0:HEAD].astype(np.float32) + 0.5) / HEAD
    out = lin.copy()
    for edge, end, (lo, hi) in ((0.049, 0.036, (0.391, 0.399)), (0.09, 0.104, (0.409, 0.417))):
        red = np.median(lin[(np.abs(u - 0.5) < 0.025) & (v > lo) & (v < hi)], 0)
        k = np.clip((u - end) / (edge - end) * 2, 0, 1) * (np.abs(u - (edge + end) / 2) < 0.0125) * ((v < 0.733) & (v > 0.695) | (v > 0.885) & (v < 0.935))
        out += (red - out) * k[..., None]
    return out


"""
How much of a photo is left on skin. `far` is light and dark over a whole cheek, `red` the colour there, `near` wrinkles and what is around the nose,
`fine` pores and stubble.
"""
KEEPS = dict(far=0.12, red=0.3, near=0.42, fine=0.4)
OLDER = dict(near=0.55, fine=0.5)


def even(lin, skin, hairy, at, old, beard, keeps=None):
    """
    Skin without the light it was photographed in. On the photos the cheeks shine, there is a brown shadow under the chin, and every neck is more orange
    than the face above it. The game puts its own light on top of that, and from a few metres that is a dirty mask on somebody else's neck. This makes one
    colour of all skin, from the crown to the collar, and leaves the lips, the eyes and the brows as they are. `hairy` is how much of a place is hair.
    """
    keep = {**KEEPS, **(OLDER if old else {}), **(keeps or {})}
    x, y, z = np.abs(at[..., 0]), at[..., 1], at[..., 2]
    there = np.abs(at).max(2) < 8
    soft = lambda dx, dy, cx, cy: np.clip(1.6 - np.hypot((x - cx) / dx, (y - cy) / dy), 0, 1) / 0.6 * there * (z > -0.9)
    eyes = np.clip(soft(0.17, 0.055, 0.32, -0.01), 0, 1)
    lips = np.clip(soft(0.27, 0.1, 0, -0.72), 0, 1)
    nose = np.clip(soft(0.15, 0.08, 0.06, -0.46), 0, 1)
    logs = np.log(np.maximum(lin, 2e-3))
    plain = (there & (hairy < 0.25)) * (1 - np.maximum(np.maximum(eyes, lips), nose))
    blur = lambda a, s: np.stack([around(a[..., c], s, plain) for c in range(3)], 2)
    far, near = blur(logs, 26), blur(logs, 3)
    # Where only hair is there is no skin to compare with.
    sure = np.clip(ndimage.gaussian_filter(plain.astype(np.float32), 26) * 6, 0, 1)[..., None]
    goal = np.log(skin)
    off = (far - goal) * sure
    grey = (off @ GREY)[..., None]
    # Next to hair, and on lips in a beard, what looks like shadow is partly hair: that stays, or there would be a light edge around it.
    beside = ndimage.gaussian_filter(np.where(there, hairy, 0).astype(np.float32), 18 if beard else 9)[..., None] * (2 if beard else 1)
    low = (np.clip(grey, -0.25 if beard else -0.9, 0.9) * (keep['far'] - 1) + (off - grey) * (keep['red'] - 1)) * (1 - 0.75 * np.clip(beside * 1.6, 0, 1)) * (1 - 0.35 * lips[..., None])
    part = np.maximum(eyes * 0.85, np.maximum(lips, nose * 0.35))[..., None]
    fine = logs - near
    # A neck has no wrinkles worth keeping.
    neck = smooth(-y, 1.0, 1.3)[..., None]
    wrinkles = keep['near'] * (1 - 0.6 * neck)
    out = goal + off + low + (near - far) * (wrinkles + (1 - wrinkles) * part) + fine * (keep['fine'] + (1 - keep['fine']) * part)
    # A beard and brows move along with the skin they are on, and are not smoothed.
    hair = logs + low * np.clip(there * smooth(z, -1.1, -0.6), 0, 1)[..., None]
    k = np.clip(hairy, 0, 1)[..., None]
    out = np.exp(out * (1 - k) + hair * k)
    return np.where(there[..., None], out, lin)


def smooth(a, lo, hi):
    a = np.clip((a - lo) / (hi - lo), 0, 1)
    return a * a * (3 - 2 * a)


def head(library, key, where, face=None, photo=None):
    """
    The picture of a face, and what the game has to know about it. `photo` is another picture than that of `who`, for likeness.py. `where` has for every place on it where that is on the head (x, y, z in decimetres
    from the middle between the eyes, not a number where nothing is), and what it is: 1 the head, 2 other hair, 3 an eye, 4 the mouth.
    """
    face = face or FACES[key]
    who = face['who']
    rgb = photo if photo is not None else np.asarray(Image.open(picture(library, who, 'head_color')).convert('RGB').resize((HEAD, HEAD), Image.LANCZOS))
    lin = behind_lips(alive(linear(rgb)))
    lum = lin @ GREY
    at, what = where
    x, y, z = np.abs(at[..., 0]), at[..., 1], at[..., 2]
    on = what == 1
    cheek = on & (y < -0.15) & (y > -0.45) & (x > 0.25) & (x < 0.5) & (z > -0.4)
    skin = np.median(lin[cheek], 0)
    # Hair: for sure at the back and on top, and wherever it is much darker than skin. Not the eyes, the nose or the mouth.
    scalp = on & ((z < -1.35) & (y > -0.35) | (y > 0.85) & (z < -0.7))
    hair = np.median(lin[scalp], 0)
    line = np.log(np.maximum(hair, 1e-3)) - np.log(skin)
    like = (np.log(np.maximum(lin, 1e-3)) - np.log(skin)) @ line / max(1e-3, line @ line)
    like = np.clip((around(like.astype(np.float32), 1.2) - 0.25) / 0.45, 0, 1)
    alike = like
    step = lambda a, lo, hi: np.clip((a - lo) / (hi - lo), 0, 1)
    top = np.maximum(step(y, 0.62, 0.9) * step(-z, 0.0, 0.5), step(-z, 0.8, 1.15) * step(y, -0.75, -0.4))
    face_ = (x < 0.62) & (z > -0.7) & (y < 0.55)
    brow = face_ & (y > 0.1) & (y < 0.42)
    beard = face_ & (y < -0.52) & (y > -1.4)
    lips = (x < 0.32) & (np.abs(y + 0.72) < 0.14) & (z > 0)
    if face['hair'] == 'bald':
        top = top * 0
        like = like * (0.6 if not face.get('pale') else 0)
    if face.get('pale'):
        grow = top + np.where(~face_, like, 0) * step(y, -0.9, -0.6) * step(-z, 0.35, 0.7)
    else:
        # At the temples as well, and in the neck of who has hair down to there.
        down = -1.0 if picture(library, who, 'opacity') and face['hair'] in ('curls', 'crop') else -0.1
        low = step(y, -1.6, -1.3) * step(-z, 0.7, 1.0) if picture(library, who, 'opacity') else 0
        grow = np.maximum(like * np.maximum(np.maximum(step(y, 0.42, 0.55), step(x, 0.6, 0.68) * step(y, down, down + 0.2)), np.maximum(step(y, -0.9, -0.6) * step(-z, 0.35, 0.7), low)), top * 0.7)
    grow = np.where(brow, 0 if face.get('pale') else like * 0.5, grow)
    if face.get('beard') and not face.get('old'):
        # Half of it: whoever dyes a beard keeps skin and dark hairs in it, and it has no edge.
        grow = np.where(beard & ~lips, around(like.astype(np.float32), 4) * 0.6, grow)
    ends = HAIRLINE.get(face.get('hairline', key))
    if ends:
        above = Image.new('L', (HEAD, HEAD))
        ImageDraw.Draw(above).polygon([(0, 0), *[(x * HEAD / 1000, y * HEAD / 1000) for x, y in zip(ends[::2], ends[1::2])], (HEAD, 0)], fill=255)
        grow = around(np.asarray(above, np.float32) / 255, 9)
        hair = np.median(lin[on & (grow > 0.9)], 0)
    grow = np.where(on, np.clip(grow, 0, 1), np.where(what == 2, 1, 0))
    alpha = around(grow.astype(np.float32), 0.8)
    # On a shaven head the picture can't tell hair from skin, and there is none.
    hairy = np.zeros_like(alpha) if face.get('pale') else np.maximum(np.where(brow | beard & bool(face.get('beard')) | (z < -0.35) & (y > -0.9) | (y > 0.45), alike, 0), alpha)
    if key in BEARDS:
        inside_ = Image.new('L', (HEAD, HEAD))
        ImageDraw.Draw(inside_).polygon([(x_ * HEAD / 1000, y_ * HEAD / 1000) for x_, y_ in zip(BEARDS[key][::2], BEARDS[key][1::2])], fill=255)
        hairy = np.maximum(hairy, around(np.asarray(inside_, np.float32) / 255, 5) * ~lips)
    lin = np.where((what == 1)[..., None], even(lin, skin, around(hairy.astype(np.float32), 1.5), at, bool(face.get('old')), bool(face.get('beard')), face.get('keeps')), lin)
    if key == 'm08':
        # His lips are paler than his skin, and white as soon as he gets a lighter one: as dark as his skin, and redder.
        k = smooth(1.06 - np.hypot(x / 0.34, (y + 0.72) / 0.18), 0, 0.2) * on * smooth(around((lin @ GREY) / (skin @ GREY), 2), 0.6, 0.95)
        want = skin * (0.92, 0.7, 0.8)
        lin = lin + (lin * want / np.maximum(1e-4, np.stack([around(lin[..., c], 6) for c in range(3)], 2)) - lin) * np.nan_to_num(k)[..., None]
    rgb = screen(lin).round().astype(np.uint8)

    sheet = picture(library, who, 'opacity')
    picture_ = np.dstack([rgb, (alpha * 255).round().astype(np.uint8)])
    bump = Image.open(picture(library, who, 'head_normal')).convert('RGB').resize((HEAD // 2, HEAD // 2), Image.LANCZOS)
    bump = np.asarray(bump).copy()
    bump[..., 1] = 255 - bump[..., 1]
    if sheet:
        loose = Image.open(sheet).convert('RGBA')
        c, a = [np.asarray(i.resize((LOOSE, HEAD), Image.LANCZOS), np.float32) for i in (loose.convert('RGB'), loose.split()[3])]
        # Some locks are nearly black at any colour of hair. Those get the colour of the rest.
        lit, base = linear(c) @ GREY, float(hair @ GREY)
        dark = np.clip(1 - lit / (0.45 * base), 0, 1)[..., None] * (base > 0.03)
        c = c * (1 - dark) + screen(hair * 0.55) * dark
        # Between the hairs their colour goes on, softly: it shows on their edges, and takes little room.
        there = a > 40
        far = np.stack([around(c[..., k], 6, there) for k in range(3)], 2)
        c = np.where(there[..., None], c, np.where(ndimage.gaussian_filter(there.astype(np.float32), 6)[..., None] > 1e-3, far, c[there].mean(0)))
        picture_ = np.concatenate([picture_, np.dstack([c, a]).clip(0, 255).round().astype(np.uint8)], 1)
        flat = np.zeros((HEAD // 2, LOOSE // 2, 3), np.uint8) + np.array([128, 128, 255], np.uint8)
        bump = np.concatenate([bump, flat], 1)
    light = lambda v: [round(float(c), 4) for c in v]
    return picture_, bump, dict(skin=light(skin), hair_=light(hair), wide=1.5 if sheet else 1.0)


"""The small faces for whoever watches: so many in a row, and so large. Only what is above the shoulders."""
ROW, CELL, SHOWN = 6, 160, 0.75


def crowd(faces, out):
    high = int(CELL * SHOWN)
    rows = -(-(len(faces) + 1) // ROW)
    sheet = Image.new('RGB', (ROW * CELL, rows * high), '#ffffff')
    for i, a in enumerate(faces.values()):
        small = Image.fromarray(a[:int(HEAD * SHOWN), :HEAD, :3]).resize((CELL, high), Image.LANCZOS)
        sheet.paste(small, (i % ROW * CELL, i // ROW * high))
    sheet.save(out / 'crowd.webp', quality=82, method=6)
    return dict(row=ROW, rows=rows, shown=SHOWN)
