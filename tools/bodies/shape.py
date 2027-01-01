"""
Moves a head to the shape of somebody who was measured on photos, for likeness.py: hundreds of points go to where the photos have them, and the rest follows as if it were clay.
"""
import numpy as np


def moved(p, src, goal, soft, near=0.03):
    """
    Where the places `p` go when `src` go to `goal`. `soft` says how far each of those may stay away from its goal, for a face that was measured: hundreds of
    points, none of them exact, and as smooth as it can be in between.
    """
    n = len(src)
    far = lambda a: np.sqrt(((a[:, None] - src[None]) ** 2).sum(-1) + near ** 2)
    m = np.zeros((n + 4, n + 4))
    m[:n, :n] = -far(src) + np.diag(soft)
    m[:n, n], m[:n, n + 1:], m[n, :n], m[n + 1:, :n] = 1, src, 1, src.T
    w = np.linalg.solve(m, np.concatenate([goal - src, np.zeros((4, 3))]))
    return np.concatenate([p[i:i + 4000] - far(p[i:i + 4000]) @ w[:n] + w[n] + p[i:i + 4000] @ w[n + 1:] for i in range(0, len(p), 4000)])
