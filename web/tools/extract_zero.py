"""Cut HELIX ZERO (plane, mecha and the 6-step transformation) out of the developer's concept sheet
(assets/user/helix_zero_concept.png) and remove the dark background, producing transparent sprites."""
import os
from collections import deque
import numpy as np
os.environ.setdefault("SDL_VIDEODRIVER", "dummy")
import pygame

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SRC = os.path.join(ROOT, "assets", "user", "helix_zero_concept.png")
OUT = os.path.join(ROOT, "web", "public", "assets", "zero")

# name: (x0, y0, x1, y1) in the 1536x1024 sheet
CROPS = {
    "zero_plane": (18, 192, 408, 625),
    "zero_mecha": (500, 186, 910, 640),
    "zero_t1": (968, 226, 1098, 396),
    "zero_t2": (1162, 226, 1300, 396),
    "zero_t3": (1362, 226, 1502, 396),
    "zero_t4": (968, 424, 1098, 594),
    "zero_t5": (1162, 424, 1300, 594),
    "zero_t6": (1362, 424, 1502, 594),
}


def cutout(rgb: np.ndarray) -> np.ndarray:
    h, w, _ = rgb.shape
    f = rgb.astype(np.int32)
    # background estimate: median of the crop border
    border = np.concatenate([f[0], f[-1], f[:, 0], f[:, -1]])
    bg = np.median(border, axis=0)
    dist = np.sqrt(((f - bg) ** 2).sum(axis=2))
    lum = f.mean(axis=2)
    bgish = (dist < 42) & (lum < 70)
    seen = np.zeros((h, w), bool)
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            if bgish[y, x]:
                seen[y, x] = True
                q.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if bgish[y, x] and not seen[y, x]:
                seen[y, x] = True
                q.append((y, x))
    while q:
        y, x = q.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = y + dy, x + dx
            if 0 <= ny < h and 0 <= nx < w and not seen[ny, nx] and bgish[ny, nx]:
                seen[ny, nx] = True
                q.append((ny, nx))
    alpha = np.where(seen, 0, 255).astype(np.uint8)
    # soften: background-connected pixels that are a bit brighter (glow, antialiasing) keep partial alpha
    soft = seen & (dist > 18)
    alpha[soft] = np.clip((dist[soft] - 18) * 6, 0, 200).astype(np.uint8)
    return alpha


def main() -> None:
    pygame.init()
    pygame.display.set_mode((1, 1))
    os.makedirs(OUT, exist_ok=True)
    sheet = pygame.image.load(SRC)
    arr = pygame.surfarray.array3d(sheet).swapaxes(0, 1)
    for name, (x0, y0, x1, y1) in CROPS.items():
        rgb = arr[y0:y1, x0:x1]
        a = cutout(rgb)
        ys, xs = np.nonzero(a > 40)
        if len(ys):
            pad = 4
            y0c, y1c = max(0, ys.min() - pad), min(a.shape[0], ys.max() + pad + 1)
            x0c, x1c = max(0, xs.min() - pad), min(a.shape[1], xs.max() + pad + 1)
            rgb, a = rgb[y0c:y1c, x0c:x1c], a[y0c:y1c, x0c:x1c]
        surf = pygame.Surface((rgb.shape[1], rgb.shape[0]), pygame.SRCALPHA)
        pygame.surfarray.blit_array(surf, rgb.swapaxes(0, 1))
        sa = pygame.surfarray.pixels_alpha(surf)
        sa[:] = a.swapaxes(0, 1)
        del sa
        pygame.image.save(surf, os.path.join(OUT, name + ".png"))
        print(name, surf.get_size())


if __name__ == "__main__":
    main()
