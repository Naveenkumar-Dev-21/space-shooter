// Immediate-mode drawing on top of Phaser: every frame, game code asks a layer for images/text/shapes,
// and unused pooled objects are hidden at the end of the frame. Assignment order == draw order.
import { tr } from "./i18n";
import Phaser from "phaser";
import { RGB, hex, W, H } from "./config";

export const ADD = Phaser.BlendModes.ADD;
export const NORMAL = Phaser.BlendModes.NORMAL;
export const ATLAS = "atlas";

/** Art overrides: a frame name (atlas frame, generated texture key or alias) drawn as another texture, scaled by k so
 * it keeps the original on-screen size. Filled by game/aiart.ts. Hitboxes keep using the original frame sizes. */
export interface Skin {
  tex: string;
  frame?: string;
  k: number;
  hide?: boolean;
  /** painted on black: draw additively */
  add?: boolean;
}
export const SKINS = new Map<string, Skin>();
export function skinned(frame: string): boolean {
  const s = SKINS.get(frame);
  return !!s && s.tex !== ATLAS;
}
function lum(c: number): number {
  return (0.3 * ((c >> 16) & 255) + 0.59 * ((c >> 8) & 255) + 0.11 * (c & 255)) / 255;
}

export enum L {
  BG,
  BG2,
  GLOW,
  PICKUP,
  ENEMY,
  BOSS,
  BEAM,
  PSHOT,
  PLAYER,
  FX,
  FXADD,
  ESHOT,
  WEATHER,
  VIGNETTE,
  HUD,
  HUDTOP,
  OVER,
  OVERTOP,
  COUNT,
}

type Img = Phaser.GameObjects.Image;
type BText = Phaser.GameObjects.BitmapText;

class Layer {
  layer: Phaser.GameObjects.Layer;
  imgs: Img[] = [];
  texts: BText[] = [];
  ni = 0;
  nt = 0;
  g: Phaser.GameObjects.Graphics;
  gAdd: Phaser.GameObjects.Graphics;
  gTop: Phaser.GameObjects.Graphics;
  gUsed = false;
  constructor(public scene: Phaser.Scene, depth: number) {
    this.layer = scene.add.layer();
    this.layer.setDepth(depth);
    this.g = scene.add.graphics();
    this.gAdd = scene.add.graphics();
    this.gAdd.setBlendMode(ADD);
    this.gTop = scene.add.graphics();
    this.layer.add(this.g);
    this.layer.add(this.gAdd);
    this.layer.add(this.gTop);
  }
  begin(): void {
    this.ni = 0;
    this.nt = 0;
    if (this.gUsed) {
      this.g.clear();
      this.gAdd.clear();
      this.gTop.clear();
      this.gUsed = false;
    }
  }
  end(): void {
    for (let i = this.ni; i < this.imgs.length; i++) {
      const im = this.imgs[i];
      if (im.visible) im.setVisible(false);
    }
    for (let i = this.nt; i < this.texts.length; i++) {
      const t = this.texts[i];
      if (t.visible) t.setVisible(false);
    }
  }
  img(): Img {
    let im = this.imgs[this.ni];
    if (!im) {
      im = new Phaser.GameObjects.Image(this.scene, 0, 0, "__WHITE");
      this.layer.add(im);
      // shapes (g / gAdd) stay underneath images and text; gTop stays above everything
      this.layer.bringToTop(this.gTop);
      this.imgs.push(im);
    }
    this.ni++;
    if (!im.visible) im.setVisible(true);
    return im;
  }
  text(font: string): BText {
    let t = this.texts[this.nt];
    if (!t) {
      t = new Phaser.GameObjects.BitmapText(this.scene, 0, 0, font, "", 24);
      this.layer.add(t);
      this.layer.bringToTop(this.gTop);
      this.texts.push(t);
    }
    this.nt++;
    if (!t.visible) t.setVisible(true);
    return t;
  }
}

export class Draw {
  layers: Layer[] = [];
  scene: Phaser.Scene;
  measureText: BText;
  shakeX = 0;
  shakeY = 0;
  /** Skin scale applied by the last img() call (imgS/flash re-apply it to their own x/y scales). */
  lastK = 1;
  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    for (let i = 0; i < L.COUNT; i++) this.layers.push(new Layer(scene, i));
    this.measureText = new Phaser.GameObjects.BitmapText(scene, -9999, -9999, "ui", "", 24);
  }
  begin(): void {
    for (const l of this.layers) l.begin();
  }
  end(): void {
    for (const l of this.layers) l.end();
  }

  /** Atlas or texture image, centred. rot in radians (clockwise). */
  img(
    l: L, frame: string, x: number, y: number, scale = 1, rot = 0, alpha = 1, tint = 0xffffff, blend = NORMAL,
    tex = ATLAS,
  ): Img {
    const sk = SKINS.get(frame);
    this.lastK = 1;
    if (sk) {
      if (sk.hide) alpha = 0;
      if (sk.tex !== ATLAS) {
        tex = sk.tex;
        frame = sk.tex;
        this.lastK = sk.k;
        scale *= sk.k;
        // painted art keeps its own colours: drop light colour washes, keep dark silhouettes
        if (tint !== 0xffffff && lum(tint) > 0.35) tint = 0xffffff;
        if (sk.add) blend = ADD;
      } else if (sk.frame) frame = sk.frame;
    }
    const im = this.layers[l].img();
    // generated textures can be passed by name wherever an atlas frame is expected
    if (tex === ATLAS && this.scene.textures.exists(frame)) tex = frame;
    if (im.texture.key !== tex || (tex === ATLAS && im.frame.name !== frame)) {
      im.setTexture(tex, tex === ATLAS ? frame : undefined);
    }
    im.setPosition(x, y);
    im.setScale(scale);
    im.rotation = rot;
    im.alpha = alpha;
    if (im.tintTopLeft !== tint || im.tintFill) im.setTint(tint);
    if (im.blendMode !== blend) im.setBlendMode(blend);
    if (im.originX !== 0.5 || im.originY !== 0.5) im.setOrigin(0.5, 0.5);
    if (im.flipX) im.setFlipX(false);
    return im;
  }
  /** An icon (atlas frame, generated texture or painted art) scaled so its longest side is `box` pixels. */
  fitImg(l: L, frame: string, x: number, y: number, box: number, alpha = 1): Img {
    const im = this.img(l, frame, x, y, 1, 0, alpha);
    im.setScale(im.scaleX * (box / Math.max(im.displayWidth, im.displayHeight, 1)));
    return im;
  }
  /** Solid-colour silhouette of a sprite (hit flash). */
  flash(l: L, frame: string, x: number, y: number, scale = 1, rot = 0, alpha = 1, color = 0xffffff, tex = ATLAS,
    sx?: number, sy?: number, flip = false): Img {
    const im = this.img(l, frame, x, y, scale, rot, alpha, 0xffffff, NORMAL, tex);
    if (sx !== undefined && sy !== undefined) im.setScale(sx * this.lastK, sy * this.lastK);
    if (flip) im.setFlipX(true);
    im.setTintFill(color);
    return im;
  }
  /** Same as img() but with independent x/y scale and optional horizontal flip. */
  imgS(
    l: L, frame: string, x: number, y: number, sx: number, sy: number, rot = 0, alpha = 1, tint = 0xffffff,
    blend = NORMAL, tex = ATLAS, flip = false,
  ): Img {
    const im = this.img(l, frame, x, y, 1, rot, alpha, tint, blend, tex);
    im.setScale(sx * this.lastK, sy * this.lastK);
    if (flip) im.setFlipX(true);
    return im;
  }
  /** Generated (non-atlas) texture by key. */
  tex(l: L, key: string, x: number, y: number, scale = 1, rot = 0, alpha = 1, tint = 0xffffff, blend = NORMAL): Img {
    return this.img(l, key, x, y, scale, rot, alpha, tint, blend, key);
  }
  /** Additive soft glow; radius in px. */
  glow(l: L, x: number, y: number, radius: number, color: RGB, alpha = 1): void {
    if (alpha <= 0.01 || radius < 1) return;
    this.tex(l, "glow", x, y, radius / 64, 0, Math.min(1, alpha), hex(color), ADD);
  }
  /** Bitmap text. ax/ay: origin (0=left/top, 0.5 centre, 1 right/bottom). */
  text(
    l: L, s: string, x: number, y: number, size: number, color: RGB = [255, 255, 255], ax = 0, ay = 0, alpha = 1,
    font = "ui",
  ): BText {
    s = tr(s);
    const t = this.layers[l].text(font);
    if (t.font !== font) t.setFont(font);
    if (t.text !== s) t.setText(s);
    if (t.fontSize !== size) t.setFontSize(size);
    t.setPosition(Math.round(x), Math.round(y));
    if (t.originX !== ax || t.originY !== ay) t.setOrigin(ax, ay);
    const c = hex(color);
    if (t.tintTopLeft !== c) t.setTint(c);
    t.alpha = alpha;
    if (t.blendMode !== NORMAL) t.setBlendMode(NORMAL);
    return t;
  }
  /** Text with an additive bloom behind it. */
  glowText(
    l: L, s: string, x: number, y: number, size: number, color: RGB, ax = 0.5, ay = 0.5, alpha = 1, font = "title",
  ): void {
    const g = this.text(l, s, x, y, size, color, ax, ay, alpha * 0.85, font + "_glow");
    g.setBlendMode(ADD);
    this.text(l, s, x, y, size, [255, 255, 255], ax, ay, alpha, font);
    const t2 = this.text(l, s, x, y, size, color, ax, ay, alpha * 0.55, font);
    t2.setBlendMode(ADD);
  }
  measure(s: string, size: number, font = "ui"): number {
    s = tr(s);
    const t = this.measureText;
    if (t.font !== font) t.setFont(font);
    t.setFontSize(size);
    t.setText(s);
    return t.width;
  }
  /** Graphics for primitives; additive variant for beams/rings; "top" draws above the layer's images. */
  g(l: L, add = false): Phaser.GameObjects.Graphics {
    const layer = this.layers[l];
    layer.gUsed = true;
    return add ? layer.gAdd : layer.g;
  }
  gTop(l: L): Phaser.GameObjects.Graphics {
    const layer = this.layers[l];
    layer.gUsed = true;
    return layer.gTop;
  }
  rect(l: L, x: number, y: number, w: number, h: number, color: RGB, alpha = 1, radius = 0): void {
    const g = this.g(l);
    g.fillStyle(hex(color), alpha);
    if (radius > 0) g.fillRoundedRect(x, y, w, h, radius);
    else g.fillRect(x, y, w, h);
  }
  fullscreen(l: L, color: RGB, alpha: number): void {
    if (alpha <= 0.003) return;
    this.rect(l, -10, -10, W + 20, H + 20, color, alpha);
  }
  line(l: L, x0: number, y0: number, x1: number, y1: number, width: number, color: RGB, alpha = 1, add = false): void {
    const g = this.g(l, add);
    g.lineStyle(width, hex(color), alpha);
    g.lineBetween(x0, y0, x1, y1);
  }
  circle(l: L, x: number, y: number, r: number, width: number, color: RGB, alpha = 1, add = false): void {
    if (r <= 0) return;
    const g = this.g(l, add);
    if (width <= 0) {
      g.fillStyle(hex(color), alpha);
      g.fillCircle(x, y, r);
    } else {
      g.lineStyle(width, hex(color), alpha);
      g.strokeCircle(x, y, r);
    }
  }
}

// ---- generated textures ------------------------------------------------------------------
function canvasTex(scene: Phaser.Scene, key: string, w: number, h: number, paint: (c: CanvasRenderingContext2D) => void): void {
  if (scene.textures.exists(key)) return;
  const tex = scene.textures.createCanvas(key, w, h);
  if (!tex) return;
  const ctx = tex.getContext();
  paint(ctx);
  tex.refresh();
}

export function makeBaseTextures(scene: Phaser.Scene): void {
  // dark backing disc drawn under enemy bullets in high-visibility mode
  canvasTex(scene, "hv_back", 64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "rgba(0,0,0,0.85)");
    g.addColorStop(0.6, "rgba(0,0,0,0.7)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
  });
  // soft radial glow, 128 px (radius 64): falloff ~ (1-d)^2.2 like the desktop game
  canvasTex(scene, "glow", 128, 128, (c) => {
    const img = c.createImageData(128, 128);
    for (let y = 0; y < 128; y++)
      for (let x = 0; x < 128; x++) {
        const d = Math.min(1, Math.hypot(x - 63.5, y - 63.5) / 64);
        const v = Math.pow(1 - d, 2.2);
        const i = (y * 128 + x) * 4;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
        img.data[i + 3] = Math.round(255 * v);
      }
    c.putImageData(img, 0, 0);
  });
  // small white dot for particles
  canvasTex(scene, "dot", 16, 16, (c) => {
    const gr = c.createRadialGradient(8, 8, 0, 8, 8, 8);
    gr.addColorStop(0, "rgba(255,255,255,1)");
    gr.addColorStop(0.45, "rgba(255,255,255,0.8)");
    gr.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = gr;
    c.fillRect(0, 0, 16, 16);
  });
  // snowflake (six arms)
  canvasTex(scene, "flake", 32, 32, (c) => {
    c.translate(16, 16);
    c.strokeStyle = "white";
    c.lineCap = "round";
    c.lineWidth = 2.2;
    for (let i = 0; i < 6; i++) {
      c.save();
      c.rotate((i * Math.PI) / 3);
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(0, -13);
      c.moveTo(0, -8);
      c.lineTo(-4, -11);
      c.moveTo(0, -8);
      c.lineTo(4, -11);
      c.stroke();
      c.restore();
    }
  });
  canvasTex(scene, "vignette", 360, 640, (c) => {
    const gr = c.createRadialGradient(180, 320, 160, 180, 320, 420);
    gr.addColorStop(0, "rgba(0,0,0,0)");
    gr.addColorStop(1, "rgba(0,0,8,0.75)");
    c.fillStyle = gr;
    c.fillRect(0, 0, 360, 640);
  });
  canvasTex(scene, "darkness", 256, 256, (c) => {
    const gr = c.createRadialGradient(128, 128, 22, 128, 128, 128);
    gr.addColorStop(0, "rgba(2,0,8,0)");
    gr.addColorStop(0.45, "rgba(2,0,8,0.75)");
    gr.addColorStop(1, "rgba(2,0,8,1)");
    c.fillStyle = gr;
    c.fillRect(0, 0, 256, 256);
  });
  canvasTex(scene, "hurt", 360, 640, (c) => {
    const gr = c.createRadialGradient(180, 320, 200, 180, 320, 420);
    gr.addColorStop(0, "rgba(255,0,0,0)");
    gr.addColorStop(1, "rgba(255,20,40,0.85)");
    c.fillStyle = gr;
    c.fillRect(0, 0, 360, 640);
  });
}

export type BulletShape = "orb" | "needle" | "star" | "ring" | "crescent" | "flake" | "shard" | "cane" | "coal" | "feather" | "skull" | "bolt";

/** Coloured enemy bullet texture (cached per colour/shape/radius). */
export function bulletTex(scene: Phaser.Scene, color: RGB, r: number, shape: BulletShape = "orb"): string {
  const R = Math.round(r);
  const key = `b_${shape}_${hex(color).toString(16)}_${R}`;
  if (scene.textures.exists(key)) return key;
  const pad = Math.ceil(R * 1.2) + 2;
  const size = (R + pad) * 2;
  const [cr, cg, cb] = color;
  const art = "ai_bullet_" + shape;
  if (shape !== "cane" && shape !== "coal" && scene.textures.exists(art)) {
    // painted white-glow shape, coloured per bullet: halo takes the bullet colour, the hot core stays white
    const src = scene.textures.get(art).getSourceImage() as HTMLImageElement;
    const long = ["needle", "shard", "feather", "bolt"].includes(shape) ? 2.9 : 2.4;
    const k = (R * long) / Math.max(src.width, src.height);
    canvasTex(scene, key, size, size, (c) => {
      const m = size / 2;
      const glow = c.createRadialGradient(m, m, 0, m, m, R + pad);
      glow.addColorStop(0, `rgba(${cr},${cg},${cb},0.4)`);
      glow.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
      c.fillStyle = glow;
      c.fillRect(0, 0, size, size);
      const tmp = document.createElement("canvas");
      tmp.width = size;
      tmp.height = size;
      const t = tmp.getContext("2d")!;
      const dw = src.width * k;
      const dh = src.height * k;
      t.drawImage(src, m - dw / 2, m - dh / 2, dw, dh);
      const px = t.getImageData(0, 0, size, size);
      const d = px.data;
      for (let i = 0; i < d.length; i += 4) {
        const L = Math.max(d[i], d[i + 1], d[i + 2]) / 255;
        const wmix = Math.pow(L, 2.5);
        d[i] = cr + (255 - cr) * wmix;
        d[i + 1] = cg + (255 - cg) * wmix;
        d[i + 2] = cb + (255 - cb) * wmix;
        d[i + 3] = Math.min(255, L * 1.5 * 255);
      }
      t.putImageData(px, 0, 0);
      c.drawImage(tmp, 0, 0);
    });
    return key;
  }
  canvasTex(scene, key, size, size, (c) => {
    const m = size / 2;
    const glow = c.createRadialGradient(m, m, 0, m, m, R + pad);
    glow.addColorStop(0, `rgba(${cr},${cg},${cb},0.55)`);
    glow.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
    c.fillStyle = glow;
    c.fillRect(0, 0, size, size);
    c.translate(m, m);
    const body = `rgb(${cr},${cg},${cb})`;
    const light = `rgb(${Math.min(255, cr + 120)},${Math.min(255, cg + 120)},${Math.min(255, cb + 120)})`;
    c.fillStyle = body;
    c.strokeStyle = light;
    c.lineWidth = Math.max(1.5, R * 0.25);
    if (shape === "orb") {
      c.beginPath();
      c.arc(0, 0, R, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "white";
      c.beginPath();
      c.arc(0, 0, R * 0.55, 0, Math.PI * 2);
      c.fill();
    } else if (shape === "needle") {
      // points right (+x); rotated to velocity at draw time
      c.beginPath();
      c.moveTo(R * 1.5, 0);
      c.lineTo(-R * 1.3, -R * 0.45);
      c.lineTo(-R * 1.3, R * 0.45);
      c.closePath();
      c.fill();
      c.fillStyle = "white";
      c.beginPath();
      c.moveTo(R * 1.1, 0);
      c.lineTo(-R * 0.8, -R * 0.2);
      c.lineTo(-R * 0.8, R * 0.2);
      c.closePath();
      c.fill();
    } else if (shape === "star") {
      c.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i * Math.PI) / 5 - Math.PI / 2;
        const rr = i % 2 ? R * 0.5 : R * 1.15;
        c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      c.closePath();
      c.fill();
      c.fillStyle = "white";
      c.beginPath();
      c.arc(0, 0, R * 0.35, 0, Math.PI * 2);
      c.fill();
    } else if (shape === "ring") {
      c.beginPath();
      c.arc(0, 0, R * 0.8, 0, Math.PI * 2);
      c.lineWidth = R * 0.45;
      c.strokeStyle = body;
      c.stroke();
      c.lineWidth = R * 0.18;
      c.strokeStyle = "white";
      c.stroke();
    } else if (shape === "crescent") {
      c.beginPath();
      c.arc(0, 0, R, -Math.PI / 2, Math.PI / 2);
      c.arc(-R * 0.35, 0, R * 0.8, Math.PI / 2, -Math.PI / 2, true);
      c.closePath();
      c.fill();
      c.strokeStyle = "white";
      c.lineWidth = Math.max(1.2, R * 0.18);
      c.stroke();
    } else if (shape === "flake") {
      c.strokeStyle = body;
      c.lineWidth = Math.max(2, R * 0.32);
      c.lineCap = "round";
      for (let pass = 0; pass < 2; pass++) {
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI) / 3;
          c.beginPath();
          c.moveTo(0, 0);
          c.lineTo(Math.cos(a) * R * 1.1, Math.sin(a) * R * 1.1);
          c.stroke();
        }
        c.strokeStyle = "white";
        c.lineWidth = Math.max(1, R * 0.12);
      }
    } else if (shape === "cane") {
      // candy cane: red/white striped hook, points right
      c.lineCap = "round";
      c.lineWidth = Math.max(3, R * 0.55);
      c.strokeStyle = "white";
      c.beginPath();
      c.moveTo(-R * 1.3, 0);
      c.lineTo(R * 0.6, 0);
      c.arc(R * 0.6, -R * 0.45, R * 0.45, Math.PI / 2, -Math.PI / 2, true);
      c.stroke();
      c.strokeStyle = "rgb(230,30,50)";
      c.lineWidth = Math.max(2, R * 0.3);
      c.setLineDash([R * 0.35, R * 0.35]);
      c.stroke();
      c.setLineDash([]);
    } else if (shape === "coal") {
      c.fillStyle = "rgb(30,26,30)";
      c.beginPath();
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        const rr = R * (0.8 + 0.25 * ((i * 37) % 5) / 5);
        c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      c.closePath();
      c.fill();
      c.strokeStyle = body;
      c.lineWidth = Math.max(1.5, R * 0.22);
      c.stroke();
      c.fillStyle = body;
      c.beginPath();
      c.arc(R * 0.2, -R * 0.15, R * 0.3, 0, Math.PI * 2);
      c.fill();
    } else if (shape === "feather") {
      c.beginPath();
      c.ellipse(0, 0, R * 1.4, R * 0.5, 0, 0, Math.PI * 2);
      c.fillStyle = "rgb(25,25,40)";
      c.fill();
      c.strokeStyle = body;
      c.lineWidth = Math.max(1.5, R * 0.2);
      c.stroke();
      c.beginPath();
      c.moveTo(-R * 1.4, 0);
      c.lineTo(R * 1.2, 0);
      c.stroke();
    } else if (shape === "skull") {
      c.beginPath();
      c.arc(0, -R * 0.15, R * 0.95, 0, Math.PI * 2);
      c.fill();
      c.fillRect(-R * 0.55, R * 0.4, R * 1.1, R * 0.55);
      c.fillStyle = "rgb(20,0,30)";
      c.beginPath();
      c.arc(-R * 0.38, -R * 0.15, R * 0.27, 0, Math.PI * 2);
      c.arc(R * 0.38, -R * 0.15, R * 0.27, 0, Math.PI * 2);
      c.fill();
    } else if (shape === "bolt") {
      c.beginPath();
      c.moveTo(R * 1.5, 0);
      c.lineTo(R * 0.1, -R * 0.55);
      c.lineTo(R * 0.25, -R * 0.1);
      c.lineTo(-R * 1.5, 0);
      c.lineTo(-R * 0.1, R * 0.55);
      c.lineTo(-R * 0.25, R * 0.1);
      c.closePath();
      c.fill();
      c.strokeStyle = "white";
      c.lineWidth = Math.max(1, R * 0.15);
      c.stroke();
    } else if (shape === "shard") {
      c.beginPath();
      c.moveTo(R * 1.4, 0);
      c.lineTo(0, -R * 0.6);
      c.lineTo(-R * 1.0, 0);
      c.lineTo(0, R * 0.6);
      c.closePath();
      c.fill();
      c.fillStyle = "rgba(255,255,255,0.9)";
      c.beginPath();
      c.moveTo(R * 0.9, 0);
      c.lineTo(0, -R * 0.25);
      c.lineTo(-R * 0.4, 0);
      c.closePath();
      c.fill();
    }
  });
  return key;
}

// ---- bitmap fonts from TTF ---------------------------------------------------------------
// ASCII, a few symbols, and the Latin accents used by the Spanish / Portuguese / Indonesian translations
const CHARS = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join("") + "•×←→↑↓★" + "ÁÉÍÓÚÑÃÕÇÊÂÔÀÜ¿¡áéíóúñãõçêâôàü";

export function makeBitmapFont(scene: Phaser.Scene, key: string, family: string, px: number, glow = false): void {
  const pad = glow ? Math.ceil(px * 0.35) : 3;
  const meas = document.createElement("canvas").getContext("2d")!;
  meas.font = `${px}px "${family}"`;
  const cell = Math.ceil(px * 1.4) + pad * 2;
  const metrics = Array.from(CHARS).map((ch) => Math.ceil(meas.measureText(ch).width));
  const cols = 16;
  const rows = Math.ceil(CHARS.length / cols);
  const cw = Math.max(...metrics) + pad * 2;
  const texW = Phaser.Math.Pow2.GetNext(cw * cols);
  const texH = Phaser.Math.Pow2.GetNext(cell * rows);
  const tex = scene.textures.createCanvas(key, texW, texH)!;
  const c = tex.getContext();
  c.font = `${px}px "${family}"`;
  c.textBaseline = "alphabetic";
  c.fillStyle = "white";
  if (glow) {
    c.shadowColor = "white";
    c.shadowBlur = px * 0.32;
  }
  const ascent = Math.ceil(px * 1.0);
  let xml = `<font><info face="${key}" size="${px}"/><common lineHeight="${Math.ceil(px * 1.25)}"/><chars>`;
  Array.from(CHARS).forEach((ch, i) => {
    const cx = (i % cols) * cw;
    const cy = Math.floor(i / cols) * cell;
    if (glow) {
      for (let k = 0; k < 2; k++) c.fillText(ch, cx + pad, cy + pad + ascent);
    } else c.fillText(ch, cx + pad, cy + pad + ascent);
    xml += `<char id="${ch.codePointAt(0)}" x="${cx}" y="${cy}" width="${cw}" height="${cell}" xoffset="${-pad}" yoffset="${-pad}" xadvance="${metrics[i]}"/>`;
  });
  xml += "</chars></font>";
  tex.refresh();
  const doc = new DOMParser().parseFromString(xml, "text/xml");
  const frame = tex.get();
  // runtime signature is (xml, frame, xSpacing, ySpacing, texture); the d.ts omits the texture argument
  const parse = Phaser.GameObjects.BitmapText.ParseXMLBitmapFont as unknown as (
    x: Document, f: Phaser.Textures.Frame, xs: number, ys: number, t: Phaser.Textures.Texture) => Phaser.Types.GameObjects.BitmapText.BitmapFontData;
  const data = parse(doc, frame, 0, 0, tex);
  scene.cache.bitmapFont.add(key, { data, texture: key, frame: null });
}

export function makeFonts(scene: Phaser.Scene): void {
  makeBitmapFont(scene, "title", "Orbitron", 64);
  makeBitmapFont(scene, "title_glow", "Orbitron", 64, true);
  makeBitmapFont(scene, "ui", "KenneyFuture", 44);
  makeBitmapFont(scene, "ui_glow", "KenneyFuture", 44, true);
  makeBitmapFont(scene, "narrow", "KenneyFutureNarrow", 40);
}
