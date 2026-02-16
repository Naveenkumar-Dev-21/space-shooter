#!/usr/bin/env python3
"""Space Shooter — Complete Pygame Desktop Game"""
import pygame
import math
import random
import json
import os
import sys

# ── Constants ──────────────────────────────────────────────
WIDTH, HEIGHT = 800, 900
FPS = 60
WHITE = (255, 255, 255)
BLACK = (0, 0, 0)
CYAN = (0, 200, 255)
RED = (255, 60, 60)
GREEN = (60, 255, 60)
YELLOW = (255, 220, 0)
ORANGE = (255, 140, 0)
PURPLE = (180, 60, 255)
PINK = (255, 80, 200)
DARK_BG = (5, 5, 18)
DATA_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data")
SAVE_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "save.json")
SPRITES = {}  # filled after pygame.init()

def load_sprites():
    """Load and scale all sprite images from data/ folder."""
    def load(name, size=None):
        path = os.path.join(DATA_DIR, name)
        img = pygame.image.load(path).convert_alpha()
        if size:
            img = pygame.transform.smoothscale(img, size)
        return img

    SPRITES['player'] = load('player.png', (60, 64))
    SPRITES['enemy'] = load('shipenemy.png', (40, 28))
    SPRITES['enemy_fighter'] = pygame.transform.smoothscale(
        pygame.image.load(os.path.join(DATA_DIR, 'shipenemy.png')).convert_alpha(), (44, 32))
    SPRITES['enemy_bomber'] = pygame.transform.smoothscale(
        pygame.image.load(os.path.join(DATA_DIR, 'shipenemy.png')).convert_alpha(), (52, 36))
    SPRITES['enemy_tank'] = pygame.transform.smoothscale(
        pygame.image.load(os.path.join(DATA_DIR, 'shipenemy.png')).convert_alpha(), (56, 40))
    SPRITES['enemy_elite'] = pygame.transform.smoothscale(
        pygame.image.load(os.path.join(DATA_DIR, 'shipally.png')).convert_alpha(), (44, 48))
    SPRITES['boss'] = load('ship_boss.png', (160, 110))
    SPRITES['ally'] = load('shipally.png', (36, 40))
    # Background
    SPRITES['bg'] = load('background.png', (WIDTH, HEIGHT))

def tint_surface(surf):
    """Return a white-tinted copy of a surface for hit flash."""
    tinted = surf.copy()
    tinted.fill((255, 255, 255, 128), special_flags=pygame.BLEND_RGBA_ADD)
    return tinted

# ── Helper Functions ───────────────────────────────────────
def clamp(v, lo, hi): return max(lo, min(hi, v))
def dist(a, b): return math.hypot(a[0]-b[0], a[1]-b[1])
def lerp(a, b, t): return a + (b - a) * t
def rand_color():
    return (random.randint(150,255), random.randint(100,255), random.randint(50,255))

def load_high_score():
    try:
        with open(SAVE_FILE) as f: return json.load(f).get("high", 0)
    except: return 0

def save_high_score(s):
    try:
        with open(SAVE_FILE, "w") as f: json.dump({"high": s}, f)
    except: pass

# ── Scrolling Background ──────────────────────────────────
class ScrollingBG:
    def __init__(self):
        self.y1 = 0
        self.y2 = -HEIGHT
        self.speed = 40  # pixels per second

    def update(self, dt):
        self.y1 += self.speed * dt
        self.y2 += self.speed * dt
        if self.y1 >= HEIGHT:
            self.y1 = self.y2 - HEIGHT
        if self.y2 >= HEIGHT:
            self.y2 = self.y1 - HEIGHT

    def draw(self, surf):
        bg = SPRITES.get('bg')
        if bg:
            surf.blit(bg, (0, int(self.y1)))
            surf.blit(bg, (0, int(self.y2)))
        else:
            surf.fill(DARK_BG)

# ── Star Field ─────────────────────────────────────────────
class StarField:
    def __init__(self):
        self.stars = []
        for _ in range(100):
            self.stars.append([
                random.randint(0, WIDTH),
                random.randint(0, HEIGHT),
                random.uniform(0.3, 2.0),  # size
                random.uniform(0.3, 1.5),  # speed
                random.randint(150, 255)    # brightness
            ])

    def update(self):
        for s in self.stars:
            s[1] += s[3]
            if s[1] > HEIGHT + 5:
                s[0] = random.randint(0, WIDTH)
                s[1] = -5

    def draw(self, surf):
        for s in self.stars:
            c = s[4]
            pygame.draw.circle(surf, (c, c, int(c*0.9)), (int(s[0]), int(s[1])), s[2])


# ── Particle System ───────────────────────────────────────
class Particle:
    __slots__ = ['x','y','vx','vy','life','max_life','size','color']
    def __init__(self, x, y, vx, vy, life, size, color):
        self.x, self.y = x, y
        self.vx, self.vy = vx, vy
        self.life = self.max_life = life
        self.size, self.color = size, color

class ParticleSystem:
    def __init__(self):
        self.particles = []

    def emit(self, x, y, count=15, colors=None, speed=180, life=0.5):
        if colors is None: colors = [RED, ORANGE, YELLOW, WHITE]
        for _ in range(count):
            a = random.uniform(0, math.tau)
            s = random.uniform(30, speed)
            self.particles.append(Particle(
                x, y, math.cos(a)*s, math.sin(a)*s,
                random.uniform(0.15, life),
                random.uniform(1.5, 4.5),
                random.choice(colors)
            ))

    def big_explosion(self, x, y):
        self.emit(x, y, 40, [RED, ORANGE, YELLOW, WHITE, (255,200,100)], 250, 0.7)
        for i in range(24):
            a = (i/24)*math.tau
            self.particles.append(Particle(x, y, math.cos(a)*180, math.sin(a)*180, 0.4, 3, WHITE))

    def trail(self, x, y, color=CYAN):
        self.particles.append(Particle(
            x + random.uniform(-4,4), y,
            random.uniform(-8,8), random.uniform(20,50),
            0.25, random.uniform(1,3), color
        ))

    def update(self, dt):
        alive = []
        for p in self.particles:
            p.life -= dt
            if p.life > 0:
                p.x += p.vx * dt
                p.y += p.vy * dt
                p.vy += 50 * dt
                alive.append(p)
        self.particles = alive

    def draw(self, surf):
        for p in self.particles:
            a = max(0, p.life / p.max_life)
            sz = p.size * a
            if sz < 0.5: continue
            c = tuple(int(v * a) for v in p.color)
            pygame.draw.circle(surf, c, (int(p.x), int(p.y)), max(1, int(sz)))


# ── Projectile ─────────────────────────────────────────────
class Bullet:
    __slots__ = ['x','y','vx','vy','damage','color','size','is_player','alive']
    def __init__(self, x, y, vx, vy, dmg, color, size, is_player=True):
        self.x, self.y = x, y
        self.vx, self.vy = vx, vy
        self.damage = dmg
        self.color = color
        self.size = size
        self.is_player = is_player
        self.alive = True

    def update(self, dt):
        self.x += self.vx * dt
        self.y += self.vy * dt
        if self.y < -30 or self.y > HEIGHT+30 or self.x < -30 or self.x > WIDTH+30:
            self.alive = False

    def draw(self, surf):
        pygame.draw.circle(surf, self.color, (int(self.x), int(self.y)), self.size)
        # glow
        gs = pygame.Surface((self.size*6, self.size*6), pygame.SRCALPHA)
        pygame.draw.circle(gs, (*self.color, 40), (self.size*3, self.size*3), self.size*3)
        surf.blit(gs, (int(self.x)-self.size*3, int(self.y)-self.size*3))


# ── Player ─────────────────────────────────────────────────
class Player:
    def __init__(self):
        self.x, self.y = WIDTH//2, HEIGHT - 80
        self.speed = 350
        self.max_hp = 100
        self.hp = 100
        self.max_shield = 50
        self.shield = 50
        self.shield_regen = 4
        self.lives = 3
        self.weapon_tier = 1
        self.fire_rate = 0.16
        self.fire_timer = 0
        self.score = 0
        self.coins = 0
        self.combo = 0
        self.max_combo = 0
        self.combo_timer = 0
        self.invincible = 0
        self.hit_flash = 0
        self.tilt = 0
        # powerups
        self.rapid_fire = 0
        self.triple_shot = 0
        self.magnet = 0
        self.score_x2 = 0
        self.w = 36
        self.h = 40

    def update(self, dt, keys, bullets, particles):
        dx = dy = 0
        if keys[pygame.K_a] or keys[pygame.K_LEFT]: dx -= 1
        if keys[pygame.K_d] or keys[pygame.K_RIGHT]: dx += 1
        if keys[pygame.K_w] or keys[pygame.K_UP]: dy -= 1
        if keys[pygame.K_s] or keys[pygame.K_DOWN]: dy += 1
        ln = math.hypot(dx, dy)
        if ln > 0: dx /= ln; dy /= ln

        self.x = clamp(self.x + dx * self.speed * dt, 20, WIDTH - 20)
        self.y = clamp(self.y + dy * self.speed * dt, 60, HEIGHT - 20)
        self.tilt = lerp(self.tilt, dx * 0.3, 8 * dt)

        # Shield regen
        self.shield = min(self.max_shield, self.shield + self.shield_regen * dt)
        if self.invincible > 0: self.invincible -= dt
        if self.hit_flash > 0: self.hit_flash -= dt
        if self.combo_timer > 0:
            self.combo_timer -= dt
            if self.combo_timer <= 0: self.combo = 0

        # Powerup timers
        for attr in ('rapid_fire','triple_shot','magnet','score_x2'):
            v = getattr(self, attr)
            if v > 0: setattr(self, attr, v - dt)

        # Shooting
        rate = self.fire_rate * (0.4 if self.rapid_fire > 0 else 1)
        self.fire_timer -= dt
        if (keys[pygame.K_SPACE] or keys[pygame.K_z]) and self.fire_timer <= 0:
            self.fire_timer = rate
            self._shoot(bullets)

        # Engine trail
        particles.trail(self.x - 8, self.y + self.h//2, CYAN)
        particles.trail(self.x + 8, self.y + self.h//2, CYAN)

    def _shoot(self, bullets):
        tier = self.weapon_tier
        if self.triple_shot > 0 and tier < 3: tier = 3
        spd = -650
        dmg = 8 + tier * 4
        colors = [CYAN, GREEN, YELLOW, PINK, RED]
        c = colors[min(tier-1, 4)]
        sz = 3 + tier // 2

        if tier >= 4:
            bullets.append(Bullet(self.x, self.y-20, 0, spd, dmg, c, sz+1))
            bullets.append(Bullet(self.x-14, self.y-10, -40, spd*0.9, int(dmg*0.7), c, sz))
            bullets.append(Bullet(self.x+14, self.y-10, 40, spd*0.9, int(dmg*0.7), c, sz))
        elif tier >= 3:
            bullets.append(Bullet(self.x, self.y-20, 0, spd, dmg, c, sz))
            bullets.append(Bullet(self.x-10, self.y-10, -45, spd*0.95, int(dmg*0.7), c, sz))
            bullets.append(Bullet(self.x+10, self.y-10, 45, spd*0.95, int(dmg*0.7), c, sz))
        elif tier >= 2:
            bullets.append(Bullet(self.x-7, self.y-18, 0, spd, dmg, c, sz))
            bullets.append(Bullet(self.x+7, self.y-18, 0, spd, dmg, c, sz))
        else:
            bullets.append(Bullet(self.x, self.y-20, 0, spd, dmg, c, sz))

    def draw(self, surf):
        if self.invincible > 0 and int(self.invincible * 10) % 2 == 0:
            return  # blink
        x, y = int(self.x), int(self.y)
        # Shield bubble
        if self.shield > 0:
            s_surf = pygame.Surface((70, 70), pygame.SRCALPHA)
            sa = int((self.shield / self.max_shield) * 100)
            pygame.draw.circle(s_surf, (*CYAN, sa), (35, 35), 34, 2)
            surf.blit(s_surf, (x - 35, y - 35))
        # Ship sprite
        spr = SPRITES.get('player')
        if spr:
            img = spr
            if self.hit_flash > 0:
                img = tint_surface(spr)
            # Rotate based on tilt
            angle = -self.tilt * 40  # degrees
            rotated = pygame.transform.rotate(img, angle)
            rect = rotated.get_rect(center=(x, y))
            surf.blit(rotated, rect)
        else:
            # Fallback polygon
            pts = [(x, y-self.h//2), (x-self.w//2, y+self.h//3),
                   (x-self.w//3, y+self.h//2), (x+self.w//3, y+self.h//2),
                   (x+self.w//2, y+self.h//3)]
            pygame.draw.polygon(surf, (0, 180, 240), pts)
            pygame.draw.polygon(surf, CYAN, pts, 2)

    def take_damage(self, dmg, particles):
        if self.invincible > 0: return False
        absorbed = min(self.shield, dmg)
        self.shield -= absorbed
        dmg -= absorbed
        if dmg > 0:
            self.hp -= dmg
            self.hit_flash = 0.3
        if self.hp <= 0:
            self.lives -= 1
            particles.big_explosion(self.x, self.y)
            if self.lives > 0:
                self.hp = self.max_hp
                self.shield = self.max_shield
                self.invincible = 2.5
                return False
            return True  # dead
        return False

    def add_score(self, pts):
        self.combo += 1
        self.combo_timer = 2
        self.max_combo = max(self.max_combo, self.combo)
        multi = 1 + self.combo // 10 * 0.5
        if self.score_x2 > 0: multi *= 2
        total = int(pts * multi)
        self.score += total
        self.coins += max(1, total // 10)
        return total

    def reset(self):
        self.__init__()


# ── Enemy ──────────────────────────────────────────────────
ENEMY_CONFIGS = {
    'drone':   {'hp': 20,  'speed': 110, 'size': 16, 'score': 50,  'color': RED,    'shoot_rate': 2.5, 'drop': 0.10},
    'fighter': {'hp': 35,  'speed': 160, 'size': 18, 'score': 100, 'color': ORANGE, 'shoot_rate': 1.3, 'drop': 0.15},
    'bomber':  {'hp': 55,  'speed': 65,  'size': 24, 'score': 150, 'color': PURPLE, 'shoot_rate': 2.8, 'drop': 0.18},
    'tank':    {'hp': 90,  'speed': 45,  'size': 26, 'score': 200, 'color': GREEN,  'shoot_rate': 2.0, 'drop': 0.25},
    'elite':   {'hp': 70,  'speed': 150, 'size': 20, 'score': 250, 'color': PINK,   'shoot_rate': 0.9, 'drop': 0.35},
}

class Enemy:
    def __init__(self, x, etype='drone'):
        cfg = ENEMY_CONFIGS[etype]
        self.x, self.y = x, -30
        self.etype = etype
        self.max_hp = cfg['hp']
        self.hp = cfg['hp']
        self.speed = cfg['speed']
        self.size = cfg['size']
        self.score_val = cfg['score']
        self.color = cfg['color']
        self.shoot_timer = random.uniform(0.5, cfg['shoot_rate'])
        self.shoot_rate = cfg['shoot_rate']
        self.drop_chance = cfg['drop']
        self.alive = True
        self.entered = False
        self.target_y = 80 + random.random() * 200
        self.age = 0
        self.hit_flash = 0
        self.dir = random.choice([-1, 1])

    def update(self, dt, px, py, bullets):
        self.age += dt
        if self.hit_flash > 0: self.hit_flash -= dt

        if not self.entered:
            self.y += self.speed * 1.5 * dt
            if self.y >= self.target_y: self.entered = True
            return

        # Movement AI
        if self.etype == 'drone':
            self.x += math.sin(self.age * 2) * self.speed * 0.5 * dt
            self.y += 18 * dt
        elif self.etype == 'fighter':
            tx = px + math.sin(self.age * 3) * 80
            self.x += (tx - self.x) * 2 * dt
            self.y += 22 * dt
        elif self.etype == 'bomber':
            self.x += self.dir * self.speed * 0.3 * dt
            self.y += 12 * dt
            if self.x < 30 or self.x > WIDTH - 30: self.dir *= -1
        elif self.etype == 'tank':
            self.x += math.sin(self.age) * 25 * dt
            self.y += 10 * dt
        elif self.etype == 'elite':
            self.x += math.copysign(1, px - self.x) * self.speed * 0.5 * dt
            if self.y < HEIGHT * 0.55: self.y += 25 * dt
            else: self.y += math.sin(self.age * 2) * 15 * dt

        self.x = clamp(self.x, self.size, WIDTH - self.size)
        if self.y > HEIGHT + 40: self.alive = False

        # Shooting
        self.shoot_timer -= dt
        if self.shoot_timer <= 0 and self.entered:
            self.shoot_timer = self.shoot_rate + random.uniform(-0.3, 0.5)
            if self.etype == 'bomber':
                for a in [-0.3, 0, 0.3]:
                    angle = math.pi/2 + a
                    bullets.append(Bullet(self.x, self.y+self.size, math.cos(angle)*140,
                                         math.sin(angle)*140, 12, PURPLE, 3, False))
            else:
                dx, dy = px - self.x, py - self.y
                d = math.hypot(dx, dy) or 1
                spd = 220 if self.etype == 'elite' else 170
                bullets.append(Bullet(self.x, self.y+self.size,
                    dx/d*spd, dy/d*spd, 10, RED, 3, False))

    def take_damage(self, dmg):
        self.hp -= dmg
        self.hit_flash = 0.08
        if self.hp <= 0: self.alive = False; return True
        return False

    def draw(self, surf):
        x, y, s = int(self.x), int(self.y), self.size
        # Pick the right sprite key
        spr_key = {
            'drone': 'enemy', 'fighter': 'enemy_fighter',
            'bomber': 'enemy_bomber', 'tank': 'enemy_tank',
            'elite': 'enemy_elite'
        }.get(self.etype, 'enemy')
        spr = SPRITES.get(spr_key)
        if spr:
            img = spr
            if self.hit_flash > 0:
                img = tint_surface(spr)
            rect = img.get_rect(center=(x, y))
            surf.blit(img, rect)
        else:
            # Fallback
            pts = [(x, y+s), (x-int(s*0.7), y-int(s*0.5)), (x+int(s*0.7), y-int(s*0.5))]
            pygame.draw.polygon(surf, self.color, pts)

        # HP bar for bigger enemies
        if self.etype != 'drone' and self.hp < self.max_hp:
            bw = s * 2
            pygame.draw.rect(surf, (50,50,50), (x-bw//2, y-s-8, bw, 3))
            pygame.draw.rect(surf, self.color, (x-bw//2, y-s-8, int(bw*(self.hp/self.max_hp)), 3))


# ── Boss ───────────────────────────────────────────────────
class Boss:
    def __init__(self, wave):
        self.x, self.y = WIDTH//2, -100
        self.target_y = 90
        self.entered = False
        self.alive = True
        self.wave = wave
        scale = 1 + (wave - 5) * 0.15
        self.max_hp = int(500 * scale)
        self.hp = self.max_hp
        self.size = 55 + wave
        self.speed = 70 + wave * 3
        self.score_val = int(1000 * scale)
        self.phase = 0
        self.attack_timer = 0
        self.spiral_angle = 0
        self.age = 0
        self.hit_flash = 0
        hue = (wave * 50) % 360
        # simple hue to RGB
        h = hue / 60
        x_ = int(255 * (1 - abs(h % 2 - 1)))
        if h < 1: self.color = (255, x_, 0)
        elif h < 2: self.color = (x_, 255, 0)
        elif h < 3: self.color = (0, 255, x_)
        elif h < 4: self.color = (0, x_, 255)
        elif h < 5: self.color = (x_, 0, 255)
        else: self.color = (255, 0, x_)

    def update(self, dt, px, py, bullets, player):
        self.age += dt
        if self.hit_flash > 0: self.hit_flash -= dt

        if not self.entered:
            self.y += 50 * dt
            if self.y >= self.target_y: self.entered = True
            return False

        self.x += math.sin(self.age * 0.8) * self.speed * dt
        self.y = self.target_y + math.sin(self.age * 0.3) * 25
        self.x = clamp(self.x, self.size+20, WIDTH-self.size-20)

        # Phase based on HP
        pct = self.hp / self.max_hp
        self.phase = 0 if pct > 0.75 else (1 if pct > 0.5 else (2 if pct > 0.25 else 3))

        # Attack
        self.attack_timer -= dt
        if self.attack_timer <= 0:
            self._attack(bullets, px, py)

        return False

    def _attack(self, bullets, px, py):
        if self.phase == 0:
            self.attack_timer = 0.12
            self.spiral_angle += 0.3
            s = 160
            bullets.append(Bullet(self.x, self.y+self.size*0.4,
                math.cos(self.spiral_angle)*s, math.sin(self.spiral_angle)*s,
                10, self.color, 4, False))
        elif self.phase == 1:
            self.attack_timer = 0.8
            for i in range(5):
                a = math.pi/4 + i/(4)*math.pi/2
                bullets.append(Bullet(self.x, self.y+self.size*0.3,
                    math.cos(a)*160, math.sin(a)*160, 12, self.color, 3, False))
        elif self.phase == 2:
            self.attack_timer = 0.4
            dx, dy = px-self.x, py-self.y
            d = math.hypot(dx,dy) or 1
            for ox in (-18, 18):
                bullets.append(Bullet(self.x+ox, self.y+self.size*0.3,
                    dx/d*300, dy/d*300, 18, RED, 5, False))
        else:
            self.attack_timer = 0.18
            self.spiral_angle += 0.4
            for off in (0, math.pi):
                a = self.spiral_angle + off
                bullets.append(Bullet(self.x, self.y+self.size*0.4,
                    math.cos(a)*190, math.sin(a)*190, 12, PINK, 3, False))

    def take_damage(self, dmg):
        self.hp -= dmg
        self.hit_flash = 0.06
        if self.hp <= 0: self.alive = False; return True
        return False

    def draw(self, surf, font):
        x, y, s = int(self.x), int(self.y), self.size
        # Boss sprite
        spr = SPRITES.get('boss')
        if spr:
            # Scale boss based on size
            bw = max(120, int(s * 2.6))
            bh = max(85, int(s * 1.8))
            scaled = pygame.transform.smoothscale(spr, (bw, bh))
            if self.hit_flash > 0:
                scaled = tint_surface(scaled)
            rect = scaled.get_rect(center=(x, y))
            surf.blit(scaled, rect)
        else:
            c = WHITE if self.hit_flash > 0 else self.color
            pts = [(x, y-s), (x-int(s*0.8), y-int(s*0.3)), (x-s, y+int(s*0.2)),
                   (x-int(s*0.6), y+int(s*0.7)), (x, y+int(s*0.5)),
                   (x+int(s*0.6), y+int(s*0.7)), (x+s, y+int(s*0.2)),
                   (x+int(s*0.8), y-int(s*0.3))]
            pygame.draw.polygon(surf, c, pts)
            pygame.draw.polygon(surf, WHITE, pts, 2)

        # HP bar top
        bw = int(WIDTH * 0.55)
        bx = (WIDTH - bw) // 2
        pygame.draw.rect(surf, (30,30,30), (bx, 15, bw, 12))
        pct = max(0, self.hp / self.max_hp)
        pygame.draw.rect(surf, self.color, (bx, 15, int(bw*pct), 12))
        pygame.draw.rect(surf, WHITE, (bx, 15, bw, 12), 1)
        t = font.render(f"⚠ BOSS — WAVE {self.wave} ⚠", True, WHITE)
        surf.blit(t, (WIDTH//2 - t.get_width()//2, 1))


# ── PowerUp ────────────────────────────────────────────────
PU_TYPES = [
    ('shield',    '🛡', CYAN,   15),
    ('rapid',     '⚡', YELLOW, 15),
    ('triple',    '▼▼▼', ORANGE, 12),
    ('bomb',      '💥', RED,     5),
    ('health',    '♥',  GREEN,  25),
    ('magnet',    '◎',  PINK,    8),
    ('score_x2',  'x2', YELLOW, 10),
]

class PowerUp:
    def __init__(self, x, y):
        weights = [t[3] for t in PU_TYPES]
        pick = random.choices(PU_TYPES, weights=weights, k=1)[0]
        self.x, self.y = x, y
        self.kind = pick[0]
        self.icon = pick[1]
        self.color = pick[2]
        self.alive = True
        self.age = 0
        self.size = 13

    def update(self, dt, player):
        self.age += dt
        self.y += 75 * dt
        if player.magnet > 0:
            dx, dy = player.x - self.x, player.y - self.y
            d = math.hypot(dx, dy)
            if d < 180 and d > 0:
                pull = 280 * (1 - d/180)
                self.x += dx/d * pull * dt
                self.y += dy/d * pull * dt
        if self.y > HEIGHT + 30: self.alive = False

    def draw(self, surf, font):
        x, y = int(self.x), int(self.y)
        bob = math.sin(self.age * 4) * 3
        y += int(bob)
        pygame.draw.circle(surf, self.color, (x, y), self.size, 2)
        pygame.draw.circle(surf, (0,0,0), (x, y), self.size-2)
        t = font.render(self.icon, True, self.color)
        surf.blit(t, (x - t.get_width()//2, y - t.get_height()//2))

    def apply(self, player, enemies, particles):
        particles.emit(self.x, self.y, 12, [self.color, WHITE], 100, 0.4)
        if self.kind == 'shield':
            player.shield = player.max_shield
        elif self.kind == 'rapid':
            player.rapid_fire = 8
        elif self.kind == 'triple':
            player.triple_shot = 8
        elif self.kind == 'bomb':
            for e in enemies:
                e.alive = False
                player.add_score(e.score_val)
                particles.emit(e.x, e.y, 12)
        elif self.kind == 'health':
            player.hp = min(player.max_hp, player.hp + 30)
        elif self.kind == 'magnet':
            player.magnet = 10
        elif self.kind == 'score_x2':
            player.score_x2 = 15


# ── HUD & Menus ───────────────────────────────────────────
class HUD:
    def __init__(self):
        self.font_big = pygame.font.SysFont("monospace", 52, bold=True)
        self.font_med = pygame.font.SysFont("monospace", 24, bold=True)
        self.font_sm  = pygame.font.SysFont("monospace", 16, bold=True)
        self.font_xs  = pygame.font.SysFont("monospace", 13)
        self.float_texts = []

    def add_float(self, x, y, text, color=YELLOW):
        self.float_texts.append([x, y, text, color, 1.0])

    def draw_hud(self, surf, player, wave):
        # Score
        t = self.font_med.render(f"SCORE: {player.score:,}", True, WHITE)
        surf.blit(t, (12, HEIGHT - 35))
        # Wave
        t = self.font_sm.render(f"WAVE {wave}", True, (170,170,200))
        surf.blit(t, (WIDTH - t.get_width() - 12, HEIGHT - 30))
        # HP bar
        bx, by, bw, bh = 12, HEIGHT-62, 160, 10
        pygame.draw.rect(surf, (40,40,40), (bx, by, bw, bh))
        pct = player.hp / player.max_hp
        c = GREEN if pct > 0.5 else (YELLOW if pct > 0.25 else RED)
        pygame.draw.rect(surf, c, (bx, by, int(bw*pct), bh))
        t = self.font_xs.render("HP", True, (150,150,150))
        surf.blit(t, (bx, by-14))
        # Shield
        if player.max_shield > 0:
            sy = by - 20
            pygame.draw.rect(surf, (30,30,50), (bx, sy, bw, bh))
            sp = player.shield / player.max_shield
            pygame.draw.rect(surf, CYAN, (bx, sy, int(bw*sp), bh))
            t = self.font_xs.render("SHIELD", True, (100,150,200))
            surf.blit(t, (bx, sy-14))
        # Lives
        for i in range(player.lives):
            lx = 12 + i * 20
            ly = HEIGHT - 88
            pygame.draw.polygon(surf, CYAN, [(lx, ly-6), (lx-5, ly+4), (lx+5, ly+4)])
        # Combo
        if player.combo >= 5:
            c = RED if player.combo >= 20 else (ORANGE if player.combo >= 10 else YELLOW)
            t = self.font_sm.render(f"COMBO x{player.combo}", True, c)
            surf.blit(t, (WIDTH//2 - t.get_width()//2, HEIGHT - 28))
        # Coins
        t = self.font_xs.render(f"COINS: {player.coins}", True, YELLOW)
        surf.blit(t, (WIDTH - t.get_width() - 12, HEIGHT - 55))
        # Active powerups
        py_ = HEIGHT - 80
        if player.rapid_fire > 0:
            t = self.font_xs.render(f"⚡ RAPID {int(player.rapid_fire)}s", True, YELLOW)
            surf.blit(t, (WIDTH - t.get_width()-12, py_)); py_ -= 16
        if player.triple_shot > 0:
            t = self.font_xs.render(f"▼ TRIPLE {int(player.triple_shot)}s", True, ORANGE)
            surf.blit(t, (WIDTH - t.get_width()-12, py_)); py_ -= 16
        if player.magnet > 0:
            t = self.font_xs.render(f"◎ MAGNET {int(player.magnet)}s", True, PINK)
            surf.blit(t, (WIDTH - t.get_width()-12, py_)); py_ -= 16
        if player.score_x2 > 0:
            t = self.font_xs.render(f"x2 SCORE {int(player.score_x2)}s", True, YELLOW)
            surf.blit(t, (WIDTH - t.get_width()-12, py_))

    def update_floats(self, dt):
        alive = []
        for f in self.float_texts:
            f[1] -= 50 * dt
            f[4] -= dt
            if f[4] > 0: alive.append(f)
        self.float_texts = alive

    def draw_floats(self, surf):
        for f in self.float_texts:
            a = max(0, f[4])
            t = self.font_sm.render(f[2], True, f[3])
            t.set_alpha(int(a * 255))
            surf.blit(t, (int(f[0])-t.get_width()//2, int(f[1])))

    def draw_menu(self, surf, high_score, time_val):
        surf.fill(DARK_BG)
        # Title
        t = self.font_big.render("SPACE", True, CYAN)
        surf.blit(t, (WIDTH//2 - t.get_width()//2, HEIGHT*0.2))
        t2 = self.font_big.render("SHOOTER", True, WHITE)
        surf.blit(t2, (WIDTH//2 - t2.get_width()//2, HEIGHT*0.2 + 55))
        t3 = self.font_xs.render("DEFEND THE GALAXY", True, (70,120,150))
        surf.blit(t3, (WIDTH//2 - t3.get_width()//2, HEIGHT*0.2 + 115))
        # Start prompt
        if int(time_val * 3) % 2:
            t = self.font_med.render("PRESS ENTER TO START", True, CYAN)
            surf.blit(t, (WIDTH//2 - t.get_width()//2, HEIGHT*0.65))
        if high_score > 0:
            t = self.font_sm.render(f"HIGH SCORE: {high_score:,}", True, YELLOW)
            surf.blit(t, (WIDTH//2 - t.get_width()//2, HEIGHT*0.75))
        t = self.font_xs.render("WASD/Arrows - Move | SPACE - Shoot | P - Pause", True, (80,110,140))
        surf.blit(t, (WIDTH//2 - t.get_width()//2, HEIGHT*0.88))

    def draw_pause(self, surf):
        overlay = pygame.Surface((WIDTH, HEIGHT), pygame.SRCALPHA)
        overlay.fill((0,0,20,180))
        surf.blit(overlay, (0,0))
        t = self.font_big.render("PAUSED", True, WHITE)
        surf.blit(t, (WIDTH//2-t.get_width()//2, HEIGHT*0.35))
        t = self.font_sm.render("P - Resume | Q - Quit", True, (150,180,200))
        surf.blit(t, (WIDTH//2-t.get_width()//2, HEIGHT*0.5))

    def draw_game_over(self, surf, player, wave, high_score, time_val):
        overlay = pygame.Surface((WIDTH, HEIGHT), pygame.SRCALPHA)
        overlay.fill((0,0,5,220))
        surf.blit(overlay, (0,0))
        t = self.font_big.render("GAME OVER", True, RED)
        surf.blit(t, (WIDTH//2-t.get_width()//2, HEIGHT*0.18))
        stats = [
            (f"SCORE: {player.score:,}", WHITE),
            (f"WAVE: {wave}", (170,200,255)),
            (f"MAX COMBO: x{player.max_combo}", YELLOW),
            (f"HIGH SCORE: {max(player.score, high_score):,}",
             ORANGE if player.score > high_score else (120,120,120)),
        ]
        y = HEIGHT * 0.35
        for text, color in stats:
            t = self.font_med.render(text, True, color)
            surf.blit(t, (WIDTH//2-t.get_width()//2, int(y)))
            y += 40
        if player.score > high_score:
            t = self.font_med.render("★ NEW HIGH SCORE! ★", True, YELLOW)
            surf.blit(t, (WIDTH//2-t.get_width()//2, int(y)+10))
            y += 40
        if int(time_val * 3) % 2:
            t = self.font_sm.render("PRESS ENTER TO RESTART", True, CYAN)
            surf.blit(t, (WIDTH//2-t.get_width()//2, HEIGHT*0.82))

    def draw_shop(self, surf, player, selected):
        overlay = pygame.Surface((WIDTH, HEIGHT), pygame.SRCALPHA)
        overlay.fill((5,5,25,235))
        surf.blit(overlay, (0,0))
        t = self.font_big.render("UPGRADES", True, CYAN)
        surf.blit(t, (WIDTH//2-t.get_width()//2, 20))
        t = self.font_sm.render(f"COINS: {player.coins}", True, YELLOW)
        surf.blit(t, (WIDTH//2-t.get_width()//2, 75))

        items = get_shop_items(player)
        iw, ih = 340, 55
        sx = (WIDTH - iw) // 2
        sy = 105
        rects = []

        for i, item in enumerate(items):
            iy = sy + i * (ih + 8)
            r = pygame.Rect(sx, iy, iw, ih)
            rects.append(r)
            can_buy = player.coins >= item['cost'] and not item['maxed']
            hl = i == selected
            bc = CYAN if hl else ((80,80,80) if can_buy else (40,40,40))
            pygame.draw.rect(surf, (15,20,35) if not hl else (20,40,60), r)
            pygame.draw.rect(surf, bc, r, 2 if hl else 1)
            # Name
            t = self.font_sm.render(item['name'], True, WHITE if can_buy else (80,80,80))
            surf.blit(t, (sx+12, iy+8))
            # Desc
            t = self.font_xs.render(item['desc'], True, (120,120,140))
            surf.blit(t, (sx+12, iy+30))
            # Cost
            if item['maxed']:
                t = self.font_sm.render("MAXED", True, GREEN)
            else:
                t = self.font_sm.render(f"{item['cost']} coins", True, YELLOW if can_buy else (80,60,20))
            surf.blit(t, (sx+iw-t.get_width()-12, iy+18))

        # Continue button
        btn_y = sy + len(items) * (ih+8) + 15
        btn_r = pygame.Rect((WIDTH-180)//2, btn_y, 180, 42)
        rects.append(btn_r)
        hl = selected == len(items)
        pygame.draw.rect(surf, (10,40,30) if not hl else (20,60,40), btn_r)
        pygame.draw.rect(surf, GREEN, btn_r, 2)
        t = self.font_sm.render("CONTINUE ▶", True, GREEN)
        surf.blit(t, (btn_r.centerx-t.get_width()//2, btn_r.centery-t.get_height()//2))

        t = self.font_xs.render("↑↓ Select | ENTER Buy/Continue | C Skip", True, (80,100,120))
        surf.blit(t, (WIDTH//2-t.get_width()//2, HEIGHT - 30))

        return rects, items


def get_shop_items(player):
    return [
        {'name': f"WEAPON Tier {player.weapon_tier}", 'desc': "More firepower",
         'cost': player.weapon_tier * 75, 'maxed': player.weapon_tier >= 5,
         'apply': lambda p: setattr(p, 'weapon_tier', p.weapon_tier + 1)},
        {'name': f"MAX HP ({player.max_hp})", 'desc': "+25 max health",
         'cost': 55, 'maxed': player.max_hp >= 250,
         'apply': lambda p: (setattr(p, 'max_hp', p.max_hp+25), setattr(p, 'hp', p.max_hp))},
        {'name': f"SHIELD ({player.max_shield})", 'desc': "+20 max shield",
         'cost': 65, 'maxed': player.max_shield >= 200,
         'apply': lambda p: (setattr(p, 'max_shield', p.max_shield+20), setattr(p, 'shield', p.max_shield))},
        {'name': f"SPEED ({int(player.speed)})", 'desc': "+30 move speed",
         'cost': 45, 'maxed': player.speed >= 520,
         'apply': lambda p: setattr(p, 'speed', p.speed + 30)},
        {'name': "FIRE RATE", 'desc': "Shoot faster",
         'cost': 80, 'maxed': player.fire_rate <= 0.07,
         'apply': lambda p: setattr(p, 'fire_rate', max(0.07, p.fire_rate - 0.02))},
        {'name': "EXTRA LIFE", 'desc': "+1 life",
         'cost': 180, 'maxed': player.lives >= 5,
         'apply': lambda p: setattr(p, 'lives', p.lives + 1)},
    ]


# ── Wave Manager ──────────────────────────────────────────
class WaveManager:
    def __init__(self):
        self.wave = 0
        self.queue = []
        self.spawned = 0
        self.remaining = 0
        self.spawn_timer = 0
        self.spawn_interval = 1.5
        self.active = False
        self.boss_wave = False
        self.announce_timer = 0

    def start_wave(self, wave):
        self.wave = wave
        self.boss_wave = (wave % 5 == 0 and wave > 0)
        if self.boss_wave:
            self.queue = []
            self.remaining = 0
        else:
            total = min(5 + wave * 2, 35)
            types = self._wave_types(wave, total)
            self.queue = types
            self.remaining = total
        self.spawned = 0
        self.spawn_timer = 0.5
        self.spawn_interval = max(0.35, 1.5 - wave * 0.04)
        self.active = True
        self.announce_timer = 2.5

    def _wave_types(self, wave, total):
        types = []
        for _ in range(total):
            r = random.random()
            if wave <= 3:
                types.append('drone')
            elif wave <= 6:
                types.append('drone' if r < 0.6 else 'fighter')
            elif wave <= 10:
                if r < 0.3: types.append('drone')
                elif r < 0.6: types.append('fighter')
                elif r < 0.8: types.append('bomber')
                else: types.append('tank')
            else:
                if r < 0.15: types.append('drone')
                elif r < 0.35: types.append('fighter')
                elif r < 0.5: types.append('bomber')
                elif r < 0.7: types.append('tank')
                else: types.append('elite')
        return types

    def update(self, dt):
        if self.announce_timer > 0: self.announce_timer -= dt
        if not self.active: return None
        if self.spawned < len(self.queue):
            self.spawn_timer -= dt
            if self.spawn_timer <= 0:
                self.spawn_timer = self.spawn_interval
                self.spawned += 1
                return self.queue[self.spawned - 1]
        return None

    def enemy_killed(self):
        self.remaining -= 1

    def is_complete(self):
        return self.active and self.spawned >= len(self.queue) and self.remaining <= 0

    def draw_announce(self, surf, font_big, font_med):
        if self.announce_timer <= 0: return
        a_pct = self.announce_timer / 2.5
        alpha = int(min(1, a_pct * 3, (1-a_pct+0.3)*2) * 255)
        alpha = clamp(alpha, 0, 255)
        if self.boss_wave:
            t = font_big.render("⚠ WARNING ⚠", True, RED)
            t.set_alpha(alpha)
            surf.blit(t, (WIDTH//2-t.get_width()//2, HEIGHT//2-40))
            t2 = font_med.render("BOSS INCOMING", True, (255,120,120))
            t2.set_alpha(alpha)
            surf.blit(t2, (WIDTH//2-t2.get_width()//2, HEIGHT//2+20))
        else:
            t0 = font_med.render("WAVE", True, (140,140,160))
            t0.set_alpha(alpha)
            surf.blit(t0, (WIDTH//2-t0.get_width()//2, HEIGHT//2-40))
            t = font_big.render(str(self.wave), True, WHITE)
            t.set_alpha(alpha)
            surf.blit(t, (WIDTH//2-t.get_width()//2, HEIGHT//2-10))


# ── Main Game ─────────────────────────────────────────────
def main():
    pygame.init()
    screen = pygame.display.set_mode((WIDTH, HEIGHT))
    pygame.display.set_caption("Space Shooter — Defend the Galaxy")
    clock = pygame.time.Clock()

    # Load sprite images
    load_sprites()

    scrolling_bg = ScrollingBG()
    stars = StarField()
    particles = ParticleSystem()
    hud = HUD()
    high_score = load_high_score()

    # State
    state = "MENU"  # MENU, PLAYING, PAUSED, SHOP, GAME_OVER
    player = Player()
    enemies = []
    boss = None
    bullets = []
    powerups = []
    wave_mgr = WaveManager()
    shop_sel = 0
    wave_end_timer = 0
    time_val = 0

    running = True
    while running:
        dt = clock.tick(FPS) / 1000.0
        dt = min(dt, 0.05)
        time_val += dt

        # ── Events ──
        for ev in pygame.event.get():
            if ev.type == pygame.QUIT:
                running = False

            if ev.type == pygame.KEYDOWN:
                if state == "MENU":
                    if ev.key in (pygame.K_RETURN, pygame.K_SPACE):
                        state = "PLAYING"
                        player.reset()
                        enemies.clear(); bullets.clear(); powerups.clear()
                        boss = None
                        wave_mgr = WaveManager()
                        wave_mgr.start_wave(1)

                elif state == "PLAYING":
                    if ev.key == pygame.K_p:
                        state = "PAUSED"

                elif state == "PAUSED":
                    if ev.key == pygame.K_p:
                        state = "PLAYING"
                    elif ev.key == pygame.K_q:
                        state = "MENU"

                elif state == "GAME_OVER":
                    if ev.key in (pygame.K_RETURN, pygame.K_SPACE):
                        state = "PLAYING"
                        player.reset()
                        enemies.clear(); bullets.clear(); powerups.clear()
                        boss = None
                        wave_mgr = WaveManager()
                        wave_mgr.start_wave(1)

                elif state == "SHOP":
                    items = get_shop_items(player)
                    max_idx = len(items)  # includes continue btn
                    if ev.key in (pygame.K_UP, pygame.K_w):
                        shop_sel = (shop_sel - 1) % (max_idx + 1)
                    elif ev.key in (pygame.K_DOWN, pygame.K_s):
                        shop_sel = (shop_sel + 1) % (max_idx + 1)
                    elif ev.key in (pygame.K_RETURN, pygame.K_SPACE):
                        if shop_sel == max_idx:
                            # continue
                            state = "PLAYING"
                            bullets.clear()
                            nw = wave_mgr.wave + 1
                            wave_mgr.start_wave(nw)
                            if wave_mgr.boss_wave:
                                boss = Boss(nw)
                        elif shop_sel < len(items):
                            it = items[shop_sel]
                            if not it['maxed'] and player.coins >= it['cost']:
                                player.coins -= it['cost']
                                it['apply'](player)
                    elif ev.key == pygame.K_c:
                        state = "PLAYING"
                        bullets.clear()
                        nw = wave_mgr.wave + 1
                        wave_mgr.start_wave(nw)
                        if wave_mgr.boss_wave:
                            boss = Boss(nw)

        # ── Update ──
        stars.update()

        if state == "PLAYING":
            keys = pygame.key.get_pressed()
            player.update(dt, keys, bullets, particles)

            # Spawn enemies
            etype = wave_mgr.update(dt)
            if etype:
                enemies.append(Enemy(random.randint(40, WIDTH-40), etype))

            # Update enemies
            enemies = [e for e in enemies if e.alive]
            for e in enemies:
                e.update(dt, player.x, player.y, bullets)

            # Update boss
            if boss and boss.alive:
                boss.update(dt, player.x, player.y, bullets, player)

            # Update bullets
            for b in bullets: b.update(dt)
            bullets = [b for b in bullets if b.alive]

            # Update powerups
            for p in powerups: p.update(dt, player)
            powerups = [p for p in powerups if p.alive]

            particles.update(dt)
            hud.update_floats(dt)

            # ── Collisions ──
            # Player bullets vs enemies
            for b in bullets:
                if not b.is_player or not b.alive: continue
                for e in enemies:
                    if not e.alive: continue
                    if dist((b.x,b.y),(e.x,e.y)) < e.size + b.size + 4:
                        b.alive = False
                        if e.take_damage(b.damage):
                            particles.emit(e.x, e.y, 20)
                            pts = player.add_score(e.score_val)
                            hud.add_float(e.x, e.y, f"+{pts}")
                            wave_mgr.enemy_killed()
                            if random.random() < e.drop_chance:
                                powerups.append(PowerUp(e.x, e.y))
                        else:
                            particles.emit(b.x, b.y, 4, [e.color, WHITE], 80, 0.2)
                        break
                # vs boss
                if boss and boss.alive and b.alive:
                    if dist((b.x,b.y),(boss.x,boss.y)) < boss.size*0.65 + b.size:
                        b.alive = False
                        particles.emit(b.x, b.y, 3, [boss.color, WHITE], 60, 0.2)
                        if boss.take_damage(b.damage):
                            particles.big_explosion(boss.x, boss.y)
                            pts = player.add_score(boss.score_val)
                            hud.add_float(boss.x, boss.y, f"+{pts}", ORANGE)
                            for _ in range(3):
                                powerups.append(PowerUp(
                                    boss.x+random.randint(-50,50),
                                    boss.y+random.randint(-50,50)))
                            boss = None
                            wave_mgr.active = False
                            wave_end_timer = 2

            # Enemy bullets vs player
            for b in bullets:
                if b.is_player or not b.alive: continue
                if dist((b.x,b.y),(player.x,player.y)) < player.w*0.4 + b.size:
                    b.alive = False
                    particles.emit(b.x, b.y, 8, [RED, ORANGE], 100, 0.3)
                    if player.take_damage(b.damage, particles):
                        state = "GAME_OVER"
                        if player.score > high_score:
                            high_score = player.score
                            save_high_score(high_score)

            # Enemy collision with player
            for e in enemies:
                if not e.alive: continue
                if dist((e.x,e.y),(player.x,player.y)) < player.w*0.4 + e.size*0.7:
                    e.alive = False
                    particles.emit(e.x, e.y, 18)
                    wave_mgr.enemy_killed()
                    if player.take_damage(25, particles):
                        state = "GAME_OVER"
                        if player.score > high_score:
                            high_score = player.score
                            save_high_score(high_score)

            # Powerup pickup
            for p in powerups:
                if not p.alive: continue
                d = dist((p.x,p.y),(player.x,player.y))
                cr = 60 if player.magnet > 0 else 28
                if d < cr:
                    p.alive = False
                    p.apply(player, enemies, particles)
                    hud.add_float(p.x, p.y, p.kind.upper(), p.color)

            # Wave completion
            if not wave_mgr.boss_wave and wave_mgr.is_complete():
                wave_mgr.active = False
                wave_end_timer = 1.5

            if wave_end_timer > 0:
                wave_end_timer -= dt
                if wave_end_timer <= 0:
                    state = "SHOP"
                    shop_sel = 0

        # ── Draw ──
        scrolling_bg.update(dt)
        scrolling_bg.draw(screen)
        stars.draw(screen)

        if state == "MENU":
            hud.draw_menu(screen, high_score, time_val)

        elif state == "PLAYING":
            for p in powerups: p.draw(screen, hud.font_sm)
            for e in enemies: e.draw(screen)
            if boss and boss.alive: boss.draw(screen, hud.font_sm)
            player.draw(screen)
            for b in bullets: b.draw(screen)
            particles.draw(screen)
            hud.draw_floats(screen)
            hud.draw_hud(screen, player, wave_mgr.wave)
            wave_mgr.draw_announce(screen, hud.font_big, hud.font_med)

        elif state == "PAUSED":
            for e in enemies: e.draw(screen)
            if boss and boss.alive: boss.draw(screen, hud.font_sm)
            player.draw(screen)
            for b in bullets: b.draw(screen)
            hud.draw_hud(screen, player, wave_mgr.wave)
            hud.draw_pause(screen)

        elif state == "SHOP":
            hud.draw_shop(screen, player, shop_sel)

        elif state == "GAME_OVER":
            particles.update(dt)
            particles.draw(screen)
            hud.draw_game_over(screen, player, wave_mgr.wave, high_score, time_val)

        pygame.display.flip()

    pygame.quit()
    sys.exit()


if __name__ == "__main__":
    main()
