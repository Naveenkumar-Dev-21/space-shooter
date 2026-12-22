"""Pooled projectiles (player lasers, enemy orbs), homing missiles and telegraphed beams."""
import math
import random
import pygame

from . import assets as A
from .config import WIDTH, HEIGHT

ADD = pygame.BLEND_ADD
MARGIN = 60


class Bullet:
    __slots__ = ("x", "y", "vx", "vy", "dmg", "r", "img", "glow", "life", "pierce", "hits", "accel", "turn",
                 "home", "color", "alive", "tag")


class BulletPool:
    def __init__(self, cap):
        self.free = [Bullet() for _ in range(cap)]
        self.active = []

    def spawn(self, x, y, vx, vy, dmg, r, img=None, glow=None, color=(255, 255, 255), life=4.0, pierce=0,
              accel=0.0, turn=0.0, home=0.0):
        if not self.free:
            return None
        b = self.free.pop()
        b.x, b.y, b.vx, b.vy, b.dmg, b.r = x, y, vx, vy, dmg, r
        b.img, b.glow, b.color, b.life = img, glow, color, life
        b.pierce, b.accel, b.turn, b.home = pierce, accel, turn, home
        b.hits = None
        b.tag = None
        b.alive = True
        self.active.append(b)
        return b

    def update(self, dt, target=None):
        keep = []
        for b in self.active:
            if not b.alive:
                self.free.append(b)
                continue
            if b.turn:
                c, s = math.cos(b.turn * dt), math.sin(b.turn * dt)
                b.vx, b.vy = b.vx * c - b.vy * s, b.vx * s + b.vy * c
            if b.home and target is not None:
                dx, dy = target[0] - b.x, target[1] - b.y
                d = math.hypot(dx, dy) or 1
                sp = math.hypot(b.vx, b.vy)
                b.vx += (dx / d * sp - b.vx) * b.home * dt
                b.vy += (dy / d * sp - b.vy) * b.home * dt
            if b.accel:
                sp = math.hypot(b.vx, b.vy) or 1
                k = (sp + b.accel * dt) / sp
                if sp + b.accel * dt > 30:
                    b.vx *= k
                    b.vy *= k
            b.x += b.vx * dt
            b.y += b.vy * dt
            b.life -= dt
            if b.life <= 0 or b.x < -MARGIN or b.x > WIDTH + MARGIN or b.y < -MARGIN or b.y > HEIGHT + MARGIN:
                b.alive = False
                self.free.append(b)
                continue
            keep.append(b)
        self.active = keep

    def kill(self, b):
        b.alive = False

    def clear(self):
        for b in self.active:
            b.alive = False
            self.free.append(b)
        self.active = []

    def draw_player(self, surf, ox, oy):
        blit = surf.blit
        for b in self.active:
            if b.glow is not None:
                g = b.glow
                blit(g, (b.x - g.get_width() / 2 + ox, b.y - g.get_height() / 2 + oy), special_flags=ADD)
            img = b.img
            if b.vx:
                img = A.rotated(img, A.angle_to(b.vx, b.vy), 4)
            blit(img, (b.x - img.get_width() / 2 + ox, b.y - img.get_height() / 2 + oy))

    def draw_enemy(self, surf, ox, oy):
        blit = surf.blit
        for b in self.active:
            img = b.img
            h = img.get_width() >> 1
            blit(img, (b.x - h + ox, b.y - h + oy), special_flags=ADD)


class Missile:
    """Player homing missile."""

    def __init__(self, x, y, angle, img, dmg=40):
        self.x, self.y = x, y
        self.angle = angle  # radians, direction of travel
        self.speed = 260
        self.img = img
        self.dmg = dmg
        self.life = 3.5
        self.alive = True
        self.target = None
        self.r = 10
        self.arm = 0.15

    def update(self, dt, enemies, fx):
        self.life -= dt
        self.arm -= dt
        if self.life <= 0:
            self.alive = False
            fx.explode(self.x, self.y, 40, (255, 160, 60), "simple", False)
            return
        if self.target is None or not self.target.alive:
            best, bd = None, 1e9
            for e in enemies:
                if not e.alive or e.y < -20 or getattr(e, "ghost", False):
                    continue
                d = (e.x - self.x) ** 2 + (e.y - self.y) ** 2
                if d < bd:
                    best, bd = e, d
            self.target = best
        if self.target is not None and self.arm <= 0:
            want = math.atan2(self.target.y - self.y, self.target.x - self.x)
            diff = (want - self.angle + math.pi) % math.tau - math.pi
            self.angle += max(-6 * dt, min(6 * dt, diff))
        self.speed = min(720, self.speed + 900 * dt)
        self.x += math.cos(self.angle) * self.speed * dt
        self.y += math.sin(self.angle) * self.speed * dt
        bx = self.x - math.cos(self.angle) * 14
        by = self.y - math.sin(self.angle) * 14
        fx.particles.emit(bx, by, random.uniform(-20, 20), random.uniform(-20, 20), 0.25, 14, 4,
                          (255, 140, 50), "dot", 2)
        fx.particles.emit(bx, by, 0, 0, 0.6, 6, 18, (70, 60, 80), "smoke", 1)
        if self.x < -100 or self.x > WIDTH + 100 or self.y < -100 or self.y > HEIGHT + 100:
            self.alive = False

    def draw(self, surf, ox, oy):
        g = A.glow((255, 120, 40), 18, 0.8)
        surf.blit(g, (self.x - 18 + ox, self.y - 18 + oy), special_flags=ADD)
        img = A.rotated(self.img, A.angle_to(math.cos(self.angle), math.sin(self.angle)), 6)
        surf.blit(img, (self.x - img.get_width() / 2 + ox, self.y - img.get_height() / 2 + oy))


class Beam:
    """A telegraphed laser beam from an origin at an angle. Warm-up shows a thin line; then it fires."""

    def __init__(self, x, y, angle, warm=1.0, dur=1.5, width=26, color=(255, 60, 120), length=1600,
                 dmg=30, spin=0.0, follow=None):
        self.x, self.y, self.angle = x, y, angle
        self.warm, self.dur = warm, dur
        self.width, self.color, self.length = width, color, length
        self.dmg = dmg
        self.t = 0.0
        self.spin = spin
        self.follow = follow  # callable returning (x, y) origin
        self.alive = True
        self.fired = False

    @property
    def active(self):
        return self.warm <= self.t < self.warm + self.dur

    def update(self, dt):
        self.t += dt
        if self.follow:
            self.x, self.y = self.follow()
        if self.t >= self.warm:
            self.angle += self.spin * dt
        if self.t > self.warm + self.dur:
            self.alive = False

    def end(self):
        return self.x + math.cos(self.angle) * self.length, self.y + math.sin(self.angle) * self.length

    def hits(self, px, py, pr):
        if not self.active:
            return False
        dx, dy = math.cos(self.angle), math.sin(self.angle)
        rx, ry = px - self.x, py - self.y
        t = rx * dx + ry * dy
        if t < 0 or t > self.length:
            return False
        return abs(rx * dy - ry * dx) < self.width * 0.4 + pr

    def draw(self, surf, ox, oy, time):
        x0, y0 = self.x + ox, self.y + oy
        x1, y1 = self.end()
        x1 += ox
        y1 += oy
        if self.t < self.warm:
            k = self.t / self.warm
            on = int(time * 20) % 2 == 0 or k > 0.7
            c = self.color
            col = (min(255, c[0] // 2 + 60), c[1] // 3, c[2] // 3) if on else (c[0] // 3, 0, c[2] // 4)
            pygame.draw.line(surf, col, (x0, y0), (x1, y1), 1 + int(k * 3))
            g = A.glow(self.color, int(14 + 22 * k), 0.9)
            surf.blit(g, (x0 - g.get_width() / 2, y0 - g.get_height() / 2), special_flags=ADD)
            return
        k = self.t - self.warm
        fade = min(1.0, k * 8, (self.warm + self.dur - self.t) * 6)
        w = max(2, int(self.width * fade * (1 + 0.12 * math.sin(time * 50))))
        layer_w = w * 2 + 20
        c = self.color
        # outer glow, colored body, white core
        pygame.draw.line(surf, (c[0] // 3, c[1] // 3, c[2] // 3), (x0, y0), (x1, y1), layer_w)
        pygame.draw.line(surf, c, (x0, y0), (x1, y1), w)
        pygame.draw.line(surf, (255, 255, 255), (x0, y0), (x1, y1), max(1, w // 2))
        g = A.glow(c, int(30 + w), 1.0)
        surf.blit(g, (x0 - g.get_width() / 2, y0 - g.get_height() / 2), special_flags=ADD)
