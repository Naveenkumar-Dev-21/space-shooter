// Painted unit art (generated with RUN AI from the HELIX ZERO concept sheet, see web/art/roster.json).
// Each entry re-skins a frame the game already draws, so hitboxes and gameplay stay exactly the same: the painted
// image is scaled so its longest side matches the original frame's longest side times `size`.
import Phaser from "phaser";
import { ATLAS, SKINS } from "../core/draw";
import { setFrameW } from "./fx";
import { AI_FILES } from "./aiart_list";

const P = "bosses/parts/";

/** Names that do not exist in the atlas: they borrow a source frame for sizing and fall back to it without art. */
export const ALIAS: Record<string, string> = {
  "x/morpher": P + "spaceShips_006",
  "x/morpher_turret": P + "spaceShips_006",
  "x/mimic": P + "spaceStation_016",
  "x/glacier": P + "spaceBuilding_009",
  "x/ares_siege": P + "spaceShips_006",
  "x/ares_berserk": P + "spaceShips_006",
  "x/dread_turret": P + "spaceBuilding_012",
};

/** [frame drawn by the game, painted art id, size multiplier] */
const MAP: [string, string, number][] = [
  // player ships (nose up)
  ["player/playerShip1_blue", "player_vanguard", 1.25],
  ["player/playerShip2_blue", "player_interceptor", 1.25],
  ["player/playerShip3_blue", "player_bulwark", 1.25],
  ["player/playerShip1_red", "player_lancer", 1.25],
  ["player/playerShip2_green", "player_wraith", 1.25],
  ["player/playerShip3_green", "player_aurora", 1.25],
  ["player/playerShip2_orange", "player_valkyrie", 1.25],
  ["player/playerShip1_orange", "player_olympian", 1.25],
  ["zero_jet", "player_zero", 1.15],
  // power-ups (one painted sheet, cut in reading order)
  ["ui/powerups/powerupBlue_bolt", "pickup_1", 1.6],
  ["ui/powerups/powerupGreen_bolt", "pickup_2", 1.6],
  ["ui/powerups/powerupRed_bolt", "pickup_3", 1.6],
  ["ui/powerups/pill_green", "pickup_4", 2.2],
  ["ui/powerups/powerupBlue_shield", "pickup_5", 1.6],
  ["ui/powerups/powerupYellow_star", "pickup_6", 1.6],
  ["ui/powerups/bolt_gold", "pickup_7", 1.7],
  ["ui/powerups/star_gold", "pickup_8", 1.6],
  ["ui/powerups/things_gold", "pickup_9", 1.6],
  // enemies (nose down)
  ["enemies/enemyRed1", "enemy_scout", 1.2],
  ["enemies/enemyBlue2", "enemy_fighter", 1.2],
  ["enemies/enemyBlack4", "enemy_tank", 1.2],
  ["enemies/enemyGreen3", "enemy_sniper", 1.2],
  ["enemies/ufoRed", "enemy_swarmer", 1.2],
  ["enemies/ufoBlue", "enemy_wasp", 1.2],
  ["enemies/spaceShips_008", "enemy_elite", 1.2],
  ["x/morpher", "enemy_morpher_jet", 1.2],
  ["x/morpher_turret", "enemy_morpher_turret", 1.5],
  ["enemies/ufoGreen", "enemy_splitter", 1.2],
  ["enemies/enemyBlack2", "enemy_lurker", 1.2],
  ["enemies/enemyBlack5", "enemy_brute", 1.2],
  ["x/mimic", "enemy_mimic", 1.15],
  ["enemies/enemyRed2", "enemy_drone", 1.15],
  ["enemies/enemyRed3", "enemy_drone", 1.15],
  // bosses
  ["bosses/spaceShips_005", "boss_dreadnought", 1.2],
  ["x/dread_turret", "boss_citadel_pod", 1.3],
  [P + "spaceShips_009", "boss_gemini_twin", 1.4],
  [P + "spaceShips_007", "boss_gemini_prime", 1.3],
  ["bosses/spaceStation_026", "boss_citadel", 1.15],
  ["bosses/spaceStation_006", "boss_citadel_pod", 1.1],
  [P + "spaceShips_004", "boss_leviathan_head", 1.8],
  [P + "spaceBuilding_009", "boss_leviathan_segment", 1.1],
  [P + "spaceShips_003", "boss_mirage", 1.25],
  ["bosses/spaceShips_002", "boss_hivequeen", 1.2],
  [P + "spaceShips_006", "boss_ares_jet", 1.5],
  ["x/ares_siege", "boss_ares_siege", 1.8],
  ["x/ares_berserk", "boss_ares_berserk", 2.0],
  [P + "spaceBuilding_007", "boss_omega_core", 1.6],
  [P + "spaceBuilding_006", "boss_omega_panel", 1.1],
  ["x/glacier", "boss_glaciermaw_titan", 1.6],
  ["zeus", "boss_zeus", 1.35],
  ["poseidon", "boss_poseidon", 1.35],
  ["hades", "boss_hades", 1.35],
  ["hound", "boss_hades_hound", 1.0],
  ["odin", "boss_odin", 1.35],
  ["raven", "boss_odin_raven", 1.0],
  ["thor", "boss_thor", 1.35],
  ["hammer", "boss_thor_hammer", 1.0],
  ["fenrir", "boss_fenrir", 1.15],
  ["krampus", "boss_krampus", 1.35],
  ["sleigh", "boss_sleigh", 1.1],
  ["reindeer", "boss_reindeer", 1.0],
];

/** Props from the painted prop sheet: [frame or generated texture key, art id, size]. */
const PROPS: [string, string, number][] = [
  ["cloud", "prop_cloud", 1.0],
  ["whirl", "prop_whirl", 0.95],
  ["rune", "prop_rune", 0.9],
  ["chainlink", "prop_chainlink", 1.1],
  ["sack", "prop_sack", 1.0],
  ["gift_red", "prop_gift_red", 0.9],
  ["snowball", "prop_snowball", 0.95],
  [P + "spaceStation_016", "prop_cache", 1.2],
];

/** Additive VFX painted on black: [frame, art id, size]. */
const FX: [string, string, number][] = [
  ["projectiles/laserBlue07", "proj_1", 1.5],
  ["projectiles/laserBlue01", "proj_2", 1.5],
  ["projectiles/laserGreen11", "proj_3", 1.5],
  ["projectiles/laserGreen10", "proj_4", 1.5],
  ["projectiles/laserRed06", "proj_5", 1.5],
  ["projectiles/laserRed01", "proj_6", 1.5],
  ["projectiles/laserBlue10", "proj_7", 1.5],
  ...Array.from({ length: 9 }, (_, i): [string, string, number] => [`effects/explosions/regularExplosion0${i}`, `expl_${i + 1}`, 1.05]),
  ...Array.from({ length: 9 }, (_, i): [string, string, number] => [`effects/explosions/sonicExplosion0${i}`, `sonic_${i + 1}`, 1.2]),
];

/** Kenney decorations that the painted boss already includes: hidden when that boss has art. */
const HIDE_WITH: [string, string][] = [
  ["bosses/spaceStation_018", "boss_citadel"],
  ["bosses/spaceStation_029", "boss_citadel"],
  [P + "spaceStation_018", "boss_omega_core"],
  ["fenrir_jaw", "boss_fenrir"],
];

/** Art that can arrive after the title screen (bosses, titans, boss-death shockwaves): about 3.5 MB. */
const LATE = (id: string) => id.startsWith("boss_") || id.startsWith("titan_") || id.startsWith("sonic_") || id.endsWith("_candy");
/** "boot": what the title screen and the first wave need. "late": the rest, streamed in afterwards. */
export function loadAIArt(scene: Phaser.Scene, phase: "boot" | "late" = "boot"): number {
  let n = 0;
  for (const id of AI_FILES)
    if (LATE(id) === (phase === "late") && !scene.textures.exists("ai_" + id)) {
      scene.load.image("ai_" + id, `assets/ai/${id}.webp`);
      n++;
    }
  return n;
}

function longSide(scene: Phaser.Scene, frame: string): number {
  if (scene.textures.exists(frame)) {
    const im = scene.textures.get(frame).getSourceImage() as { width: number; height: number };
    return Math.max(im.width, im.height);
  }
  const f = scene.textures.getFrame(ATLAS, frame);
  return f ? Math.max(f.width, f.height) : 64;
}

export function hasArt(scene: Phaser.Scene, id: string): boolean {
  const t = scene.textures.exists("ai_" + id) ? scene.textures.get("ai_" + id) : null;
  return !!t && t.key !== "__MISSING" && (t.getSourceImage() as { width: number }).width > 8;
}

export function installAIArt(scene: Phaser.Scene): number {
  SKINS.clear();
  for (const [alias, src] of Object.entries(ALIAS)) {
    const f = scene.textures.getFrame(ATLAS, src);
    if (f) setFrameW(alias, f.width);
    SKINS.set(alias, { tex: ATLAS, frame: src, k: 1 });
  }
  let n = 0;
  for (const [frame, id, size] of MAP) {
    if (!hasArt(scene, id)) continue;
    const src = ALIAS[frame] ?? frame;
    const im = scene.textures.get("ai_" + id).getSourceImage() as { width: number; height: number };
    SKINS.set(frame, { tex: "ai_" + id, k: (longSide(scene, src) * size) / Math.max(im.width, im.height) });
    n++;
  }
  for (const [frame, id, size] of PROPS) {
    if (!hasArt(scene, id)) continue;
    const im = scene.textures.get("ai_" + id).getSourceImage() as { width: number; height: number };
    SKINS.set(frame, { tex: "ai_" + id, k: (longSide(scene, frame) * size) / Math.max(im.width, im.height) });
    n++;
  }
  for (const [frame, id, size] of FX) {
    if (!hasArt(scene, id)) continue;
    const im = scene.textures.get("ai_" + id).getSourceImage() as { width: number; height: number };
    SKINS.set(frame, { tex: "ai_" + id, k: (longSide(scene, frame) * size) / Math.max(im.width, im.height), add: true });
    n++;
  }
  for (const [frame, id] of HIDE_WITH) if (hasArt(scene, id)) SKINS.set(frame, { tex: ATLAS, k: 1, hide: true });
  return n;
}

// ---- liveries (ship skins earned by playing on different days) ---------------------------------
export interface Livery {
  key: string;
  name: string;
  days: number; // distinct days flown needed
  event?: string; // or: earned by playing this limited-time event (see game/event.ts)
}
export const LIVERIES: Livery[] = [
  { key: "default", name: "STANDARD", days: 0 },
  { key: "frost", name: "FROSTBITE", days: 3 },
  { key: "gold", name: "AURUM", days: 7 },
  { key: "candy", name: "CANDY CANE", days: 0, event: "xmas2026" },
];
const SHIP_ART: Record<string, [string, string, number]> = {
  vanguard: ["player/playerShip1_blue", "player_vanguard", 1.25],
  interceptor: ["player/playerShip2_blue", "player_interceptor", 1.25],
  bulwark: ["player/playerShip3_blue", "player_bulwark", 1.25],
  lancer: ["player/playerShip1_red", "player_lancer", 1.25],
  wraith: ["player/playerShip2_green", "player_wraith", 1.25],
  aurora: ["player/playerShip3_green", "player_aurora", 1.25],
  valkyrie: ["player/playerShip2_orange", "player_valkyrie", 1.25],
  olympian: ["player/playerShip1_orange", "player_olympian", 1.25],
  zero: ["zero_jet", "player_zero", 1.15],
};
/** Painted texture id for a ship in a livery (falls back to the standard paint if that art is missing). */
export function liveryArt(scene: Phaser.Scene, ship: string, livery: string): string {
  const base = SHIP_ART[ship]?.[1] ?? "";
  const id = livery === "default" ? base : `skin_${ship}_${livery}`;
  return hasArt(scene, id) ? id : base;
}
export function liveryAvailable(scene: Phaser.Scene, ship: string, livery: string): boolean {
  return livery === "default" || hasArt(scene, `skin_${ship}_${livery}`);
}
/** Point every ship's frame at its chosen livery. Call after installAIArt and whenever a livery changes. */
export function applyLiveries(scene: Phaser.Scene, chosen: Record<string, string>): void {
  for (const [ship, [frame, , size]] of Object.entries(SHIP_ART)) {
    const id = liveryArt(scene, ship, chosen[ship] ?? "default");
    if (!hasArt(scene, id)) continue;
    const im = scene.textures.get("ai_" + id).getSourceImage() as { width: number; height: number };
    SKINS.set(frame, { tex: "ai_" + id, k: (longSide(scene, frame) * size) / Math.max(im.width, im.height) });
  }
}

// ---- final-phase boss forms -------------------------------------------------------------------
const rageBackup = new Map<string, import("../core/draw").Skin>();
/** Swap a boss frame's painting to its enraged final-phase version (ai_<id>_rage), if that art exists. */
export function setRage(scene: Phaser.Scene, frame: string): boolean {
  const sk = SKINS.get(frame);
  if (!sk || !sk.tex.startsWith("ai_") || rageBackup.has(frame)) return false;
  const id = sk.tex + "_rage";
  if (!scene.textures.exists(id)) return false;
  const a = scene.textures.get(sk.tex).getSourceImage() as { width: number; height: number };
  const b = scene.textures.get(id).getSourceImage() as { width: number; height: number };
  rageBackup.set(frame, sk);
  SKINS.set(frame, { ...sk, tex: id, k: (sk.k * Math.max(a.width, a.height)) / Math.max(b.width, b.height) });
  return true;
}
/** After a reinstall, put any boss that is in its final phase back into its enraged paint. */
export function reapplyRage(scene: Phaser.Scene): void {
  const frames = [...rageBackup.keys()];
  rageBackup.clear();
  for (const f of frames) setRage(scene, f);
}
/** Put every boss back in its normal paint (new fight, boss defeated, new run). */
export function clearRage(): void {
  for (const [f, sk] of rageBackup) SKINS.set(f, sk);
  rageBackup.clear();
}
