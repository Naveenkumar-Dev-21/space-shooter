// Medals (achievements): checked when a run ends; shown in Codex > MEDALS.
import type { RGB } from "../core/config";
import { save } from "../core/save";
import { todayKey } from "../core/rng";
import { platform } from "../core/platform";
import type { World } from "./world";
import { myRaidDamage } from "./raid";

export interface RunCtx {
  w: World;
  mode: string;
  ship: string;
  challengeWon: boolean;
}
export interface Medal {
  id: string;
  name: string;
  desc: string;
  color: RGB;
  test: (c: RunCtx) => boolean;
}

const G = () => save.data.grades;
const beat = (c: RunCtx, name: string) => c.w.stats.grades.some(([n]) => n === name);
const GODS = ["ZEUS", "POSEIDON", "HADES", "ODIN", "THOR", "FENRIR"];
const XMAS = ["KRAMPUS", "THE RED SLEIGH", "YULE STORM"];
const ALL_BOSSES = [
  "DREADNOUGHT VX-9", "GEMINI TWINS", "CITADEL ARRAY", "LEVIATHAN", "MIRAGE ENGINE", "HIVE QUEEN", "ARES-7 WARFRAME",
  "OMEGA SINGULARITY", ...GODS, "SNOW GLOBE", "KRAMPUS", "GLACIER MAW", "THE RED SLEIGH", "YULE STORM",
];

export const MEDALS: Medal[] = [
  { id: "first", name: "FIRST FLIGHT", desc: "Finish your first run.", color: [150, 220, 255], test: () => true },
  { id: "s_rank", name: "FLAWLESS", desc: "Earn an S grade on any boss.", color: [255, 215, 110], test: (c) => c.w.stats.grades.some(([, g]) => g === "S") },
  { id: "yule", name: "MERRY WHITEOUT", desc: "Defeat YULE STORM.", color: [255, 80, 90], test: (c) => beat(c, "YULE STORM") },
  { id: "zero_yule", name: "BLADE OF THE STORM", desc: "Defeat YULE STORM flying HELIX ZERO.", color: [255, 90, 110], test: (c) => c.ship === "zero" && beat(c, "YULE STORM") },
  { id: "xmas_s", name: "NICE LIST", desc: "S-grade Krampus, the Red Sleigh and YULE STORM.", color: [120, 255, 160], test: () => XMAS.every((n) => G()[n] === "S") },
  { id: "xmas2026", name: "CHRISTMAS 2026", desc: "Defeat Krampus in the CHRISTMAS RAID (24-26 Dec 2026 only).", color: [255, 90, 100], test: (c) => c.mode === "xmas" && beat(c, "KRAMPUS") },
  { id: "pantheon", name: "GODSLAYER", desc: "Defeat all six gods of PANTHEON.", color: [255, 215, 110], test: () => GODS.every((n) => G()[n]) },
  { id: "bosses10", name: "BOSS HUNTER", desc: "Defeat 10 bosses in total.", color: [255, 150, 90], test: () => save.data.stats.bosses >= 10 },
  { id: "all_bosses", name: "THE GALLERY", desc: "Defeat every one of the 19 bosses.", color: [255, 215, 110], test: () => ALL_BOSSES.every((n) => G()[n]) },
  { id: "thief", name: "MASTER THIEF", desc: "Steal 5 boss forms in one run.", color: [200, 120, 255], test: (c) => Object.keys(c.w.player.forms).length >= 5 },
  { id: "overdrive", name: "OVERCLOCKED", desc: "Go Overdrive 5 times in one run.", color: [255, 120, 255], test: (c) => c.w.stats.titans >= 5 },
  { id: "grazer", name: "SNOWFLAKE DANCER", desc: "Graze 300 bullets in one run.", color: [200, 240, 255], test: (c) => c.w.grazes >= 300 },
  { id: "million", name: "MILLIONAIRE", desc: "Score 1,000,000 in a single run.", color: [255, 215, 110], test: (c) => c.w.score >= 1_000_000 },
  { id: "quick", name: "BLINK AND WIN", desc: "Win a QUICK STORM.", color: [120, 230, 255], test: (c) => c.mode === "quick" && c.w.result === "victory" },
  { id: "challenge", name: "CHALLENGE ACCEPTED", desc: "Beat a friend's challenge score.", color: [255, 200, 120], test: (c) => c.challengeWon },
  { id: "raider", name: "COLOSSUS BREAKER", desc: "Deal 100,000 damage to the community boss in one week.", color: [255, 90, 100], test: () => myRaidDamage() >= 100_000 },
  { id: "collector", name: "SNOW SCOUT", desc: "Find 14 Snow Surprises in the Codex.", color: [150, 220, 255], test: () => Object.keys(save.data.codex).length >= 14 },
  { id: "codex", name: "NOTHING LEFT BURIED", desc: "Complete the Snow Codex.", color: [110, 255, 200], test: () => Object.keys(save.data.codex).length >= 28 },
  { id: "week", name: "REGULAR", desc: "Fly on 7 different days.", color: [255, 200, 140], test: () => save.data.flight.days.length >= 7 },
];

/** Award every medal this run earned; returns the new ones. */
export function checkMedals(c: RunCtx): Medal[] {
  const got = save.data.medals;
  const fresh = MEDALS.filter((m) => !got[m.id] && m.test(c));
  for (const m of fresh) {
    got[m.id] = todayKey();
    platform.event("medal", { id: m.id });
  }
  if (fresh.length) save.touch();
  return fresh;
}
