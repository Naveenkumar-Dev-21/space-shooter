// Player transformation: Fighter / Strike Jet / Bulwark modes and the OVERDRIVE Titan mech (one per ship).
// The ship is a rig (hull + per-ship wing pieces + guns + Titan forearms/shoulder cannons) whose pieces ease
// between per-mode layouts, so every switch is visibly animated.
import { Draw, L, ADD } from "../core/draw";
import { W, RGB, CYAN, hex, clamp, titanName } from "../core/config";
import { fxr } from "../core/rng";
import type { Player } from "./player";
import { save } from "../core/save";
import { liveryArt } from "./aiart";

export interface ModeCfg {
  name: string;
  color: RGB;
  speed: number;
  dmg: number;
  spread: number;
  dash: number;
  desc: string;
}
export const MODES: Record<string, ModeCfg> = {
  fighter: { name: "FIGHTER", color: CYAN, speed: 1, dmg: 1, spread: 1, dash: 1, desc: "Balanced" },
  strike: { name: "STRIKE JET", color: [255, 200, 80], speed: 1.3, dmg: 1.2, spread: 0.35, dash: 0.5, desc: "Fast, focused fire, quick dash" },
  bulwark: { name: "BULWARK", color: [110, 255, 170], speed: 0.62, dmg: 0.9, spread: 1.8, dash: 1.5, desc: "Slow; front shield blocks bullets" },
  mecha: { name: "MECHA", color: [255, 90, 110], speed: 0.92, dmg: 1, spread: 1, dash: 0.7, desc: "Energy-blade slash combos that cut bullets" },
};
const MECHA_ORDER = ["fighter", "strike", "mecha"];
// mecha part poses (x, y, rotation) relative to the ship centre
const MECHA_POSE: Record<string, [number, number, number]> = {
  legL: [-17, 44, 0.08], legR: [17, 44, -0.08], torso: [0, 0, 0], head: [0, -50, 0], armL: [-46, -4, 0.15], armR: [46, -4, -0.15],
};
export const ORDER = ["fighter", "strike", "bulwark"];
const TITAN: ModeCfg = { name: "VANGUARD TITAN", color: [255, 120, 255], speed: 0.9, dmg: 1, spread: 1, dash: 1, desc: "" };
export const TITAN_COLOR: RGB = [255, 120, 255];

type Pose = [number, number, number, number]; // x, y, angle(deg, clockwise), alpha
export const LAYOUT: Record<string, Record<string, Pose>> = {
  fighter: {
    wingL: [-24, 8, -12, 1], wingR: [24, 8, 12, 1], gunL: [-12, 4, 0, 1], gunR: [12, 4, 0, 1],
    armL: [-8, 10, 0, 0], armR: [8, 10, 0, 0], shL: [-6, 0, 0, 0], shR: [6, 0, 0, 0],
  },
  strike: {
    wingL: [-30, 20, 42, 1], wingR: [30, 20, -42, 1], gunL: [-8, 14, 0, 1], gunR: [8, 14, 0, 1],
    armL: [-8, 10, 0, 0], armR: [8, 10, 0, 0], shL: [-6, 0, 0, 0], shR: [6, 0, 0, 0],
  },
  bulwark: {
    wingL: [-30, -18, -58, 1], wingR: [30, -18, 58, 1], gunL: [-24, 10, 0, 1], gunR: [24, 10, 0, 1],
    armL: [-8, 10, 0, 0], armR: [8, 10, 0, 0], shL: [-6, 0, 0, 0], shR: [6, 0, 0, 0],
  },
  mecha: {
    wingL: [-10, 30, 0, 0], wingR: [10, 30, 0, 0], gunL: [-6, 20, 0, 0], gunR: [6, 20, 0, 0],
    armL: [-8, 10, 0, 0], armR: [8, 10, 0, 0], shL: [-6, 0, 0, 0], shR: [6, 0, 0, 0],
  },
  titan: {
    wingL: [-74, -6, -104, 1], wingR: [74, -6, 104, 1], gunL: [-46, -30, 0, 1], gunR: [46, -30, 0, 1],
    armL: [-46, 26, 8, 1], armR: [46, 26, -8, 1], shL: [-36, -8, 0, 1], shR: [36, -8, 0, 1],
  },
};

export const OVERDRIVE_MAX = 100;
const TITAN_TIME = 8;
const RISE_TIME = 0.9;

export class Transformer {
  mode = "fighter";
  pieces: Record<string, Pose>;
  cd = 0;
  morphT = 0;
  meter = 0;
  titanState: "off" | "rising" | "active" | "falling" = "off";
  titanT = 0;
  grow = 0;
  tick = 0;
  canCool = 0;
  beamSnd = 0;
  blocked = 0;
  titans = 0;
  // HELIX ZERO mecha
  mechaK = 0; // 0 = jet, 1 = mecha
  combo = 0;
  swing = 0; // 0..1 sword swing animation
  swingDir = 1;
  finalDone = false;
  wing: string;
  wingTint: number;

  constructor(public p: Player) {
    this.pieces = {};
    for (const [k, v] of Object.entries(LAYOUT.fighter)) this.pieces[k] = [...v] as Pose;
    this.wing = p.cfg.wing;
    this.wingTint = hex(p.cfg.wingTint);
  }

  get titan(): boolean {
    return this.titanState === "rising" || this.titanState === "active";
  }
  cfg(): ModeCfg {
    return this.titan ? TITAN : MODES[this.mode];
  }
  speedMult(): number {
    return this.cfg().speed;
  }
  dmgMult(): number {
    return this.cfg().dmg;
  }
  spreadMult(): number {
    return this.cfg().spread;
  }
  dashMult(): number {
    return this.cfg().dash;
  }
  bodyScale(): number {
    return 1 + 0.45 * this.grow;
  }

  cycle(d = 1): void {
    const p = this.p;
    if (this.titanState !== "off" || this.cd > 0 || !p.alive) return;
    const order = p.cfg.mecha ? MECHA_ORDER : ORDER;
    const i = order.indexOf(this.mode);
    this.mode = order[(i + d + order.length) % order.length];
    if (this.mode === "mecha") {
      p.world.banner("MECHA MODE", MODES.mecha.color, 1.2, "ENERGY BLADE READY", true);
      p.world.slowmo(0.45);
      p.world.fx.ring(p.x, p.y, 10, 180, 0.4, MODES.mecha.color, 4);
      p.world.audio.transformSting(false);
    }
    this.cd = 0.35;
    this.morphT = 0.3;
    const m = MODES[this.mode];
    const w = p.world;
    w.audio.play("armor", 0.7, p.x / W);
    w.audio.play("ui_toggle", 0.6);
    w.fx.ring(p.x, p.y, 8, 60, 0.25, m.color, 2);
    w.fx.text(p.x, p.y - 64, m.name, m.color, 18, 0.7, -60);
    w.haptic("light");
    w.stats.modeSwitches++;
  }

  charge(amount: number): void {
    if (this.titanState !== "off") return;
    const before = this.meter;
    this.meter = Math.min(OVERDRIVE_MAX, this.meter + amount * this.p.mods.odGain);
    if (before < OVERDRIVE_MAX && this.meter >= OVERDRIVE_MAX) {
      this.p.world.fx.text(this.p.x, this.p.y - 80, "OVERDRIVE READY", TITAN_COLOR, 20, 1.2, -40);
      this.p.world.audio.play("powerup", 0.6);
      this.p.world.haptic("success");
    }
  }

  overdrive(): void {
    const p = this.p;
    const w = p.world;
    if (this.titanState !== "off" || this.meter < OVERDRIVE_MAX || !p.alive) {
      if (this.titanState === "off" && p.alive) w.audio.play("ui_error", 0.5);
      return;
    }
    this.titanState = "rising";
    this.titanT = RISE_TIME;
    this.titans++;
    p.invuln = Math.max(p.invuln, RISE_TIME);
    w.slowmo(0.9);
    w.audio.play("laser_charge");
    w.audio.transformSting(true);
    w.audio.play("voice_levelup");
    w.fx.doFlash(0.5, TITAN_COLOR);
    w.fx.ring(p.x, p.y, 10, 300, 0.7, TITAN_COLOR, 6);
    w.fx.shake(0.6);
    w.banner("OVERDRIVE", TITAN_COLOR, 1.8, p.cfg.mecha ? "ZERO REQUIEM  -  BLADE OF THE STORM" : `${titanName(p.cfg)} ONLINE`);
    w.haptic("heavy");
    w.stats.titans++;
  }

  onDeath(): void {
    this.titanState = "off";
    this.grow = 0;
    this.meter *= 0.5;
  }

  update(dt: number): void {
    const p = this.p;
    const w = p.world;
    this.cd = Math.max(0, this.cd - dt);
    if (this.morphT > 0) {
      this.morphT -= dt;
      if (Math.random() < 0.6) w.fx.sparks(p.x + (Math.random() < 0.5 ? -22 : 22), p.y + fxr(-10, 14), MODES[this.mode].color, 2, 160);
    }
    if (this.titanState === "rising") {
      this.titanT -= dt;
      this.grow = Math.min(1, this.grow + dt / RISE_TIME);
      if (Math.random() < 0.8) w.fx.sparks(p.x + fxr(-60, 60), p.y + fxr(-40, 40), [255, 140, 255], 3, 260);
      if (this.titanT <= 0) {
        this.titanState = "active";
        this.titanT = TITAN_TIME;
        w.hitstop(0.1);
        w.fx.doFlash(0.55, TITAN_COLOR);
        w.fx.shake(0.7);
        w.fx.ring(p.x, p.y, 20, 420, 0.6, TITAN_COLOR, 5);
        w.audio.play("beam");
        w.audio.play("explode_big", 0.6);
      }
    } else if (this.titanState === "active") {
      this.titanT -= dt;
      this.meter = OVERDRIVE_MAX * Math.max(0, this.titanT / TITAN_TIME);
      this.titanAttack(dt);
      if (this.titanT <= 0) {
        if (p.cfg.mecha) this.finalSlash();
        this.titanState = "falling";
        this.meter = 0;
        w.audio.play("teleport", 0.7);
        w.fx.ring(p.x, p.y, 60, 10, 0.4, TITAN_COLOR, 3);
      }
    } else if (this.titanState === "falling") {
      this.grow = Math.max(0, this.grow - dt / 0.5);
      if (this.grow <= 0) {
        this.titanState = "off";
        this.morphT = 0.3;
      }
    }
    const lay = LAYOUT[this.titan ? (this.p.cfg.mecha ? "mecha" : "titan") : this.mode] ?? LAYOUT.fighter;
    const k = Math.min(1, (this.titanState === "rising" ? 14 : 11) * dt);
    for (const [name, [tx, ty, ta, tal]] of Object.entries(lay)) {
      const q = this.pieces[name];
      q[0] += (tx - q[0]) * k;
      q[1] += (ty - q[1]) * k;
      q[2] += (((ta - q[2] + 540) % 360) - 180) * k;
      q[3] += (tal - q[3]) * k;
    }
    if (this.mode === "bulwark" && this.titanState === "off" && p.alive) this.shieldBlock();
    const wantMecha = p.cfg.mecha && (this.mode === "mecha" || this.titan) ? 1 : 0;
    const before = this.mechaK;
    this.mechaK = wantMecha > this.mechaK ? Math.min(1, this.mechaK + dt * 1.6) : Math.max(0, this.mechaK - dt * 2.2);
    if (Math.abs(this.mechaK - before) > 0.01 && Math.random() < 0.7)
      w.fx.sparks(p.x + fxr(-40, 40), p.y + fxr(-50, 50), [255, 120, 140], 3, 220);
    this.swing = Math.max(0, this.swing - dt * 5);
  }

  shieldBlock(): void {
    const p = this.p;
    const w = p.world;
    for (const b of w.ebullets.active) {
      if (!b.alive) continue;
      const dy = p.y - b.y;
      if (dy > 4 && dy < 66 && Math.abs(b.x - p.x) < 20 + dy * 0.9 && (b.x - p.x) ** 2 + dy * dy < 66 * 66) {
        b.alive = false;
        this.blocked++;
        w.fx.sparks(b.x, b.y, [130, 255, 180], 3, 200);
        if (this.blocked % 4 === 0) w.audio.play("armor", 0.35, b.x / W);
        if (p.mods.lifesteal) p.gainShield(p.mods.lifesteal, false);
      }
    }
  }

  /** HELIX ZERO melee: a three-hit energy-blade combo that also cuts enemy bullets. */
  slash(): void {
    const p = this.p;
    const w = p.world;
    const lv = p.level;
    const base = (34 + 7 * lv) * p.mods.dmg * this.dmgMult();
    const step = this.combo % 3;
    this.combo++;
    for (const side of [-1, 1])
      for (const o of [-0.16, 0, 0.16]) {
        const b = p.shoot("projectiles/laserRed06", 1.05, p.x + side * 34, p.y - 40, -Math.PI / 2 + o + side * 0.05, 900, (14 + 3 * lv) * p.mods.dmg * this.dmgMult(), 10, [[255, 150, 60], 18]);
        if (b) b.src = "main";
      }
    this.swing = 1;
    this.swingDir = step === 1 ? -1 : 1;
    const big = this.titan ? 1.9 : 1;
    if (step < 2) {
      w.addSlash(p.x, p.y - 20, -Math.PI / 2 + this.swingDir * 0.15, 2.3, 150 * big, base * big, [120, 230, 255]);
      p.fireCd = 0.24 / p.mods.fireRate;
      w.audio.play("dash", 0.45, p.x / W);
    } else {
      // spin slash + three crescent waves
      w.addSlash(p.x, p.y, -Math.PI / 2, Math.PI * 2, 175 * big, base * 1.45 * big, [255, 230, 140]);
      for (const o of [-0.35, 0, 0.35]) {
        const b = p.shoot("slashwave", 0.75 * big, p.x, p.y - 40, -Math.PI / 2 + o, 820, base * 0.7, 26 * big, [[120, 230, 255], 22], 4, 1.3);
        if (b) b.src = "main";
      }
      p.fireCd = 0.42 / p.mods.fireRate;
      w.audio.play("explode_small", 0.5, p.x / W);
      w.fx.shake(0.12);
    }
  }

  /** ZERO REQUIEM finale: one screen-wide slash when the Titan ends. */
  finalSlash(): void {
    const p = this.p;
    const w = p.world;
    w.banner("FINAL SLASH", [255, 90, 110], 1.6, "ZERO REQUIEM", false);
    w.fx.doFlash(0.9, [255, 255, 255]);
    w.fx.shake(1);
    w.hitstop(0.2);
    w.audio.play("bomb");
    for (const h of w.hittables()) h.hit(260 * p.mods.dmg, h.x, h.y);
    w.ebulletsToScore();
    for (let i = 0; i < 3; i++) w.addSlash(W / 2, p.y - 200 - i * 220, i % 2 ? 0.3 : -0.3, 0.01, W, 0, [255, 120, 140], true);
  }

  titanAttack(dt: number): void {
    const p = this.p;
    const w = p.world;
    if (p.cfg.mecha) {
      // ZERO REQUIEM: the giant mecha swings huge blades instead of a lance
      this.tick -= dt;
      if (this.tick <= 0) {
        this.tick = 0.42;
        this.slash();
      }
      w.fx.shake(0.02);
      return;
    }
    this.tick -= dt;
    if (this.tick <= 0) {
      this.tick = 0.05;
      for (const h of w.hittables()) if (h.y < p.y - 10 && Math.abs(h.x - p.x) < 26 + h.r) h.hit(9 * p.mods.dmg, h.x, h.y + h.r * 0.5);
      for (const b of w.ebullets.active) if (b.alive && b.y < p.y && Math.abs(b.x - p.x) < 30) b.alive = false;
    }
    this.beamSnd -= dt;
    if (this.beamSnd <= 0) {
      this.beamSnd = 0.6;
      w.audio.play("beam", 0.35);
    }
    w.fx.shake(0.03);
    if (Math.random() < 0.7) w.fx.particles.emit(p.x + fxr(-14, 14), p.y - 50, fxr(-60, 60), -500, 0.4, 14, 4, [255, 160, 255], "spark");
    this.canCool -= dt;
    if (this.canCool <= 0) {
      this.canCool = 0.22;
      for (const side of [-1, 1]) {
        const q = this.pieces[side < 0 ? "gunL" : "gunR"];
        const a = -Math.PI / 2 + side * 0.35;
        const b = p.shoot("projectiles/laserGreen11", 1, p.x + q[0], p.y + q[1] - 10, a, 700, 18 * p.mods.dmg, 12,
          [[60, 255, 140], 24], 1);
        if (b) {
          b.home = 3;
          b.src = "form";
        }
      }
    }
  }

  // ---- draw ----------------------------------------------------------------------------
  /**
   * HELIX ZERO is drawn from one set of parts in every form. mechaK (0 = plane, 1 = mecha) drives a staged
   * transformation: wings -> shoulder armour, cockpit -> chest core, engines -> back thrusters,
   * side boosters -> arms, landing gear -> legs, nose folds away and the head rises last.
   */
  drawZero(d: Draw, ox: number, oy: number, alpha = 1): void {
    const p = this.p;
    const k = this.mechaK;
    const g = (1 + 0.45 * this.grow) * (1 + 0.15 * k);
    const x0 = p.x + ox;
    const y0 = p.y + oy;
    const strike = this.mode === "strike" && k < 0.5;
    const walk = Math.sin(p.time * 8) * 0.1 * k * Math.min(1, Math.abs(p.vx) / 200 + 0.3);
    const sw = this.swing * this.swingDir;
    if (this.drawZeroArt(d, x0, y0, k, g, sw, alpha)) return;
    // [plane x, y, rot, scale] -> [mecha x, y, rot, scale], stage window [s0, s1], alpha plane -> mecha, flip
    type PartDef = [string, number[], number[], number, number, number, number, boolean];
    const wingP = strike ? [-32, 14, -0.3, 1] : [-38, 10, 0, 1];
    const parts: PartDef[] = [
      ["zp_engine", [-12, 30, 0, 1], [-19, -34, 0.35, 0.8], 0.3, 0.7, 1, 1, false],
      ["zp_engine", [12, 30, 0, 1], [19, -34, -0.35, 0.8], 0.3, 0.7, 1, 1, false],
      ["zp_leg", [-12, 34, 0, 0.6], [-13, 50, walk, 1], 0.35, 0.8, 0, 1, false],
      ["zp_leg", [12, 34, 0, 0.6], [13, 50, -walk, 1], 0.35, 0.8, 0, 1, true],
      ["zp_waist", [0, 20, 0, 0.6], [0, 17, 0, 1], 0.5, 0.85, 0, 1, false],
      ["zp_booster", [-30, 16, 0, 1], [-40, 4, 0.05 - 0.2 * Math.max(0, -sw), 1], 0.15, 0.6, 1, 1, false],
      ["zp_booster", [30, 16, 0, 1], [40, 4, -0.05 + sw * 1.4, 1], 0.15, 0.6, 1, 1, true],
      ["zp_nose", [0, -46, 0, 1], [0, -26, 0, 0.6], 0.15, 0.55, 1, 0, false],
      ["zp_chest", [0, 0, 0, 1], [0, -16, 0, 1], 0.2, 0.7, 1, 1, false],
      ["zp_wing", wingP, [-32, -30, 1.25, 0.75], 0, 0.45, 1, 1, false],
      ["zp_wing", [-wingP[0], wingP[1], -wingP[2], wingP[3]], [32, -30, -1.25, 0.75], 0, 0.45, 1, 1, true],
      ["zp_head", [0, -6, 0, 0.3], [0, -60, 0, 1.1], 0.65, 1, 0, 1, false],
    ];
    const ease = (t: number) => t * t * (3 - 2 * t);
    const pose = (def: PartDef): [number, number, number, number, number] => {
      const [, a, b, s0, s1, a0, a1] = def;
      const u = ease(clamp((k - s0) / (s1 - s0), 0, 1));
      return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u, a[3] + (b[3] - a[3]) * u, a0 + (a1 - a0) * u];
    };
    // engine flames: big blue jets in flight, smaller thruster flames in mecha form
    for (const def of parts.slice(0, 2)) {
      const [px, py, pr, ps] = pose(def);
      const len = (1 - k) * (1.6 + Math.max(0, -p.vy / p.speed) + (p.dashT > 0 ? 1.2 : 0)) + k * 0.8;
      const fx = x0 + px * g - Math.sin(pr) * 22 * ps * g;
      const fy = y0 + py * g + Math.cos(pr) * 22 * ps * g;
      d.glow(L.PLAYER, fx, fy + 8 * g, 26 * g, [60, 170, 255], 0.8 * alpha);
      d.imgS(L.PLAYER, "dot", fx, fy + 18 * len * g, 0.9 * g * (0.8 + 0.2 * Math.random()), 3.2 * len * g, pr, 0.9 * alpha, 0x60c8ff, ADD, "dot");
    }
    d.glow(L.PLAYER, x0, y0, 60 * g, k > 0.5 ? [255, 90, 110] : [90, 170, 255], 0.2 * alpha);
    for (const def of parts) {
      const [px, py, pr, ps, pa] = pose(def);
      const a = pa * alpha;
      if (a < 0.03) continue;
      const tex = def[0];
      const im = d.imgS(L.PLAYER, tex, x0 + px * g, y0 + py * g, 0.5 * ps * g, 0.5 * ps * g * (tex === "zp_leg" ? 0.3 + 0.7 * ps : 1), pr, a, 0xffffff, 0, tex, def[7]);
      void im;
      if (p.hitFlash > 0) d.flash(L.PLAYER, tex, x0 + px * g, y0 + py * g, 0.5 * ps * g, pr, 0.6 * a, 0xffffff, tex, undefined, undefined, def[7]);
    }
    // energy blade in the right hand (appears once the arms are out)
    if (k > 0.55) {
      const [ax, ay, ar, as] = pose(parts[6]);
      const hx = x0 + ax * g - Math.sin(ar) * 24 * as * g;
      const hy = y0 + ay * g + Math.cos(ar) * 24 * as * g;
      const bladeA = 0.55 - sw * 2.6;
      const bk = clamp((k - 0.55) / 0.3, 0, 1);
      d.glow(L.PLAYER, hx + Math.sin(bladeA) * 55 * g, hy - Math.cos(bladeA) * 55 * g, 40 * g, [120, 230, 255], 0.5 * bk * alpha);
      d.tex(L.PLAYER, "zero_blade", hx + Math.sin(bladeA) * 62 * g, hy - Math.cos(bladeA) * 62 * g, 0.62 * g * bk, bladeA, bk * alpha, 0xffffff, ADD);
    }
  }

  /** Painted HELIX ZERO: plane -> sequence-sheet stages -> mecha, cross-faded by mechaK. */
  drawZeroArt(d: Draw, x0: number, y0: number, k: number, g: number, sw: number, alpha: number): boolean {
    const tx = d.scene.textures;
    const back = tx.exists("ai_player_zero_mecha_back");
    if (!tx.exists("ai_player_zero") || (!back && !tx.exists("ai_player_zero_mecha"))) return false;
    const p = this.p;
    const frames = ["ai_" + liveryArt(d.scene, "zero", save.data.livery.zero ?? "default")];
    // the mecha faces the enemies (rear view): use only the sheet's plane-side stages, which read as top-down,
    // and skip its front-facing mecha stages (6-8) so ZERO never turns toward the player mid-morph
    for (const i of back ? [2, 3, 4] : [2, 3, 4, 6, 7, 8]) if (tx.exists("ai_zero_seq" + i)) frames.push("ai_zero_seq" + i);
    frames.push(back ? "ai_player_zero_mecha_back" : "ai_player_zero_mecha");
    const heights = frames.map((_, i) => 118 + (172 - 118) * (i / (frames.length - 1)));
    const f = clamp(k, 0, 1) * (frames.length - 1);
    const i0 = Math.min(frames.length - 2, Math.floor(f));
    const t = f - i0;
    const bob = Math.sin(p.time * 3) * 2 * k;
    // engine flames while it is still a plane
    if (k < 0.6) {
      const len = (1 - k / 0.6) * (1.6 + Math.max(0, -p.vy / p.speed) + (p.dashT > 0 ? 1.2 : 0));
      for (const s of [-1, 1]) {
        const fx = x0 + s * 11 * g;
        const fy = y0 + 52 * g;
        d.glow(L.PLAYER, fx, fy, 24 * g, [60, 170, 255], 0.8 * alpha * (1 - k));
        d.imgS(L.PLAYER, "dot", fx, fy + 16 * len * g, 0.9 * g * (0.8 + 0.2 * Math.random()), 3.2 * len * g, 0, 0.9 * alpha, 0x60c8ff, ADD, "dot");
      }
    } else {
      for (const s of [-1, 1]) d.glow(L.PLAYER, x0 + s * 26 * g, y0 - 30 * g, 18 * g, [90, 190, 255], 0.6 * alpha);
    }
    d.glow(L.PLAYER, x0, y0, 70 * g, k > 0.5 ? [255, 90, 110] : [90, 170, 255], 0.22 * alpha);
    const tilt = Math.max(-0.18, Math.min(0.18, p.vx / 2600)) * (1 - k);
    const lean = sw * 0.25 * k;
    for (const [idx, a] of [[i0, 1 - t], [i0 + 1, t]] as [number, number][]) {
      if (a < 0.02) continue;
      const key = frames[idx];
      const src = tx.get(key).getSourceImage() as { width: number; height: number };
      const sc = (heights[idx] * g) / src.height;
      // squash/stretch pop in the middle of each stage change sells the mechanical shift
      const pop = 1 + 0.06 * Math.sin(t * Math.PI);
      d.imgS(L.PLAYER, key, x0, y0 + bob, sc * pop, sc / pop, tilt + lean, a * alpha, 0xffffff, 0, key);
      if (p.hitFlash > 0) d.flash(L.PLAYER, key, x0, y0 + bob, sc, tilt + lean, 0.6 * a * alpha, 0xffffff, key, sc * pop, sc / pop);
    }
    // stage-change sparks
    if (t > 0.05 && t < 0.95) d.glow(L.FXADD, x0, y0, 50 * g, [200, 240, 255], 0.35 * Math.sin(t * Math.PI) * alpha);
    // energy blade flares while swinging (the mecha art already holds its sword)
    if (k > 0.8 && Math.abs(sw) > 0.05) {
      const hx = x0 + 34 * g;
      const hy = y0 - 4 * g;
      const bladeA = 0.55 - sw * 2.6;
      const bk = Math.min(1, Math.abs(sw) * 2);
      d.glow(L.PLAYER, hx + Math.sin(bladeA) * 55 * g, hy - Math.cos(bladeA) * 55 * g, 40 * g, [120, 230, 255], 0.5 * bk * alpha);
      d.tex(L.PLAYER, "zero_blade", hx + Math.sin(bladeA) * 62 * g, hy - Math.cos(bladeA) * 62 * g, 0.62 * g * bk, bladeA, bk * alpha, 0xffffff, ADD);
    }
    return true;
  }

  drawUnder(d: Draw, ox: number, oy: number): void {
    const p = this.p;
    const x = p.x + ox;
    const y = p.y + oy;
    const col = this.titanState !== "off" ? TITAN_COLOR : MODES[this.mode].color;
    if (this.titanState !== "off") d.glow(L.PLAYER, x, y, 70 + 60 * this.grow, [255, 100, 255], 0.5 * this.grow + 0.2);
    const g = 1 + 0.6 * this.grow;
    const deg = Math.PI / 180;
    // titan forearms + shoulder cannons fade in
    const jetA = p.cfg.mecha || this.titanArt() ? 0 : 1;
    for (const name of ["armL", "armR"]) {
      const q = this.pieces[name];
      if (q[3] * jetA < 0.05) continue;
      d.imgS(L.PLAYER, "bosses/parts/spaceParts_046", x + q[0], y + q[1], 0.34 * g, 0.34 * g, q[2] * deg, q[3], 0xd0d6ff);
    }
    for (const name of ["gunL", "gunR"]) {
      const q = this.pieces[name];
      if (q[3] * jetA > 0.03) d.img(L.PLAYER, "bosses/parts/spaceParts_043", x + q[0], y + q[1], 0.38 * g, q[2] * deg, q[3] * jetA);
    }
    for (const name of ["wingL", "wingR"]) {
      const q = this.pieces[name];
      const s = 0.25 * g;
      if (this.morphT > 0 && this.titanState === "off") d.glow(L.PLAYER, x + q[0], y + q[1], 22, col, 0.5);
      if (q[3] * jetA > 0.03) d.imgS(L.PLAYER, this.wing, x + q[0], y + q[1], s, s, q[2] * deg, q[3] * jetA, this.wingTint, 0, "atlas", name === "wingR");
    }
    if (this.mode === "strike" && this.titanState === "off" && p.alive) {
      for (const side of [-1, 1]) {
        const q = this.pieces[side < 0 ? "wingL" : "wingR"];
        const sx = x + q[0] + side * 10;
        const sy = y + q[1] + 14;
        d.line(L.PLAYER, sx, sy, sx, sy + 26 + 10 * Math.sin(p.time * 30), 2, [255, 200, 90]);
      }
      d.glow(L.PLAYER, x, y + 40, 30, [255, 190, 80], 0.35);
    }
    if (this.mode === "bulwark" && this.titanState === "off") {
      const k = 0.6 + 0.4 * Math.sin(p.time * 6);
      const gr = d.g(L.PLAYER, true);
      gr.lineStyle(3, hex([80 * k, 230 * k, 140 * k]), 1);
      gr.beginPath();
      gr.arc(x, y + 6, 58, (-142 * Math.PI) / 180, (-38 * Math.PI) / 180, false);
      gr.strokePath();
      d.glow(L.PLAYER, x, y - 32, 40, [90, 255, 160], 0.25 * k);
    }
  }

  /** Painted titan for this ship, if generated (ZERO keeps its own REQUIEM form). */
  titanArt(): boolean {
    return this.grow > 0 && !this.p.cfg.mecha && this.p.world.scene.textures.exists("ai_titan_" + this.p.cfg.key);
  }
  /** Ship -> painted titan: the ship shrinks into a flash while the titan rises out of it. */
  drawTitanArt(d: Draw, x: number, y: number, sx: number, scale: number): void {
    const p = this.p;
    const gk = this.grow;
    const shipA = clamp(1 - gk * 1.6, 0, 1);
    if (shipA > 0.02) d.imgS(L.PLAYER, p.frame, x, y, sx * (1 - 0.3 * gk), scale * (1 - 0.3 * gk), 0, shipA);
    const ta = clamp((gk - 0.2) / 0.5, 0, 1);
    if (ta > 0.02) {
      const key = "ai_titan_" + p.cfg.key;
      const src = p.world.scene.textures.get(key).getSourceImage() as { height: number };
      const h = (120 + 110 * gk) * (1 + 0.02 * Math.sin(p.time * 4));
      const sc = h / src.height;
      const pop = 1 + 0.12 * Math.sin(ta * Math.PI);
      d.glow(L.PLAYER, x, y - 10, h * 0.7, TITAN_COLOR, 0.35 * ta);
      d.imgS(L.PLAYER, key, x, y - 10, sc * pop, sc / pop, 0, ta, 0xffffff, 0, key);
      if (p.hitFlash > 0) d.flash(L.PLAYER, key, x, y - 10, sc, 0, 0.5 * ta, 0xffffff, key, sc, sc);
    }
    if (gk > 0.1 && gk < 0.9) d.glow(L.FXADD, x, y, 90, [255, 200, 255], 0.5 * Math.sin(gk * Math.PI));
  }

  /** Titan shoulder pods drawn over the hull. */
  drawBodyOver(d: Draw, ox: number, oy: number): void {
    if (this.grow < 0.05 || this.titanArt()) return;
    const x = this.p.x + ox;
    const y = this.p.y + oy;
    for (const name of ["shL", "shR"]) {
      const q = this.pieces[name];
      if (q[3] < 0.05) continue;
      d.img(L.PLAYER, "bosses/parts/spaceBuilding_013", x + q[0], y + q[1], 0.3 * (0.6 + 0.4 * this.grow), 0, q[3], 0xe8d8ff);
      d.glow(L.PLAYER, x + q[0], y + q[1], 14, TITAN_COLOR, q[3] * 0.8);
    }
    d.glow(L.PLAYER, x, y - 6, 20, [255, 230, 255], 0.6 * this.grow);
  }

  drawOver(d: Draw, ox: number, oy: number): void {
    if (this.titanState !== "active") return;
    const p = this.p;
    const x = p.x + ox;
    const y = p.y + oy - 50;
    const wd = clamp(26 + 6 * Math.sin(p.time * 40), 10, 40);
    d.line(L.BEAM, x, y, x, -10, wd * 2 + 14, [90, 30, 110], 0.9, true);
    d.line(L.BEAM, x, y, x, -10, wd, [255, 110, 255], 1, true);
    d.line(L.BEAM, x, y, x, -10, Math.max(2, wd / 2), [255, 255, 255], 1);
    d.glow(L.BEAM, x, y, 46, [255, 130, 255], 1);
  }
}
