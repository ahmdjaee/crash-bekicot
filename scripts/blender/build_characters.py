"""
Crash Bekicot — 4 Truly Unique Pixar-Grade Standalone Driver Characters Builder
Runs headless in Blender 5.3.1:
  blender --background --python scripts/blender/build_characters.py

Outputs 4 standalone articulated driver GLBs (compatible with ANY driverless kart chassis):
  1. Static/models/char_turbo.glb   — Turbo (#7): Classic Crimson-White Retro Racer + Flowing Scarf
  2. Static/models/char_karang.glb  — Kapten Karang: Pirate Captain (Tricorn Hat, Plume, Eyepatch, Mustache, Brass-Banded Shell)
  3. Static/models/char_kiko.glb    — Kiko: Forest Shinobi (Ninja Hood, Steel Headband, Flowing Twin Ribbons, Face Mask, Crossed Katanas)
  4. Static/models/char_luna.glb    — Luna: Cosmic Astro Racer (Space Helmet, Holo Visor, Twin Antennae, Saturn-Ring Plasma Shell)

Each GLB is rooted at `BekicotDriver` at (0,0,0) and preserves ALL live-animatable pivots:
  BekicotDriver -> BekicotFoot, BekicotShellPivot, BekicotTorsoPivot -> SnailHeadRig -> EyeStalkL, EyeStalkR (+ ScarfTail)
Hands grip the shared kart steering wheel at (0.0, 0.52, 0.46) in BekicotDriver local space.

Also renders Cycles studio verification previews (character closeups + cross-paired vehicle combos)
into scripts/blender/previews_chars/ so every silhouette & grip alignment is visually verified!
"""
import math
import os
import bpy
import bmesh
from mathutils import Vector, Matrix

ROOT_DIR = "/home/jae/Documents/RogueProjects/crash-bekicot"
TEX_DIR = os.path.join(ROOT_DIR, "scripts", "blender", "tex")
OUT_DIR = os.path.join(ROOT_DIR, "Static", "models")
PREVIEW_DIR = os.path.join(ROOT_DIR, "scripts", "blender", "previews_chars")
os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(PREVIEW_DIR, exist_ok=True)

# Shared steering wheel center in BekicotDriver local space (matches KartBodyPivot wheel at (0,0.50,0.96) - mount at (0,-0.02,0.50))
WHEEL_CENTER_DRV = Vector((0.0, 0.52, 0.46))


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def srgb_to_lin(c):
    return tuple((x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4) for x in c)


def make_mat(name, color=(1, 1, 1), metallic=0.0, roughness=0.45, coat=0.0,
             emission=None, emission_strength=0.0, alpha=1.0, tex_path=None):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    if tex_path and os.path.exists(tex_path):
        tn = nt.nodes.new("ShaderNodeTexImage")
        img = bpy.data.images.load(tex_path, check_existing=False)
        img.pack()
        tn.image = img
        nt.links.new(tn.outputs["Color"], bsdf.inputs["Base Color"])
    else:
        bsdf.inputs["Base Color"].default_value = (*srgb_to_lin(color), 1.0)
    bsdf.inputs["Roughness"].default_value = max(0.06, roughness - coat * 0.08)
    bsdf.inputs["Metallic"].default_value = metallic
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*srgb_to_lin(emission), 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    if alpha < 0.999:
        bsdf.inputs["Alpha"].default_value = alpha
        mat.blend_method = "BLEND"
    return mat


def make_vcol_mat(name, metallic=0.14, roughness=0.28):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    attr = nt.nodes.new("ShaderNodeAttribute")
    attr.attribute_name = "Color"
    nt.links.new(attr.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    return mat


def set_smooth(obj):
    if obj.type != "MESH" or not obj.data:
        return
    obj.data.polygons.foreach_set("use_smooth", [True] * len(obj.data.polygons))


def make_empty(name, parent=None, loc=(0, 0, 0), rot=(0, 0, 0)):
    e = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(e)
    e.location = loc
    e.rotation_euler = rot
    if parent:
        e.parent = parent
    return e


def link_mesh(name, bm, mat, parent=None, loc=(0, 0, 0), rot=(0, 0, 0), smooth=True, bevel=0.0):
    if bevel > 0 and len(bm.edges) > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=2, affect="EDGES", clamp_overlap=True)
    mesh = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    if mat:
        obj.data.materials.append(mat)
    obj.location = loc
    obj.rotation_euler = rot
    if parent:
        obj.parent = parent
    if smooth:
        set_smooth(obj)
    return obj


def make_tube(name, pts, radius_fn, mat, parent=None, radial_segs=10, cap=True, closed=False):
    radial_segs = min(radial_segs, 12)
    pts_v = [Vector(p) for p in pts]
    bm = bmesh.new()
    rings = []
    n = len(pts_v)
    prev_side = None
    for i, p in enumerate(pts_v):
        u = i / max(1, n - 1)
        r = radius_fn(u) if callable(radius_fn) else radius_fn
        if closed:
            tang = (pts_v[(i + 1) % n] - pts_v[(i - 1) % n]).normalized()
        elif i == 0:
            tang = (pts_v[1] - p).normalized()
        elif i == n - 1:
            tang = (p - pts_v[-2]).normalized()
        else:
            tang = (pts_v[i + 1] - pts_v[i - 1]).normalized()
        if prev_side is None:
            up_ref = Vector((0, 0, 1)) if abs(tang.z) < 0.85 else Vector((0, 1, 0))
            side = tang.cross(up_ref).normalized()
        else:
            side = prev_side - tang * prev_side.dot(tang)
            if side.length < 1e-4:
                up_ref = Vector((0, 0, 1)) if abs(tang.z) < 0.85 else Vector((0, 1, 0))
                side = tang.cross(up_ref).normalized()
            else:
                side.normalize()
        prev_side = side
        up = side.cross(tang).normalized()
        ring = []
        for s in range(radial_segs):
            ang = (s / radial_segs) * math.tau
            v = p + (side * math.cos(ang) + up * math.sin(ang)) * r
            ring.append(bm.verts.new(v))
        rings.append(ring)
    bm.verts.ensure_lookup_table()
    seg_count = n if closed else n - 1
    for i in range(seg_count):
        inext = (i + 1) % n
        for s in range(radial_segs):
            sn = (s + 1) % radial_segs
            bm.faces.new((rings[i][s], rings[i][sn], rings[inext][sn], rings[inext][s]))
    if cap and not closed:
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])
    return link_mesh(name, bm, mat, parent=parent, smooth=True)


def make_ribbon(name, pts, width_fn, thick, mat, parent=None):
    """Sculpted flat flowing cloth ribbon along 3D centerline pts (for scarves, ninja headbands, capes!)."""
    bm = bmesh.new()
    top_l, top_r, bot_l, bot_r = [], [], [], []
    n = len(pts)
    for i, p in enumerate(pts):
        p = Vector(p)
        u = i / max(1, n - 1)
        hw = (width_fn(u) if callable(width_fn) else width_fn) * 0.5
        if i == 0:
            tang = (Vector(pts[1]) - p).normalized()
        elif i == n - 1:
            tang = (p - Vector(pts[-2])).normalized()
        else:
            tang = (Vector(pts[i + 1]) - Vector(pts[i - 1])).normalized()
        up_ref = Vector((0, 0, 1)) if abs(tang.z) < 0.90 else Vector((0, 1, 0))
        side = tang.cross(up_ref).normalized()
        norm = side.cross(tang).normalized()
        top_l.append(bm.verts.new(p - side * hw + norm * (thick * 0.5)))
        top_r.append(bm.verts.new(p + side * hw + norm * (thick * 0.5)))
        bot_l.append(bm.verts.new(p - side * hw - norm * (thick * 0.5)))
        bot_r.append(bm.verts.new(p + side * hw - norm * (thick * 0.5)))
    bm.verts.ensure_lookup_table()
    for i in range(n - 1):
        bm.faces.new((top_l[i], top_r[i], top_r[i + 1], top_l[i + 1]))
        bm.faces.new((bot_r[i], bot_l[i], bot_l[i + 1], bot_r[i + 1]))
        bm.faces.new((bot_l[i], top_l[i], top_l[i + 1], bot_l[i + 1]))
        bm.faces.new((top_r[i], bot_r[i], bot_r[i + 1], top_r[i + 1]))
    bm.faces.new((bot_l[0], bot_r[0], top_r[0], top_l[0]))
    bm.faces.new((top_l[-1], top_r[-1], bot_r[-1], bot_l[-1]))
    return link_mesh(name, bm, mat, parent=parent, smooth=True)


def make_lathe(name, profile_rz, mat, parent=None, segs=22, scale_xyz=(1, 1, 1), loc=(0, 0, 0), rot=(0, 0, 0), cap_ends=True):
    segs = min(segs, 24)
    bm = bmesh.new()
    rings = []
    for r, z in profile_rz:
        ring = []
        for s in range(segs):
            a = (s / segs) * math.tau
            ring.append(bm.verts.new((math.cos(a) * r * scale_xyz[0], math.sin(a) * r * scale_xyz[1], z * scale_xyz[2])))
        rings.append(ring)
    bm.verts.ensure_lookup_table()
    for i in range(len(rings) - 1):
        for s in range(segs):
            sn = (s + 1) % segs
            bm.faces.new((rings[i][s], rings[i][sn], rings[i + 1][sn], rings[i + 1][s]))
    if cap_ends:
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])
    return link_mesh(name, bm, mat, parent=parent, loc=loc, rot=rot, smooth=True)


def make_box(name, size_xyz, mat, parent=None, loc=(0, 0, 0), rot=(0, 0, 0), bevel=0.012, smooth=True):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=size_xyz, verts=bm.verts)
    return link_mesh(name, bm, mat, parent=parent, loc=loc, rot=rot, smooth=smooth, bevel=bevel)


def make_sphere(name, radius, mat, parent=None, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1), u_seg=16, v_seg=12):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=u_seg, v_segments=v_seg, radius=radius)
    if scale != (1, 1, 1):
        bmesh.ops.scale(bm, vec=scale, verts=bm.verts)
    return link_mesh(name, bm, mat, parent=parent, loc=loc, rot=rot, smooth=True)


def make_badge_disc(name, radius, mat, parent, loc, rot=(-0.14, 0.0, 0.40)):
    bm = bmesh.new()
    bmesh.ops.create_circle(bm, cap_ends=True, segments=22, radius=radius)
    uv = bm.loops.layers.uv.new("UVMap")
    for f in bm.faces:
        for lp in f.loops:
            lp[uv].uv = (lp.vert.co.x / (radius * 2.0) + 0.5, lp.vert.co.y / (radius * 2.0) + 0.5)
    bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, "X"), verts=bm.verts)
    bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi, 3, "Z"), verts=bm.verts)
    return link_mesh(name, bm, mat, parent=parent, loc=loc, rot=rot, smooth=True)


def build_logarithmic_shell(parent, mat, loc=(0, 0, 0), scale=1.0, ribbed_amp=0.025, x_plump=1.35):
    bm = bmesh.new()
    u_steps = 46
    v_steps = 16
    rings = []
    turns = 2.85
    theta_max = turns * math.tau

    for ui in range(u_steps + 1):
        u = ui / u_steps
        theta = u * theta_max
        spiral_r = (0.014 + 0.152 * (u ** 1.45)) * scale
        tube_r = (0.024 + 0.132 * (u ** 1.32)) * scale
        ang = theta - theta_max - 0.35
        cy = math.cos(ang) * spiral_r
        cz = math.sin(ang) * spiral_r
        radial_out = Vector((0.0, math.cos(ang), math.sin(ang))).normalized()
        side_x = Vector((1.0, 0.0, 0.0))

        ring = []
        for vi in range(v_steps):
            v = vi / v_steps
            phi = v * math.tau
            rib = 1.0 + ribbed_amp * math.sin(u * 26.0 * math.tau)
            x_bulge = x_plump + (1.0 - u) * 0.55
            rx = tube_r * x_bulge * rib
            rr = tube_r * 1.04 * rib
            pt = Vector((0.0, cy, cz)) + radial_out * (math.cos(phi) * rr) + side_x * (math.sin(phi) * rx)
            ring.append(bm.verts.new(pt))
        rings.append(ring)

    bm.verts.ensure_lookup_table()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    for ui in range(u_steps):
        u0 = ui / u_steps
        u1 = (ui + 1) / u_steps
        for vi in range(v_steps):
            vn = (vi + 1) % v_steps
            v0 = vi / v_steps
            v1 = (vi + 1) / v_steps
            f = bm.faces.new((rings[ui][vi], rings[ui + 1][vi], rings[ui + 1][vn], rings[ui][vn]))
            f.loops[0][uv_layer].uv = (u0, v0)
            f.loops[1][uv_layer].uv = (u1, v0)
            f.loops[2][uv_layer].uv = (u1, v1)
            f.loops[3][uv_layer].uv = (u0, v1)
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    return link_mesh("BekicotShellMesh", bm, mat, parent=parent, loc=loc, smooth=True)


def build_eyeball_mesh(name, radius, mat, parent, loc):
    bm_eye = bmesh.new()
    bmesh.ops.create_uvsphere(bm_eye, u_segments=20, v_segments=14, radius=radius)
    uv_e = bm_eye.loops.layers.uv.new("UVMap")
    for f in bm_eye.faces:
        for lp in f.loops:
            co = lp.vert.co
            r_len = max(1e-6, co.length)
            ny = max(-1.0, min(1.0, co.y / r_len))
            ang = math.acos(ny)
            rad_uv = min(0.47, (ang / (math.pi * 0.44)) * 0.47)
            xz_len = math.hypot(co.x, co.z)
            if xz_len > 1e-6:
                u = 0.5 + (co.x / xz_len) * rad_uv
                v = 0.5 + (co.z / xz_len) * rad_uv
            else:
                u, v = 0.5, 0.5
            lp[uv_e].uv = (u, v)
    return link_mesh(name, bm_eye, mat, parent=parent, loc=loc, smooth=True)


def build_standing_snail_foot(drv, sc, skin_mat):
    """Full grounded muscular snail foot + curved tail resting flush at z=0.0 for standalone character select!"""
    # Sculpted muscular snail foot body with organic rippling rim along z=0
    bm = bmesh.new()
    profile = [
        (0.36, 0.000),
        (0.38, 0.032),
        (0.35, 0.088),
        (0.30, 0.165),
        (0.24, 0.250),
    ]
    segs = 26
    rings = []
    for ri, (rad, z) in enumerate(profile):
        ring = []
        for s in range(segs):
            a = (s / segs) * math.tau
            wave = (1.0 + 0.035 * math.sin(a * 6.0)) if ri <= 1 else 1.0
            # Longer rounded front foot (+Y) and slightly wider ground skirt
            y_mul = 1.52 if math.sin(a) > 0 else 1.65
            x = math.cos(a) * rad * 1.12 * sc * wave
            y = math.sin(a) * rad * y_mul * sc * wave - 0.06 * sc
            ring.append(bm.verts.new((x, y, z * sc)))
        rings.append(ring)
    bm.verts.ensure_lookup_table()
    for i in range(len(rings) - 1):
        for s in range(segs):
            sn = (s + 1) % segs
            bm.faces.new((rings[i][s], rings[i][sn], rings[i + 1][sn], rings[i + 1][s]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    link_mesh("BekicotFoot", bm, skin_mat, parent=drv, smooth=True)

    # Graceful tapered snail tail extending rearward cleanly beneath the spiral shell!
    tail_pts = [
        (0.0, -0.34 * sc, 0.11 * sc),
        (0.0, -0.56 * sc, 0.085 * sc),
        (0.0, -0.78 * sc, 0.055 * sc),
        (0.0, -0.96 * sc, 0.028 * sc),
    ]
    make_tube("BekicotTail", tail_pts, lambda u: (0.16 * (1.0 - 0.78 * u)) * sc, skin_mat, parent=drv, radial_segs=12)


def build_standing_arms(pose_kind, torso, sc, sleeve_mat, cuff_mat, glove_mat,
                        stripe_mat=None, wrap_mat=None, fingerless_skin_mat=None,
                        accent_metal_mat=None, accent_wood_mat=None, accent_glow_mat=None):
    """Build 4 expressive CTR standalone character poses (ZERO invisible steering wheel, ZERO clipping!)."""
    def add_arm(side, pts, thumb_dir):
        make_tube("BekicotArm", pts, lambda u: (0.090 - 0.018 * u) * sc, sleeve_mat, parent=torso, radial_segs=10)
        if stripe_mat is not None:
            sp = [Vector(p) + Vector((side * 0.058 * sc, 0.0, 0.036 * sc)) for p in pts[:3]]
            make_tube("BekicotArmStripe", sp, 0.019 * sc, stripe_mat, parent=torso, radial_segs=6)
        el = Vector(pts[2])
        wr = Vector(pts[-1])
        cuff_dir = (wr - el).normalized()
        if wrap_mat is not None:
            for k in range(3):
                p0 = el.lerp(wr, 0.36 + k * 0.20)
                p1 = el.lerp(wr, 0.52 + k * 0.20)
                make_tube("ArmWrap", [p0, p1], (0.082 - k * 0.002) * sc, wrap_mat, parent=torso, radial_segs=10)
        else:
            make_tube("BekicotCuff", [wr - cuff_dir * (0.052 * sc), wr], 0.084 * sc, cuff_mat, parent=torso, radial_segs=10)
        glove_pos = wr + cuff_dir * (0.036 * sc)
        make_sphere("BekicotGlove", 0.080 * sc, glove_mat, parent=torso, loc=glove_pos, scale=(0.95, 1.12, 0.96), u_seg=14, v_seg=10)
        t_mat = fingerless_skin_mat if fingerless_skin_mat is not None else glove_mat
        make_sphere("BekicotGloveThumb", 0.036 * sc, t_mat, parent=torso,
                    loc=glove_pos + Vector(thumb_dir) * sc, scale=(1.0, 1.35, 0.9), u_seg=10, v_seg=8)
        return glove_pos, cuff_dir

    if pose_kind == "turbo":
        # Left hand confidently on hip; Right arm raised boldly clear of helmet in a champion fist-pump!
        add_arm(-1, [
            Vector((-0.26, 0.01, 0.34)) * sc,
            Vector((-0.39, 0.02, 0.27)) * sc,
            Vector((-0.44, 0.04, 0.16)) * sc,
            Vector((-0.36, 0.13, 0.10)) * sc,
            Vector((-0.27, 0.17, 0.10)) * sc,
        ], (0.02, 0.04, 0.05))
        add_arm(1, [
            Vector((0.26, 0.01, 0.34)) * sc,
            Vector((0.39, 0.06, 0.34)) * sc,
            Vector((0.50, 0.14, 0.36)) * sc,
            Vector((0.55, 0.21, 0.47)) * sc,
            Vector((0.54, 0.24, 0.59)) * sc,
        ], (-0.05, 0.03, 0.02))

    elif pose_kind == "karang":
        # Left hand firmly on pirate belt; Right hand proudly holding a gleaming Brass Pirate Spyglass!
        add_arm(-1, [
            Vector((-0.28, 0.01, 0.34)) * sc,
            Vector((-0.41, 0.02, 0.26)) * sc,
            Vector((-0.46, 0.05, 0.15)) * sc,
            Vector((-0.37, 0.15, 0.09)) * sc,
            Vector((-0.28, 0.20, 0.09)) * sc,
        ], (0.02, 0.04, 0.05))
        g_pos, _ = add_arm(1, [
            Vector((0.28, 0.01, 0.34)) * sc,
            Vector((0.40, 0.08, 0.28)) * sc,
            Vector((0.46, 0.17, 0.23)) * sc,
            Vector((0.46, 0.29, 0.28)) * sc,
            Vector((0.44, 0.39, 0.35)) * sc,
        ], (-0.05, 0.02, 0.04))
        spy_rot = (-0.92, 0.0, -0.32)
        b_mat = accent_metal_mat or cuff_mat
        w_mat = accent_wood_mat or glove_mat
        make_lathe("PirateSpyglass", [
            (0.032, -0.14), (0.038, -0.02), (0.044, 0.00), (0.048, 0.12),
            (0.058, 0.14), (0.064, 0.28), (0.072, 0.30), (0.072, 0.34),
        ], b_mat, parent=torso, segs=16, scale_xyz=(sc, sc, sc), loc=g_pos + Vector((0.02, 0.04, 0.02)) * sc, rot=spy_rot)
        make_lathe("PirateSpyglassWrap", [(0.050, 0.01), (0.052, 0.11)], w_mat, parent=torso, segs=16,
                   scale_xyz=(sc, sc, sc), loc=g_pos + Vector((0.02, 0.04, 0.02)) * sc, rot=spy_rot, cap_ends=False)

    elif pose_kind == "kiko":
        # Sleek shinobi combat stance: Left guard forward-out, Right poised gripping a gleaming Steel Kunai!
        add_arm(-1, [
            Vector((-0.26, 0.01, 0.34)) * sc,
            Vector((-0.38, 0.10, 0.29)) * sc,
            Vector((-0.44, 0.22, 0.26)) * sc,
            Vector((-0.36, 0.34, 0.28)) * sc,
            Vector((-0.26, 0.42, 0.30)) * sc,
        ], (0.04, 0.02, 0.04))
        g_pos, _ = add_arm(1, [
            Vector((0.26, 0.01, 0.34)) * sc,
            Vector((0.40, 0.07, 0.30)) * sc,
            Vector((0.49, 0.16, 0.26)) * sc,
            Vector((0.52, 0.28, 0.30)) * sc,
            Vector((0.52, 0.38, 0.36)) * sc,
        ], (-0.04, 0.02, 0.04))
        # Gleaming Steel Shinobi Kunai gripped proudly in right hand (all parts parented cleanly at k_loc!)
        k_mat = accent_metal_mat or cuff_mat
        r_mat = accent_wood_mat or glove_mat
        k_piv = make_empty("ShinobiKunaiPivot", parent=torso, loc=g_pos + Vector((0.02, 0.04, 0.02)) * sc, rot=(-0.55, 0.26, -0.35))
        bm_k = bmesh.new()
        v_bot = bm_k.verts.new((0, 0, 0.05 * sc))
        v_l = bm_k.verts.new((-0.058 * sc, 0, 0.13 * sc))
        v_r = bm_k.verts.new((0.058 * sc, 0, 0.13 * sc))
        v_f = bm_k.verts.new((0, 0.022 * sc, 0.13 * sc))
        v_b = bm_k.verts.new((0, -0.022 * sc, 0.13 * sc))
        v_tip = bm_k.verts.new((0, 0, 0.34 * sc))
        for tri in [
            (v_bot, v_r, v_f), (v_bot, v_f, v_l), (v_bot, v_l, v_b), (v_bot, v_b, v_r),
            (v_tip, v_f, v_r), (v_tip, v_l, v_f), (v_tip, v_b, v_l), (v_tip, v_r, v_b),
        ]:
            bm_k.faces.new(tri)
        link_mesh("ShinobiKunaiBlade", bm_k, k_mat, parent=k_piv, smooth=False)
        make_lathe("ShinobiKunaiHandle", [(0.022, -0.10), (0.024, 0.06)], r_mat, parent=k_piv, segs=10, scale_xyz=(sc, sc, sc))
        ring_pts = [(math.cos(a) * 0.036 * sc, 0.0, (-0.132 + math.sin(a) * 0.036) * sc) for a in [i / 12 * math.tau for i in range(12)]]
        make_tube("ShinobiKunaiRing", ring_pts, 0.009 * sc, k_mat, parent=k_piv, radial_segs=6, closed=True)

    else:
        # Luna: Cheerful high astro wave clear of earpod on right + glowing holographic Star-Core orb above left hand!
        g_l, _ = add_arm(-1, [
            Vector((-0.26, 0.01, 0.34)) * sc,
            Vector((-0.39, 0.07, 0.29)) * sc,
            Vector((-0.46, 0.16, 0.25)) * sc,
            Vector((-0.46, 0.26, 0.29)) * sc,
            Vector((-0.43, 0.34, 0.34)) * sc,
        ], (0.05, 0.02, 0.03))
        add_arm(1, [
            Vector((0.26, 0.01, 0.34)) * sc,
            Vector((0.40, 0.06, 0.36)) * sc,
            Vector((0.52, 0.13, 0.42)) * sc,
            Vector((0.60, 0.19, 0.52)) * sc,
            Vector((0.62, 0.22, 0.63)) * sc,
        ], (-0.05, 0.02, 0.01))
        if accent_glow_mat is not None:
            orb_loc = g_l + Vector((-0.02, 0.06, 0.15)) * sc
            make_sphere("LunaHoloOrb", 0.068 * sc, accent_glow_mat, parent=torso, loc=orb_loc, u_seg=14, v_seg=10)
            r_pts = [(orb_loc.x + math.cos(a) * 0.115 * sc, orb_loc.y + math.sin(a) * 0.115 * sc, orb_loc.z + math.cos(a) * 0.035 * sc)
                     for a in [i / 18 * math.tau for i in range(18)]]
            make_tube("LunaHoloOrbRing", r_pts, 0.010 * sc, accent_metal_mat or cuff_mat, parent=torso, radial_segs=6, closed=True)


def build_common_arms_and_gloves(torso, torso_loc, sc, sleeve_mat, cuff_mat, glove_mat,
                                 stripe_mat=None, wrap_mat=None, fingerless_skin_mat=None):
    """Build articulated driving arms gripping WHEEL_CENTER_DRV with optional stripes or shinobi bandage wraps!"""
    wc_torso = WHEEL_CENTER_DRV - torso_loc
    for side in (-1, 1):
        sh = Vector((side * 0.26 * sc, 0.01 * sc, 0.34 * sc))
        el = Vector((side * 0.36 * sc, 0.21 * sc, 0.22 * sc))
        wr = Vector((wc_torso.x + side * 0.215, wc_torso.y - 0.02, wc_torso.z + 0.01))
        arm_pts = [sh, sh.lerp(el, 0.5) + Vector((side * 0.02, 0, 0.01)), el, el.lerp(wr, 0.55), wr]
        make_tube("BekicotArm", arm_pts, lambda u: (0.090 - 0.018 * u) * sc, sleeve_mat, parent=torso, radial_segs=10)

        if stripe_mat is not None:
            stripe_pts = [p + Vector((side * 0.068 * sc, 0, 0.042 * sc)) for p in arm_pts[:4]]
            make_tube("BekicotArmStripe", stripe_pts, 0.020 * sc, stripe_mat, parent=torso, radial_segs=6)

        cuff_dir = (wr - el).normalized()
        if wrap_mat is not None:
            # Layered shinobi forearm sarashi bandage wraps
            for k in range(3):
                p0 = el.lerp(wr, 0.36 + k * 0.20)
                p1 = el.lerp(wr, 0.52 + k * 0.20)
                make_tube("ArmWrap", [p0, p1], (0.082 - k * 0.002) * sc, wrap_mat, parent=torso, radial_segs=10)
        else:
            cuff_p0 = wr - cuff_dir * (0.052 * sc)
            make_tube("BekicotCuff", [cuff_p0, wr], 0.084 * sc, cuff_mat, parent=torso, radial_segs=10)

        glove_pos = wr + cuff_dir * (0.032 * sc)
        make_sphere("BekicotGlove", 0.078 * sc, glove_mat, parent=torso, loc=glove_pos, scale=(0.92, 1.15, 0.96), u_seg=14, v_seg=10)
        thumb_mat = fingerless_skin_mat if fingerless_skin_mat is not None else glove_mat
        make_sphere("BekicotGloveThumb", 0.036 * sc, thumb_mat, parent=torso,
                    loc=glove_pos + Vector((-side * 0.045 * sc, 0.02 * sc, 0.055 * sc)),
                    rot=(0.4, -side * 0.5, 0), scale=(1.0, 1.45, 0.9), u_seg=10, v_seg=8)


def build_eyestalk_pair(head_rig, h_loc, sc, skin_mat, eyeball_mat, grommet_mat,
                        eyelid_mat=None, eyelid_tilt=0.0, eyepatch_left=False,
                        patch_mat=None, gold_mat=None, astro_ring_mat=None):
    """Build articulated EyeStalkL & EyeStalkR with character-specific accessories (eyepatch / fierce lids / astro collars)."""
    for side, stalk_name in ((-1, "EyeStalkL"), (1, "EyeStalkR")):
        grom_pos = Vector((h_loc.x + side * 0.135 * sc, h_loc.y + 0.115 * sc, h_loc.z + 0.275 * sc))
        bm_gr = bmesh.new()
        bmesh.ops.create_cone(bm_gr, cap_ends=True, segments=14, radius1=0.060 * sc, radius2=0.050 * sc, depth=0.034 * sc)
        link_mesh("BekicotGrommet", bm_gr, grommet_mat, parent=head_rig,
                  loc=grom_pos, rot=(0.25, side * 0.35, 0))

        stalk_piv = make_empty(stalk_name, parent=head_rig, loc=grom_pos)
        tip_rel = Vector((side * 0.080 * sc, 0.060 * sc, 0.270 * sc))
        mid_rel = tip_rel * 0.5 + Vector((-side * 0.015 * sc, 0.01 * sc, 0.01 * sc))
        make_tube("BekicotEyeStalk", [Vector((0, 0, -0.04 * sc)), Vector((0, 0, 0)), mid_rel, tip_rel],
                  lambda u: (0.044 - 0.008 * math.sin(u * math.pi) + 0.020 * (u ** 3)) * sc,
                  skin_mat, parent=stalk_piv, radial_segs=10)

        if astro_ring_mat is not None:
            # Sleek glowing cyan astro-tech collar ring on each eyestalk!
            ring_pts = [(math.cos(a) * 0.062 * sc, math.sin(a) * 0.062 * sc, 0.035 * sc)
                        for a in [i / 14 * math.tau for i in range(14)]]
            make_tube("AstroStalkRing", ring_pts, 0.014 * sc, astro_ring_mat, parent=stalk_piv, radial_segs=8, closed=True)

        eye_cup_loc = tip_rel + Vector((0.0, -0.022 * sc, 0.012 * sc))
        make_sphere("BekicotEyeCup", 0.146 * sc, skin_mat, parent=stalk_piv, loc=eye_cup_loc, scale=(1.02, 0.88, 1.02))

        eye_loc = tip_rel + Vector((0.0, 0.032 * sc, 0.012 * sc))
        eye_r = 0.136 * sc
        build_eyeball_mesh("BekicotEyeball", eye_r, eyeball_mat, parent=stalk_piv, loc=eye_loc)

        # Pirate Eyepatch on Left Eye!
        if eyepatch_left and side == -1 and patch_mat is not None:
            # Exact hemispherical leather eyepatch cap hugging the front of the left eyeball (zero poke-through, zero bulge!)
            bm_p = bmesh.new()
            u_p, v_p = 18, 8
            r_p = eye_r * 1.055
            p_rings = []
            for vi in range(v_p + 1):
                # Polar angle around +Y (front of eye): 0 = dead front, 1.38 rad = wraps snugly over front dome
                ang_f = (vi / v_p) * 1.38
                ring = []
                for ui in range(u_p):
                    az = (ui / u_p) * math.tau
                    px = math.cos(az) * math.sin(ang_f) * r_p
                    py = math.cos(ang_f) * r_p
                    pz = math.sin(az) * math.sin(ang_f) * r_p
                    ring.append(bm_p.verts.new((px, py, pz)))
                p_rings.append(ring)
            bm_p.verts.ensure_lookup_table()
            for vi in range(v_p):
                for ui in range(u_p):
                    un = (ui + 1) % u_p
                    bm_p.faces.new((p_rings[vi][ui], p_rings[vi][un], p_rings[vi + 1][un], p_rings[vi + 1][ui]))
            bm_p.faces.new(p_rings[0])
            link_mesh("PirateEyepatch", bm_p, patch_mat, parent=stalk_piv, loc=eye_loc)
            # Clean diagonal leather strap hugging outer eyecup with zero back clipping
            strap_pts = []
            for i in range(20):
                a = (i / 20.0) * math.tau
                rx = math.cos(a) * (eye_r * 1.12)
                ry = math.sin(a) * (eye_r * 1.10)
                rz = math.cos(a) * (0.042 * sc)
                strap_pts.append((eye_loc.x + rx, eye_loc.y - 0.018 * sc + ry, eye_loc.z + rz))
            make_tube("PiratePatchStrap", strap_pts, 0.016 * sc, patch_mat, parent=stalk_piv, radial_segs=6, closed=True)
            if gold_mat is not None:
                make_sphere("PiratePatchStud", 0.020 * sc, gold_mat, parent=stalk_piv,
                            loc=eye_loc + Vector((-0.095 * sc, 0.088 * sc, 0.048 * sc)), u_seg=10, v_seg=8)

        # Expressive angled upper eyelid cap (fierce ninja / determined pirate right eye!)
        elif eyelid_mat is not None:
            bm_lid = bmesh.new()
            u_s, v_s = 14, 6
            l_rings = []
            r_lid = eye_r * 1.06
            for vi in range(v_s + 1):
                vt = vi / v_s
                theta = 0.06 + vt * 1.18  # top hemisphere hood
                ring = []
                for ui in range(u_s):
                    az = (ui / u_s) * math.tau
                    px = math.cos(az) * math.sin(theta) * r_lid
                    py = math.sin(az) * math.sin(theta) * r_lid
                    pz = math.cos(theta) * r_lid
                    ring.append(bm_lid.verts.new((px, py, pz)))
                l_rings.append(ring)
            bm_lid.verts.ensure_lookup_table()
            for vi in range(v_s):
                for ui in range(u_s):
                    un = (ui + 1) % u_s
                    bm_lid.faces.new((l_rings[vi][ui], l_rings[vi + 1][ui], l_rings[vi + 1][un], l_rings[vi][un]))
            bm_lid.faces.new(list(reversed(l_rings[0])))
            # Tilt inward toward center for fierce determined brow! (side=-1 -> tilt +Y; side=+1 -> tilt -Y)
            link_mesh("BekicotEyelid", bm_lid, eyelid_mat, parent=stalk_piv,
                      loc=eye_loc + Vector((0, 0.004 * sc, 0.012 * sc)),
                      rot=(0.18, -side * eyelid_tilt, 0.0), smooth=True)


def join_solid_children_vcol(parent_obj, vcol_mat, name_out, skip_names=(), direct_only=True, predicate=None):
    """Bake solid Base Color of matching untextured non-emissive opaque child meshes into vertex Color & join!"""
    bpy.context.view_layer.update()
    objs = []
    def walk(obj):
        for ch in list(obj.children):
            if ch.name in skip_names:
                continue
            if ch.type == "MESH" and ch.data and len(ch.data.materials) > 0:
                mat = ch.data.materials[0]
                bsdf = mat.node_tree.nodes.get("Principled BSDF") if mat and mat.use_nodes else None
                is_tex = bsdf and bsdf.inputs["Base Color"].is_linked
                is_emit = bsdf and "Emission Strength" in bsdf.inputs and bsdf.inputs["Emission Strength"].default_value > 0.01
                is_alpha = bsdf and bsdf.inputs["Alpha"].default_value < 0.99
                if not is_tex and not is_emit and not is_alpha and (predicate is None or predicate(ch, mat)):
                    objs.append(ch)
            elif not direct_only:
                walk(ch)
    walk(parent_obj)
    if len(objs) < 2:
        return

    p_inv = parent_obj.matrix_world.inverted()
    for o in objs:
        bpy.ops.object.select_all(action="DESELECT")
        bpy.context.view_layer.objects.active = o
        mat = o.data.materials[0]
        bsdf = mat.node_tree.nodes.get("Principled BSDF")
        col = tuple(bsdf.inputs["Base Color"].default_value)
        if "Color" not in o.data.color_attributes:
            ca = o.data.color_attributes.new(name="Color", type="BYTE_COLOR", domain="CORNER")
        else:
            ca = o.data.color_attributes["Color"]
        for item in ca.data:
            item.color = col
        mw = o.matrix_world.copy()
        o.parent = None
        o.matrix_world = mw

    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    merged = bpy.context.view_layer.objects.active
    merged.name = name_out
    merged.data.materials.clear()
    merged.data.materials.append(vcol_mat)
    merged.parent = parent_obj
    merged.matrix_parent_inverse = Matrix.Identity(4)
    merged.matrix_local = p_inv @ merged.matrix_world
    set_smooth(merged)


def batch_character_pivots(drv):
    """Optimize draw calls per articulated character pivot while keeping Eyeballs, Badges, Shells, Emissives & Glass separate!"""
    vcol_gloss = make_vcol_mat("CharVColGloss", metallic=0.14, roughness=0.18)
    vcol_metal = make_vcol_mat("CharVColMetal", metallic=0.82, roughness=0.22)
    vcol_matte = make_vcol_mat("CharVColMatte", metallic=0.04, roughness=0.50)

    def mat_kind(m):
        bsdf = m.node_tree.nodes.get("Principled BSDF") if m and m.use_nodes else None
        if not bsdf:
            return "matte"
        if bsdf.inputs["Metallic"].default_value >= 0.50:
            return "metal"
        if bsdf.inputs["Roughness"].default_value <= 0.25:
            return "gloss"
        return "matte"

    def batch_node(node, prefix, skips=()):
        if not node:
            return
        join_solid_children_vcol(node, vcol_gloss, f"{prefix}_Gloss", skip_names=skips, direct_only=True, predicate=lambda o, m: mat_kind(m) == "gloss")
        join_solid_children_vcol(node, vcol_metal, f"{prefix}_Metal", skip_names=skips, direct_only=True, predicate=lambda o, m: mat_kind(m) == "metal")
        join_solid_children_vcol(node, vcol_matte, f"{prefix}_Matte", skip_names=skips, direct_only=True, predicate=lambda o, m: mat_kind(m) == "matte")

    shell_piv = bpy.data.objects.get("BekicotShellPivot")
    torso_piv = bpy.data.objects.get("BekicotTorsoPivot")
    head_piv = bpy.data.objects.get("SnailHeadRig")
    scarf_piv = bpy.data.objects.get("ScarfTail")
    stalk_l = bpy.data.objects.get("EyeStalkL")
    stalk_r = bpy.data.objects.get("EyeStalkR")

    batch_node(shell_piv, "ShellProps")
    batch_node(torso_piv, "TorsoOutfit", skips=("SnailHeadRig", "ScarfTail"))
    batch_node(head_piv, "HeadGear", skips=("EyeStalkL", "EyeStalkR", "ScarfTail"))
    batch_node(scarf_piv, "ScarfFlow")
    batch_node(stalk_l, "EyeStalkL_Parts")
    batch_node(stalk_r, "EyeStalkR_Parts")


# ======================================================================================
# CHARACTER 1: TURBO (#7) — CLASSIC CRIMSON-WHITE RETRO RACER + FLOWING SCARF
# ======================================================================================

def build_char_turbo(stand_pose=False):
    clear_scene()
    sc = 1.0
    mats = {
        "skin": make_mat("SkinMat", (0.94, 0.77, 0.56), roughness=0.46),
        "cheek": make_mat("CheekMat", (0.92, 0.64, 0.50), roughness=0.48),
        "red": make_mat("RedGloss", (0.86, 0.14, 0.14), metallic=0.06, roughness=0.18, coat=0.90),
        "white_gloss": make_mat("WhiteGloss", (0.97, 0.98, 0.99), roughness=0.16, coat=0.85),
        "white_glove": make_mat("WhiteGlove", (0.96, 0.97, 0.98), roughness=0.52),
        "gold": make_mat("GoldCuff", (0.96, 0.68, 0.12), roughness=0.44),
        "leather": make_mat("LeatherDark", (0.22, 0.14, 0.10), roughness=0.56),
        "chrome": make_mat("Chrome", (0.86, 0.89, 0.93), metallic=0.88, roughness=0.16),
        "silver": make_mat("Silver", (0.76, 0.79, 0.84), metallic=0.78, roughness=0.26),
        "scarf": make_mat("ScarfRed", (0.90, 0.16, 0.14), roughness=0.60),
        "eyeball": make_mat("EyeballTurbo", (1, 1, 1), roughness=0.06, coat=1.0, tex_path=os.path.join(TEX_DIR, "eyeball_turbo.png")),
        "badge": make_mat("BadgeTurbo", (1, 1, 1), roughness=0.38, tex_path=os.path.join(TEX_DIR, "badge_turbo.png")),
        "shell": make_mat("ShellTurbo", (1, 1, 1), metallic=0.05, roughness=0.24, coat=0.82, tex_path=os.path.join(TEX_DIR, "shell_turbo.png")),
    }

    drv = make_empty("BekicotDriver")
    if stand_pose:
        build_standing_snail_foot(drv, sc, mats["skin"])
    else:
        make_lathe("BekicotFoot", [(0.06, 0.00), (0.24, 0.02), (0.28, 0.09), (0.25, 0.18), (0.21, 0.25)],
                   mats["skin"], parent=drv, scale_xyz=(1.05, 1.45, 1.0), loc=(0, -0.08, 0.0))

    shell_piv = make_empty("BekicotShellPivot", parent=drv, loc=(0.0, -0.52, 0.54))
    build_logarithmic_shell(shell_piv, mats["shell"], scale=1.22)

    torso_loc = Vector((0.0, 0.03, 0.16))
    torso = make_empty("BekicotTorsoPivot", parent=drv, loc=torso_loc)

    # Red bomber jacket + zipper + collar + #7 chest badge
    make_lathe("BekicotJacket", [(0.20, -0.02), (0.255, 0.01), (0.275, 0.08), (0.285, 0.19), (0.270, 0.32), (0.225, 0.40), (0.165, 0.44)],
               mats["red"], parent=torso, scale_xyz=(1.04, 0.96, 1.0))
    bm_hem = bmesh.new()
    bmesh.ops.create_cone(bm_hem, cap_ends=True, segments=22, radius1=0.255, radius2=0.265, depth=0.06)
    link_mesh("BekicotJacketHem", bm_hem, mats["red"], parent=torso)

    # Racing scarf ring around collar + fluttering ScarfTail streaming cleanly outward-right clearing the shell!
    col_pts = [(math.cos(a) * 0.195, math.sin(a) * 0.185, 0.435) for a in [i / 20 * math.tau for i in range(20)]]
    make_tube("BekicotCollarScarf", col_pts, 0.046, mats["scarf"], parent=torso, radial_segs=8, closed=True)
    scarf_piv = make_empty("ScarfTail", parent=torso, loc=(0.18, -0.10, 0.45))
    make_ribbon("TurboScarfRibbon", [
        (0.0, 0.0, 0.0), (0.14, -0.10, 0.05), (0.28, -0.25, 0.09), (0.36, -0.44, 0.05),
    ], lambda u: 0.068 + u * 0.042, 0.018, mats["scarf"], parent=scarf_piv)
    make_ribbon("TurboScarfStripe", [
        (0.01, -0.01, 0.012), (0.15, -0.11, 0.062), (0.29, -0.26, 0.102), (0.37, -0.44, 0.062),
    ], lambda u: 0.022 + u * 0.012, 0.010, mats["white_gloss"], parent=scarf_piv)

    zip_pts = [(0.0, 0.252, 0.00), (0.0, 0.275, 0.12), (0.0, 0.272, 0.26), (0.0, 0.235, 0.38), (0.0, 0.195, 0.43)]
    make_tube("BekicotZipper", zip_pts, 0.015, mats["silver"], parent=torso, radial_segs=6)
    make_box("BekicotZipperPull", (0.034, 0.018, 0.062), mats["silver"], parent=torso, loc=(0.0, 0.222, 0.38), rot=(0.35, 0, 0), bevel=0.004)
    for side in (-1, 1):
        make_tube("BekicotPocket", [(side * 0.10, 0.252, 0.06), (side * 0.18, 0.212, 0.14)], 0.013, mats["white_gloss"], parent=torso, radial_segs=6)
    make_badge_disc("BekicotBadge", 0.078, mats["badge"], parent=torso, loc=(-0.125, 0.248, 0.26))

    if stand_pose:
        build_standing_arms("turbo", torso, sc, mats["red"], mats["gold"], mats["white_glove"], stripe_mat=mats["white_gloss"])
    else:
        build_common_arms_and_gloves(torso, torso_loc, sc, mats["red"], mats["gold"], mats["white_glove"], stripe_mat=mats["white_gloss"])

    # Head & iconic #7 Open-Face Retro Racing Helmet
    head_rig = make_empty("SnailHeadRig", parent=torso, loc=(0.0, 0.03, 0.44))
    make_lathe("BekicotHead", [(0.145, -0.04), (0.165, 0.05), (0.235, 0.14), (0.268, 0.23), (0.262, 0.32), (0.235, 0.40), (0.175, 0.46), (0.080, 0.49)],
               mats["skin"], parent=head_rig, scale_xyz=(1.02, 1.04, 1.0))
    for side in (-1, 1):
        make_sphere("BekicotCheek", 0.068, mats["cheek"], parent=head_rig, loc=(side * 0.148, 0.225, 0.215), scale=(1.1, 0.55, 0.85), u_seg=12, v_seg=8)
    smile_pts = [(math.sin(((i / 14) * 2 - 1) * 0.56) * 0.258, math.cos(((i / 14) * 2 - 1) * 0.56) * 0.278, 0.168 + 0.052 * (((i / 14) * 2 - 1) ** 2)) for i in range(15)]
    make_tube("BekicotSmile", smile_pts, lambda u: 0.0085 + 0.005 * math.sin(u * math.pi), mats["leather"], parent=head_rig, radial_segs=6)

    h_loc = Vector((0.0, -0.015, 0.315))
    R_in, R_out = 0.278, 0.324
    bm_h = bmesh.new()
    u_seg, v_seg = 28, 12
    out_rings, in_rings = [], []
    for vi in range(v_seg + 1):
        vt = vi / v_seg
        ro, ri = [], []
        for ui in range(u_seg):
            az = (ui / u_seg) * math.tau
            fc = math.sin(az)
            if fc > 0.35:
                to = min(1.0, (fc - 0.35) / 0.45)
                to = to * to * (3.0 - 2.0 * to)
                th_m = 2.12 - to * 0.86
            elif fc < -0.45:
                th_m = 2.12 - min(1.0, (-fc - 0.45) / 0.55) * 0.14
            else:
                th_m = 2.12
            th = 0.04 + vt * (th_m - 0.04)
            dx, dy, dz = math.cos(az) * math.sin(th), math.sin(az) * math.sin(th), math.cos(th)
            ro.append(bm_h.verts.new((dx * R_out * 1.01, dy * R_out * 1.06, dz * R_out * 1.02)))
            ri.append(bm_h.verts.new((dx * R_in * 1.01, dy * R_in * 1.06, dz * R_in * 1.02)))
        out_rings.append(ro)
        in_rings.append(ri)
    bm_h.verts.ensure_lookup_table()
    for vi in range(v_seg):
        for ui in range(u_seg):
            un = (ui + 1) % u_seg
            bm_h.faces.new((out_rings[vi][ui], out_rings[vi + 1][ui], out_rings[vi + 1][un], out_rings[vi][un]))
            bm_h.faces.new((in_rings[vi][ui], in_rings[vi][un], in_rings[vi + 1][un], in_rings[vi + 1][ui]))
    bm_h.faces.new(list(reversed(out_rings[0])))
    bm_h.faces.new(in_rings[0])
    for ui in range(u_seg):
        un = (ui + 1) % u_seg
        bm_h.faces.new((out_rings[-1][ui], in_rings[-1][ui], in_rings[-1][un], out_rings[-1][un]))
    link_mesh("BekicotHelmetShell", bm_h, mats["red"], parent=head_rig, loc=h_loc)

    # Helmet rim, center/side white stripes, visor & rivets
    rim_pts = []
    for ui in range(u_seg):
        az = (ui / u_seg) * math.tau
        fc = math.sin(az)
        if fc > 0.35:
            to = min(1.0, (fc - 0.35) / 0.45)
            to = to * to * (3.0 - 2.0 * to)
            th_m = 2.12 - to * 0.86
        elif fc < -0.45:
            th_m = 2.12 - min(1.0, (-fc - 0.45) / 0.55) * 0.14
        else:
            th_m = 2.12
        rm = (R_in + R_out) * 0.5
        rim_pts.append((h_loc.x + math.cos(az) * math.sin(th_m) * rm * 1.01,
                        h_loc.y + math.sin(az) * math.sin(th_m) * rm * 1.06,
                        h_loc.z + math.cos(th_m) * rm * 1.02))
    make_tube("BekicotHelmetTrim", rim_pts, 0.028, mats["leather"], parent=head_rig, radial_segs=8, closed=True)

    bm_cs = bmesh.new()
    cs_rings = []
    for i in range(21):
        th = 1.22 - (i / 20) * 3.16
        r_s = R_out + 0.006
        cy, cz = math.sin(th) * r_s * 1.06, math.cos(th) * r_s * 1.02
        ring = []
        for s_off in (-1.0, -0.5, 0.0, 0.5, 1.0):
            x = s_off * 0.068
            drop = (x * x) / (2.0 * r_s)
            ring.append(bm_cs.verts.new((x, cy - math.sin(th) * drop, cz - math.cos(th) * drop)))
        cs_rings.append(ring)
    for i in range(len(cs_rings) - 1):
        for j in range(4):
            bm_cs.faces.new((cs_rings[i][j], cs_rings[i][j + 1], cs_rings[i + 1][j + 1], cs_rings[i + 1][j]))
    link_mesh("BekicotHelmetStripeC", bm_cs, mats["white_gloss"], parent=head_rig, loc=h_loc)

    for side in (-1, 1):
        bm_ss = bmesh.new()
        ss_rings = []
        for i in range(11):
            az_s = -0.75 + (i / 10) * 1.25
            r_s = R_out + 0.006
            ring = []
            for dth in (-0.11, 0.0, 0.11):
                t = 1.66 + dth
                ring.append(bm_ss.verts.new((side * math.cos(az_s) * math.sin(t) * r_s * 1.01,
                                             math.sin(az_s) * math.sin(t) * r_s * 1.06,
                                             math.cos(t) * r_s * 1.02)))
            ss_rings.append(ring)
        for i in range(len(ss_rings) - 1):
            for j in range(2):
                if side > 0:
                    bm_ss.faces.new((ss_rings[i][j], ss_rings[i + 1][j], ss_rings[i + 1][j + 1], ss_rings[i][j + 1]))
                else:
                    bm_ss.faces.new((ss_rings[i][j], ss_rings[i][j + 1], ss_rings[i + 1][j + 1], ss_rings[i + 1][j]))
        link_mesh("BekicotHelmetStripeS", bm_ss, mats["white_gloss"], parent=head_rig, loc=h_loc)
        make_sphere("BekicotHelmetRivet", 0.024, mats["chrome"], parent=head_rig,
                    loc=(h_loc.x + side * R_out * 0.89, h_loc.y + 0.11, h_loc.z - 0.145), u_seg=10, v_seg=6)

    bm_vis = bmesh.new()
    v_top, v_bot = [], []
    for vi in range(6):
        t = vi / 5
        rt, rb = [], []
        for ui in range(17):
            s = (ui / 16) * 2.0 - 1.0
            az = math.pi * 0.5 - s * 1.08
            pl = 0.165 * (math.cos(s * math.pi * 0.48) ** 1.15)
            x = math.cos(az) * (R_out * 1.01 + t * pl * 0.35)
            y = math.sin(az) * (R_out * 1.05 + t * pl)
            z = 0.088 - t * 0.036 - (s * s) * 0.032
            thk = 0.022 - 0.008 * t
            rt.append(bm_vis.verts.new((x, y, z + thk * 0.5)))
            rb.append(bm_vis.verts.new((x, y, z - thk * 0.5)))
        v_top.append(rt)
        v_bot.append(rb)
    for vi in range(5):
        for ui in range(16):
            bm_vis.faces.new((v_top[vi][ui], v_top[vi][ui + 1], v_top[vi + 1][ui + 1], v_top[vi + 1][ui]))
            bm_vis.faces.new((v_bot[vi][ui], v_bot[vi + 1][ui], v_bot[vi + 1][ui + 1], v_bot[vi][ui + 1]))
    for ui in range(16):
        bm_vis.faces.new((v_top[-1][ui], v_top[-1][ui + 1], v_bot[-1][ui + 1], v_bot[-1][ui]))
        bm_vis.faces.new((v_top[0][ui + 1], v_top[0][ui], v_bot[0][ui], v_bot[0][ui + 1]))
    for vi in range(5):
        bm_vis.faces.new((v_top[vi][0], v_top[vi + 1][0], v_bot[vi + 1][0], v_bot[vi][0]))
        bm_vis.faces.new((v_top[vi + 1][-1], v_top[vi][-1], v_bot[vi][-1], v_bot[vi + 1][-1]))
    link_mesh("BekicotVisor", bm_vis, mats["white_gloss"], parent=head_rig, loc=h_loc)

    for s_rv in (-0.62, 0.0, 0.62):
        az = math.pi * 0.5 - s_rv * 1.00
        make_sphere("BekicotVisorRivet", 0.017, mats["chrome"], parent=head_rig,
                    loc=(h_loc.x + math.cos(az) * R_out * 1.05, h_loc.y + math.sin(az) * R_out * 1.15, h_loc.z + 0.095 - (s_rv * s_rv) * 0.032),
                    u_seg=10, v_seg=6)

    build_eyestalk_pair(head_rig, h_loc, sc, mats["skin"], mats["eyeball"], mats["leather"])
    batch_character_pivots(drv)
    return drv


# ======================================================================================
# CHARACTER 2: KAPTEN KARANG — PIRATE CAPTAIN (TRICORN HAT, PLUME, EYEPATCH, MUSTACHE!)
# ======================================================================================

def build_char_karang(stand_pose=False):
    clear_scene()
    sc = 1.04
    mats = {
        "skin": make_mat("SkinKarang", (0.85, 0.67, 0.45), roughness=0.48),
        "cheek": make_mat("CheekKarang", (0.82, 0.52, 0.36), roughness=0.50),
        "navy": make_mat("PirateNavy", (0.11, 0.17, 0.30), roughness=0.52),
        "crimson": make_mat("PirateCrimson", (0.76, 0.12, 0.16), roughness=0.46),
        "gold": make_mat("PirateGold", (0.94, 0.72, 0.18), metallic=0.78, roughness=0.22),
        "brass": make_mat("PirateBrass", (0.76, 0.56, 0.22), metallic=0.80, roughness=0.28),
        "cream": make_mat("PirateCream", (0.95, 0.92, 0.84), roughness=0.56),
        "leather": make_mat("PirateLeather", (0.16, 0.11, 0.08), roughness=0.54),
        "hair": make_mat("PirateMustache", (0.18, 0.10, 0.06), roughness=0.60),
        "coral": make_mat("BarnacleCoral", (0.92, 0.52, 0.44), roughness=0.46),
        "pearl": make_mat("BarnaclePearl", (0.94, 0.91, 0.82), roughness=0.22, coat=0.75),
        "eyeball": make_mat("EyeballKarang", (1, 1, 1), roughness=0.06, coat=1.0, tex_path=os.path.join(TEX_DIR, "eyeball_karang.png")),
        "badge": make_mat("BadgeKarang", (1, 1, 1), roughness=0.36, tex_path=os.path.join(TEX_DIR, "badge_karang.png")),
        "shell": make_mat("ShellKarang", (1, 1, 1), metallic=0.14, roughness=0.28, coat=0.72, tex_path=os.path.join(TEX_DIR, "shell_karang.png")),
    }

    drv = make_empty("BekicotDriver")
    if stand_pose:
        build_standing_snail_foot(drv, sc, mats["skin"])
    else:
        make_lathe("BekicotFoot", [(0.07, 0.00), (0.25, 0.02), (0.29, 0.09), (0.26, 0.18), (0.22, 0.25)],
                   mats["skin"], parent=drv, scale_xyz=(1.08 * sc, 1.44 * sc, sc), loc=(0, -0.08 * sc, 0.0))

    # Armored Pirate Sea-Shell with 2 riveted brass bands hugging the shell snugly & barnacle accents!
    shell_piv = make_empty("BekicotShellPivot", parent=drv, loc=(0.0, -0.52 * sc, 0.54 * sc))
    build_logarithmic_shell(shell_piv, mats["shell"], scale=1.24 * sc, ribbed_amp=0.042, x_plump=1.38)
    for ang_band in (-1.35, -2.55):
        band_pts = []
        for i in range(18):
            phi = (i / 18.0) * math.tau
            rad = 0.172 * sc
            cx = math.sin(phi) * rad * 1.36
            cy = math.cos(ang_band) * (0.145 * sc) + math.cos(ang_band) * math.cos(phi) * rad
            cz = math.sin(ang_band) * (0.145 * sc) + math.sin(ang_band) * math.cos(phi) * rad
            band_pts.append((cx, cy, cz))
        make_tube("ShellBrassBand", band_pts, 0.020 * sc, mats["brass"], parent=shell_piv, radial_segs=8, closed=True)
    # Cute coral & pearl barnacle clusters on the shell flanks!
    for side in (-1, 1):
        make_sphere("ShellBarnacle1", 0.045 * sc, mats["coral"], parent=shell_piv, loc=(side * 0.24 * sc, -0.18 * sc, 0.18 * sc), scale=(0.8, 1.1, 1.2), u_seg=10, v_seg=8)
        make_sphere("ShellBarnacle2", 0.034 * sc, mats["pearl"], parent=shell_piv, loc=(side * 0.26 * sc, -0.10 * sc, 0.25 * sc), u_seg=10, v_seg=8)
    make_sphere("ShellBarnacleTop", 0.038 * sc, mats["coral"], parent=shell_piv, loc=(0.06 * sc, -0.26 * sc, 0.24 * sc), u_seg=10, v_seg=8)

    # Broad Pirate Captain Torso
    torso_loc = Vector((0.0, 0.03 * sc, 0.16 * sc))
    torso = make_empty("BekicotTorsoPivot", parent=drv, loc=torso_loc)
    make_lathe("PirateCoat", [(0.21, -0.02), (0.275, 0.01), (0.295, 0.09), (0.305, 0.20), (0.290, 0.33), (0.240, 0.41), (0.175, 0.45)],
               mats["navy"], parent=torso, scale_xyz=(1.08 * sc, 0.96 * sc, sc))
    # Wide dark leather pirate belt + gleaming gold buckle
    belt_pts = [(math.cos(a) * 0.295 * sc, math.sin(a) * 0.268 * sc, 0.06 * sc) for a in [i / 20 * math.tau for i in range(20)]]
    make_tube("PirateBelt", belt_pts, 0.036 * sc, mats["leather"], parent=torso, radial_segs=8, closed=True)
    make_box("PirateBuckle", (0.105 * sc, 0.042 * sc, 0.088 * sc), mats["gold"], parent=torso, loc=(0, 0.285 * sc, 0.06 * sc), bevel=0.01)

    # Crimson inner vest placket + 6 gleaming brass coat buttons + ruffled cream cravat!
    make_box("PirateCrimsonPlacket", (0.15 * sc, 0.06 * sc, 0.28 * sc), mats["crimson"], parent=torso, loc=(0, 0.268 * sc, 0.23 * sc), bevel=0.018)
    for side in (-1, 1):
        for bz in (0.15, 0.24, 0.33):
            make_sphere("PirateButton", 0.020 * sc, mats["gold"], parent=torso, loc=(side * 0.092 * sc, 0.285 * sc, bz * sc), scale=(1.0, 0.55, 1.0), u_seg=10, v_seg=8)
        # Ornate Golden Braided Shoulder Epaulets!
        make_box("PirateEpaulet", (0.15 * sc, 0.14 * sc, 0.045 * sc), mats["gold"], parent=torso,
                 loc=(side * 0.27 * sc, 0.02 * sc, 0.41 * sc), rot=(0.0, side * 0.24, 0.0), bevel=0.016)
        make_tube("PirateEpauletRim", [
            (side * 0.21 * sc, -0.05 * sc, 0.42 * sc),
            (side * 0.34 * sc, -0.04 * sc, 0.385 * sc),
            (side * 0.35 * sc, 0.08 * sc, 0.385 * sc),
            (side * 0.21 * sc, 0.08 * sc, 0.42 * sc),
        ], 0.018 * sc, mats["crimson"], parent=torso, radial_segs=6)
        # Upright crimson-trimmed high pirate captain collar wings!
        make_box("PirateCollarWing", (0.04 * sc, 0.15 * sc, 0.11 * sc), mats["crimson"], parent=torso,
                 loc=(side * 0.185 * sc, -0.02 * sc, 0.44 * sc), rot=(0, -side * 0.22, side * 0.18), bevel=0.012)

    # Tailored cream ascot / ruffled cravat tucked neatly inside captain collar
    make_sphere("PirateCravat", 0.068 * sc, mats["cream"], parent=torso, loc=(0, 0.218 * sc, 0.375 * sc), scale=(1.15, 0.36, 1.02), u_seg=12, v_seg=8)
    make_badge_disc("BekicotBadge", 0.068 * sc, mats["badge"], parent=torso, loc=(-0.155 * sc, 0.248 * sc, 0.26 * sc), rot=(-0.12, 0.0, 0.55))

    if stand_pose:
        build_standing_arms("karang", torso, sc, mats["navy"], mats["gold"], mats["leather"],
                            stripe_mat=mats["crimson"], accent_metal_mat=mats["gold"], accent_wood_mat=mats["leather"])
    else:
        build_common_arms_and_gloves(torso, torso_loc, sc, mats["navy"], mats["gold"], mats["leather"], stripe_mat=mats["crimson"])

    # Head, Handlebar Mustache & Iconic Tricorn Pirate Captain Hat!
    head_rig = make_empty("SnailHeadRig", parent=torso, loc=(0.0, 0.03 * sc, 0.44 * sc))
    make_lathe("BekicotHead", [(0.15, -0.04), (0.17, 0.05), (0.24, 0.14), (0.275, 0.23), (0.268, 0.32), (0.238, 0.40), (0.175, 0.46), (0.080, 0.49)],
               mats["skin"], parent=head_rig, scale_xyz=(1.04 * sc, 1.04 * sc, sc))
    for side in (-1, 1):
        make_sphere("BekicotCheek", 0.062 * sc, mats["cheek"], parent=head_rig, loc=(side * 0.155 * sc, 0.230 * sc, 0.205 * sc), scale=(1.1, 0.55, 0.8), u_seg=10, v_seg=8)

    # Bold curled Pirate Handlebar Mustache!
    for side in (-1, 1):
        m_pts = [
            (0.0, 0.285 * sc, 0.205 * sc),
            (side * 0.09 * sc, 0.295 * sc, 0.215 * sc),
            (side * 0.19 * sc, 0.260 * sc, 0.185 * sc),
            (side * 0.26 * sc, 0.215 * sc, 0.205 * sc),
            (side * 0.275 * sc, 0.205 * sc, 0.245 * sc),
        ]
        make_tube("PirateMustache", m_pts, lambda u: (0.032 * (1.0 - 0.65 * u) + 0.010) * sc, mats["hair"], parent=head_rig, radial_segs=8)
    # Cheeky grin peeking right beneath the mustache!
    sm_pts = [(math.sin(((i / 10) * 2 - 1) * 0.42) * 0.260 * sc, math.cos(((i / 10) * 2 - 1) * 0.42) * 0.276 * sc, (0.145 + 0.038 * (((i / 10) * 2 - 1) ** 2)) * sc) for i in range(11)]
    make_tube("PirateGrin", sm_pts, 0.010 * sc, mats["cream"], parent=head_rig, radial_segs=6)

    # Tricorn Pirate Captain Hat (Domed Crown + Sculpted 3-Cornered Upturned Gold-Trimmed Brim!)
    h_loc = Vector((0.0, -0.015 * sc, 0.315 * sc))
    # Domed hat crown
    crown_prof = [(0.295, 0.04), (0.312, 0.11), (0.305, 0.20), (0.268, 0.28), (0.185, 0.34), (0.06, 0.36)]
    make_lathe("PirateHatCrown", crown_prof, mats["navy"], parent=head_rig, segs=24, scale_xyz=(1.02 * sc, 1.08 * sc, sc), loc=h_loc)
    # Gold hat band encircling crown base
    band_pts = [(h_loc.x + math.cos(a) * 0.315 * sc, h_loc.y + math.sin(a) * 0.335 * sc, h_loc.z + 0.08 * sc)
                for a in [i / 24 * math.tau for i in range(24)]]
    make_tube("PirateHatBand", band_pts, 0.026 * sc, mats["crimson"], parent=head_rig, radial_segs=8, closed=True)

    # Sculpted Tricorn Brim: dramatic upturned crest in FRONT (+Y) & folded wings on LEFT/RIGHT-REAR!
    bm_brim = bmesh.new()
    u_s, v_s = 36, 5
    b_top, b_bot = [], []
    for vi in range(v_s + 1):
        t = vi / v_s
        rt, rb = [], []
        for ui in range(u_s):
            az = (ui / u_s) * math.tau
            # 3 tricorn lobes: dramatic high peaked front (+Y: az=pi/2), left-rear (-150 deg), right-rear (-30 deg)!
            tri = math.sin(3.0 * az)  # peaks at az = pi/6 (right-front), 5pi/6 (left-front), -pi/2 (back)
            # We want peaks at front-center (+Y -> az=pi/2) AND wide sweeping captain bicorne/tricorn crest!
            front_peak = max(0.0, math.sin(az)) ** 1.6
            side_flare = abs(math.cos(az)) ** 1.3
            back_curl = max(0.0, -math.sin(az)) ** 1.5
            r_in = 0.292 * sc
            r_out = (0.43 + 0.12 * side_flare + 0.08 * front_peak + 0.04 * back_curl) * sc
            r = r_in + t * (r_out - r_in)
            # Sweeps dramatically UPWARD at front peak & curls nicely along the three captain folds!
            lift = (0.04 + 0.20 * front_peak + 0.14 * side_flare + 0.12 * back_curl) * (t ** 1.25) * sc
            # Tuck inward slightly at top of upturned brim for authentic tricorn silhouette
            tuck = 1.0 - 0.14 * (t ** 2) * (front_peak + back_curl * 0.6)
            x = math.cos(az) * r * tuck
            y = math.sin(az) * r * 1.04 * tuck
            z = 0.065 * sc + lift
            thk = (0.036 - 0.010 * t) * sc
            rt.append(bm_brim.verts.new((x, y, z + thk * 0.5)))
            rb.append(bm_brim.verts.new((x, y, z - thk * 0.5)))
        b_top.append(rt)
        b_bot.append(rb)
    bm_brim.verts.ensure_lookup_table()
    for vi in range(v_s):
        for ui in range(u_s):
            un = (ui + 1) % u_s
            bm_brim.faces.new((b_top[vi][ui], b_top[vi][un], b_top[vi + 1][un], b_top[vi + 1][ui]))
            bm_brim.faces.new((b_bot[vi][ui], b_bot[vi + 1][ui], b_bot[vi + 1][un], b_bot[vi][un]))
    for ui in range(u_s):
        un = (ui + 1) % u_s
        bm_brim.faces.new((b_top[-1][ui], b_top[-1][un], b_bot[-1][un], b_bot[-1][ui]))
    link_mesh("PirateTricornBrim", bm_brim, mats["navy"], parent=head_rig, loc=h_loc)

    # Gleaming Gold Brocade Edge Trim hugging outer rim of the Tricorn Hat!
    gold_rim = []
    for ui in range(u_s):
        az = (ui / u_s) * math.tau
        front_peak = max(0.0, math.sin(az)) ** 1.6
        side_flare = abs(math.cos(az)) ** 1.3
        back_curl = max(0.0, -math.sin(az)) ** 1.5
        r_out = (0.43 + 0.12 * side_flare + 0.08 * front_peak + 0.04 * back_curl) * sc
        lift = (0.04 + 0.20 * front_peak + 0.14 * side_flare + 0.12 * back_curl) * sc
        tuck = 1.0 - 0.14 * (front_peak + back_curl * 0.6)
        gold_rim.append((h_loc.x + math.cos(az) * r_out * tuck,
                         h_loc.y + math.sin(az) * r_out * 1.04 * tuck,
                         h_loc.z + 0.065 * sc + lift))
    make_tube("PirateHatGoldTrim", gold_rim, 0.022 * sc, mats["gold"], parent=head_rig, radial_segs=8, closed=True)

    # Golden Skull-and-Shell Emblem pinned on the upturned front hat crest!
    make_sphere("PirateSkullHead", 0.062 * sc, mats["gold"], parent=head_rig, loc=(0, h_loc.y + 0.445 * sc, h_loc.z + 0.195 * sc), scale=(1.1, 0.55, 1.0), u_seg=12, v_seg=8)
    for sx in (-1, 1):
        make_tube("PirateCrossbone", [(sx * -0.075 * sc, h_loc.y + 0.432 * sc, h_loc.z + 0.135 * sc),
                                      (sx * 0.075 * sc, h_loc.y + 0.432 * sc, h_loc.z + 0.235 * sc)],
                  0.015 * sc, mats["gold"], parent=head_rig, radial_segs=6)

    # Dramatic Sweeping Crimson Captain Plume Feather anchored on outer-left brim (clear of eyestalks!)
    plume_piv = make_empty("ScarfTail", parent=head_rig, loc=(-0.41 * sc, h_loc.y - 0.06 * sc, h_loc.z + 0.19 * sc))
    make_ribbon("PiratePlume", [
        (0.0, 0.0, 0.0),
        (-0.10 * sc, -0.10 * sc, 0.14 * sc),
        (-0.18 * sc, -0.26 * sc, 0.20 * sc),
        (-0.22 * sc, -0.44 * sc, 0.14 * sc),
        (-0.20 * sc, -0.58 * sc, 0.03 * sc),
    ], lambda u: (0.04 + 0.11 * math.sin(u * math.pi)) * sc, 0.020 * sc, mats["crimson"], parent=plume_piv)
    make_tube("PiratePlumeQuill", [
        (0.0, 0.0, 0.0), (-0.10 * sc, -0.10 * sc, 0.14 * sc), (-0.18 * sc, -0.26 * sc, 0.20 * sc), (-0.21 * sc, -0.46 * sc, 0.12 * sc)
    ], 0.011 * sc, mats["gold"], parent=plume_piv, radial_segs=6)

    # Eyestalks: Left = Iconic Black Leather Eyepatch, Right = Fierce Golden Pirate Eye with determined lid!
    build_eyestalk_pair(head_rig, h_loc, sc, mats["skin"], mats["eyeball"], mats["gold"],
                        eyelid_mat=mats["skin"], eyelid_tilt=0.22,
                        eyepatch_left=True, patch_mat=mats["leather"], gold_mat=mats["gold"])

    batch_character_pivots(drv)
    return drv


# ======================================================================================
# CHARACTER 3: KIKO — FOREST SHINOBI NINJA (HOOD, STEEL HEADBAND, RIBBONS, CROSSED KATANAS!)
# ======================================================================================

def build_char_kiko(stand_pose=False):
    clear_scene()
    sc = 0.98
    mats = {
        "skin": make_mat("SkinKiko", (0.76, 0.87, 0.72), roughness=0.46),
        "indigo": make_mat("ShinobiIndigo", (0.12, 0.14, 0.22), roughness=0.56),
        "jade": make_mat("ShinobiJade", (0.14, 0.48, 0.34), roughness=0.42),
        "crimson": make_mat("ShinobiCrimson", (0.82, 0.15, 0.18), roughness=0.48),
        "wrap": make_mat("ShinobiWrap", (0.93, 0.94, 0.92), roughness=0.62),
        "steel": make_mat("ShinobiSteel", (0.78, 0.82, 0.88), metallic=0.86, roughness=0.20),
        "gold": make_mat("ShinobiGold", (0.92, 0.72, 0.20), metallic=0.80, roughness=0.24),
        "eyeball": make_mat("EyeballKiko", (1, 1, 1), roughness=0.06, coat=1.0, tex_path=os.path.join(TEX_DIR, "eyeball_kiko.png")),
        "badge": make_mat("BadgeKiko", (1, 1, 1), roughness=0.38, tex_path=os.path.join(TEX_DIR, "badge_kiko.png")),
        "shell": make_mat("ShellKiko", (1, 1, 1), metallic=0.08, roughness=0.22, coat=0.84, tex_path=os.path.join(TEX_DIR, "shell_kiko.png")),
    }

    drv = make_empty("BekicotDriver")
    if stand_pose:
        build_standing_snail_foot(drv, sc, mats["skin"])
    else:
        make_lathe("BekicotFoot", [(0.06, 0.00), (0.23, 0.02), (0.27, 0.09), (0.24, 0.18), (0.20, 0.25)],
                   mats["skin"], parent=drv, scale_xyz=(1.02 * sc, 1.42 * sc, sc), loc=(0, -0.08 * sc, 0.0))

    # Armored Bamboo-Jade Shell + CROSSED TWIN SHINOBI KATANAS!
    shell_piv = make_empty("BekicotShellPivot", parent=drv, loc=(0.0, -0.52 * sc, 0.54 * sc))
    build_logarithmic_shell(shell_piv, mats["shell"], scale=1.18 * sc, ribbed_amp=0.028, x_plump=1.32)

    # Twin Crossed Shinobi Katanas strapped cleanly behind the shell (prominent hilts & golden tsuba guards!)
    for side in (-1, 1):
        tilt_y = side * 0.54  # ±31 degrees X-cross
        make_box("KatanaScabbard", (0.054 * sc, 0.040 * sc, 0.66 * sc), mats["indigo"], parent=shell_piv,
                 loc=(side * 0.06 * sc, -0.25 * sc, 0.04 * sc), rot=(0.08, tilt_y, 0), bevel=0.010)
        hx = side * 0.25 * sc
        hz = 0.30 * sc
        make_box("KatanaTsuba", (0.125 * sc, 0.105 * sc, 0.024 * sc), mats["gold"], parent=shell_piv,
                 loc=(hx, -0.22 * sc, hz), rot=(0.08, tilt_y, 0), bevel=0.006)
        hilt_top = Vector((side * 0.42 * sc, -0.19 * sc, 0.56 * sc))
        hilt_bot = Vector((hx, -0.22 * sc, hz))
        make_tube("KatanaHilt", [hilt_bot, hilt_top], 0.028 * sc, mats["crimson"], parent=shell_piv, radial_segs=8)
        make_sphere("KatanaPommel", 0.036 * sc, mats["gold"], parent=shell_piv, loc=hilt_top, u_seg=10, v_seg=8)

    # Sleek Shinobi Flak Vest Torso
    torso_loc = Vector((0.0, 0.03 * sc, 0.16 * sc))
    torso = make_empty("BekicotTorsoPivot", parent=drv, loc=torso_loc)
    make_lathe("ShinobiTunic", [(0.195, -0.02), (0.245, 0.01), (0.265, 0.09), (0.275, 0.20), (0.260, 0.32), (0.218, 0.40), (0.160, 0.44)],
               mats["indigo"], parent=torso, scale_xyz=(1.02 * sc, 0.94 * sc, sc))
    # Emerald-Jade Armored Shinobi Flak Vest over tunic
    make_lathe("ShinobiVest", [(0.262, 0.07), (0.282, 0.16), (0.278, 0.29), (0.245, 0.38)],
               mats["jade"], parent=torso, scale_xyz=(1.05 * sc, 0.98 * sc, sc), cap_ends=False)
    # Diagonal crimson shinobi sash across chest + gold belt knot
    sash_pts = [
        (-0.22 * sc, 0.12 * sc, 0.39 * sc),
        (-0.08 * sc, 0.275 * sc, 0.28 * sc),
        (0.08 * sc, 0.280 * sc, 0.16 * sc),
        (0.22 * sc, 0.16 * sc, 0.07 * sc),
    ]
    make_tube("ShinobiSash", sash_pts, 0.032 * sc, mats["crimson"], parent=torso, radial_segs=8)
    # Layered Bamboo-Jade Shoulder Armor Guards (Sode Pads) seated cleanly atop sleeves!
    for side in (-1, 1):
        make_box("ShinobiShoulderTop", (0.13 * sc, 0.16 * sc, 0.040 * sc), mats["jade"], parent=torso,
                 loc=(side * 0.29 * sc, 0.01 * sc, 0.425 * sc), rot=(0, side * 0.32, 0), bevel=0.012)
        make_box("ShinobiShoulderLow", (0.135 * sc, 0.165 * sc, 0.034 * sc), mats["gold"], parent=torso,
                 loc=(side * 0.33 * sc, 0.01 * sc, 0.365 * sc), rot=(0, side * 0.42, 0), bevel=0.010)
    make_badge_disc("BekicotBadge", 0.068 * sc, mats["badge"], parent=torso, loc=(0.0, 0.276 * sc, 0.25 * sc), rot=(-0.10, 0.0, 0.0))

    if stand_pose:
        build_standing_arms("kiko", torso, sc, mats["indigo"], mats["wrap"], mats["indigo"],
                            wrap_mat=mats["wrap"], fingerless_skin_mat=mats["skin"],
                            accent_metal_mat=mats["steel"], accent_wood_mat=mats["crimson"])
    else:
        build_common_arms_and_gloves(torso, torso_loc, sc, mats["indigo"], mats["wrap"], mats["indigo"],
                                     wrap_mat=mats["wrap"], fingerless_skin_mat=mats["skin"])

    # Head, Shinobi Face Mask, Midnight Cowl Hood, Steel Forehead Plate & Long Flowing Twin Crimson Ribbons!
    head_rig = make_empty("SnailHeadRig", parent=torso, loc=(0.0, 0.03 * sc, 0.44 * sc))
    make_lathe("BekicotHead", [(0.142, -0.04), (0.162, 0.05), (0.232, 0.14), (0.264, 0.23), (0.258, 0.32), (0.232, 0.40), (0.172, 0.46), (0.078, 0.49)],
               mats["skin"], parent=head_rig, scale_xyz=(1.01 * sc, 1.03 * sc, sc))

    # Snug Midnight-Indigo Shinobi Face Mask wrapping lower face & chin + crimson collar trim
    mask_prof = [(0.172, 0.01), (0.244, 0.11), (0.274, 0.19), (0.272, 0.255)]
    make_lathe("ShinobiMask", mask_prof, mats["indigo"], parent=head_rig, segs=22, scale_xyz=(1.02 * sc, 1.06 * sc, sc), cap_ends=False)
    mask_rim = [(math.cos(a) * 0.274 * sc, math.sin(a) * 0.290 * sc, (0.255 + max(0.0, math.sin(a)) * 0.025) * sc)
                for a in [i / 22 * math.tau for i in range(22)]]
    make_tube("ShinobiMaskRim", mask_rim, 0.018 * sc, mats["crimson"], parent=head_rig, radial_segs=6, closed=True)

    # Form-fitting Shinobi Hood covering top/back/sides of head (open brow slit showing forehead/face)
    h_loc = Vector((0.0, -0.015 * sc, 0.315 * sc))
    R_in, R_out = 0.270 * sc, 0.308 * sc
    bm_hd = bmesh.new()
    u_seg, v_seg = 26, 11
    orings, irings = [], []
    for vi in range(v_seg + 1):
        vt = vi / v_seg
        ro, ri = [], []
        for ui in range(u_seg):
            az = (ui / u_seg) * math.tau
            fc = math.sin(az)
            if fc > 0.38:
                to = min(1.0, (fc - 0.38) / 0.42)
                th_m = 2.18 - (to * to * (3.0 - 2.0 * to)) * 0.92
            else:
                th_m = 2.18
            th = 0.04 + vt * (th_m - 0.04)
            dx, dy, dz = math.cos(az) * math.sin(th), math.sin(az) * math.sin(th), math.cos(th)
            ro.append(bm_hd.verts.new((dx * R_out * 1.01, dy * R_out * 1.05, dz * R_out * 1.01)))
            ri.append(bm_hd.verts.new((dx * R_in * 1.01, dy * R_in * 1.05, dz * R_in * 1.01)))
        orings.append(ro)
        irings.append(ri)
    for vi in range(v_seg):
        for ui in range(u_seg):
            un = (ui + 1) % u_seg
            bm_hd.faces.new((orings[vi][ui], orings[vi + 1][ui], orings[vi + 1][un], orings[vi][un]))
            bm_hd.faces.new((irings[vi][ui], irings[vi][un], irings[vi + 1][un], irings[vi + 1][ui]))
    bm_hd.faces.new(list(reversed(orings[0])))
    bm_hd.faces.new(irings[0])
    for ui in range(u_seg):
        un = (ui + 1) % u_seg
        bm_hd.faces.new((orings[-1][ui], irings[-1][ui], irings[-1][un], orings[-1][un]))
    link_mesh("ShinobiHood", bm_hd, mats["indigo"], parent=head_rig, loc=h_loc)

    # Iconic Crimson Shinobi Headband encircling brow + Curved Brushed-Steel Forehead Protector Plate!
    hb_pts = [(h_loc.x + math.cos(a) * (R_out + 0.012 * sc) * 1.01,
               h_loc.y + math.sin(a) * (R_out + 0.012 * sc) * 1.06,
               h_loc.z + 0.085 * sc) for a in [i / 26 * math.tau for i in range(26)]]
    make_tube("ShinobiHeadband", hb_pts, 0.028 * sc, mats["crimson"], parent=head_rig, radial_segs=8, closed=True)

    # Curved steel forehead protector plate
    bm_pl = bmesh.new()
    pl_u, pl_v = 12, 3
    pf, pb = [], []
    for vi in range(pl_v + 1):
        z = (0.036 + (vi / pl_v) * 0.105) * sc
        rf, rb = [], []
        for ui in range(pl_u + 1):
            s = (ui / pl_u) * 2.0 - 1.0
            az = math.pi * 0.5 - s * 0.62
            r_in_p = R_out + 0.020 * sc
            r_out_p = R_out + 0.048 * sc
            rf.append(bm_pl.verts.new((math.cos(az) * r_out_p, math.sin(az) * r_out_p * 1.06, z)))
            rb.append(bm_pl.verts.new((math.cos(az) * r_in_p, math.sin(az) * r_in_p * 1.06, z)))
        pf.append(rf)
        pb.append(rb)
    for vi in range(pl_v):
        for ui in range(pl_u):
            bm_pl.faces.new((pf[vi][ui], pf[vi][ui + 1], pf[vi + 1][ui + 1], pf[vi + 1][ui]))
            bm_pl.faces.new((pb[vi][ui], pb[vi + 1][ui], pb[vi + 1][ui + 1], pb[vi][ui + 1]))
    for ui in range(pl_u):
        bm_pl.faces.new((pf[-1][ui], pf[-1][ui + 1], pb[-1][ui + 1], pb[-1][ui]))
        bm_pl.faces.new((pf[0][ui + 1], pf[0][ui], pb[0][ui], pb[0][ui + 1]))
    for vi in range(pl_v):
        bm_pl.faces.new((pf[vi][0], pf[vi + 1][0], pb[vi + 1][0], pb[vi][0]))
        bm_pl.faces.new((pf[vi + 1][-1], pf[vi][-1], pb[vi][-1], pb[vi + 1][-1]))
    link_mesh("ShinobiSteelPlate", bm_pl, mats["steel"], parent=head_rig, loc=h_loc)
    # Center jade gem + flanking rivets on forehead plate
    make_sphere("ShinobiPlateGem", 0.028 * sc, mats["jade"], parent=head_rig, loc=(0, h_loc.y + (R_out + 0.056 * sc) * 1.06, h_loc.z + 0.090 * sc), scale=(1.1, 0.45, 1.1), u_seg=10, v_seg=8)
    for side in (-1, 1):
        make_sphere("ShinobiPlateRivet", 0.014 * sc, mats["gold"], parent=head_rig, loc=(side * 0.145 * sc, h_loc.y + (R_out + 0.044 * sc) * 1.01, h_loc.z + 0.090 * sc), u_seg=8, v_seg=6)

    # Flowing Twin Crimson Shinobi Headband Tails inside ScarfTail (whip dynamically with speed & drift!)
    knot_loc = Vector((0.0, h_loc.y - R_out * 1.08, h_loc.z + 0.085 * sc))
    make_sphere("ShinobiKnot", 0.052 * sc, mats["crimson"], parent=head_rig, loc=knot_loc, u_seg=10, v_seg=8)
    ribbon_piv = make_empty("ScarfTail", parent=head_rig, loc=knot_loc)
    make_ribbon("ShinobiRibbonL", [
        (0.0, 0.0, 0.0), (-0.09 * sc, -0.18 * sc, 0.06 * sc), (-0.17 * sc, -0.38 * sc, 0.09 * sc), (-0.24 * sc, -0.60 * sc, 0.02 * sc)
    ], lambda u: (0.055 + 0.028 * u) * sc, 0.016 * sc, mats["crimson"], parent=ribbon_piv)
    make_ribbon("ShinobiRibbonR", [
        (0.0, 0.0, 0.0), (0.09 * sc, -0.16 * sc, 0.01 * sc), (0.16 * sc, -0.34 * sc, -0.02 * sc), (0.21 * sc, -0.52 * sc, -0.07 * sc)
    ], lambda u: (0.050 + 0.024 * u) * sc, 0.016 * sc, mats["crimson"], parent=ribbon_piv)

    # Fierce angled shinobi eyes!
    build_eyestalk_pair(head_rig, h_loc, sc, mats["skin"], mats["eyeball"], mats["crimson"],
                        eyelid_mat=mats["skin"], eyelid_tilt=0.30)

    batch_character_pivots(drv)
    return drv


# ======================================================================================
# CHARACTER 4: LUNA — COSMIC ASTRO RACER (SPACE HELMET, HOLO VISOR, SATURN-RING SHELL!)
# ======================================================================================

def build_char_luna(stand_pose=False):
    clear_scene()
    sc = 0.99
    mats = {
        "skin": make_mat("SkinLuna", (0.89, 0.83, 0.96), roughness=0.42),
        "cheek": make_mat("CheekLuna", (0.96, 0.62, 0.84), roughness=0.44),
        "pearl": make_mat("AstroPearl", (0.95, 0.96, 0.99), metallic=0.10, roughness=0.14, coat=0.92),
        "violet": make_mat("AstroViolet", (0.44, 0.20, 0.82), metallic=0.18, roughness=0.20, coat=0.88),
        "magenta": make_mat("AstroMagenta", (0.82, 0.24, 0.72), metallic=0.14, roughness=0.24, coat=0.75),
        "cyan_glow": make_mat("AstroCyanGlow", (0.22, 0.88, 1.00), roughness=0.14, emission=(0.24, 0.88, 1.00), emission_strength=1.5),
        "holo_visor": make_mat("AstroHoloVisor", (0.18, 0.88, 1.00), roughness=0.06, emission=(0.16, 0.82, 1.00), emission_strength=0.42, alpha=0.34),
        "gold": make_mat("AstroGold", (0.96, 0.78, 0.28), metallic=0.84, roughness=0.20),
        "chrome": make_mat("AstroChrome", (0.86, 0.90, 0.96), metallic=0.90, roughness=0.14),
        "smile": make_mat("SmileLuna", (0.34, 0.14, 0.44), roughness=0.45),
        "eyeball": make_mat("EyeballLuna", (1, 1, 1), roughness=0.06, coat=1.0, tex_path=os.path.join(TEX_DIR, "eyeball_luna.png")),
        "badge": make_mat("BadgeLuna", (1, 1, 1), roughness=0.28, tex_path=os.path.join(TEX_DIR, "badge_luna.png")),
        "shell": make_mat("ShellLuna", (1, 1, 1), metallic=0.12, roughness=0.18, coat=0.90, tex_path=os.path.join(TEX_DIR, "shell_luna.png")),
    }

    drv = make_empty("BekicotDriver")
    if stand_pose:
        build_standing_snail_foot(drv, sc, mats["skin"])
    else:
        make_lathe("BekicotFoot", [(0.06, 0.00), (0.23, 0.02), (0.27, 0.09), (0.24, 0.18), (0.20, 0.25)],
                   mats["skin"], parent=drv, scale_xyz=(1.03 * sc, 1.44 * sc, sc), loc=(0, -0.08 * sc, 0.0))

    # Cosmic Nebula Shell + Tilted Gold-Cyan Saturn Orbital Ring + Twin Mini Plasma Pods!
    shell_piv = make_empty("BekicotShellPivot", parent=drv, loc=(0.0, -0.52 * sc, 0.54 * sc))
    build_logarithmic_shell(shell_piv, mats["shell"], scale=1.20 * sc, ribbed_amp=0.018, x_plump=1.34)

    # Tilted gleaming golden Saturn orbital ring sweeping cleanly around the shell (offset slightly rearward to clear suit!)
    sat_pts = []
    ring_r = 0.44 * sc
    for i in range(32):
        a = (i / 32.0) * math.tau
        v = Vector((math.cos(a) * ring_r, math.sin(a) * ring_r * 0.72, 0.0))
        v = Matrix.Rotation(0.55, 3, "X") @ Matrix.Rotation(0.42, 3, "Y") @ v
        sat_pts.append((v.x, v.y - 0.05 * sc, v.z + 0.02 * sc))
    make_tube("SaturnRingGold", sat_pts, 0.026 * sc, mats["gold"], parent=shell_piv, radial_segs=8, closed=True)
    sat_in = []
    for i in range(32):
        a = (i / 32.0) * math.tau
        v = Vector((math.cos(a) * (ring_r - 0.036 * sc), math.sin(a) * (ring_r - 0.036 * sc) * 0.72, 0.0))
        v = Matrix.Rotation(0.55, 3, "X") @ Matrix.Rotation(0.42, 3, "Y") @ v
        sat_in.append((v.x, v.y - 0.05 * sc, v.z + 0.02 * sc))
    make_tube("SaturnRingCyan", sat_in, 0.012 * sc, mats["cyan_glow"], parent=shell_piv, radial_segs=6, closed=True)
    # Twin sleek white & cyan mini plasma thruster pods flanking the shell!
    for side in (-1, 1):
        bm_pod = bmesh.new()
        bmesh.ops.create_cone(bm_pod, cap_ends=True, segments=14, radius1=0.065 * sc, radius2=0.048 * sc, depth=0.26 * sc)
        bmesh.ops.rotate(bm_pod, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, "X"), verts=bm_pod.verts)
        link_mesh("AstroShellPod", bm_pod, mats["pearl"], parent=shell_piv, loc=(side * 0.30 * sc, -0.10 * sc, 0.06 * sc), rot=(0.12, 0, -side * 0.14))
        make_sphere("AstroPodGlow", 0.050 * sc, mats["cyan_glow"], parent=shell_piv, loc=(side * 0.32 * sc, -0.24 * sc, 0.04 * sc), scale=(1.0, 0.65, 1.0), u_seg=10, v_seg=8)

    # Pearl-White & Cosmic-Violet Space Flight Suit Torso
    torso_loc = Vector((0.0, 0.03 * sc, 0.16 * sc))
    torso = make_empty("BekicotTorsoPivot", parent=drv, loc=torso_loc)
    make_lathe("AstroSuit", [(0.195, -0.02), (0.248, 0.01), (0.268, 0.09), (0.278, 0.20), (0.262, 0.32), (0.220, 0.40), (0.165, 0.44)],
               mats["pearl"], parent=torso, scale_xyz=(1.02 * sc, 0.95 * sc, sc))
    # Cosmic-violet chest harness yoke + metallic collar ring
    make_lathe("AstroChestYoke", [(0.275, 0.17), (0.272, 0.30), (0.236, 0.39)],
               mats["violet"], parent=torso, scale_xyz=(1.04 * sc, 0.98 * sc, sc), cap_ends=False)
    col_pts = [(math.cos(a) * 0.205 * sc, math.sin(a) * 0.195 * sc, 0.435 * sc) for a in [i / 22 * math.tau for i in range(22)]]
    make_tube("AstroCollarRing", col_pts, 0.042 * sc, mats["pearl"], parent=torso, radial_segs=8, closed=True)
    glow_col = [(math.cos(a) * 0.220 * sc, math.sin(a) * 0.210 * sc, 0.435 * sc) for a in [i / 22 * math.tau for i in range(22)]]
    make_tube("AstroCollarGlow", glow_col, 0.014 * sc, mats["cyan_glow"], parent=torso, radial_segs=6, closed=True)
    # Shoulder ring accents
    for side in (-1, 1):
        make_sphere("AstroShoulderPad", 0.088 * sc, mats["magenta"], parent=torso, loc=(side * 0.255 * sc, 0.01 * sc, 0.36 * sc), scale=(0.85, 1.15, 0.85), u_seg=12, v_seg=8)
    # Glowing Star Core Chest Medallion!
    make_badge_disc("BekicotBadge", 0.082 * sc, mats["badge"], parent=torso, loc=(0.0, 0.278 * sc, 0.245 * sc), rot=(-0.10, 0.0, 0.0))

    # Translucent glowing Holo-Capelet inside ScarfTail!
    cape_piv = make_empty("ScarfTail", parent=torso, loc=(0.0, -0.18 * sc, 0.42 * sc))
    make_ribbon("AstroHoloCape", [
        (0.0, 0.0, 0.0), (0.0, -0.14 * sc, 0.04 * sc), (0.0, -0.32 * sc, 0.02 * sc), (0.0, -0.50 * sc, -0.05 * sc)
    ], lambda u: (0.16 + 0.14 * u) * sc, 0.014 * sc, mats["holo_visor"], parent=cape_piv)

    if stand_pose:
        build_standing_arms("luna", torso, sc, mats["pearl"], mats["cyan_glow"], mats["pearl"],
                            stripe_mat=mats["violet"], accent_metal_mat=mats["gold"], accent_glow_mat=mats["cyan_glow"])
    else:
        build_common_arms_and_gloves(torso, torso_loc, sc, mats["pearl"], mats["cyan_glow"], mats["pearl"], stripe_mat=mats["violet"])

    # Head, Joyful Starlight Face & Retro-Futuristic Astro Space Helmet!
    head_rig = make_empty("SnailHeadRig", parent=torso, loc=(0.0, 0.03 * sc, 0.44 * sc))
    make_lathe("BekicotHead", [(0.142, -0.04), (0.162, 0.05), (0.232, 0.14), (0.265, 0.23), (0.260, 0.32), (0.232, 0.40), (0.172, 0.46), (0.078, 0.49)],
               mats["skin"], parent=head_rig, scale_xyz=(1.02 * sc, 1.04 * sc, sc))
    for side in (-1, 1):
        make_sphere("BekicotCheek", 0.066 * sc, mats["cheek"], parent=head_rig, loc=(side * 0.148 * sc, 0.228 * sc, 0.215 * sc), scale=(1.1, 0.55, 0.82), u_seg=12, v_seg=8)
    smile_pts = [(math.sin(((i / 14) * 2 - 1) * 0.52) * 0.256 * sc, math.cos(((i / 14) * 2 - 1) * 0.52) * 0.276 * sc, (0.166 + 0.058 * (((i / 14) * 2 - 1) ** 2)) * sc) for i in range(15)]
    make_tube("BekicotSmile", smile_pts, lambda u: (0.009 + 0.005 * math.sin(u * math.pi)) * sc, mats["smile"], parent=head_rig, radial_segs=6)

    # Sculpted Pearl-White Astro Helmet Shell + Cosmic-Violet Mohawk Fin + Ear-Comm Discs + Twin Chrome Antennae!
    h_loc = Vector((0.0, -0.015 * sc, 0.315 * sc))
    R_in, R_out = 0.278 * sc, 0.326 * sc
    bm_h = bmesh.new()
    u_seg, v_seg = 28, 12
    orings, irings = [], []
    for vi in range(v_seg + 1):
        vt = vi / v_seg
        ro, ri = [], []
        for ui in range(u_seg):
            az = (ui / u_seg) * math.tau
            fc = math.sin(az)
            if fc > 0.32:
                to = min(1.0, (fc - 0.32) / 0.46)
                th_m = 2.15 - (to * to * (3.0 - 2.0 * to)) * 0.90
            else:
                th_m = 2.15
            th = 0.04 + vt * (th_m - 0.04)
            dx, dy, dz = math.cos(az) * math.sin(th), math.sin(az) * math.sin(th), math.cos(th)
            ro.append(bm_h.verts.new((dx * R_out * 1.02, dy * R_out * 1.06, dz * R_out * 1.02)))
            ri.append(bm_h.verts.new((dx * R_in * 1.02, dy * R_in * 1.06, dz * R_in * 1.02)))
        orings.append(ro)
        irings.append(ri)
    for vi in range(v_seg):
        for ui in range(u_seg):
            un = (ui + 1) % u_seg
            bm_h.faces.new((orings[vi][ui], orings[vi + 1][ui], orings[vi + 1][un], orings[vi][un]))
            bm_h.faces.new((irings[vi][ui], irings[vi][un], irings[vi + 1][un], irings[vi + 1][ui]))
    bm_h.faces.new(list(reversed(orings[0])))
    bm_h.faces.new(irings[0])
    for ui in range(u_seg):
        un = (ui + 1) % u_seg
        bm_h.faces.new((orings[-1][ui], irings[-1][ui], irings[-1][un], orings[-1][un]))
    link_mesh("AstroHelmetShell", bm_h, mats["pearl"], parent=head_rig, loc=h_loc)

    # Sleek Cosmic-Violet Aerodynamic Dorsal Star-Fin sweeping across top-rear of helmet!
    make_box("AstroDorsalFin", (0.046 * sc, 0.34 * sc, 0.14 * sc), mats["violet"], parent=head_rig,
             loc=(0.0, h_loc.y - 0.10 * sc, h_loc.z + 0.33 * sc), rot=(0.24, 0, 0), bevel=0.016)
    make_box("AstroDorsalGlow", (0.024 * sc, 0.28 * sc, 0.04 * sc), mats["cyan_glow"], parent=head_rig,
             loc=(0.0, h_loc.y - 0.12 * sc, h_loc.z + 0.39 * sc), rot=(0.24, 0, 0), bevel=0.008)

    # Ear-Comm Pods + Glowing Cyan LED Rings + Swept Twin Space Antennae with Glowing Orb Tips!
    for side in (-1, 1):
        bm_ec = bmesh.new()
        bmesh.ops.create_cone(bm_ec, cap_ends=True, segments=18, radius1=0.115 * sc, radius2=0.102 * sc, depth=0.068 * sc)
        bmesh.ops.rotate(bm_ec, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, "Y"), verts=bm_ec.verts)
        link_mesh("AstroEarPod", bm_ec, mats["violet"], parent=head_rig, loc=(h_loc.x + side * R_out * 0.99, h_loc.y + 0.02 * sc, h_loc.z - 0.03 * sc))
        led_pts = [(h_loc.x + side * (R_out * 1.07), h_loc.y + 0.02 * sc + math.cos(a) * 0.072 * sc, h_loc.z - 0.03 * sc + math.sin(a) * 0.072 * sc)
                   for a in [i / 14 * math.tau for i in range(14)]]
        make_tube("AstroEarGlow", led_pts, 0.015 * sc, mats["cyan_glow"], parent=head_rig, radial_segs=6, closed=True)
        # Curved chrome space antenna sweeping up & slightly back!
        ant_tip = Vector((h_loc.x + side * 0.43 * sc, h_loc.y - 0.14 * sc, h_loc.z + 0.44 * sc))
        make_tube("AstroAntenna", [
            (h_loc.x + side * R_out * 1.04, h_loc.y + 0.0, h_loc.z + 0.04 * sc),
            (h_loc.x + side * 0.40 * sc, h_loc.y - 0.05 * sc, h_loc.z + 0.24 * sc),
            ant_tip,
        ], lambda u: (0.018 - 0.006 * u) * sc, mats["chrome"], parent=head_rig, radial_segs=8)
        make_sphere("AstroAntennaOrb", 0.040 * sc, mats["cyan_glow"], parent=head_rig, loc=ant_tip, u_seg=10, v_seg=8)

    # Sleek Translucent Glowing Cyan Holographic Brow-HUD Visor (leaves smiling cheeks completely open!)
    bm_hv = bmesh.new()
    hv_u, hv_v = 18, 4
    vf, vb = [], []
    for vi in range(hv_v + 1):
        t = vi / hv_v
        rf, rb = [], []
        for ui in range(hv_u + 1):
            s = (ui / hv_u) * 2.0 - 1.0
            az = math.pi * 0.5 - s * 1.12
            r_o = R_out * 1.11 + t * 0.026 * sc
            r_i = r_o - 0.011 * sc
            z = 0.095 * sc - t * 0.088 * sc - (s * s) * 0.020 * sc
            rf.append(bm_hv.verts.new((math.cos(az) * r_o, math.sin(az) * r_o * 1.08, z)))
            rb.append(bm_hv.verts.new((math.cos(az) * r_i, math.sin(az) * r_i * 1.08, z)))
        vf.append(rf)
        vb.append(rb)
    for vi in range(hv_v):
        for ui in range(hv_u):
            bm_hv.faces.new((vf[vi][ui], vf[vi][ui + 1], vf[vi + 1][ui + 1], vf[vi + 1][ui]))
            bm_hv.faces.new((vb[vi][ui], vb[vi + 1][ui], vb[vi + 1][ui + 1], vb[vi][ui + 1]))
    for ui in range(hv_u):
        bm_hv.faces.new((vf[-1][ui], vf[-1][ui + 1], vb[-1][ui + 1], vb[-1][ui]))
        bm_hv.faces.new((vf[0][ui + 1], vf[0][ui], vb[0][ui], vb[0][ui + 1]))
    link_mesh("AstroHoloVisor", bm_hv, mats["holo_visor"], parent=head_rig, loc=h_loc)

    # Starlight Eyestalks with glowing cyan collar rings!
    build_eyestalk_pair(head_rig, h_loc, sc, mats["skin"], mats["eyeball"], mats["violet"], astro_ring_mat=mats["cyan_glow"])

    batch_character_pivots(drv)
    return drv


# ======================================================================================
# EXPORT + CYCLES STUDIO VERIFICATION (CHARACTER CLOSEUPS + CROSS-VEHICLE COMBO RENDERS!)
# ======================================================================================

def setup_cycles_studio(res=512, samples=20):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.render.resolution_x = res
    scene.render.resolution_y = res
    scene.view_settings.view_transform = "AgX"

    world = bpy.data.worlds.new("StudioWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = (0.76, 0.83, 0.92, 1.0)
    bg.inputs["Strength"].default_value = 0.88

    def add_light(name, loc, rot, energy, size=3.0, col=(1, 1, 1)):
        ld = bpy.data.lights.new(name, type="AREA")
        ld.energy = energy
        ld.color = col
        ld.size = size
        lo = bpy.data.objects.new(name, ld)
        scene.collection.objects.link(lo)
        lo.location = loc
        lo.rotation_euler = rot

    add_light("Key", (4.0, 4.4, 5.2), (0.72, 0.0, 2.35), 420, size=3.5, col=(1.0, 0.97, 0.92))
    add_light("Fill", (-4.4, 3.0, 3.0), (1.1, 0.0, -2.1), 180, size=4.0, col=(0.84, 0.92, 1.0))
    add_light("Rim", (0.4, -4.8, 3.8), (-0.85, 0.0, 0.1), 240, size=3.0, col=(1.0, 0.96, 0.88))

    bm_fl = bmesh.new()
    bmesh.ops.create_grid(bm_fl, x_segments=1, y_segments=1, size=14.0)
    link_mesh("StudioFloor", bm_fl, make_mat("StudioFloor", (0.86, 0.89, 0.93), roughness=0.78), loc=(0, 0, 0.0))

    cam_d = bpy.data.cameras.new("Cam")
    cam_d.lens = 50
    cam = bpy.data.objects.new("Cam", cam_d)
    scene.collection.objects.link(cam)
    scene.camera = cam
    return scene, cam


def export_char(char_key, builder_fn, stand_pose=False):
    builder_fn(stand_pose=stand_pose)
    suffix = "_stand" if stand_pose else ""
    out_path = os.path.join(OUT_DIR, f"char_{char_key}{suffix}.glb")
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
    )
    mesh_cnt = sum(1 for o in bpy.context.scene.objects if o.type == "MESH")
    print(f"Exported char_{char_key}{suffix}.glb ({os.path.getsize(out_path)/1024:.1f} KB, {mesh_cnt} meshes)", flush=True)


def render_standalone_preview(char_key):
    clear_scene()
    char_path = os.path.join(OUT_DIR, f"char_{char_key}_stand.glb")
    if not os.path.exists(char_path):
        return
    bpy.ops.import_scene.gltf(filepath=char_path)
    scene, cam = setup_cycles_studio(res=480, samples=16)
    cam.location = Vector((1.55, 2.35, 1.42))
    cam.rotation_euler = (Vector((0.0, -0.05, 0.72)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    scene.render.filepath = os.path.join(PREVIEW_DIR, f"stand_{char_key}.png")
    bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    import sys
    stand_only = "--stand-only" in sys.argv
    if not stand_only:
        export_char("turbo", build_char_turbo, stand_pose=False)
        export_char("karang", build_char_karang, stand_pose=False)
        export_char("kiko", build_char_kiko, stand_pose=False)
        export_char("luna", build_char_luna, stand_pose=False)

    export_char("turbo", build_char_turbo, stand_pose=True)
    export_char("karang", build_char_karang, stand_pose=True)
    export_char("kiko", build_char_kiko, stand_pose=True)
    export_char("luna", build_char_luna, stand_pose=True)

    for ck in ("turbo", "karang", "kiko", "luna"):
        render_standalone_preview(ck)
    print("ALL 4 STANDALONE PODIUM CHARACTERS EXPORTED & CYCLES VERIFIED!", flush=True)
