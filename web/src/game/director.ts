// Stage director: wave generation and boss scheduling for WHITEOUT / Daily Storm / Campaign / Survival / Boss Rush.
import { W, H, CYAN, ICE, SNOW, SECTORS, RGB } from "../core/config";
import { rng } from "../core/rng";
import { Scout, Fighter, Tank, Sniper, Elite, Asteroid, Mine, SwarmGroup, Swarmer, Morpher, Splitter } from "./enemies";
import { BossClass, Dreadnought, Citadel, HiveQueen } from "./bosses";
import { Gemini, Leviathan, Mirage, Ares, Omega } from "./warbosses";
import { SnowCache, SnowGlobe, GlacierMaw, FrostBrute, GiantPresent, FROST } from "./winter";
import { Zeus, Poseidon, Hades, Odin, Thor, Fenrir } from "./myth";
import { Krampus, RedSleigh, YuleStorm } from "./yule";
import type { World } from "./world";

export const BOSSES: BossClass[] = [Dreadnought, Gemini, Citadel, Leviathan, Mirage, HiveQueen, Ares, Omega];
export const MYTH_BOSSES: BossClass[] = [Zeus, Poseidon, Hades, Odin, Thor, Fenrir];
export const WINTER_BOSSES: BossClass[] = [SnowGlobe, Krampus, GlacierMaw, RedSleigh];
export const ALL_BOSSES: BossClass[] = [
  Dreadnought, Gemini, Zeus, Citadel, Leviathan, Poseidon, Mirage, HiveQueen, Hades,
  Ares, Odin, Thor, Omega, Fenrir, SnowGlobe, Krampus, GlacierMaw, RedSleigh, YuleStorm,
];
const THEME_OF = new Map<BossClass, string>([
  [Zeus, "olympus"], [Poseidon, "tide"], [Hades, "underworld"], [Odin, "aurora"], [Thor, "aurora"], [Fenrir, "frost"],
  [SnowGlobe, "frost"], [Krampus, "crimson"], [GlacierMaw, "frost"], [RedSleigh, "aurora"], [YuleStorm, "aurora"],
]);
export const WAVES_PER_SECTOR = 3;

interface Stage {
  type: "wave" | "boss";
  n?: number;
  d?: number;
  sector?: number;
  belt?: boolean;
  boss?: BossClass;
  power?: number;
  title?: string;
  sub?: string;
  theme?: string;
  music?: string;
  snow?: number;
  winter?: boolean;
}

// squad: cost, unlock wave
const SQUADS: Record<string, [number, number]> = {
  scout_line: [5, 1],
  fighter_pair: [6, 1],
  asteroids: [4, 1],
  scout_flank: [5, 2],
  swarm: [8, 2],
  splitter: [8, 2],
  morphers: [10, 3],
  tank: [10, 3],
  fighter_wing: [11, 3],
  sniper: [8, 4],
  mines: [4, 5],
  elite: [18, 6],
};
const WINTER_SQUADS: Record<string, [number, number]> = { brute: [12, 3], wasps: [8, 1] };

export class Director {
  stageI = -1;
  state: "start" | "wave" | "clear" | "perk" | "warning" | "boss" | "boss_clear" | "done" = "start";
  timer = 1.2;
  schedule: [number, () => void][] = [];
  clock = 0;
  groups: SwarmGroup[] = [];
  waveNo = 0;
  bossNo = 0;
  stages: Stage[] | null;
  label = "";
  cacheT = 3;
  winter: boolean;
  pendingBoss: Stage | null = null;

  constructor(public world: World, public mode: string) {
    this.winter = mode === "whiteout" || mode === "daily" || mode === "prologue" || mode === "quick" || mode === "xmas";
    this.stages = this.buildStages();
  }

  buildStages(): Stage[] | null {
    if (this.mode === "prologue")
      return [{ type: "wave", n: 1, d: 5, title: "HELIX ZERO", sub: "PROLOGUE  -  THE FINAL MACHINE", theme: "frost", music: "level1", snow: 0.45, winter: true }];
    if (this.mode === "quick") {
      const boss = rng.pick(ALL_BOSSES.filter((b) => b !== SnowGlobe));
      return [
        { type: "wave", n: 1, d: 4, title: "QUICK STORM", sub: "ONE WAVE  -  ONE BOSS  -  ONE SCORE", theme: "frost", music: "level1", snow: 0.55, winter: true },
        { type: "boss", boss, power: 0.85, theme: THEME_OF.get(boss) ?? "frost", snow: 0.4, winter: true },
      ];
    }
    if (this.mode === "xmas")
      return [
        { type: "wave", n: 1, d: 2, title: "CHRISTMAS RAID", sub: "THE SKY IS RAINING GIFTS", theme: "frost", music: "level1", snow: 0.6, winter: true },
        { type: "boss", boss: RedSleigh, power: 0.85, theme: "aurora", snow: 0.5, winter: true },
        { type: "wave", n: 2, d: 4, title: "SILENT NIGHT", sub: "SOMETHING IS INSIDE THE BIG PRESENT", theme: "crimson", music: "level2", snow: 0.8, winter: true },
        { type: "boss", boss: Krampus, power: 0.95, theme: "crimson", snow: 0.6, winter: true },
      ];
    if (this.winter) {
      return [
        { type: "wave", n: 1, d: 2, title: "WHITEOUT", sub: "SOMETHING IS WAITING IN THE SNOW", theme: "frost", music: "level1", snow: 0.35, winter: true },
        { type: "boss", boss: SnowGlobe, power: 0.85, theme: "frost", snow: 0.5, winter: true },
        { type: "wave", n: 2, d: 4, belt: true, title: "WAVE 2", sub: "BLIZZARD WARNING", theme: "frost", music: "level1", snow: 0.85, winter: true },
        { type: "boss", boss: Krampus, power: 0.9, theme: "crimson", snow: 0.6, winter: true },
        { type: "wave", n: 3, d: 6, title: "WAVE 3", sub: "THE FROZEN FLEET", theme: "aurora", music: "level2", snow: 0.7, winter: true },
        { type: "boss", boss: GlacierMaw, power: 1, theme: "frost", snow: 0.8, winter: true },
        { type: "boss", boss: YuleStorm, power: 1, theme: "aurora", snow: 0.6, winter: true },
      ];
    }
    if (this.mode === "pantheon") {
      return [
        { type: "wave", n: 1, d: 3, title: "MOUNT OLYMPUS", sub: "THE GODS HAVE NOTICED YOU", theme: "olympus", music: "level1" },
        { type: "boss", boss: Zeus, power: 0.9, theme: "olympus" },
        { type: "boss", boss: Poseidon, power: 0.95, theme: "tide" },
        { type: "boss", boss: Hades, power: 1, theme: "underworld" },
        { type: "wave", n: 2, d: 6, title: "YGGDRASIL", sub: "THE NINE REALMS AWAKEN", theme: "aurora", music: "level2" },
        { type: "boss", boss: Odin, power: 1, theme: "aurora" },
        { type: "boss", boss: Thor, power: 1.05, theme: "aurora" },
        { type: "boss", boss: Fenrir, power: 1.1, theme: "frost", snow: 0.5 },
      ];
    }
    if (this.mode === "campaign") {
      const st: Stage[] = [];
      SECTORS.forEach((s, i) => {
        const n0 = i * WAVES_PER_SECTOR;
        st.push({ type: "wave", n: n0 + 1, d: n0 + 1, sector: i });
        st.push({ type: "wave", n: n0 + 2, d: n0 + 2, sector: i, belt: true });
        st.push({ type: "boss", boss: BOSSES[2 * i], power: 0.9, sector: i });
        st.push({ type: "wave", n: n0 + 3, d: n0 + 3, sector: i });
        st.push({ type: "boss", boss: BOSSES[2 * i + 1], power: 1, sector: i });
        void s;
      });
      return st;
    }
    if (this.mode === "bossrush")
      return ALL_BOSSES.map((b, i) => ({ type: "boss" as const, boss: b, power: 1 + 0.03 * i, sector: Math.floor(i / 2) % 4, theme: THEME_OF.get(b) }));
    return null;
  }

  stage(): Stage | null {
    if (this.stages) return this.stages[this.stageI] ?? null;
    const n = this.stageI + 1;
    const nb = ALL_BOSSES.length;
    if (n % 5 === 0) {
      const k = n / 5 - 1;
      const b = ALL_BOSSES[k % nb];
      return { type: "boss", boss: b, power: 1 + 0.25 * Math.floor(k / nb) + 0.02 * (k % nb), sector: Math.floor(k / 2) % 4, theme: THEME_OF.get(b) };
    }
    const wave = n - Math.floor(n / 5);
    return { type: "wave", n: wave, d: wave, sector: Math.floor((wave - 1) / 4) % 4, belt: wave % 4 === 2 };
  }

  totalWaves(): number {
    return this.stages ? this.stages.filter((s) => s.type === "wave").length : 0;
  }

  nextStage(): void {
    const w = this.world;
    this.stageI++;
    const st = this.stage();
    if (!st) {
      w.victory();
      this.state = "done";
      return;
    }
    const sec = SECTORS[st.sector ?? 0];
    w.bg.setTheme(st.theme ?? sec.theme);
    w.bg.snow = Math.min(1, (st.snow ?? (this.winter ? 0.5 : 0)) + (this.winter ? w.twistSnow : 0));
    w.winterWeather = !!st.winter;
    if (st.type === "wave") {
      this.waveNo = st.n!;
      const d = st.d!;
      w.hpScale = 1 + 0.07 * (d - 1);
      w.rateScale = 1 + 0.035 * (d - 1);
      const total = this.totalWaves();
      this.label = total ? `WAVE ${st.n} / ${total}` : `WAVE ${st.n}`;
      w.audio.music(st.music ?? sec.music);
      const sub = st.sub ?? (this.mode === "campaign" && (st.n! - 1) % WAVES_PER_SECTOR === 0 ? sec.title : st.belt ? "ASTEROID BELT" : "");
      w.banner(st.title ?? `WAVE ${st.n}`, this.winter ? ICE : CYAN, 2.4, w.twist && st.n === 1 ? `TODAY'S TWIST: ${w.twist.name}  -  ${w.twist.desc.toUpperCase()}` : sub);
      w.audio.play("wave");
      this.schedule = this.makeWave(d, !!st.belt);
      if (this.winter) {
        this.cacheT = 2.5;
        for (let i = 0; i < 2; i++) this.schedule.push([1.2 + i * 2.2, () => w.spawn(new SnowCache(w, rng.range(100, W - 100), -50))]);
        this.schedule.sort((a, b) => a[0] - b[0]);
        if (st.n === 3) {
          w.bg.gust = rng.sign() * 220;
          w.startWhiteout(2.5);
        }
      }
      this.clock = 0;
      this.state = "wave";
    } else {
      this.bossNo++;
      const total = this.stages ? this.stages.filter((s) => s.type === "boss").length : 0;
      this.label = this.mode === "bossrush" ? `BOSS ${this.bossNo} / ${total}` : "BOSS";
      const probe = new st.boss!(w, st.power);
      w.warning(probe.name);
      w.audio.music(null);
      this.pendingBoss = st;
      this.state = "warning";
      this.timer = 3.6;
    }
  }

  update(dt: number): void {
    const w = this.world;
    for (const g of this.groups) g.update(dt, w.player);
    this.groups = this.groups.filter((g) => g.t < 14);
    if (this.state === "start") {
      this.timer -= dt;
      if (this.timer <= 0) this.nextStage();
    } else if (this.state === "wave") {
      this.clock += dt;
      while (this.schedule.length && this.schedule[0][0] <= this.clock) this.schedule.shift()![1]();
      if (this.winter) {
        this.cacheT -= dt;
        if (this.cacheT <= 0) {
          this.cacheT = rng.range(4, 6.5) / w.cacheRate;
          w.spawn(new SnowCache(w, rng.range(80, W - 80), -50));
        }
      }
      const hostiles = w.enemies.filter((e) => !e.isHazard);
      if (!this.schedule.length && !hostiles.length && !w.pendingCount()) {
        this.state = "clear";
        this.timer = 2.4;
        w.waveCleared(this.waveNo);
      } else if (!this.schedule.length && this.clock > 120) for (const e of hostiles) e.alive = false;
    } else if (this.state === "clear") {
      this.timer -= dt;
      if (this.timer <= 0) {
        if (this.perkDue()) {
          this.state = "perk";
          w.offerPerks();
        } else this.nextStage();
      }
    } else if (this.state === "perk") {
      // world resumes us via perkChosen()
    } else if (this.state === "warning") {
      this.timer -= dt;
      if (this.timer <= 0 && this.pendingBoss) {
        const st = this.pendingBoss;
        // Snow Surprise: in winter modes some bosses arrive gift-wrapped
        if (this.winter && (st.boss === Krampus || st.boss === GlacierMaw || st.boss === YuleStorm)) w.spawn(new GiantPresent(w, st.boss!, st.power ?? 1));
        else {
          w.audio.music("boss");
          w.spawnBoss(new st.boss!(w, st.power));
        }
        this.state = "boss";
      }
    } else if (this.state === "boss") {
      if (!w.boss && !w.globeEscapee) {
        this.state = "boss_clear";
        this.timer = 4.5;
      }
    } else if (this.state === "boss_clear") {
      this.timer -= dt;
      if (this.timer <= 0) {
        if ((this.mode === "bossrush" || this.mode === "pantheon") && this.stages && this.stageI + 1 < this.stages.length) {
          this.state = "perk";
          w.offerPerks();
        } else this.nextStage();
      }
    }
  }

  perkDue(): boolean {
    if (this.mode === "survival") return this.waveNo % 2 === 0;
    if (this.mode === "quick") return false;
    return true;
  }

  perkChosen(): void {
    if (this.state === "perk") this.nextStage();
  }

  makeWave(d: number, belt: boolean): [number, () => void][] {
    const sched: [number, () => void][] = [];
    let budget = 16 + 7 * d;
    if (belt) budget = Math.floor(budget * 0.6);
    let t = 1.5;
    const gap = Math.max(1.6, 4.6 - 0.22 * d);
    const all: Record<string, [number, number]> = this.winter ? { ...SQUADS, ...WINTER_SQUADS } : SQUADS;
    const options = Object.keys(all).filter((k) => all[k][1] <= d);
    const guaranteed: Record<number, string> = this.winter ? { 3: "brute", 5: "morphers", 7: "elite" } : { 2: "splitter", 3: "morphers", 4: "tank", 5: "sniper", 7: "elite", 9: "elite", 12: "elite" };
    if (guaranteed[d]) {
      sched.push([t + 3, this.squad(guaranteed[d])]);
      budget -= all[guaranteed[d]][0];
    }
    let guard = 0;
    while (budget > 0 && guard++ < 200) {
      const k = rng.pick(options);
      if (k === "elite" && rng.chance(0.5)) continue;
      sched.push([t, this.squad(k)]);
      budget -= all[k][0];
      t += gap * rng.range(0.75, 1.25) * (k === "asteroids" || k === "mines" ? 0.5 : 1);
    }
    if (belt) for (let i = 0; i < Math.floor(t / 1.1) + 8; i++) sched.push([1 + i * 1.1, this.squad("rock")]);
    sched.sort((a, b) => a[0] - b[0]);
    return sched;
  }

  squad(kind: string): () => void {
    const w = this.world;
    return () => {
      if (kind === "scout_line") {
        const x0 = rng.range(140, W - 140);
        for (let i = 0; i < 5; i++) w.spawnLater(i * 0.18, () => new Scout(w, x0 + (i - 2) * 44, -40 - i * 10));
      } else if (kind === "scout_flank") {
        const side = rng.sign();
        for (let i = 0; i < 4; i++) w.spawnLater(i * 0.22, () => new Scout(w, side < 0 ? -40 : W + 40, rng.range(80, 300)));
      } else if (kind === "fighter_pair") {
        const x0 = rng.range(200, W - 200);
        for (const s of [-1, 1]) w.spawn(new Fighter(w, x0 + s * 80, -60));
      } else if (kind === "fighter_wing") {
        const ys = [130, 210, 290, 370];
        for (let i = 0; i < 4; i++) w.spawnLater(i * 0.3, () => new Fighter(w, 110 + (i * (W - 220)) / 3, -60, ys[i % 2]));
      } else if (kind === "swarm" || kind === "wasps") {
        const n = 8 + Math.min(6, Math.floor(this.waveNo / 3));
        const g = new SwarmGroup(rng.range(200, W - 200), -80, rng.sign() * 110);
        this.groups.push(g);
        for (let i = 0; i < n; i++) {
          const s = new Swarmer(w, g, i, n);
          if (kind === "wasps") {
            s.frame = "enemies/ufoBlue";
            s.color = FROST;
            s.shape = "flake";
          }
          w.spawn(s);
        }
      } else if (kind === "tank") w.spawn(new Tank(w, rng.range(160, W - 160), -80));
      else if (kind === "brute") w.spawn(new FrostBrute(w, rng.range(160, W - 160), -80));
      else if (kind === "sniper") for (let i = 0; i < 2; i++) w.spawnLater(i * 0.8, () => new Sniper(w, rng.range(90, W - 90), 0));
      else if (kind === "elite") {
        w.spawn(new Elite(w, rng.range(200, W - 200), -80));
        w.fx.text(W / 2, 260, "ELITE INBOUND", [200, 120, 255], 26, 1.6, 0);
        w.audio.play("teleport");
      } else if (kind === "asteroids") {
        for (let i = 0; i < 4; i++) w.spawnLater(i * 0.4, () => new Asteroid(w, rng.range(50, W - 50), -70, rng.pick(["big", "med", "med"])));
      } else if (kind === "rock") w.spawn(new Asteroid(w, rng.range(40, W - 40), -70, rng.pick(["big", "big", "med", "small"])));
      else if (kind === "mines") for (let i = 0; i < 4; i++) w.spawn(new Mine(w, rng.range(80, W - 80), -30 - i * 60));
      else if (kind === "morphers") {
        const n = 2 + (this.waveNo >= 7 ? 1 : 0);
        for (let i = 0; i < n; i++) w.spawnLater(i * 0.5, () => new Morpher(w, rng.range(100, W - 100), -50));
      } else if (kind === "splitter") w.spawn(new Splitter(w, rng.range(150, W - 150), -50));
    };
  }
}

export { H, SNOW };
export type { RGB };
