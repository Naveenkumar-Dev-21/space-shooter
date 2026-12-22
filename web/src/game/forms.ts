// STOLEN FORMS: each defeated boss drops a core; absorbing it grafts one of the boss's abilities onto the ship
// for the rest of the run. Re-defeating a boss levels its form (max 3). Every form also reacts to the ship's
// combat mode (mode synergy): STRIKE JET makes it aggressive, BULWARK makes it protective.
import { Draw, L } from "../core/draw";
import { W, H, RGB, GOLD, TAU } from "../core/config";
import { fxr } from "../core/rng";
import { Missile } from "./projectiles";
import type { Player } from "./player";

const MAX_LEVEL = 3;

export abstract class Form {
  abstract key: string;
  abstract name: string;
  abstract desc: string;
  abstract color: RGB;
  abstract icon: string;
  strikeNote = "";
  bulwarkNote = "";
  level = 1;
  t = 0;
  constructor(public p: Player) {}
  get w() {
    return this.p.world;
  }
  get mode(): string {
    return this.p.tf.titan ? "titan" : this.p.tf.mode;
  }
  levelUp(): void {
    this.level = Math.min(MAX_LEVEL, this.level + 1);
  }
  update(dt: number): void {
    this.t += dt;
  }
  drawUnder(_d: Draw, _ox: number, _oy: number): void {}
  drawOver(_d: Draw, _ox: number, _oy: number): void {}
  onDash(_x: number, _y: number): void {}
  onBomb(_x: number, _y: number): void {}
  onKill(_x: number, _y: number, _boss: boolean): void {}
  onRespawn(): void {}
  nearest(x: number, y: number, maxD = 900): [number, number] | null {
    let best: [number, number] | null = null;
    let bd = maxD * maxD;
    for (const h of this.w.hittables()) {
      if (h.y > y + 40) continue;
      const d = (h.x - x) ** 2 + (h.y - y) ** 2;
      if (d < bd) {
        best = [h.x, h.y];
        bd = d;
      }
    }
    return best;
  }
  contact(x: number, y: number, r: number, dmg: number): boolean {
    let hit = false;
    for (const h of this.w.hittables()) {
      if ((h.x - x) ** 2 + (h.y - y) ** 2 < (h.r + r) ** 2) {
        h.hit(dmg, x, y);
        hit = true;
      }
    }
    return hit;
  }
  block(x: number, y: number, r: number, color: RGB, limit = 99): number {
    let n = 0;
    for (const b of this.w.ebullets.active) {
      if (b.alive && (b.x - x) ** 2 + (b.y - y) ** 2 < (r + b.r) ** 2) {
        b.alive = false;
        n++;
        this.w.fx.sparks(b.x, b.y, color, 3, 180);
        if (n >= limit) break;
      }
    }
    return n;
  }
  laser(x: number, y: number, a: number, speed: number, dmg: number, frame: string, glowC: RGB): void {
    const b = this.p.shoot(frame, 0.6, x, y, a, speed, dmg * this.p.mods.dmg, 8, [glowC, 12]);
    if (b) b.src = "form";
  }
}

class TurretPods extends Form {
  key = "dreadnought";
  name = "TURRET PODS";
  desc = "Twin side turrets auto-aim at the nearest enemy";
  strikeNote = "Strike: rapid focused fire";
  bulwarkNote = "Bulwark: 3-way spread";
  color: RGB = [255, 120, 70];
  icon = "bosses/spaceShips_005";
  cool = 0;
  side = 1;
  pods(): [number, number][] {
    const s = this.mode === "titan" ? 60 : 38;
    return [[this.p.x - s, this.p.y + 8], [this.p.x + s, this.p.y + 8]];
  }
  update(dt: number): void {
    super.update(dt);
    this.cool -= dt;
    if (this.cool > 0) return;
    const m = this.mode;
    this.cool = (0.36 - 0.06 * this.level) * (m === "strike" ? 0.6 : 1);
    this.side = -this.side;
    const [x, y] = this.pods()[this.side < 0 ? 0 : 1];
    const dmg = 7 + 3 * this.level;
    if (m === "strike") {
      this.laser(x, y - 8, -Math.PI / 2, 1100, dmg, "projectiles/laserRed01", [255, 120, 60]);
      return;
    }
    const tgt = this.nearest(x, y);
    const a = tgt ? Math.atan2(tgt[1] - y, tgt[0] - x) : -Math.PI / 2;
    const angles = m === "bulwark" ? [a - 0.25, a, a + 0.25] : [a];
    for (const aa of angles) this.laser(x, y - 8, aa, 950, dmg * (m === "bulwark" ? 0.7 : 1), "projectiles/laserRed01", [255, 120, 60]);
  }
  drawUnder(d: Draw, ox: number, oy: number): void {
    for (const [x, y] of this.pods()) {
      d.glow(L.PLAYER, x + ox, y + oy, 18, this.color, 0.5);
      d.img(L.PLAYER, "bosses/parts/spaceParts_046", x + ox, y + oy, 0.27, Math.PI, 1, 0xffb08c);
    }
  }
}

class TwinDrone extends Form {
  key = "gemini";
  name = "TWIN DRONE";
  desc = "A mirrored drone copies your moves and fires";
  strikeNote = "Strike: flies as your wingman";
  bulwarkNote = "Bulwark: guards the front, blocks bullets";
  color: RGB = [255, 190, 60];
  icon = "bosses/parts/spaceShips_009";
  x: number;
  y: number;
  cool = 0;
  constructor(p: Player) {
    super(p);
    this.x = W - p.x;
    this.y = p.y;
  }
  target(): [number, number] {
    const p = this.p;
    const m = this.mode;
    if (m === "strike") return [p.x + (p.x < W / 2 ? 70 : -70), p.y + 20];
    if (m === "bulwark") return [p.x, p.y - 90];
    let tx = W - p.x;
    if (Math.abs(tx - p.x) < 90) tx = p.x + (p.x < W / 2 ? 90 : -90);
    return [tx, p.y];
  }
  update(dt: number): void {
    super.update(dt);
    const [tx, ty] = this.target();
    this.x += (tx - this.x) * Math.min(1, 9 * dt);
    this.y += (ty - this.y) * Math.min(1, 9 * dt);
    if (this.mode === "bulwark") this.block(this.x, this.y, 30, this.color);
    this.cool -= dt;
    if (this.cool <= 0) {
      this.cool = 0.16;
      const dmg = 4 + 2 * this.level;
      const offs = this.level < 3 ? [-6, 6] : [-10, 0, 10];
      for (const dx of offs) this.laser(this.x + dx, this.y - 20, -Math.PI / 2, 1100, dmg, "projectiles/laserBlue07", [255, 200, 80]);
    }
  }
  onRespawn(): void {
    [this.x, this.y] = this.target();
  }
  drawUnder(d: Draw, ox: number, oy: number): void {
    const x = this.x + ox;
    const y = this.y + oy;
    const k = 0.5 + 0.5 * Math.sin(this.t * 9);
    d.line(L.PLAYER, this.p.x + ox, this.p.y + oy, x, y, 1, [90 + 60 * k, 80, 30], 0.8);
    d.glow(L.PLAYER, x, y, 30, this.color, 0.45);
    d.img(L.PLAYER, "bosses/parts/spaceShips_009", x, y, 0.22, Math.PI, 1, 0xffd27a);
    if (this.mode === "bulwark") d.circle(L.PLAYER, x, y, 30, 2, this.color, 0.6, true);
  }
}

class ShieldPods extends Form {
  key = "citadel";
  name = "SHIELD PODS";
  desc = "Orbiting pods absorb enemy bullets, then recharge";
  strikeNote = "Strike: tight orbit, fast recharge";
  bulwarkNote = "Bulwark: +2 pods, wide orbit";
  color: RGB = [90, 180, 255];
  icon = "bosses/spaceStation_026";
  charge: number[] = [];
  constructor(p: Player) {
    super(p);
    this.sync();
  }
  cap(): number {
    return 5 + this.level;
  }
  count(): number {
    return 1 + this.level + (this.mode === "bulwark" ? 2 : 0);
  }
  sync(): void {
    while (this.charge.length < 6) this.charge.push(this.cap());
  }
  levelUp(): void {
    super.levelUp();
    this.sync();
  }
  pods(): [number, number][] {
    const n = this.count();
    const m = this.mode;
    const rx = m === "strike" ? 42 : m === "bulwark" ? 74 : 56;
    const ry = m === "strike" ? 34 : m === "bulwark" ? 62 : 46;
    const out: [number, number][] = [];
    for (let i = 0; i < n; i++) {
      const a = this.t * 3 + (i * TAU) / n;
      out.push([this.p.x + Math.cos(a) * rx, this.p.y + Math.sin(a) * ry]);
    }
    return out;
  }
  update(dt: number): void {
    super.update(dt);
    const fast = this.mode === "strike" ? 2 : 1;
    this.pods().forEach(([x, y], i) => {
      if (this.charge[i] >= 1) {
        const got = this.block(x, y, 15, this.color, Math.floor(this.charge[i]));
        if (got) {
          this.charge[i] -= got;
          if (this.charge[i] < 1) {
            this.w.fx.ring(x, y, 4, 40, 0.3, this.color, 2);
            this.charge[i] = -2.5;
          }
        }
      } else {
        this.charge[i] += dt * fast;
        if (this.charge[i] >= 1) this.charge[i] = this.cap();
      }
    });
  }
  drawUnder(d: Draw, ox: number, oy: number): void {
    this.pods().forEach(([x, y], i) => {
      const on = this.charge[i] >= 1;
      if (on) d.glow(L.PLAYER, x + ox, y + oy, 20, this.color, 0.6);
      d.img(L.PLAYER, "bosses/spaceStation_006", x + ox, y + oy, 0.32, 0, on ? 1 : 0.3);
    });
  }
}

class SerpentTail extends Form {
  key = "leviathan";
  name = "SERPENT TAIL";
  desc = "A trailing tail blocks bullets and burns enemies";
  strikeNote = "Strike: whip strikes deal double";
  bulwarkNote = "Bulwark: longer tail";
  color: RGB = [90, 240, 150];
  icon = "bosses/parts/spaceShips_004";
  segs: [number, number][] = [];
  tick = 0;
  constructor(p: Player) {
    super(p);
    this.sync();
  }
  sync(): void {
    const n = 3 + 2 * this.level + (this.mode === "bulwark" ? 3 : 0);
    while (this.segs.length < n) {
      const last = this.segs[this.segs.length - 1] ?? [this.p.x, this.p.y + 30];
      this.segs.push([last[0], last[1] + 18]);
    }
    if (this.segs.length > n) this.segs.length = n;
  }
  levelUp(): void {
    super.levelUp();
    this.sync();
  }
  onRespawn(): void {
    this.segs.forEach((s, i) => {
      s[0] = this.p.x;
      s[1] = this.p.y + 30 + 18 * i;
    });
  }
  update(dt: number): void {
    super.update(dt);
    this.sync();
    let px = this.p.x;
    let py = this.p.y + 24;
    for (const s of this.segs) {
      s[1] += 50 * dt;
      s[0] += Math.sin(this.t * 4 + s[1] * 0.05) * 20 * dt;
      const dx = s[0] - px;
      const dy = s[1] - py;
      const d = Math.hypot(dx, dy) || 1;
      if (d > 18) {
        s[0] = px + (dx / d) * 18;
        s[1] = py + (dy / d) * 18;
      }
      px = s[0];
      py = s[1];
    }
    for (const s of this.segs) this.block(s[0], s[1], 10, this.color);
    this.tick -= dt;
    if (this.tick <= 0) {
      this.tick = 0.12;
      const dmg = (4 + 3 * this.level) * (this.mode === "strike" ? 2 : 1);
      for (let i = 0; i < this.segs.length; i += 2) this.contact(this.segs[i][0], this.segs[i][1], 12, dmg);
    }
  }
  drawUnder(d: Draw, ox: number, oy: number): void {
    for (let i = this.segs.length - 1; i >= 0; i--) {
      const [x, y] = this.segs[i];
      d.glow(L.PLAYER, x + ox, y + oy, 16, this.color, 0.4);
      d.img(L.PLAYER, "bosses/parts/spaceBuilding_009", x + ox, y + oy, 0.22, 0, 1, 0x9cffc4);
    }
  }
}

class HoloDecoy extends Form {
  key = "mirage";
  name = "HOLO DECOY";
  desc = "Dashing leaves a hologram that keeps firing";
  strikeNote = "Strike: decoys fire twice as fast";
  bulwarkNote = "Bulwark: decoys last longer and block";
  color: RGB = [80, 240, 220];
  icon = "bosses/parts/spaceShips_003";
  decoys: [number, number, number, number][] = [];
  onDash(x: number, y: number): void {
    const life = 2 + 0.6 * this.level + (this.mode === "bulwark" ? 2 : 0);
    this.decoys.push([x, y, life, 0]);
    this.decoys = this.decoys.slice(-this.level);
    this.w.fx.ring(x, y, 6, 60, 0.3, this.color, 2);
  }
  update(dt: number): void {
    super.update(dt);
    for (const dd of this.decoys) {
      dd[2] -= dt;
      dd[3] -= dt;
      if (this.mode === "bulwark") this.block(dd[0], dd[1], 26, this.color);
      if (dd[3] <= 0) {
        dd[3] = this.mode === "strike" ? 0.1 : 0.2;
        const tgt = this.nearest(dd[0], dd[1]);
        const a = tgt ? Math.atan2(tgt[1] - dd[1], tgt[0] - dd[0]) : -Math.PI / 2;
        for (const s of [-0.08, 0.08]) this.laser(dd[0], dd[1] - 18, a + s, 1000, 6 + 2 * this.level, "projectiles/laserBlue01", this.color);
      }
    }
    this.decoys = this.decoys.filter((dd) => dd[2] > 0);
  }
  drawUnder(d: Draw, ox: number, oy: number): void {
    for (const [x, y, life] of this.decoys) {
      const a = Math.min(1, life) * (0.45 + 0.25 * Math.sin(this.t * 20));
      d.flash(L.PLAYER, this.p.frame, x + ox + (Math.random() < 0.1 ? fxr(-3, 3) : 0), y + oy, 0.7, 0, a, 0x50f0dc);
      d.glow(L.PLAYER, x + ox, y + oy, 30, this.color, 0.3);
    }
  }
}

class Brood extends Form {
  key = "hivequeen";
  name = "BROOD";
  desc = "Periodically launches mini homing missiles";
  strikeNote = "Strike: faster launches";
  bulwarkNote = "Bulwark: drones intercept bullets";
  color: RGB = [200, 90, 255];
  icon = "bosses/spaceShips_002";
  cool = 1.5;
  update(dt: number): void {
    super.update(dt);
    if (this.mode === "bulwark") for (const [x, y] of this.drones()) this.block(x, y, 12, this.color, 1);
    this.cool -= dt * (this.mode === "strike" ? 1.6 : 1);
    if (this.cool <= 0 && this.w.hasTargets()) {
      this.cool = 2.6 - 0.4 * this.level;
      const p = this.p;
      for (let i = 0; i < 1 + this.level; i++) {
        const a = -Math.PI / 2 + (i - this.level / 2) * 0.7;
        const m = new Missile(p.x, p.y - 10, a, "projectiles/spaceMissiles_001", (14 + 5 * this.level) * p.mods.missileDmg, 0.45);
        m.speed = 320;
        this.w.missiles.push(m);
      }
      this.w.audio.play("missile", 0.35);
    }
  }
  drones(): [number, number][] {
    const n = 1 + this.level;
    const r = this.mode === "bulwark" ? 48 : 34;
    const out: [number, number][] = [];
    for (let i = 0; i < n; i++) {
      const a = this.t * 4 + (i * TAU) / n;
      out.push([this.p.x + Math.cos(a) * r, this.p.y + Math.sin(a) * r * 0.6 + 10]);
    }
    return out;
  }
  drawUnder(d: Draw, ox: number, oy: number): void {
    for (const [x, y] of this.drones()) d.img(L.PLAYER, "enemies/ufoRed", x + ox, y + oy, 0.2, this.t * 6, 1, 0xd88cff);
  }
}

class BladeWings extends Form {
  key = "ares";
  name = "BLADE WINGS";
  desc = "Blades orbit your ship, cutting enemies and bullets";
  strikeNote = "Strike: blades spin out front";
  bulwarkNote = "Bulwark: wide blade wall";
  color: RGB = [255, 80, 90];
  icon = "bosses/parts/spaceShips_006";
  tick = 0;
  blades(): [number, number, number][] {
    const n = 1 + this.level;
    const m = this.mode;
    const r = m === "bulwark" ? 86 : 64;
    const cy = m === "strike" ? this.p.y - 70 : this.p.y;
    const ry = m === "strike" ? 0.45 : 0.8;
    const out: [number, number, number][] = [];
    for (let i = 0; i < n; i++) {
      const a = this.t * (m === "strike" ? 7 : 4.5) + (i * TAU) / n;
      out.push([this.p.x + Math.cos(a) * r, cy + Math.sin(a) * r * ry, i]);
    }
    return out;
  }
  update(dt: number): void {
    super.update(dt);
    const bl = this.blades();
    for (const [x, y] of bl) this.block(x, y, this.mode === "bulwark" ? 18 : 14, this.color);
    this.tick -= dt;
    if (this.tick <= 0) {
      this.tick = 0.1;
      const dmg = (5 + 3 * this.level) * (this.mode === "strike" ? 1.6 : 1);
      for (const [x, y] of bl) if (this.contact(x, y, 16, dmg)) this.w.fx.sparks(x, y, this.color, 2, 200);
    }
  }
  drawUnder(d: Draw, ox: number, oy: number): void {
    for (const [x, y, i] of this.blades()) {
      d.glow(L.PLAYER, x + ox, y + oy, 20, this.color, 0.35);
      d.img(L.PLAYER, "bosses/parts/spaceParts_098", x + ox, y + oy, 0.22, this.t * 12 + i * 2, 1);
    }
  }
}

class Singularity extends Form {
  key = "omega";
  name = "SINGULARITY";
  desc = "Bombs also open a black hole that swallows bullets (+1 bomb)";
  strikeNote = "Strike: hole opens far ahead";
  bulwarkNote = "Bulwark: stronger pull, wider reach";
  color: RGB = [200, 100, 255];
  icon = "bosses/parts/spaceBuilding_007";
  holes: [number, number, number][] = [];
  constructor(p: Player) {
    super(p);
    p.bombs++;
  }
  levelUp(): void {
    super.levelUp();
    this.p.bombs++;
  }
  onBomb(x: number, y: number): void {
    const ahead = this.mode === "strike" ? 420 : 260;
    this.holes.push([x, Math.max(130, y - ahead), 3 + this.level]);
  }
  update(dt: number): void {
    super.update(dt);
    const w = this.w;
    const reach = this.mode === "bulwark" ? 420 : 300;
    for (const h of this.holes) {
      h[2] -= dt;
      let eaten = 0;
      for (const b of w.ebullets.active) {
        if (!b.alive) continue;
        const dx = h[0] - b.x;
        const dy = h[1] - b.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < 40 * 40) {
          b.alive = false;
          eaten++;
        } else if (d2 < reach * reach) {
          const d = Math.sqrt(d2);
          b.vx += (dx / d) * 900 * dt;
          b.vy += (dy / d) * 900 * dt;
        }
      }
      if (eaten) w.addScore(10 * eaten);
      this.contact(h[0], h[1], 110, 70 * dt * (1 + 0.3 * this.level));
      if (Math.random() < 0.6) {
        const a = fxr(0, TAU);
        w.fx.particles.emit(h[0] + Math.cos(a) * 150, h[1] + Math.sin(a) * 150, -Math.cos(a) * 260, -Math.sin(a) * 260, 0.5, 10, 3, this.color, "dot");
      }
    }
    this.holes = this.holes.filter((h) => h[2] > 0);
  }
  drawOver(d: Draw, ox: number, oy: number): void {
    for (const [x0, y0, life] of this.holes) {
      const k = Math.min(1, life);
      const x = x0 + ox;
      const y = y0 + oy;
      d.glow(L.BEAM, x, y, 120, this.color, 0.5 * k);
      d.circle(L.BEAM, x, y, 42 * k, 2, [255, 170, 90]);
      d.circle(L.BEAM, x, y, 38 * k, 0, [5, 0, 12]);
    }
  }
}

// ---- mythology & yuletide forms ------------------------------------------------------------
class Thunderbolt extends Form {
  key = "zeus";
  name = "THUNDERBOLT";
  desc = "Chain lightning arcs to nearby enemies";
  strikeNote = "Strike: faster arcs";
  bulwarkNote = "Bulwark: arcs to more targets";
  color: RGB = [255, 225, 120];
  icon = "zeus";
  cool = 1;
  update(dt: number): void {
    super.update(dt);
    this.cool -= dt * (this.mode === "strike" ? 1.6 : 1);
    if (this.cool > 0) return;
    this.cool = 1.4 - 0.2 * this.level;
    const p = this.p;
    const n = 1 + this.level + (this.mode === "bulwark" ? 2 : 0);
    const hs = this.w.hittables().filter((h) => (h.x - p.x) ** 2 + (h.y - p.y) ** 2 < 440 * 440).sort((a, b) => (a.x - p.x) ** 2 + (a.y - p.y) ** 2 - ((b.x - p.x) ** 2 + (b.y - p.y) ** 2)).slice(0, n);
    let px = p.x;
    let py = p.y - 20;
    for (const h of hs) {
      this.w.bolt(px, py, h.x, h.y, [255, 230, 140], 2.5, 0.14);
      h.hit((12 + 5 * this.level) * p.mods.dmg, h.x, h.y);
      px = h.x;
      py = h.y;
    }
    if (hs.length) this.w.audio.play("hit", 0.5);
  }
}

class Trident extends Form {
  key = "poseidon";
  name = "TRIDENT";
  desc = "Fires piercing tridents";
  strikeNote = "Strike: tight, fast volleys";
  bulwarkNote = "Bulwark: wide tide spread";
  color: RGB = [80, 220, 240];
  icon = "poseidon";
  cool = 0.5;
  update(dt: number): void {
    super.update(dt);
    this.cool -= dt;
    if (this.cool > 0) return;
    const m = this.mode;
    this.cool = (1 - 0.15 * this.level) * (m === "strike" ? 0.6 : 1);
    const spread = m === "strike" ? 0.06 : m === "bulwark" ? 0.32 : 0.16;
    for (const o of [-1, 0, 1]) {
      const b = this.p.shoot("projectiles/laserBlue10", 0.9, this.p.x + o * 12, this.p.y - 30, -Math.PI / 2 + o * spread, 900, (10 + 4 * this.level) * this.p.mods.dmg, 10, [[80, 220, 240], 16], 2);
      if (b) {
        b.life = 1.2;
        b.src = "form";
      }
    }
  }
  drawUnder(d: Draw, ox: number, oy: number): void {
    d.tex(L.PLAYER, "poseidon", this.p.x + ox, this.p.y + oy + 38, 0.14, 0, 0.8);
  }
}

class SoulHarvest extends Form {
  key = "hades";
  name = "SOUL HARVEST";
  desc = "Kills restore your shield";
  strikeNote = "Strike: kills also charge Overdrive";
  bulwarkNote = "Bulwark: double shield per kill";
  color: RGB = [180, 110, 255];
  icon = "hades";
  souls: [number, number, number][] = [];
  onKill(x: number, y: number, boss: boolean): void {
    this.souls.push([x, y, 0]);
    const amt = (boss ? 40 : 2 + this.level) * (this.mode === "bulwark" ? 2 : 1);
    this.p.gainShield(amt, boss);
    if (this.mode === "strike") this.p.tf.charge(1.5);
  }
  update(dt: number): void {
    super.update(dt);
    for (const s of this.souls) {
      s[2] += dt;
      s[0] += (this.p.x - s[0]) * Math.min(1, 6 * dt);
      s[1] += (this.p.y - s[1]) * Math.min(1, 6 * dt);
    }
    this.souls = this.souls.filter((s) => s[2] < 0.5).slice(-20);
  }
  drawOver(d: Draw, ox: number, oy: number): void {
    for (const [x, y, t] of this.souls) d.glow(L.FXADD, x + ox, y + oy, 14, this.color, 1 - t * 2);
  }
}

class Ravens extends Form {
  key = "odin";
  name = "RAVENS";
  desc = "Two raven drones dive at enemies";
  strikeNote = "Strike: ravens dive twice as often";
  bulwarkNote = "Bulwark: ravens guard you and block bullets";
  color: RGB = [150, 200, 255];
  icon = "odin";
  birds: { x: number; y: number; tx: number; ty: number; t: number; cool: number }[] = [];
  constructor(p: Player) {
    super(p);
    for (let i = 0; i < 2; i++) this.birds.push({ x: p.x, y: p.y, tx: 0, ty: 0, t: 0, cool: 1 + i });
  }
  update(dt: number): void {
    super.update(dt);
    this.birds.forEach((b, i) => {
      if (b.t > 0) {
        b.t -= dt;
        b.x += (b.tx - b.x) * Math.min(1, 7 * dt);
        b.y += (b.ty - b.y) * Math.min(1, 7 * dt);
        this.contact(b.x, b.y, 18, (6 + 3 * this.level) * this.p.mods.dmg);
        return;
      }
      const a = this.t * 3 + i * Math.PI;
      const r = this.mode === "bulwark" ? 60 : 80;
      b.x += (this.p.x + Math.cos(a) * r - b.x) * Math.min(1, 8 * dt);
      b.y += (this.p.y - 20 + Math.sin(a) * r * 0.5 - b.y) * Math.min(1, 8 * dt);
      if (this.mode === "bulwark") this.block(b.x, b.y, 16, this.color);
      b.cool -= dt * (this.mode === "strike" ? 2 : 1);
      if (b.cool <= 0) {
        b.cool = 2.2 - 0.3 * this.level;
        const tgt = this.nearest(b.x, b.y, 700);
        if (tgt) {
          b.tx = tgt[0];
          b.ty = tgt[1];
          b.t = 0.5;
        }
      }
    });
  }
  drawUnder(d: Draw, ox: number, oy: number): void {
    for (const b of this.birds) d.tex(L.PLAYER, "raven", b.x + ox, b.y + oy, 0.4, Math.sin(this.t * 12) * 0.2);
  }
}

class Mjolnir extends Form {
  key = "thor";
  name = "MJOLNIR";
  desc = "Dashing throws a returning hammer";
  strikeNote = "Strike: hammer flies farther and faster";
  bulwarkNote = "Bulwark: hammer orbits you as a shield";
  color: RGB = [140, 190, 255];
  icon = "thor";
  h: { x: number; y: number; sx: number; sy: number; t: number; tick: number } | null = null;
  orbitA = 0;
  onDash(x: number, y: number): void {
    if (this.h) return;
    this.h = { x, y, sx: x, sy: y, t: 0, tick: 0 };
    this.w.audio.play("dash", 0.5);
  }
  update(dt: number): void {
    super.update(dt);
    if (this.mode === "bulwark") {
      this.orbitA += dt * 4;
      const x = this.p.x + Math.cos(this.orbitA) * 70;
      const y = this.p.y + Math.sin(this.orbitA) * 56;
      this.block(x, y, 20, this.color);
      if (Math.floor(this.t * 10) % 2 === 0) this.contact(x, y, 20, (3 + this.level) * this.p.mods.dmg);
    }
    const h = this.h;
    if (!h) return;
    h.t += dt;
    const reach = this.mode === "strike" ? 620 : 460;
    const dur = this.mode === "strike" ? 0.9 : 1.1;
    const k = h.t / dur;
    const u = k < 0.5 ? k * 2 : (1 - k) * 2;
    h.x = this.p.x + Math.sin(k * Math.PI) * 50;
    h.y = this.p.y - reach * (1 - (1 - u) * (1 - u));
    this.block(h.x, h.y, 26, this.color);
    h.tick -= dt;
    if (h.tick <= 0) {
      h.tick = 0.08;
      if (this.contact(h.x, h.y, 30, (12 + 6 * this.level) * this.p.mods.dmg)) this.w.fx.sparks(h.x, h.y, this.color, 4, 220);
    }
    if (Math.random() < 0.2) this.w.bolt(h.x, h.y, h.x + fxr(-60, 60), h.y + fxr(-60, 60), [170, 210, 255], 2, 0.08);
    if (k >= 1) this.h = null;
  }
  drawUnder(d: Draw, ox: number, oy: number): void {
    if (this.mode === "bulwark") d.tex(L.PLAYER, "hammer", this.p.x + Math.cos(this.orbitA) * 70 + ox, this.p.y + Math.sin(this.orbitA) * 56 + oy, 0.3, this.orbitA);
    if (this.h) {
      d.glow(L.PLAYER, this.h.x + ox, this.h.y + oy, 30, this.color, 0.6);
      d.tex(L.PLAYER, "hammer", this.h.x + ox, this.h.y + oy, 0.4, this.t * 16);
    }
  }
}

class Howl extends Form {
  key = "fenrir";
  name = "FENRIR'S HOWL";
  desc = "Bombs freeze every enemy; a frost aura chills foes near you";
  strikeNote = "Strike: aura deals frost damage";
  bulwarkNote = "Bulwark: wider frost aura";
  color: RGB = [170, 225, 255];
  icon = "fenrir";
  tick = 0;
  onBomb(x: number, y: number): void {
    for (const e of this.w.enemies) e.frozen = Math.max(e.frozen, 2.5 + this.level);
    this.w.fx.ring(x, y, 20, 900, 0.8, this.color, 6);
    this.w.fx.doFlash(0.3, this.color);
  }
  update(dt: number): void {
    super.update(dt);
    this.tick -= dt;
    if (this.tick > 0) return;
    this.tick = 0.25;
    const r = this.mode === "bulwark" ? 170 : 120;
    for (const e of this.w.enemies)
      if (!e.isHazard && (e.x - this.p.x) ** 2 + (e.y - this.p.y) ** 2 < r * r) {
        e.frozen = Math.max(e.frozen, 0.5);
        if (this.mode === "strike") e.hit(3 + this.level, e.x, e.y);
      }
  }
  drawUnder(d: Draw, ox: number, oy: number): void {
    const r = this.mode === "bulwark" ? 170 : 120;
    d.circle(L.PLAYER, this.p.x + ox, this.p.y + oy, r, 1, this.color, 0.25 + 0.1 * Math.sin(this.t * 4), true);
  }
}

class Chains extends Form {
  key = "krampus";
  name = "CHAINS";
  desc = "A chain whip sweeps in front of you";
  strikeNote = "Strike: faster whip";
  bulwarkNote = "Bulwark: whip blocks bullets";
  color: RGB = [220, 210, 230];
  icon = "krampus";
  cool = 1;
  sweep = -1;
  update(dt: number): void {
    super.update(dt);
    if (this.sweep >= 0) {
      this.sweep += dt * 3.5;
      const a = -Math.PI / 2 - 1.1 + this.sweep * 2.2 * 0.5;
      for (let k = 1; k <= 6; k++) {
        const x = this.p.x + Math.cos(a) * k * 34;
        const y = this.p.y + Math.sin(a) * k * 34;
        if (this.mode === "bulwark") this.block(x, y, 12, this.color);
        if (k % 2 === 0) this.contact(x, y, 14, (4 + 2 * this.level) * this.p.mods.dmg);
      }
      if (this.sweep >= 2) this.sweep = -1;
      return;
    }
    this.cool -= dt * (this.mode === "strike" ? 1.8 : 1);
    if (this.cool <= 0) {
      this.cool = 2.2 - 0.3 * this.level;
      this.sweep = 0;
    }
  }
  drawUnder(d: Draw, ox: number, oy: number): void {
    if (this.sweep < 0) return;
    const a = -Math.PI / 2 - 1.1 + this.sweep * 2.2 * 0.5;
    for (let k = 1; k <= 6; k++) d.tex(L.PLAYER, "chainlink", this.p.x + Math.cos(a) * k * 34 + ox, this.p.y + Math.sin(a) * k * 34 + oy, 1, a, 1, 0xe0e4f0);
  }
}

class GiftSack extends Form {
  key = "santa";
  name = "GIFT SACK";
  desc = "Drops a power-up near you every few seconds (mostly shields)";
  strikeNote = "Strike: gifts come faster";
  bulwarkNote = "Bulwark: gifts are always shields";
  color: RGB = [255, 90, 90];
  icon = "sleigh";
  cool = 6;
  update(dt: number): void {
    super.update(dt);
    this.cool -= dt * (this.mode === "strike" ? 1.4 : 1);
    if (this.cool > 0) return;
    this.cool = 18 - 4 * this.level;
    const kind = this.mode === "bulwark" ? "shield" : ["shield", "shield", "repair", "missiles", this.p.weapon][Math.floor(Math.random() * 5)];
    this.w.drop(this.p.x + fxr(-60, 60), this.p.y - 160, kind);
    this.w.fx.text(this.p.x, this.p.y - 180, "GIFT!", GOLD, 16, 0.8);
  }
}

export const FORMS: Record<string, new (p: Player) => Form> = {
  zeus: Thunderbolt,
  poseidon: Trident,
  hades: SoulHarvest,
  odin: Ravens,
  thor: Mjolnir,
  fenrir: Howl,
  krampus: Chains,
  santa: GiftSack,
  dreadnought: TurretPods,
  gemini: TwinDrone,
  citadel: ShieldPods,
  leviathan: SerpentTail,
  mirage: HoloDecoy,
  hivequeen: Brood,
  ares: BladeWings,
  omega: Singularity,
};

export interface FormInfo {
  name: string;
  desc: string;
  icon: string;
  color: RGB;
  strikeNote: string;
  bulwarkNote: string;
}
const infoCache: Record<string, FormInfo> = {};
/** Static description of a form (for menus) without a player. */
export function formInfo(key: string): FormInfo {
  if (!infoCache[key]) {
    const f = new FORMS[key]({ x: 0, y: 0, bombs: 0, world: {}, tf: { mode: "fighter" } } as unknown as Player);
    infoCache[key] = { name: f.name, desc: f.desc, icon: f.icon, color: f.color, strikeNote: f.strikeNote, bulwarkNote: f.bulwarkNote };
  }
  return infoCache[key];
}

export class FormCore {
  t = 0;
  alive = true;
  constructor(public x: number, public y: number, public key: string, public color: RGB) {}
  update(dt: number, p: Player): void {
    this.t += dt;
    if (this.t < 1.2) {
      this.y += 20 * dt;
      return;
    }
    const tx = p.alive ? p.x : W / 2;
    const ty = p.alive ? p.y : H - 200;
    const sp = 300 + 500 * Math.min(1, this.t - 1.2);
    const dx = tx - this.x;
    const dy = ty - this.y;
    const d = Math.hypot(dx, dy) || 1;
    const step = Math.min(d, sp * dt);
    this.x += (dx / d) * step;
    this.y += (dy / d) * step;
  }
  draw(d: Draw, ox: number, oy: number): void {
    const x = this.x + ox;
    const y = this.y + oy;
    const pulse = 0.6 + 0.4 * Math.sin(this.t * 8);
    const info = formInfo(this.key);
    d.glow(L.PICKUP, x, y, 70, this.color, 0.6 * pulse + 0.3);
    d.circle(L.PICKUP, x, y, 40 + 4 * pulse, 2, GOLD);
    const fw = this.key ? 58 : 58;
    d.img(L.PICKUP, info.icon, x, y, fw / Math.max(1, this.p_frameW(d, info.icon)));
  }
  private p_frameW(d: Draw, frame: string): number {
    if (d.scene.textures.exists(frame)) {
      const img = d.scene.textures.get(frame).getSourceImage();
      return Math.max(img.width as number, img.height as number);
    }
    const f = d.scene.textures.getFrame("atlas", frame);
    return f ? Math.max(f.width, f.height) : 58;
  }
}
