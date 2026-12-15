"""Rig a Tripo person GLB on the Mesh2Motion human skeleton (CC0) and copy Mesh2Motion clips onto it.

    python -I rig_m2m.py -- <in.glb> <out.glb> <height_m> <skirt_hem|none> <m2m_human_dir> --role=girl --clips=idle-a,walk-female,run-female [--texture=2048]

<m2m_human_dir> holds skeleton.glb and animations/ (vendor/mesh2motion/human). --clips names the idle, walk and
run clips in that order. --role selects the person's standing pose. skirt_hem is a cut below the skirt edge as a fraction of body height.
Separate the fabric from the legs by connectivity and bake four skirt bones around the moving knees.

The 66-joint Mesh2Motion skeleton is first posed so its limbs point where this mesh's limbs are (A-pose arms),
that pose becomes the reference. The new rig copies the reference bone orientations exactly, with joints moved
to this body's proportions. Scale root and pelvis motion by leg length, soften the highest steps and
blend knee weights along the leg. The upper body uses bone distances.

Walk and run are turned so the left foot lands a quarter of the way into each cycle, and the metres one cycle
covers (two steps, from the fitted gait or planted foot speed) are written to the glb's scene extras as
walk_stride and run_stride. The walk page moves the cycle on by the distance walked, so the feet keep to the ground.
"""
import math, os, sys
from typing import NamedTuple
import bpy
import bmesh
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


def fit_coach(mesh, h):
    # The source has a low waist and a large head. Move the knees, waist,
    # shoulder and chin before fitting the skeleton so feet stay planted.
    for v in mesh.data.vertices:
        x, y, z = v.co / h
        width = np.interp(z, [0, .36, .75, .81, 1], [.73, .75, .79, .68, .68])
        v.co = h * Vector((x * width, y * width, np.interp(z,
            [0, .08, .20, .36, .46, .74, .80, 1],
            [0, .066, .263, .46, .54, .79, .862, 1])))


def fit_computer_teacher(mesh, h):
    # The source palms face forward. Distribute pronation along each forearm
    # and preserve the cuff opening instead of twisting just the wrist.
    for v in mesh.data.vertices:
        x, y, z = v.co / h
        t = np.clip((abs(x) - .295) / .104, 0, 1)
        if not t:
            continue
        angle = math.copysign(t * 1.34, x)
        c, s = math.cos(angle), math.sin(angle)
        depth, up = y - .012, z - .728
        scale = 1 - .19*t
        v.co.y = h * (.012 + scale * (c*depth - s*up))
        v.co.z = h * (.728 + scale * (s*depth + c*up))
        v.co.x = h * (x - math.copysign(.24 * max(0, abs(x)-.39), x))


def targets(src, mesh, h, community):
    """Joint positions (armature space, metres) for this body."""
    v = np.array([p.co for p in mesh.data.vertices])
    tip = Vector(v[v[:, 0].argmax()])
    feet = v[(v[:, 2] < 0.04 * h) & (v[:, 0] > 0)]
    toe_y = feet[:, 1].min()
    T, s = {}, h / SRC_H
    # The upper shin is visible below all three hems. Its centre sits behind the kneecap.
    shin = v[(v[:, 2] > h * .215) & (v[:, 2] < h * .245)]
    ankle = v[(v[:, 2] > h * .085) & (v[:, 2] < h * .115)]
    knee_y = 0.65 * (shin[:, 1].min() + shin[:, 1].max()) / 2
    ankle_y = (ankle[:, 1].min() + ankle[:, 1].max()) / 2
    for b in src.data.bones:
        p = b.head_local
        T[b.name] = Vector((p.x * s, p.y * s, zmap(p.z / SRC_H) * h))
    for k, sg in (("l", 1), ("r", -1)):
        sh = Vector((0.10 * h * sg, 0.02 * h, 0.78 * h))
        tp = Vector((abs(tip.x) * sg, tip.y, tip.z))
        if community and tip.z > .60*h:
            # A horizontal sleeve turns about its centre, below the upper seam.
            upper = v[(sg*v[:, 0] > .137*h) & (sg*v[:, 0] < .165*h) & (v[:, 2] > .54*h)]
            sh = Vector((sg*.096*h, np.median(upper[:, 1]), np.median(upper[:, 2])+.008*h))
        T[f"upperarm_{k}"], T[f"lowerarm_{k}"], T[f"hand_{k}"], T[f"@tip_{k}"] = sh, sh.lerp(tp, 0.44), sh.lerp(tp, 0.82), tp
        T[f"thigh_{k}"] = Vector((0.055 * h * sg, 0, 0.55 * h))
        # Tripo exports vary from touching shoes to a wide A-stance. Centre
        # each ankle on its trouser cuff before solving the planted pose.
        knee_x, ankle_x = .06*h*sg, .065*h*sg
        if community:
            cuff = ankle[ankle[:,0]*sg>0,0]
            leg = shin[shin[:,0]*sg>0,0]
            ankle_x = .5*(cuff.min()+cuff.max())
            knee_x = .5*(leg.min()+leg.max())
        T[f"calf_{k}"] = Vector((knee_x, knee_y, 0.29 * h))
        ank = Vector((ankle_x, ankle_y, 0.075 * h))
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


PANELS = ("skirt_fl", "skirt_fr", "skirt_bl", "skirt_br")


def skirt_vertices(mesh, p, h, hem):
    # Follow each connected surface below the waist. UV seams duplicate vertices in GLB.
    _, ids = np.unique(p, axis=0, return_inverse=True)
    ids = ids.reshape(-1)
    links = [set() for _ in range(ids.max() + 1)]
    for edge in mesh.data.edges:
        i, j = edge.vertices
        if max(p[i, 2], p[j, 2]) < 0.56 * h:
            links[ids[i]].add(ids[j])
            links[ids[j]].add(ids[i])

    def flood(seeds):
        seen = set(seeds)
        stack = list(seen)
        while stack:
            new = links[stack.pop()] - seen
            seen.update(new)
            stack.extend(new)
        return seen

    legs = flood(ids[p[:, 2] < hem * h])
    skirt = flood(set(ids[p[:, 2] < 0.34 * h]) - legs)
    if not skirt:
        raise ValueError("No separate skirt surface above the specified hem")
    return np.isin(ids, list(skirt))


def separate_cuffs(mesh, h):
    """Split the thin bridges Studio creates when trouser legs touch in the source pose."""
    bm = bmesh.new()
    bm.from_mesh(mesh.data)
    limit = .407*h
    nearby = [v for v in bm.verts if v.co.z < limit+.035*h and abs(v.co.x)<.06*h]
    bmesh.ops.remove_doubles(bm, verts=nearby, dist=1e-6)
    faces = [f for f in bm.faces if min(v.co.z for v in f.verts)<limit
             and min(v.co.x for v in f.verts)<=0<=max(v.co.x for v in f.verts)]
    if not faces:
        bm.free()
        return
    edges = set(e for f in faces for e in f.edges)
    verts = set(v for e in edges for v in e.verts)
    bmesh.ops.bisect_plane(bm, geom=[*verts,*edges,*faces], dist=1e-6,
                           plane_co=(0,0,0), plane_no=(1,0,0))
    seam = [e for e in bm.edges if all(abs(v.co.x)<1e-6 and v.co.z < limit for v in e.verts)]
    bmesh.ops.split_edges(bm, edges=seam)
    uv = bm.loops.layers.uv.active
    for side in (-1,1):
        rim = [e for e in bm.edges if e.is_boundary and
               all(abs(v.co.x)<1e-6 and v.co.z<limit for v in e.verts) and
               e.link_faces[0].calc_center_median().x*side>0]
        if not rim: continue
        # Only cap closed loops; the crotch stays connected above the split.
        for v in {v for e in rim for v in e.verts}:
            if all(side*f.calc_center_median().x>=-1e-6 for f in v.link_faces):
                v.co.x=side*.001*h
        caps = bmesh.ops.holes_fill(bm,edges=rim,sides=0)['faces']
        for f in caps:
            f.smooth=True
            sample=next(l[uv].uv.copy() for e in f.edges for link in e.link_faces if link!=f for l in link.loops)
            for l in f.loops: l[uv].uv=sample
        if caps: bmesh.ops.triangulate(bm,faces=caps)
    bm.normal_update()
    bm.to_mesh(mesh.data)
    bm.free()
    mesh.data.update()


def prepare_knees(mesh, h, hem):
    # UV seams split rings of faces. Reconnect the knee region before correcting
    # winding and adding a bend segment on the long low-poly trouser faces.
    p = np.array([v.co for v in mesh.data.vertices])
    keep = (np.abs(p[:, 0]) < 0.115 * h) & (p[:, 2] > 0.15 * h) & (p[:, 2] < 0.405 * h)
    if hem is not None:
        keep &= ~skirt_vertices(mesh, p, h, hem)
    bm = bmesh.new()
    bm.from_mesh(mesh.data)
    verts = [v for v in bm.verts if keep[v.index]]
    bmesh.ops.remove_doubles(bm, verts=verts, dist=1e-6)
    region = {v for v in verts if v.is_valid}
    faces = [f for f in bm.faces if all(v in region for v in f.verts)]
    if any(e.is_manifold and not e.is_contiguous for v in region for e in v.link_edges):
        bmesh.ops.recalc_face_normals(bm, faces=faces)
    for f in faces:
        f.smooth = True
        for e in f.edges:
            e.smooth = True
    edges = [e for e in bm.edges if all(v in region for v in e.verts)
             and abs(e.verts[0].co.z - e.verts[1].co.z) > 0.022 * h]
    bmesh.ops.subdivide_edges(bm, edges=edges, cuts=1, use_grid_fill=True)
    bm.normal_update()
    smooth = [v.normal[:] for v in bm.verts]
    bm.to_mesh(mesh.data)
    bm.free()
    mesh.data.update()
    # Imported split normals refer to the old faces, including the inverted knee ring.
    normals = [c.vector[:] for c in mesh.data.corner_normals]
    for loop in mesh.data.loops:
        v = mesh.data.vertices[loop.vertex_index].co
        if abs(v.x) < 0.115 * h and 0.15 * h < v.z < 0.405 * h:
            normals[loop.index] = smooth[loop.vertex_index]
    mesh.data.normals_split_custom_set(normals)


def add_panels(rig, T, h):
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    for name in PANELS:
        b = rig.data.edit_bones.new(name)
        b.head = T["thigh_l"].lerp(T["thigh_r"], 0.5)
        b.tail = b.head + Vector((0, 0.1 * h, 0))
        b.parent = rig.data.edit_bones["pelvis"]
    bpy.ops.object.mode_set(mode="OBJECT")


def skirt_pose(pose, rest):
    # Express the swing relative to the pelvis so a turn rotates the entire garment.
    hip = pose["pelvis"] @ rest["pelvis"].inverted()
    inv = hip.inverted()
    pivot = rest[PANELS[0]].translation
    length = (rest["calf_l"].translation - rest["thigh_l"].translation).length
    knees = [inv @ pose["calf_" + side].translation - pivot for side in "lr"]
    angles = [math.atan2(k.y, -k.z) for k in knees]
    # A trailing calf can reach the back hem while the knee is still forward.
    calves = [knee.lerp(inv @ pose["foot_" + side].translation - pivot, 0.42)
              for side, knee in zip("lr", knees)]
    front = min(0, *angles)
    back = max(0, *angles, *(math.atan2(c.y, -c.z) for c in calves))
    spread = max(max(abs(k.x) for k in knees) - length * 0.25, 0)
    for name, angle in zip(PANELS, (front, front, back, back)):
        sign = 1 if name.endswith("l") else -1
        direction = -1 if name.startswith("skirt_f") else 1
        flare = sign * (0.05 + spread / length)
        turn = Matrix.Rotation(angle * 0.86 + 0.08 * direction, 4, "X") @ Matrix.Rotation(-flare, 4, "Y")
        pose[name] = hip @ Matrix.Translation(pivot) @ turn


def skin(mesh, rig, T, h, hem, faculty, community):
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
    x, z = p[:, 0] / h, p[:, 2] / h
    for side, sign in (("l", 1), ("r", -1)):
        # A shoe never follows the opposite foot, even at the inner edge of a heel.
        shoe = (x * sign > 0) & (z < 0.14)
        W[np.ix_(shoe, [i for i, n in enumerate(DEFORM) if not n.endswith("_" + side)])] = 0
        W[shoe] /= W[shoe].sum(axis=1, keepdims=True)
        leg = (x * sign > 0) & (np.abs(x) < 0.12) & (z >= 0.14) & (z < 0.41)
        thigh = np.clip(0.5 + (z[leg] - T["calf_" + side].z / h) / 0.15, 0, 1)
        thigh = thigh * thigh * (3 - 2 * thigh)
        W[leg] = 0
        W[leg, DEFORM.index("thigh_" + side)] = thigh
        W[leg, DEFORM.index("calf_" + side)] = 1 - thigh
        if community and T["@tip_"+side].z > .60*h:
            # Blend across the deltoid instead of pinning the top of the
            # sleeve to the clavicle when a T-pose arm comes down.
            arm = (x*sign > .052) & (x*sign < .19) & (z > .60) & (z < .839)
            t = np.clip((x[arm]*sign - .055) / .096, 0, 1)
            t = t*t*(3-2*t)
            W[arm] = 0
            W[arm, DEFORM.index("spine_03")] = 1-t
            W[arm, DEFORM.index("upperarm_"+side)] = t
    names = DEFORM
    # Protect the face and glasses of the Studio teachers during head turns.
    if faculty or community:
        face = z > .831
        if community:
            face &= np.abs(x) < .10
        W[face] = 0
        W[face, DEFORM.index("head")] = 1
    if hem is not None:
        add_panels(rig, T, h)
        names = DEFORM + list(PANELS)
        W = np.pad(W, ((0, 0), (0, len(PANELS))))
        sk = skirt_vertices(mesh, p, h, hem)
        # Blend the covered part of the legs into the hips where the waist constrains the fabric.
        under = ~sk & (np.abs(x) < 0.11) & (z > 0.36) & (z < 0.55)
        t = np.clip((z[under] - 0.36) / 0.15, 0, 1)
        W[under] *= 1 - t[:, None]
        W[under, DEFORM.index("pelvis")] += t
        x, y, z = (p[sk] / h).T
        front = np.clip(0.5 - (y + 0.007) / 0.072, 0, 1)
        left = np.clip(0.5 + x / 0.15, 0, 1)
        drop = np.clip((0.56 - z) / 0.15, 0, 1)
        W[sk] = 0
        W[sk, DEFORM.index("pelvis")] = 1 - drop
        W[sk, -4:] = drop[:, None] * np.stack((front * left, front * (1-left), (1-front) * left, (1-front) * (1-left)), axis=1)
    groups = {n: mesh.vertex_groups.new(name=n) for n in names}
    for vi, bi in zip(*np.nonzero(W > 0.02)):
        groups[names[bi]].add([int(vi)], float(W[vi, bi]), "REPLACE")
    mesh.parent = rig
    mesh.modifiers.new("rig", "ARMATURE").object = rig


def clip_rotation(matrix, bone, clip):
    rot = matrix.to_3x3().to_4x4()
    if clip == "idle" or not bone.startswith(("thigh_", "calf_")):
        return rot
    # Ease only the high knee lift and heel kick, keeping the support leg's motion.
    axis = rot.to_3x3() @ Vector((0, 1, 0))
    swing = math.atan2(axis.y, -axis.z)
    if bone.startswith("thigh_"):
        limit, gain = (0.48, 0.45) if clip == "walk" else (0.55, 0.72)
        correction = max(0, -limit - swing) * gain
    else:
        correction = min(0, 0.9 - swing) * 0.7
    return Matrix.Rotation(correction, 4, "X") @ rot


class Stance(NamedTuple):
    # Metres between ankles, left foot lead, lateral weight shift and head angles in degrees.
    width: float
    lead: float
    shift: float
    yaw: float
    tilt: float
    # Directions from shoulder to elbow, elbow to wrist and wrist to fingertips, in body space.
    left: tuple
    right: tuple


STANCES = {
    "coach": Stance(.224, .076, -.023, -6, 1,
                    ((.26, .08, -1), (-.08, -.31, -1), (-.12, -.2, -1)),
                    ((-.32, -.10, -1), (.87, -.88, -.44), (.72, -.33, -.48))),
    "lecturer": Stance(.19, -.063, .019, 6, -2,
                       ((.23, .05, -1), (-.08, -.27, -1), (-.11, -.19, -1)),
                       ((-.23, .01, -1), (.18, -.43, -1), (.17, -.29, -1))),
    "sports": Stance(.22, .089, -.021, -8, 2,
                     ((.23, .12, -1), (-.03, -.27, -1), (-.08, -.15, -1)),
                     ((-.25, .02, -1), (.07, -.39, -1), (.11, -.28, -1))),
    "guide": Stance(.167, -.067, .025, 7, -2,
                    ((.25, .01, -1), (-.12, -.35, -1), (-.13, -.21, -1)),
                    ((-.28, -.06, -1), (.39, -.55, -1), (.39, -.35, -.9))),
    "relaxed": Stance(.236, .042, -.018, -4, 1,
                       ((.29, .01, -1), (.08, -.22, -1), (.015, -.1, -1)),
                       ((-.32, -.015, -1), (-.015, -.28, -1), (.09, -.16, -1))),
    "welcome": Stance(.168, -.045, .008, 4, -2,
                       ((.25, -.05, -1), (.04, -.20, -1), (-.035, -.15, -1)),
                       ((-.24, -.13, -1), (.67, -.85, -.81), (.5, -.59, -.33))),
    "broad": Stance(.246, .04, -.013, -3, 1,
                     ((.46, -.15, -1), (.21, -.47, -1), (.05, -.17, -1)),
                     ((-.46, -.15, -1), (-.15, -.38, -1), (-.03, -.17, -1))),
    "briefing": Stance(.202, .056, -.016, -6, 2,
                        ((.18, .09, -1), (.07, -.24, -1), (.02, -.09, -1)),
                        ((-.20, -.13, -1), (.43, -.92, .31), (.13, -.64, .38))),
    "teacher": Stance(.165, .03, .006, 0, 0,
                      ((.19, -.05, -1), (-.52, -.85, -.22), (-.38, -.72, .03)),
                      ((-.24, -.12, -1), (.16, -.88, -.16), (.1, -.6, .24))),
    "principal": Stance(.146, .018, 0, 0, 0,
                        ((.18, -.34, -1), (-.94, -.91, -.72), (-1, .07, -.64)),
                        ((-.18, -.27, -1), (.91, -.83, -1.01), (1, -.16, -.38))),
    "girl": Stance(.155, .058, -.018, -5, 4,
                   ((.13, .43, -1), (-.85, .38, -.9), (-1, -.1, -.22)),
                   ((-.13, .4, -1), (.85, .31, -1), (1, -.12, -.3))),
    "mother": Stance(.19, -.084, .032, -8, -3,
                     ((.35, .01, -1), (-.01, -.42, -1), (-.12, -.15, -1)),
                     ((-.32, -.25, -1), (.72, -.88, -.69), (.72, -.35, -.56))),
    "boy": Stance(.197, .11, -.029, 6, -3,
                  ((.22, .08, -1), (-.07, -.27, -1), (-.06, -.16, -1)),
                  ((-.38, .31, -1), (.34, -.77, -1), (.31, -.24, -.85))),
    "father": Stance(.224, -.065, .026, 9, 1,
                     ((.22, .03, -1), (-.05, -.32, -1), (-.12, -.22, -1)),
                     ((-.26, .14, -1), (.05, -.22, -1), (.07, -.08, -1))),
}


def point(rest, bone, child, direction):
    start = rest[bone].translation
    axis = rest[child].translation - start if child else rest[bone].to_3x3().col[1]
    return axis.rotation_difference(Vector(direction)).to_matrix().to_4x4() @ rest[bone].to_3x3().to_4x4()


def leg_rotations(rotations, rest, side, hip, ankle, a, b):
    leg = ankle - hip
    along = (a*a - b*b + leg.length_squared) / (2 * leg.length)
    forward = Vector((0, -1, 0))
    bend = (forward - forward.project(leg)).normalized()
    knee = hip + leg.normalized() * along + bend * math.sqrt(max(0, a*a - along*along))
    rotations["thigh_" + side] = point(rest, "thigh_" + side, "calf_" + side, knee - hip)
    rotations["calf_" + side] = point(rest, "calf_" + side, "foot_" + side, ankle - knee)


def standing_pose(rest, stance):
    """Solve both legs to planted feet and aim the arms in the same body frame."""
    def rotate(axis, degrees):
        return Matrix.Rotation(math.radians(degrees), 4, axis)

    # Lower the hips just enough for both feet to stay planted, including the leading foot.
    shift = Vector((stance.shift, 0, 0))
    targets = {}
    for side, sign in (("l", 1), ("r", -1)):
        hip, knee, foot = [rest[n + side].translation for n in ("thigh_", "calf_", "foot_")]
        ankle = Vector((sign * stance.width / 2, foot.y - sign * stance.lead / 2, foot.z))
        a, b = (hip - knee).length, (knee - foot).length
        horizontal = (hip + shift - ankle).xy.length
        shift.z = min(shift.z, math.sqrt((a + b)**2 - horizontal**2) - (hip.z - foot.z) - .001)
        targets[side] = hip, ankle, a, b

    rotations = {}
    for side, arm in (("l", stance.left), ("r", stance.right)):
        hip, ankle, a, b = targets[side]
        hip = hip + shift
        leg_rotations(rotations, rest, side, hip, ankle, a, b)
        for name, child, axis in zip(("upperarm_", "lowerarm_", "hand_"), ("lowerarm_", "hand_", None), arm):
            rotations[name + side] = point(rest, name + side, child + side if child else None, axis)

    for name, matrix in rest.items():
        rotations.setdefault(name, matrix.to_3x3().to_4x4())
    rotations["head"] = rotate("Z", stance.yaw) @ rotate("Y", stance.tilt) @ rotations["head"]
    return shift, rotations


# Cycle distance in metres and fraction of upper-body sway retained from the clip.
STUDENT_GAITS = {"boy": (1.32, 1.0), "girl": (1.24, .29)}
TORSO = {"root", "pelvis", "spine_01", "spine_02", "spine_03", "neck_01", "head", "clavicle_l", "clavicle_r"}


class WalkFit(NamedTuple):
    stride: float
    toe: float
    heel: float
    sway: float
    community: bool = False


def fitted_walk(rest, pelvis, phase, fit):
    """Match the source clip's torso to a lower swing and a rolling foot plant."""
    def smooth(t):
        t = min(1, max(0, t))
        return t * t * (3 - 2 * t)

    rotations = {}
    hips = pelvis @ rest["pelvis"].inverted()
    for side, sign in (("l", 1), ("r", -1)):
        # Heel strike precedes the ball contact at 25%. The shoe rolls around
        # the heel, then around the toe, advancing only during the swing.
        t = (phase - .18 + (0 if sign == 1 else .5)) % 1
        swing = max(0, (t - .59) / .41)
        roll = -.24 * (1 - smooth(t / .14)) + .7 * smooth((t - .34) / .28) - .94 * smooth((t - .62) / .32)
        turn = Matrix.Rotation(roll, 4, "X")
        thigh, calf, foot = [rest[name + "_" + side].translation for name in ("thigh", "calf", "foot")]
        pivot = Vector((foot.x, fit.toe if roll > 0 else fit.heel, 0))
        target = pivot + turn @ (foot - pivot)
        target.x = sign * .076
        target.y += fit.stride * (t - .276 - smooth(swing))
        target.z += .052 * math.sin(math.pi * swing) ** 2
        leg_rotations(rotations, rest, side, hips @ thigh, target, (thigh - calf).length, (calf - foot).length)
        rotations["foot_" + side] = turn @ rest["foot_" + side].to_3x3().to_4x4()

        # The hand on the advancing leg's side swings back.
        wave = math.cos(math.tau * (t + .025))
        upper, lower, hand = [name + "_" + side for name in ("upperarm", "lowerarm", "hand")]
        if fit.community:
            rotations[upper] = point(rest, upper, lower, (sign*.231, .085+.24*wave, -1))
            rotations[lower] = point(rest, lower, hand, (-sign*.065, -.21+.23*wave, -1))
            rotations[hand] = point(rest, hand, None, (-sign*.035, -.12+.20*wave, -1))
        else:
            rotations[upper] = point(rest, upper, lower, (sign*.21, .08+.33*wave, -1))
            rotations[lower] = point(rest, lower, hand, (-sign*.055, -.22+.36*wave, -1))
    return rotations


def align_run(pose, side, sign):
    """Track the knee over the shoe while preserving limb lengths and forward swing."""
    # Retain part of the lateral swing as weight shifts between feet.
    knee = pose[f"calf_{side}"].translation.x
    ankle = pose[f"foot_{side}"].translation.x
    for joint, child, lane in (("thigh", "calf", sign*.061 + .23*knee),
                               ("calf", "foot", sign*.055 + .25*ankle)):
        parent = pose[f"{joint}_{side}"]
        tip = pose[f"{child}_{side}"]
        axis = tip.translation - parent.translation
        target = axis.copy()
        target.x = lane - parent.translation.x
        target.normalize()
        target *= axis.length
        turn = axis.rotation_difference(target).to_matrix().to_4x4()
        pose[f"{joint}_{side}"] = Matrix.Translation(parent.translation) @ turn @ parent.to_3x3().to_4x4()
        delta = target - axis
        for name in (("calf",) if joint == "thigh" else ()) + ("foot", "ball", "ball_leaf"):
            pose[f"{name}_{side}"].translation += delta

    # A small outward yaw at stance tapers off as the trailing shoe lifts.
    ankle = pose[f"foot_{side}"].translation
    weight = max(0, min(1, (.34 - ankle.z) / .18))
    yaw = Matrix.Rotation(sign * math.radians(3) * weight, 4, "Z")
    turn = Matrix.Translation(ankle) @ yaw @ Matrix.Translation(-ankle)
    for name in ("foot", "ball", "ball_leaf"):
        key = f"{name}_{side}"
        pose[key] = turn @ pose[key]


def bake(src, rig, act, name, k, shift=0, stance=None, walk_fit=None, boy_run=False):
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
    if stance:
        offset, rotations = standing_pose(rest, stance)
        bpy.context.scene.frame_set(f0)
        # Retain the source breathing and gaze without its wide-legged starting pose.
        reference = {b.name: b.matrix.to_3x3().inverted() for b in src.pose.bones
                     if b.name.startswith(("spine_", "neck_", "head"))}
    for i in range(n + 1):
        f = f0 + (i + shift) % n if n else f0
        bpy.context.scene.frame_set(f)
        pose = {}
        if walk_fit:
            rotations = {}
        for b in rig.data.bones:
            if b.name in PANELS:
                continue
            sp = src.pose.bones[b.name].matrix
            if stance and (b.parent is None or b.name == "pelvis"):
                head = rest[b.name].translation.copy()
                if b.name == "pelvis":
                    head += offset
            elif b.parent is None or b.name == "pelvis":
                par = pose[b.parent.name] @ rest[b.parent.name].inverted() if b.parent else Matrix()
                chained = (par @ rest[b.name]).translation
                head = rest[b.name].translation + (sp.translation - srest[b.name].translation) * k
                if b.parent:  # pelvis: its own move, on top of where the root put it
                    head = chained + (sp.translation - (src.pose.bones["root"].matrix @ srest["root"].inverted() @ srest[b.name]).translation) * k
            else:
                head = (pose[b.parent.name] @ rest[b.parent.name].inverted() @ rest[b.name]).translation
            if stance or (walk_fit and b.name in rotations):
                rot = rotations[b.name]
            elif walk_fit and b.parent and b.parent.name in rotations:
                # Carry the hands, toes and their descendants with the solved limbs.
                rot = (pose[b.parent.name] @ rest[b.parent.name].inverted() @ rest[b.name]).to_3x3().to_4x4()
                rotations[b.name] = rot
            else:
                rot = clip_rotation(sp, b.name, name)
            # Reduce the lateral weight transfer before solving the legs so the
            # planted shoes stay fixed and the skirt follows the adjusted hips.
            if walk_fit and walk_fit.sway < 1 and b.name in TORSO:
                if b.name in ("root", "pelvis"):
                    head.x *= walk_fit.sway
                    if walk_fit.community and b.name == "pelvis":
                        # Two low points per cycle, at the heel strikes used in fitted_walk.
                        head.z = rest[b.name].translation.z - .018 - .012*math.cos(2*math.tau*(i/n-.18))
                base = rest[b.name].to_quaternion()
                rot = base.slerp(rot.to_quaternion(), walk_fit.sway).to_matrix().to_4x4()
            if stance and b.name in reference:
                rot = (sp.to_3x3() @ reference[b.name]).to_4x4() @ rot
            pose[b.name] = Matrix.Translation(head) @ rot
            if walk_fit and b.name == "pelvis":
                rotations = fitted_walk(rest, pose[b.name], i / n, walk_fit)
        if boy_run:
            align_run(pose, "l", 1)
            align_run(pose, "r", -1)
        if PANELS[0] in rest:
            skirt_pose(pose, rest)
        for b in rig.data.bones:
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
    role = next((a.split("=")[1] for a in argv if a.startswith("--role=")), None)
    if role not in STANCES:
        sys.exit("Specify --role=" + "|".join(STANCES))
    stance = STANCES[role]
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
    community = "--community" in argv
    model = os.path.basename(src_glb) if community else None
    if model == "coach.glb":
        fit_coach(mesh, h)
    elif model == "itteacher.glb":
        fit_computer_teacher(mesh, h)
    if community and max(mesh.data.vertices, key=lambda v: v.co.x).co.z > .67*h:
        # Restore a sloping shoulder line on broad, horizontal T-pose sleeves.
        for v in mesh.data.vertices:
            x, y, z = v.co / h
            t = min(1, max(0, (abs(x) - .036) / .104))
            v.co.z -= .026*h*t*t*(3-2*t)*np.interp(z, [.45, .60, .823, .856], [0, 1, 1, 0])
    T = targets(src, mesh, h, community)
    ref = pose_reference(src, T)
    for pb in src.pose.bones:  # back to rest; clips set their own pose
        pb.matrix_basis = Matrix()
    rig = build(src, ref, T)
    if community and model not in ("labtech.glb", "florist.glb"):
        separate_cuffs(mesh, h)
    prepare_knees(mesh, h, hem)
    skin(mesh, rig, T, h, hem, role == "teacher", community)
    sl = src.data.bones["thigh_l"].head_local.z - src.data.bones["foot_l"].head_local.z
    k = (T["thigh_l"].z - T["foot_l"].z) / sl
    strides = {}
    for name, _ in CLIPS:
        lift = 0.03 if name == "run" else 0.012
        shift = 0 if name == "idle" else landing(src, acts[name], lift)
        walk_fit = None
        if name == "walk" and (community or role in STUDENT_GAITS):
            # Community walkers travel at 1.18 m/s. Scale the step to stature,
            # retaining only a small amount of the source clip's hip rotation.
            if community:
                cycle = .69*h
                sway = .24 if dict(CLIPS)[name] == "walk-female.glb" else .78
            else:
                cycle, sway = STUDENT_GAITS[role]
            sole = [v.co.y for v in mesh.data.vertices if v.co.z < .04 * h]
            walk_fit = WalkFit(cycle, min(sole), max(sole), sway, community)
        feet = bake(src, rig, acts[name], name, k, shift, stance if name == "idle" else None, walk_fit,
                    boy_run=role == "boy" and name == "run")
        if name != "idle":
            strides[name] = walk_fit.stride if walk_fit else stride(feet, lift)
    for name, distance in strides.items():
        bpy.context.scene[name + "_stride"] = round(distance, 3)
    print("strides:", strides)
    bpy.data.objects.remove(src)
    for im in bpy.data.images:
        if im.size[0] > tex:
            im.scale(tex, tex)
    bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_animation_mode="NLA_TRACKS",
                              export_image_format="JPEG", export_jpeg_quality=85, export_yup=True,
                              export_extras=True)


main()
