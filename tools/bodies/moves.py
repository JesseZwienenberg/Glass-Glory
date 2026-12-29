"""
Takes how whole bodies move between two strokes out of recordings of real people: python3 tools/bodies/moves.py <100STYLE> <c3d_files> <runs.npz> [--all <file>]

Needs numpy and scipy. Writes src/view/bodies/moves.bin; src/view/moves.ts reads it and src/view/flow.ts chooses from it. Where to get the recordings
is in src/view/bodies/SOURCE.txt. PIECES says which parts of them are in the game: `--all` writes everything instead, to choose from.
Everything is made as big as somebody with legs of 0.98 m from the hips to the floor; y up. Turned by 0 somebody looks along z, with their left at x.
"""
import gzip
import json
import struct
import sys
from pathlib import Path

import numpy as np
from scipy.signal import butter, filtfilt

from moves_kept import PIECES

OUT = Path(__file__).resolve().parents[2] / 'src/view/bodies/moves.bin'
LEG = 0.98
"""Pictures a second while everything is worked out, and in the file."""
FINE, COARSE = 60, 20
"""A foot stands when its ball is this low (metres) and this slow (metres per second)."""
LOW, SLOW = 0.045, 0.75
"""Or this low when it hardly moves: on the toes."""
TOES, STILL = 0.12, 0.3
"""What one step of a number in the file is worth: metres and radians."""
UNIT = 1 / 1024

JOINTS = ('shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle', 'toe')
"""The same joints in all three sources."""
STYLE = {'hip': 'Hip', 'knee': 'Knee', 'ankle': 'Ankle', 'toe': 'Toe', 'shoulder': 'Shoulder', 'elbow': 'Elbow', 'wrist': 'Wrist'}
ROCKETBOX = {**{j: j for j in JOINTS}, 'toe': 'ball'}
TENNIS = {'shoulder': (6, 10), 'elbow': (7, 11), 'wrist': (8, 12), 'hip': (13, 17), 'knee': (14, 18), 'ankle': (15, 19), 'toe': (16, 20)}
"""Tennis: pictures a second, and how many seconds after the beginning the ball was served."""
RATE, SERVED = 200, 3.3


def smooth(x, seconds, fps=FINE):
    k = max(1, int(round(seconds * fps))) | 1
    window = np.hanning(k + 2)[1:-1]
    padded = np.pad(x, [(k // 2, k // 2)] + [(0, 0)] * (x.ndim - 1), 'edge')
    return np.apply_along_axis(lambda c: np.convolve(c, window / window.sum(), 'valid'), 0, padded)


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-6)


def runs(mask):
    edge = np.diff(np.concatenate([[0], mask.astype(int), [0]]))
    return list(zip(np.where(edge == 1)[0], np.where(edge == -1)[0]))


def resample(p, fps):
    n = len(p['hipL'])
    at = np.arange(n) / fps
    to = np.arange(0, at[-1], 1 / FINE)
    return {k: np.stack([np.interp(to, at, v[:, c]) for c in range(3)], 1) for k, v in p.items()}


# The recordings.

def turned(axis, a):
    c, s, o, z = np.cos(a), np.sin(a), np.ones_like(a), np.zeros_like(a)
    m = {'X': [o, z, z, z, c, -s, z, s, c], 'Y': [c, z, s, z, o, z, -s, z, c], 'Z': [c, -s, z, s, c, z, z, z, o]}[axis]
    return np.stack(m, -1).reshape(a.shape + (3, 3))


def bvh(path):
    """Where every joint is, picture by picture, and pictures a second."""
    head, tail = path.read_text().split('MOTION')
    names, parents, offsets, channels, stack, end = [], [], [], [], [], False
    for w in (line.split() for line in head.split('\n')):
        if not w:
            continue
        if w[0] in ('ROOT', 'JOINT'):
            names.append(w[1])
            parents.append(stack[-1] if stack else -1)
            offsets.append([0, 0, 0])
            channels.append([])
            end = False
        elif w[0] == 'End':
            end = True
        elif w[0] == '{':
            stack.append(-9 if end else len(names) - 1)
        elif w[0] == '}':
            stack.pop()
            end = False
        elif w[0] == 'OFFSET' and not end:
            offsets[-1] = [float(x) for x in w[1:4]]
        elif w[0] == 'CHANNELS':
            channels[-1] = w[2:]
    rows = tail.strip().split('\n')
    data = np.array([r.split() for r in rows[2:]], float)
    at, way, k = [], [], 0
    for j, own in enumerate(channels):
        r = np.broadcast_to(np.eye(3), (len(data), 3, 3))
        root = np.zeros((len(data), 3))
        for c in own:
            if c.endswith('position'):
                root[:, 'XYZ'.index(c[0])] = data[:, k]
            else:
                r = r @ turned(c[0], np.radians(data[:, k]))
            k += 1
        parent = parents[j]
        at.append(root if parent < 0 else at[parent] + way[parent] @ np.array(offsets[j]))
        way.append(r if parent < 0 else way[parent] @ r)
    return dict(zip(names, at)), 1 / float(rows[1].split(':')[1])


def styles(folder):
    """100STYLE: people who walk and run in every direction, 60 pictures a second. Frame_Cuts.csv says where they begin and stop."""
    cuts = [line.split(',') for line in (folder / 'Frame_Cuts.csv').read_text().strip().split('\n')]
    wanted = {'Rushed': 'FW FR BW BR SW SR TR1', 'Neutral': 'FW FR BW BR SW SR TR1 ID', 'StartStop': 'FW FR BR SR', 'BentKnees': 'BR SR TR1'}
    for style, kinds in wanted.items():
        row = next(r for r in cuts if r[0] == style)
        for kind in kinds.split():
            at, fps = bvh(folder / style / f'{style}_{kind}.bvh')
            a, b = (int(float(row[cuts[0].index(kind + e)])) for e in ('_START', '_STOP'))
            p = {j + s: at[side + name][max(0, a - 30):b] / 100 for j, name in STYLE.items() for s, side in (('L', 'Left'), ('R', 'Right'))}
            yield f'{style}_{kind}', p, fps, {'calm': style == 'Neutral'}


def points(path):
    """The points of a c3d file, picture by picture."""
    b = path.read_bytes()
    many, analog, first, last = struct.unpack('<4H', b[2:10])
    scale, = struct.unpack('<f', b[12:16])
    start, = struct.unpack('<H', b[16:18])
    size = 4 if scale < 0 else 2
    data = np.frombuffer(b[(start - 1) * 512:][:(len(b) - (start - 1) * 512) // size * size], '<f4' if scale < 0 else '<i2')
    each = many * 4 + analog
    n = len(data) // each
    x = data[:n * each].reshape(n, each)[:, :many * 4].reshape(n, many, 4).astype(float)
    return x[..., :3] * (1 if scale < 0 else scale), x[..., 3] >= 0


def tennis(folder, only=None, each=9):
    """Experts who return a serve: the wait, the split step, the first steps and what comes after the stroke, but not the stroke. Only those that were measured without jumps.
    `only`: the ones to take, by person and number. Otherwise some of everybody."""
    b, a = butter(3, 9 / (RATE / 2))
    for person in sorted(folder.glob('vp*')):
        got = 0
        files = sorted(person.glob('*.c3d'))
        name = lambda file: f'{person.name}_{file.stem.split("_")[-1]}'
        some = [f for f in files if name(f) in only] if only else [files[i] for i in np.random.default_rng(4).permutation(len(files))]
        for file in some:
            if got >= each and not only:
                break
            x, seen = points(file)
            if len(x) < 1500 or not seen.all():
                continue
            x = np.stack([x[..., 0], x[..., 2], -x[..., 1]], -1)[400:1500] / 100
            jumps = np.linalg.norm(np.diff(x, axis=0), axis=2) > 0.1
            if jumps.any(1).sum() > 6:
                continue
            for j in np.where(jumps.any(0))[0]:
                bad = np.convolve(np.concatenate([[0], jumps[:, j]]).astype(float), np.ones(9), 'same') > 0
                t = np.arange(len(x))
                for c in range(3):
                    x[bad, j, c] = np.interp(t[bad], t[~bad], x[~bad, j, c])
            x = filtfilt(b, a, x, axis=0)
            left = np.cross([0, 1.0, 0], x[:, 16] - x[:, 15] + x[:, 20] - x[:, 19])
            p = {}
            for joints, (one, two) in ((('hip', 'knee', 'ankle', 'toe'), (13, 17)), (('shoulder', 'elbow', 'wrist'), (6, 10))):
                first = (left * (x[:, one] - x[:, two])).sum(1).mean() > 0
                for j in joints:
                    p[j + 'L'], p[j + 'R'] = (x[:, TENNIS[j][0 if first else 1]], x[:, TENNIS[j][1 if first else 0]])
            got += 1
            middle = (p['shoulderL'] + p['shoulderR']) / 2
            hand = np.maximum(*(np.linalg.norm(np.gradient(p['wrist' + s] - middle, 1 / RATE, axis=0), axis=1) for s in 'LR'))
            hit = 100 + int(np.argmax(hand[100:900]))
            hits = hand[hit] > 3.5
            # Nobody stands up straight in these: how tall they are follows from their bones.
            leg = np.median(np.linalg.norm(p['hipL'] - p['kneeL'], axis=1) + np.linalg.norm(p['kneeL'] - p['ankleL'], axis=1))
            floor = min(np.percentile(p['toe' + s][:, 1], 5) for s in 'LR')
            tall = 0.99 * (leg + min(np.percentile(p['ankle' + s][:, 1], 5) for s in 'LR') - floor)
            for begin, end, what in ((0, hit - 90 if hits else len(x), 'waits'), (hit + 110 if hits else len(x), len(x), 'after')):
                if end - begin > 280:
                    yield f'{name(file)}_{what}', {k: v[begin:end] for k, v in p.items()}, RATE, {'tall': tall, 'served': (SERVED * RATE - 400 - begin) / RATE if what == 'waits' else None}


def rocketbox(path):
    """Short rounds of people who run faster than anybody in the others, some rounds after each other, and people who stand and wait: what `gaits.py --runs` writes."""
    data = np.load(path)
    for name in sorted({k.split('/')[0] for k in data.files}):
        fps = float(data[f'{name}/fps'])
        p = {j + s: data[f'{name}/{b}{s}'] for j, b in ROCKETBOX.items() for s in 'LR'}
        loops = not any(w in name for w in ('start', 'stop', 'idle'))
        if loops:
            on = (p['hipL'] + p['hipR'])[-1] / 2 - (p['hipL'] + p['hipR'])[0] / 2
            on[1] = 0
            p = {k: np.concatenate([v[:-1] + on * i for i in range(5)]) for k, v in p.items()}
        yield name, p, fps, {'calm': 'walk' in name or 'idle' in name}


# From joints to what the game reads.

def body(p, fps, tall=None):
    """One row for every moment: where the hips are on the floor and which way they face, how high, how hips and back are turned, both arms, both feet."""
    p = resample(p, fps)
    hips = (p['hipL'] + p['hipR']) / 2
    floor = {s: np.percentile(p['toe' + s][:, 1], 5) for s in 'LR'}
    low = min(floor.values())
    k = LEG / (tall or np.percentile(hips[:, 1], 98) - low)
    facing = lambda l, r: np.unwrap(np.arctan2(-(l - r)[:, 2], (l - r)[:, 0]))
    hip, chest = facing(p['hipL'], p['hipR']), facing(p['shoulderL'], p['shoulderR'])
    chest += 2 * np.pi * np.round((hip - chest).mean() / 2 / np.pi)
    front = smooth(((hip + chest) / 2)[:, None], 0.5)[:, 0]
    c, s = np.cos(front), np.sin(front)
    seen = lambda v: np.stack([v[:, 0] * c - v[:, 2] * s, v[:, 1], v[:, 0] * s + v[:, 2] * c], 1)
    back = (p['shoulderL'] + p['shoulderR']) / 2 - hips
    cc, sc = np.cos(chest), np.sin(chest)
    side, ahead = back[:, 0] * cc - back[:, 2] * sc, back[:, 0] * sc + back[:, 2] * cc
    rows = [hips[:, [0, 2]] * k, front, (hips[:, 1] - low) * k / LEG, hip - front, chest - front, np.arctan2(ahead, back[:, 1]), np.arctan2(side, back[:, 1])]
    rows += [seen(unit(p[b + s] - p[a + s])) for s in 'LR' for a, b in (('shoulder', 'elbow'), ('elbow', 'wrist'))]
    ups = []
    for s in 'LR':
        ball, ankle = p['toe' + s], p['ankle' + s]
        d = ball - ankle
        long = np.percentile(np.hypot(d[:, 0], d[:, 2]), 80)
        speed = np.linalg.norm(smooth(np.gradient(ball, 1 / FINE, axis=0), 0.05), axis=1) * k
        high = (ball[:, 1] - floor[s]) * k
        stands = ((high < LOW) & (speed < SLOW)) | ((high < TOES) & (speed < STILL))
        for a, b in runs(~stands):
            stands[a:b] |= b - a < 5 and a > 0 and b < len(stands)
        for a, b in runs(stands):
            stands[a:b] &= b - a >= 3
        yaw = np.unwrap(np.arctan2(d[:, 0], d[:, 2]))
        yaw += 2 * np.pi * np.round((front - yaw).mean() / 2 / np.pi)
        down = np.arctan2(d[:, 1], np.hypot(d[:, 0], d[:, 2]))
        flat = np.median(down[stands]) if stands.any() else 0
        at = (ball[:, [0, 2]] - long * np.stack([np.sin(yaw), np.cos(yaw)], 1)) * k
        for a, b in runs(stands):
            # A foot that stands may still turn or slip a little in a recording. In the game it doesn't, unless it is a long stand.
            for q in np.array_split(np.arange(a, b), max(1, (b - a) // 90)):
                at[q], yaw[q] = at[q].mean(0), yaw[q].mean()
        rows += [at, np.where(stands, 0, np.maximum(0, high)), yaw, np.maximum(0, flat - down)]
        ups.append([[int(a), int(b)] for a, b in runs(~stands)])
    out = np.column_stack(rows)
    out[:, 0:2] -= out[0, 0:2]
    for i in (20, 25):
        out[:, i:i + 2] -= rows[0][0]
    return out, ups


def splits(rows, ups, served):
    """When both feet were off the floor together in a small jump just before the serve was played back."""
    air = np.zeros((2, len(rows)), bool)
    for i, own in enumerate(ups):
        for a, b in own:
            air[i, a:b] = True
    out = []
    for a, b in runs(air.all(0)):
        t = (a + b) / 2 / FINE
        if served is not None and 3 <= b - a <= 22 and abs(t - served) < 0.6 and a > 12 and b < len(rows) - 30:
            out.append([int(a), int(b)])
    return out


def pack(clips, path):
    head, columns = [], []
    for name, rows, ups, more in clips:
        some = rows[::FINE // COARSE]
        # A foot that stands, stands: also in the rows next to the moment in which it comes down.
        head.append({'name': name, 'n': len(some), 'long': len(rows), 'ups': ups, **more})
        columns.append(np.round(some / UNIT).astype(np.int32))
    data = np.concatenate([np.diff(np.diff(c, axis=0, prepend=0), axis=0, prepend=0) for c in columns]).astype(np.int16)
    raw = data.T.copy().view(np.uint8).reshape(-1, 2)
    text = json.dumps({'fps': COARSE, 'fine': FINE, 'unit': UNIT, 'width': data.shape[1], 'clips': head}, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    packed = gzip.compress(struct.pack('<I', len(text)) + text + raw[:, 0].tobytes() + raw[:, 1].tobytes(), 9, mtime=0)
    Path(path).write_bytes(packed)
    print(len(head), 'pieces', round(len(data) / COARSE), 'seconds', round(len(packed) / 1024), 'KB')


def main():
    style, returns, rocket = (Path(a) for a in sys.argv[1:4])
    everything = '--all' in sys.argv
    clips = []
    only = None if everything else {name.rsplit('_', 1)[0] for name in PIECES if name.startswith('vp')}
    for source in (styles(style), tennis(returns, only), rocketbox(rocket)):
        for name, p, fps, more in source:
            rows, ups = body(p, fps, more.get('tall'))
            served = more.get('served')
            jumps = splits(rows, ups, served)
            for a, b in [(0, len(rows) / FINE)] if everything else PIECES.get(name, ()):
                i, j = int(a * FINE), min(len(rows), int(b * FINE))
                own = [[[max(0, x - i), min(j - i, y - i)] for x, y in up if x < j and y > i] for up in ups]
                piece = rows[i:j].copy()
                for x in (0, 20, 25):
                    piece[:, x:x + 2] -= rows[i, 0:2]
                clips.append((name if everything else f'{name}@{a:g}', piece, own, {'calm': int(more.get('calm', False)), 'splits': [[x - i, y - i] for x, y in jumps if x >= i and y < j]}))
    assert all(np.isfinite(c[1]).all() for c in clips)
    pack(clips, sys.argv[sys.argv.index('--all') + 1] if everything else OUT)


if __name__ == '__main__':
    main()
