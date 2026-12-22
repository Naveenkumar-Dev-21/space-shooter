"""BOSS ARCHIVE: a gallery that renders every boss live (using its real draw code) and cycles through its forms."""
import math
import pygame

from . import ui
from .config import WIDTH, HEIGHT, CYAN, WHITE, GREY, DIM
from .director import BOSSES
from .warbosses import JET, SIEGE, BERSERK

ADD = pygame.BLEND_ADD

INFO = {
    "DREADNOUGHT VX-9": (["ASSAULT", "CARRIER", "OVERDRIVE"],
                         "Twin turret streams and fan bursts. Launches scouts, then fires a tracking mega-laser."),
    "GEMINI TWINS": (["TWIN STRIKE", "LINKED ORBIT", "GEMINI PRIME"],
                     "Two hulls share one health bar. A laser tether joins them as they spin, and at 33% "
                     "they fuse into a single ship."),
    "CITADEL ARRAY": (["SHIELDED", "CORE EXPOSED", "BEAM ARRAY"],
                      "Invulnerable until its four orbiting turret pods are destroyed. Lays mines and "
                      "sweeps with rotating beams."),
    "LEVIATHAN": (["SERPENT", "OUROBOROS COIL", "SHED CARAPACE"],
                  "A segmented serpent. Hitting the armoured body does reduced damage, so aim for the head. "
                  "It coils into a ring, then sheds its tail as drones and starts lunging."),
    "MIRAGE ENGINE": (["PHANTOM", "SPECTRAL SPLIT", "HALL OF MIRRORS"],
                      "Hides among holographic decoys that also fire. Shoot a decoy to pop it, and track the real "
                      "ship when they shuffle."),
    "HIVE QUEEN": (["BROOD", "BLINK ASSAULT", "SWARM RAIN"],
                   "Homing spores and drone swarms. Teleports around the arena and rains bullets."),
    "ARES-7 WARFRAME": (["STRIKE JET", "SIEGE FORTRESS", "BERSERK"],
                        "Transforms twice: a strafing jet, then a fortress with cannon beams and artillery, "
                        "and finally a berserker with orbiting blade wings."),
    "OMEGA SINGULARITY": (["BASTION", "CONTAINMENT CAGE", "SINGULARITY"],
                          "Armour panels block your shots. They break away into a turret cage, then collapse into "
                          "a black hole whose gravity pulls you in."),
}


class _Audio:
    def play(self, *a, **k):
        pass


class _Stub:
    """Just enough of a World for boss constructors and draw code."""

    def __init__(self):
        self.diff = (1.0, 1.0, 1.0)
        self.hp_scale = self.rate_scale = 1.0
        self.audio = _Audio()


class Preview:
    def __init__(self, cls, cx, cy):
        self.boss = b = cls(_Stub(), 1.0)
        b.state = "fight"
        if b.name == "CITADEL ARRAY":
            cy += 40
        b.x, b.y = cx, cy
        self.cx, self.cy = cx, cy
        self.form = 0
        self.t = 0.0
        self.name = b.name
        self.setup(0)

    def setup(self, form):
        b = self.boss
        self.form = form
        n = b.name
        if n == "GEMINI TWINS":
            fused = form == 2
            b.fused = fused
            b.core.visible = fused
            if fused:
                b.pa.to(-104, 10, 35)
                b.pb.to(104, 10, -35)
            b.rig_k = 4
        elif n == "ARES-7 WARFRAME":
            b.layout([JET, SIEGE, BERSERK][form])
            if form == 2:
                b.piece("wingL").to(-185, 30, 0)
                b.piece("wingR").to(185, 30, 180)
        elif n == "LEVIATHAN":
            b.form = "coil" if form == 1 else "serpent"
        elif n == "OMEGA SINGULARITY":
            b.form = ["bastion", "bastion", "hole"][form]
            b.hole = 1.0
        elif n == "MIRAGE ENGINE":
            from .bosses import Part
            b.decoys = []
            for k in range(form + 1):
                q = Part(r=50, hp=1)
                q.slot = k
                b.decoys.append(q)

    def update(self, dt):
        b = self.boss
        self.t += dt
        b.t += dt
        b.flash = 0
        form = int(self.t / 3.2) % 3
        if form != self.form:
            self.setup(form)
        n = b.name
        if n == "GEMINI TWINS" and not b.fused:
            s = 340 if form == 1 else 400
            spin = self.t * 0.9 if form == 1 else 0.0
            b.pa.to(-math.cos(spin) * s / 2, -math.sin(spin) * s / 2, 0)
            b.pb.to(math.cos(spin) * s / 2, math.sin(spin) * s / 2, 0)
            b.ta.x, b.ta.y = b.x + b.pa.x, b.y + b.pa.y
            b.tb.x, b.tb.y = b.x + b.pb.x, b.y + b.pb.y
        elif n == "ARES-7 WARFRAME" and form == 2:
            a = self.t * 2.5
            for i, nm in enumerate(("wingL", "wingR")):
                b.piece(nm).to(math.cos(a + i * math.pi) * 185, math.sin(a + i * math.pi) * 120,
                               (self.t * 500 + i * 180) % 360)
        elif n == "LEVIATHAN":
            k = len(b.segs)
            if b.form == "coil":
                b.x = self.cx + math.cos(self.t) * 170
                b.y = self.cy + math.sin(self.t) * 105
                for i, q in enumerate(b.segs):
                    a = self.t - (i + 1) * math.tau / (k + 1)
                    q.x, q.y = self.cx + math.cos(a) * 170, self.cy + math.sin(a) * 105
            else:
                b.x = self.cx - 240
                b.y = self.cy + math.sin(self.t * 2) * 40
                for i, q in enumerate(b.segs[: 8 if form == 2 else k]):
                    q.x = self.cx - 240 + (i + 1) * 34
                    q.y = self.cy + math.sin(self.t * 2 - (i + 1) * 0.45) * 40
                if form == 2:
                    b.segs = b.segs[:8]
            px, py = b.x, b.y
            for q in b.segs:
                q.a = _angle(q.x - px, q.y - py)
                px, py = q.x, q.y
            b.vx = (b.segs[0].x - b.x) * -1
            b.vy = (b.segs[0].y - b.y) * -1
        elif n == "OMEGA SINGULARITY":
            b.rot += dt * 0.7
            if b.form == "bastion":
                for q in b.panels:
                    a = b.rot + q.i * math.tau / b.N
                    r = 150 if form == 0 else 210
                    q.x, q.y = b.x + math.cos(a) * r, b.y + math.sin(a) * r * 0.8
                    q.a = math.degrees(-a)
                    q.alive = True
            else:
                for q in b.panels:
                    q.alive = False
        elif n == "MIRAGE ENGINE":
            offs = [-140, 140, -280]
            for q in b.decoys:
                k = q.slot
                q.x = self.cx + offs[k]
                q.y = self.cy + math.sin(self.t * 1.5 + k) * 20
            b.slots = [(0, 0)]
        elif n == "CITADEL ARRAY":
            b.ring_rot += dt * 0.5
            for p in b.pods:
                p.place()
                p.alive = form == 0
            b.phase = 0 if form == 0 else form
        b.update_rig(dt)

    def draw(self, surf):
        self.boss.draw(surf, 0, 0)


def _angle(dx, dy):
    from . import assets as A
    return A.angle_to(dx, dy)


class BossArchive:
    """Scene listing every boss with a live, form-cycling preview."""

    def __init__(self, app, back):
        self.app = app
        self.back = back
        self.t = 0.0
        self.index = 0
        self.cx, self.cy = 790, 330
        self.preview = None
        self.make()

    def make(self):
        self.preview = Preview(BOSSES[self.index], self.cx, self.cy)

    def row(self, i):
        return pygame.Rect(60, 150 + i * 56, 330, 48)

    def handle(self, ev):
        a = self.app.audio
        n = len(BOSSES)
        if (ev.type == pygame.KEYDOWN and ev.key in (pygame.K_ESCAPE, pygame.K_BACKSPACE, pygame.K_RETURN)) or \
                (ev.type == pygame.MOUSEBUTTONDOWN and ev.button == 3) or \
                (ev.type == pygame.JOYBUTTONDOWN and ev.button == 1):
            a.play("ui_back")
            self.app.goto(self.back(self.app))
        elif ev.type == pygame.KEYDOWN and ev.key in (pygame.K_UP, pygame.K_w, pygame.K_DOWN, pygame.K_s):
            self.index = (self.index + (1 if ev.key in (pygame.K_DOWN, pygame.K_s) else -1)) % n
            a.play("ui_move")
            self.make()
        elif ev.type == pygame.MOUSEBUTTONDOWN and ev.button == 1:
            for i in range(n):
                if self.row(i).collidepoint(ev.pos) and i != self.index:
                    self.index = i
                    a.play("ui_move")
                    self.make()

    def update(self, dt):
        self.t += dt
        self.preview.update(dt)

    def draw(self, surf):
        from .scenes import draw_backdrop, header, footer_hint
        draw_backdrop(self.app, surf, self.app.dt, 90)
        header(surf, "BOSS ARCHIVE", f"{len(BOSSES)} hostile command units on record")
        for i, cls in enumerate(BOSSES):
            r = self.row(i)
            sel = i == self.index
            col = cls.theme_color
            ui.panel(surf, r, col if sel else DIM, 200 if sel else 110, accent=sel)
            ui.draw_text(surf, f"{i + 1:02d}", (r.x + 16, r.centery), 16, col if sel else GREY, anchor="midleft")
            ui.draw_text(surf, cls.name, (r.x + 60, r.centery), 17, WHITE if sel else (170, 180, 205),
                         anchor="midleft")
        cls = BOSSES[self.index]
        view = pygame.Rect(420, 140, 800, 400)
        ui.panel(surf, view, cls.theme_color, 120)
        prev = surf.get_clip()
        surf.set_clip(view.inflate(-6, -6))
        self.preview.draw(surf)
        surf.set_clip(prev)
        forms, lore = INFO.get(cls.name, ([], ""))
        from .forms import FORMS, BOSS_FORM
        fk = BOSS_FORM.get(cls.name)
        if fk:
            ui.draw_text(surf, "DEFEAT TO STEAL", (view.right - 20, view.y + 14), 12, (150, 160, 190), anchor="topright")
            ui.draw_text(surf, FORMS[fk].name, (view.right - 20, view.y + 32), 18, (255, 210, 110), anchor="topright")
            ui.draw_text(surf, FORMS[fk].desc.upper(), (view.right - 20, view.y + 56), 11, (200, 190, 160),
                         anchor="topright")
        ui.draw_text(surf, cls.name, (view.x + 20, view.y + 14), 22, cls.theme_color)
        ui.draw_text(surf, cls.title.upper(), (view.x + 20, view.y + 44), 14, (170, 185, 215))
        # form chips
        x = view.x + 20
        for k, f in enumerate(forms):
            on = k == self.preview.form
            w = ui.text(f"{k + 1}  {f}", 14).get_width() + 34
            chip = pygame.Rect(x, view.bottom + 14, w, 32)
            ui.panel(surf, chip, cls.theme_color if on else DIM, 210 if on else 100, accent=on)
            ui.draw_text(surf, f"{k + 1}  {f}", chip.center, 14, WHITE if on else GREY, anchor="center")
            x += w + 12
        y = view.bottom + 60
        for ln in _wrap(lore, view.w - 40, 16):
            ui.draw_text(surf, ln, (view.x + 20, y), 16, (205, 215, 240))
            y += 24
        footer_hint(surf, "Up / Down browse   Esc back")


def _wrap(s, width, size):
    out, cur = [], ""
    for w in s.split():
        cand = (cur + " " + w).strip()
        if cur and ui.text(cand, size).get_width() > width:
            out.append(cur)
            cur = w
        else:
            cur = cand
    if cur:
        out.append(cur)
    return out
