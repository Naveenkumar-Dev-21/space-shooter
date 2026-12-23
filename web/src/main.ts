// Boot: fonts -> loading screen -> atlas/sfx -> game. Music and extra backgrounds stream in afterwards.
import { loadAIArt, installAIArt, applyLiveries, reapplyRage } from "./game/aiart";
import { loadBossVoices } from "./core/audio";
import { refreshLang } from "./core/i18n";
import Phaser from "phaser";
import "./style.css";
import { W, setHeight, H } from "./core/config";
import { makeBaseTextures, makeFonts, SKINS } from "./core/draw";
import { sfxFiles, MUSIC } from "./core/audio";
import { platform } from "./core/platform";
import { save } from "./core/save";
import { makeWinterTextures } from "./game/winter";
import { makeMythTextures } from "./game/mythart";
import { App, Params } from "./ui/scenes";

const LOAD_TIPS = [
  "TIP: Shoot the snow caches. Each one hides a surprise.",
  "TIP: Near-misses fill Overdrive faster.",
  "TIP: Your shield never recharges. Grab shield cells.",
  "TIP: Break a boss's glowing parts to stagger it.",
  "TIP: Every boss drops a core. Absorb it to steal its power.",
  "TIP: Play daily to earn Flight Points and unlock HELIX ZERO.",
  "TIP: QUICK STORM takes about three minutes.",
];
const BG = ["frost", "aurora", "olympus", "tide", "underworld", "helix", "ember", "abyss", "crimson"];

let shareParams: Record<string, string> | null = null;
function params(): Params {
  const q = new URLSearchParams(location.search);
  // a friend's challenge: from the RUN share link, or ?challenge=SCORE&cmode=MODE&cship=SHIP when testing locally
  const sp = shareParams ?? (q.has("challenge") ? { c: "1", score: q.get("challenge") ?? "0", mode: q.get("cmode") ?? "quick", ship: q.get("cship") ?? "vanguard", day: "", g: q.get("ghost") ?? "" } : null);
  const score = Number(sp?.score ?? 0);
  return {
    challenge: sp && score > 0 ? { score, mode: sp.mode ?? "whiteout", ship: sp.ship ?? "vanguard", day: sp.day ?? "", ghost: sp.g || undefined } : null,
    bot: q.has("bot"),
    god: q.has("god"),
    mode: q.get("mode"),
    ship: q.get("ship"),
    stage: Number(q.get("stage") ?? 0),
    speed: Number(q.get("speed") ?? 1),
  };
}

async function loadFonts(): Promise<void> {
  const list: [string, string][] = [
    ["Orbitron", "assets/fonts/Orbitron.ttf"],
    ["KenneyFuture", "assets/fonts/Kenney_Future.ttf"],
    ["KenneyFutureNarrow", "assets/fonts/Kenney_Future_Narrow.ttf"],
  ];
  await Promise.all(
    list.map(async ([name, url]) => {
      try {
        const f = new FontFace(name, `url(${url})`);
        await f.load();
        document.fonts.add(f);
      } catch (e) {
        console.warn("font failed", name, e);
      }
    }),
  );
}

class MainScene extends Phaser.Scene {
  app?: App;
  constructor() {
    super("main");
  }
  preload(): void {
    const g = this.add.graphics();
    const draw = (p: number) => {
      g.clear();
      g.fillStyle(0x02040c, 1);
      g.fillRect(0, 0, W, H);
      g.lineStyle(2, 0x46d2ff, 1);
      g.strokeRoundedRect(W / 2 - 200, H / 2 - 12, 400, 24, 8);
      g.fillStyle(0x46d2ff, 1);
      g.fillRoundedRect(W / 2 - 196, H / 2 - 8, 392 * p, 16, 6);
    };
    draw(0);
    const t = this.add.text(W / 2, H / 2 - 60, "HELIX VANGUARD", { fontFamily: "Orbitron", fontSize: "44px", color: "#46d2ff" }).setOrigin(0.5);
    const t2 = this.add.text(W / 2, H / 2 + 50, "WHITEOUT", { fontFamily: "Orbitron", fontSize: "26px", color: "#cfe8ff" }).setOrigin(0.5);
    const tip = this.add.text(W / 2, H / 2 + 120, LOAD_TIPS[Math.floor(Math.random() * LOAD_TIPS.length)], { fontFamily: "Orbitron", fontSize: "17px", color: "#8ca0c8", align: "center", wordWrap: { width: W - 120 } }).setOrigin(0.5, 0);
    this.load.on("progress", draw);
    this.load.once("complete", () => {
      g.destroy();
      t.destroy();
      t2.destroy();
      tip.destroy();
    });
    this.load.multiatlas("atlas", "assets/atlas/atlas.json", "assets/atlas/");
    loadAIArt(this);
    this.load.image("bg_frost", "assets/bg/frost.jpg");
    for (const f of sfxFiles()) this.load.audio("sfx_" + f, `assets/audio/sfx/${f}.mp3`);
  }
  create(): void {
    makeBaseTextures(this);
    makeWinterTextures(this);
    makeMythTextures(this);
    installAIArt(this);
    applyLiveries(this, save.data.livery);
    makeFonts(this);
    this.app = new App(this, params());
    (window as unknown as { __app: App }).__app = this.app;
    (window as unknown as { __save: typeof save; __lang: () => void }).__save = save; // test/debug probe
    (window as unknown as { __lang: () => void }).__lang = refreshLang;
    (window as unknown as { __skins: typeof SKINS }).__skins = SKINS; // test/debug probe
    // test/debug probe (used by the automated browser tests)
    (window as unknown as { __probe: () => unknown }).__probe = () => {
      const a = this.app as App;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const w = (a.cur as any).world as import("./game/world").World | undefined;
      if (!w) return { scene: a.cur.constructor.name };
      return {
        scene: a.cur.constructor.name, t: Math.round(w.playTime), stage: w.director.stageI, state: w.director.state,
        boss: w.boss?.name ?? null, phase: w.boss?.phase ?? null, score: w.score, kills: w.kills, surprises: w.stats.surprises,
        codex: w.stats.newCodex, forms: Object.keys(w.player.forms), perks: w.stats.perks, lives: w.player.lives,
        titans: w.stats.titans, result: w.result, ebullets: w.ebullets.active.length, fps: Math.round(a.fps),
      };
    };
    platform.funnel(2, "title_ready");
    // stream the rest in the background: title music first, then boss art, backgrounds and the other tracks
    this.load.audio("music_" + MUSIC.title, `assets/audio/music/${MUSIC.title}.mp3`);
    loadAIArt(this, "late");
    for (const b of BG) if (!this.textures.exists("bg_" + b)) this.load.image("bg_" + b, `assets/bg/${b}.jpg`);
    for (const m of Object.values(MUSIC)) if (m !== MUSIC.title && !this.cache.audio.exists("music_" + m)) this.load.audio("music_" + m, `assets/audio/music/${m}.mp3`);
    loadBossVoices(this);
    // point the skins at each painting as soon as it arrives (bosses, titans, shockwaves), not only after the
    // whole queue (music included) is done: otherwise early bosses are drawn with the old procedural art
    let pending = false;
    const reinstall = () => {
      pending = false;
      installAIArt(this);
      applyLiveries(this, save.data.livery);
      reapplyRage(this);
    };
    const onFile = (key: string) => {
      if (!key.startsWith("ai_") || pending) return;
      pending = true;
      this.time.delayedCall(0, reinstall);
    };
    this.load.on("filecomplete", onFile);
    this.load.once("complete", () => {
      this.load.off("filecomplete", onFile);
      reinstall();
    });
    this.load.start();
  }
  update(_time: number, delta: number): void {
    this.app?.step(Math.min(delta / 1000, 1 / 30));
  }
}

async function boot(): Promise<void> {
  const aspect = window.innerHeight / Math.max(1, window.innerWidth);
  setHeight(aspect > 1.5 ? Math.round(Math.min(1600, Math.max(1280, W * aspect))) : 1280);
  await Promise.all([loadFonts(), platform.init()]);
  await save.load();
  refreshLang();
  shareParams = await platform.launchParams();
  platform.funnel(1, "boot");
  new Phaser.Game({
    type: Phaser.AUTO,
    width: W,
    height: H,
    parent: "app",
    backgroundColor: "#02040c",
    scene: [MainScene],
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    input: { activePointers: 4 },
    render: { antialias: true, powerPreference: "high-performance" },
    fps: { target: 60 },
    audio: { disableWebAudio: false },
  });
}

void boot();
