"""
Takes the people out of the Rocketbox library: <python with bpy> tools/bodies/rocketbox.py <folder of microsoft-rocketbox> <where to>

Needs Blender as a module (pip install bpy). Writes one .npz for everybody in people.py, with their corners, triangles, places on the picture,
bones and weights, in decimetres: x to the left of the body, y up, z forward. Whoever gives a face gets a second one, <name>-moods.npz, with how
far every corner goes for the expressions that people.py uses. bake.py makes the players of them.
"""
import contextlib
import os
import sys
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from people import FACES, everybody, expressions, folder


@contextlib.contextmanager
def quiet():
    """The importer has a lot to say about pictures that it doesn't find."""
    sys.stdout.flush()
    out, err, none = os.dup(1), os.dup(2), os.open(os.devnull, os.O_WRONLY)
    os.dup2(none, 1), os.dup2(none, 2)
    try:
        yield
    finally:
        os.dup2(out, 1), os.dup2(err, 2)


def turned(p):
    """From Blender (metres, z up, looking at negative y) to ours."""
    return np.stack([p[:, 0], p[:, 2], -p[:, 1]], 1) * 10


def moods(library, name, pos):
    """How far every corner goes for each expression. They are in a second file of the library, with the same corners."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    with quiet():
        bpy.ops.wm.fbx_import(filepath=str(folder(library, name) / f'Export/{name}_facial.fbx'))
    mesh = next(o for o in bpy.data.objects if o.type == 'MESH' and 'hipoly' in o.name)
    m = np.array(mesh.matrix_world)
    at = lambda block: turned(np.array([p.co for p in block.data]) @ m[:3, :3].T + m[:3, 3])
    blocks = mesh.data.shape_keys.key_blocks
    base = at(blocks['Basis'])
    assert base.shape == pos.shape and np.abs(base - pos).max() < 1e-3, name
    return {k: at(blocks[k]) - base for k in expressions()}


def main(library, out):
    out.mkdir(parents=True, exist_ok=True)
    faces = {f['who'] for f in FACES.values()}
    for name in everybody():
        bpy.ops.wm.read_factory_settings(use_empty=True)
        with quiet():
            bpy.ops.wm.fbx_import(filepath=str(folder(library, name) / f'Export/{name}.fbx'))
        mesh = next(o for o in bpy.data.objects if o.type == 'MESH' and 'hipoly' in o.name)
        rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
        rig.animation_data_clear()
        data = mesh.data
        data.calc_loop_triangles()
        m = np.array(mesh.matrix_world)
        v = np.array([x.co for x in data.vertices]) @ m[:3, :3].T + m[:3, 3]
        uv = np.array([x.uv for x in data.uv_layers[0].data])
        w = np.zeros((len(v), len(mesh.vertex_groups)))
        for i, x in enumerate(data.vertices):
            for g in x.groups:
                w[i, g.group] = g.weight
        r = np.array(rig.matrix_world)
        heads = np.array([b.head_local for b in rig.data.bones]) @ r[:3, :3].T + r[:3, 3]
        short = lambda n: n.replace('Bip01 ', '')
        np.savez_compressed(
            out / f'{name}.npz', pos=turned(v), tri=np.array([t.vertices for t in data.loop_triangles]), uv=uv[np.array([t.loops for t in data.loop_triangles])],
            of=np.array([t.material_index for t in data.loop_triangles]), stuff=[x.name.split('.')[0].split('_')[-1] for x in data.materials],
            groups=[short(g.name) for g in mesh.vertex_groups], w=w, bones=[short(b.name) for b in rig.data.bones], at=turned(heads))
        print(name, len(v), 'corners', len(data.loop_triangles), 'triangles', flush=True)
        if name in faces:
            np.savez_compressed(out / f'{name}-moods.npz', **moods(library, name, turned(v)))


if __name__ == '__main__':
    main(Path(sys.argv[1]), Path(sys.argv[2]))
