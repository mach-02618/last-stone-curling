// Canvas rendering: the rink from above, both teams, the brush trail,
// sweepers at work and measurement lines when the end is counted.
// Everything is drawn from code; there are no image assets.

import { SHEET } from "./physics.js";
import { rngFrom } from "./rng.js";

export const TEAM_STYLE = {
  ember: { name: "EMBER", main: "#e8442e", dark: "#9c2415", light: "#ffb199", handle: "#f0563a" },
  glacier: { name: "GLACIER", main: "#f2b705", dark: "#9a7400", light: "#ffe08a", handle: "#ffc61a" },
};

// Camera: full sheet, or a house close-up for counting the end.
export function cameraFor(mode, width, height) {
  if (mode === "house") {
    const scale = Math.min(width / 11.5, height / 7.6);
    return { scale, ox: width / 2 - (SHEET.houseX - 0.6) * scale, oy: height / 2 };
  }
  const scale = Math.min(width / 24.6, height / 8.6);
  return { scale, ox: width / 2 - 10.4 * scale, oy: height / 2 + 6 };
}

export function toScreen(cam, x, y) {
  return [cam.ox + x * cam.scale, cam.oy + y * cam.scale];
}
export function toWorld(cam, px, py) {
  return [(px - cam.ox) / cam.scale, (py - cam.oy) / cam.scale];
}

const pebbles = (() => {
  const rng = rngFrom(20261229, "ice-pebble");
  return Array.from({ length: 900 }, () => ({
    x: -1.6 + rng() * 24.4, y: -2.75 + rng() * 5.5, r: 0.5 + rng() * 1.3, a: 0.05 + rng() * 0.12,
  }));
})();

const crowd = (() => {
  const rng = rngFrom(20261229, "crowd");
  const palette = ["#35507a", "#7a3b35", "#3f6b5a", "#8a7a3a", "#5a4a7a", "#946b4a", "#2e5a6e"];
  return Array.from({ length: 340 }, (_, i) => ({
    u: rng(), v: rng(), row: i % 5, color: palette[Math.floor(rng() * palette.length)],
  }));
})();

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawArena(ctx, w, h, cam, time) {
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, "#0d1b30");
  bg.addColorStop(0.5, "#12263f");
  bg.addColorStop(1, "#0a1626");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  // Stands above and below the sheet, gently bobbing.
  for (const side of [0, 1]) {
    for (const fan of crowd) {
      const x = fan.u * w;
      const band = side === 0 ? 14 + fan.row * 17 : h - 84 + fan.row * 17;
      const bob = Math.sin(time * 2.1 + fan.u * 40 + fan.row) * 1.6;
      ctx.fillStyle = fan.color;
      ctx.beginPath();
      ctx.arc(x, band + fan.v * 8 + bob, 4.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(240,205,170,0.85)";
      ctx.beginPath();
      ctx.arc(x, band + fan.v * 8 + bob - 4.4, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Banners on the boards.
  ctx.font = "800 15px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(190,220,250,0.75)";
  ctx.fillText("LAST STONE CURLING CLUB", w / 2, 108);
  ctx.fillStyle = "rgba(255,196,64,0.8)";
  ctx.fillText("SWEEP HARD · CURL LATE · STEAL THE HOUSE", w / 2, h - 96);
  void cam;
}

function drawSheet(ctx, cam) {
  const [x0, y0] = toScreen(cam, -1.7, -2.85);
  const [x1, y1] = toScreen(cam, 22.4, 2.85);
  // Boards and shadow.
  ctx.fillStyle = "rgba(0,0,0,0.45)";
  roundRect(ctx, x0 - 12, y0 - 8, x1 - x0 + 24, y1 - y0 + 26, 18);
  ctx.fill();
  ctx.fillStyle = "#274b73";
  roundRect(ctx, x0 - 11, y0 - 11, x1 - x0 + 22, y1 - y0 + 22, 16);
  ctx.fill();
  const ice = ctx.createLinearGradient(x0, y0, x1, y1);
  ice.addColorStop(0, "#eaf4fb");
  ice.addColorStop(0.55, "#dceef9");
  ice.addColorStop(1, "#e8f3fb");
  ctx.fillStyle = ice;
  roundRect(ctx, x0, y0, x1 - x0, y1 - y0, 10);
  ctx.fill();
  ctx.save();
  roundRect(ctx, x0, y0, x1 - x0, y1 - y0, 10);
  ctx.clip();
  // Pebble texture.
  for (const p of pebbles) {
    const [px, py] = toScreen(cam, p.x, p.y);
    ctx.fillStyle = `rgba(120,165,205,${p.a})`;
    ctx.beginPath();
    ctx.arc(px, py, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  // House rings: 12ft blue, 8ft white, 4ft red, button white.
  const [hx, hy] = toScreen(cam, SHEET.houseX, 0);
  const rings = [
    [SHEET.houseR, "#2f6fb4"], [1.22, "#f4f9fd"], [0.61, "#d63a2c"], [0.15, "#f4f9fd"],
  ];
  for (const [r, color] of rings) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(hx, hy, r * cam.scale, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = "rgba(30,70,110,0.35)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(hx, hy, SHEET.houseR * cam.scale, 0, Math.PI * 2);
  ctx.stroke();
  // Lines: centre, tee, hog (red), back, side lines.
  const line = (wx, color, width, dash = []) => {
    const [lx] = toScreen(cam, wx, 0);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.setLineDash(dash);
    ctx.beginPath();
    ctx.moveTo(lx, y0 + 4);
    ctx.lineTo(lx, y1 - 4);
    ctx.stroke();
    ctx.setLineDash([]);
  };
  ctx.strokeStyle = "rgba(47,111,180,0.55)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x0 + 6, hy);
  ctx.lineTo(x1 - 6, hy);
  ctx.stroke();
  line(SHEET.houseX, "rgba(47,111,180,0.55)", 2);
  line(SHEET.hogX, "rgba(214,58,44,0.85)", 4);
  line(8.4, "rgba(214,58,44,0.5)", 3);
  line(SHEET.backX, "rgba(30,70,110,0.7)", 3);
  line(SHEET.hackX, "rgba(30,70,110,0.45)", 2, [6, 6]);
  for (const sy of [-SHEET.halfWidth, SHEET.halfWidth]) {
    const [, ly] = toScreen(cam, 0, sy);
    ctx.strokeStyle = "rgba(30,70,110,0.65)";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(x0 + 4, ly);
    ctx.lineTo(x1 - 4, ly);
    ctx.stroke();
  }
  // Hack blocks.
  const [hackX, hackY] = toScreen(cam, SHEET.hackX - 0.55, 0);
  ctx.fillStyle = "#17324f";
  for (const dy of [-0.34, 0.34]) {
    roundRect(ctx, hackX - 5, hackY + dy * cam.scale - 5, 22, 10, 4);
    ctx.fill();
  }
  // Line labels.
  ctx.font = "700 11px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(160,40,28,0.9)";
  const [hogPx] = toScreen(cam, SHEET.hogX, 0);
  ctx.fillText("HOG LINE", hogPx, y0 + 16);
  ctx.fillStyle = "rgba(30,70,110,0.8)";
  const [backPx] = toScreen(cam, SHEET.backX, 0);
  ctx.fillText("BACK", backPx, y0 + 16);
  ctx.restore();
}

function drawTrail(ctx, cam, trail) {
  if (!trail || trail.length < 2) return;
  // The polished brush path: a bright swept ribbon with streaks.
  for (const pass of [
    { width: 0.78, style: "rgba(70,150,215,0.38)" },
    { width: 0.52, style: "rgba(120,195,245,0.62)" },
    { width: 0.2, style: "rgba(255,255,255,0.9)" },
  ]) {
    ctx.strokeStyle = pass.style;
    ctx.lineWidth = pass.width * cam.scale;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    trail.forEach((p, i) => {
      const [px, py] = toScreen(cam, p.x, p.y);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke();
  }
  // Brush streak ticks across the ribbon.
  ctx.strokeStyle = "rgba(40,110,180,0.55)";
  ctx.lineWidth = 2.5;
  for (let i = 2; i < trail.length; i += 3) {
    const a = trail[i - 1], b = trail[i];
    const dx = b.x - a.x, dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len;
    const [px, py] = toScreen(cam, b.x, b.y);
    ctx.beginPath();
    ctx.moveTo(px - nx * 0.3 * cam.scale, py - ny * 0.3 * cam.scale);
    ctx.lineTo(px + nx * 0.3 * cam.scale, py + ny * 0.3 * cam.scale);
    ctx.stroke();
  }
}

function drawStone(ctx, cam, stone, highlight) {
  const [px, py] = toScreen(cam, stone.x, stone.y);
  const r = SHEET.stoneR * cam.scale;
  const style = TEAM_STYLE[stone.team];
  ctx.fillStyle = "rgba(20,45,75,0.35)";
  ctx.beginPath();
  ctx.ellipse(px + 3, py + 5, r, r * 0.82, 0, 0, Math.PI * 2);
  ctx.fill();
  const granite = ctx.createRadialGradient(px - r * 0.35, py - r * 0.4, r * 0.15, px, py, r);
  granite.addColorStop(0, "#8d99a6");
  granite.addColorStop(0.65, "#5d6a77");
  granite.addColorStop(1, "#39434e");
  ctx.fillStyle = granite;
  ctx.beginPath();
  ctx.arc(px, py, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(15,25,38,0.6)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Running band + coloured handle, rotating with the stone's turn.
  ctx.strokeStyle = style.main;
  ctx.lineWidth = Math.max(2.5, r * 0.2);
  ctx.beginPath();
  ctx.arc(px, py, r * 0.72, 0, Math.PI * 2);
  ctx.stroke();
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(stone.angle);
  ctx.fillStyle = style.handle;
  roundRect(ctx, -r * 0.62, -r * 0.17, r * 1.24, r * 0.34, r * 0.16);
  ctx.fill();
  ctx.fillStyle = style.dark;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  if (highlight) {
    ctx.strokeStyle = "rgba(255,255,255,0.95)";
    ctx.lineWidth = 2.5;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.arc(px, py, r + 5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

function drawPerson(ctx, cam, x, y, team, pose, time) {
  const [px, py] = toScreen(cam, x, y);
  const s = cam.scale / 27;
  const style = TEAM_STYLE[team];
  ctx.fillStyle = "rgba(20,45,75,0.3)";
  ctx.beginPath();
  ctx.ellipse(px + 2, py + 8 * s, 9 * s, 5 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  // Body (team jacket), head, legs in a slide or sweep stance.
  ctx.strokeStyle = "#1d2c3f";
  ctx.lineWidth = 4.5 * s;
  ctx.lineCap = "round";
  const stride = pose === "sweep" ? Math.sin(time * 16 + x) * 3 * s : 0;
  ctx.beginPath();
  ctx.moveTo(px, py + 2 * s);
  ctx.lineTo(px - 7 * s, py + 11 * s + stride);
  ctx.moveTo(px, py + 2 * s);
  ctx.lineTo(px + 7 * s, py + 11 * s - stride);
  ctx.stroke();
  ctx.fillStyle = style.main;
  roundRect(ctx, px - 7 * s, py - 9 * s, 14 * s, 13 * s, 5 * s);
  ctx.fill();
  ctx.fillStyle = "#f0cdaa";
  ctx.beginPath();
  ctx.arc(px, py - 13 * s, 5.2 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = style.dark;
  ctx.beginPath();
  ctx.arc(px, py - 14.5 * s, 5.2 * s, Math.PI, Math.PI * 2);
  ctx.fill();
  if (pose === "sweep") {
    // Brush working the ice ahead, oscillating fast.
    const swing = Math.sin(time * 18 + x * 3) * 7 * s;
    ctx.strokeStyle = "#7a5a34";
    ctx.lineWidth = 3 * s;
    ctx.beginPath();
    ctx.moveTo(px + 5 * s, py - 2 * s);
    ctx.lineTo(px + 20 * s, py + 12 * s + swing);
    ctx.stroke();
    ctx.fillStyle = style.dark;
    roundRect(ctx, px + 16 * s, py + 9 * s + swing, 11 * s, 6 * s, 2 * s);
    ctx.fill();
  }
}

function drawPreview(ctx, cam, preview, team) {
  if (!preview || !preview.path || preview.path.length < 2) return;
  const style = TEAM_STYLE[team];
  ctx.fillStyle = style.main;
  preview.path.forEach((p, i) => {
    if (i % 2 !== 0) return;
    const [px, py] = toScreen(cam, p.x, p.y);
    ctx.globalAlpha = 0.25 + 0.55 * (i / preview.path.length);
    ctx.beginPath();
    ctx.arc(px, py, 3.2, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.globalAlpha = 1;
  const end = preview.path[preview.path.length - 1];
  const [ex, ey] = toScreen(cam, end.x, end.y);
  ctx.strokeStyle = style.main;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(ex, ey, SHEET.stoneR * cam.scale, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(ex - 8, ey); ctx.lineTo(ex + 8, ey);
  ctx.moveTo(ex, ey - 8); ctx.lineTo(ex, ey + 8);
  ctx.stroke();
}

function drawMeasure(ctx, cam, ranked) {
  if (!ranked || ranked.length === 0) return;
  const [hx, hy] = toScreen(cam, SHEET.houseX, 0);
  ranked.slice(0, 5).forEach((entry, i) => {
    const [px, py] = toScreen(cam, entry.stone.x, entry.stone.y);
    const style = TEAM_STYLE[entry.stone.team];
    ctx.strokeStyle = i === 0 ? "#ffffff" : style.main;
    ctx.lineWidth = i === 0 ? 3 : 2;
    ctx.setLineDash(i === 0 ? [] : [6, 5]);
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.lineTo(px, py);
    ctx.stroke();
    ctx.setLineDash([]);
    if (cam.scale < 50) return; // full-sheet view: lines only, panel lists distances
    const label = `${entry.dist.toFixed(2)}m`;
    ctx.font = "800 13px system-ui, sans-serif";
    const dx = px - hx, dy = py - hy;
    const len = Math.hypot(dx, dy) || 1;
    const side = i % 2 === 0 ? 1 : -1;
    const mx = hx + dx * 0.88 + (-dy / len) * 24 * side;
    const my = hy + dy * 0.88 + (dx / len) * 24 * side;
    const wdt = ctx.measureText(label).width + 12;
    ctx.fillStyle = "rgba(10,25,45,0.88)";
    roundRect(ctx, mx - wdt / 2, my - 12, wdt, 20, 6);
    ctx.fill();
    ctx.fillStyle = i === 0 ? "#ffd94d" : "#eaf4fb";
    ctx.textAlign = "center";
    ctx.fillText(label, mx, my + 3);
  });
}

function drawParticles(ctx, cam, particles) {
  for (const p of particles) {
    const [px, py] = toScreen(cam, p.x, p.y);
    ctx.fillStyle = p.color;
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.beginPath();
    ctx.arc(px, py, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawCallout(ctx, w, callout) {
  if (!callout) return;
  ctx.font = "900 30px system-ui, sans-serif";
  const textW = ctx.measureText(callout).width;
  const bw = Math.min(w - 40, textW + 56);
  const bx = (w - bw) / 2, by = 118;
  ctx.fillStyle = "rgba(8,22,40,0.88)";
  roundRect(ctx, bx, by, bw, 52, 14);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,201,64,0.9)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = "#fff3d6";
  ctx.textAlign = "center";
  ctx.fillText(callout, w / 2, by + 36);
}

// One frame. `view` carries camera mode, preview, trail, people and FX.
export function drawScene(ctx, w, h, state, view, time) {
  const cam = cameraFor(view.camera, w, h);
  drawArena(ctx, w, h, cam, time);
  drawSheet(ctx, cam);
  drawTrail(ctx, cam, view.trail);
  drawPreview(ctx, cam, view.preview, state.turnTeam);
  const shotStone = view.measure && view.measure.length ? view.measure[0].stone : null;
  for (const stone of state.stones) {
    if (!stone.out) drawStone(ctx, cam, stone, stone === shotStone || stone === view.highlight);
  }
  if (view.measure) drawMeasure(ctx, cam, view.measure);
  // People: the thrower in the hack, two sweepers with the moving stone.
  if (view.thrower) drawPerson(ctx, cam, SHEET.hackX - 0.15, 0.85, view.thrower, "ready", time);
  if (view.sweepers) {
    const s = view.sweepers;
    drawPerson(ctx, cam, s.x + 0.55, s.y - 0.78, s.team, "sweep", time);
    drawPerson(ctx, cam, s.x + 0.55, s.y + 0.78, s.team, "sweep", time + 0.4);
  }
  drawParticles(ctx, cam, view.particles || []);
  drawCallout(ctx, w, view.callout);
  return cam;
}
