"""Player ship: movement, dash, primary/secondary weapons, shield and hull."""
import math
import random
import pygame

from . import assets as A
from .config import WIDTH, HEIGHT, SHIPS, WEAPONS, WEAPON_ORDER, MAX_WEAPON_LEVEL, CYAN, GOLD, WHITE
from .projectiles import Missile

ADD = pygame.BLEND_ADD
SCALE = 0.72


class Player:
    def __init__(self, world, ship_key):
        self.world = world
        self.cfg = SHIPS[ship_key]
        self.ship_key = ship_key
        self.img = A.image(f"player/{self.cfg['sprite']}", SCALE)
        self.white = A.white_of(self.img)
        self.flames = [A.image(f"effects/fire{i:02d}", 1.1) for i in (11, 14, 15, 14)]
        self.shield_img = A.image("effects/shield3", 0.78)
        self.missile_img = A.image("projectiles/spaceMissiles_001", 0.7)
        self.lasers = {
            "pulse": A.image("projectiles/laserBlue07", 0.8),
            "pulse_s": A.image("projectiles/laserBlue01", 0.7),
            "plasma": A.image("projectiles/laserGreen11", 1.0),
            "plasma_big": A.image("projectiles/laserGreen10", 1.25),
            "scatter": A.image("projectiles/laserRed06", 0.65),
        }
        self.glows = {
            "pulse": A.glow((40, 160, 255), 16, 0.7),
            "plasma": A.glow((60, 255, 140), 24, 0.75),
            "scatter": A.glow((255, 110, 40), 14, 0.7),
        }
        self.max_hull = self.cfg["hull"]
        self.max_shield = self.cfg["shield"]
        self.speed = self.cfg["speed"]
        self.r = 9          # tiny hitbox (shown as glowing core)
        self.body_r = 26    # for pickups / ramming
        self.lives = 3
        self.weapons = {"pulse": 1}
        self.weapon = "pulse"
        self.reset_position()
        self.hull = self.max_hull
        self.shield = self.max_shield
        self.missiles = 6
        self.max_missiles = 12
        self.bombs = 2
        self.alive = True
        self.dead_timer = 0.0
        self.game_over = False
        self.forms = {}      # stolen boss forms: key -> Form (kept for the whole run)
        from .transform import Transformer
        self.tf = Transformer(self)

    def reset_position(self):
        self.x, self.y = WIDTH / 2, HEIGHT - 110
        self.vx = self.vy = 0.0
        self.fire_cd = 0.0
        self.no_damage_t = 0.0
        self.invuln = 2.0
        self.invincible = 0.0
        self.double_score = 0.0
        self.dash_t = 0.0
        self.dash_cd = 0.0
        self.dash_dir = (0, -1)
        self.afterimages = []
        self.missile_regen = 0.0
        self.hit_flash = 0.0
        self.shield_flash = 0.0
        self.tilt = 0.0
        self.time = 0.0

    # ---- helpers ------------------------------------------------------------
    @property
    def level(self):
        return self.weapons[self.weapon]

    @property
    def vulnerable(self):
        return self.alive and self.invuln <= 0 and self.dash_t <= 0 and self.invincible <= 0 and not self.titan

    @property
    def titan(self):
        return self.tf.titan

    def add_weapon(self, kind):
        if kind in self.weapons:
            if self.weapons[kind] < MAX_WEAPON_LEVEL:
                self.weapons[kind] += 1
                self.world.audio.play("voice_upgrade")
            else:
                self.world.add_score(500, self.x, self.y - 40, "MAX +500")
        else:
            self.weapons[kind] = max(1, self.weapons.get(self.weapon, 1) - 1)
            self.world.audio.play("voice_powerup")
        self.weapon = kind

    def add_form(self, key):
        """Graft a defeated boss's ability onto the ship (or level it up). Returns the Form."""
        from .forms import FORMS
        f = self.forms.get(key)
        if f is None:
            f = self.forms[key] = FORMS[key](self)
        else:
            f.level_up()
        return f

    def cycle_weapon(self, d=1):
        owned = [w for w in WEAPON_ORDER if w in self.weapons]
        if len(owned) > 1:
            i = owned.index(self.weapon)
            self.weapon = owned[(i + d) % len(owned)]
            self.world.audio.play("ui_toggle")

    # ---- update ---------------------------------------------------------------
    def update(self, dt, inp):
        self.time += dt
        w = self.world
        if not self.alive:
            self.dead_timer -= dt
            if self.dead_timer <= 0 and not self.game_over:
                if self.lives > 0:
                    self.respawn()
                else:
                    self.game_over = True
            return
        for k in ("invuln", "invincible", "double_score", "dash_cd", "hit_flash", "shield_flash", "fire_cd"):
            setattr(self, k, max(0.0, getattr(self, k) - dt))
        self.no_damage_t += dt
        if self.no_damage_t > 3.0 and self.shield < self.max_shield:
            self.shield = min(self.max_shield, self.shield + 14 * dt)
        if self.missiles < self.max_missiles:
            self.missile_regen += dt
            if self.missile_regen >= 3.0:
                self.missile_regen = 0
                self.missiles += 1

        # movement
        mx, my = inp.move
        if inp.steer is not None:
            tx, ty = inp.steer
            dx, dy = tx - self.x, ty - self.y
            d = math.hypot(dx, dy)
            if d > 6:
                k = min(1.0, d / 120)
                mx, my = dx / d * k, dy / d * k
            else:
                mx, my = 0, 0
        mag = math.hypot(mx, my)
        if mag > 1:
            mx, my = mx / mag, my / mag
        if self.dash_t > 0:
            self.dash_t -= dt
            self.vx, self.vy = self.dash_dir[0] * 1500, self.dash_dir[1] * 1500
            if int(self.dash_t * 100) % 2 == 0:
                self.afterimages.append([self.x, self.y, 0.35])
            w.bg.boost = max(w.bg.boost, 0.6)
        else:
            spd = self.speed * self.tf.speed_mult()
            tvx, tvy = mx * spd, my * spd
            k = min(1.0, 16 * dt)
            self.vx += (tvx - self.vx) * k
            self.vy += (tvy - self.vy) * k
            if inp.dash and self.dash_cd <= 0:
                d = (mx, my) if mag > 0.1 else (0, -1)
                n = math.hypot(*d)
                self.dash_dir = (d[0] / n, d[1] / n)
                self.dash_t = 0.16
                self.dash_cd = self.cfg["dash_cd"] * self.tf.dash_mult()
                for f in self.forms.values():
                    f.on_dash(self.x, self.y)
                w.audio.play("dash")
                w.fx.ring(self.x, self.y, 10, 70, 0.3, CYAN, 2)
        gx, gy = w.pull(self.x, self.y)
        self.x = min(WIDTH - 30, max(30, self.x + (self.vx + gx) * dt))
        self.y = min(HEIGHT - 34, max(40, self.y + (self.vy + gy) * dt))
        self.tilt += (max(-1, min(1, self.vx / self.speed)) - self.tilt) * min(1, 10 * dt)
        for a in self.afterimages:
            a[2] -= dt
        self.afterimages = [a for a in self.afterimages if a[2] > 0]

        # engine trail
        f = w.fx.particles.emit
        f(self.x + random.uniform(-6, 6), self.y + 30, random.uniform(-15, 15), random.uniform(160, 240),
          0.22, 12, 2, (80, 170, 255), "dot", 1)

        # weapons
        if (inp.fire or w.save.settings["autofire"]) and self.fire_cd <= 0:
            self.fire()
        if inp.missile:
            self.launch_missiles()
        if inp.bomb:
            self.nova_bomb()
        if inp.swap:
            self.cycle_weapon(inp.swap)
        if inp.transform:
            self.tf.cycle(inp.transform)
        if inp.overdrive:
            self.tf.overdrive()
        self.tf.update(dt)
        for f in self.forms.values():
            f.update(dt)

    def fire(self):
        w = self.world
        lv = self.level
        kind = self.weapon
        x, y = self.x, self.y - 26
        dm, spr = self.tf.dmg_mult(), self.tf.spread_mult()
        sp = w.pbullets.spawn
        if kind == "pulse":
            self.fire_cd = 0.11 - 0.006 * lv
            img, g = self.lasers["pulse"], self.glows["pulse"]
            dmg = (9 + lv) * dm
            shots = {
                1: [(-8, 0), (8, 0)],
                2: [(0, 0), (-10, -4), (10, 4)],
                3: [(-7, 0), (7, 0), (-14, -7), (14, 7)],
                4: [(-10, 0), (0, 0), (10, 0), (-16, -9), (16, 9)],
                5: [(-10, 0), (0, 0), (10, 0), (-16, -8), (16, 8), (-20, -22), (20, 22)],
            }[lv]
            for ox, ang in shots:
                ox, ang = ox * min(1.0, spr), ang * spr
                a = math.radians(ang) - math.pi / 2
                sp(x + ox, y, math.cos(a) * 1150, math.sin(a) * 1150, dmg, 8,
                   img if abs(ang) < 15 * spr else self.lasers["pulse_s"], g)
            w.audio.play("shoot_pulse", pan=self.x / WIDTH)
            w.fx.particles.emit(x, y + 4, 0, -30, 0.06, 34, 20, (60, 170, 255), "flare")
        elif kind == "plasma":
            self.fire_cd = 0.22 - 0.012 * lv
            g = self.glows["plasma"]
            dmg = (24 + 4 * lv) * dm
            pierce = 1 + lv // 2
            big = self.lasers["plasma_big"] if lv >= 3 else self.lasers["plasma"]
            pattern = {1: [(0, 0)], 2: [(0, 0)], 3: [(-12, 0), (12, 0)], 4: [(-16, -3), (0, 0), (16, 3)],
                       5: [(-18, -4), (0, 0), (18, 4)]}[lv]
            for ox, ang in pattern:
                ox, ang = ox * min(1.0, spr), ang * spr
                a = math.radians(ang) - math.pi / 2
                b = sp(x + ox, y, math.cos(a) * 900, math.sin(a) * 900, dmg, 14, big, g, pierce=pierce,
                       accel=500)
                if b is not None and lv == 5:
                    b.home = 2.0
            if lv == 2:
                for s in (-1, 1):
                    a = math.radians(6 * s) - math.pi / 2
                    sp(x + 14 * s, y + 6, math.cos(a) * 900, math.sin(a) * 900, dmg * 0.5, 9,
                       self.lasers["plasma"], g, pierce=1)
            w.audio.play("shoot_plasma", pan=self.x / WIDTH)
            w.fx.particles.emit(x, y + 4, 0, -30, 0.08, 48, 26, (60, 255, 150), "flare")
        else:
            self.fire_cd = 0.32 - 0.02 * lv
            n = 5 + lv * 2
            spread = math.radians(28 + 6 * lv) * spr
            img, g = self.lasers["scatter"], self.glows["scatter"]
            for i in range(n):
                a = -math.pi / 2 - spread / 2 + spread * i / (n - 1) + random.uniform(-0.03, 0.03)
                s = random.uniform(800, 1000)
                sp(x, y, math.cos(a) * s, math.sin(a) * s, (8 + lv) * dm, 8, img, g,
                   life=(0.42 + 0.03 * lv) * (1.4 if spr < 1 else 1.0))
            w.audio.play("shoot_scatter", pan=self.x / WIDTH)
            w.fx.particles.emit(x, y, 0, -30, 0.1, 60, 30, (255, 120, 40), "flare")

    def launch_missiles(self):
        w = self.world
        if self.missiles <= 0:
            w.audio.play("ui_error")
            return
        n = 2 if self.missiles >= 2 else 1
        self.missiles -= n
        for i in range(n):
            s = -1 if i == 0 else 1
            a = -math.pi / 2 + s * 0.9
            w.missiles.append(Missile(self.x + 18 * s, self.y, a, self.missile_img))
        w.audio.play("missile")

    def nova_bomb(self):
        w = self.world
        if self.bombs <= 0:
            w.audio.play("ui_error")
            return
        self.bombs -= 1
        self.invuln = max(self.invuln, 1.2)
        w.nova(self.x, self.y)
        for f in self.forms.values():
            f.on_bomb(self.x, self.y)

    # ---- damage -----------------------------------------------------------------
    def damage(self, amount):
        if not self.vulnerable:
            return False
        w = self.world
        amount *= w.diff[0]
        self.no_damage_t = 0
        if self.shield > 0:
            absorbed = min(self.shield, amount)
            self.shield -= absorbed
            amount -= absorbed
            self.shield_flash = 0.35
            w.fx.burst(self.x, self.y, (80, 200, 255), 10, 260, 0.35, 12)
            if self.shield <= 0:
                w.audio.play("shield_down")
                w.fx.ring(self.x, self.y, 20, 90, 0.4, (80, 200, 255), 3)
        if amount > 0:
            self.hull -= amount
            self.hit_flash = 0.15
            w.fx.hurt = 1.0
            w.fx.shake(0.45)
            w.fx.sparks(self.x, self.y, (255, 120, 80), 14, 320)
        else:
            w.fx.shake(0.2)
        w.audio.play("player_hit")
        self.invuln = 0.6
        w.on_player_hit()
        if self.hull <= 0:
            self.die()
        return True

    def die(self):
        w = self.world
        self.alive = False
        self.lives -= 1
        self.dead_timer = 2.2
        w.fx.explode(self.x, self.y, 180, (120, 200, 255), "sonic")
        w.fx.explode(self.x + 20, self.y - 10, 120, (255, 160, 60))
        w.fx.ring(self.x, self.y, 10, 300, 0.7, (120, 200, 255), 4)
        w.fx.shake(1.0)
        w.fx.do_flash(0.5)
        w.audio.play("explode_huge")
        w.slowmo(0.6)
        self.tf.on_death()
        for k in self.weapons:
            self.weapons[k] = max(1, self.weapons[k] - 1)

    def respawn(self):
        self.alive = True
        self.hull = self.max_hull
        self.shield = self.max_shield
        self.bombs = max(self.bombs, 2)
        self.reset_position()
        self.invuln = 3.0
        self.world.ebullets.clear()
        self.world.audio.play("voice_ready")
        for f in self.forms.values():
            f.on_respawn()

    # ---- draw -------------------------------------------------------------
    def draw(self, surf, ox, oy):
        if not self.alive:
            return
        x, y = self.x + ox, self.y + oy
        t = self.time
        for ax, ay, life in self.afterimages:
            ghost = self.white.copy()
            ghost.fill((40, 160, 255), special_flags=pygame.BLEND_RGB_MULT)
            ghost.set_alpha(int(life / 0.35 * 140))
            surf.blit(ghost, (ax + ox - ghost.get_width() / 2, ay + oy - ghost.get_height() / 2))
        for f in self.forms.values():
            f.draw_under(surf, ox, oy)
        self.tf.draw_under(surf, ox, oy)
        blink = self.invuln > 0 and self.invincible <= 0 and not self.titan and int(t * 20) % 2 == 0
        # engine flames
        fl = self.flames[int(t * 24) % 4]
        boost = 1.0 + max(0, -self.vy / self.speed) * 0.5 + (0.8 if self.dash_t > 0 else 0)
        flame = pygame.transform.smoothscale(fl, (fl.get_width(), int(fl.get_height() * boost)))
        for ex in (-11, 11):
            surf.blit(flame, (x + ex - flame.get_width() / 2, y + 18))
        g = A.glow((60, 150, 255), 34, 0.9)
        surf.blit(g, (x - 34, y + 22 - 34), special_flags=ADD)
        # hull (bank by squashing)
        img = self.tf.body_image(self.img)
        sx = 1 - abs(self.tilt) * 0.18
        if sx < 0.99:
            img = pygame.transform.smoothscale(img, (int(img.get_width() * sx), img.get_height()))
        if not blink:
            surf.blit(img, (x - img.get_width() / 2, y - img.get_height() / 2))
            if self.hit_flash > 0:
                wimg = pygame.transform.smoothscale(self.white, img.get_size())
                wimg.set_alpha(200)
                surf.blit(wimg, (x - img.get_width() / 2, y - img.get_height() / 2))
        # hitbox core
        pulse = 0.75 + 0.25 * math.sin(t * 8)
        surf.blit(A.glow((120, 230, 255), 12, pulse), (x - 12, y - 12), special_flags=ADD)
        pygame.draw.circle(surf, WHITE, (int(x), int(y)), 3)
        # shield bubble
        if self.shield > 0 and (self.shield_flash > 0 or self.shield / self.max_shield > 0.0):
            a = 40 + int(200 * self.shield_flash / 0.35) if self.shield_flash > 0 else 30 + int(25 * math.sin(t * 3))
            s = self.shield_img.copy()
            s.fill((120, 220, 255, a), special_flags=pygame.BLEND_RGBA_MULT)
            surf.blit(s, (x - s.get_width() / 2, y - s.get_height() / 2 - 4))
        if self.invincible > 0:
            hue = (t * 360) % 360
            c = pygame.Color(0)
            c.hsva = (hue, 80, 100, 100)
            surf.blit(A.glow((c.r, c.g, c.b), 64, 0.8, 1.5), (x - 64, y - 64), special_flags=ADD)
            pygame.draw.circle(surf, (c.r, c.g, c.b), (int(x), int(y)), 44 + int(3 * math.sin(t * 12)), 2)
        if self.double_score > 0:
            pygame.draw.circle(surf, GOLD, (int(x), int(y)), 50, 1)
        for f in self.forms.values():
            f.draw_over(surf, ox, oy)
        self.tf.draw_over(surf, ox, oy)
