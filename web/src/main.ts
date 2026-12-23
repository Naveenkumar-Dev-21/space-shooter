// Boot: fonts -> loading screen -> atlas/sfx -> game. Music and extra backgrounds stream in afterwards.
import { loadAIArt, installAIArt, applyLiveries } from "./game/aiart";
import Phaser from "phaser";
import "./style.css";
import { W, setHeight, H } from "./core/config";
import { makeBaseTextures, makeFonts } from "./core/draw";
import { sfxFiles, MUSIC } from "./core/audio";
import { platform } from "./core/platform";
import { save } from "./core/save";
import { makeWinterTextures } from "./game/winter";
import { makeMythTextures } from "./game/mythart";
import { App, Params } from "./ui/scenes";

const BG = ["frost", "aurora", "olympus", "tide", "underworld", "helix", "ember", "abyss", "crimson"];

function params(): Params {
  const q = new URLSearchParams(location.search);
  return {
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
    this.load.on("progress", draw);
    this.load.once("complete", () => {
      g.destroy();
      t.destroy();
      t2.destroy();
    });
    // atlas pages live on the RUN CDN; boot() already fetched them and pointed the atlas JSON at blob URLs
    this.load.multiatlas("atlas", atlasData as unknown as string, ""); // Phaser accepts the parsed JSON object here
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
    // stream the rest in the background
    for (const b of BG) if (!this.textures.exists("bg_" + b)) this.load.image("bg_" + b, `assets/bg/${b}.jpg`);
    this.load.start();
    // music streams from the RUN CDN, title track first; Audio starts a track as soon as it is in the cache
    void (async () => {
      const order = [MUSIC.title, ...Object.values(MUSIC).filter((m) => m !== MUSIC.title)];
      for (const m of [...new Set(order)]) {
        if (this.cache.audio.exists("music_" + m)) continue;
        const url = await platform.cdnUrl(`music/${m}.mp3`);
        this.load.audio("music_" + m, url);
        this.load.start();
      }
    })();
  }
  update(_time: number, delta: number): void {
    this.app?.step(Math.min(delta / 1000, 1 / 30));
  }
}

let atlasData: unknown = null;
/** Atlas JSON ships with the build; its page images come from the CDN as blob URLs. */
async function loadAtlasData(): Promise<void> {
  const json = await (await fetch("assets/atlas/atlas.json")).json();
  await Promise.all(
    json.textures.map(async (t: { image: string }) => {
      t.image = await platform.cdnUrl(`atlas/${t.image}`);
    }),
  );
  atlasData = json;
}

async function boot(): Promise<void> {
  const aspect = window.innerHeight / Math.max(1, window.innerWidth);
  setHeight(aspect > 1.5 ? Math.round(Math.min(1600, Math.max(1280, W * aspect))) : 1280);
  await Promise.all([loadFonts(), platform.init()]);
  await Promise.all([save.load(), loadAtlasData()]);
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
