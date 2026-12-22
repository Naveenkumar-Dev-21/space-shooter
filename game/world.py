"""The gameplay world: entities, collisions, scoring/combo, events. Rendering of the play field."""
import math
import random
import pygame

from . import assets as A
from .config import WIDTH, HEIGHT, DIFFICULTY, CYAN, GOLD, WHITE, RED, ORANGE, WEAPON_ORDER
from .player import Player
from .projectiles import BulletPool
from .powerups import PowerUp, random_kind
from .director import Director
from .fx import FX

ADD = pygame.BLEND_ADD
BUCKET = 128


class Input:
    __slots__ = ("move", "fire", "dash", "missile", "bomb", "swap", "steer", "transform", "overdrive")

    def __init__(self):
        self.move = (0.0, 0.0)
        self.fire = self.dash = self.missile = self.bomb = False
        self.swap = 0
        self.steer = None
        self.transform = 0
        self.overdrive = False


class Banner:
    def __init__(self, text, color, dur, sub="", small=False, warning=False):
        self.text, self.color, self.dur, self.sub, self.small, self.warning = text, color, dur, sub, small, warning
        self.t = 0.0


class World:
    def __init__(self, app, mode, ship):
        self.app = app
        self.save = app.save
        self.audio = app.audio
        self.bg = app.bg
        self.mode = mode
        self.fx = FX()
        self.fx.load()
        self.fx.shake_enabled = self.save.settings["shake"]
        self.diff = DIFFICULTY[self.save.settings["difficulty"]]
        self.hp_scale = 1.0
        self.rate_scale = 1.0
        self.pbullets = BulletPool(600)
        self.ebullets = BulletPool(1100)
        self.enemies = []
        self.pending = []
        self.delayed = []
        self.missiles = []
        self.powerups = []
        self.cores = []      # boss cores waiting to be absorbed (stolen forms)
        self.boss = None
        self.player = Player(self, ship)
        self.score = 0
        self.kills = 0
        self.combo = 0
        self.combo_t = 0.0
        self.max_combo = 0
        self.grazes = 0
        self.time = 0.0
        self.banners = []
        self.warning_t = 0.0
        self.warning_name = ""
        self.result = None
        self.result_delay = 0.0
        self.slow = 0.0
        self.bosses_killed = 0
        self.director = Director(self, mode)
        self.vig = A.vignette(WIDTH, HEIGHT, 0.55)
        self.bg.speed = 1.0
        self.score_shown = 0.0
        self.audio.play("voice_ready")

    # ---- events / API used by entities -----------------------------------------
    def spawn(self, e):
        self.pending.append(e)

    def spawn_later(self, delay, cls, *args):
        self.delayed.append([delay, cls, args])

    def enemy_shot(self, x, y, angle, speed, color, radius, dmg, turn=0.0, accel=0.0, home=0.0, life=8.0):
        img = A.orb(color, radius)
        return self.ebullets.spawn(x, y, math.cos(angle) * speed, math.sin(angle) * speed, dmg, radius * 0.75,
                                   img, None, color, life, 0, accel, turn, home)

    def add_score(self, pts, x=None, y=None, label=None, color=GOLD):
        if self.player.double_score > 0:
            pts *= 2
        self.score += int(pts)
        if x is not None and label:
            self.fx.text(x, y, label, color, 18, 0.9)

    @property
    def multiplier(self):
        return min(8, 1 + self.combo // 10)

    def on_enemy_killed(self, e):
        self.kills += 1
        if not e.is_hazard:
            self.player.tf.charge(2.5)
            self.combo += 1
            self.max_combo = max(self.max_combo, self.combo)
        self.combo_t = 3.0
        pts = e.score * self.multiplier
        self.add_score(pts, e.x, e.y - 10, f"{pts * (2 if self.player.double_score > 0 else 1)}",
                       GOLD if pts < 1000 else (255, 140, 255))
        if self.combo and self.combo % 10 == 0:
            self.fx.text(self.player.x, self.player.y - 70, f"COMBO x{self.multiplier}", CYAN, 24, 1.2)
            self.audio.play("pickup", 0.6)
        chance = e.drop * (1.6 if self.player.hull < self.player.max_hull * 0.35 else 1.0)
        if random.random() < chance:
            kind = random_kind()
            if self.player.hull < self.player.max_hull * 0.35 and random.random() < 0.5:
                kind = "repair"
            self.drop(e.x, e.y, kind)

    def drop(self, x, y, kind):
        self.powerups.append(PowerUp(x, y, kind))

    def on_player_hit(self):
        if self.combo > 0:
            self.combo //= 2

    def nova(self, x, y):
        fx = self.fx
        fx.do_flash(0.8, (200, 230, 255))
        fx.shake(0.8)
        fx.ring(x, y, 20, 1400, 1.0, (140, 220, 255), 10)
        fx.ring(x, y, 10, 900, 0.7, (255, 255, 255), 4)
        fx.burst(x, y, (120, 200, 255), 60, 900, 0.9, 20, "spark", 1.5)
        self.audio.play("bomb")
        self.ebullets_to_score()
        for e in list(self.enemies):
            if e.alive and e.on_screen() and not getattr(e, "ghost", False):
                e.hit(70 if e.is_boss else 160, e.x, e.y)
            if e.is_boss:
                for p in e.live_parts():
                    e.hit_part(p, 120 if p.hp is not None else 70 / max(1, len(e.parts)), p.x, p.y)

    def pull(self, x, y):
        if self.boss is not None and self.boss.state == "fight":
            return self.boss.pull(x, y)
        return 0.0, 0.0

    def ebullets_to_score(self):
        n = 0
        for b in self.ebullets.active:
            if b.alive:
                n += 1
                if n % 3 == 0:
                    self.fx.particles.emit(b.x, b.y, 0, -80, 0.5, 14, 2, GOLD, "spark")
        self.ebullets.clear()
        if n:
            self.add_score(n * 10)

    def banner(self, text, color, dur=2.0, sub="", small=False):
        self.banners = [b for b in self.banners if b.warning]
        self.banners.append(Banner(text, color, dur, sub, small))

    def warning(self, name):
        self.warning_t = 3.6
        self.warning_name = name
        self.audio.play("siren")
        self.fx.shake(0.3)

    def spawn_boss(self, cls, power):
        b = cls(self, power)
        self.boss = b
        self.enemies.append(b)
        self.banner(b.name, b.theme_color, 2.6, sub=b.title)
        self.audio.play("voice_fight")

    def boss_dying(self, b):
        self.ebullets_to_score()
        self.slowmo(1.2)
        self.audio.music(None)

    def on_boss_defeated(self, b):
        from .forms import FormCore, BOSS_FORM
        key = BOSS_FORM.get(b.name)
        if key:
            self.cores.append(FormCore(b.x, b.y, key, b.theme_color))
        self.boss = None
        self.bosses_killed += 1
        pts = int(b.score * b.power)
        self.add_score(pts, b.x, b.y, f"BOSS BONUS {pts}", (255, 160, 255))
        self.banner("TARGET DESTROYED", GOLD, 3.0, sub=f"+{pts}")
        self.audio.play("voice_congrats")
        p = self.player
        kinds = [p.weapon, "repair", "shield", random.choice(["missiles", "bomb", "invincible", "double"])]
        if self.mode == "bossrush":
            kinds += ["repair", random.choice(WEAPON_ORDER)]
        for i, k in enumerate(kinds):
            self.drop(b.x + (i - len(kinds) / 2) * 50, b.y, k)
        if self.mode != "survival":
            self.audio.music("ending" if self.director.stage_i + 1 >= len(self.director.stages) else "level2")

    def wave_cleared(self, n):
        bonus = 500 * n
        self.add_score(bonus)
        self.banner("WAVE CLEAR", (120, 255, 200), 2.2, sub=f"BONUS +{bonus * (2 if self.player.double_score > 0 else 1)}",
                    small=False)
        p = self.player
        if p.level < 5 and random.random() < 0.6:
            kind = p.weapon
        else:
            kind = random.choice([random.choice(WEAPON_ORDER), "repair", "shield", "missiles", "bomb"])
        x = random.uniform(300, WIDTH - 300)
        self.drop(x, 140, kind)
        self.fx.ring(x, 140, 10, 90, 0.5, (120, 255, 200), 3)

    def victory(self):
        if self.result is None:
            self.result = "victory"
            self.result_delay = 3.0
            self.audio.music("ending")
            self.audio.play("voice_victory")

    def slowmo(self, dur):
        self.slow = max(self.slow, dur)

    # ---- update ---------------------------------------------------------------
    def update(self, real_dt, inp):
        dt = real_dt
        if self.slow > 0:
            self.slow -= real_dt
            dt *= 0.35
        self.time += dt
        self.fx.update(dt)
        self.bg.update(dt)
        self.director.update(dt)
        self.player.update(dt, inp)

        for d in self.delayed:
            d[0] -= dt
            if d[0] <= 0:
                self.spawn(d[1](self, *d[2]))
        self.delayed = [d for d in self.delayed if d[0] > 0]
        if self.pending:
            self.enemies.extend(self.pending)
            self.pending = []
        for e in self.enemies:
            e.update(dt)
        p = self.player
        self.pbullets.update(dt)
        self.ebullets.update(dt, (p.x, p.y) if p.alive else None)
        for m in self.missiles:
            m.update(dt, self.enemies, self.fx)
        for pu in self.powerups:
            pu.update(dt, p)

        self.collide()
        self.update_cores(dt)

        self.enemies = [e for e in self.enemies if e.alive]
        self.missiles = [m for m in self.missiles if m.alive]
        self.powerups = [u for u in self.powerups if u.alive]
        if self.boss is not None and not self.boss.alive and self.boss.state != "dying":
            self.boss = None
        self.combo_t -= dt
        if self.combo_t <= 0 and self.combo:
            self.combo = 0
        for b in self.banners:
            b.t += real_dt
        self.banners = [b for b in self.banners if b.t < b.dur]
        if self.warning_t > 0:
            before = self.warning_t
            self.warning_t -= real_dt
            if before > 1.8 >= self.warning_t:
                self.audio.play("siren")
        self.score_shown += (self.score - self.score_shown) * min(1, 10 * real_dt)
        if p.game_over and self.result is None:
            self.result = "gameover"
            self.result_delay = 1.5
            self.audio.play("voice_gameover")
            self.audio.music(None)
        if self.result:
            self.result_delay -= real_dt

    def collide(self):
        p = self.player
        fx = self.fx
        # bucket enemies by x
        grid = {}
        for e in self.enemies:
            if not e.alive or getattr(e, "alpha", 255) < 120 or getattr(e, "ghost", False):
                continue
            r = e.r
            for bx in range(int((e.x - r) // BUCKET), int((e.x + r) // BUCKET) + 1):
                grid.setdefault(bx, []).append(e)
        pods = self.boss.live_parts() if self.boss is not None else []

        for b in self.pbullets.active:
            if not b.alive:
                continue
            if pods:
                for q in pods:
                    if q.alive:
                        dx, dy = q.x - b.x, q.y - b.y
                        if dx * dx + dy * dy < (q.r + b.r) ** 2:
                            dealt = self.boss.hit_part(q, b.dmg, b.x, b.y)
                            if dealt:
                                self._hit_fx(self.boss, b, dealt)
                            else:
                                fx.sparks(b.x, b.y, (180, 200, 255), 2, 150)
                            b.alive = False
                            break
                if not b.alive:
                    continue
            cand = grid.get(int(b.x // BUCKET))
            if cand:
                for e in cand:
                    if not e.alive:
                        continue
                    dx, dy = e.x - b.x, e.y - b.y
                    rr = e.r + b.r
                    if dx * dx + dy * dy < rr * rr:
                        if b.hits is not None and e in b.hits:
                            continue
                        dealt = e.hit(b.dmg, b.x, b.y)
                        self._hit_fx(e, b, dealt)
                        if b.pierce > 0:
                            b.pierce -= 1
                            if b.hits is None:
                                b.hits = set()
                            b.hits.add(e)
                        else:
                            b.alive = False
                            break

        for m in self.missiles:
            if not m.alive:
                continue
            for e in self.enemies:
                if e.alive and not getattr(e, "ghost", False) and (e.x - m.x) ** 2 + (e.y - m.y) ** 2 < (e.r + m.r) ** 2:
                    m.alive = False
                    e.hit(m.dmg, m.x, m.y)
                    fx.explode(m.x, m.y, 70, (255, 160, 60), "simple", False)
                    self.audio.play("explode_small", 0.6)
                    for o in self.enemies:
                        if o is not e and o.alive and (o.x - m.x) ** 2 + (o.y - m.y) ** 2 < 70 ** 2:
                            o.hit(18, o.x, o.y)
                    break
            if m.alive and pods:
                for q in pods:
                    if (q.x - m.x) ** 2 + (q.y - m.y) ** 2 < (q.r + m.r) ** 2:
                        m.alive = False
                        self.boss.hit_part(q, m.dmg, m.x, m.y)
                        fx.explode(m.x, m.y, 70, (255, 160, 60), "simple", False)
                        break

        if not p.alive:
            return
        pr = p.r
        graze_r = 34
        for b in self.ebullets.active:
            if not b.alive:
                continue
            dx, dy = b.x - p.x, b.y - p.y
            d2 = dx * dx + dy * dy
            if d2 < (pr + b.r) ** 2:
                if p.vulnerable:
                    p.damage(b.dmg)
                    b.alive = False
                    fx.burst(b.x, b.y, b.color, 8, 200, 0.3, 10)
                elif p.invincible > 0 or p.dash_t > 0 or p.titan:
                    if p.invincible > 0 or p.titan:
                        b.alive = False
                        fx.sparks(b.x, b.y, GOLD, 3)
            elif d2 < (graze_r + b.r) ** 2 and b.hits is None and p.vulnerable:
                b.hits = True
                self.grazes += 1
                self.add_score(20)
                p.tf.charge(1.2)
                fx.particles.emit(p.x + dx * 0.5, p.y + dy * 0.5, dx * 2, dy * 2, 0.25, 10, 2, (200, 240, 255),
                                  "spark")

        for e in self.enemies:
            if not e.alive or getattr(e, "ghost", False):
                continue
            rr = e.r * 0.8 + 16
            if (e.x - p.x) ** 2 + (e.y - p.y) ** 2 < rr * rr:
                if (p.invincible > 0 or p.titan) and not e.is_boss:
                    e.hit(999, e.x, e.y)
                elif p.vulnerable:
                    p.damage(e.ram_damage)
                    if not e.is_boss:
                        e.hit(60, e.x, e.y)
        if self.boss is not None:
            for beam in self.boss.beams:
                if beam.hits(p.x, p.y, pr):
                    p.damage(beam.dmg)
            if p.vulnerable and self.boss.state == "fight":
                for q in pods:
                    if q.alive and q.ram and (q.x - p.x) ** 2 + (q.y - p.y) ** 2 < (q.r * 0.8 + 14) ** 2:
                        p.damage(q.ram)
                        break
        for u in self.powerups:
            if (u.x - p.x) ** 2 + (u.y - p.y) ** 2 < 44 ** 2:
                u.alive = False
                u.apply(self)

    def update_cores(self, dt):
        p = self.player
        for c in self.cores:
            c.update(dt, p)
            if p.alive and (c.x - p.x) ** 2 + (c.y - p.y) ** 2 < 40 ** 2:
                c.alive = False
                self.absorb_core(c)
        self.cores = [c for c in self.cores if c.alive]

    def absorb_core(self, c):
        p = self.player
        upgrade = c.key in p.forms
        f = p.add_form(c.key)
        fx = self.fx
        fx.do_flash(0.45, c.color)
        fx.ring(p.x, p.y, 10, 260, 0.6, c.color, 5)
        fx.ring(p.x, p.y, 10, 160, 0.45, GOLD, 3)
        fx.burst(p.x, p.y, c.color, 50, 520, 0.8, 16, "spark", 1.3)
        fx.shake(0.4)
        self.audio.play("powerup")
        self.audio.play("voice_upgrade" if upgrade else "voice_powerup")
        title = f"{f.name}  LV {f.level}" if upgrade else f"FORM STOLEN: {f.name}"
        self.banner(title, c.color, 2.6, sub=f.desc.upper(), small=True)

    def _hit_fx(self, e, b, dealt):
        fx = self.fx
        col = b.color if b.color != (255, 255, 255) else (120, 200, 255)
        fx.particles.emit(b.x, b.y, 0, 0, 0.1, 28, 10, (180, 220, 255), "flare")
        if random.random() < 0.5:
            fx.sparks(b.x, b.y, (150, 210, 255), 2, 220, -math.pi / 2 + math.pi)
        self.audio.play("hit", 0.6, b.x / WIDTH)
        if dealt:
            self.player.tf.charge(dealt * 0.012)
        if dealt and not e.is_hazard:
            acc = getattr(e, "_dmg_acc", 0) + dealt
            e._dmg_acc = acc
            if self.time - getattr(e, "_dmg_t", -1) > 0.12:
                e._dmg_t = self.time
                e._dmg_acc = 0
                fx.text(b.x + random.uniform(-12, 12), b.y - 12, str(int(acc)),
                        (255, 255, 255) if acc < 30 else (255, 220, 120), 13 if acc < 30 else 16, 0.45, -110)

    # ---- draw ----------------------------------------------------------------
    def draw(self, surf):
        ox, oy = self.fx.offset()
        self.bg.draw(surf)
        for e in self.enemies:
            e.draw_glow(surf, ox, oy)
        for u in self.powerups:
            u.draw(surf, ox, oy)
        for c in self.cores:
            c.draw(surf, ox, oy)
        for e in self.enemies:
            if not e.is_boss:
                e.draw(surf, ox, oy)
        if self.boss is not None:
            self.boss.draw(surf, ox, oy)
            self.boss.draw_beams(surf, ox, oy, self.time)
        self.pbullets.draw_player(surf, ox, oy)
        for m in self.missiles:
            m.draw(surf, ox, oy)
        self.player.draw(surf, ox, oy)
        self.fx.draw_under(surf, ox, oy)
        self.fx.draw_over(surf, ox, oy)
        self.ebullets.draw_enemy(surf, ox, oy)
        surf.blit(self.vig, (0, 0))
