// DAILY STORM twists: one rule per day, picked from the day's seed, the same for every player.
import type { World } from "./world";
import type { RGB } from "../core/config";
import { daySeed } from "../core/rng";

export interface Twist {
  id: string;
  name: string;
  desc: string;
  color: RGB;
  apply: (w: World) => void;
}

export const TWISTS: Twist[] = [
  { id: "blizzard", name: "WHITE HELL", desc: "Heavier snow and constant wind. Score x1.25.", color: [200, 230, 255],
    apply: (w) => {
      w.twistSnow = 0.3;
      w.scoreMult *= 1.25;
    } },
  { id: "glass", name: "GLASS CANNON", desc: "+50% damage, but your hull is 40% thinner.", color: [255, 120, 90],
    apply: (w) => {
      const p = w.player;
      p.mods.dmg *= 1.5;
      p.maxHull = Math.round(p.maxHull * 0.6);
      p.hull = Math.min(p.hull, p.maxHull);
    } },
  { id: "gifts", name: "GIFT STORM", desc: "Snow caches fall twice as often.", color: [255, 215, 110],
    apply: (w) => {
      w.cacheRate = 2;
    } },
  { id: "overcharge", name: "OVERCHARGED", desc: "Overdrive fills twice as fast.", color: [255, 120, 255],
    apply: (w) => {
      w.player.mods.odGain *= 2;
    } },
  { id: "elite", name: "ELITE HUNT", desc: "Enemies are 25% tougher. Score x1.5.", color: [200, 120, 255],
    apply: (w) => {
      w.hpMult = 1.25;
      w.scoreMult *= 1.5;
    } },
];

/** Today's twist (stable for the whole UTC day). */
export function todaysTwist(): Twist {
  return TWISTS[(daySeed() >>> 3) % TWISTS.length];
}

/** "5H 12M" until the daily storm resets (the day key is UTC, so it resets at UTC midnight). */
export function resetIn(): string {
  const now = new Date();
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  const m = Math.max(0, Math.floor((next - now.getTime()) / 60000));
  return `${Math.floor(m / 60)}H ${(m % 60).toString().padStart(2, "0")}M`;
}
