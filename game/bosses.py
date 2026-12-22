"""Boss encounters. Attacks are generator scripts that yield wait times; each boss has 3 phases."""
import math
import random
import pygame

from . import assets as A
from .config import WIDTH, HEIGHT, MAGENTA, ORANGE, RED, PURPLE, GOLD
from .enemies import Enemy, Scout, Mine, SwarmGroup, Swarmer, aim
from .projectiles import Beam

ADD = pygame.BLEND_ADD
VIOLET = (190, 90, 255)
PINK = (255, 90, 170)


def piece_img(rel, scale, flip=False, tint=None, amount=0.3):
    """Cached (optionally mirrored / tinted) sprite for boss rigs."""
    key = (rel, scale, flip, tint, amount)
    img = _pieces.get(key)
    if img is None:
        img = A.image(rel, scale)
        if flip:
            img = pygame.transform.flip(img, True, False)
        if tint is not None:
            img = A.tint_sprite(img, tint, amount)
        _pieces[key] = img
    return img


_pieces = {}
soft_white = A.soft_white


class Piece:
    """One visual piece of a multi-part boss. Offsets are relative to the boss; it eases toward its targets,
    which is what makes transformations animate."""
    __slots__ = ("img", "x", "y", "a", "tx", "ty", "ta", "visible", "glow", "name")

    def __init__(self, name, img, x=0.0, y=0.0, a=0.0, glow=None):
        self.name, self.img = name, img
        self.x = self.tx = x
        self.y = self.ty = y
        self.a = self.ta = a
        self.visible = True
        self.glow = glow

    def to(self, x, y, a=None, snap=False):
        self.tx, self.ty = x, y
        if a is not None:
            self.ta = a
        if snap:
            self.x, self.y, self.a = self.tx, self.ty, self.ta


class Part:
    """A hittable sub-target of a boss. With hp=None it relays damage (times `share`) to the boss."""

    def __init__(self, x=0.0, y=0.0, r=30, hp=None, share=1.0, ram=0):
        self.x, self.y, self.r = x, y, r
        self.hp = self.max_hp = hp
        self.share = share
        self.ram = ram
        self.alive = True
        self.flash = 0.0
        self.show_bar = hp is not None


class Boss(Enemy):
    is_boss = True
    name = "BOSS"
    title = ""
    base_hp = 2500
    score = 25000
    drop = 0
    ram_damage = 40
    phase_at = (0.66, 0.33)
    theme_color = RED
    icon = None
    ghost = False          # body itself cannot be hit or rammed (e.g. twin bosses)

    def __init__(self, world, power=1.0):
        self.power = power
        super().__init__(world, WIDTH / 2, -220)
        self.max_hp = self.hp = self.base_hp * world.diff[1] * power
        self.fire_mult = world.diff[2] * (0.85 + 0.15 * power)
        self.state = "enter"
        self.phase = 0
        self.home_y = 170
        self.script = None
        self.wait = 1.0
        self.invuln = 0.0
        self.die_t = 0.0
        self.beams = []
        self.smoke_t = 0.0
        self.attack_i = 0
        self.parts = []
        self.rig = []
        self.rig_k = 5.0
        self.morph_t = 0.0
        self.morph_label = ""
        self.shells = []
        world.audio.play("spawn")

    # ---- framework -------------------------------------------------------
    def hp_frac(self):
        return max(0.0, self.hp / self.max_hp)

    def attacks(self):
        """Return list of generator factories for the current phase."""
        return []

    def next_script(self):
        lst = self.attacks()
        self.attack_i = (self.attack_i + random.randint(1, max(1, len(lst) - 1))) % len(lst)
        return lst[self.attack_i]()

    def can_damage(self):
        return self.state == "fight" and self.invuln <= 0 and self.morph_t <= 0

    def hit(self, dmg, x=None, y=None):
        if not self.can_damage():
            if x is not None:
                self.world.fx.sparks(x, y, (180, 200, 255), 2, 150)
            return 0
        self.hp -= dmg
        self.flash = 0.06
        if self.hp <= 0:
            self.hp = 0
            self.begin_death()
        else:
            f = self.hp_frac()
            new_phase = sum(1 for t in self.phase_at if f <= t)
            if new_phase > self.phase:
                self.enter_phase(new_phase)
        return dmg

    # ---- sub-parts ---------------------------------------------------------
    def live_parts(self):
        return [q for q in self.parts if q.alive]

    def priority_parts(self):
        """Parts that must be destroyed before the boss can be hurt (bot hint / HUD)."""
        return []

    def hit_part(self, part, dmg, x=None, y=None):
        if self.state != "fight" or not part.alive:
            return 0
        if part.hp is None:
            dealt = self.hit(dmg * part.share, x, y)
            if dealt:
                part.flash = 0.06
                if part.share < 1 and x is not None and random.random() < 0.4:
                    self.world.fx.sparks(x, y, (255, 230, 150), 2, 200)
            return dealt
        if self.morph_t > 0:
            return 0
        part.hp -= dmg
        part.flash = 0.06
        if part.hp <= 0:
            part.alive = False
            self.on_part_destroyed(part)
        return dmg

    def on_part_destroyed(self, part):
        w = self.world
        w.fx.explode(part.x, part.y, 130, ORANGE)
        w.audio.play("explode_big")
        w.fx.shake(0.35)
        w.add_score(1500, part.x, part.y, "+1500")

    def status_note(self):
        if self.morph_t > 0:
            return "TRANSFORMING", self.theme_color
        if self.invuln > 0 or self.state == "enter":
            return "INVULNERABLE", (150, 150, 170)
        return None

    def pull(self, x, y):
        """Extra velocity applied to the player (gravity wells)."""
        return 0.0, 0.0

    # ---- transformation ------------------------------------------------------
    def morph(self, label, dur=1.8):
        """Start a transformation: the boss is untouchable while the rig re-arranges itself."""
        self.morph_t = dur
        self.morph_label = label
        self.invuln = max(self.invuln, dur)
        self.script = None
        self.wait = dur + 0.4
        w = self.world
        w.audio.play("laser_charge")
        w.audio.play("teleport", 0.7)
        w.banner("TRANSFORMING", self.theme_color, dur, sub=label, small=True)

    def morph_tick(self, dt):
        w = self.world
        self.morph_t -= dt
        if self.rig and random.random() < 0.5:
            p = random.choice(self.rig)
            px, py = self.x + p.x, self.y + p.y
            w.fx.sparks(px, py, random.choice([GOLD, self.theme_color, (255, 255, 255)]), 3, 260)
            if random.random() < 0.3:
                w.audio.play("armor", 0.5, px / WIDTH)
        w.fx.shake(0.04)
        if self.morph_t <= 0:
            w.fx.ring(self.x, self.y, 30, 420, 0.6, self.theme_color, 5)
            w.fx.do_flash(0.25, self.theme_color)
            w.audio.play("explode_big", 0.7)
            self.on_morph_done()

    def on_morph_done(self):
        pass

    def morph_move(self, dt):
        self.move(dt)

    # ---- delayed-burst shells ------------------------------------------------
    def shell(self, x, y, a, speed, color, fuse, n, burst_speed, burst_color=None, radius=10, dmg=16):
        b = self.world.enemy_shot(x, y, a, speed, color, radius, dmg, accel=-speed / max(0.3, fuse) * 0.8)
        if b is not None:
            tag = object()
            b.tag = tag
            self.shells.append([b, tag, fuse, n, burst_speed, burst_color or color])

    def update_shells(self, dt):
        keep = []
        for s in self.shells:
            b, tag, fuse, n, sp, col = s
            if b.tag is not tag or not b.alive:
                continue
            s[2] = fuse - dt
            if s[2] <= 0:
                b.alive = False
                off = random.uniform(0, math.tau)
                for i in range(n):
                    self.shot(b.x, b.y, off + math.tau * i / n, sp, col, 6, 12)
                self.world.fx.ring(b.x, b.y, 6, 60, 0.25, col, 2)
                self.world.audio.play("explode_small", 0.35, b.x / WIDTH)
            else:
                keep.append(s)
        self.shells = keep

    # ---- rig -------------------------------------------------------------------
    def add_piece(self, name, img, x=0.0, y=0.0, a=0.0, glow=None):
        p = Piece(name, img, x, y, a, glow)
        self.rig.append(p)
        return p

    def piece(self, name):
        for p in self.rig:
            if p.name == name:
                return p
        return None

    def update_rig(self, dt):
        k = min(1.0, self.rig_k * dt)
        for p in self.rig:
            p.x += (p.tx - p.x) * k
            p.y += (p.ty - p.y) * k
            p.a += ((p.ta - p.a + 180) % 360 - 180) * k

    def draw_rig(self, surf, ox, oy):
        flick = self.state == "dying" and int(self.die_t * 14) % 2 == 0
        for p in self.rig:
            if not p.visible:
                continue
            img = A.rotated(p.img, p.a, 3)
            x = self.x + p.x + ox - img.get_width() / 2
            y = self.y + p.y + oy - img.get_height() / 2
            if p.glow is not None:
                g = A.glow(p.glow, int(img.get_width() * 0.6), 0.45)
                surf.blit(g, (x + img.get_width() / 2 - g.get_width() / 2,
                              y + img.get_height() / 2 - g.get_height() / 2), special_flags=ADD)
            if self.alpha < 255:
                img = img.copy()
                img.set_alpha(self.alpha)
            surf.blit(img, (x, y))
            if self.flash > 0:
                surf.blit(soft_white(img), (x, y))
            elif flick:
                wimg = A.white_of(img).copy()
                wimg.set_alpha(110)
                surf.blit(wimg, (x, y))

    def draw_part_bars(self, surf, ox, oy, color=(255, 90, 90)):
        for q in self.parts:
            if q.alive and q.show_bar and q.hp < q.max_hp:
                fw = 50
                px, py = q.x + ox, q.y + oy - q.r - 12
                pygame.draw.rect(surf, (40, 20, 30), (px - fw / 2, py, fw, 5))
                pygame.draw.rect(surf, color, (px - fw / 2, py, fw * max(0, q.hp) / q.max_hp, 5))

    # ---- phases & death --------------------------------------------------------
    def enter_phase(self, p):
        self.phase = p
        self.invuln = 1.2
        self.script = None
        self.wait = 1.0
        for b in self.beams:
            b.alive = False
        self.shells = []
        w = self.world
        w.fx.do_flash(0.4, self.theme_color)
        w.fx.shake(0.6)
        w.fx.ring(self.x, self.y, 40, 500, 0.8, self.theme_color, 5)
        w.fx.explode(self.x + random.uniform(-60, 60), self.y + random.uniform(-40, 40), 150, ORANGE)
        w.audio.play("explode_big")
        w.banner(f"PHASE {p + 1}", self.theme_color, 1.4, small=True)
        w.ebullets_to_score()

    def begin_death(self):
        self.state = "dying"
        self.die_t = 0.0
        self.morph_t = 0.0
        for b in self.beams:
            b.alive = False
        self.shells = []
        self.world.boss_dying(self)

    def update(self, dt):
        self.t += dt
        self.flash = max(0, self.flash - dt)
        self.invuln = max(0, self.invuln - dt)
        for q in self.parts:
            q.flash = max(0, q.flash - dt)
        w = self.world
        if self.state == "enter":
            self.y += (self.home_y - self.y) * min(1, 1.3 * dt)
            self.x += (WIDTH / 2 - self.x) * min(1, 2 * dt)
            if abs(self.y - self.home_y) < 4:
                self.state = "fight"
                self.t = 0
        elif self.state == "fight":
            if self.morph_t > 0:
                self.morph_move(dt)
                self.morph_tick(dt)
            else:
                self.move(dt)
                self.wait -= dt * self.fire_mult
                guard = 0
                while self.wait <= 0 and guard < 20:
                    guard += 1
                    if self.script is None:
                        self.script = self.next_script()
                    try:
                        self.wait += next(self.script)
                    except StopIteration:
                        self.script = None
                        self.wait += 0.6 - 0.15 * self.phase
            if self.phase >= 1:
                self.smoke_t -= dt
                if self.smoke_t <= 0:
                    self.smoke_t = 0.12 if self.phase == 1 else 0.05
                    hx = self.x + random.uniform(-0.35, 0.35) * self.img.get_width()
                    hy = self.y + random.uniform(-0.3, 0.3) * self.img.get_height()
                    w.fx.particles.emit(hx, hy, random.uniform(-20, 20), -40, 1.0, 16, 40, (60, 50, 60), "smoke", 1)
                    if self.phase == 2 and random.random() < 0.3:
                        w.fx.particles.emit(hx, hy, 0, 0, 0.3, 30, 10, (255, 140, 50), "dot")
        elif self.state == "dying":
            self.die_t += dt
            self.x += math.sin(self.die_t * 40) * 1.5
            self.y += 12 * dt
            if random.random() < 0.35:
                ex = self.x + random.uniform(-0.45, 0.45) * self.img.get_width()
                ey = self.y + random.uniform(-0.4, 0.4) * self.img.get_height()
                w.fx.explode(ex, ey, random.uniform(70, 140), random.choice([ORANGE, self.theme_color, GOLD]))
                w.audio.play("explode_small", pan=ex / WIDTH)
                w.fx.shake(0.15)
            if self.die_t > 2.8:
                self.final_explosion()
        self.update_rig(dt)
        self.update_shells(dt)
        for b in self.beams:
            b.update(dt)
        self.beams = [b for b in self.beams if b.alive]

    def final_explosion(self):
        w = self.world
        self.alive = False
        for i in range(6):
            a = i * math.tau / 6
            w.fx.explode(self.x + math.cos(a) * 80, self.y + math.sin(a) * 60, 200, ORANGE)
        w.fx.explode(self.x, self.y, 420, self.theme_color, "sonic")
        w.fx.ring(self.x, self.y, 30, 1100, 1.2, self.theme_color, 8)
        w.fx.ring(self.x, self.y, 10, 700, 0.9, (255, 255, 255), 4)
        w.fx.burst(self.x, self.y, GOLD, 80, 900, 1.4, 22, "spark", 1.5)
        w.fx.do_flash(1.0)
        w.fx.shake(1.0)
        w.audio.play("explode_huge")
        w.audio.play("bomb")
        w.on_boss_defeated(self)

    def move(self, dt):
        tx = WIDTH / 2 + math.sin(self.t * 0.45) * 320
        ty = self.home_y + math.sin(self.t * 0.9) * 25
        self.x += (tx - self.x) * min(1, 1.5 * dt)
        self.y += (ty - self.y) * min(1, 1.5 * dt)

    def glide(self, tx, ty, rate, dt):
        self.x += (tx - self.x) * min(1, rate * dt)
        self.y += (ty - self.y) * min(1, rate * dt)

    # ---- shared attack helpers ------------------------------------------
    def p_aim(self, x=None, y=None):
        p = self.world.player
        return math.atan2(p.y - (self.y if y is None else y), p.x - (self.x if x is None else x))

    def shot(self, x, y, a, speed, color, radius=7, dmg=14, **kw):
        return self.world.enemy_shot(x, y, a, speed, color, radius, dmg, **kw)

    def draw(self, surf, ox, oy):
        g = A.glow(self.theme_color, int(self.img.get_width() * 0.75), 0.35 + 0.1 * math.sin(self.t * 3))
        surf.blit(g, (self.x + ox - g.get_width() / 2, self.y + oy - g.get_height() / 2), special_flags=ADD)
        if self.rig:
            self.draw_rig(surf, ox, oy)
            return
        super().draw(surf, ox, oy)
        if self.state == "dying" and int(self.die_t * 14) % 2 == 0:
            wimg = A.white_of(self.img).copy()
            wimg.set_alpha(110)
            surf.blit(wimg, (self.x + ox - self.img.get_width() / 2, self.y + oy - self.img.get_height() / 2))

    def draw_beams(self, surf, ox, oy, time):
        for b in self.beams:
            b.draw(surf, ox, oy, time)

    def draw_glow(self, surf, ox, oy):
        pass


# =============================================================================
class Dreadnought(Boss):
    name = "DREADNOUGHT VX-9"
    title = "Heavy Assault Carrier"
    sprite = "bosses/spaceShips_005"
    scale = 0.82
    base_hp = 4800
    radius = 105
    color = ORANGE
    theme_color = (255, 90, 60)

    def turrets(self):
        return [(self.x - 95, self.y + 50), (self.x + 95, self.y + 50)]

    def nose(self):
        return self.x, self.y + 105

    def attacks(self):
        base = [self.twin_streams, self.fan_burst, self.ring_volley]
        if self.phase >= 1:
            base += [self.spiral, self.launch_scouts]
        if self.phase >= 2:
            base += [self.mega_laser, self.mega_laser]
        return base

    def twin_streams(self):
        n = 16 + 6 * self.phase
        for i in range(n):
            for (tx, ty) in self.turrets():
                a = self.p_aim(tx, ty) + random.uniform(-0.08, 0.08)
                self.shot(tx, ty, a, 330, ORANGE, 6, 12)
            if i % 4 == 0:
                self.world.audio.play("enemy_shoot", 0.8)
            yield 0.1

    def fan_burst(self):
        for k in range(3 + self.phase):
            nx, ny = self.nose()
            n = 9 + 2 * self.phase
            base = self.p_aim(nx, ny)
            for i in range(n):
                self.shot(nx, ny, base + (i - (n - 1) / 2) * 0.13, 260 + k * 20, MAGENTA, 7, 14)
            self.world.audio.play("enemy_heavy", 0.8)
            yield 0.55

    def ring_volley(self):
        for k in range(3):
            n = 22 + 4 * self.phase
            off = k * math.pi / n
            for i in range(n):
                self.shot(self.x, self.y + 20, off + math.tau * i / n, 190, RED, 7, 14)
            self.world.audio.play("enemy_heavy", 0.8)
            yield 0.45

    def spiral(self):
        a = random.uniform(0, math.tau)
        arms = 4 if self.phase == 1 else 5
        for i in range(45):
            for k in range(arms):
                self.shot(self.x, self.y + 20, a + k * math.tau / arms, 210, PINK, 6, 12)
            a += 0.17
            yield 0.07

    def launch_scouts(self):
        for tx, ty in self.turrets():
            for _ in range(2):
                self.world.spawn(Scout(self.world, tx + random.uniform(-20, 20), ty))
        self.world.audio.play("spawn")
        yield 1.0

    def mega_laser(self):
        w = self.world
        w.audio.play("laser_charge")
        beam = Beam(*self.nose(), self.p_aim(*self.nose()), warm=1.1, dur=2.6, width=44, color=(255, 70, 90),
                    dmg=35, follow=self.nose)
        self.beams.append(beam)
        charge = 0
        while beam.t < beam.warm:
            nx, ny = self.nose()
            for _ in range(2):
                a = random.uniform(0, math.tau)
                w.fx.particles.emit(nx + math.cos(a) * 90, ny + math.sin(a) * 90, -math.cos(a) * 300,
                                    -math.sin(a) * 300, 0.3, 14, 4, (255, 120, 140), "dot")
            want = self.p_aim(nx, ny)
            beam.angle += ((want - beam.angle + math.pi) % math.tau - math.pi) * 0.15
            charge += 1
            yield 0.05
        w.audio.play("beam")
        w.fx.shake(0.4)
        while beam.alive:
            nx, ny = self.nose()
            want = self.p_aim(nx, ny)
            diff = (want - beam.angle + math.pi) % math.tau - math.pi
            beam.angle += max(-0.022, min(0.022, diff))
            w.fx.shake(0.05)
            if int(beam.t * 10) % 6 == 0:
                for tx, ty in self.turrets():
                    self.shot(tx, ty, self.p_aim(tx, ty) + random.uniform(-0.4, 0.4), 240, ORANGE, 6, 12)
            yield 0.05
        yield 0.6


# =============================================================================
class Pod(Part):
    """Destructible turret pod orbiting the Citadel."""

    def __init__(self, boss, idx, hp):
        super().__init__(r=30, hp=hp)
        self.boss, self.idx = boss, idx
        self.img = A.image("bosses/spaceStation_006", 0.45)

    def place(self):
        b = self.boss
        a = b.ring_rot + self.idx * math.tau / 4
        self.x = b.x + math.cos(a) * 165
        self.y = b.y + math.sin(a) * 95


class Citadel(Boss):
    name = "CITADEL ARRAY"
    title = "Orbital Defense Platform"
    sprite = "bosses/spaceStation_026"
    scale = 0.5
    base_hp = 3600
    radius = 70
    color = (120, 200, 255)
    theme_color = (80, 170, 255)
    phase_at = (1.01, 0.5)   # phase 1 begins when pods are gone (forced), phase 2 at 50%

    def __init__(self, world, power=1.0):
        super().__init__(world, power)
        self.ring_rot = 0.0
        self.array_img = A.image("bosses/spaceStation_018", 0.5)
        self.dome = A.image("bosses/spaceStation_029", 0.45)
        pod_hp = 420 * world.diff[1] * power
        self.pods = [Pod(self, i, pod_hp) for i in range(4)]
        self.parts = list(self.pods)
        self.home_y = 200

    def all_pods_down(self):
        return not any(p.alive for p in self.pods)

    def hit(self, dmg, x=None, y=None):
        if self.phase == 0:
            if x is not None:
                self.world.fx.sparks(x, y, (120, 200, 255), 2, 160)
            return 0
        return super().hit(dmg, x, y)

    def priority_parts(self):
        return [q for q in self.pods if q.alive] if self.phase == 0 else []

    def status_note(self):
        if self.phase == 0 and self.state == "fight":
            return "SHIELDED  -  DESTROY THE TURRET PODS", (140, 200, 255)
        return super().status_note()

    def on_part_destroyed(self, pod):
        w = self.world
        w.fx.explode(pod.x, pod.y, 150, ORANGE)
        w.audio.play("explode_big")
        w.fx.shake(0.4)
        w.add_score(2000, pod.x, pod.y, "+2000")
        if self.all_pods_down():
            self.enter_phase(1)
            w.banner("CORE EXPOSED", self.theme_color, 1.6, small=True)

    def update(self, dt):
        self.ring_rot += dt * (0.4 + 0.25 * self.phase)
        for p in self.pods:
            p.place()
        super().update(dt)

    def move(self, dt):
        tx = WIDTH / 2 + math.sin(self.t * 0.3) * 200
        ty = self.home_y + math.sin(self.t * 0.7) * 20
        self.x += (tx - self.x) * min(1, dt)
        self.y += (ty - self.y) * min(1, dt)

    def attacks(self):
        if self.phase == 0:
            return [self.pod_volley, self.flower, self.pod_rings]
        if self.phase == 1:
            return [self.flower, self.curtain, self.lay_mines, self.ring_burst]
        return [self.rotating_beams, self.flower, self.curtain, self.lay_mines]

    def pod_volley(self):
        for k in range(6):
            for p in self.pods:
                if p.alive:
                    self.shot(p.x, p.y, self.p_aim(p.x, p.y), 300, MAGENTA, 6, 12)
            self.world.audio.play("enemy_shoot", 0.8)
            yield 0.3

    def pod_rings(self):
        for k in range(2):
            for p in self.pods:
                if p.alive:
                    for i in range(8):
                        self.shot(p.x, p.y, k * 0.4 + i * math.tau / 8, 170, ORANGE, 6, 12)
            self.world.audio.play("enemy_heavy", 0.8)
            yield 0.8

    def flower(self):
        streams = 6 + self.phase
        a = random.uniform(0, math.tau)
        d = random.choice([-1, 1])
        for i in range(36):
            for k in range(streams):
                self.shot(self.x, self.y, a + k * math.tau / streams, 190, (120, 190, 255), 6, 12)
            a += 0.11 * d
            yield 0.09

    def curtain(self):
        for k in range(5):
            n = 14
            for i in range(n):
                a = math.pi / 2 + (i - (n - 1) / 2) * 0.16
                self.shot(self.x, self.y + 40, a, 170, VIOLET, 7, 14, turn=0.35 * (1 if k % 2 else -1))
            self.world.audio.play("enemy_heavy", 0.7)
            yield 0.6

    def ring_burst(self):
        for k in range(4):
            n = 28
            for i in range(n):
                self.shot(self.x, self.y, i * math.tau / n + k * 0.11, 150 + 30 * k, PINK, 6, 12)
            yield 0.4

    def lay_mines(self):
        for i in range(2 + self.phase):
            self.world.spawn(Mine(self.world, self.x + random.uniform(-200, 200), self.y + 40))
        self.world.audio.play("spawn")
        yield 1.0

    def rotating_beams(self):
        w = self.world
        w.audio.play("laser_charge")
        d = random.choice([-1, 1])
        base = random.uniform(0, math.tau)
        for i in range(4):
            self.beams.append(Beam(self.x, self.y, base + i * math.tau / 4, warm=1.3, dur=4.5, width=26,
                                   color=(90, 180, 255), dmg=28, spin=0.45 * d,
                                   follow=lambda: (self.x, self.y)))
        yield 1.3
        w.audio.play("beam")
        for i in range(20):
            if i % 3 == 0:
                self.shot(self.x, self.y, self.p_aim(), 240, MAGENTA, 6, 12)
            yield 0.22
        yield 0.5

    def draw(self, surf, ox, oy):
        x, y = self.x + ox, self.y + oy
        g = A.glow(self.theme_color, 220, 0.3)
        surf.blit(g, (x - 220, y - 220), special_flags=ADD)
        for k in range(2):
            img = A.rotated(self.array_img, math.degrees(self.ring_rot * 0.6) + k * 90, 3)
            surf.blit(img, (x - img.get_width() / 2, y - img.get_height() / 2))
        Enemy.draw(self, surf, ox, oy)
        surf.blit(self.dome, (x - self.dome.get_width() / 2, y - self.dome.get_height() / 2 + 6))
        if self.phase == 0 and self.state != "dying":
            pulse = 0.5 + 0.5 * math.sin(self.t * 4)
            pygame.draw.circle(surf, (90, 180, 255), (int(x), int(y)), 82, 3)
            surf.blit(A.glow((60, 140, 255), 90, 0.35 + 0.2 * pulse), (x - 90, y - 90), special_flags=ADD)
        else:
            core = A.glow((255, 80, 120), 46, 0.8 + 0.2 * math.sin(self.t * 10))
            surf.blit(core, (x - 46, y - 46 + 6), special_flags=ADD)
        for p in self.pods:
            if not p.alive:
                continue
            px, py = p.x + ox, p.y + oy
            surf.blit(A.glow((255, 90, 90), 34, 0.5), (px - 34, py - 34), special_flags=ADD)
            surf.blit(p.img, (px - p.img.get_width() / 2, py - p.img.get_height() / 2))
            pygame.draw.circle(surf, (255, 80, 80), (int(px), int(py)), 7)
            if p.flash > 0:
                surf.blit(A.white_of(p.img), (px - p.img.get_width() / 2, py - p.img.get_height() / 2))
            fw = 50
            pygame.draw.rect(surf, (40, 20, 30), (px - fw / 2, py - 40, fw, 5))
            pygame.draw.rect(surf, (255, 90, 90), (px - fw / 2, py - 40, fw * p.hp / p.max_hp, 5))
        if self.state == "dying" and int(self.die_t * 14) % 2 == 0:
            wimg = A.white_of(self.img).copy()
            wimg.set_alpha(110)
            surf.blit(wimg, (x - self.img.get_width() / 2, y - self.img.get_height() / 2))


# =============================================================================
class HiveQueen(Boss):
    name = "HIVE QUEEN"
    title = "Xenoform Brood Carrier"
    sprite = "bosses/spaceShips_002"
    scale = 0.95
    base_hp = 5800
    radius = 95
    color = VIOLET
    theme_color = (200, 80, 255)

    def __init__(self, world, power=1.0):
        super().__init__(world, power)
        self.img = A.tint_sprite(A.image(self.sprite, self.scale), (110, 40, 190), 0.3)
        self.white = A.white_of(self.img)
        self.groups = []
        self.fade = 1.0

    def attacks(self):
        base = [self.spores, self.cross_spirals, self.brood]
        if self.phase >= 1:
            base += [self.blink_assault, self.curving_fans]
        if self.phase >= 2:
            base += [self.bullet_rain, self.blink_assault]
        return base

    def move(self, dt):
        tx = WIDTH / 2 + math.sin(self.t * 0.5) * 300
        ty = self.home_y + math.sin(self.t * 1.0) * 40
        self.x += (tx - self.x) * min(1, 1.2 * dt)
        self.y += (ty - self.y) * min(1, 1.2 * dt)

    def update(self, dt):
        super().update(dt)
        for g in self.groups:
            g.update(dt, self.world.player)
        self.groups = [g for g in self.groups if g.t < 12]
        if self.state == "fight" and random.random() < 0.3:
            a = random.uniform(0, math.tau)
            self.world.fx.particles.emit(self.x + math.cos(a) * 100, self.y + math.sin(a) * 70, 0, 30, 0.8, 18, 4,
                                         (150, 60, 220), "dot", 1)

    def spores(self):
        for k in range(2 + self.phase):
            for i in range(5):
                a = math.pi / 2 + (i - 2) * 0.5
                self.shot(self.x, self.y + 40, a, 140, (200, 90, 255), 10, 16, home=0.9, life=4.5)
            self.world.audio.play("enemy_heavy", 0.8)
            yield 0.9

    def cross_spirals(self):
        a = 0.0
        for i in range(40):
            for k in range(3):
                b = a + k * math.tau / 3
                self.shot(self.x, self.y, b, 200, PINK, 6, 12, turn=0.5)
                self.shot(self.x, self.y, -b, 200, VIOLET, 6, 12, turn=-0.5)
            a += 0.2
            yield 0.09

    def curving_fans(self):
        for k in range(4):
            n = 11
            base = self.p_aim()
            for i in range(n):
                s = (i - (n - 1) / 2)
                self.shot(self.x, self.y + 30, base + s * 0.12, 260, MAGENTA, 6, 12, turn=0.6 * (1 if k % 2 else -1))
            yield 0.5

    def brood(self):
        w = self.world
        n = 6 + 2 * self.phase
        g = SwarmGroup(self.x, self.y + 60, random.choice([-140, 140]))
        self.groups.append(g)
        for i in range(n):
            s = Swarmer(w, g, i, n)
            s.x, s.y = self.x, self.y + 40
            w.spawn(s)
        w.audio.play("spawn")
        yield 1.5

    def blink_assault(self):
        w = self.world
        for k in range(2 + self.phase):
            w.audio.play("teleport")
            for i in range(6):
                self.alpha = int(255 * (1 - i / 6))
                yield 0.04
            w.fx.ring(self.x, self.y, 120, 10, 0.3, self.theme_color, 3)
            self.x = random.uniform(220, WIDTH - 220)
            self.y = random.uniform(120, 250)
            w.fx.ring(self.x, self.y, 10, 160, 0.35, self.theme_color, 3)
            for i in range(6):
                self.alpha = int(255 * (i + 1) / 6)
                yield 0.04
            self.alpha = 255
            n = 24
            for i in range(n):
                self.shot(self.x, self.y, i * math.tau / n, 220, VIOLET, 7, 14)
            yield 0.6

    def bullet_rain(self):
        for i in range(60):
            x = random.uniform(20, WIDTH - 20)
            self.shot(x, -10, math.pi / 2 + random.uniform(-0.1, 0.1), random.uniform(160, 240), PINK, 6, 12)
            if i % 8 == 0:
                self.shot(self.x, self.y, self.p_aim(), 280, MAGENTA, 8, 14)
            yield 0.05


