"""Generate roster art with the RUN CLI. Skips files that already exist.
usage: python3 tools/gen_art.py [ids...] [--all] [--skip-titan] [-j N]"""
import json, subprocess, sys, os, concurrent.futures as cf
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(ROOT)
args = sys.argv[1:]
jobs = 4
if "-j" in args:
    i = args.index("-j"); jobs = int(args[i + 1]); del args[i:i + 2]
roster = json.load(open("art/roster.json"))
skip_titan = "--skip-titan" in args
ids = [a for a in args if not a.startswith("--")]
todo = [e for e in roster if ("--all" in args or e["id"] in ids) and not (skip_titan and e["id"].endswith("_titan"))]
NEG = "text, letters, numbers, watermark, signature, border, frame, multiple subjects, cropped, cut off, blurry, low detail, background scenery, planet"

def run(e):
    out = f"art/raw/{e['id']}.png"
    if os.path.exists(out):
        return e["id"], "exists"
    cmd = ["rundot", "generate", "image", "--model", e.get("model", "gemini-3.1-flash-image-preview"),
           "--prompt", e["prompt"], "--negative-prompt", NEG if e["kind"] != "bg" else "text, letters, watermark, ui, spaceship, character, frame, border",
           "--aspect-ratio", e.get("aspect", "1:1"),
           "--out", out, "--max-credits", "200"]
    if e["kind"] not in ("sheet", "bg"):
        cmd.append("--remove-background")
    for r in e["refs"]:
        cmd += ["--reference-image", r]
    import time
    net_fail = 0
    for attempt in range(30):
        try:
            p = subprocess.run(cmd, capture_output=True, text=True, timeout=420)
        except subprocess.TimeoutExpired:
            print(f"  {e['id']}: timed out, retrying", flush=True)
            net_fail += 1
            if net_fail > 3:
                return e["id"], "FAIL: timed out repeatedly"
            continue
        txt = p.stdout + p.stderr
        if p.returncode != 0 and ("SSL connection" in txt or "HttpClient.Timeout" in txt or "HttpRequestException" in txt) and net_fail < 3:
            net_fail += 1
            print(f"  {e['id']}: network error, retrying in 20s", flush=True)
            time.sleep(20)
            continue
        if p.returncode == 0 or "Rate limited" not in txt:
            break
        import re
        m = re.search(r"retry in (\d+) seconds", txt)
        wait = int(m.group(1)) + 3 if m else 65
        print(f"  {e['id']}: rate limited, waiting {wait}s", flush=True)
        time.sleep(wait)
    open(f"art/raw/{e['id']}.log", "w").write(p.stdout + p.stderr)
    return e["id"], "ok" if p.returncode == 0 and os.path.exists(out) else f"FAIL rc={p.returncode}: {(p.stderr or p.stdout)[-300:]}"

with cf.ThreadPoolExecutor(jobs) as ex:
    for id_, st in ex.map(run, todo):
        print(id_, st, flush=True)
