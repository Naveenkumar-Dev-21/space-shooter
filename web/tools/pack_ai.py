"""Trim, resize and compress the generated art (art/raw/*.png) into public/assets/ai/*.webp, cut the HELIX ZERO
transformation sheet into frames, and write src/game/aiart_list.ts with the ids that exist. Needs ImageMagick."""
import json, os, subprocess

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, "art", "raw")
OUT = os.path.join(ROOT, "public", "assets", "ai")
os.makedirs(OUT, exist_ok=True)


def max_px(id_: str) -> int:
    if id_.startswith("boss_"):
        return 420 if id_.endswith(("_pod", "_panel", "_segment", "_raven", "_hound", "_hammer", "_reindeer")) else 560
    if id_ == "player_zero_mecha":
        return 360
    return 240


def magick(*a: str) -> None:
    subprocess.run(["magick", *a], check=True)


def webp(src: str, dst: str, px: int, extra: tuple = ()) -> None:
    magick(src, *extra, "-trim", "+repage", "-resize", f"{px}x{px}>", "-quality", "86",
           "-define", "webp:alpha-quality=90", "-define", "webp:method=6", dst)


# HELIX ZERO morph: only the sheet's top-down plane-side stages are used (the mecha is drawn from behind)
ZERO_SEQ_USED = {2, 3, 4}

ids = []
for f in sorted(os.listdir(RAW)):
    if not f.endswith(".png"):
        continue
    id_ = f[:-4]
    src = os.path.join(RAW, f)
    if id_ == "cover_art":  # store cover source (tools/make_cover.sh), not game art
        continue
    if id_ == "player_zero_seq":
        # 3x2 sheet on a flat dark background: split, key the background out from the panel corners, trim
        w, h = map(int, subprocess.run(["magick", "identify", "-format", "%w %h", src], capture_output=True, text=True).stdout.split())
        cols, rows = (3, 3) if abs(w - h) < 8 else (3, 2)
        pw, ph = w // cols, h // rows
        inset = max(6, pw // 11)  # skip the rounded panel borders
        cw, ch = pw - 2 * inset, ph - 2 * inset
        for i in range(cols * rows):
            cx, cy = (i % cols) * pw, (i // cols) * ph
            crop = ("-crop", f"{cw}x{ch}+{cx + inset}+{cy + inset}", "+repage", "-alpha", "set", "-fuzz", "16%", "-fill", "none",
                    "-draw", "color 0,0 floodfill", "-draw", f"color {cw - 1},0 floodfill",
                    "-draw", f"color 0,{ch - 1} floodfill", "-draw", f"color {cw - 1},{ch - 1} floodfill",
                    "-draw", f"color {cw // 2},2 floodfill", "-draw", f"color {cw // 2},{ch - 3} floodfill")
            name = f"zero_seq{i + 1}"
            if i + 1 not in ZERO_SEQ_USED:  # front-facing / duplicate stages the game never draws
                if os.path.exists(os.path.join(OUT, name + ".webp")):
                    os.remove(os.path.join(OUT, name + ".webp"))
                continue
            webp(src, os.path.join(OUT, name + ".webp"), 300, crop)
            ids.append(name)
        continue
    if id_ == "pickup_sheet":
        # background already removed: cut the 3x3 grid and trim each icon
        w, h = map(int, subprocess.run(["magick", "identify", "-format", "%w %h", src], capture_output=True, text=True).stdout.split())
        pw, ph = w // 3, h // 3
        for i in range(9):
            crop = ("-crop", f"{pw}x{ph}+{(i % 3) * pw}+{(i // 3) * ph}", "+repage")
            name = f"pickup_{i + 1}"
            webp(src, os.path.join(OUT, name + ".webp"), 128, crop)
            ids.append(name)
        continue
    if id_ == "prop_sheet":
        roster = {e["id"]: e for e in json.load(open(os.path.join(ROOT, "art", "roster.json")))}
        w, h = map(int, subprocess.run(["magick", "identify", "-format", "%w %h", src], capture_output=True, text=True).stdout.split())
        pw, ph = w // 3, h // 3
        for i, name in enumerate(roster[id_]["props"]):
            webp(src, os.path.join(OUT, "prop_" + name + ".webp"), 200, ("-crop", f"{pw}x{ph}+{(i % 3) * pw}+{(i // 3) * ph}", "+repage"))
            ids.append("prop_" + name)
        continue
    if id_ == "fx_bullet_sheet":
        roster = {e["id"]: e for e in json.load(open(os.path.join(ROOT, "art", "roster.json")))}
        w, h = map(int, subprocess.run(["magick", "identify", "-format", "%w %h", src], capture_output=True, text=True).stdout.split())
        pw, ph = w // 4, h // 3
        for i, shape in enumerate(roster[id_]["shapes"]):
            if shape.startswith("spare"):
                continue
            name = f"bullet_{shape}"
            magick(src, "-crop", f"{pw}x{ph}+{(i % 4) * pw}+{(i // 4) * ph}", "+repage", "-colorspace", "Gray", "-black-threshold", "5%",
                   "-fuzz", "4%", "-trim", "+repage", *(["-flop"] if shape == "needle" else []), "-resize", "96x96>", "-quality", "90", os.path.join(OUT, name + ".webp"))
            ids.append(name)
        continue
    if id_ in ("fx_explosion_sheet", "fx_projectile_sheet", "fx_sonic_sheet"):
        # additive VFX on black: no alpha needed (black adds nothing). Explosion frames keep their full cell so the
        # animation stays centred; projectiles are trimmed to the bolt.
        w, h = map(int, subprocess.run(["magick", "identify", "-format", "%w %h", src], capture_output=True, text=True).stdout.split())
        pw, ph = w // 3, h // 3
        expl = id_ != "fx_projectile_sheet"
        prefix = {"fx_explosion_sheet": "expl", "fx_sonic_sheet": "sonic", "fx_projectile_sheet": "proj"}[id_]
        for i in range(9):
            name = f"{prefix}_{i + 1}"
            args = [src, "-crop", f"{pw}x{ph}+{(i % 3) * pw}+{(i // 3) * ph}", "+repage", "-shave", f"{pw // 40}x{ph // 40}",
                    "+repage", "-black-threshold", "4%"]
            if not expl:
                args += ["-fuzz", "6%", "-trim", "+repage"]
            magick(*args, "-resize", "256x256>" if expl else "128x128>", "-quality", "85", os.path.join(OUT, name + ".webp"))
            ids.append(name)
        continue
    if id_.startswith("titan_sheet_"):
        roster = {e["id"]: e for e in json.load(open(os.path.join(ROOT, "art", "roster.json")))}
        w, h = map(int, subprocess.run(["magick", "identify", "-format", "%w %h", src], capture_output=True, text=True).stdout.split())
        for i, ship in enumerate(roster[id_]["ships"]):
            crop = ("-crop", f"{w // 2}x{h // 2}+{(i % 2) * (w // 2)}+{(i // 2) * (h // 2)}", "+repage")
            name = f"titan_{ship}"
            webp(src, os.path.join(OUT, name + ".webp"), 320, crop)
            ids.append(name)
        continue
    if id_.startswith("bg_"):
        # vertical seamless 720x1280 tile, written over the procedural one
        subprocess.run([os.path.join(ROOT, "..", ".venv", "bin", "python"), os.path.join(ROOT, "tools", "seam_bg.py"), src,
                        os.path.join(ROOT, "public", "assets", "bg", id_[3:] + ".jpg")], check=True)
        continue
    dst = os.path.join(OUT, id_ + ".webp")
    if not os.path.exists(dst) or os.path.getmtime(dst) < os.path.getmtime(src):
        webp(src, dst, max_px(id_))
    ids.append(id_)

total = sum(os.path.getsize(os.path.join(OUT, i + ".webp")) for i in ids)
with open(os.path.join(ROOT, "src", "game", "aiart_list.ts"), "w") as fh:
    fh.write("// Generated by tools/pack_ai.py: painted art files present in public/assets/ai.\n")
    fh.write("export const AI_FILES: string[] = " + json.dumps(ids) + ";\n")
print(f"{len(ids)} images, {total / 1024:.0f} KB")
