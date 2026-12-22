// Transforming bosses: Gemini Twins (fusion), Leviathan (serpent -> ouroboros -> shed), Mirage Engine (decoys),
// ARES-7 Warframe (jet -> siege -> berserk, breakable cannons) and Omega Singularity (bastion -> cage -> black hole).
import { Draw, L, skinned } from "../core/draw";
import { W, H, RGB, TAU, MAGENTA, ORANGE, GOLD, PINK, wrapAngle } from "../core/config";
import { rng, fxr } from "../core/rng";
import { Enemy, Scout } from "./enemies";
import { Beam, faceDown } from "./projectiles";
import { Boss, Part, Piece, Script, BOSS_Y } from "./bosses";
import type { World } from "./world";

const P = "bosses/parts/";
const DEG = Math.PI / 180;

// =============================================================================================
export class Gemini extends Boss {
  static CYAN_T: RGB = [70, 210, 255];
  static GOLD_T: RGB = [255, 190, 60];
  sep = 300;
  spin = 0;
  fused = false;
  dive = 0;
  pa: Piece;
  pb: Piece;
  core: Piece;
  ta: Part;
  tb: Part;
  constructor(world: World, power = 1) {
    super(world, power);
    this.name = "GEMINI TWINS";
    this.title = "Castor & Pollux  -  Linked Destroyers";
    this.frame = P + "spaceShips_009";
    this.scale = 0.42;
    this.baseHp = 4200;
    this.radius = 48;
    this.theme = [90, 220, 255];
    this.color = [90, 220, 255];
    this.ghost = true;
    this.shape = "crescent";
    this.homeY = 260;
    this.initBoss();
    this.pa = this.addPiece(new Piece("A", P + "spaceShips_009", 0.42, -150, 0, 0, Gemini.CYAN_T, false, 0x8fe3ff));
    this.pb = this.addPiece(new Piece("B", P + "spaceShips_009", 0.42, 150, 0, 0, Gemini.GOLD_T, false, 0xffd98a));
    this.core = this.addPiece(new Piece("core", P + "spaceShips_007", 0.55, 0, -16, 0, [200, 120, 255], false, 0xe8c8ff));
    this.core.visible = false;
    this.ta = new Part(0, 0, 40, null, 1, 30);
    this.tb = new Part(0, 0, 40, null, 1, 30);
    this.parts = [this.ta, this.tb];
  }
  twin(k: number): [number, number] {
    const p = k === 0 ? this.pa : this.pb;
    return [this.x + p.x, this.y + p.y];
  }
  update(dt: number): void {
    if (!this.fused) {
      if (this.morphT > 0) {
        this.spin += dt * (3 + 9 * (1 - this.morphT / 2.2));
        this.sep += (0 - this.sep) * Math.min(1, 1.6 * dt);
      } else if (this.phase === 0) {
        this.spin = Math.sin(this.t * 0.6) * 0.45;
        this.sep += (300 - this.sep) * Math.min(1, 2 * dt);
      } else {
        this.spin += dt * 0.9;
        this.sep += (240 - this.sep) * Math.min(1, 2 * dt);
      }
      const c = Math.cos(this.spin);
      const s = Math.sin(this.spin);
      const h = this.sep / 2;
      this.pa.to(-c * h, -s * h, 0, true);
      this.pb.to(c * h, s * h, 0, true);
    }
    super.update(dt);
    if (!this.fused) {
      [this.ta.x, this.ta.y] = this.twin(0);
      [this.tb.x, this.tb.y] = this.twin(1);
    }
  }
  move(dt: number): void {
    if (this.fused) {
      this.glide(W / 2 + Math.sin(this.t * 0.5) * 200, this.homeY + Math.sin(this.t * 1.1) * 50, 1.4, dt);
      return;
    }
    const ty = this.homeY + (H * 0.62 - this.homeY) * this.dive;
    this.glide(W / 2 + Math.sin(this.t * 0.4) * (this.phase ? 60 : 110), ty, 1.2, dt);
  }
  morphMove(dt: number): void {
    this.glide(W / 2, 270, 1.5, dt);
  }
  enterPhase(p: number): void {
    super.enterPhase(p);
    this.dive = 0;
    if (p === 2) this.morph("FUSION  -  GEMINI PRIME", 2.2);
  }
  onMorphDone(): void {
    this.fused = true;
    this.ghost = false;
    this.parts = [];
    this.r = 70;
    this.core.visible = true;
    this.pa.to(-80, 8, -35 * DEG);
    this.pb.to(80, 8, 35 * DEG);
    this.rigK = 4;
    this.frame = P + "spaceShips_007";
    this.scale = 0.55;
    const w = this.world;
    w.fx.explode(this.x, this.y, 260, [200, 120, 255], "sonic");
    w.fx.shake(0.8);
    w.banner("GEMINI PRIME", [200, 120, 255], 1.6, "", true);
  }
  attacks(): (() => Script)[] {
    if (this.fused) return [this.primeNova, this.splitBeams, this.primeHelix, this.homingPair];
    const base: (() => Script)[] = [this.crossfire, this.mirrorFans, this.twinRings];
    if (this.phase >= 1) base.push(this.laserLink, this.orbitSpiral, this.laserLink);
    return base;
  }
  col(k: number): RGB {
    return k === 0 ? Gemini.CYAN_T : Gemini.GOLD_T;
  }
  *crossfire(): Script {
    for (let i = 0; i < 10 + 2 * this.phase; i++) {
      const k = i % 2;
      const [x, y] = this.twin(k);
      const a = this.pAim(x, y);
      for (const dd of [-0.12, 0, 0.12]) this.shot(x, y, a + dd, 320, this.col(k), 6, 12);
      this.world.audio.play("enemy_shoot", 0.7, x / W);
      yield 0.24;
    }
  }
  *mirrorFans(): Script {
    const p = this.world.player;
    for (let r = 0; r < 4; r++) {
      for (const k of [0, 1]) {
        const [x, y] = this.twin(k);
        const tx = k === 0 ? p.x : W - p.x;
        const a = Math.atan2(p.y - y, tx - x);
        for (let i = 0; i < 7; i++) this.shot(x, y, a + (i - 3) * 0.14, 250, this.col(k), 7, 13);
      }
      this.world.audio.play("enemy_heavy", 0.8);
      yield 0.6;
    }
  }
  *twinRings(): Script {
    for (let r = 0; r < 3; r++) {
      for (const k of [0, 1]) {
        const [x, y] = this.twin(k);
        for (let i = 0; i < 14; i++) this.shot(x, y, (i * TAU) / 14 + r * 0.2 + k * 0.1, 190, this.col(k), 6, 12);
      }
      this.world.audio.play("enemy_heavy", 0.7);
      yield 0.55;
    }
  }
  *orbitSpiral(): Script {
    let a = 0;
    for (let i = 0; i < 40; i++) {
      for (const k of [0, 1]) {
        const [x, y] = this.twin(k);
        this.shot(x, y, a + k * Math.PI, 210, this.col(k), 6, 12);
        this.shot(x, y, -a + k * Math.PI, 210, this.col(k), 6, 12);
      }
      a += 0.23;
      yield 0.08;
    }
  }
  *laserLink(): Script {
    const w = this.world;
    w.audio.play("laser_charge");
    let [ax, ay] = this.twin(0);
    let [bx, by] = this.twin(1);
    const beam = new Beam(ax, ay, Math.atan2(by - ay, bx - ax), 1.2, 4.2, 22, [170, 240, 255], Math.hypot(bx - ax, by - ay), 26, 0, () => this.twin(0));
    this.beams.push(beam);
    while (beam.alive) {
      [ax, ay] = this.twin(0);
      [bx, by] = this.twin(1);
      beam.angle = Math.atan2(by - ay, bx - ax);
      beam.length = Math.hypot(bx - ax, by - ay);
      if (beam.active) this.dive = Math.min(1, this.dive + 0.012);
      yield 0.02;
    }
    while (this.dive > 0) {
      this.dive = Math.max(0, this.dive - 0.04);
      yield 0.03;
    }
    yield 0.4;
  }
  *primeNova(): Script {
    for (let r = 0; r < 4; r++) {
      const n = 30;
      const gap = this.pAim() + fxr(-0.7, 0.7);
      for (let i = 0; i < n; i++) {
        const a = (i * TAU) / n;
        if (Math.abs(wrapAngle(a - gap)) < 0.34) continue;
        this.shot(this.x, this.y, a, 200, [200, 120, 255], 7, 14);
      }
      this.world.audio.play("enemy_heavy", 0.9);
      yield 0.75;
    }
  }
  *splitBeams(): Script {
    const w = this.world;
    w.audio.play("laser_charge");
    for (const dd of [-1, 1])
      this.beams.push(new Beam(this.x, this.y, Math.PI / 2 + dd * 1.0, 1.2, 3.2, 30, dd < 0 ? Gemini.CYAN_T : Gemini.GOLD_T, 2200, 30, -dd * 0.38, () => [this.x, this.y + 30]));
    yield 1.2;
    w.audio.play("beam");
    for (let i = 0; i < 10; i++) {
      this.shot(this.x, this.y, this.pAim(), 280, PINK, 7, 13, { shape: "orb" });
      yield 0.32;
    }
    yield 0.4;
  }
  *primeHelix(): Script {
    for (let i = 0; i < 70; i++) {
      const base = Math.PI / 2 + Math.sin(i * 0.18) * 0.8;
      this.shot(this.x - 34, this.y + 20, base, 240, Gemini.CYAN_T, 6, 12);
      this.shot(this.x + 34, this.y + 20, Math.PI - base, 240, Gemini.GOLD_T, 6, 12);
      yield 0.05;
    }
  }
  *homingPair(): Script {
    for (let r = 0; r < 3; r++) {
      for (const k of [-1, 1])
        for (let i = 0; i < 3; i++)
          this.shot(this.x + k * 60, this.y, Math.PI / 2 + k * (0.6 + i * 0.3), 150, k < 0 ? Gemini.CYAN_T : Gemini.GOLD_T, 10, 16, { home: 0.8, life: 5, shape: "orb" });
      this.world.audio.play("enemy_heavy", 0.8);
      yield 0.9;
    }
  }
  draw(d: Draw, ox: number, oy: number): void {
    if (!this.fused) {
      const [ax, ay] = this.twin(0);
      const [bx, by] = this.twin(1);
      const k = 0.5 + 0.5 * Math.sin(this.t * 9);
      d.line(L.BOSS, ax + ox, ay + oy, bx + ox, by + oy, 2, [40 + 60 * k, 110, 160]);
      d.glow(L.BOSS, (ax + bx) / 2 + ox, (ay + by) / 2 + oy, 28, [150, 220, 255], 0.6 + 0.3 * k);
      this.flash = 0;
    } else d.glow(L.GLOW, this.x + ox, this.y + oy, 150, [200, 120, 255], 0.35 + 0.1 * Math.sin(this.t * 3));
    this.drawRig(d, ox, oy);
    if (!this.fused)
      for (const [q, p] of [[this.ta, this.pa], [this.tb, this.pb]] as [Part, Piece][])
        if (q.flash > 0) d.flash(L.BOSS, p.frame, q.x + ox, q.y + oy, p.scale, p.a, 0.55);
  }
}

// =============================================================================================
interface Seg extends Part {
  a: number;
}
export class Leviathan extends Boss {
  static N = 14;
  static SP = 30;
  segs: Seg[] = [];
  form = "serpent";
  speed = 300;
  coilA = 0;
  coilR = 170;
  cx = W / 2;
  cy = 360 + BOSS_Y;
  diveTo: [number, number] | null = null;
  constructor(world: World, power = 1) {
    super(world, power);
    this.name = "LEVIATHAN";
    this.title = "Void Serpent";
    this.frame = P + "spaceShips_004";
    this.scale = 0.38;
    this.baseHp = 5000;
    this.radius = 42;
    this.theme = [80, 230, 150];
    this.color = [80, 230, 150];
    this.shape = "shard";
    this.homeY = 260;
    this.initBoss();
    for (let i = 0; i < Leviathan.N; i++) {
      const q = new Part(this.x, this.y - (i + 1) * Leviathan.SP, 20, null, 0.35, 22) as Seg;
      q.a = 0;
      this.segs.push(q);
    }
    this.parts = [...this.segs];
  }
  update(dt: number): void {
    super.update(dt);
    if (this.state === "dying") return;
    if (this.form === "coil" && this.morphT <= 0) {
      const n = this.segs.length;
      this.segs.forEach((q, i) => {
        const a = this.coilA - ((i + 1) * TAU) / (n + 1);
        q.x += (this.cx + Math.cos(a) * this.coilR - q.x) * Math.min(1, 8 * dt);
        q.y += (this.cy + Math.sin(a) * this.coilR * 0.75 - q.y) * Math.min(1, 8 * dt);
      });
    } else {
      let px = this.x;
      let py = this.y;
      for (const q of this.segs) {
        const dx = q.x - px;
        const dy = q.y - py;
        const d = Math.hypot(dx, dy) || 1;
        if (d > Leviathan.SP) {
          q.x = px + (dx / d) * Leviathan.SP;
          q.y = py + (dy / d) * Leviathan.SP;
        }
        px = q.x;
        py = q.y;
      }
    }
    let px = this.x;
    let py = this.y;
    for (const q of this.segs) {
      q.a = faceDown(q.x - px, q.y - py);
      px = q.x;
      py = q.y;
    }
  }
  steer(tx: number, ty: number, speed: number, turn: number, dt: number): number {
    const dx = tx - this.x;
    const dy = ty - this.y;
    const d = Math.hypot(dx, dy) || 1;
    this.vx += ((dx / d) * speed - this.vx) * Math.min(1, turn * dt);
    this.vy += ((dy / d) * speed - this.vy) * Math.min(1, turn * dt);
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    return d;
  }
  move(dt: number): void {
    if (this.form === "coil") {
      this.coilA += dt * (0.9 + 0.2 * this.phase);
      this.coilR = 170 + Math.sin(this.t * 0.8) * 40;
      this.x = this.cx + Math.cos(this.coilA) * this.coilR;
      this.y = this.cy + Math.sin(this.coilA) * this.coilR * 0.75;
      return;
    }
    if (this.diveTo) {
      const d = this.steer(this.diveTo[0], this.diveTo[1], 760, 5, dt);
      if (d < 50 || this.y > H - 160) this.diveTo = null;
      return;
    }
    this.steer(W / 2 + Math.sin(this.t * 0.55) * 270, 320 + BOSS_Y + Math.sin(this.t * 1.15) * 190, this.speed, 2.2, dt);
    this.x = Math.min(W - 50, Math.max(50, this.x));
  }
  morphMove(dt: number): void {
    if (this.form === "coil") {
      this.steer(this.cx + Math.cos(this.coilA) * this.coilR, this.cy + Math.sin(this.coilA) * this.coilR * 0.75, 420, 4, dt);
      const n = this.segs.length;
      this.segs.forEach((q, i) => {
        const a = this.coilA - ((i + 1) * TAU) / (n + 1);
        const k = Math.min(1, (1.2 + i * 0.12) * dt);
        q.x += (this.cx + Math.cos(a) * this.coilR - q.x) * k;
        q.y += (this.cy + Math.sin(a) * this.coilR * 0.75 - q.y) * k;
      });
    } else this.steer(W / 2, 260 + BOSS_Y, 280, 3, dt);
  }
  enterPhase(p: number): void {
    super.enterPhase(p);
    this.diveTo = null;
    if (p === 1) {
      this.form = "coil";
      this.coilA = Math.atan2((this.y - this.cy) / 0.75, this.x - this.cx);
      this.coilR = 170;
      this.morph("OUROBOROS COIL", 2);
    } else if (p === 2) {
      this.form = "serpent";
      this.speed = 400;
      this.morph("SHEDDING CARAPACE", 1.8);
      const w = this.world;
      const shed = this.segs.slice(8);
      this.segs = this.segs.slice(0, 8);
      this.parts = [...this.segs];
      shed.forEach((q, i) => {
        w.fx.explode(q.x, q.y, 90, this.theme);
        w.spawnLater(0.15 * i, () => new Scout(w, q.x, q.y));
      });
      w.audio.play("spawn");
    }
  }
  attacks(): (() => Script)[] {
    if (this.form === "coil") return [this.ringSalvo, this.vortex, this.headLance, this.ringSalvo];
    const base: (() => Script)[] = [this.venomSpit, this.bodyRipple, this.tailMines];
    if (this.phase >= 2) base.push(this.lunge, this.lunge, this.bodyRipple);
    return base;
  }
  *venomSpit(): Script {
    for (let r = 0; r < 5 + this.phase; r++) {
      const a = this.pAim();
      for (let i = 0; i < 5; i++) this.shot(this.x, this.y, a + (i - 2) * 0.15, 270, [120, 255, 160], 7, 13);
      this.world.audio.play("enemy_shoot", 0.8, this.x / W);
      yield 0.42;
    }
  }
  *bodyRipple(): Script {
    for (const q of [...this.segs]) {
      if (q.alive) {
        this.shot(q.x, q.y, this.pAim(q.x, q.y), 230, [200, 255, 120], 6, 12);
        this.shot(q.x, q.y, q.a - Math.PI / 2 + Math.PI, 160, [80, 200, 140], 5, 10);
      }
      yield 0.09;
    }
    yield 0.3;
  }
  *tailMines(): Script {
    for (let r = 0; r < 3; r++) {
      const q = this.segs[this.segs.length - 1];
      this.shell(q.x, q.y, Math.PI / 2 + fxr(-0.6, 0.6), 200, [120, 255, 160], 1.1, 10, 170);
      yield 0.5;
    }
  }
  *lunge(): Script {
    const w = this.world;
    const p = w.player;
    const tx = p.x;
    const ty = Math.min(H - 200, p.y);
    const a = Math.atan2(ty - this.y, tx - this.x);
    this.beams.push(new Beam(this.x, this.y, a, 0.75, 0, 40, [120, 255, 160], Math.hypot(tx - this.x, ty - this.y) + 60, 0));
    w.audio.play("laser_charge", 0.7);
    yield 0.75;
    w.audio.play("dash");
    this.diveTo = [tx, ty];
    for (let i = 0; i < 30 && this.diveTo; i++) yield 0.04;
    for (let i = 0; i < 16; i++) this.shot(this.x, this.y, (i * TAU) / 16, 180, [120, 255, 160], 6, 12);
    yield 0.6;
  }
  *ringSalvo(): Script {
    for (let r = 0; r < 3; r++) {
      for (const q of this.segs) {
        const a = Math.atan2(q.y - this.cy, q.x - this.cx);
        for (const dd of [-0.2, 0.2]) this.shot(q.x, q.y, a + dd, 170 + r * 25, [120, 255, 160], 6, 12);
      }
      this.world.audio.play("enemy_heavy", 0.8);
      yield 0.7;
    }
  }
  *vortex(): Script {
    for (let r = 0; r < 14; r++) {
      for (let i = 0; i < this.segs.length; i += 2) {
        const q = this.segs[i];
        const a = Math.atan2(q.y - this.cy, q.x - this.cx) + Math.PI / 2;
        this.shot(q.x, q.y, a, 150, [200, 255, 120], 6, 11, { turn: 0.9, life: 5 });
      }
      yield 0.22;
    }
  }
  *headLance(): Script {
    const w = this.world;
    w.audio.play("laser_charge");
    const beam = new Beam(this.x, this.y, this.pAim(), 1, 1.6, 30, [120, 255, 170], 2200, 30, 0, () => [this.x, this.y]);
    this.beams.push(beam);
    while (beam.alive) {
      beam.angle += Math.max(-0.02, Math.min(0.02, wrapAngle(this.pAim() - beam.angle)));
      yield 0.04;
    }
    yield 0.3;
  }
  draw(d: Draw, ox: number, oy: number): void {
    const flick = this.state === "dying" && Math.floor(this.dieT * 14) % 2 === 0;
    if (this.segs.length) {
      const q = this.segs[this.segs.length - 1];
      const tx = q.x + Math.cos(q.a + Math.PI / 2) * 24;
      const ty = q.y + Math.sin(q.a + Math.PI / 2) * 24;
      d.img(L.BOSS, P + "spaceParts_036", tx + ox, ty + oy, 0.4, q.a, 1, 0x9cffc8);
    }
    for (let i = this.segs.length - 1; i >= 0; i--) {
      const q = this.segs[i];
      const x = q.x + ox;
      const y = q.y + oy;
      d.glow(L.GLOW, x, y, 30, this.theme, 0.25 + 0.2 * Math.sin(this.t * 6 - i * 0.6));
      d.img(L.BOSS, P + "spaceBuilding_009", x, y, 0.38, q.a, 1, 0x9cffc8);
      if (q.flash > 0 || flick) d.flash(L.BOSS, P + "spaceBuilding_009", x, y, 0.38, q.a, 0.6);
      d.circle(L.BOSS, x, y, 4, 0, [170, 255, 200]);
    }
    if (this.form !== "coil" && Math.hypot(this.vx, this.vy) > 20) this.rot = faceDown(this.vx, this.vy);
    else if (this.form === "coil") this.rot = this.coilA;
    d.glow(L.GLOW, this.x + ox, this.y + oy, 100, this.theme, 0.35 + 0.1 * Math.sin(this.t * 3));
    this.drawBody(d, ox, oy, 0xa8ffc8);
  }
}

// =============================================================================================
interface Decoy extends Part {
  slot: number;
}
export class Mirage extends Boss {
  decoys: Decoy[] = [];
  slots: [number, number][] = [];
  slot = 0;
  fade = 1;
  decoyHp: number;
  constructor(world: World, power = 1) {
    super(world, power);
    this.name = "MIRAGE ENGINE";
    this.title = "Holographic Infiltrator";
    this.frame = P + "spaceShips_003";
    this.scale = 0.4;
    this.baseHp = 5400;
    this.radius = 46;
    this.theme = [80, 240, 220];
    this.color = [80, 240, 220];
    this.shape = "star";
    this.initBoss();
    this.decoyHp = 60 * world.diff[1] * power;
  }
  nDecoys(): number {
    return 2 + this.phase;
  }
  makeSlots(): [number, number][] {
    const n = this.nDecoys() + 1;
    const sp = Math.min(150, (W - 140) / Math.max(1, n - 1));
    const out: [number, number][] = [];
    for (let i = 0; i < n; i++) out.push([W / 2 + (i - (n - 1) / 2) * sp, 220 + BOSS_Y + 90 * ((i + this.phase) % 2)]);
    return out;
  }
  shuffle(): void {
    this.slots = this.makeSlots();
    const order = rng.shuffle([...this.slots.keys()]);
    this.slot = order[0];
    this.decoys = order.slice(1).map((k) => {
      const q = new Part(this.slots[k][0], this.slots[k][1], 44, this.decoyHp) as Decoy;
      q.showBar = false;
      q.slot = k;
      return q;
    });
    this.parts = [...this.decoys];
  }
  onPartDestroyed(q: Part): void {
    const w = this.world;
    w.fx.burst(q.x, q.y, this.theme, 30, 380, 0.6, 12, "spark", 1.2);
    w.fx.ring(q.x, q.y, 10, 140, 0.35, this.theme, 3);
    w.fx.text(q.x, q.y - 40, "HOLOGRAM", this.theme, 16, 0.8);
    w.audio.play("teleport", 0.7, q.x / W);
    w.addScore(300);
  }
  statusNote(): [string, RGB] | null {
    const n = this.decoys.filter((q) => q.alive).length;
    if (this.state === "fight" && n && this.morphT <= 0 && this.invuln <= 0 && this.stun <= 0)
      return [`${n} DECOYS  -  FIND THE REAL ONE`, this.theme];
    return super.statusNote();
  }
  update(dt: number): void {
    if (this.state === "fight" && !this.slots.length) this.shuffle();
    super.update(dt);
    if (this.slots.length && this.state === "fight") {
      const ph = this.t * 0.7;
      for (const q of this.decoys) {
        const [sx, sy] = this.slots[q.slot];
        q.x += (sx + Math.sin(ph + q.slot) * 30 - q.x) * Math.min(1, 3 * dt);
        q.y += (sy + Math.cos(ph * 1.3 + q.slot) * 20 - q.y) * Math.min(1, 3 * dt);
      }
    }
  }
  move(dt: number): void {
    if (!this.slots.length) return;
    const [sx, sy] = this.slots[this.slot];
    const ph = this.t * 0.7;
    this.glide(sx + Math.sin(ph + this.slot) * 30, sy + Math.cos(ph * 1.3 + this.slot) * 20, 3, dt, true);
  }
  canDamage(): boolean {
    return super.canDamage() && this.fade > 0.6;
  }
  emitters(): [number, number, number][] {
    return [[this.x, this.y, 1] as [number, number, number], ...this.decoys.filter((q) => q.alive).map((q) => [q.x, q.y, 0.6] as [number, number, number])];
  }
  attacks(): (() => Script)[] {
    const base: (() => Script)[] = [this.phantomFans, this.prismRings, this.vanish];
    if (this.phase >= 1) base.push(this.mirrorLances, this.vanish);
    if (this.phase >= 2) base.push(this.phantomSpirals, this.mirrorLances);
    return base;
  }
  enterPhase(p: number): void {
    super.enterPhase(p);
    this.morph("SPECTRAL SPLIT", 1.2);
    this.fade = 1;
    this.shuffle();
  }
  *vanish(): Script {
    const w = this.world;
    w.audio.play("teleport");
    for (let i = 0; i < 8; i++) {
      this.fade = 1 - (i + 1) / 8;
      yield 0.04;
    }
    this.shuffle();
    for (const q of this.decoys) [q.x, q.y] = this.slots[q.slot];
    [this.x, this.y] = this.slots[this.slot];
    yield 0.3;
    for (let i = 0; i < 8; i++) {
      this.fade = (i + 1) / 8;
      yield 0.04;
    }
    for (const [x, y, k] of this.emitters()) {
      w.fx.ring(x, y, 10, 120, 0.3, this.theme, 3);
      for (let i = 0; i < 12; i++) this.shot(x, y, (i * TAU) / 12, 170, k === 1 ? this.theme : [120, 200, 255], 6, 12);
    }
    yield 0.6;
  }
  *phantomFans(): Script {
    for (let r = 0; r < 3 + this.phase; r++) {
      for (const [x, y, k] of this.emitters()) {
        const a = Math.atan2(this.world.player.y - y, this.world.player.x - x);
        for (let i = 0; i < 5; i++) this.shot(x, y, a + (i - 2) * 0.17, 230 * (0.85 + 0.15 * k), this.theme, 6, 12);
      }
      this.world.audio.play("enemy_shoot", 0.8);
      yield 0.6;
    }
  }
  *prismRings(): Script {
    for (let r = 0; r < 3; r++) {
      for (const [x, y] of this.emitters())
        for (let i = 0; i < 10; i++) this.shot(x, y, (i * TAU) / 10 + r * 0.3, 160, [150, 120, 255], 6, 12, { turn: 0.4 * (1 - 2 * (r % 2)) });
      this.world.audio.play("enemy_heavy", 0.7);
      yield 0.7;
    }
  }
  *mirrorLances(): Script {
    const w = this.world;
    w.audio.play("laser_charge");
    const src = rng.shuffle(this.emitters());
    for (const [x, y] of src.slice(0, 2 + this.phase)) {
      const a = Math.atan2(w.player.y - y, w.player.x - x) + fxr(-0.2, 0.2);
      this.beams.push(new Beam(x, y, a, 1, 1.1, 22, [120, 255, 240], 2200, 26));
    }
    yield 2.4;
  }
  *phantomSpirals(): Script {
    let a = fxr(0, TAU);
    for (let i = 0; i < 36; i++) {
      for (const [x, y, k] of this.emitters()) {
        const c: RGB = k === 1 ? PINK : [120, 200, 255];
        this.shot(x, y, a, 190, c, 6, 11);
        this.shot(x, y, a + Math.PI, 190, c, 6, 11);
      }
      a += 0.21;
      yield 0.1;
    }
  }
  draw(d: Draw, ox: number, oy: number): void {
    if (this.fade <= 0.02) return;
    const glitch = Math.random() < 0.06;
    for (const q of this.decoys) {
      if (!q.alive) continue;
      const x = q.x + ox + (glitch ? fxr(-6, 6) : 0);
      const y = q.y + oy;
      d.glow(L.GLOW, x, y, 70, this.theme, 0.3 * this.fade);
      d.img(L.BOSS, this.frame, x, y, this.scale, 0, this.fade, 0x9cf5ea);
      if (q.flash > 0) d.flash(L.BOSS, this.frame, x, y, this.scale, 0, 0.55);
    }
    d.glow(L.GLOW, this.x + ox, this.y + oy, 70, this.theme, 0.3 * this.fade);
    this.alpha = this.fade;
    this.drawBody(d, ox, oy, 0x9cf5ea);
    this.alpha = 1;
  }
}

// =============================================================================================
type Lay = Record<string, [number, number, number]>;
const JET: Lay = { gunL: [-16, 15, 0], gunR: [16, 15, 0], wingL: [-44, -20, 18], wingR: [44, -20, -18], armL: [-26, -39, -8], armR: [26, -39, 8], body: [0, 0, 0] };
const SIEGE: Lay = { gunL: [-39, 69, 0], gunR: [39, 69, 0], wingL: [-111, -5, 62], wingR: [111, -5, -62], armL: [-69, 39, -28], armR: [69, 39, 28], body: [0, -5, 0] };
const BERSERK: Lay = { gunL: [-22, 63, 0], gunR: [22, 63, 0], armL: [-52, -27, 40], armR: [52, -27, -40], body: [0, 0, 0] };
export const ARES_LAYOUTS = { JET, SIEGE, BERSERK };

export class Ares extends Boss {
  form = "jet";
  blades: Part[] = [];
  cannons: Part[] = [];
  bladeR = 140;
  bladeSpin = 0;
  bladePush = 0;
  dashTo: [number, number] | null = null;
  constructor(world: World, power = 1) {
    super(world, power);
    this.name = "ARES-7 WARFRAME";
    this.title = "Transforming Assault Frame";
    this.frame = P + "spaceShips_006";
    this.scale = 0.42;
    this.baseHp = 5200;
    this.radius = 54;
    this.theme = [255, 70, 80];
    this.color = [255, 70, 80];
    this.shape = "needle";
    this.homeY = 230;
    this.initBoss();
    const sc = 0.56;
    const mk = (n: string, f: string, s: number, flip = false) => {
      const [x, y, a] = JET[n];
      return this.addPiece(new Piece(n, f, s, x, y, a * DEG, null, flip));
    };
    mk("gunL", P + "spaceParts_046", 0.45);
    mk("gunR", P + "spaceParts_046", 0.45);
    mk("wingL", P + "spaceParts_098", sc);
    mk("wingR", P + "spaceParts_098", sc, true);
    mk("armL", P + "spaceParts_097", sc);
    mk("armR", P + "spaceParts_097", sc, true);
    const body = mk("body", this.frame, this.scale);
    body.glow = [255, 90, 90];
  }
  layout(t: Lay): void {
    for (const p of this.rig) if (t[p.name]) p.to(t[p.name][0], t[p.name][1], t[p.name][2] * DEG);
  }
  gun(k: number): [number, number] {
    const p = this.piece(k === 0 ? "gunL" : "gunR");
    return [this.x + p.x, this.y + p.y + 20];
  }
  liveGuns(): number[] {
    if (this.form !== "siege") return [0, 1];
    return [0, 1].filter((k) => this.cannons[k]?.alive);
  }
  enterPhase(p: number): void {
    super.enterPhase(p);
    this.dashTo = null;
    if (p === 1) {
      this.form = "siege";
      this.layout(SIEGE);
      this.morph("SIEGE FORTRESS MODE", 2);
      const hp = 650 * this.world.diff[1] * this.power;
      this.cannons = [0, 1].map(() => {
        const q = new Part(0, 0, 26, hp);
        q.breakable = true;
        return q;
      });
      this.parts = [...this.cannons];
    } else if (p === 2) {
      this.form = "berserk";
      this.layout(BERSERK);
      this.morph("BERSERK  -  BLADES DEPLOYED", 2);
      this.blades = [0, 1].map(() => new Part(0, 0, 30, null, 0.25, 32));
      this.parts = [...this.blades];
      this.piece("gunL").visible = this.piece("gunR").visible = true;
    }
  }
  onPartDestroyed(part: Part): void {
    super.onPartDestroyed(part);
    const k = this.cannons.indexOf(part);
    if (k >= 0) this.piece(k === 0 ? "gunL" : "gunR").visible = false;
  }
  update(dt: number): void {
    if (this.form === "berserk" && this.state !== "dying") {
      this.bladeSpin += dt * (2.4 + 2.5 * this.bladePush);
      let r = this.bladeR + 110 * this.bladePush + 20 * Math.sin(this.t * 3);
      if (this.morphT > 0) r *= 1 - (this.morphT / 2) * 0.6;
      ["wingL", "wingR"].forEach((name, i) => {
        const a = this.bladeSpin + i * Math.PI;
        this.piece(name).to(Math.cos(a) * r, Math.sin(a) * r * 0.75, (this.bladeSpin * 7 + i * Math.PI) % TAU);
      });
      this.rigK = 10;
    }
    super.update(dt);
    this.blades.forEach((q, i) => {
      const p = this.piece(i === 0 ? "wingL" : "wingR");
      q.x = this.x + p.x;
      q.y = this.y + p.y;
    });
    this.cannons.forEach((q, i) => {
      [q.x, q.y] = this.gun(i);
      q.y -= 14;
    });
  }
  move(dt: number): void {
    if (this.form === "jet") {
      const tx = W / 2 + Math.sin(this.t * 0.85) * 240;
      this.glide(tx, 200 + Math.abs(Math.sin(this.t * 0.6)) * 90, 2.4, dt);
      const bank = Math.max(-25, Math.min(25, (tx - this.x) * 0.08));
      for (const p of this.rig) p.ta = (JET[p.name][2] + bank) * DEG;
    } else if (this.form === "siege") this.glide(W / 2 + Math.sin(this.t * 0.3) * 90, 240, 1.2, dt);
    else if (this.dashTo) {
      this.glide(this.dashTo[0], this.dashTo[1], 6, dt, true);
      if (Math.abs(this.x - this.dashTo[0]) + Math.abs(this.y - this.dashTo[1]) < 20) this.dashTo = null;
    } else this.glide(this.world.player.x * 0.6 + (W / 2) * 0.4, 260 + Math.sin(this.t * 1.4) * 50, 1.6, dt);
  }
  morphMove(dt: number): void {
    this.glide(W / 2, 250, 2, dt);
  }
  attacks(): (() => Script)[] {
    if (this.form === "jet") return [this.strafeBombs, this.missileSalvo, this.needleStream];
    if (this.form === "siege") {
      const a: (() => Script)[] = [this.artillery, this.bulletWall];
      if (this.liveGuns().length) a.push(this.cannonBeams, this.gatling);
      return a;
    }
    return [this.bladeStorm, this.dashSlash, this.needleStream, this.dashSlash, this.gatling];
  }
  *strafeBombs(): Script {
    for (let i = 0; i < 9; i++) {
      this.shell(this.x, this.y + 40, Math.PI / 2 + fxr(-0.25, 0.25), 260, ORANGE, 0.9, 10, 160);
      this.world.audio.play("enemy_shoot", 0.6, this.x / W);
      yield 0.3;
    }
  }
  *missileSalvo(): Script {
    for (let i = 0; i < 6; i++) {
      const side = i % 2 ? -1 : 1;
      this.shot(this.x + side * 40, this.y - 10, -Math.PI / 2 + side * 0.9, 220, [255, 140, 60], 9, 15, { home: 1.1, life: 4, shape: "orb" });
      this.world.audio.play("missile", 0.5);
      yield 0.18;
    }
    yield 0.8;
  }
  *needleStream(): Script {
    for (let i = 0; i < 18; i++) {
      for (const k of this.liveGuns()) {
        const [gx, gy] = this.gun(k);
        this.shot(gx, gy, this.pAim(gx, gy) + fxr(-0.05, 0.05), 430, [255, 220, 120], 5, 10);
      }
      if (i % 3 === 0) this.world.audio.play("enemy_shoot", 0.6);
      yield 0.09;
    }
  }
  *cannonBeams(): Script {
    const w = this.world;
    w.audio.play("laser_charge");
    for (const k of this.liveGuns()) {
      const dd = k === 0 ? -1 : 1;
      this.beams.push(new Beam(...this.gun(k), Math.PI / 2 + dd * 0.75, 1.2, 3.4, 30, [255, 80, 90], 2200, 32, -dd * 0.42, () => this.gun(k)));
    }
    yield 1.2;
    w.audio.play("beam");
    for (let i = 0; i < 8; i++) {
      this.shell(this.x, this.y, -Math.PI / 2 + fxr(-1, 1), 220, ORANGE, 0.8, 8, 150);
      yield 0.4;
    }
  }
  *artillery(): Script {
    for (let i = 0; i < 6 + this.phase; i++) {
      const [gx, gy] = this.gun(i % 2);
      this.shell(gx, gy, Math.PI / 2 + fxr(-0.8, 0.8), fxr(240, 360), [255, 120, 60], fxr(0.8, 1.3), 12, 170);
      this.world.audio.play("enemy_heavy", 0.6);
      yield 0.4;
    }
  }
  *bulletWall(): Script {
    for (let row = 0; row < 5; row++) {
      const gap = fxr(110, W - 110);
      for (let i = 0; i < 16; i++) {
        const x = 20 + (i * (W - 40)) / 15;
        if (Math.abs(x - gap) < 80) continue;
        this.shot(x, -8, Math.PI / 2, 170, [255, 80, 110], 7, 14, { shape: "orb" });
      }
      this.world.audio.play("enemy_heavy", 0.6);
      yield 1;
    }
  }
  *gatling(): Script {
    for (let i = 0; i < 30; i++) {
      const guns = this.liveGuns();
      if (!guns.length) return;
      const [gx, gy] = this.gun(guns[i % guns.length]);
      this.shot(gx, gy, this.pAim(gx, gy) + Math.sin(i * 0.5) * 0.25, 330, ORANGE, 6, 12);
      if (i % 4 === 0) this.world.audio.play("enemy_shoot", 0.6);
      yield 0.07;
    }
  }
  *bladeStorm(): Script {
    this.world.audio.play("laser_charge", 0.7);
    for (let i = 0; i < 60; i++) {
      this.bladePush = i < 45 ? Math.min(1, i / 20) : Math.max(0, (60 - i) / 15);
      if (i % 6 === 0)
        for (const q of this.blades) this.shot(q.x, q.y, Math.atan2(q.y - this.y, q.x - this.x), 180, [255, 120, 140], 6, 12);
      yield 0.05;
    }
    this.bladePush = 0;
  }
  *dashSlash(): Script {
    const w = this.world;
    const p = w.player;
    const tx = p.x;
    const ty = Math.min(H * 0.55, p.y - 240);
    this.beams.push(new Beam(this.x, this.y, Math.atan2(ty - this.y, tx - this.x), 0.6, 0, 70, [255, 90, 90], Math.hypot(tx - this.x, ty - this.y) + 80, 0));
    w.audio.play("laser_charge", 0.6);
    yield 0.6;
    w.audio.play("dash");
    this.dashTo = [tx, ty];
    for (let i = 0; i < 20 && this.dashTo; i++) {
      if (i % 2 === 0) w.fx.particles.emit(this.x, this.y, 0, 0, 0.35, 40, 8, [255, 90, 90], "flare");
      yield 0.03;
    }
    for (let i = 0; i < 18; i++) this.shot(this.x, this.y, (i * TAU) / 18, 210, [255, 90, 110], 6, 12);
    yield 0.5;
    this.dashTo = [this.x, 250 + BOSS_Y];
    yield 0.6;
  }
  draw(d: Draw, ox: number, oy: number): void {
    if (skinned(P + "spaceShips_006")) {
      // painted ARES-7: one full illustration per form; the Kenney limbs only mark gun / blade positions
      const want = this.form === "siege" ? "x/ares_siege" : this.form === "berserk" ? "x/ares_berserk" : P + "spaceShips_006";
      for (const p of this.rig) {
        if (p.name === "body") {
          p.frame = skinned(want) ? want : P + "spaceShips_006";
          p.ta = 0;
        } else p.visible = false;
      }
    }
    super.draw(d, ox, oy);
    if (this.form === "siege") {
      for (const q of this.cannons) {
        if (q.alive) d.glow(L.BOSS, q.x + ox, q.y + oy, 22, [255, 120, 80], 0.5 + 0.3 * Math.sin(this.t * 7));
        else if (Math.random() < 0.3) this.world.fx.particles.emit(q.x, q.y, fxr(-10, 10), -40, 0.6, 10, 26, [70, 60, 70], "smoke", 1);
      }
      this.drawPartBars(d, ox, oy, [255, 120, 90]);
    }
  }
}

// =============================================================================================
interface Panel extends Part {
  i: number;
  a: number;
}
export class Omega extends Boss {
  static N = 8;
  rot = 0;
  form = "bastion";
  panels: Panel[] = [];
  hole = 0;
  panelHp: number;
  constructor(world: World, power = 1) {
    super(world, power);
    this.name = "OMEGA SINGULARITY";
    this.title = "The Last Construct";
    this.frame = P + "spaceBuilding_007";
    this.scale = 1.0;
    this.baseHp = 6400;
    this.radius = 46;
    this.theme = [255, 120, 60];
    this.color = [255, 120, 60];
    this.score = 50000;
    this.shape = "star";
    this.homeY = 290;
    this.initBoss();
    this.panelHp = 300 * world.diff[1] * power;
    for (let i = 0; i < Omega.N; i++) this.panels.push(this.newPanel(i));
    this.parts = [...this.panels];
  }
  newPanel(i: number): Panel {
    const q = new Part(this.x, this.y, 28, this.panelHp) as Panel;
    q.i = i;
    q.a = 0;
    return q;
  }
  panelTarget(q: Panel): [number, number, number] {
    if (this.form === "bastion") {
      const a = this.rot + (q.i * TAU) / Omega.N;
      return [this.x + Math.cos(a) * 120, this.y + Math.sin(a) * 100, a];
    }
    if (this.form === "cage") {
      const x = 60 + (q.i * (W - 120)) / (Omega.N - 1);
      const y = 110 + 60 * Math.abs(Math.sin(this.t * 0.8 + q.i * 0.7));
      return [x, y, this.t * 1.5 + q.i * 0.8];
    }
    return [this.x, this.y, 0];
  }
  update(dt: number): void {
    this.rot += dt * (this.form === "bastion" ? 0.7 : 0.3);
    super.update(dt);
    const k = Math.min(1, (this.morphT > 0 ? 2 : 7) * dt);
    for (const q of this.panels) {
      const [tx, ty, ta] = this.panelTarget(q);
      q.x += (tx - q.x) * k;
      q.y += (ty - q.y) * k;
      q.a = ta;
    }
    if (this.form === "hole") {
      this.hole = Math.min(1, this.hole + dt * 0.6);
      if (this.state === "fight" && Math.random() < 0.7) {
        const a = fxr(0, TAU);
        const r = fxr(150, 300);
        this.world.fx.particles.emit(this.x + Math.cos(a) * r, this.y + Math.sin(a) * r,
          -Math.cos(a) * r * 1.6 - Math.sin(a) * 120, -Math.sin(a) * r * 1.6 + Math.cos(a) * 120, 0.55, 12, 3,
          rng.pick<RGB>([[255, 140, 60], [200, 90, 255]]), "dot");
      }
    }
  }
  statusNote(): [string, RGB] | null {
    if (this.form === "hole" && this.state === "fight" && this.morphT <= 0) return ["GRAVITY WELL  -  RESIST THE PULL", [220, 120, 255]];
    return super.statusNote();
  }
  pull(x: number, y: number): [number, number] {
    if (this.form !== "hole" || this.morphT > 0) return [0, 0];
    const dx = this.x - x;
    const dy = this.y - y;
    const d = Math.hypot(dx, dy) || 1;
    const s = Math.min(140, 26000 / Math.max(d, 140)) * this.hole;
    return [(dx / d) * s, (dy / d) * s];
  }
  move(dt: number): void {
    if (this.form === "bastion") this.glide(W / 2 + Math.sin(this.t * 0.35) * 150, this.homeY + Math.sin(this.t * 0.8) * 40, 1, dt);
    else if (this.form === "cage") this.glide(W / 2 + Math.sin(this.t * 0.6) * 230, 400 + Math.sin(this.t * 1.3) * 90, 1.3, dt);
    else this.glide(W / 2 + Math.sin(this.t * 0.3) * 140, 340 + Math.sin(this.t * 0.5) * 50, 0.8, dt);
  }
  morphMove(dt: number): void {
    this.glide(W / 2, 330, 1.5, dt);
  }
  enterPhase(p: number): void {
    super.enterPhase(p);
    const w = this.world;
    if (p === 1) {
      this.form = "cage";
      const alive = new Set(this.panels.filter((q) => q.alive).map((q) => q.i));
      for (let i = 0; i < Omega.N; i++) if (!alive.has(i)) this.panels.push(this.newPanel(i));
      this.panels = this.panels.filter((q) => q.alive);
      for (const q of this.panels) q.hp = q.maxHp = this.panelHp * 0.8;
      this.parts = [...this.panels];
      this.morph("CONTAINMENT CAGE", 2);
    } else if (p === 2) {
      this.form = "hole";
      this.morph("COLLAPSE  -  SINGULARITY", 2.6);
      for (const q of this.panels) if (q.alive) w.fx.particles.emit(q.x, q.y, 0, 0, 0.5, 60, 10, ORANGE, "flare");
    }
  }
  onMorphDone(): void {
    if (this.form === "hole") {
      const w = this.world;
      for (const q of this.panels) q.alive = false;
      this.panels = [];
      this.parts = [];
      w.fx.explode(this.x, this.y, 360, [200, 90, 255], "sonic");
      w.fx.shake(1);
      w.fx.doFlash(0.6, [200, 90, 255]);
    }
  }
  attacks(): (() => Script)[] {
    if (this.form === "bastion") return [this.panelVolley, this.coreRings, this.sweepBeam, this.orbitSpiral];
    if (this.form === "cage") return [this.cageCrossfire, this.laserGrid, this.coreShells, this.orbitSpiral];
    return [this.accretion, this.eventHorizon, this.hawkingBeams, this.accretion];
  }
  livePanels(): Panel[] {
    return this.panels.filter((q) => q.alive);
  }
  *panelVolley(): Script {
    for (let r = 0; r < 4; r++) {
      for (const q of this.livePanels()) this.shot(q.x, q.y, this.pAim(q.x, q.y), 260, ORANGE, 6, 12, { shape: "orb" });
      this.world.audio.play("enemy_shoot", 0.8);
      yield 0.45;
    }
  }
  *coreRings(): Script {
    for (let r = 0; r < 4; r++) {
      for (let i = 0; i < 22; i++) this.shot(this.x, this.y, (i * TAU) / 22 + r * 0.13, 170 + 20 * r, GOLD, 7, 13);
      this.world.audio.play("enemy_heavy", 0.8);
      yield 0.5;
    }
  }
  *sweepBeam(): Script {
    const w = this.world;
    w.audio.play("laser_charge");
    const dd = rng.sign();
    this.beams.push(new Beam(this.x, this.y, Math.PI / 2 - dd * 1.2, 1.2, 3, 34, [255, 130, 60], 2200, 32, dd * 0.8, () => [this.x, this.y]));
    yield 1.2;
    w.audio.play("beam");
    yield 3.2;
  }
  *orbitSpiral(): Script {
    let a = fxr(0, TAU);
    for (let i = 0; i < 45; i++) {
      for (let k = 0; k < 3; k++) this.shot(this.x, this.y, a + (k * TAU) / 3, 200, PINK, 6, 12);
      a += 0.19;
      yield 0.07;
    }
  }
  *cageCrossfire(): Script {
    const ps = this.livePanels();
    for (let r = 0; r < 2; r++) {
      for (const q of ps) {
        if (!q.alive) continue;
        const a = this.pAim(q.x, q.y);
        for (const dd of [-0.15, 0, 0.15]) this.shot(q.x, q.y, a + dd, 240, ORANGE, 6, 12, { shape: "orb" });
        this.world.audio.play("enemy_shoot", 0.5, q.x / W);
        yield 0.14;
      }
      yield 0.4;
    }
  }
  *laserGrid(): Script {
    const w = this.world;
    const ps = rng.shuffle(this.livePanels());
    if (!ps.length) {
      yield 0.5;
      return;
    }
    w.audio.play("laser_charge");
    for (const q of ps.slice(0, 3 + (ps.length > 5 ? 1 : 0)))
      this.beams.push(new Beam(q.x, q.y, Math.PI / 2, 1.1, 1.2, 30, [255, 120, 60], 2200, 30, 0, () => [q.x, q.y]));
    yield 1.1;
    w.audio.play("beam");
    yield 1.6;
  }
  *coreShells(): Script {
    for (let i = 0; i < 5; i++) {
      this.shell(this.x, this.y, this.pAim() + fxr(-0.5, 0.5), 260, GOLD, 0.9, 12, 160);
      this.world.audio.play("enemy_heavy", 0.6);
      yield 0.5;
    }
  }
  *accretion(): Script {
    for (let r = 0; r < 18; r++) {
      const a = fxr(0, TAU);
      for (let k = 0; k < 3; k++) {
        const b = a + (k * TAU) / 3;
        const x = this.x + Math.cos(b) * 460;
        const y = this.y + Math.sin(b) * 460;
        if (x > -40 && x < W + 40 && y > -40 && y < H + 40) this.shot(x, y, b + Math.PI + 0.5, 150, [200, 90, 255], 6, 12, { turn: 0.35, life: 3.2 });
      }
      yield 0.16;
    }
  }
  *eventHorizon(): Script {
    for (let r = 0; r < 5; r++) {
      for (let i = 0; i < 20; i++) this.shot(this.x, this.y, (i * TAU) / 20 + r * 0.2, 150, [255, 140, 60], 7, 13, { turn: 0.55 * (r % 2 ? 1 : -1) });
      this.world.audio.play("enemy_heavy", 0.8);
      yield 0.6;
    }
  }
  *hawkingBeams(): Script {
    const w = this.world;
    w.audio.play("laser_charge");
    const dd = rng.sign();
    const base = fxr(0, TAU);
    for (let i = 0; i < 3; i++)
      this.beams.push(new Beam(this.x, this.y, base + (i * TAU) / 3, 1.3, 4, 26, [210, 110, 255], 2200, 28, 0.5 * dd, () => [this.x, this.y]));
    yield 1.3;
    w.audio.play("beam");
    for (let i = 0; i < 12; i++) {
      this.shot(this.x, this.y, this.pAim(), 230, GOLD, 7, 13);
      yield 0.32;
    }
  }
  draw(d: Draw, ox: number, oy: number): void {
    const x = this.x + ox;
    const y = this.y + oy;
    const flick = this.state === "dying" && Math.floor(this.dieT * 14) % 2 === 0;
    if (this.form !== "hole" || this.hole < 0.5) {
      d.glow(L.GLOW, x, y, 170, this.theme, 0.35 + 0.1 * Math.sin(this.t * 3));
      for (let k = 0; k < 2; k++) d.img(L.BOSS, P + "spaceStation_018", x, y, 0.62, this.rot * (k ? 1 : -1.4) + (k * Math.PI) / 2, 1, 0xffc8a0);
    }
    if (this.form === "hole") {
      const h = this.hole;
      d.glow(L.GLOW, x, y, 140 + 60 * h, [170, 70, 255], 0.5 * h + 0.2);
      d.circle(L.BOSS, x, y, 52 + 4 * Math.sin(this.t * 8), 3, [255, 170, 90]);
      d.circle(L.BOSS, x, y, 48, 0, [4, 0, 10]);
      d.img(L.BOSS, this.frame, x, y, this.scale * 0.95, this.t * 2, 1, 0x30103c);
      d.circle(L.BOSS, x, y, 28 * h, 0, [0, 0, 0]);
      if (this.flash > 0) d.circle(L.BOSS, x, y, 48, 4, [255, 255, 255]);
    } else {
      this.drawBody(d, ox, oy);
      d.glow(L.BOSS, x, y, 44, [255, 220, 120], 0.7 + 0.3 * Math.sin(this.t * 10));
      if (flick) d.flash(L.BOSS, this.frame, x, y, this.scale, 0, 0.5);
    }
    for (const q of this.panels) {
      if (!q.alive) continue;
      const px = q.x + ox;
      const py = q.y + oy;
      d.glow(L.BOSS, px, py, 36, [255, 90, 60], 0.35);
      d.img(L.BOSS, P + "spaceBuilding_006", px, py, 0.32, q.a);
      if (q.flash > 0) d.flash(L.BOSS, P + "spaceBuilding_006", px, py, 0.32, q.a, 0.7);
    }
    this.drawPartBars(d, ox, oy);
  }
}

export { Enemy, MAGENTA };
