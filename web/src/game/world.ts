// The game world: entity simulation, collisions, scoring, drops, boss events, Snow Surprises, perks, weather.
import Phaser from "phaser";
import { Draw, L, ADD, bulletTex, BulletShape } from "../core/draw";
import { W, H, RGB, DIFFICULTY, CYAN, GOLD, ICE, SNOW, AURORA, WEAPON_ORDER, TAU, clamp, wrapAngle } from "../core/config";
import { rng, fxr } from "../core/rng";
import { save } from "../core/save";
import { platform } from "../core/platform";
import type { Audio } from "../core/audio";
import { FX, texWidth } from "./fx";
import { Background } from "./background";
import { BulletPool, Bullet, Missile, faceUp } from "./projectiles";
import { Player } from "./player";
import { Enemy, SwarmGroup, ShotOpts, Scout, Elite } from "./enemies";
import { Boss, BossClass } from "./bosses";
import { PowerUp, randomKind } from "./powerups";
import { FormCore, formInfo } from "./forms";
import { Director } from "./director";
import { Surprise, KIND_COLOR, FROST } from "./winter";
import { Perk, rollPerks } from "./perks";
import { hiVis, HIVIS_COLOR } from "../core/quality";
import { Twist, todaysTwist } from "./twists";
import { bossPortrait, hasBossArt } from "./bossart";
import { clearRage } from "./aiart";
import { flashScale } from "../core/quality";

const INTRO_T = 1.7;
/** Greedy word wrap by an approximate glyph width (no measuring needed for this short text). */
function wrapText(_d: Draw, s: string, w: number, size: number): string[] {
  const per = Math.max(8, Math.floor(w / (size * 0.62)));
  const out: string[] = [];
  let cur = "";
  for (const word of s.split(" ")) {
    if ((cur + " " + word).trim().length > per) {
      out.push(cur);
      cur = word;
    } else cur = (cur + " " + word).trim();
  }
  if (cur) out.push(cur);
  return out;
}

/** Jagged lightning between two points (re-randomised every frame so it crackles). */
export function drawBolt(d: Draw, x0: number, y0: number, x1: number, y1: number, color: RGB, w = 3): void {
  const n = Math.max(4, Math.floor(Math.hypot(x1 - x0, y1 - y0) / 26));
  const nx = -(y1 - y0);
  const ny = x1 - x0;
  const len = Math.hypot(nx, ny) || 1;
  const pts: [number, number][] = [[x0, y0]];
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const off = (Math.random() - 0.5) * 34;
    pts.push([x0 + (x1 - x0) * t + (nx / len) * off, y0 + (y1 - y0) * t + (ny / len) * off]);
  }
  pts.push([x1, y1]);
  const ga = d.g(L.BEAM, true);
  const gn = d.gTop(L.BEAM);
  for (const [g, width, c, a] of [[ga, w * 4, color, 0.35], [ga, w * 2, color, 0.8], [gn, Math.max(1, w * 0.6), [255, 255, 255] as RGB, 1]] as [Phaser.GameObjects.Graphics, number, RGB, number][]) {
    g.lineStyle(width, (c[0] << 16) | (c[1] << 8) | c[2], a);
    g.beginPath();
    g.moveTo(pts[0][0], pts[0][1]);
    for (const [x, y] of pts.slice(1)) g.lineTo(x, y);
    g.strokePath();
  }
  d.glow(L.BEAM, x1, y1, 26 + w * 4, color, 0.8);
}

export const BOSS_FORM: Record<string, string> = {
  "DREADNOUGHT VX-9": "dreadnought", "GEMINI TWINS": "gemini", "CITADEL ARRAY": "citadel", "LEVIATHAN": "leviathan",
  "MIRAGE ENGINE": "mirage", "HIVE QUEEN": "hivequeen", "ARES-7 WARFRAME": "ares", "OMEGA SINGULARITY": "omega",
  ZEUS: "zeus", POSEIDON: "poseidon", HADES: "hades", ODIN: "odin", THOR: "thor", FENRIR: "fenrir",
  KRAMPUS: "krampus", "THE RED SLEIGH": "santa", "YULE STORM": "santa",
};

export class Banner {
  t = 0;
  constructor(public text: string, public color: RGB, public dur: number, public sub = "", public small = false) {}
}

export interface Hittable {
  x: number;
  y: number;
  r: number;
  hit: (dmg: number, x?: number, y?: number) => number;
}

interface Wingman {
  x: number;
  y: number;
  t: number;
  life: number;
  cool: number;
  side: number;
}

export class World {
  diff: [number, number, number];
  hpScale = 1;
  rateScale = 1;
  // daily twist knobs
  hpMult = 1;
  scoreMult = 1;
  cacheRate = 1;
  twistSnow = 0;
  twist: Twist | null = null;
  pbullets = new BulletPool(600);
  ebullets = new BulletPool(1100);
  enemies: Enemy[] = [];
  pending: Enemy[] = [];
  delayed: [number, () => Enemy][] = [];
  missiles: Missile[] = [];
  powerups: PowerUp[] = [];
  cores: FormCore[] = [];
  groups: SwarmGroup[] = [];
  boss: Boss | null = null;
  globeEscapee = false;
  player: Player;
  fx: FX;
  director: Director;
  score = 0;
  scoreShown = 0;
  kills = 0;
  combo = 0;
  comboT = 0;
  maxCombo = 0;
  grazes = 0;
  time = 0;
  playTime = 0;
  banners: Banner[] = [];
  warningT = 0;
  warningName = "";
  result: "victory" | "gameover" | null = null;
  resultDelay = 0;
  lastHitBy = ""; // what last hurt the player (analytics: what kills people)
  slow = 0;
  bossesKilled = 0;
  bossDamage = 0; // counts toward the community boss
  stats = { modeSwitches: 0, titans: 0, surprises: 0, newCodex: [] as string[], perks: [] as string[], grades: [] as [string, string][] };
  perkOffer: Perk[] | null = null;
  perksTaken: Record<string, number> = {};
  icy: boolean;
  winterWeather = false;
  auroraT = 0;
  whiteoutT = 0;
  snowballT = 0;
  wingmen: Wingman[] = [];
  autofire: boolean;
  autoMissiles: boolean;
  reveal: { s: Surprise; t: number; x: number; y: number; isNew: boolean } | null = null;
  intro: { name: string; title: string; skill: string; theme: RGB; t: number } | null = null; // boss VS splash
  // feel & fairness
  stopT = 0; // hit-stop (simulation freeze, effects keep running)
  dda = 1; // adaptive difficulty: 0.8 (struggling) .. 1.12 (dominating)
  deaths = 0;
  noHullDamageT = 0;
  shieldDryT = 0; // time spent with a weak shield -> guaranteed shield drop ("pity")
  darkT = 0; // Hades: darkness around the ship
  bolts: { x0: number; y0: number; x1: number; y1: number; t: number; color: RGB; w: number }[] = [];
  slashes: { x: number; y: number; a: number; arc: number; r: number; t: number; color: RGB; line: boolean }[] = [];
  private hitCache: Hittable[] | null = null;
  private prevTheme = "";

  constructor(public scene: Phaser.Scene, public audio: Audio, public bg: Background, public mode: string, shipKey: string, touch: boolean) {
    this.diff = DIFFICULTY[save.data.settings.difficulty] ?? DIFFICULTY.NORMAL;
    this.fx = new FX(scene);
    this.icy = mode === "whiteout" || mode === "daily" || mode === "prologue" || mode === "quick" || mode === "xmas";
    this.player = new Player(this, shipKey);
    clearRage();
    // a softer start for brand-new pilots: slower enemy bullets for their first two runs
    if (save.data.stats.runs < 2 && mode !== "bossrush") this.dda = 0.85;
    this.director = new Director(this, mode);
    if (mode === "xmas") this.cacheRate = 2.2; // Christmas: gifts everywhere
    if (mode === "daily") {
      this.twist = todaysTwist();
      this.twist.apply(this);
    }
    this.autofire = save.data.settings.autofire || touch;
    this.autoMissiles = touch;
    bg.speed = 1;
    bg.whiteout = 0;
    audio.play("voice_ready");
  }

  // ---- API used by entities -------------------------------------------------------------
  frameW(frame: string): number {
    return texWidth(this.scene, frame);
  }
  haptic(style: "light" | "medium" | "heavy" | "success" | "warning" | "error"): void {
    if (save.data.settings.haptics) platform.haptic(style);
  }
  spawn(e: Enemy): void {
    this.pending.push(e);
  }
  spawnLater(delay: number, make: () => Enemy): void {
    this.delayed.push([delay, make]);
  }
  pendingCount(): number {
    return this.pending.length + this.delayed.length;
  }
  addGroup(g: SwarmGroup): void {
    this.groups.push(g);
  }

  enemyShot(x: number, y: number, angle: number, speed: number, color: RGB, radius: number, dmg: number, o: ShotOpts = {}): Bullet | null {
    let shape: BulletShape = o.shape ?? "orb";
    let frost = !!o.frost;
    if (this.whiteoutT > 0) angle += fxr(-0.45, 0.45);
    speed *= 0.86 + 0.14 * this.dda;
    if (this.snowballT > 0) {
      speed *= 0.6;
      color = SNOW;
      shape = "orb";
      frost = false;
      radius = Math.max(radius, 8);
    }
    if (frost) shape = shape === "orb" ? "orb" : shape;
    const b = this.ebullets.spawn(x, y, Math.cos(angle) * speed, Math.sin(angle) * speed, dmg, radius * 0.75);
    if (!b) return null;
    b.frame = bulletTex(this.scene, hiVis() ? HIVIS_COLOR : frost ? [150, 210, 255] : color, radius, shape);
    b.color = color;
    b.rotate = shape === "needle" || shape === "crescent" || shape === "shard" || shape === "cane" || shape === "feather" || shape === "bolt";
    b.turn = o.turn ?? 0;
    b.accel = o.accel ?? 0;
    b.home = o.home ?? 0;
    b.life = o.life ?? 8;
    b.frost = frost;
    return b;
  }

  get multiplier(): number {
    return Math.min(8, 1 + Math.floor(this.combo / 10)) * (this.auroraT > 0 ? 3 : 1);
  }

  addScore(pts: number, x?: number, y?: number, label?: string, color: RGB = GOLD): void {
    if (this.player.doubleScore > 0) pts *= 2;
    this.score += Math.floor(pts * this.scoreMult);
    if (x !== undefined && y !== undefined && label) this.fx.text(x, y, label, color, 18, 0.9);
  }

  onEnemyKilled(e: Enemy): void {
    this.kills++;
    if (!e.isHazard) for (const f of Object.values(this.player.forms)) f.onKill(e.x, e.y, e.isBoss);
    if (!e.isHazard) {
      this.player.tf.charge(2.5);
      this.combo++;
      this.maxCombo = Math.max(this.maxCombo, this.combo);
    }
    this.comboT = 3;
    const pts = e.score * this.multiplier;
    if (pts > 0)
      this.addScore(pts, e.x, e.y - 10, `${pts * (this.player.doubleScore > 0 ? 2 : 1)}`, pts < 1000 ? GOLD : [255, 140, 255]);
    if (this.combo && this.combo % 10 === 0 && !e.isHazard) {
      this.fx.text(this.player.x, this.player.y - 80, `COMBO x${Math.min(8, 1 + Math.floor(this.combo / 10))}`, CYAN, 24, 1.2);
      this.audio.play("pickup", 0.6);
    }
    const low = this.player.hull < this.player.maxHull * 0.35;
    if (this.shieldDryT > 14 && !e.isHazard) {
      this.shieldDryT = 0;
      this.drop(e.x, e.y, "shield");
      return;
    }
    if (rng.chance(e.drop * (low ? 1.6 : 1))) {
      let kind = randomKind();
      if (low && rng.chance(0.5)) kind = "repair";
      this.drop(e.x, e.y, kind);
    }
  }

  drop(x: number, y: number, kind: string): void {
    this.powerups.push(new PowerUp(x, y, kind));
  }
  dropCore(x: number, y: number, key: string, color: RGB): void {
    this.cores.push(new FormCore(x, y, key, color));
  }

  onPlayerHit(amount = 0): void {
    if (this.combo > 0) this.combo = Math.floor(this.combo / 2);
    if (this.boss && this.boss.state === "fight") this.boss.onPlayerDamaged(amount);
  }

  // ---- boss scaling: harder as the player grows stronger, and every boss in Boss Rush raises the stakes ----
  /** 1.0 for a fresh ship; grows with weapon levels, stolen forms and upgrade cards (capped). */
  playerPower(): number {
    const p = this.player;
    const weapons = Object.values(p.weapons).reduce((a, b) => a + b, 0);
    const forms = Object.values(p.forms).reduce((a, f) => a + f.level, 0);
    return Math.min(1.8, 1 + 0.035 * (weapons - 1) + 0.045 * forms + 0.02 * this.stats.perks.length);
  }
  get ascension(): number {
    return this.mode === "bossrush" ? this.bossesKilled : 0;
  }
  bossHpScale(): number {
    const mode: Record<string, number> = { quick: 1.1, whiteout: 1.3, daily: 1.3, pantheon: 1.35, campaign: 1.3, survival: 1.25, bossrush: 1.35 };
    return (mode[this.mode] ?? 1.3) * this.playerPower() * (1 + 0.06 * this.ascension);
  }
  bossFireScale(): number {
    return (this.mode === "bossrush" ? 1.1 : 1.05) * (1 + 0.025 * this.ascension);
  }
  bossDmgScale(): number {
    return 1.2 * (1 + 0.035 * this.ascension);
  }
  /** Escorts for the SUMMON skill. */
  makeEscort(x: number, y: number, elite: boolean): Enemy {
    if (elite) return new Elite(this, x, y);
    const s = new Scout(this, x, y);
    s.frame = "enemies/enemyRed3";
    return s;
  }
  onPlayerDeath(): void {
    this.deaths++;
    platform.event("player_death", { mode: this.mode, at: this.boss ? this.boss.name : this.director.label, cause: this.lastHitBy, n: this.deaths, t: Math.round(this.playTime) });
    this.dda = Math.max(0.8, this.dda - 0.07);
  }
  hitstop(sec: number): void {
    this.stopT = Math.max(this.stopT, sec);
  }
  /** Lightning bolt flash (drawn jagged for `dur` seconds). */
  bolt(x0: number, y0: number, x1: number, y1: number, color: RGB = [200, 230, 255], w = 3, dur = 0.12): void {
    if (this.bolts.length < 40) this.bolts.push({ x0, y0, x1, y1, t: dur, color, w });
  }
  /** HELIX ZERO blade: damages everything inside the arc and cuts enemy bullets out of the air. */
  addSlash(x: number, y: number, a: number, arc: number, r: number, dmg: number, color: RGB, line = false): void {
    this.slashes.push({ x, y, a, arc, r, t: 0.22, color, line });
    if (this.slashes.length > 12) this.slashes.shift();
    if (dmg <= 0) return;
    const inArc = (px: number, py: number, pr: number) => {
      const dx = px - x;
      const dy = py - y;
      const d = Math.hypot(dx, dy);
      if (d > r + pr) return false;
      return arc >= Math.PI * 2 - 0.01 || Math.abs(wrapAngle(Math.atan2(dy, dx) - a)) <= arc / 2 + pr / Math.max(d, 1);
    };
    let hits = 0;
    for (const h of this.hittables())
      if (inArc(h.x, h.y, h.r)) {
        h.hit(dmg, h.x, h.y);
        hits++;
        this.fx.sparks(h.x, h.y, color, 4, 300);
      }
    let cut = 0;
    for (const b of this.ebullets.active)
      if (b.alive && inArc(b.x, b.y, b.r)) {
        b.alive = false;
        cut++;
      }
    if (cut) {
      this.addScore(cut * 5);
      this.player.tf.charge(cut * 0.15);
    }
    if (hits) this.hitstop(0.03);
  }
  /** Remove enemy bullets close to the player (fair boss entrances / wave starts). */
  clearAround(r = 150): void {
    const p = this.player;
    for (const b of this.ebullets.active) if (b.alive && (b.x - p.x) ** 2 + (b.y - p.y) ** 2 < r * r) b.alive = false;
  }

  nova(x: number, y: number, power = 1): void {
    const fx = this.fx;
    fx.doFlash(0.8, [200, 230, 255]);
    fx.shake(0.8);
    fx.ring(x, y, 20, 1400, 1, [140, 220, 255], 10);
    fx.ring(x, y, 10, 900, 0.7, [255, 255, 255], 4);
    fx.burst(x, y, [120, 200, 255], 60, 900, 0.9, 20, "spark", 1.5);
    this.audio.play("bomb");
    this.ebulletsToScore();
    for (const e of [...this.enemies]) {
      if (e.alive && e.onScreen() && !e.ghost) e.hit((e.isBoss ? 70 : 160) * power, e.x, e.y);
      if (e instanceof Boss) for (const p of e.liveParts()) e.hitPart(p, (p.hp !== null ? 120 : 70 / Math.max(1, e.parts.length)) * power, p.x, p.y);
    }
  }

  ebulletsToScore(): void {
    let n = 0;
    for (const b of this.ebullets.active) {
      if (!b.alive) continue;
      n++;
      if (n % 3 === 0) this.fx.particles.emit(b.x, b.y, 0, -80, 0.5, 14, 2, GOLD, "spark");
    }
    this.ebullets.clear();
    if (n) this.addScore(n * 10);
  }

  banner(text: string, color: RGB, dur = 2, sub = "", small = false): void {
    this.banners = [];
    this.banners.push(new Banner(text, color, dur, sub, small));
  }
  warning(name: string): void {
    this.warningT = 3.6;
    this.warningName = name;
    this.audio.playSiren();
    this.fx.shake(0.3);
    this.haptic("warning");
  }
  spawnBoss(b: Boss): void {
    clearRage();
    platform.event("boss_reached", { boss: b.name, mode: this.mode, t: Math.round(this.playTime) });
    this.clearAround(220);
    this.boss = b;
    this.enemies.push(b);
    if (hasBossArt(this.scene, b.name)) {
      this.intro = { name: b.name, title: b.title, skill: b.skill ? `SKILL: ${b.skill.name}  -  ${b.skill.hint}` : "", theme: b.theme, t: 0 };
      this.audio.play("explode_big", 0.7);
    } else this.banner(b.name, b.theme, 3, b.skill ? `${b.title}   -   SKILL: ${b.skill.name}  (${b.skill.hint})` : b.title);
    if (!this.audio.bossLine(b.name, "in")) this.audio.play("voice_fight");
  }
  /** Boss VS splash: the painted portrait slams in with its name, title and skill. */
  drawIntro(d: Draw): void {
    const it = this.intro;
    if (!it) return;
    const t = it.t;
    const out = Math.min(1, Math.max(0, (INTRO_T - t) / 0.3));
    const band = Math.min(1, t / 0.15) * out;
    const cy = H * 0.4;
    const l = L.OVERTOP;
    d.rect(l, 0, cy - 170, W, 340, [4, 6, 16], 0.82 * band);
    d.rect(l, 0, cy - 172, W, 4, it.theme, band);
    d.rect(l, 0, cy + 168, W, 4, it.theme, band);
    // portrait slams in from the right
    const k = Math.min(1, t / 0.22);
    const px = W + 260 - (W + 260 - W * 0.68) * (1 - (1 - k) ** 3);
    d.glow(l, px, cy, 240, it.theme, 0.5 * out);
    bossPortrait(d, l, it.name, px, cy, 330 * (1 + 0.25 * (1 - k)), true, out);
    if (t > 0.22 && t < 0.32) d.fullscreen(l, [255, 255, 255], 0.35 * (1 - (t - 0.22) / 0.1) * flashScale());
    // name from the left
    const k2 = Math.min(1, Math.max(0, (t - 0.25) / 0.2));
    const nx = -300 + (40 + 300) * (1 - (1 - k2) ** 3);
    d.text(l, "WARNING  -  BOSS", nx, cy - 120, 14, [255, 90, 90], 0, 0.5, out * k2, "narrow");
    const words = it.name.split(" ");
    const lines = it.name.length > 12 && words.length > 1 ? [words.slice(0, Math.ceil(words.length / 2)).join(" "), words.slice(Math.ceil(words.length / 2)).join(" ")] : [it.name];
    lines.forEach((ln, i) => d.glowText(l, ln, nx, cy - 70 + i * 52, 44, it.theme, 0, 0.5, out * k2, "title"));
    const k3 = Math.min(1, Math.max(0, (t - 0.45) / 0.2)) * out;
    d.text(l, it.title.toUpperCase(), 40, cy + 20 + (lines.length - 1) * 40, 15, [220, 225, 240], 0, 0.5, k3, "narrow");
    if (it.skill) wrapText(d, it.skill, W * 0.42, 13).forEach((ln, i) => d.text(l, ln, 40, cy + 60 + (lines.length - 1) * 40 + i * 18, 13, GOLD, 0, 0.5, k3, "narrow"));
  }
  bossDying(_b: Boss): void {
    this.ebulletsToScore();
    this.slowmo(1.2);
    this.audio.music(null);
  }
  onBossDefeated(b: Boss): void {
    // grade the fight: hits taken and time to kill
    const hits = b.hitsTaken;
    const grade = hits === 0 && b.fightT < 150 ? "S" : hits <= 2 ? "A" : hits <= 5 ? "B" : "C";
    const gradeMult = { S: 2, A: 1.5, B: 1.2, C: 1 }[grade]!;
    this.stats.grades.push([b.name, grade]);
    platform.event("boss_defeated", { boss: b.name, grade, mode: this.mode, t: Math.round(b.fightT) });
    const g = save.data.grades;
    const order = "SABC";
    if (!g[b.name] || order.indexOf(grade) < order.indexOf(g[b.name])) {
      g[b.name] = grade;
      save.touch();
    }
    const key = BOSS_FORM[b.name];
    if (key) this.dropCore(b.x, b.y, key, b.theme);
    clearRage();
    this.boss = null;
    this.bossesKilled++;
    const pts = Math.floor(b.score * b.power * gradeMult);
    this.addScore(pts, b.x, b.y, `BOSS BONUS ${pts}`, [255, 160, 255]);
    const gcol: RGB = grade === "S" ? GOLD : grade === "A" ? [120, 255, 170] : grade === "B" ? CYAN : [200, 200, 220];
    this.banner(`GRADE ${grade}`, gcol, 3.2, `${b.name} DESTROYED  +${pts}${this.mode === "bossrush" ? `   -   ASCENSION ${this.bossesKilled}: NEXT BOSS +${6 * this.bossesKilled}% HP, HITS HARDER` : ""}`);
    this.audio.play("voice_congrats");
    const p = this.player;
    const kinds = [p.weapon, "repair", "shield", rng.pick(["missiles", "bomb", "invincible", "double"])];
    if (this.mode === "bossrush") kinds.push("repair", rng.pick(WEAPON_ORDER));
    kinds.forEach((k, i) => this.drop(b.x + (i - kinds.length / 2) * 50, b.y, k));
    const d = this.director;
    if (d.stages && d.stageI + 1 >= d.stages.length) this.audio.music("ending");
    else if (this.mode !== "survival") this.audio.music(this.icy ? "level2" : "level2");
  }

  /** SNOW GLOBE twist: the glass shatters and the prisoner boss bursts out. */
  globeBreak(cls: BossClass, x: number, y: number): void {
    const b = new cls(this, 0.85);
    b.x = x;
    b.y = y;
    b.state = "fight";
    b.invuln = 1.5;
    b.t = 0;
    this.enemies = this.enemies.filter((e) => e !== this.boss);
    this.spawnBoss(b);
    this.banner("SURPRISE!", ICE, 2.4, `${b.name} WAS INSIDE`);
    this.audio.music("boss");
    this.stats.surprises++;
    this.logCodex("globe_" + b.name.toLowerCase().replace(/[^a-z]/g, ""));
  }

  waveCleared(n: number): void {
    const bonus = 500 * n;
    this.addScore(bonus);
    this.banner("WAVE CLEAR", [120, 255, 200], 2.2, `BONUS +${bonus * (this.player.doubleScore > 0 ? 2 : 1)}`);
    const p = this.player;
    if (p.mods.waveShield) p.gainShield(p.maxShield * p.mods.waveShield);
    let kind = p.level < 5 && rng.chance(0.6) ? p.weapon : rng.pick([rng.pick(WEAPON_ORDER), "repair", "shield", "missiles", "bomb"]);
    if (p.shield < p.maxShield * 0.35) kind = "shield";
    else if (p.hull < p.maxHull * 0.35) kind = "repair";
    const x = rng.range(160, W - 160);
    this.drop(x, 200, kind);
    this.fx.ring(x, 200, 10, 90, 0.5, [120, 255, 200], 3);
  }

  offerPerks(): void {
    this.perkOffer = rollPerks(this.perksTaken, this.icy);
    if (!this.perkOffer.length) {
      this.perkOffer = null;
      this.director.perkChosen();
      return;
    }
    this.audio.play("powerup", 0.6);
  }
  choosePerk(i: number): void {
    const k = this.perkOffer?.[i];
    if (!k) return;
    k.apply(this.player);
    this.perksTaken[k.id] = (this.perksTaken[k.id] ?? 0) + 1;
    this.stats.perks.push(k.id);
    this.perkOffer = null;
    this.fx.text(this.player.x, this.player.y - 70, k.name, k.color, 22, 1.2);
    this.audio.play("ui_select");
    this.haptic("success");
    this.director.perkChosen();
  }

  victory(): void {
    if (this.result === null) {
      this.result = "victory";
      this.resultDelay = 3;
      this.audio.music("ending");
      this.audio.play("voice_victory");
    }
  }
  slowmo(dur: number): void {
    this.slow = Math.max(this.slow, dur);
  }

  pull(x: number, y: number): [number, number] {
    let gx = 0;
    let gy = 0;
    if (this.boss && this.boss.state === "fight") [gx, gy] = this.boss.pull(x, y);
    if (this.winterWeather) gx += this.bg.wind * 0.22;
    return [gx, gy];
  }

  hittables(): Hittable[] {
    if (this.hitCache) return this.hitCache;
    const out: Hittable[] = [];
    for (const e of this.enemies)
      if (e.alive && !e.ghost && e.y > -30 && e.y < H + 30) out.push({ x: e.x, y: e.y, r: e.r, hit: (d, x, y) => e.hit(d, x, y) });
    const b = this.boss;
    if (b) for (const q of b.solidParts()) out.push({ x: q.x, y: q.y, r: q.r, hit: (d, x, y) => b.hitPart(q, d, x, y) });
    this.hitCache = out;
    return out;
  }
  hasTargets(): boolean {
    return this.enemies.some((e) => e.alive && !e.isHazard && e.y > 0 && !e.ghost) || (this.boss?.liveParts().length ?? 0) > 0;
  }

  // ---- Snow Surprises -----------------------------------------------------------------------
  revealSurprise(x: number, y: number, s: Surprise): void {
    const isNew = this.logCodex(s.id);
    this.stats.surprises++;
    this.reveal = { s, t: 0, x, y, isNew };
    const c = KIND_COLOR[s.kind];
    this.fx.text(x, y - 20, s.name, c, 22, 1.6, -50);
    if (isNew) this.fx.text(x, y + 12, "NEW IN CODEX!", [255, 255, 255], 15, 1.6, -50);
    this.fx.ring(x, y, 10, 120, 0.5, c, 4);
    this.audio.play(s.kind === "gift" || s.kind === "secret" ? "gift" : "laser_charge", 0.8, x / W);
    s.run(this, x, y);
  }
  logCodex(id: string): boolean {
    const c = save.data.codex;
    const isNew = !c[id];
    c[id] = (c[id] ?? 0) + 1;
    save.data.stats.surprises++;
    save.touch();
    if (isNew) this.stats.newCodex.push(id);
    return isNew;
  }
  startAurora(dur: number): void {
    this.auroraT = dur;
    this.prevTheme = this.bg.theme;
    this.bg.setTheme("aurora");
    this.banner("AURORA GATE", AURORA, 2, "TRIPLE SCORE", true);
    this.fx.doFlash(0.4, AURORA);
  }
  startWhiteout(dur: number): void {
    this.whiteoutT = Math.max(this.whiteoutT, dur);
    this.banner("WHITEOUT", SNOW, 1.4, "ENEMIES ARE BLINDED TOO", true);
  }
  snowballFight(dur: number): void {
    this.snowballT = dur;
    for (const b of this.ebullets.active) {
      if (!b.alive) continue;
      b.vx *= 0.6;
      b.vy *= 0.6;
      b.frame = bulletTex(this.scene, SNOW, 8, "orb");
      b.rotate = false;
      b.frost = false;
    }
    this.banner("SNOWBALL FIGHT!", SNOW, 1.6, "ENEMY FIRE TURNS TO SNOW", true);
  }
  addWingman(x: number, y: number, life: number): void {
    const side = this.wingmen.length % 2 ? 1 : -1;
    this.wingmen.push({ x, y, t: 0, life, cool: 0, side });
    this.fx.ring(x, y, 10, 80, 0.4, ICE, 3);
  }

  // ---- update ----------------------------------------------------------------------------------
  update(realDt: number, inp: import("../core/input").GameInput): void {
    let dt = realDt;
    if (this.slow > 0) {
      this.slow -= realDt;
      dt *= 0.35;
    }
    if (this.stopT > 0) {
      this.stopT -= realDt;
      dt *= 0.05;
    }
    if (this.intro) {
      this.intro.t += realDt;
      if (this.intro.t < 0.3) this.fx.shake(0.02);
      if (this.intro.t >= INTRO_T) this.intro = null;
      else dt *= 0.12;
    }
    for (const b of this.bolts) b.t -= realDt;
    for (const s of this.slashes) s.t -= realDt;
    this.slashes = this.slashes.filter((s) => s.t > 0);
    this.bolts = this.bolts.filter((b) => b.t > 0);
    if (this.darkT > 0) this.darkT -= dt;
    // adaptive difficulty + shield pity bookkeeping
    const pl = this.player;
    if (pl.alive && !this.result) {
      this.noHullDamageT += dt;
      if (this.noHullDamageT > 60) {
        this.noHullDamageT = 0;
        this.dda = Math.min(1.12, this.dda + 0.03);
      }
      if (pl.shield < pl.maxShield * 0.25) this.shieldDryT += dt;
      else this.shieldDryT = 0;
    }
    this.hitCache = null;
    this.time += dt;
    if (!this.result) this.playTime += realDt;
    this.fx.update(dt);
    this.bg.update(dt);
    // the blizzard muffles the music
    this.audio.muffle = this.winterWeather ? clamp(this.bg.whiteout * 1.8 + Math.max(0, this.bg.snowNow - 0.45) * 1.2, 0, 0.9) : 0;
    this.updateTimers(dt);
    this.director.update(dt);
    const p = this.player;
    p.update(dt, inp);
    for (const g of this.groups) g.update(dt, p);
    this.groups = this.groups.filter((g) => g.t < 14);
    for (const d of this.delayed) {
      d[0] -= dt;
      if (d[0] <= 0) this.spawn(d[1]());
    }
    this.delayed = this.delayed.filter((d) => d[0] > 0);
    if (this.pending.length) {
      this.enemies.push(...this.pending);
      this.pending = [];
    }
    for (const e of this.enemies) e.update(dt);
    this.pbullets.update(dt);
    if (this.winterWeather) {
      const push = this.bg.wind * 0.25 * dt;
      if (push) for (const b of this.ebullets.active) b.vx += push;
    }
    this.ebullets.update(dt, p.alive ? p.x : undefined, p.alive ? p.y : undefined);
    const targets = this.enemies;
    for (const m of this.missiles) m.update(dt, targets, this.fx);
    for (const u of this.powerups) u.update(dt, p, p.mods.magnet);
    this.updateWingmen(dt);
    this.hitCache = null;
    this.collide();
    for (const c of this.cores) {
      c.update(dt, p);
      if (p.alive && (c.x - p.x) ** 2 + (c.y - p.y) ** 2 < 42 ** 2) {
        c.alive = false;
        this.absorbCore(c);
      }
    }
    this.cores = this.cores.filter((c) => c.alive);
    this.enemies = this.enemies.filter((e) => e.alive);
    this.missiles = this.missiles.filter((m) => m.alive);
    this.powerups = this.powerups.filter((u) => u.alive);
    if (this.boss && !this.boss.alive && this.boss.state !== "dying") this.boss = null;
    this.comboT -= dt;
    if (this.comboT <= 0 && this.combo) this.combo = 0;
    for (const b of this.banners) b.t += realDt;
    this.banners = this.banners.filter((b) => b.t < b.dur);
    if (this.reveal) {
      this.reveal.t += realDt;
      if (this.reveal.t > 2.2) this.reveal = null;
    }
    if (this.warningT > 0) this.warningT -= realDt;
    this.scoreShown += (this.score - this.scoreShown) * Math.min(1, 10 * realDt);
    if (p.gameOver && this.result === null) {
      this.result = "gameover";
      this.resultDelay = 1.1;
      this.audio.play("voice_gameover");
      this.audio.music(null);
    }
    if (this.result) this.resultDelay -= realDt;
  }

  private updateTimers(dt: number): void {
    if (this.auroraT > 0) {
      this.auroraT -= dt;
      if (Math.random() < 0.5) this.fx.particles.emit(fxr(0, W), -10, fxr(-20, 20), fxr(120, 200), 3, 10, 6, Math.random() < 0.5 ? GOLD : AURORA, "flake", 0, 0, 1.5);
      if (this.auroraT <= 0) this.bg.setTheme(this.prevTheme || "frost");
    }
    if (this.whiteoutT > 0) {
      this.whiteoutT -= dt;
      this.bg.whiteout = Math.max(this.bg.whiteout, 0.32 + 0.12 * Math.sin(this.time * 3));
    } else this.bg.whiteout = Math.max(0, this.bg.whiteout - dt * 0.6);
    if (this.snowballT > 0) this.snowballT -= dt;
  }

  private updateWingmen(dt: number): void {
    const p = this.player;
    for (const m of this.wingmen) {
      m.t += dt;
      const tx = p.x + m.side * 80;
      const ty = p.y + 30;
      m.x += (tx - m.x) * Math.min(1, 6 * dt);
      m.y += (ty - m.y) * Math.min(1, 6 * dt);
      m.cool -= dt;
      if (m.cool <= 0 && p.alive) {
        m.cool = 0.14;
        for (const dx of [-6, 6]) p.shoot("projectiles/laserBlue07", 0.7, m.x + dx, m.y - 20, -Math.PI / 2, 1100, 7 * p.mods.dmg, 8, [ICE, 12]);
      }
    }
    this.wingmen = this.wingmen.filter((m) => m.t < m.life);
  }

  absorbCore(c: FormCore): void {
    const p = this.player;
    const upgrade = c.key in p.forms;
    const f = p.addForm(c.key);
    const fx = this.fx;
    fx.doFlash(0.45, c.color);
    fx.ring(p.x, p.y, 10, 260, 0.6, c.color, 5);
    fx.ring(p.x, p.y, 10, 160, 0.45, GOLD, 3);
    fx.burst(p.x, p.y, c.color, 50, 520, 0.8, 16, "spark", 1.3);
    fx.shake(0.4);
    this.audio.play("powerup");
    this.audio.play(upgrade ? "voice_upgrade" : "voice_powerup");
    this.banner(upgrade ? `${f.name}  LV ${f.level}` : `FORM STOLEN: ${f.name}`, c.color, 2.6, f.desc.toUpperCase(), true);
    this.haptic("success");
    void formInfo;
  }

  // ---- collisions --------------------------------------------------------------------------------
  collide(): void {
    const p = this.player;
    const fx = this.fx;
    const BUCKET = 80;
    const grid = new Map<number, Enemy[]>();
    for (const e of this.enemies) {
      if (!e.alive || e.alpha < 0.47 || e.ghost) continue;
      for (let bx = Math.floor((e.x - e.r) / BUCKET); bx <= Math.floor((e.x + e.r) / BUCKET); bx++) {
        let l = grid.get(bx);
        if (!l) grid.set(bx, (l = []));
        l.push(e);
      }
    }
    const boss = this.boss;
    const parts = boss ? boss.liveParts() : [];
    const solid = boss ? boss.solidParts() : [];
    const freeze = p.mods.freeze;

    for (const b of this.pbullets.active) {
      if (!b.alive) continue;
      if (solid.length && boss) {
        for (const q of solid) {
          if (!q.alive) continue;
          const dx = q.x - b.x;
          const dy = q.y - b.y;
          if (dx * dx + dy * dy < (q.r + b.r) ** 2) {
            const dealt = boss.hitPart(q, b.dmg * (b.src === "main" ? boss.wardMult(p.cfg.key, b.x, b.y) : 1), b.x, b.y);
            if (dealt) this.hitFx(boss, b, dealt);
            else if (Math.random() < 0.5) fx.sparks(b.x, b.y, [180, 200, 255], 2, 150);
            b.alive = false;
            break;
          }
        }
        if (!b.alive) continue;
      }
      const cand = grid.get(Math.floor(b.x / BUCKET));
      if (!cand) continue;
      for (const e of cand) {
        if (!e.alive) continue;
        const dx = e.x - b.x;
        const dy = e.y - b.y;
        const rr = e.r + b.r;
        if (dx * dx + dy * dy < rr * rr) {
          if (b.hits && b.hits.has(e)) continue;
          const dealt = e.hit(b.dmg * (b.src === "main" && e instanceof Boss ? e.wardMult(p.cfg.key, b.x, b.y) : 1), b.x, b.y);
          if (freeze && dealt && !e.isHazard) e.frozen = Math.max(e.frozen, 0.6);
          this.hitFx(e, b, dealt);
          if (b.pierce > 0) {
            b.pierce--;
            (b.hits ??= new Set()).add(e);
          } else {
            b.alive = false;
            break;
          }
        }
      }
    }

    for (const m of this.missiles) {
      if (!m.alive) continue;
      for (const e of this.enemies) {
        if (e.alive && !e.ghost && (e.x - m.x) ** 2 + (e.y - m.y) ** 2 < (e.r + m.r) ** 2) {
          m.alive = false;
          e.hit(m.dmg * (e instanceof Boss ? e.wardMult(p.cfg.key, m.x, m.y) : 1), m.x, m.y);
          fx.explode(m.x, m.y, 70, [255, 160, 60], "simple", false);
          this.audio.play("explode_small", 0.6);
          for (const o of this.enemies) if (o !== e && o.alive && (o.x - m.x) ** 2 + (o.y - m.y) ** 2 < 70 * 70) o.hit(18, o.x, o.y);
          break;
        }
      }
      if (m.alive && boss)
        for (const q of solid)
          if (q.alive && (q.x - m.x) ** 2 + (q.y - m.y) ** 2 < (q.r + m.r) ** 2) {
            m.alive = false;
            boss.hitPart(q, m.dmg, m.x, m.y);
            fx.explode(m.x, m.y, 70, [255, 160, 60], "simple", false);
            break;
          }
    }

    if (!p.alive) return;
    const pr = p.r;
    const grazeR = 34;
    for (const b of this.ebullets.active) {
      if (!b.alive) continue;
      const dx = b.x - p.x;
      const dy = b.y - p.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < (pr + b.r) ** 2) {
        if (p.vulnerable) {
          p.damage(b.dmg, this.boss ? "boss_bullet" : "bullet");
          if (b.frost) p.chill = 1.6;
          b.alive = false;
          fx.burst(b.x, b.y, b.color, 8, 200, 0.3, 10);
        } else if (p.invincible > 0 || p.titan) {
          b.alive = false;
          fx.sparks(b.x, b.y, GOLD, 3);
        }
      } else if (d2 < (grazeR + b.r) ** 2 && !b.grazed && p.vulnerable) {
        b.grazed = true;
        this.grazes++;
        this.addScore(20 * p.mods.graze);
        p.tf.charge(1.2 * p.mods.graze);
        fx.particles.emit(p.x + dx * 0.5, p.y + dy * 0.5, dx * 2, dy * 2, 0.25, 10, 2, [200, 240, 255], "spark");
      }
    }
    for (const e of this.enemies) {
      if (!e.alive || e.ghost) continue;
      const rr = e.r * 0.8 + 16;
      if ((e.x - p.x) ** 2 + (e.y - p.y) ** 2 < rr * rr) {
        if ((p.invincible > 0 || p.titan) && !e.isBoss) e.hit(999, e.x, e.y);
        else if (p.vulnerable) {
          p.damage(e.ramDamage, e.isBoss ? "boss_ram" : "collision");
          if (!e.isBoss) e.hit(60, e.x, e.y);
        }
      }
    }
    if (boss) {
      for (const beam of boss.beams) if (beam.hits(p.x, p.y, pr)) p.damage(beam.dmg, "boss_beam");
      if (p.vulnerable && boss.state === "fight")
        for (const q of parts)
          if (q.alive && q.ram && (q.x - p.x) ** 2 + (q.y - p.y) ** 2 < (q.r * 0.8 + 14) ** 2) {
            p.damage(q.ram, "boss_ram");
            break;
          }
    }
    for (const u of this.powerups)
      if ((u.x - p.x) ** 2 + (u.y - p.y) ** 2 < 46 * 46) {
        u.alive = false;
        u.apply(this);
      }
  }

  private hitFx(e: Enemy, b: Bullet, dealt: number): void {
    const fx = this.fx;
    fx.particles.emit(b.x, b.y, 0, 0, 0.1, 28, 10, [180, 220, 255], "flare");
    if (Math.random() < 0.4) fx.sparks(b.x, b.y, [150, 210, 255], 2, 220, Math.PI / 2);
    this.audio.play("hit", 0.6, b.x / W);
    if (dealt && !e.isHazard) {
      const any = e as Enemy & { _acc?: number; _accT?: number };
      any._acc = (any._acc ?? 0) + dealt;
      if (this.time - (any._accT ?? -1) > 0.12) {
        any._accT = this.time;
        const acc = any._acc;
        any._acc = 0;
        fx.text(b.x + fxr(-12, 12), b.y - 12, String(Math.floor(acc)), acc < 30 ? [255, 255, 255] : [255, 220, 120], acc < 30 ? 13 : 16, 0.45, -110);
      }
    }
  }

  // ---- draw ----------------------------------------------------------------------------------------
  draw(d: Draw): void {
    const [ox, oy] = this.fx.offset();
    this.bg.draw(d);
    for (const e of this.enemies) e.drawGlow(d, ox, oy);
    for (const u of this.powerups) u.draw(d, ox, oy);
    for (const c of this.cores) c.draw(d, ox, oy);
    for (const e of this.enemies) if (!e.isBoss) e.draw(d, ox, oy);
    if (this.boss) {
      this.boss.draw(d, ox, oy);
      this.boss.drawBeams(d, ox, oy, this.time);
    }
    this.pbullets.drawPlayer(d, ox, oy);
    for (const m of this.missiles) m.draw(d, ox, oy);
    for (const m of this.wingmen) {
      const a = m.life - m.t < 2 ? 0.5 + 0.5 * Math.sin(m.t * 20) : 1;
      d.glow(L.PLAYER, m.x + ox, m.y + oy + 20, 24, ICE, 0.6 * a);
      d.img(L.PLAYER, this.player.frame, m.x + ox, m.y + oy, 0.5, 0, a, 0xbfe6ff);
    }
    this.player.draw(d, ox, oy);
    for (const b of this.bolts) drawBolt(d, b.x0 + ox, b.y0 + oy, b.x1 + ox, b.y1 + oy, b.color, b.w);
    for (const s of this.slashes) {
      const k = s.t / 0.22;
      const g = d.g(L.BEAM, true);
      const c = (s.color[0] << 16) | (s.color[1] << 8) | s.color[2];
      if (s.line) {
        g.lineStyle(30 * k, c, 0.8);
        g.lineBetween(-20, s.y + oy - Math.tan(s.a) * W / 2, W + 20, s.y + oy + Math.tan(s.a) * W / 2);
        d.gTop(L.BEAM).lineStyle(6 * k, 0xffffff, 1).lineBetween(-20, s.y + oy - Math.tan(s.a) * W / 2, W + 20, s.y + oy + Math.tan(s.a) * W / 2);
        continue;
      }
      const a0 = s.a - s.arc / 2;
      const a1 = s.a + s.arc / 2;
      for (const [rr, width, alpha] of [[0.82, 34, 0.35], [0.85, 16, 0.85]] as [number, number, number][]) {
        g.lineStyle(width * k, c, alpha);
        g.beginPath();
        g.arc(s.x + ox, s.y + oy, s.r * rr, a0, a1, false);
        g.strokePath();
      }
      const gt = d.gTop(L.BEAM);
      gt.lineStyle(4 * k, 0xffffff, 1);
      gt.beginPath();
      gt.arc(s.x + ox, s.y + oy, s.r * 0.86, a0, a1, false);
      gt.strokePath();
    }
    this.fx.drawUnder(d, ox, oy);
    this.fx.drawOver(d, ox, oy);
    this.ebullets.drawEnemy(d, ox, oy);
    this.bg.drawWeather(d);
    d.tex(L.VIGNETTE, "vignette", W / 2, H / 2, 1, 0, 1).setDisplaySize(W + 4, H + 4);
    if (this.auroraT > 0) d.fullscreen(L.VIGNETTE, AURORA, 0.05 + 0.03 * Math.sin(this.time * 4));
    if (this.darkT > 0) {
      const k = Math.min(1, this.darkT * 2);
      const p = this.player;
      const im = d.tex(L.VIGNETTE, "darkness", p.x + ox, p.y + oy, 1, 0, 0.96 * k);
      im.setDisplaySize(W * 2.6, W * 2.6);
    }
    if (this.player.chill > 0) d.tex(L.VIGNETTE, "hurt", W / 2, H / 2, 1, 0, Math.min(1, this.player.chill) * 0.5, 0x9fd8ff).setDisplaySize(W + 20, H + 20);
    this.fx.drawScreen(d);
    this.drawIntro(d);
    void ADD;
    void faceUp;
    void TAU;
    void clamp;
  }
}

export { FROST };
