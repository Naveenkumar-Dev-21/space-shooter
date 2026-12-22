"""Enemy classes with distinct AI behaviours, plus asteroid and mine hazards."""
import math
import random
import pygame

from . import assets as A
from .config import WIDTH, HEIGHT, MAGENTA, ORANGE, RED, PURPLE, GOLD

ADD = pygame.BLEND_ADD


def aim(src, dst):
    return math.atan2(dst.y - src.y, dst.x - src.x)


class Enemy:
    sprite = "enemies/enemyRed1"
    scale = 0.6
    base_hp = 20
    score = 100
    radius = 22
    armor = 0.0
    drop = 0.06
    color = ORANGE
    is_hazard = False
    is_boss = False
    ram_damage = 20

    def __init__(self, world, x, y):
        self.world = world
        self.x, self.y = x, y
        self.vx = self.vy = 0.0
        self.img = A.image(self.sprite, self.scale)
        self.white = A.white_of(self.img)
        self.max_hp = self.hp = self.base_hp * world.diff[1] * world.hp_scale
        self.r = self.radius
        self.alive = True
        self.t = 0.0
        self.flash = 0.0
        self.angle = 0.0      # draw rotation in degrees
        self.fire_mult = world.diff[2] * world.rate_scale
        self.alpha = 255
        self.offscreen_ok = False

    # ---- helpers ----------------------------------------------------------
    @property
    def player(self):
        return self.world.player

    def shoot(self, angle, speed=260, color=MAGENTA, radius=6, dmg=12, **kw):
        self.world.enemy_shot(self.x, self.y, angle, speed, color, radius, dmg, **kw)

    def ring(self, n, speed, color=MAGENTA, offset=0.0, radius=6, dmg=12):
        for i in range(n):
            self.shoot(offset + math.tau * i / n, speed, color, radius, dmg)

    def fan(self, center, n, spread, speed, color=MAGENTA, radius=6, dmg=12):
        for i in range(n):
            a = center + (i - (n - 1) / 2) * spread
            self.shoot(a, speed, color, radius, dmg)

    def face_velocity(self):
        if abs(self.vx) + abs(self.vy) > 5:
            self.angle = A.angle_to(-self.vx, -self.vy)

    def on_screen(self):
        return -40 < self.x < WIDTH + 40 and -40 < self.y < HEIGHT + 40

    # ---- lifecycle ----------------------------------------------------------
    def hit(self, dmg, x=None, y=None):
        if not self.alive:
            return 0
        dmg *= (1 - self.armor)
        self.hp -= dmg
        self.flash = 0.08
        if self.armor > 0 and x is not None:
            self.world.fx.sparks(x, y, (255, 230, 150), 3, 260)
            self.world.audio.play("armor", 0.6)
        if self.hp <= 0:
            self.die()
        return dmg

    def die(self):
        self.alive = False
        self.world.on_enemy_killed(self)
        size = max(60, self.img.get_width() * 1.4)
        self.world.fx.explode(self.x, self.y, size, self.color)
        self.world.audio.play("explode_small" if size < 110 else "explode_big", pan=self.x / WIDTH)
        self.world.fx.shake(0.12 if size < 110 else 0.3)

    def update(self, dt):
        self.t += dt
        self.flash = max(0, self.flash - dt)
        self.think(dt)
        self.x += self.vx * dt
        self.y += self.vy * dt
        if self.t > 2 and not (-200 < self.x < WIDTH + 200 and -260 < self.y < HEIGHT + 120):
            self.alive = False  # left the arena

    def think(self, dt):
        pass

    def draw(self, surf, ox, oy):
        img = A.rotated(self.img, self.angle, 4) if self.angle else self.img
        x, y = self.x + ox - img.get_width() / 2, self.y + oy - img.get_height() / 2
        if self.alpha < 255:
            img = img.copy()
            img.set_alpha(self.alpha)
        surf.blit(img, (x, y))
        if self.flash > 0:
            w = A.soft_white(img) if self.is_boss else A.white_of(img)
            surf.blit(w, (x, y))

    def draw_glow(self, surf, ox, oy):
        """Engine/core glow drawn before the sprite."""
        g = A.glow(self.color, int(self.r * 1.3), 0.45)
        surf.blit(g, (self.x + ox - g.get_width() / 2, self.y + oy - g.get_height() / 2 - 8), special_flags=ADD)


# ------------------------------------------------------------------------------
class Scout(Enemy):
    """Fast, weak kamikaze: homes on the player, then commits to a dive."""
    sprite = "enemies/enemyRed1"
    scale = 0.5
    base_hp = 12
    score = 100
    radius = 18
    color = (255, 90, 70)
    drop = 0.04

    def __init__(self, world, x, y):
        super().__init__(world, x, y)
        self.speed = random.uniform(250, 310) * (1 + 0.15 * (world.rate_scale - 1))
        self.heading = math.atan2(HEIGHT, 0)
        self.committed = False
        self.shot = random.random() < 0.5

    def think(self, dt):
        p = self.player
        if not self.committed:
            want = aim(self, p)
            diff = (want - self.heading + math.pi) % math.tau - math.pi
            self.heading += max(-2.4 * dt, min(2.4 * dt, diff))
            if self.y > p.y - 120 or self.t > 5:
                self.committed = True
        self.speed += 120 * dt
        self.vx = math.cos(self.heading) * self.speed
        self.vy = math.sin(self.heading) * self.speed
        self.face_velocity()
        if self.shot and 120 < self.y < 300:
            self.shot = False
            self.shoot(aim(self, p), 300, ORANGE, 5, 10)
        if random.random() < 0.5:
            self.world.fx.particles.emit(self.x - self.vx * 0.04, self.y - self.vy * 0.04, 0, 0, 0.18, 10, 2,
                                         (255, 90, 50), "dot")


class Fighter(Enemy):
    """Moves to a station, strafes sinusoidally and fires aimed three-round bursts."""
    sprite = "enemies/enemyBlue2"
    scale = 0.55
    base_hp = 34
    score = 200
    radius = 24
    color = (90, 140, 255)
    drop = 0.11

    def __init__(self, world, x, y, slot_y=None):
        super().__init__(world, x, y)
        self.slot_y = slot_y or random.uniform(90, 260)
        self.cx = x
        self.amp = random.uniform(120, 260)
        self.freq = random.uniform(0.5, 0.9)
        self.phase = random.uniform(0, math.tau)
        self.cool = random.uniform(1.0, 2.0)
        self.burst = 0
        self.burst_t = 0
        self.life = random.uniform(13, 17)

    def think(self, dt):
        if self.t < self.life:
            tx = self.cx + math.sin(self.t * self.freq + self.phase) * self.amp
            tx = min(WIDTH - 60, max(60, tx))
            ty = self.slot_y + math.sin(self.t * 1.7) * 18
            self.vx = (tx - self.x) * 3
            self.vy = (ty - self.y) * 2.5
        else:
            self.vy = min(self.vy + 400 * dt, 420)
            self.vx *= 0.98
        self.cool -= dt * self.fire_mult
        if self.cool <= 0 and self.y > 30:
            self.cool = 1.9
            self.burst = 3
        if self.burst > 0:
            self.burst_t -= dt
            if self.burst_t <= 0:
                self.burst -= 1
                self.burst_t = 0.12
                self.shoot(aim(self, self.player), 320, MAGENTA, 6, 12)
                self.world.audio.play("enemy_shoot", 0.7, self.x / WIDTH)


class Tank(Enemy):
    """Slow armored gunship: rotating bullet rings and heavy shells."""
    sprite = "enemies/enemyBlack4"
    scale = 0.85
    base_hp = 170
    score = 450
    radius = 38
    armor = 0.35
    color = (255, 170, 60)
    drop = 0.5
    ram_damage = 35

    def __init__(self, world, x, y):
        super().__init__(world, x, y)
        self.stop_y = random.uniform(130, 220)
        self.cool_ring = 1.5
        self.cool_shell = 2.6
        self.ring_off = 0
        self.life = 22

    def think(self, dt):
        if self.t < self.life:
            self.vy = (self.stop_y - self.y) * 1.2
            self.vx = math.sin(self.t * 0.4) * 50
        else:
            self.vy = min(self.vy + 80 * dt, 120)
        self.cool_ring -= dt * self.fire_mult
        self.cool_shell -= dt * self.fire_mult
        if self.y > 40:
            if self.cool_ring <= 0:
                self.cool_ring = 2.8
                self.ring_off += 0.13
                self.ring(14, 170, ORANGE, self.ring_off, 7, 14)
                self.world.audio.play("enemy_heavy", 0.6, self.x / WIDTH)
            if self.cool_shell <= 0:
                self.cool_shell = 3.4
                self.fan(aim(self, self.player), 3, 0.25, 210, RED, 11, 22)


class Sniper(Enemy):
    """Warps in, paints the player with a targeting laser, locks, fires a hypersonic round, relocates."""
    sprite = "enemies/enemyGreen3"
    scale = 0.55
    base_hp = 40
    score = 300
    radius = 22
    color = (120, 255, 120)
    drop = 0.12

    def __init__(self, world, x, y):
        super().__init__(world, x, random.uniform(70, 150))
        self.state = "warp"
        self.timer = 0.5
        self.shots = 3
        self.aim_angle = math.pi / 2
        self.tx = self.x
        self.alpha = 0
        world.fx.ring(self.x, self.y, 50, 6, 0.5, (120, 255, 150), 2)
        world.audio.play("teleport", 0.6)

    def think(self, dt):
        self.timer -= dt
        p = self.player
        self.vx = self.vy = 0
        if self.state == "warp":
            self.alpha = int(255 * (1 - max(0, self.timer) / 0.5))
            if self.timer <= 0:
                self.state, self.timer = "aim", 1.3 / max(0.7, self.fire_mult)
                self.world.audio.play("laser_charge", 0.5)
        elif self.state == "aim":
            self.alpha = 255
            if self.timer > 0.28:
                want = aim(self, p)
                diff = (want - self.aim_angle + math.pi) % math.tau - math.pi
                self.aim_angle += diff * min(1, 8 * dt)
            self.angle = A.angle_to(-math.cos(self.aim_angle), -math.sin(self.aim_angle))
            if self.timer <= 0:
                self.shoot(self.aim_angle, 950, (255, 255, 120), 7, 22)
                self.world.audio.play("sniper", 0.7, self.x / WIDTH)
                self.world.fx.particles.emit(self.x, self.y, 0, 0, 0.15, 70, 20, (255, 255, 150), "flare")
                self.shots -= 1
                self.state, self.timer = "move", 0.7
                self.tx = min(WIDTH - 80, max(80, self.x + random.choice([-1, 1]) * random.uniform(200, 420)))
        elif self.state == "move":
            self.vx = (self.tx - self.x) * 6
            self.angle *= 0.9
            if self.timer <= 0:
                if self.shots > 0:
                    self.state, self.timer = "aim", 1.3 / max(0.7, self.fire_mult)
                    self.world.audio.play("laser_charge", 0.5)
                else:
                    self.state, self.timer = "leave", 3
        else:
            self.vy = -300

    def draw(self, surf, ox, oy):
        if self.state == "aim":
            k = self.timer
            locked = k <= 0.28
            ex = self.x + math.cos(self.aim_angle) * 1500
            ey = self.y + math.sin(self.aim_angle) * 1500
            col = (255, 255, 120) if locked and int(self.t * 30) % 2 else (255, 60, 60)
            pygame.draw.line(surf, col, (self.x + ox, self.y + oy), (ex + ox, ey + oy), 2 if locked else 1)
            g = A.glow((255, 80, 80), 20, 0.8)
            surf.blit(g, (self.x + ox - 20, self.y + oy - 20), special_flags=ADD)
        super().draw(surf, ox, oy)


class Swarmer(Enemy):
    """Small drone. Flies in rotating formation around its group; breaks off to dive when close."""
    sprite = "enemies/ufoRed"
    scale = 0.4
    base_hp = 9
    score = 60
    radius = 16
    color = (255, 80, 120)
    drop = 0.03
    ram_damage = 15

    def __init__(self, world, group, idx, n):
        super().__init__(world, group.x, group.y)
        self.group = group
        self.idx, self.n = idx, n
        self.diving = False
        self.spin = random.uniform(200, 300)

    def think(self, dt):
        g = self.group
        p = self.player
        if not self.diving:
            a = g.rot + math.tau * self.idx / self.n
            tx = g.x + math.cos(a) * g.radius
            ty = g.y + math.sin(a) * g.radius * 0.6
            self.vx = (tx - self.x) * 6
            self.vy = (ty - self.y) * 6
            if g.dive or (abs(p.x - self.x) < 140 and p.y - self.y < 260 and random.random() < 0.02):
                self.diving = True
                a = aim(self, p)
                self.vx, self.vy = math.cos(a) * 340, math.sin(a) * 340
        else:
            a = aim(self, p)
            sp = math.hypot(self.vx, self.vy) + 60 * dt
            want_x, want_y = math.cos(a) * sp, math.sin(a) * sp
            k = 1.4 * dt if self.y < p.y - 40 else 0
            self.vx += (want_x - self.vx) * k
            self.vy += (want_y - self.vy) * k
        self.angle = (self.t * self.spin) % 360
        if random.random() < 0.0035 * self.fire_mult and self.y > 40:
            self.shoot(aim(self, p), 230, MAGENTA, 5, 10)

    def update(self, dt):
        super().update(dt)
        if self.t > 25:
            self.alive = False


class SwarmGroup:
    """Formation controller for swarmers (not an enemy itself)."""

    def __init__(self, x, y, vx):
        self.x, self.y, self.vx = x, y, vx
        self.rot = 0.0
        self.radius = 70
        self.t = 0.0
        self.dive = False

    def update(self, dt, player):
        self.t += dt
        self.rot += dt * 1.6
        self.y += 70 * dt
        self.x += self.vx * dt + math.sin(self.t * 1.3) * 90 * dt
        if self.x < 120 or self.x > WIDTH - 120:
            self.vx = -self.vx
        self.x += (player.x - self.x) * 0.25 * dt
        if self.y > player.y - 280 or self.t > 9:
            self.dive = True


class Elite(Enemy):
    """Shielded ace: orbits the player, blinks between positions, spiral and homing attacks."""
    sprite = "enemies/spaceShips_008"
    scale = 0.8
    base_hp = 300
    score = 1500
    radius = 36
    color = (200, 120, 255)
    drop = 1.0
    ram_damage = 30

    def __init__(self, world, x, y):
        super().__init__(world, x, y)
        self.shield = 120 * world.diff[1] * world.hp_scale
        self.max_shield = self.shield
        self.orbit = random.uniform(0, math.tau)
        self.blink = 4.0
        self.blinking = 0.0
        self.attack = 2.0
        self.pattern = 0
        self.spiral = 0.0
        self.spiral_a = 0.0
        self.life = 30

    def hit(self, dmg, x=None, y=None):
        if self.shield > 0 and self.alive:
            self.shield -= dmg
            self.flash = 0.05
            if x is not None:
                self.world.fx.sparks(x, y, (200, 140, 255), 3, 200)
            if self.shield <= 0:
                self.world.fx.ring(self.x, self.y, 30, 110, 0.4, (200, 120, 255), 3)
                self.world.audio.play("shield_down", 0.7)
            return dmg
        return super().hit(dmg, x, y)

    def think(self, dt):
        p = self.player
        if self.blinking > 0:
            self.blinking -= dt
            self.alpha = int(255 * abs(self.blinking - 0.25) / 0.25)
            if self.blinking <= 0.25 and not getattr(self, "_moved", False):
                self._moved = True
                self.world.fx.ring(self.x, self.y, 50, 5, 0.25, self.color, 2)
                self.orbit += random.choice([-1, 1]) * random.uniform(1.2, 2.2)
                self.x, self.y = self._orbit_point()
                self.world.fx.ring(self.x, self.y, 5, 60, 0.3, self.color, 2)
            if self.blinking <= 0:
                self.alpha = 255
            self.vx = self.vy = 0
            return
        if self.t > self.life:
            self.vy = -260
            self.vx = 0
            return
        self.orbit += dt * 0.35
        tx, ty = self._orbit_point()
        self.vx = (tx - self.x) * 2.2
        self.vy = (ty - self.y) * 2.2
        self.angle = max(-20, min(20, -self.vx * 0.05))
        self.blink -= dt
        if self.blink <= 0 and self.t > 3:
            self.blink = random.uniform(3.5, 5)
            self.blinking = 0.5
            self._moved = False
            self.world.audio.play("teleport", 0.7)
        if self.spiral > 0:
            self.spiral -= dt
            self.spiral_a += dt * 7
            if int(self.spiral * 30) % 2 == 0:
                self.shoot(self.spiral_a, 200, PURPLE, 6, 12)
                self.shoot(self.spiral_a + math.pi, 200, PURPLE, 6, 12)
        self.attack -= dt * self.fire_mult
        if self.attack <= 0 and self.y > 40:
            self.pattern = (self.pattern + 1) % 3
            if self.pattern == 0:
                self.spiral = 1.0
                self.attack = 2.2
            elif self.pattern == 1:
                self.fan(aim(self, p), 7, 0.16, 300, MAGENTA, 6, 12)
                self.attack = 1.6
            else:
                for i in range(3):
                    self.shoot(aim(self, p) + (i - 1) * 0.6, 150, (230, 80, 255), 9, 16, home=1.2, life=3.0)
                self.attack = 2.0
            self.world.audio.play("enemy_heavy", 0.7, self.x / WIDTH)

    def _orbit_point(self):
        p = self.player
        x = p.x + math.cos(self.orbit) * 300
        y = min(HEIGHT * 0.45, p.y - 220 + math.sin(self.orbit) * 120)
        return min(WIDTH - 80, max(80, x)), max(70, y)

    def draw(self, surf, ox, oy):
        super().draw(surf, ox, oy)
        if self.shield > 0 and self.alpha > 200:
            k = self.shield / self.max_shield
            col = (int(120 * k + 40), int(60 * k + 20), int(200 * k + 55))
            pygame.draw.circle(surf, col, (int(self.x + ox), int(self.y + oy)), 52, 2)
            g = A.glow((160, 90, 255), 56, 0.25 + 0.6 * self.flash / 0.05 if self.flash else 0.25)
            surf.blit(g, (self.x + ox - 56, self.y + oy - 56), special_flags=ADD)


# ---- hazards ---------------------------------------------------------------------
METEORS = {
    "big": (["meteorGrey_big1", "meteorGrey_big2", "meteorBrown_big3", "meteorBrown_big4"], 70, 40, 60, 30),
    "med": (["meteorGrey_med1", "meteorBrown_med1", "meteorGrey_med2"], 28, 22, 30, 18),
    "small": (["meteorGrey_small1", "meteorBrown_small2", "meteorGrey_small2"], 10, 13, 15, 10),
}


class Asteroid(Enemy):
    is_hazard = True
    color = (200, 160, 120)
    drop = 0.03

    def __init__(self, world, x, y, size="big", vx=None, vy=None):
        names, hp, r, score, ram = METEORS[size]
        self.sprite = "environment/" + random.choice(names)
        self.scale = 1.0
        self.base_hp = hp
        self.score = score
        self.radius = r
        self.ram_damage = ram
        super().__init__(world, x, y)
        self.max_hp = self.hp = hp * world.hp_scale ** 0.5
        self.size = size
        self.vx = vx if vx is not None else random.uniform(-60, 60)
        self.vy = vy if vy is not None else random.uniform(90, 180)
        self.spin = random.uniform(-90, 90)

    def think(self, dt):
        self.angle = (self.angle + self.spin * dt) % 360 or 0.01

    def hit(self, dmg, x=None, y=None):
        self.world.fx.sparks(x or self.x, y or self.y, (200, 170, 140), 2, 160)
        return super().hit(dmg, x, y)

    def die(self):
        self.alive = False
        self.world.on_enemy_killed(self)
        fx = self.world.fx
        fx.burst(self.x, self.y, (170, 140, 110), 14, 200, 0.6, 16, "smoke", 2)
        fx.burst(self.x, self.y, (255, 200, 150), 10, 260, 0.35, 10)
        self.world.audio.play("rock", pan=self.x / WIDTH)
        nxt = {"big": "med", "med": "small"}.get(self.size)
        if nxt:
            for s in (-1, 1):
                self.world.spawn(Asteroid(self.world, self.x + s * 10, self.y, nxt,
                                          self.vx + s * random.uniform(50, 110), self.vy * 0.8))

    def draw_glow(self, surf, ox, oy):
        pass


class Mine(Enemy):
    """Drifting proximity mine; detonates into a ring of shrapnel."""
    is_hazard = True
    base_hp = 20
    score = 80
    radius = 18
    color = (255, 60, 60)
    drop = 0.0
    ram_damage = 25
    sprite = "environment/station/spaceStation_028"
    scale = 0.0

    def __init__(self, world, x, y):
        self.world = world
        self.x, self.y = x, y
        self.vx, self.vy = random.uniform(-30, 30), random.uniform(50, 90)
        self.max_hp = self.hp = self.base_hp * world.hp_scale
        self.r = self.radius
        self.alive = True
        self.t = random.uniform(0, 3)
        self.flash = 0
        self.angle = 0
        self.alpha = 255
        self.armed = -1.0
        self.fire_mult = 1
        self.img = None

    def think(self, dt):
        p = self.player
        if self.armed < 0 and p.alive and math.hypot(p.x - self.x, p.y - self.y) < 140:
            self.armed = 0.7
            self.world.audio.play("laser_charge", 0.4)
        if self.armed >= 0:
            self.armed -= dt
            self.vx *= 0.9
            self.vy *= 0.9
            if self.armed <= 0:
                self.die()

    def die(self):
        if not self.alive:
            return
        self.alive = False
        self.world.on_enemy_killed(self)
        self.world.fx.explode(self.x, self.y, 110, (255, 80, 60))
        self.world.audio.play("explode_small", pan=self.x / WIDTH)
        self.ring(12, 200, RED, self.t, 6, 12)
        p = self.player
        if math.hypot(p.x - self.x, p.y - self.y) < 90:
            p.damage(25)

    def draw(self, surf, ox, oy):
        x, y = int(self.x + ox), int(self.y + oy)
        rate = 3 if self.armed < 0 else 18
        pulse = 0.5 + 0.5 * math.sin(self.t * rate)
        surf.blit(A.glow((255, 40, 40), 30, 0.3 + 0.6 * pulse), (x - 30, y - 30), special_flags=ADD)
        for i in range(8):
            a = self.t * 1.5 + i * math.tau / 8
            pygame.draw.line(surf, (110, 110, 130), (x, y), (x + math.cos(a) * 20, y + math.sin(a) * 20), 3)
        pygame.draw.circle(surf, (50, 50, 64), (x, y), 14)
        pygame.draw.circle(surf, (120, 120, 140), (x, y), 14, 2)
        c = (255, int(80 + 175 * pulse), 80) if self.armed >= 0 else (255, 50, 50)
        pygame.draw.circle(surf, c, (x, y), 5 + int(2 * pulse))
        if self.flash > 0:
            pygame.draw.circle(surf, (255, 255, 255), (x, y), 14)

    def draw_glow(self, surf, ox, oy):
        pass


# ------------------------------------------------------------------------------
class Morpher(Enemy):
    """Transforming raider: streaks in as an armoured jet, unfolds into a turret to fire, then folds up and dives."""
    sprite = "bosses/parts/spaceShips_006"
    scale = 0.3
    base_hp = 36
    score = 350
    radius = 26
    color = (255, 80, 100)
    drop = 0.16

    def __init__(self, world, x, y):
        super().__init__(world, x, y)
        self.wing = A.image("bosses/parts/spaceParts_098", 0.3)
        self.wing_f = pygame.transform.flip(self.wing, True, False)
        self.mode = "jet"
        self.ty = random.uniform(120, 300)
        self.vx = random.uniform(-60, 60)
        self.vy = 460
        self.open = 0.0
        self.timer = 0.0
        self.cool = 0.4
        self.volley = 0

    def think(self, dt):
        self.armor = 0.6 if self.open < 0.5 else 0.0
        if self.mode == "jet":
            if self.y >= self.ty:
                self.mode = "unfold"
                self.world.audio.play("armor", 0.4, self.x / WIDTH)
        elif self.mode == "unfold":
            self.vx *= 0.9
            self.vy *= 0.85
            self.open = min(1.0, self.open + dt * 2.6)
            if self.open >= 1:
                self.mode = "turret"
                self.timer = 3.4
                self.world.fx.ring(self.x, self.y, 10, 70, 0.3, self.color, 2)
        elif self.mode == "turret":
            self.vx = math.sin(self.t * 2) * 30
            self.vy = 0
            self.timer -= dt
            self.cool -= dt * self.fire_mult
            if self.cool <= 0:
                self.cool = 0.85
                self.volley += 1
                if self.volley % 2:
                    self.ring(10, 170, (255, 110, 120), self.t)
                else:
                    self.fan(aim(self, self.player), 3, 0.2, 280, MAGENTA)
                self.world.audio.play("enemy_shoot", 0.6, self.x / WIDTH)
            if self.timer <= 0:
                self.mode = "fold"
        elif self.mode == "fold":
            self.open = max(0.0, self.open - dt * 3.2)
            if self.open <= 0:
                self.mode = "dive"
                a = aim(self, self.player)
                self.vx, self.vy = math.cos(a) * 520, math.sin(a) * 520
                self.world.audio.play("dash", 0.5, self.x / WIDTH)
        if self.mode in ("jet", "dive"):
            self.angle = A.angle_to(-self.vx, -self.vy)
            if random.random() < 0.6:
                self.world.fx.particles.emit(self.x, self.y, -self.vx * 0.2, -self.vy * 0.2, 0.25, 12, 3,
                                             (255, 140, 90), "dot", 1)
        else:
            self.angle *= 0.85

    def draw(self, surf, ox, oy):
        o = self.open
        spread = 10 + 26 * o
        for img, side in ((self.wing, -1), (self.wing_f, 1)):
            rimg = A.rotated(img, self.angle + side * -75 * o, 5)
            wx = self.x + ox + side * spread - rimg.get_width() / 2
            wy = self.y + oy - 4 - 8 * o - rimg.get_height() / 2
            surf.blit(rimg, (wx, wy))
            if self.flash > 0:
                surf.blit(A.white_of(rimg), (wx, wy))
        if o > 0.5:
            surf.blit(A.glow(self.color, 34, 0.5 * o), (self.x + ox - 34, self.y + oy - 34), special_flags=ADD)
        super().draw(surf, ox, oy)


class Splitter(Enemy):
    """Bio-cell that divides into two smaller, faster cells when destroyed (three generations)."""
    sprite = "enemies/ufoGreen"
    scale = 0.75
    color = (120, 255, 140)
    radius = 32
    GEN = [(0.75, 42, 150, 32), (0.52, 18, 90, 22), (0.34, 7, 50, 14)]   # scale, hp, score, radius

    def __init__(self, world, x, y, gen=0, vx=None):
        super().__init__(world, x, y)
        self.gen = gen
        sc, hp, self.score, self.r = self.GEN[gen]
        self.img = A.tint_sprite(A.image(self.sprite, sc), (60, 255, 120), 0.25) if gen == 0 else \
            Splitter._img(sc)
        self.white = A.white_of(self.img)
        self.max_hp = self.hp = hp * world.diff[1] * world.hp_scale
        self.drop = 0.08 if gen == 0 else 0.02
        self.vx = random.uniform(-40, 40) if vx is None else vx
        self.vy = 70 + 35 * gen
        self.cool = random.uniform(0.8, 2.0)
        self.spin = random.choice([-1, 1]) * (60 + 60 * gen)

    _cache = {}

    @staticmethod
    def _img(sc):
        img = Splitter._cache.get(sc)
        if img is None:
            img = Splitter._cache[sc] = A.tint_sprite(A.image("enemies/ufoGreen", sc), (60, 255, 120), 0.25)
        return img

    def think(self, dt):
        self.vx *= 0.99
        if self.x < 40 or self.x > WIDTH - 40:
            self.vx = -self.vx * 0.8
            self.x = min(WIDTH - 40, max(40, self.x))
        self.vy = 70 + 35 * self.gen + math.sin(self.t * 3) * 20
        self.angle = (self.angle + self.spin * dt) % 360
        self.cool -= dt * self.fire_mult
        if self.cool <= 0 and self.y > 20:
            self.cool = 2.2 - 0.4 * self.gen
            if self.gen == 0:
                self.ring(8, 150, (120, 255, 140), self.t)
            else:
                self.shoot(aim(self, self.player), 230 + 30 * self.gen, (160, 255, 120), 5, 10)

    def die(self):
        super().die()
        if self.gen < 2:
            w = self.world
            w.fx.burst(self.x, self.y, self.color, 16, 260, 0.4, 8)
            for side in (-1, 1):
                w.spawn(Splitter(w, self.x + side * self.r * 0.6, self.y, self.gen + 1, side * random.uniform(120, 190)))


ENEMY_TYPES = {"scout": Scout, "fighter": Fighter, "tank": Tank, "sniper": Sniper, "elite": Elite,
               "morpher": Morpher, "splitter": Splitter}
