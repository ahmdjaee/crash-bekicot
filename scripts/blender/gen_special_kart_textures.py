"""Generate crisp 1024x1024 semi-realistic studio nosecone liveries for the 2 Special Vehicles:
  - nose_naga.png  : Naga Emas V8 (obsidian carbon-weave, 24K brushed gold dragon stripes, crisp ★ 99 crest)
  - nose_roket.png : Nova Jet X   (aerospace pearl-titanium panels, cobalt & electric-cyan chevrons, X-01 badge)

Pure Python + Pillow (no numpy dependency).
UV convention (matches build_aaa_karts.py & build_special_karts.py):
  - U = 0.0 -> viewer's left (+X), U = 1.0 -> viewer's right (-X)
  - V = 1.0 (PIL top y=0) -> rear cowl, V = 0.0 (PIL bottom y=S) -> front nose tip
  So text drawn upright in PIL reads 100% upright & left-to-right from the front!
"""
import math
import os
from PIL import Image, ImageDraw, ImageFont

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


def draw_centered_text(draw, cx, cy, text, size, fill, stroke=None, stroke_w=0):
    font = get_font(size)
    bbox = draw.textbbox((0, 0), text, font=font, stroke_width=stroke_w)
    tw = bbox[2] - bbox[0]
    th = bbox[3] - bbox[1]
    x = cx - tw / 2 - bbox[0]
    y = cy - th / 2 - bbox[1]
    if stroke is not None and stroke_w > 0:
        draw.text((x, y), text, font=font, fill=fill, stroke_width=stroke_w, stroke_fill=stroke)
    else:
        draw.text((x, y), text, font=font, fill=fill)


def draw_star(draw, cx, cy, r_outer, r_inner, fill, outline=None):
    pts = []
    for i in range(10):
        ang = -math.pi / 2 + i * (math.pi / 5)
        r = r_outer if i % 2 == 0 else r_inner
        pts.append((cx + math.cos(ang) * r, cy + math.sin(ang) * r))
    draw.polygon(pts, fill=fill, outline=outline)


def make_nose_naga():
    """Obsidian forged carbon-weave hypercar nose with 24K brushed gold racing stripes, crimson-gold pinstripes & ★ 99."""
    S = 1024
    img = Image.new("RGB", (S, S), (18, 20, 26))
    draw = ImageDraw.Draw(img)

    # Subtle realistic diagonal carbon-fiber twill weave across entire hood
    step = 14
    for y in range(0, S, step):
        for x in range(0, S, step):
            phase = ((x // step) + (y // step)) % 4
            if phase == 0:
                col = (26, 29, 37)
            elif phase == 1:
                col = (21, 24, 31)
            elif phase == 2:
                col = (15, 17, 23)
            else:
                col = (23, 26, 34)
            draw.rectangle([x, y, x + step - 1, y + step - 1], fill=col)

    # Metallic 24K gold center twin racing stripes with subtle vertical sheen gradient
    for x0, x1 in [(int(S * 0.415), int(S * 0.482)), (int(S * 0.518), int(S * 0.585))]:
        w = x1 - x0
        for dx in range(w):
            t = dx / max(1, w - 1)
            sheen = math.sin(t * math.pi)
            r = int(202 + 50 * sheen)
            g = int(148 + 64 * sheen)
            b = int(28 + 38 * sheen)
            draw.line([(x0 + dx, 0), (x0 + dx, S)], fill=(r, g, b))

    # Fiery crimson & bright gold flanking pinstripes
    for px0, px1, col in [
        (int(S * 0.394), int(S * 0.406), (205, 32, 24)),
        (int(S * 0.594), int(S * 0.606), (205, 32, 24)),
        (int(S * 0.378), int(S * 0.386), (244, 198, 66)),
        (int(S * 0.614), int(S * 0.622), (244, 198, 66)),
    ]:
        draw.rectangle([px0, 0, px1, S], fill=col)

    # Crisp subtle hood panel seam lines cleanly INSIDE flank accents (zero overlap!)
    for side in (-1, 1):
        lx = int(S * (0.5 + side * 0.21))
        draw.line([(lx, 60), (lx + side * 16, 940)], fill=(10, 11, 15), width=4)
        draw.line([(lx + side * 4, 60), (lx + side * 20, 940)], fill=(48, 52, 64), width=2)

    # Swept sculpted metallic gold dragon-scale / fang flank accents on both sides
    for side in (-1, 1):
        cx = S * 0.5 + side * S * 0.325
        for k in range(3):
            y0 = 150 + k * 215
            pts = [
                (cx - side * 26, y0),
                (cx + side * 66, y0 + 55),
                (cx + side * 44, y0 + 148),
                (cx - side * 46, y0 + 92),
            ]
            draw.polygon(pts, fill=(224, 170, 42))
            inner = [
                (cx - side * 14, y0 + 22),
                (cx + side * 48, y0 + 62),
                (cx + side * 32, y0 + 122),
                (cx - side * 30, y0 + 82),
            ]
            draw.polygon(inner, fill=(168, 26, 20))

    # Prestigious Obsidian & 24K Gold Racing Crest Roundel centered on the upper nose (U=0.5, V=0.47)
    rx, ry = S * 0.5, S * 0.51
    rad = 158
    draw.ellipse([rx - rad - 18, ry - rad - 18, rx + rad + 18, ry + rad + 18], fill=(246, 196, 62))
    draw.ellipse([rx - rad - 8, ry - rad - 8, rx + rad + 8, ry + rad + 8], fill=(165, 24, 18))
    draw.ellipse([rx - rad, ry - rad, rx + rad, ry + rad], fill=(16, 18, 24))
    # Inner filigree ring
    draw.ellipse([rx - rad + 14, ry - rad + 14, rx + rad - 14, ry + rad - 14], outline=(232, 178, 48), width=4)
    # Little gold star crowning 99
    draw_star(draw, rx, ry - 104, 24, 10, fill=(252, 212, 82))
    # Bold crisp gold 99
    draw_centered_text(draw, rx, ry + 14, "99", 172, fill=(252, 214, 88), stroke=(64, 34, 8), stroke_w=6)

    out_path = os.path.join(OUT_DIR, "nose_naga.png")
    img.save(out_path)
    print(f"Saved {out_path} ({os.path.getsize(out_path)/1024:.1f} KB)")


def make_nose_roket():
    """Aerospace pearl-titanium fuselage nose with cobalt/carbon striping, rivets, cyan chevrons & X-01 stencil."""
    S = 1024
    img = Image.new("RGB", (S, S), (228, 236, 246))
    draw = ImageDraw.Draw(img)

    # Subtle brushed aerospace titanium longitudinal sheen
    for x in range(0, S, 4):
        t = abs((x / S) - 0.5) * 2.0
        v = int(238 - 28 * (t ** 1.4) + ((x // 4) % 2) * 3)
        draw.rectangle([x, 0, x + 3, S], fill=(max(185, v - 8), max(195, v - 2), min(252, v + 6)))

    # Deep aerospace navy-cobalt center fuselage spine + glowing cyan flanking rails
    draw.rectangle([int(S * 0.365), 0, int(S * 0.635), S], fill=(20, 42, 88))
    draw.rectangle([int(S * 0.425), 0, int(S * 0.575), S], fill=(14, 24, 48))
    # Electric cyan plasma edge stripes
    draw.rectangle([int(S * 0.342), 0, int(S * 0.362), S], fill=(18, 218, 248))
    draw.rectangle([int(S * 0.638), 0, int(S * 0.658), S], fill=(18, 218, 248))

    # Forward-pointing supersonic aerospace chevrons on outer flanks
    for side in (-1, 1):
        for k, y0 in enumerate((190, 420, 650)):
            cx = S * 0.5 + side * S * 0.28
            col = (18, 218, 248) if k == 1 else (24, 72, 168)
            pts = [
                (cx - side * 42, y0),
                (cx + side * 74, y0 + 78),
                (cx + side * 74, y0 + 132),
                (cx - side * 42, y0 + 54),
            ]
            draw.polygon(pts, fill=col)

    # Precision aerospace fuselage panel seams & titanium flush rivets
    for py in (140, 340, 740, 890):
        draw.line([(40, py), (S - 40, py)], fill=(128, 142, 162), width=3)
        draw.line([(40, py + 3), (S - 40, py + 3)], fill=(246, 250, 255), width=2)
    for side in (-1, 1):
        sx = int(S * (0.5 + side * 0.22))
        draw.line([(sx, 0), (sx, S)], fill=(116, 132, 154), width=3)
        for ry in range(70, S - 40, 58):
            draw.ellipse([sx - 4, ry - 4, sx + 4, ry + 4], fill=(140, 156, 178), outline=(92, 106, 126))

    # Futuristic Hexagonal/Chamfered Aerospace Emblem with crisp X-01 designation
    cx, cy = S * 0.5, S * 0.50
    w_box, h_box, ch = 178, 128, 34
    hex_out = [
        (cx - w_box + ch, cy - h_box), (cx + w_box - ch, cy - h_box),
        (cx + w_box, cy - h_box + ch), (cx + w_box, cy + h_box - ch),
        (cx + w_box - ch, cy + h_box), (cx - w_box + ch, cy + h_box),
        (cx - w_box, cy + h_box - ch), (cx - w_box, cy - h_box + ch),
    ]
    draw.polygon(hex_out, fill=(18, 220, 250))
    pad = 12
    hex_in = [
        (cx - w_box + ch + pad * 0.6, cy - h_box + pad), (cx + w_box - ch - pad * 0.6, cy - h_box + pad),
        (cx + w_box - pad, cy - h_box + ch + pad * 0.6), (cx + w_box - pad, cy + h_box - ch - pad * 0.6),
        (cx + w_box - ch - pad * 0.6, cy + h_box - pad), (cx - w_box + ch + pad * 0.6, cy + h_box - pad),
        (cx - w_box + pad, cy + h_box - ch - pad * 0.6), (cx - w_box + pad, cy - h_box + ch + pad * 0.6),
    ]
    draw.polygon(hex_in, fill=(12, 22, 46))
    draw_centered_text(draw, cx, cy - 68, "★ NOVA JET ★", 26, fill=(104, 232, 255))
    draw_centered_text(draw, cx, cy + 16, "X-01", 118, fill=(244, 250, 255), stroke=(12, 148, 208), stroke_w=5)

    out_path = os.path.join(OUT_DIR, "nose_roket.png")
    img.save(out_path)
    print(f"Saved {out_path} ({os.path.getsize(out_path)/1024:.1f} KB)")


if __name__ == "__main__":
    make_nose_naga()
    make_nose_roket()
