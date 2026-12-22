"""In-game HUD, boss bar, banners and warnings."""
import math
import pygame

from . import assets as A
from . import ui
from .config import WIDTH, HEIGHT, CYAN, GOLD, WHITE, RED, GREEN, PURPLE, ORANGE, GREY, WEAPONS, WEAPON_ORDER, \
    MAX_WEAPON_LEVEL, MODES

ADD = pygame.BLEND_ADD


class HUD:
    def __init__(self):
        self.life_icon = A.image("ui/playerLife1_blue", 0.8)
        self.icons = {k: A.image(f"ui/powerups/{v['icon']}", 0.7) for k, v in WEAPONS.items()}
        self.missile_icon = A.image("projectiles/spaceMissiles_001", 0.6)
        self.bomb_icon = A.image("ui/powerups/star_gold", 0.7)
        self.t = 0.0
        self.boss_shown = 0.0
        self.stripe = None

    def draw(self, surf, w, dt, fps=None):
        self.t += dt
        p = w.player
        # ---- score (top-left)
        ui.panel(surf, (14, 12, 300, 84), CYAN, 150)
        ui.draw_text(surf, "SCORE", (30, 20), 14, (120, 170, 220))
        ui.draw_text(surf, f"{int(w.score_shown):,}", (28, 40), 30, WHITE, "title")
        best = max(w.save.best(w.mode), w.score)
        ui.draw_text(surf, f"BEST {best:,}", (298, 20), 14, (120, 170, 220), anchor="topright")
        if w.combo >= 2:
            m = w.multiplier
            col = [CYAN, GREEN, GOLD, ORANGE, (255, 90, 200), PURPLE, RED, WHITE][min(7, m - 1)]
            pulse = 1 + 0.08 * math.sin(self.t * 12)
            ui.draw_glow_text(surf, f"x{m}", (330, 26), int(30 * pulse), col, "title", "topleft", 0.8)
            ui.draw_text(surf, f"{w.combo} CHAIN", (332, 64), 14, col)
            ui.bar(surf, (332, 84, 90, 5), w.combo_t / 3.0, col, glow=False)

        # ---- stage (top-right)
        ui.panel(surf, (WIDTH - 284, 12, 270, 64), CYAN, 150)
        ui.draw_text(surf, f"{MODES[w.mode]['name']}   KILLS {w.kills}", (WIDTH - 268, 20), 14, (120, 170, 220))
        ui.draw_text(surf, w.director.label or "-", (WIDTH - 268, 38), 24, WHITE)
        mins, secs = divmod(int(w.time), 60)
        ui.draw_text(surf, f"{mins:02d}:{secs:02d}", (WIDTH - 30, 20), 14, (120, 170, 220), anchor="topright")

        # ---- hull / shield (bottom-left)
        ui.panel(surf, (14, HEIGHT - 98, 330, 86), CYAN, 150)
        for i in range(min(p.lives, 5)):
            surf.blit(self.life_icon, (28 + i * 34, HEIGHT - 90))
        if p.lives > 5:
            ui.draw_text(surf, f"x{p.lives}", (28 + 5 * 34 + 4, HEIGHT - 88), 16, WHITE)
        ui.draw_text(surf, "SHIELD", (28, HEIGHT - 58), 13, (120, 200, 255))
        ui.bar(surf, (96, HEIGHT - 56, 232, 12), p.shield / p.max_shield, (70, 190, 255), segments=10)
        hf = max(0, p.hull) / p.max_hull
        hcol = (90, 255, 150) if hf > 0.5 else ((255, 200, 70) if hf > 0.25 else RED)
        if hf <= 0.25 and int(self.t * 6) % 2:
            hcol = (255, 140, 140)
        ui.draw_text(surf, "HULL", (28, HEIGHT - 36), 13, hcol)
        ui.bar(surf, (96, HEIGHT - 34, 232, 12), hf, hcol, segments=10)
        ui.draw_text(surf, f"{int(max(0, p.hull))}", (330, HEIGHT - 92), 14, hcol, anchor="topright")

        # ---- stolen boss forms (above the hull panel)
        if p.forms:
            fx0, fy = 14, HEIGHT - 134
            for i, f in enumerate(p.forms.values()):
                r = pygame.Rect(fx0 + i * 40, fy, 36, 32)
                ui.panel(surf, r, f.color, 150, 1, accent=False)
                ic = f.icon
                surf.blit(ic, (r.centerx - ic.get_width() / 2, r.y + 3 + (22 - ic.get_height()) / 2))
                for k in range(f.level):
                    pygame.draw.rect(surf, f.color, (r.x + 6 + k * 9, r.bottom - 6, 7, 3))

        # ---- transformation mode + overdrive meter (above weapons)
        from .transform import MODES as SHIP_MODES, OVERDRIVE_MAX
        tf = p.tf
        x1 = WIDTH - 384
        tcol = (255, 120, 255) if tf.titan_state != "off" else SHIP_MODES[tf.mode]["color"]
        ui.panel(surf, (x1, HEIGHT - 134, 370, 32), tcol, 150, 1, accent=False)
        label = "VANGUARD TITAN" if tf.titan_state != "off" else SHIP_MODES[tf.mode]["name"]
        ui.draw_text(surf, label, (x1 + 12, HEIGHT - 118), 15, tcol, anchor="midleft")
        if tf.titan_state == "off":
            ui.draw_text(surf, "C", (x1 + 150, HEIGHT - 118), 12, GREY, anchor="midleft")
        full = tf.meter >= OVERDRIVE_MAX and tf.titan_state == "off"
        ocol = (255, 120, 255) if (not full or int(self.t * 5) % 2) else WHITE
        ui.draw_text(surf, "READY  V" if full else "OVERDRIVE", (x1 + 176, HEIGHT - 118), 12, ocol,
                     anchor="midleft")
        ui.bar(surf, (x1 + 258, HEIGHT - 122, 100, 9), tf.meter / OVERDRIVE_MAX, (255, 110, 255), glow=full)

        # ---- weapons (bottom-right)
        x0 = WIDTH - 384
        ui.panel(surf, (x0, HEIGHT - 98, 370, 86), WEAPONS[p.weapon]["color"], 150)
        wc = WEAPONS[p.weapon]["color"]
        icon = self.icons[p.weapon]
        surf.blit(A.glow(wc, 28, 0.5), (x0 + 30 - 28, HEIGHT - 68 - 28), special_flags=ADD)
        surf.blit(icon, (x0 + 30 - icon.get_width() / 2, HEIGHT - 68 - icon.get_height() / 2))
        ui.draw_text(surf, WEAPONS[p.weapon]["name"], (x0 + 56, HEIGHT - 90), 18, wc)
        for i in range(MAX_WEAPON_LEVEL):
            r = pygame.Rect(x0 + 56 + i * 24, HEIGHT - 64, 20, 8)
            pygame.draw.rect(surf, wc if i < p.level else (40, 46, 70), r, border_radius=2)
        owned = [k for k in WEAPON_ORDER if k in p.weapons]
        for i, k in enumerate(owned):
            ic = self.icons[k]
            small = pygame.transform.smoothscale_by(ic, 0.6)
            if k != p.weapon:
                small.set_alpha(110)
            surf.blit(small, (x0 + 186 + i * 26, HEIGHT - 66))
        if len(owned) > 1:
            ui.draw_text(surf, "Q", (x0 + 186 + len(owned) * 26, HEIGHT - 64), 12, GREY)
        # secondary
        surf.blit(self.missile_icon, (x0 + 56, HEIGHT - 44))
        ui.draw_text(surf, f"{p.missiles}", (x0 + 82, HEIGHT - 42), 18, (255, 180, 90))
        surf.blit(self.bomb_icon, (x0 + 120, HEIGHT - 44))
        ui.draw_text(surf, f"{p.bombs}", (x0 + 148, HEIGHT - 42), 18, (255, 140, 220))
        dash_ready = p.dash_cd <= 0
        ui.draw_text(surf, "DASH", (x0 + 190, HEIGHT - 40), 13, CYAN if dash_ready else GREY)
        ui.bar(surf, (x0 + 240, HEIGHT - 37, 112, 9), 1 - p.dash_cd / p.cfg["dash_cd"], CYAN if dash_ready else GREY,
               glow=dash_ready)
        # timed effects
        chips = []
        if p.invincible > 0:
            chips.append((f"INVINCIBLE {p.invincible:.1f}", GOLD))
        if p.double_score > 0:
            chips.append((f"SCORE x2 {p.double_score:.1f}", GOLD))
        for i, (s, c) in enumerate(chips):
            ui.draw_text(surf, s, (WIDTH - 20, HEIGHT - 164 - i * 22), 16, c, anchor="topright")

        # ---- boss bar
        b = w.boss
        if b is not None and b.state != "enter" or (b is not None and b.y > 0):
            f = b.hp_frac()
            self.boss_shown += (f - self.boss_shown) * min(1, 6 * dt)
            bw = 560
            bx = WIDTH / 2 - bw / 2
            ui.panel(surf, (bx - 16, 12, bw + 32, 66), b.theme_color, 170)
            ui.draw_text(surf, b.name, (WIDTH / 2, 18), 16, b.theme_color, anchor="midtop")
            rect = pygame.Rect(bx, 44, bw, 18)
            pygame.draw.rect(surf, (30, 14, 24), rect, border_radius=3)
            pygame.draw.rect(surf, (255, 255, 255), (bx, 44, bw * self.boss_shown, 18), border_radius=3)
            ui.bar(surf, rect, f, b.theme_color, back=(30, 14, 24))
            for t in b.phase_at:
                if t < 1:
                    x = bx + bw * t
                    pygame.draw.line(surf, WHITE, (x, 40), (x, 66), 2)
            note = b.status_note()
            if note:
                ui.draw_text(surf, note[0], (WIDTH / 2, 84), 14, note[1], anchor="midtop")
            ui.draw_text(surf, f"PHASE {b.phase + 1}", (bx + bw, 18), 13, WHITE, anchor="topright")
        else:
            self.boss_shown = 1.0

        # ---- banners
        for bn in w.banners:
            self.draw_banner(surf, bn)
        if w.warning_t > 0:
            self.draw_warning(surf, w)
        if fps is not None:
            ui.draw_text(surf, f"{fps:.0f} FPS", (WIDTH / 2, HEIGHT - 20), 14, GREY, anchor="center")

    def draw_banner(self, surf, bn):
        k = bn.t / bn.dur
        if k < 0.12:
            a = k / 0.12
        elif k > 0.8:
            a = (1 - k) / 0.2
        else:
            a = 1.0
        alpha = int(255 * max(0, min(1, a)))
        y = HEIGHT * (0.3 if not bn.small else 0.24)
        size = 64 if not bn.small else 40
        spread = int((1 - min(1, k / 0.15)) * 40)
        if alpha <= 0:
            return
        line_w = int(420 * min(1, k / 0.2))
        c = bn.color
        for sgn in (-1, 1):
            pygame.draw.line(surf, (c[0] * alpha // 255, c[1] * alpha // 255, c[2] * alpha // 255),
                             (WIDTH / 2 - line_w, y + sgn * (size * 0.75)), (WIDTH / 2 + line_w, y + sgn * (size * 0.75)),
                             1)
        ui.draw_glow_text(surf, bn.text, (WIDTH / 2 + spread * 0, y), size, c, "title", "center", 1.0, alpha)
        if bn.sub:
            ui.draw_text(surf, bn.sub, (WIDTH / 2, y + size * 0.75 + 16), 20, (200, 210, 240), anchor="midtop",
                         alpha=alpha)

    def draw_warning(self, surf, w):
        t = w.warning_t
        alpha = int(255 * min(1, t / 0.4, (3.6 - t) / 0.3 if t < 3.6 else 1))
        alpha = max(0, min(255, alpha))
        if self.stripe is None:
            s = pygame.Surface((WIDTH + 80, 34), pygame.SRCALPHA)
            for x in range(-40, WIDTH + 120, 40):
                pygame.draw.polygon(s, (255, 40, 60, 200), [(x, 0), (x + 20, 0), (x - 14, 34), (x - 34, 34)])
            self.stripe = s
        off = int(self.t * 80) % 40
        for y, d in ((HEIGHT * 0.38 - 70, 1), (HEIGHT * 0.38 + 70, -1)):
            st = self.stripe.copy()
            st.set_alpha(alpha)
            surf.blit(st, (-40 + d * off, y - 17))
        tint = pygame.Surface((WIDTH, 110), pygame.SRCALPHA)
        tint.fill((80, 0, 10, int(alpha * 0.55)))
        surf.blit(tint, (0, HEIGHT * 0.38 - 55))
        blink = int(t * 4) % 2 == 0
        if blink:
            ui.draw_glow_text(surf, "WARNING", (WIDTH / 2, HEIGHT * 0.38 - 12), 58, (255, 60, 70), "title", "center",
                              1.2, alpha)
        ui.draw_text(surf, f"{w.warning_name}  APPROACHING", (WIDTH / 2, HEIGHT * 0.38 + 30), 20, (255, 190, 190),
                     anchor="center", alpha=alpha)
