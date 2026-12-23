// Visual effects: pooled particles, sprite explosions, shockwave rings, floating text, shake, flash.
import Phaser from "phaser";
import { Draw, L, ADD, ATLAS } from "../core/draw";
import { RGB, hex, W, H, TAU } from "../core/config";
import { fxr } from "../core/rng";
import { skipParticle, flashScale, shakeScale } from "../core/quality";

export const PTEX: Record<string, string> = {
  dot: "effects/particles/circle_05",
  flare: "effects/particles/flare_01",
  spark: "effects/particles/star_06",
  star: "effects/particles/star_07",
  smoke: "effects/particles/smoke_04",
  trace: "effects/particles/trace_01",
  magic: "effects/particles/magic_04",
  light: "effects/particles/light_03",
  twirl: "effects/particles/twirl_02",
  flake: "flake",
};

class Particle {
  x = 0;
  y = 0;
  vx = 0;
  vy = 0;
  life = 0;
  max = 1;
  s0 = 0;
  s1 = 0;
  r = 0;
  g = 0;
  b = 0;
  tex = "";
  inv = 1; // 1 / texture width
  drag = 0;
  grav = 0;
  rot = 0;
  spin = 0;
  normal = false;
}

const frameW = new Map<string, number>();
/** Give an alias frame name the width of its source (hitbox / layout sizes). */
export function setFrameW(name: string, w: number): void {
  frameW.set(name, w);
}
export function texWidth(scene: Phaser.Scene, name: string): number {
  let w = frameW.get(name);
  if (w === undefined) {
    if (scene.textures.exists(name)) w = scene.textures.get(name).getSourceImage().width as number;
    else w = scene.textures.getFrame(ATLAS, name)?.width ?? 64;
    frameW.set(name, w);
  }
  return w;
}

export class ParticlePool {
  free: Particle[] = [];
  active: Particle[] = [];
  constructor(private scene: Phaser.Scene, cap = 1400) {
    for (let i = 0; i < cap; i++) this.free.push(new Particle());
  }
  emit(
    x: number, y: number, vx: number, vy: number, life: number, s0: number, s1: number, color: RGB, tex = "dot",
    drag = 0, grav = 0, spin = 0, normal = false,
  ): Particle | null {
    if (skipParticle()) return null;
    const p = this.free.pop();
    if (!p) return null;
    p.x = x;
    p.y = y;
    p.vx = vx;
    p.vy = vy;
    p.life = p.max = life;
    p.s0 = s0;
    p.s1 = s1;
    p.r = color[0];
    p.g = color[1];
    p.b = color[2];
    p.tex = PTEX[tex] ?? tex;
    p.inv = 1 / texWidth(this.scene, p.tex);
    p.drag = drag;
    p.grav = grav;
    p.rot = spin ? Math.random() * TAU : 0;
    p.spin = spin;
    p.normal = normal;
    this.active.push(p);
    return p;
  }
  update(dt: number): void {
    const a = this.active;
    let j = 0;
    for (let i = 0; i < a.length; i++) {
      const p = a[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.free.push(p);
        continue;
      }
      if (p.drag) {
        const k = Math.max(0, 1 - p.drag * dt);
        p.vx *= k;
        p.vy *= k;
      }
      p.vy += p.grav * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.spin * dt;
      a[j++] = p;
    }
    a.length = j;
  }
  draw(d: Draw, ox: number, oy: number): void {
    for (const p of this.active) {
      const t = p.life / p.max;
      const size = p.s1 + (p.s0 - p.s1) * t;
      if (size < 2) continue;
      const f = t < 0.6 ? t / 0.6 : 1;
      if (p.normal) {
        // alpha-blended (snow, smoke on bright backgrounds)
        d.img(L.FX, p.tex, p.x + ox, p.y + oy, size * p.inv, p.rot, f, (p.r << 16) | (p.g << 8) | p.b, 0,
          p.tex === "flake" ? "flake" : ATLAS);
      } else {
        const c = ((p.r * f) << 16) | ((p.g * f) << 8) | (p.b * f);
        d.img(L.FXADD, p.tex, p.x + ox, p.y + oy, size * p.inv, p.rot, 1, c, ADD, p.tex === "flake" ? "flake" : ATLAS);
      }
    }
  }
  clear(): void {
    this.free.push(...this.active);
    this.active.length = 0;
  }
}

interface Explosion {
  x: number;
  y: number;
  kind: string;
  size: number;
  t: number;
  dur: number;
  rot: number;
}
interface Ring {
  x: number;
  y: number;
  r0: number;
  r1: number;
  t: number;
  dur: number;
  color: RGB;
  width: number;
}
interface FloatText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: RGB;
  t: number;
  dur: number;
  size: number;
}

export class FX {
  particles: ParticlePool;
  explosions: Explosion[] = [];
  rings: Ring[] = [];
  texts: FloatText[] = [];
  trauma = 0;
  shakeEnabled = true;
  flash = 0;
  flashColor: RGB = [255, 255, 255];
  hurt = 0;
  time = 0;
  constructor(public scene: Phaser.Scene) {
    this.particles = new ParticlePool(scene);
  }

  shake(amount: number): void {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  burst(
    x: number, y: number, color: RGB, n = 12, speed = 220, life = 0.5, size = 14, tex = "dot", drag = 2.5,
    spread = TAU, angle = 0,
  ): void {
    for (let i = 0; i < n; i++) {
      const a = angle + fxr(-spread / 2, spread / 2);
      const s = speed * fxr(0.3, 1);
      this.particles.emit(x, y, Math.cos(a) * s, Math.sin(a) * s, life * fxr(0.6, 1.2), size * fxr(0.6, 1.3), 0, color,
        tex, drag);
    }
  }

  sparks(x: number, y: number, color: RGB, n = 6, speed = 300, angle?: number): void {
    if (angle === undefined) this.burst(x, y, color, n, speed, 0.25, 10, "dot", 4);
    else this.burst(x, y, color, n, speed, 0.25, 10, "dot", 4, 1.2, angle);
  }

  explode(x: number, y: number, size = 80, color: RGB = [255, 150, 60], kind = "regular", debris = true): void {
    this.explosions.push({ x, y, kind, size, t: 0, dur: 0.55 + size / 600, rot: fxr(0, TAU) });
    const e = this.particles;
    const n = Math.floor(8 + size / 7);
    const k = Math.sqrt(size / 80);
    for (let i = 0; i < n; i++) {
      const a = fxr(0, TAU);
      const s = fxr(60, 260) * k;
      e.emit(x, y, Math.cos(a) * s, Math.sin(a) * s, fxr(0.3, 0.8), (fxr(8, 20) * size) / 80, 0, color, "dot", 3);
    }
    e.emit(x, y, 0, 0, 0.35, size * 2.2, size * 0.5, color, "light", 0);
    e.emit(x, y, 0, 0, 0.18, size * 1.4, size * 2.0, [255, 255, 255], "flare", 0);
    if (debris) {
      for (let i = 0; i < n / 2; i++) {
        const a = fxr(0, TAU);
        const s = fxr(200, 520);
        e.emit(x, y, Math.cos(a) * s, Math.sin(a) * s, fxr(0.2, 0.5), 12, 2, [255, 230, 180], "spark", 2);
      }
      for (let i = 0; i < 3 + n / 6; i++) {
        const a = fxr(0, TAU);
        const s = fxr(20, 70);
        e.emit(x, y, Math.cos(a) * s, Math.sin(a) * s, fxr(0.8, 1.4), size * 0.4, size * 0.9, [60, 45, 70], "smoke",
          1.5);
      }
    }
    this.ring(x, y, size * 0.2, size * 1.2, 0.35, color, 3);
  }

  ring(x: number, y: number, r0: number, r1: number, dur: number, color: RGB, width = 3): void {
    if (this.rings.length > 60) this.rings.shift();
    this.rings.push({ x, y, r0, r1, t: 0, dur, color, width });
  }

  text(x: number, y: number, text: string, color: RGB = [255, 255, 255], size = 18, dur = 0.8, vy = -60): void {
    if (this.texts.length > 70) this.texts.shift();
    this.texts.push({ x, y, vy, text, color, t: 0, dur, size });
  }

  doFlash(amount = 0.6, color: RGB = [255, 255, 255]): void {
    this.flash = Math.max(this.flash, amount * flashScale());
    this.flashColor = color;
  }

  update(dt: number): void {
    this.time += dt;
    this.particles.update(dt);
    for (const e of this.explosions) e.t += dt;
    this.explosions = this.explosions.filter((e) => e.t < e.dur);
    for (const r of this.rings) r.t += dt;
    this.rings = this.rings.filter((r) => r.t < r.dur);
    for (const t of this.texts) {
      t.t += dt;
      t.y += t.vy * dt;
      t.vy *= Math.max(0, 1 - 3 * dt);
    }
    this.texts = this.texts.filter((t) => t.t < t.dur);
    this.trauma = Math.max(0, this.trauma - dt * 1.6);
    this.flash = Math.max(0, this.flash - dt * 2.5);
    this.hurt = Math.max(0, this.hurt - dt * 2.0);
  }

  offset(): [number, number] {
    if (!this.shakeEnabled || this.trauma <= 0) return [0, 0];
    const s = this.trauma * this.trauma * 20 * shakeScale();
    const t = this.time * 40;
    return [(Math.sin(t * 1.3) + fxr(-0.5, 0.5)) * s, (Math.cos(t * 1.7) + fxr(-0.5, 0.5)) * s];
  }

  drawUnder(d: Draw, ox: number, oy: number): void {
    for (const e of this.explosions) {
      const k = e.t / e.dur;
      const idx = Math.min(8, Math.floor(k * 9));
      const name = `effects/explosions/${e.kind}Explosion0${idx}`;
      d.img(L.FX, name, e.x + ox, e.y + oy, e.size / texWidth(this.scene, name), e.rot);
    }
  }

  drawOver(d: Draw, ox: number, oy: number): void {
    this.particles.draw(d, ox, oy);
    for (const r of this.rings) {
      const k = r.t / r.dur;
      const rad = r.r0 + (r.r1 - r.r0) * (1 - Math.pow(1 - k, 3));
      const f = 1 - k;
      d.circle(L.FXADD, r.x + ox, r.y + oy, rad, Math.max(1, r.width * (1 + f)), r.color, f, true);
    }
    for (const t of this.texts) {
      const k = t.t / t.dur;
      const a = k > 0.6 ? 1 - (k - 0.6) / 0.4 : 1;
      const pop = 1 + Math.max(0, 0.3 - t.t) * 1.5;
      const size = t.size * pop;
      d.text(L.FXADD, t.text, t.x + ox + 2, t.y + oy + 2, size, [0, 0, 0], 0.5, 0.5, a * 0.7);
      d.text(L.FXADD, t.text, t.x + ox, t.y + oy, size, t.color, 0.5, 0.5, a);
    }
  }

  drawScreen(d: Draw): void {
    if (this.flash > 0) d.fullscreen(L.VIGNETTE, this.flashColor, Math.min(flashScale() < 1 ? 0.2 : 0.75, this.flash * 0.75));
    if (this.hurt > 0) d.tex(L.VIGNETTE, "hurt", W / 2, H / 2, W / 360, 0, Math.min(1, this.hurt) * 0.8)
      .setDisplaySize(W + 20, H + 20);
  }

  clear(): void {
    this.particles.clear();
    this.explosions = [];
    this.rings = [];
    this.texts = [];
    this.trauma = this.flash = this.hurt = 0;
  }
}

export { hex };
