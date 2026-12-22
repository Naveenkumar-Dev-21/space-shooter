// Seeded random numbers. Gameplay uses `rng` (reseeded per run, so the Daily Storm is identical for everyone);
// purely cosmetic effects use Math.random.
export class Rng {
  private s: number;
  constructor(seed = Date.now()) {
    this.s = seed >>> 0 || 1;
  }
  seed(seed: number): void {
    this.s = seed >>> 0 || 1;
  }
  next(): number {
    // mulberry32
    let t = (this.s += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a: number, b: number): number {
    return a + (b - a) * this.next();
  }
  int(a: number, b: number): number {
    return Math.floor(this.range(a, b + 1));
  }
  pick<T>(arr: readonly T[]): T {
    return arr[Math.floor(this.next() * arr.length)];
  }
  chance(p: number): boolean {
    return this.next() < p;
  }
  sign(): number {
    return this.next() < 0.5 ? -1 : 1;
  }
  weighted<T>(items: readonly T[], weights: readonly number[]): T {
    const total = weights.reduce((a, b) => a + b, 0);
    let r = this.next() * total;
    for (let i = 0; i < items.length; i++) {
      r -= weights[i];
      if (r <= 0) return items[i];
    }
    return items[items.length - 1];
  }
  shuffle<T>(arr: T[]): T[] {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }
}

export const rng = new Rng();
export const fxr = (a: number, b: number): number => a + (b - a) * Math.random();
export const fxpick = <T>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)];

/** UTC day key like "2026-12-22" and a numeric seed derived from it. */
export function todayKey(d = new Date()): string {
  return d.toISOString().slice(0, 10);
}
export function daySeed(key = todayKey()): number {
  let h = 2166136261;
  for (const ch of "whiteout:" + key) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
