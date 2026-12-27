"""Generate ultra-crisp, zero-mud studio PBR textures for Crash Bekicot #7 & 4 AAA Karts.
Produces:
  - shell_{turbo,besi,hantu,gesit}.png (1024x1024 logarithmic spiral shell stripes + crisp #7/#8/#3/#1)
  - badge_{turbo,besi,hantu,gesit}.png (512x512 winged chest emblem with crisp number)
  - nose_{turbo,besi,hantu,gesit}.png  (1024x1024 racing nosecone livery + carbon + roundel)
  - eyeball.png                        (512x512 Pixar glossy eyeball with chestnut iris & catchlights)
  - tire_albedo.png & tire_rough.png   (1024x512 matte rubber with tread grooves & sport sidewall ring)
"""
import math
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

OUT_DIR = "/work/tex"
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


def draw_outlined_number(draw, cx, cy, text, size, fill=(255, 255, 255), stroke=(62, 30, 14), stroke_w=8):
    font = get_font(size)
    bbox = draw.textbbox((0, 0), text, font=font, stroke_width=stroke_w)
    tw = bbox[2] - bbox[0]
    th = bbox[3] - bbox[1]
    x = cx - tw / 2 - bbox[0]
    y = cy - th / 2 - bbox[1]
    draw.text((x, y), text, font=font, fill=fill, stroke_width=stroke_w, stroke_fill=stroke)


def make_eyeball():
    """Equirectangular/planar front-mapped glossy eyeball: U=0.5, V=0.5 is dead-center front pupil!"""
    S = 512
    img = Image.new("RGB", (S, S), (252, 252, 254))
    y, x = np.mgrid[0:S, 0:S].astype(np.float32)
    cx = cy = S * 0.5
    dx = (x - cx) / (S * 0.5)
    dy = (y - cy) / (S * 0.5)
    r = np.sqrt(dx * dx + dy * dy)
    ang = np.arctan2(dy, dx)

    arr = np.full((S, S, 3), [252.0, 251.0, 249.0], dtype=np.float32)

    # Soft subtle scleral shading toward outer rim
    rim_shade = np.clip((r - 0.52) / 0.48, 0.0, 1.0)
    arr[..., 0] -= rim_shade * 18.0
    arr[..., 1] -= rim_shade * 16.0
    arr[..., 2] -= rim_shade * 10.0

    # Iris (radius 0.0 .. 0.54): rich warm chestnut brown with subtle radial fibers & lower golden bounce
    iris_r = 0.54
    limbal = (r <= iris_r) & (r > iris_r - 0.065)
    iris = r <= iris_r - 0.065
    fibers = 0.5 + 0.5 * np.sin(ang * 42.0 + np.sin(ang * 11.0) * 1.5)
    lower_glow = np.clip((dy + 0.14) / 0.48, 0.0, 1.0)

    # Dark chestnut limbal ring
    arr[limbal] = [44.0, 22.0, 10.0]

    # Rich warm brown iris
    ir_r = 98.0 + lower_glow * 56.0 + fibers * 16.0
    ir_g = 52.0 + lower_glow * 34.0 + fibers * 10.0
    ir_b = 20.0 + lower_glow * 12.0 + fibers * 5.0
    arr[iris, 0] = ir_r[iris]
    arr[iris, 1] = ir_g[iris]
    arr[iris, 2] = ir_b[iris]

    # Deep jet-black pupil (radius 0.31)
    pupil = r <= 0.31
    arr[pupil] = [14.0, 10.0, 12.0]

    # Crisp Pixar catchlights!
    img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
    draw = ImageDraw.Draw(img)
    # Main upper-left catchlight
    draw.ellipse([cx - 102, cy - 108, cx - 24, cy - 30], fill=(255, 255, 255))
    # Secondary lower-right sparkle
    draw.ellipse([cx + 42, cy + 40, cx + 74, cy + 72], fill=(255, 254, 248))
    img = img.filter(ImageFilter.GaussianBlur(radius=0.6))
    img.save(os.path.join(OUT_DIR, "eyeball.png"))


def make_shell(key, col_light, col_mid, col_dark, num_str, num_stroke):
    """1024x1024 shell UV texture: U = along spiral (0=tip, 1=outer opening), V = around tube cross-section."""
    W, H = 1024, 1024
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    u = x / W
    v = y / H

    # Alternating warm curved radial bands across the spiral tube (like user's #7 golden-orange striped shell!)
    band_wave = np.sin((u * 26.0 + np.sin(v * math.tau) * 0.22) * math.tau)
    t_band = np.clip((band_wave + 0.15) * 1.45, -1.0, 1.0) * 0.5 + 0.5  # crisp smooth stripes

    # Blend col_mid <-> col_light for bold alternating bands
    c_l = np.array(col_light, dtype=np.float32)
    c_m = np.array(col_mid, dtype=np.float32)
    c_d = np.array(col_dark, dtype=np.float32)
    arr = c_m * (1.0 - t_band[..., None]) + c_l * t_band[..., None]

    # Subtle glossy highlight along outer crest (v ~ 0.0 / 1.0) & darker warm suture shadow near inner seam (v ~ 0.5)
    seam = np.exp(-((v - 0.5) / 0.16) ** 2)
    arr = arr * (1.0 - seam[..., None] * 0.55) + c_d * (seam[..., None] * 0.55)

    # Richer deeper warmth near inner spiral core (low u)
    core_ao = np.clip((0.32 - u) / 0.32, 0.0, 1.0) * 0.28
    arr = arr * (1.0 - core_ao[..., None]) + c_d * core_ao[..., None]

    # Subtle longitudinal growth striations for semi-realistic organic richness
    fine = (np.sin(u * 210.0 * math.tau) * 0.5 + 0.5) * 6.0 - 3.0
    arr += fine[..., None]

    img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
    draw = ImageDraw.Draw(img)

    # Paint crisp bold racing number on BOTH outer-upper flank (visible from rear-3/4 chase camera!)
    # and outer top crest (u ~ 0.78..0.88 where the largest outer coil sits!)
    # Note: In our helicospiral UV, v=0.0/1.0 is outer rim, v=0.25 is +X side, v=0.75 is -X side!
    for (ux, vy, sz) in [(0.82, 0.08, 128), (0.82, 0.92, 128), (0.76, 0.24, 108), (0.76, 0.76, 108)]:
        draw_outlined_number(draw, ux * W, vy * H, num_str, sz, fill=(255, 255, 255), stroke=num_stroke, stroke_w=10)

    img.save(os.path.join(OUT_DIR, f"shell_{key}.png"))


def make_chest_badge(key, bg_rgb, ring_rgb, num_str):
    """512x512 crisp circular winged racing emblem for jacket chest."""
    S = 512
    img = Image.new("RGBA", (S, S), (*bg_rgb, 255))
    draw = ImageDraw.Draw(img)
    cx = cy = S // 2
    # Little crisp white racing wings on sides
    for side in (-1, 1):
        for wy, wl in [(-44, 220), (-12, 200), (20, 175)]:
            pts = [
                (cx + side * 125, cy + wy - 14),
                (cx + side * wl, cy + wy - 18),
                (cx + side * (wl - 18), cy + wy + 12),
                (cx + side * 125, cy + wy + 10),
            ]
            draw.polygon(pts, fill=(255, 255, 255, 255), outline=(55, 28, 16, 255))
    # Outer golden ring + crisp white circle
    draw.ellipse([cx - 144, cy - 144, cx + 144, cy + 144], fill=(*ring_rgb, 255), outline=(55, 28, 16, 255), width=8)
    draw.ellipse([cx - 120, cy - 120, cx + 120, cy + 120], fill=(255, 255, 255, 255), outline=(55, 28, 16, 255), width=6)
    draw_outlined_number(draw, cx, cy - 4, num_str, 175, fill=(*ring_rgb, 255), stroke=(55, 28, 16, 255), stroke_w=9)
    img.convert("RGB").save(os.path.join(OUT_DIR, f"badge_{key}.png"))


def make_nose_livery(key, base_rgb, accent_rgb, stripe_rgb, num_str):
    """1024x1024 automotive kart nosecone & fairing livery: racing stripes + carbon lower edge + crisp # roundel!"""
    S = 1024
    img = Image.new("RGB", (S, S), base_rgb)
    draw = ImageDraw.Draw(img)

    # Crisp twin racing stripes down center (U = 0.5)
    draw.rectangle([S * 0.41, 0, S * 0.485, S], fill=stripe_rgb)
    draw.rectangle([S * 0.515, 0, S * 0.59, S], fill=stripe_rgb)

    # Thin accent pinstripes flanking center stripes
    draw.rectangle([S * 0.382, 0, S * 0.398, S], fill=accent_rgb)
    draw.rectangle([S * 0.602, 0, S * 0.618, S], fill=accent_rgb)

    # Subtle side sponsor accent chevrons
    for side in (-1, 1):
        cx = S * 0.5 + side * S * 0.34
        draw.polygon([(cx - 45, 180), (cx + 45, 180), (cx + 25, 860), (cx - 65, 860)], fill=accent_rgb)

    # Crisp circular white racing roundel right on top of the nose fairing (center U=0.5, V=0.48)
    rx, ry = S * 0.5, S * 0.48
    rad = 152
    draw.ellipse([rx - rad - 12, ry - rad - 12, rx + rad + 12, ry + rad + 12], fill=(22, 24, 30))
    draw.ellipse([rx - rad, ry - rad, rx + rad, ry + rad], fill=(250, 250, 252))
    draw_outlined_number(draw, rx, ry - 4, num_str, 210, fill=(20, 22, 28), stroke=(250, 250, 252), stroke_w=2)

    img.save(os.path.join(OUT_DIR, f"nose_{key}.png"))


def make_tire_textures():
    """1024x512 semi-realistic racing tire: U = across profile (0=left sidewall, 0.5=tread center, 1=right sidewall), V = around wheel."""
    W, H = 1024, 512
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    u = x / W  # across tire width
    v = y / H  # around circumference

    # Matte charcoal rubber base (#1E2126)
    alb = np.full((H, W, 3), [32.0, 35.0, 40.0], dtype=np.float32)
    rough = np.full((H, W), 218.0, dtype=np.float32)

    # Subtle rubber grain
    rng = np.random.default_rng(77)
    noise = rng.normal(0.0, 3.0, (H, W)).astype(np.float32)
    alb += noise[..., None]

    # Tread region (0.24 < u < 0.76): 2 longitudinal rain channels + angled semi-slick V-sipes!
    in_tread = (u > 0.24) & (u < 0.76)
    ch1 = np.abs(u - 0.41) < 0.018
    ch2 = np.abs(u - 0.59) < 0.018
    # Angled diagonal tread grooves (16 around circumference)
    sipe_phase = (v * 16.0 + np.abs(u - 0.5) * 3.2) % 1.0
    sipes = in_tread & (sipe_phase < 0.14) & (np.abs(u - 0.5) > 0.04)
    grooves = (ch1 | ch2 | sipes) & in_tread
    alb[grooves] = [14.0, 16.0, 19.0]
    rough[grooves] = 248.0

    # Subtle sidewall sport pinstripe ring (red-orange / white racing stripe around sidewall!)
    stripe_l = (u > 0.105) & (u < 0.135)
    stripe_r = (u > 0.865) & (u < 0.895)
    # Dashed racing tire lettering feel on sidewall
    dash = ((v * 6.0) % 1.0) < 0.58
    sw_ring = (stripe_l | stripe_r) & dash
    alb[sw_ring] = [235.0, 238.0, 242.0]
    rough[sw_ring] = 170.0

    Image.fromarray(np.clip(alb, 0, 255).astype(np.uint8)).save(os.path.join(OUT_DIR, "tire_albedo.png"))
    Image.fromarray(np.clip(rough, 0, 255).astype(np.uint8)).save(os.path.join(OUT_DIR, "tire_rough.png"))


def main():
    make_eyeball()
    make_tire_textures()

    # 1. Turbo (#7) — exact match to user's uploaded Bekicot #7!
    make_shell("turbo", (248, 200, 68), (222, 124, 34), (118, 52, 14), "7", (72, 34, 12))
    make_chest_badge("turbo", (215, 36, 36), (245, 178, 28), "7")
    make_nose_livery("turbo", (212, 30, 32), (245, 176, 26), (248, 248, 250), "7")

    # 2. Cangkang Besi (#8) — forged gunmetal steel & blazing orange
    make_shell("besi", (156, 168, 184), (92, 104, 120), (38, 44, 54), "8", (28, 32, 40))
    make_chest_badge("besi", (56, 66, 80), (244, 126, 24), "8")
    make_nose_livery("besi", (52, 62, 76), (244, 124, 24), (224, 230, 238), "8")

    # 3. Siput Hantu (#3) — royal mystic violet & glowing lavender
    make_shell("hantu", (204, 138, 255), (124, 56, 214), (52, 18, 104), "3", (36, 12, 74))
    make_chest_badge("hantu", (88, 36, 168), (196, 144, 255), "3")
    make_nose_livery("hantu", (84, 34, 164), (196, 136, 255), (242, 236, 255), "3")

    # 4. Gesit (#1) — electric cobalt blue & tropical turquoise/gold
    make_shell("gesit", (94, 224, 214), (26, 148, 162), (12, 68, 82), "1", (14, 52, 64))
    make_chest_badge("gesit", (28, 92, 214), (250, 188, 28), "1")
    make_nose_livery("gesit", (24, 86, 212), (250, 166, 24), (248, 250, 254), "1")

    for fn in sorted(os.listdir(OUT_DIR)):
        p = os.path.join(OUT_DIR, fn)
        print(f"  {fn}: {os.path.getsize(p)/1024:.1f} KB")


if __name__ == "__main__":
    main()
