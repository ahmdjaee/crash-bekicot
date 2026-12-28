# Blender 5.3.1 hero environment, biome landmarks, combat & trophy .glb generator for Crash Bekicot
# Generates 11 studio-grade semi-realistic .glb assets into Static/models/

import bpy
import bmesh
import math
import os
import random
from mathutils import Vector, Matrix

OUT_DIR = "/home/jae/Documents/RogueProjects/crash-bekicot/Static/models"
os.makedirs(OUT_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def set_smooth(obj):
    if obj.type == "MESH" and obj.data:
        obj.data.polygons.foreach_set("use_smooth", [True] * len(obj.data.polygons))
        obj.data.update()


def make_mat(name, color, metallic=0.0, roughness=0.5, coat=0.0, coat_rough=0.12,
             emission=None, emission_strength=0.0, alpha=1.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
    if "Coat Roughness" in bsdf.inputs:
        bsdf.inputs["Coat Roughness"].default_value = coat_rough
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    if alpha < 0.99:
        bsdf.inputs["Alpha"].default_value = alpha
        if hasattr(mat, "blend_method"):
            mat.blend_method = "BLEND"
    return mat


def make_empty(name, parent=None, loc=(0, 0, 0), rot=(0, 0, 0)):
    e = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(e)
    e.location = loc
    e.rotation_euler = rot
    if parent:
        e.parent = parent
    return e


def link_mesh(name, bm, mat, parent=None, loc=(0, 0, 0), rot=(0, 0, 0), smooth=True, bevel=0.0, subsurf=0):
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
                    uv_layer.data[li].uv = (v.x * 0.35 + 0.5, v.y * 0.35 + 0.5)
                elif ax >= ay:
                    uv_layer.data[li].uv = (v.y * 0.35 + 0.5, v.z * 0.35 + 0.5)
                else:
                    uv_layer.data[li].uv = (v.x * 0.35 + 0.5, v.z * 0.35 + 0.5)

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
    if subsurf > 0:
        mod = obj.modifiers.new("Subsurf", "SUBSURF")
        mod.levels = subsurf
        mod.render_levels = subsurf
    if smooth:
        set_smooth(obj)
    return obj


def make_tube(name, points, radius_fn, mat, parent=None, radial_segs=12, cap=True):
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
        ring = [bm.verts.new(p + (norm * math.cos(j / radial_segs * math.tau) + binorm * math.sin(j / radial_segs * math.tau)) * r)
                for j in range(radial_segs)]
        rings.append(ring)

    bm.verts.ensure_lookup_table()
    uv_l = bm.loops.layers.uv.new("UVMap")
    for i in range(n_pts - 1):
        u0, u1 = i / (n_pts - 1), (i + 1) / (n_pts - 1)
        for j in range(radial_segs):
            jn = (j + 1) % radial_segs
            try:
                f = bm.faces.new((rings[i][j], rings[i][jn], rings[i + 1][jn], rings[i + 1][j]))
                f.loops[0][uv_l].uv = (u0 * 3, j / radial_segs)
                f.loops[1][uv_l].uv = (u0 * 3, (j + 1) / radial_segs)
                f.loops[2][uv_l].uv = (u1 * 3, (j + 1) / radial_segs)
                f.loops[3][uv_l].uv = (u1 * 3, j / radial_segs)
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
    print(f"Exported {filename}.glb ({os.path.getsize(out_path)/1024:.1f} KB)")


# ============================================================
# 1. Tanjung Mercusuar (Detailed Coastal Stone Lighthouse)
# ============================================================
def build_lighthouse():
    clear_scene()
    root = make_empty("TanjungMercusuar")
    stone_mat = make_mat("CoastalRockMat", (0.58, 0.55, 0.49), roughness=0.90)
    white_mat = make_mat("StuccoWhiteMat", (0.94, 0.92, 0.87), roughness=0.72)
    red_mat = make_mat("LighthouseRedMat", (0.78, 0.17, 0.14), roughness=0.64)
    iron_mat = make_mat("CastIronMat", (0.16, 0.19, 0.23), metallic=0.72, roughness=0.38)
    copper_mat = make_mat("CopperDomeMat", (0.20, 0.44, 0.39), metallic=0.68, roughness=0.34)
    glass_mat = make_mat("LanternGlassMat", (0.82, 0.93, 1.0), roughness=0.06, coat=1.0, alpha=0.38)
    beacon_mat = make_mat("BeaconMat", (1.0, 0.96, 0.72), roughness=0.12, emission=(1.0, 0.84, 0.28), emission_strength=3.2)
    win_mat = make_mat("WindowGlowMat", (1.0, 0.85, 0.45), roughness=0.2, emission=(1.0, 0.78, 0.32), emission_strength=1.2)

    # Octagonal stepped masonry base plinth
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=12, radius1=4.8, radius2=4.0, depth=2.8)
    link_mesh("CoastalRock_Plinth", bm, stone_mat, parent=root, loc=(0, 0, 1.4), bevel=0.12)

    # Striped tapered tower rings with masonry ledge bands
    tiers = [
        (3.65, 3.20, 4.4, white_mat, 5.0),
        (3.20, 2.75, 4.4, red_mat, 9.4),
        (2.75, 2.35, 4.4, white_mat, 13.8),
        (2.35, 2.02, 3.8, red_mat, 17.9),
    ]
    for r1, r2, h, mat, z in tiers:
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, segments=22, radius1=r1, radius2=r2, depth=h)
        link_mesh("TowerTier", bm, mat, parent=root, loc=(0, 0, z))

    # Recessed glowing arched stair windows spiraling up the tower
    for idx, (wz, ang) in enumerate([(6.5, 0.4), (10.8, 2.1), (15.0, 3.9)]):
        rad = 3.2 - idx * 0.45
        bm_f = bmesh.new()
        bmesh.ops.create_cube(bm_f, size=1.0)
        bmesh.ops.scale(bm_f, vec=(0.75, 0.35, 1.35), verts=bm_f.verts)
        link_mesh("WindowFrame", bm_f, iron_mat, parent=root, loc=(math.cos(ang) * rad, math.sin(ang) * rad, wz), rot=(0, 0, ang + math.pi / 2))
        bm_g = bmesh.new()
        bmesh.ops.create_cube(bm_g, size=1.0)
        bmesh.ops.scale(bm_g, vec=(0.56, 0.38, 1.12), verts=bm_g.verts)
        link_mesh("WindowPane", bm_g, win_mat, parent=root, loc=(math.cos(ang) * rad, math.sin(ang) * rad, wz), rot=(0, 0, ang + math.pi / 2))

    # Stone gallery corbel deck + iron railing posts + top rail
    bm_d = bmesh.new()
    bmesh.ops.create_cone(bm_d, cap_ends=True, segments=22, radius1=2.15, radius2=2.85, depth=0.85)
    link_mesh("GalleryDeck", bm_d, iron_mat, parent=root, loc=(0, 0, 20.1))

    rail_pts = [(math.cos(i / 24 * math.tau) * 2.7, math.sin(i / 24 * math.tau) * 2.7, 21.45) for i in range(25)]
    make_tube("BalconyRail", rail_pts, 0.08, iron_mat, parent=root, radial_segs=8, cap=False)
    for k in range(12):
        a = k / 12 * math.tau
        make_tube("BalconyPost", [(math.cos(a) * 2.7, math.sin(a) * 2.7, 20.5), (math.cos(a) * 2.7, math.sin(a) * 2.7, 21.45)], 0.06, iron_mat, parent=root, radial_segs=6)

    # Lantern room glass + mullions + glowing Fresnel beacon core
    bm_gl = bmesh.new()
    bmesh.ops.create_cone(bm_gl, cap_ends=False, segments=16, radius1=1.65, radius2=1.65, depth=2.7)
    link_mesh("LanternGlass", bm_gl, glass_mat, parent=root, loc=(0, 0, 21.9))

    for k in range(8):
        a = k / 8 * math.tau
        make_tube("LanternMullion", [(math.cos(a) * 1.68, math.sin(a) * 1.68, 20.5), (math.cos(a) * 1.68, math.sin(a) * 1.68, 23.3)], 0.06, iron_mat, parent=root, radial_segs=6)

    bm_bc = bmesh.new()
    bmesh.ops.create_uvsphere(bm_bc, u_segments=16, v_segments=12, radius=0.92)
    link_mesh("LighthouseBeacon", bm_bc, beacon_mat, parent=root, loc=(0, 0, 21.9))

    # Verdigris copper dome cupola + lightning finial
    bm_cup = bmesh.new()
    bmesh.ops.create_uvsphere(bm_cup, u_segments=20, v_segments=12, radius=1.95)
    for v in bm_cup.verts:
        if v.co.z < 0:
            v.co.z = 0
        else:
            v.co.z *= 1.25
    link_mesh("CopperCupola", bm_cup, copper_mat, parent=root, loc=(0, 0, 23.25))
    make_tube("Finial", [(0, 0, 25.5), (0, 0, 27.6)], lambda u: 0.14 * (1 - 0.8 * u), iron_mat, parent=root, radial_segs=8)

    export_glb("prop_lighthouse")


# ============================================================
# 2. Gapura Bangkai Kapal (Pirate Shipwreck Arch spanning 22m road!)
# ============================================================
def build_shipwreck_arch():
    clear_scene()
    root = make_empty("GapuraBangkaiKapal")
    wood_mat = make_mat("ShipWoodMat", (0.45, 0.28, 0.15), roughness=0.86)
    dark_wood = make_mat("ShipDarkWoodMat", (0.27, 0.16, 0.08), roughness=0.88)
    coral_mat = make_mat("CoralRockMat", (0.74, 0.69, 0.60), roughness=0.90)
    sail_mat = make_mat("ShipSailMat", (0.93, 0.87, 0.75), roughness=0.84)
    stripe_mat = make_mat("SailStripeMat", (0.72, 0.16, 0.14), roughness=0.82)
    brass_mat = make_mat("BrassMat", (0.82, 0.62, 0.20), metallic=0.85, roughness=0.28)
    lantern_mat = make_mat("LanternMat", (1.0, 0.88, 0.36), roughness=0.2, emission=(1.0, 0.72, 0.15), emission_strength=2.6)

    HALF = 11.0
    # Sculpted curved wooden galleon hull tilted half-buried on LEFT (-X)
    bm_hull = bmesh.new()
    segs_y = 14
    segs_arc = 10
    rings = []
    for iy in range(segs_y + 1):
        u = iy / segs_y * 2 - 1  # -1..+1 along ship length
        y = u * 7.2
        taper = math.sqrt(max(0.08, 1.0 - 0.72 * u * u))
        ring = []
        for ia in range(segs_arc + 1):
            a = -0.15 + (ia / segs_arc) * math.pi * 1.15
            rx = math.cos(a) * 3.4 * taper
            rz = math.sin(a) * 3.1 * taper
            ring.append(bm_hull.verts.new((rx, y, rz)))
        rings.append(ring)
    bm_hull.verts.ensure_lookup_table()
    for iy in range(segs_y):
        for ia in range(segs_arc):
            bm_hull.faces.new((rings[iy][ia], rings[iy][ia + 1], rings[iy + 1][ia + 1], rings[iy + 1][ia]))
    hull_obj = link_mesh("ShipWood", bm_hull, wood_mat, parent=root, loc=(-(HALF + 6.0), 0, 1.8), rot=(0.08, -1.04, 0.08))
    mod_sol = hull_obj.modifiers.new("Solidify", "SOLIDIFY")
    mod_sol.thickness = 0.38

    # Broken arched oak ship ribs jutting dramatically out of the sand
    for y_rib, r_rib in [(-4.4, 3.1), (-1.6, 3.3), (1.3, 3.1), (4.0, 2.7)]:
        pts = [(math.cos(a) * r_rib - (HALF + 7.6), y_rib, math.sin(a) * r_rib + 0.5)
               for a in [0.15 + k / 10 * 2.15 for k in range(11)]]
        make_tube("ShipWood", pts, 0.24, dark_wood, parent=root, radial_segs=8)

    # Stacked sculpted coastal coral cliff pillar on RIGHT (+X)
    rng = random.Random(42)
    for ox, oz, rad in [(0.0, 2.3, 3.5), (0.6, 5.7, 2.8), (-0.4, 8.6, 2.2), (2.2, 1.4, 2.4)]:
        bm_r = bmesh.new()
        bmesh.ops.create_icosphere(bm_r, subdivisions=2, radius=1.0)
        for v in bm_r.verts:
            d = 1.0 + 0.22 * math.sin(v.co.x * 3.1 + oz) * math.cos(v.co.y * 2.7) + (rng.random() - 0.5) * 0.16
            v.co *= d
        bmesh.ops.scale(bm_r, vec=(rad * 1.15, rad * 0.95, rad * 1.1), verts=bm_r.verts)
        link_mesh("CoralPillarRock", bm_r, coral_mat, parent=root, loc=(HALF + 4.8 + ox, 0, oz))

    # Dramatic curved wooden mast spar spanning overhead
    spar_pts = []
    for k in range(17):
        u = k / 16
        p0 = Vector((-(HALF + 5.2), 0, 5.4))
        p1 = Vector((-1.0, 0, 13.4))
        p2 = Vector((HALF + 4.6, 0, 10.0))
        pt = (1 - u) ** 2 * p0 + 2 * (1 - u) * u * p1 + u ** 2 * p2
        spar_pts.append(pt)
    make_tube("ShipWood", spar_pts, lambda u: 0.52 * (1 - 0.25 * u), dark_wood, parent=root, radial_segs=10)

    # Billowing sculpted pirate sail with red racing stripe
    bm_s = bmesh.new()
    nx, nz = 14, 7
    grid = []
    for iz in range(nz + 1):
        vz = iz / nz
        row = []
        for ix in range(nx + 1):
            vx = ix / nx
            x = -5.4 + vx * 10.8
            # Follow spar arch at top, tattered wave at bottom
            z_top = 11.4 + math.sin(vx * math.pi) * 1.3 - vx * 1.1
            tatter = 0.55 * math.sin(vx * 18.0) * math.cos(vx * 7.0) if iz == 0 else 0.0
            z = z_top - (1.0 - vz) * 3.8 + tatter
            y = math.sin(vx * math.pi) * math.sin(vz * math.pi) * 1.15  # wind billow!
            row.append(bm_s.verts.new((x, y, z)))
        grid.append(row)
    bm_s.verts.ensure_lookup_table()
    uv_l = bm_s.loops.layers.uv.new("UVMap")
    for iz in range(nz):
        for ix in range(nx):
            f = bm_s.faces.new((grid[iz][ix], grid[iz][ix + 1], grid[iz + 1][ix + 1], grid[iz + 1][ix]))
            f.loops[0][uv_l].uv = (ix / nx, iz / nz)
            f.loops[1][uv_l].uv = ((ix + 1) / nx, iz / nz)
            f.loops[2][uv_l].uv = ((ix + 1) / nx, (iz + 1) / nz)
            f.loops[3][uv_l].uv = (ix / nx, (iz + 1) / nz)
    link_mesh("ShipSail", bm_s, sail_mat, parent=root)

    # Twin hanging brass ship lanterns
    for side in (-1, 1):
        lx = side * (HALF - 2.3)
        lz = 9.0 + (1.2 if side > 0 else -0.4)
        make_tube("LanternChain", [(lx, 0, lz + 1.4), (lx, 0, lz + 0.55)], 0.05, brass_mat, parent=root, radial_segs=6)
        bm_cap = bmesh.new()
        bmesh.ops.create_cone(bm_cap, cap_ends=True, segments=8, radius1=0.62, radius2=0.14, depth=0.45)
        link_mesh("LanternCap", bm_cap, brass_mat, parent=root, loc=(lx, 0, lz + 0.45))
        bm_gl = bmesh.new()
        bmesh.ops.create_cone(bm_gl, cap_ends=True, segments=8, radius1=0.42, radius2=0.52, depth=0.72)
        link_mesh("ShipLanternGlow", bm_gl, lantern_mat, parent=root, loc=(lx, 0, lz - 0.1))

    export_glb("prop_shipwreck_arch")


# ============================================================
# 3. Grand Start/Finish Racing Gantry (with StartLightRed_0..2 & StartLightGreen!)
# ============================================================
def build_start_gate():
    clear_scene()
    root = make_empty("StartFinishGate")
    wood_mat = make_mat("TimberMat", (0.44, 0.28, 0.14), roughness=0.84)
    steel_mat = make_mat("TrussSteelMat", (0.20, 0.25, 0.32), metallic=0.78, roughness=0.30)
    banner_mat = make_mat("StartBannerMat", (0.04, 0.38, 0.62), roughness=0.42)
    gold_mat = make_mat("GoldTrimMat", (0.95, 0.72, 0.14), metallic=0.65, roughness=0.28)
    hood_mat = make_mat("LightHoodMat", (0.08, 0.10, 0.13), metallic=0.5, roughness=0.40)
    red_off = make_mat("RedOffMat", (0.28, 0.06, 0.06), roughness=0.22)
    green_off = make_mat("GreenOffMat", (0.05, 0.22, 0.10), roughness=0.22)
    flag_mat = make_mat("FlagMat", (0.96, 0.62, 0.05), roughness=0.68)

    HALF = 12.1
    for side in (-1, 1):
        px = side * (HALF + 1.5)
        # Stepped concrete & timber race tower
        bm_base = bmesh.new()
        bmesh.ops.create_cone(bm_base, cap_ends=True, segments=8, radius1=1.15, radius2=0.85, depth=1.6)
        link_mesh("TowerFoot", bm_base, steel_mat, parent=root, loc=(px, 0, 0.8), bevel=0.05)

        bm_p = bmesh.new()
        bmesh.ops.create_cone(bm_p, cap_ends=True, segments=14, radius1=0.68, radius2=0.54, depth=9.8)
        link_mesh("ShipWood", bm_p, wood_mat, parent=root, loc=(px, 0, 5.8))

        # Steel collar rings
        for rz in (3.2, 7.2, 10.2):
            bm_r = bmesh.new()
            bmesh.ops.create_cone(bm_r, cap_ends=True, segments=14, radius1=0.72, radius2=0.72, depth=0.36)
            link_mesh("TowerRing", bm_r, steel_mat, parent=root, loc=(px, 0, rz))

        # Flagpole & fluttering pennant pivot
        make_tube("FlagPole", [(px, 0, 10.4), (px, 0, 14.0)], 0.075, steel_mat, parent=root, radial_segs=8)
        fpiv = make_empty(f"FlagPivot_{'R' if side > 0 else 'L'}", parent=root, loc=(px, 0, 13.3))
        bm_fl = bmesh.new()
        v0 = bm_fl.verts.new((0, 0, -0.6))
        v1 = bm_fl.verts.new((0, 0, 0.6))
        v2 = bm_fl.verts.new((2.6, 0.18, 0.35))
        v3 = bm_fl.verts.new((2.6, -0.18, -0.35))
        bm_fl.faces.new((v0, v3, v2, v1))
        link_mesh("FlagCloth", bm_fl, flag_mat, parent=fpiv, smooth=False)

    # Overhead steel space-frame truss beam
    for z_ch in (10.1, 10.95):
        bm_b = bmesh.new()
        bmesh.ops.create_cube(bm_b, size=1.0)
        bmesh.ops.scale(bm_b, vec=(HALF * 2 + 4.2, 0.65, 0.24), verts=bm_b.verts)
        link_mesh("TrussBeam", bm_b, steel_mat, parent=root, loc=(0, 0, z_ch), bevel=0.03)
    for k in range(-9, 10):
        make_tube("TrussDiag", [(k * 1.25, 0, 10.1), (k * 1.25 + 0.65, 0, 10.95)], 0.06, steel_mat, parent=root, radial_segs=6)

    # Grand framed banner board with explicit full-width 0..1 planar UVs on BOTH faces!
    bm_frame = bmesh.new()
    bmesh.ops.create_cube(bm_frame, size=1.0)
    bmesh.ops.scale(bm_frame, vec=(17.6, 0.44, 3.65), verts=bm_frame.verts)
    link_mesh("BannerFrame", bm_frame, gold_mat, parent=root, loc=(0, 0, 8.2), bevel=0.06)

    bm_bn = bmesh.new()
    bw, bd, bh = 17.0 * 0.5, 0.52 * 0.5, 3.22 * 0.5
    v_flb = bm_bn.verts.new((-bw, -bd, -bh))
    v_frb = bm_bn.verts.new((bw, -bd, -bh))
    v_frt = bm_bn.verts.new((bw, -bd, bh))
    v_flt = bm_bn.verts.new((-bw, -bd, bh))
    v_blb = bm_bn.verts.new((-bw, bd, -bh))
    v_brb = bm_bn.verts.new((bw, bd, -bh))
    v_brt = bm_bn.verts.new((bw, bd, bh))
    v_blt = bm_bn.verts.new((-bw, bd, bh))
    uv_l = bm_bn.loops.layers.uv.new("UVMap")
    # Front (-Y, facing racers on grid): left=-X (u=0), right=+X (u=1), bot=-Z (v=0), top=+Z (v=1)
    f_front = bm_bn.faces.new((v_flb, v_frb, v_frt, v_flt))
    f_front.loops[0][uv_l].uv = (0.0, 0.0)
    f_front.loops[1][uv_l].uv = (1.0, 0.0)
    f_front.loops[2][uv_l].uv = (1.0, 1.0)
    f_front.loops[3][uv_l].uv = (0.0, 1.0)
    # Back (+Y, readable from opposite side too!)
    f_back = bm_bn.faces.new((v_brb, v_blb, v_blt, v_brt))
    f_back.loops[0][uv_l].uv = (0.0, 0.0)
    f_back.loops[1][uv_l].uv = (1.0, 0.0)
    f_back.loops[2][uv_l].uv = (1.0, 1.0)
    f_back.loops[3][uv_l].uv = (0.0, 1.0)
    # Side / top / bottom caps
    for quad in ((v_flt, v_frt, v_brt, v_blt), (v_blb, v_brb, v_frb, v_flb), (v_blb, v_flb, v_flt, v_blt), (v_frb, v_brb, v_brt, v_frt)):
        fc = bm_bn.faces.new(quad)
        for lp in fc.loops:
            lp[uv_l].uv = (0.02, 0.02)
    link_mesh("StartBannerBoard", bm_bn, banner_mat, parent=root, loc=(0, 0, 8.2), smooth=False)

    # Hooded 4-lamp Racing Traffic Light Housing (facing racers approaching from -Y in Blender -> +Z in glTF!)
    bm_h = bmesh.new()
    bmesh.ops.create_cube(bm_h, size=1.0)
    bmesh.ops.scale(bm_h, vec=(7.2, 0.85, 1.22), verts=bm_h.verts)
    link_mesh("TrafficHousing", bm_h, hood_mat, parent=root, loc=(0, -0.35, 5.95), bevel=0.08)

    for k in range(3):
        bx = -2.25 + k * 1.5
        bm_b = bmesh.new()
        bmesh.ops.create_uvsphere(bm_b, u_segments=14, v_segments=10, radius=0.38)
        link_mesh(f"StartLightRed_{k}", bm_b, red_off, parent=root, loc=(bx, -0.78, 5.95))
        # Visor hood above each bulb
        bm_v = bmesh.new()
        bmesh.ops.create_cone(bm_v, cap_ends=False, segments=12, radius1=0.44, radius2=0.40, depth=0.45)
        bmesh.ops.rotate(bm_v, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, "X"), verts=bm_v.verts)
        link_mesh("LightVisor", bm_v, hood_mat, parent=root, loc=(bx, -0.88, 6.02))

    bm_g = bmesh.new()
    bmesh.ops.create_uvsphere(bm_g, u_segments=14, v_segments=10, radius=0.38)
    link_mesh("StartLightGreen", bm_g, green_off, parent=root, loc=(2.25, -0.78, 5.95))
    bm_vg = bmesh.new()
    bmesh.ops.create_cone(bm_vg, cap_ends=False, segments=12, radius1=0.44, radius2=0.40, depth=0.45)
    bmesh.ops.rotate(bm_vg, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, "X"), verts=bm_vg.verts)
    link_mesh("LightVisor", bm_vg, hood_mat, parent=root, loc=(2.25, -0.88, 6.02))

    export_glb("prop_start_gate")


# ============================================================
# 4. Semi-Realistic Coconut Palm Tree (curved ringed trunk + coconuts + 9 arched fronds)
# ============================================================
def build_palm_tree():
    clear_scene()
    root = make_empty("PalmTree")
    bark_mat = make_mat("PalmBarkMat", (0.48, 0.34, 0.21), roughness=0.92)
    nut_mat = make_mat("CoconutMat", (0.36, 0.22, 0.10), roughness=0.82)
    frond_mat = make_mat("PalmFrondMat", (0.20, 0.56, 0.22), roughness=0.54)

    # Gracefully leaning curved ringed trunk with flared base
    pts = []
    for k in range(13):
        u = k / 12
        pts.append((math.sin(u * 1.45) * 2.55, math.sin(u * 0.9) * 0.55, u * 9.8))
    make_tube("TrunkSeg", pts, lambda u: (0.50 * (1 - 0.52 * u) + (0.16 if u < 0.14 else 0.0)) * (1 + 0.055 * math.sin(u * 44)), bark_mat, parent=root, radial_segs=10)

    crown = make_empty("PalmCrown", parent=root, loc=pts[-1])

    # 4 Coconuts under crown
    for c in range(4):
        a = c / 4 * math.tau + 0.3
        bm_n = bmesh.new()
        bmesh.ops.create_uvsphere(bm_n, u_segments=10, v_segments=8, radius=0.28)
        bmesh.ops.scale(bm_n, vec=(1.0, 1.0, 1.22), verts=bm_n.verts)
        link_mesh("Coconut", bm_n, nut_mat, parent=crown, loc=(math.cos(a) * 0.36, math.sin(a) * 0.36, -0.26))

    # 11 Arched Lush Palm Frond UV quads (feathered pinnate alpha texture applied by RealisticEnvironment!)
    for f in range(11):
        a = f / 11 * math.tau
        bm_f = bmesh.new()
        nx, ny = 4, 10
        grid = []
        for iy in range(ny + 1):
            v = iy / ny
            row = []
            for ix in range(nx + 1):
                u = ix / nx
                x = (u - 0.5) * 2.15
                y = v * 5.6
                z = 0.72 * math.sin(v * math.pi * 0.76) - 1.55 * v * v - abs(x) * 0.28
                row.append(bm_f.verts.new((x, y, z)))
            grid.append(row)
        bm_f.verts.ensure_lookup_table()
        uv_l = bm_f.loops.layers.uv.new("UVMap")
        for iy in range(ny):
            for ix in range(nx):
                face = bm_f.faces.new((grid[iy][ix], grid[iy][ix + 1], grid[iy + 1][ix + 1], grid[iy + 1][ix]))
                face.loops[0][uv_l].uv = (ix / nx, iy / ny)
                face.loops[1][uv_l].uv = ((ix + 1) / nx, iy / ny)
                face.loops[2][uv_l].uv = ((ix + 1) / nx, (iy + 1) / ny)
                face.loops[3][uv_l].uv = (ix / nx, (iy + 1) / ny)
        tilt = 0.24 if f % 2 == 0 else -0.10
        link_mesh("PalmFrond", bm_f, frond_mat, parent=crown, rot=(tilt, 0, a))

    export_glb("prop_palm_tree")


# ============================================================
# 5. Tropical Beach Cabana Hut
# ============================================================
def build_beach_hut():
    clear_scene()
    root = make_empty("BeachCabana")
    wood_mat = make_mat("HutWoodMat", (0.48, 0.31, 0.17), roughness=0.86)
    thatch_mat = make_mat("ThatchMat", (0.78, 0.64, 0.36), roughness=0.95)
    cushion_mat = make_mat("CushionMat", (0.08, 0.56, 0.78), roughness=0.78)

    bm_d = bmesh.new()
    bmesh.ops.create_cube(bm_d, size=1.0)
    bmesh.ops.scale(bm_d, vec=(5.0, 5.0, 0.36), verts=bm_d.verts)
    link_mesh("HutWood", bm_d, wood_mat, parent=root, loc=(0, 0, 0.52), bevel=0.04)

    for px in (-2.0, 2.0):
        for py in (-2.0, 2.0):
            make_tube("HutWood", [(px, py, 0), (px, py, 3.6)], 0.17, wood_mat, parent=root, radial_segs=8)

    # Layered scalloped tropical thatch roof eaves
    for tier, (r1, r2, h, z) in enumerate([(4.3, 2.2, 1.35, 3.85), (2.5, 0.18, 1.45, 5.05)]):
        bm_r = bmesh.new()
        bmesh.ops.create_cone(bm_r, cap_ends=True, segments=14, radius1=r1, radius2=r2, depth=h)
        for v in bm_r.verts:
            if v.co.z < 0:
                ang = math.atan2(v.co.y, v.co.x)
                v.co.z += 0.12 * math.sin(ang * 7.0)
        link_mesh("ThatchRoof", bm_r, thatch_mat, parent=root, loc=(0, 0, z))

    # Beach lounge bench inside cabana
    bm_b = bmesh.new()
    bmesh.ops.create_cube(bm_b, size=1.0)
    bmesh.ops.scale(bm_b, vec=(2.6, 1.1, 0.35), verts=bm_b.verts)
    link_mesh("BenchCushion", bm_b, cushion_mat, parent=root, loc=(0, -0.8, 0.95), bevel=0.06)

    export_glb("prop_beach_hut")


# ============================================================
# 6. Rimba Jamur Giant Glowing Rainforest Mushroom (Track 2!)
# ============================================================
def build_giant_mushroom():
    clear_scene()
    root = make_empty("GiantMushroom")
    stalk_mat = make_mat("MushroomStalkMat", (0.90, 0.85, 0.72), roughness=0.78)
    cap_mat = make_mat("MushroomCapMat", (0.76, 0.18, 0.16), roughness=0.45, coat=0.45)
    gill_mat = make_mat("MushroomGillMat", (0.55, 0.96, 0.68), roughness=0.4, emission=(0.35, 0.95, 0.58), emission_strength=0.95)
    spot_mat = make_mat("MushroomSpotMat", (0.98, 0.95, 0.84), roughness=0.5, emission=(1.0, 0.96, 0.72), emission_strength=0.35)

    # Organic gently curved fluted stalk
    pts = [(math.sin(k / 8 * 1.4) * 0.9, 0, k / 8 * 6.6) for k in range(9)]
    make_tube("MushroomStalk", pts, lambda u: 1.05 * (1 - 0.35 * u) + (0.35 if u < 0.15 else 0), stalk_mat, parent=root, radial_segs=14)

    top = pts[-1]
    # Broad domed organic cap
    bm_cap = bmesh.new()
    bmesh.ops.create_uvsphere(bm_cap, u_segments=22, v_segments=14, radius=3.9)
    for v in bm_cap.verts:
        if v.co.z < 0:
            v.co.z *= 0.18
        else:
            v.co.z *= 0.62
            r = math.hypot(v.co.x, v.co.y)
            ang = math.atan2(v.co.y, v.co.x)
            v.co.z += 0.18 * math.sin(ang * 5.0) * (r / 3.9)
    link_mesh("MushroomCap", bm_cap, cap_mat, parent=root, loc=(top[0], top[1], top[2] - 0.1))

    # Glowing bioluminescent underside gills disc
    bm_g = bmesh.new()
    bmesh.ops.create_cone(bm_g, cap_ends=True, segments=20, radius1=3.55, radius2=0.9, depth=0.45)
    link_mesh("MushroomGills", bm_g, gill_mat, parent=root, loc=(top[0], top[1], top[2] - 0.35))

    # Raised glowing spots cleanly sitting ON the outer cap dome surface!
    for ang, rad, sz in [
        (0.2, 2.35, 0.58), (1.15, 1.55, 0.52), (2.05, 2.65, 0.62),
        (3.05, 2.05, 0.54), (4.10, 2.55, 0.60), (5.20, 1.85, 0.50), (0.65, 0.65, 0.46),
    ]:
        # Dome surface height at radius `rad` for R=3.9 scaled by 0.62 in Z
        dome_z = math.sqrt(max(0.1, 3.9 * 3.9 - rad * rad)) * 0.62
        tilt_r = math.atan2(rad, dome_z * 1.5)
        bm_sp = bmesh.new()
        bmesh.ops.create_uvsphere(bm_sp, u_segments=10, v_segments=8, radius=sz)
        bmesh.ops.scale(bm_sp, vec=(1.0, 1.0, 0.34), verts=bm_sp.verts)
        link_mesh(
            "MushroomSpot",
            bm_sp,
            spot_mat,
            parent=root,
            loc=(top[0] + math.cos(ang) * rad, top[1] + math.sin(ang) * rad, top[2] + dome_z - 0.04),
            rot=(-math.sin(ang) * tilt_r, math.cos(ang) * tilt_r, 0),
        )

    export_glb("prop_mushroom_giant")


# ============================================================
# 7. Puncak Salju Snow-Capped Alpine Pine Tree (Track 4!)
# ============================================================
def build_snow_pine():
    clear_scene()
    root = make_empty("SnowPine")
    bark_mat = make_mat("PineBarkMat", (0.34, 0.22, 0.14), roughness=0.92)
    needles_mat = make_mat("PineNeedlesMat", (0.12, 0.36, 0.24), roughness=0.74)
    snow_mat = make_mat("SnowCapMat", (0.94, 0.97, 1.0), roughness=0.58, coat=0.25)

    make_tube("PineTrunk", [(0, 0, 0), (0, 0, 9.2)], lambda u: 0.45 * (1 - 0.65 * u), bark_mat, parent=root, radial_segs=8)

    # 5 Tiered scalloped drooping pine bough cones + sculpted snow blankets on top!
    tiers = [(2.6, 3.2, 2.6), (4.4, 2.65, 2.4), (6.1, 2.15, 2.2), (7.6, 1.55, 2.0), (8.9, 1.0, 1.7)]
    for idx, (tz, rad, h) in enumerate(tiers):
        bm_f = bmesh.new()
        bmesh.ops.create_cone(bm_f, cap_ends=True, segments=14, radius1=rad, radius2=0.15, depth=h)
        for v in bm_f.verts:
            if v.co.z < 0:
                a = math.atan2(v.co.y, v.co.x)
                v.co.z -= 0.28 * abs(math.sin(a * 4.0 + idx))
                v.co.x *= 1.0 + 0.12 * math.cos(a * 7.0 + idx)
                v.co.y *= 1.0 + 0.12 * math.cos(a * 7.0 + idx)
        link_mesh("PineFoliage", bm_f, needles_mat, parent=root, loc=(0, 0, tz))

        bm_s = bmesh.new()
        bmesh.ops.create_cone(bm_s, cap_ends=True, segments=14, radius1=rad * 0.88, radius2=0.14, depth=h * 0.65)
        link_mesh("SnowBlanket", bm_s, snow_mat, parent=root, loc=(0, 0, tz + h * 0.24))

    export_glb("prop_pine_snow")


# ============================================================
# 8. Kawah Panas Obsidian Volcanic Arch with Glowing Magma Veins (Track 3!)
# ============================================================
def build_volcano_arch():
    clear_scene()
    root = make_empty("VolcanoArch")
    basalt_mat = make_mat("BasaltRockMat", (0.16, 0.12, 0.15), roughness=0.86, metallic=0.10)
    lava_mat = make_mat("LavaVeinMat", (1.0, 0.32, 0.04), roughness=0.25, emission=(1.0, 0.34, 0.03), emission_strength=3.2)

    HALF = 11.0
    # Dramatic jagged basalt rock arch spanning over the 18m volcanic track
    pts = []
    for k in range(19):
        u = k / 18
        ang = math.pi * (1.0 - u)
        x = math.cos(ang) * (HALF + 3.2)
        z = math.sin(ang) * 12.8
        pts.append((x, 0, z))
    make_tube(
        "BasaltArchBody",
        pts,
        lambda u: 2.3 - 0.65 * math.sin(u * math.pi) + 0.35 * math.sin(u * 21.0),
        basalt_mat,
        parent=root,
        radial_segs=7,
    )

    # Glowing magma veins running up both sides into the crown
    for side in (-1, 1):
        v_pts = [(side * (HALF + 2.5 - u * 4.5), 0.85, u * 10.5) for u in [i / 8 for i in range(9)]]
        make_tube("LavaVein", v_pts, 0.26, lava_mat, parent=root, radial_segs=6)

    # Hanging glowing magma stalactite crystals under the crown
    for ox in (-3.2, 0.0, 3.2):
        bm_c = bmesh.new()
        bmesh.ops.create_cone(bm_c, cap_ends=True, segments=6, radius1=0.05, radius2=0.45, depth=2.0)
        link_mesh("LavaCrystal", bm_c, lava_mat, parent=root, loc=(ox, 0, 10.6))

    export_glb("prop_volcano_arch")


# ============================================================
# 9. Reinforced Item Crate (smooth beveled sapphire-gold crate)
# ============================================================
def build_item_crate():
    clear_scene()
    root = make_empty("ItemCrate")
    core_mat = make_mat("CrateCoreMat", (0.11, 0.42, 0.90), metallic=0.22, roughness=0.30, coat=0.65, emission=(0.08, 0.26, 0.72), emission_strength=0.45)
    trim_mat = make_mat("CrateGoldMat", (0.96, 0.68, 0.12), metallic=0.82, roughness=0.22)

    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.78)
    link_mesh("CrateCore", bm, core_mat, parent=root, bevel=0.08)

    # Reinforced gold corner frame rails
    for x in (-0.88, 0.88):
        for y in (-0.88, 0.88):
            bm_e = bmesh.new()
            bmesh.ops.create_cube(bm_e, size=1.0)
            bmesh.ops.scale(bm_e, vec=(0.14, 0.14, 1.92), verts=bm_e.verts)
            link_mesh("CrateFrame", bm_e, trim_mat, parent=root, loc=(x, y, 0), bevel=0.02)
    for z in (-0.88, 0.88):
        for s in (-0.88, 0.88):
            bm_h1 = bmesh.new()
            bmesh.ops.create_cube(bm_h1, size=1.0)
            bmesh.ops.scale(bm_h1, vec=(1.92, 0.14, 0.14), verts=bm_h1.verts)
            link_mesh("CrateFrame", bm_h1, trim_mat, parent=root, loc=(0, s, z), bevel=0.02)
            bm_h2 = bmesh.new()
            bmesh.ops.create_cube(bm_h2, size=1.0)
            bmesh.ops.scale(bm_h2, vec=(0.14, 1.92, 0.14), verts=bm_h2.verts)
            link_mesh("CrateFrame", bm_h2, trim_mat, parent=root, loc=(s, 0, z), bevel=0.02)

    export_glb("prop_crate")


# ============================================================
# 10. HD Homing Rocket Missile (-Z forward in glTF -> +Y forward in Blender!)
# ============================================================
def build_missile():
    clear_scene()
    root = make_empty("BekicotMissile")
    body_mat = make_mat("MissileBodyMat", (0.76, 0.80, 0.84), metallic=0.78, roughness=0.24)
    nose_mat = make_mat("MissileNoseMat", (0.86, 0.14, 0.12), metallic=0.28, roughness=0.20, coat=0.9)
    fin_mat = make_mat("MissileFinMat", (0.16, 0.18, 0.22), metallic=0.68, roughness=0.38)
    flame_mat = make_mat("MissileFlameMat", (1.0, 0.62, 0.12), roughness=0.2, emission=(1.0, 0.58, 0.08), emission_strength=4.0, alpha=0.88)

    # Fuselage swept along +Y forward
    make_tube("MissileBody", [(0, -0.55, 0), (0, 0.25, 0), (0, 0.85, 0)], lambda u: 0.28 if u < 0.7 else 0.28 - 0.10 * (u - 0.7) / 0.3, body_mat, parent=root, radial_segs=18)
    # Red ogive warhead
    make_tube("MissileNose", [(0, 0.84, 0), (0, 1.15, 0), (0, 1.48, 0)], lambda u: 0.20 * math.sqrt(max(0.002, 1 - u * u)), nose_mat, parent=root, radial_segs=18)
    # Warning red rings
    for ry in (0.18, 0.72):
        bm_rg = bmesh.new()
        bmesh.ops.create_cone(bm_rg, cap_ends=False, segments=18, radius1=0.295, radius2=0.295, depth=0.10)
        bmesh.ops.rotate(bm_rg, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, "X"), verts=bm_rg.verts)
        link_mesh("MissileBand", bm_rg, nose_mat, parent=root, loc=(0, ry, 0))
    # 4 Swept aerodynamic tail fins
    for k in range(4):
        ang = k * math.pi / 2
        bm_fin = bmesh.new()
        bmesh.ops.create_cube(bm_fin, size=1.0)
        bmesh.ops.scale(bm_fin, vec=(0.035, 0.44, 0.42), verts=bm_fin.verts)
        bmesh.ops.translate(bm_fin, vec=(0, -0.35, 0.34), verts=bm_fin.verts)
        bmesh.ops.rotate(bm_fin, cent=(0, 0, 0), matrix=Matrix.Rotation(ang, 3, "Y"), verts=bm_fin.verts)
        link_mesh("MissileFin", bm_fin, fin_mat, parent=root, smooth=False, bevel=0.008)
    # Nozzle bell & glowing thrust flame behind (-Y -> +Z in glTF)
    bm_bell = bmesh.new()
    bmesh.ops.create_cone(bm_bell, cap_ends=True, segments=14, radius1=0.26, radius2=0.18, depth=0.22)
    bmesh.ops.rotate(bm_bell, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, "X"), verts=bm_bell.verts)
    link_mesh("MissileNozzle", bm_bell, fin_mat, parent=root, loc=(0, -0.64, 0))

    bm_fl = bmesh.new()
    bmesh.ops.create_cone(bm_fl, cap_ends=False, segments=12, radius1=0.16, radius2=0.01, depth=0.78)
    bmesh.ops.rotate(bm_fl, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, "X"), verts=bm_fl.verts)
    link_mesh("MissileFlame", bm_fl, flame_mat, parent=root, loc=(0, -1.12, 0))

    export_glb("prop_missile")


# ============================================================
# 11. Piala Bekicot Golden Championship Trophy (for Podium Ceremony!)
# ============================================================
def build_trophy():
    clear_scene()
    root = make_empty("PialaBekicot")
    gold_mat = make_mat("TrophyGoldMat", (1.0, 0.80, 0.22), metallic=0.95, roughness=0.14, coat=1.0)
    marble_mat = make_mat("MarbleBaseMat", (0.14, 0.16, 0.20), roughness=0.22, coat=0.9)

    bm_b = bmesh.new()
    bmesh.ops.create_cone(bm_b, cap_ends=True, segments=16, radius1=0.68, radius2=0.52, depth=0.42)
    link_mesh("TrophyBase", bm_b, marble_mat, parent=root, loc=(0, 0, 0.21), bevel=0.03)

    # Chalice stem & goblet
    make_tube("TrophyStem", [(0, 0, 0.40), (0, 0, 0.95), (0, 0, 1.45), (0, 0, 1.95)],
              lambda u: 0.44 if u > 0.72 else (0.14 if 0.2 < u < 0.6 else 0.34), gold_mat, parent=root, radial_segs=20)
    for side in (-1, 1):
        h_pts = [(side * 0.38, 0, 1.85), (side * 0.72, 0, 1.72), (side * 0.65, 0, 1.32), (side * 0.22, 0, 1.25)]
        make_tube("TrophyHandle", h_pts, 0.055, gold_mat, parent=root, radial_segs=8)

    export_glb("prop_trophy")


# ============================================================
# 12. Ngarai Tirta Suspension Bridge Portal Tower (Track 5!)
# ============================================================
def build_bridge_tower():
    clear_scene()
    root = make_empty("BridgeSuspensionTower")
    stone_mat = make_mat("BridgeStoneMat", (0.48, 0.45, 0.41), roughness=0.90)
    wood_mat = make_mat("BridgeTimberMat", (0.44, 0.27, 0.14), roughness=0.84)
    dark_wood = make_mat("BridgeDarkWoodMat", (0.26, 0.16, 0.09), roughness=0.88)
    steel_mat = make_mat("BridgeSteelMat", (0.22, 0.26, 0.31), metallic=0.82, roughness=0.30)
    gold_mat = make_mat("BridgeGoldMat", (0.92, 0.70, 0.18), metallic=0.72, roughness=0.28)
    lantern_mat = make_mat("BridgeLanternMat", (1.0, 0.86, 0.36), roughness=0.2, emission=(1.0, 0.72, 0.18), emission_strength=2.8)

    SPAN_X = 11.7  # Cleans 21m road (HALF=10.5) + guardrails!
    for side in (-1, 1):
        px = side * SPAN_X
        # Deep stone masonry bridge pier plunging into the river canyon below (z = -13..+2.8)
        bm_pier = bmesh.new()
        bmesh.ops.create_cube(bm_pier, size=1.0)
        bmesh.ops.scale(bm_pier, vec=(2.6, 3.6, 15.8), verts=bm_pier.verts)
        link_mesh("CoastalRock_Pier", bm_pier, stone_mat, parent=root, loc=(px, 0, -5.1), bevel=0.14)

        # Stone cap cornice at road deck level
        bm_cap = bmesh.new()
        bmesh.ops.create_cube(bm_cap, size=1.0)
        bmesh.ops.scale(bm_cap, vec=(3.0, 4.0, 0.65), verts=bm_cap.verts)
        link_mesh("CoastalRock_Cap", bm_cap, stone_mat, parent=root, loc=(px, 0, 2.8), bevel=0.08)

        # Twin heavy angled timber A-frame tower legs rising to z = 15.6
        for dy in (-1.15, 1.15):
            make_tube("ShipWood", [(px, dy, 2.6), (px, dy * 0.42, 15.6)], lambda u: 0.46 * (1 - 0.22 * u), wood_mat, parent=root, radial_segs=8)
        # X-bracing timber struts between the A-frame legs
        for z0, z1 in ((4.0, 8.2), (8.2, 12.6)):
            make_tube("ShipWood", [(px, -0.95, z0), (px, 0.80, z1)], 0.18, dark_wood, parent=root, radial_segs=6)
            make_tube("ShipWood", [(px, 0.95, z0), (px, -0.80, z1)], 0.18, dark_wood, parent=root, radial_segs=6)

        # Steel suspension cable saddle atop each tower (z = 15.5)
        bm_sad = bmesh.new()
        bmesh.ops.create_cube(bm_sad, size=1.0)
        bmesh.ops.scale(bm_sad, vec=(1.25, 1.6, 0.85), verts=bm_sad.verts)
        link_mesh("CableSaddle", bm_sad, steel_mat, parent=root, loc=(px, 0, 15.6), bevel=0.08)

        # Carved golden spire finial cap
        bm_fin = bmesh.new()
        bmesh.ops.create_cone(bm_fin, cap_ends=True, segments=8, radius1=0.45, radius2=0.06, depth=1.6)
        link_mesh("TowerFinial", bm_fin, gold_mat, parent=root, loc=(px, 0, 16.8))

    # Overhead cross-portal timber truss spanning at z = 11.8..13.2 (>11m clearance!)
    for z_b in (11.6, 13.0):
        bm_cb = bmesh.new()
        bmesh.ops.create_cube(bm_cb, size=1.0)
        bmesh.ops.scale(bm_cb, vec=(SPAN_X * 2 + 1.4, 0.9, 0.42), verts=bm_cb.verts)
        link_mesh("ShipWood", bm_cb, wood_mat, parent=root, loc=(0, 0, z_b), bevel=0.04)
    for k in range(-8, 9):
        make_tube("ShipWood", [(k * 1.35, 0, 11.6), (k * 1.35 + 0.68, 0, 13.0)], 0.11, dark_wood, parent=root, radial_segs=6)

    # Center carved emblem crest
    bm_em = bmesh.new()
    bmesh.ops.create_cone(bm_em, cap_ends=True, segments=6, radius1=1.35, radius2=1.35, depth=0.36)
    bmesh.ops.rotate(bm_em, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, "X"), verts=bm_em.verts)
    link_mesh("BridgeCrest", bm_em, gold_mat, parent=root, loc=(0, 0, 12.3), bevel=0.04)

    # Twin warm brass hanging lanterns under the cross-portal
    for side in (-1, 1):
        lx = side * 7.8
        make_tube("LanternChain", [(lx, 0, 11.4), (lx, 0, 10.25)], 0.05, steel_mat, parent=root, radial_segs=6)
        bm_c = bmesh.new()
        bmesh.ops.create_cone(bm_c, cap_ends=True, segments=8, radius1=0.62, radius2=0.14, depth=0.42)
        link_mesh("LanternCap", bm_c, steel_mat, parent=root, loc=(lx, 0, 10.15))
        bm_g = bmesh.new()
        bmesh.ops.create_cone(bm_g, cap_ends=True, segments=8, radius1=0.42, radius2=0.50, depth=0.72)
        link_mesh("ShipLanternGlow", bm_g, lantern_mat, parent=root, loc=(lx, 0, 9.65))

    export_glb("prop_bridge_tower")


# ============================================================
# 13. Ngarai Tirta Carved Canyon Rock Tunnel Portal (Track 5!)
# ============================================================
def build_tunnel_portal():
    clear_scene()
    root = make_empty("CanyonTunnelPortal")
    rock_mat = make_mat("TunnelStoneMat", (0.42, 0.36, 0.30), roughness=0.92)
    block_mat = make_mat("ArchVoussoirMat", (0.54, 0.47, 0.38), roughness=0.86)
    moss_mat = make_mat("PortalMossMat", (0.24, 0.44, 0.20), roughness=0.88)
    iron_mat = make_mat("TorchIronMat", (0.14, 0.16, 0.19), metallic=0.78, roughness=0.35)
    glow_mat = make_mat("TorchFlameMat", (1.0, 0.78, 0.25), roughness=0.2, emission=(1.0, 0.62, 0.12), emission_strength=3.2)

    # Semicircular masonry voussoir arch matching inner vault (rx=11.65, rz=11.0)
    RX, RZ = 12.6, 11.8
    N_BLOCKS = 15
    for k in range(N_BLOCKS):
        u = (k + 0.5) / N_BLOCKS
        ang = math.pi * (1.0 - u)
        bx = math.cos(ang) * RX
        bz = math.sin(ang) * RZ
        is_key = (k == N_BLOCKS // 2)
        bm_b = bmesh.new()
        bmesh.ops.create_cube(bm_b, size=1.0)
        sx = 2.6 if is_key else 2.2
        sz = 3.2 if is_key else 2.35
        bmesh.ops.scale(bm_b, vec=(sx, 3.8 if is_key else 3.2, sz), verts=bm_b.verts)
        link_mesh("CoastalRock_ArchBlock", bm_b, block_mat, parent=root, loc=(bx, 0, bz), rot=(0, -(ang - math.pi / 2), 0), bevel=0.14)

    # Heavy sculpted cliff-face buttress flanks blending portal into mountain wall
    rng = random.Random(77)
    for side in (-1, 1):
        for ox, oz, rx_s, ry_s, rz_s in [
            (14.5, 3.6, 3.4, 3.8, 4.8),
            (17.8, 2.8, 3.8, 3.5, 4.0),
            (13.8, 8.8, 3.2, 3.6, 3.8),
            (16.2, 7.6, 3.6, 3.2, 4.2),
        ]:
            bm_r = bmesh.new()
            bmesh.ops.create_icosphere(bm_r, subdivisions=2, radius=1.0)
            for v in bm_r.verts:
                d = 1.0 + 0.18 * math.sin(v.co.x * 3.2 + oz) * math.cos(v.co.z * 2.5) + (rng.random() - 0.5) * 0.14
                v.co *= d
            bmesh.ops.scale(bm_r, vec=(rx_s, ry_s, rz_s), verts=bm_r.verts)
            link_mesh("CoastalRock_Cliff", bm_r, rock_mat, parent=root, loc=(side * ox, 0, oz))

        # Twin wrought-iron brazier torches flanking portal opening (both faces!)
        for fy in (-1.75, 1.75):
            tx = side * 11.4
            tz = 4.6
            make_tube("TorchBracket", [(side * 12.2, fy * 0.7, tz - 0.6), (tx, fy, tz)], 0.10, iron_mat, parent=root, radial_segs=6)
            bm_bowl = bmesh.new()
            bmesh.ops.create_cone(bm_bowl, cap_ends=True, segments=8, radius1=0.22, radius2=0.58, depth=0.65)
            link_mesh("TorchBowl", bm_bowl, iron_mat, parent=root, loc=(tx, fy, tz + 0.15))
            bm_fl = bmesh.new()
            bmesh.ops.create_uvsphere(bm_fl, u_segments=10, v_segments=8, radius=0.45)
            bmesh.ops.scale(bm_fl, vec=(1.0, 1.0, 1.45), verts=bm_fl.verts)
            link_mesh("ShipLanternGlow", bm_fl, glow_mat, parent=root, loc=(tx, fy, tz + 0.80))

    # Natural rugged cliff-stone brow & low clinging moss tufts above arch crown
    for ox, oy, oz, sx, sy, sz in [
        (-5.2, 0.2, 13.0, 2.8, 2.2, 1.3),
        (0.0, 0.3, 13.7, 3.2, 2.3, 1.4),
        (5.2, 0.2, 13.0, 2.8, 2.2, 1.3),
    ]:
        bm_cr = bmesh.new()
        bmesh.ops.create_icosphere(bm_cr, subdivisions=2, radius=1.0)
        for v in bm_cr.verts:
            v.co *= 1.0 + 0.20 * math.sin(v.co.x * 4.1 + ox) * math.cos(v.co.y * 3.7)
        bmesh.ops.scale(bm_cr, vec=(sx, sy, sz), verts=bm_cr.verts)
        link_mesh("CoastalRock_Crown", bm_cr, rock_mat, parent=root, loc=(ox, oy, oz))

    for ox, oy, oz, sx, sy, sz in [
        (-7.8, -0.9, 11.4, 1.3, 0.85, 0.55),
        (-2.6, -1.0, 13.3, 1.5, 0.9, 0.50),
        (2.9, -1.0, 13.2, 1.4, 0.85, 0.50),
        (7.9, -0.9, 11.3, 1.3, 0.85, 0.55),
    ]:
        bm_m = bmesh.new()
        bmesh.ops.create_icosphere(bm_m, subdivisions=2, radius=1.0)
        for v in bm_m.verts:
            v.co *= 1.0 + 0.22 * math.sin(v.co.x * 5.0 + ox)
        bmesh.ops.scale(bm_m, vec=(sx, sy, sz), verts=bm_m.verts)
        link_mesh("PortalMoss", bm_m, moss_mat, parent=root, loc=(ox, oy, oz))

    export_glb("prop_tunnel_portal")


# ============================================================
# 14. Ngarai Tirta Underwater Aqua Glass Tunnel Portal (Track 5!)
# ============================================================
def build_aqua_portal():
    clear_scene()
    root = make_empty("AquaTunnelPortal")
    steel_mat = make_mat("BulkheadSteelMat", (0.20, 0.27, 0.34), metallic=0.84, roughness=0.28)
    trim_mat = make_mat("BulkheadBrassMat", (0.80, 0.64, 0.24), metallic=0.86, roughness=0.24)
    conc_mat = make_mat("BulkheadConcreteMat", (0.50, 0.56, 0.60), roughness=0.80)
    neon_mat = make_mat("AquaNeonMat", (0.14, 0.88, 1.0), roughness=0.15, emission=(0.12, 0.86, 1.0), emission_strength=3.4)
    beacon_mat = make_mat("AquaBeaconMat", (1.0, 0.82, 0.22), roughness=0.2, emission=(1.0, 0.72, 0.16), emission_strength=3.0)

    # Heavy curved steel pressure bulkhead arch matching inner aqua glass tube (rx=11.7, rz=10.7)
    RX, RZ = 12.1, 11.1
    arch_pts = []
    neon_pts = []
    for k in range(21):
        ang = math.pi * (1.0 - k / 20)
        arch_pts.append((math.cos(ang) * RX, 0, math.sin(ang) * RZ))
        neon_pts.append((math.cos(ang) * (RX - 0.82), -1.35, math.sin(ang) * (RZ - 0.82)))
    make_tube("BulkheadArch", arch_pts, 1.18, steel_mat, parent=root, radial_segs=10)
    make_tube("AquaNeonStripF", neon_pts, 0.20, neon_mat, parent=root, radial_segs=8)
    neon_pts_b = [(p[0], 1.35, p[2]) for p in neon_pts]
    make_tube("AquaNeonStripB", neon_pts_b, 0.20, neon_mat, parent=root, radial_segs=8)

    # Massive reinforced concrete abutment pylons + brass portholes + beacon lamps
    for side in (-1, 1):
        px = side * 13.4
        bm_p = bmesh.new()
        bmesh.ops.create_cube(bm_p, size=1.0)
        bmesh.ops.scale(bm_p, vec=(3.2, 4.2, 9.6), verts=bm_p.verts)
        link_mesh("BulkheadPylon", bm_p, conc_mat, parent=root, loc=(px, 0, 4.4), bevel=0.16)

        # Glowing brass porthole ring on pylon face
        for fy in (-2.15, 2.15):
            bm_r = bmesh.new()
            bmesh.ops.create_cone(bm_r, cap_ends=True, segments=16, radius1=0.95, radius2=0.95, depth=0.26)
            bmesh.ops.rotate(bm_r, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, "X"), verts=bm_r.verts)
            link_mesh("PortholeRing", bm_r, trim_mat, parent=root, loc=(px, fy, 5.6))
            bm_g = bmesh.new()
            bmesh.ops.create_cone(bm_g, cap_ends=True, segments=14, radius1=0.68, radius2=0.68, depth=0.30)
            bmesh.ops.rotate(bm_g, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, "X"), verts=bm_g.verts)
            link_mesh("AquaNeonGlass", bm_g, neon_mat, parent=root, loc=(px, fy, 5.6))

        # Beacon dome on top of pylon
        bm_bc = bmesh.new()
        bmesh.ops.create_uvsphere(bm_bc, u_segments=12, v_segments=8, radius=0.58)
        link_mesh("LighthouseBeacon", bm_bc, beacon_mat, parent=root, loc=(px, 0, 9.6))

    # Overhead steel bridge beam across bulkhead crown
    bm_top = bmesh.new()
    bmesh.ops.create_cube(bm_top, size=1.0)
    bmesh.ops.scale(bm_top, vec=(14.0, 2.8, 1.3), verts=bm_top.verts)
    link_mesh("BulkheadCrown", bm_top, steel_mat, parent=root, loc=(0, 0, 12.1), bevel=0.12)

    export_glb("prop_aqua_portal")


# ============================================================
# 15. Ngarai Tirta Scenic Riverside Wooden Watermill (Track 5!)
# ============================================================
def build_waterwheel_mill():
    clear_scene()
    root = make_empty("CanyonWatermill")
    stone_mat = make_mat("MillStoneMat", (0.50, 0.47, 0.42), roughness=0.90)
    wood_mat = make_mat("MillWoodMat", (0.46, 0.29, 0.15), roughness=0.84)
    dark_wood = make_mat("MillDarkWoodMat", (0.28, 0.17, 0.09), roughness=0.88)
    roof_mat = make_mat("MillRoofMat", (0.64, 0.28, 0.16), roughness=0.82)
    win_mat = make_mat("MillWinGlowMat", (1.0, 0.86, 0.42), roughness=0.2, emission=(1.0, 0.78, 0.28), emission_strength=1.8)

    # Stone ground-floor millhouse base
    bm_base = bmesh.new()
    bmesh.ops.create_cube(bm_base, size=1.0)
    bmesh.ops.scale(bm_base, vec=(6.2, 5.4, 3.8), verts=bm_base.verts)
    link_mesh("CoastalRock_MillBase", bm_base, stone_mat, parent=root, loc=(0, 0, 1.9), bevel=0.10)

    # Timber-framed upper floor
    bm_up = bmesh.new()
    bmesh.ops.create_cube(bm_up, size=1.0)
    bmesh.ops.scale(bm_up, vec=(6.5, 5.7, 3.2), verts=bm_up.verts)
    link_mesh("HutWood", bm_up, wood_mat, parent=root, loc=(0, 0, 5.3), bevel=0.06)

    # Glowing warm cottage windows
    for wy in (-2.88, 2.88):
        for wx in (-1.5, 1.5):
            bm_w = bmesh.new()
            bmesh.ops.create_cube(bm_w, size=1.0)
            bmesh.ops.scale(bm_w, vec=(1.1, 0.18, 1.25), verts=bm_w.verts)
            link_mesh("MillWindow", bm_w, win_mat, parent=root, loc=(wx, wy, 5.3))

    # Pitched gabled terracotta roof
    bm_rf = bmesh.new()
    bmesh.ops.create_cone(bm_rf, cap_ends=True, segments=4, radius1=5.4, radius2=0.2, depth=3.6)
    bmesh.ops.rotate(bm_rf, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 4, 3, "Z"), verts=bm_rf.verts)
    link_mesh("ThatchRoof", bm_rf, roof_mat, parent=root, loc=(0, 0, 8.6))

    # Rotating wooden paddle waterwheel on +X side of mill!
    wheel_piv = make_empty("WaterWheelSpin", parent=root, loc=(3.8, 0, 2.7))
    # Axle shaft
    make_tube("ShipWood", [(-0.8, 0, 0), (0.8, 0, 0)], 0.28, dark_wood, parent=wheel_piv, radial_segs=10)
    # Twin concentric wooden rim hoops + 12 paddles + spokes
    R_OUT, R_IN = 3.2, 2.45
    for rx in (-0.52, 0.52):
        pts_o = [(rx, math.cos(i / 24 * math.tau) * R_OUT, math.sin(i / 24 * math.tau) * R_OUT) for i in range(25)]
        make_tube("ShipWood", pts_o, 0.14, dark_wood, parent=wheel_piv, radial_segs=6, cap=False)
        pts_i = [(rx, math.cos(i / 24 * math.tau) * R_IN, math.sin(i / 24 * math.tau) * R_IN) for i in range(25)]
        make_tube("ShipWood", pts_i, 0.10, dark_wood, parent=wheel_piv, radial_segs=6, cap=False)
    for k in range(12):
        a = k / 12 * math.tau
        cy, cz = math.cos(a), math.sin(a)
        if k % 2 == 0:
            for rx in (-0.42, 0.42):
                make_tube("ShipWood", [(rx, 0, 0), (rx, cy * R_OUT, cz * R_OUT)], 0.11, wood_mat, parent=wheel_piv, radial_segs=6)
        bm_pd = bmesh.new()
        bmesh.ops.create_cube(bm_pd, size=1.0)
        bmesh.ops.scale(bm_pd, vec=(1.15, 0.12, 0.85), verts=bm_pd.verts)
        link_mesh("ShipWood", bm_pd, wood_mat, parent=wheel_piv, loc=(0, cy * 2.82, cz * 2.82), rot=(a, 0, 0))

    export_glb("prop_waterwheel_mill")


if __name__ == "__main__":
    import sys
    only_ngarai = "--only-ngarai" in sys.argv
    if not only_ngarai:
        build_lighthouse()
        build_shipwreck_arch()
        build_start_gate()
        build_palm_tree()
        build_beach_hut()
        build_giant_mushroom()
        build_snow_pine()
        build_volcano_arch()
        build_item_crate()
        build_missile()
        build_trophy()
    build_bridge_tower()
    build_tunnel_portal()
    build_aqua_portal()
    build_waterwheel_mill()
    print("ALL BLENDER HERO PROPS EXPORTED SUCCESSFULLY!")
