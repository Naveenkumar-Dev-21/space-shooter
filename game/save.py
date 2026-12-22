"""Persistent settings and high scores (JSON in the user data dir)."""
import json
import os
import time

from .config import user_data_dir, MODE_ORDER

DEFAULTS = {
    "master": 0.8,
    "music": 0.6,
    "sfx": 0.8,
    "fullscreen": False,
    "shake": True,
    "autofire": True,
    "mouse_steer": False,
    "difficulty": "NORMAL",
    "show_fps": False,
}


class SaveData:
    def __init__(self, filename="save.json"):
        self.path = os.path.join(user_data_dir(), filename)
        self.settings = dict(DEFAULTS)
        self.scores = {m: [] for m in MODE_ORDER}
        self.load()

    def load(self):
        try:
            with open(self.path) as f:
                data = json.load(f)
            for k, v in data.get("settings", {}).items():
                if k in DEFAULTS and type(v) is type(DEFAULTS[k]):
                    self.settings[k] = v
            for m in MODE_ORDER:
                s = data.get("scores", {}).get(m, [])
                self.scores[m] = [e for e in s if isinstance(e, dict) and "score" in e][:8]
        except (OSError, ValueError):
            pass

    def save(self):
        try:
            tmp = self.path + ".tmp"
            with open(tmp, "w") as f:
                json.dump({"settings": self.settings, "scores": self.scores}, f, indent=1)
            os.replace(tmp, self.path)
        except OSError:
            pass

    def best(self, mode):
        s = self.scores.get(mode) or []
        return s[0]["score"] if s else 0

    def submit(self, mode, score, **info):
        """Insert a score. Returns rank (0-based) or -1 if not in table."""
        entry = dict(score=int(score), date=time.strftime("%Y-%m-%d"), **info)
        table = self.scores.setdefault(mode, [])
        table.append(entry)
        table.sort(key=lambda e: -e["score"])
        del table[8:]
        self.save()
        try:
            return table.index(entry)
        except ValueError:
            return -1
