"""Stage director: wave generation and boss scheduling for Campaign, Survival and Boss Rush."""
import math
import random

from .config import WIDTH, HEIGHT, CYAN, ORANGE, GOLD, RED, PURPLE
from .enemies import Scout, Fighter, Tank, Sniper, Elite, Asteroid, Mine, SwarmGroup, Swarmer, Morpher, Splitter
from .bosses import Dreadnought, Citadel, HiveQueen
from .warbosses import Gemini, Leviathan, Mirage, Ares, Omega

# Campaign order (roughly rising difficulty). Each sector: wave, belt wave, BOSS, wave, BOSS.
BOSSES = [Dreadnought, Gemini, Citadel, Leviathan, Mirage, HiveQueen, Ares, Omega]

SECTORS = [
    ("SECTOR I  -  HELIX DRIFT", "helix", "level1"),
    ("SECTOR II  -  EMBER REACH", "ember", "level2"),
    ("SECTOR III  -  THE ABYSS", "abyss", "level1"),
    ("SECTOR IV  -  CRIMSON VOID", "crimson", "level2"),
]
WAVES_PER_SECTOR = 3

# squad: (cost, unlock wave)
SQUADS = {
    "scout_line": (5, 1),
    "fighter_pair": (6, 1),
    "asteroids": (4, 1),
    "scout_flank": (5, 2),
    "swarm": (8, 2),
    "splitter": (8, 2),
    "morphers": (10, 3),
    "tank": (10, 3),
    "fighter_wing": (11, 3),
    "sniper": (8, 4),
    "mines": (4, 5),
    "elite": (18, 6),
}


class Director:
    def __init__(self, world, mode):
        self.world = world
        self.mode = mode
        self.stage_i = -1
        self.state = "start"
        self.timer = 1.0
        self.schedule = []
        self.clock = 0.0
        self.groups = []
        self.wave_no = 0
        self.boss_no = 0
        self.stages = self._build_stages()
        self.label = ""
        self.rng = random.Random()

    def _build_stages(self):
        if self.mode == "campaign":
            st = []
            for s in range(len(SECTORS)):
                n0 = s * WAVES_PER_SECTOR
                st.append(dict(type="wave", n=n0 + 1, sector=s, belt=False))
                st.append(dict(type="wave", n=n0 + 2, sector=s, belt=True))
                st.append(dict(type="boss", boss=2 * s, power=0.9, sector=s))
                st.append(dict(type="wave", n=n0 + 3, sector=s, belt=False))
                st.append(dict(type="boss", boss=2 * s + 1, power=1.0, sector=s))
            return st
        if self.mode == "bossrush":
            return [dict(type="boss", boss=i, power=1.0 + 0.05 * i, sector=i // 2) for i in range(len(BOSSES))]
        return None  # survival: generated

    def stage(self):
        if self.stages is not None:
            return self.stages[self.stage_i] if 0 <= self.stage_i < len(self.stages) else None
        n = self.stage_i + 1
        nb = len(BOSSES)
        if n % 5 == 0:
            k = n // 5 - 1
            return dict(type="boss", boss=k % nb, power=1.0 + 0.25 * (k // nb) + 0.03 * (k % nb), sector=(k // 2) % 4)
        wave = n - n // 5
        return dict(type="wave", n=wave, sector=(wave - 1) // 4 % 4, belt=(wave % 4 == 2))

    # ---------------------------------------------------------------------------
    def next_stage(self):
        w = self.world
        self.stage_i += 1
        st = self.stage()
        if st is None:
            w.victory()
            self.state = "done"
            return
        title, theme, music = SECTORS[st["sector"]]
        w.bg.set_theme(theme)
        if st["type"] == "wave":
            self.wave_no = st["n"]
            d = st["n"]
            w.hp_scale = 1 + 0.07 * (d - 1)
            w.rate_scale = 1 + 0.035 * (d - 1)
            self.label = f"WAVE {d}" if self.mode != "campaign" else f"WAVE {d} / {WAVES_PER_SECTOR * len(SECTORS)}"
            w.audio.music(music)
            sub = title if (self.mode == "campaign" and (d - 1) % WAVES_PER_SECTOR == 0) else (
                "ASTEROID BELT" if st.get("belt") else "")
            w.banner(f"WAVE {d}", CYAN, 2.2, sub=sub)
            w.audio.play("wave")
            self.schedule = self._make_wave(d, st.get("belt", False))
            self.clock = 0.0
            self.state = "wave"
        else:
            self.boss_no += 1
            self.label = "BOSS" if self.mode != "bossrush" else f"BOSS {st['boss'] + 1} / {len(BOSSES)}"
            w.warning(BOSSES[st["boss"]].name)
            w.audio.music(None)
            self.state = "warning"
            self.timer = 3.6

    def update(self, dt):
        w = self.world
        for g in self.groups:
            g.update(dt, w.player)
        self.groups = [g for g in self.groups if g.t < 14]
        if self.state == "start":
            self.timer -= dt
            if self.timer <= 0:
                self.next_stage()
        elif self.state == "wave":
            self.clock += dt
            while self.schedule and self.schedule[0][0] <= self.clock:
                _, fn = self.schedule.pop(0)
                fn()
            hostiles = [e for e in w.enemies if not e.is_hazard]
            if not self.schedule and not hostiles:
                self.state = "clear"
                self.timer = 2.6
                w.wave_cleared(self.wave_no)
            elif not self.schedule and self.clock > 120:
                for e in hostiles:
                    e.alive = False
        elif self.state == "clear":
            self.timer -= dt
            if self.timer <= 0:
                self.next_stage()
        elif self.state == "warning":
            self.timer -= dt
            if self.timer <= 0:
                st = self.stage()
                w.audio.music("boss")
                w.spawn_boss(BOSSES[st["boss"]], st["power"])
                self.state = "boss"
        elif self.state == "boss":
            if w.boss is None:
                self.state = "boss_clear"
                self.timer = 5.0
        elif self.state == "boss_clear":
            self.timer -= dt
            if self.timer <= 0:
                self.next_stage()

    # ---- wave generation ------------------------------------------------------
    def _make_wave(self, d, belt):
        rng = self.rng
        sched = []
        budget = 16 + 7 * d
        if belt:
            budget = int(budget * 0.6)
        t = 1.5
        gap = max(1.6, 4.6 - 0.22 * d)
        options = [k for k, (c, u) in SQUADS.items() if u <= d]
        guaranteed = {2: "splitter", 3: "morphers", 4: "tank", 5: "sniper", 7: "elite", 9: "elite", 12: "elite"}
        if d in guaranteed:
            sched.append((t + 3, self._squad(guaranteed[d])))
            budget -= SQUADS[guaranteed[d]][0]
        while budget > 0:
            k = rng.choice(options)
            if k == "elite" and rng.random() < 0.5:
                continue
            cost = SQUADS[k][0]
            sched.append((t, self._squad(k)))
            budget -= cost
            t += gap * rng.uniform(0.75, 1.25) * (0.5 if k in ("asteroids", "mines") else 1.0)
        if belt:
            for i in range(int(t / 1.1) + 8):
                sched.append((1 + i * 1.1, self._squad("rock")))
        sched.sort(key=lambda s: s[0])
        return sched

    def _squad(self, kind):
        w = self.world
        rng = self.rng

        def run():
            if kind == "scout_line":
                x0 = rng.uniform(150, WIDTH - 150)
                for i in range(5):
                    w.spawn_later(i * 0.18, Scout, x0 + (i - 2) * 50, -40 - i * 10)
            elif kind == "scout_flank":
                side = rng.choice([-1, 1])
                for i in range(4):
                    x = -40 if side < 0 else WIDTH + 40
                    w.spawn_later(i * 0.22, Scout, x, rng.uniform(60, 220))
            elif kind == "fighter_pair":
                x0 = rng.uniform(250, WIDTH - 250)
                for s in (-1, 1):
                    w.spawn(Fighter(w, x0 + s * 90, -60))
            elif kind == "fighter_wing":
                ys = [110, 170, 230, 290]
                for i in range(4):
                    w.spawn_later(i * 0.3, Fighter, 200 + i * (WIDTH - 400) / 3, -60, ys[i % 2])
            elif kind == "swarm":
                n = 8 + min(6, self.wave_no // 3)
                g = SwarmGroup(rng.uniform(250, WIDTH - 250), -80, rng.choice([-120, 120]))
                self.groups.append(g)
                for i in range(n):
                    w.spawn(Swarmer(w, g, i, n))
            elif kind == "morphers":
                n = 2 + (self.wave_no >= 7)
                for i in range(n):
                    w.spawn_later(i * 0.5, Morpher, rng.uniform(120, WIDTH - 120), -50)
            elif kind == "splitter":
                w.spawn(Splitter(w, rng.uniform(200, WIDTH - 200), -50))
            elif kind == "tank":
                w.spawn(Tank(w, rng.uniform(220, WIDTH - 220), -80))
            elif kind == "sniper":
                for i in range(2):
                    w.spawn_later(i * 0.8, Sniper, rng.uniform(120, WIDTH - 120), 0)
            elif kind == "elite":
                w.spawn(Elite(w, rng.uniform(300, WIDTH - 300), -80))
                w.fx.text(WIDTH / 2, 200, "ELITE INBOUND", (200, 120, 255), 26, 1.6, 0)
                w.audio.play("teleport")
            elif kind == "asteroids":
                for i in range(4):
                    w.spawn_later(i * 0.4, Asteroid, rng.uniform(60, WIDTH - 60), -70,
                                  rng.choice(["big", "med", "med"]))
            elif kind == "rock":
                w.spawn(Asteroid(w, rng.uniform(40, WIDTH - 40), -70, rng.choice(["big", "big", "med", "small"])))
            elif kind == "mines":
                for i in range(4):
                    w.spawn(Mine(w, rng.uniform(100, WIDTH - 100), -30 - i * 60))
        return run
