// Yuletide bosses for WHITEOUT: KRAMPUS (chains, coal, the Naughty List, the sack) and THE RED SLEIGH
// (a storm-corrupted Santa: present bombs - some secretly NICE - candy canes, charging reindeer, chimney rain).
import { Draw, L } from "../core/draw";
import { W, H, RGB, TAU, GOLD, clamp } from "../core/config";
import { rng, fxr } from "../core/rng";
import { Scout } from "./enemies";
import { Beam, Bullet } from "./projectiles";
import { Boss, Part, Script, BOSS_Y } from "./bosses";
import type { World } from "./world";
import { setRage } from "./aiart";

const EMBER: RGB = [255, 120, 40];
const COAL: RGB = [255, 90, 40];

// =============================================================================================
export class Krampus extends Boss {
  sackPull = 0;
  rampage = 0;
  marks: { x: number; t: number }[] = [];
  constructor(world: World, power = 1) {
    super(world, power);
    this.name = "KRAMPUS";
    this.title = "The Yuletide Horror";
    this.frame = "krampus";
    this.scale = 0.82;
    this.baseHp = 5600;
    this.radius = 86;
    this.theme = [220, 50, 70];
    this.color = [220, 50, 70];
    this.shape = "coal";
    this.initBoss();
  }
  pull(x: number, y: number): [number, number] {
    if (this.sackPull <= 0) return [0, 0];
    const sx = this.x + 120;
    const sy = this.y + 80;
    const dx = sx - x;
    const dy = sy - y;
    const d = Math.hypot(dx, dy) || 1;
    const s = Math.min(180, 36000 / Math.max(d, 140));
    return [(dx / d) * s, (dy / d) * s];
  }
  statusNote(): [string, RGB] | null {
    if (this.sackPull > 0) return ["THE SACK PULLS YOU IN  -  RESIST!", [255, 140, 120]];
    if (this.marks.length) return ["YOU'RE ON THE NAUGHTY LIST", [255, 90, 90]];
    return super.statusNote();
  }
  update(dt: number): void {
    super.update(dt);
    this.sackPull = Math.max(0, this.sackPull - dt);
    for (const m of this.marks) m.t += dt;
    this.marks = this.marks.filter((m) => m.t < 1.4);
    if (this.state === "fight" && Math.random() < 0.2)
      this.world.fx.particles.emit(this.x + fxr(-90, 90), this.y + 100, fxr(-20, 20), fxr(-60, -20), 0.8, 8, 2, EMBER, "dot");
  }
  move(dt: number): void {
    if (this.rampage > 0) return;
    this.glide(W / 2 + Math.sin(this.t * 0.55) * 150, this.homeY + Math.sin(this.t * 1.3) * 30, 1.2, dt);
  }
  enterPhase(p: number): void {
    super.enterPhase(p);
    this.sackPull = 0;
    if (p === 1) this.morph("THE NAUGHTY LIST", 1.4);
    else if (p === 2) {
      this.morph("UNCHAINED FRENZY", 1.8);
      this.world.fx.doFlash(0.5, [255, 60, 60]);
    }
  }
  attacks(): (() => Script)[] {
    const a: (() => Script)[] = [this.chainWhip, this.coalBarrage, this.bellToll];
    if (this.phase >= 1) a.push(this.naughtyList, this.sackSnatch);
    if (this.phase >= 2) a.push(this.rampageRun, this.chainWhip);
    return a;
  }
  *chainWhip(): Script {
    const w = this.world;
    const side = rng.sign();
    const base = this.pAim();
    w.audio.play("dash", 0.6);
    for (let i = 0; i < 22; i++) {
      const a = base + side * (-0.9 + (i / 21) * 1.8);
      for (let k = 1; k <= 7; k++)
        if ((i + k) % 2 === 0) this.shot(this.x + Math.cos(a) * (40 + k * 36), this.y + Math.sin(a) * (40 + k * 36), a, 40 + k * 18, [200, 200, 215], 6, 12, { shape: "ring", life: 3 });
      yield 0.035;
    }
    yield 0.7;
  }
  *coalBarrage(): Script {
    for (let i = 0; i < 6 + this.phase * 2; i++) {
      this.shell(this.x + fxr(-60, 60), this.y + 60, Math.PI / 2 + fxr(-0.8, 0.8), fxr(200, 300), COAL, fxr(0.7, 1.1), 9, 180, EMBER, 12, 16);
      this.world.audio.play("enemy_heavy", 0.5);
      yield 0.28;
    }
  }
  *bellToll(): Script {
    for (let r = 0; r < 3; r++) {
      const gap = this.pAim() + fxr(-0.7, 0.7);
      for (let i = 0; i < 24; i++) {
        const a = (i * TAU) / 24;
        if (Math.abs(((a - gap + Math.PI * 3) % TAU) - Math.PI) < 0.32) continue;
        this.shot(this.x, this.y, a, 180, GOLD, 7, 13, { shape: "star" });
      }
      this.world.audio.play("ui_select", 0.8);
      this.world.fx.ring(this.x, this.y, 30, 220, 0.4, GOLD, 4);
      yield 0.6;
    }
  }
  *naughtyList(): Script {
    const w = this.world;
    w.banner("NAUGHTY!", [255, 80, 80], 1.2, "COAL INCOMING", true);
    w.audio.play("laser_charge", 0.6);
    for (let i = 0; i < 14; i++) {
      const x = clamp(w.player.x + fxr(-40, 40), 20, W - 20);
      this.marks.push({ x, t: 0 });
      yield 0.12;
      this.shot(x, -12, Math.PI / 2, 420, COAL, 11, 16, { shape: "coal" });
      yield 0.1;
    }
    yield 0.6;
  }
  *sackSnatch(): Script {
    const w = this.world;
    this.sackPull = 3.2;
    w.audio.play("teleport");
    for (let i = 0; i < 4 + this.phase; i++) {
      const s = new Scout(w, this.x + 120, this.y + 80);
      s.frame = "enemies/enemyRed2";
      s.color = [220, 50, 70];
      w.spawn(s);
      yield 0.5;
    }
    yield 1.2;
  }
  *rampageRun(): Script {
    const w = this.world;
    this.rampage = 1;
    const dir = this.x < W / 2 ? 1 : -1;
    for (let i = 0; i < 34; i++) {
      this.x = clamp(this.x + dir * 18, 100, W - 100);
      this.y += (300 + BOSS_Y + Math.sin(i * 0.4) * 40 - this.y) * 0.2;
      if (i % 3 === 0) this.shot(this.x, this.y + 60, Math.PI / 2 + fxr(-0.4, 0.4), 260, COAL, 10, 15);
      w.fx.particles.emit(this.x, this.y, 0, 0, 0.4, 50, 10, [255, 70, 70], "flare");
      yield 0.04;
    }
    this.rampage = 0;
    w.fx.shake(0.5);
    yield 0.7;
  }
  draw(d: Draw, ox: number, oy: number): void {
    for (const m of this.marks) {
      const k = 1 - m.t / 1.4;
      d.rect(L.GLOW, m.x + ox - 16, 0, 32, H, [255, 40, 40], 0.08 * k);
      d.text(L.GLOW, "!", m.x + ox, 30 + oy, 26, [255, 80, 80], 0.5, 0.5, k, "title");
    }
    const x = this.x + ox;
    const y = this.y + oy;
    d.glow(L.GLOW, x, y, 190, this.rampage ? [255, 60, 60] : this.theme, 0.4);
    // chains hanging from the shoulders
    for (const s of [-1, 1])
      for (let i = 0; i < 6; i++) d.tex(L.BOSS, "chainlink", x + s * (80 + Math.sin(this.t * 3 + i) * 6), y + 40 + i * 18, 0.9, Math.PI / 2, 1, 0xb0b4c0);
    const sw = this.sackPull > 0 ? 1.15 + 0.08 * Math.sin(this.t * 20) : 1;
    d.tex(L.BOSS, "sack", x + 120, y + 80, 0.7 * sw, Math.sin(this.t * 2) * 0.1);
    if (this.sackPull > 0) d.glow(L.BOSS, x + 120, y + 80, 90, [255, 90, 60], 0.5);
    this.drawBody(d, ox, oy);
  }
}

// =============================================================================================
interface Present {
  b: Bullet;
  tag: object;
  fuse: number;
  nice: boolean;
}
export class RedSleigh extends Boss {
  deer: Part[];
  dir = 1;
  heading = 0;
  presents: Present[] = [];
  charging = -1;
  chargeTo: [number, number] = [0, 0];
  constructor(world: World, power = 1) {
    super(world, power);
    this.name = "THE RED SLEIGH";
    this.title = "Santa, Lost to the Storm";
    this.frame = "sleigh";
    this.scale = 0.95;
    this.baseHp = 6400;
    this.radius = 80;
    this.theme = [255, 70, 70];
    this.color = [255, 70, 70];
    this.shape = "cane";
    this.score = 70000;
    this.initBoss();
    this.deer = [0, 1, 2, 3].map((i) => {
      const lead = i === 3;
      const q = new Part(this.x, this.y, 30, lead ? 700 * world.diff[1] * power : null, lead ? 1 : 0.4, 22);
      q.breakable = lead;
      q.showBar = lead;
      return q;
    });
    this.parts = [...this.deer];
  }
  /** Reindeer fly ahead of the sleigh along its heading. */
  deerPos(i: number): [number, number] {
    const a = this.heading;
    const d = 150 + i * 74;
    return [this.x + Math.cos(a) * d + Math.sin(this.t * 6 + i) * 4, this.y + Math.sin(a) * d * 0.5 - 30 + Math.cos(this.t * 5 + i) * 6];
  }
  update(dt: number): void {
    const px = this.x;
    super.update(dt);
    const vx = (this.x - px) / Math.max(dt, 1e-4);
    if (Math.abs(vx) > 15) this.dir = vx > 0 ? 1 : -1;
    const want = this.dir > 0 ? 0 : Math.PI;
    this.heading += (((want - this.heading + Math.PI * 3) % TAU) - Math.PI) * Math.min(1, 3 * dt);
    this.deer.forEach((q, i) => {
      if (i === this.charging) {
        q.x += (this.chargeTo[0] - q.x) * Math.min(1, 5 * dt);
        q.y += (this.chargeTo[1] - q.y) * Math.min(1, 5 * dt);
      } else {
        const [tx, ty] = this.deerPos(i);
        q.x += (tx - q.x) * Math.min(1, 8 * dt);
        q.y += (ty - q.y) * Math.min(1, 8 * dt);
      }
    });
    // presents
    const keep: Present[] = [];
    for (const p of this.presents) {
      if (p.b.tag !== p.tag || !p.b.alive) continue;
      p.fuse -= dt;
      if (p.fuse > 0) {
        keep.push(p);
        continue;
      }
      p.b.alive = false;
      const w = this.world;
      if (p.nice) {
        w.drop(p.b.x, p.b.y, rng.weighted(["shield", "repair", w.player.weapon, "missiles", "bomb"], [5, 3, 2, 1, 1]));
        w.fx.text(p.b.x, p.b.y - 20, "NICE!", [120, 255, 160], 20, 1);
        w.fx.burst(p.b.x, p.b.y, [120, 255, 160], 20, 260, 0.5, 12, "spark");
        w.audio.play("gift", 0.7);
      } else {
        const off = fxr(0, TAU);
        for (let i = 0; i < 12; i++) this.shot(p.b.x, p.b.y, off + (i * TAU) / 12, 190, GOLD, 7, 13, { shape: "star" });
        w.fx.ring(p.b.x, p.b.y, 6, 80, 0.3, GOLD, 3);
        w.audio.play("explode_small", 0.5, p.b.x / W);
      }
    }
    this.presents = keep;
  }
  move(dt: number): void {
    // figure-eight flight across the top of the screen
    this.glide(W / 2 + Math.sin(this.t * 0.55) * 150, this.homeY + 30 + Math.sin(this.t * 1.1) * 70, 1.6, dt);
  }
  enterPhase(p: number): void {
    super.enterPhase(p);
    this.charging = -1;
    if (p === 1) this.morph("RUNAWAY REINDEER", 1.4);
    else if (p === 2) this.morph("NAUGHTY OR NICE", 1.8);
  }
  attacks(): (() => Script)[] {
    const a: (() => Script)[] = [this.presentBombs, this.candyCanes, this.chimneyRain];
    if (this.phase >= 1) a.push(this.reindeerCharge);
    if (this.phase >= 2) a.push(this.hohoho, this.presentBombs);
    return a;
  }
  *presentBombs(): Script {
    const w = this.world;
    const niceChance = this.phase >= 2 ? 0.3 : 0.2;
    for (let i = 0; i < 5 + this.phase; i++) {
      const b = w.enemyShot(this.x, this.y + 40, Math.PI / 2 + fxr(-0.9, 0.9), fxr(200, 290), [255, 80, 80], 14, 16, { accel: -220, shape: "orb" });
      if (b) {
        const nice = rng.chance(niceChance);
        b.frame = nice ? "gift_green" : rng.pick(["gift_red", "gift_blue"]);
        b.scale = 0.38;
        b.rotate = false;
        const tag = {};
        b.tag = tag;
        this.presents.push({ b, tag, fuse: fxr(0.9, 1.3), nice });
      }
      w.audio.play("enemy_heavy", 0.5);
      yield 0.3;
    }
    yield 0.6;
  }
  *candyCanes(): Script {
    for (let r = 0; r < 4; r++) {
      const a = this.pAim();
      for (let i = 0; i < 7; i++) this.shot(this.x, this.y + 30, a + (i - 3) * 0.13, 260 + r * 20, [255, 255, 255], 8, 13);
      this.world.audio.play("enemy_shoot", 0.7);
      yield 0.45;
    }
  }
  *chimneyRain(): Script {
    const xs = [fxr(50, W / 3), fxr(W / 3, (2 * W) / 3), fxr((2 * W) / 3, W - 50)];
    for (let t = 0; t < 6; t++) {
      for (const x of xs) this.world.fx.particles.emit(x, 10, fxr(-10, 10), 40, 0.6, 14, 30, [120, 110, 120], "smoke", 1);
      yield 0.1;
    }
    for (let k = 0; k < 14; k++) {
      for (const x of xs) this.shot(x + fxr(-10, 10), -10, Math.PI / 2, 300, [255, 255, 255], 8, 13, { shape: "cane" });
      yield 0.12;
    }
  }
  *reindeerCharge(): Script {
    const w = this.world;
    for (let i = 0; i < 4; i++) {
      const q = this.deer[i];
      if (!q.alive) continue;
      const p = w.player;
      const tx = p.x;
      const ty = Math.min(H * 0.62, p.y - 160);
      this.beams.push(new Beam(q.x, q.y, Math.atan2(ty - q.y, tx - q.x), 0.5, 0, 50, [255, 120, 120], Math.hypot(tx - q.x, ty - q.y), 0));
      yield 0.5;
      w.audio.play("dash", 0.7);
      this.charging = i;
      this.chargeTo = [tx, ty];
      yield 0.55;
      for (let k = 0; k < 10; k++) this.shot(q.x, q.y, (k * TAU) / 10, 170, [255, 220, 200], 6, 12, { shape: "star" });
      this.charging = -1;
      yield 0.3;
    }
  }
  *hohoho(): Script {
    const w = this.world;
    for (let r = 0; r < 3; r++) {
      w.fx.text(this.x, this.y - 70, "HO!", [255, 255, 255], 30, 0.7);
      for (let i = 0; i < 26; i++) this.shot(this.x, this.y, (i * TAU) / 26 + r * 0.12, 190 + r * 25, r % 2 ? GOLD : [255, 90, 90], 7, 13, { shape: "star" });
      w.fx.shake(0.3);
      w.audio.play("enemy_heavy", 0.8);
      yield 0.55;
    }
  }
  finalExplosion(): void {
    const w = this.world;
    const x = this.x;
    const y = this.y;
    super.finalExplosion();
    // the sack bursts: a pile of gifts for the player
    const kinds = ["shield", "repair", "invincible", "double", "bomb", w.player.weapon];
    kinds.forEach((k, i) => w.drop(x + (i - kinds.length / 2) * 46, y + 30, k));
    w.banner("MERRY WHITEOUT", GOLD, 3, "THE STORM IS OVER");
  }
  draw(d: Draw, ox: number, oy: number): void {
    const x = this.x + ox;
    const y = this.y + oy;
    d.glow(L.GLOW, x, y, 170, this.theme, 0.35);
    // reins
    const lead = this.deer[0];
    d.line(L.BOSS, x + this.dir * 60, y - 10, lead.x + ox, lead.y + oy, 2, [220, 190, 120], 0.9);
    this.deer.forEach((q, i) => {
      if (!q.alive) return;
      const flip = this.dir < 0;
      d.imgS(L.BOSS, "reindeer", q.x + ox, q.y + oy, 0.66, 0.66, 0, 1, 0xffffff, 0, "reindeer", flip);
      if (i === 3) {
        // the lead reindeer's glowing red nose (breakable)
        const nx = q.x + ox + (flip ? -1 : 1) * 2;
        d.glow(L.BOSS, nx, q.y + oy - 28, 30, [255, 40, 40], 0.7 + 0.3 * Math.sin(this.t * 8));
        d.circle(L.BOSS, nx, q.y + oy - 28, 8, 0, [255, 60, 60]);
      }
      if (q.flash > 0) d.flash(L.BOSS, "reindeer", q.x + ox, q.y + oy, 0.66, 0, 0.6, 0xffffff, "reindeer");
    });
    const flipS = this.dir < 0;
    d.imgS(L.BOSS, "sleigh", x, y, this.scale, this.scale, 0, this.alpha, 0xffffff, 0, "sleigh", flipS);
    if (this.flash > 0) d.flash(L.BOSS, "sleigh", x, y, this.scale, 0, 0.38, 0xffffff, "sleigh", this.scale, this.scale, flipS);
    if (this.state === "dying" && Math.floor(this.dieT * 14) % 2 === 0) d.flash(L.BOSS, "sleigh", x, y, this.scale, 0, 0.43, 0xffffff, "sleigh", this.scale, this.scale, flipS);
    if (Math.random() < 0.5) this.world.fx.particles.emit(this.x - this.dir * 100, this.y + 50, -this.dir * 60, fxr(10, 40), 0.9, 8, 2, GOLD, "spark");
    this.drawPartBars(d, ox, oy, [255, 90, 90]);
  }
}

// =============================================================================================
/** WHITEOUT finale: Krampus rides the Red Sleigh. Each phase thickens the blizzard; Krampus can be knocked
 *  off the sleigh (breakable rider) and climbs back on at the next phase. */
export class YuleStorm extends RedSleigh {
  rider: Part;
  sackPull = 0;
  rampage = 0;
  marks: { x: number; t: number }[] = [];
  gustT = 6;
  constructor(world: World, power = 1) {
    super(world, power);
    this.name = "YULE STORM";
    this.title = "Krampus Rides the Red Sleigh";
    this.baseHp = 8800;
    this.radius = 84;
    this.theme = [255, 60, 80];
    this.score = 120000;
    this.phaseAt = [0.7, 0.36];
    this.initBoss();
    this.rider = new Part(this.x, this.y, 46, 1500 * world.diff[1] * power, 1, 20);
    this.rider.breakable = true;
    this.rider.showBar = true;
    this.parts = [...this.deer, this.rider];
  }
  riderPos(): [number, number] {
    return [this.x - this.dir * 62, this.y - 52 + Math.sin(this.t * 4) * 4];
  }
  pull(x: number, y: number): [number, number] {
    return Krampus.prototype.pull.call(this as unknown as Krampus, x, y);
  }
  statusNote(): [string, RGB] | null {
    if (this.sackPull > 0) return ["THE SACK PULLS YOU IN  -  RESIST!", [255, 140, 120]];
    if (this.marks.length) return ["YOU'RE ON THE NAUGHTY LIST", [255, 90, 90]];
    if (!this.rider.alive) return ["KRAMPUS IS DOWN  -  HIT THE SLEIGH!", GOLD];
    return super.statusNote();
  }
  update(dt: number): void {
    super.update(dt);
    const [rx, ry] = this.riderPos();
    this.rider.x = rx;
    this.rider.y = ry;
    this.sackPull = Math.max(0, this.sackPull - dt);
    for (const m of this.marks) m.t += dt;
    this.marks = this.marks.filter((m) => m.t < 1.4);
    if (this.state !== "fight") return;
    const w = this.world;
    // the storm worsens with every phase
    this.gustT -= dt;
    if (this.gustT <= 0) {
      this.gustT = [9, 6.5, 4.5][this.phase] ?? 6;
      w.bg.gust = rng.sign() * (120 + 80 * this.phase);
      if (this.phase >= 2) w.startWhiteout(2.2);
    }
    if (this.rider.alive && Math.random() < 0.25) w.fx.particles.emit(rx + fxr(-30, 30), ry + 30, fxr(-20, 20), fxr(-60, -20), 0.8, 8, 2, EMBER, "dot");
  }
  enterPhase(p: number): void {
    super.enterPhase(p);
    const w = this.world;
    this.sackPull = 0;
    w.bg.snow = [0.6, 0.9, 1][p] ?? 1;
    if (p === 1) {
      w.banner("THE STORM DEEPENS", [200, 230, 255], 2, "WIND AND SNOW PUSH YOUR SHIP", true);
      w.startWhiteout(2.5);
    } else if (p === 2) {
      w.bg.setTheme("crimson");
      w.fx.doFlash(0.5, [255, 60, 60]);
      setRage(w.scene, "krampus"); // the rider unleashes too
    }
    if (!this.rider.alive) {
      this.rider.alive = true;
      this.rider.hp = this.rider.maxHp;
      w.fx.text(this.x, this.y - 90, "KRAMPUS CLIMBS BACK ON", [255, 120, 120], 20, 1.4, -40);
    }
  }
  onPartDestroyed(part: Part): void {
    super.onPartDestroyed(part);
    if (part === this.rider) {
      const w = this.world;
      w.banner("KRAMPUS THROWN OFF", GOLD, 1.6, "HIS ATTACKS STOP UNTIL THE NEXT PHASE", true);
      for (let i = 0; i < 3; i++) w.drop(part.x + (i - 1) * 50, part.y, rng.pick(["shield", "repair", w.player.weapon]));
    }
  }
  attacks(): (() => Script)[] {
    const k = Krampus.prototype;
    const a: (() => Script)[] = [this.presentBombs, this.candyCanes];
    if (this.phase >= 1) a.push(this.reindeerCharge, this.chimneyRain);
    if (this.phase >= 2) a.push(this.hohoho);
    if (this.rider.alive) {
      a.push(k.chainWhip, k.bellToll);
      if (this.phase >= 1) a.push(k.coalBarrage, k.naughtyList);
      if (this.phase >= 2) a.push(k.sackSnatch);
    }
    return a;
  }
  finalExplosion(): void {
    super.finalExplosion();
    this.world.banner("MERRY WHITEOUT", GOLD, 3.4, "KRAMPUS AND THE SLEIGH ARE DEFEATED  -  THE STORM IS OVER");
  }
  draw(d: Draw, ox: number, oy: number): void {
    for (const m of this.marks) {
      const k = 1 - m.t / 1.4;
      d.rect(L.GLOW, m.x + ox - 16, 0, 32, H, [255, 40, 40], 0.08 * k);
      d.text(L.GLOW, "!", m.x + ox, 30 + oy, 26, [255, 80, 80], 0.5, 0.5, k, "title");
    }
    super.draw(d, ox, oy);
    const q = this.rider;
    if (q.alive) {
      const flip = this.dir < 0;
      d.glow(L.BOSS, q.x + ox, q.y + oy, 80, [220, 50, 70], 0.35);
      d.imgS(L.BOSS, "krampus", q.x + ox, q.y + oy, 0.4, 0.4, 0, this.alpha, 0xffffff, 0, this.texOf("krampus"), flip);
      if (q.flash > 0) d.flash(L.BOSS, "krampus", q.x + ox, q.y + oy, 0.4, 0, 0.5, 0xffffff, this.texOf("krampus"));
      const sw = this.sackPull > 0 ? 1.15 + 0.08 * Math.sin(this.t * 20) : 1;
      d.tex(L.BOSS, "sack", this.x + 120 + ox, this.y + 80 + oy, 0.55 * sw, Math.sin(this.t * 2) * 0.1);
      if (this.sackPull > 0) d.glow(L.BOSS, this.x + 120 + ox, this.y + 80 + oy, 90, [255, 90, 60], 0.5);
    }
  }
}
