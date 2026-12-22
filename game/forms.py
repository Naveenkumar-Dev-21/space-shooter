"""STOLEN FORMS: every boss you defeat drops its core. Collecting it grafts one of the boss's abilities onto
your ship for the rest of the run. Defeating the same boss again levels that form up (max 3)."""
import math
import random
import pygame

from . import assets as A
from .config import WIDTH, HEIGHT, GOLD
from .projectiles import Missile

ADD = pygame.BLEND_ADD
MAX_LEVEL = 3


# ---- shared helpers -------------------------------------------------------------
def hittables(world):
    """Yield (x, y, r, hit_fn) for everything the player can damage."""
    for e in world.enemies:
        if e.alive and not getattr(e, "ghost", False) and -30 < e.y < HEIGHT + 30:
            yield e.x, e.y, e.r, e.hit
    b = world.boss
    if b is not None:
        for q in b.live_parts():
            yield q.x, q.y, q.r, (lambda d, x=None, y=None, q=q, b=b: b.hit_part(q, d, x, y))


def nearest(world, x, y, max_d=900):
    best, bd = None, max_d * max_d
    for tx, ty, r, fn in hittables(world):
        if ty > y + 40:
            continue
        d = (tx - x) ** 2 + (ty - y) ** 2
        if d < bd:
            best, bd = (tx, ty), d
    return best


def contact(world, x, y, r, dmg):
    hit = False
    for tx, ty, tr, fn in hittables(world):
        if (tx - x) ** 2 + (ty - y) ** 2 < (tr + r) ** 2:
            fn(dmg, x, y)
            hit = True
    return hit


def block(world, x, y, r, color, limit=99):
    """Destroy enemy bullets touching a circle. Returns how many were blocked."""
    n = 0
    for b in world.ebullets.active:
        if b.alive and (b.x - x) ** 2 + (b.y - y) ** 2 < (r + b.r) ** 2:
            b.alive = False
            n += 1
            world.fx.sparks(b.x, b.y, color, 3, 180)
            if n >= limit:
                break
    return n


def ship_img(rel, size, tint=None, amount=0.4, flip=True):
    """Boss sprites point down; turned around so the grafted pieces face up like the player."""
    img = A.fit(rel, size)
    if flip:
        img = pygame.transform.rotate(img, 180)
    if tint:
        img = A.tint_sprite(img, tint, amount)
    return img


# ---- forms ------------------------------------------------------------------------
class Form:
    key = ""
    name = ""
    desc = ""
    color = (255, 255, 255)
    icon_rel = ""

    def __init__(self, player):
        self.p = player
        self.w = player.world
        self.level = 1
        self.t = 0.0
        self.icon = ship_img(self.icon_rel, 26, flip=False)

    def level_up(self):
        self.level = min(MAX_LEVEL, self.level + 1)

    def update(self, dt):
        self.t += dt

    def draw_under(self, surf, ox, oy):
        pass

    def draw_over(self, surf, ox, oy):
        pass

    def on_dash(self, x, y):
        pass

    def on_bomb(self, x, y):
        pass

    def on_respawn(self):
        pass

    def shoot(self, x, y, angle, speed, dmg, img, glow):
        self.w.pbullets.spawn(x, y, math.cos(angle) * speed, math.sin(angle) * speed, dmg, 8, img, glow)


class TurretPods(Form):
    key = "dreadnought"
    name = "TURRET PODS"
    desc = "Twin side turrets auto-aim at the nearest enemy"
    color = (255, 120, 70)
    icon_rel = "bosses/spaceShips_005"

    def __init__(self, player):
        super().__init__(player)
        self.img = ship_img("bosses/parts/spaceParts_046", 30, tint=(255, 110, 60), amount=0.35)
        self.cool = 0.0
        self.side = 1
        self.laser = A.image("projectiles/laserRed01", 0.6)
        self.glow = A.glow((255, 120, 60), 12, 0.7)

    def pods(self):
        p = self.p
        return [(p.x - 38, p.y + 8), (p.x + 38, p.y + 8)]

    def update(self, dt):
        super().update(dt)
        self.cool -= dt
        if self.cool <= 0:
            self.cool = 0.36 - 0.06 * self.level
            self.side = -self.side
            x, y = self.pods()[0 if self.side < 0 else 1]
            tgt = nearest(self.w, x, y)
            a = math.atan2(tgt[1] - y, tgt[0] - x) if tgt else -math.pi / 2
            self.shoot(x, y - 8, a, 950, 7 + 3 * self.level, A.rotated(self.laser, -math.degrees(a) - 90, 6),
                       self.glow)

    def draw_under(self, surf, ox, oy):
        for x, y in self.pods():
            surf.blit(A.glow(self.color, 18, 0.5), (x + ox - 18, y + oy - 18), special_flags=ADD)
            surf.blit(self.img, (x + ox - self.img.get_width() / 2, y + oy - self.img.get_height() / 2))


class TwinDrone(Form):
    key = "gemini"
    name = "TWIN DRONE"
    desc = "A mirrored drone copies your moves on the other side and fires"
    color = (255, 190, 60)
    icon_rel = "bosses/parts/spaceShips_009"

    def __init__(self, player):
        super().__init__(player)
        self.img = ship_img("bosses/parts/spaceShips_009", 46, tint=(255, 190, 60), amount=0.5)
        self.x, self.y = WIDTH - player.x, player.y
        self.cool = 0.0
        self.laser = A.image("projectiles/laserBlue07", 0.7)
        self.glow = A.glow((255, 200, 80), 14, 0.7)

    def target(self):
        p = self.p
        tx = WIDTH - p.x
        if abs(tx - p.x) < 90:
            tx = p.x + (90 if p.x < WIDTH / 2 else -90)
        return tx, p.y

    def update(self, dt):
        super().update(dt)
        tx, ty = self.target()
        self.x += (tx - self.x) * min(1, 9 * dt)
        self.y += (ty - self.y) * min(1, 9 * dt)
        self.cool -= dt
        if self.cool <= 0:
            self.cool = 0.16
            dmg = 4 + 2 * self.level
            for dx in ((-6, 6) if self.level < 3 else (-10, 0, 10)):
                self.shoot(self.x + dx, self.y - 20, -math.pi / 2, 1100, dmg, self.laser, self.glow)

    def on_respawn(self):
        self.x, self.y = self.target()

    def draw_under(self, surf, ox, oy):
        x, y = self.x + ox, self.y + oy
        p = self.p
        k = 0.5 + 0.5 * math.sin(self.t * 9)
        pygame.draw.line(surf, (90 + int(60 * k), 80, 30), (p.x + ox, p.y + oy), (x, y), 1)
        surf.blit(A.glow(self.color, 30, 0.45), (x - 30, y - 30), special_flags=ADD)
        surf.blit(self.img, (x - self.img.get_width() / 2, y - self.img.get_height() / 2))


class ShieldPods(Form):
    key = "citadel"
    name = "SHIELD PODS"
    desc = "Orbiting pods absorb enemy bullets, then recharge"
    color = (90, 180, 255)
    icon_rel = "bosses/spaceStation_026"

    def __init__(self, player):
        super().__init__(player)
        self.img = A.fit("bosses/spaceStation_006", 24)
        self.charge = []
        self.sync()

    def sync(self):
        n = 1 + self.level
        cap = 5 + self.level
        self.cap = cap
        while len(self.charge) < n:
            self.charge.append(float(cap))

    def level_up(self):
        super().level_up()
        self.sync()

    def pods(self):
        n = len(self.charge)
        p = self.p
        return [(p.x + math.cos(self.t * 3 + i * math.tau / n) * 56,
                 p.y + math.sin(self.t * 3 + i * math.tau / n) * 46) for i in range(n)]

    def update(self, dt):
        super().update(dt)
        for i, (x, y) in enumerate(self.pods()):
            if self.charge[i] >= 1:
                got = block(self.w, x, y, 15, self.color, int(self.charge[i]))
                if got:
                    self.charge[i] -= got
                    if self.charge[i] < 1:
                        self.w.fx.ring(x, y, 4, 40, 0.3, self.color, 2)
                        self.charge[i] = -2.5   # recharge delay
            else:
                self.charge[i] += dt
                if self.charge[i] >= 1:
                    self.charge[i] = float(self.cap)

    def draw_under(self, surf, ox, oy):
        for i, (x, y) in enumerate(self.pods()):
            on = self.charge[i] >= 1
            if on:
                surf.blit(A.glow(self.color, 20, 0.6), (x + ox - 20, y + oy - 20), special_flags=ADD)
            img = self.img
            if not on:
                img = img.copy()
                img.set_alpha(70)
            surf.blit(img, (x + ox - img.get_width() / 2, y + oy - img.get_height() / 2))


class SerpentTail(Form):
    key = "leviathan"
    name = "SERPENT TAIL"
    desc = "A trailing tail blocks bullets and burns enemies it touches"
    color = (90, 240, 150)
    icon_rel = "bosses/parts/spaceShips_004"

    def __init__(self, player):
        super().__init__(player)
        self.img = ship_img("bosses/parts/spaceBuilding_009", 20, tint=(40, 200, 120), amount=0.45, flip=False)
        self.segs = []
        self.tick = 0.0
        self.sync()

    def sync(self):
        n = 3 + 2 * self.level
        while len(self.segs) < n:
            last = self.segs[-1] if self.segs else [self.p.x, self.p.y + 30]
            self.segs.append([last[0], last[1] + 18])

    def level_up(self):
        super().level_up()
        self.sync()

    def on_respawn(self):
        for i, s in enumerate(self.segs):
            s[0], s[1] = self.p.x, self.p.y + 30 + 18 * i

    def update(self, dt):
        super().update(dt)
        px, py = self.p.x, self.p.y + 24
        for s in self.segs:
            s[1] += 50 * dt                          # hangs below the ship when idle
            s[0] += math.sin(self.t * 4 + s[1] * 0.05) * 20 * dt
            dx, dy = s[0] - px, s[1] - py
            d = math.hypot(dx, dy) or 1
            if d > 18:
                s[0], s[1] = px + dx / d * 18, py + dy / d * 18
            px, py = s[0], s[1]
        for s in self.segs:
            block(self.w, s[0], s[1], 10, self.color)
        self.tick -= dt
        if self.tick <= 0:
            self.tick = 0.12
            for s in self.segs[::2]:
                contact(self.w, s[0], s[1], 12, 4 + 3 * self.level)

    def draw_under(self, surf, ox, oy):
        for i in range(len(self.segs) - 1, -1, -1):
            x, y = self.segs[i]
            surf.blit(A.glow(self.color, 16, 0.4), (x + ox - 16, y + oy - 16), special_flags=ADD)
            surf.blit(self.img, (x + ox - self.img.get_width() / 2, y + oy - self.img.get_height() / 2))


class HoloDecoy(Form):
    key = "mirage"
    name = "HOLO DECOY"
    desc = "Dashing leaves a hologram that keeps firing"
    color = (80, 240, 220)
    icon_rel = "bosses/parts/spaceShips_003"

    def __init__(self, player):
        super().__init__(player)
        self.decoys = []    # [x, y, life, cool]
        self.ghost = player.white.copy()
        self.ghost.fill((80, 240, 220), special_flags=pygame.BLEND_RGB_MULT)
        self.laser = A.image("projectiles/laserBlue01", 0.7)
        self.glow = A.glow((80, 240, 220), 12, 0.7)

    def on_dash(self, x, y):
        self.decoys.append([x, y, 2.0 + 0.6 * self.level, 0.0])
        self.decoys = self.decoys[-self.level:]
        self.w.fx.ring(x, y, 6, 60, 0.3, self.color, 2)

    def update(self, dt):
        super().update(dt)
        for d in self.decoys:
            d[2] -= dt
            d[3] -= dt
            if d[3] <= 0:
                d[3] = 0.2
                tgt = nearest(self.w, d[0], d[1])
                a = math.atan2(tgt[1] - d[1], tgt[0] - d[0]) if tgt else -math.pi / 2
                for s in (-0.08, 0.08):
                    self.shoot(d[0], d[1] - 18, a + s, 1000, 6 + 2 * self.level, self.laser, self.glow)
        self.decoys = [d for d in self.decoys if d[2] > 0]

    def draw_under(self, surf, ox, oy):
        for x, y, life, _ in self.decoys:
            g = self.ghost
            g.set_alpha(int(min(1, life) * (120 + 60 * math.sin(self.t * 20))))
            gx = x + ox - g.get_width() / 2 + (random.uniform(-3, 3) if random.random() < 0.1 else 0)
            surf.blit(g, (gx, y + oy - g.get_height() / 2))
            surf.blit(A.glow(self.color, 30, 0.3), (x + ox - 30, y + oy - 30), special_flags=ADD)


class Brood(Form):
    key = "hivequeen"
    name = "BROOD"
    desc = "Periodically launches mini homing missiles"
    color = (200, 90, 255)
    icon_rel = "bosses/spaceShips_002"

    def __init__(self, player):
        super().__init__(player)
        self.img = A.image("projectiles/spaceMissiles_001", 0.45)
        self.drone = A.tint_sprite(A.fit("enemies/ufoRed", 20), (200, 90, 255), 0.6)
        self.cool = 1.5

    def update(self, dt):
        super().update(dt)
        self.cool -= dt
        if self.cool <= 0 and any(True for _ in hittables(self.w)):
            self.cool = 2.6 - 0.4 * self.level
            p = self.p
            for i in range(1 + self.level):
                a = -math.pi / 2 + (i - self.level / 2) * 0.7
                m = Missile(p.x, p.y - 10, a, self.img, dmg=14 + 5 * self.level)
                m.speed = 320
                self.w.missiles.append(m)
            self.w.audio.play("missile", 0.35)

    def draw_under(self, surf, ox, oy):
        p = self.p
        for i in range(1 + self.level):
            a = self.t * 4 + i * math.tau / (1 + self.level)
            x, y = p.x + math.cos(a) * 34 + ox, p.y + math.sin(a) * 20 + 10 + oy
            surf.blit(self.drone, (x - self.drone.get_width() / 2, y - self.drone.get_height() / 2))


class BladeWings(Form):
    key = "ares"
    name = "BLADE WINGS"
    desc = "Blades orbit your ship, cutting enemies and bullets"
    color = (255, 80, 90)
    icon_rel = "bosses/parts/spaceShips_006"

    def __init__(self, player):
        super().__init__(player)
        self.img = A.fit("bosses/parts/spaceParts_098", 30)
        self.tick = 0.0

    def blades(self):
        n = 1 + self.level
        r = 64
        p = self.p
        return [(p.x + math.cos(self.t * 4.5 + i * math.tau / n) * r,
                 p.y + math.sin(self.t * 4.5 + i * math.tau / n) * r * 0.8, i) for i in range(n)]

    def update(self, dt):
        super().update(dt)
        bl = self.blades()
        for x, y, i in bl:
            block(self.w, x, y, 14, self.color)
        self.tick -= dt
        if self.tick <= 0:
            self.tick = 0.1
            for x, y, i in bl:
                if contact(self.w, x, y, 16, 5 + 3 * self.level):
                    self.w.fx.sparks(x, y, self.color, 2, 200)

    def draw_under(self, surf, ox, oy):
        for x, y, i in self.blades():
            img = A.rotated(self.img, (self.t * 720 + i * 120) % 360, 6)
            surf.blit(A.glow(self.color, 20, 0.35), (x + ox - 20, y + oy - 20), special_flags=ADD)
            surf.blit(img, (x + ox - img.get_width() / 2, y + oy - img.get_height() / 2))


class Singularity(Form):
    key = "omega"
    name = "SINGULARITY"
    desc = "Bombs also open a black hole that swallows bullets (+1 bomb)"
    color = (200, 100, 255)
    icon_rel = "bosses/parts/spaceBuilding_007"

    def __init__(self, player):
        super().__init__(player)
        self.holes = []   # [x, y, life]
        player.bombs += 1

    def level_up(self):
        super().level_up()
        self.p.bombs += 1

    def on_bomb(self, x, y):
        self.holes.append([x, max(110, y - 230), 3.0 + self.level])

    def update(self, dt):
        super().update(dt)
        w = self.w
        for h in self.holes:
            h[2] -= dt
            hx, hy = h[0], h[1]
            eaten = 0
            for b in w.ebullets.active:
                if not b.alive:
                    continue
                dx, dy = hx - b.x, hy - b.y
                d2 = dx * dx + dy * dy
                if d2 < 40 * 40:
                    b.alive = False
                    eaten += 1
                elif d2 < 300 * 300:
                    d = math.sqrt(d2)
                    b.vx += dx / d * 900 * dt
                    b.vy += dy / d * 900 * dt
            if eaten:
                w.add_score(10 * eaten)
            contact(w, hx, hy, 110, 70 * dt * (1 + 0.3 * self.level))
            if random.random() < 0.6:
                a = random.uniform(0, math.tau)
                w.fx.particles.emit(hx + math.cos(a) * 150, hy + math.sin(a) * 150, -math.cos(a) * 260,
                                    -math.sin(a) * 260, 0.5, 10, 3, self.color, "dot")
        self.holes = [h for h in self.holes if h[2] > 0]

    def draw_over(self, surf, ox, oy):
        for x, y, life in self.holes:
            k = min(1.0, life)
            x, y = x + ox, y + oy
            surf.blit(A.glow(self.color, 120, 0.5 * k), (x - 120, y - 120), special_flags=ADD)
            pygame.draw.circle(surf, (255, 170, 90), (int(x), int(y)), int(42 * k), 2)
            pygame.draw.circle(surf, (5, 0, 12), (int(x), int(y)), int(38 * k))


FORMS = {f.key: f for f in (TurretPods, TwinDrone, ShieldPods, SerpentTail, HoloDecoy, Brood, BladeWings,
                            Singularity)}
BOSS_FORM = {"DREADNOUGHT VX-9": "dreadnought", "GEMINI TWINS": "gemini", "CITADEL ARRAY": "citadel",
             "LEVIATHAN": "leviathan", "MIRAGE ENGINE": "mirage", "HIVE QUEEN": "hivequeen",
             "ARES-7 WARFRAME": "ares", "OMEGA SINGULARITY": "omega"}


class FormCore:
    """The glowing core a defeated boss leaves behind. Flies to the player shortly after appearing."""

    def __init__(self, x, y, key, color):
        self.x, self.y = x, y
        self.key = key
        self.color = color
        self.t = 0.0
        self.alive = True
        self.icon = ship_img(FORMS[key].icon_rel, 58, flip=False)

    def update(self, dt, player):
        self.t += dt
        if self.t < 1.2:
            self.y += 20 * dt
            return
        tx, ty = player.x, player.y
        if not player.alive:
            tx, ty = WIDTH / 2, HEIGHT - 110
        sp = 300 + 500 * min(1.0, self.t - 1.2)
        dx, dy = tx - self.x, ty - self.y
        d = math.hypot(dx, dy) or 1
        step = min(d, sp * dt)
        self.x += dx / d * step
        self.y += dy / d * step

    def draw(self, surf, ox, oy):
        x, y = self.x + ox, self.y + oy
        pulse = 0.6 + 0.4 * math.sin(self.t * 8)
        surf.blit(A.glow(self.color, 70, 0.6 * pulse + 0.3), (x - 70, y - 70), special_flags=ADD)
        pygame.draw.circle(surf, GOLD, (int(x), int(y)), 40 + int(4 * pulse), 2)
        surf.blit(self.icon, (x - self.icon.get_width() / 2, y - self.icon.get_height() / 2))
