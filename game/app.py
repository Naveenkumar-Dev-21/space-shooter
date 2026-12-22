"""Application shell: window, main loop, scene switching."""
import os
import sys
import pygame

from .config import WIDTH, HEIGHT, FPS, TITLE
from .save import SaveData


class App:
    def __init__(self, headless=False):
        pygame.init()
        self.save = SaveData()
        pygame.display.set_caption(TITLE)
        flags = pygame.SCALED
        try:
            self.screen = pygame.display.set_mode((WIDTH, HEIGHT), flags, vsync=1)
        except pygame.error:
            self.screen = pygame.display.set_mode((WIDTH, HEIGHT), flags)
        from . import assets as A
        icon = A.image("player/playerShip1_blue")
        pygame.display.set_icon(icon)
        if self.save.settings["fullscreen"] and not headless:
            pygame.display.toggle_fullscreen()
        from .audio import Audio
        from .background import Background, THEMES, nebula
        self._loading(A)
        for theme, seed in (("helix", 7), ("ember", 11), ("abyss", 23), ("crimson", 31)):
            nebula(theme, seed)  # generated once, then cached on disk
        self.audio = Audio(self.save.settings)
        self.bg = Background("helix")
        self.vignette = A.vignette(WIDTH, HEIGHT, 0.6)
        self.clock = pygame.time.Clock()
        self.dt = 1 / FPS
        self.running = True
        self.joysticks = []
        self._init_joysticks()
        from .scenes import MainMenu
        self.scene = MainMenu(self)

    def _loading(self, A):
        self.screen.fill((4, 6, 18))
        f = A.font("title", 28)
        img = f.render("INITIALIZING...", True, (60, 230, 255))
        self.screen.blit(img, img.get_rect(center=(WIDTH // 2, HEIGHT // 2)))
        pygame.display.flip()
        pygame.event.pump()

    def _init_joysticks(self):
        try:
            pygame.joystick.init()
            self.joysticks = [pygame.joystick.Joystick(i) for i in range(pygame.joystick.get_count())]
        except pygame.error:
            self.joysticks = []

    def goto(self, scene):
        self.scene = scene

    def start_game(self, mode, ship):
        from .scenes import Play
        self.goto(Play(self, mode, ship))

    def apply_fullscreen(self):
        want = self.save.settings["fullscreen"]
        if bool(pygame.display.is_fullscreen()) != want:
            pygame.display.toggle_fullscreen()

    def quit(self):
        self.running = False

    def step(self, events, dt):
        self.dt = dt
        for ev in events:
            if ev.type == pygame.QUIT:
                self.running = False
            elif ev.type == pygame.KEYDOWN and ev.key == pygame.K_F11:
                self.save.settings["fullscreen"] = not self.save.settings["fullscreen"]
                self.apply_fullscreen()
                self.save.save()
            elif ev.type in (pygame.JOYDEVICEADDED, pygame.JOYDEVICEREMOVED):
                self._init_joysticks()
            else:
                self.scene.handle(ev)
        self.scene.update(dt)
        self.audio.update(dt)
        self.scene.draw(self.screen)

    def run(self):
        while self.running:
            dt = min(self.clock.tick(FPS) / 1000.0, 1 / 30)
            self.step(pygame.event.get(), dt)
            pygame.display.flip()
        self.save.save()
        pygame.quit()


def main(argv=()):
    App().run()
    return 0
