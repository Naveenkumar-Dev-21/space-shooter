// Portrait HUD: score/combo, wave, boss bar, hull/shield, forms, weapon, mode + overdrive, touch buttons,
// banners, boss WARNING, Snow Surprise reveal card.
import { Draw, L, ADD } from "../core/draw";
import { save } from "../core/save";
import { W, H, RGB, CYAN, GOLD, WHITE, RED, GREY, DIM, ICE, WEAPONS, MAX_WEAPON_LEVEL, MODES as GAME_MODES, hex, titanName } from "../core/config";
import { InputMgr, Rect } from "../core/input";
import { panel, bar, wrap } from "./ui";
import { MODES as SHIP_MODES, OVERDRIVE_MAX, TITAN_COLOR } from "../game/transform";
import { KIND_COLOR } from "../game/winter";
import type { World } from "../game/world";

export interface Insets {
  top: number;
  bottom: number;
}

export class HUD {
  t = 0;
  bossShown = 1;

  draw(d: Draw, w: World, inp: InputMgr, dt: number, ins: Insets, fps: number | null): void {
    this.t += dt;
    const p = w.player;
    const top = ins.top + 10;
    const bot = H - ins.bottom - 10;
    const l = L.HUD;

    // ---- score (top-left)
    d.text(l, "SCORE", 22, top + 4, 13, [120, 170, 220], 0, 0, 1, "narrow");
    d.text(l, Math.floor(w.scoreShown).toLocaleString("en-US"), 22, top + 20, 34, WHITE, 0, 0, 1, "title");
    const m = w.multiplier;
    if (m > 1 || w.combo > 0) {
      const col = w.auroraT > 0 ? ([110, 255, 200] as RGB) : ([CYAN, [90, 255, 150], GOLD, [255, 150, 50], [255, 90, 200], [170, 90, 255], RED, WHITE] as RGB[])[Math.min(7, Math.min(8, 1 + Math.floor(w.combo / 10)) - 1)];
      d.text(l, `x${m}`, 24, top + 66, 24, col, 0, 0, 1, "title");
      d.text(l, `${w.combo} CHAIN`, 90, top + 74, 13, col, 0, 0, 1, "narrow");
      bar(d, l, { x: 90, y: top + 92, w: 90, h: 4 }, w.comboT / 3, col);
    }

    // ---- stage (top-right) + pause button
    const pr: Rect = { x: W - 70, y: top, w: 56, h: 56 };
    panel(d, l, pr, DIM, 0.6, 2, false);
    d.rect(l, pr.x + 19, pr.y + 16, 6, 24, WHITE);
    d.rect(l, pr.x + 31, pr.y + 16, 6, 24, WHITE);
    inp.button("pause", { x: pr.x - 8, y: pr.y - 8, w: pr.w + 16, h: pr.h + 16 });
    d.text(l, w.director.label || "-", W - 84, top + 10, 22, WHITE, 1, 0, 1, "ui");
    const mins = Math.floor(w.playTime / 60);
    const secs = Math.floor(w.playTime % 60);
    d.text(l, `${GAME_MODES[w.mode]?.name ?? ""}  ${mins}:${secs.toString().padStart(2, "0")}`, W - 84, top + 40, 13, [120, 170, 220], 1, 0, 1, "narrow");

    // ---- boss bar
    const b = w.boss;
    let y0 = top + 110;
    if (b && (b.state !== "enter" || b.y > 0)) {
      const f = b.hpFrac();
      this.bossShown += (f - this.bossShown) * Math.min(1, 6 * dt);
      const bw = W - 60;
      const bx = 30;
      panel(d, l, { x: bx - 10, y: y0 - 8, w: bw + 20, h: 78 }, b.theme, 0.7, 2, true);
      d.text(l, b.name, W / 2, y0 + 2, 16, b.theme, 0.5, 0, 1, "ui");
      if (b.skill) d.text(l, `SKILL: ${b.skill.name}`, bx, y0 + 4, 11, [200, 210, 235], 0, 0, 0.85, "narrow");
      if (w.mode === "bossrush") d.text(l, `ASCENSION ${w.ascension}`, bx, y0 + 50, 11, [255, 150, 120], 0, 0, 1, "narrow");
      if (b.lastStand) d.text(l, "LAST STAND", bx + bw, y0 + 50, 11, [255, 90, 90], 1, 0, 0.6 + 0.4 * Math.sin(this.t * 10), "narrow");
      d.text(l, `PHASE ${b.phase + 1}`, bx + bw, y0 + 4, 12, WHITE, 1, 0, 1, "narrow");
      d.rect(l, bx, y0 + 26, bw, 14, [30, 14, 24], 1, 3);
      d.rect(l, bx, y0 + 26, bw * this.bossShown, 14, [255, 255, 255], 1, 3);
      bar(d, l, { x: bx, y: y0 + 26, w: bw, h: 14 }, f, b.theme, [30, 14, 24]);
      for (const t of b.phaseAt) if (t < 1) d.line(l, bx + bw * t, y0 + 22, bx + bw * t, y0 + 44, 2, WHITE);
      if (b.barrierHp > 0) bar(d, l, { x: bx, y: y0 + 42, w: bw, h: 5 }, b.barrierHp / b.barrierMax, [120, 220, 255], [20, 30, 50]);
      const note = b.statusNote();
      if (note) d.text(l, note[0], W / 2, y0 + 76, 13, note[1], 0.5, 0, 1, "narrow");
      y0 += 100;
    } else this.bossShown = 1;

    // ---- surprise reveal card
    if (w.reveal) {
      const rv = w.reveal;
      const k = Math.min(1, rv.t * 5) * Math.min(1, (2.2 - rv.t) * 4);
      const col = KIND_COLOR[rv.s.kind];
      const r: Rect = { x: 60, y: y0 + 4 - (1 - k) * 30, w: W - 120, h: 74 };
      panel(d, l, r, col, 0.82 * k, 2, true);
      d.text(l, rv.s.kind.toUpperCase(), r.x + 18, r.y + 12, 12, col, 0, 0, k, "narrow");
      if (rv.isNew) d.text(l, "NEW!", r.x + r.w - 18, r.y + 12, 13, GOLD, 1, 0, k, "ui");
      d.text(l, rv.s.name, r.x + 18, r.y + 28, 20, WHITE, 0, 0, k, "ui");
      d.text(l, rv.s.desc, r.x + 18, r.y + 54, 12, [190, 205, 235], 0, 0, k, "narrow");
    }

    // ---- hull / shield (bottom-left)
    const hp: Rect = { x: 14, y: bot - 92, w: 300, h: 88 };
    panel(d, l, hp, CYAN, 0.6, 2, true);
    for (let i = 0; i < Math.min(p.lives, 5); i++) d.img(l, "ui/playerLife1_blue", hp.x + 26 + i * 32, hp.y + 20, 0.8);
    if (p.lives > 5) d.text(l, `x${p.lives}`, hp.x + 26 + 5 * 32, hp.y + 20, 16, WHITE, 0, 0.5);
    const hf = Math.max(0, p.hull) / p.maxHull;
    let hcol: RGB = hf > 0.5 ? [90, 255, 150] : hf > 0.25 ? [255, 200, 70] : RED;
    if (hf <= 0.25 && Math.floor(this.t * 6) % 2) hcol = [255, 140, 140];
    d.text(l, "SHIELD", hp.x + 14, hp.y + 48, 12, [120, 200, 255], 0, 0.5, 1, "narrow");
    bar(d, l, { x: hp.x + 80, y: hp.y + 42, w: 204, h: 11 }, p.shield / p.maxShield, [70, 190, 255], [20, 24, 40], 10);
    d.text(l, "HULL", hp.x + 14, hp.y + 70, 12, hcol, 0, 0.5, 1, "narrow");
    bar(d, l, { x: hp.x + 80, y: hp.y + 64, w: 204, h: 11 }, hf, hcol, [20, 24, 40], 10);
    if (p.chill > 0) d.text(l, "CHILLED", hp.x + hp.w - 12, hp.y + 18, 13, ICE, 1, 0.5, 1, "narrow");

    // ---- stolen forms (above hull)
    let fx = 14;
    for (const f of Object.values(p.forms)) {
      const r: Rect = { x: fx, y: hp.y - 46, w: 40, h: 40 };
      panel(d, l, r, f.color, 0.6, 1, false);
      const fw = Math.max(w.frameW(f.icon), 1);
      d.img(l, f.icon, r.x + 20, r.y + 18, 28 / fw);
      for (let k = 0; k < f.level; k++) d.rect(l, r.x + 6 + k * 10, r.y + r.h - 7, 8, 3, f.color);
      fx += 44;
    }

    // ---- weapon + mode/overdrive strip (bottom-centre/right)
    const wc = WEAPONS[p.weapon].color;
    const wr: Rect = { x: 324, y: bot - 92, w: inp.touchMode ? 120 : W - 338, h: 88 };
    panel(d, l, wr, wc, 0.6, 2, true);
    d.glow(l, wr.x + 30, wr.y + 30, 26, wc, 0.5);
    d.img(l, WEAPONS[p.weapon].icon, wr.x + 30, wr.y + 30, 0.9);
    for (let i = 0; i < MAX_WEAPON_LEVEL; i++) d.rect(l, wr.x + 12 + i * 20, wr.y + 58, 16, 6, i < p.level ? wc : [40, 46, 70], 1, 2);
    d.text(l, `${p.missiles}`, wr.x + 62, wr.y + 18, 16, [255, 180, 90], 0, 0, 1, "ui");
    d.text(l, `${p.bombs}`, wr.x + 62, wr.y + 38, 16, [255, 140, 220], 0, 0, 1, "ui");
    d.text(l, "M", wr.x + 90, wr.y + 21, 11, GREY, 0, 0, 1, "narrow");
    d.text(l, "B", wr.x + 90, wr.y + 41, 11, GREY, 0, 0, 1, "narrow");
    inp.button("swap", wr);
    const tf = p.tf;
    const tcol = tf.titanState !== "off" ? TITAN_COLOR : SHIP_MODES[tf.mode].color;
    if (!inp.touchMode) {
      const x0 = wr.x + 140;
      d.text(l, WEAPONS[p.weapon].name, x0, wr.y + 12, 15, wc, 0, 0, 1, "ui");
      d.text(l, tf.titanState !== "off" ? titanName(w.player.cfg) : SHIP_MODES[tf.mode].name, x0, wr.y + 36, 14, tcol, 0, 0, 1, "ui");
      d.text(l, "[C]", x0 + 180, wr.y + 38, 11, GREY, 0, 0, 1, "narrow");
      const full = tf.meter >= OVERDRIVE_MAX && tf.titanState === "off";
      d.text(l, full ? "OVERDRIVE READY [V]" : "OVERDRIVE", x0, wr.y + 58, 12, full && Math.floor(this.t * 5) % 2 ? WHITE : TITAN_COLOR, 0, 0, 1, "narrow");
      bar(d, l, { x: x0, y: wr.y + 74, w: wr.w - 160, h: 6 }, tf.meter / OVERDRIVE_MAX, TITAN_COLOR);
      const dashReady = p.dashCharges > 0;
      d.text(l, `DASH ${p.dashCharges > 1 ? "x" + p.dashCharges : ""}`, wr.x + wr.w - 14, wr.y + 12, 12, dashReady ? CYAN : GREY, 1, 0, 1, "narrow");
    } else this.touchButtons(d, w, inp, bot, tcol);

    // timed chips
    const chips: [string, RGB][] = [];
    if (p.invincible > 0) chips.push([`INVINCIBLE ${p.invincible.toFixed(1)}`, GOLD]);
    if (p.doubleScore > 0) chips.push([`SCORE x2 ${p.doubleScore.toFixed(1)}`, GOLD]);
    if (w.auroraT > 0) chips.push([`AURORA x3 ${w.auroraT.toFixed(1)}`, [110, 255, 200]]);
    chips.forEach(([s, c], i) => d.text(l, s, 22, hp.y - (Object.keys(p.forms).length ? 70 : 24) - i * 22, 15, c, 0, 0.5, 1, "narrow"));

    // ---- banners & warning
    for (const bn of w.banners) this.drawBanner(d, bn.text, bn.color, bn.sub, bn.small, bn.t, bn.dur);
    if (w.warningT > 0) this.drawWarning(d, w.warningName, w.warningT);
    if (fps !== null) d.text(L.HUDTOP, `${fps.toFixed(0)} FPS`, W / 2, H - ins.bottom - 4, 12, GREY, 0.5, 1, 1, "narrow");
  }

  touchButtons(d: Draw, w: World, inp: InputMgr, bot: number, tcol: RGB): void {
    const p = w.player;
    const tf = p.tf;
    const l = L.HUD;
    const circle = (id: string, x: number, y: number, r: number, label: string, col: RGB, active: boolean, sub = "", fill = 1) => {
      const held = inp.btnHeld.has(id);
      d.circle(l, x, y, r, 0, [8, 12, 30], held ? 0.85 : 0.55);
      if (fill < 1) {
        const g = d.g(l);
        g.lineStyle(5, hex(col), 0.9);
        g.beginPath();
        g.arc(x, y, r - 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * fill, false);
        g.strokePath();
        d.circle(l, x, y, r, 2, DIM, 0.8);
      } else d.circle(l, x, y, r, active ? 3 : 2, active ? col : DIM, active ? 1 : 0.7);
      if (active) d.glow(l, x, y, r * 1.2, col, held ? 0.5 : 0.18);
      d.text(l, label, x, y - (sub ? 7 : 0), Math.round(r * 0.36), active ? WHITE : GREY, 0.5, 0.5, 1, "ui");
      if (sub) d.text(l, sub, x, y + r * 0.38, 12, active ? col : GREY, 0.5, 0.5, 1, "narrow");
      inp.button(id, { x: x - r - 10, y: y - r - 10, w: 2 * r + 20, h: 2 * r + 20 });
    };
    const dashReady = p.dashCharges > 0;
    // left-handed layout mirrors the action buttons to the left thumb (MODE moves up, clear of the hull panel)
    const lefty = save.data.lefty;
    const X = (x: number) => (lefty ? W - x : x);
    circle("dash", X(W - 84), bot - 150, 58, "DASH", CYAN, dashReady, p.mods.dashCharges > 1 ? `x${p.dashCharges}` : "");
    if (lefty) circle("mode", 200, bot - 168, 42, "MODE", tcol, tf.titanState === "off", tf.titanState !== "off" ? "TITAN" : SHIP_MODES[tf.mode].name.split(" ")[0]);
    else circle("mode", W - 196, bot - 64, 42, "MODE", tcol, tf.titanState === "off", tf.titanState !== "off" ? "TITAN" : SHIP_MODES[tf.mode].name.split(" ")[0]);
    circle("bomb", X(W - 60), bot - 290, 36, "BOMB", [255, 120, 220], p.bombs > 0, `${p.bombs}`);
    const full = tf.meter >= OVERDRIVE_MAX && tf.titanState === "off";
    const pulse = full ? 1 + 0.06 * Math.sin(this.t * 8) : 1;
    circle("overdrive", lefty ? 190 : W - 176, bot - (lefty ? 266 : 244), 44 * pulse, full ? "GO!" : "OD", TITAN_COLOR, full, full ? "TITAN" : `${Math.floor(tf.meter)}%`, full || tf.titanState !== "off" ? 1 : tf.meter / OVERDRIVE_MAX);
  }

  drawBanner(d: Draw, text: string, color: RGB, sub: string, small: boolean, t: number, dur: number): void {
    const k = Math.min(1, t * 4) * Math.min(1, (dur - t) * 3);
    if (k <= 0) return;
    const y = H * 0.33;
    const size = small ? 34 : 50;
    const ww = (W - 40) * Math.min(1, t * 3);
    const l = L.HUDTOP;
    d.line(l, W / 2 - ww / 2, y - size * 0.9, W / 2 + ww / 2, y - size * 0.9, 1, color, 0.7 * k);
    d.line(l, W / 2 - ww / 2, y + size * 0.75, W / 2 + ww / 2, y + size * 0.75, 1, color, 0.7 * k);
    d.glowText(l, text, W / 2, y - 6, d.measure(text, size, "title") > W - 60 ? Math.floor(size * (W - 60) / d.measure(text, size, "title")) : size, color, 0.5, 0.5, k, "title");
    if (sub) {
      const lines = wrap(d, sub, W - 80, 15, "narrow");
      lines.forEach((ln, i) => d.text(l, ln, W / 2, y + size * 0.75 + 20 + i * 20, 15, [200, 215, 240], 0.5, 0.5, k, "narrow"));
    }
  }

  drawWarning(d: Draw, name: string, wt: number): void {
    const l = L.HUDTOP;
    const k = Math.min(1, (3.6 - wt) * 3) * Math.min(1, wt * 2);
    const y = H * 0.42;
    d.rect(l, 0, y - 70, W, 140, [40, 0, 8], 0.6 * k);
    const g = d.g(l);
    const off = (this.t * 120) % 60;
    g.fillStyle(0xff2848, 0.85 * k);
    for (let x = -60 + off; x < W + 60; x += 60) {
      for (const yy of [y - 70, y + 56]) {
        g.beginPath();
        g.moveTo(x, yy);
        g.lineTo(x + 30, yy);
        g.lineTo(x + 44, yy + 14);
        g.lineTo(x + 14, yy + 14);
        g.closePath();
        g.fillPath();
      }
    }
    const blink = Math.floor(this.t * 6) % 2 ? 1 : 0.6;
    d.glowText(l, "WARNING", W / 2, y - 10, 58, [255, 60, 80], 0.5, 0.5, k * blink, "title");
    d.text(l, `${name} APPROACHING`, W / 2, y + 34, 16, [255, 200, 210], 0.5, 0.5, k, "narrow");
    void ADD;
  }
}
