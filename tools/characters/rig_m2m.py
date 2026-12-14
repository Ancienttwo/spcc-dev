"""Rig a Tripo person GLB on the Mesh2Motion human skeleton (CC0) and copy Mesh2Motion clips onto it.

    python -I rig_m2m.py -- <in.glb> <out.glb> <height_m> <skirt_hem|none> <m2m_human_dir> --clips=idle-a,walk-female,run-female [--texture=2048]

<m2m_human_dir> holds skeleton.glb and animations/ (vendor/mesh2motion/human). --clips names the idle, walk and
run clips in that order. skirt_hem is the hem height as a share of body height: skirt vertices above it follow
the hips by half and the thighs by a smooth left-right share, so a skirt doesn't split when the thighs swing.

The 66-joint Mesh2Motion skeleton is first posed so its limbs point where this mesh's limbs are (A-pose arms),
that pose becomes the reference. The new rig copies the reference bone orientations exactly, with joints moved
to this body's proportions, so each clip frame is copied as world rotations bone by bone; root and pelvis
moves are scaled by leg length. Skin weights come from distance to each bone.

Walk and run are turned so the left foot lands a quarter of the way into each cycle, and the metres one cycle
covers (two steps, from the planted foot's speed, scaled by leg length) are written to the glb's scene extras as
walk_stride and run_stride. The walk page moves the cycle on by the distance walked, so the feet keep to the ground.
"""
import math, os, sys
import bpy
import numpy as np
from mathutils import Matrix, Vector

CLIPS = [("idle", "idle-a.glb"), ("walk", "walk-female.glb"), ("run", "run-female.glb")]
SRC_H = 1.829
# normalised height map, source mannequin -> Tripo body: ankle, knee, hip joint, shoulder, head base, top
ZMAP = [(0, 0), (0.054, 0.075), (0.288, 0.29), (0.51, 0.55), (0.79, 0.78), (0.857, 0.85), (1, 1)]
# bone -> the joint its direction should point at (child bone head, or a named point)
AIM = {"pelvis": "spine_01", "spine_01": "spine_02", "spine_02": "spine_03", "spine_03": "neck_01",
       "neck_01": "head", "head": "head_leaf",
       "clavicle_l": "upperarm_l", "upperarm_l": "lowerarm_l", "lowerarm_l": "hand_l", "hand_l": "@tip_l",
       "clavicle_r": "upperarm_r", "upperarm_r": "lowerarm_r", "lowerarm_r": "hand_r", "hand_r": "@tip_r",
       "thigh_l": "calf_l", "calf_l": "foot_l", "foot_l": "ball_l", "ball_l": "ball_leaf_l",
       "thigh_r": "calf_r", "calf_r": "foot_r", "foot_r": "ball_r", "ball_r": "ball_leaf_r"}
DEFORM = ["pelvis", "spine_01", "spine_02", "spine_03", "neck_01", "head"] + [
    f"{b}_{s}" for s in "lr" for b in ("clavicle", "upperarm", "lowerarm", "hand", "thigh", "calf", "foot", "ball")]


def zmap(z):
    zs, zt = zip(*ZMAP)
    return float(np.interp(z, zs, zt))


def imp(path):
    before = set(bpy.data.objects)
    acts = set(bpy.data.actions)
    bpy.ops.import_scene.gltf(filepath=path)
    return [o for o in bpy.data.objects if o not in before], [a for a in bpy.data.actions if a not in acts]


def load_mesh(path, height):
    objs, _ = imp(path)
    mesh = next(o for o in objs if o.type == "MESH")
    mesh.parent = None
    for o in objs:
        if o is not mesh:
            bpy.data.objects.remove(o)
    mesh.scale = (height,) * 3
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = mesh
    mesh.select_set(True)
    bpy.ops.object.transform_apply(scale=True)
    return mesh


def targets(src, mesh, h):
    """Joint positions (armature space, metres) for this body."""
    v = np.array([p.co for p in mesh.data.vertices])
    tip = Vector(v[v[:, 0].argmax()])
    feet = v[(v[:, 2] < 0.04 * h) & (v[:, 0] > 0)]
    toe_y = feet[:, 1].min()
    T, s = {}, h / SRC_H
    for b in src.data.bones:
        p = b.head_local
        T[b.name] = Vector((p.x * s, p.y * s, zmap(p.z / SRC_H) * h))
    for k, sg in (("l", 1), ("r", -1)):
        sh = Vector((0.10 * h * sg, 0.02 * h, 0.78 * h))
        tp = Vector((abs(tip.x) * sg, tip.y, tip.z))
        T[f"upperarm_{k}"], T[f"lowerarm_{k}"], T[f"hand_{k}"], T[f"@tip_{k}"] = sh, sh.lerp(tp, 0.44), sh.lerp(tp, 0.82), tp
        T[f"thigh_{k}"] = Vector((0.055 * h * sg, 0, 0.55 * h))
        T[f"calf_{k}"] = Vector((0.06 * h * sg, 0, 0.29 * h))
        ank = Vector((0.065 * h * sg, 0, 0.075 * h))
        T[f"foot_{k}"] = ank
        sa, sb, sl = (src.data.bones[f"{n}_{k}"].head_local for n in ("foot", "ball", "ball_leaf"))
        sf = (toe_y - ank.y) / (sl.y - sa.y)
        T[f"ball_{k}"] = ank + (sb - sa) * sf
        T[f"ball_leaf_{k}"] = ank + (sl - sa) * sf
    return T


def pose_reference(src, T):
    """Pose the source skeleton so every aimed bone points along this body's limb; return armature-space mats."""
    bpy.context.view_layer.objects.active = src
    bpy.ops.object.mode_set(mode="POSE")
    for pb in src.pose.bones:
        pb.rotation_mode = "QUATERNION"
    order = [b.name for b in src.data.bones]  # parents come first
    for n in order:
        if n not in AIM:
            continue
        pb = src.pose.bones[n]
        bpy.context.view_layer.update()
        m = pb.matrix.copy()
        want = (T[AIM[n]] - T[n]).normalized()
        have = (m.to_3x3() @ Vector((0, 1, 0))).normalized()
        d = have.rotation_difference(want).to_matrix()
        pb.matrix = Matrix.Translation(m.translation) @ (d @ m.to_3x3()).to_4x4()
    bpy.context.view_layer.update()
    ref = {pb.name: pb.matrix.copy() for pb in src.pose.bones}
    bpy.ops.object.mode_set(mode="OBJECT")
    return ref


def build(src, ref, T):
    data = bpy.data.armatures.new("rig")
    rig = bpy.data.objects.new("rig", data)
    bpy.context.scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    for b in src.data.bones:
        e = data.edit_bones.new(b.name)
        e.head, e.tail = Vector((0, 0, 0)), Vector((0, 0.1, 0))
        e.matrix = Matrix.Translation(T[b.name]) @ ref[b.name].to_3x3().to_4x4()
        L = (T[AIM[b.name]] - T[b.name]).length if b.name in AIM else b.length * 0.8
        e.length = max(L, 0.01)
        if b.parent:
            e.parent = data.edit_bones[b.parent.name]
    bpy.ops.object.mode_set(mode="OBJECT")
    err = max(math.degrees(rig.data.bones[n].matrix_local.to_quaternion().rotation_difference(
        ref[n].to_quaternion()).angle) for n in ref)
    print(f"rest orientation error {err:.4f} deg")
    return rig


def seg_dist(p, a, b):
    ab = b - a
    t = np.clip(((p - a) @ ab) / max(ab @ ab, 1e-9), 0, 1)
    return np.linalg.norm(p - (a + t[:, None] * ab), axis=1)


def skin(mesh, rig, T, h, hem):
    p = np.array([v.co for v in mesh.data.vertices])
    seg = {n: (np.array(T[n]), np.array(T[AIM[n]])) for n in DEFORM}
    seg["head"] = (np.array(T["head"]), np.array((0, 0, h)))
    d = np.stack([seg_dist(p, *seg[n]) for n in DEFORM], axis=1)
    for n in ("clavicle_l", "clavicle_r", "ball_l", "ball_r"):
        d[:, DEFORM.index(n)] *= 1.6
    for i, n in enumerate(DEFORM):
        if n.endswith("_l"):
            d[p[:, 0] < -0.025 * h, i] = np.inf
        if n.endswith("_r"):
            d[p[:, 0] > 0.025 * h, i] = np.inf
    w = 1 / np.maximum(d, 1e-4) ** 4
    keep = np.argsort(-w, axis=1)[:, :3]
    W = np.zeros_like(w)
    rows = np.arange(len(p))[:, None]
    W[rows, keep] = w[rows, keep]
    W /= W.sum(axis=1, keepdims=True)
    if hem is not None:  # a skirt sways as one piece: half on the pelvis, the rest shared by the thighs across x
        z, x = p[:, 2] / h, p[:, 0] / h
        legs = [i for i, n in enumerate(DEFORM) if n.startswith(("thigh", "calf"))]
        sk = (z > hem) & (z < 0.56) & (W[:, legs].sum(axis=1) > 0.05)
        lw = W[sk][:, legs].sum(axis=1)
        left = np.clip(0.5 + x[sk] / 0.2, 0, 1)
        W[np.ix_(sk, legs)] = 0
        W[sk, DEFORM.index("thigh_l")] = lw * left * 0.5
        W[sk, DEFORM.index("thigh_r")] = lw * (1 - left) * 0.5
        W[sk, DEFORM.index("pelvis")] += lw * 0.5
    groups = {n: mesh.vertex_groups.new(name=n) for n in DEFORM}
    for vi, bi in zip(*np.nonzero(W > 0.02)):
        groups[DEFORM[bi]].add([int(vi)], float(W[vi, bi]), "REPLACE")
    mesh.parent = rig
    mesh.modifiers.new("rig", "ARMATURE").object = rig


def bake(src, rig, act, name, k, shift=0):
    src.animation_data_create()
    src.animation_data.action = act
    if hasattr(src.animation_data, "action_slot") and act.slots:
        src.animation_data.action_slot = act.slots[0]
    f0, f1 = (int(round(f)) for f in act.frame_range)
    rig.animation_data_create()
    out = bpy.data.actions.new(name)
    rig.animation_data.action = out
    rest = {b.name: b.matrix_local.copy() for b in rig.data.bones}
    srest = {b.name: b.matrix_local.copy() for b in src.data.bones}
    for pb in rig.pose.bones:
        pb.rotation_mode = "QUATERNION"
    n = f1 - f0
    feet = []
    for i in range(n + 1):
        f = f0 + (i + shift) % n if n else f0
        bpy.context.scene.frame_set(f)
        pose = {}
        for b in rig.data.bones:
            sp = src.pose.bones[b.name].matrix
            if b.parent is None or b.name == "pelvis":
                par = pose[b.parent.name] @ rest[b.parent.name].inverted() if b.parent else Matrix()
                chained = (par @ rest[b.name]).translation
                head = rest[b.name].translation + (sp.translation - srest[b.name].translation) * k
                if b.parent:  # pelvis: its own move, on top of where the root put it
                    head = chained + (sp.translation - (src.pose.bones["root"].matrix @ srest["root"].inverted() @ srest[b.name]).translation) * k
            else:
                head = (pose[b.parent.name] @ rest[b.parent.name].inverted() @ rest[b.name]).translation
            pose[b.name] = Matrix.Translation(head) @ sp.to_3x3().to_4x4()
            pr = (rest[b.parent.name] @ pose[b.parent.name].inverted()) if b.parent else Matrix()
            basis = rest[b.name].inverted() @ pr @ pose[b.name]
            pb = rig.pose.bones[b.name]
            pb.location, pb.rotation_quaternion = basis.to_translation(), basis.to_quaternion()
            pb.keyframe_insert("location", frame=i)
            pb.keyframe_insert("rotation_quaternion", frame=i)
        bpy.context.view_layer.update()
        feet.append([tuple(rig.pose.bones[b].head) for b in ("ball_l", "ball_r")])
    tr = rig.animation_data.nla_tracks.new()
    tr.name = name
    tr.strips.new(name, 0, out)
    rig.animation_data.action = None
    src.animation_data.action = None
    return np.array(feet)


def stride(feet, lift):
    """metres one cycle covers: the planted feet's speed (in-place clips slide the planted foot back at the
    speed the body would go) times the cycle's length"""
    fps = bpy.context.scene.render.fps
    out = []
    for P in (feet[:, 0], feet[:, 1]):
        down = P[:, 2] < P[:, 2].min() + lift
        speed = np.linalg.norm(np.gradient(P[:, :2], axis=0), axis=1) * fps
        out.append(np.median(speed[down]))
    return float(np.mean(out) * (len(feet) - 1) / fps)


def landing(src, act, lift):
    """For a walk or run clip: the frame shift that puts the left foot's landing a quarter into the cycle."""
    src.animation_data_create()
    src.animation_data.action = act
    if hasattr(src.animation_data, "action_slot") and act.slots:
        src.animation_data.action_slot = act.slots[0]
    f0, f1 = (int(round(f)) for f in act.frame_range)
    P = []
    for f in range(f0, f1 + 1):
        bpy.context.scene.frame_set(f)
        P.append(tuple(src.pose.bones["ball_l"].head))
    P = np.array(P)
    down = P[:, 2] < P[:, 2].min() + lift
    land = next(i for i in range(1, len(P)) if down[i] and not down[i - 1])
    src.animation_data.action = None
    return int(round(land - (f1 - f0) / 4)) % (f1 - f0)


def main():
    argv = sys.argv[sys.argv.index("--") + 1:]
    args = [a for a in argv if not a.startswith("--")]
    src_glb, out, h = args[0], args[1], float(args[2])
    hem = None if args[3] == "none" else float(args[3])
    lib = args[4]
    tex = next((int(a.split("=")[1]) for a in argv if a.startswith("--texture=")), 2048)
    pick = next((a.split("=")[1].split(",") for a in argv if a.startswith("--clips=")), None)
    if pick:  # --clips=idle-a,walk-female,run-female (idle, walk, run)
        CLIPS[:] = [(k, f + ".glb") for k, f in zip(("idle", "walk", "run"), pick)]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 24
    objs, _ = imp(os.path.join(lib, "skeleton.glb"))
    src = next(o for o in objs if o.type == "ARMATURE")
    for o in objs:
        if o is not src:
            bpy.data.objects.remove(o)
    acts = {}
    for name, fn in CLIPS:
        o2, a2 = imp(os.path.join(lib, "animations", fn))
        for o in o2:
            if o.animation_data:
                o.animation_data.action = None
            bpy.data.objects.remove(o)
        acts[name] = a2[0]
        a2[0].use_fake_user = True
    mesh = load_mesh(src_glb, h)
    T = targets(src, mesh, h)
    ref = pose_reference(src, T)
    for pb in src.pose.bones:  # back to rest; clips set their own pose
        pb.matrix_basis = Matrix()
    rig = build(src, ref, T)
    skin(mesh, rig, T, h, hem)
    sl = src.data.bones["thigh_l"].head_local.z - src.data.bones["foot_l"].head_local.z
    k = (T["thigh_l"].z - T["foot_l"].z) / sl
    strides = {}
    for name, _ in CLIPS:
        lift = 0.03 if name == "run" else 0.012
        shift = 0 if name == "idle" else landing(src, acts[name], lift)
        feet = bake(src, rig, acts[name], name, k, shift)
        if name != "idle":
            strides[name] = stride(feet, lift)
    bpy.context.scene["walk_stride"] = round(strides["walk"], 3)
    bpy.context.scene["run_stride"] = round(strides["run"], 3)
    print(f"strides: walk {strides['walk']:.3f} m, run {strides['run']:.3f} m per cycle")
    bpy.data.objects.remove(src)
    for im in bpy.data.images:
        if im.size[0] > tex:
            im.scale(tex, tex)
    bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_animation_mode="NLA_TRACKS",
                              export_image_format="JPEG", export_jpeg_quality=85, export_yup=True,
                              export_extras=True)


main()
