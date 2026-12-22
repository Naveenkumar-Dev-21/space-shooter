"""Turn a generated portrait background into a vertically seamless 720x1280 JPEG tile (the game scrolls it).
usage: seam_bg.py in.png out.jpg"""
import os, sys
os.environ.setdefault("SDL_VIDEODRIVER", "dummy")
import numpy as np
import pygame

TW, TH, BLEND = 720, 1280, 200
src, dst = sys.argv[1], sys.argv[2]
im = pygame.image.load(src)
# cover-scale to 720 x (1280 + BLEND)
need_h = TH + BLEND
s = max(TW / im.get_width(), need_h / im.get_height())
im = pygame.transform.smoothscale(im, (round(im.get_width() * s), round(im.get_height() * s)))
x0 = (im.get_width() - TW) // 2
y0 = (im.get_height() - need_h) // 2
a = pygame.surfarray.array3d(im)[x0:x0 + TW, y0:y0 + need_h].astype(np.float32)  # (w, h, 3)
tile = a[:, :TH].copy()
# the top BLEND rows fade from the rows that follow the tile's bottom edge, so tile bottom -> next tile top is continuous
t = (np.arange(BLEND, dtype=np.float32) / BLEND)[None, :, None]
t = t * t * (3 - 2 * t)
tile[:, :BLEND] = a[:, TH:TH + BLEND] * (1 - t) + a[:, :BLEND] * t
tile *= 0.85  # keep it a backdrop: sprites and bullets must read on top
out = pygame.surfarray.make_surface(np.clip(tile, 0, 255).astype(np.uint8))
pygame.image.save(out, dst + ".png")
os.system(f'magick "{dst}.png" -quality 84 "{dst}" && rm "{dst}.png"')
print("bg", dst)
