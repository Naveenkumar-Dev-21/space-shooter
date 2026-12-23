// Parallax background: scrolling nebula (crossfades between themes), star layers, twinkling stars, planets,
// drifting wrecks and debris, speed streaks, and WHITEOUT weather (snowfall, gusts, whiteout pulses).
import Phaser from "phaser";
import { Draw, L, ADD } from "../core/draw";
import { W, H, RGB, hex, TAU } from "../core/config";
import { fxr, fxpick } from "../core/rng";
import { texWidth } from "./fx";
import { lowFx } from "../core/quality";

export const THEME_GLOW: Record<string, RGB> = {
  helix: [20, 150, 215],
  ember: [235, 120, 40],
  abyss: [40, 70, 220],
  crimson: [90, 30, 180],
  frost: [200, 225, 255],
  aurora: [120, 90, 255],
  olympus: [255, 220, 140],
  tide: [60, 200, 230],
  underworld: [150, 80, 255],
};

interface Body {
  frame: string;
  x: number;
  y: number;
  scale: number;
  speed: number;
  rot: number;
  spin: number;
  halo: boolean;
  tint: number;
}
interface Flake {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
  layer: number;
  flake: boolean;
}

function starTexture(scene: Phaser.Scene, key: string, n: number, sizes: number[], bright: [number, number], seed: number): void {
  if (scene.textures.exists(key)) return;
  let s = seed;
  const r = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  const tex = scene.textures.createCanvas(key, W, 1280)!;
  const c = tex.getContext();
  const tints: RGB[] = [[1, 1, 1], [0.7, 0.85, 1], [1, 0.9, 0.75], [0.85, 0.75, 1]] as unknown as RGB[];
  for (let i = 0; i < n; i++) {
    const x = Math.floor(r() * W);
    const y = Math.floor(r() * 1280);
    const b = bright[0] + r() * (bright[1] - bright[0]);
    const t = tints[Math.floor(r() * tints.length)];
    const col = `rgb(${b * t[0]},${b * t[1]},${b * t[2]})`;
    const sz = sizes[Math.floor(r() * sizes.length)];
    c.fillStyle = col;
    if (sz <= 1) c.fillRect(x, y, 1.5, 1.5);
    else {
      c.globalAlpha = 0.35;
      c.fillRect(x - sz, y, sz * 2 + 1, 1);
      c.fillRect(x, y - sz, 1, sz * 2 + 1);
      c.globalAlpha = 1;
      c.beginPath();
      c.arc(x + 0.5, y + 0.5, Math.max(1, sz / 2), 0, TAU);
      c.fill();
    }
  }
  tex.refresh();
}

export class Background {
  theme = "";
  prevTheme = "";
  fadeT = 0;
  nebY = 0;
  layers: [string, number, number][] = [];
  bright: { x: number; y: number; c: RGB; ph: number }[] = [];
  bodies: Body[] = [];
  bodyTimer = 2;
  streaks: { x: number; y: number; v: number; len: number }[] = [];
  speed = 1;
  boost = 0;
  time = 0;
  // weather
  snow = 0; // 0..1 snowfall intensity target
  snowNow = 0;
  wind = 0; // px/s sideways
  windT = 0;
  gust = 0;
  whiteout = 0; // 0..1 fog intensity
  flakes: Flake[] = [];
  aurora = 0;

  constructor(private scene: Phaser.Scene, theme = "helix") {
    starTexture(scene, "stars0", 230, [1], [60, 140], 42);
    starTexture(scene, "stars1", 110, [1, 1, 2], [110, 200], 77);
    starTexture(scene, "stars2", 28, [2, 3], [170, 255], 91);
    this.layers = [["stars0", 0, 18], ["stars1", 0, 42], ["stars2", 0, 85]];
    for (let i = 0; i < 12; i++)
      this.bright.push({ x: fxr(0, W), y: fxr(0, H), c: fxpick<RGB>([[200, 220, 255], [255, 230, 200], [220, 200, 255]]), ph: fxr(0, TAU) });
    this.setTheme(theme, true);
    this.addPlanet(true);
  }

  setTheme(theme: string, instant = false): void {
    if (theme === this.theme) return;
    if (!this.scene.textures.exists("bg_" + theme)) theme = this.scene.textures.exists("bg_helix") ? "helix" : theme;
    if (instant || !this.theme) {
      this.theme = theme;
      this.fadeT = 0;
    } else {
      this.prevTheme = this.theme;
      this.theme = theme;
      this.fadeT = 1;
    }
  }

  addPlanet(initial = false): void {
    const size = fxpick([170, 230, 300]);
    const frame = `environment/planets/planet0${Math.floor(Math.random() * 10)}`;
    const fw = texWidth(this.scene, frame);
    this.bodies.push({
      frame, x: fxpick([fxr(-60, 160), fxr(W - 160, W + 60)]), y: initial ? fxr(-80, 380) : -size,
      scale: size / fw, speed: 10 + size * 0.04, rot: 0, spin: 0, halo: true, tint: 0x8c8c8c,
    });
  }

  addDebris(): void {
    const wreck = Math.random() < 0.4;
    const frame = wreck
      ? `environment/station/spaceStation_0${fxpick(["01", "02", "17", "20", "26", "28"])}`
      : `environment/debris/spaceParts_0${fxpick(["01", "05", "10", "20"])}`;
    const k = wreck ? fxr(0.5, 0.85) : fxr(0.5, 1.0);
    this.bodies.push({
      frame, x: fxr(0, W), y: -150, scale: k, speed: wreck ? fxr(30, 50) : fxr(60, 110), rot: fxr(0, TAU),
      spin: (fxr(-15, 15) || 1) * (Math.PI / 180), halo: false, tint: wreck ? 0x5a5a66 : 0x808080,
    });
  }

  update(dt: number): void {
    this.time += dt;
    const mult = this.speed * (1 + this.boost * 3);
    this.nebY = (this.nebY + 10 * mult * dt) % 1280;
    for (const l of this.layers) l[1] = (l[1] + l[2] * mult * dt) % 1280;
    for (const s of this.bright) {
      s.y += 60 * mult * dt;
      if (s.y > H + 12) {
        s.y = -12;
        s.x = fxr(0, W);
      }
    }
    for (const b of this.bodies) {
      b.y += b.speed * mult * dt;
      b.rot += b.spin * dt;
    }
    this.bodies = this.bodies.filter((b) => b.y < H + 420);
    this.bodyTimer -= dt;
    if (this.bodyTimer <= 0) {
      if (Math.random() < 0.3 && !this.bodies.some((b) => b.halo)) this.addPlanet();
      else this.addDebris();
      this.bodyTimer = fxr(6, 12);
    }
    if (this.fadeT > 0) this.fadeT = Math.max(0, this.fadeT - dt * 0.5);
    const rate = 3 + this.boost * 60;
    if (Math.random() < rate * dt) this.streaks.push({ x: fxr(0, W), y: -80, v: fxr(500, 900), len: fxr(40, 120) });
    for (const s of this.streaks) s.y += s.v * mult * dt;
    this.streaks = this.streaks.filter((s) => s.y < H + 150);
    this.boost = Math.max(0, this.boost - dt * 2);
    this.updateWeather(dt, mult);
  }

  private updateWeather(dt: number, mult: number): void {
    this.snowNow += (this.snow - this.snowNow) * Math.min(1, dt * 2);
    this.windT -= dt;
    if (this.windT <= 0) {
      this.windT = fxr(3, 7);
      this.gust = (Math.random() < 0.5 ? -1 : 1) * fxr(40, 160) * (0.3 + this.snowNow);
    }
    this.wind += (this.gust - this.wind) * Math.min(1, dt * 0.7);
    const want = Math.floor(this.snowNow * (lowFx() ? 120 : 260));
    while (this.flakes.length < want) {
      const layer = Math.random() < 0.55 ? 0 : Math.random() < 0.7 ? 1 : 2;
      this.flakes.push({
        x: fxr(-40, W + 40), y: this.flakes.length < want * 0.6 && this.time < 0.1 ? fxr(0, H) : fxr(-60, -10),
        vx: 0, vy: [55, 110, 200][layer] * fxr(0.8, 1.2), size: [3, 6, 11][layer] * fxr(0.7, 1.3),
        phase: fxr(0, TAU), layer, flake: layer === 2 && Math.random() < 0.7,
      });
    }
    if (this.flakes.length > want + 20) this.flakes.length = want;
    for (const f of this.flakes) {
      const wk = [0.5, 0.8, 1.2][f.layer];
      f.x += (this.wind * wk + Math.sin(this.time * 1.5 + f.phase) * 18) * dt;
      f.y += f.vy * mult * dt;
      if (f.y > H + 20 || f.x < -60 || f.x > W + 60) {
        f.y = fxr(-60, -10);
        f.x = fxr(-40, W + 40);
      }
    }
  }

  private nebula(d: Draw, theme: string, alpha: number): void {
    const key = "bg_" + theme;
    if (!this.scene.textures.exists(key)) return;
    const y = this.nebY;
    for (let k = -1; k * 1280 + y < H; k++) {
      const im = d.tex(L.BG, key, W / 2, y + k * 1280 + 640, 1, 0, alpha);
      im.setDisplaySize(W + 2, 1281);
    }
  }

  draw(d: Draw): void {
    d.fullscreen(L.BG, [2, 4, 12], 1);
    if (this.fadeT > 0 && this.prevTheme) {
      this.nebula(d, this.prevTheme, 1);
      this.nebula(d, this.theme, 1 - this.fadeT);
    } else this.nebula(d, this.theme, 1);
    for (const [key, y] of this.layers) {
      for (let k = -1; k * 1280 + y < H; k++) d.tex(L.BG, key, W / 2, y + k * 1280 + 640, 1, 0, 1, 0xffffff, ADD);
    }
    for (const s of this.bright) {
      const k = 0.55 + 0.45 * Math.sin(this.time * 2.2 + s.ph);
      d.glow(L.BG, s.x, s.y, 10, s.c, k);
    }
    const glowC = THEME_GLOW[this.theme] ?? [20, 150, 215];
    for (const b of this.bodies) {
      if (b.halo) d.glow(L.BG2, b.x, b.y, texWidth(this.scene, b.frame) * b.scale * 0.8, glowC, 0.35);
      d.img(L.BG2, b.frame, b.x, b.y, b.scale, b.rot, 1, b.tint);
    }
    if (this.streaks.length) {
      const c = 40 + 80 * Math.min(1, this.boost + 0.3);
      const g = d.g(L.BG2, true);
      g.lineStyle(1, hex([c / 2, c, Math.min(255, c + 20)] as RGB), 1);
      for (const s of this.streaks) g.lineBetween(s.x, s.y, s.x, s.y + s.len);
    }
  }

  /** Weather drawn above the action (snow) — subtle enough not to hide bullets. */
  drawWeather(d: Draw): void {
    if (this.snowNow < 0.01 && this.whiteout < 0.01) return;
    for (const f of this.flakes) {
      const a = [0.35, 0.55, 0.75][f.layer] * Math.min(1, this.snowNow * 2);
      if (f.flake) d.tex(L.WEATHER, "flake", f.x, f.y, f.size / 32, this.time * 0.6 + f.phase, a, 0xeef6ff);
      else d.tex(L.WEATHER, "dot", f.x, f.y, f.size / 16, 0, a, 0xf4f9ff);
    }
    if (Math.abs(this.wind) > 60 && this.snowNow > 0.3) {
      const g = d.g(L.WEATHER);
      g.lineStyle(1, 0xdfefff, 0.18);
      for (let i = 0; i < 10; i++) {
        const y = (i * 137 + this.time * 220) % H;
        const x = (i * 263 + this.time * this.wind * 2) % (W + 200) - 100;
        g.lineBetween(x, y, x + Math.sign(this.wind) * 60, y + 6);
      }
    }
    if (this.whiteout > 0.01) d.fullscreen(L.WEATHER, [225, 238, 255], this.whiteout * 0.55);
  }
}
