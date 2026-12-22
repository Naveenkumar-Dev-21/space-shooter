"""Layered parallax space background: procedural tileable nebula, star layers, planets, debris, speed streaks."""
import os
import math
import random
import numpy as np
import pygame

from . import assets as A
from .config import WIDTH, HEIGHT, user_data_dir

THEMES = {
    # base, color A, color B, accent
    "helix": ((4, 6, 20), (120, 40, 200), (20, 150, 215), (255, 120, 40)),
    "ember": ((10, 4, 14), (190, 40, 80), (235, 120, 40), (120, 60, 230)),
    "abyss": ((2, 8, 18), (20, 150, 160), (40, 70, 220), (230, 60, 200)),
    "crimson": ((10, 2, 8), (160, 20, 60), (90, 30, 180), (255, 90, 40)),
}
NEB_W, NEB_H = 640, 720   # generated at half res, upscaled 2x -> 1280x1440 (tiles vertically)


def _fbm(w, h, rng, octaves=6, base=3):
    out = np.zeros((h, w), np.float32)
    amp, total = 1.0, 0.0
    ys = np.arange(h, dtype=np.float32)
    xs = np.arange(w, dtype=np.float32)
    for o in range(octaves):
        gx, gy = base * 2 ** o, base * 2 * 2 ** o
        grid = rng.random((gy, gx)).astype(np.float32)
        fx = xs * gx / w
        fy = ys * gy / h
        x0 = fx.astype(int) % gx
        y0 = fy.astype(int) % gy
        x1 = (x0 + 1) % gx
        y1 = (y0 + 1) % gy
        tx = fx - np.floor(fx)
        ty = fy - np.floor(fy)
        tx = tx * tx * (3 - 2 * tx)
        ty = ty * ty * (3 - 2 * ty)
        a = grid[y0][:, x0]
        b = grid[y0][:, x1]
        c = grid[y1][:, x0]
        d = grid[y1][:, x1]
        top = a + (b - a) * tx[None, :]
        bot = c + (d - c) * tx[None, :]
        out += (top + (bot - top) * ty[:, None]) * amp
        total += amp
        amp *= 0.5
    return out / total


def make_nebula(theme, seed):
    rng = np.random.default_rng(seed)
    base, ca, cb, acc = (np.array(c, np.float32) for c in THEMES[theme])
    dens = _fbm(NEB_W, NEB_H, rng, 7, 2)
    hue = _fbm(NEB_W, NEB_H, rng, 4, 2)
    acc_n = _fbm(NEB_W, NEB_H, rng, 5, 3)
    dust = _fbm(NEB_W, NEB_H, rng, 6, 4)
    d = np.clip((dens - 0.33) / 0.42, 0, 1) ** 1.5
    h = np.clip((hue - 0.3) / 0.4, 0, 1)[..., None]
    col = ca * (1 - h) + cb * h
    a = np.clip((acc_n - 0.6) / 0.2, 0, 1) ** 2 * d
    lanes = np.clip((dust - 0.45) / 0.25, 0, 1)
    img = base + col * (d * 0.8)[..., None] + acc * (a * 0.6)[..., None]
    img *= (1 - 0.6 * lanes * d)[..., None]
    # faint baked stars
    n = 900
    sy = rng.integers(0, NEB_H, n)
    sx = rng.integers(0, NEB_W, n)
    img[sy, sx] += rng.uniform(40, 140, n)[:, None]
    img = np.clip(img, 0, 255).astype(np.uint8)
    surf = pygame.surfarray.make_surface(img.swapaxes(0, 1))
    return pygame.transform.smoothscale(surf, (WIDTH, NEB_H * 2))


def nebula(theme, seed=7):
    """Cached nebula surface; stored as PNG in the user data dir after first generation."""
    cache = os.path.join(user_data_dir(), f"nebula_{theme}_{seed}_v3.png")
    try:
        if os.path.exists(cache):
            return pygame.image.load(cache).convert()
    except pygame.error:
        pass
    surf = make_nebula(theme, seed)
    try:
        pygame.image.save(surf, cache)
    except pygame.error:
        pass
    return surf.convert()


def _star_layer(n, rng, sizes, bright, h=HEIGHT):
    """Sparse star layer: crisp dots on a color-keyed surface (RLE-accelerated, cheap to blit)."""
    s = pygame.Surface((WIDTH, h))
    s.fill((0, 0, 0))
    for _ in range(n):
        x, y = rng.randrange(WIDTH), rng.randrange(h)
        b = rng.randint(*bright)
        tint = rng.choice([(1, 1, 1), (0.7, 0.85, 1), (1, 0.9, 0.75), (0.85, 0.75, 1)])
        c = tuple(max(1, int(b * t)) for t in tint)
        r = rng.choice(sizes)
        if r <= 1:
            s.set_at((x, y), c)
        else:
            dim = tuple(max(1, v // 3) for v in c)
            pygame.draw.line(s, dim, (x - r, y), (x + r, y))
            pygame.draw.line(s, dim, (x, y - r), (x, y + r))
            pygame.draw.circle(s, c, (x, y), max(1, r // 2))
    s.set_colorkey((0, 0, 0), pygame.RLEACCEL)
    return s.convert()


class Body:
    __slots__ = ("img", "x", "y", "speed", "angle", "spin", "halo")


class Background:
    def __init__(self, theme="helix"):
        rng = random.Random(42)
        self.layers = [
            [_star_layer(260, rng, [1], (60, 140)), 0.0, 18],
            [_star_layer(120, rng, [1, 1, 2], (110, 200)), 0.0, 42],
            [_star_layer(30, rng, [2, 3], (170, 255)), 0.0, 85],
        ]
        for layer in self.layers:
            layer[0].set_colorkey((0, 0, 0), pygame.RLEACCEL)
        # a handful of bright twinkling stars with glow halos, blitted individually
        self.bright = [[rng.uniform(0, WIDTH), rng.uniform(0, HEIGHT), rng.choice([(200, 220, 255), (255, 230, 200),
                        (220, 200, 255)]), rng.uniform(0, 6.28)] for _ in range(14)]
        self.theme = None
        self.neb = None
        self.neb_y = 0.0
        self.fade = None
        self.fade_t = 0
        self.set_theme(theme, instant=True)
        planets = [A.darken(A.image(f"environment/planets/planet{i:02d}"), 0.55) for i in range(10)]
        self.planet_imgs = planets
        self.silhouettes = [A.darken(A.image(f"environment/station/spaceStation_{n:03d}"), 0.35)
                            for n in (1, 2, 17, 20, 26, 28)]
        self.debris_imgs = [A.darken(A.image(f"environment/debris/spaceParts_{n:03d}"), 0.5) for n in (1, 5, 10, 20)]
        self.bodies = []
        self.body_timer = 2.0
        self.streaks = []
        self.speed = 1.0
        self.boost = 0.0
        self.time = 0
        self.add_planet(initial=True)

    def set_theme(self, theme, instant=False):
        if theme == self.theme:
            return
        seed = {"helix": 7, "ember": 11, "abyss": 23, "crimson": 31}.get(theme, 7)
        new = nebula(theme, seed)
        if instant or self.neb is None:
            self.neb = new
        else:
            self.fade = self.neb
            self.fade_t = 1.0
            self.neb = new
        self.theme = theme

    def add_planet(self, initial=False):
        b = Body()
        img = random.choice(self.planet_imgs)
        size = random.choice([140, 200, 260, 340])
        b.img = pygame.transform.smoothscale(img, (size, size))
        b.x = random.choice([random.uniform(-60, 300), random.uniform(WIDTH - 300, WIDTH + 60)])
        b.y = random.uniform(-100, 300) if initial else -size
        b.speed = 10 + size * 0.04
        b.angle, b.spin = 0, 0
        halo = pygame.Surface((int(size * 1.6), int(size * 1.6)))
        g = A.glow(THEMES[self.theme][2], int(size * 0.8), 0.35, 1.4)
        halo.blit(g, (0, 0))
        b.halo = halo
        self.bodies.append(b)

    def add_debris(self):
        b = Body()
        if random.random() < 0.4:
            src = random.choice(self.silhouettes)
            k = random.uniform(0.5, 0.9)
            b.speed = random.uniform(30, 50)
        else:
            src = random.choice(self.debris_imgs)
            k = random.uniform(0.5, 1.0)
            b.speed = random.uniform(60, 110)
        b.img = pygame.transform.smoothscale_by(src, k)
        b.x = random.uniform(0, WIDTH)
        b.y = -b.img.get_height()
        b.angle = random.uniform(0, 360)
        b.spin = random.uniform(-15, 15) or 1
        b.halo = None
        self.bodies.append(b)

    def update(self, dt):
        self.time += dt
        mult = self.speed * (1 + self.boost * 3)
        self.neb_y = (self.neb_y + 10 * mult * dt) % self.neb.get_height()
        for layer in self.layers:
            layer[1] = (layer[1] + layer[2] * mult * dt) % HEIGHT
        for st in self.bright:
            st[1] += 60 * mult * dt
            if st[1] > HEIGHT + 12:
                st[1] = -12
                st[0] = random.uniform(0, WIDTH)
        for b in self.bodies:
            b.y += b.speed * mult * dt
            b.angle += b.spin * dt
        self.bodies = [b for b in self.bodies if b.y < HEIGHT + 400]
        self.body_timer -= dt
        if self.body_timer <= 0:
            if random.random() < 0.3 and sum(1 for b in self.bodies if b.spin == 0) == 0:
                self.add_planet()
            else:
                self.add_debris()
            self.body_timer = random.uniform(6, 12)
        if self.fade:
            self.fade_t -= dt * 0.5
            if self.fade_t <= 0:
                self.fade = None
        # streaks (speed lines)
        rate = 3 + self.boost * 60
        if random.random() < rate * dt:
            self.streaks.append([random.uniform(0, WIDTH), -80, random.uniform(500, 900), random.uniform(40, 120)])
        for s in self.streaks:
            s[1] += s[2] * mult * dt
        self.streaks = [s for s in self.streaks if s[1] < HEIGHT + 150]
        self.boost = max(0.0, self.boost - dt * 2)

    def _blit_scroll(self, surf, img, y, special=0):
        h = img.get_height()
        y = int(y) % h
        surf.blit(img, (0, y - h), special_flags=special)
        if y < HEIGHT:
            surf.blit(img, (0, y), special_flags=special)

    def draw(self, surf):
        self._blit_scroll(surf, self.neb, self.neb_y)
        if self.fade:
            f = self.fade
            f.set_alpha(int(255 * self.fade_t))
            self._blit_scroll(surf, f, self.neb_y)
            f.set_alpha(None)
        for img, y, _ in self.layers:
            self._blit_scroll(surf, img, y)
        for st in self.bright:
            k = 0.55 + 0.45 * math.sin(self.time * 2.2 + st[3])
            g = A.glow(st[2], 10, round(k, 1), 2.0)
            surf.blit(g, (st[0] - 10, st[1] - 10), special_flags=pygame.BLEND_ADD)
        for b in self.bodies:
            if b.halo:
                surf.blit(b.halo, (b.x - b.halo.get_width() / 2, b.y - b.halo.get_height() / 2),
                          special_flags=pygame.BLEND_ADD)
            img = A.rotated(b.img, b.angle, 5) if b.spin else b.img
            surf.blit(img, (b.x - img.get_width() / 2, b.y - img.get_height() / 2))
        for x, y, _, ln in self.streaks:
            c = 40 + int(80 * min(1, self.boost + 0.3))
            pygame.draw.line(surf, (c // 2, c, c + 20 if c + 20 < 255 else 255), (x, y), (x, y + ln), 1)
