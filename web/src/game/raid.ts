// COMMUNITY BOSS: one giant Krampus per week whose health every player shares. Each run's boss damage is added to
// the player's weekly total and submitted to the "raid" leaderboard (keep-best, so the running total always lands);
// summing that board gives the community's total damage. When it passes RAID_HP the boss falls for everyone.
import { save } from "../core/save";
import { platform, LbEntry } from "../core/platform";

export const RAID_HP = 2_500_000;
export const RAID_NAME = "KRAMPUS COLOSSUS";

/** ISO-style week key in UTC, e.g. "2026-W52" (matches the leaderboard's weekly period closely enough). */
export function weekKey(d = new Date()): string {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  const wk = Math.ceil(((t.getTime() - y0.getTime()) / 86400000 + 1) / 7);
  return `${t.getUTCFullYear()}-W${String(wk).padStart(2, "0")}`;
}

function mine(): { week: string; dmg: number; claimed: boolean } {
  if (save.data.raid.week !== weekKey()) {
    save.data.raid = { week: weekKey(), dmg: 0, claimed: false };
    save.touch();
  }
  return save.data.raid;
}
export function myRaidDamage(): number {
  return mine().dmg;
}

export interface RaidState {
  total: number;
  top: LbEntry[];
  pilots: number;
  online: boolean;
}
let cache: RaidState | null = null;
let cacheAt = 0;

/** Community total (cached for a minute). Offline it is just this player's damage. */
export async function raidState(force = false): Promise<RaidState> {
  if (cache && !force && Date.now() - cacheAt < 60000) return cache;
  const all = await platform.allScores("raid", "weekly");
  const own = mine().dmg;
  if (!all) cache = { total: own, top: [], pilots: own > 0 ? 1 : 0, online: false };
  else {
    const total = Math.max(own, all.reduce((a, e) => a + e.score, 0));
    cache = { total, top: all.slice(0, 5), pilots: all.length, online: true };
  }
  cacheAt = Date.now();
  return cache;
}
export function raidCached(): RaidState | null {
  return cache;
}

/** Add a run's boss damage to the weekly total and submit it. */
export async function contribute(dmg: number, seconds: number): Promise<void> {
  if (dmg <= 0) return;
  const m = mine();
  m.dmg += Math.floor(dmg);
  save.touch();
  if (cache) cache.total += Math.floor(dmg);
  await platform.submitScore("raid", m.dmg, Math.max(10, seconds), { kind: "raid" });
}

/** +3 Flight Points once per week after the community boss falls. */
export function claimable(st: RaidState | null): boolean {
  const m = mine();
  return !!st && st.total >= RAID_HP && m.dmg > 0 && !m.claimed;
}
export function claim(): string[] {
  const m = mine();
  m.claimed = true;
  save.touch();
  return save.addFlightPoints(3);
}
