"""Second wave of bosses: multi-part rigs that transform between forms.

GEMINI TWINS     two linked hulls sharing one health pool, which fuse into GEMINI PRIME
LEVIATHAN        segmented serpent  -> coils into a ring (ouroboros) -> sheds its tail as drones
MIRAGE ENGINE    hides among holographic decoys that shuffle positions
ARES-7 WARFRAME  strike jet -> siege fortress -> berserk with orbiting blade wings
OMEGA SINGULARITY armoured bastion -> cage of turrets -> collapses into a gravity well
"""
import math
import random
import pygame

from . import assets as A
from .config import WIDTH, HEIGHT, MAGENTA, ORANGE, GOLD
from .enemies import Scout
from .projectiles import Beam
from .bosses import Boss, Part, piece_img, VIOLET, PINK

ADD = pygame.BLEND_ADD
P = "bosses/parts/"


def wrap(a):
    return (a + math.pi) % math.tau - math.pi


# =============================================================================
class Gemini(Boss):
    name = "GEMINI TWINS"
    title = "Castor & Pollux  -  Linked Destroyers"
    sprite = P + "spaceShips_009"
    scale = 0.55
    base_hp = 4400
    radius = 60
    theme_color = (90, 220, 255)
    color = (90, 220, 255)
    ghost = True
    CYAN_T = (70, 210, 255)
    GOLD_T = (255, 190, 60)

    def __init__(self, world, power=1.0):
        super().__init__(world, power)
        self.home_y = 190
        self.sep = 420.0
        self.spin = 0.0
        self.fused = False
        self.dive = 0.0
        ia = piece_img(self.sprite, self.scale, tint=self.CYAN_T, amount=0.55)
        ib = piece_img(self.sprite, self.scale, tint=self.GOLD_T, amount=0.55)
        self.pa = self.add_piece("A", ia, -self.sep / 2, 0, glow=self.CYAN_T)
        self.pb = self.add_piece("B", ib, self.sep / 2, 0, glow=self.GOLD_T)
        self.core = self.add_piece("core", piece_img(P + "spaceShips_007", 0.72, tint=(200, 120, 255), amount=0.3),
                                   0, -20, glow=(200, 120, 255))
        self.core.visible = False
        self.img = self.core.img
        self.ta = Part(r=50, share=1.0, ram=30)
        self.tb = Part(r=50, share=1.0, ram=30)
        self.parts = [self.ta, self.tb]

    def twin(self, k):
        p = self.pa if k == 0 else self.pb
        return self.x + p.x, self.y + p.y

    def update(self, dt):
        if not self.fused:
            if self.morph_t > 0:
                self.spin += dt * (3 + 9 * (1 - self.morph_t / 2.2))
                self.sep += (0 - self.sep) * min(1, 1.6 * dt)
            elif self.phase == 0:
                self.spin = math.sin(self.t * 0.6) * 0.45
                self.sep += (420 - self.sep) * min(1, 2 * dt)
            else:
                self.spin += dt * 0.9
                self.sep += (330 - self.sep) * min(1, 2 * dt)
            c, s = math.cos(self.spin), math.sin(self.spin)
            h = self.sep / 2
            self.pa.to(-c * h, -s * h, snap=True)
            self.pb.to(c * h, s * h, snap=True)
            self.pa.ta = self.pb.ta = 0
        super().update(dt)
        if not self.fused:
            self.ta.x, self.ta.y = self.twin(0)
            self.tb.x, self.tb.y = self.twin(1)

    def move(self, dt):
        if self.fused:
            tx = WIDTH / 2 + math.sin(self.t * 0.5) * 330
            ty = self.home_y + math.sin(self.t * 1.1) * 40
            self.glide(tx, ty, 1.4, dt)
            return
        ty = self.home_y + 230 * self.dive
        tx = WIDTH / 2 + math.sin(self.t * 0.4) * (90 if self.phase else 160)
        self.glide(tx, ty, 1.2, dt)

    def morph_move(self, dt):
        self.glide(WIDTH / 2, 200, 1.5, dt)

    def enter_phase(self, p):
        super().enter_phase(p)
        self.dive = 0.0
        if p == 2:
            self.morph("FUSION  -  GEMINI PRIME", 2.2)

    def on_morph_done(self):
        self.fused = True
        self.ghost = False
        self.parts = []
        self.r = 90
        self.core.visible = True
        self.pa.to(-104, 10, 35)
        self.pb.to(104, 10, -35)
        self.rig_k = 4
        self.world.fx.explode(self.x, self.y, 260, (200, 120, 255), "sonic")
        self.world.fx.shake(0.8)
        self.world.banner("GEMINI PRIME", (200, 120, 255), 1.6, small=True)

    def attacks(self):
        if self.fused:
            return [self.prime_nova, self.split_beams, self.prime_helix, self.homing_pair]
        base = [self.crossfire, self.mirror_fans, self.twin_rings]
        if self.phase >= 1:
            base += [self.laser_link, self.orbit_spiral, self.laser_link]
        return base

    # ---- twin attacks
    def crossfire(self):
        for i in range(10 + 2 * self.phase):
            k = i % 2
            x, y = self.twin(k)
            a = self.p_aim(x, y)
            col = self.CYAN_T if k == 0 else self.GOLD_T
            for d in (-0.12, 0, 0.12):
                self.shot(x, y, a + d, 320, col, 6, 12)
            self.world.audio.play("enemy_shoot", 0.7, x / WIDTH)
            yield 0.24

    def mirror_fans(self):
        p = self.world.player
        for r in range(4):
            for k in range(2):
                x, y = self.twin(k)
                tx = p.x if k == 0 else WIDTH - p.x
                a = math.atan2(p.y - y, tx - x)
                for i in range(7):
                    self.shot(x, y, a + (i - 3) * 0.14, 250, self.CYAN_T if k == 0 else self.GOLD_T, 7, 13)
            self.world.audio.play("enemy_heavy", 0.8)
            yield 0.6

    def twin_rings(self):
        for r in range(3):
            for k in range(2):
                x, y = self.twin(k)
                n = 16
                for i in range(n):
                    self.shot(x, y, i * math.tau / n + r * 0.2 + k * 0.1, 190, self.CYAN_T if k == 0 else self.GOLD_T,
                              6, 12)
            self.world.audio.play("enemy_heavy", 0.7)
            yield 0.55

    def orbit_spiral(self):
        a = 0.0
        for i in range(40):
            for k in range(2):
                x, y = self.twin(k)
                self.shot(x, y, a + k * math.pi, 210, self.CYAN_T if k == 0 else self.GOLD_T, 6, 12)
                self.shot(x, y, -a + k * math.pi, 210, self.CYAN_T if k == 0 else self.GOLD_T, 6, 12)
            a += 0.23
            yield 0.08

    def laser_link(self):
        """A beam joins the twins; the spinning pair sweeps it while diving toward the player."""
        w = self.world
        w.audio.play("laser_charge")

        def ends():
            ax, ay = self.twin(0)
            bx, by = self.twin(1)
            return ax, ay, bx, by

        ax, ay, bx, by = ends()
        beam = Beam(ax, ay, math.atan2(by - ay, bx - ax), warm=1.2, dur=4.2, width=22, color=(170, 240, 255),
                    length=math.hypot(bx - ax, by - ay), dmg=26, follow=lambda: self.twin(0))
        self.beams.append(beam)
        while beam.alive:
            ax, ay, bx, by = ends()
            beam.angle = math.atan2(by - ay, bx - ax)
            beam.length = math.hypot(bx - ax, by - ay)
            if beam.active:
                self.dive = min(1.0, self.dive + 0.012)
            yield 0.02
        while self.dive > 0:
            self.dive = max(0.0, self.dive - 0.04)
            yield 0.03
        yield 0.4

    # ---- fused attacks
    def prime_nova(self):
        for r in range(4):
            n = 34
            gap = self.p_aim() + random.uniform(-0.7, 0.7)
            for i in range(n):
                a = i * math.tau / n
                if abs(wrap(a - gap)) < 0.32:
                    continue
                self.shot(self.x, self.y, a, 200, (200, 120, 255), 7, 14)
            self.world.audio.play("enemy_heavy", 0.9)
            yield 0.75

    def split_beams(self):
        w = self.world
        w.audio.play("laser_charge")
        for d in (-1, 1):
            self.beams.append(Beam(self.x, self.y, math.pi / 2 + d * 1.1, warm=1.2, dur=3.2, width=30,
                                   color=self.CYAN_T if d < 0 else self.GOLD_T, dmg=30, spin=-d * 0.42,
                                   follow=lambda: (self.x, self.y + 30)))
        yield 1.2
        w.audio.play("beam")
        for i in range(10):
            self.shot(self.x, self.y, self.p_aim(), 280, PINK, 7, 13)
            yield 0.32
        yield 0.4

    def prime_helix(self):
        for i in range(70):
            base = math.pi / 2 + math.sin(i * 0.18) * 0.9
            self.shot(self.x - 40, self.y + 20, base, 240, self.CYAN_T, 6, 12)
            self.shot(self.x + 40, self.y + 20, math.pi - base, 240, self.GOLD_T, 6, 12)
            yield 0.05

    def homing_pair(self):
        for r in range(3):
            for k, col in ((-1, self.CYAN_T), (1, self.GOLD_T)):
                for i in range(3):
                    self.shot(self.x + k * 80, self.y, math.pi / 2 + k * (0.6 + i * 0.3), 150, col, 10, 16,
                              home=0.8, life=5)
            self.world.audio.play("enemy_heavy", 0.8)
            yield 0.9

    def draw(self, surf, ox, oy):
        if not self.fused:
            self.flash = 0      # only the twin that was hit flashes
            # energy tether between the twins
            ax, ay = self.twin(0)
            bx, by = self.twin(1)
            k = 0.5 + 0.5 * math.sin(self.t * 9)
            col = (40 + int(60 * k), 110, 160)
            pygame.draw.line(surf, col, (ax + ox, ay + oy), (bx + ox, by + oy), 2)
            mx, my = (ax + bx) / 2 + ox, (ay + by) / 2 + oy
            surf.blit(A.glow((150, 220, 255), 28, 0.6 + 0.3 * k), (mx - 28, my - 28), special_flags=ADD)
        else:
            g = A.glow((200, 120, 255), 170, 0.35 + 0.1 * math.sin(self.t * 3))
            surf.blit(g, (self.x + ox - 170, self.y + oy - 170), special_flags=ADD)
        self.draw_rig(surf, ox, oy)
        if not self.fused:
            for q, p in ((self.ta, self.pa), (self.tb, self.pb)):
                if q.flash > 0:
                    img = A.rotated(p.img, p.a, 3)
                    surf.blit(A.soft_white(img, 140), (q.x + ox - img.get_width() / 2, q.y + oy - img.get_height() / 2))


# =============================================================================
class Leviathan(Boss):
    name = "LEVIATHAN"
    title = "Void Serpent"
    sprite = P + "spaceShips_004"
    scale = 0.5
    base_hp = 5200
    radius = 52
    theme_color = (80, 230, 150)
    color = (80, 230, 150)
    N = 14
    SPACING = 36

    def __init__(self, world, power=1.0):
        super().__init__(world, power)
        self.img = piece_img(self.sprite, self.scale, tint=(40, 200, 110), amount=0.35)
        self.white = A.white_of(self.img)
        self.seg_img = piece_img(P + "spaceBuilding_009", 0.46, tint=(40, 200, 120), amount=0.45)
        self.tail_img = piece_img(P + "spaceParts_036", 0.5, tint=(60, 220, 140), amount=0.35)
        self.segs = []
        for i in range(self.N):
            q = Part(self.x, self.y - (i + 1) * self.SPACING, r=24, share=0.35, ram=22)
            q.a = 0.0
            self.segs.append(q)
        self.parts = list(self.segs)
        self.form = "serpent"
        self.speed = 300.0
        self.coil_a = 0.0
        self.coil_r = 200.0
        self.cx, self.cy = WIDTH / 2, 280
        self.dive_to = None
        self.home_y = 200

    # ---- body ----------------------------------------------------------------
    def update(self, dt):
        super().update(dt)
        if self.state == "dying":
            return
        if self.form == "coil" and self.morph_t <= 0:
            n = len(self.segs)
            for i, q in enumerate(self.segs):
                a = self.coil_a - (i + 1) * math.tau / (n + 1)
                tx = self.cx + math.cos(a) * self.coil_r
                ty = self.cy + math.sin(a) * self.coil_r * 0.62
                q.x += (tx - q.x) * min(1, 8 * dt)
                q.y += (ty - q.y) * min(1, 8 * dt)
        else:
            px, py = self.x, self.y
            for q in self.segs:
                dx, dy = q.x - px, q.y - py
                d = math.hypot(dx, dy) or 1
                if d > self.SPACING:
                    q.x, q.y = px + dx / d * self.SPACING, py + dy / d * self.SPACING
                px, py = q.x, q.y
        px, py = self.x, self.y
        for q in self.segs:
            q.a = A.angle_to(q.x - px, q.y - py)
            px, py = q.x, q.y

    def steer(self, tx, ty, speed, turn, dt):
        dx, dy = tx - self.x, ty - self.y
        d = math.hypot(dx, dy) or 1
        self.vx += (dx / d * speed - self.vx) * min(1, turn * dt)
        self.vy += (dy / d * speed - self.vy) * min(1, turn * dt)
        self.x += self.vx * dt
        self.y += self.vy * dt
        return d

    def move(self, dt):
        if self.form == "coil":
            self.coil_a += dt * (0.9 + 0.2 * self.phase)
            self.coil_r = 200 + math.sin(self.t * 0.8) * 50
            self.x = self.cx + math.cos(self.coil_a) * self.coil_r
            self.y = self.cy + math.sin(self.coil_a) * self.coil_r * 0.62
            return
        if self.dive_to is not None:
            d = self.steer(*self.dive_to, 780, 5, dt)
            if d < 50 or self.y > HEIGHT - 120:
                self.dive_to = None
            return
        tx = WIDTH / 2 + math.sin(self.t * 0.55) * 470
        ty = 230 + math.sin(self.t * 1.15) * 130
        self.steer(tx, ty, self.speed, 2.2, dt)
        self.x = min(WIDTH - 60, max(60, self.x))

    def morph_move(self, dt):
        if self.form == "coil":
            tx = self.cx + math.cos(self.coil_a) * self.coil_r
            ty = self.cy + math.sin(self.coil_a) * self.coil_r * 0.62
            self.steer(tx, ty, 420, 4, dt)
            n = len(self.segs)
            for i, q in enumerate(self.segs):   # body wraps around into a ring
                a = self.coil_a - (i + 1) * math.tau / (n + 1)
                gx = self.cx + math.cos(a) * self.coil_r
                gy = self.cy + math.sin(a) * self.coil_r * 0.62
                k = min(1, (1.2 + i * 0.12) * dt)
                q.x += (gx - q.x) * k
                q.y += (gy - q.y) * k
        else:
            self.steer(WIDTH / 2, 200, 280, 3, dt)

    def enter_phase(self, p):
        super().enter_phase(p)
        self.dive_to = None
        if p == 1:
            self.form = "coil"
            self.coil_a = math.atan2((self.y - self.cy) / 0.62, self.x - self.cx)
            self.coil_r = 200
            self.morph("OUROBOROS COIL", 2.0)
        elif p == 2:
            self.form = "serpent"
            self.speed = 400
            self.morph("SHEDDING CARAPACE", 1.8)
            w = self.world
            shed = self.segs[8:]
            self.segs = self.segs[:8]
            self.parts = list(self.segs)
            for i, q in enumerate(shed):
                w.fx.explode(q.x, q.y, 90, self.theme_color)
                w.spawn_later(0.15 * i, Scout, q.x, q.y)
            w.audio.play("spawn")

    def attacks(self):
        if self.form == "coil":
            return [self.ring_salvo, self.vortex, self.head_lance, self.ring_salvo]
        base = [self.venom_spit, self.body_ripple, self.tail_mines]
        if self.phase >= 2:
            base += [self.lunge, self.lunge, self.body_ripple]
        return base

    def venom_spit(self):
        for r in range(5 + self.phase):
            a = self.p_aim()
            for i in range(5):
                self.shot(self.x, self.y, a + (i - 2) * 0.15, 270, (120, 255, 160), 7, 13)
            self.world.audio.play("enemy_shoot", 0.8, self.x / WIDTH)
            yield 0.42

    def body_ripple(self):
        for q in list(self.segs):
            if q.alive:
                self.shot(q.x, q.y, self.p_aim(q.x, q.y), 230, (200, 255, 120), 6, 12)
                self.shot(q.x, q.y, q.a * math.pi / 180 + math.pi, 160, (80, 200, 140), 5, 10)
            yield 0.09
        yield 0.3

    def tail_mines(self):
        for r in range(3):
            q = self.segs[-1]
            self.shell(q.x, q.y, math.pi / 2 + random.uniform(-0.6, 0.6), 200, (120, 255, 160), 1.1, 10, 170)
            yield 0.5

    def lunge(self):
        w = self.world
        p = w.player
        tx, ty = p.x, min(HEIGHT - 150, p.y)
        a = math.atan2(ty - self.y, tx - self.x)
        self.beams.append(Beam(self.x, self.y, a, warm=0.75, dur=0.0, width=40, color=(120, 255, 160),
                               length=math.hypot(tx - self.x, ty - self.y) + 60, dmg=0))
        w.audio.play("laser_charge", 0.7)
        yield 0.75
        w.audio.play("dash")
        self.dive_to = (tx, ty)
        for i in range(30):
            if self.dive_to is None:
                break
            yield 0.04
        n = 18
        for i in range(n):
            self.shot(self.x, self.y, i * math.tau / n, 180, (120, 255, 160), 6, 12)
        yield 0.6

    def ring_salvo(self):
        for r in range(3):
            for q in self.segs:
                a = math.atan2(q.y - self.cy, q.x - self.cx)
                for d in (-0.2, 0.2):
                    self.shot(q.x, q.y, a + d, 170 + r * 25, (120, 255, 160), 6, 12)
            self.world.audio.play("enemy_heavy", 0.8)
            yield 0.7

    def vortex(self):
        for r in range(14):
            for q in self.segs[::2]:
                a = math.atan2(q.y - self.cy, q.x - self.cx) + math.pi / 2
                self.shot(q.x, q.y, a, 150, (200, 255, 120), 6, 11, turn=0.9, life=5)
            yield 0.22

    def head_lance(self):
        w = self.world
        w.audio.play("laser_charge")
        beam = Beam(self.x, self.y, self.p_aim(), warm=1.0, dur=1.6, width=30, color=(120, 255, 170), dmg=30,
                    follow=lambda: (self.x, self.y))
        self.beams.append(beam)
        while beam.alive:
            want = self.p_aim()
            beam.angle += max(-0.02, min(0.02, wrap(want - beam.angle)))
            yield 0.04
        yield 0.3

    def draw(self, surf, ox, oy):
        flick = self.state == "dying" and int(self.die_t * 14) % 2 == 0
        if self.segs:
            q = self.segs[-1]
            img = A.rotated(self.tail_img, q.a + 180, 4)
            tx = q.x + math.sin(math.radians(q.a)) * 26
            ty = q.y + math.cos(math.radians(q.a)) * 26
            surf.blit(img, (tx + ox - img.get_width() / 2, ty + oy - img.get_height() / 2))
        for i in range(len(self.segs) - 1, -1, -1):
            q = self.segs[i]
            x, y = q.x + ox, q.y + oy
            surf.blit(A.glow(self.theme_color, 34, 0.25 + 0.2 * math.sin(self.t * 6 - i * 0.6)), (x - 34, y - 34),
                      special_flags=ADD)
            img = A.rotated(self.seg_img, q.a, 6)
            surf.blit(img, (x - img.get_width() / 2, y - img.get_height() / 2))
            if q.flash > 0 or flick:
                surf.blit(A.white_of(img), (x - img.get_width() / 2, y - img.get_height() / 2))
            pygame.draw.circle(surf, (170, 255, 200), (int(x), int(y)), 4)
        sp = math.hypot(self.vx, self.vy)
        if self.form != "coil" and sp > 20:
            self.angle = A.angle_to(-self.vx, -self.vy)
        elif self.form == "coil":
            self.angle = math.degrees(-self.coil_a) - 180
        g = A.glow(self.theme_color, 110, 0.35 + 0.1 * math.sin(self.t * 3))
        surf.blit(g, (self.x + ox - 110, self.y + oy - 110), special_flags=ADD)
        from .enemies import Enemy
        Enemy.draw(self, surf, ox, oy)
        if flick:
            img = A.rotated(self.img, self.angle, 4)
            wimg = A.white_of(img).copy()
            wimg.set_alpha(110)
            surf.blit(wimg, (self.x + ox - img.get_width() / 2, self.y + oy - img.get_height() / 2))


# =============================================================================
class Mirage(Boss):
    name = "MIRAGE ENGINE"
    title = "Holographic Infiltrator"
    sprite = P + "spaceShips_003"
    scale = 0.6
    base_hp = 5600
    radius = 58
    theme_color = (80, 240, 220)
    color = (80, 240, 220)

    def __init__(self, world, power=1.0):
        super().__init__(world, power)
        self.img = piece_img(self.sprite, self.scale, tint=(40, 220, 200), amount=0.3)
        self.white = A.white_of(self.img)
        self.decoys = []
        self.slots = []
        self.slot = 0
        self.fade = 1.0          # 0 = all hidden (shuffling)
        self.decoy_hp = 60 * world.diff[1] * power

    def n_decoys(self):
        return 2 + self.phase

    def make_slots(self):
        n = self.n_decoys() + 1
        xs = [WIDTH / 2 + (i - (n - 1) / 2) * min(250, (WIDTH - 240) / max(1, n - 1)) for i in range(n)]
        ys = [150 + 70 * ((i + self.phase) % 2) for i in range(n)]
        return list(zip(xs, ys))

    def shuffle(self):
        self.slots = self.make_slots()
        order = list(range(len(self.slots)))
        random.shuffle(order)
        self.slot = order[0]
        self.decoys = []
        for k in order[1:]:
            q = Part(*self.slots[k], r=52, hp=self.decoy_hp)
            q.show_bar = False
            q.slot = k
            self.decoys.append(q)
        self.parts = list(self.decoys)

    def on_part_destroyed(self, q):
        w = self.world
        w.fx.burst(q.x, q.y, self.theme_color, 30, 380, 0.6, 12, "spark", 1.2)
        w.fx.ring(q.x, q.y, 10, 140, 0.35, self.theme_color, 3)
        w.fx.text(q.x, q.y - 40, "HOLOGRAM", self.theme_color, 16, 0.8)
        w.audio.play("teleport", 0.7, q.x / WIDTH)
        w.add_score(300)

    def status_note(self):
        n = sum(1 for q in self.decoys if q.alive)
        if self.state == "fight" and n and self.morph_t <= 0 and self.invuln <= 0:
            return f"{n} DECOYS ACTIVE  -  FIND THE REAL ONE", self.theme_color
        return super().status_note()

    def update(self, dt):
        if self.state == "fight" and not self.slots:
            self.shuffle()
        super().update(dt)
        if self.slots and self.state == "fight":
            ph = self.t * 0.7
            for q in self.decoys:
                sx, sy = self.slots[q.slot]
                q.x += (sx + math.sin(ph + q.slot) * 40 - q.x) * min(1, 3 * dt)
                q.y += (sy + math.cos(ph * 1.3 + q.slot) * 20 - q.y) * min(1, 3 * dt)

    def move(self, dt):
        if not self.slots:
            return
        sx, sy = self.slots[self.slot]
        ph = self.t * 0.7
        self.glide(sx + math.sin(ph + self.slot) * 40, sy + math.cos(ph * 1.3 + self.slot) * 20, 3, dt)

    def can_damage(self):
        return super().can_damage() and self.fade > 0.6

    def emitters(self):
        """The real ship plus every live decoy (all of them fire)."""
        return [(self.x, self.y, 1.0)] + [(q.x, q.y, 0.6) for q in self.decoys if q.alive]

    def attacks(self):
        base = [self.phantom_fans, self.prism_rings, self.vanish]
        if self.phase >= 1:
            base += [self.mirror_lances, self.vanish]
        if self.phase >= 2:
            base += [self.phantom_spirals, self.mirror_lances]
        return base

    def enter_phase(self, p):
        super().enter_phase(p)
        self.morph("SPECTRAL SPLIT", 1.2)
        self.fade = 1.0
        self.shuffle()

    def vanish(self):
        w = self.world
        w.audio.play("teleport")
        for i in range(8):
            self.fade = 1 - (i + 1) / 8
            yield 0.04
        self.shuffle()
        for q in self.decoys:
            q.x, q.y = self.slots[q.slot]
        self.x, self.y = self.slots[self.slot]
        yield 0.3
        for i in range(8):
            self.fade = (i + 1) / 8
            yield 0.04
        for x, y, k in self.emitters():
            w.fx.ring(x, y, 10, 120, 0.3, self.theme_color, 3)
            n = 14
            for i in range(n):
                self.shot(x, y, i * math.tau / n, 170, self.theme_color if k == 1 else (120, 200, 255), 6, 12)
        yield 0.6

    def phantom_fans(self):
        for r in range(3 + self.phase):
            for x, y, k in self.emitters():
                a = math.atan2(self.player.y - y, self.player.x - x)
                for i in range(5):
                    self.shot(x, y, a + (i - 2) * 0.17, 230 * (0.85 + 0.15 * k), self.theme_color, 6, 12)
            self.world.audio.play("enemy_shoot", 0.8)
            yield 0.6

    def prism_rings(self):
        for r in range(3):
            for x, y, k in self.emitters():
                n = 10
                for i in range(n):
                    self.shot(x, y, i * math.tau / n + r * 0.3, 160, (150, 120, 255), 6, 12, turn=0.4 * (1 - 2 * (r % 2)))
            self.world.audio.play("enemy_heavy", 0.7)
            yield 0.7

    def mirror_lances(self):
        w = self.world
        w.audio.play("laser_charge")
        src = self.emitters()
        random.shuffle(src)
        for x, y, k in src[:2 + self.phase]:
            a = math.atan2(self.player.y - y, self.player.x - x) + random.uniform(-0.2, 0.2)
            self.beams.append(Beam(x, y, a, warm=1.0, dur=1.1, width=22, color=(120, 255, 240), dmg=26))
        yield 2.4

    def phantom_spirals(self):
        a = random.uniform(0, math.tau)
        for i in range(36):
            for x, y, k in self.emitters():
                self.shot(x, y, a, 190, PINK if k == 1 else (120, 200, 255), 6, 11)
                self.shot(x, y, a + math.pi, 190, PINK if k == 1 else (120, 200, 255), 6, 11)
            a += 0.21
            yield 0.1

    def draw(self, surf, ox, oy):
        alpha = int(255 * self.fade)
        if alpha <= 5:
            return
        glitch = random.random() < 0.06
        for q in self.decoys:
            if not q.alive:
                continue
            x, y = q.x + ox + (random.uniform(-6, 6) if glitch else 0), q.y + oy
            surf.blit(A.glow(self.theme_color, 80, 0.3 * self.fade), (x - 80, y - 80), special_flags=ADD)
            img = self.img.copy()
            img.set_alpha(alpha)
            surf.blit(img, (x - img.get_width() / 2, y - img.get_height() / 2))
            if q.flash > 0:
                surf.blit(A.soft_white(self.img, 140), (x - img.get_width() / 2, y - img.get_height() / 2))
        x, y = self.x + ox, self.y + oy
        surf.blit(A.glow(self.theme_color, 80, 0.3 * self.fade), (x - 80, y - 80), special_flags=ADD)
        self.alpha = alpha
        from .enemies import Enemy
        Enemy.draw(self, surf, ox, oy)
        self.alpha = 255
        if self.state == "dying" and int(self.die_t * 14) % 2 == 0:
            wimg = self.white.copy()
            wimg.set_alpha(110)
            surf.blit(wimg, (x - self.img.get_width() / 2, y - self.img.get_height() / 2))


# =============================================================================
JET = {"gunL": (-22, 20, 0), "gunR": (22, 20, 0), "wingL": (-58, -26, -18), "wingR": (58, -26, 18),
       "armL": (-34, -52, 8), "armR": (34, -52, -8), "body": (0, 0, 0)}
SIEGE = {"gunL": (-52, 92, 0), "gunR": (52, 92, 0), "wingL": (-148, -6, -62), "wingR": (148, -6, 62),
         "armL": (-92, 52, 28), "armR": (92, 52, -28), "body": (0, -6, 0)}
BERSERK = {"gunL": (-30, 84, 0), "gunR": (30, 84, 0), "armL": (-70, -36, -40), "armR": (70, -36, 40),
           "body": (0, 0, 0)}


class Ares(Boss):
    name = "ARES-7 WARFRAME"
    title = "Transforming Assault Frame"
    sprite = P + "spaceShips_006"
    scale = 0.55
    base_hp = 5400
    radius = 70
    theme_color = (255, 70, 80)
    color = (255, 70, 80)
    ram_damage = 40

    def __init__(self, world, power=1.0):
        super().__init__(world, power)
        self.home_y = 160
        sc = 0.75
        self.add_piece("gunL", piece_img(P + "spaceParts_046", 0.6), *JET["gunL"])
        self.add_piece("gunR", piece_img(P + "spaceParts_046", 0.6), *JET["gunR"])
        self.add_piece("wingL", piece_img(P + "spaceParts_098", sc), *JET["wingL"])
        self.add_piece("wingR", piece_img(P + "spaceParts_098", sc, flip=True), *JET["wingR"])
        self.add_piece("armL", piece_img(P + "spaceParts_097", sc), *JET["armL"])
        self.add_piece("armR", piece_img(P + "spaceParts_097", sc, flip=True), *JET["armR"])
        self.add_piece("body", piece_img(self.sprite, self.scale), *JET["body"], glow=(255, 90, 90))
        self.img = self.piece("body").img
        self.form = "jet"
        self.blades = []
        self.blade_r = 185.0
        self.blade_spin = 0.0
        self.blade_push = 0.0
        self.dash_to = None

    def layout(self, table):
        for p in self.rig:
            if p.name in table:
                p.to(*table[p.name])

    def gun(self, k):
        p = self.piece("gunL" if k == 0 else "gunR")
        return self.x + p.x, self.y + p.y + 26

    def enter_phase(self, p):
        super().enter_phase(p)
        self.dash_to = None
        if p == 1:
            self.form = "siege"
            self.layout(SIEGE)
            self.morph("SIEGE FORTRESS MODE", 2.0)
        elif p == 2:
            self.form = "berserk"
            self.layout(BERSERK)
            self.morph("BERSERK  -  BLADES DEPLOYED", 2.0)
            self.blades = [Part(r=38, share=0.25, ram=32) for _ in range(2)]
            self.parts = list(self.blades)

    def update(self, dt):
        if self.form == "berserk" and self.state != "dying":
            self.blade_spin += dt * (2.4 + 2.5 * self.blade_push)
            r = self.blade_r + 140 * self.blade_push + 25 * math.sin(self.t * 3)
            if self.morph_t > 0:
                r *= 1 - self.morph_t / 2.0 * 0.6
            for i, name in enumerate(("wingL", "wingR")):
                a = self.blade_spin + i * math.pi
                self.piece(name).to(math.cos(a) * r, math.sin(a) * r * 0.75,
                                    (self.blade_spin * 400 + i * 180) % 360)
            self.rig_k = 10
        super().update(dt)
        for i, q in enumerate(self.blades):
            p = self.piece("wingL" if i == 0 else "wingR")
            q.x, q.y = self.x + p.x, self.y + p.y

    def move(self, dt):
        if self.form == "jet":
            tx = WIDTH / 2 + math.sin(self.t * 0.85) * 420
            ty = 140 + abs(math.sin(self.t * 0.6)) * 70
            self.glide(tx, ty, 2.4, dt)
            bank = max(-25, min(25, -(tx - self.x) * 0.08))
            for p in self.rig:
                p.ta = JET[p.name][2] + bank
        elif self.form == "siege":
            self.glide(WIDTH / 2 + math.sin(self.t * 0.3) * 140, 175, 1.2, dt)
        else:
            if self.dash_to is not None:
                tx, ty = self.dash_to
                self.glide(tx, ty, 6, dt)
                if abs(self.x - tx) + abs(self.y - ty) < 20:
                    self.dash_to = None
            else:
                tx = self.player.x * 0.6 + WIDTH / 2 * 0.4
                self.glide(tx, 190 + math.sin(self.t * 1.4) * 40, 1.6, dt)

    def morph_move(self, dt):
        self.glide(WIDTH / 2, 190, 2, dt)

    def attacks(self):
        if self.form == "jet":
            return [self.strafe_bombs, self.missile_salvo, self.needle_stream]
        if self.form == "siege":
            return [self.cannon_beams, self.artillery, self.bullet_wall, self.gatling]
        return [self.blade_storm, self.dash_slash, self.needle_stream, self.dash_slash, self.gatling]

    # ---- jet
    def strafe_bombs(self):
        for i in range(9):
            self.shell(self.x, self.y + 40, math.pi / 2 + random.uniform(-0.25, 0.25), 260, ORANGE, 0.9, 10, 160)
            self.world.audio.play("enemy_shoot", 0.6, self.x / WIDTH)
            yield 0.3

    def missile_salvo(self):
        for i in range(6):
            side = -1 if i % 2 else 1
            self.shot(self.x + side * 50, self.y - 10, -math.pi / 2 + side * 0.9, 220, (255, 140, 60), 9, 15,
                      home=1.1, life=4.0)
            self.world.audio.play("missile", 0.5)
            yield 0.18
        yield 0.8

    def needle_stream(self):
        for i in range(18):
            for k in (0, 1):
                gx, gy = self.gun(k)
                self.shot(gx, gy, self.p_aim(gx, gy) + random.uniform(-0.05, 0.05), 430, (255, 220, 120), 5, 10)
            if i % 3 == 0:
                self.world.audio.play("enemy_shoot", 0.6)
            yield 0.09

    # ---- siege
    def cannon_beams(self):
        w = self.world
        w.audio.play("laser_charge")
        for k, d in ((0, -1), (1, 1)):
            self.beams.append(Beam(*self.gun(k), math.pi / 2 + d * 0.85, warm=1.2, dur=3.4, width=30,
                                   color=(255, 80, 90), dmg=32, spin=-d * 0.5,
                                   follow=(lambda k=k: self.gun(k))))
        yield 1.2
        w.audio.play("beam")
        for i in range(8):
            self.shell(self.x, self.y, -math.pi / 2 + random.uniform(-1, 1), 220, ORANGE, 0.8, 8, 150)
            yield 0.4

    def artillery(self):
        for i in range(6 + self.phase):
            a = math.pi / 2 + random.uniform(-0.9, 0.9)
            self.shell(*self.gun(i % 2), a, random.uniform(220, 320), (255, 120, 60), random.uniform(0.8, 1.3), 12, 170)
            self.world.audio.play("enemy_heavy", 0.6)
            yield 0.4

    def bullet_wall(self):
        for row in range(5):
            gap = random.uniform(160, WIDTH - 160)
            for i in range(26):
                x = 20 + i * (WIDTH - 40) / 25
                if abs(x - gap) < 95:
                    continue
                self.shot(x, -8, math.pi / 2, 170, (255, 80, 110), 7, 14)
            self.world.audio.play("enemy_heavy", 0.6)
            yield 1.0

    def gatling(self):
        for i in range(30):
            gx, gy = self.gun(i % 2)
            self.shot(gx, gy, self.p_aim(gx, gy) + math.sin(i * 0.5) * 0.25, 330, ORANGE, 6, 12)
            if i % 4 == 0:
                self.world.audio.play("enemy_shoot", 0.6)
            yield 0.07

    # ---- berserk
    def blade_storm(self):
        self.world.audio.play("laser_charge", 0.7)
        for i in range(60):
            self.blade_push = min(1.0, i / 20) if i < 45 else max(0.0, (60 - i) / 15)
            if i % 6 == 0:
                for q in self.blades:
                    a = math.atan2(q.y - self.y, q.x - self.x)
                    self.shot(q.x, q.y, a, 180, (255, 120, 140), 6, 12)
            yield 0.05
        self.blade_push = 0.0

    def dash_slash(self):
        w = self.world
        p = w.player
        tx, ty = p.x, min(430, p.y - 160)
        self.beams.append(Beam(self.x, self.y, math.atan2(ty - self.y, tx - self.x), warm=0.6, dur=0.0, width=70,
                               color=(255, 90, 90), length=math.hypot(tx - self.x, ty - self.y) + 80, dmg=0))
        w.audio.play("laser_charge", 0.6)
        yield 0.6
        w.audio.play("dash")
        self.dash_to = (tx, ty)
        for i in range(20):
            if i % 2 == 0:
                w.fx.particles.emit(self.x, self.y, 0, 0, 0.35, 40, 8, (255, 90, 90), "flare")
            if self.dash_to is None:
                break
            yield 0.03
        for i in range(20):
            self.shot(self.x, self.y, i * math.tau / 20, 210, (255, 90, 110), 6, 12)
        yield 0.5
        self.dash_to = (self.x, 190)
        yield 0.6


# =============================================================================
class Omega(Boss):
    name = "OMEGA SINGULARITY"
    title = "The Last Construct"
    sprite = P + "spaceBuilding_007"
    scale = 1.25
    base_hp = 6600
    radius = 58
    theme_color = (255, 120, 60)
    color = (255, 120, 60)
    score = 50000
    N = 8

    def __init__(self, world, power=1.0):
        super().__init__(world, power)
        self.home_y = 230
        self.panel_img = piece_img(P + "spaceBuilding_006", 0.4)
        self.ring_img = piece_img(P + "spaceStation_018", 0.9, tint=(255, 120, 60), amount=0.25)
        self.dark = piece_img(self.sprite, self.scale, tint=(30, 0, 50), amount=0.85)
        self.panel_hp = 300 * world.diff[1] * power
        self.rot = 0.0
        self.form = "bastion"
        self.panels = [self.new_panel(i) for i in range(self.N)]
        self.parts = list(self.panels)
        self.hole = 0.0   # 0..1 black-hole intensity

    def new_panel(self, i):
        q = Part(r=34, hp=self.panel_hp)
        q.i = i
        q.a = 0.0
        q.x, q.y = self.x, self.y
        return q

    def panel_target(self, q):
        if self.form == "bastion":
            a = self.rot + q.i * math.tau / self.N
            return self.x + math.cos(a) * 150, self.y + math.sin(a) * 120, math.degrees(-a)
        if self.form == "cage":
            x = 130 + q.i * (WIDTH - 260) / (self.N - 1)
            y = 80 + 50 * abs(math.sin(self.t * 0.8 + q.i * 0.7))
            return x, y, (self.t * 90 + q.i * 45) % 360
        return self.x, self.y, 0

    def update(self, dt):
        self.rot += dt * (0.7 if self.form == "bastion" else 0.3)
        super().update(dt)
        k = min(1, (2.0 if self.morph_t > 0 else 7.0) * dt)
        for q in self.panels:
            tx, ty, ta = self.panel_target(q)
            q.x += (tx - q.x) * k
            q.y += (ty - q.y) * k
            q.a = ta
        if self.form == "hole":
            self.hole = min(1.0, self.hole + dt * 0.6)
            if self.state == "fight" and random.random() < 0.7:
                a = random.uniform(0, math.tau)
                r = random.uniform(160, 320)
                self.world.fx.particles.emit(self.x + math.cos(a) * r, self.y + math.sin(a) * r,
                                             -math.cos(a) * r * 1.6 - math.sin(a) * 120,
                                             -math.sin(a) * r * 1.6 + math.cos(a) * 120,
                                             0.55, 12, 3, random.choice([(255, 140, 60), (200, 90, 255)]), "dot")

    def priority_parts(self):
        return []

    def status_note(self):
        if self.form == "hole" and self.state == "fight" and self.morph_t <= 0:
            return "GRAVITY WELL  -  RESIST THE PULL", (220, 120, 255)
        return super().status_note()

    def pull(self, x, y):
        if self.form != "hole" or self.morph_t > 0:
            return 0.0, 0.0
        dx, dy = self.x - x, self.y - y
        d = math.hypot(dx, dy) or 1
        s = min(150.0, 26000.0 / max(d, 140)) * self.hole
        return dx / d * s, dy / d * s

    def move(self, dt):
        if self.form == "bastion":
            self.glide(WIDTH / 2 + math.sin(self.t * 0.35) * 260, self.home_y + math.sin(self.t * 0.8) * 30, 1.0, dt)
        elif self.form == "cage":
            self.glide(WIDTH / 2 + math.sin(self.t * 0.6) * 380, 280 + math.sin(self.t * 1.3) * 70, 1.3, dt)
        else:
            self.glide(WIDTH / 2 + math.sin(self.t * 0.3) * 220, 250 + math.sin(self.t * 0.5) * 40, 0.8, dt)

    def morph_move(self, dt):
        self.glide(WIDTH / 2, 250, 1.5, dt)

    def enter_phase(self, p):
        super().enter_phase(p)
        w = self.world
        if p == 1:
            self.form = "cage"
            # rebuild lost panels so the cage is complete
            alive = {q.i for q in self.panels if q.alive}
            for i in range(self.N):
                if i not in alive:
                    self.panels.append(self.new_panel(i))
            self.panels = [q for q in self.panels if q.alive]
            for q in self.panels:
                q.hp = q.max_hp = self.panel_hp * 0.8
            self.parts = list(self.panels)
            self.morph("CONTAINMENT CAGE", 2.0)
        elif p == 2:
            self.form = "hole"
            self.morph("COLLAPSE  -  SINGULARITY", 2.6)
            for q in self.panels:
                if q.alive:
                    w.fx.particles.emit(q.x, q.y, 0, 0, 0.5, 60, 10, ORANGE, "flare")

    def on_morph_done(self):
        if self.form == "hole":
            w = self.world
            for q in self.panels:
                q.alive = False
            self.panels = []
            self.parts = []
            w.fx.explode(self.x, self.y, 360, (200, 90, 255), "sonic")
            w.fx.shake(1.0)
            w.fx.do_flash(0.6, (200, 90, 255))

    def attacks(self):
        if self.form == "bastion":
            return [self.panel_volley, self.core_rings, self.sweep_beam, self.orbit_spiral]
        if self.form == "cage":
            return [self.cage_crossfire, self.laser_grid, self.core_shells, self.orbit_spiral]
        return [self.accretion, self.event_horizon, self.hawking_beams, self.accretion]

    def live_panels(self):
        return [q for q in self.panels if q.alive]

    # ---- bastion
    def panel_volley(self):
        for r in range(4):
            for q in self.live_panels():
                self.shot(q.x, q.y, self.p_aim(q.x, q.y), 260, ORANGE, 6, 12)
            self.world.audio.play("enemy_shoot", 0.8)
            yield 0.45

    def core_rings(self):
        for r in range(4):
            n = 24
            for i in range(n):
                self.shot(self.x, self.y, i * math.tau / n + r * 0.13, 170 + 20 * r, GOLD, 7, 13)
            self.world.audio.play("enemy_heavy", 0.8)
            yield 0.5

    def sweep_beam(self):
        w = self.world
        w.audio.play("laser_charge")
        d = random.choice([-1, 1])
        self.beams.append(Beam(self.x, self.y, math.pi / 2 - d * 1.3, warm=1.2, dur=3.0, width=34,
                               color=(255, 130, 60), dmg=32, spin=d * 0.85, follow=lambda: (self.x, self.y)))
        yield 1.2
        w.audio.play("beam")
        yield 3.2

    def orbit_spiral(self):
        a = random.uniform(0, math.tau)
        for i in range(45):
            for k in range(3):
                self.shot(self.x, self.y, a + k * math.tau / 3, 200, PINK, 6, 12)
            a += 0.19
            yield 0.07

    # ---- cage
    def cage_crossfire(self):
        ps = self.live_panels()
        for r in range(2):
            for q in ps:
                if q.alive:
                    a = self.p_aim(q.x, q.y)
                    for d in (-0.15, 0, 0.15):
                        self.shot(q.x, q.y, a + d, 240, ORANGE, 6, 12)
                    self.world.audio.play("enemy_shoot", 0.5, q.x / WIDTH)
                    yield 0.14
            yield 0.4

    def laser_grid(self):
        w = self.world
        ps = self.live_panels()
        if not ps:
            yield 0.5
            return
        w.audio.play("laser_charge")
        random.shuffle(ps)
        for q in ps[:3 + (len(ps) > 5)]:
            self.beams.append(Beam(q.x, q.y, math.pi / 2, warm=1.1, dur=1.2, width=30, color=(255, 120, 60),
                                   dmg=30, follow=(lambda q=q: (q.x, q.y))))
        yield 1.1
        w.audio.play("beam")
        yield 1.6

    def core_shells(self):
        for i in range(5):
            self.shell(self.x, self.y, self.p_aim() + random.uniform(-0.5, 0.5), 260, GOLD, 0.9, 12, 160)
            self.world.audio.play("enemy_heavy", 0.6)
            yield 0.5

    # ---- singularity
    def accretion(self):
        for r in range(18):
            a = random.uniform(0, math.tau)
            for k in range(3):
                b = a + k * math.tau / 3
                x, y = self.x + math.cos(b) * 520, self.y + math.sin(b) * 520
                if -40 < x < WIDTH + 40 and -40 < y < HEIGHT + 40:
                    self.shot(x, y, b + math.pi + 0.5, 150, (200, 90, 255), 6, 12, turn=0.35, life=3.2)
            yield 0.16

    def event_horizon(self):
        for r in range(5):
            n = 22
            for i in range(n):
                self.shot(self.x, self.y, i * math.tau / n + r * 0.2, 150, (255, 140, 60), 7, 13,
                          turn=0.55 * (1 if r % 2 else -1))
            self.world.audio.play("enemy_heavy", 0.8)
            yield 0.6

    def hawking_beams(self):
        w = self.world
        w.audio.play("laser_charge")
        d = random.choice([-1, 1])
        base = random.uniform(0, math.tau)
        for i in range(3):
            self.beams.append(Beam(self.x, self.y, base + i * math.tau / 3, warm=1.3, dur=4.0, width=26,
                                   color=(210, 110, 255), dmg=28, spin=0.5 * d, follow=lambda: (self.x, self.y)))
        yield 1.3
        w.audio.play("beam")
        for i in range(12):
            self.shot(self.x, self.y, self.p_aim(), 230, GOLD, 7, 13)
            yield 0.32

    def draw(self, surf, ox, oy):
        x, y = self.x + ox, self.y + oy
        flick = self.state == "dying" and int(self.die_t * 14) % 2 == 0
        if self.form != "hole" or self.hole < 0.5:
            g = A.glow(self.theme_color, 190, 0.35 + 0.1 * math.sin(self.t * 3))
            surf.blit(g, (x - 190, y - 190), special_flags=ADD)
            for k in range(2):
                img = A.rotated(self.ring_img, math.degrees(self.rot) * (1 if k else -1.4) + k * 90, 3)
                surf.blit(img, (x - img.get_width() / 2, y - img.get_height() / 2))
        if self.form == "hole":
            h = self.hole
            surf.blit(A.glow((170, 70, 255), int(150 + 60 * h), 0.5 * h + 0.2), (x - int(150 + 60 * h),
                      y - int(150 + 60 * h)), special_flags=ADD)
            pygame.draw.circle(surf, (255, 170, 90), (int(x), int(y)), int(64 + 4 * math.sin(self.t * 8)), 3)
            pygame.draw.circle(surf, (4, 0, 10), (int(x), int(y)), 60)
            img = A.rotated(self.dark, math.degrees(self.t * 2), 6)
            surf.blit(img, (x - img.get_width() / 2, y - img.get_height() / 2))
            pygame.draw.circle(surf, (0, 0, 0), (int(x), int(y)), int(34 * h))
            if self.flash > 0:
                pygame.draw.circle(surf, (255, 255, 255), (int(x), int(y)), 60, 4)
        else:
            surf.blit(self.img, (x - self.img.get_width() / 2, y - self.img.get_height() / 2))
            core = A.glow((255, 220, 120), 50, 0.7 + 0.3 * math.sin(self.t * 10))
            surf.blit(core, (x - 50, y - 50), special_flags=ADD)
            if self.flash > 0 or flick:
                surf.blit(self.white, (x - self.img.get_width() / 2, y - self.img.get_height() / 2))
        for q in self.panels:
            if not q.alive:
                continue
            img = A.rotated(self.panel_img, q.a, 6)
            px, py = q.x + ox, q.y + oy
            surf.blit(A.glow((255, 90, 60), 40, 0.35), (px - 40, py - 40), special_flags=ADD)
            surf.blit(img, (px - img.get_width() / 2, py - img.get_height() / 2))
            if q.flash > 0:
                surf.blit(A.white_of(img), (px - img.get_width() / 2, py - img.get_height() / 2))
        self.draw_part_bars(surf, ox, oy)


NEW_BOSSES = [Gemini, Leviathan, Mirage, Ares, Omega]
