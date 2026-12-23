// Daily missions: three goals a day (same for everyone, from the day's seed). Progress adds up across runs that
// day; each finished mission pays one Flight Point.
import type { RGB } from "../core/config";
import { save } from "../core/save";
import { todayKey, daySeed } from "../core/rng";
import type { World } from "./world";

export type MissionStat = "kills" | "bosses" | "forms" | "surprises" | "titans" | "sgrades" | "grazes" | "daily" | "quick";
interface MissionDef {
  stat: MissionStat;
  goals: number[];
  text: (n: number) => string;
  color: RGB;
}
const POOL: MissionDef[] = [
  { stat: "kills", goals: [120, 200, 300], text: (n) => `Destroy ${n} enemies`, color: [255, 150, 90] },
  { stat: "bosses", goals: [2, 3, 4], text: (n) => `Defeat ${n} bosses`, color: [255, 90, 110] },
  { stat: "forms", goals: [2, 3], text: (n) => `Steal ${n} boss forms`, color: [255, 210, 90] },
  { stat: "surprises", goals: [6, 10, 14], text: (n) => `Open ${n} Snow Surprises`, color: [150, 220, 255] },
  { stat: "titans", goals: [3, 5], text: (n) => `Go Overdrive ${n} times`, color: [255, 120, 255] },
  { stat: "sgrades", goals: [1, 2], text: (n) => `Earn ${n} S grade${n > 1 ? "s" : ""} on bosses`, color: [255, 215, 110] },
  { stat: "grazes", goals: [100, 200], text: (n) => `Graze ${n} bullets`, color: [200, 240, 255] },
  { stat: "daily", goals: [1], text: () => "Fly today's DAILY STORM", color: [110, 255, 200] },
  { stat: "quick", goals: [1], text: () => "Win a QUICK STORM", color: [120, 230, 255] },
];

export interface Mission {
  id: string;
  stat: MissionStat;
  goal: number;
  text: string;
  color: RGB;
}

/** Today's three missions. */
export function todaysMissions(): Mission[] {
  let h = daySeed() ^ 0x9e3779b9;
  const next = () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 3266489909) >>> 0;
    return (h ^= h >>> 16) >>> 0;
  };
  const pool = [...POOL];
  const out: Mission[] = [];
  while (out.length < 3 && pool.length) {
    const def = pool.splice(next() % pool.length, 1)[0];
    const goal = def.goals[next() % def.goals.length];
    out.push({ id: `${def.stat}_${goal}`, stat: def.stat, goal, text: def.text(goal), color: def.color });
  }
  return out;
}

function state(): { day: string; progress: Record<string, number>; done: string[] } {
  const m = save.data.missions;
  if (m.day !== todayKey()) {
    save.data.missions = { day: todayKey(), progress: {}, done: [] };
    save.touch();
  }
  return save.data.missions;
}

export function missionProgress(m: Mission): number {
  return Math.min(m.goal, state().progress[m.stat] ?? 0);
}
export function missionDone(m: Mission): boolean {
  return state().done.includes(m.id);
}

/** Add one finished run to today's mission progress; returns the missions it completed. */
export function recordRun(w: World, mode: string): Mission[] {
  const st = state();
  const add: Record<MissionStat, number> = {
    kills: w.kills,
    bosses: w.bossesKilled,
    forms: Object.keys(w.player.forms).length,
    surprises: w.stats.surprises,
    titans: w.stats.titans,
    sgrades: w.stats.grades.filter(([, g]) => g === "S").length,
    grazes: w.grazes,
    daily: mode === "daily" ? 1 : 0,
    quick: mode === "quick" && w.result === "victory" ? 1 : 0,
  };
  for (const k of Object.keys(add) as MissionStat[]) if (add[k]) st.progress[k] = (st.progress[k] ?? 0) + add[k];
  const fresh = todaysMissions().filter((m) => !st.done.includes(m.id) && (st.progress[m.stat] ?? 0) >= m.goal);
  for (const m of fresh) st.done.push(m.id);
  save.touch();
  return fresh;
}
