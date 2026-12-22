#!/usr/bin/env python3
"""Headless play-tester: runs the real game loop with an autopilot bot, takes screenshots, reports timing.

Examples:
  python tools/autoplay.py --mode campaign --seconds 60 --shots /tmp/shots
  python tools/autoplay.py --mode campaign --stage 4 --god --seconds 120      # jump to boss 1
  python tools/autoplay.py --menus --shots /tmp/shots                            # walk every menu screen
"""
import argparse
import math
import os
import random
import sys
import tempfile
import time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
os.environ.setdefault("SDL_VIDEODRIVER", "dummy")
os.environ.setdefault("SDL_AUDIODRIVER", "dummy")
os.environ["HELIX_DATA_DIR"] = tempfile.mkdtemp(prefix="hv_test_")  # never touch the real save file

import pygame  # noqa: E402

from game.app import App  # noqa: E402
from game import scenes  # noqa: E402
from game.config import WIDTH, HEIGHT  # noqa: E402


def key(k, up=False):
    return pygame.event.Event(pygame.KEYUP if up else pygame.KEYDOWN, key=k, mod=0, unicode="", scancode=0)


class Bot:
    """Simple dodging autopilot that feeds the Play scene's Input."""

    def __init__(self, rng):
        self.rng = rng
        self.t = 0

    def think(self, world, inp):
        p = world.player
        self.t += 1
        fx = fy = 0.0
        danger = 0
        for b in world.ebullets.active:
            dx, dy = p.x - b.x, p.y - b.y
            d2 = dx * dx + dy * dy
            if d2 < 140 * 140:
                d = math.sqrt(d2) or 1
                # project bullet path: push perpendicular + away
                w = (140 - d) / 140
                fx += dx / d * w * 2.2
                fy += dy / d * w * 1.4
                if d < 60:
                    danger += 1
        for e in world.enemies:
            dx, dy = p.x - e.x, p.y - e.y
            d = math.hypot(dx, dy) or 1
            if d < e.r + 90:
                fx += dx / d * 2
                fy += dy / d * 2
        if world.boss is not None:
            for bm in world.boss.beams:
                ang = bm.angle
                nx, ny = -math.sin(ang), math.cos(ang)
                side = (p.x - bm.x) * nx + (p.y - bm.y) * ny
                fx += nx * (3 if side >= 0 else -3)
                fy += ny * (3 if side >= 0 else -3)
        # track a target horizontally
        targets = [e for e in world.enemies if not e.is_hazard and e.y > 0] or world.enemies
        if world.boss is not None:
            b = world.boss
            for q in b.live_parts():
                if q.ram:
                    dx, dy = p.x - q.x, p.y - q.y
                    d = math.hypot(dx, dy) or 1
                    if d < q.r + 90:
                        fx += dx / d * 2.5
                        fy += dy / d * 2.5
            pri = b.priority_parts()
            if pri:
                targets = pri
            elif b.ghost:
                targets = b.live_parts() or targets
        if targets:
            tgt = min(targets, key=lambda e: abs(e.x - p.x))
            fx += max(-1, min(1, (tgt.x - p.x) / 120)) * 0.7
        for u in world.powerups:
            if u.y > 100 and danger == 0:
                fx += max(-1, min(1, (u.x - p.x) / 80)) * 0.9
                fy += max(-1, min(1, (u.y - p.y) / 120)) * 0.6
        fy += (HEIGHT - 130 - p.y) / 200
        fx += (WIDTH / 2 - p.x) / 1400
        inp.move = (max(-1, min(1, fx)), max(-1, min(1, fy)))
        inp.fire = True
        inp.dash = danger >= 2 and self.rng.random() < 0.3
        inp.missile = self.t % 150 == 0
        inp.bomb = danger >= 4 and p.bombs > 0 and self.rng.random() < 0.05
        inp.swap = 1 if self.t % 1200 == 600 else 0
        inp.transform = 1 if self.t % 480 == 240 else 0
        inp.overdrive = p.tf.meter >= 100 and p.tf.titan_state == "off"
        inp.steer = None


def run_game(args):
    app = App(headless=True)
    app.save.settings["autofire"] = True
    app.save.settings["difficulty"] = args.difficulty
    app.start_game(args.mode, args.ship)
    play = app.scene
    w = play.world
    if args.stage:
        d = w.director
        d.stage_i = args.stage - 1
        d.state = "clear"
        d.timer = 0
    if args.god:
        w.player.lives = 99
    if args.forms:
        from game.forms import FORMS
        keys = list(FORMS) if args.forms == "all" else args.forms.split(",")
        for k in keys:
            for _ in range(args.form_level):
                w.player.add_form(k)
    bot = Bot(random.Random(args.seed))
    random.seed(args.seed)
    dt = 1 / 60
    frames = int(args.seconds * 60)
    times = []
    shot_every = int(args.shot_every * 60) if args.shot_every else 0
    snap_i = 0
    log_states = set()
    for f in range(frames):
        t0 = time.perf_counter()
        if args.god:
            w.player.invuln = max(w.player.invuln, 0.0)
            if w.player.hull < w.player.max_hull * 0.3:
                w.player.hull = w.player.max_hull
        orig = play.build_input
        play.build_input = lambda: (bot.think(w, play.inp), play.inp)[1]
        app.step([], dt)
        play.build_input = orig
        times.append(time.perf_counter() - t0)
        st = (w.director.state, w.director.stage_i, w.boss.name if w.boss else None, w.boss.phase if w.boss else None)
        if st not in log_states:
            log_states.add(st)
            print(f"[{f / 60:6.1f}s] state={st[0]:10s} stage={st[1]:2d} boss={st[2]} phase={st[3]} "
                  f"score={w.score} kills={w.kills} hull={w.player.hull:.0f} lives={w.player.lives} "
                  f"enemies={len(w.enemies)} ebullets={len(w.ebullets.active)} parts={len(w.fx.particles.active)}")
        if args.shots and shot_every and f % shot_every == shot_every - 1:
            pygame.image.save(app.screen, os.path.join(args.shots, f"{args.mode}_{snap_i:03d}.png"))
            snap_i += 1
        if app.scene is not play:
            print(f"[{f / 60:6.1f}s] scene changed to {type(app.scene).__name__} result={w.result}")
            if args.shots:
                for _ in range(90):
                    app.step([], dt)
                pygame.image.save(app.screen, os.path.join(args.shots, f"{args.mode}_result.png"))
            break
    times.sort()
    n = len(times)
    print(f"frames={n} avg={1000 * sum(times) / n:.2f}ms p50={1000 * times[n // 2]:.2f}ms "
          f"p95={1000 * times[int(n * 0.95)]:.2f}ms max={1000 * times[-1]:.2f}ms")
    print(f"final: score={w.score} kills={w.kills} wave={w.director.label} result={w.result} "
          f"weapons={w.player.weapons} bosses_killed={w.bosses_killed} "
          f"forms={ {k: f.level for k, f in w.player.forms.items()} } "
          f"mode={w.player.tf.mode} titans={getattr(w.player.tf, 'titans', 0)} blocked={w.player.tf.blocked}")


def run_menus(args):
    app = App(headless=True)
    out = args.shots
    dt = 1 / 60

    def frames(n=30):
        for _ in range(n):
            app.step([], dt)

    def snap(name):
        if out:
            pygame.image.save(app.screen, os.path.join(out, f"menu_{name}.png"))
        print("ok:", name, type(app.scene).__name__)

    frames(60); snap("main")
    app.step([key(pygame.K_RETURN)], dt); frames(); snap("mode_select")
    app.step([key(pygame.K_RIGHT)], dt); frames(); snap("mode_select_survival")
    app.step([key(pygame.K_RETURN)], dt); frames(); snap("ship_select")
    app.step([key(pygame.K_ESCAPE)], dt); app.step([key(pygame.K_ESCAPE)], dt); frames(10)
    assert isinstance(app.scene, scenes.MainMenu), type(app.scene)
    # settings
    app.step([key(pygame.K_DOWN)] * 3 + [key(pygame.K_RETURN)], dt); frames(); snap("settings")
    assert isinstance(app.scene, scenes.Settings)
    app.step([key(pygame.K_LEFT)], dt)  # master volume down
    app.step([key(pygame.K_ESCAPE)], dt); frames(5)
    app.step([key(pygame.K_DOWN), key(pygame.K_RETURN)], dt); frames(); snap("controls")
    app.step([key(pygame.K_ESCAPE)], dt); frames(5)
    app.step([key(pygame.K_UP)] * 3 + [key(pygame.K_RETURN)], dt); frames(); snap("highscores")
    assert isinstance(app.scene, scenes.HighScores), type(app.scene)
    app.step([key(pygame.K_ESCAPE)], dt); frames(5)
    app.step([key(pygame.K_DOWN)] * 5 + [key(pygame.K_RETURN)], dt); frames()
    snap("credits")
    assert isinstance(app.scene, scenes.Credits), type(app.scene)
    app.step([key(pygame.K_ESCAPE)], dt); frames(5)
    # boss archive: browse every boss, let each preview cycle through all three forms
    from game.archive import BossArchive
    from game.director import BOSSES
    app.step([key(pygame.K_DOWN)] * 2 + [key(pygame.K_RETURN)], dt); frames()
    assert isinstance(app.scene, BossArchive), type(app.scene)
    for i in range(len(BOSSES)):
        for f in range(3):
            frames(int(3.2 * 60))
            snap(f"archive_{i}_{f}")
        app.step([key(pygame.K_DOWN)], dt)
    app.step([key(pygame.K_ESCAPE)], dt); frames(5)
    assert isinstance(app.scene, scenes.MainMenu), type(app.scene)
    # play -> pause -> settings overlay -> resume -> restart -> menu
    app.start_game("campaign", "vanguard"); frames(200); snap("play")
    app.step([key(pygame.K_ESCAPE)], dt); frames(); snap("pause")
    assert isinstance(app.scene, scenes.Pause)
    app.step([key(pygame.K_DOWN), key(pygame.K_DOWN), key(pygame.K_RETURN)], dt); frames(); snap("pause_settings")
    app.step([key(pygame.K_ESCAPE)], dt); frames(5)
    assert isinstance(app.scene, scenes.Pause), type(app.scene)
    app.step([key(pygame.K_ESCAPE)], dt); frames(5)
    assert isinstance(app.scene, scenes.Play)
    app.step([key(pygame.K_p)], dt)
    app.step([key(pygame.K_DOWN), key(pygame.K_RETURN)], dt); frames(30)
    assert isinstance(app.scene, scenes.Play), "restart failed"
    print("restart ok, new world time", round(app.scene.world.time, 2))
    app.step([key(pygame.K_ESCAPE)], dt)
    for _ in range(4):
        app.step([key(pygame.K_DOWN)], dt)
    app.step([key(pygame.K_RETURN)], dt); frames(5)
    assert isinstance(app.scene, scenes.MainMenu), type(app.scene)
    # force a game over to see results screen
    app.start_game("survival", "interceptor"); frames(30)
    w = app.scene.world
    w.player.lives = 0
    w.player.die()
    for _ in range(400):
        app.step([], dt)
        if isinstance(app.scene, scenes.Results):
            break
    frames(90); snap("results")
    assert isinstance(app.scene, scenes.Results)
    assert all(e["score"] > 0 for e in app.save.scores["survival"]), "zero score must not be recorded"
    print("ALL MENU CHECKS PASSED")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--mode", default="campaign")
    ap.add_argument("--ship", default="vanguard")
    ap.add_argument("--seconds", type=float, default=60)
    ap.add_argument("--stage", type=int, default=0)
    ap.add_argument("--god", action="store_true")
    ap.add_argument("--seed", type=int, default=1)
    ap.add_argument("--difficulty", default="NORMAL")
    ap.add_argument("--shots", default="")
    ap.add_argument("--shot-every", type=float, default=0)
    ap.add_argument("--menus", action="store_true")
    ap.add_argument("--forms", default="", help='grant stolen forms at start: "all" or keys, comma-separated')
    ap.add_argument("--form-level", type=int, default=1)
    a = ap.parse_args()
    if a.shots:
        os.makedirs(a.shots, exist_ok=True)
    run_menus(a) if a.menus else run_game(a)
