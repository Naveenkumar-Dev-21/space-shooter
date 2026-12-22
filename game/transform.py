"""Player transformation: three combat modes the ship can morph between at will, plus the OVERDRIVE
ultimate that unfolds it into the VANGUARD TITAN. The ship is a small rig (hull + wing pieces + shoulder
cannons) whose pieces ease between per-mode layouts, so every switch is visibly animated."""
import math
import random
import pygame

from . import assets as A
from .config import WIDTH, HEIGHT, CYAN, GOLD

ADD = pygame.BLEND_ADD

MODES = {
    "fighter": dict(name="FIGHTER", color=CYAN, speed=1.0, dmg=1.0, spread=1.0, dash=1.0,
                    desc="Balanced"),
    "strike": dict(name="STRIKE JET", color=(255, 200, 80), speed=1.3, dmg=1.2, spread=0.35, dash=0.5,
                   desc="Fast, focused fire, quick dash"),
    "bulwark": dict(name="BULWARK", color=(110, 255, 170), speed=0.62, dmg=0.9, spread=1.8, dash=1.5,
                    desc="Slow; front shield blocks bullets, wide fire"),
}
ORDER = ["fighter", "strike", "bulwark"]
TITAN = dict(name="VANGUARD TITAN", color=(255, 120, 255), speed=0.9, dmg=1.0, spread=1.0, dash=1.0)

# piece layouts: name -> (x, y, angle) relative to the ship centre; angle in degrees (CCW)
LAYOUT = {
    "fighter": {"wingL": (-24, 8, 12), "wingR": (24, 8, -12), "gunL": (-12, 4, 0), "gunR": (12, 4, 0)},
    "strike": {"wingL": (-30, 20, -42), "wingR": (30, 20, 42), "gunL": (-8, 14, 0), "gunR": (8, 14, 0)},
    "bulwark": {"wingL": (-30, -18, 58), "wingR": (30, -18, -58), "gunL": (-24, 10, 0), "gunR": (24, 10, 0)},
    "titan": {"wingL": (-58, 4, 100), "wingR": (58, 4, -100), "gunL": (-34, -6, 0), "gunR": (34, -6, 0)},
}

OVERDRIVE_MAX = 100.0
TITAN_TIME = 8.0
RISE_TIME = 0.9


class Transformer:
    def __init__(self, player):
        self.p = player
        self.w = player.world
        wing = A.fit("bosses/parts/spaceParts_014", 40)
        big = A.fit("bosses/parts/spaceParts_014", 64)
        gun = A.fit("bosses/parts/spaceParts_043", 22)
        self.imgs = {
            "wingL": wing, "wingR": pygame.transform.flip(wing, True, False),
            "wingL_big": big, "wingR_big": pygame.transform.flip(big, True, False),
            "gunL": gun, "gunR": gun,
        }
        self.body_big = A.image(f"player/{player.cfg['sprite']}", 1.0)
        self.mode = "fighter"
        self.pieces = {k: list(v) for k, v in LAYOUT["fighter"].items()}
        self.cd = 0.0
        self.morph_t = 0.0
        self.meter = 0.0
        self.titan_state = "off"     # off / rising / active / falling
        self.titan_t = 0.0
        self.grow = 0.0              # 0 normal .. 1 titan
        self.tick = 0.0
        self.can_cool = 0.0
        self.beam_snd = 0.0
        self.blocked = 0
        self.ready_said = False

    # ---- state ----------------------------------------------------------------
    @property
    def titan(self):
        return self.titan_state in ("rising", "active")

    def cfg(self):
        return TITAN if self.titan else MODES[self.mode]

    def speed_mult(self):
        return self.cfg()["speed"]

    def dmg_mult(self):
        return self.cfg()["dmg"]

    def spread_mult(self):
        return self.cfg()["spread"]

    def dash_mult(self):
        return self.cfg()["dash"]

    def layout(self):
        return LAYOUT["titan" if self.titan_state in ("rising", "active") else self.mode]

    # ---- actions ----------------------------------------------------------------
    def cycle(self, d=1):
        if self.titan_state != "off" or self.cd > 0 or not self.p.alive:
            return
        i = ORDER.index(self.mode)
        self.mode = ORDER[(i + d) % len(ORDER)]
        self.cd = 0.35
        self.morph_t = 0.3
        m = MODES[self.mode]
        w, p = self.w, self.p
        w.audio.play("armor", 0.7, p.x / WIDTH)
        w.audio.play("ui_toggle", 0.6)
        w.fx.ring(p.x, p.y, 8, 60, 0.25, m["color"], 2)
        w.fx.text(p.x, p.y - 56, m["name"], m["color"], 16, 0.7, -60)

    def charge(self, amount):
        if self.titan_state == "off":
            before = self.meter
            self.meter = min(OVERDRIVE_MAX, self.meter + amount)
            if before < OVERDRIVE_MAX <= self.meter:
                self.w.fx.text(self.p.x, self.p.y - 70, "OVERDRIVE READY  [V]", (255, 120, 255), 18, 1.2, -40)
                self.w.audio.play("powerup", 0.6)

    def overdrive(self):
        p, w = self.p, self.w
        if self.titan_state != "off" or self.meter < OVERDRIVE_MAX or not p.alive:
            if self.titan_state == "off" and p.alive:
                w.audio.play("ui_error", 0.5)
            return
        self.titan_state = "rising"
        self.titan_t = RISE_TIME
        self.titans = getattr(self, "titans", 0) + 1
        p.invuln = max(p.invuln, RISE_TIME)
        w.slowmo(0.9)
        w.audio.play("laser_charge")
        w.audio.play("voice_levelup")
        w.fx.do_flash(0.5, (255, 120, 255))
        w.fx.ring(p.x, p.y, 10, 300, 0.7, (255, 120, 255), 6)
        w.fx.shake(0.6)
        w.banner("OVERDRIVE", (255, 120, 255), 1.8, sub="VANGUARD TITAN ONLINE", small=False)

    def on_death(self):
        self.titan_state = "off"
        self.grow = 0.0
        self.meter *= 0.5

    # ---- update -------------------------------------------------------------------
    def update(self, dt):
        p, w = self.p, self.w
        self.cd = max(0.0, self.cd - dt)
        if self.morph_t > 0:
            self.morph_t -= dt
            if random.random() < 0.6:
                side = random.choice((-1, 1))
                w.fx.sparks(p.x + side * 22, p.y + random.uniform(-10, 14), MODES[self.mode]["color"], 2, 160)

        # titan sequence
        if self.titan_state == "rising":
            self.titan_t -= dt
            self.grow = min(1.0, self.grow + dt / RISE_TIME)
            if random.random() < 0.8:
                w.fx.sparks(p.x + random.uniform(-50, 50), p.y + random.uniform(-30, 30), (255, 140, 255), 3, 260)
            if self.titan_t <= 0:
                self.titan_state = "active"
                self.titan_t = TITAN_TIME
                w.fx.ring(p.x, p.y, 20, 420, 0.6, (255, 120, 255), 5)
                w.audio.play("beam")
                w.audio.play("explode_big", 0.6)
        elif self.titan_state == "active":
            self.titan_t -= dt
            self.meter = OVERDRIVE_MAX * max(0.0, self.titan_t / TITAN_TIME)
            self.titan_attack(dt)
            if self.titan_t <= 0:
                self.titan_state = "falling"
                self.meter = 0.0
                w.audio.play("teleport", 0.7)
                w.fx.ring(p.x, p.y, 60, 10, 0.4, (255, 120, 255), 3)
        elif self.titan_state == "falling":
            self.grow = max(0.0, self.grow - dt / 0.5)
            if self.grow <= 0:
                self.titan_state = "off"
                self.morph_t = 0.3

        # ease rig pieces toward the current layout
        k = min(1.0, (14 if self.titan_state == "rising" else 11) * dt)
        for name, (tx, ty, ta) in self.layout().items():
            q = self.pieces[name]
            q[0] += (tx - q[0]) * k
            q[1] += (ty - q[1]) * k
            q[2] += ((ta - q[2] + 180) % 360 - 180) * k

        if self.mode == "bulwark" and self.titan_state == "off" and p.alive:
            self.shield_block()

    def shield_block(self):
        """BULWARK: the forward wing-shield destroys bullets arriving from the front."""
        p, w = self.p, self.w
        for b in w.ebullets.active:
            if not b.alive:
                continue
            dy = p.y - b.y
            if 4 < dy < 66 and abs(b.x - p.x) < 20 + dy * 0.9 and (b.x - p.x) ** 2 + dy * dy < 66 * 66:
                b.alive = False
                self.blocked += 1
                w.fx.sparks(b.x, b.y, (130, 255, 180), 3, 200)
                if self.blocked % 4 == 0:
                    w.audio.play("armor", 0.35, b.x / WIDTH)

    def titan_attack(self, dt):
        from .forms import hittables
        p, w = self.p, self.w
        # Titan Lance: continuous beam straight up the column
        self.tick -= dt
        if self.tick <= 0:
            self.tick = 0.05
            for tx, ty, r, fn in list(hittables(w)):
                if ty < p.y - 10 and abs(tx - p.x) < 26 + r:
                    fn(9, tx, ty + r * 0.5)
            for b in w.ebullets.active:
                if b.alive and b.y < p.y and abs(b.x - p.x) < 30:
                    b.alive = False
        self.beam_snd -= dt
        if self.beam_snd <= 0:
            self.beam_snd = 0.6
            w.audio.play("beam", 0.35)
        w.fx.shake(0.03)
        if random.random() < 0.7:
            w.fx.particles.emit(p.x + random.uniform(-14, 14), p.y - 40, random.uniform(-60, 60), -500, 0.4, 14, 4,
                                (255, 160, 255), "spark")
        # shoulder cannons: homing plasma
        self.can_cool -= dt
        if self.can_cool <= 0:
            self.can_cool = 0.22
            img = p.lasers["plasma"]
            g = p.glows["plasma"]
            for side in (-1, 1):
                gx, gy = p.x + self.pieces["gunL" if side < 0 else "gunR"][0], p.y - 16
                a = -math.pi / 2 + side * 0.35
                b = w.pbullets.spawn(gx, gy, math.cos(a) * 700, math.sin(a) * 700, 18, 12, img, g, pierce=1)
                if b is not None:
                    b.home = 3.0

    # ---- draw -------------------------------------------------------------------------
    def body_image(self, normal):
        if self.grow <= 0.02:
            return normal
        return self.body_big if self.grow > 0.5 else normal

    def draw_under(self, surf, ox, oy):
        p = self.p
        x, y = p.x + ox, p.y + oy
        big = self.grow > 0.5
        col = (255, 120, 255) if self.titan_state != "off" else MODES[self.mode]["color"]
        if self.titan_state != "off":
            surf.blit(A.glow((255, 100, 255), int(60 + 50 * self.grow), 0.5 * self.grow + 0.2),
                      (x - int(60 + 50 * self.grow), y - int(60 + 50 * self.grow)), special_flags=ADD)
        for name in ("gunL", "gunR", "wingL", "wingR"):
            q = self.pieces[name]
            key = name + "_big" if big and name.startswith("wing") else name
            img = A.rotated(self.imgs[key], q[2], 4)
            px, py = x + q[0], y + q[1]
            if self.morph_t > 0 and self.titan_state == "off":
                surf.blit(A.glow(col, 22, 0.5), (px - 22, py - 22), special_flags=ADD)
            surf.blit(img, (px - img.get_width() / 2, py - img.get_height() / 2))
        if self.mode == "strike" and self.titan_state == "off" and p.alive:
            for side in (-1, 1):            # afterburner streaks off the wing tips
                q = self.pieces["wingL" if side < 0 else "wingR"]
                sx, sy = x + q[0] + side * 10, y + q[1] + 14
                pygame.draw.line(surf, (255, 200, 90), (sx, sy), (sx, sy + 26 + 10 * math.sin(p.time * 30)), 2)
            surf.blit(A.glow((255, 190, 80), 30, 0.35), (x - 30, y + 10), special_flags=ADD)
        if self.mode == "bulwark" and self.titan_state == "off":
            t = p.time
            k = 0.6 + 0.4 * math.sin(t * 6)
            c = (int(80 * k), int(230 * k), int(140 * k))
            r = pygame.Rect(0, 0, 120, 110)
            r.center = (int(x), int(y) + 6)
            pygame.draw.arc(surf, c, r, math.radians(38), math.radians(142), 3)
            surf.blit(A.glow((90, 255, 160), 40, 0.25 * k), (x - 40, y - 72), special_flags=ADD)

    def draw_over(self, surf, ox, oy):
        if self.titan_state != "active":
            return
        p = self.p
        x, y = p.x + ox, p.y + oy - 40
        t = p.time
        wdt = int(26 + 6 * math.sin(t * 40))
        pygame.draw.line(surf, (90, 30, 110), (x, y), (x, -10), wdt * 2 + 14)
        pygame.draw.line(surf, (255, 110, 255), (x, y), (x, -10), wdt)
        pygame.draw.line(surf, (255, 255, 255), (x, y), (x, -10), max(2, wdt // 2))
        surf.blit(A.glow((255, 130, 255), 46, 1.0), (x - 46, y - 46), special_flags=ADD)
