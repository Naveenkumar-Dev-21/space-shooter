// Autopilot used by automated tests (?bot=1): dodges bullets, chases pickups, targets priority parts,
// switches modes, fires overdrive and picks perks. Ported from the desktop game's test harness.
import { W, H } from "../core/config";
import { GameInput } from "../core/input";
import type { World } from "./world";

export class Bot {
  t = 0;
  think(w: World, inp: GameInput): void {
    const p = w.player;
    this.t++;
    let fx = 0;
    let fy = 0;
    let danger = 0;
    for (const b of w.ebullets.active) {
      const dx = p.x - b.x;
      const dy = p.y - b.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < 140 * 140) {
        const d = Math.sqrt(d2) || 1;
        const k = (140 - d) / 140;
        fx += (dx / d) * k * 2.2;
        fy += (dy / d) * k * 1.4;
        if (d < 60) danger++;
      }
    }
    for (const e of w.enemies) {
      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < e.r + 90) {
        fx += (dx / d) * 2;
        fy += (dy / d) * 2;
      }
    }
    const b = w.boss;
    if (b) {
      for (const bm of b.beams) {
        const nx = -Math.sin(bm.angle);
        const ny = Math.cos(bm.angle);
        const side = (p.x - bm.x) * nx + (p.y - bm.y) * ny;
        fx += nx * (side >= 0 ? 3 : -3);
        fy += ny * (side >= 0 ? 3 : -3);
      }
      for (const q of b.liveParts())
        if (q.ram) {
          const dx = p.x - q.x;
          const dy = p.y - q.y;
          const d = Math.hypot(dx, dy) || 1;
          if (d < q.r + 90) {
            fx += (dx / d) * 2.5;
            fy += (dy / d) * 2.5;
          }
        }
    }
    let targets: { x: number; y: number }[] = w.enemies.filter((e) => !e.isHazard && e.y > 0 && !e.ghost);
    if (!targets.length) targets = w.enemies.filter((e) => e.y > 0);
    if (b) {
      const pri = b.priorityParts();
      if (pri.length) targets = pri;
      else if (b.ghost) targets = b.liveParts().length ? b.liveParts() : targets;
    }
    if (targets.length) {
      let tgt = targets[0];
      for (const t of targets) if (Math.abs(t.x - p.x) < Math.abs(tgt.x - p.x)) tgt = t;
      fx += Math.max(-1, Math.min(1, (tgt.x - p.x) / 120)) * 0.7;
    }
    for (const u of [...w.powerups, ...w.cores])
      if (u.y > 120 && danger === 0) {
        fx += Math.max(-1, Math.min(1, (u.x - p.x) / 80)) * 0.9;
        fy += Math.max(-1, Math.min(1, (u.y - p.y) / 120)) * 0.6;
      }
    fy += (H - 200 - p.y) / 260;
    fx += (W / 2 - p.x) / 1400;
    inp.reset();
    inp.move = [Math.max(-1, Math.min(1, fx)), Math.max(-1, Math.min(1, fy))];
    inp.fire = true;
    inp.dash = danger >= 2 && Math.random() < 0.3;
    inp.missile = this.t % 150 === 0;
    inp.bomb = danger >= 4 && p.bombs > 0 && Math.random() < 0.05;
    inp.swap = this.t % 1200 === 600 ? 1 : 0;
    inp.transform = this.t % 480 === 240 ? 1 : 0;
    inp.overdrive = p.tf.meter >= 100 && p.tf.titanState === "off";
    if (w.perkOffer) w.choosePerk(Math.floor(Math.random() * w.perkOffer.length));
  }
}
