// Player ship: movement (keys / relative touch drag), weapons, missiles, nova bomb, dash, shield & hull,
// the transforming rig (Fighter / Strike Jet / Bulwark + OVERDRIVE Titan) and stolen boss forms.
import { Draw, L, ADD } from "../core/draw";
import {
  W, H, RGB, SHIPS, ShipCfg, WEAPONS, WEAPON_ORDER, MAX_WEAPON_LEVEL, CYAN, GOLD, clamp, TAU, hex,
} from "../core/config";
import { fxr } from "../core/rng";
import { GameInput } from "../core/input";
import { Missile, Bullet, faceUp } from "./projectiles";
import { Transformer } from "./transform";
import { Form, FORMS } from "./forms";
import type { World } from "./world";

export const LASERS: Record<string, [string, number]> = {
  pulse: ["projectiles/laserBlue07", 0.8],
  pulse_s: ["projectiles/laserBlue01", 0.7],
  plasma: ["projectiles/laserGreen11", 1.0],
  plasma_big: ["projectiles/laserGreen10", 1.25],
  scatter: ["projectiles/laserRed06", 0.65],
};
const GLOWS: Record<string, [RGB, number]> = {
  pulse: [[40, 160, 255], 16],
  plasma: [[60, 255, 140], 24],
  scatter: [[255, 110, 40], 14],
};
export const SHIP_SCALE = 0.7;

export class Player {
  cfg: ShipCfg;
  frame: string;
  maxHull: number;
  maxShield: number;
  speed: number;
  r = 9;
  bodyR = 26;
  lives = 3;
  weapons: Record<string, number> = { pulse: 1 };
  weapon = "pulse";
  x = W / 2;
  y = H - 200;
  vx = 0;
  vy = 0;
  fireCd = 0;
  noDamageT = 0;
  invuln = 2;
  invincible = 0;
  doubleScore = 0;
  dashT = 0;
  dashCd = 0;
  dashDir: [number, number] = [0, -1];
  afterimages: [number, number, number][] = [];
  missileRegen = 0;
  hitFlash = 0;
  shieldFlash = 0;
  tilt = 0;
  time = 0;
  hull: number;
  shield: number;
  missiles = 6;
  maxMissiles = 12;
  bombs = 2;
  alive = true;
  deadTimer = 0;
  gameOver = false;
  forms: Record<string, Form> = {};
  tf: Transformer;
  autoMissileT = 0;
  // perk modifiers (upgrade cards)
  mods = { pierce: 0, shieldOvercharge: 0, dmg: 1, fireRate: 1, speed: 1, magnet: 1, waveShield: 0, graze: 1, odGain: 1, dashCharges: 1, bombPower: 1, missileDmg: 1, lifesteal: 0, freeze: 0, giftSense: 0 };
  dashCharges = 1;
  chill = 0; // frost slow (WHITEOUT)
  dashDur = 0.16;

  constructor(public world: World, shipKey: string) {
    this.cfg = SHIPS[shipKey] ?? SHIPS.vanguard;
    this.frame = this.cfg.sprite;
    this.maxHull = this.cfg.hull;
    this.maxShield = this.cfg.shield;
    this.speed = this.cfg.speed;
    this.hull = this.maxHull;
    this.shield = this.maxShield;
    this.tf = new Transformer(this);
    this.applyShipPassive();
  }

  /** Each unlockable ship's built-in perk. */
  applyShipPassive(): void {
    const m = this.mods;
    switch (this.cfg.key) {
      case "lancer":
        m.pierce = 1;
        m.dmg *= 1.1;
        break;
      case "wraith":
        m.graze *= 2;
        this.dashDur = 0.24;
        break;
      case "aurora":
        m.shieldOvercharge = 10;
        this.bombs++;
        break;
      case "valkyrie":
        m.missileDmg *= 2;
        this.maxMissiles += 6;
        this.missiles += 6;
        break;
      case "olympian":
        this.weapons.pulse = 2;
        m.dmg *= 1.1;
        m.magnet *= 1.5;
        break;
      case "zero":
        this.weapons.pulse = 2;
        m.dmg *= 1.35;
        m.odGain *= 1.5;
        break;
    }
  }

  resetPosition(): void {
    this.x = W / 2;
    this.y = H - 200;
    this.vx = this.vy = 0;
    this.fireCd = 0;
    this.noDamageT = 0;
    this.invuln = 2;
    this.invincible = 0;
    this.dashT = 0;
    this.dashCd = 0;
    this.afterimages = [];
    this.hitFlash = this.shieldFlash = 0;
  }

  get level(): number {
    return this.weapons[this.weapon];
  }
  get titan(): boolean {
    return this.tf.titan;
  }
  get vulnerable(): boolean {
    return this.alive && this.invuln <= 0 && this.dashT <= 0 && this.invincible <= 0 && !this.titan;
  }

  addWeapon(kind: string): void {
    const w = this.world;
    if (kind in this.weapons) {
      if (this.weapons[kind] < MAX_WEAPON_LEVEL) {
        this.weapons[kind]++;
        w.audio.play("voice_upgrade");
      } else w.addScore(500, this.x, this.y - 40, "MAX +500");
    } else {
      this.weapons[kind] = Math.max(1, (this.weapons[this.weapon] ?? 1) - 1);
      w.audio.play("voice_powerup");
    }
    this.weapon = kind;
  }

  /** Restore shield (pickups, cards, Soul Harvest...). Shows a small floating number. */
  gainShield(amount: number, label = true): void {
    if (!this.alive || amount <= 0) return;
    const before = this.shield;
    this.shield = Math.min(this.maxShield, this.shield + amount);
    const got = Math.round(this.shield - before);
    if (got > 0) {
      this.shieldFlash = Math.max(this.shieldFlash, 0.2);
      if (label && got >= 5) this.world.fx.text(this.x, this.y - 46, `+${got} SHIELD`, [110, 200, 255], 14, 0.7, -50);
    }
  }

  addForm(key: string): Form {
    let f = this.forms[key];
    if (!f) f = this.forms[key] = new FORMS[key](this);
    else f.levelUp();
    return f;
  }

  cycleWeapon(d = 1): void {
    const owned = WEAPON_ORDER.filter((k) => k in this.weapons);
    if (owned.length > 1) {
      const i = owned.indexOf(this.weapon);
      this.weapon = owned[(i + d + owned.length) % owned.length];
      this.world.audio.play("ui_toggle");
    }
  }

  update(dt: number, inp: GameInput): void {
    this.time += dt;
    const w = this.world;
    if (!this.alive) {
      this.deadTimer -= dt;
      if (this.deadTimer <= 0 && !this.gameOver) {
        if (this.lives > 0) this.respawn();
        else this.gameOver = true;
      }
      return;
    }
    this.invuln = Math.max(0, this.invuln - dt);
    this.invincible = Math.max(0, this.invincible - dt);
    this.doubleScore = Math.max(0, this.doubleScore - dt);
    this.hitFlash = Math.max(0, this.hitFlash - dt);
    this.shieldFlash = Math.max(0, this.shieldFlash - dt);
    this.fireCd = Math.max(0, this.fireCd - dt);
    this.chill = Math.max(0, this.chill - dt);
    // dash charges refill one at a time
    if (this.dashCharges < this.mods.dashCharges) {
      this.dashCd -= dt;
      if (this.dashCd <= 0) {
        this.dashCharges++;
        this.dashCd = this.dashCharges < this.mods.dashCharges ? this.cfg.dashCd * this.tf.dashMult() : 0;
      }
    } else this.dashCd = 0;
    this.noDamageT += dt;
    // shields do NOT regenerate: they are restored only by shield drops, upgrade cards and some forms
    if (this.missiles < this.maxMissiles) {
      this.missileRegen += dt;
      if (this.missileRegen >= 3) {
        this.missileRegen = 0;
        this.missiles++;
      }
    }

    // movement
    let [mx, my] = inp.move;
    const spd = this.speed * this.tf.speedMult() * this.mods.speed * (this.chill > 0 ? 0.6 : 1);
    let steering = false;
    if (inp.steer) {
      const [tx, ty] = inp.steer;
      const dx = clamp(tx, 30, W - 30) - this.x;
      const dy = clamp(ty, 80, H - 50) - this.y;
      const d = Math.hypot(dx, dy);
      steering = true;
      if (d > 3) {
        // touch steering follows the finger tightly (feels 1:1), capped at 1.8x ship speed
        const want = Math.min(d / dt, spd * 1.8);
        mx = (dx / d) * (want / spd);
        my = (dy / d) * (want / spd);
      } else mx = my = 0;
    }
    const mag = Math.hypot(mx, my);
    if (!steering && mag > 1) {
      mx /= mag;
      my /= mag;
    }
    if (this.dashT > 0) {
      this.dashT -= dt;
      this.vx = this.dashDir[0] * 1500;
      this.vy = this.dashDir[1] * 1500;
      if (Math.floor(this.dashT * 100) % 2 === 0) this.afterimages.push([this.x, this.y, 0.35]);
      w.bg.boost = Math.max(w.bg.boost, 0.6);
    } else {
      const tvx = mx * spd;
      const tvy = my * spd;
      const k = Math.min(1, (steering ? 30 : 16) * dt);
      this.vx += (tvx - this.vx) * k;
      this.vy += (tvy - this.vy) * k;
      if (inp.dash && this.dashCharges > 0) this.startDash(mx, my, mag);
    }
    const [gx, gy] = w.pull(this.x, this.y);
    this.x = clamp(this.x + (this.vx + gx) * dt, 30, W - 30);
    this.y = clamp(this.y + (this.vy + gy) * dt, 80, H - 50);
    this.tilt += (clamp(this.vx / spd, -1, 1) - this.tilt) * Math.min(1, 10 * dt);
    for (const a of this.afterimages) a[2] -= dt;
    this.afterimages = this.afterimages.filter((a) => a[2] > 0);

    w.fx.particles.emit(this.x + fxr(-6, 6), this.y + 30, fxr(-15, 15), fxr(160, 240), 0.22, 12, 2, [80, 170, 255], "dot", 1);

    // weapons
    if ((inp.fire || w.autofire) && this.fireCd <= 0) this.fire();
    if (inp.missile) this.launchMissiles();
    if (w.autoMissiles) {
      this.autoMissileT -= dt;
      if (this.autoMissileT <= 0 && this.missiles >= 2 && w.hasTargets()) {
        this.autoMissileT = 2.6;
        this.launchMissiles(true);
      }
    }
    if (inp.bomb) this.novaBomb();
    if (inp.swap) this.cycleWeapon(inp.swap);
    if (inp.transform) this.tf.cycle(inp.transform);
    if (inp.overdrive) this.tf.overdrive();
    this.tf.update(dt);
    for (const f of Object.values(this.forms)) f.update(dt);
  }

  startDash(mx: number, my: number, mag: number): void {
    const w = this.world;
    let dx = mx;
    let dy = my;
    if (mag < 0.1) {
      dx = 0;
      dy = -1;
    }
    const n = Math.hypot(dx, dy) || 1;
    this.dashDir = [dx / n, dy / n];
    this.dashT = this.dashDur;
    this.dashCharges--;
    if (this.dashCd <= 0) this.dashCd = this.cfg.dashCd * this.tf.dashMult();
    for (const f of Object.values(this.forms)) f.onDash(this.x, this.y);
    w.audio.play("dash");
    w.fx.ring(this.x, this.y, 10, 70, 0.3, CYAN, 2);
  }

  shoot(frame: string, scale: number, x: number, y: number, angle: number, speed: number, dmg: number, r: number,
    glow: [RGB, number] | null, pierce = 0, life = 3): Bullet | null {
    const b = this.world.pbullets.spawn(x, y, Math.cos(angle) * speed, Math.sin(angle) * speed, dmg, r);
    if (!b) return null;
    b.frame = frame;
    b.scale = scale;
    b.pierce = pierce + this.mods.pierce;
    b.life = life;
    if (glow) {
      b.glowC = glow[0];
      b.glow = glow[1];
    }
    b.color = glow ? glow[0] : [255, 255, 255];
    return b;
  }

  fire(): void {
    if (this.cfg.mecha && (this.tf.mode === "mecha" || this.tf.titan) && this.tf.mechaK > 0.6) {
      this.tf.slash();
      return;
    }
    const w = this.world;
    const lv = this.level;
    const kind = this.weapon;
    const x = this.x;
    const y = this.y - 26;
    const dm = this.tf.dmgMult() * this.mods.dmg;
    const spr = this.tf.spreadMult();
    const rate = 1 / this.mods.fireRate;
    if (kind === "pulse") {
      this.fireCd = (0.11 - 0.006 * lv) * rate;
      const dmg = (9 + lv) * dm;
      const shots: [number, number][] = ({
        1: [[-8, 0], [8, 0]],
        2: [[0, 0], [-10, -4], [10, 4]],
        3: [[-7, 0], [7, 0], [-14, -7], [14, 7]],
        4: [[-10, 0], [0, 0], [10, 0], [-16, -9], [16, 9]],
        5: [[-10, 0], [0, 0], [10, 0], [-16, -8], [16, 8], [-20, -22], [20, 22]],
      } as Record<number, [number, number][]>)[lv];
      for (const [ox0, ang0] of shots) {
        const ox = ox0 * Math.min(1, spr);
        const ang = ang0 * spr;
        const a = (ang * Math.PI) / 180 - Math.PI / 2;
        const [f, s] = Math.abs(ang) < 15 * spr ? LASERS.pulse : LASERS.pulse_s;
        this.shoot(f, s, x + ox, y, a, 1150, dmg, 8, GLOWS.pulse);
      }
      w.audio.play("shoot_pulse", 1, this.x / W);
      w.fx.particles.emit(x, y + 4, 0, -30, 0.06, 34, 20, [60, 170, 255], "flare");
    } else if (kind === "plasma") {
      this.fireCd = (0.22 - 0.012 * lv) * rate;
      const dmg = (24 + 4 * lv) * dm;
      const pierce = 1 + Math.floor(lv / 2);
      const big = lv >= 3 ? LASERS.plasma_big : LASERS.plasma;
      const pattern: [number, number][] = ({
        1: [[0, 0]], 2: [[0, 0]], 3: [[-12, 0], [12, 0]], 4: [[-16, -3], [0, 0], [16, 3]], 5: [[-18, -4], [0, 0], [18, 4]],
      } as Record<number, [number, number][]>)[lv];
      for (const [ox0, ang0] of pattern) {
        const ox = ox0 * Math.min(1, spr);
        const a = ((ang0 * spr) * Math.PI) / 180 - Math.PI / 2;
        const b = this.shoot(big[0], big[1], x + ox, y, a, 900, dmg, 14, GLOWS.plasma, pierce);
        if (b) {
          b.accel = 500;
          if (lv === 5) b.home = 2;
        }
      }
      if (lv === 2)
        for (const s of [-1, 1]) {
          const a = ((6 * s * spr) * Math.PI) / 180 - Math.PI / 2;
          this.shoot(LASERS.plasma[0], LASERS.plasma[1], x + 14 * s, y + 6, a, 900, dmg * 0.5, 9, GLOWS.plasma, 1);
        }
      w.audio.play("shoot_plasma", 1, this.x / W);
      w.fx.particles.emit(x, y + 4, 0, -30, 0.08, 48, 26, [60, 255, 150], "flare");
    } else {
      this.fireCd = (0.32 - 0.02 * lv) * rate;
      const n = 5 + lv * 2;
      const spread = ((28 + 6 * lv) * Math.PI) / 180 * spr;
      for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 - spread / 2 + (spread * i) / (n - 1) + fxr(-0.03, 0.03);
        const s = fxr(800, 1000);
        this.shoot(LASERS.scatter[0], LASERS.scatter[1], x, y, a, s, (8 + lv) * dm, 8, GLOWS.scatter, 0,
          (0.5 + 0.03 * lv) * (spr < 1 ? 1.4 : 1));
      }
      w.audio.play("shoot_scatter", 1, this.x / W);
      w.fx.particles.emit(x, y, 0, -30, 0.1, 60, 30, [255, 120, 40], "flare");
    }
  }

  launchMissiles(auto = false): void {
    const w = this.world;
    if (this.missiles <= 0) {
      if (!auto) w.audio.play("ui_error");
      return;
    }
    const n = this.missiles >= 2 ? 2 : 1;
    this.missiles -= n;
    for (let i = 0; i < n; i++) {
      const s = i === 0 ? -1 : 1;
      w.missiles.push(new Missile(this.x + 18 * s, this.y, -Math.PI / 2 + s * 0.9, "projectiles/spaceMissiles_001", 40 * this.mods.missileDmg));
    }
    w.audio.play("missile");
  }

  novaBomb(): void {
    const w = this.world;
    if (this.bombs <= 0) {
      w.audio.play("ui_error");
      return;
    }
    this.bombs--;
    this.invuln = Math.max(this.invuln, 1.2);
    w.nova(this.x, this.y, this.mods.bombPower);
    for (const f of Object.values(this.forms)) f.onBomb(this.x, this.y);
    w.haptic("heavy");
  }

  damage(amount: number, cause = "blast"): boolean {
    if (!this.vulnerable) return false;
    const w = this.world;
    w.lastHitBy = cause;
    amount *= w.diff[0];
    const total = amount;
    this.noDamageT = 0;
    if (this.shield > 0) {
      const absorbed = Math.min(this.shield, amount);
      this.shield -= absorbed;
      amount -= absorbed;
      this.shieldFlash = 0.35;
      w.fx.burst(this.x, this.y, [80, 200, 255], 10, 260, 0.35, 12);
      if (this.shield <= 0) {
        w.audio.play("shield_down");
        w.fx.ring(this.x, this.y, 20, 90, 0.4, [80, 200, 255], 3);
      }
    }
    if (amount > 0) {
      this.hull -= amount;
      this.hitFlash = 0.15;
      w.hitstop(0.06);
      w.noHullDamageT = 0;
      w.fx.hurt = 1;
      w.fx.shake(0.45);
      w.fx.sparks(this.x, this.y, [255, 120, 80], 14, 320);
      w.haptic("heavy");
    } else {
      w.fx.shake(0.2);
      w.haptic("medium");
    }
    w.audio.play("player_hit");
    this.invuln = 0.6;
    w.onPlayerHit(total);
    if (this.hull <= 0) this.die();
    return true;
  }

  die(): void {
    const w = this.world;
    this.alive = false;
    this.lives--;
    this.deadTimer = 2.2;
    w.fx.explode(this.x, this.y, 180, [120, 200, 255], "sonic");
    w.fx.explode(this.x + 20, this.y - 10, 120, [255, 160, 60]);
    w.fx.ring(this.x, this.y, 10, 300, 0.7, [120, 200, 255], 4);
    w.fx.shake(1);
    w.fx.doFlash(0.5);
    w.audio.play("explode_huge");
    w.slowmo(0.6);
    w.haptic("error");
    w.onPlayerDeath();
    this.tf.onDeath();
    for (const k of Object.keys(this.weapons)) this.weapons[k] = Math.max(1, this.weapons[k] - 1);
  }

  respawn(): void {
    this.alive = true;
    this.hull = this.maxHull;
    this.shield = this.maxShield;
    this.bombs = Math.max(this.bombs, 2);
    this.resetPosition();
    this.invuln = 3;
    this.world.ebullets.clear();
    this.world.audio.play("voice_ready");
    for (const f of Object.values(this.forms)) f.onRespawn();
  }

  // ---- draw -------------------------------------------------------------------------------
  draw(d: Draw, ox: number, oy: number): void {
    if (!this.alive) return;
    const x = this.x + ox;
    const y = this.y + oy;
    const t = this.time;
    for (const [ax, ay, life] of this.afterimages)
      d.flash(L.PLAYER, this.frame, ax + ox, ay + oy, SHIP_SCALE, 0, (life / 0.35) * 0.55, 0x28a0ff);
    for (const f of Object.values(this.forms)) f.drawUnder(d, ox, oy);
    this.tf.drawUnder(d, ox, oy);
    const blink = this.invuln > 0 && this.invincible <= 0 && !this.titan && Math.floor(t * 20) % 2 === 0;
    const scale = SHIP_SCALE * this.tf.bodyScale();
    // engine flames
    const boost = 1 + Math.max(0, -this.vy / this.speed) * 0.5 + (this.dashT > 0 ? 0.8 : 0) + (this.tf.mode === "strike" ? 0.4 : 0);
    const fl = `effects/fire${[11, 14, 15, 14][Math.floor(t * 24) % 4]}`;
    if (!this.cfg.mecha) {
      for (const ex of [-11, 11]) d.imgS(L.PLAYER, fl, x + ex * this.tf.bodyScale(), y + 18 + 14 * boost * this.tf.bodyScale(), 1.0, boost, 0);
      d.glow(L.PLAYER, x, y + 22, 34, [60, 150, 255], 0.9);
    }
    const sx = (1 - Math.abs(this.tilt) * 0.18) * scale;
    if (!blink) {
      if (this.cfg.mecha) this.tf.drawZero(d, ox, oy);
      else if (this.tf.titanArt()) this.tf.drawTitanArt(d, x, y, sx, scale);
      else {
        d.imgS(L.PLAYER, this.frame, x, y, sx, scale, 0);
        if (this.hitFlash > 0) d.flash(L.PLAYER, this.frame, x, y, scale, 0, 0.8, 0xffffff, "atlas", sx, scale);
      }
    }
    this.tf.drawBodyOver(d, ox, oy);
    if (this.chill > 0 && !blink) {
      d.flash(L.PLAYER, this.frame, x, y, scale, 0, Math.min(1, this.chill) * 0.45, 0xbfe6ff, "atlas", sx, scale);
      if (Math.random() < 0.3) this.world.fx.particles.emit(this.x + fxr(-20, 20), this.y + fxr(-20, 20), 0, 20, 0.6, 6, 2, [220, 240, 255], "flake", 0, 0, 2);
    }
    // hitbox core
    const pulse = 0.75 + 0.25 * Math.sin(t * 8);
    d.glow(L.PLAYER, x, y, 12, [120, 230, 255], pulse);
    d.circle(L.PLAYER, x, y, 3, 0, [255, 255, 255]);
    // shield bubble
    if (this.shield > 0) {
      const a = this.shieldFlash > 0 ? 0.2 + (0.8 * this.shieldFlash) / 0.35 : 0.14 + 0.1 * Math.sin(t * 3);
      d.img(L.PLAYER, "effects/shield3", x, y - 4, 0.78 * this.tf.bodyScale(), 0, a, 0x78dcff);
    }
    if (this.invincible > 0) {
      const hue = (t * 360) % 360;
      const c = hsv(hue, 0.8, 1);
      d.glow(L.PLAYER, x, y, 64, c, 0.8);
      d.circle(L.PLAYER, x, y, 44 + 3 * Math.sin(t * 12), 2, c);
    }
    if (this.doubleScore > 0) d.circle(L.PLAYER, x, y, 50, 1, GOLD);
    for (const f of Object.values(this.forms)) f.drawOver(d, ox, oy);
    this.tf.drawOver(d, ox, oy);
  }
}

export function hsv(h: number, s: number, v: number): RGB {
  const f = (n: number) => {
    const k = (n + h / 60) % 6;
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return [Math.round(f(5) * 255), Math.round(f(3) * 255), Math.round(f(1) * 255)];
}

export { ADD, TAU, hex, faceUp, WEAPONS };
