"""Collectible power-ups."""
import math
import random
import pygame

from . import assets as A
from .config import WIDTH, HEIGHT, WEAPONS, CYAN, GREEN, ORANGE, GOLD, RED, PURPLE

ADD = pygame.BLEND_ADD

KINDS = {
    # kind: (icon, color, label, weight)
    "pulse": ("powerupBlue_bolt", CYAN, "PULSE LASER", 9),
    "plasma": ("powerupGreen_bolt", GREEN, "PLASMA LANCE", 7),
    "scatter": ("powerupRed_bolt", ORANGE, "ION SCATTER", 7),
    "repair": ("pill_green", (110, 255, 140), "HULL REPAIR", 10),
    "shield": ("powerupBlue_shield", (110, 200, 255), "SHIELD RECHARGE", 9),
    "invincible": ("powerupYellow_star", GOLD, "INVINCIBLE", 3),
    "missiles": ("bolt_gold", (255, 170, 60), "MISSILES +6", 7),
    "bomb": ("star_gold", (255, 120, 220), "NOVA BOMB +1", 3),
    "double": ("things_gold", GOLD, "SCORE x2", 4),
}


def random_kind(rng=random):
    kinds = list(KINDS)
    weights = [KINDS[k][3] for k in kinds]
    return rng.choices(kinds, weights)[0]


class PowerUp:
    def __init__(self, x, y, kind):
        self.x, self.y = x, y
        self.kind = kind
        icon, self.color, self.label, _ = KINDS[kind]
        self.img = A.image(f"ui/powerups/{icon}", 1.0)
        self.vx = random.uniform(-60, 60)
        self.vy = random.uniform(-160, -80)
        self.t = 0.0
        self.alive = True
        self.r = 22

    def update(self, dt, player):
        self.t += dt
        self.vy = min(self.vy + 160 * dt, 110)
        self.vx *= 1 - 1.5 * dt
        if player.alive:
            dx, dy = player.x - self.x, player.y - self.y
            d = math.hypot(dx, dy)
            if d < 170:
                pull = 900 * (1 - d / 170) + 200
                self.vx += dx / d * pull * dt if d else 0
                self.vy += dy / d * pull * dt if d else 0
        self.x += self.vx * dt
        self.y += self.vy * dt
        self.x = min(WIDTH - 20, max(20, self.x))
        if self.y > HEIGHT + 40 or self.t > 14:
            self.alive = False

    def apply(self, world):
        p = world.player
        k = self.kind
        if k in WEAPONS:
            p.add_weapon(k)
        elif k == "repair":
            p.hull = min(p.max_hull, p.hull + p.max_hull * 0.4)
        elif k == "shield":
            p.shield = p.max_shield
        elif k == "invincible":
            p.invincible = 7.0
        elif k == "missiles":
            p.missiles = min(p.max_missiles, p.missiles + 6)
        elif k == "bomb":
            p.bombs = min(5, p.bombs + 1)
        elif k == "double":
            p.double_score = 12.0
        world.fx.ring(self.x, self.y, 10, 70, 0.35, self.color, 3)
        world.fx.burst(self.x, self.y, self.color, 16, 260, 0.5, 14)
        label = self.label
        if k in WEAPONS:
            label = f"{self.label} LV{p.weapons[k]}"
        world.fx.text(self.x, self.y - 30, label, self.color, 20, 1.2)
        world.audio.play("powerup")

    def draw(self, surf, ox, oy):
        bob = math.sin(self.t * 5) * 3
        x, y = self.x + ox, self.y + oy + bob
        pulse = 0.55 + 0.3 * math.sin(self.t * 6)
        g = A.glow(self.color, 34, pulse)
        surf.blit(g, (x - 34, y - 34), special_flags=ADD)
        blink = self.t > 11 and int(self.t * 10) % 2 == 0
        if not blink:
            surf.blit(self.img, (x - self.img.get_width() / 2, y - self.img.get_height() / 2))
        a = self.t * 3
        for i in range(3):
            b = a + i * math.tau / 3
            pygame.draw.circle(surf, self.color, (int(x + math.cos(b) * 24), int(y + math.sin(b) * 24)), 2)
