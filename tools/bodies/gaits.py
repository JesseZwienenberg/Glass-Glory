"""
Takes how people walk, run and stand out of the recordings of the Rocketbox library: <python with bpy> tools/bodies/gaits.py <folder of microsoft-rocketbox>

With `--runs <file>` in front of the folder it writes whole runs and walks, and people who wait, to that file instead, for moves.py.

Needs Blender as a module (pip install bpy). Writes src/view/gaits.ts; src/view/gait.ts plays it. The left and the right half of a step are
averaged, so that every gait can be repeated and seen in a mirror. Measures are in metres, for somebody whose legs are as long as those of the
person who was recorded; x to the left, y up, z forward. Angles are in radians.
"""
import contextlib
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix

OUT = Path(__file__).resolve().parents[2] / 'src/view/gaits.ts'
ROOT = Path(sys.argv[-1]) / 'Assets/Animations'
"""From slow to fast. The numbers in the names are theirs."""
MOVES = {'m': ['walk_slow_01', 'walk_neutral', 'run_slow_01', 'run_neutral', 'run_fast_01'], 'w': ['walk_slow_01', 'walk_neutral_02', 'run_slow_01', 'run_neutral_01', 'run_fast_01']}
"""For moves.py."""
WHOLE = {'m': ['run_fast_01', 'run_neutral', 'run_neutral_01', 'run_neutral_02', 'run_start', 'run_stop', 'run_slow_01', 'walk_neutral', 'walk_stroll_01', 'walk_neutral_02', 'idle_waiting_01', 'idle_waiting_02'],
         'w': ['run_fast_01', 'run_neutral', 'run_neutral_01', 'run_start', 'run_stop', 'run_slow_01', 'walk_neutral', 'walk_stroll_01', 'idle_waiting_01']}
IDLE = {'m': 'idle_neutral_01', 'w': 'idle_neutral_01'}
JOINTS = {'pelvis': 'Pelvis', 'chest': 'Spine2', 'head': 'Head', **{a + s: f'{s} {b}' for s in 'LR' for a, b in {
    'shoulder': 'UpperArm', 'elbow': 'Forearm', 'wrist': 'Hand', 'hip': 'Thigh', 'knee': 'Calf', 'ankle': 'Foot', 'ball': 'Toe0'}.items()}}
"""How many moments of a whole cycle, of a foot that stands and of one that moves."""
CYCLE, STAND, SWING = 16, 6, 14
"""They walk towards -y, with z up."""
AXES = Matrix(((1, 0, 0), (0, 0, 1), (0, -1, 0)))


def read(sex, name):
    """Where every joint is and how it is turned, picture by picture."""
    who = {'m': 'm', 'w': 'f'}[sex]
    path = next(ROOT.glob(f'all_animations_max_motextr_{"static" if "idle" in name else "xy"}/{who}_{name}.max.fbx'))
    bpy.ops.wm.read_factory_settings(use_empty=True)
    with contextlib.redirect_stdout(None):
        bpy.ops.import_scene.fbx(filepath=str(path))
    body = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    first, last = next(a for a in bpy.data.actions if a.name.startswith('Bip01|')).frame_range
    at, turned = [], []
    for frame in range(int(first), int(last) + 1):
        bpy.context.scene.frame_set(frame)
        m = [body.matrix_world @ body.pose.bones[f'Bip01 {b}'].matrix for b in JOINTS.values()]
        at.append([AXES @ x.translation for x in m])
        turned.append([(AXES @ x.to_3x3()).normalized() for x in m])
    fps = bpy.context.scene.render.fps
    return {j: np.array([p[i] for p in at]) for i, j in enumerate(JOINTS)}, {j: np.array([p[i] for p in turned]) for i, j in enumerate(JOINTS)}, fps


def angles(r):
    """Turned around y, then x, then z, as three.js does with 'YXZ': pitch, yaw, roll."""
    return np.stack([np.arcsin(np.clip(-r[:, 1, 2], -1, 1)), np.arctan2(r[:, 0, 2], r[:, 2, 2]), np.arctan2(r[:, 1, 0], r[:, 1, 1])], 1)


def around(values, at):
    """A row that repeats itself, at any moment from 0 to 1."""
    n = len(values)
    x = (np.asarray(at) % 1) * n
    i = np.floor(x).astype(int)
    k = (x - i).reshape((-1,) + (1,) * (values.ndim - 1))
    return values[i % n] * (1 - k) + values[(i + 1) % n] * k


def foot(p, side, speed, seconds):
    """When the ball of a foot comes down and how long it stays there, and how the foot gets to its next place."""
    ankle, ball = p['ankle' + side][:-1], p['ball' + side][:-1]
    fine = np.arange(0, 1, 1 / 480)
    drift = speed * seconds
    # Seen from the middle of the body everything repeats itself.
    walk = np.arange(len(ball)) / len(ball) * drift
    z = around(ball[:, 2] - walk, fine) + fine * drift
    y = around(ball[:, 1], fine)
    lift = around(np.unwrap(np.arctan2((ankle - ball)[:, 1], (ball - ankle)[:, 2])), fine)
    going = (np.roll(z, -4) - np.roll(z, 4) + np.where(np.arange(480) >= 476, drift, 0) + np.where(np.arange(480) < 4, drift, 0)) / (8 / 480 * seconds)
    down = (y < y.min() + 0.028) & (going < 0.22 * speed + 0.25)
    starts = [i for i in range(480) if down[i] and not down[i - 1]]
    long = {i: next(k for k in range(1, 481) if not down[(i + k) % 480]) for i in starts}
    start = max(long, key=long.get)
    duty = long[start] / 480
    stand = start / 480 + np.linspace(0, duty, STAND)
    swing = start / 480 + np.linspace(duty, 1, SWING)
    far = lambda at: around(z - fine * drift, at) + at * drift
    way = far(swing)
    return start / 480, duty, around(lift, stand) - FLAT, (way - way[0]) / (way[-1] - way[0]), around(y, swing) - y.min(), around(lift, swing) - FLAT


def gait(sex, name, rest):
    p, r, fps = read(sex, name)
    seconds = (len(p['pelvis']) - 1) / fps
    drift = (p['pelvis'][-1] - p['pelvis'][0])[2]
    speed = drift / seconds
    left, right = foot(p, 'L', speed, seconds), foot(p, 'R', speed, seconds)
    phase = left[0]
    at = phase + np.arange(CYCLE) / CYCLE
    walk = np.linspace(0, drift, len(p['pelvis']))
    hips = p['pelvis'].copy()
    hips[:, 2] -= walk
    hips -= [hips[:-1, 0].mean(), rest['height'], hips[:-1, 2].mean()]
    mirror = np.array([1, -1, -1])

    def whole(values, signs):
        """The same half a cycle later in a mirror is the other half of what there is to know."""
        v = values[:-1]
        return (around(v, at) + around(v, at + 0.5) * signs) / 2
    out = {'speed': speed, 'stride': drift, 'duty': (left[1] + right[1]) / 2}
    out['stand'], out['way'], out['up'], out['lift'] = ((a + b) / 2 for a, b in zip(left[2:], right[2:]))
    out['hips'] = whole(hips, [-1, 1, 1])
    out['pelvis'] = whole(angles(r['pelvis'] @ rest['pelvis'].T), mirror)
    out['chest'] = whole(angles(r['chest'] @ rest['chest'].T), mirror)
    arm = {}
    for s, sign in ('L', 1), ('R', -1):
        long = np.linalg.norm(p['shoulder' + s] - p['elbow' + s], axis=1).mean() + np.linalg.norm(p['elbow' + s] - p['wrist' + s], axis=1).mean()
        hand = (p['wrist' + s] - p['shoulder' + s])[:-1] / long
        elbow = (p['elbow' + s] - (p['wrist' + s] + p['shoulder' + s]) / 2)[:-1]
        elbow /= np.linalg.norm(elbow, axis=1)[:, None]
        when = at if s == 'L' else at + 0.5
        arm[s] = np.concatenate([around(hand, when), around(elbow, when)], 1) * [sign, 1, 1, sign, 1, 1]
    out['arm'] = (arm['L'] + arm['R']) / 2
    return out


def still(sex):
    """How somebody stands who has nothing to do: five moments a second, and the end goes over into the beginning."""
    p, r, fps = read(sex, IDLE[sex])
    rest = {'height': p['pelvis'][:, 1].mean(), 'pelvis': mean_turn(r['pelvis']), 'chest': mean_turn(r['chest'])}
    return p, r, fps, rest


def mean_turn(r):
    u, _, v = np.linalg.svd(r.mean(0))
    return u @ v


def idle(p, r, fps, rest):
    hips = p['pelvis'] - p['pelvis'].mean(0)
    every = np.concatenate([hips, angles(r['pelvis'] @ rest['pelvis'].T), angles(r['chest'] @ rest['chest'].T)], 1)
    n = len(every) // 6
    rows = np.stack([every[i * 6:i * 6 + 6].mean(0) for i in range(n)])
    # The last second flows into the first one.
    for k in range(5):
        rows[-5 + k] += (rows[0] - rows[-1]) * (k + 1) / 5 if k < 4 else rows[0] - rows[-1]
    return rows[:-1]


def show(v):
    if np.ndim(v) == 0:
        return f'{float(v):.3g}'
    return '[' + ', '.join(show(x) for x in v) + ']'


FLAT = None


def runs(path):
    """Where the joints are, picture by picture, of whole recordings."""
    out = {}
    for sex, names in WHOLE.items():
        for name in names:
            p, _, fps = read(sex, name)
            out |= {f'{sex}_{name}/{joint}': at for joint, at in p.items()} | {f'{sex}_{name}/fps': np.array(fps)}
    np.savez(path, **out)


def main():
    global FLAT
    lines = []
    for sex in MOVES:
        p, r, fps, rest = still(sex)
        a = p['ankleL'] - p['ballL']
        FLAT = np.arctan2(a[:, 1], np.hypot(a[:, 0], a[:, 2])).mean()
        lines.append(f'  {sex}: {{\n    idle: {show(np.round(idle(p, r, fps, rest), 4))},\n    moves: [')
        for name in MOVES[sex]:
            g = gait(sex, name, rest)
            print(sex, name, {k: round(float(v), 2) for k, v in g.items() if np.ndim(v) == 0})
            lines.append('      { ' + ', '.join(f'{k}: {show(np.round(v, 3))}' for k, v in g.items()) + ' },')
        lines.append('    ],\n  },')
    OUT.write_text('/** How people walk, run and stand, from recordings. Made by `tools/bodies/gaits.py`: don\'t change it by hand. `gait.ts` says what is in it. */\n'
                   "import type { Recorded } from './gait.ts';\n\nexport const GAITS: Record<'m' | 'w', Recorded> = {\n" + '\n'.join(lines) + '\n};\n')


if '--runs' in sys.argv:
    runs(sys.argv[sys.argv.index('--runs') + 1])
else:
    main()
