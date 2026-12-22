// PANTHEON bosses from Greek and Norse myth: Zeus, Poseidon, Hades, Odin, Thor and Fenrir.
// Each has three phases, transformations and signature mechanics. Art is drawn in mythart.ts.
import { Draw, L } from "../core/draw";
import { W, H, RGB, TAU, GOLD, clamp, wrapAngle } from "../core/config";
import { rng, fxr } from "../core/rng";
import { Swarmer, SwarmGroup } from "./enemies";
import { Beam } from "./projectiles";
import { Boss, Part, Piece, Script, BOSS_Y } from "./bosses";
import type { World } from "./world";

const BOLT: RGB = [255, 235, 150];

/** Lightning strike from the top of the screen down a column. */
function strike(b: Boss, x: number, warm: number, width = 46, dmg = 30, color: RGB = BOLT): Beam {
  const beam = new Beam(clamp(x, 20, W - 20), -20, Math.PI / 2, warm, 0.35, width, color, H + 60, dmg);
  beam.style = "bolt";
  b.beams.push(beam);
  return beam;
}

// =============================================================================================
export class Zeus extends Boss {
  cl: Piece;
  cr: Piece;
  constructor(world: World, power = 1) {
    super(world, power);
    this.name = "ZEUS";
    this.title = "Thunder King of Olympus";
    this.frame = "zeus";
    this.scale = 0.92;
    this.baseHp = 5600;
    this.radius = 84;
    this.theme = [255, 215, 110];
    this.color = GOLD;
    this.shape = "bolt";
    this.initBoss();
    this.cl = this.addPiece(new Piece("cl", "cloud", 0.75, -170, -10, 0));
    this.cr = this.addPiece(new Piece("cr", "cloud", 0.75, 170, -10, 0, null, true));
    this.addPiece(new Piece("body", "zeus", this.scale, 0, 0, 0, [255, 220, 120]));
  }
  update(dt: number): void {
    if (this.phase >= 2) {
      const a = this.t * 0.9;
      this.cl.to(Math.cos(a) * 190, Math.sin(a) * 90);
      this.cr.to(-Math.cos(a) * 190, -Math.sin(a) * 90);
      this.rigK = 4;
    }
    super.update(dt);
    if (this.state === "fight" && Math.random() < 0.08) {
      const c = rng.pick([this.cl, this.cr]);
      this.world.bolt(this.x + c.x + fxr(-40, 40), this.y + c.y + 20, this.x + fxr(-30, 30), this.y + fxr(-20, 20), BOLT, 2, 0.1);
    }
  }
  move(dt: number): void {
    this.glide(W / 2 + Math.sin(this.t * 0.4) * 150, this.homeY + Math.sin(this.t * 0.8) * 30, 1.2, dt);
  }
  enterPhase(p: number): void {
    super.enterPhase(p);
    if (p === 1) {
      this.morph("STORM CROWN", 1.4);
      this.cl.to(-210, 30);
      this.cr.to(210, 30);
      this.cl.scale = this.cr.scale = 0.95;
    } else if (p === 2) {
      this.morph("WRATH OF OLYMPUS", 1.8);
      this.world.fx.doFlash(0.7, [255, 245, 200]);
    }
  }
  attacks(): (() => Script)[] {
    const a: (() => Script)[] = [this.thunderStrikes, this.ballLightning, this.aegisRing];
    if (this.phase >= 1) a.push(this.stormRain, this.chainStrike);
    if (this.phase >= 2) a.push(this.wrath, this.wrath);
    return a;
  }
  *thunderStrikes(): Script {
    const p = this.world.player;
    const n = 3 + this.phase;
    const offs = [0, -130, 130, -260, 260].slice(0, n);
    this.world.audio.play("laser_charge", 0.6);
    for (const o of offs) {
      strike(this, p.x + o, 0.9);
      yield 0.12;
    }
    yield 0.9;
    this.world.audio.play("explode_big", 0.6);
    this.world.fx.shake(0.4);
    yield 0.6;
  }
  *ballLightning(): Script {
    for (let i = 0; i < 4 + this.phase; i++) {
      this.shell(this.x, this.y + 40, Math.PI / 2 + fxr(-0.8, 0.8), fxr(160, 230), [255, 245, 170], fxr(0.9, 1.3), 10, 230, BOLT, 14, 16);
      this.world.audio.play("enemy_heavy", 0.6);
      yield 0.35;
    }
  }
  *aegisRing(): Script {
    for (let r = 0; r < 3; r++) {
      const gap = this.pAim() + fxr(-0.6, 0.6);
      for (let i = 0; i < 26; i++) {
        const a = (i * TAU) / 26;
        if (Math.abs(wrapAngle(a - gap)) < 0.3) continue;
        this.shot(this.x, this.y, a, 190, GOLD, 7, 13, { shape: "orb" });
      }
      yield 0.6;
    }
  }
  *stormRain(): Script {
    for (let i = 0; i < 28; i++) {
      for (const c of [this.cl, this.cr]) this.shot(this.x + c.x + fxr(-70, 70), this.y + c.y + 30, Math.PI / 2 + fxr(-0.1, 0.1), fxr(300, 420), BOLT, 6, 12);
      yield 0.08;
    }
  }
  *chainStrike(): Script {
    const w = this.world;
    for (let k = 0; k < 3; k++) {
      const p = w.player;
      const tx = p.x + fxr(-60, 60);
      const ty = p.y + fxr(-40, 40);
      const a = Math.atan2(ty - this.y, tx - this.x);
      const beam = new Beam(this.x, this.y, a, 0.55, 0.25, 22, BOLT, Math.hypot(tx - this.x, ty - this.y) + 120, 26);
      beam.style = "bolt";
      this.beams.push(beam);
      w.audio.play("laser_charge", 0.5);
      yield 0.5;
    }
    yield 0.6;
  }
  *wrath(): Script {
    const w = this.world;
    w.banner("WRATH OF ZEUS", BOLT, 1, "", true);
    for (let i = 0; i < 7; i++) {
      strike(this, w.player.x + fxr(-30, 30), 0.65, 52, 32);
      if (i % 2) strike(this, fxr(40, W - 40), 0.65, 40, 26);
      yield 0.38;
    }
    yield 0.8;
  }
}

// =============================================================================================
export class Poseidon extends Boss {
  whirl: { x: number; y: number; t: number } | null = null;
  constructor(world: World, power = 1) {
    super(world, power);
    this.name = "POSEIDON";
    this.title = "Lord of the Seven Tides";
    this.frame = "poseidon";
    this.scale = 0.92;
    this.baseHp = 5800;
    this.radius = 84;
    this.theme = [60, 210, 230];
    this.color = [60, 210, 230];
    this.shape = "crescent";
    this.initBoss();
  }
  move(dt: number): void {
    this.glide(W / 2 + Math.sin(this.t * 0.5) * 170, this.homeY + Math.sin(this.t * 1.2) * 40, 1.1, dt);
  }
  pull(x: number, y: number): [number, number] {
    if (!this.whirl) return [0, 0];
    const dx = this.whirl.x - x;
    const dy = this.whirl.y - y;
    const d = Math.hypot(dx, dy) || 1;
    const s = Math.min(170, 30000 / Math.max(d, 120));
    return [(dx / d) * s, (dy / d) * s];
  }
  statusNote(): [string, RGB] | null {
    if (this.whirl) return ["WHIRLPOOL  -  SWIM AGAINST THE CURRENT", this.theme];
    return super.statusNote();
  }
  enterPhase(p: number): void {
    super.enterPhase(p);
    this.whirl = null;
    if (p === 1) this.morph("RISING TIDE", 1.4);
    else if (p === 2) this.morph("MAELSTROM", 1.6);
  }
  attacks(): (() => Script)[] {
    const a: (() => Script)[] = [this.tidalWave, this.tridentThrust, this.bubbleColumns];
    if (this.phase >= 1) a.push(this.whirlpool);
    if (this.phase >= 2) a.push(this.maelstrom, this.whirlpool);
    return a;
  }
  *tidalWave(): Script {
    for (let row = 0; row < 4; row++) {
      const gap = fxr(120, W - 120);
      for (let i = 0; i < 16; i++) {
        const x = 20 + (i * (W - 40)) / 15;
        if (Math.abs(x - gap) < 80) continue;
        this.shot(x, -10 - Math.sin(i * 0.7 + row) * 30, Math.PI / 2, 165, [90, 220, 255], 8, 13, { turn: (i % 2 ? 0.25 : -0.25) });
      }
      this.world.audio.play("enemy_heavy", 0.6);
      yield 1.05;
    }
  }
  *tridentThrust(): Script {
    this.world.audio.play("laser_charge");
    const a = this.pAim();
    for (const o of [-0.32, 0, 0.32]) this.beams.push(new Beam(this.x, this.y + 60, a + o, 1, 0.9, 26, [120, 240, 255], 2200, 28, 0, () => [this.x, this.y + 60]));
    yield 1.1;
    this.world.audio.play("beam");
    yield 1.2;
  }
  *bubbleColumns(): Script {
    const xs = [fxr(60, W / 2 - 60), fxr(W / 2 + 60, W - 60), this.world.player.x + rng.sign() * 120].map((x) => clamp(x, 40, W - 40));
    for (let t = 0; t < 8; t++) {
      for (const x of xs) this.world.fx.ring(x, H - 30, 4, 40, 0.3, [120, 230, 255], 2);
      yield 0.1;
    }
    for (let k = 0; k < 6; k++) {
      for (const x of xs) this.shot(x + fxr(-14, 14), H + 10, -Math.PI / 2, 230, [150, 240, 255], 8, 12, { shape: "orb" });
      yield 0.18;
    }
  }
  *whirlpool(): Script {
    const w = this.world;
    this.whirl = { x: fxr(170, W - 170), y: H * 0.52, t: 0 };
    w.audio.play("teleport");
    w.banner("WHIRLPOOL", this.theme, 1, "", true);
    for (let i = 0; i < 50; i++) {
      const wl = this.whirl;
      if (!wl) break;
      wl.t += 0.12;
      if (i % 2 === 0)
        for (let k = 0; k < 3; k++) {
          const a = wl.t * 2 + (k * TAU) / 3;
          this.shot(wl.x + Math.cos(a) * 230, wl.y + Math.sin(a) * 230, a + Math.PI + 0.7, 140, [90, 220, 255], 6, 11, { turn: 0.5, life: 3, shape: "orb" });
        }
      yield 0.12;
    }
    this.whirl = null;
    yield 0.4;
  }
  *maelstrom(): Script {
    let a = fxr(0, TAU);
    for (let i = 0; i < 50; i++) {
      for (let k = 0; k < 4; k++) this.shot(this.x, this.y, a + (k * TAU) / 4, 200, [60, 210, 230], 7, 12, { turn: 0.4 });
      a += 0.21;
      yield 0.07;
    }
  }
  draw(d: Draw, ox: number, oy: number): void {
    if (this.whirl) {
      const wl = this.whirl;
      d.glow(L.GLOW, wl.x + ox, wl.y + oy, 160, [60, 200, 255], 0.35);
      d.tex(L.GLOW, "whirl", wl.x + ox, wl.y + oy, 1.6, -this.t * 3, 0.7);
    }
    d.glow(L.GLOW, this.x + ox, this.y + oy, 170, this.theme, 0.35);
    this.drawBody(d, ox, oy);
    // trident held behind
    d.circle(L.BOSS, this.x + ox, this.y + oy + 60, 6, 0, [255, 220, 120]);
  }
}

// =============================================================================================
const HOUND: [string, RGB, number][] = [
  ["fire", [255, 130, 60], 0xffb080],
  ["frost", [140, 210, 255], 0xb0dcff],
  ["venom", [120, 255, 140], 0xa8ffb0],
];
export class Hades extends Boss {
  heads: Part[];
  constructor(world: World, power = 1) {
    super(world, power);
    this.name = "HADES";
    this.title = "Lord of the Underworld";
    this.frame = "hades";
    this.scale = 0.85;
    this.baseHp = 6000;
    this.radius = 78;
    this.theme = [170, 80, 255];
    this.color = [170, 80, 255];
    this.shape = "skull";
    this.homeY = 240;
    this.initBoss();
    const hp = 560 * world.diff[1] * power;
    this.heads = HOUND.map((_, i) => {
      const q = new Part(0, 0, 34, hp);
      q.breakable = true;
      q.data.k = i;
      return q;
    });
    this.parts = [...this.heads];
  }
  headPos(i: number): [number, number] {
    const off: [number, number][] = [[-135, 70], [135, 70], [0, 150]];
    return [this.x + off[i][0] + Math.sin(this.t * 2 + i) * 6, this.y + off[i][1] + Math.cos(this.t * 2.4 + i) * 6];
  }
  update(dt: number): void {
    super.update(dt);
    this.heads.forEach((q, i) => ([q.x, q.y] = this.headPos(i)));
  }
  move(dt: number): void {
    this.glide(W / 2 + Math.sin(this.t * 0.45) * 130, this.homeY + Math.sin(this.t * 0.9) * 26, 1, dt);
  }
  enterPhase(p: number): void {
    super.enterPhase(p);
    if (p === 1) this.morph("HELM OF DARKNESS", 1.4);
    else if (p === 2) this.morph("THE UNDERWORLD OPENS", 1.8);
  }
  onPartDestroyed(q: Part): void {
    super.onPartDestroyed(q);
    this.world.fx.text(q.x, q.y - 40, `${HOUND[q.data.k][0].toUpperCase()} HEAD DOWN`, HOUND[q.data.k][1], 18, 1.2);
  }
  attacks(): (() => Script)[] {
    const a: (() => Script)[] = [this.soulSwarm, this.underworldGates];
    if (this.heads.some((h) => h.alive)) a.push(this.headBreath, this.headBreath);
    if (this.phase >= 1) a.push(this.helmOfDarkness);
    if (this.phase >= 2) a.push(this.soulStorm);
    return a;
  }
  *headBreath(): Script {
    for (let r = 0; r < 14; r++) {
      this.heads.forEach((q, i) => {
        if (!q.alive) return;
        const a = this.pAim(q.x, q.y) + Math.sin(r * 0.5 + i) * 0.35;
        if (i === 0) this.shot(q.x, q.y, a, 330, HOUND[0][1], 7, 13, { shape: "orb" });
        else if (i === 1) this.shot(q.x, q.y, a, 240, HOUND[1][1], 8, 12, { shape: "flake", frost: true });
        else this.shot(q.x, q.y, a + 0.3, 170, HOUND[2][1], 8, 12, { shape: "orb", turn: -0.5 });
      });
      if (r % 3 === 0) this.world.audio.play("enemy_shoot", 0.6);
      yield 0.13;
    }
  }
  *soulSwarm(): Script {
    for (let i = 0; i < 8 + this.phase * 2; i++) {
      this.shot(this.x, this.y + 30, Math.PI / 2 + fxr(-1.4, 1.4), 150, [190, 140, 255], 10, 14, { home: 0.7, life: 5 });
      yield 0.14;
    }
    yield 0.4;
  }
  *underworldGates(): Script {
    for (let k = 0; k < 4; k++) {
      const y = fxr(H * 0.35, H * 0.7);
      const side = rng.sign();
      this.world.fx.ring(side < 0 ? 10 : W - 10, y, 10, 70, 0.4, this.theme, 3);
      yield 0.35;
      for (let i = 0; i < 6; i++) this.shot(side < 0 ? -10 : W + 10, y + (i - 2.5) * 34, side < 0 ? 0 : Math.PI, 210, [150, 255, 170], 7, 13);
      yield 0.25;
    }
  }
  *helmOfDarkness(): Script {
    const w = this.world;
    w.darkT = 5;
    w.banner("HELM OF DARKNESS", this.theme, 1.2, "STAY CLOSE TO THE LIGHT", true);
    for (let i = 0; i < 10; i++) {
      this.alpha = Math.max(0.15, 1 - i / 8);
      yield 0.05;
    }
    for (let i = 0; i < 16; i++) {
      this.shot(this.x + fxr(-100, 100), this.y, this.pAim() + fxr(-0.4, 0.4), 200, [190, 140, 255], 8, 13, { home: 0.4 });
      yield 0.22;
    }
    for (let i = 0; i < 10; i++) {
      this.alpha = Math.min(1, 0.15 + i / 9);
      yield 0.05;
    }
    this.alpha = 1;
  }
  *soulStorm(): Script {
    let a = 0;
    for (let i = 0; i < 40; i++) {
      for (let k = 0; k < 5; k++) this.shot(this.x, this.y, a + (k * TAU) / 5, 180, i % 2 ? [190, 140, 255] : [120, 255, 160], 7, 12);
      a += 0.17;
      yield 0.08;
    }
  }
  draw(d: Draw, ox: number, oy: number): void {
    d.glow(L.GLOW, this.x + ox, this.y + oy, 180, this.theme, 0.35 * this.alpha);
    this.heads.forEach((q, i) => {
      if (!q.alive) return;
      d.line(L.BOSS, this.x + ox, this.y + oy + 60, q.x + ox, q.y + oy, 5, [60, 40, 80], this.alpha);
      d.glow(L.BOSS, q.x + ox, q.y + oy, 40, HOUND[i][1], 0.45 * this.alpha);
      d.tex(L.BOSS, "hound", q.x + ox, q.y + oy, 0.62, Math.sin(this.t * 3 + i) * 0.12, this.alpha, HOUND[i][2]);
      if (q.flash > 0) d.flash(L.BOSS, "hound", q.x + ox, q.y + oy, 0.62, 0, 0.6, 0xffffff, "hound");
    });
    this.drawBody(d, ox, oy);
    this.drawPartBars(d, ox, oy, [200, 120, 255]);
  }
}

// =============================================================================================
interface Rune {
  x: number;
  y: number;
  t: number;
  fuse: number;
}
export class Odin extends Boss {
  ravens: Part[];
  runes: Rune[] = [];
  dive: [number, number, number][] = []; // per raven: target x, y, timer (0 = orbiting)
  constructor(world: World, power = 1) {
    super(world, power);
    this.name = "ODIN";
    this.title = "Allfather of Asgard";
    this.frame = "odin";
    this.scale = 0.88;
    this.baseHp = 5800;
    this.radius = 78;
    this.theme = [150, 200, 255];
    this.color = [150, 200, 255];
    this.shape = "feather";
    this.initBoss();
    const hp = 420 * world.diff[1] * power;
    this.ravens = [0, 1].map(() => {
      const q = new Part(0, 0, 26, hp, 1, 24);
      q.breakable = true;
      return q;
    });
    this.parts = [...this.ravens];
    this.dive = [[0, 0, 0], [0, 0, 0]];
  }
  update(dt: number): void {
    super.update(dt);
    this.ravens.forEach((q, i) => {
      const dv = this.dive[i];
      if (dv[2] > 0) {
        dv[2] -= dt;
        const k = Math.min(1, 6 * dt);
        q.x += (dv[0] - q.x) * k;
        q.y += (dv[1] - q.y) * k;
        if (Math.random() < 0.4) this.world.enemyShot(q.x, q.y, fxr(0, TAU), 60, [120, 140, 200], 5, 10, { shape: "feather", life: 2 });
      } else {
        const a = this.t * 1.6 + i * Math.PI;
        q.x += (this.x + Math.cos(a) * 170 - q.x) * Math.min(1, 4 * dt);
        q.y += (this.y + 40 + Math.sin(a) * 60 - q.y) * Math.min(1, 4 * dt);
      }
    });
    for (const r of this.runes) {
      r.t += dt;
      if (r.t >= r.fuse) {
        for (let i = 0; i < 14; i++) this.shot(r.x, r.y, (i * TAU) / 14 + r.t, 210, [140, 230, 255], 6, 12, { shape: "needle" });
        this.world.fx.ring(r.x, r.y, 10, 90, 0.35, [140, 230, 255], 4);
        this.world.audio.play("explode_small", 0.5, r.x / W);
        const p = this.world.player;
        if (Math.hypot(p.x - r.x, p.y - r.y) < 70) p.damage(24);
      }
    }
    this.runes = this.runes.filter((r) => r.t < r.fuse);
  }
  move(dt: number): void {
    this.glide(W / 2 + Math.sin(this.t * 0.35) * 140, this.homeY + Math.sin(this.t * 0.7) * 30, 1, dt);
  }
  enterPhase(p: number): void {
    super.enterPhase(p);
    this.runes = [];
    if (p === 1) this.morph("ALL-SEEING EYE", 1.4);
    else if (p === 2) this.morph("RAGNAROK", 1.8);
  }
  attacks(): (() => Script)[] {
    const a: (() => Script)[] = [this.gungnir, this.runeCircles];
    if (this.ravens.some((r) => r.alive)) a.push(this.ravenDive);
    if (this.phase >= 1) a.push(this.eyeBeam);
    if (this.phase >= 2) a.push(this.ragnarok, this.gungnir);
    return a;
  }
  *gungnir(): Script {
    const w = this.world;
    w.audio.play("laser_charge");
    w.fx.text(this.x, this.y + 90, "GUNGNIR", [200, 230, 255], 18, 1);
    const beam = new Beam(this.x, this.y, this.pAim(), 1.4, 0.35, 54, [200, 230, 255], 2400, 40, 0, () => [this.x, this.y]);
    this.beams.push(beam);
    while (beam.t < beam.warm - 0.3 && beam.alive) {
      beam.angle = this.pAim();
      yield 0.03;
    }
    yield 0.4;
    w.audio.play("sniper");
    w.fx.shake(0.4);
    yield 0.6;
  }
  *runeCircles(): Script {
    const p = this.world.player;
    for (let i = 0; i < 3 + this.phase; i++) {
      this.runes.push({ x: clamp(p.x + fxr(-170, 170), 60, W - 60), y: clamp(p.y + fxr(-220, 40), 200, H - 120), t: 0, fuse: 1.3 });
      this.world.audio.play("teleport", 0.4);
      yield 0.35;
    }
    yield 0.8;
  }
  *ravenDive(): Script {
    for (let k = 0; k < 2 + this.phase; k++) {
      const i = k % 2;
      if (!this.ravens[i].alive) continue;
      const p = this.world.player;
      this.dive[i] = [p.x, p.y, 0.9];
      this.world.audio.play("dash", 0.6);
      yield 0.7;
    }
    yield 0.6;
  }
  *eyeBeam(): Script {
    const w = this.world;
    w.audio.play("laser_charge");
    const dd = rng.sign();
    this.beams.push(new Beam(this.x + 20, this.y, Math.PI / 2 - dd * 1.1, 1.1, 3, 30, [140, 220, 255], 2400, 30, dd * 0.7, () => [this.x + 20, this.y]));
    yield 1.1;
    w.audio.play("beam");
    yield 3.1;
  }
  *ragnarok(): Script {
    for (let i = 0; i < 6; i++) {
      this.runes.push({ x: fxr(60, W - 60), y: fxr(260, H - 200), t: 0, fuse: 1.1 + i * 0.12 });
      yield 0.1;
    }
    for (let i = 0; i < 24; i++) {
      this.shot(this.x, this.y, this.pAim() + fxr(-0.5, 0.5), 260, [140, 160, 220], 6, 12);
      yield 0.07;
    }
  }
  draw(d: Draw, ox: number, oy: number): void {
    for (const r of this.runes) {
      const k = r.t / r.fuse;
      d.glow(L.GLOW, r.x + ox, r.y + oy, 70, [120, 220, 255], 0.2 + 0.5 * k);
      d.tex(L.GLOW, "rune", r.x + ox, r.y + oy, 0.8, r.t * 2, 0.5 + 0.5 * k, 0x9ae8ff);
    }
    d.glow(L.GLOW, this.x + ox, this.y + oy, 170, this.theme, 0.35);
    this.drawBody(d, ox, oy);
    this.ravens.forEach((q) => {
      if (!q.alive) return;
      d.tex(L.BOSS, "raven", q.x + ox, q.y + oy, 0.7, Math.sin(this.t * 10) * 0.15);
      if (q.flash > 0) d.flash(L.BOSS, "raven", q.x + ox, q.y + oy, 0.7, 0, 0.6, 0xffffff, "raven");
    });
    this.drawPartBars(d, ox, oy, [150, 200, 255]);
  }
}

// =============================================================================================
export class Thor extends Boss {
  hammer: Part;
  ham = { active: false, t: 0, sx: 0, sy: 0, tx: 0, ty: 0, dur: 1.6, spin: 0 };
  charge = 0;
  constructor(world: World, power = 1) {
    super(world, power);
    this.name = "THOR";
    this.title = "The Thunderer";
    this.frame = "thor";
    this.scale = 0.9;
    this.baseHp = 6000;
    this.radius = 80;
    this.theme = [120, 180, 255];
    this.color = [120, 180, 255];
    this.shape = "bolt";
    this.initBoss();
    this.hammer = new Part(0, 0, 34, null, 0, 34);
    this.hammer.solid = false;
    this.hammer.alive = false;
    this.parts = [this.hammer];
  }
  update(dt: number): void {
    super.update(dt);
    const h = this.ham;
    if (h.active) {
      h.t += dt;
      const k = h.t / h.dur;
      // out-and-back boomerang arc
      const u = k < 0.5 ? k * 2 : (1 - k) * 2;
      const e = 1 - (1 - u) * (1 - u);
      const bend = Math.sin(k * Math.PI) * 120;
      this.hammer.x = this.x + (h.tx - this.x) * e + bend;
      this.hammer.y = this.y + (h.ty - this.y) * e;
      h.spin += dt * 14;
      if (Math.random() < 0.35) this.world.fx.sparks(this.hammer.x, this.hammer.y, [160, 210, 255], 3, 200);
      if (Math.random() < 0.08) this.world.bolt(this.hammer.x, this.hammer.y, this.hammer.x + fxr(-90, 90), this.hammer.y + fxr(-90, 90), [170, 210, 255], 2);
      if (k >= 1) {
        h.active = false;
        this.hammer.alive = false;
      }
    }
  }
  move(dt: number): void {
    if (this.charge > 0) return;
    this.glide(W / 2 + Math.sin(this.t * 0.5) * 160, this.homeY + Math.sin(this.t * 1) * 36, 1.2, dt);
  }
  enterPhase(p: number): void {
    super.enterPhase(p);
    if (p === 1) this.morph("GOD OF THUNDER", 1.4);
    else if (p === 2) this.morph("BIFROST STORM", 1.8);
  }
  attacks(): (() => Script)[] {
    const a: (() => Script)[] = [this.hammerThrow, this.chainLightning, this.thunderclap];
    if (this.phase >= 1) a.push(this.stormCharge);
    if (this.phase >= 2) a.push(this.hammerThrow, this.chainLightning);
    return a;
  }
  *hammerThrow(): Script {
    const w = this.world;
    const p = w.player;
    const tx = p.x;
    const ty = Math.min(H - 140, p.y);
    this.beams.push(new Beam(this.x, this.y, Math.atan2(ty - this.y, tx - this.x), 0.55, 0, 60, [170, 210, 255], Math.hypot(tx - this.x, ty - this.y), 0));
    w.audio.play("laser_charge", 0.6);
    yield 0.55;
    w.audio.play("dash");
    w.fx.text(this.x, this.y + 80, "MJOLNIR!", [170, 210, 255], 20, 0.8);
    Object.assign(this.ham, { active: true, t: 0, tx, ty, dur: 1.5 - 0.15 * this.phase });
    this.hammer.alive = true;
    while (this.ham.active) yield 0.05;
    yield 0.3;
  }
  *chainLightning(): Script {
    const w = this.world;
    const p = w.player;
    for (let i = 0; i < 3 + this.phase; i++) {
      const tx = clamp(p.x + fxr(-160, 160), 30, W - 30);
      const ty = clamp(p.y + fxr(-120, 40), 200, H - 60);
      const beam = new Beam(this.x, this.y, Math.atan2(ty - this.y, tx - this.x), 0.6, 0.3, 24, [170, 210, 255], Math.hypot(tx - this.x, ty - this.y) + 80, 28);
      beam.style = "bolt";
      this.beams.push(beam);
      yield 0.18;
    }
    w.audio.play("laser_charge", 0.5);
    yield 1;
  }
  *thunderclap(): Script {
    for (let r = 0; r < 3; r++) {
      for (let i = 0; i < 22; i++) this.shot(this.x, this.y, (i * TAU) / 22 + r * 0.14, 200 + r * 30, [170, 210, 255], 6, 12);
      this.world.fx.ring(this.x, this.y, 20, 300, 0.5, [170, 210, 255], 5);
      this.world.audio.play("explode_small", 0.6);
      this.world.fx.shake(0.3);
      yield 0.5;
    }
  }
  *stormCharge(): Script {
    const w = this.world;
    const dir = this.x < W / 2 ? 1 : -1;
    const y = 300 + BOSS_Y;
    this.charge = 1;
    for (let i = 0; i < 30; i++) {
      this.y += (y - this.y) * 0.2;
      this.x += dir * 22;
      this.x = clamp(this.x, 90, W - 90);
      if (i % 5 === 0) strike(this, this.x, 0.5, 34, 24, [170, 210, 255]);
      yield 0.04;
    }
    this.charge = 0;
    w.fx.shake(0.4);
    yield 0.9;
  }
  draw(d: Draw, ox: number, oy: number): void {
    d.glow(L.GLOW, this.x + ox, this.y + oy, 170, this.theme, 0.35);
    this.drawBody(d, ox, oy);
    const hx = this.ham.active ? this.hammer.x : this.x + 110;
    const hy = this.ham.active ? this.hammer.y : this.y + 50;
    d.glow(L.BOSS, hx + ox, hy + oy, 40, [170, 210, 255], 0.6);
    d.tex(L.BOSS, "hammer", hx + ox, hy + oy, 0.6, this.ham.active ? this.ham.spin : 0.4);
  }
}

// =============================================================================================
export class Fenrir extends Boss {
  jaw: Piece;
  jawOpen = 0;
  bound = true;
  lungeTo: [number, number] | null = null;
  constructor(world: World, power = 1) {
    super(world, power);
    this.name = "FENRIR";
    this.title = "The Wolf Who Swallows the Sun";
    this.frame = "fenrir";
    this.scale = 0.82;
    this.baseHp = 6400;
    this.radius = 84;
    this.theme = [160, 220, 255];
    this.color = [160, 220, 255];
    this.shape = "shard";
    this.initBoss();
    this.jaw = this.addPiece(new Piece("jaw", "fenrir_jaw", 0.82, 0, 62, 0));
    this.addPiece(new Piece("body", "fenrir", 0.82, 0, 0, 0, [160, 220, 255]));
  }
  update(dt: number): void {
    this.jaw.to(0, 62 + 46 * this.jawOpen);
    this.rigK = 12;
    super.update(dt);
  }
  move(dt: number): void {
    if (this.lungeTo) {
      this.glide(this.lungeTo[0], this.lungeTo[1], 6, dt, true);
      if (Math.abs(this.x - this.lungeTo[0]) + Math.abs(this.y - this.lungeTo[1]) < 24) this.lungeTo = null;
      return;
    }
    const range = this.bound ? 50 : 190;
    this.glide(W / 2 + Math.sin(this.t * 0.6) * range, this.homeY + Math.sin(this.t * 1.1) * (this.bound ? 12 : 40), this.bound ? 0.8 : 1.6, dt);
  }
  enterPhase(p: number): void {
    super.enterPhase(p);
    this.lungeTo = null;
    if (p === 1) {
      this.bound = false;
      this.morph("GLEIPNIR SNAPS  -  UNCHAINED", 1.8);
      const w = this.world;
      for (const s of [-1, 1]) w.fx.burst(this.x + s * 120, this.y, [200, 210, 230], 30, 500, 0.8, 12, "spark", 1);
      w.audio.play("explode_big");
    } else if (p === 2) this.morph("RAGNAROK HUNGER", 1.8);
  }
  attacks(): (() => Script)[] {
    const a: (() => Script)[] = [this.iceBreath, this.howl, this.frostFangs];
    if (this.phase >= 1) a.push(this.lunge, this.lunge);
    if (this.phase >= 2) a.push(this.devour);
    return a;
  }
  *iceBreath(): Script {
    for (let i = 0; i < 10; i++) {
      this.jawOpen = Math.min(1, i / 4);
      yield 0.03;
    }
    for (let i = 0; i < 26; i++) {
      const a = this.pAim(this.x, this.y + 80) + Math.sin(i * 0.4) * 0.45;
      this.shot(this.x, this.y + 90, a, 260, [190, 230, 255], 8, 12, { shape: "flake", frost: true });
      if (i % 2) this.shot(this.x, this.y + 90, a + fxr(-0.3, 0.3), 200, [230, 245, 255], 5, 10, { shape: "orb" });
      yield 0.06;
    }
    this.jawOpen = 0;
    yield 0.4;
  }
  *howl(): Script {
    const w = this.world;
    this.jawOpen = 1;
    w.banner("HOWL", this.theme, 0.9, "", true);
    for (let r = 0; r < 3; r++) {
      for (let i = 0; i < 20; i++) this.shot(this.x, this.y + 60, (i * TAU) / 20 + r * 0.16, 180, [180, 220, 255], 7, 12);
      w.fx.ring(this.x, this.y + 60, 20, 320, 0.6, this.theme, 5);
      yield 0.45;
    }
    const g = new SwarmGroup(this.x, this.y + 80, rng.sign() * 120);
    w.addGroup(g);
    for (let i = 0; i < 5 + this.phase; i++) {
      const s = new Swarmer(w, g, i, 5 + this.phase);
      s.x = this.x;
      s.y = this.y + 60;
      s.frame = "enemies/ufoBlue";
      s.color = [170, 225, 255];
      s.shape = "flake";
      w.spawn(s);
    }
    this.jawOpen = 0;
    yield 0.8;
  }
  *frostFangs(): Script {
    for (let k = 0; k < 4; k++) {
      for (const s of [-1, 1]) {
        const x = this.x + s * 120;
        const a = this.pAim(x, this.y + 40);
        for (let i = 0; i < 5; i++) this.shot(x, this.y + 40, a + s * (0.05 + i * 0.06), 280 + i * 20, [200, 235, 255], 6, 12);
      }
      this.world.audio.play("enemy_shoot", 0.7);
      yield 0.45;
    }
  }
  *lunge(): Script {
    const w = this.world;
    const p = w.player;
    const tx = clamp(p.x, 90, W - 90);
    const ty = Math.min(H * 0.6, p.y - 220);
    this.beams.push(new Beam(this.x, this.y, Math.atan2(ty - this.y, tx - this.x), 0.7, 0, 110, [170, 225, 255], Math.hypot(tx - this.x, ty - this.y) + 100, 0));
    this.jawOpen = 1;
    w.audio.play("laser_charge", 0.7);
    yield 0.7;
    w.audio.play("dash");
    this.lungeTo = [tx, ty];
    for (let i = 0; i < 24 && this.lungeTo; i++) yield 0.03;
    this.jawOpen = 0;
    w.fx.shake(0.5);
    for (let i = 0; i < 16; i++) this.shot(this.x, this.y + 60, (i * TAU) / 16, 200, [200, 235, 255], 7, 12);
    yield 0.4;
    this.lungeTo = [this.x, this.homeY + BOSS_Y];
    yield 0.8;
  }
  *devour(): Script {
    const w = this.world;
    w.banner("DEVOUR", this.theme, 1, "", true);
    w.audio.play("laser_charge");
    this.jawOpen = 1;
    for (const s of [-1, 1])
      this.beams.push(new Beam(this.x + s * 60, this.y + 80, Math.PI / 2 + s * 1.15, 1.1, 2.6, 34, [190, 230, 255], 2400, 32, -s * 0.38, () => [this.x + s * 60, this.y + 80]));
    yield 1.1;
    w.audio.play("beam");
    yield 2.8;
    this.jawOpen = 0;
  }
  draw(d: Draw, ox: number, oy: number): void {
    if (this.bound && this.state !== "dying") {
      // Gleipnir chains to the edges of the screen
      for (const [tx, ty] of [[0, this.y + 200], [W, this.y + 200], [0, this.y - 140], [W, this.y - 140]] as [number, number][]) {
        const n = 9;
        for (let i = 1; i < n; i++) {
          const k = i / n;
          const x = this.x + (tx - this.x) * k;
          const y = this.y + (ty - this.y) * k + Math.sin(k * Math.PI) * 30;
          d.tex(L.GLOW, "chainlink", x + ox, y + oy, 1.1, Math.atan2(ty - this.y, tx - this.x), 0.9, 0xd8e0f0);
        }
      }
    }
    d.glow(L.GLOW, this.x + ox, this.y + oy, 190, this.theme, 0.35);
    this.drawRig(d, ox, oy);
  }
}
