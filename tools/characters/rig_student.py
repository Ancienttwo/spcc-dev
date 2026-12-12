"""Rig a Tripo person GLB (a student, the principal, a parent) and add idle, walk and run clips.

    python -I rig_student.py -- <in.glb> <out.glb> <height_m> [skirt_hem] [--texture=2048]

skirt_hem (optional) is the hem height as a share of body height; skirt vertices above it follow the hips
by half and the thighs by a smooth left-right share, so a skirt doesn't split when the thighs swing.

The Tripo model is 1 unit tall, A-pose, facing -Y (Blender), feet at z=0. A 19-bone humanoid is placed
from body proportions plus the fingertip the mesh actually has, the skin weights come from distance to
each bone (deterministic, no bone-heat solve to fail), and the three clips are written as keyframes at 60 fps.
The texture is cut to --texture px (default 1024); the site uses 2048, which keeps all five people inside the
4 MB people budget once packed (tools/pack). Walk and run come from gait.py: one stride each, with the feet
planted for that person's height, made for 1.4 m/s and 3.6 m/s. The walk page plays them by distance walked.
"""
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Euler, Matrix, Quaternion, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # -I leaves the script's own folder off the path
import gait  # noqa: E402

FPS = 60
TEXTURE = 1024
SPINE = [("hips", (0, 0, 0.55), (0, 0, 0.62), None), ("spine", (0, 0, 0.62), (0, 0, 0.71), "hips"),
         ("chest", (0, 0, 0.71), (0, 0, 0.80), "spine"), ("neck", (0, 0, 0.80), (0, 0, 0.85), "chest"),
         ("head", (0, 0, 0.85), (0, 0, 1.0), "neck")]


def load(path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=path)
    mesh = next(o for o in bpy.data.objects if o.type == "MESH")
    mesh.parent = None
    for o in [o for o in bpy.data.objects if o.type != "MESH"]:
        bpy.data.objects.remove(o)
    return mesh


def side_bones(s, tip):
    """Bones for one side; s = +1 for .L (the character's left, +x), -1 for .R."""
    n = "L" if s > 0 else "R"
    sh = Vector((0.10 * s, 0.02, 0.78))
    tip = Vector((abs(tip.x) * s, tip.y, tip.z))
    elbow, wrist = sh.lerp(tip, 0.44), sh.lerp(tip, 0.82)
    hip, knee, ankle = Vector((0.055 * s, 0, 0.55)), Vector((0.06 * s, 0, 0.29)), Vector((0.065 * s, 0, 0.075))
    return [(f"shoulder.{n}", (0.02 * s, 0.02, 0.78), sh, "chest"), (f"upper_arm.{n}", sh, elbow, f"shoulder.{n}"),
            (f"forearm.{n}", elbow, wrist, f"upper_arm.{n}"), (f"hand.{n}", wrist, tip, f"forearm.{n}"),
            (f"thigh.{n}", hip, knee, "hips"), (f"shin.{n}", knee, ankle, f"thigh.{n}"),
            (f"foot.{n}", ankle, ankle + Vector((0, -0.06, -0.055)), f"shin.{n}")]


def build_armature(mesh, height):
    v = np.array([mesh.matrix_world @ p.co for p in mesh.data.vertices])
    tip = Vector(v[v[:, 0].argmax()])
    bones = SPINE + side_bones(1, tip) + side_bones(-1, tip)
    arm_data = bpy.data.armatures.new("rig")
    rig = bpy.data.objects.new("rig", arm_data)
    bpy.context.scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    for name, head, tail, parent in bones:
        b = arm_data.edit_bones.new(name)
        b.head, b.tail = Vector(head) * height, Vector(tail) * height
        b.roll = 0
        if parent:
            b.parent = arm_data.edit_bones[parent]
            b.use_connect = (b.head - b.parent.tail).length < 1e-4
    bpy.ops.object.mode_set(mode="OBJECT")
    mesh.scale = (height, height, height)
    bpy.context.view_layer.objects.active = mesh
    mesh.select_set(True)
    bpy.ops.object.transform_apply(scale=True)
    return rig, bones


def seg_dist(p, a, b):
    ab = b - a
    t = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1)
    return np.linalg.norm(p - (a + t[:, None] * ab), axis=1)


def skirt_weights(p, W, names, height, hem):
    """Re-weight skirt vertices so a skirt sways as one piece instead of splitting into two trouser legs.

    Above the hem, all leg weight goes to the thighs, shared between left and right by a smooth ramp
    across x (no seam down the middle), and half of the vertex follows the hips.
    """
    z, x = p[:, 2] / height, p[:, 0] / height
    legs = [i for i, n in enumerate(names) if n.startswith(("thigh", "shin"))]
    skirt = (z > hem) & (z < 0.56) & (W[:, legs].sum(axis=1) > 0.05)
    leg_w = W[skirt][:, legs].sum(axis=1)
    left = np.clip(0.5 + x[skirt] / 0.2, 0, 1)
    W[np.ix_(skirt, legs)] = 0
    W[skirt, names.index("thigh.L")] = leg_w * left * 0.5
    W[skirt, names.index("thigh.R")] = leg_w * (1 - left) * 0.5
    W[skirt, names.index("hips")] += leg_w * 0.5
    return W


def skin(mesh, rig, bones, height, hem=None):
    p = np.array([v.co for v in mesh.data.vertices])
    names = [b[0] for b in bones]
    d = np.stack([seg_dist(p, np.array(h) * height, np.array(t) * height) for _, h, t, _ in bones], axis=1)
    d[:, names.index("shoulder.L")] *= 1.6  # small bones: only claim what is right on them
    d[:, names.index("shoulder.R")] *= 1.6
    side = np.sign(p[:, 0])
    for i, n in enumerate(names):  # a vertex near the middle may use both sides; otherwise only its own
        if n.endswith(".L"):
            d[(side < 0) & (p[:, 0] < -0.025 * height), i] = np.inf
        if n.endswith(".R"):
            d[(side > 0) & (p[:, 0] > 0.025 * height), i] = np.inf
    w = 1 / np.maximum(d, 1e-4) ** 4
    keep = np.argsort(-w, axis=1)[:, :3]
    W = np.zeros_like(w)
    rows = np.arange(len(p))[:, None]
    W[rows, keep] = w[rows, keep]
    W /= W.sum(axis=1, keepdims=True)
    if hem is not None:
        W = skirt_weights(p, W, names, height, hem)
    groups = {n: mesh.vertex_groups.new(name=n) for n in names}
    for vi, bi in zip(*np.nonzero(W > 0.02)):
        groups[names[bi]].add([int(vi)], float(W[vi, bi]), "REPLACE")
    mesh.parent = rig
    mod = mesh.modifiers.new("rig", "ARMATURE")
    mod.object = rig


def local_q(rig, name, euler_deg):
    """A rotation given in armature axes (x across, y back, z up), turned into the bone's own axes."""
    rest = rig.data.bones[name].matrix_local.to_quaternion()
    q = Euler([math.radians(a) for a in euler_deg], "XYZ").to_quaternion()
    return rest.inverted() @ q @ rest


def idle(frames):
    """breathing and a slow sway, the arms hanging: per frame ({bone: degrees}, hips rise in metres)."""
    out = []
    for fr in range(frames + 1):
        t = 2 * math.pi * fr / frames
        b = math.sin(t)
        out.append(({"chest": (1.5 * b, 0, 0), "spine": (0, 0, 1.0 * math.sin(t / 2)), "head": (-1.0 * b, 0, 0),
                     "upper_arm.L": (0, 14 + b, 0), "upper_arm.R": (0, -14 - b, 0),
                     "forearm.L": (-6, 0, 0), "forearm.R": (-6, 0, 0)}, 0.004 * b))
    return out


def add_clip(rig, kind, poses):
    """keys every frame of a looping clip; the last frame repeats the first, so the loop has no seam."""
    act = bpy.data.actions.new(kind)
    rig.animation_data_create()
    rig.animation_data.action = act
    for fr, (rots, rise) in enumerate(poses):
        for pb in rig.pose.bones:
            pb.rotation_mode = "QUATERNION"
            pb.rotation_quaternion = local_q(rig, pb.name, rots.get(pb.name, (0, 0, 0)))
            pb.keyframe_insert("rotation_quaternion", frame=fr + 1)
        hips = rig.pose.bones["hips"]
        hips.location = (0, rise, 0)  # the hips bone points up, so its own y is up
        hips.keyframe_insert("location", frame=fr + 1)
    track = rig.animation_data.nla_tracks.new()
    track.name = kind
    track.strips.new(kind, 1, act)
    rig.animation_data.action = None


def clips(height):
    """idle on the clock; walk and run each one stride long at their own speed (gait.WALK, gait.RUN)."""
    walk = round(gait.WALK["stride"] / gait.WALK["speed"] * FPS)
    run = round(gait.RUN["stride"] / gait.RUN["speed"] * FPS)
    return (("idle", idle(3 * FPS)), ("walk", gait.cycle("walk", height, walk)),
            ("run", gait.cycle("run", height, run)))


def shrink_texture(size):
    for im in bpy.data.images:
        if im.size[0] > size:
            im.scale(size, size)


def main():
    args = [a for a in sys.argv[sys.argv.index("--") + 1:] if not a.startswith("--texture=")]
    flags = [a for a in sys.argv[sys.argv.index("--") + 1:] if a.startswith("--texture=")]
    texture = int(flags[0].split("=")[1]) if flags else TEXTURE
    src, out, height = args[0], args[1], float(args[2])
    hem = float(args[3]) if len(args) > 3 else None  # skirt hem height, as a share of body height
    mesh = load(src)
    rig, bones = build_armature(mesh, height)
    skin(mesh, rig, bones, height, hem)
    for kind, poses in clips(height):
        add_clip(rig, kind, poses)
    shrink_texture(texture)
    bpy.context.scene.render.fps = FPS
    bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_animation_mode="NLA_TRACKS",
                              export_image_format="JPEG", export_jpeg_quality=85, export_yup=True)


main()
