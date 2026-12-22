// Upgrade cards: after each wave the player picks one of three perks. Perks stack for the rest of the run.
import { RGB, CYAN, GOLD, ICE, AURORA } from "../core/config";
import { rng } from "../core/rng";
import type { Player } from "./player";

export interface Perk {
  id: string;
  name: string;
  desc: string;
  icon: string;
  color: RGB;
  rare?: boolean;
  max?: number;
  winterOnly?: boolean;
  apply: (p: Player) => void;
}

export const PERKS: Perk[] = [
  { id: "overclock", name: "OVERCLOCK", desc: "Fire rate +15%", icon: "ui/powerups/bolt_gold", color: GOLD, max: 4, apply: (p) => (p.mods.fireRate *= 1.15) },
  { id: "hollow", name: "HOLLOW POINTS", desc: "All damage +15%", icon: "ui/powerups/powerupRed_bolt", color: [255, 120, 90], max: 4, apply: (p) => (p.mods.dmg *= 1.15) },
  { id: "burners", name: "AFTERBURNERS", desc: "Move speed +10%", icon: "ui/powerups/powerupBlue", color: CYAN, max: 3, apply: (p) => (p.mods.speed *= 1.1) },
  { id: "twindash", name: "TWIN DASH", desc: "+1 dash charge", icon: "ui/powerups/powerupBlue_star", color: CYAN, max: 2,
    apply: (p) => {
      p.mods.dashCharges++;
      p.dashCharges++;
    } },
  { id: "graze", name: "GRAZE ENGINE", desc: "Near-misses charge Overdrive 2x and score 2x", icon: "ui/powerups/star_silver", color: [255, 120, 255], max: 2, apply: (p) => (p.mods.graze *= 2) },
  { id: "titan", name: "TITAN PROTOCOL", desc: "Overdrive charges 35% faster", icon: "ui/powerups/powerupYellow_star", color: [255, 120, 255], max: 3, apply: (p) => (p.mods.odGain *= 1.35) },
  { id: "cryo", name: "CRYO ROUNDS", desc: "Your hits chill enemies (slows them)", icon: "ui/powerups/powerupBlue_shield", color: ICE, max: 1, apply: (p) => (p.mods.freeze = 1) },
  { id: "magnet", name: "TRACTOR FIELD", desc: "Pickups fly to you from 2x range", icon: "ui/powerups/things_silver", color: AURORA, max: 2, apply: (p) => (p.mods.magnet *= 2) },
  { id: "capacitor", name: "SHIELD CAPACITOR", desc: "+40 max shield and a full recharge", icon: "ui/powerups/shield_silver", color: [110, 200, 255], max: 3,
    apply: (p) => {
      p.maxShield += 40;
      p.gainShield(p.maxShield);
    } },
  { id: "aegis", name: "AEGIS CELLS", desc: "Recharge shield now; every wave clear restores 40%", icon: "ui/powerups/powerupBlue_shield", color: [110, 200, 255], max: 2,
    apply: (p) => {
      p.mods.waveShield += 0.4;
      p.gainShield(p.maxShield);
    } },
  { id: "plating", name: "HULL PLATING", desc: "Max hull +25 and full repair", icon: "ui/powerups/pill_green", color: [110, 255, 140], max: 3,
    apply: (p) => {
      p.maxHull += 25;
      p.hull = p.maxHull;
    } },
  { id: "reflector", name: "REFLECTOR PLATING", desc: "Bulwark blocks restore your shield", icon: "ui/powerups/shield_gold", color: [110, 255, 170], max: 1, apply: (p) => (p.mods.lifesteal = 3) },
  { id: "warhead", name: "WARHEADS", desc: "Missiles +50% damage, +4 max", icon: "ui/powerups/bolt_bronze", color: [255, 170, 60], max: 2,
    apply: (p) => {
      p.mods.missileDmg *= 1.5;
      p.maxMissiles += 4;
    } },
  { id: "novacore", name: "NOVA CORE", desc: "+1 bomb, bombs hit 40% harder", icon: "ui/powerups/star_gold", color: [255, 120, 220], max: 2,
    apply: (p) => {
      p.bombs++;
      p.mods.bombPower *= 1.4;
    } },
  { id: "giftsense", name: "GIFT SENSE", desc: "Snow caches hold gifts twice as often", icon: "ui/powerups/things_gold", color: GOLD, max: 1, winterOnly: true, apply: (p) => (p.mods.giftSense = 1) },
  { id: "life", name: "SPARE HULL", desc: "+1 life", icon: "ui/playerLife1_blue", color: [120, 255, 160], rare: true, max: 2, apply: (p) => p.lives++ },
];

export function rollPerks(taken: Record<string, number>, winter: boolean, n = 3): Perk[] {
  const pool = PERKS.filter((k) => (taken[k.id] ?? 0) < (k.max ?? 9) && (!k.winterOnly || winter));
  const weights = pool.map((k) => (k.rare ? 0.35 : 1));
  const out: Perk[] = [];
  while (out.length < n && pool.length) {
    const k = rng.weighted(pool, weights);
    const i = pool.indexOf(k);
    pool.splice(i, 1);
    weights.splice(i, 1);
    out.push(k);
  }
  return out;
}
