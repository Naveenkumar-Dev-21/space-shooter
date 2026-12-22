"""Asset loading and caching: images, animation frames, fonts, glow and tinted particle textures."""
import os
import math
import pygame
import numpy as np

from .config import ASSETS

_images = {}
_scaled = {}
_fonts = {}
_glows = {}
_tinted = {}
_white = {}
_rot = {}


def path(*parts):
    return os.path.join(ASSETS, *parts)


def image(rel, scale=None):
    """Load an image relative to assets/sprites (or assets/ if it starts with ui/ or backgrounds/)."""
    key = (rel, scale)
    if key in _scaled:
        return _scaled[key]
    if rel not in _images:
        base = ASSETS if rel.split("/")[0] in ("ui", "backgrounds") else os.path.join(ASSETS, "sprites")
        p = os.path.join(base, rel)
        if not p.endswith(".png"):
            p += ".png"
        _images[rel] = pygame.image.load(p).convert_alpha()
    img = _images[rel]
    if scale is not None and scale != 1:
        if isinstance(scale, tuple):
            size = scale
        else:
            size = (max(1, round(img.get_width() * scale)), max(1, round(img.get_height() * scale)))
        img = pygame.transform.smoothscale(img, size)
    _scaled[key] = img
    return img


def fit(rel, size):
    """Image scaled so its largest side equals size."""
    img = image(rel)
    k = size / max(img.get_size())
    return image(rel, k)


def frames(prefix, count, scale=None, start=0):
    return [image(f"{prefix}{i:02d}", scale) for i in range(start, start + count)]


def font(name, size):
    key = (name, size)
    if key not in _fonts:
        files = {"title": "Orbitron.ttf", "ui": "Kenney_Future.ttf", "narrow": "Kenney_Future_Narrow.ttf"}
        f = pygame.font.Font(path("fonts", files[name]), size)
        if name == "title":
            try:
                f.set_variation_by_name("Black") if hasattr(f, "set_variation_by_name") else None
            except Exception:
                pass
        _fonts[key] = f
    return _fonts[key]


def white_of(surf):
    """Cached white silhouette for hit flashes."""
    k = id(surf)
    w = _white.get(k)
    if w is None or w[0] is not surf:
        m = pygame.mask.from_surface(surf, 20)
        sil = m.to_surface(setcolor=(255, 255, 255, 255), unsetcolor=(0, 0, 0, 0)).convert_alpha()
        _white[k] = (surf, sil)
        return sil
    return w[1]


_soft = {}


def soft_white(img, alpha=95):
    """Translucent white silhouette: a hit flash that does not hide the sprite (used for big bosses)."""
    k = (id(img), alpha)
    v = _soft.get(k)
    if v is None or v[0] is not img:
        if len(_soft) > 3000:
            _soft.clear()
        w = white_of(img).copy()
        w.set_alpha(alpha)
        v = _soft[k] = (img, w)
    return v[1]


def rotated(surf, angle, step=3):
    """Rotation cache quantized to `step` degrees."""
    a = int(round(angle / step)) * step % 360
    if a == 0:
        return surf
    k = (id(surf), a)
    r = _rot.get(k)
    if r is None or r[0] is not surf:
        if len(_rot) > 6000:
            _rot.clear()
        img = pygame.transform.rotozoom(surf, a, 1.0)
        _rot[k] = (surf, img)
        return img
    return r[1]


def _radial(radius, falloff=2.2):
    size = radius * 2
    y, x = np.mgrid[0:size, 0:size].astype(np.float32)
    d = np.sqrt((x - radius + 0.5) ** 2 + (y - radius + 0.5) ** 2) / radius
    v = np.clip(1.0 - d, 0, 1) ** falloff
    return v


def glow(color, radius, intensity=1.0, falloff=2.2):
    """Additive radial glow texture (RGB on black). Blit with BLEND_ADD."""
    radius = max(2, int(radius))
    c = (int(color[0]), int(color[1]), int(color[2]))
    key = (c, radius, round(intensity, 2), falloff)
    g = _glows.get(key)
    if g is None:
        v = _radial(radius, falloff) * intensity
        arr = np.zeros((radius * 2, radius * 2, 3), np.float32)
        for i in range(3):
            arr[..., i] = v * c[i]
        surf = pygame.surfarray.make_surface(np.clip(arr, 0, 255).astype(np.uint8).swapaxes(0, 1))
        g = surf.convert()
        _glows[key] = g
    return g


def tinted(rel, color, size):
    """Grayscale-on-black particle texture tinted to color at a given pixel size (for BLEND_ADD)."""
    size = max(2, int(size) // 2 * 2)
    c = (int(color[0]) // 8 * 8, int(color[1]) // 8 * 8, int(color[2]) // 8 * 8)
    key = (rel, c, size)
    t = _tinted.get(key)
    if t is None:
        if len(_tinted) > 4000:
            _tinted.clear()
        base = image(rel, (size, size)).convert()
        t = base.copy()
        t.fill(c, special_flags=pygame.BLEND_RGB_MULT)
        _tinted[key] = t
    return t


def tint_sprite(surf, color, amount=0.5):
    """Return a copy of a sprite tinted towards color (keeps alpha)."""
    s = surf.copy()
    over = pygame.Surface(s.get_size(), pygame.SRCALPHA)
    over.fill((*color, int(255 * amount)))
    mask = pygame.mask.from_surface(s).to_surface(setcolor=(255, 255, 255, 255), unsetcolor=(0, 0, 0, 0))
    over.blit(mask, (0, 0), special_flags=pygame.BLEND_RGBA_MULT)
    s.blit(over, (0, 0))
    return s


def darken(surf, factor):
    s = surf.copy()
    v = int(255 * factor)
    s.fill((v, v, v, 255), special_flags=pygame.BLEND_RGBA_MULT)
    return s


def vignette(w, h, strength=0.75):
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    nx = (x / w - 0.5) * 2
    ny = (y / h - 0.5) * 2
    d = np.sqrt(nx * nx * 0.8 + ny * ny)
    a = np.clip((d - 0.55) / 0.9, 0, 1) ** 1.6 * 255 * strength
    surf = pygame.Surface((w, h), pygame.SRCALPHA)
    alpha = pygame.surfarray.pixels_alpha(surf)
    alpha[:] = a.T.astype(np.uint8)
    del alpha
    return surf


def ring(radius, width, color):
    s = pygame.Surface((radius * 2 + 4, radius * 2 + 4))
    pygame.draw.circle(s, color, (radius + 2, radius + 2), radius, width)
    return s


def orb(color, radius):
    """Enemy bullet: bright white core inside colored glow, drawn additively."""
    key = ("orb", tuple(color), radius)
    o = _glows.get(key)
    if o is None:
        size = radius * 4
        o = pygame.Surface((size, size))
        g = glow(color, radius * 2, 1.0, 1.6)
        o.blit(g, (0, 0))
        pygame.draw.circle(o, color, (size // 2, size // 2), radius)
        pygame.draw.circle(o, (255, 255, 255), (size // 2, size // 2), max(1, int(radius * 0.6)))
        _glows[key] = o
    return o


def angle_to(dx, dy):
    """Angle in degrees for pygame rotation so a sprite pointing UP faces direction (dx,dy)."""
    return -math.degrees(math.atan2(dx, -dy))
