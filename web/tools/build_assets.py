"""Build web assets for HELIX VANGUARD: WHITEOUT from the desktop game's curated asset folder.

  - packs every sprite into 2048x2048 texture-atlas pages (Phaser "multiatlas" JSON)
  - generates portrait (720x1280), vertically tileable nebula backgrounds, incl. the WHITEOUT frost theme
  - converts all sounds and music to MP3 (plays on iOS Safari, Android and desktop)
  - copies fonts

Run from the repo root with the desktop game's venv:  .venv/bin/python web/tools/build_assets.py
"""
import json
import os
import shutil
import subprocess
import sys

import numpy as np
os.environ.setdefault("SDL_VIDEODRIVER", "dummy")
import pygame

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SRC = os.path.join(ROOT, "assets")
OUT = os.path.join(ROOT, "web", "public", "assets")
# atlas pages and music are served from the RUN CDN (only public/cdn-assets is uploaded there)
CDN = os.path.join(ROOT, "web", "public", "cdn-assets")
PAGE = 2048
PAD = 2

# sprites that are only big decorations get downscaled inside the atlas
DOWNSCALE = {"environment/planets/": 0.75}


def collect_sprites():
    items = []
    for base in ("sprites", "ui"):
        for root, _, files in os.walk(os.path.join(SRC, base)):
            for f in sorted(files):
                if not f.endswith(".png"):
                    continue
                full = os.path.join(root, f)
                rel = os.path.relpath(full, os.path.join(SRC, "sprites" if base == "sprites" else ""))
                key = rel[:-4].replace(os.sep, "/")
                items.append((key, full))
    return items


def pack(items):
    """Shelf packer: tallest first, rows left-to-right, new page when full."""
    imgs = []
    for key, path in items:
        img = pygame.image.load(path)
        for prefix, k in DOWNSCALE.items():
            if key.startswith(prefix):
                img = pygame.transform.smoothscale(img, (int(img.get_width() * k), int(img.get_height() * k)))
        imgs.append((key, img))
    imgs.sort(key=lambda t: (-t[1].get_height(), -t[1].get_width()))
    pages = []

    def new_page():
        surf = pygame.Surface((PAGE, PAGE), pygame.SRCALPHA)
        surf.fill((0, 0, 0, 0))
        pages.append({"surf": surf, "frames": {}, "x": PAD, "y": PAD, "row_h": 0})
        return pages[-1]

    page = new_page()
    for key, img in imgs:
        w, h = img.get_size()
        placed = False
        for pg in pages:
            if pg["x"] + w + PAD > PAGE:
                pg["x"] = PAD
                pg["y"] += pg["row_h"] + PAD
                pg["row_h"] = 0
            if pg["y"] + h + PAD <= PAGE:
                page = pg
                placed = True
                break
        if not placed:
            page = new_page()
        x, y = page["x"], page["y"]
        page["surf"].blit(img, (x, y))
        page["frames"][key] = {"frame": {"x": x, "y": y, "w": w, "h": h}, "rotated": False, "trimmed": False,
                               "spriteSourceSize": {"x": 0, "y": 0, "w": w, "h": h},
                               "sourceSize": {"w": w, "h": h}}
        page["x"] += w + PAD
        page["row_h"] = max(page["row_h"], h)
    textures = []
    for i, pg in enumerate(pages):
        name = f"atlas{i}.png"
        os.makedirs(os.path.join(CDN, "atlas"), exist_ok=True)
        pygame.image.save(pg["surf"], os.path.join(CDN, "atlas", name))
        frames = [dict(filename=k, **v) for k, v in pg["frames"].items()]
        textures.append({"image": name, "format": "RGBA8888", "size": {"w": PAGE, "h": PAGE}, "scale": 1,
                         "frames": frames})
    with open(os.path.join(OUT, "atlas", "atlas.json"), "w") as f:
        json.dump({"textures": textures, "meta": {"app": "helix build_assets.py", "version": "1"}}, f)
    return sum(len(p["frames"]) for p in pages), len(pages)


# ---- nebula -----------------------------------------------------------------------------
THEMES = {
    # base, color A, color B, accent
    "helix": ((4, 6, 20), (120, 40, 200), (20, 150, 215), (255, 120, 40)),
    "ember": ((10, 4, 14), (190, 40, 80), (235, 120, 40), (120, 60, 230)),
    "abyss": ((2, 8, 18), (20, 150, 160), (40, 70, 220), (230, 60, 200)),
    "crimson": ((10, 2, 8), (160, 20, 60), (90, 30, 180), (255, 90, 40)),
    "frost": ((8, 14, 30), (110, 170, 240), (200, 225, 255), (90, 255, 200)),
    "aurora": ((4, 10, 22), (40, 200, 170), (120, 90, 255), (180, 255, 140)),
    "olympus": ((10, 10, 24), (230, 190, 110), (120, 160, 240), (255, 240, 200)),
    "tide": ((2, 12, 22), (30, 150, 190), (20, 90, 170), (120, 255, 230)),
    "underworld": ((6, 2, 12), (110, 40, 170), (30, 120, 80), (200, 80, 255)),
}


def fbm(w, h, rng, octaves, base):
    out = np.zeros((h, w), np.float32)
    amp = total = 0.0
    amp = 1.0
    ys = np.arange(h, dtype=np.float32)
    xs = np.arange(w, dtype=np.float32)
    for o in range(octaves):
        gx, gy = base * 2 ** o, base * 2 * 2 ** o
        grid = rng.random((gy, gx)).astype(np.float32)
        fx, fy = xs * gx / w, ys * gy / h
        x0, y0 = fx.astype(int) % gx, fy.astype(int) % gy
        x1, y1 = (x0 + 1) % gx, (y0 + 1) % gy
        tx, ty = fx - np.floor(fx), fy - np.floor(fy)
        tx, ty = tx * tx * (3 - 2 * tx), ty * ty * (3 - 2 * ty)
        a, b, c, d = grid[y0][:, x0], grid[y0][:, x1], grid[y1][:, x0], grid[y1][:, x1]
        top = a + (b - a) * tx[None, :]
        bot = c + (d - c) * tx[None, :]
        out += (top + (bot - top) * ty[:, None]) * amp
        total += amp
        amp *= 0.5
    return out / total


def nebula(theme, seed, w=360, h=640):
    rng = np.random.default_rng(seed)
    base, ca, cb, acc = (np.array(c, np.float32) for c in THEMES[theme])
    dens = fbm(w, h, rng, 7, 2)
    hue = fbm(w, h, rng, 4, 2)
    acc_n = fbm(w, h, rng, 5, 3)
    dust = fbm(w, h, rng, 6, 4)
    d = np.clip((dens - 0.33) / 0.42, 0, 1) ** 1.5
    hh = np.clip((hue - 0.3) / 0.4, 0, 1)[..., None]
    col = ca * (1 - hh) + cb * hh
    a = np.clip((acc_n - 0.6) / 0.2, 0, 1) ** 2 * d
    lanes = np.clip((dust - 0.45) / 0.25, 0, 1)
    strength = 0.55 if theme in ("frost",) else 0.8
    img = base + col * (d * strength)[..., None] + acc * (a * 0.6)[..., None]
    img *= (1 - 0.6 * lanes * d)[..., None]
    n = 700
    sy, sx = rng.integers(0, h, n), rng.integers(0, w, n)
    img[sy, sx] += rng.uniform(40, 140, n)[:, None]
    img = np.clip(img, 0, 255).astype(np.uint8)
    surf = pygame.surfarray.make_surface(img.swapaxes(0, 1))
    return pygame.transform.smoothscale(surf, (w * 2, h * 2))


def build_backgrounds():
    os.makedirs(os.path.join(OUT, "bg"), exist_ok=True)
    for theme in THEMES:
        surf = nebula(theme, 7)
        path = os.path.join(OUT, "bg", f"{theme}.jpg")
        pygame.image.save(surf, path)
    return len(THEMES)


# ---- audio -------------------------------------------------------------------------------
def build_audio():
    n = 0
    for sub, rate, ch in (("music", "112k", 2), ("sfx", "80k", 1), ("sfx/voice", "64k", 1)):
        src = os.path.join(SRC, "audio", sub)
        dst = os.path.join(CDN, "music") if sub == "music" else os.path.join(OUT, "audio", sub)
        os.makedirs(dst, exist_ok=True)
        for f in sorted(os.listdir(src)):
            if not f.endswith(".ogg"):
                continue
            out = os.path.join(dst, f[:-4] + ".mp3")
            if os.path.exists(out) and os.path.getmtime(out) >= os.path.getmtime(os.path.join(src, f)):
                n += 1
                continue
            subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", os.path.join(src, f), "-ac", str(ch),
                            "-b:a", rate, out], check=True)
            n += 1
    return n


def main():
    pygame.init()
    pygame.display.set_mode((1, 1))
    os.makedirs(os.path.join(OUT, "atlas"), exist_ok=True)
    frames, pages = pack(collect_sprites())
    print(f"atlas: {frames} frames on {pages} page(s)  (pages are 32-bit: quantize them to 256 colours before deploying)")
    print(f"backgrounds: {build_backgrounds()}")
    print(f"audio files: {build_audio()}")
    fdst = os.path.join(OUT, "fonts")
    os.makedirs(fdst, exist_ok=True)
    for f in os.listdir(os.path.join(SRC, "fonts")):
        if f.endswith(".ttf"):
            shutil.copy(os.path.join(SRC, "fonts", f), fdst)
    print("fonts:", sorted(os.listdir(fdst)))


if __name__ == "__main__":
    sys.exit(main())
