// Enemy classes with distinct AI, plus asteroid and mine hazards. Ported from the desktop game and re-laid-out
// for a 720-wide portrait playfield.
import { Draw, L, ADD, BulletShape, skinned } from "../core/draw";
import { W, H, RGB, TAU, MAGENTA, ORANGE, RED, PURPLE, clamp, wrapAngle } from "../core/config";
import { rng } from "../core/rng";
import { faceDown } from "./projectiles";
import type { World } from "./world";

export interface ShotOpts {
  turn?: number;
  accel?: number;
  home?: number;
  life?: number;
  shape?: BulletShape;
  frost?: boolean;
}

export const aim = (sx: number, sy: number, tx: number, ty: number): number => Math.atan2(ty - sy, tx - sx);

export class Enemy {
  frame = "enemies/enemyRed1";
  scale = 0.6;
  baseHp = 20;
  score = 100;
  radius = 22;
  armor = 0;
  drop = 0.06;
  color: RGB = ORANGE;
  isHazard = false;
  isBoss = false;
  ghost = false;
  ramDamage = 20;
  shape: BulletShape = "orb";

  x: number;
  y: number;
  vx = 0;
  vy = 0;
  hp = 1;
  maxHp = 1;
  r = 22;
  alive = true;
  t = 0;
  flash = 0;
  rot = 0;
  alpha = 1;
  fireMult = 1;
  frozen = 0; // WHITEOUT frost effects slow enemies

  constructor(public world: World, x: number, y: number) {
    this.x = x;
    this.y = y;
  }

  /** Call at the end of subclass constructors (after fields are set). */
  init(): this {
    const w = this.world;
    this.maxHp = this.hp = this.baseHp * w.diff[1] * w.hpScale * w.hpMult;
    this.r = this.radius;
    this.fireMult = w.diff[2] * w.rateScale;
    return this;
  }

  get player() {
    return this.world.player;
  }

  shoot(angle: number, speed = 260, color: RGB = MAGENTA, radius = 6, dmg = 12, o: ShotOpts = {}): void {
    this.world.enemyShot(this.x, this.y, angle, speed, color, radius, dmg, { shape: this.shape, ...o });
  }
  ring(n: number, speed: number, color: RGB = MAGENTA, offset = 0, radius = 6, dmg = 12): void {
    for (let i = 0; i < n; i++) this.shoot(offset + (TAU * i) / n, speed, color, radius, dmg);
  }
  fan(center: number, n: number, spread: number, speed: number, color: RGB = MAGENTA, radius = 6, dmg = 12): void {
    for (let i = 0; i < n; i++) this.shoot(center + (i - (n - 1) / 2) * spread, speed, color, radius, dmg);
  }
  aimP(): number {
    const p = this.player;
    return aim(this.x, this.y, p.x, p.y);
  }
  faceVelocity(): void {
    if (Math.abs(this.vx) + Math.abs(this.vy) > 5) this.rot = faceDown(this.vx, this.vy);
  }
  onScreen(): boolean {
    return this.x > -40 && this.x < W + 40 && this.y > -40 && this.y < H + 40;
  }

  hit(dmg: number, x?: number, y?: number): number {
    if (!this.alive) return 0;
    dmg *= 1 - this.armor;
    this.hp -= dmg;
    this.flash = 0.08;
    if (this.armor > 0 && x !== undefined && y !== undefined) {
      this.world.fx.sparks(x, y, [255, 230, 150], 3, 260);
      this.world.audio.play("armor", 0.6);
    }
    if (this.hp <= 0) this.die();
    return dmg;
  }

  die(): void {
    this.alive = false;
    const w = this.world;
    w.onEnemyKilled(this);
    const size = Math.max(60, this.visualW() * 1.4);
    w.fx.explode(this.x, this.y, size, this.color);
    w.audio.play(size < 110 ? "explode_small" : "explode_big", 1, this.x / W);
    w.fx.shake(size < 110 ? 0.12 : 0.3);
    w.haptic(size < 110 ? "light" : "medium");
    if (size >= 110 && !this.isHazard) {
      // heavy kill: a beat of freeze-frame and a white shock ring sell the impact
      w.hitstop(0.045);
      w.fx.ring(this.x, this.y, 10, size * 1.3, 0.28, [255, 255, 255], 3);
    }
  }

  visualW(): number {
    return this.world.frameW(this.frame) * this.scale;
  }

  update(dt: number): void {
    this.t += dt;
    this.flash = Math.max(0, this.flash - dt);
    const slow = this.frozen > 0 ? 0.45 : 1;
    this.frozen = Math.max(0, this.frozen - dt);
    this.think(dt * slow);
    this.x += this.vx * dt * slow;
    this.y += this.vy * dt * slow;
    if (this.t > 2 && !(this.x > -200 && this.x < W + 200 && this.y > -260 && this.y < H + 120)) this.alive = false;
  }

  think(_dt: number): void {}

  draw(d: Draw, ox: number, oy: number): void {
    const x = this.x + ox;
    const y = this.y + oy;
    d.img(L.ENEMY, this.frame, x, y, this.scale, this.rot, this.alpha);
    if (this.flash > 0) d.flash(L.ENEMY, this.frame, x, y, this.scale, this.rot, this.alpha * 0.9);
    if (this.frozen > 0) d.flash(L.ENEMY, this.frame, x, y, this.scale, this.rot, 0.35 * this.alpha, 0xbfe6ff);
  }

  drawGlow(d: Draw, ox: number, oy: number): void {
    d.glow(L.GLOW, this.x + ox, this.y + oy - 8, this.r * 1.3, this.color, 0.45 * this.alpha);
  }
}

// ------------------------------------------------------------------------------------------
export class Scout extends Enemy {
  speed: number;
  heading = Math.PI / 2;
  committed = false;
  shot: boolean;
  constructor(world: World, x: number, y: number) {
    super(world, x, y);
    this.frame = "enemies/enemyRed1";
    this.scale = 0.48;
    this.baseHp = 12;
    this.score = 100;
    this.radius = 18;
    this.color = [255, 90, 70];
    this.drop = 0.04;
    this.speed = rng.range(240, 300) * (1 + 0.15 * (world.rateScale - 1));
    this.shot = rng.chance(0.5);
    this.init();
  }
  think(dt: number): void {
    const p = this.player;
    if (!this.committed) {
      const want = aim(this.x, this.y, p.x, p.y);
      const diff = wrapAngle(want - this.heading);
      this.heading += clamp(diff, -2.4 * dt, 2.4 * dt);
      if (this.y > p.y - 200 || this.t > 5) this.committed = true;
    }
    this.speed += 110 * dt;
    this.vx = Math.cos(this.heading) * this.speed;
    this.vy = Math.sin(this.heading) * this.speed;
    this.faceVelocity();
    if (this.shot && this.y > 160 && this.y < 420) {
      this.shot = false;
      this.shoot(this.aimP(), 300, ORANGE, 5, 10);
    }
    if (Math.random() < 0.5)
      this.world.fx.particles.emit(this.x - this.vx * 0.04, this.y - this.vy * 0.04, 0, 0, 0.18, 10, 2, [255, 90, 50], "dot");
  }
}

export class Fighter extends Enemy {
  slotY: number;
  cx: number;
  amp = rng.range(80, 190);
  freq = rng.range(0.5, 0.9);
  phase = rng.range(0, TAU);
  cool = rng.range(1, 2);
  burst = 0;
  burstT = 0;
  life = rng.range(13, 17);
  constructor(world: World, x: number, y: number, slotY?: number) {
    super(world, x, y);
    this.frame = "enemies/enemyBlue2";
    this.scale = 0.52;
    this.baseHp = 34;
    this.score = 200;
    this.radius = 24;
    this.color = [90, 140, 255];
    this.drop = 0.11;
    this.slotY = slotY ?? rng.range(110, H * 0.32);
    this.cx = x;
    this.init();
  }
  think(dt: number): void {
    if (this.t < this.life) {
      const tx = clamp(this.cx + Math.sin(this.t * this.freq + this.phase) * this.amp, 50, W - 50);
      const ty = this.slotY + Math.sin(this.t * 1.7) * 18;
      this.vx = (tx - this.x) * 3;
      this.vy = (ty - this.y) * 2.5;
    } else {
      this.vy = Math.min(this.vy + 400 * dt, 420);
      this.vx *= 0.98;
    }
    this.cool -= dt * this.fireMult;
    if (this.cool <= 0 && this.y > 30) {
      this.cool = 1.9;
      this.burst = 3;
    }
    if (this.burst > 0) {
      this.burstT -= dt;
      if (this.burstT <= 0) {
        this.burst--;
        this.burstT = 0.12;
        this.shoot(this.aimP(), 320, MAGENTA, 6, 12);
        this.world.audio.play("enemy_shoot", 0.7, this.x / W);
      }
    }
  }
}

export class Tank extends Enemy {
  stopY = rng.range(150, H * 0.26);
  coolRing = 1.5;
  coolShell = 2.6;
  ringOff = 0;
  life = 22;
  constructor(world: World, x: number, y: number) {
    super(world, x, y);
    this.frame = "enemies/enemyBlack4";
    this.scale = 0.8;
    this.baseHp = 170;
    this.score = 450;
    this.radius = 38;
    this.armor = 0.35;
    this.color = [255, 170, 60];
    this.drop = 0.5;
    this.ramDamage = 35;
    this.init();
  }
  think(dt: number): void {
    if (this.t < this.life) {
      this.vy = (this.stopY - this.y) * 1.2;
      this.vx = Math.sin(this.t * 0.4) * 40;
    } else this.vy = Math.min(this.vy + 80 * dt, 120);
    this.coolRing -= dt * this.fireMult;
    this.coolShell -= dt * this.fireMult;
    if (this.y > 40) {
      if (this.coolRing <= 0) {
        this.coolRing = 2.8;
        this.ringOff += 0.13;
        this.ring(14, 170, ORANGE, this.ringOff, 7, 14);
        this.world.audio.play("enemy_heavy", 0.6, this.x / W);
      }
      if (this.coolShell <= 0) {
        this.coolShell = 3.4;
        this.fan(this.aimP(), 3, 0.25, 210, RED, 11, 22);
      }
    }
  }
}

export class Sniper extends Enemy {
  state = "warp";
  timer = 0.5;
  shots = 3;
  aimA = Math.PI / 2;
  tx: number;
  constructor(world: World, x: number, _y: number) {
    super(world, x, rng.range(90, 200));
    this.frame = "enemies/enemyGreen3";
    this.scale = 0.52;
    this.baseHp = 40;
    this.score = 300;
    this.radius = 22;
    this.color = [120, 255, 120];
    this.drop = 0.12;
    this.shape = "needle";
    this.tx = this.x;
    this.alpha = 0;
    world.fx.ring(this.x, this.y, 50, 6, 0.5, [120, 255, 150], 2);
    world.audio.play("teleport", 0.6);
    this.init();
  }
  think(dt: number): void {
    this.timer -= dt;
    const p = this.player;
    this.vx = this.vy = 0;
    if (this.state === "warp") {
      this.alpha = 1 - Math.max(0, this.timer) / 0.5;
      if (this.timer <= 0) {
        this.state = "aim";
        this.timer = 1.3 / Math.max(0.7, this.fireMult);
        this.world.audio.play("laser_charge", 0.5);
      }
    } else if (this.state === "aim") {
      this.alpha = 1;
      if (this.timer > 0.28) {
        const want = aim(this.x, this.y, p.x, p.y);
        this.aimA += wrapAngle(want - this.aimA) * Math.min(1, 8 * dt);
      }
      this.rot = faceDown(Math.cos(this.aimA), Math.sin(this.aimA));
      if (this.timer <= 0) {
        this.shoot(this.aimA, 950, [255, 255, 120], 7, 22);
        this.world.audio.play("sniper", 0.7, this.x / W);
        this.world.fx.particles.emit(this.x, this.y, 0, 0, 0.15, 70, 20, [255, 255, 150], "flare");
        this.shots--;
        this.state = "move";
        this.timer = 0.7;
        this.tx = clamp(this.x + rng.sign() * rng.range(150, 300), 70, W - 70);
      }
    } else if (this.state === "move") {
      this.vx = (this.tx - this.x) * 6;
      this.rot *= 0.9;
      if (this.timer <= 0) {
        if (this.shots > 0) {
          this.state = "aim";
          this.timer = 1.3 / Math.max(0.7, this.fireMult);
          this.world.audio.play("laser_charge", 0.5);
        } else {
          this.state = "leave";
          this.timer = 3;
        }
      }
    } else this.vy = -300;
  }
  draw(d: Draw, ox: number, oy: number): void {
    if (this.state === "aim") {
      const locked = this.timer <= 0.28;
      const ex = this.x + Math.cos(this.aimA) * 2000;
      const ey = this.y + Math.sin(this.aimA) * 2000;
      const col: RGB = locked && Math.floor(this.t * 30) % 2 ? [255, 255, 120] : [255, 60, 60];
      d.line(L.BEAM, this.x + ox, this.y + oy, ex + ox, ey + oy, locked ? 2 : 1, col, 0.9);
      d.glow(L.GLOW, this.x + ox, this.y + oy, 20, [255, 80, 80], 0.8);
    }
    super.draw(d, ox, oy);
  }
}

export class SwarmGroup {
  rot = 0;
  radius = 62;
  t = 0;
  dive = false;
  constructor(public x: number, public y: number, public vx: number) {}
  update(dt: number, p: { x: number; y: number }): void {
    this.t += dt;
    this.rot += dt * 1.6;
    this.y += 80 * dt;
    this.x += this.vx * dt + Math.sin(this.t * 1.3) * 70 * dt;
    if (this.x < 100 || this.x > W - 100) this.vx = -this.vx;
    this.x += (p.x - this.x) * 0.25 * dt;
    if (this.y > p.y - 340 || this.t > 9) this.dive = true;
  }
}

export class Swarmer extends Enemy {
  diving = false;
  spin = rng.range(200, 300);
  constructor(world: World, public group: SwarmGroup, public idx: number, public n: number) {
    super(world, group.x, group.y);
    this.frame = "enemies/ufoRed";
    this.scale = 0.38;
    this.baseHp = 9;
    this.score = 60;
    this.radius = 16;
    this.color = [255, 80, 120];
    this.drop = 0.03;
    this.ramDamage = 15;
    this.init();
  }
  think(dt: number): void {
    const g = this.group;
    const p = this.player;
    if (!this.diving) {
      const a = g.rot + (TAU * this.idx) / this.n;
      const tx = g.x + Math.cos(a) * g.radius;
      const ty = g.y + Math.sin(a) * g.radius * 0.6;
      this.vx = (tx - this.x) * 6;
      this.vy = (ty - this.y) * 6;
      if (g.dive || (Math.abs(p.x - this.x) < 110 && p.y - this.y < 320 && Math.random() < 0.02)) {
        this.diving = true;
        const a2 = this.aimP();
        this.vx = Math.cos(a2) * 340;
        this.vy = Math.sin(a2) * 340;
      }
    } else {
      const a = this.aimP();
      const sp = Math.hypot(this.vx, this.vy) + 60 * dt;
      const k = this.y < p.y - 40 ? 1.4 * dt : 0;
      this.vx += (Math.cos(a) * sp - this.vx) * k;
      this.vy += (Math.sin(a) * sp - this.vy) * k;
    }
    this.rot = ((this.t * this.spin) % 360) * (Math.PI / 180);
    if (Math.random() < 0.0035 * this.fireMult && this.y > 40) this.shoot(this.aimP(), 230, MAGENTA, 5, 10);
  }
  update(dt: number): void {
    super.update(dt);
    if (this.t > 25) this.alive = false;
  }
}

export class Elite extends Enemy {
  shield: number;
  maxShield: number;
  orbit = rng.range(0, TAU);
  blink = 4;
  blinking = 0;
  moved = false;
  attack = 2;
  pattern = 0;
  spiral = 0;
  spiralA = 0;
  life = 30;
  constructor(world: World, x: number, y: number) {
    super(world, x, y);
    this.frame = "enemies/spaceShips_008";
    this.scale = 0.72;
    this.baseHp = 300;
    this.score = 1500;
    this.radius = 36;
    this.color = [200, 120, 255];
    this.drop = 1.0;
    this.ramDamage = 30;
    this.shape = "star";
    this.init();
    this.shield = this.maxShield = 120 * world.diff[1] * world.hpScale;
  }
  hit(dmg: number, x?: number, y?: number): number {
    if (this.shield > 0 && this.alive) {
      this.shield -= dmg;
      this.flash = 0.05;
      if (x !== undefined && y !== undefined) this.world.fx.sparks(x, y, [200, 140, 255], 3, 200);
      if (this.shield <= 0) {
        this.world.fx.ring(this.x, this.y, 30, 110, 0.4, [200, 120, 255], 3);
        this.world.audio.play("shield_down", 0.7);
      }
      return dmg;
    }
    return super.hit(dmg, x, y);
  }
  orbitPoint(): [number, number] {
    const p = this.player;
    const x = p.x + Math.cos(this.orbit) * 220;
    const y = Math.min(H * 0.45, p.y - 380 + Math.sin(this.orbit) * 140);
    return [clamp(x, 70, W - 70), Math.max(90, y)];
  }
  think(dt: number): void {
    const p = this.player;
    if (this.blinking > 0) {
      this.blinking -= dt;
      this.alpha = Math.abs(this.blinking - 0.25) / 0.25;
      if (this.blinking <= 0.25 && !this.moved) {
        this.moved = true;
        this.world.fx.ring(this.x, this.y, 50, 5, 0.25, this.color, 2);
        this.orbit += rng.sign() * rng.range(1.2, 2.2);
        [this.x, this.y] = this.orbitPoint();
        this.world.fx.ring(this.x, this.y, 5, 60, 0.3, this.color, 2);
      }
      if (this.blinking <= 0) this.alpha = 1;
      this.vx = this.vy = 0;
      return;
    }
    if (this.t > this.life) {
      this.vy = -260;
      this.vx = 0;
      return;
    }
    this.orbit += dt * 0.35;
    const [tx, ty] = this.orbitPoint();
    this.vx = (tx - this.x) * 2.2;
    this.vy = (ty - this.y) * 2.2;
    this.rot = clamp(this.vx * 0.05, -20, 20) * (Math.PI / 180);
    this.blink -= dt;
    if (this.blink <= 0 && this.t > 3) {
      this.blink = rng.range(3.5, 5);
      this.blinking = 0.5;
      this.moved = false;
      this.world.audio.play("teleport", 0.7);
    }
    if (this.spiral > 0) {
      this.spiral -= dt;
      this.spiralA += dt * 7;
      if (Math.floor(this.spiral * 30) % 2 === 0) {
        this.shoot(this.spiralA, 200, PURPLE, 6, 12);
        this.shoot(this.spiralA + Math.PI, 200, PURPLE, 6, 12);
      }
    }
    this.attack -= dt * this.fireMult;
    if (this.attack <= 0 && this.y > 40) {
      this.pattern = (this.pattern + 1) % 3;
      if (this.pattern === 0) {
        this.spiral = 1;
        this.attack = 2.2;
      } else if (this.pattern === 1) {
        this.fan(this.aimP(), 7, 0.16, 300, MAGENTA, 6, 12);
        this.attack = 1.6;
      } else {
        for (let i = 0; i < 3; i++)
          this.shoot(this.aimP() + (i - 1) * 0.6, 150, [230, 80, 255], 9, 16, { home: 1.2, life: 3, shape: "orb" });
        this.attack = 2;
      }
      this.world.audio.play("enemy_heavy", 0.7, this.x / W);
    }
    void p;
  }
  draw(d: Draw, ox: number, oy: number): void {
    super.draw(d, ox, oy);
    if (this.shield > 0 && this.alpha > 0.8) {
      const k = this.shield / this.maxShield;
      d.circle(L.ENEMY, this.x + ox, this.y + oy, 50, 2, [120 * k + 40, 60 * k + 20, 200 * k + 55], 1);
      d.glow(L.GLOW, this.x + ox, this.y + oy, 56, [160, 90, 255], this.flash ? 0.85 : 0.25);
    }
  }
}

// ---- hazards -----------------------------------------------------------------------------
const METEORS: Record<string, [string[], number, number, number, number]> = {
  big: [["meteorGrey_big1", "meteorGrey_big2", "meteorBrown_big3", "meteorBrown_big4"], 70, 40, 60, 30],
  med: [["meteorGrey_med1", "meteorBrown_med1", "meteorGrey_med2"], 28, 22, 30, 18],
  small: [["meteorGrey_small1", "meteorBrown_small2", "meteorGrey_small2"], 10, 13, 15, 10],
};

export class Asteroid extends Enemy {
  spin: number;
  icy: boolean;
  constructor(world: World, x: number, y: number, public size = "big", vx?: number, vy?: number) {
    super(world, x, y);
    const [names, hp, r, score, ram] = METEORS[size];
    this.isHazard = true;
    this.color = [200, 160, 120];
    this.drop = 0.03;
    this.frame = "environment/" + rng.pick(names);
    this.scale = 0.95;
    this.baseHp = hp;
    this.score = score;
    this.radius = r;
    this.ramDamage = ram;
    this.icy = world.icy;
    this.init();
    this.maxHp = this.hp = hp * Math.sqrt(world.hpScale);
    this.vx = vx ?? rng.range(-50, 50);
    this.vy = vy ?? rng.range(90, 180);
    this.spin = rng.range(-1.6, 1.6);
  }
  think(dt: number): void {
    this.rot += this.spin * dt;
  }
  hit(dmg: number, x?: number, y?: number): number {
    this.world.fx.sparks(x ?? this.x, y ?? this.y, this.icy ? [200, 230, 255] : [200, 170, 140], 2, 160);
    return super.hit(dmg, x, y);
  }
  die(): void {
    this.alive = false;
    const w = this.world;
    w.onEnemyKilled(this);
    w.fx.burst(this.x, this.y, this.icy ? [190, 220, 255] : [170, 140, 110], 14, 200, 0.6, 16, "smoke", 2);
    w.fx.burst(this.x, this.y, this.icy ? [230, 245, 255] : [255, 200, 150], 10, 260, 0.35, 10);
    w.audio.play(this.icy ? "snow" : "rock", 1, this.x / W);
    const nxt = this.size === "big" ? "med" : this.size === "med" ? "small" : null;
    if (nxt) for (const s of [-1, 1]) w.spawn(new Asteroid(w, this.x + s * 10, this.y, nxt, this.vx + s * rng.range(50, 110), this.vy * 0.8));
  }
  draw(d: Draw, ox: number, oy: number): void {
    const tint = this.icy ? 0xcfe6ff : 0xffffff;
    d.img(L.ENEMY, this.frame, this.x + ox, this.y + oy, this.scale, this.rot, 1, tint);
    if (this.icy) d.img(L.ENEMY, this.frame, this.x + ox, this.y + oy, this.scale, this.rot, 0.35, 0xffffff, ADD);
    if (this.flash > 0) d.flash(L.ENEMY, this.frame, this.x + ox, this.y + oy, this.scale, this.rot, 0.8);
  }
  drawGlow(): void {}
}

export class Mine extends Enemy {
  armed = -1;
  constructor(world: World, x: number, y: number) {
    super(world, x, y);
    this.isHazard = true;
    this.baseHp = 20;
    this.score = 80;
    this.radius = 18;
    this.color = [255, 60, 60];
    this.drop = 0;
    this.ramDamage = 25;
    this.init();
    this.maxHp = this.hp = 20 * world.hpScale;
    this.vx = rng.range(-30, 30);
    this.vy = rng.range(50, 90);
    this.t = rng.range(0, 3);
  }
  think(dt: number): void {
    const p = this.player;
    if (this.armed < 0 && p.alive && Math.hypot(p.x - this.x, p.y - this.y) < 140) {
      this.armed = 0.7;
      this.world.audio.play("laser_charge", 0.4);
    }
    if (this.armed >= 0) {
      this.armed -= dt;
      this.vx *= 0.9;
      this.vy *= 0.9;
      if (this.armed <= 0) this.die();
    }
  }
  die(): void {
    if (!this.alive) return;
    this.alive = false;
    const w = this.world;
    w.onEnemyKilled(this);
    w.fx.explode(this.x, this.y, 110, [255, 80, 60]);
    w.audio.play("explode_small", 1, this.x / W);
    this.ring(12, 200, RED, this.t, 6, 12);
    const p = this.player;
    if (Math.hypot(p.x - this.x, p.y - this.y) < 90) p.damage(25);
  }
  draw(d: Draw, ox: number, oy: number): void {
    const x = this.x + ox;
    const y = this.y + oy;
    const rate = this.armed < 0 ? 3 : 18;
    const pulse = 0.5 + 0.5 * Math.sin(this.t * rate);
    d.glow(L.GLOW, x, y, 30, [255, 40, 40], 0.3 + 0.6 * pulse);
    if (this.world.scene.textures.exists("ai_prop_mine")) {
      const src = this.world.scene.textures.get("ai_prop_mine").getSourceImage() as { width: number; height: number };
      const sc = 46 / Math.max(src.width, src.height);
      d.tex(L.ENEMY, "ai_prop_mine", x, y, sc, this.t * 1.5);
      if (this.flash > 0) d.flash(L.ENEMY, "ai_prop_mine", x, y, sc, this.t * 1.5, 0.8, 0xffffff, "ai_prop_mine");
      d.glow(L.ENEMY, x, y, 10 + 4 * pulse, this.armed >= 0 ? [255, 80 + 175 * pulse, 80] : [255, 50, 50], 0.9);
      return;
    }
    const g = d.g(L.ENEMY);
    g.lineStyle(3, 0x6e6e82, 1);
    for (let i = 0; i < 8; i++) {
      const a = this.t * 1.5 + (i * TAU) / 8;
      g.lineBetween(x, y, x + Math.cos(a) * 20, y + Math.sin(a) * 20);
    }
    d.circle(L.ENEMY, x, y, 14, 0, [50, 50, 64]);
    d.circle(L.ENEMY, x, y, 14, 2, [120, 120, 140]);
    d.circle(L.ENEMY, x, y, 5 + 2 * pulse, 0, this.armed >= 0 ? [255, 80 + 175 * pulse, 80] : [255, 50, 50]);
    if (this.flash > 0) d.circle(L.ENEMY, x, y, 14, 0, [255, 255, 255]);
  }
  drawGlow(): void {}
}

// ------------------------------------------------------------------------------------------
export class Morpher extends Enemy {
  mode = "jet";
  ty = rng.range(160, H * 0.33);
  open = 0;
  timer = 0;
  cool = 0.4;
  volley = 0;
  constructor(world: World, x: number, y: number) {
    super(world, x, y);
    this.frame = "x/morpher";
    this.scale = 0.28;
    this.baseHp = 36;
    this.score = 350;
    this.radius = 26;
    this.color = [255, 80, 100];
    this.drop = 0.16;
    this.vx = rng.range(-50, 50);
    this.vy = 480;
    this.init();
  }
  think(dt: number): void {
    this.armor = this.open < 0.5 ? 0.6 : 0;
    const w = this.world;
    if (this.mode === "jet") {
      if (this.y >= this.ty) {
        this.mode = "unfold";
        w.audio.play("armor", 0.4, this.x / W);
      }
    } else if (this.mode === "unfold") {
      this.vx *= 0.9;
      this.vy *= 0.85;
      this.open = Math.min(1, this.open + dt * 2.6);
      if (this.open >= 1) {
        this.mode = "turret";
        this.timer = 3.4;
        w.fx.ring(this.x, this.y, 10, 70, 0.3, this.color, 2);
      }
    } else if (this.mode === "turret") {
      this.vx = Math.sin(this.t * 2) * 30;
      this.vy = 0;
      this.timer -= dt;
      this.cool -= dt * this.fireMult;
      if (this.cool <= 0) {
        this.cool = 0.85;
        this.volley++;
        if (this.volley % 2) this.ring(10, 170, [255, 110, 120], this.t);
        else this.fan(this.aimP(), 3, 0.2, 280, MAGENTA);
        w.audio.play("enemy_shoot", 0.6, this.x / W);
      }
      if (this.timer <= 0) this.mode = "fold";
    } else if (this.mode === "fold") {
      this.open = Math.max(0, this.open - dt * 3.2);
      if (this.open <= 0) {
        this.mode = "dive";
        const a = this.aimP();
        this.vx = Math.cos(a) * 520;
        this.vy = Math.sin(a) * 520;
        w.audio.play("dash", 0.5, this.x / W);
      }
    }
    if (this.mode === "jet" || this.mode === "dive") {
      this.rot = faceDown(this.vx, this.vy);
      if (Math.random() < 0.6)
        w.fx.particles.emit(this.x, this.y, -this.vx * 0.2, -this.vy * 0.2, 0.25, 12, 3, [255, 140, 90], "dot", 1);
    } else this.rot *= 0.85;
  }
  draw(d: Draw, ox: number, oy: number): void {
    const o = this.open;
    if (skinned("x/morpher")) {
      this.frame = o > 0.5 && skinned("x/morpher_turret") ? "x/morpher_turret" : "x/morpher";
      const pop = 1 - 0.35 * Math.sin(Math.min(1, Math.abs(o - 0.5) * 2) * Math.PI) * (o > 0.05 && o < 0.95 ? 1 : 0);
      const s0 = this.scale;
      this.scale = s0 * pop;
      if (o > 0.5) d.glow(L.GLOW, this.x + ox, this.y + oy, 34, this.color, 0.5 * o);
      super.draw(d, ox, oy);
      this.scale = s0;
      return;
    }
    const spread = 10 + 26 * o;
    const wing = "bosses/parts/spaceParts_098";
    const ws = 0.3 * 0.75;
    for (const side of [-1, 1]) {
      const a = this.rot + side * 75 * o * (Math.PI / 180);
      const wx = this.x + ox + side * spread;
      const wy = this.y + oy - 4 - 8 * o;
      d.imgS(L.ENEMY, wing, wx, wy, ws, ws, a, 1, 0xffffff, 0, "atlas", side > 0);
      if (this.flash > 0) d.flash(L.ENEMY, wing, wx, wy, ws, a, 0.9, 0xffffff, "atlas", ws, ws, side > 0);
    }
    if (o > 0.5) d.glow(L.GLOW, this.x + ox, this.y + oy, 34, this.color, 0.5 * o);
    super.draw(d, ox, oy);
  }
}

const SPLIT_GEN: [number, number, number, number][] = [
  [0.7, 42, 150, 32],
  [0.5, 18, 90, 22],
  [0.34, 7, 50, 14],
];

export class Splitter extends Enemy {
  cool = rng.range(0.8, 2);
  spin: number;
  constructor(world: World, x: number, y: number, public gen = 0, vx?: number) {
    super(world, x, y);
    const [sc, hp, score, r] = SPLIT_GEN[gen];
    this.frame = "enemies/ufoGreen";
    this.scale = sc;
    this.baseHp = hp;
    this.score = score;
    this.radius = r;
    this.color = [120, 255, 140];
    this.drop = gen === 0 ? 0.08 : 0.02;
    this.vx = vx ?? rng.range(-40, 40);
    this.vy = 70 + 35 * gen;
    this.spin = rng.sign() * (1 + gen);
    this.init();
  }
  think(dt: number): void {
    this.vx *= 0.99;
    if (this.x < 40 || this.x > W - 40) {
      this.vx = -this.vx * 0.8;
      this.x = clamp(this.x, 40, W - 40);
    }
    this.vy = 70 + 35 * this.gen + Math.sin(this.t * 3) * 20;
    this.rot += this.spin * dt;
    this.cool -= dt * this.fireMult;
    if (this.cool <= 0 && this.y > 20) {
      this.cool = 2.2 - 0.4 * this.gen;
      if (this.gen === 0) this.ring(8, 150, [120, 255, 140], this.t);
      else this.shoot(this.aimP(), 230 + 30 * this.gen, [160, 255, 120], 5, 10);
    }
  }
  die(): void {
    super.die();
    if (this.gen < 2) {
      const w = this.world;
      w.fx.burst(this.x, this.y, this.color, 16, 260, 0.4, 8);
      for (const side of [-1, 1]) w.spawn(new Splitter(w, this.x + side * this.r * 0.6, this.y, this.gen + 1, side * rng.range(120, 190)));
    }
  }
  draw(d: Draw, ox: number, oy: number): void {
    d.img(L.ENEMY, this.frame, this.x + ox, this.y + oy, this.scale, this.rot, 1, 0xb4ffc8);
    if (this.flash > 0) d.flash(L.ENEMY, this.frame, this.x + ox, this.y + oy, this.scale, this.rot, 0.9);
  }
}
