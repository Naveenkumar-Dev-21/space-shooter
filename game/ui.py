"""UI toolkit: glowing text, glass panels, bars, and a keyboard/mouse menu list widget."""
import math
import pygame

from . import assets as A
from .config import WIDTH, HEIGHT, CYAN, WHITE, DIM, GREY, GOLD

ADD = pygame.BLEND_ADD
_cache = {}


def text(s, size=24, color=WHITE, kind="ui"):
    key = ("t", s, size, color, kind)
    img = _cache.get(key)
    if img is None:
        if len(_cache) > 1500:
            _cache.clear()
        img = A.font(kind, size).render(str(s), True, color)
        _cache[key] = img
    return img


def glow_text(s, size=48, color=CYAN, kind="title", glow=1.0):
    """Text with an additive bloom halo. Returns (halo, text) surfaces."""
    key = ("g", s, size, color, kind, glow)
    v = _cache.get(key)
    if v is None:
        t = A.font(kind, size).render(str(s), True, color)
        core = A.font(kind, size).render(str(s), True, tuple(min(255, c + 120) for c in color))
        pad = size // 2
        base = pygame.Surface((t.get_width() + pad * 2, t.get_height() + pad * 2))
        base.fill((0, 0, 0))
        base.blit(t, (pad, pad))
        halo = base
        for k in (4, 8):
            small = pygame.transform.smoothscale(base, (max(1, base.get_width() // k), max(1, base.get_height() // k)))
            blurred = pygame.transform.smoothscale(small, base.get_size())
            halo = halo.copy()
            halo.blit(blurred, (0, 0), special_flags=ADD)
        halo.fill((int(150 * glow),) * 3, special_flags=pygame.BLEND_RGB_MULT)
        v = (halo, core, pad)
        _cache[key] = v
    return v


def draw_glow_text(surf, s, pos, size=48, color=CYAN, kind="title", anchor="center", glow=1.0, alpha=255):
    halo, core, pad = glow_text(s, size, color, kind, glow)
    r = core.get_rect(**{anchor: pos})
    if alpha < 255:
        halo = halo.copy()
        halo.fill((alpha, alpha, alpha), special_flags=pygame.BLEND_RGB_MULT)
        core = core.copy()
        core.set_alpha(alpha)
    surf.blit(halo, (r.x - pad, r.y - pad), special_flags=ADD)
    surf.blit(core, r)
    return r


def draw_text(surf, s, pos, size=24, color=WHITE, kind="ui", anchor="topleft", alpha=255, shadow=True):
    img = text(s, size, color, kind)
    r = img.get_rect(**{anchor: pos})
    if shadow:
        sh = text(s, size, (0, 0, 0), kind)
        if alpha < 255:
            sh = sh.copy()
            sh.set_alpha(alpha // 2)
        surf.blit(sh, (r.x + 2, r.y + 2))
    if alpha < 255:
        img = img.copy()
        img.set_alpha(alpha)
    surf.blit(img, r)
    return r


def _panel_surface(size, color, alpha, border, fill):
    key = ("p", size, tuple(color), alpha, border, fill)
    s = _cache.get(key)
    if s is None:
        s = pygame.Surface(size, pygame.SRCALPHA)
        pygame.draw.rect(s, (*fill, alpha), s.get_rect(), border_radius=10)
        sheen = pygame.Surface((size[0], size[1] // 2), pygame.SRCALPHA)
        sheen.fill((255, 255, 255, 10))
        s.blit(sheen, (0, 0))
        dim = (color[0] // 3, color[1] // 3, color[2] // 3)
        pygame.draw.rect(s, (*dim, 255), s.get_rect(), border, border_radius=10)
        _cache[key] = s
    return s


def panel(surf, rect, color=CYAN, alpha=200, border=2, accent=True, fill=(8, 12, 30)):
    rect = pygame.Rect(rect)
    color = tuple(int(c) for c in color)
    surf.blit(_panel_surface(rect.size, color, int(alpha) // 8 * 8, border, fill), rect)
    if accent:
        L = 18
        for (cx, cy, dx, dy) in ((rect.left, rect.top, 1, 1), (rect.right - 1, rect.top, -1, 1),
                                 (rect.left, rect.bottom - 1, 1, -1), (rect.right - 1, rect.bottom - 1, -1, -1)):
            pygame.draw.line(surf, color, (cx, cy + dy * 4), (cx, cy + dy * L), 2)
            pygame.draw.line(surf, color, (cx + dx * 4, cy), (cx + dx * L, cy), 2)


def bar(surf, rect, frac, color, back=(20, 24, 40), segments=0, glow=True):
    rect = pygame.Rect(rect)
    frac = max(0.0, min(1.0, frac))
    pygame.draw.rect(surf, back, rect, border_radius=3)
    fw = int(rect.w * frac)
    if fw > 0:
        pygame.draw.rect(surf, color, (rect.x, rect.y, fw, rect.h), border_radius=3)
        hi = tuple(min(255, c + 90) for c in color)
        pygame.draw.line(surf, hi, (rect.x + 2, rect.y + 1), (rect.x + fw - 3, rect.y + 1))
        if glow:
            g = A.glow(color, rect.h * 2, 0.5)
            surf.blit(g, (rect.x + fw - rect.h * 2, rect.centery - rect.h * 2), special_flags=ADD)
    if segments:
        for i in range(1, segments):
            x = rect.x + rect.w * i // segments
            pygame.draw.line(surf, (0, 0, 0), (x, rect.y), (x, rect.bottom - 1), 2)
    pygame.draw.rect(surf, (color[0] // 2, color[1] // 2, color[2] // 2), rect, 1, border_radius=3)


class MenuItem:
    def __init__(self, label, action=None, kind="button", get=None, options=None, desc=""):
        self.label = label
        self.action = action
        self.kind = kind          # button | toggle | slider | choice
        self.get = get
        self.options = options
        self.desc = desc
        self.rect = pygame.Rect(0, 0, 0, 0)
        self.hover_t = 0.0


class Menu:
    """Vertical list of items driven by keyboard (arrows/enter/left/right) and mouse."""

    def __init__(self, items, center, width=420, spacing=58, size=26):
        self.items = items
        self.index = 0
        self.center = center
        self.width = width
        self.spacing = spacing
        self.size = size
        self.t = 0.0
        self.layout()

    def layout(self):
        cx, cy = self.center
        top = cy - (len(self.items) - 1) * self.spacing / 2
        for i, it in enumerate(self.items):
            it.rect = pygame.Rect(0, 0, self.width, self.spacing - 12)
            it.rect.center = (cx, top + i * self.spacing)

    def handle(self, ev, audio):
        """Returns the action result if an item was activated."""
        it = self.items[self.index]
        if ev.type == pygame.KEYDOWN:
            if ev.key in (pygame.K_UP, pygame.K_w):
                self.index = (self.index - 1) % len(self.items)
                audio.play("ui_move")
            elif ev.key in (pygame.K_DOWN, pygame.K_s):
                self.index = (self.index + 1) % len(self.items)
                audio.play("ui_move")
            elif ev.key in (pygame.K_LEFT, pygame.K_a, pygame.K_RIGHT, pygame.K_d) and it.kind != "button":
                d = 1 if ev.key in (pygame.K_RIGHT, pygame.K_d) else -1
                audio.play("ui_toggle")
                return it.action(d)
            elif ev.key in (pygame.K_RETURN, pygame.K_SPACE, pygame.K_KP_ENTER):
                audio.play("ui_select")
                return it.action(1) if it.kind != "button" else it.action()
        elif ev.type == pygame.MOUSEMOTION:
            for i, item in enumerate(self.items):
                if item.rect.collidepoint(ev.pos) and i != self.index:
                    self.index = i
                    audio.play("ui_move")
        elif ev.type == pygame.MOUSEBUTTONDOWN and ev.button in (1, 3):
            for i, item in enumerate(self.items):
                if item.rect.collidepoint(ev.pos):
                    self.index = i
                    audio.play("ui_select")
                    if item.kind == "slider":
                        f = (ev.pos[0] - (item.rect.right - 190)) / 170
                        if 0 <= f <= 1:
                            return item.action(None, f)
                    if item.kind == "button":
                        return item.action()
                    return item.action(1 if ev.button == 1 else -1)
        elif ev.type == pygame.MOUSEWHEEL:
            pass
        return None

    def update(self, dt):
        self.t += dt
        for i, it in enumerate(self.items):
            target = 1.0 if i == self.index else 0.0
            it.hover_t += (target - it.hover_t) * min(1, 14 * dt)

    def draw(self, surf, accent=CYAN):
        for i, it in enumerate(self.items):
            sel = i == self.index
            h = it.hover_t
            r = it.rect.inflate(int(16 * h), 0)
            col = tuple(int(DIM[k] + (accent[k] - DIM[k]) * h) for k in range(3))
            panel(surf, r, col, 150 + int(60 * h), 2, accent=sel)
            if h > 0.05:
                g = A.glow(accent, 40, 0.18 * h)
                surf.blit(pygame.transform.smoothscale(g, (r.w, r.h + 20)), (r.x, r.y - 10), special_flags=ADD)
            tc = WHITE if sel else (170, 180, 210)
            if it.kind == "button":
                draw_text(surf, it.label, r.center, self.size, tc, "ui", "center")
                if sel:
                    a = 6 * math.sin(self.t * 6)
                    draw_text(surf, ">", (r.left + 22 + a, r.centery), self.size, accent, "ui", "center")
                    draw_text(surf, "<", (r.right - 22 - a, r.centery), self.size, accent, "ui", "center")
            else:
                draw_text(surf, it.label, (r.left + 22, r.centery), self.size - 4, tc, "ui", "midleft")
                v = it.get()
                if it.kind == "slider":
                    bar(surf, (r.right - 190, r.centery - 6, 170, 12), v, accent if sel else GREY, segments=10)
                    draw_text(surf, f"{int(v * 100)}", (r.right - 200, r.centery), 18, tc, "ui", "midright")
                else:
                    if isinstance(v, bool):
                        v = "ON" if v else "OFF"
                    draw_text(surf, f"< {v} >" if sel else str(v), (r.right - 24, r.centery), self.size - 4,
                              accent if sel else tc, "ui", "midright")
