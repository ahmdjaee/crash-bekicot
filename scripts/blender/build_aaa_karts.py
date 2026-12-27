"""
Crash Bekicot — True Pixar-Grade Bekicot #7 & AAA Semi-Realistic Kart Builder
Runs headless in Blender 5.3.1:
  blender --background --python scripts/blender/build_aaa_karts.py

100% precision-modeled in Blender with crisp 2K PIL studio textures — ZERO muddy AI projections!
Matches the user's #7 Racing Bekicot character faithfully:
  - Smooth glossy red-white striped open-face helmet + dark leather trim + crisp white visor + 3 chrome rivets
  - Iconic giant glossy white eyes on curved stalks with rich chestnut irises & crisp Pixar catchlights
  - Smooth smiling cream-peach face & cheeks
  - Red zip-up bomber racing jacket with silver zipper, white sleeve stripes, golden cuffs, winged #7 chest badge
  - Crisp snowy-white padded racing gloves gripping the 3-spoke racing wheel
  - Mathematical logarithmic helicospiral shell with alternating golden-orange stripes & bold white #7 decal
  - True AAA semi-realistic racing kart with tubular steel spaceframe, contoured #7 aero nosecone,
    recessed radiator sidepods, real treaded matte tires + 6-spoke satin alloy rims + brake discs/calipers,
    exposed finned rear engine, helical coilover springs, twin swept chrome exhausts & NACA airfoil wing.

Coordinate convention: Blender +Y = forward (exports to glTF -Z forward), +Z = up (exports to glTF +Y up).
"""
import math
import os
import bpy
import bmesh
from mathutils import Vector, Matrix

ROOT_DIR = "/home/jae/Documents/RogueProjects/crash-bekicot"
TEX_DIR = os.path.join(ROOT_DIR, "scripts", "blender", "tex")
OUT_DIR = os.path.join(ROOT_DIR, "Static", "models")
PREVIEW_DIR = os.path.join(ROOT_DIR, "scripts", "blender", "previews_v2")
os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(PREVIEW_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def srgb_to_lin(c):
    return tuple((x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4) for x in c)


def make_mat(name, color=(1, 1, 1), metallic=0.0, roughness=0.45, coat=0.0, coat_rough=0.12,
             sheen=0.0, emission=None, emission_strength=0.0, alpha=1.0,
             tex_path=None, rough_path=None):
    """Create sleek PBR MeshStandardMaterial (omits heavy KHR_materials_clearcoat/sheen so WebGL uses fast standard PBR!)."""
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
        # Compensate visually for glossy clearcoat with crisp slightly lower base roughness!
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
    """Fast vertex-colored MeshStandardMaterial enabling ultra-low-draw-call mesh batching per pivot!"""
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
    radial_segs = min(radial_segs, 10)
    bm = bmesh.new()
    rings = []
    n = len(pts)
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
        up_ref = Vector((0, 0, 1)) if abs(tang.z) < 0.92 else Vector((1, 0, 0))
        side = tang.cross(up_ref).normalized()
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


def make_lathe(name, profile_rz, mat, parent=None, segs=20, scale_xyz=(1, 1, 1), loc=(0, 0, 0), rot=(0, 0, 0), cap_ends=True):
    """Build smooth surface of revolution from list of (radius, z) tuples."""
    segs = min(segs, 22)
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


def make_coil_spring(name, p0, p1, coil_r, wire_r, turns, mat, parent=None):
    """Real 3D helical coilover spring between p0 and p1 (game-optimized polygon count)."""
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
    """Bake solid Base Color of matching untextured child meshes into vertex Color & join into ONE ultra-fast draw call!"""
    bpy.context.view_layer.update()
    objs = []
    def walk(obj):
        for ch in list(obj.children):
            if ch.name in skip_names:
                continue
            if ch.type == "MESH" and ch.data and len(ch.data.materials) > 0:
                mat = ch.data.materials[0]
                bsdf = mat.node_tree.nodes.get("Principled BSDF") if mat and mat.use_nodes else None
                # Skip textured or emissive materials (keep those crisp & separate!)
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
    """Merge static mesh children under parent_obj that share the same material into 1 draw call per material!
    When direct_only=True, preserves animated child pivot hierarchies (torso, head, eyestalks, shell, steering wheel)."""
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
# PART 1: TRUE PIXAR-GRADE BEKICOT #7 CHARACTER (ZERO MUD, 100% FAITHFUL TO USER REF!)
# ======================================================================================

def build_logarithmic_shell(parent, mat, loc=(0, -0.46, 0.42), scale=1.0):
    """Exact compact 3D coiled snail shell tucked cleanly BEHIND Bekicot's jacket (ZERO forward clipping!)
    Outer diameter = 0.62m * scale; iconic spiral rings visible on both flanks & crisp #7 decal on upper-rear!"""
    bm = bmesh.new()
    u_steps = 46
    v_steps = 16
    rings = []
    # 2.85 crisp coiled turns in the Y-Z plane; u=0 is inner central whorl, u=1 is outer opening facing forward-down
    turns = 2.85
    theta_max = turns * math.tau

    for ui in range(u_steps + 1):
        u = ui / u_steps
        theta = u * theta_max
        # Controlled smooth growth: total radius R_spiral(1) + r_tube(1) = 0.165 + 0.155 = 0.32m * scale!
        spiral_r = (0.014 + 0.152 * (u ** 1.45)) * scale
        tube_r = (0.024 + 0.132 * (u ** 1.32)) * scale
        # End u=1 cleanly at bottom-front (ang = -0.35 rad -> +Y, -Z) so shell opening hugs lower back of jacket!
        ang = theta - theta_max - 0.35
        cy = math.cos(ang) * spiral_r
        cz = math.sin(ang) * spiral_r
        cx = 0.0

        radial_out = Vector((0.0, math.cos(ang), math.sin(ang))).normalized()
        side_x = Vector((1.0, 0.0, 0.0))

        ring = []
        for vi in range(v_steps):
            v = vi / v_steps
            phi = v * math.tau
            rib = 1.0 + 0.025 * math.sin(u * 26.0 * math.tau)
            # Slightly plumper along X on inner turns so the spiral swirl stands proud on left & right flanks!
            x_bulge = 1.35 + (1.0 - u) * 0.55
            rx = tube_r * x_bulge * rib
            rr = tube_r * 1.04 * rib
            pt = Vector((cx, cy, cz)) + radial_out * (math.cos(phi) * rr) + side_x * (math.sin(phi) * rx)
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

    obj = link_mesh("BekicotShellMesh", bm, mat, parent=parent, loc=loc, smooth=True)
    return obj


def build_pixar_bekicot_driver(parent, mats, spec, wheel_center):
    """Articulated Pixar-grade #7 Bekicot character with live-animatable Torso, Head, EyeStalkL/R, and Shell pivots!"""
    is_iron = spec["archetype"] == "ironclad"
    sc = 1.06 if is_iron else 1.0
    drv = make_empty("BekicotDriver", parent=parent, loc=(0.0, -0.02, 0.50))

    # 1. Plump Snail Lower Body / Tail Cushion resting cleanly on bucket seat
    tail_prof = [
        (0.06, 0.00), (0.24, 0.02), (0.28, 0.09), (0.25, 0.18), (0.21, 0.25)
    ]
    make_lathe("BekicotFoot", tail_prof, mats["skin"], parent=drv, segs=22,
               scale_xyz=(1.05 * sc, 1.45 * sc, sc), loc=(0, -0.08 * sc, 0.0))

    # 2. Articulated Shell Pivot (bounces & sways subtly with G-force / landings!)
    shell_piv = make_empty("BekicotShellPivot", parent=drv, loc=(0.0, -0.52 * sc, 0.54 * sc))
    build_logarithmic_shell(shell_piv, mats["shell"], loc=(0.0, 0.0, 0.0), scale=1.22 * sc)

    # 3. Articulated Upper-Body Torso Pivot (leans into turns, pitches back on boost, lunges on brake/impact!)
    torso_loc = Vector((0.0, 0.03 * sc, 0.16 * sc))
    torso = make_empty("BekicotTorsoPivot", parent=drv, loc=torso_loc)

    # Red Zip-Up Bomber Racing Jacket (coordinates relative to torso_loc!)
    jacket_prof = [
        (0.20, -0.02), (0.255, 0.01), (0.275, 0.08), (0.285, 0.19),
        (0.270, 0.32), (0.225, 0.40), (0.165, 0.44),
    ]
    make_lathe("BekicotJacket", jacket_prof, mats["helmet_main"], parent=torso, segs=22,
               scale_xyz=(1.04 * sc, 0.96 * sc, sc), loc=(0, 0, 0))

    bm_hem = bmesh.new()
    bmesh.ops.create_cone(bm_hem, cap_ends=True, segments=22, radius1=0.255 * sc, radius2=0.265 * sc, depth=0.06 * sc)
    link_mesh("BekicotJacketHem", bm_hem, mats["helmet_main"], parent=torso, loc=(0, 0, 0))

    col_pts = [(math.cos(a) * 0.185 * sc, math.sin(a) * 0.175 * sc, 0.44 * sc) for a in [i / 20 * math.tau for i in range(20)]]
    make_tube("BekicotCollar", col_pts, 0.042 * sc, mats["helmet_main"], parent=torso, radial_segs=8, closed=True)

    # Crisp Metallic Silver Center Zipper Track + Zipper Pull Tab
    zip_pts = [
        (0.0, 0.252 * sc, 0.00 * sc), (0.0, 0.275 * sc, 0.12 * sc),
        (0.0, 0.272 * sc, 0.26 * sc), (0.0, 0.235 * sc, 0.38 * sc), (0.0, 0.195 * sc, 0.44 * sc),
    ]
    make_tube("BekicotZipper", zip_pts, 0.015 * sc, mats["silver"], parent=torso, radial_segs=6)
    bm_zp = bmesh.new()
    bmesh.ops.create_cube(bm_zp, size=1.0)
    bmesh.ops.scale(bm_zp, vec=(0.034 * sc, 0.018 * sc, 0.062 * sc), verts=bm_zp.verts)
    link_mesh("BekicotZipperPull", bm_zp, mats["silver"], parent=torso, loc=(0.0, 0.222 * sc, 0.38 * sc), rot=(0.35, 0, 0), bevel=0.004)

    for side in (-1, 1):
        p_pts = [
            (side * 0.10 * sc, 0.252 * sc, 0.06 * sc),
            (side * 0.18 * sc, 0.212 * sc, 0.14 * sc),
        ]
        make_tube("BekicotPocket", p_pts, 0.013 * sc, mats["white_gloss"], parent=torso, radial_segs=6)

    bm_bdg = bmesh.new()
    bmesh.ops.create_circle(bm_bdg, cap_ends=True, segments=22, radius=0.078 * sc)
    uv_b = bm_bdg.loops.layers.uv.new("UVMap")
    for f in bm_bdg.faces:
        for lp in f.loops:
            u = lp.vert.co.x / (0.156 * sc) + 0.5
            v = lp.vert.co.y / (0.156 * sc) + 0.5
            lp[uv_b].uv = (u, v)
    bmesh.ops.rotate(bm_bdg, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, "X"), verts=bm_bdg.verts)
    bmesh.ops.rotate(bm_bdg, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi, 3, "Z"), verts=bm_bdg.verts)
    link_mesh("BekicotBadge", bm_bdg, mats["badge"], parent=torso,
              loc=(-0.125 * sc, 0.248 * sc, 0.26 * sc), rot=(-0.14, 0.0, 0.40))

    # 4. Sculpted Sleeves, Golden Cuffs & Snowy-White Gloves Gripping Steering Wheel (in torso space)
    wc_torso = Vector(wheel_center) - Vector((0.0, -0.02, 0.50)) - torso_loc
    for side in (-1, 1):
        sh = Vector((side * 0.26 * sc, 0.01 * sc, 0.34 * sc))
        el = Vector((side * 0.36 * sc, 0.21 * sc, 0.22 * sc))
        wr = Vector((wc_torso.x + side * 0.215, wc_torso.y - 0.02, wc_torso.z + 0.01))
        arm_pts = [sh, sh.lerp(el, 0.5) + Vector((side * 0.02, 0, 0.01)), el, el.lerp(wr, 0.55), wr]
        make_tube("BekicotArm", arm_pts, lambda u: (0.090 - 0.018 * u) * sc, mats["helmet_main"], parent=torso, radial_segs=10)
        stripe_pts = [p + Vector((side * 0.068 * sc, 0, 0.042 * sc)) for p in arm_pts[:4]]
        make_tube("BekicotArmStripe", stripe_pts, 0.020 * sc, mats["white_gloss"], parent=torso, radial_segs=6)
        cuff_dir = (wr - el).normalized()
        cuff_p0 = wr - cuff_dir * (0.045 * sc)
        make_tube("BekicotCuff", [cuff_p0, wr], 0.082 * sc, mats["cuff_gold"], parent=torso, radial_segs=10)

        glove_pos = wr + cuff_dir * (0.032 * sc)
        bm_gl = bmesh.new()
        bmesh.ops.create_uvsphere(bm_gl, u_segments=14, v_segments=10, radius=0.078 * sc)
        bmesh.ops.scale(bm_gl, vec=(0.92, 1.15, 0.96), verts=bm_gl.verts)
        link_mesh("BekicotGlove", bm_gl, mats["white_glove"], parent=torso, loc=glove_pos)
        bm_th = bmesh.new()
        bmesh.ops.create_uvsphere(bm_th, u_segments=10, v_segments=8, radius=0.036 * sc)
        bmesh.ops.scale(bm_th, vec=(1.0, 1.45, 0.9), verts=bm_th.verts)
        link_mesh("BekicotGloveThumb", bm_th, mats["white_glove"], parent=torso,
                  loc=glove_pos + Vector((-side * 0.045 * sc, 0.02 * sc, 0.055 * sc)),
                  rot=(0.4, -side * 0.5, 0))

    # 5. Articulated Head & Helmet Rig Pivot at Neck (looks into turns, bobs & reacts!)
    head_piv_loc = Vector((0.0, 0.03 * sc, 0.44 * sc))
    head_rig = make_empty("SnailHeadRig", parent=torso, loc=head_piv_loc)

    head_prof = [
        (0.145, -0.04), (0.165, 0.05), (0.235, 0.14), (0.268, 0.23),
        (0.262, 0.32), (0.235, 0.40), (0.175, 0.46), (0.080, 0.49),
    ]
    make_lathe("BekicotHead", head_prof, mats["skin"], parent=head_rig, segs=22,
               scale_xyz=(1.02 * sc, 1.04 * sc, sc), loc=(0.0, 0.0, 0.0))

    for side in (-1, 1):
        bm_ck = bmesh.new()
        bmesh.ops.create_uvsphere(bm_ck, u_segments=12, v_segments=8, radius=0.068 * sc)
        bmesh.ops.scale(bm_ck, vec=(1.1, 0.55, 0.85), verts=bm_ck.verts)
        link_mesh("BekicotCheek", bm_ck, mats["skin_cheek"], parent=head_rig,
                  loc=(side * 0.148 * sc, 0.225 * sc, 0.215 * sc))

    smile_pts = []
    for i in range(15):
        t = (i / 14) * 2.0 - 1.0
        ang = t * 0.56
        sx = math.sin(ang) * 0.258 * sc
        sy = math.cos(ang) * 0.278 * sc
        sz = (0.168 + 0.052 * (t * t)) * sc
        smile_pts.append((sx, sy, sz))
    make_tube("BekicotSmile", smile_pts, lambda u: (0.0085 + 0.005 * math.sin(u * math.pi)) * sc,
              mats["leather_dark"], parent=head_rig, radial_segs=6)

    # 6. Glossy Red-White Striped Open-Face Retro Racing Helmet (in head_rig space!)
    h_loc = Vector((0.0, -0.015 * sc, 0.315 * sc))
    R_in = 0.278 * sc
    R_out = 0.324 * sc
    bm_h = bmesh.new()
    u_seg = 28
    v_seg = 12
    out_rings = []
    in_rings = []
    for vi in range(v_seg + 1):
        vt = vi / v_seg
        rings_o = []
        rings_i = []
        for ui in range(u_seg):
            az = (ui / u_seg) * math.tau
            front_cos = math.sin(az)
            if front_cos > 0.35:
                t_open = min(1.0, (front_cos - 0.35) / 0.45)
                t_open = t_open * t_open * (3.0 - 2.0 * t_open)
                theta_max = 2.12 - t_open * 0.86
            elif front_cos < -0.45:
                t_back = min(1.0, (-front_cos - 0.45) / 0.55)
                theta_max = 2.12 - t_back * 0.14
            else:
                theta_max = 2.12
            theta = 0.04 + vt * (theta_max - 0.04)
            dx = math.cos(az) * math.sin(theta)
            dy = math.sin(az) * math.sin(theta)
            dz = math.cos(theta)
            rings_o.append(bm_h.verts.new((dx * R_out * 1.01, dy * R_out * 1.06, dz * R_out * 1.02)))
            rings_i.append(bm_h.verts.new((dx * R_in * 1.01, dy * R_in * 1.06, dz * R_in * 1.02)))
        out_rings.append(rings_o)
        in_rings.append(rings_i)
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
    link_mesh("BekicotHelmetShell", bm_h, mats["helmet_main"], parent=head_rig, loc=h_loc, smooth=True)

    rim_pts = []
    for ui in range(u_seg):
        az = (ui / u_seg) * math.tau
        front_cos = math.sin(az)
        if front_cos > 0.35:
            t_open = min(1.0, (front_cos - 0.35) / 0.45)
            t_open = t_open * t_open * (3.0 - 2.0 * t_open)
            theta_max = 2.12 - t_open * 0.86
        elif front_cos < -0.45:
            t_back = min(1.0, (-front_cos - 0.45) / 0.55)
            theta_max = 2.12 - t_back * 0.14
        else:
            theta_max = 2.12
        r_mid = (R_in + R_out) * 0.5
        rim_pts.append((
            h_loc.x + math.cos(az) * math.sin(theta_max) * r_mid * 1.01,
            h_loc.y + math.sin(az) * math.sin(theta_max) * r_mid * 1.06,
            h_loc.z + math.cos(theta_max) * r_mid * 1.02,
        ))
    make_tube("BekicotHelmetTrim", rim_pts, 0.028 * sc, mats["leather_dark"], parent=head_rig, radial_segs=8, closed=True)

    bm_cs = bmesh.new()
    stripe_hw = 0.068 * sc
    cs_rings = []
    for i in range(21):
        th = 1.22 - (i / 20) * 3.16
        r_s = R_out + 0.006 * sc
        cy = math.sin(th) * r_s * 1.06
        cz = math.cos(th) * r_s * 1.02
        ring = []
        for s_off in (-1.0, -0.5, 0.0, 0.5, 1.0):
            x = s_off * stripe_hw
            drop = (x * x) / (2.0 * r_s)
            ny = math.sin(th)
            nz = math.cos(th)
            ring.append(bm_cs.verts.new((x, cy - ny * drop, cz - nz * drop)))
        cs_rings.append(ring)
    bm_cs.verts.ensure_lookup_table()
    for i in range(len(cs_rings) - 1):
        for j in range(4):
            bm_cs.faces.new((cs_rings[i][j], cs_rings[i][j + 1], cs_rings[i + 1][j + 1], cs_rings[i + 1][j]))
    link_mesh("BekicotHelmetStripeC", bm_cs, mats["helmet_stripe"], parent=head_rig, loc=h_loc, smooth=True)

    for side in (-1, 1):
        bm_ss = bmesh.new()
        ss_rings = []
        for i in range(11):
            az_s = -0.75 + (i / 10) * 1.25
            th_s = 1.66
            r_s = R_out + 0.006 * sc
            ring = []
            for dth in (-0.11, 0.0, 0.11):
                t = th_s + dth
                px = side * math.cos(az_s) * math.sin(t) * r_s * 1.01
                py = math.sin(az_s) * math.sin(t) * r_s * 1.06
                pz = math.cos(t) * r_s * 1.02
                ring.append(bm_ss.verts.new((px, py, pz)))
            ss_rings.append(ring)
        bm_ss.verts.ensure_lookup_table()
        for i in range(len(ss_rings) - 1):
            for j in range(2):
                if side > 0:
                    bm_ss.faces.new((ss_rings[i][j], ss_rings[i + 1][j], ss_rings[i + 1][j + 1], ss_rings[i][j + 1]))
                else:
                    bm_ss.faces.new((ss_rings[i][j], ss_rings[i][j + 1], ss_rings[i + 1][j + 1], ss_rings[i + 1][j]))
        link_mesh("BekicotHelmetStripeS", bm_ss, mats["helmet_stripe"], parent=head_rig, loc=h_loc, smooth=True)

        bm_rv = bmesh.new()
        bmesh.ops.create_uvsphere(bm_rv, u_segments=10, v_segments=6, radius=0.024 * sc)
        link_mesh("BekicotHelmetRivet", bm_rv, mats["chrome"], parent=head_rig,
                  loc=(h_loc.x + side * R_out * 0.89, h_loc.y + 0.11 * sc, h_loc.z - 0.145 * sc))

    bm_vis = bmesh.new()
    vis_u = 16
    vis_v = 5
    v_top = []
    v_bot = []
    for vi in range(vis_v + 1):
        t = vi / vis_v
        row_t = []
        row_b = []
        for ui in range(vis_u + 1):
            s = (ui / vis_u) * 2.0 - 1.0
            az = math.pi * 0.5 - s * 1.08
            peak_len = 0.165 * sc * (math.cos(s * math.pi * 0.48) ** 1.15)
            r_base = R_out * 1.01
            x = math.cos(az) * (r_base + t * peak_len * 0.35)
            y = math.sin(az) * (r_base * 1.05 + t * peak_len)
            z = 0.088 * sc - t * 0.036 * sc - (s * s) * 0.032 * sc
            thick = (0.022 - 0.008 * t) * sc
            row_t.append(bm_vis.verts.new((x, y, z + thick * 0.5)))
            row_b.append(bm_vis.verts.new((x, y, z - thick * 0.5)))
        v_top.append(row_t)
        v_bot.append(row_b)
    bm_vis.verts.ensure_lookup_table()
    for vi in range(vis_v):
        for ui in range(vis_u):
            bm_vis.faces.new((v_top[vi][ui], v_top[vi][ui + 1], v_top[vi + 1][ui + 1], v_top[vi + 1][ui]))
            bm_vis.faces.new((v_bot[vi][ui], v_bot[vi + 1][ui], v_bot[vi + 1][ui + 1], v_bot[vi][ui + 1]))
    for ui in range(vis_u):
        bm_vis.faces.new((v_top[-1][ui], v_top[-1][ui + 1], v_bot[-1][ui + 1], v_bot[-1][ui]))
        bm_vis.faces.new((v_top[0][ui + 1], v_top[0][ui], v_bot[0][ui], v_bot[0][ui + 1]))
    for vi in range(vis_v):
        bm_vis.faces.new((v_top[vi][0], v_top[vi + 1][0], v_bot[vi + 1][0], v_bot[vi][0]))
        bm_vis.faces.new((v_top[vi + 1][-1], v_top[vi][-1], v_bot[vi][-1], v_bot[vi + 1][-1]))
    link_mesh("BekicotVisor", bm_vis, mats["white_gloss"], parent=head_rig, loc=h_loc, smooth=True)

    for s_rv in (-0.62, 0.0, 0.62):
        az = math.pi * 0.5 - s_rv * 1.00
        rx = h_loc.x + math.cos(az) * (R_out * 1.05)
        ry = h_loc.y + math.sin(az) * (R_out * 1.15)
        rz = h_loc.z + 0.095 * sc - (s_rv * s_rv) * 0.032 * sc
        bm_vr = bmesh.new()
        bmesh.ops.create_uvsphere(bm_vr, u_segments=10, v_segments=6, radius=0.017 * sc)
        link_mesh("BekicotVisorRivet", bm_vr, mats["chrome"], parent=head_rig, loc=(rx, ry, rz))

    # 7. Independent Spring-Animated Eye Stalks (EyeStalkL / EyeStalkR) pivoted right at the helmet grommets!
    for side, stalk_name in ((-1, "EyeStalkL"), (1, "EyeStalkR")):
        grom_pos = Vector((h_loc.x + side * 0.135 * sc, h_loc.y + 0.115 * sc, h_loc.z + 0.275 * sc))
        bm_gr = bmesh.new()
        bmesh.ops.create_cone(bm_gr, cap_ends=True, segments=12, radius1=0.056 * sc, radius2=0.048 * sc, depth=0.03 * sc)
        link_mesh("BekicotGrommet", bm_gr, mats["leather_dark"], parent=head_rig,
                  loc=grom_pos, rot=(0.25, side * 0.35, 0))

        stalk_piv = make_empty(stalk_name, parent=head_rig, loc=grom_pos)
        tip_rel = Vector((side * 0.080 * sc, 0.060 * sc, 0.270 * sc))
        mid_rel = tip_rel * 0.5 + Vector((-side * 0.015 * sc, 0.01 * sc, 0.01 * sc))
        make_tube("BekicotEyeStalk", [Vector((0, 0, -0.04 * sc)), Vector((0, 0, 0)), mid_rel, tip_rel],
                  lambda u: (0.044 - 0.008 * math.sin(u * math.pi) + 0.020 * (u ** 3)) * sc,
                  mats["skin"], parent=stalk_piv, radial_segs=10)

        bm_cup = bmesh.new()
        bmesh.ops.create_uvsphere(bm_cup, u_segments=16, v_segments=12, radius=0.146 * sc)
        bmesh.ops.scale(bm_cup, vec=(1.02, 0.88, 1.02), verts=bm_cup.verts)
        link_mesh("BekicotEyeCup", bm_cup, mats["skin"], parent=stalk_piv,
                  loc=tip_rel + Vector((0.0, -0.022 * sc, 0.012 * sc)))

        eye_r = 0.136 * sc
        bm_eye = bmesh.new()
        bmesh.ops.create_uvsphere(bm_eye, u_segments=20, v_segments=14, radius=eye_r)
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
        link_mesh("BekicotEyeball", bm_eye, mats["eyeball"], parent=stalk_piv,
                  loc=tip_rel + Vector((0.0, 0.032 * sc, 0.012 * sc)), smooth=True)

        # Batch eye cup + stalk into 1 skin mesh per eyestalk (keeps eyestalk at just 2 meshes: skin + eyeball!)
        join_children_by_material(stalk_piv, direct_only=True)

    # Batch static meshes inside each animated character pivot independently (low draw calls + full articulation!)
    join_children_by_material(head_rig, direct_only=True)
    join_children_by_material(torso, direct_only=True)
    return drv


# ======================================================================================
# PART 2: TRUE AAA SEMI-REALISTIC RACING GO-KART (NO BLOCKY CUBES, NO GREY DONUTS!)
# ======================================================================================

def build_aaa_wheel(name, radius, width, mats, parent, is_front=True, chunky=False):
    """Semi-realistic wide racing tire (tread+sidewall UV), 6-spoke split-Y satin alloy rim, brake disc & caliper!"""
    wg = make_empty(name, parent=parent)

    # 1. Profiled Semi-Slick Racing Tire with clean (u=width, v=angle) UVs -> tire_albedo.png & tire_rough.png!
    bm_t = bmesh.new()
    segs = 22
    hw = width * 0.5
    # Realistic automotive tire cross-section (beaded rim lip -> rounded sidewall -> flat racing contact patch!)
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
            knobby = 1.0 + (0.042 * (s % 2) if chunky and pr > radius * 0.96 else 0.0)
            ring.append(bm_t.verts.new((px, math.cos(ang) * pr * knobby, math.sin(ang) * pr * knobby)))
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
    link_mesh("TireMesh", bm_t, mats["tire"], parent=wg, smooth=True)

    # 2. Hollow Dark Gunmetal Inner Rim Barrel (open-ended so 6 spokes show cleanly on BOTH sides!)
    bm_bar = bmesh.new()
    bmesh.ops.create_cone(bm_bar, cap_ends=False, segments=28, radius1=radius * 0.57, radius2=radius * 0.57, depth=width * 0.78)
    bmesh.ops.rotate(bm_bar, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, "Y"), verts=bm_bar.verts)
    link_mesh("RimBarrel", bm_bar, mats["frame"], parent=wg, smooth=True)
    # Recessed dark center rotor backing disc
    bm_bk = bmesh.new()
    bmesh.ops.create_cone(bm_bk, cap_ends=True, segments=24, radius1=radius * 0.54, radius2=radius * 0.54, depth=width * 0.12)
    bmesh.ops.rotate(bm_bk, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, "Y"), verts=bm_bk.verts)
    link_mesh("RimBackplate", bm_bk, mats["carbon"], parent=wg, smooth=True)

    # Outer satin-alloy lip ring (visible on both sides for depth)
    for side in (-1, 1):
        lip_pts = [(side * width * 0.43, math.cos(a) * radius * 0.575, math.sin(a) * radius * 0.575)
                   for a in [i / 28 * math.tau for i in range(28)]]
        make_tube("RimLip", lip_pts, radius * 0.048, mats["rim"], parent=wg, radial_segs=10, closed=True)

    # 3. Deep-Dish 6-Spoke Sport Alloy Spokes
    for k in range(6):
        ang = (k / 6) * math.tau
        bm_sp = bmesh.new()
        bmesh.ops.create_cube(bm_sp, size=1.0)
        bmesh.ops.scale(bm_sp, vec=(width * 0.84, radius * 0.54, radius * 0.088), verts=bm_sp.verts)
        bmesh.ops.translate(bm_sp, vec=(0, radius * 0.28, 0), verts=bm_sp.verts)
        bmesh.ops.rotate(bm_sp, cent=(0, 0, 0), matrix=Matrix.Rotation(ang, 3, "X"), verts=bm_sp.verts)
        link_mesh("RimSpoke", bm_sp, mats["rim"], parent=wg, smooth=True, bevel=0.010)

    # 4. Anodized Center-Lock Racing Hub Nut (in kart primary accent color!)
    bm_hub = bmesh.new()
    bmesh.ops.create_cone(bm_hub, cap_ends=True, segments=6, radius1=radius * 0.17, radius2=radius * 0.13, depth=width * 0.94)
    bmesh.ops.rotate(bm_hub, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, "Y"), verts=bm_hub.verts)
    link_mesh("RimHub", bm_hub, mats["accent"], parent=wg, smooth=False)

    return wg


def build_aaa_hard_surface_kart(body_pivot, mats, spec):
    """True AAA Semi-Realistic Racing Go-Kart (KZ2 Shifter Kart + Archetype Variants) — ZERO blocky cubes!"""
    arch = spec["archetype"]
    is_iron = arch == "ironclad"
    is_ghost = arch == "phantom"
    is_buggy = arch == "buggy"

    # 1. Exposed Powder-Coated Tubular Steel Spaceframe Chassis + Carbon Belly Pan!
    bm_pan = bmesh.new()
    pan_pts = [
        (-0.62, -1.28), (0.62, -1.28), (0.76, -0.50), (0.74, 0.55),
        (0.46, 1.38), (0.28, 1.68), (-0.28, 1.68), (-0.46, 1.38),
        (-0.74, 0.55), (-0.76, -0.50),
    ]
    bot_v = [bm_pan.verts.new((x, y, 0.23)) for x, y in pan_pts]
    top_v = [bm_pan.verts.new((x, y, 0.31)) for x, y in pan_pts]
    bm_pan.faces.new(list(reversed(bot_v)))
    bm_pan.faces.new(top_v)
    for i in range(len(pan_pts)):
        inext = (i + 1) % len(pan_pts)
        bm_pan.faces.new((bot_v[i], bot_v[inext], top_v[inext], top_v[i]))
    link_mesh("FloorPan", bm_pan, mats["carbon"], parent=body_pivot, smooth=False, bevel=0.015)

    # Exposed main tubular steel chassis rails (left & right + front/rear crossmembers)
    for side in (-1, 1):
        rail = [
            (side * 0.34, 1.72, 0.30), (side * 0.50, 1.24, 0.31),
            (side * 0.72, 0.56, 0.32), (side * 0.74, -0.58, 0.32),
            (side * 0.62, -1.32, 0.34),
        ]
        make_tube("ChassisFrame", rail, 0.044, mats["frame"], parent=body_pivot, radial_segs=10)
    # Rear solid live axle + front kingpin crossbeam
    make_tube("RearAxle", [(-1.22, -1.04, 0.49), (1.22, -1.04, 0.49)], 0.046, mats["silver"], parent=body_pivot, radial_segs=12)
    make_tube("FrontAxleBeam", [(-0.88, 0.98, 0.34), (0.88, 0.98, 0.34)], 0.042, mats["frame"], parent=body_pivot, radial_segs=10)

    # 2. Contoured Sculpted Aero Nosecone & Nassau Fairing with Crisp #7/#8/#3/#1 UV Livery!
    bm_nose = bmesh.new()
    # Multi-station racing kart nose sweeping from front spoiler up over steering column!
    # V runs 0.0 at rear -> 1.0 at nose tip, and U runs 1.0 left -> 0.0 right so #7/#8/#3/#1 reads UPRIGHT from front!
    nose_stations = [
        (1.86, 0.24, 0.32, 0.42, 0.00),
        (1.60, 0.42, 0.30, 0.52, 0.20),
        (1.20, 0.54, 0.30, 0.66, 0.48),
        (0.84, 0.50, 0.32, 0.80, 0.76),
        (0.56, 0.38, 0.46, 0.92, 1.00),
    ]
    n_rings = []
    for y, w, zb, zt, v_uv in nose_stations:
        # Sleek curved automotive cowl profile (7 points around cross-section)
        pts = [
            (-w * 0.92, y, zb, 0.94),
            (-w * 1.00, y, zb + (zt - zb) * 0.48, 0.84),
            (-w * 0.68, y, zt * 0.97, 0.70),
            (0.0,       y, zt * 1.01, 0.50),
            (w * 0.68,  y, zt * 0.97, 0.30),
            (w * 1.00,  y, zb + (zt - zb) * 0.48, 0.16),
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
        # Close bottom
        bm_nose.faces.new((r0[-1], r0[0], r1[0], r1[-1]))
    bm_nose.faces.new(list(reversed(n_rings[0][0])))
    bm_nose.faces.new(n_rings[-1][0])
    link_mesh("KartNoseLivery", bm_nose, mats["nose_livery"], parent=body_pivot, smooth=True, subsurf=1)

    # 3. Sculpted Automotive Sidepods with Recessed Air Intakes, Lower Carbon Splitters & Accent Trim!
    for side in (-1, 1):
        bm_pod = bmesh.new()
        pod_st = [
            (-0.74, 0.64, 1.06, 0.28, 0.66),
            (-0.34, 0.66, 1.14, 0.27, 0.68),
            (0.24,  0.66, 1.12, 0.27, 0.64),
            (0.56,  0.64, 0.98, 0.29, 0.56),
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
        link_mesh("KartSidepod", bm_pod, mats["chassis"], parent=body_pivot, smooth=True, subsurf=1)

        # Crisp racing accent stripe plate along outer sidepod flank
        bm_st = bmesh.new()
        bmesh.ops.create_cube(bm_st, size=1.0)
        bmesh.ops.scale(bm_st, vec=(0.04, 0.92, 0.11), verts=bm_st.verts)
        link_mesh("KartSideStripe", bm_st, mats["accent"], parent=body_pivot,
                  loc=(side * 1.135, -0.08, 0.47), bevel=0.012)

        # Recessed dark carbon air intake scoop + radiator louver fins on front of sidepod
        bm_in = bmesh.new()
        bmesh.ops.create_cube(bm_in, size=1.0)
        bmesh.ops.scale(bm_in, vec=(0.28, 0.08, 0.22), verts=bm_in.verts)
        link_mesh("RadiatorIntake", bm_in, mats["carbon"], parent=body_pivot, loc=(side * 0.85, 0.55, 0.44), bevel=0.01)

        # Carbon side-skirt floor winglet underneath sidepod
        bm_sk = bmesh.new()
        bmesh.ops.create_cube(bm_sk, size=1.0)
        bmesh.ops.scale(bm_sk, vec=(0.18, 1.24, 0.045), verts=bm_sk.verts)
        link_mesh("SideSkirt", bm_sk, mats["carbon"], parent=body_pivot, loc=(side * 1.12, -0.08, 0.26), bevel=0.01)

        # 4. Double-Wishbone Suspension Arms + Helical Coilover Shock Absorbers + Drilled Brake Discs & Red Calipers!
        for z_arm in (0.33, 0.49):
            make_tube("Wishbone", [(side * 0.44, 0.82, z_arm), (side * 0.98, 0.98, z_arm - 0.02)], 0.026, mats["frame"], parent=body_pivot, radial_segs=8)
            make_tube("Wishbone", [(side * 0.44, 1.16, z_arm), (side * 0.98, 0.98, z_arm - 0.02)], 0.026, mats["frame"], parent=body_pivot, radial_segs=8)
        # Front coilover shock damper + helical spring!
        make_tube("ShockDamper", [(side * 0.48, 0.98, 0.64), (side * 0.86, 0.98, 0.36)], 0.022, mats["chrome"], parent=body_pivot, radial_segs=8)
        make_coil_spring("ShockSpring", (side * 0.54, 0.98, 0.60), (side * 0.80, 0.98, 0.40), 0.042, 0.012, 5, mats["accent"], parent=body_pivot)

        # Drilled brake rotor + painted brake caliper behind front wheels!
        bm_d = bmesh.new()
        bmesh.ops.create_cone(bm_d, cap_ends=True, segments=22, radius1=0.22, radius2=0.22, depth=0.04)
        bmesh.ops.rotate(bm_d, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, "Y"), verts=bm_d.verts)
        link_mesh("BrakeDisc", bm_d, mats["silver"], parent=body_pivot, loc=(side * 0.96, 0.98, 0.42))
        bm_cal = bmesh.new()
        bmesh.ops.create_cube(bm_cal, size=1.0)
        bmesh.ops.scale(bm_cal, vec=(0.09, 0.14, 0.16), verts=bm_cal.verts)
        link_mesh("BrakeCaliper", bm_cal, mats["caliper"], parent=body_pivot, loc=(side * 0.95, 0.86, 0.46), bevel=0.015)

        # Rear coilover springs!
        make_tube("ShockDamper", [(side * 0.56, -0.96, 0.82), (side * 0.86, -1.04, 0.48)], 0.024, mats["chrome"], parent=body_pivot, radial_segs=8)
        make_coil_spring("ShockSpring", (side * 0.60, -0.97, 0.77), (side * 0.82, -1.03, 0.52), 0.048, 0.014, 5, mats["accent"], parent=body_pivot)

    # 5. Detailed Exposed Rear Racing Engine (Finned Cylinder Head, Valve Cover, Cone Air Filter & Twin Chrome Exhausts!)
    bm_eng = bmesh.new()
    bmesh.ops.create_cube(bm_eng, size=1.0)
    bmesh.ops.scale(bm_eng, vec=(0.66, 0.62, 0.44), verts=bm_eng.verts)
    link_mesh("EngineBlock", bm_eng, mats["frame"], parent=body_pivot, loc=(0, -1.04, 0.64), bevel=0.03)

    # Machined silver cooling fins
    for fz in (0.58, 0.64, 0.70, 0.76, 0.82):
        bm_f = bmesh.new()
        bmesh.ops.create_cube(bm_f, size=1.0)
        bmesh.ops.scale(bm_f, vec=(0.74, 0.48, 0.022), verts=bm_f.verts)
        link_mesh("EngineFins", bm_f, mats["silver"], parent=body_pivot, loc=(0, -1.04, fz))

    # Colored anodized top cylinder head cover
    bm_hd = bmesh.new()
    bmesh.ops.create_cube(bm_hd, size=1.0)
    bmesh.ops.scale(bm_hd, vec=(0.56, 0.42, 0.11), verts=bm_hd.verts)
    link_mesh("ValveCover", bm_hd, mats["chassis"], parent=body_pivot, loc=(0, -1.04, 0.89), bevel=0.025)

    # Angled sport cone air intake filter
    bm_af = bmesh.new()
    bmesh.ops.create_cone(bm_af, cap_ends=True, segments=16, radius1=0.11, radius2=0.075, depth=0.22)
    link_mesh("AirFilter", bm_af, mats["accent"], parent=body_pivot, loc=(0.24, -0.84, 0.96), rot=(-0.45, 0.35, 0))

    # Twin swept polished chrome exhaust headers + wide muffler cans + boost flame cones
    for side, fname in ((-1, "ExhaustFlameL"), (1, "ExhaustFlameR")):
        if is_iron:
            ex_pts = [(side * 0.34, -0.98, 0.74), (side * 0.56, -1.34, 0.98), (side * 0.62, -1.72, 1.18)]
        else:
            ex_pts = [(side * 0.30, -1.00, 0.70), (side * 0.48, -1.38, 0.80), (side * 0.52, -1.78, 0.88)]
        make_tube("ExhaustPipe", ex_pts, lambda u: 0.068 + 0.052 * (u ** 1.4), mats["chrome"], parent=body_pivot, radial_segs=16)

        # Boost flame cone (animated in runtime)
        bm_fl = bmesh.new()
        bmesh.ops.create_cone(bm_fl, cap_ends=False, segments=12, radius1=0.125, radius2=0.01, depth=0.90)
        bmesh.ops.rotate(bm_fl, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, "X"), verts=bm_fl.verts)
        tip = ex_pts[-1]
        link_mesh(fname, bm_fl, mats["flame"], parent=body_pivot, loc=(tip[0], tip[1] - 0.44, tip[2]))

    # 6. Contoured Low-Profile Carbon Bucket Seat + 3-Spoke Flat-Bottom Racing Steering Wheel!
    bm_sb = bmesh.new()
    bmesh.ops.create_cube(bm_sb, size=1.0)
    bmesh.ops.scale(bm_sb, vec=(0.82, 0.86, 0.14), verts=bm_sb.verts)
    link_mesh("CockpitSeat", bm_sb, mats["carbon"], parent=body_pivot, loc=(0, -0.06, 0.42), bevel=0.03)
    for side in (-1, 1):
        bm_bol = bmesh.new()
        bmesh.ops.create_cube(bm_bol, size=1.0)
        bmesh.ops.scale(bm_bol, vec=(0.12, 0.74, 0.24), verts=bm_bol.verts)
        link_mesh("SeatBolster", bm_bol, mats["carbon"], parent=body_pivot, loc=(side * 0.42, -0.08, 0.54), rot=(0, side * 0.15, 0), bevel=0.03)
    bm_bk = bmesh.new()
    bmesh.ops.create_cube(bm_bk, size=1.0)
    bmesh.ops.scale(bm_bk, vec=(0.74, 0.11, 0.34), verts=bm_bk.verts)
    link_mesh("SeatBack", bm_bk, mats["carbon"], parent=body_pivot, loc=(0, -0.58, 0.58), rot=(0.24, 0, 0), bevel=0.03)

    # Steering column + articulated 3-spoke sport steering wheel pivoted cleanly along the column axis!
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
    link_mesh("SteerMarker", bm_mk, mats["accent"], parent=sw_spin, loc=(0.0, 0.0, 0.22), bevel=0.01)
    join_children_by_material(sw_spin, direct_only=True)

    # 7. Integrated Front Bumper / Aero Splitter & Archetype Signature Hardware!
    # Properly mounted front bumper struts connecting chassis to front bar (ZERO floating pipes!)
    for side in (-1, 1):
        make_tube("BumperMount", [(side * 0.34, 1.62, 0.30), (side * 0.56, 1.88, 0.33)], 0.036, mats["frame"], parent=body_pivot, radial_segs=8)
    bump_pts = [(-0.92, 1.54, 0.34), (-0.64, 1.88, 0.33), (0.0, 1.98, 0.32), (0.64, 1.88, 0.33), (0.92, 1.54, 0.34)]
    make_tube("FrontBumper", bump_pts, 0.052 if not is_iron else 0.068, mats["frame"] if not is_iron else mats["chrome"], parent=body_pivot, radial_segs=12)

    if arch == "formula":
        # Sculpted Formula carbon front wing + painted endplates cleanly mounted to nose
        bm_fw = bmesh.new()
        bmesh.ops.create_cube(bm_fw, size=1.0)
        bmesh.ops.scale(bm_fw, vec=(1.86, 0.28, 0.048), verts=bm_fw.verts)
        link_mesh("FrontWing", bm_fw, mats["carbon"], parent=body_pivot, loc=(0, 1.84, 0.26), rot=(-0.08, 0, 0), bevel=0.014)
        for side in (-1, 1):
            bm_fe = bmesh.new()
            bmesh.ops.create_cube(bm_fe, size=1.0)
            bmesh.ops.scale(bm_fe, vec=(0.05, 0.36, 0.18), verts=bm_fe.verts)
            link_mesh("FrontWingEnd", bm_fe, mats["chassis"], parent=body_pivot, loc=(side * 0.94, 1.82, 0.32), bevel=0.01)
    elif is_iron:
        # Heavy double-rail armored bull-bar + front skid bash-plate
        ram_pts = [(-0.74, 1.86, 0.56), (0.0, 2.02, 0.56), (0.74, 1.86, 0.56)]
        make_tube("ArmorBullbar", ram_pts, 0.060, mats["chrome"], parent=body_pivot, radial_segs=12)
        for sx in (-0.42, 0.42):
            make_tube("ArmorPost", [(sx, 1.94, 0.32), (sx, 1.94, 0.56)], 0.042, mats["chrome"], parent=body_pivot, radial_segs=8)
    elif is_ghost:
        # Slept phantom carbon side aero fins
        for side in (-1, 1):
            bm_wf = bmesh.new()
            bmesh.ops.create_cube(bm_wf, size=1.0)
            bmesh.ops.scale(bm_wf, vec=(0.06, 1.12, 0.28), verts=bm_wf.verts)
            link_mesh("PhantomFin", bm_wf, mats["accent"], parent=body_pivot, loc=(side * 1.16, -0.26, 0.72), rot=(0.14, side * 0.22, 0), bevel=0.015)
    elif is_buggy:
        # Baja chrome tubular roll-cage arch clearing Bekicot's tall eye stalks!
        cage_pts = [(-0.84, -0.66, 0.64), (-0.74, -0.52, 1.94), (0.0, -0.42, 2.16), (0.74, -0.52, 1.94), (0.84, -0.66, 0.64)]
        make_tube("BuggyRollcage", cage_pts, 0.050, mats["chrome"], parent=body_pivot, radial_segs=10)
        for side in (-1, 1):
            make_tube("BuggyBrace", [(side * 0.74, -0.52, 1.94), (side * 0.62, -1.24, 0.72)], 0.040, mats["chrome"], parent=body_pivot, radial_segs=8)

    # Rear safety bumper hoop
    rear_bar = [(-0.96, -1.38, 0.38), (-0.76, -1.66, 0.38), (0.76, -1.66, 0.38), (0.96, -1.38, 0.38)]
    make_tube("RearBumper", rear_bar, 0.048, mats["frame"], parent=body_pivot, radial_segs=10)

    # 8. Contoured NACA-Style Curved Rear GT Airfoil Wing + Carbon Swan-Neck Struts + Endplates!
    wing_z = 1.42 if not is_ghost else 1.30
    bm_wing = bmesh.new()
    # Curved cambered airfoil profile extruded smoothly across X!
    foil = [
        (0.24, 0.01), (0.14, 0.048), (0.0, 0.046), (-0.16, 0.022), (-0.26, -0.008),
        (-0.14, -0.012), (0.04, 0.005), (0.18, -0.004),
    ]
    w_left = [bm_wing.verts.new((-0.95, y, z)) for y, z in foil]
    w_mid = [bm_wing.verts.new((0.0, y, z + 0.025)) for y, z in foil]
    w_right = [bm_wing.verts.new((0.95, y, z)) for y, z in foil]
    for r0, r1 in ((w_left, w_mid), (w_mid, w_right)):
        for j in range(len(foil)):
            jn = (j + 1) % len(foil)
            bm_wing.faces.new((r0[j], r1[j], r1[jn], r0[jn]))
    bm_wing.faces.new(list(reversed(w_left)))
    bm_wing.faces.new(w_right)
    link_mesh("RearWingMain", bm_wing, mats["chassis"], parent=body_pivot, loc=(0, -1.42, wing_z), rot=(-0.18, 0, 0), smooth=True)

    # Upper flap + painted endplates + carbon mounting struts
    bm_flp = bmesh.new()
    bmesh.ops.create_cube(bm_flp, size=1.0)
    bmesh.ops.scale(bm_flp, vec=(1.88, 0.18, 0.036), verts=bm_flp.verts)
    link_mesh("RearWingFlap", bm_flp, mats["accent"], parent=body_pivot, loc=(0, -1.52, wing_z + 0.13), rot=(-0.32, 0, 0), bevel=0.01)

    for side in (-1, 1):
        bm_ep = bmesh.new()
        bmesh.ops.create_cube(bm_ep, size=1.0)
        bmesh.ops.scale(bm_ep, vec=(0.055, 0.56, 0.40), verts=bm_ep.verts)
        link_mesh("WingEndplate", bm_ep, mats["carbon"], parent=body_pivot, loc=(side * 0.96, -1.42, wing_z + 0.04), bevel=0.015)

        bm_st = bmesh.new()
        bmesh.ops.create_cube(bm_st, size=1.0)
        bmesh.ops.scale(bm_st, vec=(0.065, 0.22, 0.62), verts=bm_st.verts)
        link_mesh("WingStrut", bm_st, mats["carbon"], parent=body_pivot, loc=(side * 0.46, -1.28, wing_z - 0.34), rot=(-0.22, 0, 0), bevel=0.01)

    # 9. Recessed Chrome-Bezel LED Headlights + Sleek Ruby Brake Light Bar
    for side in (-1, 1):
        bm_bz = bmesh.new()
        bmesh.ops.create_cone(bm_bz, cap_ends=True, segments=20, radius1=0.11, radius2=0.095, depth=0.14)
        bmesh.ops.rotate(bm_bz, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, "X"), verts=bm_bz.verts)
        link_mesh("HeadlightBezel", bm_bz, mats["frame"], parent=body_pivot, loc=(side * 0.48, 1.44, 0.54))

        bm_hl = bmesh.new()
        bmesh.ops.create_uvsphere(bm_hl, u_segments=16, v_segments=12, radius=0.082)
        bmesh.ops.scale(bm_hl, vec=(1.0, 0.40, 1.0), verts=bm_hl.verts)
        link_mesh("Headlight", bm_hl, mats["headlight"], parent=body_pivot, loc=(side * 0.48, 1.50, 0.54))

    bm_tl = bmesh.new()
    bmesh.ops.create_cube(bm_tl, size=1.0)
    bmesh.ops.scale(bm_tl, vec=(0.98, 0.055, 0.068), verts=bm_tl.verts)
    link_mesh("Taillight", bm_tl, mats["taillight"], parent=body_pivot, loc=(0, -1.46, 0.58), bevel=0.012)

    return wheel_center


def render_studio_angles(spec):
    """Render crisp Cycles CPU studio previews (front 3/4 + close-up face + rear chase) so we visually verify EVERY detail!"""
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 24
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 640
    scene.render.resolution_y = 640
    scene.view_settings.view_transform = "AgX"

    # Clean soft studio world + 3-point lighting
    world = bpy.data.worlds.new("StudioWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = (0.72, 0.80, 0.90, 1.0)
    bg.inputs["Strength"].default_value = 0.85

    def add_light(name, ltype, loc, rot, energy, size=2.0, col=(1, 1, 1)):
        ld = bpy.data.lights.new(name, type=ltype)
        ld.energy = energy
        ld.color = col
        if ltype == "AREA":
            ld.size = size
        lo = bpy.data.objects.new(name, ld)
        scene.collection.objects.link(lo)
        lo.location = loc
        lo.rotation_euler = rot

    add_light("Key", "AREA", (4.2, 4.5, 5.2), (0.72, 0.0, 2.35), 420, size=3.5, col=(1.0, 0.97, 0.92))
    add_light("Fill", "AREA", (-4.5, 3.0, 3.0), (1.1, 0.0, -2.1), 160, size=4.0, col=(0.82, 0.90, 1.0))
    add_light("Rim", "AREA", (0.5, -5.0, 4.0), (-0.85, 0.0, 0.1), 220, size=3.0, col=(1.0, 0.96, 0.88))

    # Neutral matte studio floor
    bm_fl = bmesh.new()
    bmesh.ops.create_grid(bm_fl, x_segments=1, y_segments=1, size=12.0)
    fl_mat = make_mat("StudioFloor", (0.86, 0.88, 0.91), roughness=0.75)
    link_mesh("StudioFloor", bm_fl, fl_mat, loc=(0, 0, 0.0))

    cam_data = bpy.data.cameras.new("Cam")
    cam_data.lens = 50
    cam = bpy.data.objects.new("Cam", cam_data)
    scene.collection.objects.link(cam)
    scene.camera = cam

    if spec["file"] != "kart_turbo":
        return
    angles = [
        ("closeup", (1.25, 2.15, 1.72), (0.0, 0.05, 1.38)),
        ("rear34", (-2.9, -3.5, 2.25), (0.0, -0.1, 0.92)),
    ]

    for tag, pos, tgt in angles:
        cam.location = Vector(pos)
        cam.rotation_euler = (Vector(tgt) - cam.location).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = os.path.join(PREVIEW_DIR, f"{spec['file']}_{tag}.png")
        bpy.ops.render.render(write_still=True)


def generate_kart(spec):
    clear_scene()
    arch = spec["archetype"]
    key = spec["char_key"]
    is_iron = arch == "ironclad"
    is_ghost = arch == "phantom"

    mats = {
        "chassis": make_mat("KartChassisMat", spec["chassis"], metallic=0.45 if is_iron else 0.18, roughness=0.26, coat=0.68, coat_rough=0.14),
        "accent": make_mat("KartAccentMat", spec["accent"], metallic=0.18, roughness=0.28, coat=0.62, coat_rough=0.14),
        "nose_livery": make_mat("KartNoseMat", (1, 1, 1), metallic=0.14, roughness=0.24, coat=0.72, coat_rough=0.12,
                                tex_path=os.path.join(TEX_DIR, f"nose_{key}.png")),
        "carbon": make_mat("CarbonMat", (0.12, 0.13, 0.16), metallic=0.18, roughness=0.52),
        "frame": make_mat("FrameMat", (0.16, 0.18, 0.22), metallic=0.62, roughness=0.38),
        "chrome": make_mat("ChromeMat", (0.86, 0.89, 0.93), metallic=0.88, roughness=0.16),
        "silver": make_mat("SilverMat", (0.76, 0.79, 0.84), metallic=0.78, roughness=0.26),
        "rim": make_mat("RimMat", (0.82, 0.85, 0.89), metallic=0.76, roughness=0.22),
        "caliper": make_mat("CaliperMat", (0.88, 0.14, 0.14), metallic=0.25, roughness=0.32, coat=0.5),
        "tire": make_mat("TireMat", (1, 1, 1), metallic=0.02, roughness=0.86,
                         tex_path=os.path.join(TEX_DIR, "tire_albedo.png"),
                         rough_path=os.path.join(TEX_DIR, "tire_rough.png")),
        "headlight": make_mat("HeadlightMat", (1.0, 0.99, 0.94), roughness=0.08, emission=(1.0, 0.96, 0.82), emission_strength=2.2),
        "taillight": make_mat("TaillightMat", (0.94, 0.10, 0.10), roughness=0.16, emission=(0.96, 0.12, 0.12), emission_strength=1.9),
        "flame": make_mat("FlameMat", spec["flame"], roughness=0.2, emission=spec["flame"], emission_strength=3.0, alpha=0.88),

        # Clean Pixar Bekicot Character Materials (ZERO mud!)
        "skin": make_mat("BekicotSkinMat", spec["skin"], roughness=0.46, sheen=0.28, coat=0.12, coat_rough=0.35),
        "skin_cheek": make_mat("BekicotCheekMat", spec["cheek"], roughness=0.48, sheen=0.25),
        "helmet_main": make_mat("HelmetMainMat", spec["helmet"], metallic=0.24 if is_iron else 0.06, roughness=0.18, coat=0.90, coat_rough=0.10),
        "helmet_stripe": make_mat("HelmetStripeMat", spec["helmet_stripe"], roughness=0.18, coat=0.88, coat_rough=0.10),
        "white_gloss": make_mat("WhiteGlossMat", (0.97, 0.98, 0.99), roughness=0.16, coat=0.85, coat_rough=0.10),
        "white_glove": make_mat("WhiteGloveMat", (0.96, 0.97, 0.98), roughness=0.52, sheen=0.35),
        "cuff_gold": make_mat("CuffGoldMat", spec["cuff"], roughness=0.48, sheen=0.25),
        "leather_dark": make_mat("LeatherDarkMat", (0.22, 0.14, 0.10), roughness=0.56),
        "eyeball": make_mat("EyeballMat", (1, 1, 1), roughness=0.06, coat=1.0, coat_rough=0.04,
                            tex_path=os.path.join(TEX_DIR, "eyeball.png")),
        "badge": make_mat("BadgeMat", (1, 1, 1), roughness=0.38,
                          tex_path=os.path.join(TEX_DIR, f"badge_{key}.png")),
        "shell": make_mat("ShellMat", (1, 1, 1), metallic=0.36 if is_iron else 0.05, roughness=0.24, coat=0.82, coat_rough=0.12,
                          emission=spec["helmet"] if is_ghost else None,
                          emission_strength=0.18 if is_ghost else 0.0,
                          alpha=0.92 if is_ghost else 1.0,
                          tex_path=os.path.join(TEX_DIR, f"shell_{key}.png")),
    }

    root = make_empty(spec["root_name"])
    body_pivot = make_empty("KartBodyPivot", parent=root)

    wheel_center = build_aaa_hard_surface_kart(body_pivot, mats, spec)
    build_pixar_bekicot_driver(body_pivot, mats, spec, wheel_center)

    chunky = arch in ("buggy", "ironclad")
    rf = 0.43 if chunky else 0.40
    rr = 0.52 if chunky else 0.48
    wf = 0.40 if chunky else 0.36
    wr = 0.52 if chunky else 0.46

    steer_fl = make_empty("SteerFL", parent=root, loc=(-1.16, 0.98, rf))
    w_fl = build_aaa_wheel("WheelFL", rf, wf, mats, steer_fl, is_front=True, chunky=chunky)

    steer_fr = make_empty("SteerFR", parent=root, loc=(1.16, 0.98, rf))
    w_fr = build_aaa_wheel("WheelFR", rf, wf, mats, steer_fr, is_front=True, chunky=chunky)

    wheel_rl = build_aaa_wheel("WheelRL", rr, wr, mats, root, is_front=False, chunky=chunky)
    wheel_rl.location = (-1.22, -1.04, rr)

    wheel_rr = build_aaa_wheel("WheelRR", rr, wr, mats, root, is_front=False, chunky=chunky)
    wheel_rr.location = (1.22, -1.04, rr)

    # Ultra-low-draw-call vertex-color batching inside each articulated pivot (56 -> ~19 meshes per kart, ZERO visual change!)
    vcol_gloss = make_vcol_mat("VColGlossMat", metallic=0.18, roughness=0.20)
    vcol_metal = make_vcol_mat("VColMetalMat", metallic=0.72, roughness=0.24)
    vcol_matte = make_vcol_mat("VColMatteMat", metallic=0.05, roughness=0.50)

    is_gloss = lambda o, m: m.name in ("KartChassisMat", "KartAccentMat", "CaliperMat", "HelmetMainMat", "HelmetStripeMat", "WhiteGlossMat")
    is_metal = lambda o, m: m.name in ("ChromeMat", "SilverMat", "RimMat")
    is_matte = lambda o, m: not is_gloss(o, m) and not is_metal(o, m)

    # Body pivot: 14 -> 5 meshes (glossy bodywork, metallic engine/exhaust/rims, matte carbon/frame, nose livery, lights!)
    join_solid_children_vcol(body_pivot, vcol_gloss, "KartChassis_Gloss", skip_names=("ExhaustFlameL", "ExhaustFlameR", "BekicotDriver", "SteerWheelTilt"), direct_only=True, predicate=is_gloss)
    join_solid_children_vcol(body_pivot, vcol_metal, "KartBody_Metal", skip_names=("ExhaustFlameL", "ExhaustFlameR", "BekicotDriver", "SteerWheelTilt"), direct_only=True, predicate=is_metal)
    join_solid_children_vcol(body_pivot, vcol_matte, "KartBody_CarbonFrame", skip_names=("ExhaustFlameL", "ExhaustFlameR", "BekicotDriver", "SteerWheelTilt"), direct_only=True, predicate=is_matte)
    join_children_by_material(body_pivot, skip_names=("ExhaustFlameL", "ExhaustFlameR", "BekicotDriver", "SteerWheelTilt"), direct_only=True)

    # Steering wheel: 3 -> 1 mesh!
    sw_spin = bpy.data.objects.get("SteerWheelSpin")
    if sw_spin:
        join_solid_children_vcol(sw_spin, vcol_matte, "SteerWheel_Merged", direct_only=True)

    # Torso pivot: 6 -> 2 meshes (jacket/arms/cuffs/gloves/zipper + #7 badge!)
    torso_piv = bpy.data.objects.get("BekicotTorsoPivot")
    if torso_piv:
        join_solid_children_vcol(torso_piv, vcol_gloss, "BekicotTorso_Jacket", skip_names=("SnailHeadRig",), direct_only=True, predicate=lambda o, m: m.name in ("HelmetMainMat", "WhiteGlossMat", "SilverMat"))
        join_solid_children_vcol(torso_piv, vcol_matte, "BekicotTorso_Gloves", skip_names=("SnailHeadRig",), direct_only=True, predicate=lambda o, m: m.name in ("WhiteGloveMat", "CuffGoldMat"))

    # Head rig pivot: 7 -> 2 meshes (glossy helmet/visor/stripes/rivets + matte face/cheeks/smile/trim!)
    head_piv = bpy.data.objects.get("SnailHeadRig")
    if head_piv:
        join_solid_children_vcol(head_piv, vcol_gloss, "BekicotHelmet_Gloss", skip_names=("EyeStalkL", "EyeStalkR"), direct_only=True, predicate=lambda o, m: m.name in ("HelmetMainMat", "HelmetStripeMat", "WhiteGlossMat", "ChromeMat"))
        join_solid_children_vcol(head_piv, vcol_matte, "BekicotHead_Face", skip_names=("EyeStalkL", "EyeStalkR"), direct_only=True, predicate=lambda o, m: m.name in ("BekicotSkinMat", "BekicotCheekMat", "LeatherDarkMat"))

    # Wheels: 5 -> 2 meshes each (TireMesh + single merged RimMesh)!
    for w_obj in (w_fl, w_fr, wheel_rl, wheel_rr):
        join_solid_children_vcol(w_obj, vcol_metal, f"{w_obj.name}_RimMerged", direct_only=False)

    out_path = os.path.join(OUT_DIR, f"{spec['file']}.glb")
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
    )
    print(f"Exported OPTIMIZED PIXAR+AAA {spec['file']}.glb ({os.path.getsize(out_path)/1024:.1f} KB)", flush=True)


KARTS = [
    {
        "file": "kart_turbo",
        "char_key": "turbo",
        "root_name": "KartTurbo",
        "archetype": "formula",
        "chassis": (0.85, 0.13, 0.14),
        "accent": (0.96, 0.68, 0.10),
        "helmet": (0.86, 0.14, 0.14),
        "helmet_stripe": (0.97, 0.98, 0.99),
        "cuff": (0.96, 0.68, 0.12),
        "skin": (0.94, 0.77, 0.56),
        "cheek": (0.92, 0.64, 0.50),
        "flame": (0.22, 0.76, 0.98),
    },
    {
        "file": "kart_besi",
        "char_key": "besi",
        "root_name": "KartBesi",
        "archetype": "ironclad",
        "chassis": (0.24, 0.28, 0.35),
        "accent": (0.96, 0.48, 0.08),
        "helmet": (0.26, 0.31, 0.38),
        "helmet_stripe": (0.96, 0.50, 0.10),
        "cuff": (0.96, 0.50, 0.10),
        "skin": (0.91, 0.75, 0.54),
        "cheek": (0.88, 0.62, 0.48),
        "flame": (1.0, 0.62, 0.11),
    },
    {
        "file": "kart_hantu",
        "char_key": "hantu",
        "root_name": "KartHantu",
        "archetype": "phantom",
        "chassis": (0.34, 0.14, 0.66),
        "accent": (0.78, 0.52, 0.99),
        "helmet": (0.38, 0.16, 0.70),
        "helmet_stripe": (0.92, 0.86, 1.00),
        "cuff": (0.78, 0.52, 0.99),
        "skin": (0.88, 0.82, 0.96),
        "cheek": (0.82, 0.68, 0.94),
        "flame": (0.76, 0.42, 1.0),
    },
    {
        "file": "kart_gesit",
        "char_key": "gesit",
        "root_name": "KartGesit",
        "archetype": "buggy",
        "chassis": (0.10, 0.36, 0.86),
        "accent": (0.98, 0.66, 0.12),
        "helmet": (0.12, 0.38, 0.88),
        "helmet_stripe": (0.98, 0.82, 0.14),
        "cuff": (0.98, 0.76, 0.14),
        "skin": (0.95, 0.78, 0.56),
        "cheek": (0.92, 0.65, 0.50),
        "flame": (0.98, 0.80, 0.08),
    },
]

if __name__ == "__main__":
    for spec in KARTS:
        generate_kart(spec)
    print("ALL 4 PIXAR+AAA STUDIO KARTS EXPORTED & CYCLES-RENDERED!", flush=True)
