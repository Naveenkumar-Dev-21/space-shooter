"""Global constants: resolution, palette, tuning tables."""
import os
import sys

TITLE = "HELIX VANGUARD"
WIDTH, HEIGHT = 1280, 720
FPS = 60

if getattr(sys, "frozen", False):  # PyInstaller bundle
    ROOT = getattr(sys, "_MEIPASS", os.path.dirname(sys.executable))
else:
    ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS = os.path.join(ROOT, "assets")


def user_data_dir():
    override = os.environ.get("HELIX_DATA_DIR")
    if override:
        os.makedirs(override, exist_ok=True)
        return override
    base = os.environ.get("XDG_DATA_HOME") or os.path.join(os.path.expanduser("~"), ".local", "share")
    if os.name == "nt":
        base = os.environ.get("APPDATA", base)
    path = os.path.join(base, "helix_vanguard")
    try:
        os.makedirs(path, exist_ok=True)
    except OSError:
        path = ROOT
    return path


# ---- palette -------------------------------------------------------------
BLACK = (0, 0, 0)
WHITE = (255, 255, 255)
SPACE = (4, 6, 18)
NAVY = (10, 16, 40)
CYAN = (60, 230, 255)
BLUE = (70, 130, 255)
PURPLE = (170, 90, 255)
MAGENTA = (255, 70, 200)
ORANGE = (255, 150, 50)
GOLD = (255, 210, 90)
RED = (255, 70, 80)
GREEN = (90, 255, 160)
GREY = (120, 130, 160)
DIM = (70, 80, 110)

# ---- gameplay tuning -----------------------------------------------------
SHIPS = {
    "interceptor": dict(name="INTERCEPTOR", sprite="playerShip2_blue", speed=470, hull=80, shield=80,
                        dash_cd=0.9, desc="Fast and agile. Short dash cooldown.", color=CYAN),
    "vanguard": dict(name="VANGUARD", sprite="playerShip1_blue", speed=410, hull=100, shield=100,
                     dash_cd=1.2, desc="Balanced frame. Recommended.", color=BLUE),
    "bulwark": dict(name="BULWARK", sprite="playerShip3_blue", speed=350, hull=140, shield=130,
                    dash_cd=1.5, desc="Heavy armor. Slow but resilient.", color=PURPLE),
}
SHIP_ORDER = ["interceptor", "vanguard", "bulwark"]

WEAPONS = {
    "pulse": dict(name="PULSE LASER", color=CYAN, icon="powerupBlue_bolt"),
    "plasma": dict(name="PLASMA LANCE", color=GREEN, icon="powerupGreen_bolt"),
    "scatter": dict(name="ION SCATTER", color=ORANGE, icon="powerupRed_bolt"),
}
WEAPON_ORDER = ["pulse", "plasma", "scatter"]
MAX_WEAPON_LEVEL = 5

DIFFICULTY = {  # enemy damage, enemy hp, enemy fire rate
    "EASY": (0.6, 0.85, 0.8),
    "NORMAL": (1.0, 1.0, 1.0),
    "HARD": (1.4, 1.2, 1.25),
}
DIFFICULTY_ORDER = ["EASY", "NORMAL", "HARD"]

MODES = {
    "campaign": dict(name="CAMPAIGN", desc="12 waves across three sectors. Three bosses. Save the Helix line."),
    "survival": dict(name="SURVIVAL", desc="Endless escalating waves. Bosses return stronger. Chase the high score."),
    "bossrush": dict(name="BOSS RUSH", desc="Every boss, back to back, at full fury. Repairs between fights."),
}
MODE_ORDER = ["campaign", "survival", "bossrush"]
