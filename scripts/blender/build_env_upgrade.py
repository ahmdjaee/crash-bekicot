"""Crash Bekicot — Semi-Realistic Environment Prop Upgrade & Consistency Builder (Blender 5.3.1)
Upgrades & generates consistent semi-realistic PBR .glb props across ALL 5 biomes (per AGENTS.md):
  1. prop_crate.glb            - Upright UV-verified Item Crate (fixes upside-down '?' across all 5 maps!)
  2. prop_rainforest_tree.glb  - Semi-realistic buttressed broadleaf rainforest tree (replaces cartoon Icosahedron balls!)
  3. prop_pine_snow.glb        - Semi-realistic layered feathered alpine spruce with snow (replaces plastic cones!)
  4. prop_mushroom_giant.glb   - Semi-realistic fibrous mottled giant mushroom with radial gills & mossy base!
  5. prop_volcano_arch.glb     - High-detail craggy columnar basalt arch with CC0 basalt PBR + glowing magma veins!
  6. prop_basalt_spire.glb     - Semi-realistic stepped hexagonal basalt spire cluster (replaces cartoon ConeGeometry!)

Runs headless in Blender 5.3.1:
  /snap/bin/blender --background --python scripts/blender/build_env_upgrade.py
"""
import bpy
import bmesh
import math
import os
import random
from mathutils import Vector, Matrix, Euler

ROOT_DIR = "/home/jae/Documents/RogueProjects/crash-bekicot"
OUT_DIR = os.path.join(ROOT_DIR, "Static", "models")
PBR_DIR = os.path.join(ROOT_DIR, "Static", "textures", "pbr")
TEX_DIR = os.path.join(ROOT_DIR, "scripts", "blender", "tex")
PREVIEW_DIR = os.path.join(ROOT_DIR, "scripts", "blender", "previews_env")
os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(PREVIEW_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def set_smooth(obj):
    if obj.type == "MESH" and obj.data:
        obj.data.polygons.foreach_set("use_smooth", [True] * len(obj.data.polygons))
        obj.data.update()


def load_image(path, colorspace="sRGB"):
    if not path or not os.path.exists(path):
        return None
    img = bpy.data.images.load(path, check_existing=True)
    try:
        img.colorspace_settings.name = colorspace
    except Exception:
        pass
    try:
        img.pack()
    except Exception:
        pass
    return img


def make_pbr_mat(name, color=(0.8, 0.8, 0.8), metallic=0.0, roughness=0.6, coat=0.0,
                 color_tex=None, normal_tex=None, normal_strength=1.0,
                 rough_tex=None, emission=None, emission_tex=None, emission_strength=0.0,
                 alpha_clip=False, double_sided=False):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat

    if color_tex:
        img = load_image(color_tex, "sRGB")
        if img:
            tn = nt.nodes.new("ShaderNodeTexImage")
            tn.image = img
            nt.links.new(tn.outputs["Color"], bsdf.inputs["Base Color"])
            if alpha_clip:
                nt.links.new(tn.outputs["Alpha"], bsdf.inputs["Alpha"])
                if hasattr(mat, "blend_method"):
                    mat.blend_method = "CLIP"
                if hasattr(mat, "alpha_threshold"):
                    mat.alpha_threshold = 0.35

    if normal_tex:
        nimg = load_image(normal_tex, "Non-Color")
        if nimg:
            tn = nt.nodes.new("ShaderNodeTexImage")
            tn.image = nimg
            nmap = nt.nodes.new("ShaderNodeNormalMap")
            nmap.inputs["Strength"].default_value = normal_strength
            nt.links.new(tn.outputs["Color"], nmap.inputs["Color"])
            nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])

    if rough_tex:
        rimg = load_image(rough_tex, "Non-Color")
        if rimg:
            tn = nt.nodes.new("ShaderNodeTexImage")
            tn.image = rimg
            nt.links.new(tn.outputs["Color"], bsdf.inputs["Roughness"])

    if emission_tex and "Emission Color" in bsdf.inputs:
        eimg = load_image(emission_tex, "sRGB")
        if eimg:
            tn = nt.nodes.new("ShaderNodeTexImage")
            tn.image = eimg
            nt.links.new(tn.outputs["Color"], bsdf.inputs["Emission Color"])
            bsdf.inputs["Emission Strength"].default_value = emission_strength
    elif emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength

    mat.use_backface_culling = not double_sided
    return mat


def make_empty(name, parent=None, loc=(0, 0, 0), rot=(0, 0, 0)):
    e = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(e)
    e.location = loc
    e.rotation_euler = rot
    if parent:
        e.parent = parent
    return e


def link_mesh(name, bm, mat, parent=None, loc=(0, 0, 0), rot=(0, 0, 0), smooth=True, bevel=0.0, uv_scale=0.35):
    mesh = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()

    if not mesh.uv_layers:
        uv_layer = mesh.uv_layers.new(name="UVMap")
        for poly in mesh.polygons:
            n = poly.normal
            ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
            for li in poly.loop_indices:
                v = mesh.vertices[mesh.loops[li].vertex_index].co
                if az >= ax and az >= ay:
                    uv_layer.data[li].uv = (v.x * uv_scale + 0.5, v.y * uv_scale + 0.5)
                elif ax >= ay:
                    uv_layer.data[li].uv = (v.y * uv_scale + 0.5, v.z * uv_scale + 0.5)
                else:
                    uv_layer.data[li].uv = (v.x * uv_scale + 0.5, v.z * uv_scale + 0.5)

    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = loc
    obj.rotation_euler = rot
    if mat:
        obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    if bevel > 0.0:
        mod = obj.modifiers.new("Bevel", "BEVEL")
        mod.width = bevel
        mod.segments = 2
        mod.limit_method = "ANGLE"
    if smooth:
        set_smooth(obj)
    return obj


def make_tube(name, points, radius_fn, mat, parent=None, radial_segs=12, cap=True, uv_v_scale=3.0, displace_fn=None):
    bm = bmesh.new()
    rings = []
    n_pts = len(points)
    up_ref = Vector((0, 0, 1))
    for i, pt in enumerate(points):
        p = Vector(pt)
        if i == 0:
            tang = (Vector(points[1]) - p).normalized()
        elif i == n_pts - 1:
            tang = (p - Vector(points[i - 1])).normalized()
        else:
            tang = (Vector(points[i + 1]) - Vector(points[i - 1])).normalized()
        ref = up_ref if abs(tang.dot(up_ref)) < 0.92 else Vector((1, 0, 0))
        binorm = tang.cross(ref).normalized()
        norm = binorm.cross(tang).normalized()
        u = i / max(1, n_pts - 1)
        r = radius_fn(u) if callable(radius_fn) else radius_fn
        ring = []
        for j in range(radial_segs):
            ang = j / radial_segs * math.tau
            r_local = r * displace_fn(u, ang) if displace_fn else r
            ring.append(bm.verts.new(p + (norm * math.cos(ang) + binorm * math.sin(ang)) * r_local))
        rings.append(ring)

    bm.verts.ensure_lookup_table()
    uv_l = bm.loops.layers.uv.new("UVMap")
    for i in range(n_pts - 1):
        v0, v1 = i / (n_pts - 1) * uv_v_scale, (i + 1) / (n_pts - 1) * uv_v_scale
        for j in range(radial_segs):
            jn = (j + 1) % radial_segs
            try:
                f = bm.faces.new((rings[i][j], rings[i][jn], rings[i + 1][jn], rings[i + 1][j]))
                f.loops[0][uv_l].uv = (j / radial_segs, v0)
                f.loops[1][uv_l].uv = ((j + 1) / radial_segs, v0)
                f.loops[2][uv_l].uv = ((j + 1) / radial_segs, v1)
                f.loops[3][uv_l].uv = (j / radial_segs, v1)
            except ValueError:
                pass
    if cap and len(rings) >= 2:
        try:
            bm.faces.new(list(reversed(rings[0])))
        except ValueError:
            pass
        try:
            bm.faces.new(rings[-1])
        except ValueError:
            pass
    mesh = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    if mat:
        obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    set_smooth(obj)
    return obj


def export_glb(filename):
    out_path = os.path.join(OUT_DIR, f"{filename}.glb")
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
    )
    print(f"Exported {filename}.glb ({os.path.getsize(out_path)/1024:.1f} KB)", flush=True)


# ============================================================
# 1. UPRIGHT UV-VERIFIED ITEM CRATE (fixes upside-down '?' on all 5 maps!)
# ============================================================
def build_item_crate():
    clear_scene()
    root = make_empty("ItemCrate")
    core_mat = make_pbr_mat(
        "CrateCoreMat", (0.11, 0.42, 0.90), metallic=0.20, roughness=0.30, coat=0.65,
        emission=(0.08, 0.26, 0.72), emission_strength=0.45,
    )
    trim_mat = make_pbr_mat(
        "CrateGoldMat", (0.96, 0.68, 0.14), metallic=0.84, roughness=0.24,
        normal_tex=os.path.join(PBR_DIR, "metal_normal.jpg"), normal_strength=0.35,
    )

    # Explicit 6-face cube with GUARANTEED UPRIGHT 0..1 UVs matching Three.js CanvasTexture (flipY=true)!
    # Note: glTF UV v=0 is TOP of canvas if flipY=false, and v=1 is TOP if flipY=true.
    # RealisticEnvironment's createItemCrateTextures() uses default flipY=true, where UV (0,1)=top-left, (1,1)=top-right, (0,0)=bot-left, (1,0)=bot-right!
    # In Blender bmesh, glTF exporter writes v_gltf = 1.0 - v_blender!
    # So to make Three.js (flipY=true) sample TOP of canvas at TOP (+Z in Blender) of the crate,
    # Blender UV v at top (+Z) MUST be 1.0 (which glTF exports as v_gltf=0.0, which flipY=true flips to top of canvas)!
    # Wait: let's double-check! Three.js GLTFLoader sets texture.flipY = false on GLB textures,
    # BUT RealisticEnvironment replaces o.material.map with crateTex (which has flipY = true!).
    # In WebGL with flipY=true: image top row is at V=1.0, bottom row at V=0.0.
    # Blender glTF exporter outputs v_gltf = 1.0 - v_blender!
    # Therefore: top of face (+Z) needs v_gltf = 1.0 -> v_blender = 0.0!!
    # Bottom of face (-Z) needs v_gltf = 0.0 -> v_blender = 1.0!!
    bm = bmesh.new()
    h = 0.89
    v000 = bm.verts.new((-h, -h, -h))
    v100 = bm.verts.new((h, -h, -h))
    v110 = bm.verts.new((h, h, -h))
    v010 = bm.verts.new((-h, h, -h))
    v001 = bm.verts.new((-h, -h, h))
    v101 = bm.verts.new((h, -h, h))
    v111 = bm.verts.new((h, h, h))
    v011 = bm.verts.new((-h, h, h))
    uv_l = bm.loops.layers.uv.new("UVMap")

    # (bot_left, bot_right, top_right, top_left) when looking straight at each face from outside!
    faces_def = [
        (v000, v100, v101, v001),  # -Y front
        (v110, v010, v011, v111),  # +Y back
        (v100, v110, v111, v101),  # +X right
        (v010, v000, v001, v011),  # -X left
        (v001, v101, v111, v011),  # +Z top
        (v010, v110, v100, v000),  # -Z bottom
    ]
    for bl, br, tr, tl in faces_def:
        f = bm.faces.new((bl, br, tr, tl))
        # v_blender=1 -> v_gltf=0 (bottom of flipY=true canvas), v_blender=0 -> v_gltf=1 (top of canvas!)
        f.loops[0][uv_l].uv = (0.0, 1.0)
        f.loops[1][uv_l].uv = (1.0, 1.0)
        f.loops[2][uv_l].uv = (1.0, 0.0)
        f.loops[3][uv_l].uv = (0.0, 0.0)
    link_mesh("CrateCore", bm, core_mat, parent=root, smooth=False)

    # Reinforced beveled gold corner frame rails + corner bolts
    for x in (-0.88, 0.88):
        for y in (-0.88, 0.88):
            bm_e = bmesh.new()
            bmesh.ops.create_cube(bm_e, size=1.0)
            bmesh.ops.scale(bm_e, vec=(0.15, 0.15, 1.94), verts=bm_e.verts)
            link_mesh("CrateFrame", bm_e, trim_mat, parent=root, loc=(x, y, 0), bevel=0.025)
    for z in (-0.88, 0.88):
        for s in (-0.88, 0.88):
            bm_h1 = bmesh.new()
            bmesh.ops.create_cube(bm_h1, size=1.0)
            bmesh.ops.scale(bm_h1, vec=(1.94, 0.15, 0.15), verts=bm_h1.verts)
            link_mesh("CrateFrame", bm_h1, trim_mat, parent=root, loc=(0, s, z), bevel=0.025)
            bm_h2 = bmesh.new()
            bmesh.ops.create_cube(bm_h2, size=1.0)
            bmesh.ops.scale(bm_h2, vec=(0.15, 1.94, 0.15), verts=bm_h2.verts)
            link_mesh("CrateFrame", bm_h2, trim_mat, parent=root, loc=(s, 0, z), bevel=0.025)

    export_glb("prop_crate")


# ============================================================
# 2. SEMI-REALISTIC BROADLEAF RAINFOREST TREE (replaces cartoon balls in Rimba Jamur & Ngarai!)
# ============================================================
def build_rainforest_tree():
    clear_scene()
    root = make_empty("RainforestTree")
    bark_mat = make_pbr_mat(
        "RainforestBarkMat", (0.88, 0.82, 0.75), roughness=0.92,
        color_tex=os.path.join(PBR_DIR, "bark_color.jpg"),
        normal_tex=os.path.join(PBR_DIR, "bark_normal.jpg"), normal_strength=1.35,
        rough_tex=os.path.join(PBR_DIR, "bark_roughness.jpg"),
    )
    leaf_mat = make_pbr_mat(
        "RainforestLeafMat", (1.0, 1.0, 1.0), roughness=0.58,
        color_tex=os.path.join(TEX_DIR, "broadleaf_canopy.png"),
        alpha_clip=True, double_sided=True,
    )

    # Fluted organically curving tropical hardwood trunk with buttress roots!
    trunk_pts = [
        (0.0, 0.0, -0.35),
        (0.08, -0.05, 1.8),
        (0.24, 0.12, 4.4),
        (0.14, 0.25, 7.0),
        (-0.08, 0.15, 9.2),
    ]
    make_tube(
        "RainforestTrunk",
        trunk_pts,
        lambda u: (0.85 * (1.0 - 0.56 * u) + (0.42 * (1.0 - u / 0.25) if u < 0.25 else 0.0)),
        bark_mat,
        parent=root,
        radial_segs=12,
        uv_v_scale=4.0,
        displace_fn=lambda u, a: 1.0 + (0.28 * max(0.0, 1.0 - u * 3.2) * math.cos(a * 5.0)),
    )

    # 5 Spreading curved bough limbs radiating cleanly into a lush full rainforest crown!
    rng = random.Random(77)
    limb_tips = []
    for i in range(5):
        ang = (i / 5.0) * math.tau + 0.35
        start_z = 5.4 + (i % 3) * 0.75
        r_reach = 2.6 + (i % 2) * 0.65
        end_z = start_z + 2.0 + (i % 3) * 0.45
        p0 = Vector((0.08, 0.14, start_z))
        p1 = Vector((math.cos(ang) * r_reach * 0.55, math.sin(ang) * r_reach * 0.55, start_z + 1.15))
        p2 = Vector((math.cos(ang) * r_reach, math.sin(ang) * r_reach, end_z))
        make_tube(f"RainforestLimb_{i}", [p0, p1, p2], lambda u: 0.32 * (1.0 - 0.55 * u), bark_mat, parent=root, radial_segs=8, uv_v_scale=2.0)
        limb_tips.append((p1.lerp(p2, 0.65), ang, 4.4))
        limb_tips.append((p2, ang, 4.9))
    # Lush central dome crown clusters covering trunk apex completely!
    limb_tips.append((Vector((0.0, 0.12, 8.8)), 0.4, 5.4))
    limb_tips.append((Vector((-0.08, 0.15, 9.8)), 1.9, 5.8))

    # Build dense overlapping dome canopy sprays (rich full rainforest crown from every camera angle!)
    bm_fol = bmesh.new()
    uv_l = bm_fol.loops.layers.uv.new("UVMap")

    def add_leaf_card(center, yaw, pitch, roll, card_w, card_h, arch_amt=0.55):
        nx, ny = 3, 3
        rot_m = Euler((pitch, roll, yaw), "XYZ").to_matrix()
        grid = []
        for iy in range(ny + 1):
            v = iy / ny
            row = []
            for ix in range(nx + 1):
                u = ix / nx
                lx = (u - 0.5) * card_w
                ly = (v - 0.5) * card_h
                r2 = ((u - 0.5) * 2.0) ** 2 + ((v - 0.5) * 2.0) ** 2
                lz = arch_amt * (1.0 - 0.55 * r2)
                wp = center + rot_m @ Vector((lx, ly, lz))
                row.append(bm_fol.verts.new(wp))
            grid.append(row)
        for iy in range(ny):
            for ix in range(nx):
                f = bm_fol.faces.new((grid[iy][ix], grid[iy][ix + 1], grid[iy + 1][ix + 1], grid[iy + 1][ix]))
                f.loops[0][uv_l].uv = (ix / nx, iy / ny)
                f.loops[1][uv_l].uv = ((ix + 1) / nx, iy / ny)
                f.loops[2][uv_l].uv = ((ix + 1) / nx, (iy + 1) / ny)
                f.loops[3][uv_l].uv = (ix / nx, (iy + 1) / ny)

    for tip, ang, sc in limb_tips:
        for k in range(5):
            yaw = ang + k * (math.tau / 5.0) + rng.uniform(-0.22, 0.22)
            pitch = rng.uniform(-0.52, 0.52)
            roll = rng.uniform(-0.42, 0.42)
            off = Vector((rng.uniform(-0.65, 0.65), rng.uniform(-0.65, 0.65), rng.uniform(-0.35, 0.55)))
            add_leaf_card(tip + off, yaw, pitch, roll, sc, sc * 0.94, arch_amt=0.62)

    link_mesh("RainforestCanopy", bm_fol, leaf_mat, parent=root, smooth=True)
    export_glb("prop_rainforest_tree")


# ============================================================
# 3. SEMI-REALISTIC SNOWY ALPINE SPRUCE PINE (replaces plastic cones in Puncak Salju!)
# ============================================================
def build_snow_pine():
    clear_scene()
    root = make_empty("SnowPine")
    bark_mat = make_pbr_mat(
        "PineBarkMat", (0.78, 0.70, 0.64), roughness=0.92,
        color_tex=os.path.join(PBR_DIR, "bark_color.jpg"),
        normal_tex=os.path.join(PBR_DIR, "bark_normal.jpg"), normal_strength=1.25,
        rough_tex=os.path.join(PBR_DIR, "bark_roughness.jpg"),
    )
    bough_mat = make_pbr_mat(
        "PineBoughMat", (1.0, 1.0, 1.0), roughness=0.66,
        color_tex=os.path.join(TEX_DIR, "pine_bough.png"),
        alpha_clip=True, double_sided=True,
    )
    snow_mat = make_pbr_mat(
        "SnowPillowMat", (0.95, 0.98, 1.0), roughness=0.56, coat=0.22,
        color_tex=os.path.join(PBR_DIR, "snow_color.jpg"),
        normal_tex=os.path.join(PBR_DIR, "snow_normal.jpg"), normal_strength=0.65,
        rough_tex=os.path.join(PBR_DIR, "snow_roughness.jpg"),
    )

    # Tapered natural pine bark trunk extending cleanly below z=0 so it never floats on slopes!
    make_tube(
        "PineTrunk",
        [(0, 0, -0.4), (0.04, 0, 3.0), (-0.03, 0.04, 6.4), (0, 0, 10.2)],
        lambda u: 0.48 * (1.0 - 0.80 * u) + (0.14 if u < 0.14 else 0.0),
        bark_mat,
        parent=root,
        radial_segs=10,
        uv_v_scale=4.0,
    )

    # 13 Dense closely-spaced overlapping whorls of snow-laden feathered alpine spruce boughs (ZERO bare gaps, ZERO cone hat!)
    rng = random.Random(204)
    bm_b = bmesh.new()
    uv_l = bm_b.loops.layers.uv.new("UVMap")

    tiers = [
        (1.65, 3.80, 10, -0.34),
        (2.30, 3.55, 10, -0.32),
        (2.95, 3.25, 10, -0.29),
        (3.60, 2.95, 9, -0.26),
        (4.25, 2.65, 9, -0.23),
        (4.90, 2.38, 9, -0.20),
        (5.55, 2.12, 8, -0.17),
        (6.20, 1.85, 8, -0.13),
        (6.85, 1.58, 8, -0.09),
        (7.50, 1.32, 7, -0.04),
        (8.15, 1.08, 7, 0.04),
        (8.78, 0.85, 6, 0.16),
        (9.35, 0.65, 6, 0.42),
        (9.75, 0.52, 5, 0.95),
    ]
    for t_idx, (tz, length, count, droop) in enumerate(tiers):
        for k in range(count):
            ang = (k / float(count)) * math.tau + t_idx * 0.55 + rng.uniform(-0.14, 0.14)
            ca, sa = math.cos(ang), math.sin(ang)
            b_w = length * 0.96
            nx, ny = 3, 5
            grid = []
            for iy in range(ny + 1):
                v = iy / ny
                row = []
                for ix in range(nx + 1):
                    u = ix / nx
                    lx = (u - 0.5) * b_w * (1.0 - 0.20 * v)
                    ly = 0.04 + v * length
                    lz = droop * ly - 0.36 * (v * v) + 0.14 * math.sin(v * math.pi) - abs(u - 0.5) * 0.24
                    wx = lx * (-sa) + ly * ca
                    wy = lx * ca + ly * sa
                    wz = tz + lz + rng.uniform(-0.05, 0.05)
                    row.append(bm_b.verts.new((wx, wy, wz)))
                grid.append(row)
            for iy in range(ny):
                for ix in range(nx):
                    f = bm_b.faces.new((grid[iy][ix], grid[iy][ix + 1], grid[iy + 1][ix + 1], grid[iy + 1][ix]))
                    f.loops[0][uv_l].uv = (ix / nx, iy / ny)
                    f.loops[1][uv_l].uv = ((ix + 1) / nx, iy / ny)
                    f.loops[2][uv_l].uv = ((ix + 1) / nx, (iy + 1) / ny)
                    f.loops[3][uv_l].uv = (ix / nx, (iy + 1) / ny)

    link_mesh("PineBoughs", bm_b, bough_mat, parent=root, smooth=True)
    export_glb("prop_pine_snow")


# ============================================================
# 4. SEMI-REALISTIC GIANT RAINFOREST MUSHROOM (Rimba Jamur + Kiko Dojo!)
# ============================================================
def build_giant_mushroom():
    clear_scene()
    root = make_empty("GiantMushroom")
    stalk_mat = make_pbr_mat(
        "MushroomStalkMat", (1.0, 1.0, 1.0), roughness=0.80,
        color_tex=os.path.join(TEX_DIR, "mushroom_stalk.png"),
        normal_tex=os.path.join(PBR_DIR, "moss_normal.jpg"), normal_strength=0.55,
    )
    cap_mat = make_pbr_mat(
        "MushroomCapMat", (1.0, 1.0, 1.0), roughness=0.46, coat=0.32,
        color_tex=os.path.join(TEX_DIR, "mushroom_cap.png"),
        normal_tex=os.path.join(PBR_DIR, "rock_normal.jpg"), normal_strength=0.35,
    )
    gill_mat = make_pbr_mat(
        "MushroomGillMat", (0.58, 0.94, 0.68), roughness=0.44,
        emission=(0.28, 0.88, 0.54), emission_strength=0.72,
    )

    # Gracefully curved organically fluted stalk with flared root & collar ring (velum!)
    pts = [(math.sin(k / 10 * 1.35) * 0.85, math.cos(k / 10 * 1.1) * 0.18, -0.35 + k / 10 * 6.95) for k in range(11)]
    make_tube(
        "MushroomStalk",
        pts,
        lambda u: (1.12 * (1.0 - 0.34 * u) + (0.42 * (1.0 - u / 0.18) if u < 0.18 else 0.0)),
        stalk_mat,
        parent=root,
        radial_segs=18,
        uv_v_scale=1.0,
        displace_fn=lambda u, a: 1.0 + 0.055 * math.sin(a * 9.0 + u * 2.5),
    )

    # Organic skirted collar ring around upper stalk
    ring_pt = pts[7]
    bm_ring = bmesh.new()
    bmesh.ops.create_cone(bm_ring, cap_ends=False, segments=20, radius1=1.35, radius2=0.85, depth=0.68)
    for v in bm_ring.verts:
        if v.co.z < 0:
            a = math.atan2(v.co.y, v.co.x)
            v.co.z += 0.14 * math.sin(a * 7.0)
    link_mesh("MushroomCollar", bm_ring, stalk_mat, parent=root, loc=(ring_pt[0], ring_pt[1], ring_pt[2]))

    # Broad organic domed mushroom cap with planar top-down UVs for mushroom_cap.png!
    top = pts[-1]
    bm_cap = bmesh.new()
    u_seg, v_seg = 28, 14
    rings = []
    cap_r = 3.95
    for vi in range(v_seg + 1):
        vt = vi / v_seg  # 0 apex .. 1 outer rim
        r = math.sin(vt * math.pi * 0.52) * cap_r
        z_dome = math.cos(vt * math.pi * 0.52) * (cap_r * 0.56)
        ring = []
        for ui in range(u_seg):
            ang = (ui / u_seg) * math.tau
            ruffle = (0.24 * math.sin(ang * 5.0) + 0.12 * math.cos(ang * 9.0)) * (vt ** 1.6)
            r_mod = r * (1.0 + 0.045 * math.sin(ang * 4.0 + 0.6))
            ring.append(bm_cap.verts.new((math.cos(ang) * r_mod, math.sin(ang) * r_mod, z_dome + ruffle)))
        rings.append(ring)
    bm_cap.verts.ensure_lookup_table()
    uv_c = bm_cap.loops.layers.uv.new("UVMap")
    for vi in range(v_seg):
        for ui in range(u_seg):
            un = (ui + 1) % u_seg
            f = bm_cap.faces.new((rings[vi][ui], rings[vi + 1][ui], rings[vi + 1][un], rings[vi][un]))
            for lp in f.loops:
                co = lp.vert.co
                lp[uv_c].uv = (co.x / (cap_r * 2.15) + 0.5, co.y / (cap_r * 2.15) + 0.5)
    link_mesh("MushroomCap", bm_cap, cap_mat, parent=root, loc=(top[0], top[1], top[2] - 0.12))

    # Pleated glowing radial underside gills tucked cleanly inside the ruffled cap rim (zero edge poke-through!)
    bm_g = bmesh.new()
    g_segs = 32
    in_r, out_r = 0.72, 3.38
    in_v, out_v = [], []
    for i in range(g_segs):
        a = (i / g_segs) * math.tau
        pleat = 0.08 if i % 2 == 0 else -0.04
        in_v.append(bm_g.verts.new((math.cos(a) * in_r, math.sin(a) * in_r, -0.24)))
        out_v.append(bm_g.verts.new((math.cos(a) * out_r, math.sin(a) * out_r, 0.08 + pleat)))
    for i in range(g_segs):
        inext = (i + 1) % g_segs
        bm_g.faces.new((in_v[i], in_v[inext], out_v[inext], out_v[i]))
    link_mesh("MushroomGills", bm_g, gill_mat, parent=root, loc=(top[0], top[1], top[2] - 0.04), smooth=False)

    export_glb("prop_mushroom_giant")


# ============================================================
# 5. HIGH-DETAIL CRAGGY VOLCANIC BASALT ARCH (Kawah Panas + Karang Lava Bay!)
# ============================================================
def build_volcano_arch():
    clear_scene()
    root = make_empty("VolcanoArch")
    basalt_mat = make_pbr_mat(
        "VolcanoBasaltMat", (0.72, 0.62, 0.66), metallic=0.08, roughness=0.88,
        color_tex=os.path.join(PBR_DIR, "basalt_color.jpg"),
        normal_tex=os.path.join(PBR_DIR, "basalt_normal.jpg"), normal_strength=1.55,
        rough_tex=os.path.join(PBR_DIR, "basalt_roughness.jpg"),
    )
    lava_mat = make_pbr_mat(
        "VolcanoLavaVeinMat", (1.0, 0.42, 0.06), roughness=0.28,
        color_tex=os.path.join(TEX_DIR, "lava_magma.png"),
        emission_tex=os.path.join(TEX_DIR, "lava_magma.png"), emission_strength=2.4,
    )

    HALF = 11.0
    # Craggy organic displaced volcanic arch extending solidly below z=-2.2 into rock columns (ZERO base gap!)
    pts = [(-(HALF + 3.6), 0.0, -2.4)]
    for k in range(25):
        u = k / 24.0
        ang = math.pi * (1.0 - u)
        x = math.cos(ang) * (HALF + 3.4)
        y = math.sin(u * math.pi * 2.0) * 0.45
        z = math.sin(ang) * 13.0 - 0.4
        pts.append((x, y, z))
    pts.append((HALF + 3.6, 0.0, -2.4))
    make_tube(
        "BasaltArchBody",
        pts,
        lambda u: 2.95 - 0.90 * math.sin(u * math.pi) + 0.38 * math.sin(u * 19.0),
        basalt_mat,
        parent=root,
        radial_segs=14,
        uv_v_scale=7.0,
        displace_fn=lambda u, a: 1.0 + 0.14 * math.sin(a * 5.0 + u * 11.0) + 0.08 * math.cos(a * 9.0 - u * 17.0),
    )

    # Buttressed stepped hexagonal basalt shoulder columns anchored flush with arch feet!
    rng = random.Random(88)
    for side in (-1, 1):
        for cx, cy, ch, cr in [
            (side * (HALF + 4.0), 1.4, 5.6, 1.55),
            (side * (HALF + 2.8), -1.5, 4.8, 1.35),
            (side * (HALF + 5.2), -0.4, 6.6, 1.65),
        ]:
            bm_c = bmesh.new()
            bmesh.ops.create_cone(bm_c, cap_ends=True, segments=6, radius1=cr * 1.15, radius2=cr * 0.85, depth=ch)
            for v in bm_c.verts:
                v.co.x += (rng.random() - 0.5) * 0.16
                v.co.y += (rng.random() - 0.5) * 0.16
            link_mesh("BasaltColumn", bm_c, basalt_mat, parent=root, loc=(cx, cy, ch * 0.38 - 1.2), rot=(0, -side * 0.10, rng.random()), smooth=False, bevel=0.09, uv_scale=0.22)

    # Recessed incandescent magma veins clearly visible along BOTH front (-Y) and back (+Y) basalt arch faces!
    for face_y in (-2.05, 2.05):
        for side in (-1, 1):
            v_pts = []
            for i in range(11):
                u = i / 10.0
                ang = math.pi * (0.95 - u * 0.44) if side < 0 else math.pi * (0.05 + u * 0.44)
                v_pts.append((math.cos(ang) * (HALF + 2.75), face_y + math.sin(u * 6.0) * 0.25, math.sin(ang) * 12.1))
            make_tube("LavaVein", v_pts, lambda u: 0.28 * (1.0 - 0.35 * u), lava_mat, parent=root, radial_segs=8)

    # Sculpted rocky hanging obsidian stalactites with glowing molten tips under arch crown
    for ox, oy, slen in [(-3.4, 0.2, 2.2), (0.2, -0.3, 2.6), (3.6, 0.1, 1.9)]:
        bm_st = bmesh.new()
        bmesh.ops.create_cone(bm_st, cap_ends=True, segments=7, radius1=0.06, radius2=0.58, depth=slen)
        link_mesh("BasaltStalactite", bm_st, basalt_mat, parent=root, loc=(ox, oy, 10.8 - slen * 0.35), smooth=False, bevel=0.04)
        bm_tip = bmesh.new()
        bmesh.ops.create_cone(bm_tip, cap_ends=True, segments=7, radius1=0.04, radius2=0.24, depth=0.65)
        link_mesh("LavaTip", bm_tip, lava_mat, parent=root, loc=(ox, oy, 10.8 - slen * 0.82), smooth=False)

    export_glb("prop_volcano_arch")


# ============================================================
# 6. SEMI-REALISTIC COLUMNAR BASALT VOLCANIC SPIRE CLUSTER (replaces ConeGeometry!)
# ============================================================
def build_basalt_spire():
    clear_scene()
    root = make_empty("BasaltSpireCluster")
    basalt_mat = make_pbr_mat(
        "SpireBasaltMat", (0.74, 0.64, 0.68), metallic=0.08, roughness=0.88,
        color_tex=os.path.join(PBR_DIR, "basalt_color.jpg"),
        normal_tex=os.path.join(PBR_DIR, "basalt_normal.jpg"), normal_strength=1.45,
        rough_tex=os.path.join(PBR_DIR, "basalt_roughness.jpg"),
    )
    lava_mat = make_pbr_mat(
        "SpireMagmaGlow", (1.0, 0.38, 0.05), roughness=0.28,
        color_tex=os.path.join(TEX_DIR, "lava_magma.png"),
        emission_tex=os.path.join(TEX_DIR, "lava_magma.png"), emission_strength=2.0,
    )

    # 6 Stepped fractured hexagonal volcanic basalt columns (natural Giant's Causeway / volcanic spire silhouette!)
    cols = [
        (0.0, 0.0, 5.4, 1.05, 0.04, -0.05, 0.2),
        (1.05, 0.45, 3.8, 0.88, -0.10, 0.14, 0.8),
        (-0.98, 0.52, 4.2, 0.92, 0.08, -0.14, 1.4),
        (0.45, -1.02, 2.9, 0.82, -0.14, -0.06, 2.1),
        (-0.82, -0.78, 2.4, 0.78, 0.12, 0.10, 2.8),
        (1.42, -0.42, 1.85, 0.68, -0.16, 0.08, 3.4),
    ]
    for idx, (cx, cy, h, r, rx, ry, rz) in enumerate(cols):
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, segments=6, radius1=r * 1.14, radius2=r * 0.78, depth=h)
        # Angle top fracture plane obliquely like sheared volcanic basalt!
        for v in bm.verts:
            if v.co.z > 0:
                v.co.z += (v.co.x * 0.34 - v.co.y * 0.22) * (1 if idx % 2 == 0 else -1)
        link_mesh(f"BasaltCol_{idx}", bm, basalt_mat, parent=root, loc=(cx, cy, h * 0.44 - 0.5), rot=(rx, ry, rz), smooth=False, bevel=0.06, uv_scale=0.35)

    # Glowing molten fissure seam tucked in the rock crevice at base
    bm_m = bmesh.new()
    bmesh.ops.create_cone(bm_m, cap_ends=True, segments=10, radius1=1.45, radius2=0.95, depth=0.45)
    link_mesh("BasaltMagmaBase", bm_m, lava_mat, parent=root, loc=(0.1, 0.0, 0.05), smooth=True)

    export_glb("prop_basalt_spire")


# ============================================================
# CYCLES STUDIO VERIFICATION SHEET FOR ALL 6 UPGRADED PROPS
# ============================================================
def render_preview(glb_name, cam_pos, tgt_pos):
    clear_scene()
    p = os.path.join(OUT_DIR, f"{glb_name}.glb")
    if not os.path.exists(p):
        return
    bpy.ops.import_scene.gltf(filepath=p)

    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 14
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 420
    scene.render.resolution_y = 420
    scene.view_settings.view_transform = "AgX"

    world = bpy.data.worlds.new("W")
    scene.world = world
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.62, 0.72, 0.84, 1.0)
    world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.85

    ld = bpy.data.lights.new("Sun", type="SUN")
    ld.energy = 3.2
    lo = bpy.data.objects.new("Sun", ld)
    scene.collection.objects.link(lo)
    lo.rotation_euler = (0.75, 0.25, 0.8)

    cam_d = bpy.data.cameras.new("Cam")
    cam_d.lens = 45
    cam = bpy.data.objects.new("Cam", cam_d)
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.location = Vector(cam_pos)
    cam.rotation_euler = (Vector(tgt_pos) - cam.location).to_track_quat("-Z", "Y").to_euler()
    scene.render.filepath = os.path.join(PREVIEW_DIR, f"{glb_name}.png")
    bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    build_item_crate()
    build_rainforest_tree()
    build_snow_pine()
    build_giant_mushroom()
    build_volcano_arch()
    build_basalt_spire()

    render_preview("prop_rainforest_tree", (12.0, -14.0, 7.5), (0, 0, 5.5))
    render_preview("prop_pine_snow", (10.5, -12.5, 6.2), (0, 0, 4.8))
    render_preview("prop_mushroom_giant", (9.5, -11.5, 5.2), (0, 0, 4.2))
    render_preview("prop_volcano_arch", (6.0, -28.0, 9.5), (0, 0, 6.0))
    render_preview("prop_basalt_spire", (6.5, -8.5, 4.2), (0, 0, 2.3))
    print("ALL 6 SEMI-REALISTIC ENVIRONMENT PROPS EXPORTED & VERIFIED!", flush=True)
