// Unified input: keyboard (held + edge), mouse/touch taps for UI, relative-drag steering for touch play,
// and on-screen buttons that the HUD/UI registers every frame.
import Phaser from "phaser";

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export const inRect = (r: Rect, x: number, y: number): boolean =>
  x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

export class GameInput {
  move: [number, number] = [0, 0];
  steer: [number, number] | null = null; // absolute target for touch/mouse drag steering
  fire = false;
  dash = false;
  missile = false;
  bomb = false;
  swap = 0;
  transform = 0;
  overdrive = false;
  reset(): void {
    this.move = [0, 0];
    this.steer = null;
    this.fire = this.dash = this.missile = this.bomb = this.overdrive = false;
    this.swap = this.transform = 0;
  }
}

interface Btn extends Rect {
  id: string;
}

export class InputMgr {
  scene: Phaser.Scene;
  private keysDown = new Set<string>();
  private pressedQ: string[] = [];
  pressed = new Set<string>(); // key codes pressed this frame
  taps: { x: number; y: number }[] = []; // completed taps this frame (UI)
  downs: { x: number; y: number; id: number }[] = []; // pointer presses this frame
  // registered on-screen buttons (rebuilt each frame by whoever draws them)
  private btnNext: Btn[] = [];
  private btns: Btn[] = [];
  btnPressed = new Set<string>();
  btnHeld = new Set<string>();
  touchMode = false;
  // drag steering
  drag: { id: number; sx: number; sy: number; ox: number; oy: number; x: number; y: number } | null = null;
  dragStart = false;
  lastTapT = -1;
  lastTapPos = { x: 0, y: 0 };
  doubleTap = false;
  time = 0;
  wheel = 0;
  mouse = { x: 0, y: 0, down: false, moved: false };
  private pointerMeta = new Map<number, { x: number; y: number; t: number; btn: string | null; moved: boolean }>();

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    const kb = scene.input.keyboard!;
    kb.on("keydown", (e: KeyboardEvent) => {
      if (!this.keysDown.has(e.code)) this.pressedQ.push(e.code);
      this.keysDown.add(e.code);
      this.touchMode = false;
      if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Tab"].includes(e.code)) e.preventDefault?.();
    });
    kb.on("keyup", (e: KeyboardEvent) => this.keysDown.delete(e.code));
    scene.input.addPointer(3);
    scene.input.on("pointerdown", (p: Phaser.Input.Pointer) => this.onDown(p));
    scene.input.on("pointerup", (p: Phaser.Input.Pointer) => this.onUp(p));
    scene.input.on("pointermove", (p: Phaser.Input.Pointer) => this.onMove(p));
    scene.input.on("wheel", (_p: unknown, _o: unknown, _dx: number, dy: number) => {
      this.wheel = dy > 0 ? 1 : -1;
    });
    window.addEventListener("blur", () => this.keysDown.clear());
  }

  private onDown(p: Phaser.Input.Pointer): void {
    if (p.wasTouch) this.touchMode = true;
    const btn = this.btns.find((b) => inRect(b, p.x, p.y));
    this.pointerMeta.set(p.id, { x: p.x, y: p.y, t: this.time, btn: btn?.id ?? null, moved: false });
    this.downs.push({ x: p.x, y: p.y, id: p.id });
    if (btn) {
      this.btnPressed.add(btn.id);
      return;
    }
    if (!this.drag) {
      this.drag = { id: p.id, sx: p.x, sy: p.y, ox: 0, oy: 0, x: p.x, y: p.y };
      this.dragStart = true;
    }
    // double-tap (touch) => dash
    if (p.wasTouch) {
      if (this.time - this.lastTapT < 0.28 && Math.hypot(p.x - this.lastTapPos.x, p.y - this.lastTapPos.y) < 90) {
        this.doubleTap = true;
        this.lastTapT = -1;
      } else {
        this.lastTapT = this.time;
        this.lastTapPos = { x: p.x, y: p.y };
      }
    }
    if (!p.wasTouch && p.button === 0) this.mouse.down = true;
    if (!p.wasTouch && p.button === 2) this.btnPressed.add("missile");
    if (!p.wasTouch && p.button === 1) this.btnPressed.add("bomb");
  }

  private onUp(p: Phaser.Input.Pointer): void {
    const m = this.pointerMeta.get(p.id);
    if (m && !m.moved && this.time - m.t < 0.6) this.taps.push({ x: p.x, y: p.y });
    this.pointerMeta.delete(p.id);
    if (this.drag && this.drag.id === p.id) this.drag = null;
    if (!p.wasTouch) this.mouse.down = false;
  }

  private onMove(p: Phaser.Input.Pointer): void {
    this.mouse.x = p.x;
    this.mouse.y = p.y;
    this.mouse.moved = true;
    const m = this.pointerMeta.get(p.id);
    if (m && Math.hypot(p.x - m.x, p.y - m.y) > 14) m.moved = true;
    if (this.drag && this.drag.id === p.id) {
      this.drag.x = p.x;
      this.drag.y = p.y;
    }
  }

  /** Called at the start of each frame. */
  begin(dt: number): void {
    this.time += dt;
    this.pressed = new Set(this.pressedQ);
    this.pressedQ = [];
    this.btns = this.btnNext;
    this.btnNext = [];
    this.btnHeld.clear();
    for (const [, m] of this.pointerMeta) if (m.btn) this.btnHeld.add(m.btn);
  }

  /** Called at the end of each frame: clears one-frame events. */
  end(): void {
    this.taps = [];
    this.downs = [];
    this.btnPressed.clear();
    this.doubleTap = false;
    this.dragStart = false;
    this.wheel = 0;
  }

  button(id: string, r: Rect): void {
    this.btnNext.push({ id, ...r });
  }

  held(...codes: string[]): boolean {
    return codes.some((c) => this.keysDown.has(c));
  }

  hit(...codes: string[]): boolean {
    return codes.some((c) => this.pressed.has(c));
  }

  tappedIn(r: Rect): boolean {
    return this.taps.some((t) => inRect(r, t.x, t.y));
  }

  anyTap(): boolean {
    return this.taps.length > 0;
  }

  // ---- menu helpers ---------------------------------------------------------------------
  navUp(): boolean {
    return this.hit("ArrowUp", "KeyW");
  }
  navDown(): boolean {
    return this.hit("ArrowDown", "KeyS");
  }
  navLeft(): boolean {
    return this.hit("ArrowLeft", "KeyA");
  }
  navRight(): boolean {
    return this.hit("ArrowRight", "KeyD");
  }
  pressedConfirm(): boolean {
    return this.hit("Enter", "Space", "NumpadEnter");
  }
  back(): boolean {
    return this.hit("Escape", "Backspace");
  }

  /** Build the gameplay input for this frame. `shipX/shipY` anchor relative drag steering. */
  gameplay(out: GameInput, shipX: number, shipY: number, touchOffset: number): void {
    out.reset();
    const k = this.keysDown;
    const mx = (k.has("KeyD") || k.has("ArrowRight") ? 1 : 0) - (k.has("KeyA") || k.has("ArrowLeft") ? 1 : 0);
    const my = (k.has("KeyS") || k.has("ArrowDown") ? 1 : 0) - (k.has("KeyW") || k.has("ArrowUp") ? 1 : 0);
    out.move = [mx, my];
    out.fire = k.has("Space") || k.has("KeyJ") || this.mouse.down;
    if (this.drag) {
      if (this.dragStart || (this.drag.ox === 0 && this.drag.oy === 0)) {
        // anchor: ship position relative to finger at touch start
        this.drag.ox = shipX - this.drag.sx;
        this.drag.oy = shipY - this.drag.sy;
        if (this.touchMode) this.drag.oy = Math.min(this.drag.oy, -touchOffset * 0.0); // keep ship where it is
      }
      const sens = this.touchMode ? 1.35 : 1.0;
      out.steer = [
        this.drag.sx + this.drag.ox + (this.drag.x - this.drag.sx) * sens,
        this.drag.sy + this.drag.oy + (this.drag.y - this.drag.sy) * sens,
      ];
    }
    const bp = this.btnPressed;
    out.dash = this.hit("ShiftLeft", "ShiftRight", "KeyK") || bp.has("dash") || this.doubleTap;
    out.missile = this.hit("KeyE", "KeyL") || bp.has("missile");
    out.bomb = this.hit("KeyB", "KeyX") || bp.has("bomb");
    out.swap = this.hit("KeyQ", "Tab") || bp.has("swap") ? 1 : this.wheel;
    out.transform = this.hit("KeyC", "KeyI") || bp.has("mode") ? 1 : 0;
    out.overdrive = this.hit("KeyV", "KeyO") || bp.has("overdrive");
  }
}
