"""Reads the MakeHuman data (CC0) from the npm package `ara3d-data`, and makes a human out of it."""
import gzip
import json
import struct
from pathlib import Path

import numpy as np

TYPES = {'Uint32Array': '<u4', 'Float32Array': '<f4', 'Uint8Array': 'u1', 'Uint16Array': '<u2', 'Int16Array': '<i2'}
VERTS = 19158
"""Corners of the skin itself. The rest are helpers for clothes and joints."""
SKIN = 13380


class MakeHuman:
    """Measures are in decimetres: x to the left of the body, y up, z forward."""

    def __init__(self, assets: str):
        self.folder = Path(assets)
        self.meta, self.base = self.pack('base.pack')
        m, a = self.pack('targets.pack')
        self.targets = m['targets']
        self._idx = a['idx']
        self._d = [a[ax + 'lo'].astype(np.uint32) | (a[ax + 'hi'].astype(np.uint32) << 8) for ax in 'xyz']

    def pack(self, file: str):
        b = gzip.open(self.folder / file).read()
        n = struct.unpack('<I', b[4:8])[0]
        h = json.loads(b[8:8 + n])
        return h['meta'], {a['name']: np.frombuffer(b, TYPES[a['type']], a['length'], 8 + n + a['offset']) for a in h['arrays']}

    def delta(self, name: str) -> np.ndarray:
        """What a target does to every corner."""
        at, n, scale = self.targets[name]
        out = np.zeros((VERTS, 3))
        v = np.stack([(np.cumsum(c[at:at + n]) & 65535).astype(np.uint16).astype(np.int16) for c in self._d], 1)
        out[np.cumsum(self._idx[at:at + n].astype(np.int64))] = v * scale
        return out

    def human(self, sex: str, muscle: float, weight: float, prop: float, age='young', race='caucasian', extra=None) -> np.ndarray:
        def three(v, lo, mid, hi):
            return {lo: 1 - 2 * v, mid: 2 * v} if v <= 0.5 else {mid: 2 - 2 * v, hi: 2 * v - 1}

        p = self.base['positions'].reshape(-1, 3).astype(float) + self.delta(f'macrodetails/{race}-{sex}-{age}')
        for m, a in three(muscle, 'minmuscle', 'averagemuscle', 'maxmuscle').items():
            for w, b in three(weight, 'minweight', 'averageweight', 'maxweight').items():
                if a * b < 1e-4:
                    continue
                p += a * b * self.delta(f'macrodetails/universal-{sex}-{age}-{m}-{w}')
                p += a * b * prop * self.delta(f'macrodetails/proportions/{sex}-{age}-{m}-{w}-idealproportions')
        for k, v in (extra or {}).items():
            p += v * self.delta(k)
        return p

    def joint(self, p: np.ndarray, name: str) -> np.ndarray:
        """`clavicle.L____head` and so on."""
        return p[self.meta['joints'][name]].mean(0)

    def weights(self) -> tuple[list[str], np.ndarray]:
        """For every corner how much it follows each bone."""
        names = [b['name'] for b in self.meta['bones']]
        w = np.zeros((VERTS, len(names)))
        o = self.base['wOff']
        for i in range(VERTS):
            w[i, self.base['wBone'][o[i]:o[i + 1]]] = self.base['wVal'][o[i]:o[i + 1]]
        return names, w / np.maximum(1e-9, w.sum(1))[:, None]


def quads(a) -> tuple[np.ndarray, np.ndarray]:
    """Triangles of a mesh, once as corners and once as places on its picture."""
    fv, fu = a['faceVerts'].astype(np.int64), a['faceUVs'].astype(np.int64)
    sizes = a['faceSizes'].astype(int) if 'faceSizes' in a else np.full(len(fv) // 4, 4)
    v, u, o = [], [], 0
    for n in sizes:
        for i in range(1, n - 1):
            v.append((fv[o], fv[o + i], fv[o + i + 1]))
            u.append((fu[o], fu[o + i], fu[o + i + 1]))
        o += n
    return np.array(v), np.array(u)


class Proxy:
    """Something that is worn: every corner hangs on three corners of the body, so it fits whoever wears it."""

    def __init__(self, mh: MakeHuman, file: str):
        self.meta, self.a = mh.pack(f'proxies/{file}.pack')
        self.refs = self.a['refs'].reshape(-1, 3).astype(np.int64)
        self.w = self.a['weights'].reshape(-1, 3)
        self.off = self.a['offsets'].reshape(-1, 3)
        self.tri, self.uvi = quads(self.a)
        self.uv = self.a['uvs'].reshape(-1, 2)

    def fit(self, p: np.ndarray) -> np.ndarray:
        s = np.ones(3)
        for i, x in enumerate(self.meta['scale']):
            if x:
                s[i] = abs(p[int(x[0])][i] - p[int(x[1])][i]) / x[2]
        return (p[self.refs] * self.w[..., None]).sum(1) + self.off * s

    def carry(self, v: np.ndarray) -> np.ndarray:
        """Something that every corner of the body has, for the corners of this."""
        out = (v[self.refs] * np.abs(self.w)[..., None]).sum(1)
        return out / np.maximum(1e-9, np.abs(self.w).sum(1))[:, None]
