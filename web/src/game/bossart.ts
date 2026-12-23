// Painted boss portraits (gallery, boss intro splash).
import type Phaser from "phaser";
import { Draw, L } from "../core/draw";

/** Painted portrait for each boss in the gallery (YULE STORM is drawn as the sleigh with Krampus aboard). */
export const BOSS_ART: Record<string, string> = {
  "DREADNOUGHT VX-9": "boss_dreadnought", "GEMINI TWINS": "boss_gemini_prime", "CITADEL ARRAY": "boss_citadel",
  LEVIATHAN: "boss_leviathan_head", "MIRAGE ENGINE": "boss_mirage", "HIVE QUEEN": "boss_hivequeen",
  "ARES-7 WARFRAME": "boss_ares_berserk", "OMEGA SINGULARITY": "boss_omega_core", ZEUS: "boss_zeus", POSEIDON: "boss_poseidon",
  HADES: "boss_hades", ODIN: "boss_odin", THOR: "boss_thor", FENRIR: "boss_fenrir", "SNOW GLOBE": "boss_snowglobe",
  KRAMPUS: "boss_krampus", "GLACIER MAW": "boss_glaciermaw_titan", "THE RED SLEIGH": "boss_sleigh", "YULE STORM": "boss_sleigh",
};

/** Draw a boss portrait fitted into a `size` box; undefeated bosses are dark silhouettes. */
export function bossPortrait(d: Draw, l: L, name: string, x: number, y: number, size: number, known: boolean, alpha = 1): boolean {
  const key = "ai_" + (BOSS_ART[name] ?? "");
  const tx = d.scene.textures;
  if (!tx.exists(key)) return false;
  const src = tx.get(key).getSourceImage() as HTMLImageElement;
  const k = size / Math.max(src.width, src.height);
  if (known) d.tex(l, key, x, y, k, 0, alpha);
  else d.flash(l, key, x, y, k, 0, 0.92 * alpha, 0x161a2a, key);
  if (name === "YULE STORM" && tx.exists("ai_boss_krampus")) {
    const ks = tx.get("ai_boss_krampus").getSourceImage() as HTMLImageElement;
    const kk = (size * 0.55) / Math.max(ks.width, ks.height);
    if (known) d.tex(l, "ai_boss_krampus", x - size * 0.12, y - size * 0.2, kk, 0, alpha);
    else d.flash(l, "ai_boss_krampus", x - size * 0.12, y - size * 0.2, kk, 0, 0.92 * alpha, 0x161a2a, "ai_boss_krampus");
  }
  return true;
}


export function hasBossArt(scene: Phaser.Scene, name: string): boolean {
  return !!BOSS_ART[name] && scene.textures.exists("ai_" + BOSS_ART[name]);
}
