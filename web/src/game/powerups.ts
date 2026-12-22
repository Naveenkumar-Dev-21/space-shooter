// Collectible power-ups: weapons, repair, shield, invincibility, missiles, bombs, double score.
import { Draw, L } from "../core/draw";
import { W, H, RGB, CYAN, GREEN, ORANGE, GOLD, TAU, clamp, WEAPONS } from "../core/config";
import { rng } from "../core/rng";
import type { World } from "./world";
import type { Player } from "./player";

// kind: icon, colour, label, weight
export const KINDS: Record<string, [string, RGB, string, number]> = {
  pulse: ["powerupBlue_bolt", CYAN, "PULSE LASER", 9],
  plasma: ["powerupGreen_bolt", GREEN, "PLASMA LANCE", 7],
  scatter: ["powerupRed_bolt", ORANGE, "ION SCATTER", 7],
  repair: ["pill_green", [110, 255, 140], "HULL REPAIR", 10],
  shield: ["powerupBlue_shield", [110, 200, 255], "SHIELD CELL", 14],
  invincible: ["powerupYellow_star", GOLD, "INVINCIBLE", 3],
  missiles: ["bolt_gold", [255, 170, 60], "MISSILES +6", 7],
  bomb: ["star_gold", [255, 120, 220], "NOVA BOMB +1", 3],
  double: ["things_gold", GOLD, "SCORE x2", 4],
};

export function randomKind(): string {
  const kinds = Object.keys(KINDS);
  return rng.weighted(kinds, kinds.map((k) => KINDS[k][3]));
}

export class PowerUp {
  vx = rng.range(-60, 60);
  vy = rng.range(-160, -80);
  t = 0;
  alive = true;
  r = 22;
  icon: string;
  color: RGB;
  label: string;
  constructor(public x: number, public y: number, public kind: string) {
    [this.icon, this.color, this.label] = KINDS[kind];
  }
  update(dt: number, p: Player, magnet: number): void {
    this.t += dt;
    this.vy = Math.min(this.vy + 160 * dt, 110);
    this.vx *= 1 - 1.5 * dt;
    if (p.alive) {
      const dx = p.x - this.x;
      const dy = p.y - this.y;
      const d = Math.hypot(dx, dy);
      const R = 170 * magnet;
      if (d < R && d > 0) {
        const pull = 900 * (1 - d / R) + 200;
        this.vx += (dx / d) * pull * dt;
        this.vy += (dy / d) * pull * dt;
      }
    }
    this.x = clamp(this.x + this.vx * dt, 20, W - 20);
    this.y += this.vy * dt;
    if (this.y > H + 40 || this.t > 14) this.alive = false;
  }
  apply(w: World): void {
    const p = w.player;
    const k = this.kind;
    if (k in WEAPONS) p.addWeapon(k);
    else if (k === "repair") p.hull = Math.min(p.maxHull, p.hull + p.maxHull * 0.4);
    else if (k === "shield") {
      if (p.mods.shieldOvercharge && p.maxShield < p.cfg.shield + 60) p.maxShield += p.mods.shieldOvercharge;
      p.gainShield(p.maxShield, false);
    }
    else if (k === "invincible") p.invincible = 7;
    else if (k === "missiles") p.missiles = Math.min(p.maxMissiles, p.missiles + 6);
    else if (k === "bomb") p.bombs = Math.min(5, p.bombs + 1);
    else if (k === "double") p.doubleScore = 12;
    w.fx.ring(this.x, this.y, 10, 70, 0.35, this.color, 3);
    w.fx.burst(this.x, this.y, this.color, 16, 260, 0.5, 14);
    const label = k in WEAPONS ? `${this.label} LV${p.weapons[k]}` : this.label;
    w.fx.text(this.x, this.y - 30, label, this.color, 20, 1.2);
    w.audio.play("powerup");
    w.haptic("success");
  }
  draw(d: Draw, ox: number, oy: number): void {
    const x = this.x + ox;
    const y = this.y + oy + Math.sin(this.t * 5) * 3;
    d.glow(L.PICKUP, x, y, 34, this.color, 0.55 + 0.3 * Math.sin(this.t * 6));
    const blink = this.t > 11 && Math.floor(this.t * 10) % 2 === 0;
    if (!blink) d.img(L.PICKUP, "ui/powerups/" + this.icon, x, y, 1);
    const a = this.t * 3;
    for (let i = 0; i < 3; i++) {
      const b = a + (i * TAU) / 3;
      d.circle(L.PICKUP, x + Math.cos(b) * 24, y + Math.sin(b) * 24, 2, 0, this.color);
    }
  }
}
