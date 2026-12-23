// WHITEOUT: the "Snow Surprise" content. Snow caches hide one of 24 surprises (gift / monster / secret / twist),
// winter enemies, the SNOW GLOBE mid-boss (a random boss bursts out of it) and the GLACIER MAW final boss
// (rolling snowball -> cracks open into a crystalline ice titan -> absolute zero).
import Phaser from "phaser";
import { Draw, L, ADD, skinned } from "../core/draw";
import { W, H, RGB, TAU, GOLD, ICE, SNOW, AURORA, clamp, wrapAngle } from "../core/config";
import { rng, fxr } from "../core/rng";
import { Enemy, Swarmer, SwarmGroup, Mine, Asteroid, Elite } from "./enemies";
import { Beam } from "./projectiles";
import { Boss, BossClass, Part, Piece, Script, Dreadnought, HiveQueen } from "./bosses";
import { Gemini, Mirage } from "./warbosses";
import { FORMS } from "./forms";
import type { World } from "./world";

const P = "bosses/parts/";
export const FROST: RGB = [170, 225, 255];

// ---- generated winter textures ---------------------------------------------------------------
export function makeWinterTextures(scene: Phaser.Scene): void {
  const mk = (key: string, w: number, h: number, paint: (c: CanvasRenderingContext2D) => void) => {
    if (scene.textures.exists(key)) return;
    const t = scene.textures.createCanvas(key, w, h)!;
    paint(t.getContext());
    t.refresh();
  };
  const gift = (key: string, box: string, ribbon: string) =>
    mk(key, 96, 104, (c) => {
      c.fillStyle = box;
      c.strokeStyle = "rgba(255,255,255,0.35)";
      c.lineWidth = 3;
      c.beginPath();
      c.roundRect(10, 30, 76, 66, 8);
      c.fill();
      c.stroke();
      c.fillStyle = "rgba(255,255,255,0.18)";
      c.fillRect(10, 30, 76, 14);
      c.fillStyle = ribbon;
      c.fillRect(42, 30, 12, 66);
      c.fillRect(10, 52, 76, 12);
      c.beginPath();
      c.ellipse(36, 22, 14, 10, -0.5, 0, TAU);
      c.ellipse(60, 22, 14, 10, 0.5, 0, TAU);
      c.fill();
      c.fillStyle = "white";
      c.beginPath();
      c.ellipse(26, 30, 24, 7, 0, 0, TAU);
      c.ellipse(64, 31, 20, 6, 0, 0, TAU);
      c.fill();
    });
  gift("gift_red", "#c8283c", "#ffd35a");
  gift("gift_blue", "#2860c8", "#e8f4ff");
  gift("gift_green", "#24a060", "#ff5a6e");
  mk("snowball", 256, 256, (c) => {
    const g = c.createRadialGradient(100, 90, 20, 128, 128, 128);
    g.addColorStop(0, "#ffffff");
    g.addColorStop(0.7, "#dbe9fb");
    g.addColorStop(1, "#9fb8dc");
    c.fillStyle = g;
    c.beginPath();
    c.arc(128, 128, 124, 0, TAU);
    c.fill();
    let s = 7;
    const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < 220; i++) {
      const a = r() * TAU;
      const d = Math.sqrt(r()) * 118;
      c.fillStyle = r() < 0.5 ? "rgba(150,175,210,0.35)" : "rgba(255,255,255,0.7)";
      c.beginPath();
      c.arc(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 2 + r() * 7, 0, TAU);
      c.fill();
    }
  });
  mk("snowcap", 128, 64, (c) => {
    c.fillStyle = "white";
    c.beginPath();
    c.moveTo(4, 50);
    for (let i = 0; i <= 8; i++) c.quadraticCurveTo(8 + i * 15, 6 + (i % 2) * 14, 16 + i * 14, 30 + (i % 3) * 6);
    c.lineTo(124, 52);
    c.quadraticCurveTo(64, 64, 4, 50);
    c.fill();
  });
}

// ---- surprises ----------------------------------------------------------------------------
export type SurpriseKind = "gift" | "monster" | "secret" | "twist";
export interface Surprise {
  id: string;
  name: string;
  kind: SurpriseKind;
  desc: string;
  weight: number;
  run: (w: World, x: number, y: number) => void;
}
export const KIND_COLOR: Record<SurpriseKind, RGB> = {
  gift: [255, 210, 90],
  monster: [255, 90, 110],
  secret: AURORA,
  twist: [190, 130, 255],
};

export const SURPRISES: Surprise[] = [
  // ---- GIFTS
  { id: "weapon", name: "WEAPON GIFT", kind: "gift", weight: 10, desc: "Upgrades your current weapon.",
    run: (w, x, y) => w.drop(x, y, w.player.level < 5 ? w.player.weapon : rng.pick(["pulse", "plasma", "scatter"])) },
  { id: "repair", name: "REPAIR KIT", kind: "gift", weight: 9, desc: "Patches your hull.", run: (w, x, y) => w.drop(x, y, "repair") },
  { id: "shieldcell", name: "SHIELD CELL", kind: "gift", weight: 8, desc: "Recharges your shield.", run: (w, x, y) => w.drop(x, y, "shield") },
  { id: "spark", name: "OVERDRIVE SPARK", kind: "gift", weight: 7, desc: "+40% Overdrive charge.",
    run: (w, x, y) => {
      w.player.tf.charge(40);
      w.fx.burst(x, y, [255, 120, 255], 30, 420, 0.6, 14, "spark", 1.2);
    } },
  { id: "missiles", name: "MISSILE STASH", kind: "gift", weight: 7, desc: "+6 homing missiles.", run: (w, x, y) => w.drop(x, y, "missiles") },
  { id: "nova", name: "NOVA GIFT", kind: "gift", weight: 4, desc: "+1 nova bomb.", run: (w, x, y) => w.drop(x, y, "bomb") },
  { id: "golden", name: "GOLDEN SNOWFLAKE", kind: "gift", weight: 6, desc: "A rare flake worth 2500 points.",
    run: (w, x, y) => {
      w.addScore(2500, x, y, "+2500", GOLD);
      w.fx.burst(x, y, GOLD, 40, 380, 0.9, 16, "flake", 1.2);
    } },
  { id: "shard", name: "FROZEN FORM SHARD", kind: "gift", weight: 3, desc: "A boss form frozen in ice. You absorb it.",
    run: (w, x, y) => {
      const owned = Object.keys(w.player.forms);
      const pool = Object.keys(FORMS).filter((k) => !owned.includes(k));
      w.dropCore(x, y, rng.pick(pool.length ? pool : Object.keys(FORMS)), ICE);
    } },
  { id: "life", name: "EXTRA LIFE", kind: "gift", weight: 1.2, desc: "One more ship. Very rare.",
    run: (w, x, y) => {
      w.player.lives++;
      w.fx.text(x, y - 30, "1UP", [120, 255, 160], 28, 1.4);
      w.audio.play("voice_levelup");
    } },
  // ---- MONSTERS
  { id: "lurker", name: "SNOW LURKER", kind: "monster", weight: 7, desc: "Something was hiding in the drift.",
    run: (w, x, y) => w.spawn(new SnowLurker(w, x, y)) },
  { id: "wasps", name: "ICE WASP NEST", kind: "monster", weight: 6, desc: "A nest of ice wasps wakes up.",
    run: (w, x, y) => {
      const g = new SwarmGroup(x, y, rng.sign() * 110);
      w.addGroup(g);
      for (let i = 0; i < 7; i++) {
        const s = new Swarmer(w, g, i, 7);
        s.x = x;
        s.y = y;
        s.frame = "enemies/ufoBlue";
        s.color = FROST;
        s.shape = "flake";
        w.spawn(s);
      }
    } },
  { id: "mines", name: "FROST MINES", kind: "monster", weight: 5, desc: "Four proximity mines spill out.",
    run: (w, x, y) => {
      for (let i = 0; i < 4; i++) {
        const m = new Mine(w, x + fxr(-40, 40), y + fxr(-20, 20));
        m.vx = fxr(-90, 90);
        w.spawn(m);
      }
    } },
  { id: "brute", name: "FROST BRUTE", kind: "monster", weight: 4, desc: "A heavy snow gunship thaws out.",
    run: (w, x, y) => w.spawn(new FrostBrute(w, x, y)) },
  { id: "mimic", name: "MIMIC CACHE", kind: "monster", weight: 4, desc: "The cache grows guns and fights back.",
    run: (w, x, y) => w.spawn(new MimicTurret(w, x, y)) },
  { id: "elite", name: "THAWED ACE", kind: "monster", weight: 2, desc: "An elite pilot frozen in time wakes up.",
    run: (w, x, y) => w.spawn(new Elite(w, x, y)) },
  // ---- SECRETS
  { id: "aurora", name: "AURORA GATE", kind: "secret", weight: 4, desc: "8 seconds of triple score in the northern lights.",
    run: (w) => w.startAurora(8) },
  { id: "wingman", name: "FROZEN WINGMAN", kind: "secret", weight: 3, desc: "A lost pilot joins you for 25 seconds.",
    run: (w, x, y) => w.addWingman(x, y, 25) },
  { id: "transmission", name: "LOST TRANSMISSION", kind: "secret", weight: 4, desc: "A fragment of the Helix story. +1000.",
    run: (w, x, y) => {
      w.addScore(1000, x, y, "+1000", AURORA);
      w.banner("TRANSMISSION", AURORA, 3, rng.pick(LORE), true);
    } },
  { id: "timecrystal", name: "TIME CRYSTAL", kind: "secret", weight: 4, desc: "Freezes every enemy for 4 seconds.",
    run: (w) => {
      for (const e of w.enemies) e.frozen = Math.max(e.frozen, 4);
      w.fx.doFlash(0.4, FROST);
      w.slowmo(0.4);
    } },
  // ---- TWISTS
  { id: "avalanche", name: "AVALANCHE", kind: "twist", weight: 5, desc: "Ice rocks rain from above.",
    run: (w) => {
      for (let i = 0; i < 9; i++) w.spawnLater(i * 0.35, () => new Asteroid(w, fxr(40, W - 40), -60, rng.pick(["big", "med", "med"])));
      w.bg.snow = Math.min(1, w.bg.snow + 0.2);
    } },
  { id: "whiteout", name: "WHITEOUT BURST", kind: "twist", weight: 4, desc: "A blinding flurry; enemies lose their aim too.",
    run: (w) => w.startWhiteout(5) },
  { id: "snowballs", name: "SNOWBALL FIGHT", kind: "twist", weight: 4, desc: "Every enemy bullet turns into a slow snowball.",
    run: (w) => w.snowballFight(6) },
  { id: "giftbomb", name: "GIFT BOMB", kind: "twist", weight: 4, desc: "It was a bomb all along. Dodge!",
    run: (w, x, y) => w.spawn(new GiftBomb(w, x, y)) },
];
export const SURPRISE_BY_ID: Record<string, Surprise> = Object.fromEntries(SURPRISES.map((s) => [s.id, s]));

const LORE = [
  "\"The storm hid the fleet. The fleet hid in the storm.\"",
  "\"Day 41. The globe hums when nobody is watching it.\"",
  "\"They froze the bosses instead of destroying them.\"",
  "\"Under the snow, the Glacier Maw is still breathing.\"",
  "\"Helix Line, this is Vanguard. Visibility zero. Going in.\"",
];

export function rollSurprise(w: World): Surprise {
  const giftBoost = w.player.mods.giftSense ? 2 : 1;
  const weights = SURPRISES.map((s) => s.weight * (s.kind === "gift" ? giftBoost : 1));
  return rng.weighted(SURPRISES, weights);
}

// ---- snow cache ---------------------------------------------------------------------------------
export class SnowCache extends Enemy {
  style: "drift" | "crate" | "gift";
  giftTex: string;
  spin: number;
  wob = rng.range(0, TAU);
  constructor(world: World, x: number, y: number, style?: "drift" | "crate" | "gift") {
    super(world, x, y);
    this.isHazard = true;
    this.style = style ?? rng.weighted(["drift", "crate", "gift"] as const, [5, 3, 2]);
    this.giftTex = rng.pick(["gift_red", "gift_blue", "gift_green"]);
    this.frame = this.style === "drift" ? "environment/meteorGrey_big" + rng.int(1, 4) : P + "spaceStation_016";
    this.scale = this.style === "drift" ? 0.9 : 0.6;
    this.baseHp = this.style === "gift" ? 30 : 45;
    this.radius = this.style === "drift" ? 40 : 34;
    this.score = 150;
    this.drop = 0;
    this.ramDamage = 15;
    this.color = SNOW;
    this.init();
    this.maxHp = this.hp = this.baseHp * Math.sqrt(world.hpScale);
    this.vx = rng.range(-25, 25);
    this.vy = rng.range(70, 110);
    this.spin = rng.range(-0.6, 0.6);
  }
  think(dt: number): void {
    this.vx += this.world.bg.wind * 0.15 * dt;
    this.vx *= 0.995;
    if (this.style !== "gift") this.rot += this.spin * dt;
    else this.rot = Math.sin(this.t * 2 + this.wob) * 0.15;
    if (Math.random() < 0.25)
      this.world.fx.particles.emit(this.x + fxr(-30, 30), this.y - 20, fxr(-20, 20), fxr(-10, 30), 0.8, 4, 1, SNOW, "dot", 0.5, 0, 0, true);
  }
  hit(dmg: number, x?: number, y?: number): number {
    if (x !== undefined && y !== undefined && Math.random() < 0.5)
      this.world.fx.particles.emit(x, y, fxr(-80, 80), fxr(-120, -20), 0.5, 5, 1, SNOW, "dot", 1, 300, 0, true);
    return super.hit(dmg, x, y);
  }
  die(): void {
    this.alive = false;
    const w = this.world;
    w.onEnemyKilled(this);
    w.fx.burst(this.x, this.y, SNOW, 34, 320, 0.7, 14, "dot", 2.5);
    w.fx.burst(this.x, this.y, [200, 230, 255], 14, 220, 0.9, 12, "flake", 1.5);
    w.audio.play("snow", 1, this.x / W);
    w.haptic("light");
    w.revealSurprise(this.x, this.y, rollSurprise(w));
  }
  draw(d: Draw, ox: number, oy: number): void {
    const x = this.x + ox;
    const y = this.y + oy;
    const pulse = 0.5 + 0.5 * Math.sin(this.t * 4 + this.wob);
    d.glow(L.GLOW, x, y, 60, this.style === "gift" ? GOLD : [170, 210, 255], 0.25 + 0.2 * pulse);
    if (this.style === "gift") {
      d.tex(L.ENEMY, this.giftTex, x, y, 0.75, this.rot);
      if (this.flash > 0) d.flash(L.ENEMY, this.giftTex, x, y, 0.75, this.rot, 0.8, 0xffffff, this.giftTex);
    } else {
      d.img(L.ENEMY, this.frame, x, y, this.scale, this.rot, 1, 0xdfeaff);
      d.img(L.ENEMY, this.frame, x, y, this.scale, this.rot, 0.35, 0xffffff, ADD);
      d.tex(L.ENEMY, "snowcap", x, y - this.radius * 0.55, (this.radius * 2.2) / 128, 0);
      if (this.flash > 0) d.flash(L.ENEMY, this.frame, x, y, this.scale, this.rot, 0.8);
    }
    d.text(L.ENEMY, "?", x, y + 2, 26, this.style === "gift" ? [255, 240, 180] : [235, 245, 255], 0.5, 0.5, 0.55 + 0.45 * pulse, "title");
  }
  drawGlow(): void {}
}

// ---- winter enemies -----------------------------------------------------------------------------
export class SnowLurker extends Enemy {
  cool = 1;
  constructor(world: World, x: number, y: number) {
    super(world, x, y);
    this.frame = "enemies/enemyBlack2";
    this.scale = 0.55;
    this.baseHp = 60;
    this.score = 500;
    this.radius = 26;
    this.color = FROST;
    this.drop = 0.35;
    this.shape = "shard";
    this.init();
    this.vy = -120;
    world.fx.ring(x, y, 10, 90, 0.4, FROST, 3);
  }
  think(dt: number): void {
    const p = this.player;
    const tx = p.x + Math.sin(this.t * 1.6) * 160;
    const ty = Math.min(H * 0.55, p.y - 320);
    this.vx += ((tx - this.x) * 2.2 - this.vx) * Math.min(1, 3 * dt);
    this.vy += ((ty - this.y) * 2.2 - this.vy) * Math.min(1, 3 * dt);
    this.faceVelocity();
    this.cool -= dt * this.fireMult;
    if (this.cool <= 0) {
      this.cool = 1.1;
      this.fan(this.aimP(), 5, 0.2, 290, FROST, 6, 12);
      this.world.audio.play("enemy_shoot", 0.7, this.x / W);
    }
    if (this.t > 16) this.vy = -300;
  }
  draw(d: Draw, ox: number, oy: number): void {
    d.img(L.ENEMY, this.frame, this.x + ox, this.y + oy, this.scale, this.rot, 1, 0xd8ecff);
    d.img(L.ENEMY, this.frame, this.x + ox, this.y + oy, this.scale, this.rot, 0.3, 0xffffff, ADD);
    if (this.flash > 0) d.flash(L.ENEMY, this.frame, this.x + ox, this.y + oy, this.scale, this.rot, 0.9);
  }
}

export class FrostBrute extends Enemy {
  stopY = rng.range(170, H * 0.3);
  cool = 1.2;
  life = 20;
  constructor(world: World, x: number, y: number) {
    super(world, x, y);
    this.frame = "enemies/enemyBlack5";
    this.scale = 0.85;
    this.baseHp = 220;
    this.score = 700;
    this.radius = 40;
    this.armor = 0.25;
    this.color = FROST;
    this.drop = 0.7;
    this.ramDamage = 35;
    this.shape = "flake";
    this.init();
  }
  think(dt: number): void {
    if (this.t < this.life) {
      this.vy = (this.stopY - this.y) * 1.4;
      this.vx = Math.sin(this.t * 0.5) * 60;
    } else this.vy = Math.min(this.vy + 80 * dt, 140);
    this.cool -= dt * this.fireMult;
    if (this.cool <= 0 && this.y > 40) {
      this.cool = 1.9;
      const a = this.aimP();
      for (let i = 0; i < 7; i++)
        this.shoot(a + fxr(-0.35, 0.35), fxr(150, 240), SNOW, 10, 14, { frost: true, shape: "orb" });
      this.world.audio.play("enemy_heavy", 0.6, this.x / W);
    }
  }
  draw(d: Draw, ox: number, oy: number): void {
    d.img(L.ENEMY, this.frame, this.x + ox, this.y + oy, this.scale, this.rot, 1, 0xe2f0ff);
    d.tex(L.ENEMY, "snowcap", this.x + ox, this.y + oy - 26, 0.7, 0);
    if (this.flash > 0) d.flash(L.ENEMY, this.frame, this.x + ox, this.y + oy, this.scale, this.rot, 0.9);
  }
}

export class MimicTurret extends Enemy {
  cool = 0.8;
  open = 0;
  constructor(world: World, x: number, y: number) {
    super(world, x, y);
    this.frame = "x/mimic";
    this.scale = 0.6;
    this.baseHp = 90;
    this.score = 600;
    this.radius = 32;
    this.color = [255, 90, 110];
    this.drop = 0.5;
    this.shape = "flake";
    this.init();
    this.vy = 40;
  }
  think(dt: number): void {
    this.open = Math.min(1, this.open + dt * 2);
    this.vy = 40;
    this.rot += dt * 0.8;
    this.cool -= dt * this.fireMult;
    if (this.cool <= 0) {
      this.cool = 1.2;
      this.ring(10, 170, [255, 120, 140], this.t, 7, 12);
      this.world.audio.play("enemy_heavy", 0.5, this.x / W);
    }
  }
  draw(d: Draw, ox: number, oy: number): void {
    const x = this.x + ox;
    const y = this.y + oy;
    for (let i = 0; i < 4; i++) {
      const a = this.rot + (i * TAU) / 4;
      d.img(L.ENEMY, P + "spaceParts_046", x + Math.cos(a) * 30 * this.open, y + Math.sin(a) * 30 * this.open, 0.3, a + Math.PI / 2, 1, 0xff9aa8);
    }
    d.img(L.ENEMY, this.frame, x, y, this.scale, this.rot * 0.3, 1, 0xffd0d8);
    d.text(L.ENEMY, "!", x, y, 30, [255, 80, 100], 0.5, 0.5, 1, "title");
    if (this.flash > 0) d.flash(L.ENEMY, this.frame, x, y, this.scale, this.rot * 0.3, 0.9);
  }
}

export class GiftBomb extends Enemy {
  fuse = 2.2;
  constructor(world: World, x: number, y: number) {
    super(world, x, y);
    this.frame = "gift_red";
    this.baseHp = 9999;
    this.radius = 30;
    this.isHazard = true;
    this.score = 0;
    this.drop = 0;
    this.init();
    this.vy = 30;
    world.audio.play("laser_charge", 0.6);
  }
  hit(): number {
    return 0;
  }
  think(dt: number): void {
    this.fuse -= dt;
    this.rot = Math.sin(this.t * 30) * 0.2 * (1 + (2.2 - this.fuse));
    if (this.fuse <= 0) {
      this.alive = false;
      const w = this.world;
      w.fx.explode(this.x, this.y, 200, [255, 80, 80]);
      w.audio.play("explode_big");
      w.fx.shake(0.6);
      for (let r = 0; r < 2; r++) for (let i = 0; i < 18; i++) w.enemyShot(this.x, this.y, (i * TAU) / 18 + r * 0.17, 170 + 60 * r, [255, 210, 90], 7, 14, { shape: "star" });
      const p = w.player;
      if (Math.hypot(p.x - this.x, p.y - this.y) < 110) p.damage(30);
    }
  }
  draw(d: Draw, ox: number, oy: number): void {
    const x = this.x + ox;
    const y = this.y + oy;
    const k = 1 - this.fuse / 2.2;
    d.glow(L.GLOW, x, y, 60 + 60 * k, [255, 80, 80], 0.4 + 0.5 * k);
    d.tex(L.ENEMY, "gift_red", x, y, 0.8 + 0.15 * k, this.rot);
    if (Math.floor(this.t * (6 + 20 * k)) % 2) d.flash(L.ENEMY, "gift_red", x, y, 0.8 + 0.15 * k, this.rot, 0.6, 0xff4040, "gift_red");
    d.circle(L.ENEMY, x, y, 110, 2, [255, 80, 80], 0.3 + 0.5 * k);
    d.text(L.ENEMY, Math.ceil(this.fuse).toString(), x, y - 58, 26, [255, 230, 150], 0.5, 0.5, 1, "title");
  }
  drawGlow(): void {}
}

// =============================================================================================
/** SNOW GLOBE: crack the glass and one of the bosses inside bursts out (a different surprise each run). */
export const GLOBE_PRISONERS: BossClass[] = [Dreadnought, Gemini, Mirage, HiveQueen];

export class SnowGlobe extends Boss {
  prisoner: BossClass;
  cracks: [number, number, number, number][] = [];
  shake = 0;
  silhouette: string;
  constructor(world: World, power = 1) {
    super(world, power);
    this.name = "SNOW GLOBE";
    this.title = "Something is inside...";
    this.frame = P + "spaceStation_020";
    this.scale = 0.5;
    this.baseHp = 1700;
    this.radius = 96;
    this.theme = ICE;
    this.color = ICE;
    this.shape = "flake";
    this.phaseAt = [0.6, 0.25];
    this.homeY = 280;
    this.score = 8000;
    this.initBoss();
    this.prisoner = rng.pick(GLOBE_PRISONERS);
    const probe = { Dreadnought: "bosses/spaceShips_005", Gemini: P + "spaceShips_009", Mirage: P + "spaceShips_003", HiveQueen: "bosses/spaceShips_002" } as Record<string, string>;
    this.silhouette = probe[this.prisoner.name] ?? "bosses/spaceShips_005";
  }
  enterPhase(p: number): void {
    super.enterPhase(p);
    this.invuln = 0.5;
    for (let i = 0; i < 6; i++) {
      const a = fxr(0, TAU);
      const r = fxr(20, 90);
      this.cracks.push([Math.cos(a) * r, Math.sin(a) * r, a + fxr(-0.8, 0.8), fxr(40, 90)]);
    }
    this.world.audio.play("snow");
    this.world.banner(p === 1 ? "THE GLASS CRACKS" : "IT'S BREAKING OUT", ICE, 1.4, "", true);
  }
  move(dt: number): void {
    this.glide(W / 2 + Math.sin(this.t * 0.5) * 120, this.homeY + Math.sin(this.t * 0.9) * 20, 1.2, dt);
  }
  attacks(): (() => Script)[] {
    const a: (() => Script)[] = [this.snowSpiral, this.flurry];
    if (this.phase >= 1) a.push(this.iceRain);
    return a;
  }
  *snowSpiral(): Script {
    let a = fxr(0, TAU);
    for (let i = 0; i < 34; i++) {
      for (let k = 0; k < 5; k++) this.shot(this.x, this.y, a + (k * TAU) / 5, 170, FROST, 7, 12);
      a += 0.16;
      yield 0.09;
    }
  }
  *flurry(): Script {
    for (let r = 0; r < 4; r++) {
      const base = this.pAim();
      for (let i = 0; i < 9; i++) this.shot(this.x, this.y + 60, base + (i - 4) * 0.12, 220 + r * 15, SNOW, 9, 12, { frost: true });
      this.world.audio.play("enemy_heavy", 0.6);
      yield 0.55;
    }
  }
  *iceRain(): Script {
    for (let i = 0; i < 40; i++) {
      this.shot(fxr(20, W - 20), -10, Math.PI / 2 + fxr(-0.15, 0.15), fxr(170, 260), FROST, 7, 12, { shape: "shard" });
      yield 0.06;
    }
  }
  beginDeath(): void {
    // the twist: instead of dying, the glass shatters and the prisoner bursts out
    const w = this.world;
    this.alive = false;
    this.state = "dying";
    for (const b of this.beams) b.alive = false;
    w.fx.explode(this.x, this.y, 260, ICE, "sonic");
    w.fx.burst(this.x, this.y, SNOW, 90, 700, 1.2, 18, "flake", 1.2);
    w.fx.burst(this.x, this.y, [200, 235, 255], 60, 900, 0.8, 14, "spark", 1);
    w.fx.doFlash(0.8, [220, 240, 255]);
    w.fx.shake(1);
    w.audio.play("explode_huge");
    w.audio.play("snow");
    w.haptic("heavy");
    w.addScore(this.score * this.power, this.x, this.y, "GLASS SHATTERED");
    w.ebulletsToScore();
    w.globeBreak(this.prisoner, this.x, this.y);
  }
  draw(d: Draw, ox: number, oy: number): void {
    const x = this.x + ox;
    const y = this.y + oy;
    const R = 92;
    d.glow(L.GLOW, x, y, 190, ICE, 0.35 + 0.1 * Math.sin(this.t * 2));
    // base
    d.img(L.BOSS, P + "spaceBuilding_012", x, y + R + 6, 0.9, 0, 1, 0xb8d4f0);
    // prisoner silhouette inside
    const sx = Math.sin(this.t * 0.9) * 12;
    d.flash(L.BOSS, this.silhouette, x + sx, y + 6, 0.38, Math.sin(this.t) * 0.1, 0.85, 0x0c1830);
    d.glow(L.BOSS, x + sx, y + 6, 60, [255, 80, 80], 0.15 + 0.15 * Math.sin(this.t * 5));
    // swirling snow inside
    for (let i = 0; i < 26; i++) {
      const a = this.t * (0.6 + (i % 5) * 0.15) + i * 2.4;
      const r = ((i * 37) % 80) + 4;
      d.tex(L.BOSS, "dot", x + Math.cos(a) * r, y + Math.sin(a * 1.3) * r * 0.85, 0.35, 0, 0.85);
    }
    // glass
    d.circle(L.BOSS, x, y, R, 0, [190, 225, 255], 0.12);
    d.circle(L.BOSS, x, y, R, 3, [220, 240, 255], 0.9);
    d.circle(L.BOSS, x - 30, y - 34, 18, 0, [255, 255, 255], 0.3);
    if (this.flash > 0) d.circle(L.BOSS, x, y, R, 0, [255, 255, 255], 0.25);
    const g = d.g(L.BOSS);
    g.lineStyle(2, 0xffffff, 0.9);
    for (const [cx, cy, a, len] of this.cracks) {
      g.beginPath();
      g.moveTo(x + cx, y + cy);
      g.lineTo(x + cx + Math.cos(a) * len * 0.5, y + cy + Math.sin(a) * len * 0.5 + 6);
      g.lineTo(x + cx + Math.cos(a + 0.4) * len, y + cy + Math.sin(a + 0.4) * len);
      g.strokePath();
    }
  }
}

// =============================================================================================
/** GLACIER MAW: a rolling snowball that cracks open into a crystalline ice titan. */
export class GlacierMaw extends Boss {
  form = "snowball";
  roll = 0;
  snowR = 120;
  crown: Piece[] = [];
  constructor(world: World, power = 1) {
    super(world, power);
    this.name = "GLACIER MAW";
    this.title = "The Thing In The Snow";
    this.frame = "x/glacier";
    this.scale = 1.05;
    this.baseHp = 7000;
    this.radius = 110;
    this.theme = [150, 220, 255];
    this.color = ICE;
    this.shape = "flake";
    this.score = 60000;
    this.homeY = 270;
    this.initBoss();
    for (let i = 0; i < 8; i++) {
      const a = (i * TAU) / 8;
      this.crown.push(this.addPiece(new Piece("c" + i, P + "spaceParts_036", 0.55, Math.cos(a) * 20, Math.sin(a) * 20, a + Math.PI / 2, null, false, 0xbfe8ff)));
    }
    for (const c of this.crown) c.visible = false;
  }
  statusNote(): [string, RGB] | null {
    if (this.form === "snowball" && this.state === "fight") return ["SHOOT THE SNOW OFF", SNOW];
    if (this.form === "zero" && this.state === "fight" && this.morphT <= 0) return ["ABSOLUTE ZERO  -  FROST SLOWS YOU", FROST];
    return super.statusNote();
  }
  hit(dmg: number, x?: number, y?: number): number {
    const dealt = super.hit(dmg, x, y);
    if (dealt && this.form === "snowball") {
      this.snowR = 70 + 50 * Math.max(0, (this.hpFrac() - 0.66) / 0.34);
      if (x !== undefined && y !== undefined && Math.random() < 0.6)
        this.world.fx.particles.emit(x, y, fxr(-120, 120), fxr(-160, -40), 0.6, 8, 2, SNOW, "dot", 1, 400, 0, true);
    }
    return dealt;
  }
  enterPhase(p: number): void {
    super.enterPhase(p);
    const w = this.world;
    if (p === 1) {
      this.form = "titan";
      this.morph("THE THAW  -  ICE TITAN", 2.2);
      w.fx.burst(this.x, this.y, SNOW, 120, 700, 1.4, 22, "dot", 1.5);
      w.fx.burst(this.x, this.y, SNOW, 40, 500, 1.4, 18, "flake", 1.2);
      for (const c of this.crown) c.visible = true;
      this.r = 70;
    } else if (p === 2) {
      this.form = "zero";
      this.morph("ABSOLUTE ZERO", 2);
      w.bg.snow = 1;
    }
  }
  update(dt: number): void {
    this.roll += dt * (this.form === "snowball" ? (this.vx / 60 + 0.4) : 0);
    if (this.form !== "snowball") {
      const spread = this.form === "zero" ? 86 + Math.sin(this.t * 3) * 10 : 74;
      this.crown.forEach((c, i) => {
        const a = (i * TAU) / 8 + this.t * (this.form === "zero" ? 0.9 : 0.35);
        c.to(Math.cos(a) * spread, Math.sin(a) * spread, a + Math.PI / 2);
      });
      this.rigK = 6;
    }
    super.update(dt);
    if (this.form === "zero" && this.state === "fight") {
      this.world.bg.whiteout = Math.max(this.world.bg.whiteout, 0.12 + 0.1 * Math.sin(this.t * 0.8));
    }
  }
  move(dt: number): void {
    if (this.form === "snowball") {
      const tx = W / 2 + Math.sin(this.t * 0.7) * 210;
      const before = this.x;
      this.glide(tx, this.homeY + Math.abs(Math.sin(this.t * 1.4)) * 40, 1.6, dt);
      this.vx = (this.x - before) / Math.max(dt, 1e-4);
    } else this.glide(W / 2 + Math.sin(this.t * 0.45) * 170, this.homeY + Math.sin(this.t * 0.9) * 40, 1.2, dt);
  }
  morphMove(dt: number): void {
    this.glide(W / 2, 280, 1.5, dt);
  }
  attacks(): (() => Script)[] {
    if (this.form === "snowball") return [this.snowChunks, this.rollingWall, this.snowSpray];
    if (this.form === "titan") return [this.crystalLances, this.shardBloom, this.frostWaves, this.crystalLances];
    return [this.cryoBeams, this.shardBloom, this.blizzardCall, this.frostWaves];
  }
  *snowChunks(): Script {
    for (let i = 0; i < 8; i++) {
      this.shell(this.x, this.y + 60, Math.PI / 2 + fxr(-0.7, 0.7), fxr(220, 300), SNOW, fxr(0.7, 1.1), 9, 170, FROST, 12, 14);
      this.world.audio.play("snow", 0.6, this.x / W);
      yield 0.35;
    }
  }
  *rollingWall(): Script {
    for (let row = 0; row < 4; row++) {
      const gap = fxr(110, W - 110);
      for (let i = 0; i < 15; i++) {
        const x = 24 + (i * (W - 48)) / 14;
        if (Math.abs(x - gap) < 85) continue;
        this.shot(x, -10, Math.PI / 2, 180, SNOW, 9, 12, { shape: "orb", frost: true });
      }
      this.world.audio.play("enemy_heavy", 0.6);
      yield 1.1;
    }
  }
  *snowSpray(): Script {
    for (let i = 0; i < 40; i++) {
      this.shot(this.x, this.y + 40, this.pAim() + Math.sin(i * 0.4) * 0.6, 260, FROST, 6, 11);
      yield 0.06;
    }
  }
  *crystalLances(): Script {
    const w = this.world;
    w.audio.play("laser_charge");
    const picks = rng.shuffle([...this.crown]).slice(0, 3 + this.phase);
    for (const c of picks) {
      const fx = () => [this.x + c.x, this.y + c.y] as [number, number];
      const [sx, sy] = fx();
      this.beams.push(new Beam(sx, sy, this.pAim(sx, sy) + fxr(-0.25, 0.25), 1, 0.9, 20, [180, 235, 255], 2200, 26, 0, fx));
    }
    yield 2.1;
  }
  *shardBloom(): Script {
    for (let r = 0; r < 3 + this.phase; r++) {
      for (const c of this.crown) {
        const x = this.x + c.x;
        const y = this.y + c.y;
        const a = Math.atan2(c.y, c.x);
        for (const dd of [-0.15, 0.15]) this.shot(x, y, a + dd, 200 + r * 20, [190, 235, 255], 6, 12, { shape: "shard" });
      }
      this.world.audio.play("enemy_heavy", 0.7);
      yield 0.6;
    }
  }
  *frostWaves(): Script {
    for (let r = 0; r < 4; r++) {
      const gap = this.pAim() + fxr(-0.8, 0.8);
      for (let i = 0; i < 28; i++) {
        const a = (i * TAU) / 28;
        if (Math.abs(wrapAngle(a - gap)) < 0.3) continue;
        this.shot(this.x, this.y, a, 170, SNOW, 8, 13, { frost: true, shape: "flake" });
      }
      this.world.audio.play("enemy_heavy", 0.8);
      yield 0.8;
    }
  }
  *cryoBeams(): Script {
    const w = this.world;
    w.audio.play("laser_charge");
    const dd = rng.sign();
    const base = fxr(0, TAU);
    for (let i = 0; i < 4; i++)
      this.beams.push(new Beam(this.x, this.y, base + (i * TAU) / 4, 1.3, 4, 24, [170, 230, 255], 2200, 26, 0.45 * dd, () => [this.x, this.y]));
    yield 1.3;
    w.audio.play("beam");
    for (let i = 0; i < 10; i++) {
      this.shot(this.x, this.y, this.pAim(), 230, SNOW, 8, 13, { frost: true, shape: "orb" });
      yield 0.35;
    }
  }
  *blizzardCall(): Script {
    const w = this.world;
    w.banner("BLIZZARD", FROST, 1.2, "", true);
    w.bg.gust = rng.sign() * 260;
    w.bg.windT = 4;
    const g = new SwarmGroup(this.x, this.y + 40, rng.sign() * 120);
    w.addGroup(g);
    for (let i = 0; i < 6; i++) {
      const s = new Swarmer(w, g, i, 6);
      s.x = this.x;
      s.y = this.y;
      s.frame = "enemies/ufoBlue";
      s.color = FROST;
      s.shape = "flake";
      w.spawn(s);
    }
    for (let i = 0; i < 30; i++) {
      this.shot(fxr(0, W), -10, Math.PI / 2 + fxr(-0.3, 0.3), fxr(140, 220), SNOW, 7, 10, { shape: "flake" });
      yield 0.08;
    }
  }
  draw(d: Draw, ox: number, oy: number): void {
    const x = this.x + ox;
    const y = this.y + oy;
    const flick = this.state === "dying" && Math.floor(this.dieT * 14) % 2 === 0;
    d.glow(L.GLOW, x, y, 200, this.theme, 0.3 + 0.1 * Math.sin(this.t * 2));
    if (this.form === "snowball") {
      // ice core showing through as the snow comes off
      d.img(L.BOSS, this.frame, x, y, this.scale * 0.9, skinned(this.frame) ? 0 : this.t * 0.4, 1, 0x9fd8ff);
      d.tex(L.BOSS, "snowball", x, y, (this.snowR * 2) / 248, this.roll, 1);
      if (this.flash > 0) d.circle(L.BOSS, x, y, this.snowR, 0, [255, 255, 255], 0.35);
      if (flick) d.circle(L.BOSS, x, y, this.snowR, 0, [255, 255, 255], 0.4);
      // eyes glowing through the snow
      for (const s of [-1, 1]) d.glow(L.BOSS, x + s * 30, y - 10, 18, [120, 220, 255], 0.6 + 0.3 * Math.sin(this.t * 4));
      return;
    }
    this.drawRig(d, ox, oy);
    const art = skinned(this.frame);
    const rot = art ? Math.sin(this.t * 0.8) * 0.05 : this.t * 0.5;
    d.img(L.BOSS, this.frame, x, y, this.scale, rot, 1, 0xa8dcff);
    if (!art) d.img(L.BOSS, this.frame, x, y, this.scale * 0.6, -this.t, 0.6, 0xffffff, ADD);
    d.glow(L.BOSS, x, y, 60, [200, 240, 255], 0.7 + 0.3 * Math.sin(this.t * 8));
    if (this.flash > 0 || flick) d.flash(L.BOSS, this.frame, x, y, this.scale, rot, 0.4);
    void clamp;
  }
}

export { Part };

// ---- the boss arrives gift-wrapped ---------------------------------------------------------------
/** A giant present that floats down before some winter bosses. Shoot it open and the boss bursts out. */
export class GiantPresent extends Enemy {
  tex: string;
  bob = 0;
  constructor(world: World, public cls: BossClass, public power: number) {
    super(world, W / 2, -160);
    this.isHazard = false;
    this.tex = rng.pick(["gift_red", "gift_blue", "gift_green"]);
    this.baseHp = 420;
    this.radius = 95;
    this.score = 2000;
    this.drop = 0;
    this.ramDamage = 20;
    this.color = GOLD;
    this.init();
    this.maxHp = this.hp = this.baseHp * world.diff[1];
    world.globeEscapee = true; // the director waits for the boss inside
    world.banner("A GIFT FOR YOU?", GOLD, 2.2, "SHOOT IT OPEN", true);
    world.audio.play("gift");
  }
  think(dt: number): void {
    this.bob += dt;
    const ty = 300;
    this.y += (ty - this.y) * Math.min(1, 1.2 * dt);
    this.x = W / 2 + Math.sin(this.bob * 0.8) * 120;
    this.rot = Math.sin(this.bob * 2.4) * 0.08 * (1 + 2 * (1 - this.hp / this.maxHp));
    if (Math.random() < 0.3) this.world.fx.particles.emit(this.x + fxr(-90, 90), this.y - 80, fxr(-20, 20), fxr(-40, 10), 0.8, 6, 1, GOLD, "spark");
  }
  die(): void {
    this.alive = false;
    const w = this.world;
    w.kills++;
    w.addScore(this.score, this.x, this.y, `+${this.score}`);
    // wrapping and ribbons fly everywhere, then the boss bursts out
    w.fx.burst(this.x, this.y, [255, 60, 70], 40, 520, 0.9, 18, "spark", 1.5);
    w.fx.burst(this.x, this.y, GOLD, 40, 620, 1.1, 14, "spark", 1.2);
    w.fx.burst(this.x, this.y, SNOW, 30, 400, 0.9, 12, "flake", 1.5);
    w.fx.ring(this.x, this.y, 20, 420, 0.6, GOLD, 6);
    w.fx.doFlash(0.6, [255, 240, 200]);
    w.fx.shake(0.8);
    w.hitstop(0.12);
    w.audio.play("explode_big");
    w.audio.play("gift");
    w.audio.music("boss");
    const b = new this.cls(w, this.power);
    b.x = this.x;
    b.y = this.y;
    b.state = "fight";
    b.invuln = 1.2;
    w.spawnBoss(b);
    w.globeEscapee = false;
    w.stats.surprises++;
    w.logCodex("present_boss");
  }
  draw(d: Draw, ox: number, oy: number): void {
    const x = this.x + ox;
    const y = this.y + oy;
    const dmg = 1 - this.hp / this.maxHp;
    d.glow(L.GLOW, x, y, 200, GOLD, 0.3 + 0.15 * Math.sin(this.t * 5));
    d.tex(L.ENEMY, this.tex, x, y, 2.6 + 0.05 * Math.sin(this.t * 6), this.rot);
    if (this.flash > 0) d.flash(L.ENEMY, this.tex, x, y, 2.6, this.rot, 0.6, 0xffffff, this.tex);
    // light leaks through the tears as it takes damage
    if (dmg > 0.3) d.glow(L.ENEMY, x + Math.sin(this.t * 13) * 20, y, 60 + 120 * dmg, [255, 200, 120], 0.25 + 0.4 * dmg);
    d.text(L.ENEMY, "?", x, y + 4, 64, [255, 240, 200], 0.5, 0.5, 0.5 + 0.4 * Math.sin(this.t * 4), "title");
    // health bar
    d.rect(L.ENEMY, x - 90, y + 110, 180, 8, [30, 20, 10], 0.8, 3);
    d.rect(L.ENEMY, x - 90, y + 110, 180 * (1 - dmg), 8, GOLD, 1, 3);
  }
  drawGlow(): void {}
}
