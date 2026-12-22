"""Scenes: menus, mode/ship selection, settings, controls, scores, credits, gameplay, pause, results."""
import math
import random
import pygame

from . import assets as A
from . import ui
from .config import (WIDTH, HEIGHT, TITLE, CYAN, GOLD, WHITE, RED, GREEN, PURPLE, ORANGE, GREY, DIM, BLUE,
                     SHIPS, SHIP_ORDER, MODES, MODE_ORDER, DIFFICULTY, DIFFICULTY_ORDER, WEAPONS)
from .world import World, Input
from .hud import HUD

ADD = pygame.BLEND_ADD


class Scene:
    def __init__(self, app):
        self.app = app
        self.t = 0.0

    def handle(self, ev):
        pass

    def update(self, dt):
        self.t += dt

    def draw(self, surf):
        pass

    def back_pressed(self, ev):
        return (ev.type == pygame.KEYDOWN and ev.key in (pygame.K_ESCAPE, pygame.K_BACKSPACE)) or \
               (ev.type == pygame.MOUSEBUTTONDOWN and ev.button == 3 and not self._mouse_on_menu(ev)) or \
               (ev.type == pygame.JOYBUTTONDOWN and ev.button == 1)

    def _mouse_on_menu(self, ev):
        m = getattr(self, "menu", None)
        return m is not None and any(it.rect.collidepoint(ev.pos) for it in m.items)


def draw_backdrop(app, surf, dt, dim=0):
    app.bg.update(dt)
    app.bg.draw(surf)
    if dim:
        s = pygame.Surface((WIDTH, HEIGHT), pygame.SRCALPHA)
        s.fill((2, 4, 12, dim))
        surf.blit(s, (0, 0))
    surf.blit(app.vignette, (0, 0))


def header(surf, title, sub=None, color=CYAN):
    ui.draw_glow_text(surf, title, (WIDTH / 2, 70), 44, color, "title")
    if sub:
        ui.draw_text(surf, sub, (WIDTH / 2, 112), 16, (150, 170, 210), anchor="midtop")


def footer_hint(surf, s):
    ui.draw_text(surf, s, (WIDTH / 2, HEIGHT - 28), 14, (110, 125, 160), anchor="center")


# =============================================================================
class MainMenu(Scene):
    def __init__(self, app):
        super().__init__(app)
        app.audio.music("title")
        app.bg.set_theme("helix")
        self.menu = ui.Menu([
            ui.MenuItem("PLAY", lambda: app.goto(ModeSelect(app))),
            ui.MenuItem("HIGH SCORES", lambda: app.goto(HighScores(app))),
            ui.MenuItem("BOSS ARCHIVE", self.open_archive),
            ui.MenuItem("SETTINGS", lambda: app.goto(Settings(app, self))),
            ui.MenuItem("CONTROLS", lambda: app.goto(Controls(app, self))),
            ui.MenuItem("CREDITS", lambda: app.goto(Credits(app))),
            ui.MenuItem("QUIT", app.quit),
        ], (WIDTH / 2, 488), 360, 48, 22)
        self.ship = A.image("player/playerShip1_blue", 1.1)
        self.flames = [A.image(f"effects/fire{i:02d}", 1.8) for i in (11, 14, 15, 14)]
        self.flyers = []
        self.flyer_t = 1.0
        self.fx_particles = []

    def open_archive(self):
        from .archive import BossArchive
        self.app.goto(BossArchive(self.app, MainMenu))

    def handle(self, ev):
        self.menu.handle(ev, self.app.audio)

    def update(self, dt):
        super().update(dt)
        self.menu.update(dt)
        self.flyer_t -= dt
        if self.flyer_t <= 0:
            self.flyer_t = random.uniform(1.5, 3.5)
            img = A.image(random.choice(["enemies/enemyRed1", "enemies/enemyBlue2", "enemies/enemyBlack4",
                                         "enemies/enemyGreen3", "enemies/ufoRed"]), random.uniform(0.35, 0.55))
            img = A.darken(img, 0.6)
            self.flyers.append([random.uniform(0, WIDTH), -60, random.uniform(-40, 40), random.uniform(80, 160), img])
        for f in self.flyers:
            f[0] += f[2] * dt
            f[1] += f[3] * dt
        self.flyers = [f for f in self.flyers if f[1] < HEIGHT + 80]

    def draw(self, surf):
        draw_backdrop(self.app, surf, self.app.dt)
        for x, y, _, _, img in self.flyers:
            surf.blit(img, (x - img.get_width() / 2, y - img.get_height() / 2))
        # hero ship hovering to the right
        hx, hy = WIDTH - 230, 470 + math.sin(self.t * 1.4) * 14
        fl = self.flames[int(self.t * 20) % 4]
        for ex in (-16, 16):
            surf.blit(fl, (hx + ex - fl.get_width() / 2, hy + 34))
        surf.blit(A.glow((60, 150, 255), 70, 0.8), (hx - 70, hy + 40 - 70), special_flags=ADD)
        surf.blit(self.ship, (hx - self.ship.get_width() / 2, hy - self.ship.get_height() / 2))
        # logo
        pulse = 0.85 + 0.15 * math.sin(self.t * 2)
        ui.draw_glow_text(surf, "HELIX", (WIDTH / 2, 150), 92, CYAN, "title", "center", pulse)
        ui.draw_glow_text(surf, "V A N G U A R D", (WIDTH / 2, 232), 40, (190, 120, 255), "title", "center", pulse)
        w = 300 + 40 * math.sin(self.t * 1.3)
        pygame.draw.line(surf, (60, 200, 255), (WIDTH / 2 - w, 268), (WIDTH / 2 + w, 268), 1)
        ui.draw_text(surf, "DEFEND THE HELIX LINE", (WIDTH / 2, 280), 16, (140, 160, 210), anchor="midtop")
        self.menu.draw(surf)
        footer_hint(surf, "Arrows / WASD to navigate   Enter to select   F11 fullscreen")


# =============================================================================
class ModeSelect(Scene):
    def __init__(self, app):
        super().__init__(app)
        self.index = 0
        self.cards = []

    def handle(self, ev):
        a = self.app.audio
        if self.back_pressed(ev):
            a.play("ui_back")
            self.app.goto(MainMenu(self.app))
        elif ev.type == pygame.KEYDOWN:
            if ev.key in (pygame.K_LEFT, pygame.K_a):
                self.index = (self.index - 1) % 3
                a.play("ui_move")
            elif ev.key in (pygame.K_RIGHT, pygame.K_d):
                self.index = (self.index + 1) % 3
                a.play("ui_move")
            elif ev.key in (pygame.K_RETURN, pygame.K_SPACE, pygame.K_KP_ENTER):
                self.select()
        elif ev.type == pygame.MOUSEMOTION:
            for i, r in enumerate(self.cards):
                if r.collidepoint(ev.pos) and i != self.index:
                    self.index = i
                    a.play("ui_move")
        elif ev.type == pygame.MOUSEBUTTONDOWN and ev.button == 1:
            for i, r in enumerate(self.cards):
                if r.collidepoint(ev.pos):
                    self.index = i
                    self.select()

    def select(self):
        self.app.audio.play("ui_select")
        self.app.goto(ShipSelect(self.app, MODE_ORDER[self.index]))

    def draw(self, surf):
        draw_backdrop(self.app, surf, self.app.dt, 60)
        header(surf, "SELECT MODE", "Choose your mission")
        self.cards = []
        icons = ["bosses/spaceShips_005", "enemies/ufoRed", "bosses/spaceStation_026"]
        colors = [CYAN, ORANGE, (220, 90, 255)]
        for i, key in enumerate(MODE_ORDER):
            sel = i == self.index
            cw, ch = 340, 400
            x = WIDTH / 2 + (i - 1) * 380 - cw / 2
            y = 170 - (10 if sel else 0)
            r = pygame.Rect(x, y, cw, ch)
            self.cards.append(r)
            col = colors[i] if sel else DIM
            ui.panel(surf, r, col, 210 if sel else 150, 2)
            if sel:
                surf.blit(pygame.transform.smoothscale(A.glow(colors[i], 120, 0.25), (cw + 60, ch + 60)),
                          (x - 30, y - 30), special_flags=ADD)
            img = A.fit(icons[i], 150)
            bob = math.sin(self.t * 2 + i) * 6 if sel else 0
            surf.blit(img, (r.centerx - img.get_width() / 2, y + 40 + bob))
            ui.draw_glow_text(surf, MODES[key]["name"], (r.centerx, y + 225), 30, colors[i] if sel else GREY, "title",
                              glow=0.8 if sel else 0.3)
            self._wrap(surf, MODES[key]["desc"], r.centerx, y + 262, cw - 50, (200, 210, 235) if sel else GREY)
            best = self.app.save.best(key)
            ui.draw_text(surf, f"BEST  {best:,}", (r.centerx, y + ch - 36), 18, GOLD if sel else GREY,
                         anchor="center")
        footer_hint(surf, "Left / Right to choose   Enter to continue   Esc back")

    def _wrap(self, surf, s, cx, y, width, color):
        words, line = s.split(), ""
        f = A.font("ui", 16)
        for wd in words:
            test = (line + " " + wd).strip()
            if f.size(test)[0] > width:
                ui.draw_text(surf, line, (cx, y), 16, color, anchor="midtop")
                y += 24
                line = wd
            else:
                line = test
        if line:
            ui.draw_text(surf, line, (cx, y), 16, color, anchor="midtop")


# =============================================================================
class ShipSelect(ModeSelect):
    def __init__(self, app, mode):
        super().__init__(app)
        self.mode = mode
        self.index = 1

    def handle(self, ev):
        if self.back_pressed(ev):
            self.app.audio.play("ui_back")
            self.app.goto(ModeSelect(self.app))
            return
        super().handle(ev)

    def select(self):
        a = self.app.audio
        a.play("ui_select")
        self.app.start_game(self.mode, SHIP_ORDER[self.index])

    def draw(self, surf):
        draw_backdrop(self.app, surf, self.app.dt, 60)
        header(surf, "SELECT SHIP", f"{MODES[self.mode]['name']}  -  difficulty {self.app.save.settings['difficulty']}")
        self.cards = []
        for i, key in enumerate(SHIP_ORDER):
            cfg = SHIPS[key]
            sel = i == self.index
            cw, ch = 340, 420
            x = WIDTH / 2 + (i - 1) * 380 - cw / 2
            y = 160 - (10 if sel else 0)
            r = pygame.Rect(x, y, cw, ch)
            self.cards.append(r)
            col = cfg["color"] if sel else DIM
            ui.panel(surf, r, col, 210 if sel else 150)
            img = A.image(f"player/{cfg['sprite']}", 1.25)
            bob = math.sin(self.t * 2.5) * 8 if sel else 0
            cx, cy = r.centerx, y + 110 + bob
            if sel:
                fl = A.image(f"effects/fire{(11, 14, 15, 14)[int(self.t * 20) % 4]:02d}", 1.8)
                for ex in (-18, 18):
                    surf.blit(fl, (cx + ex - fl.get_width() / 2, cy + 38))
                surf.blit(A.glow(cfg["color"], 90, 0.5), (cx - 90, cy - 90), special_flags=ADD)
            surf.blit(img, (cx - img.get_width() / 2, cy - img.get_height() / 2))
            ui.draw_glow_text(surf, cfg["name"], (cx, y + 215), 28, cfg["color"] if sel else GREY, "title",
                              glow=0.8 if sel else 0.3)
            self._wrap(surf, cfg["desc"], cx, y + 240, cw - 40, (200, 210, 235) if sel else GREY)
            stats = [("SPEED", cfg["speed"] / 480), ("HULL", cfg["hull"] / 140), ("SHIELD", cfg["shield"] / 130),
                     ("DASH", 0.9 / cfg["dash_cd"])]
            for k, (name, v) in enumerate(stats):
                yy = y + 300 + k * 28
                ui.draw_text(surf, name, (x + 30, yy), 14, (160, 175, 210))
                ui.bar(surf, (x + 120, yy + 2, cw - 150, 10), v, cfg["color"] if sel else GREY, segments=8,
                       glow=sel)
        footer_hint(surf, "Left / Right to choose   Enter to launch   Esc back")


# =============================================================================
class Settings(Scene):
    def __init__(self, app, back_scene, overlay=False):
        super().__init__(app)
        self.back_scene = back_scene
        self.overlay = overlay
        s = app.save.settings

        def slider(key):
            def act(d, f=None):
                if f is not None:
                    s[key] = round(max(0, min(1, f)), 2)
                else:
                    s[key] = round(max(0, min(1, s[key] + 0.1 * d)), 2)
                app.audio.refresh_volume()
                app.save.save()
            return act

        def toggle(key, after=None):
            def act(d=1):
                s[key] = not s[key]
                if after:
                    after()
                app.save.save()
            return act

        def diff(d=1):
            i = DIFFICULTY_ORDER.index(s["difficulty"])
            s["difficulty"] = DIFFICULTY_ORDER[(i + d) % 3]
            app.save.save()

        items = [
            ui.MenuItem("MASTER VOLUME", slider("master"), "slider", lambda: s["master"]),
            ui.MenuItem("MUSIC", slider("music"), "slider", lambda: s["music"]),
            ui.MenuItem("SOUND FX", slider("sfx"), "slider", lambda: s["sfx"]),
            ui.MenuItem("FULLSCREEN", toggle("fullscreen", app.apply_fullscreen), "toggle", lambda: s["fullscreen"]),
            ui.MenuItem("SCREEN SHAKE", toggle("shake"), "toggle", lambda: s["shake"]),
            ui.MenuItem("AUTO-FIRE", toggle("autofire"), "toggle", lambda: s["autofire"]),
            ui.MenuItem("MOUSE STEERING", toggle("mouse_steer"), "toggle", lambda: s["mouse_steer"]),
            ui.MenuItem("DIFFICULTY", diff, "choice", lambda: s["difficulty"]),
            ui.MenuItem("SHOW FPS", toggle("show_fps"), "toggle", lambda: s["show_fps"]),
            ui.MenuItem("BACK", self.leave),
        ]
        self.menu = ui.Menu(items, (WIDTH / 2, 390), 560, 50, 22)

    def leave(self):
        self.app.audio.play("ui_back")
        if hasattr(self.back_scene, "on_return"):
            self.back_scene.on_return()
        self.app.goto(self.back_scene)

    def handle(self, ev):
        if self.back_pressed(ev):
            self.leave()
            return
        self.menu.handle(ev, self.app.audio)

    def update(self, dt):
        super().update(dt)
        self.menu.update(dt)

    def draw(self, surf):
        if self.overlay and isinstance(self.back_scene, Pause):
            self.back_scene.draw_world(surf)
            dim = pygame.Surface((WIDTH, HEIGHT), pygame.SRCALPHA)
            dim.fill((2, 4, 12, 200))
            surf.blit(dim, (0, 0))
        else:
            draw_backdrop(self.app, surf, self.app.dt, 80)
        header(surf, "SETTINGS")
        self.menu.draw(surf)
        footer_hint(surf, "Up / Down select   Left / Right adjust   Esc back")


# =============================================================================
CONTROLS = [
    ("MOVE", "WASD / Arrow keys", "Left stick"),
    ("FIRE", "Space / J / Left mouse", "A"),
    ("DASH", "Shift / K", "B"),
    ("HOMING MISSILES", "E / L / Right mouse", "X"),
    ("NOVA BOMB", "B / X / Middle mouse", "Y"),
    ("SWAP WEAPON", "Q / Tab / Mouse wheel", "LB / RB"),
    ("TRANSFORM", "C / I   (Fighter > Strike > Bulwark)", "L-stick click"),
    ("OVERDRIVE", "V / O   (when the meter is full)", "R-stick click"),
    ("PAUSE", "Esc / P", "Start"),
    ("FULLSCREEN", "F11", ""),
]


class Controls(Scene):
    def __init__(self, app, back_scene):
        super().__init__(app)
        self.back_scene = back_scene

    def handle(self, ev):
        if self.back_pressed(ev) or (ev.type == pygame.KEYDOWN and ev.key in (pygame.K_RETURN, pygame.K_SPACE)) or \
                (ev.type == pygame.MOUSEBUTTONDOWN and ev.button == 1):
            self.app.audio.play("ui_back")
            self.app.goto(self.back_scene)

    def draw(self, surf):
        if isinstance(self.back_scene, Pause):
            self.back_scene.draw_world(surf)
            dim = pygame.Surface((WIDTH, HEIGHT), pygame.SRCALPHA)
            dim.fill((2, 4, 12, 200))
            surf.blit(dim, (0, 0))
        else:
            draw_backdrop(self.app, surf, self.app.dt, 80)
        header(surf, "CONTROLS")
        r = pygame.Rect(WIDTH / 2 - 470, 150, 940, 430)
        ui.panel(surf, r, CYAN, 190)
        ui.draw_text(surf, "KEYBOARD / MOUSE", (r.x + 330, r.y + 20), 14, (120, 170, 220))
        ui.draw_text(surf, "GAMEPAD", (r.x + 760, r.y + 20), 14, (120, 170, 220))
        for i, (a, k, g) in enumerate(CONTROLS):
            y = r.y + 54 + i * 37
            ui.draw_text(surf, a, (r.x + 40, y), 20, CYAN)
            ui.draw_text(surf, k, (r.x + 330, y + 2), 18, WHITE)
            ui.draw_text(surf, g, (r.x + 760, y + 2), 18, (200, 210, 235))
        tips = ["Your hitbox is the glowing core. Graze bullets for points; dashing is briefly invulnerable.",
                "STRIKE JET is fast with focused fire. BULWARK is slow but its shield blocks bullets from the front.",
                "Damage, kills and grazes fill OVERDRIVE. Press V to become the VANGUARD TITAN."]
        for i, tip in enumerate(tips):
            ui.draw_text(surf, tip, (WIDTH / 2, r.bottom + 14 + i * 21), 14, (170, 185, 220), anchor="midtop")
        footer_hint(surf, "Press any key to return")


# =============================================================================
class HighScores(Scene):
    def __init__(self, app):
        super().__init__(app)
        self.index = 0

    def handle(self, ev):
        a = self.app.audio
        if self.back_pressed(ev) or (ev.type == pygame.KEYDOWN and ev.key == pygame.K_RETURN):
            a.play("ui_back")
            self.app.goto(MainMenu(self.app))
        elif ev.type == pygame.KEYDOWN and ev.key in (pygame.K_LEFT, pygame.K_a, pygame.K_RIGHT, pygame.K_d):
            self.index = (self.index + (1 if ev.key in (pygame.K_RIGHT, pygame.K_d) else -1)) % 3
            a.play("ui_move")
        elif ev.type == pygame.MOUSEBUTTONDOWN and ev.button == 1:
            for i in range(3):
                if self._tab(i).collidepoint(ev.pos):
                    self.index = i
                    a.play("ui_move")

    def _tab(self, i):
        return pygame.Rect(WIDTH / 2 - 330 + i * 225, 140, 210, 44)

    def draw(self, surf):
        draw_backdrop(self.app, surf, self.app.dt, 80)
        header(surf, "HIGH SCORES")
        for i, key in enumerate(MODE_ORDER):
            r = self._tab(i)
            sel = i == self.index
            ui.panel(surf, r, CYAN if sel else DIM, 200 if sel else 120, accent=sel)
            ui.draw_text(surf, MODES[key]["name"], r.center, 18, WHITE if sel else GREY, anchor="center")
        mode = MODE_ORDER[self.index]
        table = self.app.save.scores.get(mode, [])
        r = pygame.Rect(WIDTH / 2 - 420, 200, 840, 420)
        ui.panel(surf, r, CYAN, 190)
        cols = [("#", 40), ("SCORE", 110), ("SHIP", 330), ("REACHED", 500), ("DATE", 680)]
        for name, x in cols:
            ui.draw_text(surf, name, (r.x + x, r.y + 18), 14, (120, 170, 220))
        if not table:
            ui.draw_text(surf, "NO RECORDS YET  -  GO MAKE HISTORY", r.center, 20, GREY, anchor="center")
        for i, e in enumerate(table):
            y = r.y + 54 + i * 44
            c = GOLD if i == 0 else (WHITE if i < 3 else (190, 200, 225))
            ui.draw_text(surf, f"{i + 1}", (r.x + 40, y), 20, c)
            ui.draw_text(surf, f"{e['score']:,}", (r.x + 110, y), 22, c)
            ui.draw_text(surf, e.get("ship", "-").upper(), (r.x + 330, y + 2), 18, c)
            ui.draw_text(surf, e.get("reached", "-"), (r.x + 500, y + 2), 18, c)
            ui.draw_text(surf, e.get("date", ""), (r.x + 680, y + 2), 16, (150, 165, 200))
        footer_hint(surf, "Left / Right switch mode   Esc back")


# =============================================================================
CREDITS = [
    ("GAME DESIGN & CODE", ["Built with pygame-ce for this game jam"]),
    ("ART", ["Kenney (kenney.nl) - Space Shooter Redux/Remastered, Space Shooter Extension,",
             "Planets, Explosion Pack, Particle Pack, Smoke Particles, UI Pack Sci-Fi  (CC0)"]),
    ("AUDIO", ["Kenney - Sci-Fi Sounds, Impact Sounds, Interface Sounds, Synth Voice (CC0)",
               "Music: Juhani Junkala - Retro Game Music Pack (CC0)"]),
    ("FONTS", ["Kenney Future (CC0)   -   Orbitron by The League of Moveable Type (SIL OFL 1.1)"]),
    ("PROCEDURAL", ["Nebula backgrounds, glow textures and alarm siren generated at runtime"]),
]


class Credits(Scene):
    def handle(self, ev):
        if self.back_pressed(ev) or ev.type in (pygame.KEYDOWN, pygame.MOUSEBUTTONDOWN):
            self.app.audio.play("ui_back")
            self.app.goto(MainMenu(self.app))

    def draw(self, surf):
        draw_backdrop(self.app, surf, self.app.dt, 80)
        header(surf, "CREDITS", "Full attribution in ASSET_LICENSES.md")
        y = 170
        for title, lines in CREDITS:
            ui.draw_text(surf, title, (WIDTH / 2, y), 18, CYAN, anchor="midtop")
            y += 30
            for ln in lines:
                ui.draw_text(surf, ln, (WIDTH / 2, y), 16, (200, 210, 235), anchor="midtop")
                y += 24
            y += 18
        ui.draw_text(surf, "Thank you for playing!", (WIDTH / 2, y + 10), 20, GOLD, anchor="midtop")
        footer_hint(surf, "Press any key to return")


# =============================================================================
class Play(Scene):
    def __init__(self, app, mode, ship):
        super().__init__(app)
        self.mode, self.ship = mode, ship
        self.world = World(app, mode, ship)
        self.hud = HUD()
        self.edges = {"dash": False, "missile": False, "bomb": False, "swap": 0, "transform": 0, "overdrive": False}
        self.inp = Input()
        app.audio.engine_on(True)
        pygame.mouse.set_visible(app.save.settings["mouse_steer"])
        self.ended = False

    def on_return(self):
        pass

    def handle(self, ev):
        e = self.edges
        if ev.type == pygame.KEYDOWN:
            k = ev.key
            if k in (pygame.K_ESCAPE, pygame.K_p):
                self.pause()
            elif k in (pygame.K_LSHIFT, pygame.K_RSHIFT, pygame.K_k):
                e["dash"] = True
            elif k in (pygame.K_e, pygame.K_l):
                e["missile"] = True
            elif k in (pygame.K_b, pygame.K_x):
                e["bomb"] = True
            elif k in (pygame.K_q, pygame.K_TAB):
                e["swap"] = 1
            elif k in (pygame.K_c, pygame.K_i):
                e["transform"] = 1
            elif k in (pygame.K_v, pygame.K_o):
                e["overdrive"] = True
        elif ev.type == pygame.MOUSEBUTTONDOWN:
            if ev.button == 3:
                e["missile"] = True
            elif ev.button == 2:
                e["bomb"] = True
        elif ev.type == pygame.MOUSEWHEEL:
            e["swap"] = -1 if ev.y > 0 else 1
        elif ev.type == pygame.JOYBUTTONDOWN:
            b = ev.button
            if b == 1:
                e["dash"] = True
            elif b == 2:
                e["missile"] = True
            elif b == 3:
                e["bomb"] = True
            elif b in (4, 5):
                e["swap"] = -1 if b == 4 else 1
            elif b in (6, 7):
                self.pause()
            elif b == 8 or b == 9:
                e["transform"] = 1
            elif b == 10:
                e["overdrive"] = True
        elif ev.type in (pygame.WINDOWFOCUSLOST,):
            self.pause()

    def pause(self):
        if self.world.result:
            return
        self.app.audio.play("ui_select")
        self.app.audio.pause_all(True)
        self.app.goto(Pause(self.app, self))

    def build_input(self):
        keys = pygame.key.get_pressed()
        mx = (keys[pygame.K_d] or keys[pygame.K_RIGHT]) - (keys[pygame.K_a] or keys[pygame.K_LEFT])
        my = (keys[pygame.K_s] or keys[pygame.K_DOWN]) - (keys[pygame.K_w] or keys[pygame.K_UP])
        mouse = pygame.mouse.get_pressed()
        fire = keys[pygame.K_SPACE] or keys[pygame.K_j] or mouse[0]
        for js in self.app.joysticks:
            try:
                ax, ay = js.get_axis(0), js.get_axis(1)
                if abs(ax) > 0.2 or abs(ay) > 0.2:
                    mx, my = ax, ay
                if js.get_numhats() and js.get_hat(0) != (0, 0):
                    hx, hy = js.get_hat(0)
                    mx, my = hx, -hy
                fire = fire or js.get_button(0)
            except pygame.error:
                pass
        i = self.inp
        i.move = (mx, my)
        i.fire = bool(fire)
        i.dash, i.missile, i.bomb, i.swap = (self.edges["dash"], self.edges["missile"], self.edges["bomb"],
                                             self.edges["swap"])
        i.steer = pygame.mouse.get_pos() if self.app.save.settings["mouse_steer"] and pygame.mouse.get_focused() else None
        i.transform, i.overdrive = self.edges["transform"], self.edges["overdrive"]
        self.edges = {"dash": False, "missile": False, "bomb": False, "swap": 0, "transform": 0, "overdrive": False}
        return i

    def update(self, dt):
        super().update(dt)
        w = self.world
        w.update(dt, self.build_input())
        if w.result and w.result_delay <= 0 and not self.ended:
            self.ended = True
            self.app.audio.engine_on(False)
            pygame.mouse.set_visible(True)
            self.app.goto(Results(self.app, self))

    def draw(self, surf):
        self.world.draw(surf)
        self.hud.draw(surf, self.world, self.app.dt, self.app.clock.get_fps() if self.app.save.settings["show_fps"] else None)
        p = self.world.player
        if p.y > HEIGHT - 140 and (p.x < 380 or p.x > WIDTH - 420):
            p.draw(surf, *self.world.fx.offset())  # keep the ship visible above HUD panels
        self.world.fx.draw_screen(surf)


# =============================================================================
class Pause(Scene):
    def __init__(self, app, play):
        super().__init__(app)
        self.play = play
        self.snapshot = None
        self.menu = ui.Menu([
            ui.MenuItem("RESUME", self.resume),
            ui.MenuItem("RESTART", self.restart),
            ui.MenuItem("SETTINGS", lambda: app.goto(Settings(app, self, overlay=True))),
            ui.MenuItem("CONTROLS", lambda: app.goto(Controls(app, self))),
            ui.MenuItem("MAIN MENU", self.quit_to_menu),
        ], (WIDTH / 2, 410), 360, 56, 24)
        pygame.mouse.set_visible(True)
        app.audio.engine_on(False)

    def on_return(self):
        self.play.world.fx.shake_enabled = self.app.save.settings["shake"]
        self.play.world.diff = DIFFICULTY[self.app.save.settings["difficulty"]]

    def draw_world(self, surf):
        if self.snapshot is None:
            s = pygame.Surface((WIDTH, HEIGHT))
            self.play.draw(s)
            small = pygame.transform.smoothscale(s, (WIDTH // 4, HEIGHT // 4))
            self.snapshot = pygame.transform.smoothscale(small, (WIDTH, HEIGHT))
        surf.blit(self.snapshot, (0, 0))

    def resume(self):
        self.app.audio.pause_all(False)
        self.app.audio.engine_on(True)
        pygame.mouse.set_visible(self.app.save.settings["mouse_steer"])
        self.app.goto(self.play)

    def restart(self):
        self.app.audio.pause_all(False)
        self.app.start_game(self.play.mode, self.play.ship)

    def quit_to_menu(self):
        self.app.audio.pause_all(False)
        self.app.goto(MainMenu(self.app))

    def handle(self, ev):
        if ev.type == pygame.KEYDOWN and ev.key in (pygame.K_ESCAPE, pygame.K_p) or \
                (ev.type == pygame.JOYBUTTONDOWN and ev.button in (6, 7)):
            self.app.audio.play("ui_back")
            self.resume()
            return
        self.menu.handle(ev, self.app.audio)

    def update(self, dt):
        super().update(dt)
        self.menu.update(dt)

    def draw(self, surf):
        self.draw_world(surf)
        dim = pygame.Surface((WIDTH, HEIGHT), pygame.SRCALPHA)
        dim.fill((2, 4, 12, 170))
        surf.blit(dim, (0, 0))
        ui.draw_glow_text(surf, "PAUSED", (WIDTH / 2, 190), 64, CYAN, "title")
        w = self.play.world
        ui.draw_text(surf, f"SCORE {w.score:,}     {w.director.label}     KILLS {w.kills}", (WIDTH / 2, 250), 18,
                     (170, 190, 230), anchor="midtop")
        self.menu.draw(surf)


# =============================================================================
class Results(Scene):
    def __init__(self, app, play):
        super().__init__(app)
        self.play = play
        w = play.world
        self.victory = w.result == "victory"
        reached = "COMPLETE" if self.victory else (w.director.label or "-")
        self.rank = app.save.submit(w.mode, w.score, ship=SHIPS[play.ship]["name"].lower(), reached=reached,
                                    kills=w.kills) if w.score > 0 else -1
        self.new_best = self.rank == 0 and w.score > 0
        if self.new_best:
            app.audio.play("voice_highscore")
        if not self.victory:
            app.audio.music("title")
        mins, secs = divmod(int(w.time), 60)
        self.stats = [
            ("SCORE", w.score), ("ENEMIES DESTROYED", w.kills), ("BOSSES DEFEATED", w.bosses_killed),
            ("MAX CHAIN", w.max_combo), ("GRAZES", w.grazes), ("TIME", f"{mins:02d}:{secs:02d}"),
        ]
        self.menu = ui.Menu([
            ui.MenuItem("PLAY AGAIN", lambda: app.start_game(play.mode, play.ship)),
            ui.MenuItem("MAIN MENU", lambda: app.goto(MainMenu(app))),
        ], (WIDTH / 2, 636), 340, 58, 24)
        self.world = w

    def handle(self, ev):
        if self.t > 0.8:
            self.menu.handle(ev, self.app.audio)

    def update(self, dt):
        super().update(dt)
        self.menu.update(dt)
        self.world.fx.update(dt)

    def draw(self, surf):
        self.world.bg.update(self.app.dt)
        self.world.draw(surf)
        dim = pygame.Surface((WIDTH, HEIGHT), pygame.SRCALPHA)
        dim.fill((2, 4, 12, min(200, int(self.t * 300))))
        surf.blit(dim, (0, 0))
        if self.victory:
            ui.draw_glow_text(surf, "MISSION COMPLETE", (WIDTH / 2, 100), 58, GOLD, "title")
            ui.draw_text(surf, "The Helix line holds. For now.", (WIDTH / 2, 145), 18, (230, 220, 180), anchor="midtop")
        else:
            ui.draw_glow_text(surf, "GAME OVER", (WIDTH / 2, 100), 64, RED, "title")
            ui.draw_text(surf, "Your ship is lost to the void.", (WIDTH / 2, 145), 18, (230, 180, 190), anchor="midtop")
        r = pygame.Rect(WIDTH / 2 - 300, 180, 600, 310)
        ui.panel(surf, r, GOLD if self.victory else CYAN, 200)
        k = min(1.0, self.t / 1.2)
        for i, (name, v) in enumerate(self.stats):
            y = r.y + 24 + i * 46
            ui.draw_text(surf, name, (r.x + 40, y), 18, (150, 175, 215))
            if isinstance(v, int):
                shown = f"{int(v * k):,}"
            else:
                shown = v
            ui.draw_text(surf, shown, (r.right - 40, y - 2), 24 if i == 0 else 20, WHITE if i else GOLD,
                         anchor="topright")
        if self.new_best and self.t > 1.2:
            p = 1 + 0.06 * math.sin(self.t * 8)
            ui.draw_glow_text(surf, "NEW HIGH SCORE!", (WIDTH / 2, r.bottom + 34), int(30 * p), GOLD, "title")
        elif self.rank > 0 and self.t > 1.2:
            ui.draw_text(surf, f"RANKED #{self.rank + 1} IN {MODES[self.world.mode]['name']}", (WIDTH / 2, r.bottom + 34),
                         18, CYAN, anchor="center")
        if self.t > 0.8:
            self.menu.draw(surf, GOLD if self.victory else CYAN)
