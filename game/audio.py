"""Sound effects and music with per-sound rate limiting and volume categories."""
import os
import random
import threading
import pygame
import numpy as np

from .assets import path

SFX = {
    # key: (files, volume, min interval seconds)
    "shoot_pulse": (["laserSmall_000", "laserSmall_001"], 0.22, 0.06),
    "shoot_plasma": (["laserLarge_000", "laserLarge_002"], 0.28, 0.1),
    "shoot_scatter": (["laserRetro_002", "laserRetro_000"], 0.25, 0.1),
    "enemy_shoot": (["laserSmall_002", "laserSmall_003"], 0.15, 0.07),
    "enemy_heavy": (["laserRetro_004"], 0.3, 0.12),
    "sniper": (["laserLarge_002"], 0.5, 0.1),
    "missile": (["thrusterFire_000"], 0.35, 0.08),
    "hit": (["impactMetal_light_000", "impactMetal_light_002", "impactPlate_light_001"], 0.18, 0.04),
    "armor": (["impactMetal_000", "impactMetal_002"], 0.22, 0.08),
    "explode_small": (["explosionCrunch_000", "explosionCrunch_001", "explosionCrunch_002"], 0.4, 0.04),
    "explode_big": (["explosionCrunch_003", "explosionCrunch_004", "lowFrequency_explosion_000"], 0.6, 0.1),
    "explode_huge": (["lowFrequency_explosion_001"], 0.9, 0.2),
    "rock": (["impactMining_002"], 0.35, 0.06),
    "player_hit": (["impactGlass_light_001", "forceField_001"], 0.55, 0.15),
    "shield_down": (["forceField_002"], 0.6, 0.5),
    "dash": (["thrusterFire_003"], 0.45, 0.1),
    "pickup": (["confirmation_002"], 0.55, 0.05),
    "powerup": (["maximize_006"], 0.6, 0.05),
    "bomb": (["lowFrequency_explosion_000"], 1.0, 0.3),
    "laser_charge": (["computerNoise_000"], 0.4, 0.3),
    "beam": (["forceField_000"], 0.55, 0.4),
    "teleport": (["glitch_004"], 0.45, 0.1),
    "ui_move": (["click_002"], 0.4, 0.03),
    "ui_select": (["select_002"], 0.5, 0.05),
    "ui_back": (["back_002"], 0.5, 0.05),
    "ui_toggle": (["toggle_002"], 0.5, 0.03),
    "ui_error": (["error_004"], 0.5, 0.1),
    "wave": (["confirmation_004"], 0.5, 0.3),
    "spawn": (["doorOpen_000"], 0.3, 0.3),
    "voice_go": (["voice/go"], 0.8, 1),
    "voice_ready": (["voice/prepare_yourself"], 0.8, 1),
    "voice_powerup": (["voice/power_up"], 0.6, 1.5),
    "voice_upgrade": (["voice/upgrade"], 0.6, 1.5),
    "voice_levelup": (["voice/level_up"], 0.6, 1.5),
    "voice_gameover": (["voice/game_over"], 0.9, 2),
    "voice_victory": (["voice/mission_complete"], 0.9, 2),
    "voice_failed": (["voice/mission_failed"], 0.9, 2),
    "voice_highscore": (["voice/new_highscore"], 0.9, 2),
    "voice_fight": (["voice/fight"], 0.8, 2),
    "voice_final": (["voice/final_round"], 0.8, 2),
    "voice_congrats": (["voice/congratulations"], 0.8, 2),
}

MUSIC = {
    "title": "title.ogg",
    "level1": "level1.ogg",
    "level2": "level2.ogg",
    "boss": "level3.ogg",
    "ending": "ending.ogg",
}


def _siren():
    """Synthesized two-tone alarm for boss warnings (original, generated at runtime)."""
    rate = 44100
    dur = 1.6
    t = np.arange(int(rate * dur)) / rate
    f = np.where((t * 2.5) % 1 < 0.5, 620, 460)
    phase = np.cumsum(2 * np.pi * f / rate)
    wave = np.sign(np.sin(phase)) * 0.25 + np.sin(phase * 0.5) * 0.25
    env = np.minimum(1, t * 20) * np.minimum(1, (dur - t) * 8)
    data = (wave * env * 0.5 * 32767).astype(np.int16)
    return data


class Audio:
    def __init__(self, settings):
        self.settings = settings
        self.ok = False
        self.sounds = {}
        self.last = {}
        self.music_key = None
        self._music_lock = threading.Lock()
        self._gen = 0
        try:
            pygame.mixer.pre_init(44100, -16, 2, 512)
            if not pygame.mixer.get_init():
                pygame.mixer.init()
            pygame.mixer.set_num_channels(40)
            self.ok = True
        except pygame.error:
            return
        for key, (files, vol, _) in SFX.items():
            lst = []
            for name in files:
                p = path("audio", "sfx", name + ".ogg")
                if os.path.exists(p):
                    s = pygame.mixer.Sound(p)
                    lst.append(s)
            self.sounds[key] = (lst, vol)
        try:
            freq, fmt, ch = pygame.mixer.get_init()
            d = _siren()
            if ch == 2:
                d = np.repeat(d[:, None], 2, axis=1)
            self.sounds["siren"] = ([pygame.sndarray.make_sound(np.ascontiguousarray(d))], 0.45)
        except Exception:
            pass
        self.engine = None
        ep = path("audio", "sfx", "spaceEngineLow_000.ogg")
        if os.path.exists(ep):
            self.engine = pygame.mixer.Sound(ep)
        self.engine_ch = None

    def sfx_volume(self):
        return self.settings["master"] * self.settings["sfx"]

    def play(self, key, vol=1.0, pan=None):
        if not self.ok:
            return
        entry = self.sounds.get(key)
        if not entry or not entry[0]:
            return
        now = pygame.time.get_ticks() / 1000
        interval = SFX.get(key, (None, None, 0.05))[2]
        if now - self.last.get(key, -9) < interval:
            return
        self.last[key] = now
        snd = random.choice(entry[0])
        ch = snd.play()
        if ch:
            v = entry[1] * vol * self.sfx_volume()
            if pan is None:
                ch.set_volume(v)
            else:
                p = max(0.0, min(1.0, pan))
                ch.set_volume(v * min(1, 2 * (1 - p)), v * min(1, 2 * p))

    FADE_OUT = 0.3
    _IDLE = object()

    def music(self, key, fade=800):
        """Switch track. The fade-out runs over the next frames (mixer.music.fadeout would block)."""
        if not self.ok or key == self.music_key:
            return
        self.music_key = key
        self._pending = key
        self._fade_in = fade
        self._fade_t = self.FADE_OUT if pygame.mixer.music.get_busy() else 0.0

    def update(self, dt):
        if not self.ok or getattr(self, "_pending", self._IDLE) is self._IDLE:
            return
        base = self.settings["master"] * self.settings["music"] * 0.7
        self._fade_t -= dt
        if self._fade_t > 0:
            pygame.mixer.music.set_volume(base * self._fade_t / self.FADE_OUT)
            return
        key, self._pending = self._pending, self._IDLE
        self._gen = getattr(self, "_gen", 0) + 1
        try:
            pygame.mixer.music.stop()
        except pygame.error:
            pass
        if key is None:
            return
        # Decoding the OGG takes ~0.3 s, so load on a worker thread to keep the frame rate smooth.
        threading.Thread(target=self._load_and_play, args=(key, self._gen, self._fade_in), daemon=True).start()

    def _load_and_play(self, key, gen, fade):
        with self._music_lock:
            if gen != self._gen:
                return
            try:
                pygame.mixer.music.load(path("audio", "music", MUSIC[key]))
                if gen != self._gen:
                    return
                pygame.mixer.music.set_volume(self.settings["master"] * self.settings["music"] * 0.7)
                pygame.mixer.music.play(-1, fade_ms=fade)
            except pygame.error:
                pass

    def refresh_volume(self):
        if self.ok:
            pygame.mixer.music.set_volume(self.settings["master"] * self.settings["music"] * 0.7)
            if self.engine_ch:
                self.engine_ch.set_volume(0.12 * self.sfx_volume())

    def engine_on(self, on):
        if not self.ok or not self.engine:
            return
        if on and self.engine_ch is None:
            self.engine_ch = self.engine.play(-1, fade_ms=500)
            if self.engine_ch:
                self.engine_ch.set_volume(0.12 * self.sfx_volume())
        elif not on and self.engine_ch is not None:
            self.engine_ch.fadeout(300)
            self.engine_ch = None

    def pause_all(self, paused):
        if not self.ok:
            return
        if paused:
            pygame.mixer.pause()
        else:
            pygame.mixer.unpause()
