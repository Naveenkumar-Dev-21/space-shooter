// Ghost challenges: a run's flight path and score curve, packed small enough to ride inside a share link.
// Format: "<path>.<scores>". Path: one sample every GHOST_DT seconds, x and y each one base64url char (64 steps
// across the screen). Scores: one sample every GHOST_SCORE_DT seconds, log-scaled into two chars (0-4095).
// 3 minutes of flight is about 1 KB.
import { W, H } from "../core/config";

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const IDX = new Map([...B64].map((c, i) => [c, i]));
export const GHOST_DT = 0.4;
export const GHOST_SCORE_DT = 5;
export const GHOST_MAX = 180; // seconds of flight recorded

const q = (v: number) => Math.max(0, Math.min(63, Math.round(v * 63)));
const encScore = (s: number) => Math.min(4095, Math.round(Math.log2(Math.max(0, s) + 1) * 170));
const decScore = (v: number) => Math.round(2 ** (v / 170) - 1);

export class GhostRecorder {
  private pos: string[] = [];
  private sc: string[] = [];
  private nextP = 0;
  private nextS = GHOST_SCORE_DT;
  step(t: number, x: number, y: number, score: number): void {
    if (t > GHOST_MAX) return;
    while (t >= this.nextP) {
      this.pos.push(B64[q(x / W)] + B64[q(y / H)]);
      this.nextP += GHOST_DT;
    }
    while (t >= this.nextS) {
      const v = encScore(score);
      this.sc.push(B64[v >> 6] + B64[v & 63]);
      this.nextS += GHOST_SCORE_DT;
    }
  }
  encode(): string {
    return this.pos.length > 4 ? this.pos.join("") + "." + this.sc.join("") : "";
  }
}

export class Ghost {
  xs: number[] = [];
  ys: number[] = [];
  scores: number[] = [];
  constructor(data: string) {
    const [p = "", s = ""] = data.split(".");
    for (let i = 0; i + 1 < p.length; i += 2) {
      const a = IDX.get(p[i]);
      const b = IDX.get(p[i + 1]);
      if (a === undefined || b === undefined) break;
      this.xs.push((a / 63) * W);
      this.ys.push((b / 63) * H);
    }
    for (let i = 0; i + 1 < s.length; i += 2) {
      const a = IDX.get(s[i]);
      const b = IDX.get(s[i + 1]);
      if (a === undefined || b === undefined) break;
      this.scores.push(decScore(a * 64 + b));
    }
  }
  get valid(): boolean {
    return this.xs.length > 4;
  }
  /** How long the recording lasts (the friend's run, capped at GHOST_MAX). */
  get length(): number {
    return (this.xs.length - 1) * GHOST_DT;
  }
  /** Smoothed position at time t, or null once the recording has ended. */
  posAt(t: number): { x: number; y: number } | null {
    if (t < 0 || t > this.length) return null;
    const f = t / GHOST_DT;
    const i = Math.min(Math.floor(f), this.xs.length - 2);
    const k = f - i;
    const s = k * k * (3 - 2 * k);
    return { x: this.xs[i] + (this.xs[i + 1] - this.xs[i]) * s, y: this.ys[i] + (this.ys[i + 1] - this.ys[i]) * s };
  }
  /** The friend's score at time t (interpolated between 5-second samples), or null past the last sample. */
  scoreAt(t: number): number | null {
    if (!this.scores.length) return null;
    const f = t / GHOST_SCORE_DT;
    if (f > this.scores.length) return null;
    const i = Math.floor(f);
    const a = i === 0 ? 0 : this.scores[i - 1];
    const b = this.scores[Math.min(i, this.scores.length - 1)];
    return Math.round(a + (b - a) * (f - i));
  }
}
