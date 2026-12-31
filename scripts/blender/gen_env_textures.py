"""Generate semi-realistic PBR textures for Crash Bekicot's upgraded environment props
and 4 CTR Showcase Diorama Worlds (consistent semi-realistic art direction per AGENTS.md).

Runs directly with system python3 (Pillow only, zero external deps):
  python3 scripts/blender/gen_env_textures.py
"""
import math
import os
import random
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT_DIR = "/home/jae/Documents/RogueProjects/crash-bekicot"
OUT_DIR = os.path.join(ROOT_DIR, "scripts", "blender", "tex")
os.makedirs(OUT_DIR, exist_ok=True)


def get_font(size):
    for p in [
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
        "/usr/share/fonts/truetype/freefont/FreeSansBold.ttf",
    ]:
        if os.path.exists(p):
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()


def clamp(v, lo=0, hi=255):
    return max(lo, min(hi, int(v)))


# 1. Lush Semi-Realistic Rainforest Broadleaf Foliage Card (RGBA alpha-cutout)
def gen_broadleaf_canopy():
    size = 512
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    rng = random.Random(101)

    # Central woody twig skeleton radiating outward
    cx, cy = size * 0.5, size * 0.86
    for ang_deg, length in [(-48, 220), (-18, 310), (14, 320), (46, 225)]:
        rad = math.radians(ang_deg - 90)
        ex = cx + math.cos(rad) * length
        ey = cy + math.sin(rad) * length
        draw.line([(cx, cy), (ex, ey)], fill=(66, 48, 30, 255), width=9)

    # 85 layered individual elliptical tropical leaves with central midrib veins & sunlit color depth
    leaves = []
    for _ in range(95):
        ang = rng.uniform(0, math.tau)
        dist = (rng.random() ** 0.65) * 195
        lx = size * 0.5 + math.cos(ang) * dist * 1.05
        ly = size * 0.48 + math.sin(ang) * dist * 0.92
        leaf_ang = math.atan2(ly - cy, lx - cx) + rng.uniform(-0.55, 0.55)
        lw = rng.uniform(34, 66)
        lh = lw * rng.uniform(0.46, 0.62)
        depth = rng.random()  # 0 = shaded deep canopy, 1 = sunlit top leaf
        leaves.append((depth, lx, ly, leaf_ang, lw, lh))
    leaves.sort(key=lambda t: t[0])

    for depth, lx, ly, leaf_ang, lw, lh in leaves:
        r = clamp(24 + depth * 42 + rng.uniform(-8, 8))
        g = clamp(72 + depth * 74 + rng.uniform(-10, 12))
        b = clamp(24 + depth * 28 + rng.uniform(-6, 6))
        # Build pointed oval leaf polygon
        pts = []
        ca, sa = math.cos(leaf_ang), math.sin(leaf_ang)
        for k in range(14):
            t = (k / 14.0) * math.tau
            px = math.cos(t) * lw
            # Taper tip & base smoothly
            pinch = 1.0 - 0.35 * (math.cos(t) ** 2)
            py = math.sin(t) * lh * pinch
            pts.append((lx + px * ca - py * sa, ly + px * sa + py * ca))
        outline = (clamp(r * 0.62), clamp(g * 0.68), clamp(b * 0.62), 255)
        draw.polygon(pts, fill=(r, g, b, 255), outline=outline)
        # Subtle pale leaf midrib vein
        v0 = (lx - lw * 0.72 * ca, ly - lw * 0.72 * sa)
        v1 = (lx + lw * 0.78 * ca, ly + lw * 0.78 * sa)
        draw.line([v0, v1], fill=(clamp(r + 28), clamp(g + 34), clamp(b + 16), 220), width=2)

    img.save(os.path.join(OUT_DIR, "broadleaf_canopy.png"))


# 2. Semi-Realistic Snowy Alpine Pine Bough Frond (RGBA alpha-cutout)
def gen_pine_bough():
    size = 512
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    rng = random.Random(202)

    # Central woody branch stem running bottom-center -> top-center
    draw.line([(256, 498), (256, 42)], fill=(78, 52, 34, 255), width=14)
    for y_sub in range(440, 80, -48):
        span = int((y_sub / 460.0) * 195 + 32)
        for side in (-1, 1):
            draw.line([(256, y_sub), (256 + side * span, y_sub - 62)], fill=(72, 48, 30, 255), width=7)

    # Dense feathery alpine spruce needles radiating along main stem & side twigs
    for y_base in range(470, 48, -6):
        t_tip = 1.0 - (y_base - 48) / 422.0
        half_w = 24 + (1.0 - t_tip * 0.86) * 205
        n_needles = int(14 + (1.0 - t_tip) * 18)
        for _ in range(n_needles):
            side = -1 if rng.random() < 0.5 else 1
            frac = rng.random() ** 0.75
            nx = 256 + side * frac * half_w
            ny = y_base - frac * 54 + rng.uniform(-10, 10)
            n_len = rng.uniform(22, 48) * (1.0 - 0.35 * t_tip)
            ang = math.radians(-90 + side * rng.uniform(24, 72))
            ex = nx + math.cos(ang) * n_len
            ey = ny + math.sin(ang) * n_len
            shade = rng.random()
            r = clamp(18 + shade * 26)
            g = clamp(54 + shade * 58)
            b = clamp(34 + shade * 38)
            draw.line([(nx, ny), (ex, ey)], fill=(r, g, b, 255), width=rng.randint(3, 5))

    # Crisp frost & wind-dusted snow patches perched along upper bough tips!
    for y_snow in range(430, 62, -16):
        t_tip = 1.0 - (y_snow - 62) / 368.0
        half_w = 18 + (1.0 - t_tip * 0.85) * 180
        for _ in range(10):
            sx = 256 + rng.uniform(-half_w, half_w)
            sy = y_snow - abs(sx - 256) * 0.25 + rng.uniform(-12, 6)
            rx = rng.uniform(10, 26) * (1.0 - 0.3 * t_tip)
            ry = rng.uniform(6, 15) * (1.0 - 0.3 * t_tip)
            if rng.random() < 0.62:
                tone = clamp(232 + rng.uniform(0, 23))
                draw.ellipse([sx - rx, sy - ry, sx + rx, sy + ry], fill=(tone - 8, tone - 2, tone, 245))

    img.save(os.path.join(OUT_DIR, "pine_bough.png"))


# 3. Semi-Realistic Giant Mushroom Cap & Fibrous Stalk Textures
def gen_mushroom_textures():
    size = 512
    rng = random.Random(303)

    # Cap texture: rich crimson-terracotta radial mottling + organic velour streaks + creamy raised spots
    cap = Image.new("RGB", (size, size), (146, 34, 28))
    px = cap.load()
    for y in range(size):
        for x in range(size):
            u = (x / size - 0.5) * 2.0
            v = (y / size - 0.5) * 2.0
            r_dist = min(1.0, math.hypot(u, v))
            ang = math.atan2(v, u)
            rad_streak = math.sin(ang * 24.0 + math.sin(r_dist * 9.0) * 1.4) * 0.5 + 0.5
            grain = math.sin(x * 0.27) * math.cos(y * 0.29) * 0.5 + 0.5
            # Deeper burgundy crown center, warmer terracotta rim
            red = 128 + r_dist * 58 + rad_streak * 22 + grain * 14
            grn = 24 + r_dist * 28 + rad_streak * 12 + grain * 8
            blu = 22 + r_dist * 14 + grain * 6
            px[x, y] = (clamp(red), clamp(grn), clamp(blu))
    draw = ImageDraw.Draw(cap)
    # Soft organic cream spots with subtle dark shadow halo
    for _ in range(34):
        ang = rng.uniform(0, math.tau)
        rad = rng.uniform(30, 210)
        sx = size * 0.5 + math.cos(ang) * rad
        sy = size * 0.5 + math.sin(ang) * rad
        sr = rng.uniform(10, 26)
        draw.ellipse([sx - sr - 3, sy - sr - 3, sx + sr + 3, sy + sr + 3], fill=(92, 22, 18))
        draw.ellipse([sx - sr, sy - sr, sx + sr, sy + sr], fill=(238, 224, 192))
        draw.ellipse([sx - sr * 0.65, sy - sr * 0.65, sx + sr * 0.45, sy + sr * 0.45], fill=(250, 242, 218))
    cap = cap.filter(ImageFilter.GaussianBlur(radius=0.8))
    cap.save(os.path.join(OUT_DIR, "mushroom_cap.png"))

    # Stalk texture: vertical fibrous organic mushroom stem with mossy earthy gradient at base (v near 0)
    stalk = Image.new("RGB", (size, size), (218, 206, 178))
    spx = stalk.load()
    for y in range(size):
        v = 1.0 - y / float(size - 1)  # 0 = base, 1 = top under gills
        for x in range(size):
            u = x / float(size)
            fib = math.sin(u * math.tau * 22.0 + math.sin(v * 14.0) * 0.8) * 0.5 + 0.5
            fine = math.sin(u * math.tau * 68.0) * 0.5 + 0.5
            # Earthy green-brown moss creeping up the root base
            moss = max(0.0, 1.0 - v * 3.8 + math.sin(u * math.tau * 7.0) * 0.14)
            base_r = 212 + fib * 24 + fine * 10 - (1.0 - v) * 28
            base_g = 198 + fib * 22 + fine * 8 - (1.0 - v) * 22
            base_b = 166 + fib * 18 + fine * 6 - (1.0 - v) * 26
            r = base_r * (1.0 - moss) + 74 * moss
            g = base_g * (1.0 - moss) + 96 * moss
            b = base_b * (1.0 - moss) + 48 * moss
            spx[x, y] = (clamp(r), clamp(g), clamp(b))
    stalk.save(os.path.join(OUT_DIR, "mushroom_stalk.png"))


# 4. Weathered Vermilion Japanese Torii Lacquer Wood Grain
def gen_torii_lacquer():
    size = 512
    img = Image.new("RGB", (size, size), (168, 32, 24))
    px = img.load()
    for y in range(size):
        for x in range(size):
            u = x / float(size)
            v = y / float(size)
            grain = math.sin(u * math.tau * 18.0 + math.sin(v * math.tau * 3.0) * 1.6) * 0.5 + 0.5
            plank = abs(math.sin(u * math.tau * 4.0))
            seam = 0.72 if plank < 0.04 else 1.0
            wear = math.sin(v * math.tau * 6.0 + u * 8.0) * 0.5 + 0.5
            r = (148 + grain * 36 + wear * 16) * seam
            g = (24 + grain * 14 + wear * 8) * seam
            b = (20 + grain * 10 + wear * 6) * seam
            px[x, y] = (clamp(r), clamp(g), clamp(b))
    img.save(os.path.join(OUT_DIR, "torii_lacquer.png"))


# 5. Segmented Bamboo Culm + Hanging Bamboo Leaf Sprig (RGBA)
def gen_bamboo_textures():
    size = 512
    culm = Image.new("RGB", (size, size), (56, 118, 48))
    px = culm.load()
    for y in range(size):
        v = y / float(size)
        node_dist = abs(((v * 4.0) % 1.0) - 0.5)
        node_ring = 1.0 if node_dist > 0.45 else 0.0
        for x in range(size):
            u = x / float(size)
            fib = math.sin(u * math.tau * 32.0) * 0.5 + 0.5
            grad = ((v * 4.0) % 1.0)
            r = 46 + grad * 28 + fib * 14 + node_ring * 52
            g = 104 + grad * 38 + fib * 18 + node_ring * 40
            b = 34 + grad * 14 + fib * 8 + node_ring * 18
            px[x, y] = (clamp(r), clamp(g), clamp(b))
    culm.save(os.path.join(OUT_DIR, "bamboo_culm.png"))

    leaf = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(leaf)
    rng = random.Random(505)
    draw.line([(80, 60), (430, 260)], fill=(64, 96, 42, 255), width=6)
    for i in range(18):
        t = i / 17.0
        bx = 95 + t * 320 + rng.uniform(-16, 16)
        by = 75 + t * 180 + rng.uniform(-16, 16)
        ang = math.radians(rng.uniform(42, 128))
        llen = rng.uniform(115, 195)
        lw = rng.uniform(14, 24)
        ca, sa = math.cos(ang), math.sin(ang)
        pts = [
            (bx, by),
            (bx + ca * llen * 0.35 - sa * lw, by + sa * llen * 0.35 + ca * lw),
            (bx + ca * llen, by + sa * llen),
            (bx + ca * llen * 0.35 + sa * lw, by + sa * llen * 0.35 - ca * lw),
        ]
        shade = rng.random()
        draw.polygon(pts, fill=(clamp(42 + shade * 38), clamp(118 + shade * 58), clamp(44 + shade * 28), 255))
    leaf.save(os.path.join(OUT_DIR, "bamboo_leaf.png"))


# 6. Cosmic Banded Gas Giant Planet + Cratered Pastel Moon Textures
def gen_cosmic_textures():
    size = 512
    rng = random.Random(606)

    # Swirled violet-indigo-cyan gas giant atmosphere bands
    planet = Image.new("RGB", (size, size), (96, 38, 196))
    px = planet.load()
    for y in range(size):
        v = y / float(size)
        for x in range(size):
            u = x / float(size)
            swirl = math.sin(u * math.tau * 3.0 + v * 12.0) * 0.045 + math.cos(u * math.tau * 7.0 - v * 18.0) * 0.02
            b = v + swirl
            band1 = math.sin(b * math.tau * 5.0) * 0.5 + 0.5
            band2 = math.cos(b * math.tau * 11.0 + 1.2) * 0.5 + 0.5
            # Storm oval near equator
            storm = max(0.0, 1.0 - math.hypot((u - 0.55) * 4.5, (v - 0.48) * 9.0))
            r = 76 + band1 * 86 + band2 * 34 + storm * 90
            g = 32 + band1 * 58 + band2 * 64 + storm * 50
            bl = 152 + band1 * 72 + band2 * 32 + storm * 40
            px[x, y] = (clamp(r), clamp(g), clamp(bl))
    planet = planet.filter(ImageFilter.GaussianBlur(radius=0.9))
    planet.save(os.path.join(OUT_DIR, "planet_nebula.png"))

    # Cratered pastel lavender-pearl moon
    moon = Image.new("RGB", (size, size), (228, 206, 245))
    mpx = moon.load()
    for y in range(size):
        for x in range(size):
            n = math.sin(x * 0.06) * math.cos(y * 0.07) * 14 + math.sin(x * 0.19 + y * 0.13) * 8
            mpx[x, y] = (clamp(226 + n), clamp(202 + n), clamp(242 + n))
    mdraw = ImageDraw.Draw(moon)
    for _ in range(38):
        cx = rng.uniform(24, size - 24)
        cy = rng.uniform(24, size - 24)
        cr = rng.uniform(8, 34)
        mdraw.ellipse([cx - cr - 2, cy - cr - 2, cx + cr + 2, cy + cr + 2], fill=(246, 232, 255))
        mdraw.ellipse([cx - cr, cy - cr, cx + cr, cy + cr], fill=(176, 148, 204))
        mdraw.ellipse([cx - cr * 0.72 + 2, cy - cr * 0.72 + 2, cx + cr * 0.72 + 2, cy + cr * 0.72 + 2], fill=(198, 174, 222))
    moon = moon.filter(ImageFilter.GaussianBlur(radius=1.0))
    moon.save(os.path.join(OUT_DIR, "moon_crater.png"))


# 7. Brushed Motorsport Enamel Steel + Turbo #7 Grand Prix Banner + Molten Lava Magma
def gen_workshop_and_lava():
    size = 512
    # Brushed crimson painted workshop metal with subtle horizontal brush lines & edge wear
    metal = Image.new("RGB", (size, size), (196, 28, 28))
    px = metal.load()
    for y in range(size):
        line_n = math.sin(y * 0.85) * 6 + math.cos(y * 2.3) * 4
        for x in range(size):
            scuff = math.sin(x * 0.05 + y * 0.03) * 7
            px[x, y] = (clamp(198 + line_n + scuff), clamp(30 + line_n * 0.4), clamp(28 + line_n * 0.4))
    metal.save(os.path.join(OUT_DIR, "workshop_red_metal.png"))

    # Crisp TURBO #7 GRAND PRIX racing banner (stored upright; Blender GLB UVs map cleanly!)
    bw, bh = 1024, 256
    ban = Image.new("RGB", (bw, bh), (145, 22, 22))
    bdraw = ImageDraw.Draw(ban)
    for x in range(bw):
        t = abs((x / float(bw)) - 0.5) * 2.0
        r = clamp(216 - t * 92)
        g = clamp(32 - t * 14)
        b = clamp(28 - t * 12)
        bdraw.line([(x, 0), (x, bh)], fill=(r, g, b))
    # Checkered motorsport edge columns
    cell = 24
    for cy in range(0, bh, cell):
        for cx in range(0, 72, cell):
            col = (248, 250, 252) if ((cx // cell + cy // cell) % 2 == 0) else (20, 24, 34)
            bdraw.rectangle([cx, cy, cx + cell, cy + cell], fill=col)
            bdraw.rectangle([bw - 72 + cx, cy, bw - 72 + cx + cell, cy + cell], fill=col)
    bdraw.rectangle([0, 0, bw, 20], fill=(250, 194, 36))
    bdraw.rectangle([0, bh - 20, bw, bh], fill=(250, 194, 36))
    font = get_font(86)
    txt = "TURBO #7 · GRAND PRIX"
    bb = bdraw.textbbox((0, 0), txt, font=font, stroke_width=6)
    tx = (bw - (bb[2] - bb[0])) / 2 - bb[0]
    ty = (bh - (bb[3] - bb[1])) / 2 - bb[1]
    bdraw.text((tx, ty), txt, font=font, fill=(255, 255, 255), stroke_width=6, stroke_fill=(40, 10, 10))
    ban.save(os.path.join(OUT_DIR, "turbo_banner.png"))

    # High-contrast Molten Volcanic Magma Crust Texture (rich orange-gold fissures + cooled dark basalt plates)
    lava = Image.new("RGB", (size, size), (42, 10, 6))
    lpx = lava.load()
    for y in range(size):
        for x in range(size):
            u = x / float(size) * math.tau
            v = y / float(size) * math.tau
            f1 = math.sin(u * 2.0 + math.sin(v * 2.0) * 1.4) + math.cos(v * 3.0 - math.sin(u * 2.0))
            f2 = math.sin(u * 5.0 - v * 4.0) * 0.5 + math.cos(u * 7.0 + v * 6.0) * 0.35
            heat = max(0.0, min(1.0, (f1 * 0.42 + f2 * 0.32 + 0.55)))
            # Sharp molten fissure ridges vs dark volcanic crust
            crack = max(0.0, min(1.0, (heat - 0.48) / 0.52)) ** 1.35
            r = 26 + crack * 229
            g = 12 + (crack ** 1.7) * 168
            b = 10 + (crack ** 2.8) * 46
            lpx[x, y] = (clamp(r), clamp(g), clamp(b))
    lava = lava.filter(ImageFilter.GaussianBlur(radius=0.7))
    lava.save(os.path.join(OUT_DIR, "lava_magma.png"))


if __name__ == "__main__":
    gen_broadleaf_canopy()
    gen_pine_bough()
    gen_mushroom_textures()
    gen_torii_lacquer()
    gen_bamboo_textures()
    gen_cosmic_textures()
    gen_workshop_and_lava()
    print("Generated all semi-realistic environment & diorama PBR textures in", OUT_DIR)
