// Procedurally drawn boss art (original designs) for the mythology and yuletide bosses.
// Flat colours + light rims to sit alongside the Kenney sprite style.
import Phaser from "phaser";

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

function mk(scene: Phaser.Scene, key: string, w: number, h: number, paint: (c: Ctx) => void): void {
  if (scene.textures.exists(key)) return;
  const t = scene.textures.createCanvas(key, w, h)!;
  const c = t.getContext();
  c.lineJoin = "round";
  c.lineCap = "round";
  paint(c);
  t.refresh();
}
function path(c: Ctx, pts: number[][], close = true): void {
  c.beginPath();
  c.moveTo(pts[0][0], pts[0][1]);
  for (const p of pts.slice(1)) c.lineTo(p[0], p[1]);
  if (close) c.closePath();
}
function fillStroke(c: Ctx, fill: string, stroke: string, w = 4): void {
  c.fillStyle = fill;
  c.fill();
  c.strokeStyle = stroke;
  c.lineWidth = w;
  c.stroke();
}
function circle(c: Ctx, x: number, y: number, r: number): void {
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
}
function eye(c: Ctx, x: number, y: number, r: number, col: string): void {
  const g = c.createRadialGradient(x, y, 0, x, y, r * 2.4);
  g.addColorStop(0, "white");
  g.addColorStop(0.35, col);
  g.addColorStop(1, "rgba(0,0,0,0)");
  c.fillStyle = g;
  c.beginPath();
  c.arc(x, y, r * 2.4, 0, TAU);
  c.fill();
}
function bolt(c: Ctx, x: number, y: number, s: number, fill: string): void {
  path(c, [[x + 0.1 * s, y - s], [x - 0.35 * s, y + 0.1 * s], [x - 0.02 * s, y + 0.1 * s], [x - 0.15 * s, y + s], [x + 0.38 * s, y - 0.15 * s], [x + 0.05 * s, y - 0.15 * s]]);
  fillStroke(c, fill, "rgba(255,255,255,0.9)", 3);
}

export function makeMythTextures(scene: Phaser.Scene): void {
  // ---------------- ZEUS ----------------
  mk(scene, "zeus", 240, 240, (c) => {
    // crown spikes
    for (let i = 0; i < 7; i++) {
      const a = -Math.PI / 2 + (i - 3) * 0.32;
      path(c, [[120 + Math.cos(a - 0.12) * 86, 120 + Math.sin(a - 0.12) * 86], [120 + Math.cos(a) * 118, 120 + Math.sin(a) * 118], [120 + Math.cos(a + 0.12) * 86, 120 + Math.sin(a + 0.12) * 86]]);
      fillStroke(c, "#f4c64a", "#8a5a10", 3);
    }
    // laurel ring
    circle(c, 120, 120, 92);
    fillStroke(c, "#d9a82e", "#7a4e0c", 5);
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * TAU;
      c.save();
      c.translate(120 + Math.cos(a) * 82, 120 + Math.sin(a) * 82);
      c.rotate(a + 0.9);
      c.beginPath();
      c.ellipse(0, 0, 14, 6, 0, 0, TAU);
      fillStroke(c, i % 2 ? "#8bbf4a" : "#6fa33a", "#2f5214", 2);
      c.restore();
    }
    circle(c, 120, 120, 64);
    const g = c.createRadialGradient(105, 100, 6, 120, 120, 64);
    g.addColorStop(0, "#ffffff");
    g.addColorStop(1, "#cfd8e8");
    fillStroke(c, "white", "#8a5a10", 5);
    c.fillStyle = g;
    c.fill();
    bolt(c, 120, 120, 46, "#ffd23c");
  });
  mk(scene, "cloud", 220, 120, (c) => {
    const puffs = [[60, 72, 40], [100, 52, 48], [150, 62, 42], [182, 80, 30], [40, 88, 28], [120, 88, 36]];
    for (const [x, y, r] of puffs) {
      circle(c, x, y, r);
      c.fillStyle = "#3c4664";
      c.fill();
    }
    for (const [x, y, r] of puffs) {
      circle(c, x - 4, y - 6, r * 0.8);
      c.fillStyle = "#5c6a90";
      c.fill();
    }
    c.fillStyle = "#8a98c0";
    for (const [x, y, r] of puffs.slice(0, 4)) {
      circle(c, x - 8, y - 14, r * 0.45);
      c.fill();
    }
  });
  // ---------------- POSEIDON ----------------
  mk(scene, "poseidon", 240, 240, (c) => {
    for (let i = 0; i < 9; i++) {
      const a = Math.PI + (i / 8) * Math.PI;
      path(c, [[120 + Math.cos(a - 0.15) * 80, 130 + Math.sin(a - 0.15) * 80], [120 + Math.cos(a) * 116, 130 + Math.sin(a) * 116], [120 + Math.cos(a + 0.15) * 80, 130 + Math.sin(a + 0.15) * 80]]);
      fillStroke(c, i % 2 ? "#3fd2c8" : "#2aa8b8", "#0d4a58", 3);
    }
    // scallop shell
    c.beginPath();
    c.moveTo(30, 150);
    c.quadraticCurveTo(120, -10, 210, 150);
    c.quadraticCurveTo(120, 230, 30, 150);
    fillStroke(c, "#1f8fa8", "#0b3a48", 5);
    for (let i = -3; i <= 3; i++) {
      c.beginPath();
      c.moveTo(120, 200);
      c.lineTo(120 + i * 26, 60 + Math.abs(i) * 14);
      c.strokeStyle = "rgba(160,250,255,0.55)";
      c.lineWidth = 4;
      c.stroke();
    }
    // trident emblem
    c.strokeStyle = "#ffd65a";
    c.lineWidth = 8;
    c.beginPath();
    c.moveTo(120, 210);
    c.lineTo(120, 92);
    c.moveTo(90, 120);
    c.quadraticCurveTo(92, 92, 92, 78);
    c.moveTo(150, 120);
    c.quadraticCurveTo(148, 92, 148, 78);
    c.moveTo(90, 120);
    c.lineTo(150, 120);
    c.stroke();
    path(c, [[120, 68], [110, 92], [130, 92]]);
    fillStroke(c, "#ffd65a", "#8a5a10", 2);
  });
  mk(scene, "whirl", 220, 220, (c) => {
    for (let k = 0; k < 4; k++) {
      c.beginPath();
      for (let i = 0; i < 120; i++) {
        const t = i / 120;
        const a = t * TAU * 2.2 + (k * TAU) / 4;
        const r = 8 + t * 100;
        c.lineTo(110 + Math.cos(a) * r, 110 + Math.sin(a) * r);
      }
      c.strokeStyle = `rgba(${90 + k * 30},230,255,${0.75 - k * 0.12})`;
      c.lineWidth = 9 - k;
      c.stroke();
    }
  });
  // ---------------- HADES ----------------
  mk(scene, "hades", 230, 250, (c) => {
    // flame crown
    for (let i = 0; i < 9; i++) {
      const x = 30 + i * 21;
      const h = 60 + ((i * 37) % 5) * 12;
      c.beginPath();
      c.moveTo(x - 14, 100);
      c.quadraticCurveTo(x - 8, 100 - h * 0.6, x, 100 - h);
      c.quadraticCurveTo(x + 8, 100 - h * 0.6, x + 14, 100);
      fillStroke(c, i % 2 ? "#7a3cff" : "#3cff9a", "rgba(255,255,255,0.4)", 2);
    }
    // skull
    c.beginPath();
    c.moveTo(40, 120);
    c.quadraticCurveTo(40, 40, 115, 40);
    c.quadraticCurveTo(190, 40, 190, 120);
    c.quadraticCurveTo(190, 170, 160, 182);
    c.lineTo(155, 225);
    c.lineTo(75, 225);
    c.lineTo(70, 182);
    c.quadraticCurveTo(40, 170, 40, 120);
    fillStroke(c, "#d8d2e8", "#3a2a5a", 6);
    for (const x of [82, 148]) {
      c.beginPath();
      c.ellipse(x, 125, 26, 30, 0, 0, TAU);
      c.fillStyle = "#1a0a2a";
      c.fill();
      eye(c, x, 128, 9, "#4dff9e");
    }
    path(c, [[115, 150], [104, 176], [126, 176]]);
    c.fillStyle = "#1a0a2a";
    c.fill();
    for (let i = 0; i < 5; i++) {
      c.fillStyle = "#f4f0ff";
      c.fillRect(82 + i * 14, 196, 10, 22);
      c.strokeStyle = "#3a2a5a";
      c.lineWidth = 2;
      c.strokeRect(82 + i * 14, 196, 10, 22);
    }
  });
  mk(scene, "hound", 130, 130, (c) => {
    path(c, [[22, 40], [36, 4], [52, 34], [78, 34], [94, 4], [108, 40], [112, 76], [92, 112], [66, 126], [38, 112], [18, 76]]);
    fillStroke(c, "#bfbfcf", "#2a2a3a", 5);
    path(c, [[46, 82], [66, 122], [86, 82]]);
    fillStroke(c, "#8f8fa0", "#2a2a3a", 3);
    circle(c, 66, 112, 7);
    c.fillStyle = "#1a1a24";
    c.fill();
    for (const x of [46, 86]) {
      circle(c, x, 62, 8);
      c.fillStyle = "#101018";
      c.fill();
    }
    c.fillStyle = "white";
    for (const x of [56, 76]) path(c, [[x - 4, 106], [x, 120], [x + 4, 106]]), c.fill();
  });
  // ---------------- ODIN ----------------
  mk(scene, "odin", 260, 230, (c) => {
    // wings
    for (const s of [-1, 1]) {
      c.save();
      c.translate(130, 100);
      c.scale(s, 1);
      for (let i = 0; i < 5; i++) {
        c.beginPath();
        c.ellipse(62 + i * 10, -18 - i * 12, 46 - i * 4, 12, -0.6 - i * 0.12, 0, TAU);
        fillStroke(c, i % 2 ? "#eef2ff" : "#d4dcf4", "#5a6a8a", 3);
      }
      c.restore();
    }
    // beard
    c.beginPath();
    c.moveTo(78, 130);
    c.quadraticCurveTo(130, 250, 182, 130);
    fillStroke(c, "#c8ccd8", "#5a5e70", 4);
    for (const x of [108, 130, 152]) {
      c.beginPath();
      c.moveTo(x, 150);
      c.lineTo(x, 205);
      c.strokeStyle = "#8a8ea0";
      c.lineWidth = 4;
      c.stroke();
    }
    // helm
    c.beginPath();
    c.moveTo(70, 120);
    c.quadraticCurveTo(70, 40, 130, 36);
    c.quadraticCurveTo(190, 40, 190, 120);
    c.closePath();
    fillStroke(c, "#8f9ab8", "#2a3048", 6);
    c.fillStyle = "#c7d0ea";
    c.fillRect(126, 40, 8, 80);
    c.fillStyle = "#5a6488";
    c.fillRect(70, 108, 120, 16);
    // eye patch + single eye
    c.beginPath();
    c.ellipse(108, 132, 18, 12, 0, 0, TAU);
    c.fillStyle = "#1a1a24";
    c.fill();
    c.beginPath();
    c.moveTo(80, 118);
    c.lineTo(180, 146);
    c.strokeStyle = "#1a1a24";
    c.lineWidth = 4;
    c.stroke();
    eye(c, 152, 132, 9, "#8ad8ff");
  });
  mk(scene, "raven", 120, 80, (c) => {
    c.beginPath();
    c.moveTo(60, 30);
    c.quadraticCurveTo(20, 0, 2, 30);
    c.quadraticCurveTo(30, 34, 46, 46);
    c.quadraticCurveTo(60, 62, 74, 46);
    c.quadraticCurveTo(90, 34, 118, 30);
    c.quadraticCurveTo(100, 0, 60, 30);
    fillStroke(c, "#1c1c2c", "#6a70a0", 3);
    circle(c, 60, 50, 12);
    c.fillStyle = "#24243a";
    c.fill();
    path(c, [[54, 58], [60, 78], [66, 58]]);
    c.fillStyle = "#d8b040";
    c.fill();
    eye(c, 55, 47, 2.5, "#8ad8ff");
    eye(c, 65, 47, 2.5, "#8ad8ff");
  });
  mk(scene, "rune", 180, 180, (c) => {
    c.strokeStyle = "#8ae8ff";
    c.lineWidth = 4;
    circle(c, 90, 90, 80);
    c.stroke();
    circle(c, 90, 90, 64);
    c.stroke();
    c.lineWidth = 3;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      c.save();
      c.translate(90 + Math.cos(a) * 72, 90 + Math.sin(a) * 72);
      c.rotate(a + Math.PI / 2);
      c.beginPath();
      c.moveTo(0, -7);
      c.lineTo(0, 7);
      c.moveTo(0, -7);
      c.lineTo(5, -2);
      if (i % 2) {
        c.moveTo(0, 0);
        c.lineTo(-5, 5);
      }
      c.stroke();
      c.restore();
    }
  });
  // ---------------- THOR ----------------
  mk(scene, "thor", 240, 240, (c) => {
    // cape
    c.beginPath();
    c.moveTo(60, 110);
    c.quadraticCurveTo(30, 200, 50, 236);
    c.lineTo(190, 236);
    c.quadraticCurveTo(210, 200, 180, 110);
    fillStroke(c, "#b8202c", "#5a0c14", 5);
    // wings on helm
    for (const s of [-1, 1]) {
      c.beginPath();
      c.moveTo(120 + s * 54, 82);
      c.quadraticCurveTo(120 + s * 110, 20, 120 + s * 92, 92);
      c.closePath();
      fillStroke(c, "#e8ecf8", "#5a6a8a", 3);
    }
    // helm + face plate
    c.beginPath();
    c.moveTo(66, 110);
    c.quadraticCurveTo(66, 36, 120, 34);
    c.quadraticCurveTo(174, 36, 174, 110);
    c.lineTo(160, 160);
    c.lineTo(80, 160);
    c.closePath();
    fillStroke(c, "#9ca8c4", "#262c44", 6);
    c.fillStyle = "#1a1e30";
    c.fillRect(84, 100, 72, 16);
    eye(c, 102, 108, 6, "#9ad8ff");
    eye(c, 138, 108, 6, "#9ad8ff");
    c.fillStyle = "#d8a040";
    c.fillRect(112, 40, 16, 60);
  });
  mk(scene, "hammer", 110, 150, (c) => {
    c.fillStyle = "#6a4a2a";
    c.fillRect(48, 60, 14, 80);
    c.strokeStyle = "#3a2610";
    c.lineWidth = 2;
    for (let y = 64; y < 136; y += 8) {
      c.beginPath();
      c.moveTo(48, y);
      c.lineTo(62, y + 5);
      c.stroke();
    }
    c.beginPath();
    c.roundRect(8, 8, 94, 58, 8);
    fillStroke(c, "#9aa2b4", "#2c3040", 5);
    c.fillStyle = "#c8d0e0";
    c.fillRect(14, 14, 82, 10);
    c.strokeStyle = "#5a6070";
    c.lineWidth = 3;
    c.strokeRect(30, 26, 50, 30);
    circle(c, 55, 144, 6);
    c.fillStyle = "#3a2610";
    c.fill();
  });
  // ---------------- FENRIR ----------------
  mk(scene, "fenrir", 280, 230, (c) => {
    path(c, [[40, 70], [62, 6], [104, 56], [176, 56], [218, 6], [240, 70], [252, 128], [214, 170], [66, 170], [28, 128]]);
    fillStroke(c, "#9eb8d8", "#1e2a40", 6);
    for (let i = 0; i < 12; i++) {
      c.beginPath();
      c.moveTo(60 + i * 14, 60 + (i % 3) * 8);
      c.lineTo(70 + i * 14, 92 + (i % 2) * 10);
      c.strokeStyle = "#d8e8ff";
      c.lineWidth = 3;
      c.stroke();
    }
    path(c, [[96, 120], [140, 186], [184, 120]]);
    fillStroke(c, "#6f88aa", "#1e2a40", 4);
    circle(c, 140, 178, 12);
    c.fillStyle = "#14141e";
    c.fill();
    for (const x of [96, 184]) {
      path(c, [[x - 24, 100], [x + 22, 94], [x, 118]]);
      c.fillStyle = "#0e1220";
      c.fill();
      eye(c, x, 106, 7, "#7ae0ff");
    }
    c.fillStyle = "white";
    for (const x of [112, 168]) path(c, [[x - 6, 168], [x, 200], [x + 6, 168]]), c.fill();
  });
  mk(scene, "fenrir_jaw", 200, 90, (c) => {
    path(c, [[10, 10], [190, 10], [160, 60], [100, 84], [40, 60]]);
    fillStroke(c, "#8aa2c4", "#1e2a40", 5);
    c.fillStyle = "white";
    for (let i = 0; i < 6; i++) path(c, [[36 + i * 26, 12], [46 + i * 26, -0 + 12], [41 + i * 26, 34 - Math.abs(i - 2.5) * 3]]), c.fill();
    c.fillStyle = "#b03040";
    c.beginPath();
    c.ellipse(100, 30, 40, 12, 0, 0, TAU);
    c.fill();
  });
  mk(scene, "chainlink", 34, 22, (c) => {
    c.beginPath();
    c.ellipse(17, 11, 14, 8, 0, 0, TAU);
    c.strokeStyle = "#c8ccd8";
    c.lineWidth = 5;
    c.stroke();
    c.strokeStyle = "#5a5e6e";
    c.lineWidth = 2;
    c.stroke();
  });
  // ---------------- KRAMPUS ----------------
  mk(scene, "krampus", 270, 270, (c) => {
    // curled horns
    for (const s of [-1, 1]) {
      c.beginPath();
      c.moveTo(135 + s * 40, 80);
      c.bezierCurveTo(135 + s * 140, 60, 135 + s * 150, -10, 135 + s * 90, 10);
      c.bezierCurveTo(135 + s * 120, 20, 135 + s * 110, 70, 135 + s * 56, 100);
      fillStroke(c, "#d8c8a0", "#4a3a20", 4);
      for (let i = 0; i < 5; i++) {
        c.beginPath();
        c.moveTo(135 + s * (60 + i * 16), 70 - i * 10);
        c.lineTo(135 + s * (66 + i * 16), 90 - i * 12);
        c.strokeStyle = "#8a7850";
        c.lineWidth = 3;
        c.stroke();
      }
    }
    // shaggy head
    c.beginPath();
    for (let i = 0; i <= 28; i++) {
      const a = (i / 28) * TAU;
      const r = 96 + (i % 2 ? 14 : 0);
      c.lineTo(135 + Math.cos(a) * r, 150 + Math.sin(a) * r * 0.95);
    }
    fillStroke(c, "#2a1e24", "#0c0608", 4);
    // face
    c.beginPath();
    c.moveTo(85, 110);
    c.quadraticCurveTo(135, 90, 185, 110);
    c.lineTo(170, 210);
    c.quadraticCurveTo(135, 236, 100, 210);
    c.closePath();
    fillStroke(c, "#5a2a2e", "#1a0a0c", 4);
    for (const x of [112, 158]) {
      path(c, [[x - 18, 132], [x + 16, 126], [x, 146]]);
      c.fillStyle = "#0c0406";
      c.fill();
      eye(c, x, 136, 6, "#ff3040");
    }
    // grin with fangs + tongue
    c.beginPath();
    c.moveTo(102, 182);
    c.quadraticCurveTo(135, 204, 168, 182);
    c.lineTo(160, 196);
    c.quadraticCurveTo(135, 214, 110, 196);
    c.closePath();
    c.fillStyle = "#140406";
    c.fill();
    c.fillStyle = "white";
    for (const x of [112, 158]) path(c, [[x - 5, 186], [x, 202], [x + 5, 186]]), c.fill();
    c.beginPath();
    c.moveTo(128, 200);
    c.quadraticCurveTo(122, 250, 140, 262);
    c.quadraticCurveTo(150, 240, 142, 200);
    fillStroke(c, "#d83048", "#5a0c14", 3);
  });
  mk(scene, "sack", 130, 140, (c) => {
    c.beginPath();
    c.moveTo(48, 30);
    c.quadraticCurveTo(0, 70, 14, 112);
    c.quadraticCurveTo(65, 146, 116, 112);
    c.quadraticCurveTo(130, 70, 82, 30);
    c.closePath();
    fillStroke(c, "#7a5a36", "#2e1e0c", 5);
    path(c, [[46, 30], [65, 8], [84, 30]]);
    fillStroke(c, "#8a6a40", "#2e1e0c", 4);
    c.fillStyle = "#c8a060";
    c.fillRect(44, 26, 42, 8);
    for (let i = 0; i < 4; i++) {
      c.beginPath();
      c.moveTo(30 + i * 22, 60);
      c.lineTo(36 + i * 20, 110);
      c.strokeStyle = "rgba(40,24,8,0.5)";
      c.lineWidth = 3;
      c.stroke();
    }
  });
  // ---------------- SANTA'S SLEIGH ----------------
  mk(scene, "sleigh", 300, 190, (c) => {
    // gift sack
    c.beginPath();
    c.moveTo(196, 70);
    c.quadraticCurveTo(170, 6, 230, 4);
    c.quadraticCurveTo(292, 8, 270, 76);
    fillStroke(c, "#7a5a36", "#2e1e0c", 4);
    for (const [x, y, col] of [[210, 30, "#2a8a50"], [246, 22, "#2860c8"], [232, 46, "#e8c040"]] as [number, number, string][]) {
      c.fillStyle = col;
      c.fillRect(x - 12, y - 12, 24, 24);
      c.fillStyle = "white";
      c.fillRect(x - 2, y - 12, 4, 24);
    }
    // santa
    circle(c, 128, 58, 34);
    fillStroke(c, "#d8282c", "#5a0a0c", 4);
    c.beginPath();
    c.moveTo(104, 34);
    c.quadraticCurveTo(128, -14, 160, 28);
    fillStroke(c, "#e02a30", "#5a0a0c", 3);
    circle(c, 162, 26, 9);
    c.fillStyle = "white";
    c.fill();
    c.fillStyle = "white";
    c.fillRect(100, 30, 56, 10);
    circle(c, 128, 46, 16);
    c.fillStyle = "#f2c8a8";
    c.fill();
    c.beginPath();
    c.moveTo(108, 50);
    c.quadraticCurveTo(128, 104, 148, 50);
    c.fillStyle = "#f4f4f8";
    c.fill();
    eye(c, 122, 44, 2.5, "#ff4050");
    eye(c, 134, 44, 2.5, "#ff4050");
    // sleigh body
    c.beginPath();
    c.moveTo(20, 80);
    c.quadraticCurveTo(10, 140, 60, 146);
    c.lineTo(250, 146);
    c.quadraticCurveTo(290, 120, 280, 80);
    c.lineTo(200, 96);
    c.lineTo(70, 96);
    c.closePath();
    fillStroke(c, "#c81e2a", "#4a060c", 5);
    c.strokeStyle = "#f0c040";
    c.lineWidth = 5;
    c.beginPath();
    c.moveTo(30, 110);
    c.quadraticCurveTo(150, 128, 268, 104);
    c.stroke();
    // runners
    c.beginPath();
    c.moveTo(40, 170);
    c.lineTo(250, 170);
    c.quadraticCurveTo(292, 168, 284, 140);
    c.strokeStyle = "#e8c040";
    c.lineWidth = 7;
    c.stroke();
    for (const x of [80, 200]) {
      c.beginPath();
      c.moveTo(x, 146);
      c.lineTo(x, 170);
      c.stroke();
    }
  });
  mk(scene, "reindeer", 130, 110, (c) => {
    // antlers
    c.strokeStyle = "#c8a070";
    c.lineWidth = 5;
    for (const s of [-1, 1]) {
      c.beginPath();
      c.moveTo(65 + s * 10, 36);
      c.lineTo(65 + s * 30, 6);
      c.moveTo(65 + s * 22, 18);
      c.lineTo(65 + s * 42, 16);
      c.moveTo(65 + s * 26, 12);
      c.lineTo(65 + s * 22, 0);
      c.stroke();
    }
    // armoured body
    c.beginPath();
    c.ellipse(65, 70, 40, 30, 0, 0, TAU);
    fillStroke(c, "#8a5a36", "#2e1a0c", 4);
    c.fillStyle = "#a8b4c8";
    c.fillRect(38, 58, 54, 12);
    c.beginPath();
    c.ellipse(65, 40, 20, 18, 0, 0, TAU);
    fillStroke(c, "#9a6a40", "#2e1a0c", 4);
    eye(c, 58, 38, 2.5, "#ffe080");
    eye(c, 72, 38, 2.5, "#ffe080");
    c.fillStyle = "#e8d8c0";
    c.fillRect(30, 92, 8, 16);
    c.fillRect(92, 92, 8, 16);
  });
  // ---------------- HELIX ZERO (player): modular parts shared by the plane and the mecha ----------------
  // Mapping (from the concept sheet): wings -> shoulder armour, cockpit -> chest core, engines -> back thrusters,
  // side boosters -> arms, landing gear -> legs; the nose folds away and a crested head rises.
  const WHITE = "#f2f4fa";
  const SHADE = "#c9cfdc";
  const LINE = "#262a3e";
  const RED = "#d8283c";
  const BLUE = "#38b8ff";
  const GOLDC = "#f0b838";
  const DARK = "#3a3f55";
  const panelLine = (c: Ctx, pts: number[][]) => {
    c.beginPath();
    c.moveTo(pts[0][0], pts[0][1]);
    for (const q of pts.slice(1)) c.lineTo(q[0], q[1]);
    c.strokeStyle = "rgba(40,46,70,0.45)";
    c.lineWidth = 2;
    c.stroke();
  };
  const paintNose = (c: Ctx) => {
    path(c, [[30, 0], [46, 56], [50, 118], [10, 118], [14, 56]]);
    fillStroke(c, WHITE, LINE, 4);
    path(c, [[30, 8], [36, 60], [30, 116], [24, 60]]);
    fillStroke(c, RED, LINE, 2);
    panelLine(c, [[16, 80], [44, 80]]);
  };
  const paintChest = (c: Ctx) => {
    path(c, [[22, 0], [74, 0], [92, 40], [86, 110], [60, 122], [36, 122], [10, 110], [4, 40]]);
    fillStroke(c, WHITE, LINE, 4);
    path(c, [[4, 40], [22, 30], [26, 100], [10, 110]]);
    fillStroke(c, RED, LINE, 2);
    path(c, [[92, 40], [74, 30], [70, 100], [86, 110]]);
    fillStroke(c, RED, LINE, 2);
    // canopy / chest core
    c.beginPath();
    c.ellipse(48, 46, 15, 32, 0, 0, TAU);
    fillStroke(c, GOLDC, LINE, 3);
    c.beginPath();
    c.ellipse(48, 42, 9, 22, 0, 0, TAU);
    const g = c.createLinearGradient(40, 20, 56, 64);
    g.addColorStop(0, "#c8f4ff");
    g.addColorStop(1, "#1a78d8");
    c.fillStyle = g;
    c.fill();
    c.fillStyle = BLUE;
    c.fillRect(34, 92, 28, 8);
    panelLine(c, [[26, 70], [36, 82]]);
    panelLine(c, [[70, 70], [60, 82]]);
  };
  const paintWing = (c: Ctx) => {
    // left wing: root on the right edge, swept tip lower-left
    path(c, [[124, 8], [124, 46], [30, 92], [4, 96], [20, 74]]);
    fillStroke(c, WHITE, LINE, 4);
    path(c, [[20, 74], [4, 96], [30, 92], [44, 80]]);
    fillStroke(c, RED, LINE, 2);
    path(c, [[124, 8], [100, 18], [100, 34], [124, 30]]);
    fillStroke(c, RED, LINE, 2);
    panelLine(c, [[110, 40], [50, 78]]);
    c.fillStyle = BLUE;
    c.fillRect(84, 34, 14, 5);
  };
  const paintEngine = (c: Ctx) => {
    path(c, [[8, 0], [32, 0], [38, 60], [34, 84], [6, 84], [2, 60]]);
    fillStroke(c, SHADE, LINE, 4);
    c.fillStyle = DARK;
    c.fillRect(6, 64, 28, 18);
    c.beginPath();
    c.ellipse(20, 86, 13, 6, 0, 0, TAU);
    fillStroke(c, BLUE, LINE, 2);
    panelLine(c, [[8, 30], [32, 30]]);
  };
  const paintBooster = (c: Ctx) => {
    path(c, [[10, 6], [26, 0], [32, 20], [32, 74], [2, 74], [2, 20]]);
    fillStroke(c, WHITE, LINE, 4);
    path(c, [[10, 6], [26, 0], [30, 18], [4, 18]]);
    fillStroke(c, RED, LINE, 2);
    c.fillStyle = BLUE;
    c.fillRect(6, 44, 22, 5);
    // fist / nozzle
    c.fillStyle = DARK;
    c.fillRect(5, 74, 24, 18);
    c.strokeStyle = LINE;
    c.lineWidth = 3;
    c.strokeRect(5, 74, 24, 18);
  };
  const paintLeg = (c: Ctx) => {
    path(c, [[8, 0], [40, 0], [42, 50], [36, 58], [12, 58], [6, 50]]);
    fillStroke(c, WHITE, LINE, 4);
    path(c, [[14, 56], [34, 56], [36, 70], [12, 70]]);
    fillStroke(c, BLUE, LINE, 3);
    path(c, [[10, 70], [38, 70], [42, 108], [6, 108]]);
    fillStroke(c, WHITE, LINE, 4);
    path(c, [[2, 106], [46, 106], [48, 122], [0, 122]]);
    fillStroke(c, RED, LINE, 3);
    panelLine(c, [[12, 24], [36, 24]]);
  };
  const paintHead = (c: Ctx) => {
    // twin crest fins
    path(c, [[34, 30], [6, 4], [12, 2], [36, 24]]);
    fillStroke(c, GOLDC, LINE, 2);
    path(c, [[34, 30], [62, 4], [56, 2], [32, 24]]);
    fillStroke(c, GOLDC, LINE, 2);
    path(c, [[16, 24], [52, 24], [56, 48], [46, 66], [22, 66], [12, 48]]);
    fillStroke(c, WHITE, LINE, 4);
    path(c, [[16, 36], [52, 36], [48, 46], [20, 46]]);
    c.fillStyle = "#0e1424";
    c.fill();
    eye(c, 26, 41, 3, "#4ae8ff");
    eye(c, 42, 41, 3, "#4ae8ff");
    path(c, [[28, 54], [40, 54], [38, 64], [30, 64]]);
    fillStroke(c, RED, LINE, 2);
    circle(c, 34, 28, 4);
    c.fillStyle = RED;
    c.fill();
  };
  const paintWaist = (c: Ctx) => {
    path(c, [[6, 0], [58, 0], [54, 22], [10, 22]]);
    fillStroke(c, DARK, LINE, 3);
    path(c, [[22, 2], [42, 2], [38, 26], [26, 26]]);
    fillStroke(c, RED, LINE, 2);
  };
  mk(scene, "zp_nose", 60, 120, paintNose);
  mk(scene, "zp_chest", 96, 124, paintChest);
  mk(scene, "zp_wing", 128, 100, paintWing);
  mk(scene, "zp_engine", 40, 94, paintEngine);
  mk(scene, "zp_booster", 34, 94, paintBooster);
  mk(scene, "zp_leg", 50, 124, paintLeg);
  mk(scene, "zp_head", 68, 70, paintHead);
  mk(scene, "zp_waist", 64, 28, paintWaist);
  // the assembled plane (hangar, HUD and menus): same parts at their flight-mode positions (2x scale)
  mk(scene, "zero_jet", 260, 300, (c) => {
    const at = (fn: (c: Ctx) => void, w: number, h: number, cx: number, cy: number, flip = false) => {
      c.save();
      c.translate(cx, cy);
      if (flip) c.scale(-1, 1);
      c.translate(-w / 2, -h / 2);
      fn(c);
      c.restore();
    };
    at(paintEngine, 40, 94, 130 - 24, 210);
    at(paintEngine, 40, 94, 130 + 24, 210);
    at(paintBooster, 34, 94, 130 - 60, 182);
    at(paintBooster, 34, 94, 130 + 60, 182);
    at(paintNose, 60, 120, 130, 58);
    at(paintChest, 96, 124, 130, 150);
    at(paintWing, 128, 100, 130 - 76, 170);
    at(paintWing, 128, 100, 130 + 76, 170, true);
  });
  mk(scene, "zero_blade", 40, 220, (c) => {    const g = c.createLinearGradient(0, 0, 40, 0);
    g.addColorStop(0, "rgba(90,220,255,0)");
    g.addColorStop(0.3, "rgba(120,230,255,0.9)");
    g.addColorStop(0.5, "rgba(255,255,255,1)");
    g.addColorStop(0.7, "rgba(120,230,255,0.9)");
    g.addColorStop(1, "rgba(90,220,255,0)");
    c.fillStyle = g;
    path(c, [[20, 0], [32, 30], [30, 186], [10, 186], [8, 30]]);
    c.fill();
    c.fillStyle = "#e8b830";
    c.fillRect(4, 186, 32, 8);
    c.fillStyle = "#3a3e54";
    c.fillRect(14, 194, 12, 24);
  });
  mk(scene, "slashwave", 120, 60, (c) => {
    // crescent pointing up (-y); rotated to velocity at draw time (sprite points up)
    c.beginPath();
    c.ellipse(60, 50, 56, 40, 0, Math.PI, TAU);
    c.ellipse(60, 58, 44, 26, 0, TAU, Math.PI, true);
    c.closePath();
    const g = c.createLinearGradient(0, 10, 0, 50);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(1, "rgba(90,220,255,0.6)");
    c.fillStyle = g;
    c.fill();
  });
}
