// Results share card: a 720x1080 picture of the run (ship in its livery, score, mode, stats, boss grades),
// drawn on a plain 2D canvas so it can be handed to the RUN share sheet as a JPEG.
import type Phaser from "phaser";
import { SHIPS, MODES, titanName } from "../core/config";
import { liveryArt, LIVERIES } from "../game/aiart";
import { save } from "../core/save";
import type { World } from "../game/world";

const CW = 720;
const CH = 1080;

function src(scene: Phaser.Scene, key: string): CanvasImageSource | null {
  if (!scene.textures.exists(key)) return null;
  return scene.textures.get(key).getSourceImage() as CanvasImageSource;
}

function fit(img: CanvasImageSource, box: number): [number, number] {
  const w = (img as HTMLImageElement).width || box;
  const h = (img as HTMLImageElement).height || box;
  const k = box / Math.max(w, h);
  return [w * k, h * k];
}

export interface CardInfo {
  mode: string;
  ship: string;
  reached: string;
  victory: boolean;
  rank: string;
}

export async function makeShareCard(scene: Phaser.Scene, w: World, info: CardInfo): Promise<Blob | null> {
  const cv = document.createElement("canvas");
  cv.width = CW;
  cv.height = CH;
  const c = cv.getContext("2d");
  if (!c) return null;
  // backdrop: the run's background painting, darkened
  const bg = src(scene, "bg_" + (w.bg.theme || "frost")) ?? src(scene, "bg_frost");
  c.fillStyle = "#02040c";
  c.fillRect(0, 0, CW, CH);
  if (bg) {
    const bw = (bg as HTMLImageElement).width;
    const bh = (bg as HTMLImageElement).height;
    const k = Math.max(CW / bw, CH / bh);
    c.drawImage(bg, (CW - bw * k) / 2, (CH - bh * k) / 2, bw * k, bh * k);
  }
  const shade = c.createLinearGradient(0, 0, 0, CH);
  shade.addColorStop(0, "rgba(2,4,12,0.55)");
  shade.addColorStop(0.45, "rgba(2,4,12,0.25)");
  shade.addColorStop(1, "rgba(2,4,12,0.9)");
  c.fillStyle = shade;
  c.fillRect(0, 0, CW, CH);

  const cfg = SHIPS[info.ship];
  const col = cfg ? `rgb(${cfg.color.join(",")})` : "#46d2ff";
  const text = (s: string, x: number, y: number, size: number, color: string, font = "Orbitron", align: CanvasTextAlign = "center", glow = 0) => {
    c.font = `${size}px ${font}`;
    c.textAlign = align;
    c.textBaseline = "middle";
    c.shadowColor = color;
    c.shadowBlur = glow;
    c.fillStyle = color;
    c.fillText(s, x, y);
    c.shadowBlur = 0;
  };
  text("HELIX VANGUARD", CW / 2, 70, 46, "#46d2ff", "Orbitron", "center", 18);
  text("WHITEOUT", CW / 2, 120, 28, "#cfe8ff", "Orbitron", "center", 10);

  // the ship (its painted livery), or the mecha for HELIX ZERO
  const glow = c.createRadialGradient(CW / 2, 330, 10, CW / 2, 330, 230);
  glow.addColorStop(0, col.replace("rgb", "rgba").replace(")", ",0.55)"));
  glow.addColorStop(1, "rgba(0,0,0,0)");
  c.fillStyle = glow;
  c.fillRect(0, 100, CW, 460);
  const art = cfg?.mecha && w.stats.titans > 0 ? "ai_player_zero_mecha_back" : "ai_" + liveryArt(scene, info.ship, save.data.livery[info.ship] ?? "default");
  const img = src(scene, art);
  if (img) {
    const [dw, dh] = fit(img, 320);
    c.drawImage(img, CW / 2 - dw / 2, 330 - dh / 2, dw, dh);
  }
  const liv = LIVERIES.find((l) => l.key === (save.data.livery[info.ship] ?? "default"));
  const sub = liv && liv.key !== "default" ? `${liv.name} LIVERY` : cfg ? titanName(cfg) : "";
  text(`${cfg?.name ?? info.ship}  -  ${sub}`, CW / 2, 520, 20, col, "KenneyFutureNarrow");

  // score
  text(info.victory ? "VICTORY" : "FINAL SCORE", CW / 2, 585, 22, info.victory ? "#ffd25a" : "#8ca0c8", "KenneyFuture");
  text(w.score.toLocaleString("en-US"), CW / 2, 650, 72, "#ffffff", "Orbitron", "center", 22);
  const mode = MODES[info.mode]?.name ?? info.mode.toUpperCase();
  text(`${mode}  -  ${info.reached}`, CW / 2, 715, 20, "#cfe8ff", "KenneyFutureNarrow");
  if (info.rank) text(info.rank, CW / 2, 750, 20, "#ffd25a", "KenneyFuture");
  if (w.twist) text(`TODAY'S TWIST: ${w.twist.name}`, CW / 2, 782, 16, "#6effc8", "KenneyFutureNarrow");

  // stats row
  const stats: [string, string][] = [
    ["KILLS", String(w.kills)],
    ["BOSSES", String(w.bossesKilled)],
    ["FORMS", String(Object.keys(w.player.forms).length)],
    ["CHAIN", String(w.maxCombo)],
  ];
  stats.forEach(([a, b], i) => {
    const x = 90 + i * 180;
    text(b, x, 840, 34, "#ffffff", "Orbitron");
    text(a, x, 874, 14, "#8ca0c8", "KenneyFutureNarrow");
  });
  // boss grades
  const gs = w.stats.grades.slice(-8);
  if (gs.length) {
    const gw = (CW - 80) / gs.length;
    gs.forEach(([name, g], i) => {
      const x = 40 + gw * (i + 0.5);
      const gc = g === "S" ? "#ffd25a" : g === "A" ? "#78ffaa" : g === "B" ? "#46d2ff" : "#c8c8dc";
      text(g, x, 930, 30, gc, "Orbitron", "center", 8);
      text(name.split(" ")[0].slice(0, 8), x, 962, 11, "#8ca0c8", "KenneyFutureNarrow");
    });
  }
  text("CAN YOU BEAT IT?  PLAY ON RUN.world", CW / 2, 1035, 18, "#ffd25a", "KenneyFuture");
  return new Promise((res) => cv.toBlob((b) => res(b), "image/jpeg", 0.88));
}
