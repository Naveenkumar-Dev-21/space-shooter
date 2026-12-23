// Visual quality and accessibility switches read by the renderer and effects.
// QUALITY AUTO drops to low-power effects (half the particles, lighter snow) when a phone can't hold the frame rate,
// and comes back up if it recovers for a long stretch.
import { save } from "./save";

const state = { low: false, slowT: 0, fastT: 0, changed: false, skip: 0 };

/** True when effects should be trimmed (forced LOW, or AUTO detected a slow device). */
export function lowFx(): boolean {
  const q = save.data.settings.quality;
  return q === "LOW" || (q === "AUTO" && state.low);
}

/** Particle budget gate: in low-power mode every other cosmetic particle is skipped. */
export function skipParticle(): boolean {
  return lowFx() && (++state.skip & 1) === 1;
}

/** Feed the smoothed frame rate during gameplay. Returns "low" / "high" on the frame AUTO switches. */
export function trackFps(fps: number, dt: number): "low" | "high" | null {
  if (save.data.settings.quality !== "AUTO") return null;
  if (!state.low) {
    state.slowT = fps < 46 ? state.slowT + dt : Math.max(0, state.slowT - dt * 2);
    if (state.slowT > 3) {
      state.low = true;
      state.slowT = 0;
      state.fastT = 0;
      return "low";
    }
  } else {
    state.fastT = fps > 58 ? state.fastT + dt : 0;
    if (state.fastT > 25) {
      state.low = false;
      state.fastT = 0;
      return "high";
    }
  }
  return null;
}

/** Screen-flash multiplier (REDUCED FLASH setting). */
export function flashScale(): number {
  return save.data.settings.reducedFlash ? 0.25 : 1;
}

/** Screen-shake multiplier (SCREEN SHAKE: FULL / REDUCED / OFF). */
export function shakeScale(): number {
  const s = save.data.settings.shakeLevel;
  return s === "OFF" ? 0 : s === "REDUCED" ? 0.45 : 1;
}

/** High-visibility enemy bullets: one bright hue with a dark backing, readable for colour-blind players. */
export function hiVis(): boolean {
  return save.data.settings.hiVis;
}
export const HIVIS_COLOR: [number, number, number] = [255, 40, 220];
