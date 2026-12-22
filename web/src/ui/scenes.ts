// App shell and all screens: title (daily gift, transforming hero ship), modes, ship select, play (HUD, perks,
// pause, tutorial), results (leaderboard + share), Snow Surprise codex, leaderboards, settings, how-to, credits.
import Phaser from "phaser";
import { Draw, L, ADD } from "../core/draw";
import {
  W, H, RGB, TITLE, SUBTITLE, CYAN, GOLD, WHITE, GREY, DIM, ICE, AURORA, SNOW, SHIPS, SHIP_ORDER, MODES, MODE_ORDER,
  DIFFICULTY_ORDER, hex, clamp,
} from "../core/config";
import { InputMgr, GameInput, Rect, inRect } from "../core/input";
import { Audio } from "../core/audio";
import { save } from "../core/save";
import { platform, LbEntry } from "../core/platform";
import { rng, todayKey, daySeed } from "../core/rng";
import { Background } from "../game/background";
import { World } from "../game/world";
import { Bot } from "../game/bot";
import { LAYOUT, MODES as SHIP_MODES } from "../game/transform";
import { FORMS, formInfo } from "../game/forms";
import { SURPRISES, KIND_COLOR } from "../game/winter";
import { BOSS_SKILLS, SKILL_HINT } from "../game/bosses";
import { HUD, Insets } from "./hud";
import { Menu, button, panel, bar, header, wrap } from "./ui";

// ===============================================================================================
export abstract class Scene {
  t = 0;
  constructor(public app: App) {}
  update(dt: number): void {
    this.t += dt;
  }
  abstract draw(d: Draw): void;
  get inp(): InputMgr {
    return this.app.inp;
  }
  get audio(): Audio {
    return this.app.audio;
  }
  backPressed(): boolean {
    return this.inp.back();
  }
}

export interface Params {
  bot: boolean;
  god: boolean;
  mode: string | null;
  ship: string | null;
  stage: number;
  speed: number;
}

export class App {
  d: Draw;
  inp: InputMgr;
  audio: Audio;
  bg: Background;
  cur: Scene;
  insets: Insets = { top: 0, bottom: 0 };
  fps = 60;
  constructor(public scene: Phaser.Scene, public params: Params) {
    this.d = new Draw(scene);
    this.inp = new InputMgr(scene);
    this.audio = new Audio(scene);
    this.bg = new Background(scene, "frost");
    this.bg.snow = 0.45;
    this.cur = new TitleScene(this);
    this.refreshInsets();
    document.addEventListener("visibilitychange", () => {
      if (document.hidden && this.cur instanceof PlayScene) this.cur.pause();
    });
    platform.onPause(() => {
      if (this.cur instanceof PlayScene) this.cur.pause();
      void save.flush();
    });
    const ship = params.ship && SHIPS[params.ship] && (params.bot || save.shipUnlocked(params.ship)) ? params.ship : "vanguard";
    if (params.mode && MODES[params.mode]) this.start(params.mode, ship);
  }
  refreshInsets(): void {
    const sa = platform.safeArea();
    const k = this.scene.scale.displaySize.width > 0 ? W / this.scene.scale.displaySize.width : 1;
    this.insets = { top: Math.min(140, sa.top * k), bottom: Math.min(120, sa.bottom * k) };
  }
  goto(s: Scene): void {
    this.cur = s;
  }
  start(mode: string, ship: string): void {
    save.data.lastShip = ship;
    save.touch();
    this.goto(new PlayScene(this, mode, ship));
  }
  step(dt: number): void {
    this.fps += (1 / Math.max(dt, 1e-3) - this.fps) * 0.05;
    this.inp.begin(dt);
    this.d.begin();
    this.cur.update(dt);
    this.cur.draw(this.d);
    this.d.end();
    this.inp.end();
    this.audio.update(dt);
    save.update(dt);
    save.data.stats.playSeconds += dt;
  }
}

function backdrop(app: App, d: Draw, dt: number, dim = 0): void {
  app.bg.update(dt);
  app.bg.draw(d);
  app.bg.drawWeather(d);
  if (dim) d.fullscreen(L.VIGNETTE, [2, 4, 12], dim);
  d.tex(L.VIGNETTE, "vignette", W / 2, H / 2, 1).setDisplaySize(W + 4, H + 4);
}

function backButton(s: Scene, d: Draw, onBack: () => void): void {
  const r: Rect = { x: 20, y: s.app.insets.top + 16, w: 110, h: 52 };
  if (button(d, s.inp, L.OVER, r, "BACK", { size: 18 }, s.t) || s.backPressed()) {
    s.audio.play("ui_back");
    onBack();
  }
}

const CODEX_EXTRA = [
  { id: "globe_dreadnoughtvx", name: "GLOBE: DREADNOUGHT", kind: "twist" as const, desc: "The Snow Globe held the Dreadnought." },
  { id: "globe_geminitwins", name: "GLOBE: GEMINI TWINS", kind: "twist" as const, desc: "The Snow Globe held the Gemini Twins." },
  { id: "globe_mirageengine", name: "GLOBE: MIRAGE ENGINE", kind: "twist" as const, desc: "The Snow Globe held the Mirage Engine." },
  { id: "globe_hivequeen", name: "GLOBE: HIVE QUEEN", kind: "twist" as const, desc: "The Snow Globe held the Hive Queen." },
];
export const CODEX = [...SURPRISES.map((s) => ({ id: s.id, name: s.name, kind: s.kind, desc: s.desc })), ...CODEX_EXTRA];
export function codexFound(): number {
  return CODEX.filter((c) => save.data.codex[c.id]).length;
}

const GIFTS = [
  { id: "weapon2", name: "WEAPON CACHE", desc: "Start your next run with weapon level 2", icon: "ui/powerups/powerupBlue_bolt" },
  { id: "bombs", name: "NOVA BUNDLE", desc: "+2 nova bombs on your next run", icon: "ui/powerups/star_gold" },
  { id: "od", name: "OVERDRIVE CELL", desc: "Start your next run with 60% Overdrive", icon: "ui/powerups/powerupYellow_star" },
  { id: "form", name: "FROZEN FORM", desc: "Start your next run with a stolen boss form", icon: "bosses/parts/spaceBuilding_009" },
  { id: "shield", name: "AURORA PLATING", desc: "+40 max shield on your next run", icon: "ui/powerups/shield_gold" },
];

// ===============================================================================================
class TitleScene extends Scene {
  pose = 0;
  poseT = 0;
  menu: Menu;
  constructor(app: App) {
    super(app);
    app.audio.music("title");
    app.bg.setTheme("frost");
    app.bg.snow = 0.45;
    app.bg.whiteout = 0;
    const dailyBest = save.data.daily.day === todayKey() ? save.data.daily.best : 0;
    this.menu = new Menu([
      { label: "PLAY WHITEOUT", sub: "THE SNOW SURPRISE CAMPAIGN", primary: true, color: ICE, action: () => app.goto(new ShipScene(app, "whiteout")) },
      { label: "PANTHEON", sub: "GREEK & NORSE GODS", color: [255, 215, 110], action: () => app.goto(new ShipScene(app, "pantheon")) },
      { label: "DAILY STORM", sub: dailyBest ? `TODAY'S BEST ${dailyBest.toLocaleString("en-US")}` : "SAME STORM FOR EVERYONE TODAY", color: AURORA, action: () => app.goto(new ShipScene(app, "daily")) },
      { label: "MORE MODES", sub: "CAMPAIGN  /  SURVIVAL  /  BOSS RUSH", action: () => app.goto(new ModeScene(app)) },
    ], W / 2, H * 0.53, 560, 76, 12);
  }
  update(dt: number): void {
    super.update(dt);
    this.poseT += dt;
    if (this.poseT > 1.6) {
      this.poseT = 0;
      this.pose = (this.pose + 1) % 4;
    }
    this.menu.update(this.inp, this.audio);
  }
  draw(d: Draw): void {
    const app = this.app;
    backdrop(app, d, app.scene.game.loop.delta / 1000);
    const top = app.insets.top;
    const pulse = 0.85 + 0.15 * Math.sin(this.t * 2);
    d.glowText(L.OVER, "HELIX", W / 2, top + 130, 96, CYAN, 0.5, 0.5, pulse, "title");
    d.glowText(L.OVER, "VANGUARD", W / 2, top + 212, 52, [190, 120, 255], 0.5, 0.5, pulse, "title");
    d.glowText(L.OVER, SUBTITLE, W / 2, top + 290, 64, ICE, 0.5, 0.5, 1, "title");
    d.text(L.OVER, "SOMETHING IS WAITING IN THE SNOW", W / 2, top + 340, 16, [170, 200, 235], 0.5, 0.5, 1, "narrow");
    this.drawHero(d, W / 2, H * 0.42);
    this.menu.draw(d, this.inp, this.audio, L.OVER, this.t);
    // secondary row
    const y = H * 0.53 + 4 * 88 + 8;
    const sw = 168;
    const items: [string, string, () => void][] = [
      ["CODEX", `${codexFound()}/${CODEX.length}`, () => app.goto(new CodexScene(app))],
      ["RANKS", "LEADERBOARD", () => app.goto(new LeaderboardScene(app, "whiteout"))],
      ["SETTINGS", "", () => app.goto(new SettingsScene(app, this))],
    ];
    items.forEach(([lab, sub, act], i) => {
      const r: Rect = { x: W / 2 - (sw * 3 + 24) / 2 + i * (sw + 12), y, w: sw, h: 66 };
      if (button(d, this.inp, L.OVER, r, lab, { size: 18, sub }, this.t)) {
        this.audio.play("ui_select");
        act();
      }
    });
    const y2 = y + 80;
    const items2: [string, () => void][] = [["HOW TO PLAY", () => app.goto(new HowToScene(app))], ["CREDITS", () => app.goto(new CreditsScene(app))]];
    items2.forEach(([lab, act], i) => {
      const r: Rect = { x: W / 2 - 260 + i * 270, y: y2, w: 250, h: 52 };
      if (button(d, this.inp, L.OVER, r, lab, { size: 16 }, this.t)) {
        this.audio.play("ui_select");
        act();
      }
    });
    // daily gift
    if (save.giftAvailable()) {
      const gx = W - 80;
      const gy = top + 70;
      const bob = Math.sin(this.t * 3) * 5;
      d.glow(L.OVER, gx, gy + bob, 60, GOLD, 0.4 + 0.2 * Math.sin(this.t * 5));
      d.tex(L.OVER, "gift_red", gx, gy + bob, 0.7, Math.sin(this.t * 4) * 0.12);
      d.text(L.OVER, "DAILY GIFT", gx, gy + 50, 12, GOLD, 0.5, 0.5, 1, "narrow");
      const r = { x: gx - 55, y: gy - 50, w: 110, h: 110 };
      if (this.inp.tappedIn(r) || this.inp.hit("KeyG")) {
        this.audio.play("gift");
        app.goto(new GiftScene(app));
      }
    } else if (save.data.gift.pending) {
      const g = GIFTS.find((x) => x.id === save.data.gift.pending);
      if (g) d.text(L.OVER, `READY: ${g.name}`, W - 24, top + 30, 12, GOLD, 1, 0.5, 1, "narrow");
    }
    d.text(L.OVER, platform.available ? "RUN.world" : "", 24, H - app.insets.bottom - 18, 11, DIM, 0, 0.5, 1, "narrow");
    const nx = save.nextUnlock();
    const fy = H - app.insets.bottom - 44;
    if (nx) {
      d.text(L.OVER, `FLIGHT POINTS ${save.data.flight.points}   -   NEXT SHIP: ${nx.name} AT ${nx.need}`, W / 2, fy - 14, 12, [255, 200, 140], 0.5, 0.5, 1, "narrow");
      bar(d, L.OVER, { x: W / 2 - 160, y: fy, w: 320, h: 6 }, save.data.flight.points / nx.need, [255, 170, 90]);
    } else d.text(L.OVER, "ALL SHIPS UNLOCKED  -  HELIX ZERO IS YOURS", W / 2, fy - 8, 12, GOLD, 0.5, 0.5, 1, "narrow");
  }
  drawHero(d: Draw, x: number, y: number): void {
    const ship = SHIPS[save.data.lastShip] ?? SHIPS.vanguard;
    const names = ["fighter", "strike", "bulwark", "titan"];
    const lay = LAYOUT[names[this.pose]];
    const k = Math.min(1, this.poseT * 4);
    const prev = LAYOUT[names[(this.pose + 3) % 4]];
    const titan = this.pose === 3;
    const g = titan ? 1 + 0.45 * k : this.pose === 0 ? 1 + 0.45 * (1 - k) : 1;
    const col = titan ? ([255, 120, 255] as RGB) : SHIP_MODES[names[this.pose]].color;
    d.glow(L.OVER, x, y, 90 * g, col, 0.35);
    const fl = `effects/fire${[11, 14, 15, 14][Math.floor(this.t * 24) % 4]}`;
    for (const ex of [-11, 11]) d.imgS(L.OVER, fl, x + ex * g, y + 30 * g, 1, 1.2, 0);
    for (const name of ship.mecha ? [] : ["armL", "armR", "gunL", "gunR", "wingL", "wingR"]) {
      const a = prev[name];
      const b = lay[name];
      const px = a[0] + (b[0] - a[0]) * k;
      const py = a[1] + (b[1] - a[1]) * k;
      const pa = (a[2] + (b[2] - a[2]) * k) * (Math.PI / 180);
      const al = a[3] + (b[3] - a[3]) * k;
      if (al < 0.05) continue;
      if (name.startsWith("arm")) d.img(L.OVER, "bosses/parts/spaceParts_046", x + px * 1.4, y + py * 1.4, 0.34 * g, pa, al, 0xd0d6ff);
      else if (name.startsWith("gun")) d.img(L.OVER, "bosses/parts/spaceParts_043", x + px * 1.4, y + py * 1.4, 0.38 * g, pa, al);
      else d.imgS(L.OVER, ship.wing, x + px * 1.4, y + py * 1.4, 0.34 * g, 0.34 * g, pa, 1, hex(ship.wingTint), 0, "atlas", name === "wingR");
    }
    d.img(L.OVER, ship.sprite, x, y, (ship.mecha ? 0.55 : 0.95) * g);
    d.text(L.OVER, titan ? "VANGUARD TITAN" : SHIP_MODES[names[this.pose]].name, x, y + 86, 14, col, 0.5, 0.5, 0.9, "narrow");
  }
}

// ===============================================================================================
class GiftScene extends Scene {
  opened = false;
  newShips: string[] = [];
  gift = GIFTS[0];
  constructor(app: App) {
    super(app);
    rng.seed(daySeed() ^ 0x5bd1e995);
    this.gift = rng.pick(GIFTS);
  }
  open(): void {
    if (this.opened) return;
    this.opened = true;
    this.t = 0;
    const g = save.data.gift;
    const today = todayKey();
    const y = todayKey(new Date(Date.now() - 86400000));
    g.streak = g.last === y ? g.streak + 1 : 1;
    g.last = today;
    g.total++;
    g.pending = this.gift.id;
    save.touch();
    this.newShips = save.addFlightPoints(1);
    this.audio.play("powerup");
    this.audio.play("voice_powerup");
    platform.haptic("success");
    platform.event("daily_gift_opened", { streak: g.streak });
  }
  draw(d: Draw): void {
    backdrop(this.app, d, this.app.scene.game.loop.delta / 1000, 0.5);
    header(d, L.OVER, "DAILY GIFT", this.opened ? `DAY ${save.data.gift.streak} STREAK` : "A NEW PRESENT EVERY DAY", this.app.insets.top + 120, GOLD);
    const cx = W / 2;
    const cy = H * 0.45;
    if (!this.opened) {
      const wob = Math.sin(this.t * 10) * 0.08 * (1 + Math.sin(this.t * 2));
      d.glow(L.OVER, cx, cy, 200, GOLD, 0.35 + 0.15 * Math.sin(this.t * 4));
      d.tex(L.OVER, "gift_red", cx, cy, 2.4, wob);
      d.text(L.OVER, "TAP TO OPEN", cx, cy + 170, 24, WHITE, 0.5, 0.5, 0.6 + 0.4 * Math.sin(this.t * 4), "ui");
      if (this.inp.anyTap() || this.inp.pressedConfirm()) this.open();
    } else {
      const k = Math.min(1, this.t * 2);
      if (this.t < 0.1) this.app.bg.boost = 1;
      d.glow(L.OVER, cx, cy, 260 * k, GOLD, 0.5);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 + this.t;
        d.line(L.OVER, cx, cy, cx + Math.cos(a) * 300 * k, cy + Math.sin(a) * 300 * k, 3, GOLD, 0.25, true);
      }
      d.img(L.OVER, this.gift.icon, cx, cy, 3 * k);
      d.glowText(L.OVER, this.gift.name, cx, cy + 140, 34, GOLD, 0.5, 0.5, k, "title");
      d.text(L.OVER, this.gift.desc, cx, cy + 190, 17, [220, 230, 250], 0.5, 0.5, k, "narrow");
      d.text(L.OVER, "+1 FLIGHT POINT   -   Come back tomorrow for another gift!", cx, cy + 236, 14, GREY, 0.5, 0.5, k, "narrow");
      this.newShips.forEach((n, i) => d.glowText(L.OVER, `NEW SHIP UNLOCKED: ${n}`, cx, cy + 280 + i * 34, 20, GOLD, 0.5, 0.5, k, "ui"));
      const r = { x: W / 2 - 220, y: H * 0.78, w: 440, h: 80 };
      if (button(d, this.inp, L.OVER, r, "PLAY WHITEOUT", { primary: true, color: ICE }, this.t)) {
        this.audio.play("ui_select");
        this.app.goto(new ShipScene(this.app, "whiteout"));
      }
    }
    backButton(this, d, () => this.app.goto(new TitleScene(this.app)));
  }
}

// ===============================================================================================
class ModeScene extends Scene {
  index = 0;
  update(dt: number): void {
    super.update(dt);
    const n = MODE_ORDER.length;
    if (this.inp.navDown()) this.index = (this.index + 1) % n;
    if (this.inp.navUp()) this.index = (this.index - 1 + n) % n;
  }
  draw(d: Draw): void {
    backdrop(this.app, d, this.app.scene.game.loop.delta / 1000, 0.45);
    header(d, L.OVER, "SELECT MODE", "Choose your mission", this.app.insets.top + 120);
    const h = 150;
    MODE_ORDER.forEach((key, i) => {
      const m = MODES[key];
      const r: Rect = { x: 50, y: this.app.insets.top + 210 + i * (h + 16), w: W - 100, h };
      const focus = i === this.index && !this.inp.touchMode;
      const best = save.best(key);
      if (button(d, this.inp, L.OVER, r, "", { focused: focus, color: m.color }, this.t)) {
        this.audio.play("ui_select");
        this.app.goto(new ShipScene(this.app, key));
      }
      const fw = Math.max(this.app.d.scene.textures.getFrame("atlas", m.icon)?.width ?? 100, 1);
      d.img(L.OVER, m.icon, r.x + 75, r.y + h / 2, 100 / fw);
      d.text(L.OVER, m.name, r.x + 150, r.y + 32, 26, m.color, 0, 0.5, 1, "ui");
      wrap(d, m.desc, r.w - 180, 14, "narrow").forEach((ln, j) => d.text(L.OVER, ln, r.x + 150, r.y + 66 + j * 20, 14, [200, 210, 235], 0, 0.5, 1, "narrow"));
      if (best) d.text(L.OVER, `BEST ${best.toLocaleString("en-US")}`, r.x + r.w - 20, r.y + 30, 13, GOLD, 1, 0.5, 1, "narrow");
    });
    backButton(this, d, () => this.app.goto(new TitleScene(this.app)));
  }
}

// ===============================================================================================
class ShipScene extends Scene {
  index: number;
  constructor(app: App, public mode: string) {
    super(app);
    this.index = Math.max(0, SHIP_ORDER.indexOf(save.data.lastShip));
  }
  update(dt: number): void {
    super.update(dt);
    const n = SHIP_ORDER.length;
    if (this.inp.navRight()) this.index = (this.index + 1) % n;
    if (this.inp.navLeft()) this.index = (this.index - 1 + n) % n;
    if (this.inp.navDown()) this.index = (this.index + 3) % n;
    if (this.inp.navUp()) this.index = (this.index - 3 + n) % n;
  }
  trialAvailable(key: string): boolean {
    return key === "zero" && !save.shipUnlocked(key) && save.data.flight.trial !== todayKey();
  }
  draw(d: Draw): void {
    backdrop(this.app, d, this.app.scene.game.loop.delta / 1000, 0.45);
    const m = MODES[this.mode];
    header(d, L.OVER, "HANGAR", `${m.name}   -   FLIGHT POINTS ${save.data.flight.points}`, this.app.insets.top + 110, m.color);
    const top = this.app.insets.top + 180;
    const tw = (W - 60) / 3;
    const th = 150;
    SHIP_ORDER.forEach((key, i) => {
      const s = SHIPS[key];
      const r: Rect = { x: 30 + (i % 3) * tw + 4, y: top + Math.floor(i / 3) * (th + 10), w: tw - 8, h: th };
      const sel = i === this.index;
      const open = save.shipUnlocked(key);
      if (button(d, this.inp, L.OVER, r, "", { focused: sel, color: open ? s.color : DIM }, this.t)) {
        if (this.index === i && this.inp.touchMode && (open || this.trialAvailable(key))) this.launch();
        this.index = i;
        this.audio.play("ui_move");
      }
      const bob = sel ? Math.sin(this.t * 2) * 5 : 0;
      const cx = r.x + r.w / 2;
      d.glow(L.OVER, cx, r.y + 62 + bob, 50, s.color, sel ? 0.4 : 0.12);
      const sc = key === "zero" ? 0.5 : 0.75;
      if (open) d.img(L.OVER, s.sprite, cx, r.y + 62 + bob, sc);
      else d.flash(L.OVER, s.sprite, cx, r.y + 62 + bob, sc, 0, 0.85, 0x1a1e2e);
      d.text(L.OVER, s.name, cx, r.y + 122, 14, open ? (sel ? s.color : WHITE) : GREY, 0.5, 0.5, 1, "ui");
      if (!open) d.text(L.OVER, `LOCKED  ${save.data.flight.points}/${s.unlock}`, cx, r.y + 140, 11, GREY, 0.5, 0.5, 1, "narrow");
      if (key === "zero") d.text(L.OVER, "MECHA", r.x + r.w - 10, r.y + 14, 11, [255, 90, 110], 1, 0.5, 1, "narrow");
    });
    // detail panel
    const key = SHIP_ORDER[this.index];
    const s = SHIPS[key];
    const open = save.shipUnlocked(key);
    const py = top + 3 * (th + 10) + 6;
    const pr: Rect = { x: 30, y: py, w: W - 60, h: 250 };
    panel(d, L.OVER, pr, open ? s.color : DIM, 0.8);
    d.text(L.OVER, s.name, pr.x + 24, pr.y + 30, 24, s.color, 0, 0.5, 1, "ui");
    d.text(L.OVER, s.desc, pr.x + 24, pr.y + 60, 14, [200, 210, 235], 0, 0.5, 1, "narrow");
    wrap(d, `PASSIVE: ${s.passive}`, pr.w - 48, 14, "narrow").forEach((ln, j) => d.text(L.OVER, ln, pr.x + 24, pr.y + 88 + j * 18, 14, GOLD, 0, 0.5, 1, "narrow"));
    if (s.pierces) d.text(L.OVER, `PIERCES THE WARD OF: ${s.pierces}`, pr.x + 24, pr.y + 130, 13, AURORA, 0, 0.5, 1, "narrow");
    const stats: [string, number][] = [["SPEED", s.speed / 500], ["HULL", s.hull / 170], ["SHIELD", s.shield / 170], ["DASH", 0.6 / s.dashCd]];
    stats.forEach(([n, v], j) => {
      const sx = pr.x + 24 + (j % 2) * ((pr.w - 48) / 2);
      const sy = pr.y + 160 + Math.floor(j / 2) * 28;
      d.text(L.OVER, n, sx, sy, 11, GREY, 0, 0.5, 1, "narrow");
      bar(d, L.OVER, { x: sx + 64, y: sy - 5, w: (pr.w - 48) / 2 - 84, h: 10 }, v, s.color);
    });
    if (!open) {
      const left = s.unlock - save.data.flight.points;
      d.text(L.OVER, `UNLOCK: ${left} MORE FLIGHT POINT${left > 1 ? "S" : ""}  -  PLAY DAILY (RUN +1, DAILY STORM +1, GIFT +1)`, W / 2, pr.y + pr.h - 22, 11, [255, 200, 140], 0.5, 0.5, 1, "narrow");
    }
    const lr: Rect = { x: W / 2 - 230, y: py + pr.h + 16, w: 460, h: 80 };
    const trial = this.trialAvailable(key);
    const label = open ? "LAUNCH" : trial ? "DAILY TRIAL FLIGHT" : "LOCKED";
    if (button(d, this.inp, L.OVER, lr, label, { primary: open || trial, color: open ? m.color : trial ? [255, 90, 110] : DIM, size: 26, disabled: !open && !trial, sub: trial ? "TRY HELIX ZERO ONCE TODAY" : undefined }, this.t) || (this.inp.pressedConfirm() && !this.inp.touchMode && (open || trial))) this.launch();
    backButton(this, d, () => this.app.goto(new TitleScene(this.app)));
  }
  launch(): void {
    const key = SHIP_ORDER[this.index];
    if (!save.shipUnlocked(key)) {
      if (!this.trialAvailable(key)) {
        this.audio.play("ui_error");
        return;
      }
      save.data.flight.trial = todayKey();
      save.touch();
    }
    this.audio.play("ui_select");
    this.app.start(this.mode, key);
  }
}

// ===============================================================================================
const TUTORIAL: [number, number, string, string][] = [
  // start, end, touch text, keyboard text
  [1.5, 5.5, "DRAG ANYWHERE TO FLY  -  YOU FIRE AUTOMATICALLY", "WASD / ARROWS TO FLY  -  FIRING IS AUTOMATIC"],
  [6, 10, "SHOOT THE SNOW CACHES  -  EACH HIDES A SURPRISE", "SHOOT THE SNOW CACHES  -  EACH HIDES A SURPRISE"],
  [10.5, 14.5, "TAP MODE TO TRANSFORM YOUR SHIP", "PRESS C TO TRANSFORM  -  SHIFT TO DASH"],
  [15, 19, "FILL OVERDRIVE, THEN TAP IT TO BECOME THE TITAN", "FILL OVERDRIVE, THEN PRESS V TO BECOME THE TITAN"],
];

export class PlayScene extends Scene {
  world: World;
  hud = new HUD();
  gin = new GameInput();
  bot: Bot | null;
  paused = false;
  pauseMenu: Menu | null = null;
  ended = false;
  perkIndex = 0;
  constructor(app: App, public mode: string, public ship: string) {
    super(app);
    rng.seed(mode === "daily" ? daySeed() : (Date.now() ^ (Math.random() * 1e9)) >>> 0);
    app.bg.whiteout = 0;
    this.world = new World(app.scene, app.audio, app.bg, mode, ship, app.inp.touchMode || app.params.bot);
    this.bot = app.params.bot ? new Bot() : null;
    this.applyGift();
    const w = this.world;
    if (app.params.god) w.player.lives = 99;
    if (app.params.stage) {
      w.director.stageI = app.params.stage - 1;
      w.director.state = "clear";
      w.director.timer = 0;
    }
    save.data.stats.runs++;
    if (mode === "daily") {
      if (save.data.daily.day !== todayKey()) save.data.daily = { day: todayKey(), best: 0, tries: 0 };
      save.data.daily.tries++;
    }
    save.touch();
    platform.event("run_start", { mode, ship });
    (window as unknown as { __helix: unknown }).__helix = this;
  }
  applyGift(): void {
    const g = save.data.gift.pending;
    if (!g || this.app.params.bot) return;
    const p = this.world.player;
    if (g === "weapon2") p.weapons[p.weapon] = 2;
    else if (g === "bombs") p.bombs += 2;
    else if (g === "od") p.tf.meter = 60;
    else if (g === "shield") {
      p.maxShield += 40;
      p.shield = p.maxShield;
    } else if (g === "form") p.addForm(rng.pick(Object.keys(FORMS)));
    const gift = GIFTS.find((x) => x.id === g);
    if (gift) this.world.fx.text(W / 2, H * 0.6, `GIFT: ${gift.name}`, GOLD, 22, 3, -20);
    save.data.gift.pending = "";
    save.touch();
  }
  pause(): void {
    if (this.paused || this.world.result || this.app.params.bot) return;
    this.paused = true;
    this.audio.play("ui_select");
    this.audio.pauseAll(true);
    this.pauseMenu = new Menu([
      { label: "RESUME", primary: true, action: () => this.resume() },
      { label: "RESTART", action: () => this.app.start(this.mode, this.ship) },
      { label: "SETTINGS", action: () => this.app.goto(new SettingsScene(this.app, this)) },
      { label: "QUIT TO MENU", action: () => this.app.goto(new TitleScene(this.app)) },
    ], W / 2, H * 0.4, 480, 76, 14);
  }
  resume(): void {
    this.paused = false;
    this.audio.pauseAll(false);
  }
  update(dt: number): void {
    super.update(dt);
    const w = this.world;
    const inp = this.inp;
    if (this.paused) {
      if (inp.back() || inp.hit("KeyP")) this.resume();
      else this.pauseMenu?.update(inp, this.audio);
      return;
    }
    if (inp.back() || inp.hit("KeyP") || inp.btnPressed.has("pause")) {
      this.pause();
      return;
    }
    if (w.perkOffer) {
      this.updatePerks();
      w.fx.update(dt * 0.2);
      w.bg.update(dt * 0.2);
      return;
    }
    const steps = this.app.params.speed > 1 ? this.app.params.speed : 1;
    for (let i = 0; i < steps; i++) {
      if (this.bot) {
        this.bot.think(w, this.gin);
        if (this.app.params.god) {
          w.player.hull = Math.max(w.player.hull, w.player.maxHull * 0.3);
          w.player.lives = Math.max(w.player.lives, 3);
        }
      } else inp.gameplay(this.gin, w.player.x, w.player.y, save.data.settings.touchOffset);
      w.update(dt, this.gin);
      if (w.perkOffer) break;
    }
    if (!save.data.tutorial && w.director.waveNo >= 2) {
      save.data.tutorial = true;
      save.touch();
    }
    if (w.result && w.resultDelay <= 0 && !this.ended) {
      this.ended = true;
      this.app.goto(new ResultsScene(this.app, this));
    }
  }
  updatePerks(): void {
    const w = this.world;
    const n = w.perkOffer!.length;
    if (this.bot) {
      w.choosePerk(Math.floor(Math.random() * n));
      return;
    }
    if (this.inp.navDown()) this.perkIndex = (this.perkIndex + 1) % n;
    if (this.inp.navUp()) this.perkIndex = (this.perkIndex - 1 + n) % n;
    for (let i = 0; i < n; i++) if (this.inp.hit(`Digit${i + 1}`)) w.choosePerk(i);
    if (w.perkOffer && this.inp.pressedConfirm() && !this.inp.touchMode) w.choosePerk(this.perkIndex);
  }
  draw(d: Draw): void {
    const w = this.world;
    w.draw(d);
    this.hud.draw(d, w, this.inp, this.paused ? 0 : this.app.scene.game.loop.delta / 1000, this.app.insets, save.data.settings.showFps ? this.app.fps : null);
    if (!save.data.tutorial && w.mode !== "bossrush") this.drawTutorial(d);
    if (w.perkOffer) this.drawPerks(d);
    if (this.paused) {
      d.fullscreen(L.OVER, [2, 4, 12], 0.78);
      header(d, L.OVERTOP, "PAUSED", `${MODES[this.mode].name}  -  ${w.director.label}`, H * 0.24);
      this.pauseMenu?.draw(d, this.inp, this.audio, L.OVERTOP, this.t);
      this.drawFormsSummary(d, H * 0.4 + 4 * 90 + 20);
    }
  }
  drawTutorial(d: Draw): void {
    const t = this.world.playTime;
    for (const [a, b, touch, key] of TUTORIAL) {
      if (t < a || t > b) continue;
      const k = Math.min(1, (t - a) * 3, (b - t) * 3);
      const s = this.inp.touchMode ? touch : key;
      const y = H * 0.6;
      panel(d, L.HUDTOP, { x: 40, y: y - 34, w: W - 80, h: 68 }, ICE, 0.75 * k, 2, true);
      wrap(d, s, W - 120, 17, "ui").forEach((ln, i, arr) => d.text(L.HUDTOP, ln, W / 2, y + (i - (arr.length - 1) / 2) * 22, 17, WHITE, 0.5, 0.5, k, "ui"));
    }
  }
  drawPerks(d: Draw): void {
    const w = this.world;
    const offer = w.perkOffer!;
    d.fullscreen(L.OVER, [2, 4, 14], 0.72);
    header(d, L.OVERTOP, "UPGRADE", "Choose one. It lasts for the rest of the run.", H * 0.2, GOLD);
    const h = 150;
    offer.forEach((k, i) => {
      const r: Rect = { x: 50, y: H * 0.3 + i * (h + 18), w: W - 100, h };
      const pop = Math.min(1, this.t * 3 - i * 0.2);
      if (pop <= 0) return;
      const focus = i === this.perkIndex && !this.inp.touchMode;
      if (button(d, this.inp, L.OVERTOP, r, "", { focused: focus, color: k.color }, this.t)) w.choosePerk(i);
      d.glow(L.OVERTOP, r.x + 70, r.y + h / 2, 50, k.color, 0.4);
      const fw = Math.max(1, this.app.scene.textures.getFrame("atlas", k.icon)?.width ?? 40);
      d.img(L.OVERTOP, k.icon, r.x + 70, r.y + h / 2, 56 / fw);
      d.text(L.OVERTOP, k.name, r.x + 140, r.y + 50, 24, k.color, 0, 0.5, 1, "ui");
      d.text(L.OVERTOP, k.desc, r.x + 140, r.y + 90, 16, [210, 220, 240], 0, 0.5, 1, "narrow");
      const taken = w.perksTaken[k.id] ?? 0;
      if (taken) d.text(L.OVERTOP, `OWNED x${taken}`, r.x + r.w - 18, r.y + 24, 12, GREY, 1, 0.5, 1, "narrow");
      if (!this.inp.touchMode) d.text(L.OVERTOP, `${i + 1}`, r.x + r.w - 24, r.y + h - 26, 18, DIM, 1, 0.5, 1, "title");
    });
  }
  drawFormsSummary(d: Draw, y: number): void {
    const forms = Object.values(this.world.player.forms);
    if (!forms.length) return;
    d.text(L.OVERTOP, "STOLEN FORMS", W / 2, y, 14, GREY, 0.5, 0.5, 1, "narrow");
    forms.forEach((f, i) => {
      const yy = y + 26 + i * 40;
      d.text(L.OVERTOP, `${f.name}  LV${f.level}`, 80, yy, 15, f.color, 0, 0.5, 1, "ui");
      d.text(L.OVERTOP, `${f.strikeNote}  |  ${f.bulwarkNote}`, 80, yy + 18, 11, [170, 185, 215], 0, 0.5, 1, "narrow");
    });
  }
}

// ===============================================================================================
class ResultsScene extends Scene {
  rank: number;
  globalRank: number | null = null;
  submitted = false;
  shared = false;
  reached: string;
  flightMsgs: string[] = [];
  unlocked: string[] = [];
  constructor(app: App, public play: PlayScene) {
    super(app);
    const w = play.world;
    // Flight Points for playing daily -> unlock ships
    const fl = save.data.flight;
    const today = todayKey();
    let pts = 0;
    if (!fl.days.includes(today)) {
      fl.days.push(today);
      pts++;
      this.flightMsgs.push("+1 FLIGHT POINT  (TODAY'S FIRST FLIGHT)");
    }
    if (play.mode === "daily" && !fl.storms.includes(today)) {
      fl.storms.push(today);
      pts++;
      this.flightMsgs.push("+1 FLIGHT POINT  (DAILY STORM FLOWN)");
    }
    if (pts && !app.params.bot) this.unlocked = save.addFlightPoints(pts);
    if (this.unlocked.length) app.audio.play("voice_levelup");
    this.reached = w.result === "victory" ? "VICTORY" : w.director.label || "-";
    this.rank = save.submit(play.mode, { score: w.score, ship: play.ship, reached: this.reached, date: todayKey() });
    const st = save.data.stats;
    st.kills += w.kills;
    st.bosses += w.bossesKilled;
    st.titans += w.stats.titans;
    if (play.mode === "daily") save.data.daily.best = Math.max(save.data.daily.best, w.score);
    save.touch();
    void save.flush();
    if (w.score > 0 && !app.params.bot) {
      void platform.submitScore(play.mode, w.score, Math.max(10, w.playTime), { ship: play.ship, reached: this.reached, forms: Object.keys(w.player.forms).length }).then((r) => {
        this.globalRank = r;
        this.submitted = true;
      });
    }
    if (this.rank === 1 && w.score > 0) app.audio.play("voice_highscore");
    platform.event("run_end", { mode: play.mode, score: w.score, result: w.result, time: Math.round(w.playTime) });
  }
  draw(d: Draw): void {
    const w = this.play.world;
    backdrop(this.app, d, this.app.scene.game.loop.delta / 1000, 0.5);
    const victory = w.result === "victory";
    header(d, L.OVER, victory ? "VICTORY" : "GAME OVER", victory ? "THE STORM IS CLEARED" : "YOUR SHIP WAS LOST IN THE SNOW", this.app.insets.top + 110, victory ? GOLD : [255, 90, 110]);
    const r: Rect = { x: 40, y: this.app.insets.top + 190, w: W - 80, h: 470 };
    panel(d, L.OVER, r, victory ? GOLD : CYAN, 0.8);
    d.text(L.OVER, "SCORE", W / 2, r.y + 34, 14, GREY, 0.5, 0.5, 1, "narrow");
    d.glowText(L.OVER, w.score.toLocaleString("en-US"), W / 2, r.y + 80, 52, WHITE, 0.5, 0.5, 1, "title");
    const rankS = this.globalRank ? `GLOBAL RANK #${this.globalRank}` : this.rank === 1 ? "NEW PERSONAL BEST!" : this.rank ? `#${this.rank} OF YOUR RUNS` : "";
    d.text(L.OVER, rankS, W / 2, r.y + 126, 18, this.rank === 1 || this.globalRank ? GOLD : CYAN, 0.5, 0.5, 1, "ui");
    const rows: [string, string][] = [
      ["REACHED", this.reached],
      ["ENEMIES DESTROYED", String(w.kills)],
      ["BOSSES DEFEATED", String(w.bossesKilled)],
      ["MAX CHAIN", String(w.maxCombo)],
      ["SNOW SURPRISES", String(w.stats.surprises)],
      ["FORMS STOLEN", String(Object.keys(w.player.forms).length)],
      ["TITAN TRANSFORMS", String(w.stats.titans)],
      ["TIME", `${Math.floor(w.playTime / 60)}:${Math.floor(w.playTime % 60).toString().padStart(2, "0")}`],
    ];
    rows.forEach(([a, b], i) => {
      const y = r.y + 170 + i * 30;
      d.text(L.OVER, a, r.x + 40, y, 15, [170, 185, 215], 0, 0.5, 1, "narrow");
      d.text(L.OVER, b, r.x + r.w - 40, y, 17, WHITE, 1, 0.5, 1, "ui");
    });
    if (w.stats.newCodex.length)
      d.text(L.OVER, `NEW IN CODEX: ${w.stats.newCodex.length}  (${codexFound()}/${CODEX.length})`, W / 2, r.y + r.h - 30, 16, AURORA, 0.5, 0.5, 1, "ui");
    if (w.stats.grades.length) {
      const gs = w.stats.grades.slice(-9);
      const gw = (r.w - 40) / Math.max(gs.length, 1);
      gs.forEach(([name, g], i) => {
        const gx = r.x + 20 + gw * (i + 0.5);
        const gc: RGB = g === "S" ? GOLD : g === "A" ? [120, 255, 170] : g === "B" ? CYAN : [200, 200, 220];
        d.text(L.OVER, g, gx, r.y + r.h + 8, 22, gc, 0.5, 0, 1, "title");
        d.text(L.OVER, name.split(" ")[0].slice(0, 8), gx, r.y + r.h + 36, 9, GREY, 0.5, 0, 1, "narrow");
      });
    }
    let by = r.y + r.h + (w.stats.grades.length ? 64 : 24);
    for (const msg of this.flightMsgs) {
      d.text(L.OVER, msg, W / 2, by, 13, [255, 200, 140], 0.5, 0.5, 1, "narrow");
      by += 20;
    }
    for (const n of this.unlocked) {
      d.glowText(L.OVER, `NEW SHIP UNLOCKED: ${n}`, W / 2, by + 10, 20, GOLD, 0.5, 0.5, 0.75 + 0.25 * Math.sin(this.t * 6), "ui");
      by += 34;
    }
    if (this.flightMsgs.length || this.unlocked.length) by += 8;
    const bw = (W - 100) / 2;
    if (button(d, this.inp, L.OVER, { x: 40, y: by, w: bw, h: 78 }, "PLAY AGAIN", { primary: true, color: ICE }, this.t) || this.inp.pressedConfirm()) {
      this.audio.play("ui_select");
      this.app.start(this.play.mode, this.play.ship);
    }
    if (button(d, this.inp, L.OVER, { x: 60 + bw, y: by, w: bw, h: 78 }, this.shared ? "SHARED!" : "SHARE", { color: GOLD, sub: "CHALLENGE FRIENDS" }, this.t)) {
      this.audio.play("ui_select");
      void platform.share("HELIX VANGUARD: WHITEOUT", `I scored ${w.score.toLocaleString("en-US")} in ${MODES[this.play.mode].name}. Can you beat me?`, { mode: this.play.mode, score: String(w.score) })
        .then((ok) => (this.shared = ok));
      platform.event("share_clicked", { mode: this.play.mode });
    }
    const y2 = by + 92;
    if (button(d, this.inp, L.OVER, { x: 40, y: y2, w: bw, h: 60 }, "LEADERBOARD", { size: 18 }, this.t)) this.app.goto(new LeaderboardScene(this.app, this.play.mode));
    if (button(d, this.inp, L.OVER, { x: 60 + bw, y: y2, w: bw, h: 60 }, "MAIN MENU", { size: 18 }, this.t) || this.backPressed()) {
      this.audio.play("ui_back");
      this.app.goto(new TitleScene(this.app));
    }
  }
}

// ===============================================================================================
class CodexScene extends Scene {
  sel = -1;
  tab = 0;
  draw(d: Draw): void {
    backdrop(this.app, d, this.app.scene.game.loop.delta / 1000, 0.55);
    const tabs = ["SURPRISES", "BOSSES"];
    tabs.forEach((t, i) => {
      const r = { x: W - 300 + i * 140, y: this.app.insets.top + 16, w: 132, h: 52 };
      if (button(d, this.inp, L.OVER, r, t, { size: 14, focused: i === this.tab, color: i ? GOLD : ICE }, this.t) && this.tab !== i) {
        this.tab = i;
        this.sel = -1;
        this.audio.play("ui_move");
      }
    });
    if (this.inp.navLeft() || this.inp.navRight()) this.tab = 1 - this.tab;
    if (this.tab === 1) {
      (this as unknown as CodexBossView).drawBosses(d);
      backButton(this, d, () => this.app.goto(new TitleScene(this.app)));
      return;
    }
    const found = codexFound();
    header(d, L.OVER, "SNOW CODEX", `${found} / ${CODEX.length} SURPRISES FOUND`, this.app.insets.top + 120, ICE);
    bar(d, L.OVER, { x: 120, y: this.app.insets.top + 186, w: W - 240, h: 10 }, found / CODEX.length, ICE);
    const cols = 4;
    const cw = (W - 80) / cols;
    const ch = 118;
    const y0 = this.app.insets.top + 214;
    CODEX.forEach((c, i) => {
      const x = 40 + (i % cols) * cw;
      const y = y0 + Math.floor(i / cols) * (ch + 8);
      const got = save.data.codex[c.id] ?? 0;
      const col = KIND_COLOR[c.kind];
      const r = { x: x + 4, y, w: cw - 8, h: ch };
      panel(d, L.OVER, r, got ? col : DIM, got ? 0.75 : 0.5, got ? 2 : 1, i === this.sel);
      if (got) {
        d.glow(L.OVER, r.x + r.w / 2, r.y + 40, 30, col, 0.35);
        d.text(L.OVER, c.kind === "gift" ? "★" : c.kind === "monster" ? "!" : c.kind === "secret" ? "?" : "~", r.x + r.w / 2, r.y + 40, 30, col, 0.5, 0.5, 1, "title");
        wrap(d, c.name, r.w - 12, 12, "narrow").slice(0, 2).forEach((ln, j) => d.text(L.OVER, ln, r.x + r.w / 2, r.y + 78 + j * 15, 12, WHITE, 0.5, 0.5, 1, "narrow"));
        if (got > 1) d.text(L.OVER, `x${got}`, r.x + r.w - 8, r.y + 12, 11, GREY, 1, 0.5, 1, "narrow");
      } else {
        d.text(L.OVER, "?", r.x + r.w / 2, r.y + 44, 34, DIM, 0.5, 0.5, 1, "title");
        d.text(L.OVER, c.kind.toUpperCase(), r.x + r.w / 2, r.y + 88, 11, [col[0] * 0.6, col[1] * 0.6, col[2] * 0.6], 0.5, 0.5, 1, "narrow");
      }
      if (this.inp.tappedIn(r)) this.sel = i;
    });
    if (this.sel >= 0) {
      const c = CODEX[this.sel];
      const got = save.data.codex[c.id];
      const r = { x: 40, y: H - this.app.insets.bottom - 150, w: W - 80, h: 120 };
      panel(d, L.OVERTOP, r, KIND_COLOR[c.kind], 0.92);
      d.text(L.OVERTOP, got ? c.name : "UNDISCOVERED", r.x + 24, r.y + 30, 20, KIND_COLOR[c.kind], 0, 0.5, 1, "ui");
      d.text(L.OVERTOP, c.kind.toUpperCase(), r.x + r.w - 24, r.y + 30, 13, GREY, 1, 0.5, 1, "narrow");
      wrap(d, got ? c.desc : "Shoot open snow caches in WHITEOUT to discover it.", r.w - 48, 15, "narrow").forEach((ln, j) => d.text(L.OVERTOP, ln, r.x + 24, r.y + 66 + j * 20, 15, [210, 220, 240], 0, 0.5, 1, "narrow"));
    }
    backButton(this, d, () => this.app.goto(new TitleScene(this.app)));
  }
}

// ===============================================================================================
interface CodexBossView {
  drawBosses(d: Draw): void;
}
(CodexScene.prototype as unknown as CodexBossView).drawBosses = function (this: CodexScene, d: Draw): void {
  const names = Object.keys(BOSS_SKILLS);
  const grades = save.data.grades;
  const done = names.filter((n) => grades[n]).length;
  const sCount = names.filter((n) => grades[n] === "S").length;
  header(d, L.OVER, "BOSS RECORDS", `${done} / ${names.length} DEFEATED   -   ${sCount} S GRADES`, this.app.insets.top + 120, GOLD);
  const top = this.app.insets.top + 200;
  const rh = Math.min(58, (H - top - this.app.insets.bottom - 40) / names.length);
  names.forEach((n, i) => {
    const y = top + i * rh;
    const g = grades[n];
    const [kind, skill] = BOSS_SKILLS[n];
    const gc: RGB = g === "S" ? GOLD : g === "A" ? [120, 255, 170] : g === "B" ? CYAN : g ? [200, 200, 220] : DIM;
    panel(d, L.OVER, { x: 30, y, w: W - 60, h: rh - 6 }, g ? gc : DIM, 0.6, 1, false);
    d.text(L.OVER, g ?? "-", 64, y + (rh - 6) / 2, 24, gc, 0.5, 0.5, 1, "title");
    d.text(L.OVER, g ? n : "???", 100, y + (rh - 6) / 2 - 9, 16, g ? WHITE : GREY, 0, 0.5, 1, "ui");
    d.text(L.OVER, `${skill}  -  ${SKILL_HINT[kind]}`, 100, y + (rh - 6) / 2 + 12, 10, [160, 175, 205], 0, 0.5, 1, "narrow");
  });
};

class LeaderboardScene extends Scene {
  tabs = ["whiteout", "pantheon", "daily", "campaign", "survival", "bossrush"];
  tab: number;
  data: { entries: LbEntry[]; myRank: number | null } | null = null;
  loading = false;
  constructor(app: App, mode: string) {
    super(app);
    this.tab = Math.max(0, this.tabs.indexOf(mode));
    this.load();
  }
  load(): void {
    this.data = null;
    if (!platform.available) return;
    this.loading = true;
    const mode = this.tabs[this.tab];
    void platform.topScores(mode, mode === "daily" ? "daily" : "alltime", 10).then((r) => {
      this.data = r;
      this.loading = false;
    });
  }
  update(dt: number): void {
    super.update(dt);
    if (this.inp.navLeft() || this.inp.navRight()) {
      this.tab = (this.tab + (this.inp.navRight() ? 1 : -1) + this.tabs.length) % this.tabs.length;
      this.load();
    }
  }
  draw(d: Draw): void {
    backdrop(this.app, d, this.app.scene.game.loop.delta / 1000, 0.55);
    header(d, L.OVER, "LEADERBOARD", platform.available ? "GLOBAL RANKINGS" : "LOCAL SCORES (ONLINE ON RUN.world)", this.app.insets.top + 120, GOLD);
    const tw = (W - 60) / this.tabs.length;
    this.tabs.forEach((m, i) => {
      const r = { x: 30 + i * tw, y: this.app.insets.top + 190, w: tw - 6, h: 52 };
      if (button(d, this.inp, L.OVER, r, MODES[m].name.split(" ")[0], { size: 13, focused: i === this.tab, color: MODES[m].color }, this.t) && i !== this.tab) {
        this.tab = i;
        this.load();
      }
    });
    const r: Rect = { x: 30, y: this.app.insets.top + 260, w: W - 60, h: 640 };
    panel(d, L.OVER, r, MODES[this.tabs[this.tab]].color, 0.8);
    let rows: { rank: number | null; name: string; score: number; me?: boolean }[] = [];
    if (this.data) rows = this.data.entries.map((e) => ({ rank: e.rank, name: e.username, score: e.score, me: e.me }));
    else if (!platform.available) rows = (save.data.scores[this.tabs[this.tab]] ?? []).map((e, i) => ({ rank: i + 1, name: `${e.ship.toUpperCase()}  ${e.reached}`, score: e.score }));
    if (this.loading) d.text(L.OVER, "LOADING...", W / 2, r.y + r.h / 2, 20, GREY, 0.5, 0.5);
    else if (!rows.length) d.text(L.OVER, "NO SCORES YET  -  BE THE FIRST", W / 2, r.y + r.h / 2, 18, GREY, 0.5, 0.5);
    rows.slice(0, 13).forEach((e, i) => {
      const y = r.y + 40 + i * 46;
      const c: RGB = e.me ? AURORA : i === 0 ? GOLD : i < 3 ? WHITE : [190, 200, 225];
      if (e.me) d.rect(L.OVER, r.x + 10, y - 20, r.w - 20, 40, AURORA, 0.12, 6);
      d.text(L.OVER, `#${e.rank ?? "-"}`, r.x + 24, y, 18, c, 0, 0.5, 1, "ui");
      d.text(L.OVER, e.name.slice(0, 22), r.x + 110, y, 17, c, 0, 0.5, 1, "narrow");
      d.text(L.OVER, e.score.toLocaleString("en-US"), r.x + r.w - 24, y, 18, c, 1, 0.5, 1, "ui");
    });
    backButton(this, d, () => this.app.goto(new TitleScene(this.app)));
  }
}

// ===============================================================================================
class SettingsScene extends Scene {
  menu: Menu;
  constructor(app: App, public back: Scene) {
    super(app);
    const s = save.data.settings;
    const step = (k: "music" | "sfx") => (dir: number) => {
      s[k] = clamp(Math.round((s[k] + dir * 0.1) * 10) / 10, 0, 1);
      app.audio.refreshVolume();
      save.touch();
    };
    const tog = (k: "shake" | "haptics" | "autofire" | "showFps") => () => {
      s[k] = !s[k];
      save.touch();
    };
    this.menu = new Menu([
      { label: "MUSIC", kind: "slider", value: () => s.music, change: step("music"), action: () => undefined },
      { label: "SOUND FX", kind: "slider", value: () => s.sfx, change: step("sfx"), action: () => undefined },
      { label: "SCREEN SHAKE", kind: "toggle", value: () => s.shake, change: tog("shake"), action: () => undefined },
      { label: "HAPTICS", kind: "toggle", value: () => s.haptics, change: tog("haptics"), action: () => undefined },
      { label: "AUTO-FIRE (KEYBOARD)", kind: "toggle", value: () => s.autofire, change: tog("autofire"), action: () => undefined },
      { label: "DIFFICULTY", kind: "choice", value: () => s.difficulty, action: () => undefined,
        change: (dir) => {
          const i = DIFFICULTY_ORDER.indexOf(s.difficulty);
          s.difficulty = DIFFICULTY_ORDER[(i + dir + DIFFICULTY_ORDER.length) % DIFFICULTY_ORDER.length];
          save.touch();
        } },
      { label: "SHOW FPS", kind: "toggle", value: () => s.showFps, change: tog("showFps"), action: () => undefined },
    ], W / 2, app.insets.top + 220, W - 100, 72, 12);
  }
  update(dt: number): void {
    super.update(dt);
    this.menu.update(this.inp, this.audio);
    const it = this.menu.items[this.menu.index];
    if (this.inp.pressedConfirm() && it.change) it.change(1);
  }
  draw(d: Draw): void {
    if (this.back instanceof PlayScene) {
      this.back.world.draw(d);
      d.fullscreen(L.OVER, [2, 4, 12], 0.85);
    } else backdrop(this.app, d, this.app.scene.game.loop.delta / 1000, 0.55);
    header(d, L.OVERTOP, "SETTINGS", "Difficulty applies to new runs", this.app.insets.top + 120);
    this.menu.draw(d, this.inp, this.audio, L.OVERTOP, this.t);
    const r: Rect = { x: 20, y: this.app.insets.top + 16, w: 110, h: 52 };
    if (button(d, this.inp, L.OVERTOP, r, "BACK", { size: 18 }, this.t) || this.backPressed()) {
      this.audio.play("ui_back");
      void save.flush();
      if (this.back instanceof PlayScene) this.app.goto(this.back);
      else this.app.goto(new TitleScene(this.app));
    }
  }
}

// ===============================================================================================
const HOWTO: [string, RGB, string][] = [
  ["FLY", CYAN, "Phone: drag anywhere - your ship follows your finger without hiding under it. Keyboard: WASD / arrows. You fire automatically."],
  ["SNOW CACHES", ICE, "Snow drifts, frozen crates and gifts hide 24 Snow Surprises: gifts, monsters, secrets and twists. Collect them all in the Codex."],
  ["TRANSFORM", [255, 200, 80], "MODE (C) cycles Fighter, Strike Jet (fast, focused fire) and Bulwark (slow, a front shield blocks bullets)."],
  ["OVERDRIVE", [255, 120, 255], "Damage, kills and near-misses fill Overdrive. Trigger it (V) to unfold into the Vanguard Titan: a beam, homing plasma, no damage."],
  ["STEAL FORMS", GOLD, "Every boss drops its core. Absorb it to keep one of its powers for the rest of the run - each form changes with your mode."],
  ["SHIELDS", [110, 200, 255], "Your shield does NOT recharge by itself. Grab SHIELD CELLS from drops, pick shield upgrade cards, or steal forms like Hades' Soul Harvest and Santa's Gift Sack."],
  ["SURVIVE", [255, 90, 110], "Your hitbox is the glowing core. Dash (Shift / DASH) to slip through bullets. Bomb (B) clears the screen. Frost bullets chill you."],
];
class HowToScene extends Scene {
  draw(d: Draw): void {
    backdrop(this.app, d, this.app.scene.game.loop.delta / 1000, 0.6);
    header(d, L.OVER, "HOW TO PLAY", null, this.app.insets.top + 120);
    let y = this.app.insets.top + 190;
    for (const [t, c, s] of HOWTO) {
      const lines = wrap(d, s, W - 120, 15, "narrow");
      const h = 46 + lines.length * 20;
      panel(d, L.OVER, { x: 40, y, w: W - 80, h }, c, 0.7, 2, true);
      d.text(L.OVER, t, 64, y + 24, 20, c, 0, 0.5, 1, "ui");
      lines.forEach((ln, i) => d.text(L.OVER, ln, 64, y + 52 + i * 20, 15, [210, 220, 240], 0, 0.5, 1, "narrow"));
      y += h + 12;
    }
    backButton(this, d, () => this.app.goto(new TitleScene(this.app)));
  }
}

const CREDITS: [string, string[]][] = [
  ["GAME", ["HELIX VANGUARD: WHITEOUT", "Built with Phaser 3 for the RUN.world Snow Surprise jam"]],
  ["ART", ["Kenney (kenney.nl) - Space Shooter Redux, Space Shooter Extension,", "Planets, Explosion Pack, Particle Pack, Smoke Particles (CC0)"]],
  ["AUDIO", ["Kenney - Sci-Fi, Impact & Interface Sounds, Synth Voice (CC0)", "Music: Juhani Junkala - Retro Game Music Pack (CC0)"]],
  ["FONTS", ["Kenney Future (CC0)", "Orbitron by The League of Moveable Type (SIL OFL 1.1)"]],
  ["PROCEDURAL", ["Nebulae, snowfall, gifts, glows and the boss siren are generated"]],
];
class CreditsScene extends Scene {
  draw(d: Draw): void {
    backdrop(this.app, d, this.app.scene.game.loop.delta / 1000, 0.6);
    header(d, L.OVER, "CREDITS", "Full attribution in ASSET_LICENSES.md", this.app.insets.top + 120);
    let y = this.app.insets.top + 220;
    for (const [t, lines] of CREDITS) {
      d.text(L.OVER, t, W / 2, y, 20, CYAN, 0.5, 0.5, 1, "ui");
      y += 32;
      for (const ln of lines) {
        d.text(L.OVER, ln, W / 2, y, 14, [200, 210, 235], 0.5, 0.5, 1, "narrow");
        y += 22;
      }
      y += 22;
    }
    d.text(L.OVER, "Thank you for playing!", W / 2, y + 20, 22, GOLD, 0.5, 0.5, 1, "ui");
    backButton(this, d, () => this.app.goto(new TitleScene(this.app)));
  }
}

export { TitleScene, ADD, SNOW, TITLE, inRect, formInfo };
