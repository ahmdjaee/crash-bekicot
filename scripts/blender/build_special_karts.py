"""
Crash Bekicot — 2 Special Semi-Realistic Vehicles Builder (Blender 5.3.1 Headless)
Generates:
  1. Static/models/kart_naga.glb  — Naga Emas V8 (Obsidian Carbon & 24K Gold Supercharged V8 Hyper-Kart)
  2. Static/models/kart_roket.glb — Nova Jet X   (Pearl-Titanium & Cobalt Aerospace Twin-Turbojet Hyper-Kart)

And renders Cycles studio inspection shots mounting real driving character GLBs
(char_karang, char_kiko, char_luna, char_turbo) to visually check zero clipping,
proper wheel grounding, hand-to-steering-wheel alignment, and zero floating parts!

Coordinate convention: Blender +Y = forward (exports to glTF -Z forward), +Z = up (exports to glTF +Y up).
Run via:
  /snap/bin/blender --background --python scripts/blender/build_special_karts.py
"""
import math
import os
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler

ROOT_DIR = "/home/jae/Documents/RogueProjects/crash-bekicot"
TEX_DIR = os.path.join(ROOT_DIR, "scripts", "blender", "tex")
OUT_DIR = os.path.join(ROOT_DIR, "Static", "models")
PREVIEW_DIR = os.path.join(ROOT_DIR, "scripts", "blender", "previews_special")
os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(PREVIEW_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def srgb_to_lin(c):
    return tuple((x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4) for x in c)


def make_mat(name, color=(1, 1, 1), metallic=0.0, roughness=0.45, coat=0.0,
             emission=None, emission_strength=0.0, alpha=1.0,
             tex_path=None, rough_path=None):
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
    if rough_path and os.path.exists(rough_path):
        rn = nt.nodes.new("ShaderNodeTexImage")
        rimg = bpy.data.images.load(rough_path, check_existing=False)
        rimg.colorspace_settings.name = "Non-Color"
        rimg.pack()
        rn.image = rimg
        nt.links.new(rn.outputs["Color"], bsdf.inputs["Roughness"])
    else:
        eff_rough = max(0.06, roughness - coat * 0.08)
        bsdf.inputs["Roughness"].default_value = eff_rough
    bsdf.inputs["Metallic"].default_value = metallic
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*srgb_to_lin(emission), 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    if alpha < 0.999:
        bsdf.inputs["Alpha"].default_value = alpha
        mat.blend_method = "BLEND"
    return mat


def make_vcol_mat(name, metallic=0.18, roughness=0.26, alpha=1.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    attr = nt.nodes.new("ShaderNodeAttribute")
    attr.attribute_name = "Color"
    nt.links.new(attr.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if alpha < 0.999:
        bsdf.inputs["Alpha"].default_value = alpha
        mat.blend_method = "BLEND"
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


def link_mesh(name, bm, mat, parent=None, loc=(0, 0, 0), rot=(0, 0, 0), smooth=True, bevel=0.0, subsurf=0):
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
    if subsurf > 0:
        mod = obj.modifiers.new("Subsurf", "SUBSURF")
        mod.levels = subsurf
        mod.render_levels = subsurf
    if smooth:
        set_smooth(obj)
    return obj


def make_tube(name, pts, radius_fn, mat, parent=None, radial_segs=10, cap=True, closed=False):
    """Parallel-transport tube sweep — ZERO twisting or pinching on curved pipes & vertical bends!"""
    radial_segs = min(radial_segs, 14)
    bm = bmesh.new()
    rings = []
    n = len(pts)
    prev_side = None
    for i, p in enumerate(pts):
        p = Vector(p)
        u = i / max(1, n - 1)
        r = radius_fn(u) if callable(radius_fn) else radius_fn
        if closed:
            tang = (Vector(pts[(i + 1) % n]) - Vector(pts[(i - 1) % n])).normalized()
        elif i == 0:
            tang = (Vector(pts[1]) - p).normalized()
        elif i == n - 1:
            tang = (p - Vector(pts[-2])).normalized()
        else:
            tang = (Vector(pts[i + 1]) - Vector(pts[i - 1])).normalized()
        if prev_side is None:
            up_ref = Vector((0, 0, 1)) if abs(tang.z) < 0.90 else Vector((1, 0, 0))
            side = tang.cross(up_ref).normalized()
        else:
            proj = prev_side - tang * prev_side.dot(tang)
            if proj.length < 1e-4:
                up_ref = Vector((0, 0, 1)) if abs(tang.z) < 0.90 else Vector((1, 0, 0))
                side = tang.cross(up_ref).normalized()
            else:
                side = proj.normalized()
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


def make_lathe_y(name, profile_ry, mat, parent=None, segs=24, loc=(0, 0, 0), rot=(0, 0, 0), cap_ends=True):
    """Build smooth surface of revolution along local Y axis from list of (radius, y) tuples."""
    bm = bmesh.new()
    rings = []
    for r, y in profile_ry:
        ring = []
        for s in range(segs):
            a = (s / segs) * math.tau
            ring.append(bm.verts.new((math.cos(a) * r, y, math.sin(a) * r)))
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


def make_coil_spring(name, p0, p1, coil_r, wire_r, turns, mat, parent=None):
    v0 = Vector(p0)
    v1 = Vector(p1)
    axis = v1 - v0
    length = axis.length
    tang = axis.normalized()
    ref = Vector((1, 0, 0)) if abs(tang.x) < 0.9 else Vector((0, 1, 0))
    u_vec = tang.cross(ref).normalized()
    v_vec = tang.cross(u_vec).normalized()
    pts = []
    t_use = min(turns, 4)
    steps = t_use * 7
    for i in range(steps + 1):
        t = i / steps
        ang = t * t_use * math.tau
        pos = v0 + tang * (t * length) + (u_vec * math.cos(ang) + v_vec * math.sin(ang)) * coil_r
        pts.append(pos)
    return make_tube(name, pts, wire_r, mat, parent=parent, radial_segs=5, cap=True)


def join_solid_children_vcol(parent_obj, vcol_mat, name_out, skip_names=(), direct_only=True, predicate=None):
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
                if not is_tex and not is_emit and (predicate is None or predicate(ch, mat)):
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
        for mod in list(o.modifiers):
            try:
                bpy.ops.object.modifier_apply(modifier=mod.name)
            except Exception:
                pass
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


def join_children_by_material(parent_obj, skip_names=(), direct_only=False):
    bpy.context.view_layer.update()
    groups = {}
    def walk(obj):
        for ch in list(obj.children):
            if ch.name in skip_names:
                continue
            if ch.type == "MESH" and ch.data and len(ch.data.materials) > 0:
                m_key = ch.data.materials[0].name
                groups.setdefault(m_key, []).append(ch)
            elif not direct_only:
                walk(ch)
    walk(parent_obj)

    p_inv = parent_obj.matrix_world.inverted()
    for m_name, objs in groups.items():
        if len(objs) <= 1:
            continue
        bpy.ops.object.select_all(action="DESELECT")
        for o in objs:
            bpy.context.view_layer.objects.active = o
            for mod in list(o.modifiers):
                try:
                    bpy.ops.object.modifier_apply(modifier=mod.name)
                except Exception:
                    pass
            mw = o.matrix_world.copy()
            o.parent = None
            o.matrix_world = mw
        bpy.ops.object.select_all(action="DESELECT")
        for o in objs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        bpy.ops.object.join()
        merged = bpy.context.view_layer.objects.active
        merged.name = f"{parent_obj.name}_{m_name}"
        merged.parent = parent_obj
        merged.matrix_parent_inverse = Matrix.Identity(4)
        merged.matrix_local = p_inv @ merged.matrix_world
        set_smooth(merged)


# ======================================================================================
# SHARED SEMI-REALISTIC TIRE + CUSTOM SPECIAL WHEELS
# ======================================================================================

def build_tire_mesh(parent, radius, width, tire_mat):
    bm_t = bmesh.new()
    segs = 24
    hw = width * 0.5
    profile = [
        (-hw * 0.88, radius * 0.56, 0.00),
        (-hw * 0.99, radius * 0.68, 0.10),
        (-hw * 1.00, radius * 0.86, 0.20),
        (-hw * 0.86, radius * 0.98, 0.28),
        (-hw * 0.45, radius * 1.00, 0.40),
        (0.0,        radius * 1.00, 0.50),
        (hw * 0.45,  radius * 1.00, 0.60),
        (hw * 0.86,  radius * 0.98, 0.72),
        (hw * 1.00,  radius * 0.86, 0.80),
        (hw * 0.99,  radius * 0.68, 0.90),
        (hw * 0.88,  radius * 0.56, 1.00),
    ]
    rings = []
    for px, pr, u_val in profile:
        ring = []
        for s in range(segs):
            ang = (s / segs) * math.tau
            ring.append(bm_t.verts.new((px, math.cos(ang) * pr, math.sin(ang) * pr)))
        rings.append((ring, u_val))
    bm_t.verts.ensure_lookup_table()
    uv_l = bm_t.loops.layers.uv.new("UVMap")
    for i in range(len(rings) - 1):
        r0, u0 = rings[i]
        r1, u1 = rings[i + 1]
        for s in range(segs):
            sn = (s + 1) % segs
            v0 = s / segs
            v1 = (s + 1) / segs
            f = bm_t.faces.new((r0[s], r0[sn], r1[sn], r1[s]))
            f.loops[0][uv_l].uv = (u0, v0)
            f.loops[1][uv_l].uv = (u0, v1)
            f.loops[2][uv_l].uv = (u1, v1)
            f.loops[3][uv_l].uv = (u1, v0)
    return link_mesh("TireMesh", bm_t, tire_mat, parent=parent, smooth=True)


def build_naga_wheel(name, radius, width, mats, parent):
    """8-Spoke Forged 24K Gold-Lip Motorsport Alloy Wheel with deep-dish dark barrel & crimson-gold center-lock."""
    wg = make_empty(name, parent=parent)
    build_tire_mesh(wg, radius, width, mats["tire"])

    # Deep dark gunmetal inner rim barrel & rotor backing plate
    bm_bar = bmesh.new()
    bmesh.ops.create_cone(bm_bar, cap_ends=False, segments=26, radius1=radius * 0.57, radius2=radius * 0.57, depth=width * 0.80)
    bmesh.ops.rotate(bm_bar, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, "Y"), verts=bm_bar.verts)
    link_mesh("RimBarrel", bm_bar, mats["frame"], parent=wg, smooth=True)

    bm_bk = bmesh.new()
    bmesh.ops.create_cone(bm_bk, cap_ends=True, segments=22, radius1=radius * 0.54, radius2=radius * 0.54, depth=width * 0.12)
    bmesh.ops.rotate(bm_bk, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, "Y"), verts=bm_bk.verts)
    link_mesh("RimBackplate", bm_bk, mats["carbon"], parent=wg, smooth=True)

    # Brushed 24K gold outer lip rings on both sides
    for side in (-1, 1):
        lip_pts = [(side * width * 0.43, math.cos(a) * radius * 0.575, math.sin(a) * radius * 0.575)
                   for a in [i / 28 * math.tau for i in range(28)]]
        make_tube("RimGoldLip", lip_pts, radius * 0.050, mats["gold"], parent=wg, radial_segs=8, closed=True)

    # 8 Forged Gold Spokes (4 paired V-spokes for hypercar motorsport look!)
    for k in range(8):
        ang = (k / 8) * math.tau + (0.08 if k % 2 == 0 else -0.08)
        bm_sp = bmesh.new()
        bmesh.ops.create_cube(bm_sp, size=1.0)
        bmesh.ops.scale(bm_sp, vec=(width * 0.84, radius * 0.54, radius * 0.068), verts=bm_sp.verts)
        bmesh.ops.translate(bm_sp, vec=(0, radius * 0.28, 0), verts=bm_sp.verts)
        bmesh.ops.rotate(bm_sp, cent=(0, 0, 0), matrix=Matrix.Rotation(ang, 3, "X"), verts=bm_sp.verts)
        link_mesh("RimSpoke", bm_sp, mats["gold"], parent=wg, smooth=True, bevel=0.008)

    # Crimson-gold center-lock hex nut
    bm_hub = bmesh.new()
    bmesh.ops.create_cone(bm_hub, cap_ends=True, segments=6, radius1=radius * 0.18, radius2=radius * 0.13, depth=width * 0.94)
    bmesh.ops.rotate(bm_hub, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, "Y"), verts=bm_hub.verts)
    link_mesh("RimHub", bm_hub, mats["crimson"], parent=wg, smooth=False)
    return wg


def build_roket_wheel(name, radius, width, mats, parent, side_sign):
    """5-Blade Aerospace Titanium Turbine Wheel with recessed glowing electric-cyan rim ring!"""
    wg = make_empty(name, parent=parent)
    build_tire_mesh(wg, radius, width, mats["tire"])

    bm_bar = bmesh.new()
    bmesh.ops.create_cone(bm_bar, cap_ends=False, segments=26, radius1=radius * 0.57, radius2=radius * 0.57, depth=width * 0.80)
    bmesh.ops.rotate(bm_bar, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, "Y"), verts=bm_bar.verts)
    link_mesh("RimBarrel", bm_bar, mats["frame"], parent=wg, smooth=True)

    bm_bk = bmesh.new()
    bmesh.ops.create_cone(bm_bk, cap_ends=True, segments=22, radius1=radius * 0.54, radius2=radius * 0.54, depth=width * 0.14)
    bmesh.ops.rotate(bm_bk, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, "Y"), verts=bm_bk.verts)
    link_mesh("RimBackplate", bm_bk, mats["carbon"], parent=wg, smooth=True)

    # Titanium outer lips + glowing electric-cyan recessed accent ring on outer face!
    for side in (-1, 1):
        lip_pts = [(side * width * 0.43, math.cos(a) * radius * 0.575, math.sin(a) * radius * 0.575)
                   for a in [i / 28 * math.tau for i in range(28)]]
        make_tube("RimTitLip", lip_pts, radius * 0.048, mats["titanium"], parent=wg, radial_segs=8, closed=True)

    glow_pts = [(side_sign * width * 0.45, math.cos(a) * radius * 0.51, math.sin(a) * radius * 0.51)
                for a in [i / 28 * math.tau for i in range(28)]]
    make_tube("RimGlowRing", glow_pts, radius * 0.028, mats["cyan_glow"], parent=wg, radial_segs=6, closed=True)

    # 5 Sculpted Cant-Angled Titanium Aero Turbine Blades!
    for k in range(5):
        ang = (k / 5) * math.tau
        bm_sp = bmesh.new()
        bmesh.ops.create_cube(bm_sp, size=1.0)
        bmesh.ops.scale(bm_sp, vec=(width * 0.78, radius * 0.50, radius * 0.135), verts=bm_sp.verts)
        bmesh.ops.rotate(bm_sp, cent=(0, 0, 0), matrix=Matrix.Rotation(0.26 * side_sign, 3, "Y"), verts=bm_sp.verts)
        bmesh.ops.translate(bm_sp, vec=(0, radius * 0.27, 0), verts=bm_sp.verts)
        bmesh.ops.rotate(bm_sp, cent=(0, 0, 0), matrix=Matrix.Rotation(ang, 3, "X"), verts=bm_sp.verts)
        link_mesh("RimTurbineBlade", bm_sp, mats["titanium"], parent=wg, smooth=True, bevel=0.008)

    # Cobalt aerospace center hub cone
    bm_hub = bmesh.new()
    bmesh.ops.create_cone(bm_hub, cap_ends=True, segments=12, radius1=radius * 0.20, radius2=radius * 0.11, depth=width * 0.94)
    bmesh.ops.rotate(bm_hub, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, "Y"), verts=bm_hub.verts)
    link_mesh("RimHub", bm_hub, mats["cobalt"], parent=wg, smooth=True)
    return wg


def build_shared_cockpit_and_steer(body_pivot, mats, accent_mat):
    """Exact driver seat + articulated steering wheel contract matching all 4 standalone characters!"""
    bm_sb = bmesh.new()
    bmesh.ops.create_cube(bm_sb, size=1.0)
    bmesh.ops.scale(bm_sb, vec=(0.82, 0.86, 0.14), verts=bm_sb.verts)
    link_mesh("CockpitSeat", bm_sb, mats["carbon"], parent=body_pivot, loc=(0, -0.06, 0.42), bevel=0.03)
    for side in (-1, 1):
        bm_bol = bmesh.new()
        bmesh.ops.create_cube(bm_bol, size=1.0)
        bmesh.ops.scale(bm_bol, vec=(0.12, 0.76, 0.24), verts=bm_bol.verts)
        link_mesh("SeatBolster", bm_bol, mats["carbon"], parent=body_pivot,
                  loc=(side * 0.42, -0.08, 0.54), rot=(0, side * 0.15, 0), bevel=0.03)
        # Accent stitched bolster trim strip
        bm_tr = bmesh.new()
        bmesh.ops.create_cube(bm_tr, size=1.0)
        bmesh.ops.scale(bm_tr, vec=(0.03, 0.62, 0.04), verts=bm_tr.verts)
        link_mesh("SeatTrim", bm_tr, accent_mat, parent=body_pivot,
                  loc=(side * 0.46, -0.08, 0.64), rot=(0, side * 0.15, 0), bevel=0.008)
    bm_bk = bmesh.new()
    bmesh.ops.create_cube(bm_bk, size=1.0)
    bmesh.ops.scale(bm_bk, vec=(0.74, 0.11, 0.34), verts=bm_bk.verts)
    link_mesh("SeatBack", bm_bk, mats["carbon"], parent=body_pivot, loc=(0, -0.58, 0.58), rot=(0.24, 0, 0), bevel=0.03)

    wheel_center = (0.0, 0.50, 0.96)
    make_tube("SteerColumn", [(0, 0.86, 0.58), wheel_center], 0.038, mats["frame"], parent=body_pivot, radial_segs=10)
    sw_tilt = make_empty("SteerWheelTilt", parent=body_pivot, loc=wheel_center, rot=(-0.74, 0, 0))
    sw_spin = make_empty("SteerWheelSpin", parent=sw_tilt, loc=(0, 0, 0))
    sw_pts = [(math.cos(a) * 0.22, 0.0, math.sin(a) * 0.22) for a in [i / 20 * math.tau for i in range(20)]]
    make_tube("SteerWheelRim", sw_pts, 0.028, mats["carbon"], parent=sw_spin, radial_segs=8, closed=True)
    for a in (0.0, math.pi, -math.pi * 0.5):
        p_end = (math.cos(a) * 0.21, 0.0, math.sin(a) * 0.21)
        make_tube("SteerSpoke", [(0, 0, 0), p_end], 0.020, mats["silver"], parent=sw_spin, radial_segs=6)
    bm_mk = bmesh.new()
    bmesh.ops.create_cube(bm_mk, size=1.0)
    bmesh.ops.scale(bm_mk, vec=(0.06, 0.06, 0.06), verts=bm_mk.verts)
    link_mesh("SteerMarker", bm_mk, accent_mat, parent=sw_spin, loc=(0.0, 0.0, 0.22), bevel=0.01)
    return sw_spin


# ======================================================================================
# SPECIAL VEHICLE 1: NAGA EMAS V8 (kart_naga.glb)
# ======================================================================================

def build_kart_naga():
    clear_scene()
    mats = {
        "obsidian": make_mat("NagaObsidianMat", (0.08, 0.09, 0.12), metallic=0.28, roughness=0.22, coat=0.72),
        "gold": make_mat("NagaGoldMat", (0.94, 0.72, 0.18), metallic=0.92, roughness=0.20, coat=0.55),
        "crimson": make_mat("NagaCrimsonMat", (0.78, 0.10, 0.08), metallic=0.32, roughness=0.26, coat=0.60),
        "nose_livery": make_mat("NagaNoseMat", (1, 1, 1), metallic=0.20, roughness=0.22, coat=0.70,
                                tex_path=os.path.join(TEX_DIR, "nose_naga.png")),
        "carbon": make_mat("CarbonMat", (0.11, 0.12, 0.15), metallic=0.18, roughness=0.50),
        "frame": make_mat("FrameMat", (0.15, 0.17, 0.21), metallic=0.64, roughness=0.36),
        "chrome": make_mat("ChromeMat", (0.88, 0.90, 0.94), metallic=0.92, roughness=0.14),
        "silver": make_mat("SilverMat", (0.76, 0.79, 0.84), metallic=0.82, roughness=0.24),
        "tire": make_mat("TireMat", (1, 1, 1), metallic=0.02, roughness=0.86,
                         tex_path=os.path.join(TEX_DIR, "tire_albedo.png"),
                         rough_path=os.path.join(TEX_DIR, "tire_rough.png")),
        "drl_gold": make_mat("NagaDRLMat", (1.0, 0.84, 0.34), roughness=0.08,
                             emission=(1.0, 0.76, 0.18), emission_strength=2.6),
        "taillight": make_mat("NagaTailMat", (0.98, 0.14, 0.08), roughness=0.14,
                              emission=(1.0, 0.18, 0.08), emission_strength=2.4),
        "flame": make_mat("FlameMat", (1.0, 0.62, 0.04), roughness=0.18,
                          emission=(1.0, 0.62, 0.04), emission_strength=3.4, alpha=0.90),
    }

    root = make_empty("KartNaga")
    body_pivot = make_empty("KartBodyPivot", parent=root)

    # 1. Forged Carbon Belly Pan + Rear 4-Fin Venturi Diffuser + Gold Spaceframe Rails!
    bm_pan = bmesh.new()
    pan_pts = [
        (-0.68, -1.62), (0.68, -1.62), (0.78, -0.52), (0.76, 0.58),
        (0.48, 1.48), (0.30, 1.88), (-0.30, 1.88), (-0.48, 1.48),
        (-0.76, 0.58), (-0.78, -0.52),
    ]
    bot_v = [bm_pan.verts.new((x, y, 0.23)) for x, y in pan_pts]
    top_v = [bm_pan.verts.new((x, y, 0.31)) for x, y in pan_pts]
    bm_pan.faces.new(list(reversed(bot_v)))
    bm_pan.faces.new(top_v)
    for i in range(len(pan_pts)):
        inext = (i + 1) % len(pan_pts)
        bm_pan.faces.new((bot_v[i], bot_v[inext], top_v[inext], top_v[i]))
    link_mesh("FloorPan", bm_pan, mats["carbon"], parent=body_pivot, smooth=False, bevel=0.015)

    # Rear Venturi Diffuser box + 4 sculpted vertical carbon strakes with gold bottom lips
    bm_dif = bmesh.new()
    bmesh.ops.create_cube(bm_dif, size=1.0)
    bmesh.ops.scale(bm_dif, vec=(1.36, 0.42, 0.20), verts=bm_dif.verts)
    link_mesh("RearDiffuser", bm_dif, mats["carbon"], parent=body_pivot, loc=(0, -1.52, 0.34), rot=(0.14, 0, 0), bevel=0.015)
    for dx in (-0.48, -0.18, 0.18, 0.48):
        bm_fn = bmesh.new()
        bmesh.ops.create_cube(bm_fn, size=1.0)
        bmesh.ops.scale(bm_fn, vec=(0.036, 0.44, 0.20), verts=bm_fn.verts)
        link_mesh("DiffuserFin", bm_fn, mats["gold"], parent=body_pivot, loc=(dx, -1.56, 0.31), bevel=0.008)

    # Exposed gold-anodized tubular spaceframe rails + axles
    for side in (-1, 1):
        rail = [
            (side * 0.34, 1.84, 0.30), (side * 0.50, 1.28, 0.31),
            (side * 0.72, 0.56, 0.32), (side * 0.74, -0.58, 0.32),
            (side * 0.64, -1.42, 0.35),
        ]
        make_tube("ChassisFrame", rail, 0.044, mats["gold"], parent=body_pivot, radial_segs=10)
    make_tube("RearAxle", [(-1.22, -1.04, 0.49), (1.22, -1.04, 0.49)], 0.046, mats["silver"], parent=body_pivot, radial_segs=12)
    make_tube("FrontAxleBeam", [(-0.88, 0.98, 0.34), (0.88, 0.98, 0.34)], 0.042, mats["frame"], parent=body_pivot, radial_segs=10)

    # 2. Sculpted Long Hypercar Aero Nosecone (UV-mapped with nose_naga.png -> ★ 99 upright from front!)
    bm_nose = bmesh.new()
    nose_stations = [
        (2.02, 0.24, 0.31, 0.40, 0.00),
        (1.74, 0.44, 0.29, 0.51, 0.19),
        (1.32, 0.56, 0.29, 0.66, 0.48),
        (0.88, 0.52, 0.31, 0.81, 0.77),
        (0.56, 0.38, 0.46, 0.92, 1.00),
    ]
    n_rings = []
    for y, w, zb, zt, v_uv in nose_stations:
        pts = [
            (-w * 0.92, y, zb, 0.94),
            (-w * 1.00, y, zb + (zt - zb) * 0.46, 0.84),
            (-w * 0.68, y, zt * 0.97, 0.70),
            (0.0,       y, zt * 1.01, 0.50),
            (w * 0.68,  y, zt * 0.97, 0.30),
            (w * 1.00,  y, zb + (zt - zb) * 0.46, 0.16),
            (w * 0.92,  y, zb, 0.06),
        ]
        n_rings.append(([bm_nose.verts.new((px, py, pz)) for px, py, pz, _ in pts], [u for _, _, _, u in pts], v_uv))
    bm_nose.verts.ensure_lookup_table()
    uv_n = bm_nose.loops.layers.uv.new("UVMap")
    for i in range(len(n_rings) - 1):
        r0, u0s, v0 = n_rings[i]
        r1, u1s, v1 = n_rings[i + 1]
        for j in range(len(r0) - 1):
            f = bm_nose.faces.new((r0[j], r0[j + 1], r1[j + 1], r1[j]))
            f.loops[0][uv_n].uv = (u0s[j], v0)
            f.loops[1][uv_n].uv = (u0s[j + 1], v0)
            f.loops[2][uv_n].uv = (u1s[j + 1], v1)
            f.loops[3][uv_n].uv = (u1s[j], v1)
        bm_nose.faces.new((r0[-1], r0[0], r1[0], r1[-1]))
    bm_nose.faces.new(list(reversed(n_rings[0][0])))
    bm_nose.faces.new(n_rings[-1][0])
    link_mesh("KartNoseLivery", bm_nose, mats["nose_livery"], parent=body_pivot, smooth=True, subsurf=1)

    # Aggressive Multi-Plane Carbon & 24K Gold Hypercar Front Splitter Wing + Swept Endplates + Fang DRLs!
    bm_fw = bmesh.new()
    bmesh.ops.create_cube(bm_fw, size=1.0)
    bmesh.ops.scale(bm_fw, vec=(1.94, 0.32, 0.048), verts=bm_fw.verts)
    link_mesh("FrontSplitterMain", bm_fw, mats["carbon"], parent=body_pivot, loc=(0, 1.94, 0.25), rot=(-0.06, 0, 0), bevel=0.012)
    bm_fgl = bmesh.new()
    bmesh.ops.create_cube(bm_fgl, size=1.0)
    bmesh.ops.scale(bm_fgl, vec=(1.92, 0.06, 0.026), verts=bm_fgl.verts)
    link_mesh("FrontSplitterGoldLip", bm_fgl, mats["gold"], parent=body_pivot, loc=(0, 2.09, 0.24), bevel=0.006)
    for side in (-1, 1):
        # Solid nose-to-splitter pylons (zero floating!)
        bm_py = bmesh.new()
        bmesh.ops.create_cube(bm_py, size=1.0)
        bmesh.ops.scale(bm_py, vec=(0.05, 0.24, 0.14), verts=bm_py.verts)
        link_mesh("FrontWingPylon", bm_py, mats["gold"], parent=body_pivot, loc=(side * 0.26, 1.88, 0.31), bevel=0.008)
        # Swept front wing endplates with gold crest lip
        bm_fe = bmesh.new()
        bmesh.ops.create_cube(bm_fe, size=1.0)
        bmesh.ops.scale(bm_fe, vec=(0.055, 0.42, 0.22), verts=bm_fe.verts)
        link_mesh("FrontWingEndplate", bm_fe, mats["obsidian"], parent=body_pivot,
                  loc=(side * 0.96, 1.90, 0.34), rot=(-0.10, 0, 0), bevel=0.012)
        bm_ft = bmesh.new()
        bmesh.ops.create_cube(bm_ft, size=1.0)
        bmesh.ops.scale(bm_ft, vec=(0.062, 0.40, 0.045), verts=bm_ft.verts)
        link_mesh("FrontWingEndGold", bm_ft, mats["gold"], parent=body_pivot,
                  loc=(side * 0.96, 1.90, 0.45), rot=(-0.10, 0, 0), bevel=0.008)
        # Upper front aero diveplane flap anchored cleanly from nose cheek to endplate!
        bm_dp = bmesh.new()
        bmesh.ops.create_cube(bm_dp, size=1.0)
        bmesh.ops.scale(bm_dp, vec=(0.74, 0.18, 0.034), verts=bm_dp.verts)
        link_mesh("FrontWingFlap", bm_dp, mats["gold"], parent=body_pivot,
                  loc=(side * 0.59, 1.86, 0.35), rot=(-0.18, 0, side * 0.05), bevel=0.008)
        # Sleek Flush Amber-Gold Dragon Fang LED Headlight Blades recessed cleanly into nose cheeks!
        bm_hb = bmesh.new()
        bmesh.ops.create_cube(bm_hb, size=1.0)
        bmesh.ops.scale(bm_hb, vec=(0.10, 0.30, 0.064), verts=bm_hb.verts)
        link_mesh("HeadlightHousing", bm_hb, mats["frame"], parent=body_pivot,
                  loc=(side * 0.435, 1.50, 0.475), rot=(-0.22, side * 0.22, -side * 0.28), bevel=0.010)
        bm_hl = bmesh.new()
        bmesh.ops.create_cube(bm_hl, size=1.0)
        bmesh.ops.scale(bm_hl, vec=(0.075, 0.26, 0.036), verts=bm_hl.verts)
        link_mesh("HeadlightDRL", bm_hl, mats["drl_gold"], parent=body_pivot,
                  loc=(side * 0.452, 1.515, 0.488), rot=(-0.22, side * 0.22, -side * 0.28), bevel=0.006)

    # 3. Sculpted Obsidian Hypercar Sidepods + 3 Gold Gill Louvers + Double-Wishbone Suspension!
    for side in (-1, 1):
        bm_pod = bmesh.new()
        pod_st = [
            (-0.80, 0.64, 1.08, 0.28, 0.66),
            (-0.34, 0.66, 1.16, 0.27, 0.70),
            (0.24,  0.66, 1.14, 0.27, 0.65),
            (0.58,  0.64, 0.98, 0.29, 0.56),
        ]
        p_rings = []
        for y, xi, xo, zb, zt in pod_st:
            xm = (xi + xo) * 0.5
            pts = [
                (side * xi, y, zb),
                (side * xo, y, zb + 0.04),
                (side * (xo + 0.03), y, (zb + zt) * 0.52),
                (side * (xo - 0.03), y, zt),
                (side * (xm - 0.04), y, zt + 0.03),
                (side * xi, y, zt - 0.05),
            ]
            if side < 0:
                pts = list(reversed(pts))
            p_rings.append([bm_pod.verts.new(p) for p in pts])
        bm_pod.verts.ensure_lookup_table()
        for i in range(len(p_rings) - 1):
            for j in range(6):
                jn = (j + 1) % 6
                bm_pod.faces.new((p_rings[i][j], p_rings[i][jn], p_rings[i + 1][jn], p_rings[i + 1][j]))
        bm_pod.faces.new(list(reversed(p_rings[0])))
        bm_pod.faces.new(p_rings[-1])
        link_mesh("KartSidepod", bm_pod, mats["obsidian"], parent=body_pivot, smooth=True, subsurf=1)

        # Recessed carbon radiator intake + 3 brushed-gold dragon gill louver fins along flank!
        bm_in = bmesh.new()
        bmesh.ops.create_cube(bm_in, size=1.0)
        bmesh.ops.scale(bm_in, vec=(0.28, 0.09, 0.22), verts=bm_in.verts)
        link_mesh("RadiatorIntake", bm_in, mats["carbon"], parent=body_pivot, loc=(side * 0.85, 0.56, 0.44), bevel=0.01)

        bm_gstr = bmesh.new()
        bmesh.ops.create_cube(bm_gstr, size=1.0)
        bmesh.ops.scale(bm_gstr, vec=(0.04, 1.06, 0.055), verts=bm_gstr.verts)
        link_mesh("SidepodGoldTrim", bm_gstr, mats["gold"], parent=body_pivot, loc=(side * 1.155, -0.10, 0.36), bevel=0.01)

        for gi, gy in enumerate((-0.44, -0.14, 0.16)):
            bm_lv = bmesh.new()
            bmesh.ops.create_cube(bm_lv, size=1.0)
            bmesh.ops.scale(bm_lv, vec=(0.045, 0.18, 0.16), verts=bm_lv.verts)
            link_mesh(f"DragonGill_{gi}", bm_lv, mats["gold"], parent=body_pivot,
                      loc=(side * 1.15, gy, 0.51), rot=(0.24, 0, side * 0.18), bevel=0.008)

        # Carbon side-skirt floor winglet with crimson outer accent
        bm_sk = bmesh.new()
        bmesh.ops.create_cube(bm_sk, size=1.0)
        bmesh.ops.scale(bm_sk, vec=(0.18, 1.32, 0.045), verts=bm_sk.verts)
        link_mesh("SideSkirt", bm_sk, mats["carbon"], parent=body_pivot, loc=(side * 1.13, -0.10, 0.26), bevel=0.01)

        # Front double-wishbone suspension + gold coilovers + brake disc & gold caliper
        for z_arm in (0.33, 0.49):
            make_tube("Wishbone", [(side * 0.44, 0.82, z_arm), (side * 0.98, 0.98, z_arm - 0.02)], 0.026, mats["frame"], parent=body_pivot, radial_segs=8)
            make_tube("Wishbone", [(side * 0.44, 1.16, z_arm), (side * 0.98, 0.98, z_arm - 0.02)], 0.026, mats["frame"], parent=body_pivot, radial_segs=8)
        make_tube("ShockDamper", [(side * 0.48, 0.98, 0.64), (side * 0.86, 0.98, 0.36)], 0.022, mats["chrome"], parent=body_pivot, radial_segs=8)
        make_coil_spring("ShockSpring", (side * 0.54, 0.98, 0.60), (side * 0.80, 0.98, 0.40), 0.042, 0.012, 5, mats["gold"], parent=body_pivot)

        bm_d = bmesh.new()
        bmesh.ops.create_cone(bm_d, cap_ends=True, segments=22, radius1=0.19, radius2=0.19, depth=0.036)
        bmesh.ops.rotate(bm_d, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, "Y"), verts=bm_d.verts)
        link_mesh("BrakeDisc", bm_d, mats["silver"], parent=body_pivot, loc=(side * 0.96, 0.98, 0.40))
        bm_cal = bmesh.new()
        bmesh.ops.create_cube(bm_cal, size=1.0)
        bmesh.ops.scale(bm_cal, vec=(0.08, 0.13, 0.15), verts=bm_cal.verts)
        link_mesh("BrakeCaliper", bm_cal, mats["gold"], parent=body_pivot, loc=(side * 0.95, 0.87, 0.44), bevel=0.014)

        # Rear coilover shocks
        make_tube("ShockDamper", [(side * 0.56, -0.96, 0.82), (side * 0.86, -1.04, 0.48)], 0.024, mats["chrome"], parent=body_pivot, radial_segs=8)
        make_coil_spring("ShockSpring", (side * 0.60, -0.97, 0.77), (side * 0.82, -1.03, 0.52), 0.048, 0.014, 5, mats["gold"], parent=body_pivot)

    # 4. SHOWPIECE REAR SUPERCHARGED V8 HYPERCAR ENGINE (y = -1.06..-1.58 — huge 12cm clearance behind ALL drivers!)
    bm_blk = bmesh.new()
    bmesh.ops.create_cube(bm_blk, size=1.0)
    bmesh.ops.scale(bm_blk, vec=(0.56, 0.62, 0.42), verts=bm_blk.verts)
    link_mesh("V8Block", bm_blk, mats["frame"], parent=body_pivot, loc=(0, -1.26, 0.54), bevel=0.03)

    # Splayed V8 Left & Right Cylinder Banks (45-deg V-angle) + Gold Ribbed Valve Covers!
    for side in (-1, 1):
        bm_hd = bmesh.new()
        bmesh.ops.create_cube(bm_hd, size=1.0)
        bmesh.ops.scale(bm_hd, vec=(0.24, 0.58, 0.24), verts=bm_hd.verts)
        link_mesh("V8CylinderHead", bm_hd, mats["silver"], parent=body_pivot,
                  loc=(side * 0.25, -1.26, 0.72), rot=(0, side * 0.62, 0), bevel=0.022)
        bm_vc = bmesh.new()
        bmesh.ops.create_cube(bm_vc, size=1.0)
        bmesh.ops.scale(bm_vc, vec=(0.22, 0.54, 0.085), verts=bm_vc.verts)
        link_mesh("V8ValveCoverGold", bm_vc, mats["gold"], parent=body_pivot,
                  loc=(side * 0.31, -1.26, 0.81), rot=(0, side * 0.62, 0), bevel=0.018)

        # 4 Swooping Chrome Zoomie V8 Header Pipes per side merging into heavy-bore rear exhaust cannon!
        collector_pt = (side * 0.56, -1.56, 0.70)
        for hi, hy in enumerate((-1.08, -1.20, -1.32, -1.44)):
            h_pts = [
                (side * 0.32, hy, 0.70),
                (side * (0.50 + 0.02 * (hi % 2)), hy - 0.07, 0.74 - 0.02 * hi),
                collector_pt,
            ]
            make_tube(f"V8Header_{hi}", h_pts, 0.030, mats["chrome"], parent=body_pivot, radial_segs=8)

        # Heavy-bore rear chrome/gold-tipped exhaust cannon emerging cleanly from collector!
        ex_pts = [collector_pt, (side * 0.58, -1.72, 0.72), (side * 0.60, -1.90, 0.75)]
        make_tube("ExhaustPipe", ex_pts, lambda u: 0.072 + 0.036 * u, mats["chrome"], parent=body_pivot, radial_segs=14)
        make_tube("ExhaustGoldCollar", [(side * 0.596, -1.84, 0.74), (side * 0.602, -1.915, 0.753)],
                  0.114, mats["gold"], parent=body_pivot, radial_segs=14, cap=False)

        # Solar Gold-Orange Boost Flame Cone (ExhaustFlameL / ExhaustFlameR)
        fname = "ExhaustFlameL" if side < 0 else "ExhaustFlameR"
        bm_fl = bmesh.new()
        bmesh.ops.create_cone(bm_fl, cap_ends=False, segments=12, radius1=0.135, radius2=0.01, depth=0.95)
        bmesh.ops.rotate(bm_fl, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, "X"), verts=bm_fl.verts)
        link_mesh(fname, bm_fl, mats["flame"], parent=body_pivot, loc=(side * 0.60, -2.36, 0.75))

    # Central Chrome Roots Supercharger Blower + Ribbed Pulley + Triple Ruby Butterfly Scoop!
    bm_bl = bmesh.new()
    bmesh.ops.create_cube(bm_bl, size=1.0)
    bmesh.ops.scale(bm_bl, vec=(0.34, 0.48, 0.24), verts=bm_bl.verts)
    link_mesh("SuperchargerBody", bm_bl, mats["chrome"], parent=body_pivot, loc=(0, -1.26, 0.88), bevel=0.03)
    for ry in (-1.42, -1.34, -1.26, -1.18, -1.10):
        bm_rb = bmesh.new()
        bmesh.ops.create_cube(bm_rb, size=1.0)
        bmesh.ops.scale(bm_rb, vec=(0.38, 0.024, 0.22), verts=bm_rb.verts)
        link_mesh("BlowerRib", bm_rb, mats["silver"], parent=body_pivot, loc=(0, ry, 0.88))
    bm_pul = bmesh.new()
    bmesh.ops.create_cone(bm_pul, cap_ends=True, segments=16, radius1=0.085, radius2=0.085, depth=0.055)
    bmesh.ops.rotate(bm_pul, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, "X"), verts=bm_pul.verts)
    link_mesh("BlowerPulleyTop", bm_pul, mats["gold"], parent=body_pivot, loc=(0, -1.53, 0.88))
    bm_pul2 = bmesh.new()
    bmesh.ops.create_cone(bm_pul2, cap_ends=True, segments=16, radius1=0.095, radius2=0.095, depth=0.055)
    bmesh.ops.rotate(bm_pul2, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, "X"), verts=bm_pul2.verts)
    link_mesh("BlowerPulleyBot", bm_pul2, mats["gold"], parent=body_pivot, loc=(0, -1.53, 0.54))
    bm_belt = bmesh.new()
    bmesh.ops.create_cube(bm_belt, size=1.0)
    bmesh.ops.scale(bm_belt, vec=(0.15, 0.04, 0.36), verts=bm_belt.verts)
    link_mesh("BlowerBelt", bm_belt, mats["carbon"], parent=body_pivot, loc=(0, -1.53, 0.71), bevel=0.01)

    # Sculpted Chrome Triple-Barrel Bug-Catcher Intake Scoop atop Supercharger (clears ALL shells & katanas!)
    bm_sc = bmesh.new()
    bmesh.ops.create_cube(bm_sc, size=1.0)
    bmesh.ops.scale(bm_sc, vec=(0.42, 0.32, 0.14), verts=bm_sc.verts)
    link_mesh("BlowerScoop", bm_sc, mats["chrome"], parent=body_pivot, loc=(0, -1.26, 1.05), bevel=0.03)
    for bx in (-0.12, 0.0, 0.12):
        bm_br = bmesh.new()
        bmesh.ops.create_cone(bm_br, cap_ends=True, segments=14, radius1=0.052, radius2=0.052, depth=0.06)
        bmesh.ops.rotate(bm_br, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, "X"), verts=bm_br.verts)
        link_mesh("ThrottleBore", bm_br, mats["carbon"], parent=body_pivot, loc=(bx, -1.10, 1.05))
        bm_bt = bmesh.new()
        bmesh.ops.create_cone(bm_bt, cap_ends=True, segments=14, radius1=0.044, radius2=0.044, depth=0.016)
        bmesh.ops.rotate(bm_bt, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2 - 0.22, 3, "X"), verts=bm_bt.verts)
        link_mesh("ThrottleButterfly", bm_bt, mats["crimson"], parent=body_pivot, loc=(bx, -1.07, 1.05))

    # 5. Double-Element Swan-Neck Gold-Crested GT Wing (y = -1.62, z = 1.44 — cleanly bolted to rear subframe!)
    wing_z = 1.44
    bm_wing = bmesh.new()
    foil = [
        (0.24, 0.01), (0.14, 0.050), (0.0, 0.048), (-0.16, 0.022), (-0.26, -0.008),
        (-0.14, -0.012), (0.04, 0.005), (0.18, -0.004),
    ]
    w_left = [bm_wing.verts.new((-0.98, y, z)) for y, z in foil]
    w_mid = [bm_wing.verts.new((0.0, y, z + 0.032)) for y, z in foil]
    w_right = [bm_wing.verts.new((0.98, y, z)) for y, z in foil]
    for r0, r1 in ((w_left, w_mid), (w_mid, w_right)):
        for j in range(len(foil)):
            jn = (j + 1) % len(foil)
            bm_wing.faces.new((r0[j], r1[j], r1[jn], r0[jn]))
    bm_wing.faces.new(list(reversed(w_left)))
    bm_wing.faces.new(w_right)
    link_mesh("RearWingMain", bm_wing, mats["obsidian"], parent=body_pivot, loc=(0, -1.62, wing_z), rot=(-0.16, 0, 0), smooth=True)

    bm_flp = bmesh.new()
    bmesh.ops.create_cube(bm_flp, size=1.0)
    bmesh.ops.scale(bm_flp, vec=(1.92, 0.18, 0.036), verts=bm_flp.verts)
    link_mesh("RearWingGoldFlap", bm_flp, mats["gold"], parent=body_pivot, loc=(0, -1.73, wing_z + 0.14), rot=(-0.30, 0, 0), bevel=0.01)

    for side in (-1, 1):
        # Curved Swan-Neck Pylons rooted cleanly in rear carbon diffuser subframe (clearing V8 valve covers & headers!)
        sn_pts = [
            (side * 0.44, -1.58, 0.36),
            (side * 0.44, -1.60, 0.96),
            (side * 0.44, -1.52, 1.48),
            (side * 0.44, -1.62, 1.46),
        ]
        make_tube("SwanNeckStrut", sn_pts, 0.044, mats["gold"], parent=body_pivot, radial_segs=8)

        bm_ep = bmesh.new()
        bmesh.ops.create_cube(bm_ep, size=1.0)
        bmesh.ops.scale(bm_ep, vec=(0.055, 0.64, 0.44), verts=bm_ep.verts)
        link_mesh("WingEndplate", bm_ep, mats["obsidian"], parent=body_pivot, loc=(side * 0.99, -1.62, wing_z + 0.06), bevel=0.015)
        bm_eg = bmesh.new()
        bmesh.ops.create_cube(bm_eg, size=1.0)
        bmesh.ops.scale(bm_eg, vec=(0.064, 0.62, 0.06), verts=bm_eg.verts)
        link_mesh("WingEndGoldCrest", bm_eg, mats["gold"], parent=body_pivot, loc=(side * 0.99, -1.62, wing_z + 0.27), bevel=0.01)

    # Rear safety hoop + flush-mounted taillight housing + glowing crimson LED blade (ZERO floating gap!)
    rear_bar = [(-0.94, -1.40, 0.38), (-0.74, -1.74, 0.38), (0.74, -1.74, 0.38), (0.94, -1.40, 0.38)]
    make_tube("RearBumper", rear_bar, 0.046, mats["frame"], parent=body_pivot, radial_segs=10)
    bm_tlh = bmesh.new()
    bmesh.ops.create_cube(bm_tlh, size=1.0)
    bmesh.ops.scale(bm_tlh, vec=(1.12, 0.14, 0.13), verts=bm_tlh.verts)
    link_mesh("TaillightHousing", bm_tlh, mats["obsidian"], parent=body_pivot, loc=(0, -1.65, 0.42), bevel=0.016)
    bm_tl = bmesh.new()
    bmesh.ops.create_cube(bm_tl, size=1.0)
    bmesh.ops.scale(bm_tl, vec=(1.02, 0.05, 0.066), verts=bm_tl.verts)
    link_mesh("Taillight", bm_tl, mats["taillight"], parent=body_pivot, loc=(0, -1.71, 0.43), bevel=0.010)

    # 6. Cockpit Seat, Steering Wheel & Exact DriverSeatMount!
    sw_spin = build_shared_cockpit_and_steer(body_pivot, mats, mats["gold"])
    make_empty("DriverSeatMount", parent=body_pivot, loc=(0.0, -0.02, 0.50))

    # 7. Four Custom 8-Spoke Gold-Lip Forged Alloy Wheels!
    rf, rr, wf, wr = 0.40, 0.49, 0.38, 0.50
    steer_fl = make_empty("SteerFL", parent=root, loc=(-1.16, 0.98, rf))
    w_fl = build_naga_wheel("WheelFL", rf, wf, mats, steer_fl)
    steer_fr = make_empty("SteerFR", parent=root, loc=(1.16, 0.98, rf))
    w_fr = build_naga_wheel("WheelFR", rf, wf, mats, steer_fr)
    w_rl = build_naga_wheel("WheelRL", rr, wr, mats, root)
    w_rl.location = (-1.22, -1.04, rr)
    w_rr = build_naga_wheel("WheelRR", rr, wr, mats, root)
    w_rr.location = (1.22, -1.04, rr)

    # 8. Low-Draw-Call Vertex-Color Batching per Pivot (preserving textured nose, tires, emissive DRL/taillight/flames!)
    vcol_gloss = make_vcol_mat("NagaVColGloss", metallic=0.28, roughness=0.20)
    vcol_metal = make_vcol_mat("NagaVColMetal", metallic=0.88, roughness=0.18)
    vcol_matte = make_vcol_mat("NagaVColMatte", metallic=0.16, roughness=0.46)

    is_gloss = lambda o, m: m.name in ("NagaObsidianMat", "NagaCrimsonMat")
    is_metal = lambda o, m: m.name in ("NagaGoldMat", "ChromeMat", "SilverMat")
    is_matte = lambda o, m: not is_gloss(o, m) and not is_metal(o, m)

    skip_body = ("ExhaustFlameL", "ExhaustFlameR", "DriverSeatMount", "SteerWheelTilt")
    join_solid_children_vcol(body_pivot, vcol_gloss, "KartChassis_Gloss", skip_names=skip_body, direct_only=True, predicate=is_gloss)
    join_solid_children_vcol(body_pivot, vcol_metal, "KartBody_GoldChrome", skip_names=skip_body, direct_only=True, predicate=is_metal)
    join_solid_children_vcol(body_pivot, vcol_matte, "KartBody_CarbonFrame", skip_names=skip_body, direct_only=True, predicate=is_matte)
    join_children_by_material(body_pivot, skip_names=skip_body, direct_only=True)

    join_solid_children_vcol(sw_spin, vcol_matte, "SteerWheel_Merged", direct_only=True)
    for w_obj in (w_fl, w_fr, w_rl, w_rr):
        join_solid_children_vcol(w_obj, vcol_metal, f"RimMesh_{w_obj.name}", direct_only=False)

    out_path = os.path.join(OUT_DIR, "kart_naga.glb")
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
    )
    print(f"Exported SPECIAL VEHICLE kart_naga.glb ({os.path.getsize(out_path)/1024:.1f} KB)", flush=True)


# ======================================================================================
# SPECIAL VEHICLE 2: NOVA JET X (kart_roket.glb)
# ======================================================================================

def build_kart_roket():
    clear_scene()
    mats = {
        "pearl": make_mat("RoketPearlMat", (0.86, 0.90, 0.95), metallic=0.24, roughness=0.20, coat=0.72),
        "cobalt": make_mat("RoketCobaltMat", (0.09, 0.28, 0.72), metallic=0.36, roughness=0.22, coat=0.68),
        "titanium": make_mat("RoketTitaniumMat", (0.72, 0.78, 0.86), metallic=0.88, roughness=0.20),
        "nozzle": make_mat("RoketNozzleMat", (0.20, 0.23, 0.29), metallic=0.84, roughness=0.30),
        "nose_livery": make_mat("RoketNoseMat", (1, 1, 1), metallic=0.18, roughness=0.22, coat=0.72,
                                tex_path=os.path.join(TEX_DIR, "nose_roket.png")),
        "carbon": make_mat("CarbonMat", (0.11, 0.13, 0.17), metallic=0.18, roughness=0.48),
        "frame": make_mat("FrameMat", (0.16, 0.20, 0.28), metallic=0.64, roughness=0.34),
        "chrome": make_mat("ChromeMat", (0.86, 0.90, 0.96), metallic=0.92, roughness=0.14),
        "silver": make_mat("SilverMat", (0.78, 0.82, 0.88), metallic=0.82, roughness=0.22),
        "tire": make_mat("TireMat", (1, 1, 1), metallic=0.02, roughness=0.86,
                         tex_path=os.path.join(TEX_DIR, "tire_albedo.png"),
                         rough_path=os.path.join(TEX_DIR, "tire_rough.png")),
        "cyan_glow": make_mat("RoketCyanGlowMat", (0.14, 0.92, 1.0), roughness=0.10,
                              emission=(0.06, 0.88, 1.0), emission_strength=2.8),
        "flame": make_mat("FlameMat", (0.08, 0.90, 1.0), roughness=0.16,
                          emission=(0.08, 0.90, 1.0), emission_strength=3.6, alpha=0.90),
    }

    root = make_empty("KartRoket")
    body_pivot = make_empty("KartBodyPivot", parent=root)

    # 1. Aerospace Carbon Belly Pan + Cobalt Tubular Chassis + Propulsion Rear Subframe!
    bm_pan = bmesh.new()
    pan_pts = [
        (-0.68, -1.56), (0.68, -1.56), (0.78, -0.52), (0.76, 0.56),
        (0.46, 1.48), (0.26, 1.92), (-0.26, 1.92), (-0.46, 1.48),
        (-0.76, 0.56), (-0.78, -0.52),
    ]
    bot_v = [bm_pan.verts.new((x, y, 0.23)) for x, y in pan_pts]
    top_v = [bm_pan.verts.new((x, y, 0.31)) for x, y in pan_pts]
    bm_pan.faces.new(list(reversed(bot_v)))
    bm_pan.faces.new(top_v)
    for i in range(len(pan_pts)):
        inext = (i + 1) % len(pan_pts)
        bm_pan.faces.new((bot_v[i], bot_v[inext], top_v[inext], top_v[i]))
    link_mesh("FloorPan", bm_pan, mats["carbon"], parent=body_pivot, smooth=False, bevel=0.015)

    for side in (-1, 1):
        rail = [
            (side * 0.30, 1.88, 0.30), (side * 0.48, 1.28, 0.31),
            (side * 0.72, 0.56, 0.32), (side * 0.74, -0.58, 0.32),
            (side * 0.62, -1.48, 0.36),
        ]
        make_tube("ChassisFrame", rail, 0.042, mats["cobalt"], parent=body_pivot, radial_segs=10)
    make_tube("RearAxle", [(-1.22, -1.04, 0.49), (1.22, -1.04, 0.49)], 0.046, mats["titanium"], parent=body_pivot, radial_segs=12)
    make_tube("FrontAxleBeam", [(-0.88, 0.98, 0.34), (0.88, 0.98, 0.34)], 0.042, mats["frame"], parent=body_pivot, radial_segs=10)

    # 2. Supersonic Starfighter Delta-Fuselage Nosecone (UV-mapped with nose_roket.png -> X-01 upright!)
    bm_nose = bmesh.new()
    nose_stations = [
        (2.08, 0.16, 0.33, 0.40, 0.00),
        (1.78, 0.38, 0.30, 0.51, 0.20),
        (1.34, 0.54, 0.29, 0.67, 0.49),
        (0.88, 0.50, 0.31, 0.82, 0.78),
        (0.56, 0.38, 0.46, 0.92, 1.00),
    ]
    n_rings = []
    for y, w, zb, zt, v_uv in nose_stations:
        pts = [
            (-w * 0.90, y, zb, 0.94),
            (-w * 1.00, y, zb + (zt - zb) * 0.44, 0.84),
            (-w * 0.66, y, zt * 0.97, 0.70),
            (0.0,       y, zt * 1.02, 0.50),
            (w * 0.66,  y, zt * 0.97, 0.30),
            (w * 1.00,  y, zb + (zt - zb) * 0.44, 0.16),
            (w * 0.90,  y, zb, 0.06),
        ]
        n_rings.append(([bm_nose.verts.new((px, py, pz)) for px, py, pz, _ in pts], [u for _, _, _, u in pts], v_uv))
    bm_nose.verts.ensure_lookup_table()
    uv_n = bm_nose.loops.layers.uv.new("UVMap")
    for i in range(len(n_rings) - 1):
        r0, u0s, v0 = n_rings[i]
        r1, u1s, v1 = n_rings[i + 1]
        for j in range(len(r0) - 1):
            f = bm_nose.faces.new((r0[j], r0[j + 1], r1[j + 1], r1[j]))
            f.loops[0][uv_n].uv = (u0s[j], v0)
            f.loops[1][uv_n].uv = (u0s[j + 1], v0)
            f.loops[2][uv_n].uv = (u1s[j + 1], v1)
            f.loops[3][uv_n].uv = (u1s[j], v1)
        bm_nose.faces.new((r0[-1], r0[0], r1[0], r1[-1]))
    bm_nose.faces.new(list(reversed(n_rings[0][0])))
    bm_nose.faces.new(n_rings[-1][0])
    link_mesh("KartNoseLivery", bm_nose, mats["nose_livery"], parent=body_pivot, smooth=True, subsurf=1)

    # Recessed Chin Ram-Air Intake Scoop + Cyan Plasma Core + Swept Forward Canard Winglets!
    bm_chin = bmesh.new()
    bmesh.ops.create_cube(bm_chin, size=1.0)
    bmesh.ops.scale(bm_chin, vec=(0.66, 0.28, 0.12), verts=bm_chin.verts)
    link_mesh("NoseChinScoop", bm_chin, mats["carbon"], parent=body_pivot, loc=(0, 1.88, 0.27), bevel=0.015)
    bm_cg = bmesh.new()
    bmesh.ops.create_cube(bm_cg, size=1.0)
    bmesh.ops.scale(bm_cg, vec=(0.54, 0.05, 0.045), verts=bm_cg.verts)
    link_mesh("NoseChinGlow", bm_cg, mats["cyan_glow"], parent=body_pivot, loc=(0, 2.02, 0.27), bevel=0.008)

    for side in (-1, 1):
        # Swept forward starfighter canard winglet (y=1.54..1.90 — 100% clear of turning front wheels at y=0.56..1.40!)
        bm_can = bmesh.new()
        can_pts_b = [
            (side * 0.24, 1.88, 0.34), (side * 0.86, 1.62, 0.37),
            (side * 0.82, 1.48, 0.38), (side * 0.36, 1.56, 0.34),
        ]
        can_pts_t = [(x, y, z + 0.045) for x, y, z in can_pts_b]
        if side < 0:
            can_pts_b = list(reversed(can_pts_b))
            can_pts_t = list(reversed(can_pts_t))
        vb = [bm_can.verts.new(p) for p in can_pts_b]
        vt = [bm_can.verts.new(p) for p in can_pts_t]
        bm_can.faces.new(list(reversed(vb)))
        bm_can.faces.new(vt)
        for j in range(4):
            jn = (j + 1) % 4
            bm_can.faces.new((vb[j], vb[jn], vt[jn], vt[j]))
        link_mesh("CanardWing", bm_can, mats["cobalt"], parent=body_pivot, smooth=False, bevel=0.008)

        # Glowing cyan canard tip fin
        bm_ct = bmesh.new()
        bmesh.ops.create_cube(bm_ct, size=1.0)
        bmesh.ops.scale(bm_ct, vec=(0.045, 0.20, 0.14), verts=bm_ct.verts)
        link_mesh("CanardTipFin", bm_ct, mats["pearl"], parent=body_pivot, loc=(side * 0.86, 1.56, 0.42), bevel=0.008)
        bm_cl = bmesh.new()
        bmesh.ops.create_cube(bm_cl, size=1.0)
        bmesh.ops.scale(bm_cl, vec=(0.052, 0.16, 0.03), verts=bm_cl.verts)
        link_mesh("CanardNavGlow", bm_cl, mats["cyan_glow"], parent=body_pivot, loc=(side * 0.86, 1.56, 0.48), bevel=0.005)

        # Flush wrap-around Electric-Cyan Headlight Blades recessed cleanly into nose shoulders!
        bm_hb = bmesh.new()
        bmesh.ops.create_cube(bm_hb, size=1.0)
        bmesh.ops.scale(bm_hb, vec=(0.095, 0.32, 0.062), verts=bm_hb.verts)
        link_mesh("HeadlightHousing", bm_hb, mats["frame"], parent=body_pivot,
                  loc=(side * 0.425, 1.48, 0.485), rot=(-0.22, side * 0.22, -side * 0.26), bevel=0.010)
        bm_hl = bmesh.new()
        bmesh.ops.create_cube(bm_hl, size=1.0)
        bmesh.ops.scale(bm_hl, vec=(0.072, 0.28, 0.036), verts=bm_hl.verts)
        link_mesh("HeadlightPlasma", bm_hl, mats["cyan_glow"], parent=body_pivot,
                  loc=(side * 0.442, 1.495, 0.498), rot=(-0.22, side * 0.22, -side * 0.26), bevel=0.006)

    # 3. Sculpted Swept Delta-Wing Pearl-Titanium Sidepods + Glowing Cyan Energy Rails + Suspension!
    for side in (-1, 1):
        bm_pod = bmesh.new()
        pod_st = [
            (-0.82, 0.64, 1.12, 0.28, 0.64),
            (-0.34, 0.66, 1.16, 0.27, 0.68),
            (0.24,  0.66, 1.08, 0.27, 0.62),
            (0.56,  0.64, 0.90, 0.29, 0.54),
        ]
        p_rings = []
        for y, xi, xo, zb, zt in pod_st:
            xm = (xi + xo) * 0.5
            pts = [
                (side * xi, y, zb),
                (side * xo, y, zb + 0.03),
                (side * (xo + 0.04), y, (zb + zt) * 0.48),
                (side * (xo - 0.04), y, zt),
                (side * (xm - 0.04), y, zt + 0.03),
                (side * xi, y, zt - 0.05),
            ]
            if side < 0:
                pts = list(reversed(pts))
            p_rings.append([bm_pod.verts.new(p) for p in pts])
        bm_pod.verts.ensure_lookup_table()
        for i in range(len(p_rings) - 1):
            for j in range(6):
                jn = (j + 1) % 6
                bm_pod.faces.new((p_rings[i][j], p_rings[i][jn], p_rings[i + 1][jn], p_rings[i + 1][j]))
        bm_pod.faces.new(list(reversed(p_rings[0])))
        bm_pod.faces.new(p_rings[-1])
        link_mesh("KartSidepod", bm_pod, mats["pearl"], parent=body_pivot, smooth=True, subsurf=1)

        # Cobalt upper delta aero deck tucked 100% flush onto top of pearl sidepod (zero overhanging corners!)
        bm_dk = bmesh.new()
        bmesh.ops.create_cube(bm_dk, size=1.0)
        bmesh.ops.scale(bm_dk, vec=(0.20, 0.94, 0.046), verts=bm_dk.verts)
        link_mesh("SidepodCobaltDeck", bm_dk, mats["cobalt"], parent=body_pivot, loc=(side * 0.87, -0.22, 0.665), bevel=0.012)

        # Continuous glowing cyan rail contouring snugly along outer pearl sidepod curvature!
        rail_pts = [(side * 0.93, 0.46, 0.45), (side * 1.135, 0.14, 0.475), (side * 1.155, -0.36, 0.475), (side * 1.07, -0.72, 0.475)]
        make_tube("SidepodPlasmaRail", rail_pts, 0.022, mats["cyan_glow"], parent=body_pivot, radial_segs=8)

        # Recessed aerospace intake duct + carbon floor strake
        bm_in = bmesh.new()
        bmesh.ops.create_cube(bm_in, size=1.0)
        bmesh.ops.scale(bm_in, vec=(0.24, 0.09, 0.20), verts=bm_in.verts)
        link_mesh("JetSideIntake", bm_in, mats["carbon"], parent=body_pivot, loc=(side * 0.80, 0.54, 0.43), bevel=0.01)

        bm_sk = bmesh.new()
        bmesh.ops.create_cube(bm_sk, size=1.0)
        bmesh.ops.scale(bm_sk, vec=(0.18, 1.32, 0.042), verts=bm_sk.verts)
        link_mesh("SideSkirt", bm_sk, mats["carbon"], parent=body_pivot, loc=(side * 1.13, -0.12, 0.26), bevel=0.01)

        # Suspension + cyan coilover shocks + drilled brake rotors & cobalt calipers
        for z_arm in (0.33, 0.49):
            make_tube("Wishbone", [(side * 0.44, 0.82, z_arm), (side * 0.98, 0.98, z_arm - 0.02)], 0.026, mats["frame"], parent=body_pivot, radial_segs=8)
            make_tube("Wishbone", [(side * 0.44, 1.16, z_arm), (side * 0.98, 0.98, z_arm - 0.02)], 0.026, mats["frame"], parent=body_pivot, radial_segs=8)
        make_tube("ShockDamper", [(side * 0.48, 0.98, 0.64), (side * 0.86, 0.98, 0.36)], 0.022, mats["chrome"], parent=body_pivot, radial_segs=8)
        make_coil_spring("ShockSpring", (side * 0.54, 0.98, 0.60), (side * 0.80, 0.98, 0.40), 0.042, 0.012, 5, mats["cobalt"], parent=body_pivot)

        bm_d = bmesh.new()
        bmesh.ops.create_cone(bm_d, cap_ends=True, segments=22, radius1=0.19, radius2=0.19, depth=0.036)
        bmesh.ops.rotate(bm_d, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, "Y"), verts=bm_d.verts)
        link_mesh("BrakeDisc", bm_d, mats["silver"], parent=body_pivot, loc=(side * 0.96, 0.98, 0.40))
        bm_cal = bmesh.new()
        bmesh.ops.create_cube(bm_cal, size=1.0)
        bmesh.ops.scale(bm_cal, vec=(0.08, 0.13, 0.15), verts=bm_cal.verts)
        link_mesh("BrakeCaliper", bm_cal, mats["cobalt"], parent=body_pivot, loc=(side * 0.95, 0.87, 0.44), bevel=0.014)

        # Rear coilover shocks routed cleanly in wheel-well gap outboard of turbojet nacelles (x=0.73..0.94, zero intake overlap!)
        make_tube("ShockDamper", [(side * 0.74, -0.98, 0.62), (side * 0.94, -1.04, 0.44)], 0.022, mats["chrome"], parent=body_pivot, radial_segs=8)
        make_coil_spring("ShockSpring", (side * 0.76, -0.99, 0.60), (side * 0.91, -1.03, 0.47), 0.040, 0.012, 4, mats["cobalt"], parent=body_pivot)

    # 4. SHOWPIECE TWIN REAR AEROSPACE TURBOJET NACELLES + CANTED V-TAIL FINS (shifted back 0.10m for generous Saturn-ring clearance!)
    bm_pyl = bmesh.new()
    bmesh.ops.create_cube(bm_pyl, size=1.0)
    bmesh.ops.scale(bm_pyl, vec=(1.12, 0.68, 0.24), verts=bm_pyl.verts)
    link_mesh("JetPropulsionDeck", bm_pyl, mats["carbon"], parent=body_pivot, loc=(0, -1.36, 0.44), bevel=0.025)

    bm_spn = bmesh.new()
    bmesh.ops.create_cube(bm_spn, size=1.0)
    bmesh.ops.scale(bm_spn, vec=(0.32, 0.58, 0.20), verts=bm_spn.verts)
    link_mesh("JetCoreSpine", bm_spn, mats["cobalt"], parent=body_pivot, loc=(0, -1.38, 0.64), bevel=0.025)
    bm_crl = bmesh.new()
    bmesh.ops.create_cube(bm_crl, size=1.0)
    bmesh.ops.scale(bm_crl, vec=(0.24, 0.06, 0.06), verts=bm_crl.verts)
    link_mesh("RearCoreLight", bm_crl, mats["cyan_glow"], parent=body_pivot, loc=(0, -1.68, 0.66), bevel=0.01)

    for side in (-1, 1):
        nx = side * 0.47
        nz = 0.72
        bm_ns = bmesh.new()
        bmesh.ops.create_cube(bm_ns, size=1.0)
        bmesh.ops.scale(bm_ns, vec=(0.16, 0.52, 0.22), verts=bm_ns.verts)
        link_mesh("NacellePylon", bm_ns, mats["frame"], parent=body_pivot, loc=(nx, -1.36, 0.54), bevel=0.015)

        cowl_profile = [
            (0.215, -1.04),
            (0.248, -1.09),
            (0.268, -1.26),
            (0.264, -1.52),
            (0.240, -1.72),
            (0.212, -1.84),
        ]
        make_lathe_y("TurbojetNacelle", cowl_profile, mats["pearl"], parent=body_pivot, segs=22, loc=(nx, 0, nz), cap_ends=False)

        lip_pts = [(nx + math.cos(a) * 0.222, -1.05, nz + math.sin(a) * 0.222)
                   for a in [i / 24 * math.tau for i in range(24)]]
        make_tube("JetIntakeLip", lip_pts, 0.028, mats["cobalt"], parent=body_pivot, radial_segs=8, closed=True)

        bm_ch = bmesh.new()
        bmesh.ops.create_cone(bm_ch, cap_ends=True, segments=20, radius1=0.20, radius2=0.20, depth=0.10)
        bmesh.ops.rotate(bm_ch, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, "X"), verts=bm_ch.verts)
        link_mesh("JetIntakeChamber", bm_ch, mats["carbon"], parent=body_pivot, loc=(nx, -1.14, nz))

        bm_sp = bmesh.new()
        bmesh.ops.create_cone(bm_sp, cap_ends=True, segments=14, radius1=0.068, radius2=0.008, depth=0.14)
        bmesh.ops.rotate(bm_sp, cent=(0, 0, 0), matrix=Matrix.Rotation(-math.pi / 2, 3, "X"), verts=bm_sp.verts)
        link_mesh("JetSpinner", bm_sp, mats["chrome"], parent=body_pivot, loc=(nx, -1.07, nz))

        for fi in range(8):
            ang = (fi / 8) * math.tau
            bm_fb = bmesh.new()
            bmesh.ops.create_cube(bm_fb, size=1.0)
            bmesh.ops.scale(bm_fb, vec=(0.018, 0.055, 0.14), verts=bm_fb.verts)
            bmesh.ops.rotate(bm_fb, cent=(0, 0, 0), matrix=Matrix.Rotation(0.45, 3, "Z"), verts=bm_fb.verts)
            bmesh.ops.translate(bm_fb, vec=(0, 0, 0.115), verts=bm_fb.verts)
            bmesh.ops.rotate(bm_fb, cent=(0, 0, 0), matrix=Matrix.Rotation(ang, 3, "Y"), verts=bm_fb.verts)
            link_mesh(f"JetFanBlade_{fi}", bm_fb, mats["silver"], parent=body_pivot, loc=(nx, -1.09, nz))

        glow_band = [(nx + math.cos(a) * 0.258, -1.62, nz + math.sin(a) * 0.258)
                     for a in [i / 24 * math.tau for i in range(24)]]
        make_tube("JetGlowCollar", glow_band, 0.018, mats["cyan_glow"], parent=body_pivot, radial_segs=6, closed=True)

        # Machined dark-titanium nozzle collar ring sealing cowling to vectoring petals
        noz_ring = [(nx + math.cos(a) * 0.214, -1.83, nz + math.sin(a) * 0.214)
                    for a in [i / 24 * math.tau for i in range(24)]]
        make_tube("JetNozzleCollar", noz_ring, 0.022, mats["nozzle"], parent=body_pivot, radial_segs=8, closed=True)

        for pi in range(10):
            ang = (pi / 10) * math.tau
            bm_pt = bmesh.new()
            bmesh.ops.create_cube(bm_pt, size=1.0)
            bmesh.ops.scale(bm_pt, vec=(0.095, 0.22, 0.028), verts=bm_pt.verts)
            bmesh.ops.rotate(bm_pt, cent=(0, 0, 0), matrix=Matrix.Rotation(0.18, 3, "X"), verts=bm_pt.verts)
            bmesh.ops.translate(bm_pt, vec=(0, -0.10, 0.195), verts=bm_pt.verts)
            bmesh.ops.rotate(bm_pt, cent=(0, 0, 0), matrix=Matrix.Rotation(ang, 3, "Y"), verts=bm_pt.verts)
            link_mesh(f"JetNozzlePetal_{pi}", bm_pt, mats["nozzle"], parent=body_pivot, loc=(nx, -1.82, nz), bevel=0.004)

        bm_ac = bmesh.new()
        bmesh.ops.create_cone(bm_ac, cap_ends=True, segments=18, radius1=0.145, radius2=0.145, depth=0.06)
        bmesh.ops.rotate(bm_ac, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, "X"), verts=bm_ac.verts)
        link_mesh("JetAfterburnerCore", bm_ac, mats["cyan_glow"], parent=body_pivot, loc=(nx, -1.90, nz))

        fname = "ExhaustFlameL" if side < 0 else "ExhaustFlameR"
        bm_fl = bmesh.new()
        bmesh.ops.create_cone(bm_fl, cap_ends=False, segments=14, radius1=0.155, radius2=0.012, depth=1.05)
        bmesh.ops.rotate(bm_fl, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, "X"), verts=bm_fl.verts)
        link_mesh(fname, bm_fl, mats["flame"], parent=body_pivot, loc=(nx, -2.48, nz))

        # 5. Twin Canted V-Tail Aerospace Stabilizer Fins rooted cleanly on nacelle top-outer shoulder!
        bm_fin = bmesh.new()
        fin_root_y0, fin_root_y1 = -1.28, -1.84
        fin_tip_y0, fin_tip_y1 = -1.62, -2.02
        p_root_x, p_root_z = nx + side * 0.10, nz + 0.18
        p_tip_x, p_tip_z = nx + side * 0.54, nz + 0.78
        t_half = 0.026
        c0 = (p_root_x - t_half, fin_root_y0, p_root_z)
        c1 = (p_root_x - t_half, fin_root_y1, p_root_z)
        c2 = (p_tip_x - t_half * 0.6, fin_tip_y1, p_tip_z)
        c3 = (p_tip_x - t_half * 0.6, fin_tip_y0, p_tip_z)
        d0 = (p_root_x + t_half, fin_root_y0, p_root_z)
        d1 = (p_root_x + t_half, fin_root_y1, p_root_z)
        d2 = (p_tip_x + t_half * 0.6, fin_tip_y1, p_tip_z)
        d3 = (p_tip_x + t_half * 0.6, fin_tip_y0, p_tip_z)
        vc = [bm_fin.verts.new(p) for p in (c0, c1, c2, c3)]
        vd = [bm_fin.verts.new(p) for p in (d0, d1, d2, d3)]
        bm_fin.faces.new(vc)
        bm_fin.faces.new(list(reversed(vd)))
        for j in range(4):
            jn = (j + 1) % 4
            bm_fin.faces.new((vc[j], vd[j], vd[jn], vc[jn]))
        link_mesh("VTailFin", bm_fin, mats["pearl"], parent=body_pivot, smooth=False, bevel=0.008)

        make_tube("VTailLeadingEdge", [(p_root_x, fin_root_y0, p_root_z), (p_tip_x, fin_tip_y0, p_tip_z)],
                  0.032, mats["cobalt"], parent=body_pivot, radial_segs=8)
        make_tube("VTailTipGlow", [(p_tip_x, fin_tip_y0, p_tip_z), (p_tip_x, fin_tip_y1, p_tip_z)],
                  0.024, mats["cyan_glow"], parent=body_pivot, radial_segs=8)

    # Rear carbon bumper diffuser loop under twin nozzles
    rear_bar = [(-0.92, -1.42, 0.36), (-0.72, -1.74, 0.36), (0.72, -1.74, 0.36), (0.92, -1.42, 0.36)]
    make_tube("RearBumper", rear_bar, 0.044, mats["frame"], parent=body_pivot, radial_segs=10)

    # 6. Cockpit Seat, Steering Wheel & Exact DriverSeatMount!
    sw_spin = build_shared_cockpit_and_steer(body_pivot, mats, mats["cobalt"])
    make_empty("DriverSeatMount", parent=body_pivot, loc=(0.0, -0.02, 0.50))

    # 7. Four Aerospace 5-Blade Titanium Turbine Wheels with Glowing Cyan Rim Rings!
    rf, rr, wf, wr = 0.40, 0.49, 0.38, 0.50
    steer_fl = make_empty("SteerFL", parent=root, loc=(-1.16, 0.98, rf))
    w_fl = build_roket_wheel("WheelFL", rf, wf, mats, steer_fl, side_sign=-1)
    steer_fr = make_empty("SteerFR", parent=root, loc=(1.16, 0.98, rf))
    w_fr = build_roket_wheel("WheelFR", rf, wf, mats, steer_fr, side_sign=1)
    w_rl = build_roket_wheel("WheelRL", rr, wr, mats, root, side_sign=-1)
    w_rl.location = (-1.22, -1.04, rr)
    w_rr = build_roket_wheel("WheelRR", rr, wr, mats, root, side_sign=1)
    w_rr.location = (1.22, -1.04, rr)

    # 8. Low-Draw-Call Vertex-Color Batching (preserving textured nose, tires & emissive cyan plasma strips!)
    vcol_gloss = make_vcol_mat("RoketVColGloss", metallic=0.28, roughness=0.20)
    vcol_metal = make_vcol_mat("RoketVColMetal", metallic=0.86, roughness=0.20)
    vcol_matte = make_vcol_mat("RoketVColMatte", metallic=0.16, roughness=0.46)

    is_gloss = lambda o, m: m.name in ("RoketPearlMat", "RoketCobaltMat")
    is_metal = lambda o, m: m.name in ("RoketTitaniumMat", "RoketNozzleMat", "ChromeMat", "SilverMat")
    is_matte = lambda o, m: not is_gloss(o, m) and not is_metal(o, m)

    skip_body = ("ExhaustFlameL", "ExhaustFlameR", "DriverSeatMount", "SteerWheelTilt")
    join_solid_children_vcol(body_pivot, vcol_gloss, "KartChassis_Gloss", skip_names=skip_body, direct_only=True, predicate=is_gloss)
    join_solid_children_vcol(body_pivot, vcol_metal, "KartBody_Titanium", skip_names=skip_body, direct_only=True, predicate=is_metal)
    join_solid_children_vcol(body_pivot, vcol_matte, "KartBody_CarbonFrame", skip_names=skip_body, direct_only=True, predicate=is_matte)
    join_children_by_material(body_pivot, skip_names=skip_body, direct_only=True)

    join_solid_children_vcol(sw_spin, vcol_matte, "SteerWheel_Merged", direct_only=True)
    for w_obj in (w_fl, w_fr, w_rl, w_rr):
        join_solid_children_vcol(w_obj, vcol_metal, f"RimMesh_{w_obj.name}", direct_only=False)

    out_path = os.path.join(OUT_DIR, "kart_roket.glb")
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
    )
    print(f"Exported SPECIAL VEHICLE kart_roket.glb ({os.path.getsize(out_path)/1024:.1f} KB)", flush=True)


# ======================================================================================
# CYCLES MULTI-CHARACTER CLEARANCE & QUALITY INSPECTION RENDERS (AGENTS.md Rule 3!)
# ======================================================================================

def setup_studio_scene():
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 24
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 768
    scene.render.resolution_y = 640
    scene.view_settings.view_transform = "AgX"

    world = bpy.data.worlds.new("StudioWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = (0.24, 0.30, 0.40, 1.0)
    bg.inputs["Strength"].default_value = 0.85

    def add_light(name, loc, rot, energy, size=3.0, col=(1, 1, 1)):
        ld = bpy.data.lights.new(name, type="AREA")
        ld.energy = energy
        ld.color = col
        ld.size = size
        lo = bpy.data.objects.new(name, ld)
        scene.collection.objects.link(lo)
        lo.location = loc
        lo.rotation_euler = rot

    add_light("Key", (4.5, 4.8, 5.4), (0.72, 0.0, 2.35), 480, size=3.5, col=(1.0, 0.96, 0.90))
    add_light("Fill", (-4.8, 3.2, 3.2), (1.1, 0.0, -2.1), 220, size=4.0, col=(0.82, 0.92, 1.0))
    add_light("Rim", (0.4, -5.2, 4.2), (-0.85, 0.0, 0.1), 300, size=3.2, col=(1.0, 0.94, 0.84))

    bm_fl = bmesh.new()
    bmesh.ops.create_grid(bm_fl, x_segments=1, y_segments=1, size=14.0)
    fl_mat = make_mat("StudioFloor", (0.20, 0.23, 0.28), roughness=0.62, metallic=0.15)
    link_mesh("StudioFloor", bm_fl, fl_mat, loc=(0, 0, 0.0))

    cam_data = bpy.data.cameras.new("Cam")
    cam_data.lens = 48
    cam = bpy.data.objects.new("Cam", cam_data)
    scene.collection.objects.link(cam)
    scene.camera = cam
    return cam


def render_combined_check(kart_glb, char_glb, tag, angles):
    """Import exported GLB + real character GLB at DriverSeatMount and render Cycles inspection views!"""
    clear_scene()
    cam = setup_studio_scene()

    bpy.ops.import_scene.gltf(filepath=os.path.join(OUT_DIR, kart_glb))
    # Hide boost flames in showcase preview just like runtime garage
    for o in bpy.data.objects:
        if o.name.startswith("ExhaustFlame"):
            o.hide_render = True

    mount = bpy.data.objects.get("DriverSeatMount")
    mount_loc = mount.matrix_world.translation.copy() if mount else Vector((0.0, -0.02, 0.50))

    existing = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(OUT_DIR, char_glb))
    new_objs = [o for o in bpy.data.objects if o not in existing]
    for o in new_objs:
        if o.parent is None:
            o.location = mount_loc

    scene = bpy.context.scene
    for view_name, pos, tgt in angles:
        cam.location = Vector(pos)
        cam.rotation_euler = (Vector(tgt) - cam.location).to_track_quat("-Z", "Y").to_euler()
        out_img = os.path.join(PREVIEW_DIR, f"{tag}_{view_name}.png")
        scene.render.filepath = out_img
        bpy.ops.render.render(write_still=True)
        print(f"Rendered preview {out_img}", flush=True)


if __name__ == "__main__":
    build_kart_naga()
    build_kart_roket()

    # Render Cycles visual verification shots with real driving characters mounted!
    # 1. Naga Emas V8 + Kapten Karang (largest pirate hat + plume + barnacle shell)
    render_combined_check(
        "kart_naga.glb", "char_karang.glb", "naga_karang",
        [
            ("front34", (3.1, 3.6, 2.05), (0.0, 0.05, 0.85)),
            ("rear34", (-3.1, -3.5, 2.15), (0.0, -0.25, 0.88)),
        ],
    )
    render_combined_check(
        "kart_roket.glb", "char_kiko.glb", "roket_kiko",
        [
            ("front34", (3.1, 3.6, 2.05), (0.0, 0.05, 0.85)),
            ("rear34", (-3.1, -3.6, 2.15), (0.0, -0.30, 0.88)),
        ],
    )
    render_combined_check(
        "kart_roket.glb", "char_luna.glb", "roket_luna",
        [
            ("side", (4.3, -0.1, 1.55), (0.0, -0.1, 0.85)),
        ],
    )
    render_combined_check(
        "kart_naga.glb", "char_luna.glb", "naga_luna",
        [
            ("side", (4.3, -0.1, 1.55), (0.0, -0.1, 0.85)),
        ],
    )
    print("SPECIAL VEHICLES BUILT & CYCLES-VERIFIED!", flush=True)
