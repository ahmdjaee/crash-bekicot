"""Generate ultra-crisp studio PBR textures for Crash Bekicot's 4 UNIQUE characters:
  1. Turbo (#7)       - Classic Crimson/White Hero Racer
  2. Kapten Karang    - Swashbuckling Pirate Captain (Teal/Bronze/Gold)
  3. Kiko             - Forest Shinobi Ninja (Bamboo Jade/Indigo/Crimson)
  4. Luna             - Cosmic Astro Racer (Nebula Violet/Electric Cyan/Pearl)

Runs directly with system python3 (uses Pillow only, zero external deps):
  python3 scripts/blender/gen_char_textures.py
"""
import math
import os
import random
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT_DIR = "/home/jae/Documents/RogueProjects/crash-bekicot"
OUT_DIR = os.path.join(ROOT_DIR, "scripts", "blender", "tex")
os.makedirs(OUT_DIR, exist_ok=True)


def get_font(size):
    candidates = [
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
        "/usr/share/fonts/truetype/freefont/FreeSansBold.ttf",
    ]
    for p in candidates:
        if os.path.exists(p):
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()


def draw_outlined_text(draw, cx, cy, text, size, fill=(255, 255, 255), stroke=(62, 30, 14), stroke_w=8):
    font = get_font(size)
    bbox = draw.textbbox((0, 0), text, font=font, stroke_width=stroke_w)
    tw = bbox[2] - bbox[0]
    th = bbox[3] - bbox[1]
    x = cx - tw / 2 - bbox[0]
    y = cy - th / 2 - bbox[1]
    draw.text((x, y), text, font=font, fill=fill, stroke_width=stroke_w, stroke_fill=stroke)


def draw_four_point_star(draw, cx, cy, r_outer, r_inner, fill, outline=None, width=2):
    pts = []
    for i in range(8):
        ang = (i / 8.0) * math.tau - math.pi / 2
        r = r_outer if i % 2 == 0 else r_inner
        pts.append((cx + math.cos(ang) * r, cy + math.sin(ang) * r))
    draw.polygon(pts, fill=fill, outline=outline)
    if outline and width > 1:
        draw.line(pts + [pts[0]], fill=outline, width=width, joint="curve")


def draw_shuriken(draw, cx, cy, r_outer, r_inner, fill, outline=(25, 30, 28)):
    pts = []
    for i in range(8):
        ang = (i / 8.0) * math.tau + math.pi / 8
        r = r_outer if i % 2 == 0 else r_inner
        pts.append((cx + math.cos(ang) * r, cy + math.sin(ang) * r))
    draw.polygon(pts, fill=fill, outline=outline)
    hr = r_inner * 0.45
    draw.ellipse([cx - hr, cy - hr, cx + hr, cy + hr], fill=outline)


def draw_anchor(draw, cx, cy, scale, fill, outline=(40, 28, 12)):
    s = scale
    # Ring at top
    draw.ellipse([cx - s * 0.24, cy - s * 0.88, cx + s * 0.24, cy - s * 0.40], outline=fill, width=max(4, int(s * 0.12)))
    # Vertical shank
    draw.line([(cx, cy - s * 0.44), (cx, cy + s * 0.68)], fill=fill, width=max(6, int(s * 0.16)))
    # Horizontal stock
    draw.line([(cx - s * 0.45, cy - s * 0.18), (cx + s * 0.45, cy - s * 0.18)], fill=fill, width=max(5, int(s * 0.13)))
    # Curved lower arms
    draw.arc([cx - s * 0.68, cy - s * 0.10, cx + s * 0.68, cy + s * 0.72], 12, 168, fill=fill, width=max(6, int(s * 0.16)))
    # Fluke arrowheads
    for side in (-1, 1):
        fx = cx + side * s * 0.66
        fy = cy + s * 0.34
        draw.polygon([(fx, fy - s * 0.22), (fx - side * s * 0.22, fy + s * 0.08), (fx + side * s * 0.14, fy + s * 0.12)], fill=fill)


def clamp255(v):
    return 0 if v < 0 else (255 if v > 255 else int(v))


def make_eyeball(key, iris_top, iris_bot, limbal_rgb, pupil_r=0.30, star_catchlight=False, sclera_rgb=(252, 251, 249)):
    """512x512 Pixar glossy eyeball: center (0.5, 0.5) is dead-center front pupil."""
    S_low = 256
    pixels = []
    half = S_low * 0.5
    iris_r = 0.54
    limbal_in = iris_r - 0.068
    for y in range(S_low):
        dy = (y - half) / half
        for x in range(S_low):
            dx = (x - half) / half
            r = math.hypot(dx, dy)
            if r <= pupil_r:
                pixels.append((14, 10, 14))
            elif r <= limbal_in:
                ang = math.atan2(dy, dx)
                fib = 0.5 + 0.5 * math.sin(ang * 40.0 + math.sin(ang * 10.0) * 1.4)
                t_glow = max(0.0, min(1.0, (dy + 0.28) / 0.76))
                ring_boost = max(0.0, 1.0 - abs(r - (pupil_r + 0.08)) / 0.08) * 18.0
                cr = iris_top[0] * (1.0 - t_glow) + iris_bot[0] * t_glow + fib * 18.0 + ring_boost
                cg = iris_top[1] * (1.0 - t_glow) + iris_bot[1] * t_glow + fib * 14.0 + ring_boost
                cb = iris_top[2] * (1.0 - t_glow) + iris_bot[2] * t_glow + fib * 12.0 + ring_boost
                pixels.append((clamp255(cr), clamp255(cg), clamp255(cb)))
            elif r <= iris_r:
                pixels.append(limbal_rgb)
            else:
                rim = max(0.0, min(1.0, (r - 0.52) / 0.48))
                pixels.append((
                    clamp255(sclera_rgb[0] - rim * 18.0),
                    clamp255(sclera_rgb[1] - rim * 16.0),
                    clamp255(sclera_rgb[2] - rim * 10.0),
                ))

    img = Image.new("RGB", (S_low, S_low))
    img.putdata(pixels)
    img = img.resize((512, 512), Image.Resampling.BICUBIC)
    draw = ImageDraw.Draw(img)
    cx = cy = 256

    if star_catchlight:
        # Sparkling Pixar starlight catchlight for Astro Luna!
        draw_four_point_star(draw, cx - 64, cy - 68, 56, 20, fill=(255, 255, 255))
        draw.ellipse([cx + 42, cy + 38, cx + 80, cy + 76], fill=(235, 252, 255))
        draw.ellipse([cx + 68, cy - 54, cx + 88, cy - 34], fill=(255, 245, 255))
    else:
        draw.ellipse([cx - 102, cy - 108, cx - 24, cy - 30], fill=(255, 255, 255))
        draw.ellipse([cx + 42, cy + 40, cx + 74, cy + 72], fill=(255, 254, 248))

    img = img.filter(ImageFilter.GaussianBlur(radius=0.6))
    img.save(os.path.join(OUT_DIR, f"eyeball_{key}.png"))


def make_shell(key, col_light, col_mid, col_dark, band_freq=26.0, style="turbo"):
    """1024x1024 helicospiral shell texture (U = along spiral, V = around tube cross-section)."""
    W_low, H_low = 256, 256
    pixels = []
    for y in range(H_low):
        v = y / H_low
        seam = math.exp(-((v - 0.5) / 0.16) ** 2) * 0.55
        sin_v = math.sin(v * math.tau)
        for x in range(W_low):
            u = x / W_low
            wave = math.sin((u * band_freq + sin_v * 0.22) * math.tau)
            tb = max(-1.0, min(1.0, (wave + 0.15) * 1.45)) * 0.5 + 0.5
            r = col_mid[0] * (1.0 - tb) + col_light[0] * tb
            g = col_mid[1] * (1.0 - tb) + col_light[1] * tb
            b = col_mid[2] * (1.0 - tb) + col_light[2] * tb

            # Inner seam shadow + core AO
            ao = max(0.0, (0.32 - u) / 0.32) * 0.28
            mix_d = min(0.75, seam + ao)
            r = r * (1.0 - mix_d) + col_dark[0] * mix_d
            g = g * (1.0 - mix_d) + col_dark[1] * mix_d
            b = b * (1.0 - mix_d) + col_dark[2] * mix_d

            # Organic growth ridges
            fine = (math.sin(u * 140.0 * math.tau) * 0.5 + 0.5) * 8.0 - 4.0
            pixels.append((clamp255(r + fine), clamp255(g + fine), clamp255(b + fine)))

    img = Image.new("RGB", (W_low, H_low))
    img.putdata(pixels)
    W, H = 1024, 1024
    img = img.resize((W, H), Image.Resampling.BICUBIC)
    draw = ImageDraw.Draw(img)

    if style == "turbo":
        for (ux, vy, sz) in [(0.82, 0.08, 128), (0.82, 0.92, 128), (0.76, 0.24, 108), (0.76, 0.76, 108)]:
            draw_outlined_text(draw, ux * W, vy * H, "7", sz, fill=(255, 255, 255), stroke=(72, 34, 12), stroke_w=10)
    elif style == "karang":
        # Weathered sea-salt coral speckles + bold gold pirate anchors on outer whorl flanks!
        rng = random.Random(42)
        for _ in range(180):
            sx = rng.uniform(0.35, 0.98) * W
            sy = rng.uniform(0.02, 0.98) * H
            sr = rng.uniform(3, 10)
            col = (224, 214, 182) if rng.random() > 0.4 else (196, 148, 62)
            draw.ellipse([sx - sr, sy - sr, sx + sr, sy + sr], fill=col)
        for (ux, vy, sc) in [(0.82, 0.08, 64), (0.82, 0.92, 64), (0.76, 0.25, 58), (0.76, 0.75, 58)]:
            draw_anchor(draw, ux * W, vy * H, sc, fill=(248, 206, 86))
    elif style == "kiko":
        # Crisp crimson lacquer stripes + gold shinobi shurikens on flanks!
        draw.rectangle([0.62 * W, 0, 0.65 * W, H], fill=(196, 36, 44))
        draw.rectangle([0.92 * W, 0, 0.95 * W, H], fill=(196, 36, 44))
        for (ux, vy, r_out) in [(0.80, 0.08, 66), (0.80, 0.92, 66), (0.77, 0.24, 58), (0.77, 0.76, 58)]:
            draw_shuriken(draw, ux * W, vy * H, r_out, r_out * 0.36, fill=(242, 202, 84), outline=(22, 32, 26))
    elif style == "luna":
        # Cosmic stardust sparkles + radiant cyan/white stars!
        rng = random.Random(99)
        for _ in range(260):
            sx = rng.uniform(0.05, 0.99) * W
            sy = rng.uniform(0.02, 0.98) * H
            sr = rng.uniform(2, 6)
            col = (240, 252, 255) if rng.random() > 0.35 else (112, 238, 255)
            draw.ellipse([sx - sr, sy - sr, sx + sr, sy + sr], fill=col)
        for (ux, vy, r_out) in [(0.81, 0.08, 68), (0.81, 0.92, 68), (0.76, 0.25, 60), (0.76, 0.75, 60)]:
            draw_four_point_star(draw, ux * W, vy * H, r_out, r_out * 0.34, fill=(248, 254, 255), outline=(56, 206, 255), width=4)

    img.save(os.path.join(OUT_DIR, f"shell_{key}.png"))


def make_badge(key, style):
    """512x512 crisp chest emblem unique to each of the 4 characters."""
    S = 512
    cx = cy = S // 2
    if style == "turbo":
        img = Image.new("RGB", (S, S), (215, 36, 36))
        draw = ImageDraw.Draw(img)
        for side in (-1, 1):
            for wy, wl in [(-44, 220), (-12, 200), (20, 175)]:
                pts = [
                    (cx + side * 125, cy + wy - 14),
                    (cx + side * wl, cy + wy - 18),
                    (cx + side * (wl - 18), cy + wy + 12),
                    (cx + side * 125, cy + wy + 10),
                ]
                draw.polygon(pts, fill=(255, 255, 255), outline=(55, 28, 16))
        draw.ellipse([cx - 144, cy - 144, cx + 144, cy + 144], fill=(245, 178, 28), outline=(55, 28, 16), width=8)
        draw.ellipse([cx - 120, cy - 120, cx + 120, cy + 120], fill=(255, 255, 255), outline=(55, 28, 16), width=6)
        draw_outlined_text(draw, cx, cy - 4, "7", 175, fill=(245, 178, 28), stroke=(55, 28, 16), stroke_w=9)

    elif style == "karang":
        img = Image.new("RGB", (S, S), (26, 44, 72))
        draw = ImageDraw.Draw(img)
        draw.ellipse([cx - 190, cy - 190, cx + 190, cy + 190], fill=(218, 168, 52), outline=(42, 28, 12), width=10)
        draw.ellipse([cx - 156, cy - 156, cx + 156, cy + 156], fill=(22, 36, 58), outline=(246, 208, 92), width=6)
        draw_anchor(draw, cx, cy + 12, 128, fill=(250, 212, 88))

    elif style == "kiko":
        img = Image.new("RGB", (S, S), (24, 34, 48))
        draw = ImageDraw.Draw(img)
        draw.ellipse([cx - 186, cy - 186, cx + 186, cy + 186], fill=(204, 38, 46), outline=(240, 198, 78), width=10)
        draw.ellipse([cx - 152, cy - 152, cx + 152, cy + 152], fill=(26, 78, 62), outline=(240, 198, 78), width=6)
        draw_shuriken(draw, cx, cy, 126, 46, fill=(248, 218, 108), outline=(20, 28, 24))

    elif style == "luna":
        img = Image.new("RGB", (S, S), (86, 36, 162))
        draw = ImageDraw.Draw(img)
        draw.ellipse([cx - 190, cy - 190, cx + 190, cy + 190], fill=(42, 208, 248), outline=(248, 252, 255), width=10)
        draw.ellipse([cx - 154, cy - 154, cx + 154, cy + 154], fill=(56, 24, 118), outline=(144, 242, 255), width=6)
        # Orbit ring + glowing central star
        draw.arc([cx - 135, cy - 55, cx + 135, cy + 55], 0, 360, fill=(246, 206, 98), width=10)
        draw_four_point_star(draw, cx, cy, 118, 40, fill=(246, 254, 255), outline=(64, 224, 255), width=6)

    img.save(os.path.join(OUT_DIR, f"badge_{key}.png"))


def main():
    # 1. Turbo (#7) — Classic warm chestnut eyes, amber-orange #7 shell, winged #7 badge
    make_eyeball("turbo", iris_top=(96, 50, 18), iris_bot=(166, 96, 36), limbal_rgb=(44, 22, 10), pupil_r=0.30)
    make_shell("turbo", (248, 200, 68), (222, 124, 34), (118, 52, 14), band_freq=26.0, style="turbo")
    make_badge("turbo", "turbo")

    # 2. Kapten Karang — Fierce golden-amber pirate eye, sea-teal & bronze anchor shell, gold anchor medallion
    make_eyeball("karang", iris_top=(162, 92, 18), iris_bot=(242, 184, 48), limbal_rgb=(54, 26, 8), pupil_r=0.28)
    make_shell("karang", (86, 178, 170), (154, 112, 56), (26, 58, 62), band_freq=20.0, style="karang")
    make_badge("karang", "karang")

    # 3. Kiko — Sharp vivid emerald-jade shinobi eyes, lacquered bamboo-jade shuriken shell, shinobi crest
    make_eyeball("kiko", iris_top=(22, 118, 68), iris_bot=(118, 226, 128), limbal_rgb=(12, 46, 28), pupil_r=0.26)
    make_shell("kiko", (98, 202, 134), (30, 112, 74), (14, 42, 32), band_freq=24.0, style="kiko")
    make_badge("kiko", "kiko")

    # 4. Luna — Luminous cosmic-violet & electric-cyan starlight eyes, nebula crystal shell, star core badge
    make_eyeball("luna", iris_top=(118, 48, 214), iris_bot=(56, 218, 250), limbal_rgb=(44, 18, 92), pupil_r=0.29, star_catchlight=True)
    make_shell("luna", (112, 232, 255), (138, 62, 224), (44, 18, 96), band_freq=22.0, style="luna")
    make_badge("luna", "luna")

    for k in ("turbo", "karang", "kiko", "luna"):
        for prefix in ("eyeball", "shell", "badge"):
            p = os.path.join(OUT_DIR, f"{prefix}_{k}.png")
            print(f"  {prefix}_{k}.png: {os.path.getsize(p)/1024:.1f} KB")


if __name__ == "__main__":
    main()
