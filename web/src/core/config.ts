// Shared constants for HELIX VANGUARD: WHITEOUT (portrait, 720 wide; height adapts to the device aspect).
export const TITLE = "HELIX VANGUARD";
export const SUBTITLE = "WHITEOUT";
/** RUN.world jam entry (Snow Surprise) for the in-game Vote buttons. */
export const JAM = { slug: "winterjam", gameId: "YBQ8Rk9bEJKanrxGolou" };
export const W = 720;
export let H = 1280;
export function setHeight(h: number): void {
  H = h;
}

// ---- colours -------------------------------------------------------------------------
export type RGB = [number, number, number];
export const hex = (c: RGB): number => (c[0] << 16) | (c[1] << 8) | c[2];
export const css = (c: RGB, a = 1): string => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
export const mix = (a: RGB, b: RGB, t: number): RGB => [
  Math.round(a[0] + (b[0] - a[0]) * t),
  Math.round(a[1] + (b[1] - a[1]) * t),
  Math.round(a[2] + (b[2] - a[2]) * t),
];

export const CYAN: RGB = [70, 210, 255];
export const MAGENTA: RGB = [255, 70, 200];
export const ORANGE: RGB = [255, 150, 50];
export const GOLD: RGB = [255, 210, 90];
export const RED: RGB = [255, 70, 80];
export const GREEN: RGB = [90, 255, 150];
export const PURPLE: RGB = [170, 90, 255];
export const VIOLET: RGB = [190, 90, 255];
export const PINK: RGB = [255, 90, 170];
export const WHITE: RGB = [255, 255, 255];
export const GREY: RGB = [140, 150, 175];
export const DIM: RGB = [60, 70, 100];
export const ICE: RGB = [150, 220, 255];
export const SNOW: RGB = [235, 245, 255];
export const AURORA: RGB = [110, 255, 200];

// ---- ships ----------------------------------------------------------------------------
export interface ShipCfg {
  key: string;
  name: string;
  sprite: string;
  speed: number;
  hull: number;
  shield: number;
  dashCd: number;
  desc: string;
  color: RGB;
  wing: string; // transformation wing piece
  wingTint: RGB;
  unlock: number; // Flight Points needed (0 = starter)
  passive: string;
  pierces: string; // which warded bosses this ship cuts through
  mecha?: boolean; // HELIX ZERO: mecha transformation with sword slashes
}
export const SHIPS: Record<string, ShipCfg> = {
  vanguard: {
    key: "vanguard", name: "VANGUARD", sprite: "player/playerShip1_blue", speed: 420, hull: 100, shield: 100,
    dashCd: 1.1, desc: "Balanced all-rounder.", color: CYAN, unlock: 0,
    wing: "bosses/parts/spaceParts_014", wingTint: [120, 220, 255], passive: "No weaknesses.", pierces: "",
  },
  interceptor: {
    key: "interceptor", name: "INTERCEPTOR", sprite: "player/playerShip2_blue", speed: 470, hull: 80, shield: 80,
    dashCd: 0.85, desc: "Fast and agile. Fragile hull.", color: [255, 200, 80], unlock: 0,
    wing: "bosses/parts/spaceParts_012", wingTint: [255, 200, 90], passive: "Quick dash recovery.", pierces: "",
  },
  bulwark: {
    key: "bulwark", name: "BULWARK", sprite: "player/playerShip3_blue", speed: 360, hull: 140, shield: 130,
    dashCd: 1.4, desc: "Heavy armour, slow and steady.", color: GREEN, unlock: 0,
    wing: "bosses/parts/spaceParts_029", wingTint: [140, 255, 170], passive: "Thickest hull and shield.", pierces: "",
  },
  lancer: {
    key: "lancer", name: "NOVA LANCER", sprite: "player/playerShip1_red", speed: 430, hull: 100, shield: 90,
    dashCd: 1.0, desc: "Every shot punches through.", color: [255, 110, 90], unlock: 2,
    wing: "bosses/parts/spaceParts_097", wingTint: [255, 150, 140], passive: "Shots pierce +1 target, +10% damage.", pierces: "OMEGA",
  },
  wraith: {
    key: "wraith", name: "WRAITH", sprite: "player/playerShip2_green", speed: 480, hull: 80, shield: 90,
    dashCd: 0.6, desc: "A ghost in the storm.", color: [120, 255, 190], unlock: 3,
    wing: "bosses/parts/spaceParts_029", wingTint: [150, 255, 200], passive: "Longer dashes, 2x graze rewards.", pierces: "MIRAGE",
  },
  aurora: {
    key: "aurora", name: "AURORA", sprite: "player/playerShip3_green", speed: 400, hull: 110, shield: 140,
    dashCd: 1.1, desc: "Carries the northern light.", color: [110, 255, 200], unlock: 5,
    wing: "bosses/parts/spaceParts_031", wingTint: [170, 255, 220], passive: "Shield pickups overcharge (+40 max), +1 bomb.", pierces: "KRAMPUS",
  },
  valkyrie: {
    key: "valkyrie", name: "VALKYRIE", sprite: "player/playerShip2_orange", speed: 470, hull: 100, shield: 100,
    dashCd: 0.9, desc: "Chooser of the slain.", color: [255, 170, 80], unlock: 7,
    wing: "bosses/parts/spaceParts_012", wingTint: [255, 190, 120], passive: "Missiles deal 2x damage, +6 missiles.", pierces: "ODIN, THOR, FENRIR",
  },
  olympian: {
    key: "olympian", name: "OLYMPIAN", sprite: "player/playerShip1_orange", speed: 430, hull: 110, shield: 110,
    dashCd: 1.0, desc: "Forged on Mount Olympus.", color: GOLD, unlock: 9,
    wing: "bosses/parts/spaceParts_014", wingTint: [255, 220, 120], passive: "Starts at weapon level 2, +10% damage, 1.5x magnet.", pierces: "ZEUS, POSEIDON, HADES",
  },
  zero: {
    key: "zero", name: "HELIX ZERO", sprite: "zero_jet", speed: 500, hull: 170, shield: 170,
    dashCd: 0.6, desc: "The final machine. Transforms into a sword-wielding mecha.", color: [255, 80, 90], unlock: 12,
    wing: "bosses/parts/spaceParts_097", wingTint: [255, 255, 255], mecha: true,
    passive: "+35% damage, 1.5x Overdrive. MECHA mode slashes with an energy blade.", pierces: "EVERY WARD",
  },
};
/** The Overdrive form's display name for a ship (HELIX ZERO has its own). */
export const titanName = (s: ShipCfg): string => (s.mecha ? "ZERO REQUIEM" : `${s.name} TITAN`);
export const SHIP_ORDER = ["vanguard", "interceptor", "bulwark", "lancer", "wraith", "aurora", "valkyrie", "olympian", "zero"];
/** Ship key -> warded bosses it pierces (by boss name). */
export const WARDS: Record<string, string[]> = {
  ZEUS: ["olympian"], POSEIDON: ["olympian"], HADES: ["olympian"],
  ODIN: ["valkyrie"], THOR: ["valkyrie"], FENRIR: ["valkyrie"],
  KRAMPUS: ["aurora"], "MIRAGE ENGINE": ["wraith"], "OMEGA SINGULARITY": ["lancer"],
};

export interface WeaponCfg {
  name: string;
  color: RGB;
  icon: string;
  desc: string;
}
export const WEAPONS: Record<string, WeaponCfg> = {
  pulse: { name: "PULSE LASER", color: [90, 190, 255], icon: "ui/powerups/powerupBlue_bolt", desc: "Rapid twin lasers" },
  plasma: { name: "PLASMA LANCE", color: [90, 255, 150], icon: "ui/powerups/powerupGreen_bolt", desc: "Piercing heavy bolts" },
  scatter: { name: "ION SCATTER", color: [255, 140, 60], icon: "ui/powerups/powerupRed_bolt", desc: "Short-range spread" },
};
export const WEAPON_ORDER = ["pulse", "plasma", "scatter"];
export const MAX_WEAPON_LEVEL = 5;

// enemy damage, enemy hp, enemy fire rate
export const DIFFICULTY: Record<string, [number, number, number]> = {
  EASY: [0.6, 0.85, 0.8],
  NORMAL: [1, 1, 1],
  HARD: [1.4, 1.2, 1.25],
};
export const DIFFICULTY_ORDER = ["EASY", "NORMAL", "HARD"];

export interface ModeCfg {
  key: string;
  name: string;
  desc: string;
  color: RGB;
  icon: string;
}
export const MODES: Record<string, ModeCfg> = {
  whiteout: {
    key: "whiteout", name: "WHITEOUT", color: ICE, icon: "bosses/parts/spaceBuilding_009",
    desc: "Fly into a blizzard. Shoot open snow-buried caches for gifts, monsters, secrets and twists.",
  },
  pantheon: {
    key: "pantheon", name: "PANTHEON", color: [255, 215, 110], icon: "zeus",
    desc: "Face the gods: Zeus, Poseidon and Hades of Olympus, then Odin, Thor and Fenrir of the North.",
  },
  daily: {
    key: "daily", name: "DAILY STORM", color: AURORA, icon: "ui/powerups/star_gold",
    desc: "One WHITEOUT run with today's seed. Same storm for everyone. Daily leaderboard.",
  },
  quick: {
    key: "quick", name: "QUICK STORM", color: [120, 230, 255], icon: "ui/powerups/bolt_gold",
    desc: "About three minutes: one blizzard wave, one random boss, one score. Perfect for a quick try.",
  },
  xmas: {
    key: "xmas", name: "CHRISTMAS RAID", color: [255, 90, 100], icon: "gift_red",
    desc: "Christmas event, 24-26 Dec only. Gifts rain down, the Red Sleigh and Krampus attack. Fly it once for the CANDY CANE livery.",
  },
  campaign: {
    key: "campaign", name: "CAMPAIGN", color: CYAN, icon: "bosses/spaceShips_005",
    desc: "Four sectors, twelve waves and eight transforming bosses.",
  },
  survival: {
    key: "survival", name: "SURVIVAL", color: ORANGE, icon: "enemies/ufoRed",
    desc: "Endless waves. A boss returns stronger every five waves.",
  },
  bossrush: {
    key: "bossrush", name: "BOSS RUSH", color: [220, 90, 255], icon: "bosses/spaceStation_026",
    desc: "All bosses back to back. Steal every form.",
  },
};
export const MODE_ORDER = ["whiteout", "quick", "pantheon", "daily", "campaign", "survival", "bossrush"];

export const SECTORS = [
  { title: "SECTOR I  -  HELIX DRIFT", theme: "helix", music: "level1" },
  { title: "SECTOR II  -  EMBER REACH", theme: "ember", music: "level2" },
  { title: "SECTOR III  -  THE ABYSS", theme: "abyss", music: "level1" },
  { title: "SECTOR IV  -  CRIMSON VOID", theme: "crimson", music: "level2" },
];

export const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const TAU = Math.PI * 2;
export const wrapAngle = (a: number): number => ((((a + Math.PI) % TAU) + TAU) % TAU) - Math.PI;
export const dist2 = (ax: number, ay: number, bx: number, by: number): number =>
  (ax - bx) * (ax - bx) + (ay - by) * (ay - by);
