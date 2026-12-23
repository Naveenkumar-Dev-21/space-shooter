// App shell and all screens: title (daily gift, transforming hero ship), modes, ship select, play (HUD, perks,
// pause, tutorial), results (leaderboard + share), Snow Surprise codex, leaderboards, settings, how-to, credits.
import Phaser from "phaser";
import { Draw, L, ADD } from "../core/draw";
import {
  W, H, RGB, TITLE, SUBTITLE, CYAN, GOLD, WHITE, GREY, DIM, ICE, AURORA, SNOW, SHIPS, SHIP_ORDER, MODES, MODE_ORDER,
  DIFFICULTY_ORDER, hex, clamp, titanName, JAM,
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
import { BOSS_FORM } from "../game/world";
import { LIVERIES, liveryAvailable, applyLiveries } from "../game/aiart";
import { todaysTwist, resetIn } from "../game/twists";
import { todaysMissions, missionDone, missionProgress, recordRun } from "../game/missions";
import { makeShareCard } from "./sharecard";
import { MEDALS, checkMedals } from "../game/medals";
import { LANGS, LANG_NAME, Lang, lang, refreshLang } from "../core/i18n";
import { RAID_HP, RAID_NAME, RaidState, raidState, raidCached, contribute, claimable, claim, myRaidDamage } from "../game/raid";
import { bossPortrait } from "../game/bossart";
import { SURPRISES, KIND_COLOR } from "../game/winter";
import { BOSS_SKILLS, SKILL_HINT } from "../game/bosses";
import { HUD, Insets } from "./hud";
import { trackFps } from "../core/quality";
import { Ghost, GhostRecorder } from "../game/ghost";
import { xmasActive, xmasEndsIn, xmasPlayed, markXmasPlayed, XMAS_ID } from "../game/event";
import { SHIP_SCALE } from "../game/player";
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

export interface Challenge {
  score: number;
  mode: string;
  ship: string;
  day: string;
  ghost?: string; // the friend's recorded flight (see game/ghost.ts)
}
export interface Params {
  challenge: Challenge | null;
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
  challenge: Challenge | null = null; // accepted friend challenge (target score)
  constructor(public scene: Phaser.Scene, public params: Params) {
    this.d = new Draw(scene);
    this.inp = new InputMgr(scene);
    this.audio = new Audio(scene);
    this.bg = new Background(scene, "frost");
    this.bg.snow = 0.45;
    this.cur = new TitleScene(this);
    this.refreshInsets();
    document.addEventListener("visibilitychange", () => {
      if (document.hidden && this.cur instanceof PlayScene) {
        if (!this.cur.paused) this.cur.quitEvent("hidden");
        this.cur.pause();
      }
    });
    platform.onPause(() => {
      if (this.cur instanceof PlayScene) this.cur.pause();
      void save.flush();
    });
    const ship = params.ship && SHIPS[params.ship] && (params.bot || save.shipUnlocked(params.ship)) ? params.ship : "vanguard";
    if (params.mode && (MODES[params.mode] || params.mode === "prologue")) this.start(params.mode, params.mode === "prologue" ? "zero" : ship);
    else if (params.challenge && MODES[params.challenge.mode]) {
      platform.event("challenge_opened", { mode: params.challenge.mode });
      this.goto(new ChallengeScene(this, params.challenge));
    } else if (save.data.stats.runs === 0 && !params.bot) this.firstFlight();
  }
  /** A brand-new player skips the menus and the scripted prologue: straight into a real QUICK STORM run,
   *  with tips on screen and Overdrive filled early so they see the Titan in the first 20 seconds. */
  firstFlight(): void {
    save.data.prologue = true;
    platform.funnel(3, "first_run_start");
    this.start("quick", "vanguard");
  }
  refreshInsets(): void {
    const sa = platform.safeArea();
    const k = this.scene.scale.displaySize.width > 0 ? W / this.scene.scale.displaySize.width : 1;
    this.insets = { top: Math.min(140, sa.top * k), bottom: Math.min(120, sa.bottom * k) };
  }
  goto(s: Scene): void {
    this.cur = s;
    if (!(s instanceof PlayScene)) this.audio.muffle = 0;
  }
  start(mode: string, ship: string): void {
    if (mode !== "prologue") {
      save.data.lastShip = ship;
      save.touch();
    }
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
  { id: "present_boss", name: "THE BIGGEST PRESENT", kind: "twist" as const, desc: "A boss arrived gift-wrapped. Somebody has a sense of humour." },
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

function cycle<T extends string>(opts: readonly T[], cur: T, dir: number): T {
  const i = Math.max(0, opts.indexOf(cur));
  return opts[(i + dir + opts.length) % opts.length];
}

// ===============================================================================================
let titleIntroDone = false;
class TitleScene extends Scene {
  introSting = false;
  raid: RaidState | null = raidCached();
  top: LbEntry[] | null = null;
  pose = 0;
  poseT = 0;
  menu: Menu;
  constructor(app: App) {
    super(app);
    app.challenge = null;
    void raidState().then((r) => (this.raid = r));
    void platform.topScores("daily", "daily", 3).then((r) => (this.top = r?.entries ?? null));
    app.audio.music("title");
    app.bg.setTheme("frost");
    app.bg.snow = 0.45;
    app.bg.whiteout = 0;
    const dailyBest = save.data.daily.day === todayKey() ? save.data.daily.best : 0;
    const xmas = xmasActive();
    this.menu = new Menu([
      ...(xmas
        ? [{ label: "CHRISTMAS RAID", sub: `EVENT  -  ENDS IN ${xmasEndsIn()}  -  ${xmasPlayed() ? "CANDY CANE EARNED" : "CANDY CANE LIVERY"}`, primary: true, color: [255, 90, 100] as RGB, action: () => app.goto(new ShipScene(app, "xmas")) }]
        : []),
      { label: "PLAY WHITEOUT", sub: "THE SNOW SURPRISE CAMPAIGN", primary: !xmas, color: ICE, action: () => app.goto(new ShipScene(app, "whiteout")) },
      ...(xmas ? [] : [{ label: "QUICK STORM", sub: "3 MINUTES  -  ONE WAVE, ONE BOSS", color: [120, 230, 255] as RGB, action: () => app.goto(new ShipScene(app, "quick")) }]),
      { label: "PANTHEON", sub: "GREEK & NORSE GODS", color: [255, 215, 110], action: () => app.goto(new ShipScene(app, "pantheon")) },
      { label: "DAILY STORM", sub: `TWIST: ${todaysTwist().name}  -  ${dailyBest ? `BEST ${dailyBest.toLocaleString("en-US")}` : `NEW STORM IN ${resetIn()}`}`, color: AURORA, action: () => app.goto(new ShipScene(app, "daily")) },
      { label: "MORE MODES", sub: xmas ? "QUICK STORM  /  CAMPAIGN  /  SURVIVAL  /  BOSS RUSH" : "CAMPAIGN  /  SURVIVAL  /  BOSS RUSH", action: () => app.goto(new ModeScene(app)) },
    ], W / 2, H * 0.5, 560, 66, 10);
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
    if (!this.drawIntro(d, W / 2, H * 0.4)) this.drawHero(d, W / 2, H * 0.42);
    this.menu.draw(d, this.inp, this.audio, L.OVER, this.t);
    // secondary row
    const y = H * 0.5 + 5 * 76 + 8;
    const sw = 168;
    const items: [string, string, () => void][] = [
      ["CODEX", `${codexFound()}/${CODEX.length}  -  BOSSES`, () => app.goto(new CodexScene(app))],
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
    const ms = todaysMissions();
    const done = ms.filter(missionDone).length;
    const items2: [string, () => void][] = [[`MISSIONS ${done}/${ms.length}`, () => app.goto(new MissionsScene(app))], ["HOW TO PLAY", () => app.goto(new HowToScene(app))], ["CREDITS", () => app.goto(new CreditsScene(app))]];
    items2.forEach(([lab, act], i) => {
      const r: Rect = { x: W / 2 - (sw * 3 + 24) / 2 + i * (sw + 12), y: y2, w: sw, h: 52 };
      if (button(d, this.inp, L.OVER, r, lab, { size: 16 }, this.t)) {
        this.audio.play("ui_select");
        act();
      }
    });
    // community boss (top-left)
    {
      const r: Rect = { x: 16, y: top + 8, w: 180, h: 64 };
      const st = this.raid;
      const f = st ? Math.max(0, 1 - st.total / RAID_HP) : 1;
      const done = !!st && st.total >= RAID_HP;
      panel(d, L.OVER, r, done ? GOLD : [255, 80, 90], 0.75, 2, claimable(st));
      d.text(L.OVER, done ? "COLOSSUS DOWN!" : "COMMUNITY BOSS", r.x + 12, r.y + 15, 11, done ? GOLD : [255, 120, 120], 0, 0.5, 1, "narrow");
      d.text(L.OVER, done ? (claimable(st) ? "CLAIM +3 FP" : "NEXT ONE MONDAY") : `${Math.ceil(f * 100)}% HP LEFT`, r.x + 12, r.y + 34, 14, WHITE, 0, 0.5, 1, "ui");
      bar(d, L.OVER, { x: r.x + 12, y: r.y + 49, w: r.w - 24, h: 6 }, f, [255, 80, 90]);
      if (this.inp.tappedIn(r)) {
        this.audio.play("ui_select");
        app.goto(new RaidScene(app));
      }
    }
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
      const g = [...GIFTS, STARFALL].find((x) => x.id === save.data.gift.pending);
      if (g) d.text(L.OVER, `READY: ${g.name}`, W - 24, top + 30, 12, GOLD, 1, 0.5, 1, "narrow");
    }
    d.text(L.OVER, platform.available ? "RUN.world" : "", 24, H - app.insets.bottom - 18, 11, DIM, 0, 0.5, 1, "narrow");
    const nx = save.nextUnlock();
    const fy = H - app.insets.bottom - 44;
    // today's DAILY STORM podium
    if (this.top && this.top.length) {
      const fmt = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}K` : String(n));
      const line = this.top.slice(0, 3).map((e) => `#${e.rank ?? "-"} ${e.username.slice(0, 10)} ${fmt(e.score)}`).join("    ");
      d.text(L.OVER, "TODAY'S DAILY STORM TOP PILOTS", W / 2, fy - 58, 11, AURORA, 0.5, 0.5, 0.9, "narrow");
      d.text(L.OVER, line, W / 2, fy - 40, 13, WHITE, 0.5, 0.5, 0.9, "narrow");
      const me = this.top.find((e) => e.me);
      if (me) d.text(L.OVER, "YOU'RE ON THE PODIUM!", W / 2, fy - 24, 11, GOLD, 0.5, 0.5, 0.6 + 0.4 * Math.sin(this.t * 4), "narrow");
    }
    if (nx) {
      d.text(L.OVER, `FLIGHT POINTS ${save.data.flight.points}   -   NEXT SHIP: ${nx.name} AT ${nx.need}`, W / 2, fy - 14, 12, [255, 200, 140], 0.5, 0.5, 1, "narrow");
      bar(d, L.OVER, { x: W / 2 - 160, y: fy, w: 320, h: 6 }, save.data.flight.points / nx.need, [255, 170, 90]);
    } else d.text(L.OVER, "ALL SHIPS UNLOCKED  -  HELIX ZERO IS YOURS", W / 2, fy - 8, 12, GOLD, 0.5, 0.5, 1, "narrow");
  }
  /** Once per session: HELIX ZERO streaks in, transforms and strikes its sword pose. Returns false when done. */
  drawIntro(d: Draw, x: number, y: number): boolean {
    const tx = this.app.scene.textures;
    if (titleIntroDone || !tx.exists("ai_player_zero") || !tx.exists("ai_player_zero_mecha")) return false;
    const t = this.t;
    const END = 3.6;
    if (t > END) {
      titleIntroDone = true;
      return false;
    }
    const fit = (key: string, hgt: number, xx: number, yy: number, a: number) => {
      if (!tx.exists(key) || a <= 0.01) return;
      const im = tx.get(key).getSourceImage() as HTMLImageElement;
      d.tex(L.OVER, key, xx, yy, hgt / im.height, 0, a);
    };
    const out = Math.min(1, (END - t) / 0.4);
    if (t < 1.0) {
      // the jet warps in out of the storm (it never crosses the menu)
      const k = 1 - (1 - t / 1.0) ** 3;
      const yy = y + 90 * (1 - k);
      for (let i = 1; i < 6; i++) d.glow(L.OVER, x, yy + i * 22 * k, (50 - i * 6) * k, [120, 200, 255], 0.35 * k);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        const r0 = 260 * (1 - k);
        d.line(L.OVER, x + Math.cos(a) * r0, yy + Math.sin(a) * r0 * 0.6, x + Math.cos(a) * (r0 + 60), yy + Math.sin(a) * (r0 + 60) * 0.6, 2, ICE, 0.4 * (1 - k), true);
      }
      fit("ai_player_zero", 40 + 110 * k, x, yy, Math.min(1, t * 4));
      if (t > 0.05 && t < 0.1) this.audio.play("dash");
      return true;
    }
    const frames = ["ai_player_zero", "ai_zero_seq2", "ai_zero_seq3", "ai_zero_seq4", "ai_player_zero_mecha"].filter((k) => tx.exists(k));
    const mk = Math.min(1, (t - 1.0) / 0.9);
    const f = mk * (frames.length - 1);
    const i0 = Math.min(frames.length - 2, Math.floor(f));
    const ft = f - i0;
    const hgt = 150 + 60 * mk;
    const bob = Math.sin(t * 2.4) * 5;
    d.glow(L.OVER, x, y, 140 + 90 * mk, mk < 1 ? [140, 220, 255] : [255, 90, 110], 0.4 * out);
    fit(frames[i0], hgt, x, y + bob, (1 - ft) * out);
    fit(frames[i0 + 1], hgt, x, y + bob, ft * out);
    if (mk >= 1) {
      const k2 = Math.min(1, (t - 1.9) / 0.25);
      if (t < 2.05) {
        d.fullscreen(L.OVER, [255, 255, 255], 0.35 * (1 - k2) * (save.data.settings.reducedFlash ? 0.3 : 1));
        if (!this.introSting) {
          this.introSting = true;
          this.audio.transformSting(true);
          this.app.bg.boost = 1;
        }
      }
      d.text(L.OVER, "HELIX ZERO  -  THE FINAL MACHINE", x, y + 122, 13, [255, 90, 110], 0.5, 0.5, k2 * out, "narrow");
    }
    if (this.inp.anyTap() && t > 0.3) titleIntroDone = true;
    return true;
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
    const front = ship.mecha && titan && this.app.scene.textures.exists("ai_player_zero_mecha");
    if (front) {
      const im = this.app.scene.textures.get("ai_player_zero_mecha").getSourceImage() as HTMLImageElement;
      d.tex(L.OVER, "ai_player_zero_mecha", x, y - 20, (230 / im.height) * (0.7 + 0.3 * k), 0, k);
    }
    d.img(L.OVER, ship.sprite, x, y, (ship.mecha ? 0.55 : 0.95) * g, 0, front ? 1 - k : 1);
    d.text(L.OVER, titan ? titanName(ship) : SHIP_MODES[names[this.pose]].name, x, y + 86, 14, col, 0.5, 0.5, 0.9, "narrow");
  }
}

// ===============================================================================================
const STARFALL = { id: "starfall", name: "STARFALL CRATE", desc: "Weapon level 2, +2 nova bombs and 60% Overdrive on your next run", icon: "ui/powerups/things_gold" };
class GiftScene extends Scene {
  opened = false;
  newShips: string[] = [];
  gift = GIFTS[0];
  door: number; // 0..6 on the Snow Calendar; door 7 (index 6) is the big one
  constructor(app: App) {
    super(app);
    rng.seed(daySeed() ^ 0x5bd1e995);
    this.door = save.data.gift.total % 7;
    this.gift = this.door === 6 ? STARFALL : rng.pick(GIFTS);
  }
  drawCalendar(d: Draw, y: number): void {
    const n = 7;
    const dw = 82;
    const gap = 10;
    const x0 = W / 2 - (n * dw + (n - 1) * gap) / 2;
    for (let i = 0; i < n; i++) {
      const r: Rect = { x: x0 + i * (dw + gap), y, w: dw, h: 96 };
      const past = i < this.door || (i === this.door && this.opened);
      const today = i === this.door;
      const big = i === 6;
      const col: RGB = big ? GOLD : today ? ICE : past ? [120, 200, 160] : DIM;
      const pulse = today && !this.opened ? 0.6 + 0.4 * Math.sin(this.t * 5) : 1;
      // the door swings open (squashes sideways) when today's gift is opened
      const swing = today && this.opened ? Math.max(0, 1 - this.t * 3) : past ? 0 : 1;
      panel(d, L.OVER, r, col, 0.8 * pulse, today ? 3 : 1, today);
      if (swing > 0.02) {
        d.rect(L.OVER, r.x + 4, r.y + 4, (r.w - 8) * swing, r.h - 8, big ? [70, 50, 20] : [20, 30, 56], 0.95, 4);
        d.text(L.OVER, String(i + 1), r.x + 4 + ((r.w - 8) * swing) / 2, r.y + r.h / 2 - 6, 28, col, 0.5, 0.5, swing, "title");
        if (big) d.text(L.OVER, "BIG", r.x + 4 + ((r.w - 8) * swing) / 2, r.y + r.h - 18, 11, GOLD, 0.5, 0.5, swing, "narrow");
      } else if (big) d.img(L.OVER, "ui/powerups/star_gold", r.x + r.w / 2, r.y + r.h / 2, 1.1);
      else d.tex(L.OVER, "gift_red", r.x + r.w / 2, r.y + r.h / 2, 0.32);
    }
    d.text(L.OVER, "SNOW CALENDAR  -  ONE DOOR A DAY, DOOR 7 IS THE BIG ONE", W / 2, y + 118, 12, GREY, 0.5, 0.5, 1, "narrow");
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
    this.newShips = save.addFlightPoints(this.door === 6 ? 3 : 1);
    if (this.door === 6) this.audio.play("voice_congrats");
    this.audio.play("powerup");
    this.audio.play("voice_powerup");
    platform.haptic("success");
    platform.event("daily_gift_opened", { streak: g.streak });
  }
  draw(d: Draw): void {
    backdrop(this.app, d, this.app.scene.game.loop.delta / 1000, 0.5);
    header(d, L.OVER, "DAILY GIFT", this.opened ? `DAY ${save.data.gift.streak} STREAK` : "A NEW PRESENT EVERY DAY", this.app.insets.top + 120, GOLD);
    this.drawCalendar(d, this.app.insets.top + 190);
    const cx = W / 2;
    const cy = H * 0.5;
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
      d.text(L.OVER, `+${this.door === 6 ? 3 : 1} FLIGHT POINT${this.door === 6 ? "S" : ""}   -   Come back tomorrow for the next door!`, cx, cy + 236, 14, GREY, 0.5, 0.5, k, "narrow");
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

/** Mode select list: the Christmas event goes on top while it runs. */
const modeList = (): string[] => (xmasActive() ? ["xmas", ...MODE_ORDER] : MODE_ORDER);

// ===============================================================================================
class ModeScene extends Scene {
  index = 0;
  update(dt: number): void {
    super.update(dt);
    const n = modeList().length;
    if (this.inp.navDown()) this.index = (this.index + 1) % n;
    if (this.inp.navUp()) this.index = (this.index - 1 + n) % n;
  }
  draw(d: Draw): void {
    backdrop(this.app, d, this.app.scene.game.loop.delta / 1000, 0.45);
    header(d, L.OVER, "SELECT MODE", "Choose your mission", this.app.insets.top + 120);
    const modes = modeList();
    const h = Math.min(150, (H - this.app.insets.top - this.app.insets.bottom - 230) / modes.length - 12);
    modes.forEach((key, i) => {
      const m = MODES[key];
      const r: Rect = { x: 50, y: this.app.insets.top + 200 + i * (h + 12), w: W - 100, h };
      const focus = i === this.index && !this.inp.touchMode;
      const best = save.best(key);
      if (button(d, this.inp, L.OVER, r, "", { focused: focus, color: m.color }, this.t)) {
        this.audio.play("ui_select");
        this.app.goto(new ShipScene(this.app, key));
      }
      d.fitImg(L.OVER, m.icon, r.x + 75, r.y + h / 2, Math.min(100, h - 16));
      d.text(L.OVER, m.name, r.x + 150, r.y + 32, 26, m.color, 0, 0.5, 1, "ui");
      const desc = key === "xmas" ? `${m.desc} Ends in ${xmasEndsIn().toLowerCase()}.` : key === "daily" ? `${m.desc} Today's twist: ${todaysTwist().name} - ${todaysTwist().desc} New storm in ${resetIn().toLowerCase()}.` : m.desc;
      wrap(d, desc, r.w - 180, 13, "narrow").slice(0, Math.floor((h - 50) / 18)).forEach((ln, j) => d.text(L.OVER, ln, r.x + 150, r.y + 58 + j * 18, 13, [200, 210, 235], 0, 0.5, 1, "narrow"));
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
      const sc = key === "zero" ? 0.3 : 0.75;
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
    if (open) this.drawLiveries(d, key, { x: pr.x + 24, y: pr.y + 206, w: pr.w - 48, h: 34 });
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
  /** Livery picker: STANDARD / FROSTBITE (3 days flown) / AURUM (7 days flown) / CANDY CANE (Christmas event). */
  drawLiveries(d: Draw, ship: string, r: Rect): void {
    const scene = this.app.scene;
    const opts = LIVERIES.filter((l) => liveryAvailable(scene, ship, l.key));
    if (opts.length < 2) return;
    const cur = save.data.livery[ship] ?? "default";
    const days = save.daysFlown();
    const bw = (r.w - (opts.length - 1) * 8) / opts.length;
    opts.forEach((l, i) => {
      const br: Rect = { x: r.x + i * (bw + 8), y: r.y, w: bw, h: r.h };
      const ok = l.event ? l.event === XMAS_ID && xmasPlayed() : days >= l.days;
      const col: RGB = l.key === "frost" ? ICE : l.key === "gold" ? GOLD : l.key === "candy" ? [255, 90, 100] : [200, 210, 235];
      const label = ok ? l.name : l.event ? "XMAS EVENT" : opts.length > 3 ? `${l.name} ${days}/${l.days}` : `${l.name}  ${days}/${l.days} DAYS`;
      if (button(d, this.inp, L.OVER, br, label, { size: 12, focused: cur === l.key, color: ok ? col : DIM, disabled: !ok }, this.t)) {
        if (!ok) {
          this.audio.play("ui_error");
          return;
        }
        save.data.livery[ship] = l.key;
        save.touch();
        applyLiveries(scene, save.data.livery);
        this.audio.play("ui_toggle");
      }
    });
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
  prologue: boolean;
  target = 0; // friend-challenge score to beat
  beaten = false;
  pro = { mecha: false, od: false, titan: false, titanOn: false, short: false, endT: 0 };
  first = false; // the player's very first run
  milestone = 0;
  odGift = false;
  bossSeen = false;
  rec = new GhostRecorder();
  ghost: Ghost | null = null;
  ghostShip = "vanguard";
  constructor(app: App, public mode: string, public ship: string) {
    super(app);
    rng.seed(mode === "daily" ? daySeed() : (Date.now() ^ (Math.random() * 1e9)) >>> 0);
    app.bg.whiteout = 0;
    this.world = new World(app.scene, app.audio, app.bg, mode, ship, app.inp.touchMode || app.params.bot);
    this.bot = app.params.bot ? new Bot() : null;
    this.prologue = mode === "prologue";
    if (app.challenge && app.challenge.mode === mode) {
      this.target = app.challenge.score;
      const g = app.challenge.ghost ? new Ghost(app.challenge.ghost) : null;
      if (g?.valid) {
        this.ghost = g;
        this.ghostShip = SHIPS[app.challenge.ship] ? app.challenge.ship : "vanguard";
      }
    }
    this.first = !this.prologue && save.data.stats.runs === 0 && !app.params.bot;
    if (!this.prologue) this.applyGift();
    const w = this.world;
    if (app.params.god) w.player.lives = 99;
    if (app.params.stage) {
      w.director.stageI = app.params.stage - 1;
      w.director.state = "clear";
      w.director.timer = 0;
    }
    if (!this.prologue) save.data.stats.runs++;
    else platform.event("prologue_start", {});
    if (mode === "daily") {
      if (save.data.daily.day !== todayKey()) save.data.daily = { day: todayKey(), best: 0, tries: 0 };
      save.data.daily.tries++;
    }
    save.touch();
    platform.event("run_start", { mode, ship, first: this.first, ghost: !!this.ghost });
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
    else if (g === "starfall") {
      p.weapons[p.weapon] = 2;
      p.bombs += 2;
      p.tf.meter = 60;
    }
    const gift = [...GIFTS, STARFALL].find((x) => x.id === g);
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
      { label: "RESTART", action: () => (this.quitEvent("restart"), this.app.start(this.mode, this.ship)) },
      { label: "SETTINGS", action: () => this.app.goto(new SettingsScene(this.app, this)) },
      { label: "QUIT TO MENU", action: () => (this.quitEvent("menu"), this.app.goto(new TitleScene(this.app))) },
    ], W / 2, H * 0.4, 480, 76, 14);
  }
  /** Analytics: a run left before it ended (restart, quit, app hidden). */
  quitEvent(how: string): void {
    if (this.ended || this.world.result) return;
    const w = this.world;
    platform.event("run_quit", { mode: this.mode, how, t: Math.round(w.playTime), at: w.boss ? w.boss.name : w.director.label, first: this.first });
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
    if (w.perkOffer && this.prologue) {
      this.endPrologue();
      return;
    }
    if (w.perkOffer) {
      this.updatePerks();
      w.fx.update(dt * 0.2);
      w.bg.update(dt * 0.2);
      return;
    }
    const q = trackFps(this.app.fps, dt);
    if (q) w.fx.text(W / 2, H * 0.3, q === "low" ? "LOW-POWER EFFECTS ON" : "FULL EFFECTS RESTORED", GREY, 14, 1.6, -20);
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
    if (this.prologue) {
      this.updatePrologue(dt);
      return;
    }
    this.track();
    if (this.target && !this.beaten && w.score >= this.target) {
      this.beaten = true;
      w.banner("CHALLENGE BEATEN!", GOLD, 2.4, "KEEP GOING FOR A BIGGER LEAD", true);
      this.audio.play("voice_highscore");
      w.fx.doFlash(0.3, GOLD);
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
  /** Ghost recording, time milestones, and the first-run Overdrive taste. */
  track(): void {
    const w = this.world;
    const t = w.playTime;
    this.rec.step(t, w.player.x, w.player.y, w.score);
    const MS = [10, 30, 60, 120, 180];
    if (this.milestone < MS.length && t >= MS[this.milestone]) {
      const m = MS[this.milestone++];
      platform.event("run_time", { t: m, mode: this.mode, first: this.first });
      if (this.first && m === 10) platform.funnel(4, "first_run_10s");
      if (this.first && m === 60) platform.funnel(5, "first_run_60s");
    }
    if (w.boss && !this.bossSeen) {
      this.bossSeen = true;
      if (this.first) platform.funnel(6, "first_boss");
    }
    // first run: hand them a full Overdrive at 14 s so the Titan shows up in the opening seconds
    const tf = w.player.tf;
    if (this.first && !this.odGift && t >= 14 && tf.titanState === "off") {
      this.odGift = true;
      tf.charge(999);
      this.audio.play("powerup");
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
    if (this.ghost) this.drawGhost(d);
    this.hud.draw(d, w, this.inp, this.paused ? 0 : this.app.scene.game.loop.delta / 1000, this.app.insets, save.data.settings.showFps ? this.app.fps : null);
    if (this.target) this.drawTarget(d);
    if (this.prologue) this.drawPrologue(d);
    else if (!save.data.tutorial && w.mode !== "bossrush") this.drawTutorial(d);
    if (w.perkOffer) this.drawPerks(d);
    if (this.paused) {
      d.fullscreen(L.OVER, [2, 4, 12], 0.78);
      header(d, L.OVERTOP, "PAUSED", `${MODES[this.mode]?.name ?? "PROLOGUE"}  -  ${w.director.label}`, H * 0.24);
      this.pauseMenu?.draw(d, this.inp, this.audio, L.OVERTOP, this.t);
      this.drawFormsSummary(d, H * 0.4 + 4 * 90 + 20);
    }
  }
  /** First-launch script: fly, become the mecha, fire Overdrive, then hand over to the hangar. */
  updatePrologue(dt: number): void {
    const w = this.world;
    const p = w.player;
    const tf = p.tf;
    const t = w.playTime;
    const s = this.pro;
    p.hull = Math.max(p.hull, p.maxHull * 0.5);
    p.lives = Math.max(p.lives, 3);
    if (t > 6 && !s.mecha) {
      s.mecha = true;
      if (tf.mode !== "mecha" && tf.titanState === "off")
        for (let i = 0; i < 3 && tf.mode !== "mecha"; i++) {
          tf.cd = 0;
          tf.cycle(1);
        }
    }
    if (t > 10.5 && !s.od) {
      s.od = true;
      tf.charge(999);
    }
    if (t > 13.5 && !s.titan && tf.titanState === "off") {
      s.titan = true;
      tf.overdrive();
    }
    if (tf.titanState !== "off") s.titanOn = true;
    // a short Overdrive in the prologue: the whole thing lasts about 17 seconds
    if (tf.titanState === "active" && !s.short) {
      s.short = true;
      tf.titanT = Math.min(tf.titanT, 2.8);
    }
    if ((s.titanOn && tf.titanState === "off") || t > 26 || w.result) s.endT += dt;
    if (s.endT > 0.8) this.endPrologue();
  }
  endPrologue(): void {
    if (this.ended) return;
    this.ended = true;
    save.data.prologue = true;
    save.touch();
    platform.event("prologue_done", { t: Math.round(this.world.playTime) });
    this.app.goto(new PrologueEndScene(this.app));
  }
  drawPrologue(d: Draw): void {
    const t = this.world.playTime;
    const tips: [number, number, string, string][] = [
      [1, 5, "DRAG ANYWHERE TO FLY  -  YOU FIRE AUTOMATICALLY", "WASD / ARROWS TO FLY  -  FIRING IS AUTOMATIC"],
      [5.2, 8, "TAP MODE: HELIX ZERO BECOMES A SWORD MECHA", "PRESS C: HELIX ZERO BECOMES A SWORD MECHA"],
      [8.2, 10.4, "THE BLADE CUTS ENEMY BULLETS OUT OF THE AIR", "THE BLADE CUTS ENEMY BULLETS OUT OF THE AIR"],
      [10.6, 13.5, "OVERDRIVE IS FULL  -  TAP IT!", "OVERDRIVE IS FULL  -  PRESS V!"],
    ];
    for (const [a, b, touch, key] of tips) {
      if (t < a || t > b) continue;
      const k = Math.min(1, (t - a) * 3, (b - t) * 3);
      const y = H * 0.6;
      panel(d, L.HUDTOP, { x: 40, y: y - 34, w: W - 80, h: 68 }, [255, 90, 110], 0.75 * k, 2, true);
      wrap(d, this.inp.touchMode ? touch : key, W - 120, 17, "ui").forEach((ln, i, arr) => d.text(L.HUDTOP, ln, W / 2, y + (i - (arr.length - 1) / 2) * 22, 17, WHITE, 0.5, 0.5, k, "ui"));
    }
    const r: Rect = { x: W / 2 - 60, y: this.app.insets.top + 14, w: 120, h: 44 };
    if (button(d, this.inp, L.HUDTOP, r, "SKIP", { size: 14 }, this.t)) {
      this.audio.play("ui_back");
      this.endPrologue();
    }
  }
  drawTarget(d: Draw): void {
    const w = this.world;
    // right column, under the stage label (the boss bar owns the full-width row below)
    const y = this.app.insets.top + 72;
    const f = Math.min(1, w.score / this.target);
    const col: RGB = this.beaten ? GOLD : [255, 150, 120];
    d.text(L.HUD, this.beaten ? "CHALLENGE BEATEN" : `BEAT ${this.target.toLocaleString("en-US")}`, W - 84, y, 12, col, 1, 0.5, 1, "narrow");
    bar(d, L.HUD, { x: W - 84 - 170, y: y + 10, w: 170, h: 5 }, f, col);
    // ghost pace: ahead of or behind the friend's score at this moment of their run
    const gs = this.ghost?.scoreAt(w.playTime);
    if (gs !== null && gs !== undefined && !this.beaten) {
      const diff = w.score - gs;
      const ahead = diff >= 0;
      d.text(L.HUD, `${ahead ? "AHEAD" : "BEHIND"} ${ahead ? "+" : "-"}${Math.abs(diff).toLocaleString("en-US")}`, W - 84, y + 30, 13, ahead ? [120, 255, 170] : [255, 110, 110], 1, 0.5, 1, "ui");
    }
  }
  /** The friend's ship, replaying their flight as a see-through ghost. */
  drawGhost(d: Draw): void {
    const pos = this.ghost!.posAt(this.world.playTime);
    if (!pos) return;
    const s = SHIPS[this.ghostShip];
    const a = 0.32 + 0.06 * Math.sin(this.t * 4);
    d.glow(L.PLAYER, pos.x, pos.y, 46, [150, 220, 255], 0.18);
    d.img(L.PLAYER, s.sprite, pos.x, pos.y, SHIP_SCALE, 0, a);
    d.text(L.PLAYER, "FRIEND", pos.x, pos.y + 52, 11, [170, 225, 255], 0.5, 0.5, 0.7, "narrow");
  }
  drawTutorial(d: Draw): void {
    const t = this.world.playTime;
    for (const [a, b, touch, key] of TUTORIAL) {
      if (t < a || t > b) continue;
      const k = Math.min(1, (t - a) * 3, (b - t) * 3);
      const od = this.odGift && a === 15 && this.world.player.tf.titanState === "off";
      const s = od ? (this.inp.touchMode ? "OVERDRIVE IS FULL  -  TAP IT TO BECOME THE TITAN!" : "OVERDRIVE IS FULL  -  PRESS V TO BECOME THE TITAN!") : this.inp.touchMode ? touch : key;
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
      d.fitImg(L.OVERTOP, k.icon, r.x + 70, r.y + h / 2, 84);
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
class ChallengeScene extends Scene {
  constructor(app: App, public c: Challenge) {
    super(app);
    app.audio.music("title");
    app.bg.setTheme("frost");
    app.bg.snow = 0.5;
  }
  draw(d: Draw): void {
    backdrop(this.app, d, this.app.scene.game.loop.delta / 1000, 0.5);
    const top = this.app.insets.top;
    const k = Math.min(1, this.t * 2);
    const m = MODES[this.c.mode];
    const ship = SHIPS[this.c.ship] ?? SHIPS.vanguard;
    header(d, L.OVER, "CHALLENGE!", "A PILOT SENT YOU THEIR SCORE  -  CAN YOU BEAT IT?", top + 120, GOLD);
    const cy = H * 0.36;
    d.glow(L.OVER, W / 2, cy, 200, ship.color, 0.4);
    d.img(L.OVER, ship.sprite, W / 2, cy + Math.sin(this.t * 2) * 6, (ship.mecha ? 0.6 : 1.4) * (0.8 + 0.2 * k));
    d.text(L.OVER, `FLOWN IN ${ship.name}`, W / 2, cy + 120, 15, ship.color, 0.5, 0.5, k, "narrow");
    d.text(L.OVER, "SCORE TO BEAT", W / 2, H * 0.53, 16, GREY, 0.5, 0.5, k, "narrow");
    d.glowText(L.OVER, this.c.score.toLocaleString("en-US"), W / 2, H * 0.53 + 56, 60, WHITE, 0.5, 0.5, k, "title");
    d.text(L.OVER, m.name, W / 2, H * 0.53 + 116, 22, m.color, 0.5, 0.5, k, "ui");
    if (this.c.ghost) d.text(L.OVER, "THEIR GHOST FLIES WITH YOU  -  RACE IT", W / 2, H * 0.53 + 150, 15, [170, 225, 255], 0.5, 0.5, k * (0.75 + 0.25 * Math.sin(this.t * 4)), "ui");
    const r = { x: W / 2 - 230, y: H * 0.72, w: 460, h: 84 };
    if (button(d, this.inp, L.OVER, r, "ACCEPT CHALLENGE", { primary: true, color: GOLD, size: 22, sub: "PICK YOUR SHIP" }, this.t) || this.inp.pressedConfirm()) {
      this.audio.play("ui_select");
      this.app.challenge = this.c;
      platform.event("challenge_accepted", { mode: this.c.mode });
      this.app.goto(new ShipScene(this.app, this.c.mode));
    }
    const r2 = { x: W / 2 - 140, y: r.y + 100, w: 280, h: 56 };
    if (button(d, this.inp, L.OVER, r2, "NOT NOW", { size: 16 }, this.t) || this.backPressed()) {
      this.audio.play("ui_back");
      if (save.data.stats.runs === 0) this.app.firstFlight();
      else this.app.goto(new TitleScene(this.app));
    }
  }
}

// ===============================================================================================
class PrologueEndScene extends Scene {
  constructor(app: App) {
    super(app);
    app.audio.music("title");
    app.bg.setTheme("frost");
    app.bg.snow = 0.45;
  }
  draw(d: Draw): void {
    backdrop(this.app, d, this.app.scene.game.loop.delta / 1000, 0.55);
    const top = this.app.insets.top;
    const k = Math.min(1, this.t * 1.5);
    header(d, L.OVER, "THAT WAS HELIX ZERO", "THE FINAL MACHINE", top + 120, [255, 90, 110]);
    const cy = H * 0.38;
    d.glow(L.OVER, W / 2, cy, 260 * k, [255, 80, 90], 0.35);
    const key = this.app.scene.textures.exists("ai_player_zero_mecha") ? "ai_player_zero_mecha" : null;
    if (key) {
      const im = this.app.scene.textures.get(key).getSourceImage() as HTMLImageElement;
      d.tex(L.OVER, key, W / 2, cy + Math.sin(this.t * 2) * 6, (H * 0.3 / im.height) * (0.85 + 0.15 * k), 0, k);
    } else d.img(L.OVER, "zero_jet", W / 2, cy, 0.8, 0, k);
    const lines = [
      "Every pilot starts in the VANGUARD. HELIX ZERO is earned.",
      `It unlocks at ${SHIPS.zero.unlock} FLIGHT POINTS: +1 for each day you fly, +1 for each DAILY STORM and +1 for each daily gift.`,
      "Or take it out once a day as a DAILY TRIAL FLIGHT from the hangar.",
    ];
    let y = H * 0.58;
    for (const ln of lines)
      for (const w of wrap(d, ln, W - 120, 17, "narrow")) {
        d.text(L.OVER, w, W / 2, y, 17, [210, 220, 240], 0.5, 0.5, k, "narrow");
        y += 26;
      }
    const r = { x: W / 2 - 230, y: H * 0.76, w: 460, h: 84 };
    if (button(d, this.inp, L.OVER, r, "START YOUR FIRST FLIGHT", { primary: true, color: ICE, size: 22, sub: "WHITEOUT  -  VANGUARD" }, this.t) || this.inp.pressedConfirm()) {
      this.audio.play("ui_select");
      this.app.goto(new ShipScene(this.app, "whiteout"));
    }
    const r2 = { x: W / 2 - 140, y: r.y + 100, w: 280, h: 56 };
    if (button(d, this.inp, L.OVER, r2, "MAIN MENU", { size: 16 }, this.t) || this.backPressed()) {
      this.audio.play("ui_back");
      this.app.goto(new TitleScene(this.app));
    }
  }
}

// ===============================================================================================
class ResultsScene extends Scene {
  rank: number;
  globalRank: number | null = null;
  submitted = false;
  shared = false;
  sharing = false;
  tickT = 0;
  stamped = new Set<number>();
  raidDmg = 0;
  medals: string[] = [];
  askVote = false;
  voted = false;
  reached: string;
  flightMsgs: string[] = [];
  unlocked: string[] = [];
  prevBest = 0;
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
    if (!app.params.bot)
      for (const m of recordRun(w, play.mode)) {
        pts++;
        this.flightMsgs.push(`MISSION COMPLETE: ${m.text.toUpperCase()}  +1 FLIGHT POINT`);
        platform.event("mission_complete", { id: m.id });
      }
    if (pts && !app.params.bot) this.unlocked = save.addFlightPoints(pts);
    if (play.mode === "xmas" && !app.params.bot && markXmasPlayed(today)) {
      this.flightMsgs.push("CHRISTMAS EVENT: CANDY CANE LIVERY UNLOCKED FOR EVERY SHIP");
      platform.event("event_reward", { id: XMAS_ID });
    }
    if (this.unlocked.length) app.audio.play("voice_levelup");
    this.reached = w.result === "victory" ? "VICTORY" : w.director.label || "-";
    this.prevBest = save.best(play.mode) ?? 0;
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
    this.raidDmg = Math.floor(w.bossDamage);
    if (this.raidDmg > 0 && !app.params.bot) void contribute(this.raidDmg, w.playTime);
    if (!app.params.bot)
      this.medals = checkMedals({ w, mode: play.mode, ship: play.ship, challengeWon: play.target > 0 && w.score >= play.target }).map((m) => m.name);
    // a good run is the moment to ask for a vote
    this.askVote = !app.params.bot && (this.rank === 1 || w.result === "victory" || (play.target > 0 && w.score >= play.target) || w.bossesKilled >= 2);
    platform.event("run_end", {
      mode: play.mode, score: w.score, result: w.result, time: Math.round(w.playTime), first: play.first, deaths: w.deaths,
      bosses: w.bossesKilled, cause: w.lastHitBy, at: this.reached, ghost: !!play.ghost,
    });
    if (play.first) platform.funnel(7, "first_run_end");
  }
  async shareCard(): Promise<void> {
    const w = this.play.world;
    this.sharing = true;
    const title = "HELIX VANGUARD: WHITEOUT";
    const msg = `I scored ${w.score.toLocaleString("en-US")} in ${MODES[this.play.mode].name}. Can you beat me?`;
    const params: Record<string, string> = { c: "1", mode: this.play.mode, score: String(w.score), ship: this.play.ship, day: todayKey() };
    const g = this.play.rec.encode();
    if (g) params.g = g; // the friend races this run's ghost
    try {
      const rank = this.globalRank ? `GLOBAL RANK #${this.globalRank}` : this.rank === 1 ? "NEW PERSONAL BEST" : "";
      const blob = await makeShareCard(this.app.scene, w, { mode: this.play.mode, ship: this.play.ship, reached: this.reached, victory: w.result === "victory", rank });
      const r = blob ? await platform.shareImage(blob, title, msg, params) : await platform.share(title, msg, params);
      this.shared = !!r;
      platform.event("share_done", { mode: this.play.mode, how: String(r) });
    } finally {
      this.sharing = false;
    }
  }
  draw(d: Draw): void {
    const w = this.play.world;
    backdrop(this.app, d, this.app.scene.game.loop.delta / 1000, 0.5);
    const victory = w.result === "victory";
    header(d, L.OVER, victory ? "VICTORY" : "GAME OVER", victory ? "THE STORM IS CLEARED" : "YOUR SHIP WAS LOST IN THE SNOW", this.app.insets.top + 110, victory ? GOLD : [255, 90, 110]);
    const r: Rect = { x: 40, y: this.app.insets.top + 190, w: W - 80, h: 470 };
    panel(d, L.OVER, r, victory ? GOLD : CYAN, 0.8);
    d.text(L.OVER, "SCORE", W / 2, r.y + 34, 14, GREY, 0.5, 0.5, 1, "narrow");
    // the score counts up, then a gold burst if it's a new best
    const ck = Math.min(1, this.t / 1.3);
    const shown = Math.round(w.score * (1 - (1 - ck) ** 3));
    if (ck < 1 && this.t - this.tickT > 0.07) {
      this.tickT = this.t;
      this.audio.play("ui_move", 0.5);
    }
    const best = this.rank === 1 && w.score > 0;
    if (best && ck >= 1) {
      const bt = this.t - 1.3;
      const bk = Math.min(1, bt * 4);
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2 + this.t * 0.6;
        d.line(L.OVER, W / 2, r.y + 80, W / 2 + Math.cos(a) * 260 * bk, r.y + 80 + Math.sin(a) * 120 * bk, 3, GOLD, 0.18, true);
      }
      d.glow(L.OVER, W / 2, r.y + 80, 220 * bk, GOLD, 0.35);
      if (bt < 0.05) {
        this.audio.play("powerup");
        this.app.bg.boost = 1;
      }
    }
    d.glowText(L.OVER, shown.toLocaleString("en-US"), W / 2, r.y + 80, 52 * (ck >= 1 && best ? 1 + 0.06 * Math.max(0, 1 - (this.t - 1.3) * 4) : 1), best && ck >= 1 ? GOLD : WHITE, 0.5, 0.5, 1, "title");
    const rankS = this.globalRank ? `GLOBAL RANK #${this.globalRank}` : this.rank === 1 ? "NEW PERSONAL BEST!" : this.rank ? `#${this.rank} OF YOUR RUNS` : "";
    const tgt = this.play.target;
    if (tgt && ck < 1) d.text(L.OVER, `TARGET ${tgt.toLocaleString("en-US")}`, W / 2, r.y + 126, 16, GREY, 0.5, 0.5, 1, "ui");
    else if (tgt) {
      const won = w.score >= tgt;
      d.glowText(L.OVER, won ? "CHALLENGE WON!" : `SO CLOSE  -  ${Math.floor((w.score / tgt) * 100)}% OF ${tgt.toLocaleString("en-US")}`, W / 2, r.y + 126, won ? 22 : 16, won ? GOLD : [255, 150, 120], 0.5, 0.5, 1, "ui");
    } else d.text(L.OVER, rankS, W / 2, r.y + 126, 18, this.rank === 1 || this.globalRank ? GOLD : CYAN, 0.5, 0.5, 1, "ui");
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
        // grades stamp in one by one
        const st = this.t - 1.4 - i * 0.22;
        if (st < 0) return;
        if (!this.stamped.has(i)) {
          this.stamped.add(i);
          this.audio.play(g === "S" ? "powerup" : "armor", 0.7);
        }
        const sk = Math.min(1, st / 0.14);
        d.text(L.OVER, g, gx, r.y + r.h + 8 + 12 * (1 - sk), 22 * (1 + 1.6 * (1 - sk)), gc, 0.5, 0, sk, "title");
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
    for (const m of this.medals) {
      d.glowText(L.OVER, `MEDAL EARNED: ${m}`, W / 2, by + 4, 16, GOLD, 0.5, 0.5, 0.8 + 0.2 * Math.sin(this.t * 5), "ui");
      by += 26;
    }
    if (this.raidDmg > 0) {
      d.text(L.OVER, `COMMUNITY BOSS: +${this.raidDmg.toLocaleString("en-US")} DAMAGE TO THE ${RAID_NAME}`, W / 2, by, 13, [255, 130, 130], 0.5, 0.5, 1, "narrow");
      by += 22;
    }
    if (this.flightMsgs.length || this.unlocked.length || this.raidDmg > 0 || this.medals.length) by += 8;
    const bw = (W - 100) / 2;
    // the "one more run" hook: how close this run came to the personal best
    const gap = this.prevBest - w.score;
    if (this.rank !== 1 && gap > 0 && this.prevBest > 0 && !this.play.target) {
      const pct = Math.floor((w.score / this.prevBest) * 100);
      d.glowText(L.OVER, `${gap.toLocaleString("en-US")} POINTS FROM YOUR BEST  (${pct}%)`, W / 2, by + 6, 15, [255, 200, 140], 0.5, 0.5, 0.85 + 0.15 * Math.sin(this.t * 4), "ui");
      by += 26;
    }
    if (button(d, this.inp, L.OVER, { x: 40, y: by, w: bw, h: 78 }, "PLAY AGAIN", { primary: true, color: ICE, sub: "SAME MODE AND SHIP" }, this.t) || this.inp.pressedConfirm() || this.inp.hit("KeyR")) {
      platform.event("retry", { mode: this.play.mode, after: Math.round(this.t) });
      this.audio.play("ui_select");
      this.app.start(this.play.mode, this.play.ship);
    }
    if (button(d, this.inp, L.OVER, { x: 60 + bw, y: by, w: bw, h: 78 }, this.shared ? "SHARED!" : this.sharing ? "MAKING CARD..." : "SHARE CARD", { color: GOLD, sub: "CHALLENGE FRIENDS" }, this.t) && !this.sharing) {
      this.audio.play("ui_select");
      void this.shareCard();
      platform.event("share_clicked", { mode: this.play.mode });
    }
    const y2 = by + 92;
    if (button(d, this.inp, L.OVER, { x: 40, y: y2, w: bw, h: 60 }, "LEADERBOARD", { size: 18 }, this.t)) this.app.goto(new LeaderboardScene(this.app, this.play.mode));
    if (button(d, this.inp, L.OVER, { x: 60 + bw, y: y2, w: bw, h: 60 }, "MAIN MENU", { size: 18 }, this.t) || this.backPressed()) {
      this.audio.play("ui_back");
      this.app.goto(new TitleScene(this.app));
    }
    if (this.askVote && this.t > 2) {
      const vr: Rect = { x: 40, y: y2 + 74, w: W - 80, h: 64 };
      const pulse = 0.5 + 0.5 * Math.sin(this.t * 4);
      d.glow(L.OVER, W / 2, vr.y + vr.h / 2, 300, GOLD, 0.12 + 0.1 * pulse);
      if (button(d, this.inp, L.OVER, vr, this.voted ? "THANK YOU, PILOT!" : "ENJOYING IT? VOTE FOR US", { color: GOLD, size: 18, sub: "SNOW SURPRISE JAM ON RUN.world" }, this.t) && !this.voted) {
        this.audio.play("gift");
        this.voted = true;
        platform.event("vote_clicked", { mode: this.play.mode });
        void save.flush().then(() => platform.voteForJam(JAM.slug, JAM.gameId));
      }
    }
  }
}

// ===============================================================================================
class CodexScene extends Scene {
  sel = -1;
  tab = 0;
  drawMedals(d: Draw): void {
    const got = save.data.medals;
    const n = MEDALS.filter((m) => got[m.id]).length;
    const top = this.app.insets.top;
    header(d, L.OVER, "MEDALS", `${n} / ${MEDALS.length} EARNED`, top + 120, [255, 200, 120]);
    bar(d, L.OVER, { x: 120, y: top + 186, w: W - 240, h: 10 }, n / MEDALS.length, [255, 200, 120]);
    const cols = 2;
    const cw = (W - 70) / cols;
    const rows = Math.ceil(MEDALS.length / cols);
    const ch = Math.min(110, (H - top - 230 - this.app.insets.bottom) / rows - 8);
    MEDALS.forEach((m, i) => {
      const r = { x: 35 + (i % cols) * cw + 4, y: top + 210 + Math.floor(i / cols) * (ch + 8), w: cw - 8, h: ch };
      const has = !!got[m.id];
      panel(d, L.OVER, r, has ? m.color : DIM, has ? 0.8 : 0.5, has ? 2 : 1, has);
      d.glow(L.OVER, r.x + 34, r.y + ch / 2, 26, has ? m.color : DIM, has ? 0.5 : 0.15);
      d.text(L.OVER, "★", r.x + 34, r.y + ch / 2, 34, has ? m.color : [60, 66, 90], 0.5, 0.5, 1, "title");
      d.text(L.OVER, m.name, r.x + 64, r.y + 22, 13, has ? m.color : GREY, 0, 0.5, 1, "ui");
      wrap(d, m.desc, r.w - 76, 11, "narrow").slice(0, 3).forEach((ln, j) => d.text(L.OVER, ln, r.x + 64, r.y + 44 + j * 15, 11, has ? [210, 220, 240] : [120, 130, 160], 0, 0.5, 1, "narrow"));
    });
  }
  draw(d: Draw): void {
    backdrop(this.app, d, this.app.scene.game.loop.delta / 1000, 0.55);
    const tabs = ["SURPRISES", "BOSSES", "MEDALS"];
    tabs.forEach((t, i) => {
      const r = { x: W - 420 + i * 136, y: this.app.insets.top + 16, w: 128, h: 52 };
      if (button(d, this.inp, L.OVER, r, t, { size: 13, focused: i === this.tab, color: [ICE, GOLD, [255, 200, 120] as RGB][i] }, this.t) && this.tab !== i) {
        this.tab = i;
        this.sel = -1;
        this.audio.play("ui_move");
      }
    });
    if (this.inp.navLeft() || this.inp.navRight()) this.tab = (this.tab + (this.inp.navRight() ? 1 : 2)) % 3;
    if (this.tab === 2) {
      this.drawMedals(d);
      backButton(this, d, () => this.app.goto(new TitleScene(this.app)));
      return;
    }
    if (this.tab === 1) {
      const modal = this.sel >= 0;
      (this as unknown as CodexBossView).drawBosses(d);
      if (!modal) backButton(this, d, () => this.app.goto(new TitleScene(this.app)));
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
const GRADE_COLOR = (g?: string): RGB => (g === "S" ? GOLD : g === "A" ? [120, 255, 170] : g === "B" ? CYAN : g ? [200, 200, 220] : DIM);

(CodexScene.prototype as unknown as CodexBossView).drawBosses = function (this: CodexScene, d: Draw): void {
  const names = Object.keys(BOSS_SKILLS);
  const grades = save.data.grades;
  const done = names.filter((n) => grades[n]).length;
  const sCount = names.filter((n) => grades[n] === "S").length;
  const top = this.app.insets.top;
  header(d, L.OVER, "BOSS GALLERY", `${done} / ${names.length} DEFEATED   -   ${sCount} S GRADES`, top + 120, GOLD);
  bar(d, L.OVER, { x: 120, y: top + 186, w: W - 240, h: 10 }, done / names.length, GOLD);
  const cols = 3;
  const cw = (W - 60) / cols;
  const rows = Math.ceil(names.length / cols);
  const y0 = top + 210;
  const ch = Math.min(170, (H - y0 - this.app.insets.bottom - 20) / rows - 8);
  const modal = this.sel >= 0;
  names.forEach((n, i) => {
    const r = { x: 30 + (i % cols) * cw + 4, y: y0 + Math.floor(i / cols) * (ch + 8), w: cw - 8, h: ch };
    const g = grades[n];
    const gc = GRADE_COLOR(g);
    panel(d, L.OVER, r, g ? gc : DIM, g ? 0.7 : 0.5, g ? 2 : 1, i === this.sel);
    if (g) d.glow(L.OVER, r.x + r.w / 2, r.y + ch * 0.42, ch * 0.45, BOSS_THEME(n), 0.25);
    if (!bossPortrait(d, L.OVER, n, r.x + r.w / 2, r.y + ch * 0.42, ch * 0.7, !!g)) d.text(L.OVER, "?", r.x + r.w / 2, r.y + ch * 0.42, 34, DIM, 0.5, 0.5, 1, "title");
    d.text(L.OVER, g ? n : "???", r.x + r.w / 2, r.y + ch - 16, 12, g ? WHITE : GREY, 0.5, 0.5, 1, "narrow");
    if (g) d.text(L.OVER, g, r.x + 14, r.y + 18, 22, gc, 0.5, 0.5, 1, "title");
    if (!modal && this.inp.tappedIn(r)) {
      this.sel = i;
      this.audio.play("ui_select");
    }
  });
  if (!modal) return;
  // detail card
  const n = names[this.sel];
  const g = grades[n];
  const [kind, skill] = BOSS_SKILLS[n];
  d.fullscreen(L.OVERTOP, [2, 4, 12], 0.7);
  const r = { x: 40, y: H * 0.2, w: W - 80, h: H * 0.6 };
  panel(d, L.OVERTOP, r, g ? GRADE_COLOR(g) : DIM, 0.95, 2, true);
  const theme = BOSS_THEME(n);
  if (g) d.glow(L.OVERTOP, W / 2, r.y + r.h * 0.3, r.h * 0.3, theme, 0.35);
  bossPortrait(d, L.OVERTOP, n, W / 2, r.y + r.h * 0.3, r.h * 0.45, !!g);
  let y = r.y + r.h * 0.58;
  d.glowText(L.OVERTOP, g ? n : "UNKNOWN THREAT", W / 2, y, 30, g ? theme : GREY, 0.5, 0.5, 1, "title");
  y += 44;
  d.text(L.OVERTOP, g ? `BEST GRADE  ${g}` : "NOT YET DEFEATED", W / 2, y, 18, GRADE_COLOR(g), 0.5, 0.5, 1, "ui");
  y += 38;
  d.text(L.OVERTOP, `SKILL: ${skill}`, 70, y, 15, GOLD, 0, 0.5, 1, "ui");
  y += 24;
  for (const ln of wrap(d, SKILL_HINT[kind], r.w - 60, 14, "narrow")) {
    d.text(L.OVERTOP, ln, 70, y, 14, [200, 210, 235], 0, 0.5, 1, "narrow");
    y += 19;
  }
  const fk = BOSS_FORM[n];
  if (fk) {
    y += 12;
    const f = formInfo(fk);
    d.text(L.OVERTOP, g ? `FORM TO STEAL: ${f.name}` : "FORM TO STEAL: ???", 70, y, 15, g ? f.color : GREY, 0, 0.5, 1, "ui");
    y += 24;
    if (g) for (const ln of wrap(d, f.desc, r.w - 60, 14, "narrow")) {
      d.text(L.OVERTOP, ln, 70, y, 14, [200, 210, 235], 0, 0.5, 1, "narrow");
      y += 19;
    }
  }
  d.text(L.OVERTOP, "TAP TO CLOSE", W / 2, r.y + r.h - 22, 12, GREY, 0.5, 0.5, 1, "narrow");
  if (this.inp.anyTap() || this.inp.back() || this.inp.pressedConfirm()) {
    this.sel = -1;
    this.audio.play("ui_back");
  }
};
const BOSS_THEME = (n: string): RGB => {
  const t: Record<string, RGB> = {
    ZEUS: [255, 215, 110], POSEIDON: [80, 200, 255], HADES: [150, 90, 255], ODIN: [120, 200, 255], THOR: [130, 180, 255],
    FENRIR: [170, 210, 255], KRAMPUS: [220, 50, 70], "THE RED SLEIGH": [255, 70, 70], "YULE STORM": [255, 60, 80],
    "SNOW GLOBE": [170, 230, 255], "GLACIER MAW": [140, 220, 255],
  };
  return t[n] ?? [255, 120, 90];
};

class LeaderboardScene extends Scene {
  tabs = [...(xmasActive() ? ["xmas"] : []), "whiteout", "quick", "pantheon", "daily", "campaign", "survival", "bossrush"];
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
    const tog = (k: "haptics" | "autofire" | "showFps" | "reducedFlash" | "hiVis") => () => {
      s[k] = !s[k];
      save.touch();
    };
    this.menu = new Menu([
      { label: "MUSIC", kind: "slider", value: () => s.music, change: step("music"), action: () => undefined },
      { label: "SOUND FX", kind: "slider", value: () => s.sfx, change: step("sfx"), action: () => undefined },
      { label: "SCREEN SHAKE", kind: "choice", value: () => s.shakeLevel, action: () => undefined,
        change: (dir) => {
          s.shakeLevel = cycle(["FULL", "REDUCED", "OFF"] as const, s.shakeLevel, dir);
          s.shake = s.shakeLevel !== "OFF";
          save.touch();
        } },
      { label: "REDUCED FLASH", kind: "toggle", value: () => s.reducedFlash, change: tog("reducedFlash"), action: () => undefined },
      { label: "HI-VIS ENEMY BULLETS", kind: "toggle", value: () => s.hiVis, change: tog("hiVis"), action: () => undefined },
      { label: "QUALITY", kind: "choice", value: () => s.quality, action: () => undefined,
        change: (dir) => {
          s.quality = cycle(["AUTO", "HIGH", "LOW"] as const, s.quality, dir);
          save.touch();
        } },
      { label: "TOUCH CONTROLS", kind: "choice", value: () => (save.data.lefty ? "LEFT-HANDED" : "RIGHT-HANDED"), action: () => undefined,
        change: () => {
          save.data.lefty = !save.data.lefty;
          save.touch();
        } },
      { label: "HAPTICS", kind: "toggle", value: () => s.haptics, change: tog("haptics"), action: () => undefined },
      { label: "AUTO-FIRE (KEYBOARD)", kind: "toggle", value: () => s.autofire, change: tog("autofire"), action: () => undefined },
      { label: "DIFFICULTY", kind: "choice", value: () => s.difficulty, action: () => undefined,
        change: (dir) => {
          const i = DIFFICULTY_ORDER.indexOf(s.difficulty);
          s.difficulty = DIFFICULTY_ORDER[(i + dir + DIFFICULTY_ORDER.length) % DIFFICULTY_ORDER.length];
          save.touch();
        } },
      { label: "LANGUAGE", kind: "choice", value: () => (save.data.lang ? LANG_NAME[save.data.lang as Lang] : `AUTO (${LANG_NAME[lang()]})`), action: () => undefined,
        change: (dir) => {
          const opts = ["", ...LANGS];
          save.data.lang = opts[(opts.indexOf(save.data.lang) + dir + opts.length) % opts.length];
          refreshLang();
          save.touch();
        } },
      { label: "SHOW FPS", kind: "toggle", value: () => s.showFps, change: tog("showFps"), action: () => undefined },
    ], W / 2, app.insets.top + 200, W - 100, 64, 10);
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
class RaidScene extends Scene {
  st: RaidState | null = raidCached();
  msg = "";
  constructor(app: App) {
    super(app);
    void raidState(true).then((r) => (this.st = r));
  }
  draw(d: Draw): void {
    backdrop(this.app, d, this.app.scene.game.loop.delta / 1000, 0.55);
    const top = this.app.insets.top;
    const st = this.st;
    const total = st?.total ?? 0;
    const f = Math.max(0, 1 - total / RAID_HP);
    const down = total >= RAID_HP;
    header(d, L.OVER, "COMMUNITY BOSS", "EVERY PILOT ON RUN.world FIGHTS THE SAME ONE", top + 120, [255, 90, 100]);
    const cy = top + 340;
    d.glow(L.OVER, W / 2, cy, 230, down ? GOLD : [255, 70, 60], 0.4 + 0.1 * Math.sin(this.t * 3));
    const key = this.app.scene.textures.exists("ai_boss_krampus_rage") ? "ai_boss_krampus_rage" : "ai_boss_krampus";
    if (this.app.scene.textures.exists(key)) {
      const im = this.app.scene.textures.get(key).getSourceImage() as HTMLImageElement;
      const sh = down ? 0 : Math.sin(this.t * 30) * (1 - f) * 2;
      d.tex(L.OVER, key, W / 2 + sh, cy + Math.sin(this.t * 1.5) * 6, 300 / Math.max(im.width, im.height), down ? 0.3 : 0, down ? 0.5 : 1);
    }
    d.glowText(L.OVER, RAID_NAME, W / 2, cy + 180, 30, down ? GOLD : [255, 110, 110], 0.5, 0.5, 1, "title");
    const br: Rect = { x: 50, y: cy + 214, w: W - 100, h: 22 };
    bar(d, L.OVER, br, f, [255, 70, 80], [40, 14, 20]);
    d.text(L.OVER, down ? "DEFEATED THIS WEEK!" : `${Math.max(0, RAID_HP - total).toLocaleString("en-US")} / ${RAID_HP.toLocaleString("en-US")} HP`, W / 2, br.y + 44, 15, WHITE, 0.5, 0.5, 1, "ui");
    d.text(L.OVER, st ? (st.online ? `${st.pilots} PILOT${st.pilots === 1 ? "" : "S"} HAVE JOINED THIS WEEK` : "OFFLINE: SHOWING YOUR DAMAGE ONLY") : "CONTACTING THE FLEET...", W / 2, br.y + 70, 13, GREY, 0.5, 0.5, 1, "narrow");
    d.text(L.OVER, `YOUR DAMAGE THIS WEEK: ${myRaidDamage().toLocaleString("en-US")}`, W / 2, br.y + 100, 16, GOLD, 0.5, 0.5, 1, "ui");
    let y = br.y + 140;
    if (st?.top.length) {
      d.text(L.OVER, "TOP DAMAGE DEALERS", W / 2, y, 13, GREY, 0.5, 0.5, 1, "narrow");
      st.top.forEach((e, i) => {
        d.text(L.OVER, `#${i + 1}  ${e.username.slice(0, 18)}`, 90, y + 28 + i * 26, 15, i === 0 ? GOLD : WHITE, 0, 0.5, 1, "narrow");
        d.text(L.OVER, e.score.toLocaleString("en-US"), W - 90, y + 28 + i * 26, 15, i === 0 ? GOLD : WHITE, 1, 0.5, 1, "ui");
      });
      y += 28 + st.top.length * 26 + 10;
    }
    for (const ln of wrap(d, "Every point of damage you deal to any boss, in any mode, also hits the Colossus. Bring it down together: everyone who helped gets +3 Flight Points. A new Colossus arrives every Monday.", W - 120, 14, "narrow")) {
      d.text(L.OVER, ln, W / 2, y + 10, 14, [200, 210, 235], 0.5, 0.5, 1, "narrow");
      y += 20;
    }
    const r: Rect = { x: W / 2 - 220, y: Math.min(H - this.app.insets.bottom - 110, y + 30), w: 440, h: 80 };
    if (claimable(st)) {
      if (button(d, this.inp, L.OVER, r, "CLAIM +3 FLIGHT POINTS", { primary: true, color: GOLD }, this.t)) {
        const ships = claim();
        this.audio.play("powerup");
        this.msg = ships.length ? `NEW SHIP: ${ships.join(", ")}` : "CLAIMED!";
      }
    } else if (button(d, this.inp, L.OVER, r, "JOIN THE FIGHT", { primary: true, color: [255, 90, 100], sub: "QUICK STORM - 3 MINUTES" }, this.t)) {
      this.audio.play("ui_select");
      this.app.goto(new ShipScene(this.app, "quick"));
    }
    if (this.msg) d.text(L.OVER, this.msg, W / 2, r.y - 16, 15, GOLD, 0.5, 0.5, 1, "ui");
    backButton(this, d, () => this.app.goto(new TitleScene(this.app)));
  }
}

// ===============================================================================================
class MissionsScene extends Scene {
  draw(d: Draw): void {
    backdrop(this.app, d, this.app.scene.game.loop.delta / 1000, 0.55);
    const top = this.app.insets.top;
    header(d, L.OVER, "DAILY MISSIONS", `NEW MISSIONS IN ${resetIn()}   -   +1 FLIGHT POINT EACH`, top + 120, AURORA);
    todaysMissions().forEach((m, i) => {
      const r: Rect = { x: 40, y: top + 210 + i * 150, w: W - 80, h: 130 };
      const done = missionDone(m);
      const p = missionProgress(m);
      panel(d, L.OVER, r, done ? GOLD : m.color, 0.8, 2, done);
      d.text(L.OVER, done ? "COMPLETE" : `MISSION ${i + 1}`, r.x + 24, r.y + 28, 13, done ? GOLD : GREY, 0, 0.5, 1, "narrow");
      d.text(L.OVER, m.text.toUpperCase(), r.x + 24, r.y + 62, 20, done ? GOLD : WHITE, 0, 0.5, 1, "ui");
      bar(d, L.OVER, { x: r.x + 24, y: r.y + 92, w: r.w - 170, h: 12 }, p / m.goal, done ? GOLD : m.color);
      d.text(L.OVER, `${p} / ${m.goal}`, r.x + r.w - 24, r.y + 98, 16, done ? GOLD : WHITE, 1, 0.5, 1, "ui");
    });
    d.text(L.OVER, "Progress adds up across every run today, in any mode.", W / 2, top + 690, 14, GREY, 0.5, 0.5, 1, "narrow");
    const r: Rect = { x: W / 2 - 220, y: top + 730, w: 440, h: 80 };
    if (button(d, this.inp, L.OVER, r, "PLAY QUICK STORM", { primary: true, color: [120, 230, 255], sub: "3 MINUTES" }, this.t)) {
      this.audio.play("ui_select");
      this.app.goto(new ShipScene(this.app, "quick"));
    }
    backButton(this, d, () => this.app.goto(new TitleScene(this.app)));
  }
}

// ===============================================================================================
const HOWTO: [string, RGB, string][] = [
  ["FLY", CYAN, "Phone: drag anywhere - your ship follows your finger without hiding under it. Keyboard: WASD / arrows. You fire automatically."],
  ["SNOW CACHES", ICE, "Snow drifts, frozen crates and gifts hide 24 Snow Surprises: gifts, monsters, secrets and twists. Collect them all in the Codex."],
  ["TRANSFORM", [255, 200, 80], "MODE (C) cycles Fighter, Strike Jet (fast, focused fire) and Bulwark (slow, a front shield blocks bullets)."],
  ["OVERDRIVE", [255, 120, 255], "Damage, kills and near-misses fill Overdrive. Trigger it (V) to unfold into your ship's Titan: a beam, homing plasma, no damage."],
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
  ["ART", ["Painted ships, bosses and liveries made with RUN AI from the HELIX ZERO concept", "Kenney (kenney.nl) - Space Shooter Redux & Extension, Planets, Particles (CC0)"]],
  ["AUDIO", ["Kenney - Sci-Fi, Impact & Interface Sounds, Synth Voice (CC0)", "Original soundtrack made for this game with RUN AI music"]],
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
