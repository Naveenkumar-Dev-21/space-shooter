// Boss framework: attack scripts are generators that yield wait times; three phases; hittable sub-parts
// (breakable parts stagger the boss); multi-piece rigs that animate between forms (transformations);
// delayed-burst shells; and a long death sequence. Includes Dreadnought, Citadel Array and Hive Queen.
import { Draw, L, BulletShape, ATLAS, skinned } from "../core/draw";
import { W, H, RGB, TAU, MAGENTA, ORANGE, RED, GOLD, VIOLET, PINK, clamp, WARDS, SHIPS } from "../core/config";
import { rng, fxr } from "../core/rng";
import { Enemy, Scout, Mine, SwarmGroup, Swarmer, ShotOpts } from "./enemies";
import { Beam, Bullet } from "./projectiles";
import type { World } from "./world";
import { setRage } from "./aiart";

export type Script = Generator<number, void, unknown>;
/** Vertical offset that keeps bosses clear of the portrait HUD (boss bar). */
export const BOSS_Y = 90;

export class Part {
  hp: number | null;
  maxHp: number;
  alive = true;
  flash = 0;
  showBar: boolean;
  breakable = false; // destroying it staggers the boss
  solid = true; // false = not hit by player shots (e.g. thrown hammers, which only deal contact damage)
  data: Record<string, number> = {};
  constructor(public x = 0, public y = 0, public r = 30, hp: number | null = null, public share = 1, public ram = 0) {
    this.hp = hp;
    this.maxHp = hp ?? 1;
    this.showBar = hp !== null;
  }
}

export class Piece {
  x: number;
  y: number;
  a: number;
  tx: number;
  ty: number;
  ta: number;
  visible = true;
  alpha = 1;
  constructor(public name: string, public frame: string, public scale: number, x = 0, y = 0, a = 0,
    public glow: RGB | null = null, public flip = false, public tint = 0xffffff) {
    this.x = this.tx = x;
    this.y = this.ty = y;
    this.a = this.ta = a;
  }
  to(x: number, y: number, a?: number, snap = false): void {
    this.tx = x;
    this.ty = y;
    if (a !== undefined) this.ta = a;
    if (snap) {
      this.x = this.tx;
      this.y = this.ty;
      this.a = this.ta;
    }
  }
}

// ---- signature skills ---------------------------------------------------------------------------
export type SkillKind = "barrier" | "regen" | "reflect" | "drain" | "blink" | "summon" | "frenzy";
export interface SkillDef {
  kind: SkillKind;
  name: string;
  hint: string;
}
export const SKILL_HINT: Record<SkillKind, string> = {
  barrier: "Raises a force field - break it to stagger the boss",
  regen: "Heals when you stop hitting it - keep the pressure on",
  reflect: "While it glows, some of your shots bounce back",
  drain: "Heals every time it hurts you",
  blink: "Teleports away when you burst it down",
  summon: "Calls escorts into the fight",
  frenzy: "Goes berserk below half health",
};
/** Each boss's unique signature skill. */
export const BOSS_SKILLS: Record<string, [SkillKind, string]> = {
  "DREADNOUGHT VX-9": ["summon", "LAUNCH BAYS"],
  "GEMINI TWINS": ["regen", "MUTUAL REPAIR"],
  "CITADEL ARRAY": ["barrier", "BASTION FIELD"],
  "LEVIATHAN": ["regen", "SHED AND REGROW"],
  "MIRAGE ENGINE": ["blink", "PHASE SHIFT"],
  "HIVE QUEEN": ["drain", "LIFE LEECH"],
  "ARES-7 WARFRAME": ["frenzy", "BERSERK PROTOCOL"],
  "OMEGA SINGULARITY": ["barrier", "EVENT SHIELD"],
  ZEUS: ["barrier", "AEGIS OF OLYMPUS"],
  POSEIDON: ["regen", "TIDAL RENEWAL"],
  HADES: ["drain", "SOUL DRAIN"],
  ODIN: ["blink", "FORESIGHT"],
  THOR: ["reflect", "THUNDER ARMOR"],
  FENRIR: ["frenzy", "BLOODLUST"],
  "SNOW GLOBE": ["barrier", "GLASS DOME"],
  KRAMPUS: ["reflect", "PUNISHMENT"],
  "GLACIER MAW": ["regen", "REFREEZE"],
  "THE RED SLEIGH": ["summon", "WORKSHOP ELVES"],
  "YULE STORM": ["frenzy", "STORM OF COAL"],
};

interface Shell {
  b: Bullet;
  tag: object;
  fuse: number;
  n: number;
  speed: number;
  color: RGB;
}

export class Boss extends Enemy {
  name = "BOSS";
  title = "";
  power: number;
  phaseAt: number[] = [0.66, 0.33];
  theme: RGB = RED;
  state: "enter" | "fight" | "dying" = "enter";
  phase = 0;
  homeY = 250;
  script: Script | null = null;
  wait = 1.2;
  invuln = 0;
  dieT = 0;
  beams: Beam[] = [];
  smokeT = 0;
  attackI = 0;
  parts: Part[] = [];
  rig: Piece[] = [];
  rigK = 5;
  morphT = 0;
  shells: Shell[] = [];
  stun = 0;
  bodyScale = 1;
  // skills, rage & grading
  skill: SkillDef | null = null;
  skillT = 6; // countdown to the next skill activation
  barrierHp = 0;
  barrierMax = 0;
  reflectT = 0;
  reflectWarn = 0;
  reflectCd = 0;
  lastHitT = 0;
  burst = 0; // damage taken recently (blink)
  blinkCd = 4;
  lastStand = false;
  fightT = 0;
  hitsTaken = 0; // times the player was hit during this fight
  morphShotT = 0;
  baseFire = 1;

  constructor(world: World, power = 1) {
    super(world, W / 2, -260);
    this.isBoss = true;
    this.score = 25000;
    this.drop = 0;
    this.ramDamage = 40;
    this.power = power;
  }

  /** Subclasses call this after setting baseHp etc. */
  initBoss(): this {
    const w = this.world;
    this.r = this.radius;
    // bosses scale with the mode, the difficulty and the player's current power (weapons, forms, perks)
    this.maxHp = this.hp = this.baseHp * w.diff[1] * this.power * w.bossHpScale();
    this.baseFire = this.fireMult = w.diff[2] * (0.85 + 0.15 * this.power) * w.bossFireScale();
    const sk = BOSS_SKILLS[this.name];
    if (sk) this.skill = { kind: sk[0], name: sk[1], hint: SKILL_HINT[sk[0]] };
    w.audio.play("spawn");
    return this;
  }
  // ---- wards: some bosses can only be properly hurt by specific ships ----
  ward(): string[] | null {
    return WARDS[this.name] ?? null;
  }
  piercedBy(ship: string): boolean {
    const w = this.ward();
    return !w || ship === "zero" || w.includes(ship);
  }
  /** Damage multiplier for the ship's own guns and missiles (forms, Titan and bombs ignore wards). */
  wardMult(ship: string, x?: number, y?: number): number {
    const w = this.ward();
    if (!w) return 1;
    if (ship === "zero" || w.includes(ship)) return 1.25;
    if (x !== undefined && y !== undefined && Math.random() < 0.15) this.world.fx.text(x, y - 14, "WARDED", [180, 180, 210], 12, 0.4, -60);
    return 0.4;
  }
  wardNote(): string {
    const w = this.ward() ?? [];
    return [...w.map((k) => SHIPS[k].name), "HELIX ZERO"].join(" / ");
  }
  /** Highest HP the boss may heal back to (never undoes a phase change). */
  healCap(): number {
    return this.maxHp * (this.phase === 0 ? 1 : this.phaseAt[this.phase - 1]);
  }
  heal(amount: number, label = false): void {
    if (this.state !== "fight" || amount <= 0) return;
    const before = this.hp;
    this.hp = Math.min(this.healCap(), this.hp + amount);
    if (label && this.hp - before > 1) this.world.fx.text(this.x + fxr(-40, 40), this.y - 60, `+${Math.round(this.hp - before)}`, [120, 255, 150], 16, 0.8, -50);
  }
  /** Called by the world whenever the player takes damage during this fight. */
  onPlayerDamaged(amount: number): void {
    this.hitsTaken++;
    if (this.skill?.kind === "drain" && this.state === "fight") {
      this.heal(amount * 7, true);
      this.world.fx.ring(this.x, this.y, 20, 120, 0.4, [120, 255, 150], 3);
    }
  }
  statusSkill(): [string, RGB] | null {
    if (this.barrierHp > 0) return [`${this.skill?.name ?? "BARRIER"}  -  BREAK THE BARRIER`, [120, 220, 255]];
    if (this.reflectWarn > 0 || this.reflectT > 0) return [`${this.skill?.name ?? "REFLECT"}  -  SHOTS BOUNCE BACK`, [255, 230, 120]];
    return null;
  }
  updateSkill(dt: number): void {
    const s = this.skill;
    if (!s || this.state !== "fight") return;
    const w = this.world;
    this.fightT += dt;
    this.lastHitT += dt;
    this.burst = Math.max(0, this.burst - dt * this.maxHp * 0.02);
    this.blinkCd -= dt;
    // rage: fire faster as health drops (+ frenzy skill)
    let rage = 1 + 0.3 * (1 - this.hpFrac());
    if (s.kind === "frenzy" && this.hpFrac() < 0.5) rage *= this.hpFrac() < 0.25 ? 1.6 : 1.35;
    this.fireMult = this.baseFire * rage * (this.lastStand ? 1.15 : 1);
    if (this.reflectWarn > 0) {
      this.reflectWarn -= dt;
      if (this.reflectWarn <= 0) this.reflectT = 2.4;
    }
    if (this.reflectT > 0) this.reflectT -= dt;
    this.reflectCd = Math.max(0, this.reflectCd - dt);
    if (this.morphT > 0) return;
    if (s.kind === "regen" && this.lastHitT > 2.2 && this.hp < this.healCap()) {
      this.heal(this.maxHp * 0.014 * dt);
      if (Math.random() < 0.15) w.fx.particles.emit(this.x + fxr(-60, 60), this.y + fxr(-40, 40), 0, -60, 0.6, 12, 2, [120, 255, 150], "dot");
    }
    this.skillT -= dt;
    if (this.skillT > 0) return;
    if (s.kind === "barrier" && this.barrierHp <= 0) {
      this.skillT = 13;
      this.barrierMax = this.barrierHp = this.maxHp * 0.07;
      w.fx.ring(this.x, this.y, 20, 160, 0.4, [120, 220, 255], 4);
      w.banner(s.name, [120, 220, 255], 1, "BARRIER UP", true);
      w.audio.play("shield_down", 0.6);
    } else if (s.kind === "reflect") {
      this.skillT = 11;
      this.reflectWarn = 0.9;
      w.audio.play("laser_charge", 0.5);
      w.banner(s.name, [255, 230, 120], 1, "SHOTS WILL BOUNCE BACK", true);
    } else if (s.kind === "summon") {
      this.skillT = 15;
      const n = 3 + this.phase;
      for (let i = 0; i < n; i++)
        w.spawnLater(i * 0.25, () => w.makeEscort(this.x + fxr(-120, 120), this.y + 40, i === n - 1 && this.phase >= 2));
      w.banner(s.name, this.theme, 1, "ESCORTS INBOUND", true);
      w.audio.play("spawn");
    } else this.skillT = 4;
  }
  /** Blink skill: teleport away after taking a burst of damage. */
  maybeBlink(): void {
    if (this.skill?.kind !== "blink" || this.blinkCd > 0 || this.burst < this.maxHp * 0.035) return;
    this.blinkCd = 5;
    this.burst = 0;
    const w = this.world;
    w.fx.ring(this.x, this.y, 90, 10, 0.3, this.theme, 3);
    this.x = Math.max(120, Math.min(W - 120, this.x + rng.sign() * fxr(160, 260)));
    w.fx.ring(this.x, this.y, 10, 120, 0.35, this.theme, 3);
    w.audio.play("teleport", 0.7);
    this.invuln = Math.max(this.invuln, 0.35);
    w.fx.text(this.x, this.y - 70, this.skill.name, this.theme, 16, 0.8);
  }
  /** One-time desperation barrage at low health. */
  *lastStandScript(): Script {
    const w = this.world;
    w.banner("LAST STAND", [255, 80, 80], 1.6, this.name, true);
    w.fx.doFlash(0.4, [255, 60, 60]);
    w.audio.play("laser_charge");
    let a = fxr(0, TAU);
    for (let i = 0; i < 60; i++) {
      for (let k = 0; k < 4; k++) this.shot(this.x, this.y, a + (k * TAU) / 4, 210, [255, 90, 90], 7, 14, { shape: "orb" });
      if (i % 12 === 0) for (let k = 0; k < 24; k++) this.shot(this.x, this.y, (k * TAU) / 24 + i, 160, [255, 200, 120], 6, 12, { shape: "star" });
      a += 0.13;
      yield 0.05;
    }
    yield 0.6;
  }

  hpFrac(): number {
    return Math.max(0, this.hp / this.maxHp);
  }
  attacks(): (() => Script)[] {
    return [];
  }
  nextScript(): Script {
    const lst = this.attacks();
    this.attackI = (this.attackI + rng.int(1, Math.max(1, lst.length - 1))) % lst.length;
    return lst[this.attackI].call(this);
  }
  canDamage(): boolean {
    return this.state === "fight" && this.invuln <= 0 && this.morphT <= 0;
  }

  hit(dmg: number, x?: number, y?: number): number {
    if (!this.canDamage()) {
      if (x !== undefined && y !== undefined && Math.random() < 0.5) this.world.fx.sparks(x, y, [180, 200, 255], 2, 150);
      return 0;
    }
    const w = this.world;
    if (this.barrierHp > 0) {
      this.barrierHp -= dmg;
      if (x !== undefined && y !== undefined && Math.random() < 0.5) w.fx.sparks(x, y, [120, 220, 255], 2, 180);
      if (this.barrierHp <= 0) {
        this.barrierHp = 0;
        w.fx.burst(this.x, this.y, [120, 220, 255], 40, 500, 0.6, 14, "spark", 1);
        w.audio.play("shield_down");
        this.stagger(1.2, "BARRIER BROKEN");
      }
      return 0;
    }
    if (this.reflectT > 0 && x !== undefined && y !== undefined && this.reflectCd <= 0) {
      // send a shot back at the player
      this.reflectCd = 0.09;
      const p = w.player;
      w.enemyShot(x, y, Math.atan2(p.y - y, p.x - x), 260, [255, 230, 120], 6, 12, { shape: "bolt" });
      w.fx.sparks(x, y, [255, 230, 120], 3, 200);
      return 0;
    }
    if (this.stun > 0) dmg *= 1.5;
    this.lastHitT = 0;
    this.burst += dmg;
    this.maybeBlink();
    w.bossDamage += Math.min(dmg, this.hp);
    this.hp -= dmg;
    this.flash = 0.06;
    if (!this.lastStand && this.hpFrac() < 0.12 && this.hp > 0) {
      this.lastStand = true;
      this.script = this.lastStandScript();
      this.wait = 0;
    }
    if (this.hp <= 0) {
      this.hp = 0;
      this.beginDeath();
    } else {
      const f = this.hpFrac();
      const np = this.phaseAt.filter((t) => f <= t).length;
      if (np > this.phase) this.enterPhase(np);
    }
    return dmg;
  }

  // ---- parts ---------------------------------------------------------------------------
  liveParts(): Part[] {
    return this.parts.filter((q) => q.alive);
  }
  solidParts(): Part[] {
    return this.parts.filter((q) => q.alive && q.solid);
  }
  priorityParts(): Part[] {
    return [];
  }
  hitPart(part: Part, dmg: number, x?: number, y?: number): number {
    if (this.state !== "fight" || !part.alive) return 0;
    if (part.hp === null) {
      const dealt = this.hit(dmg * part.share, x, y);
      if (dealt) {
        part.flash = 0.06;
        if (part.share < 1 && x !== undefined && y !== undefined && Math.random() < 0.4)
          this.world.fx.sparks(x, y, [255, 230, 150], 2, 200);
      }
      return dealt;
    }
    if (this.morphT > 0) return 0;
    this.world.bossDamage += Math.min(dmg, part.hp);
    part.hp -= dmg;
    part.flash = 0.06;
    if (part.hp <= 0) {
      part.alive = false;
      this.onPartDestroyed(part);
    }
    return dmg;
  }
  onPartDestroyed(part: Part): void {
    const w = this.world;
    w.fx.explode(part.x, part.y, 130, ORANGE);
    w.audio.play("explode_big");
    w.fx.shake(0.45);
    w.hitstop(0.08);
    w.addScore(1500, part.x, part.y, "+1500");
    w.haptic("medium");
    if (part.breakable) this.stagger(1.6, "SYSTEM DAMAGED");
  }
  /** Breakable-part reward: the boss reels, stops attacking and takes +50% damage. */
  stagger(dur: number, label: string): void {
    const w = this.world;
    this.stun = dur;
    this.script = null;
    this.wait = dur + 0.3;
    for (const b of this.beams) b.alive = false;
    w.fx.text(this.x, this.y + 60, label, GOLD, 22, 1.2, -40);
    w.fx.text(this.x, this.y + 90, "STAGGERED  x1.5 DAMAGE", [255, 255, 255], 15, 1.2, -40);
    w.fx.ring(this.x, this.y, 20, 220, 0.5, GOLD, 4);
    w.slowmo(0.35);
  }
  statusNote(): [string, RGB] | null {
    if (this.morphT > 0) return ["TRANSFORMING  -  INVULNERABLE", this.theme];
    const sk = this.statusSkill();
    if (sk) return sk;
    if (this.state === "fight" && !this.piercedBy(this.world.player.cfg.key))
      return [`WARDED  -  ONLY ${this.wardNote()} PIERCE IT  (FORMS & TITAN STILL HIT)`, [200, 200, 230]];
    if (this.stun > 0) return ["STAGGERED  -  x1.5 DAMAGE", GOLD];
    if (this.invuln > 0 || this.state === "enter") return ["INVULNERABLE", [150, 150, 170]];
    return null;
  }
  pull(_x: number, _y: number): [number, number] {
    return [0, 0];
  }

  // ---- transformation -----------------------------------------------------------------
  morph(label: string, dur = 1.8): void {
    this.morphT = dur;
    this.invuln = Math.max(this.invuln, dur);
    this.script = null;
    this.wait = dur + 0.4;
    const w = this.world;
    w.audio.play("laser_charge");
    w.audio.play("teleport", 0.7);
    w.audio.riser(dur);
    w.banner("TRANSFORMING", this.theme, dur, label, true);
    w.haptic("heavy");
  }
  morphTick(dt: number): void {
    const w = this.world;
    this.morphT -= dt;
    // transformations make the boss invulnerable, but it lashes out while it changes shape
    this.morphShotT -= dt;
    if (this.morphShotT <= 0) {
      this.morphShotT = 0.5;
      const off = fxr(0, TAU);
      for (let i = 0; i < 14; i++) this.shot(this.x, this.y, off + (i * TAU) / 14, 170, this.theme, 6, 12, { shape: "orb" });
    }
    if (this.rig.length && Math.random() < 0.5) {
      const p = rng.pick(this.rig);
      const px = this.x + p.x;
      const py = this.y + p.y;
      w.fx.sparks(px, py, rng.pick<RGB>([GOLD, this.theme, [255, 255, 255]]), 3, 260);
      if (Math.random() < 0.3) w.audio.play("armor", 0.5, px / W);
    }
    w.fx.shake(0.04);
    if (this.morphT <= 0) {
      w.fx.ring(this.x, this.y, 30, 420, 0.6, this.theme, 5);
      w.fx.doFlash(0.25, this.theme);
      w.audio.play("explode_big", 0.7);
      this.onMorphDone();
    }
  }
  onMorphDone(): void {}
  morphMove(dt: number): void {
    this.move(dt);
  }

  // ---- shells -------------------------------------------------------------------------
  shell(x: number, y: number, a: number, speed: number, color: RGB, fuse: number, n: number, burstSpeed: number,
    burstColor?: RGB, radius = 10, dmg = 16): void {
    const b = this.world.enemyShot(x, y, a, speed, color, radius, dmg, { accel: (-speed / Math.max(0.3, fuse)) * 0.8, shape: "orb" });
    if (b) {
      const tag = {};
      b.tag = tag;
      this.shells.push({ b, tag, fuse, n, speed: burstSpeed, color: burstColor ?? color });
    }
  }
  updateShells(dt: number): void {
    const keep: Shell[] = [];
    for (const s of this.shells) {
      if (s.b.tag !== s.tag || !s.b.alive) continue;
      s.fuse -= dt;
      if (s.fuse <= 0) {
        s.b.alive = false;
        const off = fxr(0, TAU);
        for (let i = 0; i < s.n; i++) this.shot(s.b.x, s.b.y, off + (TAU * i) / s.n, s.speed, s.color, 6, 12);
        this.world.fx.ring(s.b.x, s.b.y, 6, 60, 0.25, s.color, 2);
        this.world.audio.play("explode_small", 0.35, s.b.x / W);
      } else keep.push(s);
    }
    this.shells = keep;
  }

  // ---- rig ----------------------------------------------------------------------------
  addPiece(p: Piece): Piece {
    this.rig.push(p);
    return p;
  }
  piece(name: string): Piece {
    return this.rig.find((p) => p.name === name)!;
  }
  updateRig(dt: number): void {
    const k = Math.min(1, this.rigK * dt);
    for (const p of this.rig) {
      p.x += (p.tx - p.x) * k;
      p.y += (p.ty - p.y) * k;
      p.a += ((((p.ta - p.a + Math.PI) % TAU) + TAU) % TAU - Math.PI) * k;
    }
  }
  drawRig(d: Draw, ox: number, oy: number): void {
    const flick = this.state === "dying" && Math.floor(this.dieT * 14) % 2 === 0;
    for (const p of this.rig) {
      if (!p.visible) continue;
      const x = this.x + p.x + ox;
      const y = this.y + p.y + oy;
      const tex = this.texOf(p.frame);
      if (p.glow) d.glow(L.BOSS, x, y, this.world.frameW(p.frame) * p.scale * 0.6, p.glow, 0.45);
      d.imgS(L.BOSS, p.frame, x, y, p.scale, p.scale, p.a, this.alpha * p.alpha, p.tint, 0, tex, p.flip);
      if (this.flash > 0) d.flash(L.BOSS, p.frame, x, y, p.scale, p.a, 0.38 * this.alpha, 0xffffff, tex, p.scale, p.scale, p.flip);
      else if (flick) d.flash(L.BOSS, p.frame, x, y, p.scale, p.a, 0.43, 0xffffff, tex, p.scale, p.scale, p.flip);
    }
  }
  drawPartBars(d: Draw, ox: number, oy: number, color: RGB = [255, 90, 90]): void {
    for (const q of this.parts) {
      if (q.alive && q.showBar && q.hp !== null && q.hp < q.maxHp) {
        const fw = 50;
        const px = q.x + ox;
        const py = q.y + oy - q.r - 12;
        d.rect(L.BOSS, px - fw / 2, py, fw, 5, [40, 20, 30]);
        d.rect(L.BOSS, px - fw / 2, py, (fw * Math.max(0, q.hp)) / q.maxHp, 5, color);
      }
    }
  }

  // ---- phases & death ---------------------------------------------------------------------
  enterPhase(p: number): void {
    this.phase = p;
    this.invuln = 1.2;
    this.script = null;
    this.wait = 1;
    this.stun = 0;
    this.barrierHp = 0;
    this.reflectT = this.reflectWarn = 0;
    this.skillT = Math.min(this.skillT, 5);
    for (const b of this.beams) b.alive = false;
    this.shells = [];
    const w = this.world;
    w.fx.doFlash(0.4, this.theme);
    w.fx.shake(0.6);
    w.fx.ring(this.x, this.y, 40, 500, 0.8, this.theme, 5);
    w.fx.explode(this.x + fxr(-60, 60), this.y + fxr(-40, 40), 150, ORANGE);
    w.audio.play("explode_big");
    if (p === this.phaseAt.length) w.audio.bossLine(this.name, "rage");
    if (p === this.phaseAt.length && setRage(w.scene, this.frame)) {
      // final phase: the boss's painting changes to its enraged form
      w.banner("FINAL FORM", this.theme, 1.6, `${this.name} UNLEASHED`, true);
      w.fx.doFlash(0.8, [255, 120, 60]);
      w.fx.burst(this.x, this.y, [255, 140, 60], 60, 700, 0.9, 18, "spark", 1.5);
      w.audio.transformSting(true);
    } else w.banner(`PHASE ${p + 1}`, this.theme, 1.4, "", true);
    w.ebulletsToScore();
    w.hitstop(0.12);
    w.haptic("heavy");
  }
  beginDeath(): void {
    this.state = "dying";
    this.dieT = 0;
    this.morphT = 0;
    for (const b of this.beams) b.alive = false;
    this.shells = [];
    this.world.bossDying(this);
  }

  update(dt: number): void {
    this.t += dt;
    this.flash = Math.max(0, this.flash - dt);
    this.invuln = Math.max(0, this.invuln - dt);
    for (const q of this.parts) q.flash = Math.max(0, q.flash - dt);
    const w = this.world;
    const slow = this.frozen > 0 ? 0.6 : 1;
    this.frozen = Math.max(0, this.frozen - dt);
    if (this.state === "enter") {
      this.y += (this.homeY + BOSS_Y - this.y) * Math.min(1, 1.3 * dt);
      this.x += (W / 2 - this.x) * Math.min(1, 2 * dt);
      if (Math.abs(this.y - this.homeY - BOSS_Y) < 4) {
        this.state = "fight";
        this.t = 0;
      }
    } else if (this.state === "fight") {
      this.updateSkill(dt);
      if (this.morphT > 0) {
        this.morphMove(dt);
        this.morphTick(dt);
      } else if (this.stun > 0) {
        this.stun -= dt;
        this.x += Math.sin(this.t * 50) * 2;
        if (Math.random() < 0.4) w.fx.sparks(this.x + fxr(-60, 60), this.y + fxr(-40, 40), GOLD, 3, 220);
      } else {
        this.move(dt * slow);
        this.wait -= dt * this.fireMult * slow * this.world.dda;
        let guard = 0;
        while (this.wait <= 0 && guard++ < 20) {
          if (!this.script) this.script = this.nextScript();
          const r = this.script.next();
          if (r.done) {
            this.script = null;
            this.wait += 0.6 - 0.15 * this.phase;
          } else this.wait += r.value as number;
        }
      }
      if (this.phase >= 1) {
        this.smokeT -= dt;
        if (this.smokeT <= 0) {
          this.smokeT = this.phase === 1 ? 0.12 : 0.05;
          const vw = this.visualW();
          const hx = this.x + fxr(-0.35, 0.35) * vw;
          const hy = this.y + fxr(-0.3, 0.3) * vw * 0.8;
          w.fx.particles.emit(hx, hy, fxr(-20, 20), -40, 1, 16, 40, [60, 50, 60], "smoke", 1);
          if (this.phase === 2 && Math.random() < 0.3) w.fx.particles.emit(hx, hy, 0, 0, 0.3, 30, 10, [255, 140, 50], "dot");
        }
      }
    } else if (this.state === "dying") {
      this.dieT += dt;
      this.x += Math.sin(this.dieT * 40) * 1.5;
      this.y += 12 * dt;
      if (Math.random() < 0.35) {
        const vw = this.visualW();
        const ex = this.x + fxr(-0.45, 0.45) * vw;
        const ey = this.y + fxr(-0.4, 0.4) * vw * 0.8;
        w.fx.explode(ex, ey, fxr(70, 140), rng.pick<RGB>([ORANGE, this.theme, GOLD]));
        w.audio.play("explode_small", 1, ex / W);
        w.fx.shake(0.15);
      }
      if (this.dieT > 2.8) this.finalExplosion();
    }
    this.updateRig(dt);
    this.updateShells(dt);
    for (const b of this.beams)
      if (!b.cued && b.warm >= 0.35 && b.t < 0.1) {
        // charge-up tone that peaks as the beam fires
        b.cued = true;
        w.audio.riser(b.warm);
      }
    for (const b of this.beams) b.update(dt);
    this.beams = this.beams.filter((b) => b.alive);
  }

  finalExplosion(): void {
    const w = this.world;
    this.alive = false;
    for (let i = 0; i < 6; i++) {
      const a = (i * TAU) / 6;
      w.fx.explode(this.x + Math.cos(a) * 80, this.y + Math.sin(a) * 60, 200, ORANGE);
    }
    w.fx.explode(this.x, this.y, 420, this.theme, "sonic");
    w.fx.ring(this.x, this.y, 30, 1100, 1.2, this.theme, 8);
    w.fx.ring(this.x, this.y, 10, 700, 0.9, [255, 255, 255], 4);
    w.fx.burst(this.x, this.y, GOLD, 80, 900, 1.4, 22, "spark", 1.5);
    w.fx.doFlash(1);
    w.fx.shake(1);
    // freeze-frame on the killing blow, then the blast plays out in slow motion
    w.hitstop(0.22);
    w.slowmo(1.1);
    w.fx.ring(this.x, this.y, 60, 1500, 0.7, [255, 255, 255], 14);
    w.audio.play("explode_huge");
    w.audio.play("bomb");
    w.haptic("success");
    w.onBossDefeated(this);
  }

  move(dt: number): void {
    const tx = W / 2 + Math.sin(this.t * 0.45) * 190;
    const ty = this.homeY + Math.sin(this.t * 0.9) * 30;
    this.glide(tx, ty, 1.5, dt);
  }
  glide(tx: number, ty: number, rate: number, dt: number, raw = false): void {
    if (!raw) ty += BOSS_Y;
    this.x += (tx - this.x) * Math.min(1, rate * dt);
    this.y += (ty - this.y) * Math.min(1, rate * dt);
  }

  // ---- helpers ---------------------------------------------------------------------------
  pAim(x = this.x, y = this.y): number {
    const p = this.world.player;
    return Math.atan2(p.y - y, p.x - x);
  }
  shot(x: number, y: number, a: number, speed: number, color: RGB, radius = 7, dmg = 14, o: ShotOpts = {}): Bullet | null {
    return this.world.enemyShot(x, y, a, speed, color, radius, dmg * this.world.bossDmgScale(), { shape: this.shape, ...o });
  }

  draw(d: Draw, ox: number, oy: number): void {
    d.glow(L.GLOW, this.x + ox, this.y + oy, this.visualW() * 0.75, this.theme, 0.35 + 0.1 * Math.sin(this.t * 3));
    if (this.rig.length) {
      this.drawRig(d, ox, oy);
      return;
    }
    this.drawBody(d, ox, oy);
  }
  /** Atlas frame or a generated texture key. */
  texOf(frame: string): string {
    return this.world.scene.textures.exists(frame) ? frame : ATLAS;
  }
  drawBody(d: Draw, ox: number, oy: number, tint = 0xffffff): void {
    const x = this.x + ox;
    const y = this.y + oy;
    const tex = this.texOf(this.frame);
    d.img(L.BOSS, this.frame, x, y, this.scale, this.rot, this.alpha, tint, 0, tex);
    if (this.flash > 0) d.flash(L.BOSS, this.frame, x, y, this.scale, this.rot, 0.38 * this.alpha, 0xffffff, tex);
    if (this.state === "dying" && Math.floor(this.dieT * 14) % 2 === 0) d.flash(L.BOSS, this.frame, x, y, this.scale, this.rot, 0.43, 0xffffff, tex);
    if (this.frozen > 0) d.flash(L.BOSS, this.frame, x, y, this.scale, this.rot, 0.25, 0xbfe6ff, tex);
  }
  drawBeams(d: Draw, ox: number, oy: number, time: number): void {
    for (const b of this.beams) b.draw(d, ox, oy, time);
    this.drawSkillFx(d, ox, oy);
  }
  /** Shared overlays: transformation shield, barrier, reflect glow, regen, frenzy, last stand. */
  drawSkillFx(d: Draw, ox: number, oy: number): void {
    if (this.state !== "fight") return;
    const x = this.x + ox;
    const y = this.y + oy;
    const R = Math.max(70, this.visualW() * 0.55);
    if (this.morphT > 0 || this.invuln > 0.2) {
      const k = 0.5 + 0.5 * Math.sin(this.t * 10);
      d.circle(L.BEAM, x, y, R, 3, this.theme, 0.35 + 0.3 * k, true);
      d.circle(L.BEAM, x, y, R + 8, 1, [255, 255, 255], 0.25 * k, true);
    }
    if (this.barrierHp > 0) {
      const f = this.barrierHp / this.barrierMax;
      d.glow(L.BEAM, x, y, R * 1.25, [120, 220, 255], 0.25 + 0.25 * f);
      d.circle(L.BEAM, x, y, R + 6, 4, [150, 230, 255], 0.5 + 0.5 * f, true);
      const g = d.g(L.BEAM, true);
      g.lineStyle(2, 0x9ae6ff, 0.6 * f);
      for (let i = 0; i < 6; i++) {
        const a = this.t + (i * TAU) / 6;
        g.lineBetween(x + Math.cos(a) * (R + 6), y + Math.sin(a) * (R + 6), x + Math.cos(a + TAU / 6) * (R + 6), y + Math.sin(a + TAU / 6) * (R + 6));
      }
    }
    if (this.reflectWarn > 0 || this.reflectT > 0) {
      const warn = this.reflectWarn > 0;
      const k = warn ? 0.5 + 0.5 * Math.sin(this.t * 30) : 1;
      d.glow(L.BEAM, x, y, R * 1.3, [255, 230, 120], 0.35 * k);
      d.circle(L.BEAM, x, y, R + 4, warn ? 2 : 5, [255, 235, 140], k, true);
    }
    if (this.skill?.kind === "frenzy" && this.hpFrac() < 0.5) d.glow(L.GLOW, x, y, R * 1.4, [255, 60, 60], 0.25 + 0.15 * Math.sin(this.t * 12));
    if (this.lastStand) d.glow(L.GLOW, x, y, R * 1.6, [255, 50, 50], 0.2 + 0.1 * Math.sin(this.t * 8));
    if (this.ward()) {
      const pierced = this.piercedBy(this.world.player.cfg.key);
      d.tex(L.GLOW, "rune", x, y, (R * 2.4) / 180, this.t * 0.4, pierced ? 0.15 : 0.45, pierced ? 0xffd27a : 0xc8c8ff);
    }
  }
  drawGlow(): void {}
}

// =============================================================================================
export class Dreadnought extends Boss {
  turretParts: Part[];
  constructor(world: World, power = 1) {
    super(world, power);
    this.name = "DREADNOUGHT VX-9";
    this.title = "Heavy Assault Carrier";
    this.frame = "bosses/spaceShips_005";
    this.scale = 0.62;
    this.baseHp = 4400;
    this.radius = 82;
    this.color = ORANGE;
    this.theme = [255, 90, 60];
    this.shape = "needle";
    this.initBoss();
    const thp = 520 * world.diff[1] * power;
    this.turretParts = [-1, 1].map((s) => {
      const q = new Part(0, 0, 26, thp);
      q.breakable = true;
      q.data.side = s;
      return q;
    });
    this.parts = [...this.turretParts];
  }
  turrets(): [number, number][] {
    return this.turretParts.filter((q) => q.alive).map((q) => [q.x, q.y]);
  }
  nose(): [number, number] {
    return [this.x, this.y + 82];
  }
  update(dt: number): void {
    super.update(dt);
    for (const q of this.turretParts) {
      q.x = this.x + q.data.side * 72;
      q.y = this.y + 38;
    }
  }
  attacks(): (() => Script)[] {
    const base: (() => Script)[] = [this.fanBurst, this.ringVolley];
    if (this.turrets().length) base.push(this.twinStreams);
    if (this.phase >= 1) base.push(this.spiral, this.launchScouts);
    if (this.phase >= 2) base.push(this.megaLaser, this.megaLaser);
    return base;
  }
  *twinStreams(): Script {
    const n = 16 + 6 * this.phase;
    for (let i = 0; i < n; i++) {
      for (const [tx, ty] of this.turrets()) this.shot(tx, ty, this.pAim(tx, ty) + fxr(-0.08, 0.08), 330, ORANGE, 6, 12);
      if (i % 4 === 0) this.world.audio.play("enemy_shoot", 0.8);
      yield 0.1;
    }
  }
  *fanBurst(): Script {
    for (let k = 0; k < 3 + this.phase; k++) {
      const [nx, ny] = this.nose();
      const n = 9 + 2 * this.phase;
      const base = this.pAim(nx, ny);
      for (let i = 0; i < n; i++) this.shot(nx, ny, base + (i - (n - 1) / 2) * 0.13, 260 + k * 20, MAGENTA, 7, 14, { shape: "orb" });
      this.world.audio.play("enemy_heavy", 0.8);
      yield 0.55;
    }
  }
  *ringVolley(): Script {
    for (let k = 0; k < 3; k++) {
      const n = 20 + 4 * this.phase;
      const off = (k * Math.PI) / n;
      for (let i = 0; i < n; i++) this.shot(this.x, this.y + 20, off + (TAU * i) / n, 190, RED, 7, 14, { shape: "orb" });
      this.world.audio.play("enemy_heavy", 0.8);
      yield 0.45;
    }
  }
  *spiral(): Script {
    let a = fxr(0, TAU);
    const arms = this.phase === 1 ? 4 : 5;
    for (let i = 0; i < 45; i++) {
      for (let k = 0; k < arms; k++) this.shot(this.x, this.y + 20, a + (k * TAU) / arms, 210, PINK, 6, 12, { shape: "orb" });
      a += 0.17;
      yield 0.07;
    }
  }
  *launchScouts(): Script {
    for (const [tx, ty] of this.turrets().length ? this.turrets() : [[this.x, this.y + 40] as [number, number]])
      for (let i = 0; i < 2; i++) this.world.spawn(new Scout(this.world, tx + fxr(-20, 20), ty));
    this.world.audio.play("spawn");
    yield 1;
  }
  *megaLaser(): Script {
    const w = this.world;
    w.audio.play("laser_charge");
    const beam = new Beam(...this.nose(), this.pAim(...this.nose()), 1.1, 2.6, 44, [255, 70, 90], 2200, 35, 0, () => this.nose());
    this.beams.push(beam);
    while (beam.t < beam.warm && beam.alive) {
      const [nx, ny] = this.nose();
      for (let i = 0; i < 2; i++) {
        const a = fxr(0, TAU);
        w.fx.particles.emit(nx + Math.cos(a) * 90, ny + Math.sin(a) * 90, -Math.cos(a) * 300, -Math.sin(a) * 300, 0.3, 14, 4, [255, 120, 140], "dot");
      }
      const want = this.pAim(nx, ny);
      beam.angle += ((((want - beam.angle + Math.PI) % TAU) + TAU) % TAU - Math.PI) * 0.15;
      yield 0.05;
    }
    w.audio.play("beam");
    w.fx.shake(0.4);
    while (beam.alive) {
      const [nx, ny] = this.nose();
      const want = this.pAim(nx, ny);
      const diff = ((((want - beam.angle + Math.PI) % TAU) + TAU) % TAU) - Math.PI;
      beam.angle += clamp(diff, -0.022, 0.022);
      w.fx.shake(0.05);
      if (Math.floor(beam.t * 10) % 6 === 0)
        for (const [tx, ty] of this.turrets()) this.shot(tx, ty, this.pAim(tx, ty) + fxr(-0.4, 0.4), 240, ORANGE, 6, 12);
      yield 0.05;
    }
    yield 0.6;
  }
  draw(d: Draw, ox: number, oy: number): void {
    super.draw(d, ox, oy);
    for (const q of this.turretParts) {
      const x = q.x + ox;
      const y = q.y + oy;
      if (q.alive) {
        d.glow(L.BOSS, x, y, 26, [255, 120, 60], 0.5 + 0.3 * Math.sin(this.t * 6));
        const tf = skinned("x/dread_turret") ? "x/dread_turret" : "bosses/parts/spaceBuilding_012";
        d.img(L.BOSS, tf, x, y, 0.42, Math.PI);
        if (q.flash > 0) d.flash(L.BOSS, tf, x, y, 0.42, Math.PI, 0.7);
      } else {
        d.circle(L.BOSS, x, y, 12, 0, [40, 20, 20]);
        if (Math.random() < 0.3) this.world.fx.particles.emit(q.x, q.y, fxr(-10, 10), -40, 0.6, 10, 26, [70, 60, 70], "smoke", 1);
      }
    }
    this.drawPartBars(d, ox, oy, [255, 140, 70]);
  }
}

// =============================================================================================
class Pod extends Part {
  constructor(public boss: Citadel, public idx: number, hp: number) {
    super(0, 0, 28, hp);
  }
  place(): void {
    const b = this.boss;
    const a = b.ringRot + (this.idx * TAU) / 4;
    this.x = b.x + Math.cos(a) * 135;
    this.y = b.y + Math.sin(a) * 85;
  }
}

export class Citadel extends Boss {
  ringRot = 0;
  pods: Pod[];
  constructor(world: World, power = 1) {
    super(world, power);
    this.name = "CITADEL ARRAY";
    this.title = "Orbital Defense Platform";
    this.frame = "bosses/spaceStation_026";
    this.scale = 0.34;
    this.baseHp = 3400;
    this.radius = 56;
    this.color = [120, 200, 255];
    this.theme = [80, 170, 255];
    this.phaseAt = [1.01, 0.5];
    this.shape = "ring";
    this.homeY = 280;
    this.initBoss();
    const podHp = 420 * world.diff[1] * power;
    this.pods = [0, 1, 2, 3].map((i) => new Pod(this, i, podHp));
    this.parts = [...this.pods];
  }
  allPodsDown(): boolean {
    return !this.pods.some((p) => p.alive);
  }
  hit(dmg: number, x?: number, y?: number): number {
    if (this.phase === 0) {
      if (x !== undefined && y !== undefined && Math.random() < 0.5) this.world.fx.sparks(x, y, [120, 200, 255], 2, 160);
      return 0;
    }
    return super.hit(dmg, x, y);
  }
  priorityParts(): Part[] {
    return this.phase === 0 ? this.pods.filter((q) => q.alive) : [];
  }
  statusNote(): [string, RGB] | null {
    if (this.phase === 0 && this.state === "fight") return ["SHIELDED  -  DESTROY THE TURRET PODS", [140, 200, 255]];
    return super.statusNote();
  }
  onPartDestroyed(pod: Part): void {
    const w = this.world;
    w.fx.explode(pod.x, pod.y, 150, ORANGE);
    w.audio.play("explode_big");
    w.fx.shake(0.4);
    w.addScore(2000, pod.x, pod.y, "+2000");
    w.haptic("medium");
    if (this.allPodsDown()) {
      this.enterPhase(1);
      w.banner("CORE EXPOSED", this.theme, 1.6, "", true);
    }
  }
  update(dt: number): void {
    this.ringRot += dt * (0.4 + 0.25 * this.phase);
    for (const p of this.pods) p.place();
    super.update(dt);
  }
  move(dt: number): void {
    this.glide(W / 2 + Math.sin(this.t * 0.3) * 120, this.homeY + Math.sin(this.t * 0.7) * 24, 1, dt);
  }
  attacks(): (() => Script)[] {
    if (this.phase === 0) return [this.podVolley, this.flower, this.podRings];
    if (this.phase === 1) return [this.flower, this.curtain, this.layMines, this.ringBurst];
    return [this.rotatingBeams, this.flower, this.curtain, this.layMines];
  }
  *podVolley(): Script {
    for (let k = 0; k < 6; k++) {
      for (const p of this.pods) if (p.alive) this.shot(p.x, p.y, this.pAim(p.x, p.y), 300, MAGENTA, 6, 12, { shape: "orb" });
      this.world.audio.play("enemy_shoot", 0.8);
      yield 0.3;
    }
  }
  *podRings(): Script {
    for (let k = 0; k < 2; k++) {
      for (const p of this.pods) if (p.alive) for (let i = 0; i < 8; i++) this.shot(p.x, p.y, k * 0.4 + (i * TAU) / 8, 170, ORANGE, 6, 12);
      this.world.audio.play("enemy_heavy", 0.8);
      yield 0.8;
    }
  }
  *flower(): Script {
    const streams = 6 + this.phase;
    let a = fxr(0, TAU);
    const dd = rng.sign();
    for (let i = 0; i < 36; i++) {
      for (let k = 0; k < streams; k++) this.shot(this.x, this.y, a + (k * TAU) / streams, 190, [120, 190, 255], 6, 12);
      a += 0.11 * dd;
      yield 0.09;
    }
  }
  *curtain(): Script {
    for (let k = 0; k < 5; k++) {
      const n = 12;
      for (let i = 0; i < n; i++) this.shot(this.x, this.y + 40, Math.PI / 2 + (i - (n - 1) / 2) * 0.16, 170, VIOLET, 7, 14, { turn: 0.35 * (k % 2 ? 1 : -1) });
      this.world.audio.play("enemy_heavy", 0.7);
      yield 0.6;
    }
  }
  *ringBurst(): Script {
    for (let k = 0; k < 4; k++) {
      const n = 26;
      for (let i = 0; i < n; i++) this.shot(this.x, this.y, (i * TAU) / n + k * 0.11, 150 + 30 * k, PINK, 6, 12);
      yield 0.4;
    }
  }
  *layMines(): Script {
    for (let i = 0; i < 2 + this.phase; i++) this.world.spawn(new Mine(this.world, this.x + fxr(-180, 180), this.y + 40));
    this.world.audio.play("spawn");
    yield 1;
  }
  *rotatingBeams(): Script {
    const w = this.world;
    w.audio.play("laser_charge");
    const dd = rng.sign();
    const base = fxr(0, TAU);
    for (let i = 0; i < 4; i++)
      this.beams.push(new Beam(this.x, this.y, base + (i * TAU) / 4, 1.3, 4.5, 26, [90, 180, 255], 2000, 28, 0.42 * dd, () => [this.x, this.y]));
    yield 1.3;
    w.audio.play("beam");
    for (let i = 0; i < 20; i++) {
      if (i % 3 === 0) this.shot(this.x, this.y, this.pAim(), 240, MAGENTA, 6, 12, { shape: "orb" });
      yield 0.22;
    }
    yield 0.5;
  }
  draw(d: Draw, ox: number, oy: number): void {
    const x = this.x + ox;
    const y = this.y + oy;
    d.glow(L.GLOW, x, y, 190, this.theme, 0.3);
    for (let k = 0; k < 2; k++) d.img(L.BOSS, "bosses/spaceStation_018", x, y, 0.42, this.ringRot * 0.6 + (k * Math.PI) / 2);
    this.drawBody(d, ox, oy);
    d.img(L.BOSS, "bosses/spaceStation_029", x, y + 5, 0.36);
    if (this.phase === 0 && this.state !== "dying") {
      const pulse = 0.5 + 0.5 * Math.sin(this.t * 4);
      d.circle(L.BOSS, x, y, 66, 3, [90, 180, 255]);
      d.glow(L.BOSS, x, y, 74, [60, 140, 255], 0.35 + 0.2 * pulse);
    } else d.glow(L.BOSS, x, y + 5, 40, [255, 80, 120], 0.8 + 0.2 * Math.sin(this.t * 10));
    for (const p of this.pods) {
      if (!p.alive) continue;
      const px = p.x + ox;
      const py = p.y + oy;
      d.glow(L.BOSS, px, py, 34, [255, 90, 90], 0.5);
      d.img(L.BOSS, "bosses/spaceStation_006", px, py, 0.38);
      d.circle(L.BOSS, px, py, 6, 0, [255, 80, 80]);
      if (p.flash > 0) d.flash(L.BOSS, "bosses/spaceStation_006", px, py, 0.38, 0, 0.8);
      const fw = 50;
      d.rect(L.BOSS, px - fw / 2, py - 38, fw, 5, [40, 20, 30]);
      d.rect(L.BOSS, px - fw / 2, py - 38, (fw * Math.max(0, p.hp ?? 0)) / p.maxHp, 5, [255, 90, 90]);
    }
  }
}

// =============================================================================================
export class HiveQueen extends Boss {
  groups: SwarmGroup[] = [];
  constructor(world: World, power = 1) {
    super(world, power);
    this.name = "HIVE QUEEN";
    this.title = "Xenoform Brood Carrier";
    this.frame = "bosses/spaceShips_002";
    this.scale = 0.72;
    this.baseHp = 5400;
    this.radius = 74;
    this.color = VIOLET;
    this.theme = [200, 80, 255];
    this.shape = "orb";
    this.initBoss();
  }
  attacks(): (() => Script)[] {
    const base: (() => Script)[] = [this.spores, this.crossSpirals, this.brood];
    if (this.phase >= 1) base.push(this.blinkAssault, this.curvingFans);
    if (this.phase >= 2) base.push(this.bulletRain, this.blinkAssault);
    return base;
  }
  move(dt: number): void {
    this.glide(W / 2 + Math.sin(this.t * 0.5) * 190, this.homeY + Math.sin(this.t) * 50, 1.2, dt);
  }
  update(dt: number): void {
    super.update(dt);
    for (const g of this.groups) g.update(dt, this.world.player);
    this.groups = this.groups.filter((g) => g.t < 12);
    if (this.state === "fight" && Math.random() < 0.3) {
      const a = fxr(0, TAU);
      this.world.fx.particles.emit(this.x + Math.cos(a) * 90, this.y + Math.sin(a) * 60, 0, 30, 0.8, 18, 4, [150, 60, 220], "dot", 1);
    }
  }
  *spores(): Script {
    for (let k = 0; k < 2 + this.phase; k++) {
      for (let i = 0; i < 5; i++) this.shot(this.x, this.y + 40, Math.PI / 2 + (i - 2) * 0.5, 140, [200, 90, 255], 10, 16, { home: 0.9, life: 4.5 });
      this.world.audio.play("enemy_heavy", 0.8);
      yield 0.9;
    }
  }
  *crossSpirals(): Script {
    let a = 0;
    for (let i = 0; i < 40; i++) {
      for (let k = 0; k < 3; k++) {
        const b = a + (k * TAU) / 3;
        this.shot(this.x, this.y, b, 200, PINK, 6, 12, { turn: 0.5, shape: "star" });
        this.shot(this.x, this.y, -b, 200, VIOLET, 6, 12, { turn: -0.5, shape: "star" });
      }
      a += 0.2;
      yield 0.09;
    }
  }
  *curvingFans(): Script {
    for (let k = 0; k < 4; k++) {
      const n = 11;
      const base = this.pAim();
      for (let i = 0; i < n; i++) this.shot(this.x, this.y + 30, base + (i - (n - 1) / 2) * 0.12, 260, MAGENTA, 6, 12, { turn: 0.6 * (k % 2 ? 1 : -1) });
      yield 0.5;
    }
  }
  *brood(): Script {
    const w = this.world;
    const n = 6 + 2 * this.phase;
    const g = new SwarmGroup(this.x, this.y + 60, rng.sign() * 120);
    this.groups.push(g);
    for (let i = 0; i < n; i++) {
      const s = new Swarmer(w, g, i, n);
      s.x = this.x;
      s.y = this.y + 40;
      w.spawn(s);
    }
    w.audio.play("spawn");
    yield 1.5;
  }
  *blinkAssault(): Script {
    const w = this.world;
    for (let k = 0; k < 2 + this.phase; k++) {
      w.audio.play("teleport");
      for (let i = 0; i < 6; i++) {
        this.alpha = 1 - i / 6;
        yield 0.04;
      }
      w.fx.ring(this.x, this.y, 120, 10, 0.3, this.theme, 3);
      this.x = fxr(150, W - 150);
      this.y = fxr(160, 360) + BOSS_Y;
      w.fx.ring(this.x, this.y, 10, 160, 0.35, this.theme, 3);
      for (let i = 0; i < 6; i++) {
        this.alpha = (i + 1) / 6;
        yield 0.04;
      }
      this.alpha = 1;
      const n = 22;
      for (let i = 0; i < n; i++) this.shot(this.x, this.y, (i * TAU) / n, 220, VIOLET, 7, 14);
      yield 0.6;
    }
  }
  *bulletRain(): Script {
    for (let i = 0; i < 60; i++) {
      this.shot(fxr(20, W - 20), -10, Math.PI / 2 + fxr(-0.1, 0.1), fxr(170, 250), PINK, 6, 12);
      if (i % 8 === 0) this.shot(this.x, this.y, this.pAim(), 280, MAGENTA, 8, 14);
      yield 0.05;
    }
  }
  draw(d: Draw, ox: number, oy: number): void {
    d.glow(L.GLOW, this.x + ox, this.y + oy, this.visualW() * 0.75, this.theme, 0.35 + 0.1 * Math.sin(this.t * 3));
    this.drawBody(d, ox, oy, 0xd6a6ff);
  }
}

export type BossClass = new (world: World, power?: number) => Boss;
export type { BulletShape };
export { H };
