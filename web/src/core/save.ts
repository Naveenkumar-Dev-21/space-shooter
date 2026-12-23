// Player save: settings, high scores, the Snow Surprise codex, daily gifts, unlocks and stats.
// Stored as one JSON string in RUN appStorage (cloud, per player). Writes are debounced and retried.
import { platform } from "./platform";
import { todayKey } from "./rng";
import { SHIPS, SHIP_ORDER } from "./config";

export interface ScoreEntry {
  score: number;
  ship: string;
  reached: string;
  date: string;
}

export interface SaveData {
  v: number;
  settings: {
    music: number;
    sfx: number;
    shake: boolean;
    haptics: boolean;
    difficulty: string;
    showFps: boolean;
    autofire: boolean;
    touchOffset: number;
    quality: "AUTO" | "HIGH" | "LOW";
    shakeLevel: "FULL" | "REDUCED" | "OFF";
    reducedFlash: boolean;
    hiVis: boolean;
  };
  scores: Record<string, ScoreEntry[]>;
  codex: Record<string, number>; // surprise id -> times found
  gift: { last: string; streak: number; total: number; pending: string };
  daily: { day: string; best: number; tries: number };
  stats: { runs: number; kills: number; bosses: number; titans: number; surprises: number; playSeconds: number };
  unlocks: { ships: string[]; skins: string[]; skin: string; perks: string[] };
  livery: Record<string, string>; // ship key -> livery key
  missions: { day: string; progress: Record<string, number>; done: string[] };
  raid: { week: string; dmg: number; claimed: boolean };
  medals: Record<string, string>; // achievement id -> date earned
  lang: string; // "" = auto
  lefty: boolean;
  events: Record<string, string>; // limited-time event id -> date first played
  tutorial: boolean;
  prologue: boolean; // first-launch HELIX ZERO prologue seen
  lastShip: string;
  grades: Record<string, string>; // best grade per boss
  flight: { points: number; days: string[]; storms: string[]; trial: string };
}

export function defaultSave(): SaveData {
  return {
    v: 1,
    settings: { music: 0.7, sfx: 0.8, shake: true, haptics: true, difficulty: "NORMAL", showFps: false, autofire: true, touchOffset: 90,
      quality: "AUTO", shakeLevel: "FULL", reducedFlash: false, hiVis: false },
    scores: {},
    codex: {},
    gift: { last: "", streak: 0, total: 0, pending: "" },
    daily: { day: "", best: 0, tries: 0 },
    stats: { runs: 0, kills: 0, bosses: 0, titans: 0, surprises: 0, playSeconds: 0 },
    unlocks: { ships: ["vanguard", "interceptor", "bulwark"], skins: ["default"], skin: "default", perks: [] },
    livery: {},
    missions: { day: "", progress: {}, done: [] },
    raid: { week: "", dmg: 0, claimed: false },
    medals: {},
    lang: "",
    lefty: false,
    events: {},
    tutorial: false,
    prologue: false,
    lastShip: "vanguard",
    grades: {},
    flight: { points: 0, days: [], storms: [], trial: "" },
  };
}

const KEY = "helix_save";

function merge<T extends object>(base: T, loaded: Partial<T>): T {
  const out: any = Array.isArray(base) ? [...(loaded as any)] : { ...base };
  if (!loaded || typeof loaded !== "object") return base;
  for (const k of Object.keys(loaded)) {
    const bv = (base as any)[k];
    const lv = (loaded as any)[k];
    if (bv && typeof bv === "object" && !Array.isArray(bv) && lv && typeof lv === "object") out[k] = merge(bv, lv);
    else if (lv !== undefined) out[k] = lv;
  }
  return out;
}

class SaveStore {
  data: SaveData = defaultSave();
  dirty = false;
  private timer = 0;
  private saving = false;

  async load(): Promise<void> {
    try {
      const raw = await platform.load(KEY);
      if (raw) {
        const loaded = JSON.parse(raw);
        this.data = merge(defaultSave(), loaded);
        // older saves only had an on/off shake toggle
        if (loaded?.settings && loaded.settings.shakeLevel === undefined && loaded.settings.shake === false) this.data.settings.shakeLevel = "OFF";
      }
    } catch (e) {
      console.warn("[save] could not load save; playing on defaults without overwriting", e);
    }
  }

  touch(): void {
    this.dirty = true;
    this.timer = 1.5;
  }

  /** Called every frame; flushes a debounced write. */
  update(dt: number): void {
    if (!this.dirty || this.saving) return;
    this.timer -= dt;
    if (this.timer <= 0) void this.flush();
  }

  async flush(): Promise<void> {
    if (!this.dirty || this.saving) return;
    this.saving = true;
    this.dirty = false;
    const ok = await platform.save(KEY, JSON.stringify(this.data));
    this.saving = false;
    if (!ok && platform.available) {
      this.dirty = true;
      this.timer = 10;
    }
  }

  /** Insert a score into the local top list; returns rank (1-based) or 0. */
  submit(mode: string, entry: ScoreEntry): number {
    if (entry.score <= 0) return 0;
    const list = (this.data.scores[mode] ??= []);
    list.push(entry);
    list.sort((a, b) => b.score - a.score);
    list.length = Math.min(list.length, 8);
    this.touch();
    const i = list.indexOf(entry);
    return i >= 0 ? i + 1 : 0;
  }

  best(mode: string): number {
    return this.data.scores[mode]?.[0]?.score ?? 0;
  }

  shipUnlocked(key: string): boolean {
    const s = SHIPS[key];
    return !!s && s.unlock <= this.data.flight.points;
  }
  /** Award Flight Points; returns the names of ships newly unlocked by them. */
  addFlightPoints(n: number): string[] {
    const before = this.data.flight.points;
    this.data.flight.points += n;
    this.touch();
    return SHIP_ORDER.filter((k) => SHIPS[k].unlock > before && SHIPS[k].unlock <= this.data.flight.points).map((k) => SHIPS[k].name);
  }
  nextUnlock(): { name: string; need: number } | null {
    const k = SHIP_ORDER.find((k) => SHIPS[k].unlock > this.data.flight.points);
    return k ? { name: SHIPS[k].name, need: SHIPS[k].unlock } : null;
  }

  /** Distinct days the player has flown (unlocks liveries). */
  daysFlown(): number {
    return this.data.flight.days.length;
  }

  giftAvailable(): boolean {
    return this.data.gift.last !== todayKey();
  }
}

export const save = new SaveStore();
