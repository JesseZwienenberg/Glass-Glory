"""
Shapes a head point by point, for likeness.py. Every head of the library lies on its picture in the same way, so a corner of the mouth or the tip of a nose
is in the same place there. POINTS says where. Whoever makes a likeness says where those points have to go, and the rest of the head follows as if it were clay.
"""
import numpy as np

"""Points of a face on the picture of a head of 1024 dots: how far from the middle, and how far from the top. Everything beside the middle is there twice."""
POINTS = {
    # Down the middle, from the forehead to the throat.
    'forehead': (0, 200), 'glabella': (0, 250), 'nasion': (0, 285), 'bridge': (0, 318), 'tip': (0, 348), 'under': (0, 368), 'lipTop': (0, 401), 'lips': (0, 413),
    'lipLow': (0, 431), 'fold': (0, 449), 'chin': (0, 480), 'menton': (0, 520), 'throat': (0, 575),
    # The brow, the eye, the nose and the mouth.
    'browIn': (30, 262), 'browTop': (86, 250), 'browOut': (120, 280), 'eyeIn': (42, 290), 'eyeOut': (101, 290), 'lidTop': (70, 277), 'lidLow': (72, 303),
    'wing': (40, 352), 'nostril': (24, 367), 'mouth': (52, 415), 'peak': (10, 399),
    # The sides.
    'side': (100, 170), 'temple': (150, 215), 'cheekbone': (120, 330), 'cheek': (110, 400), 'laugh': (62, 385), 'earFront': (185, 360), 'corner': (200, 455),
    'jaw': (130, 500), 'chinSide': (45, 512),
}
MIRROR = np.array([-1.0, 1, 1])


def places(points=POINTS):
    return np.array([[(512 + u) / 1024, v / 1024] for u, v in points.values()])


def clay(marks, goals, still):
    """
    How everything moves when `marks` (name: x, y, z) go to `goals` (name: x, y, z, with None for what stays as it is) and the points in `still` don't move.
    Between them it is as smooth as it can be. Gives a function from places to how far they go.
    """
    from_, by = [], []
    for name, goal in goals.items():
        p = np.array(marks[name], float)
        q = np.array([a if b is None else b for a, b in zip(p, goal)], float)
        sides = [np.ones(3)] if abs(p[0]) < 0.02 else [np.ones(3), MIRROR]
        for s in sides:
            from_.append(p * s)
            by.append((q - p) * s)
    c = np.concatenate([np.array(from_), still])
    d = np.concatenate([np.array(by), np.zeros_like(still)])
    far = lambda a, b: np.linalg.norm(a[:, None] - b[None], axis=2)
    n = len(c)
    one = np.concatenate([np.ones((n, 1)), c], 1)
    # A little give, so that two points close to each other don't make a fold.
    a = np.block([[-far(c, c) + 0.004 * np.eye(n), one], [one.T, np.zeros((4, 4))]])
    w = np.linalg.solve(a, np.concatenate([d, np.zeros((4, 3))]))
    return lambda p: -far(p, c) @ w[:n] + np.concatenate([np.ones((len(p), 1)), p], 1) @ w[n:]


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
