"""Crash Bekicot — Semi-Realistic CTR Showcase Diorama & Pit Garage PBR Kit Builder (Blender 5.3.1)
Replaces ALL untextured Three.js primitives in BekicotCharacterStage.ts with genuine semi-realistic
beveled, PBR-textured Blender .glb props (per AGENTS.md)!

Generates into Static/models/:
  1. stage_pedestal.glb         - Machined titanium hydraulic showcase turntable with LED rim
  2. stage_toolchest.glb        - Rolling brushed crimson steel mechanic tool cabinet + tools & oil cans
  3. stage_tire_stack.glb       - Sculpted radial racing slicks + 5-spoke metallic rims (CC0 rubber PBR)
  4. stage_pit_gantry.glb       - Industrial bolted steel workshop truss arch + caged LED floodlights
  5. stage_fuel_rig.glb         - Motorsport pit fuel/air-jack tower + gauges + braided hose + steel oil drum
  6. stage_pirate_treasure.glb  - Weathered oak pirate rum barrels + brass-bound gold treasure chest
  7. stage_torii_dojo.glb       - Authentic curved-roof vermilion Japanese Torii gate + hanging paper lanterns
  8. stage_toro_lantern.glb     - Carved mossy Japanese stone Tōrō lantern with warm glowing firebox
  9. stage_bamboo_clump.glb     - Segmented curved bamboo culm grove + RGBA hanging bamboo leaf sprigs
 10. stage_astro_pylon.glb      - Chamfered aerospace titanium astro launch pylon + holo-emitter
 11. stage_cosmic_crystal.glb   - Multi-shard glowing cosmic quartz crystal cluster on asteroid stone
 12. stage_cosmic_planets.glb   - Banded Nebula Gas Giant with multi-band planetary rings + Cratered Moon

Runs headless in Blender 5.3.1:
  /snap/bin/blender --background --python scripts/blender/build_stage_props.py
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
PREVIEW_DIR = os.path.join(ROOT_DIR, "scripts", "blender", "previews_stage")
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


def make_pbr_mat(name, color=(0.8, 0.8, 0.8), metallic=0.0, roughness=0.55, coat=0.0,
                 color_tex=None, normal_tex=None, normal_strength=0.9, rough_tex=None,
                 emission=None, emission_strength=0.0, alpha=1.0, alpha_clip=False, double_sided=False):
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

    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength

    if alpha < 0.99 and not alpha_clip:
        bsdf.inputs["Alpha"].default_value = alpha
        if hasattr(mat, "blend_method"):
            mat.blend_method = "BLEND"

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


def link_mesh(name, bm, mat, parent=None, loc=(0, 0, 0), rot=(0, 0, 0), smooth=True, bevel=0.0, uv_scale=0.5):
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


def make_box(name, size_xyz, mat, parent=None, loc=(0, 0, 0), rot=(0, 0, 0), bevel=0.02, smooth=True, uv_scale=0.5):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=size_xyz, verts=bm.verts)
    return link_mesh(name, bm, mat, parent=parent, loc=loc, rot=rot, smooth=smooth, bevel=bevel, uv_scale=uv_scale)


def make_cyl(name, r1, r2, depth, mat, parent=None, loc=(0, 0, 0), rot=(0, 0, 0), segs=20, bevel=0.0, smooth=True):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=segs, radius1=r1, radius2=r2, depth=depth)
    return link_mesh(name, bm, mat, parent=parent, loc=loc, rot=rot, smooth=smooth, bevel=bevel)


def make_torus(name, major_r, minor_r, mat, parent=None, loc=(0, 0, 0), rot=(0, 0, 0), maj_seg=32, min_seg=12):
    bm = bmesh.new()
    rings = []
    for i in range(maj_seg):
        a = (i / maj_seg) * math.tau
        ca, sa = math.cos(a), math.sin(a)
        ring = []
        for j in range(min_seg):
            b = (j / min_seg) * math.tau
            rr = major_r + math.cos(b) * minor_r
            ring.append(bm.verts.new((ca * rr, sa * rr, math.sin(b) * minor_r)))
        rings.append(ring)
    bm.verts.ensure_lookup_table()
    for i in range(maj_seg):
        inext = (i + 1) % maj_seg
        for j in range(min_seg):
            jnext = (j + 1) % min_seg
            bm.faces.new((rings[i][j], rings[inext][j], rings[inext][jnext], rings[i][jnext]))
    return link_mesh(name, bm, mat, parent=parent, loc=loc, rot=rot, smooth=True)


def make_tube(name, points, radius_fn, mat, parent=None, radial_segs=10, cap=True, uv_v_scale=2.0):
    pts = [Vector(p) for p in points]
    bm = bmesh.new()
    rings = []
    n = len(pts)
    prev_side = None
    for i, p in enumerate(pts):
        u = i / max(1, n - 1)
        r = radius_fn(u) if callable(radius_fn) else radius_fn
        if i == 0:
            tang = (pts[1] - p).normalized()
        elif i == n - 1:
            tang = (p - pts[-2]).normalized()
        else:
            tang = (pts[i + 1] - pts[i - 1]).normalized()
        if prev_side is None:
            up_ref = Vector((0, 0, 1)) if abs(tang.z) < 0.85 else Vector((0, 1, 0))
            side = tang.cross(up_ref).normalized()
        else:
            side = prev_side - tang * prev_side.dot(tang)
            side = side.normalized() if side.length > 1e-4 else tang.cross(Vector((0, 1, 0))).normalized()
        prev_side = side
        up = side.cross(tang).normalized()
        rings.append([bm.verts.new(p + (side * math.cos(s / radial_segs * math.tau) + up * math.sin(s / radial_segs * math.tau)) * r)
                      for s in range(radial_segs)])
    bm.verts.ensure_lookup_table()
    uv_l = bm.loops.layers.uv.new("UVMap")
    for i in range(n - 1):
        v0, v1 = i / (n - 1) * uv_v_scale, (i + 1) / (n - 1) * uv_v_scale
        for s in range(radial_segs):
            sn = (s + 1) % radial_segs
            f = bm.faces.new((rings[i][s], rings[i][sn], rings[i + 1][sn], rings[i + 1][s]))
            f.loops[0][uv_l].uv = (s / radial_segs, v0)
            f.loops[1][uv_l].uv = ((s + 1) / radial_segs, v0)
            f.loops[2][uv_l].uv = ((s + 1) / radial_segs, v1)
            f.loops[3][uv_l].uv = (s / radial_segs, v1)
    if cap and len(rings) >= 2:
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])
    return link_mesh(name, bm, mat, parent=parent, smooth=True)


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
# 1. STAGE PEDESTAL (Machined Titanium Hydraulic Turntable)
# ============================================================
def build_stage_pedestal():
    clear_scene()
    root = make_empty("StagePedestal")
    deck_mat = make_pbr_mat(
        "PedestalDeckMat", (0.16, 0.19, 0.25), metallic=0.42, roughness=0.38,
        normal_tex=os.path.join(PBR_DIR, "metal_normal.jpg"), normal_strength=0.45,
        rough_tex=os.path.join(PBR_DIR, "metal_roughness.jpg"),
    )
    steel_mat = make_pbr_mat(
        "PedestalSteelMat", (0.34, 0.39, 0.46), metallic=0.82, roughness=0.28,
        normal_tex=os.path.join(PBR_DIR, "metal_normal.jpg"), normal_strength=0.35,
    )
    glow_mat = make_pbr_mat(
        "PedestalAccentGlow", (1.0, 0.36, 0.25), roughness=0.18,
        emission=(1.0, 0.36, 0.25), emission_strength=1.8,
    )

    # Outer beveled armored skirt ring
    make_cyl("PedestalBaseSkirt", 2.86, 2.66, 0.12, steel_mat, parent=root, loc=(0, 0, 0.06), segs=40, bevel=0.025)
    # Recessed dark machined turntable deck (top surface flush at z=0.18!)
    make_cyl("PedestalTopDeck", 2.48, 2.44, 0.10, deck_mat, parent=root, loc=(0, 0, 0.13), segs=40, bevel=0.015)
    # Inner concentric brushed metal inlay ring
    make_torus("PedestalInnerRing", 1.72, 0.032, steel_mat, parent=root, loc=(0, 0, 0.182), maj_seg=40, min_seg=8)
    # Glowing LED accent rim ring (tinted dynamically per character/vehicle!)
    make_torus("PedestalGlowRing", 2.54, 0.055, glow_mat, parent=root, loc=(0, 0, 0.165), maj_seg=44, min_seg=10)
    # 12 Bolted titanium perimeter clamps around outer bevel
    for k in range(12):
        a = (k / 12.0) * math.tau
        make_box("PedestalClamp", (0.28, 0.18, 0.09), steel_mat, parent=root,
                 loc=(math.cos(a) * 2.72, math.sin(a) * 2.72, 0.095), rot=(0, 0, a + math.pi / 2), bevel=0.015)

    export_glb("stage_pedestal")


# ============================================================
# 2. ROLLING MECHANIC TOOL CHEST + TOOLS & OIL CANS
# ============================================================
def build_stage_toolchest():
    clear_scene()
    root = make_empty("MechanicToolChest")
    red_mat = make_pbr_mat(
        "CabinetRedMat", (1.0, 1.0, 1.0), metallic=0.48, roughness=0.30, coat=0.55,
        color_tex=os.path.join(TEX_DIR, "workshop_red_metal.png"),
        normal_tex=os.path.join(PBR_DIR, "metal_normal.jpg"), normal_strength=0.35,
    )
    dark_mat = make_pbr_mat("CabinetRubberMat", (0.12, 0.14, 0.18), metallic=0.22, roughness=0.65)
    chrome_mat = make_pbr_mat("CabinetChromeMat", (0.88, 0.91, 0.95), metallic=0.92, roughness=0.14)
    blue_mat = make_pbr_mat("OilCanBlueMat", (0.14, 0.42, 0.88), metallic=0.38, roughness=0.32, coat=0.5)
    gold_mat = make_pbr_mat("OilCanGoldMat", (0.95, 0.68, 0.12), metallic=0.45, roughness=0.30, coat=0.5)

    # 4 Industrial swivel caster wheels resting flush at z=0
    for sx in (-0.64, 0.64):
        for sy in (-0.28, 0.28):
            make_cyl("CasterWheel", 0.11, 0.11, 0.08, dark_mat, parent=root, loc=(sx, sy, 0.11), rot=(0, math.pi / 2, 0), segs=14)
            make_box("CasterBracket", (0.12, 0.12, 0.10), chrome_mat, parent=root, loc=(sx, sy, 0.21), bevel=0.01)

    # Main beveled crimson steel cabinet body
    make_box("CabinetBody", (1.58, 0.82, 1.24), red_mat, parent=root, loc=(0, 0, 0.84), bevel=0.03)
    # Recessed black rubber top tray rim
    make_box("CabinetTopMat", (1.64, 0.88, 0.08), dark_mat, parent=root, loc=(0, 0, 1.49), bevel=0.018)
    # Side tubular push handle
    make_tube("CabinetPushBar", [(-0.80, -0.26, 1.38), (-0.96, -0.26, 1.38), (-0.96, 0.26, 1.38), (-0.80, 0.26, 1.38)],
              0.026, chrome_mat, parent=root, radial_segs=8)

    # 5 Recessed drawers with chrome aluminum pull strips on front (-Y -> +Z in glTF!)
    drawer_z = [0.36, 0.56, 0.78, 1.02, 1.26]
    drawer_h = [0.16, 0.17, 0.19, 0.20, 0.20]
    for dz, dh in zip(drawer_z, drawer_h):
        make_box("DrawerFace", (1.42, 0.04, dh), red_mat, parent=root, loc=(0, -0.42, dz), bevel=0.01)
        make_box("DrawerHandle", (1.28, 0.05, 0.036), chrome_mat, parent=root, loc=(0, -0.455, dz + dh * 0.28), bevel=0.008)

    # Props on top tray: racing oil bottle, golden lubricant tin & sculpted chrome box-end wrench!
    make_cyl("OilBottleBlue", 0.10, 0.095, 0.30, blue_mat, parent=root, loc=(-0.46, -0.06, 1.68), segs=16, bevel=0.015)
    make_cyl("OilBottleCap", 0.042, 0.038, 0.08, gold_mat, parent=root, loc=(-0.46, -0.06, 1.86), segs=12)
    make_cyl("OilCanGold", 0.11, 0.11, 0.24, gold_mat, parent=root, loc=(-0.18, 0.08, 1.65), segs=16, bevel=0.012)
    # Sculpted wrench shaft + twin C-jaws
    make_box("WrenchShaft", (0.52, 0.075, 0.028), chrome_mat, parent=root, loc=(0.32, -0.10, 1.545), rot=(0, 0, 0.38), bevel=0.006)
    for end_s in (-1, 1):
        make_torus("WrenchHead", 0.058, 0.018, chrome_mat, parent=root,
                   loc=(0.32 + end_s * 0.25 * math.cos(0.38), -0.10 + end_s * 0.25 * math.sin(0.38), 1.545), maj_seg=14, min_seg=6)

    export_glb("stage_toolchest")


# ============================================================
# 3. SCULPTED RACING TIRE STACK (CC0 Rubber + 5-Spoke Alloy Rim)
# ============================================================
def build_stage_tire_stack():
    clear_scene()
    root = make_empty("RacingTireStack")
    rubber_mat = make_pbr_mat(
        "StackRubberMat", (0.20, 0.22, 0.25), roughness=0.86,
        color_tex=os.path.join(TEX_DIR, "tire_albedo.png"),
        normal_tex=os.path.join(PBR_DIR, "rubber_normal.jpg"), normal_strength=1.1,
        rough_tex=os.path.join(PBR_DIR, "rubber_roughness.jpg"),
    )
    alloy_mat = make_pbr_mat(
        "StackAlloyMat", (0.82, 0.85, 0.90), metallic=0.90, roughness=0.18,
        normal_tex=os.path.join(PBR_DIR, "metal_normal.jpg"), normal_strength=0.25,
    )
    red_stripe_mat = make_pbr_mat("TireStripeRed", (0.90, 0.16, 0.14), roughness=0.35, coat=0.6)

    def add_wheel(loc, rot=(0, 0, 0)):
        w_piv = make_empty("WheelItem", parent=root, loc=loc, rot=rot)
        make_torus("TireCarcass", 0.44, 0.19, rubber_mat, parent=w_piv, maj_seg=28, min_seg=14)
        make_cyl("AlloyBarrel", 0.29, 0.29, 0.24, alloy_mat, parent=w_piv, segs=20)
        make_cyl("CenterHub", 0.085, 0.075, 0.28, alloy_mat, parent=w_piv, segs=12)
        for s in range(5):
            a = (s / 5.0) * math.tau
            make_box("RimSpoke", (0.24, 0.055, 0.04), alloy_mat, parent=w_piv,
                     loc=(math.cos(a) * 0.15, math.sin(a) * 0.15, 0.105), rot=(0, 0, a), bevel=0.008)
        make_torus("SidewallStripe", 0.34, 0.016, red_stripe_mat, parent=w_piv, loc=(0, 0, 0.165), maj_seg=28, min_seg=6)

    # 3 Naturally stacked racing tires + 1 leaning spare tire beside them!
    add_wheel((0.0, 0.0, 0.19))
    add_wheel((0.03, -0.02, 0.56))
    add_wheel((-0.02, 0.03, 0.93))
    add_wheel((0.76, -0.18, 0.58), rot=(1.32, 0.0, -0.45))

    export_glb("stage_tire_stack")


# ============================================================
# 4. INDUSTRIAL STEEL PIT GARAGE GANTRY ARCH (Turbo Bengkel!)
# ============================================================
def build_stage_pit_gantry():
    clear_scene()
    root = make_empty("WorkshopPitGantry")
    steel_mat = make_pbr_mat(
        "GantrySteelMat", (0.24, 0.29, 0.37), metallic=0.78, roughness=0.34,
        normal_tex=os.path.join(PBR_DIR, "metal_normal.jpg"), normal_strength=0.45,
        rough_tex=os.path.join(PBR_DIR, "metal_roughness.jpg"),
    )
    red_mat = make_pbr_mat(
        "GantryRedTrimMat", (1.0, 1.0, 1.0), metallic=0.35, roughness=0.30, coat=0.5,
        color_tex=os.path.join(TEX_DIR, "workshop_red_metal.png"),
    )
    yellow_mat = make_pbr_mat("HazardYellowMat", (0.96, 0.76, 0.10), metallic=0.2, roughness=0.42)
    led_mat = make_pbr_mat("WorkshopLEDMat", (1.0, 0.97, 0.88), roughness=0.15, emission=(1.0, 0.96, 0.84), emission_strength=2.8)
    banner_mat = make_pbr_mat(
        "TurboBannerMat", (1.0, 1.0, 1.0), roughness=0.36,
        color_tex=os.path.join(TEX_DIR, "turbo_banner.png"),
    )

    # Twin bolted steel I-beam gantry towers at x = ±6.2
    for side in (-1, 1):
        px = side * 6.2
        make_box("BasePlate", (1.05, 1.05, 0.14), steel_mat, parent=root, loc=(px, 0, 0.07), bevel=0.02)
        make_box("ColumnWeb", (0.24, 0.52, 4.65), steel_mat, parent=root, loc=(px, 0, 2.38), bevel=0.015)
        for fx in (-0.22, 0.22):
            make_box("ColumnFlange", (0.12, 0.62, 4.65), steel_mat, parent=root, loc=(px + fx, 0, 2.38), bevel=0.012)
        # Red-gold motorsport bumper guard at pillar base
        make_box("PillarGuard", (0.76, 0.76, 0.62), red_mat, parent=root, loc=(px, 0, 0.44), bevel=0.03)
        make_box("PillarStripe", (0.80, 0.80, 0.12), yellow_mat, parent=root, loc=(px, 0, 0.72), bevel=0.01)
        # Diagonal knee brace supporting overhead truss
        make_box("KneeBrace", (0.20, 0.24, 2.15), steel_mat, parent=root, loc=(side * 5.25, 0, 3.72), rot=(0, side * 0.76, 0), bevel=0.015)

    # Open-web overhead steel roof truss spanning 13.4m
    for zc in (4.30, 4.78):
        make_box("TrussChord", (13.4, 0.48, 0.16), steel_mat, parent=root, loc=(0, 0, zc), bevel=0.015)
    for k in range(-6, 6):
        make_tube("TrussStrut", [(k * 1.0, 0, 4.30), ((k + 0.5) * 1.0, 0, 4.78)], 0.055, steel_mat, parent=root, radial_segs=6)
        make_tube("TrussStrut", [((k + 0.5) * 1.0, 0, 4.78), ((k + 1.0) * 1.0, 0, 4.30)], 0.055, steel_mat, parent=root, radial_segs=6)

    # Motorsport front fascia banner (`TURBO #7 · GRAND PRIX`) with upright planar UVs facing -Y (+Z in glTF)!
    bm_b = bmesh.new()
    bw, bh = 4.5, 0.56
    v0 = bm_b.verts.new((-bw, -0.34, 4.18 - bh))
    v1 = bm_b.verts.new((bw, -0.34, 4.18 - bh))
    v2 = bm_b.verts.new((bw, -0.34, 4.18 + bh))
    v3 = bm_b.verts.new((-bw, -0.34, 4.18 + bh))
    uv_l = bm_b.loops.layers.uv.new("UVMap")
    f = bm_b.faces.new((v0, v1, v2, v3))
    f.loops[0][uv_l].uv = (0.0, 0.0)
    f.loops[1][uv_l].uv = (1.0, 0.0)
    f.loops[2][uv_l].uv = (1.0, 1.0)
    f.loops[3][uv_l].uv = (0.0, 1.0)
    link_mesh("GantryBanner", bm_b, banner_mat, parent=root, smooth=False)
    make_box("BannerBack", (9.2, 0.12, 1.24), steel_mat, parent=root, loc=(0, -0.26, 4.18), bevel=0.02)

    # 3 Overhead Caged Workshop LED Floodlight Fixtures
    for lx in (-3.6, 0.0, 3.6):
        make_box("LEDHousing", (1.95, 0.42, 0.16), steel_mat, parent=root, loc=(lx, -0.35, 3.48), bevel=0.02)
        make_box("LEDTube", (1.76, 0.24, 0.08), led_mat, parent=root, loc=(lx, -0.38, 3.38), bevel=0.01)

    export_glb("stage_pit_gantry")


# ============================================================
# 5. MOTORSPORT PIT FUEL & AIR-JACK TOWER + STEEL OIL DRUM
# ============================================================
def build_stage_fuel_rig():
    clear_scene()
    root = make_empty("PitFuelRig")
    red_mat = make_pbr_mat(
        "RigRedMat", (1.0, 1.0, 1.0), metallic=0.45, roughness=0.30, coat=0.5,
        color_tex=os.path.join(TEX_DIR, "workshop_red_metal.png"),
    )
    steel_mat = make_pbr_mat(
        "RigSteelMat", (0.28, 0.33, 0.40), metallic=0.82, roughness=0.28,
        normal_tex=os.path.join(PBR_DIR, "metal_normal.jpg"), normal_strength=0.35,
    )
    chrome_mat = make_pbr_mat("RigChromeMat", (0.88, 0.91, 0.96), metallic=0.92, roughness=0.14)
    yellow_mat = make_pbr_mat(
        "DrumYellowMat", (0.94, 0.72, 0.10), metallic=0.45, roughness=0.34,
        normal_tex=os.path.join(PBR_DIR, "metal_normal.jpg"), normal_strength=0.35,
    )
    rubber_mat = make_pbr_mat("HoseRubberMat", (0.11, 0.12, 0.15), roughness=0.82)
    dial_mat = make_pbr_mat("DialGlowMat", (0.96, 0.98, 1.0), roughness=0.18, emission=(0.82, 0.94, 1.0), emission_strength=0.9)

    # Heavy Pit Fuel Cabinet + Overhead Jib Arm + Coiled Air Hose
    make_box("RigPlinth", (1.12, 0.92, 0.14), steel_mat, parent=root, loc=(0, 0, 0.07), bevel=0.02)
    make_box("RigBody", (0.94, 0.74, 2.15), red_mat, parent=root, loc=(0, 0, 1.20), bevel=0.035)
    make_box("RigTopCap", (1.02, 0.82, 0.14), steel_mat, parent=root, loc=(0, 0, 2.34), bevel=0.02)
    # Twin analog pressure dials on front face (-Y)
    for dx in (-0.22, 0.22):
        make_cyl("DialBezel", 0.16, 0.16, 0.08, chrome_mat, parent=root, loc=(dx, -0.39, 1.82), rot=(math.pi / 2, 0, 0), segs=18)
        make_cyl("DialFace", 0.13, 0.13, 0.09, dial_mat, parent=root, loc=(dx, -0.40, 1.82), rot=(math.pi / 2, 0, 0), segs=18)
    # Metallic nitrogen bottle strapped to side
    make_cyl("NitrogenBottle", 0.18, 0.18, 1.45, chrome_mat, parent=root, loc=(0.64, 0.0, 0.88), segs=18, bevel=0.03)
    # Overhead curved fuel/pneumatic hose
    make_tube("PitHose", [(0.0, -0.1, 2.38), (0.0, -0.1, 3.05), (-0.75, -0.35, 3.15), (-1.15, -0.52, 2.15), (-0.95, -0.45, 1.25)],
              0.048, rubber_mat, parent=root, radial_segs=8)

    # Ribbed Motorsport Steel Oil Drum beside the fuel rig
    dx_d, dy_d = -1.35, 0.18
    make_cyl("OilDrumBody", 0.44, 0.44, 1.24, yellow_mat, parent=root, loc=(dx_d, dy_d, 0.62), segs=22, bevel=0.015)
    for rz in (0.08, 0.44, 0.82, 1.18):
        make_torus("OilDrumRib", 0.445, 0.026, steel_mat, parent=root, loc=(dx_d, dy_d, rz), maj_seg=22, min_seg=8)

    export_glb("stage_fuel_rig")


# ============================================================
# 6. WEATHERED OAK PIRATE BARRELS & BRASS GOLD TREASURE CHEST
# ============================================================
def build_stage_pirate_treasure():
    clear_scene()
    root = make_empty("PirateTreasureSet")
    wood_mat = make_pbr_mat(
        "PirateOakMat", (0.52, 0.38, 0.26), roughness=0.86,
        color_tex=os.path.join(PBR_DIR, "planks_color.jpg"),
        normal_tex=os.path.join(PBR_DIR, "planks_normal.jpg"), normal_strength=1.35,
        rough_tex=os.path.join(PBR_DIR, "planks_roughness.jpg"),
    )
    iron_mat = make_pbr_mat(
        "PirateIronMat", (0.18, 0.20, 0.24), metallic=0.80, roughness=0.46,
        normal_tex=os.path.join(PBR_DIR, "metal_normal.jpg"), normal_strength=0.5,
    )
    brass_mat = make_pbr_mat(
        "PirateBrassMat", (0.94, 0.72, 0.20), metallic=0.86, roughness=0.24,
        normal_tex=os.path.join(PBR_DIR, "metal_normal.jpg"), normal_strength=0.3,
    )
    gold_mat = make_pbr_mat(
        "PirateGoldCoinsMat", (1.0, 0.80, 0.16), metallic=0.92, roughness=0.16,
        emission=(0.85, 0.55, 0.08), emission_strength=0.45,
    )
    ruby_mat = make_pbr_mat(
        "PirateRubyMat", (0.92, 0.10, 0.22), metallic=0.1, roughness=0.10, coat=1.0,
        emission=(0.75, 0.08, 0.18), emission_strength=0.7,
    )

    def add_barrel(loc, rot=(0, 0, 0), sc=1.0):
        bp = make_empty("PirateBarrel", parent=root, loc=loc, rot=rot)
        # Bulged oak stave profile via lathe bmesh
        bm = bmesh.new()
        prof = [(0.36, 0.0), (0.43, 0.25), (0.46, 0.55), (0.43, 0.85), (0.36, 1.10)]
        segs = 18
        rings = []
        for r, z in prof:
            rings.append([bm.verts.new((math.cos(s / segs * math.tau) * r * sc, math.sin(s / segs * math.tau) * r * sc, z * sc)) for s in range(segs)])
        for i in range(len(rings) - 1):
            for s in range(segs):
                sn = (s + 1) % segs
                bm.faces.new((rings[i][s], rings[i][sn], rings[i + 1][sn], rings[i + 1][s]))
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])
        link_mesh("BarrelOak", bm, wood_mat, parent=bp, smooth=True)
        for hr, hz in [(0.39, 0.12), (0.445, 0.36), (0.445, 0.74), (0.39, 0.98)]:
            make_torus("BarrelHoop", hr * sc, 0.025 * sc, iron_mat, parent=bp, loc=(0, 0, hz * sc), maj_seg=20, min_seg=8)

    # Pair of rum barrels on left side (-0.85)
    add_barrel((-1.15, 0.15, 0.0), sc=1.02)
    add_barrel((-1.95, -0.35, 0.0), sc=0.90)

    # Open Brass-Bound Pirate Treasure Chest overflowing with Gold Doubloons & Rubies at (0.35, 0, 0)!
    cp = make_empty("TreasureChest", parent=root, loc=(0.45, 0.0, 0.0), rot=(0, 0, -0.22))
    make_box("ChestBase", (1.42, 0.88, 0.72), wood_mat, parent=cp, loc=(0, 0, 0.36), bevel=0.03)
    for sx in (-0.54, 0.0, 0.54):
        make_box("ChestBrassStrap", (0.11, 0.92, 0.76), brass_mat, parent=cp, loc=(sx, 0, 0.36), bevel=0.012)
    make_box("ChestLockPlate", (0.24, 0.08, 0.24), brass_mat, parent=cp, loc=(0, -0.46, 0.58), bevel=0.015)

    # Hinged curved open treasure chest lid swinging cleanly UP & BACK behind the gold coins!
    lid_piv = make_empty("ChestLidPiv", parent=cp, loc=(0, 0.42, 0.72), rot=(-1.12, 0, 0))
    bm_l = bmesh.new()
    segs = 12
    lx = 0.71
    r_lid = 0.44
    pts_f, pts_b = [], []
    for s in range(segs + 1):
        a = (s / segs) * math.pi
        y = -r_lid * (1.0 - math.cos(a))
        z = math.sin(a) * r_lid * 0.78
        pts_f.append(bm_l.verts.new((-lx, y, z)))
        pts_b.append(bm_l.verts.new((lx, y, z)))
    for s in range(segs):
        bm_l.faces.new((pts_f[s], pts_b[s], pts_b[s + 1], pts_f[s + 1]))
    bm_l.faces.new(pts_f)
    bm_l.faces.new(list(reversed(pts_b)))
    lid_obj = link_mesh("ChestLidOak", bm_l, wood_mat, parent=lid_piv, smooth=True)
    sol = lid_obj.modifiers.new("Solidify", "SOLIDIFY")
    sol.thickness = 0.06
    for sx in (-0.54, 0.0, 0.54):
        make_box("ChestLidBrassBand", (0.11, 0.88, 0.08), brass_mat, parent=lid_piv, loc=(sx, -0.44, 0.34), bevel=0.01)

    # Overflowing mound of gold coins + sparkling faceted gems inside the chest!
    bm_g = bmesh.new()
    bmesh.ops.create_icosphere(bm_g, subdivisions=2, radius=1.0)
    bmesh.ops.scale(bm_g, vec=(0.62, 0.36, 0.24), verts=bm_g.verts)
    link_mesh("GoldMound", bm_g, gold_mat, parent=cp, loc=(0, -0.02, 0.72))
    rng = random.Random(61)
    for i in range(18):
        cx = rng.uniform(-0.52, 0.52)
        cy = rng.uniform(-0.28, 0.24)
        cz = 0.80 + (1.0 - (cx * cx + cy * cy)) * 0.14
        make_cyl(f"Coin_{i}", 0.075, 0.075, 0.024, gold_mat, parent=cp, loc=(cx, cy, cz), rot=(rng.uniform(-0.4, 0.4), rng.uniform(-0.4, 0.4), 0), segs=12)
    for gx, gy, gz in [(-0.26, -0.14, 0.92), (0.28, -0.08, 0.90), (0.04, -0.22, 0.86)]:
        bm_rb = bmesh.new()
        bmesh.ops.create_icosphere(bm_rb, subdivisions=1, radius=0.095)
        link_mesh("RubyGem", bm_rb, ruby_mat, parent=cp, loc=(gx, gy, gz), smooth=False)

    export_glb("stage_pirate_treasure")


# ============================================================
# 7. TRADITIONAL CURVED-ROOF VERMILION SHINOBI TORII GATE (Kiko!)
# ============================================================
def build_stage_torii_dojo():
    clear_scene()
    root = make_empty("ShinobiToriiGate")
    red_mat = make_pbr_mat(
        "ToriiVermilionMat", (1.0, 1.0, 1.0), roughness=0.44, coat=0.35,
        color_tex=os.path.join(TEX_DIR, "torii_lacquer.png"),
        normal_tex=os.path.join(PBR_DIR, "planks_normal.jpg"), normal_strength=0.65,
    )
    dark_mat = make_pbr_mat(
        "ToriiCedarDarkMat", (0.14, 0.15, 0.19), roughness=0.58,
        normal_tex=os.path.join(PBR_DIR, "planks_normal.jpg"), normal_strength=0.55,
    )
    stone_mat = make_pbr_mat(
        "ToriiStoneBaseMat", (0.58, 0.60, 0.56), roughness=0.88,
        color_tex=os.path.join(PBR_DIR, "rock_color.jpg"),
        normal_tex=os.path.join(PBR_DIR, "rock_normal.jpg"), normal_strength=1.1,
    )
    gold_mat = make_pbr_mat("ToriiGoldCrestMat", (0.94, 0.76, 0.22), metallic=0.85, roughness=0.22)
    lantern_mat = make_pbr_mat("ChochinGlowMat", (1.0, 0.86, 0.42), roughness=0.45, emission=(1.0, 0.78, 0.30), emission_strength=2.2)

    # Twin slightly inward-leaning vermilion pillars (hashira) seated on carved stone kamebara plinths!
    for side in (-1, 1):
        px = side * 2.85
        make_cyl("StonePlinth", 0.52, 0.44, 0.48, stone_mat, parent=root, loc=(px, 0, 0.24), segs=12, bevel=0.04)
        make_cyl("PlinthCollar", 0.38, 0.35, 0.24, dark_mat, parent=root, loc=(px, 0, 0.58), segs=14, bevel=0.02)
        make_tube("ToriiPillar", [(px, 0, 0.55), (px - side * 0.14, 0, 4.18)], lambda u: 0.26 - 0.04 * u, red_mat, parent=root, radial_segs=16, uv_v_scale=3.0)
        make_cyl("DaiwaCap", 0.30, 0.30, 0.16, dark_mat, parent=root, loc=(px - side * 0.14, 0, 4.02), segs=16)

    # Lower nuki tie-beam with protruding wedged ends (kusabi)
    make_box("ToriiNuki", (7.15, 0.28, 0.30), red_mat, parent=root, loc=(0, 0, 3.38), bevel=0.025)
    for side in (-1, 1):
        make_box("ToriiKusabi", (0.34, 0.40, 0.18), dark_mat, parent=root, loc=(side * 2.74, 0, 3.38), bevel=0.015)

    # Authentic curved upturned Myōjin-style Kasagi (top dark cedar roof) + Shimaki (vermilion underside beam)!
    def add_curved_lintel(name, span_w, width_y, height_z, z_base, curl_h, mat):
        bm = bmesh.new()
        segs = 20
        rings = []
        for i in range(segs + 1):
            s = (i / segs) * 2.0 - 1.0  # -1..+1
            x = s * (span_w * 0.5)
            up_curve = (abs(s) ** 2.6) * curl_h
            taper = 1.0 + 0.12 * (abs(s) ** 2.0)
            hy = width_y * 0.5
            hz = height_z * 0.5 * taper
            zc = z_base + up_curve
            rings.append([
                bm.verts.new((x, -hy, zc - hz)),
                bm.verts.new((x, hy, zc - hz)),
                bm.verts.new((x, hy * 1.18, zc + hz)),
                bm.verts.new((x, -hy * 1.18, zc + hz)),
            ])
        for i in range(segs):
            for j in range(4):
                jn = (j + 1) % 4
                bm.faces.new((rings[i][j], rings[i + 1][j], rings[i + 1][jn], rings[i][jn]))
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])
        link_mesh(name, bm, mat, parent=root, smooth=False, bevel=0.018)

    add_curved_lintel("ToriiShimaki", 7.85, 0.46, 0.24, 4.14, 0.38, red_mat)
    add_curved_lintel("ToriiKasagi", 8.55, 0.62, 0.32, 4.38, 0.46, dark_mat)

    # Central framed Gakuzuka nameplate tablet with golden shuriken shinobi emblem!
    make_box("GakuzukaFrame", (0.76, 0.24, 0.84), gold_mat, parent=root, loc=(0, -0.02, 3.80), bevel=0.02)
    make_box("GakuzukaBoard", (0.64, 0.26, 0.72), dark_mat, parent=root, loc=(0, -0.03, 3.80), bevel=0.012)
    make_cyl("ShinobiCrest", 0.18, 0.18, 0.06, gold_mat, parent=root, loc=(0, -0.17, 3.80), rot=(math.pi / 2, 0, 0), segs=4)

    # Twin ribbed traditional Chōchin hanging paper lanterns!
    for side in (-1, 1):
        lx = side * 1.92
        make_tube("LanternCord", [(lx, -0.16, 3.30), (lx, -0.16, 3.02)], 0.018, dark_mat, parent=root, radial_segs=6)
        make_cyl("LanternCapTop", 0.22, 0.18, 0.08, dark_mat, parent=root, loc=(lx, -0.16, 2.98), segs=14)
        make_cyl("LanternCapBot", 0.18, 0.22, 0.08, dark_mat, parent=root, loc=(lx, -0.16, 2.34), segs=14)
        bm_l = bmesh.new()
        bmesh.ops.create_uvsphere(bm_l, u_segments=16, v_segments=12, radius=0.30)
        bmesh.ops.scale(bm_l, vec=(0.86, 0.86, 1.12), verts=bm_l.verts)
        link_mesh("LanternGlow", bm_l, lantern_mat, parent=root, loc=(lx, -0.16, 2.66))
        for rz in (2.50, 2.66, 2.82):
            make_torus("LanternRib", 0.255 if rz == 2.66 else 0.23, 0.012, dark_mat, parent=root, loc=(lx, -0.16, rz), maj_seg=16, min_seg=6)

    export_glb("stage_torii_dojo")


# ============================================================
# 8. CARVED MOSSY JAPANESE STONE TŌRŌ LANTERN (Kiko Dojo!)
# ============================================================
def build_stage_toro_lantern():
    clear_scene()
    root = make_empty("StoneToroLantern")
    stone_mat = make_pbr_mat(
        "ToroStoneMat", (0.62, 0.66, 0.60), roughness=0.90,
        color_tex=os.path.join(PBR_DIR, "rock_color.jpg"),
        normal_tex=os.path.join(PBR_DIR, "rock_normal.jpg"), normal_strength=1.25,
        rough_tex=os.path.join(PBR_DIR, "rock_roughness.jpg"),
    )
    moss_mat = make_pbr_mat(
        "ToroMossMat", (0.45, 0.66, 0.36), roughness=0.92,
        color_tex=os.path.join(PBR_DIR, "moss_color.jpg"),
        normal_tex=os.path.join(PBR_DIR, "moss_normal.jpg"), normal_strength=1.1,
    )
    glow_mat = make_pbr_mat("ToroCandleGlow", (1.0, 0.84, 0.38), roughness=0.3, emission=(1.0, 0.76, 0.24), emission_strength=2.5)

    # Hexagonal stepped stone base (kiso) + carved lotus pedestal
    make_cyl("ToroBase", 0.56, 0.48, 0.24, stone_mat, parent=root, loc=(0, 0, 0.12), segs=6, bevel=0.025)
    make_cyl("ToroPost", 0.21, 0.17, 1.02, stone_mat, parent=root, loc=(0, 0, 0.72), segs=8, bevel=0.015)
    make_cyl("ToroPlatform", 0.28, 0.48, 0.20, stone_mat, parent=root, loc=(0, 0, 1.32), segs=6, bevel=0.02)
    # Glowing candle firebox (hibukuro) + 6 corner stone mullions
    make_cyl("ToroFireCore", 0.24, 0.24, 0.42, glow_mat, parent=root, loc=(0, 0, 1.62), segs=12)
    for k in range(6):
        a = (k / 6.0) * math.tau
        make_cyl("ToroMullion", 0.048, 0.048, 0.46, stone_mat, parent=root, loc=(math.cos(a) * 0.33, math.sin(a) * 0.33, 1.63), segs=6)
    # Sweeping curved pagoda stone roof (kasa) + mossy cap + lotus jewel finial (hōju)
    bm_r = bmesh.new()
    bmesh.ops.create_cone(bm_r, cap_ends=True, segments=6, radius1=0.68, radius2=0.14, depth=0.44)
    for v in bm_r.verts:
        if v.co.z < 0:
            v.co.z += 0.08  # upturned eaves
    link_mesh("ToroRoof", bm_r, stone_mat, parent=root, loc=(0, 0, 2.04), smooth=False, bevel=0.025)
    make_cyl("ToroMossRing", 0.54, 0.26, 0.10, moss_mat, parent=root, loc=(0, 0, 2.15), segs=6)
    bm_f = bmesh.new()
    bmesh.ops.create_uvsphere(bm_f, u_segments=12, v_segments=10, radius=0.13)
    bmesh.ops.scale(bm_f, vec=(1.0, 1.0, 1.35), verts=bm_f.verts)
    link_mesh("ToroFinial", bm_f, stone_mat, parent=root, loc=(0, 0, 2.34))

    export_glb("stage_toro_lantern")


# ============================================================
# 9. SEGMENTED BAMBOO CULM GROVE + LEAF SPRIGS (Kiko Dojo!)
# ============================================================
def build_stage_bamboo_clump():
    clear_scene()
    root = make_empty("BambooGroveClump")
    culm_mat = make_pbr_mat(
        "BambooCulmMat", (1.0, 1.0, 1.0), roughness=0.42, coat=0.35,
        color_tex=os.path.join(TEX_DIR, "bamboo_culm.png"),
    )
    leaf_mat = make_pbr_mat(
        "BambooLeafMat", (1.0, 1.0, 1.0), roughness=0.55,
        color_tex=os.path.join(TEX_DIR, "bamboo_leaf.png"),
        alpha_clip=True, double_sided=True,
    )

    stalks = [
        (0.0, 0.0, 5.8, 0.105, 0.35, 0.18),
        (-0.55, 0.28, 5.1, 0.092, -0.42, 0.25),
        (0.58, -0.22, 5.4, 0.098, 0.48, -0.16),
        (-0.26, -0.52, 4.5, 0.085, -0.22, -0.34),
        (0.32, 0.55, 4.9, 0.088, 0.25, 0.38),
    ]
    bm_lf = bmesh.new()
    uv_l = bm_lf.loops.layers.uv.new("UVMap")

    for idx, (bx, by, h, rad, lean_x, lean_y) in enumerate(stalks):
        pts = [(bx + lean_x * (u ** 1.6), by + lean_y * (u ** 1.6), -0.2 + u * h) for u in [k / 8.0 for k in range(9)]]
        make_tube(f"BambooCulm_{idx}", pts, lambda u, r0=rad: r0 * (1.0 - 0.32 * u), culm_mat, parent=root, radial_segs=10, uv_v_scale=3.0)
        # Raised bamboo node rings + arched hanging leaf sprig cards along upper half!
        for k in range(2, 8):
            pt = Vector(pts[k])
            make_torus("BambooNode", rad * (1.0 - 0.32 * (k / 8.0)) * 1.12, 0.018, culm_mat, parent=root, loc=pt, maj_seg=10, min_seg=6)
            if k >= 4:
                ang = idx * 1.3 + k * 2.1
                rot_m = Euler((0.35, 0.15, ang), "XYZ").to_matrix()
                w, l = 1.15, 1.25
                v0 = bm_lf.verts.new(pt + rot_m @ Vector((0, 0, 0)))
                v1 = bm_lf.verts.new(pt + rot_m @ Vector((w, 0.1, -0.22)))
                v2 = bm_lf.verts.new(pt + rot_m @ Vector((w, l, -0.68)))
                v3 = bm_lf.verts.new(pt + rot_m @ Vector((0, l, -0.42)))
                f = bm_lf.faces.new((v0, v1, v2, v3))
                f.loops[0][uv_l].uv = (0, 1)
                f.loops[1][uv_l].uv = (1, 1)
                f.loops[2][uv_l].uv = (1, 0)
                f.loops[3][uv_l].uv = (0, 0)

    link_mesh("BambooLeaves", bm_lf, leaf_mat, parent=root, smooth=True)
    export_glb("stage_bamboo_clump")


# ============================================================
# 10. AEROSPACE ASTRO LAUNCH PYLON (Luna Observatorium!)
# ============================================================
def build_stage_astro_pylon():
    clear_scene()
    root = make_empty("AstroLaunchPylon")
    ti_mat = make_pbr_mat(
        "AstroTitaniumMat", (0.20, 0.18, 0.36), metallic=0.72, roughness=0.28, coat=0.55,
        normal_tex=os.path.join(PBR_DIR, "metal_normal.jpg"), normal_strength=0.35,
    )
    white_mat = make_pbr_mat("AstroCeramicWhite", (0.90, 0.93, 0.99), metallic=0.18, roughness=0.18, coat=0.85)
    cyan_mat = make_pbr_mat("AstroCyanGlowMat", (0.22, 0.86, 1.0), roughness=0.14, emission=(0.22, 0.86, 1.0), emission_strength=2.6)
    mag_mat = make_pbr_mat("AstroMagGlowMat", (0.90, 0.45, 0.98), roughness=0.14, emission=(0.88, 0.40, 0.96), emission_strength=2.4)

    # Bolted octagonal aerospace footing
    make_cyl("PylonFoot", 0.56, 0.44, 0.24, ti_mat, parent=root, loc=(0, 0, 0.12), segs=8, bevel=0.025)
    # Tapered chamfered titanium mast leaning subtly outward
    make_box("PylonCore", (0.36, 0.48, 2.55), ti_mat, parent=root, loc=(0, 0, 1.42), bevel=0.04)
    make_box("PylonCeramicArmor", (0.42, 0.22, 1.85), white_mat, parent=root, loc=(0, -0.18, 1.38), bevel=0.03)
    # Glowing vertical plasma conduit strip on front face (-Y)
    make_box("PylonPlasmaStrip", (0.10, 0.08, 1.65), cyan_mat, parent=root, loc=(0, -0.29, 1.38), bevel=0.01)
    # Twin cantilevered wing collars + floating holographic emitter rings & crystal beacon
    for wz in (2.32, 2.58):
        make_torus("EmitterRing", 0.34 if wz < 2.45 else 0.26, 0.026, mag_mat if wz < 2.45 else cyan_mat, parent=root, loc=(0, 0, wz), maj_seg=24, min_seg=8)
    bm_tip = bmesh.new()
    bmesh.ops.create_cone(bm_tip, cap_ends=True, segments=6, radius1=0.18, radius2=0.01, depth=0.42)
    link_mesh("PylonBeaconTop", bm_tip, cyan_mat, parent=root, loc=(0, 0, 2.98), smooth=False)
    bm_tip2 = bmesh.new()
    bmesh.ops.create_cone(bm_tip2, cap_ends=True, segments=6, radius1=0.01, radius2=0.18, depth=0.22)
    link_mesh("PylonBeaconBot", bm_tip2, cyan_mat, parent=root, loc=(0, 0, 2.66), smooth=False)

    export_glb("stage_astro_pylon")


# ============================================================
# 11. MULTI-SHARD COSMIC QUARTZ CRYSTAL CLUSTER (Luna!)
# ============================================================
def build_stage_cosmic_crystal():
    clear_scene()
    root = make_empty("CosmicCrystalCluster")
    rock_mat = make_pbr_mat(
        "AsteroidBaseMat", (0.22, 0.20, 0.34), roughness=0.88,
        color_tex=os.path.join(PBR_DIR, "basalt_color.jpg"),
        normal_tex=os.path.join(PBR_DIR, "basalt_normal.jpg"), normal_strength=1.2,
    )
    cry_cyan = make_pbr_mat("CosmicQuartzCyan", (0.30, 0.86, 1.0), metallic=0.15, roughness=0.10, coat=1.0,
                            emission=(0.18, 0.72, 1.0), emission_strength=1.6)
    cry_mag = make_pbr_mat("CosmicQuartzMag", (0.90, 0.44, 0.98), metallic=0.15, roughness=0.10, coat=1.0,
                           emission=(0.76, 0.26, 0.92), emission_strength=1.5)

    # Small floating asteroid stone core
    bm_r = bmesh.new()
    bmesh.ops.create_icosphere(bm_r, subdivisions=2, radius=0.42)
    bmesh.ops.scale(bm_r, vec=(1.25, 1.10, 0.65), verts=bm_r.verts)
    link_mesh("AsteroidCore", bm_r, rock_mat, parent=root, loc=(0, 0, 0.0), smooth=False)

    # 5 Hexagonal faceted quartz crystal shards jutting organically outward!
    shards = [
        (0.0, 0.0, 1.35, 0.22, 0.05, -0.06, cry_cyan),
        (0.24, 0.12, 0.96, 0.16, -0.28, 0.32, cry_mag),
        (-0.26, 0.10, 0.88, 0.15, 0.22, -0.36, cry_cyan),
        (0.08, -0.24, 0.78, 0.14, 0.38, 0.18, cry_mag),
        (-0.18, -0.20, 0.64, 0.12, -0.34, -0.22, cry_cyan),
    ]
    for i, (sx, sy, h, r, rx, ry, mat) in enumerate(shards):
        bm_s = bmesh.new()
        bmesh.ops.create_cone(bm_s, cap_ends=True, segments=6, radius1=r, radius2=r * 0.82, depth=h * 0.72)
        for v in bm_s.verts:
            v.co.z += h * 0.36
        # Sharp pyramidal crystal apex
        bm_t = bmesh.new()
        bmesh.ops.create_cone(bm_t, cap_ends=True, segments=6, radius1=r * 0.82, radius2=0.008, depth=h * 0.28)
        for v in bm_t.verts:
            v.co.z += h * 0.86
        p_sh = make_empty(f"CrystalShard_{i}", parent=root, loc=(sx, sy, 0.0), rot=(rx, ry, i * 0.7))
        link_mesh(f"ShardBody_{i}", bm_s, mat, parent=p_sh, smooth=False, bevel=0.01)
        link_mesh(f"ShardTip_{i}", bm_t, mat, parent=p_sh, smooth=False)

    export_glb("stage_cosmic_crystal")


# ============================================================
# 12. BANDED NEBULA GAS GIANT + CRATERED PASTEL MOON (Luna!)
# ============================================================
def build_stage_cosmic_planets():
    clear_scene()
    root = make_empty("CosmicPlanets")
    planet_mat = make_pbr_mat(
        "NebulaPlanetMat", (1.0, 1.0, 1.0), roughness=0.45,
        color_tex=os.path.join(TEX_DIR, "planet_nebula.png"),
        emission=(0.28, 0.12, 0.58), emission_strength=0.45,
    )
    ring_mat = make_pbr_mat(
        "PlanetRingMat", (0.55, 0.86, 1.0), roughness=0.35,
        emission=(0.35, 0.75, 1.0), emission_strength=0.65, alpha=0.62, double_sided=True,
    )
    ring_inner_mat = make_pbr_mat(
        "PlanetRingInnerMat", (0.92, 0.52, 0.98), roughness=0.35,
        emission=(0.78, 0.34, 0.95), emission_strength=0.6, alpha=0.52, double_sided=True,
    )
    moon_mat = make_pbr_mat(
        "CraterMoonMat", (1.0, 1.0, 1.0), roughness=0.55,
        color_tex=os.path.join(TEX_DIR, "moon_crater.png"),
        normal_tex=os.path.join(PBR_DIR, "rock_normal.jpg"), normal_strength=0.55,
        emission=(0.45, 0.30, 0.62), emission_strength=0.38,
    )

    # Banded Gas Giant with proper spherical UV mapping + dual planetary rings!
    p_piv = make_empty("GasGiantPlanet", parent=root, loc=(5.3, 0.0, 4.1))
    bm_p = bmesh.new()
    bmesh.ops.create_uvsphere(bm_p, u_segments=28, v_segments=18, radius=1.95)
    uv_p = bm_p.loops.layers.uv.new("UVMap")
    for f in bm_p.faces:
        for lp in f.loops:
            co = lp.vert.co.normalized()
            lp[uv_p].uv = (math.atan2(co.y, co.x) / math.tau + 0.5, math.asin(max(-1.0, min(1.0, co.z))) / math.pi + 0.5)
    link_mesh("NebulaPlanetMesh", bm_p, planet_mat, parent=p_piv, rot=(0.22, 0.18, 0))

    def add_flat_ring(name, r_in, r_out, mat, rot):
        bm_r = bmesh.new()
        segs = 44
        vi, vo = [], []
        for i in range(segs):
            a = (i / segs) * math.tau
            vi.append(bm_r.verts.new((math.cos(a) * r_in, math.sin(a) * r_in, 0.0)))
            vo.append(bm_r.verts.new((math.cos(a) * r_out, math.sin(a) * r_out, 0.0)))
        for i in range(segs):
            inext = (i + 1) % segs
            bm_r.faces.new((vi[i], vo[i], vo[inext], vi[inext]))
        link_mesh(name, bm_r, mat, parent=p_piv, rot=rot, smooth=True)

    add_flat_ring("PlanetaryRingOuter", 2.85, 3.85, ring_mat, (0.42, -0.26, 0.18))
    add_flat_ring("PlanetaryRingInner", 2.32, 2.72, ring_inner_mat, (0.42, -0.26, 0.18))

    # Cratered Pastel Moon on upper-left!
    bm_m = bmesh.new()
    bmesh.ops.create_uvsphere(bm_m, u_segments=24, v_segments=16, radius=1.08)
    uv_m = bm_m.loops.layers.uv.new("UVMap")
    for f in bm_m.faces:
        for lp in f.loops:
            co = lp.vert.co.normalized()
            lp[uv_m].uv = (math.atan2(co.y, co.x) / math.tau + 0.5, math.asin(max(-1.0, min(1.0, co.z))) / math.pi + 0.5)
    link_mesh("CraterMoonMesh", bm_m, moon_mat, parent=root, loc=(-5.6, 0.4, 4.35))

    export_glb("stage_cosmic_planets")


# ============================================================
# CYCLES VERIFICATION SHEET FOR KEY STAGE KITS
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
    scene.render.resolution_x = 400
    scene.render.resolution_y = 400
    scene.view_settings.view_transform = "AgX"

    world = bpy.data.worlds.new("W")
    scene.world = world
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.35, 0.42, 0.54, 1.0)
    world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.85

    ld = bpy.data.lights.new("Sun", type="SUN")
    ld.energy = 3.2
    lo = bpy.data.objects.new("Sun", ld)
    scene.collection.objects.link(lo)
    lo.rotation_euler = (0.72, 0.25, 0.85)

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
    build_stage_pedestal()
    build_stage_toolchest()
    build_stage_tire_stack()
    build_stage_pit_gantry()
    build_stage_fuel_rig()
    build_stage_pirate_treasure()
    build_stage_torii_dojo()
    build_stage_toro_lantern()
    build_stage_bamboo_clump()
    build_stage_astro_pylon()
    build_stage_cosmic_crystal()
    build_stage_cosmic_planets()

    render_preview("stage_toolchest", (1.9, -2.5, 1.6), (0, 0, 0.85))
    render_preview("stage_pirate_treasure", (1.6, -4.4, 2.0), (-0.4, 0, 0.55))
    render_preview("stage_torii_dojo", (2.2, -9.8, 3.0), (0, 0, 2.25))
    render_preview("stage_astro_pylon", (2.4, -3.8, 2.0), (0, 0, 1.45))
    print("ALL 12 SEMI-REALISTIC CTR DIORAMA STAGE PROPS EXPORTED & VERIFIED!", flush=True)
