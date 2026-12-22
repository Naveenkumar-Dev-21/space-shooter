"""Visual effects: pooled particles, sprite explosions, shockwaves, floating text, screen shake."""
import math
import random
import pygame

from . import assets as A
from .config import WIDTH, HEIGHT, WHITE

ADD = pygame.BLEND_ADD

TEX = {
    "dot": "effects/particles/circle_05",
    "flare": "effects/particles/flare_01",
    "spark": "effects/particles/star_06",
    "star": "effects/particles/star_07",
    "smoke": "effects/particles/smoke_04",
    "trace": "effects/particles/trace_01",
    "magic": "effects/particles/magic_04",
    "light": "effects/particles/light_03",
    "twirl": "effects/particles/twirl_02",
}


class Particle:
    __slots__ = ("x", "y", "vx", "vy", "life", "max", "s0", "s1", "color", "tex", "drag", "grav",
                 "angle", "spin")


class ParticlePool:
    def __init__(self, cap=1600):
        self.cap = cap
        self.free = [Particle() for _ in range(cap)]
        self.active = []

    def emit(self, x, y, vx, vy, life, s0, s1, color, tex="dot", drag=0.0, grav=0.0):
        if not self.free:
            return None
        p = self.free.pop()
        p.x, p.y, p.vx, p.vy = x, y, vx, vy
        p.life = p.max = life
        p.s0, p.s1 = s0, s1
        p.color = color
        p.tex = TEX[tex]
        p.drag, p.grav = drag, grav
        self.active.append(p)
        return p

    def update(self, dt):
        alive = []
        free = self.free
        for p in self.active:
            p.life -= dt
            if p.life <= 0:
                free.append(p)
                continue
            if p.drag:
                k = max(0.0, 1 - p.drag * dt)
                p.vx *= k
                p.vy *= k
            p.vy += p.grav * dt
            p.x += p.vx * dt
            p.y += p.vy * dt
            alive.append(p)
        self.active = alive

    def draw(self, surf, ox=0, oy=0):
        blit = surf.blit
        for p in self.active:
            t = p.life / p.max
            size = p.s1 + (p.s0 - p.s1) * t
            if size < 2:
                continue
            f = t / 0.6 if t < 0.6 else 1.0
            c = p.color
            col = (c[0] * f, c[1] * f, c[2] * f)
            img = A.tinted(p.tex, col, size)
            h = img.get_width() >> 1
            blit(img, (p.x - h + ox, p.y - h + oy), special_flags=ADD)

    def clear(self):
        self.free.extend(self.active)
        self.active = []


class Explosion:
    __slots__ = ("x", "y", "frames", "t", "dur", "angle", "alive")

    def __init__(self, x, y, frames, dur):
        self.x, self.y, self.frames, self.dur = x, y, frames, dur
        self.t = 0
        self.angle = random.uniform(0, 360)
        self.alive = True


class Ring:
    __slots__ = ("x", "y", "r0", "r1", "t", "dur", "color", "width")


class FloatText:
    __slots__ = ("x", "y", "vy", "text", "color", "t", "dur", "size")


class FX:
    def __init__(self):
        self.particles = ParticlePool()
        self.explosions = []
        self.rings = []
        self.texts = []
        self.trauma = 0.0
        self.shake_enabled = True
        self.flash = 0.0
        self.flash_color = WHITE
        self.hurt = 0.0
        self.slowmo = 0.0
        self.time = 0.0
        self.exp_frames = {}
        self._text_cache = {}

    def load(self):
        self.exp_frames["regular"] = A.frames("effects/explosions/regularExplosion", 9)
        self.exp_frames["sonic"] = A.frames("effects/explosions/sonicExplosion", 9)
        self.exp_frames["simple"] = A.frames("effects/explosions/simpleExplosion", 9)
        self._scaled_frames = {}
        self._layer = pygame.Surface((WIDTH, HEIGHT)).convert()

    def _frames(self, kind, size):
        size = int(size) // 8 * 8 + 8
        key = (kind, size)
        f = self._scaled_frames.get(key)
        if f is None:
            f = [pygame.transform.smoothscale(im, (size, size)) for im in self.exp_frames[kind]]
            self._scaled_frames[key] = f
        return f

    # ---- emitters ----------------------------------------------------------
    def shake(self, amount):
        self.trauma = min(1.0, self.trauma + amount)

    def burst(self, x, y, color, n=12, speed=220, life=0.5, size=14, tex="dot", drag=2.5, spread=math.tau,
              angle=0.0):
        e = self.particles.emit
        for _ in range(n):
            a = angle + random.uniform(-spread / 2, spread / 2)
            s = speed * random.uniform(0.3, 1.0)
            e(x, y, math.cos(a) * s, math.sin(a) * s, life * random.uniform(0.6, 1.2),
              size * random.uniform(0.6, 1.3), 0, color, tex, drag)

    def sparks(self, x, y, color, n=6, speed=300, angle=None):
        if angle is None:
            self.burst(x, y, color, n, speed, 0.25, 10, "dot", 4)
        else:
            self.burst(x, y, color, n, speed, 0.25, 10, "dot", 4, spread=1.2, angle=angle)

    def explode(self, x, y, size=80, color=(255, 150, 60), kind="regular", debris=True):
        self.explosions.append(Explosion(x, y, self._frames(kind, size), 0.55 + size / 600))
        e = self.particles.emit
        n = int(10 + size / 6)
        for _ in range(n):
            a = random.uniform(0, math.tau)
            s = random.uniform(60, 260) * (size / 80) ** 0.5
            e(x, y, math.cos(a) * s, math.sin(a) * s, random.uniform(0.3, 0.8), random.uniform(8, 20) * size / 80,
              0, color, "dot", 3)
        e(x, y, 0, 0, 0.35, size * 2.2, size * 0.5, color, "light", 0)
        e(x, y, 0, 0, 0.18, size * 1.4, size * 2.0, (255, 255, 255), "flare", 0)
        if debris:
            for _ in range(n // 2):
                a = random.uniform(0, math.tau)
                s = random.uniform(200, 520)
                e(x, y, math.cos(a) * s, math.sin(a) * s, random.uniform(0.2, 0.5), 12, 2, (255, 230, 180),
                  "spark", 2)
            for _ in range(3 + n // 6):
                a = random.uniform(0, math.tau)
                s = random.uniform(20, 70)
                e(x, y, math.cos(a) * s, math.sin(a) * s, random.uniform(0.8, 1.4), size * 0.4, size * 0.9,
                  (60, 45, 70), "smoke", 1.5)
        self.ring(x, y, size * 0.2, size * 1.2, 0.35, color, 3)

    def ring(self, x, y, r0, r1, dur, color, width=3):
        r = Ring()
        r.x, r.y, r.r0, r.r1, r.t, r.dur, r.color, r.width = x, y, r0, r1, 0.0, dur, color, width
        self.rings.append(r)

    def text(self, x, y, text, color=WHITE, size=18, dur=0.8, vy=-60):
        t = FloatText()
        t.x, t.y, t.vy, t.text, t.color, t.t, t.dur, t.size = x, y, vy, text, color, 0.0, dur, size
        if len(self.texts) > 80:
            self.texts.pop(0)
        self.texts.append(t)

    def do_flash(self, amount=0.6, color=WHITE):
        self.flash = max(self.flash, amount)
        self.flash_color = color

    # ---- update/draw ------------------------------------------------------
    def update(self, dt):
        self.time += dt
        self.particles.update(dt)
        for ex in self.explosions:
            ex.t += dt
        self.explosions = [e for e in self.explosions if e.t < e.dur]
        for r in self.rings:
            r.t += dt
        self.rings = [r for r in self.rings if r.t < r.dur]
        for t in self.texts:
            t.t += dt
            t.y += t.vy * dt
            t.vy *= max(0, 1 - 3 * dt)
        self.texts = [t for t in self.texts if t.t < t.dur]
        self.trauma = max(0.0, self.trauma - dt * 1.6)
        self.flash = max(0.0, self.flash - dt * 2.5)
        self.hurt = max(0.0, self.hurt - dt * 2.0)

    def offset(self):
        if not self.shake_enabled or self.trauma <= 0:
            return 0, 0
        s = self.trauma * self.trauma * 22
        t = self.time * 40
        return (math.sin(t * 1.3) + random.uniform(-0.5, 0.5)) * s, (math.cos(t * 1.7) + random.uniform(-0.5, 0.5)) * s

    def draw_under(self, surf, ox, oy):
        """Explosion sprites (alpha blended)."""
        for ex in self.explosions:
            k = ex.t / ex.dur
            idx = min(len(ex.frames) - 1, int(k * len(ex.frames)))
            img = A.rotated(ex.frames[idx], ex.angle, 15)
            surf.blit(img, (ex.x - img.get_width() / 2 + ox, ex.y - img.get_height() / 2 + oy))

    def draw_over(self, surf, ox, oy):
        self.particles.draw(surf, ox, oy)
        if self.rings:
            layer = self._layer
            layer.fill((0, 0, 0))
            for r in self.rings:
                k = r.t / r.dur
                rad = int(r.r0 + (r.r1 - r.r0) * (1 - (1 - k) ** 3))
                f = 1 - k
                col = (int(r.color[0] * f), int(r.color[1] * f), int(r.color[2] * f))
                if rad > 1:
                    pygame.draw.circle(layer, col, (int(r.x + ox), int(r.y + oy)), rad,
                                       max(1, int(r.width * (1 + f))))
            surf.blit(layer, (0, 0), special_flags=ADD)
        for t in self.texts:
            k = t.t / t.dur
            img = self._text(t.text, t.color, t.size)
            if k > 0.6:
                img = img.copy()
                img.set_alpha(int(255 * (1 - (k - 0.6) / 0.4)))
            pop = 1.0 + max(0, 0.3 - t.t) * 1.5
            if pop > 1.01:
                img = pygame.transform.smoothscale_by(img, pop)
            surf.blit(img, (t.x - img.get_width() / 2 + ox, t.y - img.get_height() / 2 + oy))

    def _text(self, text, color, size):
        key = (text, color, size)
        img = self._text_cache.get(key)
        if img is None:
            if len(self._text_cache) > 600:
                self._text_cache.clear()
            f = A.font("ui", size)
            base = f.render(text, True, color)
            shadow = f.render(text, True, (0, 0, 0))
            img = pygame.Surface((base.get_width() + 2, base.get_height() + 2), pygame.SRCALPHA)
            img.blit(shadow, (2, 2))
            img.blit(base, (0, 0))
            self._text_cache[key] = img
        return img

    def draw_screen(self, surf):
        if self.flash > 0:
            v = min(255, int(self.flash * 255))
            c = self.flash_color
            surf.fill((c[0] * v // 255, c[1] * v // 255, c[2] * v // 255), special_flags=pygame.BLEND_RGB_ADD)
        if self.hurt > 0:
            if not hasattr(self, "_hurt_vig"):
                v = A.vignette(WIDTH, HEIGHT, 1.0)
                red = pygame.Surface((WIDTH, HEIGHT), pygame.SRCALPHA)
                red.fill((255, 30, 50, 255))
                red.blit(v, (0, 0), special_flags=pygame.BLEND_RGBA_MULT)
                self._hurt_vig = red
            self._hurt_vig.set_alpha(int(min(1, self.hurt) * 200))
            surf.blit(self._hurt_vig, (0, 0))

    def clear(self):
        self.particles.clear()
        self.explosions.clear()
        self.rings.clear()
        self.texts.clear()
        self.trauma = self.flash = self.hurt = 0
