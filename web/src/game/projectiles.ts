// Pooled projectiles (player lasers, enemy bullets in several shapes), homing missiles, telegraphed beams.
import { Draw, L, ADD, ATLAS, BulletShape } from "../core/draw";
import { W, H, RGB, hex, TAU, wrapAngle } from "../core/config";
import { fxr } from "../core/rng";
import type { FX } from "./fx";
import { hiVis } from "../core/quality";

export const faceUp = (dx: number, dy: number): number => Math.atan2(dy, dx) + Math.PI / 2;
export const faceDown = (dx: number, dy: number): number => Math.atan2(dy, dx) - Math.PI / 2;

const MARGIN = 60;

export class Bullet {
  x = 0;
  y = 0;
  vx = 0;
  vy = 0;
  dmg = 0;
  r = 0;
  frame = ""; // atlas frame (player) or generated texture key (enemy)
  atlas = true;
  scale = 1;
  glow = 0; // glow radius (0 = none)
  glowC: RGB = [255, 255, 255];
  color: RGB = [255, 255, 255];
  life = 0;
  pierce = 0;
  hits: Set<unknown> | null = null;
  accel = 0;
  turn = 0;
  home = 0;
  rotate = false;
  grazed = false;
  tag: unknown = null;
  alive = false;
  big = false;
  frost = false;
  src: "main" | "form" = "main"; // "main" = the ship's own guns (affected by boss wards)
}

export class BulletPool {
  free: Bullet[] = [];
  active: Bullet[] = [];
  constructor(cap: number) {
    for (let i = 0; i < cap; i++) this.free.push(new Bullet());
  }
  spawn(x: number, y: number, vx: number, vy: number, dmg: number, r: number): Bullet | null {
    const b = this.free.pop();
    if (!b) return null;
    b.x = x;
    b.y = y;
    b.vx = vx;
    b.vy = vy;
    b.dmg = dmg;
    b.r = r;
    b.life = 6;
    b.pierce = 0;
    b.hits = null;
    b.accel = b.turn = b.home = 0;
    b.rotate = false;
    b.grazed = false;
    b.tag = null;
    b.glow = 0;
    b.scale = 1;
    b.atlas = true;
    b.big = false;
    b.frost = false;
    b.src = "main";
    b.alive = true;
    this.active.push(b);
    return b;
  }
  update(dt: number, tx?: number, ty?: number): void {
    const a = this.active;
    let j = 0;
    for (let i = 0; i < a.length; i++) {
      const b = a[i];
      if (!b.alive) {
        this.free.push(b);
        continue;
      }
      if (b.turn) {
        const c = Math.cos(b.turn * dt);
        const s = Math.sin(b.turn * dt);
        const vx = b.vx * c - b.vy * s;
        b.vy = b.vx * s + b.vy * c;
        b.vx = vx;
      }
      if (b.home && tx !== undefined && ty !== undefined) {
        const dx = tx - b.x;
        const dy = ty - b.y;
        const d = Math.hypot(dx, dy) || 1;
        const sp = Math.hypot(b.vx, b.vy);
        b.vx += ((dx / d) * sp - b.vx) * b.home * dt;
        b.vy += ((dy / d) * sp - b.vy) * b.home * dt;
      }
      if (b.accel) {
        const sp = Math.hypot(b.vx, b.vy) || 1;
        if (sp + b.accel * dt > 30) {
          const k = (sp + b.accel * dt) / sp;
          b.vx *= k;
          b.vy *= k;
        }
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      if (b.life <= 0 || b.x < -MARGIN || b.x > W + MARGIN || b.y < -MARGIN || b.y > H + MARGIN) {
        b.alive = false;
        this.free.push(b);
        continue;
      }
      a[j++] = b;
    }
    a.length = j;
  }
  clear(): void {
    for (const b of this.active) {
      b.alive = false;
      this.free.push(b);
    }
    this.active.length = 0;
  }
  drawPlayer(d: Draw, ox: number, oy: number): void {
    for (const b of this.active) {
      if (b.glow) d.glow(L.PSHOT, b.x + ox, b.y + oy, b.glow, b.glowC, 0.7);
      d.img(L.PSHOT, b.frame, b.x + ox, b.y + oy, b.scale, faceUp(b.vx, b.vy));
    }
  }
  drawEnemy(d: Draw, ox: number, oy: number): void {
    if (hiVis()) for (const b of this.active) d.tex(L.ESHOT, "hv_back", b.x + ox, b.y + oy, Math.max(0.45, (b.r * 3.2) / 64));
    for (const b of this.active) {
      const rot = b.rotate ? Math.atan2(b.vy, b.vx) : 0;
      d.img(L.ESHOT, b.frame, b.x + ox, b.y + oy, b.scale, rot, 1, 0xffffff, ADD, b.frame);
    }
  }
}

export interface Target {
  x: number;
  y: number;
  alive: boolean;
  ghost?: boolean;
}

export class Missile {
  speed = 260;
  life = 3.5;
  alive = true;
  target: Target | null = null;
  r = 10;
  arm = 0.15;
  constructor(public x: number, public y: number, public angle: number, public frame: string, public dmg = 40,
    public scale = 0.7) {}

  update(dt: number, targets: Target[], fx: FX): void {
    this.life -= dt;
    this.arm -= dt;
    if (this.life <= 0) {
      this.alive = false;
      fx.explode(this.x, this.y, 40, [255, 160, 60], "simple", false);
      return;
    }
    if (!this.target || !this.target.alive) {
      let best: Target | null = null;
      let bd = 1e12;
      for (const e of targets) {
        if (!e.alive || e.y < -20 || e.ghost) continue;
        const dd = (e.x - this.x) ** 2 + (e.y - this.y) ** 2;
        if (dd < bd) {
          best = e;
          bd = dd;
        }
      }
      this.target = best;
    }
    if (this.target && this.arm <= 0) {
      const want = Math.atan2(this.target.y - this.y, this.target.x - this.x);
      const diff = wrapAngle(want - this.angle);
      this.angle += Math.max(-6 * dt, Math.min(6 * dt, diff));
    }
    this.speed = Math.min(720, this.speed + 900 * dt);
    this.x += Math.cos(this.angle) * this.speed * dt;
    this.y += Math.sin(this.angle) * this.speed * dt;
    const bx = this.x - Math.cos(this.angle) * 14;
    const by = this.y - Math.sin(this.angle) * 14;
    fx.particles.emit(bx, by, fxr(-20, 20), fxr(-20, 20), 0.25, 14, 4, [255, 140, 50], "dot", 2);
    if (Math.random() < 0.5) fx.particles.emit(bx, by, 0, 0, 0.5, 6, 16, [70, 60, 80], "smoke", 1);
    if (this.x < -100 || this.x > W + 100 || this.y < -100 || this.y > H + 100) this.alive = false;
  }

  draw(d: Draw, ox: number, oy: number): void {
    d.glow(L.PSHOT, this.x + ox, this.y + oy, 18, [255, 120, 40], 0.8);
    d.img(L.PSHOT, this.frame, this.x + ox, this.y + oy, this.scale, faceUp(Math.cos(this.angle), Math.sin(this.angle)));
  }
}

/** A telegraphed laser beam. Warm-up shows a thin flickering line; then it fires for `dur` seconds. */
export class Beam {
  t = 0;
  alive = true;
  style: "beam" | "bolt" = "beam";
  cued = false; // charge-up sound played
  constructor(
    public x: number, public y: number, public angle: number, public warm = 1.0, public dur = 1.5,
    public width = 26, public color: RGB = [255, 60, 120], public length = 2000, public dmg = 30,
    public spin = 0, public follow: (() => [number, number]) | null = null,
  ) {}
  get active(): boolean {
    return this.t >= this.warm && this.t < this.warm + this.dur;
  }
  update(dt: number): void {
    this.t += dt;
    if (this.follow) [this.x, this.y] = this.follow();
    if (this.t >= this.warm) this.angle += this.spin * dt;
    if (this.t > this.warm + this.dur) this.alive = false;
  }
  hits(px: number, py: number, pr: number): boolean {
    if (!this.active) return false;
    const dx = Math.cos(this.angle);
    const dy = Math.sin(this.angle);
    const rx = px - this.x;
    const ry = py - this.y;
    const t = rx * dx + ry * dy;
    if (t < 0 || t > this.length) return false;
    return Math.abs(rx * dy - ry * dx) < this.width * 0.4 + pr;
  }
  draw(d: Draw, ox: number, oy: number, time: number): void {
    const x0 = this.x + ox;
    const y0 = this.y + oy;
    const x1 = x0 + Math.cos(this.angle) * this.length;
    const y1 = y0 + Math.sin(this.angle) * this.length;
    const c = this.color;
    if (this.t < this.warm) {
      const k = this.t / this.warm;
      const on = Math.floor(time * 20) % 2 === 0 || k > 0.7;
      const col: RGB = on ? [Math.min(255, c[0] / 2 + 60), c[1] / 3, c[2] / 3] : [c[0] / 3, 0, c[2] / 4];
      d.line(L.BEAM, x0, y0, x1, y1, 1 + k * 3, col, 0.9);
      d.glow(L.BEAM, x0, y0, 14 + 22 * k, c, 0.9);
      return;
    }
    const k = this.t - this.warm;
    const fade = Math.min(1, k * 8, (this.warm + this.dur - this.t) * 6);
    if (this.style === "bolt") {
      // crackling lightning instead of a straight laser
      boltLine(d, x0, y0, x1, y1, this.color, Math.max(2, this.width * 0.35 * fade));
      d.glow(L.BEAM, x0, y0, 30 + this.width, this.color, fade);
      return;
    }
    const w = Math.max(2, this.width * fade * (1 + 0.12 * Math.sin(time * 50)));
    d.line(L.BEAM, x0, y0, x1, y1, w * 2 + 20, [c[0] / 3, c[1] / 3, c[2] / 3], 0.9, true);
    d.line(L.BEAM, x0, y0, x1, y1, w, c, 1, true);
    d.line(L.BEAM, x0, y0, x1, y1, Math.max(1, w / 2), [255, 255, 255], 1);
    d.glow(L.BEAM, x0, y0, 30 + w, c, 1);
  }
}

/** Jagged lightning polyline (re-randomised each frame). */
export function boltLine(d: Draw, x0: number, y0: number, x1: number, y1: number, color: RGB, w: number): void {
  const n = Math.max(4, Math.floor(Math.hypot(x1 - x0, y1 - y0) / 30));
  const nx = -(y1 - y0);
  const ny = x1 - x0;
  const len = Math.hypot(nx, ny) || 1;
  const pts: number[] = [x0, y0];
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const off = (Math.random() - 0.5) * (26 + w * 4);
    pts.push(x0 + (x1 - x0) * t + (nx / len) * off, y0 + (y1 - y0) * t + (ny / len) * off);
  }
  pts.push(x1, y1);
  const passes: [boolean, number, number, number][] = [[true, w * 4, hex(color), 0.3], [true, w * 2, hex(color), 0.85], [false, Math.max(1, w * 0.6), 0xffffff, 1]];
  for (const [add, width, c, a] of passes) {
    const g = add ? d.g(L.BEAM, true) : d.gTop(L.BEAM);
    g.lineStyle(width, c, a);
    g.beginPath();
    g.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
    g.strokePath();
  }
}

export { ATLAS, TAU, hex };
export type { BulletShape };
