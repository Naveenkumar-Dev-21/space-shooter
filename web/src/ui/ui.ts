// Immediate-mode UI widgets for touch + keyboard: panels, bars, buttons, vertical menus.
import { tr } from "../core/i18n";
import { Draw, L } from "../core/draw";
import { RGB, hex, W, CYAN, DIM, GREY, WHITE } from "../core/config";
import { InputMgr, Rect, inRect } from "../core/input";
import type { Audio } from "../core/audio";

export function panel(d: Draw, l: L, r: Rect, color: RGB = CYAN, alpha = 0.8, border = 2, accent = true, fill: RGB = [8, 12, 30]): void {
  const g = d.g(l);
  g.fillStyle(hex(fill), alpha);
  g.fillRoundedRect(r.x, r.y, r.w, r.h, 10);
  g.lineStyle(border, hex(color), Math.min(1, alpha + 0.2));
  g.strokeRoundedRect(r.x, r.y, r.w, r.h, 10);
  if (accent) {
    g.lineStyle(3, hex(color), 1);
    const k = 16;
    g.lineBetween(r.x + 4, r.y + 4, r.x + 4 + k, r.y + 4);
    g.lineBetween(r.x + 4, r.y + 4, r.x + 4, r.y + 4 + k);
    g.lineBetween(r.x + r.w - 4, r.y + r.h - 4, r.x + r.w - 4 - k, r.y + r.h - 4);
    g.lineBetween(r.x + r.w - 4, r.y + r.h - 4, r.x + r.w - 4, r.y + r.h - 4 - k);
  }
}

export function bar(d: Draw, l: L, r: Rect, frac: number, color: RGB, back: RGB = [20, 24, 40], segments = 0): void {
  const f = Math.max(0, Math.min(1, frac));
  d.rect(l, r.x, r.y, r.w, r.h, back, 0.9, Math.min(4, r.h / 2));
  if (f > 0) d.rect(l, r.x, r.y, r.w * f, r.h, color, 1, Math.min(4, r.h / 2));
  if (f > 0) d.rect(l, r.x, r.y, r.w * f, Math.max(1, r.h * 0.35), [255, 255, 255], 0.25, 2);
  if (segments > 1) {
    const g = d.g(l);
    g.lineStyle(2, 0x05070f, 1);
    for (let i = 1; i < segments; i++) g.lineBetween(r.x + (r.w * i) / segments, r.y, r.x + (r.w * i) / segments, r.y + r.h);
  }
}

export interface BtnOpts {
  color?: RGB;
  size?: number;
  focused?: boolean;
  sub?: string;
  icon?: string;
  iconScale?: number;
  primary?: boolean;
  disabled?: boolean;
  font?: string;
}

/** Draws a button; returns true when tapped (or confirmed with keyboard while focused). */
export function button(d: Draw, inp: InputMgr, l: L, r: Rect, label: string, o: BtnOpts = {}, time = 0): boolean {
  const col = o.disabled ? DIM : o.color ?? CYAN;
  const hover = inRect(r, inp.mouse.x, inp.mouse.y) && !inp.touchMode;
  const focus = !!o.focused;
  const lit = focus || hover;
  if (o.primary) {
    const pulse = 0.5 + 0.5 * Math.sin(time * 4);
    d.glow(l, r.x + r.w / 2, r.y + r.h / 2, r.w * 0.6, col, 0.15 + 0.15 * pulse);
  }
  panel(d, l, r, lit || o.primary ? col : DIM, lit ? 0.92 : 0.75, lit ? 3 : 2, lit || !!o.primary, lit ? [14, 22, 48] : [8, 12, 30]);
  const size = o.size ?? 24;
  let tx = r.x + r.w / 2;
  if (o.icon) {
    const ic = d.img(l, o.icon, r.x + 40, r.y + r.h / 2, o.iconScale ?? 0.6);
    void ic;
    tx += 18;
  }
  if (o.sub) {
    d.text(l, label, tx, r.y + r.h / 2 - 12, size, lit || o.primary ? WHITE : [200, 210, 235], 0.5, 0.5, o.disabled ? 0.5 : 1, o.font ?? "ui");
    d.text(l, o.sub, tx, r.y + r.h / 2 + 16, 13, lit ? col : GREY, 0.5, 0.5, 1, "narrow");
  } else d.text(l, label, tx, r.y + r.h / 2, size, lit || o.primary ? WHITE : [200, 210, 235], 0.5, 0.5, o.disabled ? 0.5 : 1, o.font ?? "ui");
  if (o.disabled) return false;
  return inp.tappedIn(r) || (focus && inp.pressedConfirm());
}

export interface MenuItem {
  label: string;
  action: () => void;
  sub?: string;
  color?: RGB;
  primary?: boolean;
  icon?: string;
  kind?: "button" | "slider" | "toggle" | "choice";
  value?: () => string | number | boolean;
  change?: (dir: number) => void;
}

/** Vertical list of buttons with keyboard focus. */
export class Menu {
  index = 0;
  constructor(public items: MenuItem[], public cx = W / 2, public y = 600, public w = 520, public h = 74, public gap = 14) {}
  update(inp: InputMgr, audio: Audio): void {
    const n = this.items.length;
    if (inp.navDown()) {
      this.index = (this.index + 1) % n;
      audio.play("ui_move");
    }
    if (inp.navUp()) {
      this.index = (this.index - 1 + n) % n;
      audio.play("ui_move");
    }
    const it = this.items[this.index];
    if (it.change && (inp.navLeft() || inp.navRight())) {
      it.change(inp.navRight() ? 1 : -1);
      audio.play("ui_toggle");
    }
  }
  draw(d: Draw, inp: InputMgr, audio: Audio, l: L, time: number): void {
    this.items.forEach((it, i) => {
      const r = { x: this.cx - this.w / 2, y: this.y + i * (this.h + this.gap), w: this.w, h: this.h };
      const focused = i === this.index && !inp.touchMode;
      if (it.kind && it.kind !== "button") {
        this.drawSetting(d, inp, audio, l, it, r, focused, time);
        return;
      }
      if (button(d, inp, l, r, it.label, { focused, sub: it.sub, color: it.color, primary: it.primary, icon: it.icon }, time)) {
        this.index = i;
        audio.play("ui_select");
        it.action();
      }
    });
  }
  private drawSetting(d: Draw, inp: InputMgr, audio: Audio, l: L, it: MenuItem, r: Rect, focused: boolean, _time: number): void {
    panel(d, l, r, focused ? CYAN : DIM, 0.8, focused ? 3 : 2, focused);
    d.text(l, it.label, r.x + 24, r.y + r.h / 2, 20, focused ? WHITE : [200, 210, 235], 0, 0.5);
    const v = it.value?.();
    const vx = r.x + r.w - 24;
    if (it.kind === "slider") {
      const br = { x: r.x + r.w - 230, y: r.y + r.h / 2 - 7, w: 150, h: 14 };
      bar(d, l, br, Number(v), CYAN, [20, 24, 40], 10);
      d.text(l, `${Math.round(Number(v) * 100)}`, vx, r.y + r.h / 2, 18, WHITE, 1, 0.5);
      for (const t of inp.taps)
        if (inRect(r, t.x, t.y)) {
          it.change?.(t.x < br.x + br.w / 2 ? -1 : 1);
          audio.play("ui_toggle");
        }
    } else {
      const s = it.kind === "toggle" ? (v ? "ON" : "OFF") : String(v);
      d.text(l, s, vx, r.y + r.h / 2, 20, it.kind === "toggle" ? (v ? [120, 255, 170] : GREY) : CYAN, 1, 0.5);
      if (inp.tappedIn(r)) {
        it.change?.(1);
        audio.play("ui_toggle");
      }
    }
  }
}

export function header(d: Draw, l: L, title: string, sub: string | null, y: number, color: RGB = CYAN): void {
  d.glowText(l, title, W / 2, y, 46, color, 0.5, 0.5, 1, "title");
  if (sub) d.text(l, sub, W / 2, y + 44, 16, [150, 170, 210], 0.5, 0.5, 1, "narrow");
}

/** Word-wrap a string to a pixel width. */
export function wrap(d: Draw, s: string, width: number, size: number, font = "ui"): string[] {
  s = tr(s); // translate the whole paragraph before breaking it into lines
  const out: string[] = [];
  let cur = "";
  for (const w of s.split(" ")) {
    const cand = cur ? cur + " " + w : w;
    if (cur && d.measure(cand, size, font) > width) {
      out.push(cur);
      cur = w;
    } else cur = cand;
  }
  if (cur) out.push(cur);
  return out;
}
