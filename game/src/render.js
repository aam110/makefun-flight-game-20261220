// render.js — chase-view pseudo-3D over the contour country. A perspective
// camera rides behind the glider; the heightfield is drawn as a banded
// topographic mesh (teal valleys rising to copper ridges and snow), then
// river, lake, forest, villages, landmarks, thermal columns, amber rings
// and the strip are projected into the same space. The glider itself is
// drawn large in the foreground with its instrument panel lit.

import {
  VALLEYS, THERMALS, SHEARS, LANDMARKS, FLOCKS, FOREST, BOULDERS,
  HOUSES, RIVER, ROADS, CLOUDS, terrainHeight, mulberry32,
} from './world.js';
import { valleyRings, nextRing } from './flight.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const SCENE_W = 972;          // right 308 px belong to the HUD panel
const CX = SCENE_W / 2;
const FOCAL = 830;

export function makeCamera(state) {
  const fx = Math.sin(state.heading);
  const fy = Math.cos(state.heading);
  const rx = Math.cos(state.heading);
  const ry = -Math.sin(state.heading);
  const camX = state.x - fx * 48;
  const camY = state.y - fy * 48;
  const camAlt = state.alt + 14;
  const roll = -state.bank * 0.5;
  const cosR = Math.cos(roll);
  const sinR = Math.sin(roll);
  const horizon = 318 + state.pitch * 64;

  function project(x, y, alt) {
    const dx = x - camX;
    const dy = y - camY;
    const fwd = dx * fx + dy * fy;
    if (fwd < 7) return null;
    const right = dx * rx + dy * ry;
    const up = alt - camAlt;
    let sx = CX + (right / fwd) * FOCAL;
    let sy = horizon - (up / fwd) * FOCAL;
    // Roll the whole world a little against the bank, as a chase camera does.
    const ox = sx - CX;
    const oy = sy - 360;
    sx = CX + ox * cosR - oy * sinR;
    sy = 360 + ox * sinR + oy * cosR;
    return { x: sx, y: sy, fwd, scale: FOCAL / fwd };
  }
  return { project, fx, fy, rx, ry, camX, camY, camAlt, horizon };
}

const BANDS = [
  [90, '#14454f'], [160, '#175c5c'], [230, '#1e7264'], [300, '#2c8768'],
  [370, '#4f9463'], [440, '#8a8f4c'], [510, '#b07f3e'], [580, '#c97e3c'],
  [660, '#dd9c52'], [750, '#ecc08a'], [860, '#f6ecd9'], [1e9, '#fffaf0'],
];

function bandColour(h, shade) {
  for (const [limit, colour] of BANDS) {
    if (h < limit) return shadeColour(colour, shade);
  }
  return '#fffaf0';
}

function shadeColour(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.round(((n >> 16) & 255) * f));
  const g = Math.min(255, Math.round(((n >> 8) & 255) * f));
  const b = Math.min(255, Math.round((n & 255) * f));
  return `rgb(${r},${g},${b})`;
}

function drawSky(ctx, state, cam) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, '#141d38');
  grad.addColorStop(0.34, '#2c3a63');
  grad.addColorStop(0.52, '#7a5570');
  grad.addColorStop(0.62, '#d98a52');
  grad.addColorStop(0.7, '#f2b26b');
  grad.addColorStop(1, '#3a4a52');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, SCENE_W, VIEW_H);

  // Early stars in the indigo, seeded so screenshots are identical.
  const rng = mulberry32(4242);
  ctx.fillStyle = 'rgba(255,244,214,0.85)';
  for (let i = 0; i < 150; i++) {
    const sx = rng() * SCENE_W;
    const sy = rng() * 240;
    const tw = 0.35 + rng() * 0.65;
    ctx.globalAlpha = tw * Math.max(0, 1 - sy / 260);
    ctx.fillRect(sx, sy, rng() < 0.12 ? 2 : 1.3, 1.3);
  }
  ctx.globalAlpha = 1;

  // The low sun, fixed in the west; it swings across the frame as you turn.
  const sun = cam.project(state.x - 9000, state.y + 2600, state.alt + 620);
  if (sun && sun.x > -260 && sun.x < SCENE_W + 260) {
    const glow = ctx.createRadialGradient(sun.x, sun.y, 4, sun.x, sun.y, 300);
    glow.addColorStop(0, 'rgba(255,214,140,0.95)');
    glow.addColorStop(0.18, 'rgba(255,170,90,0.55)');
    glow.addColorStop(1, 'rgba(255,150,80,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sun.x - 300, sun.y - 300, 600, 600);
    ctx.fillStyle = '#ffe3ae';
    ctx.beginPath();
    ctx.arc(sun.x, sun.y, 34, 0, Math.PI * 2);
    ctx.fill();
  }

  // Dusk cloud puffs, flat-bottomed, copper underneath.
  for (const cloud of CLOUDS) {
    const p = cam.project(cloud.x, cloud.y, cloud.alt);
    if (!p || p.fwd > 9000) continue;
    const w = cloud.r * p.scale;
    if (w < 26 || p.x < -w || p.x > SCENE_W + w) continue;
    const hgt = w * 0.2;
    ctx.fillStyle = cloud.tone < 0.5 ? 'rgba(70,72,110,0.82)' : 'rgba(96,80,116,0.8)';
    for (let i = 0; i < 5; i++) {
      const off = (i - 2) * w * 0.3;
      ctx.beginPath();
      ctx.ellipse(p.x + off, p.y - Math.abs(i - 2) * -hgt * 0.24, w * 0.34, hgt, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(242,160,92,0.5)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + hgt * 0.72, w * 0.72, hgt * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawTerrain(ctx, state, cam) {
  const ROWS = 38;
  const COLS = 48;
  const grid = [];
  for (let i = 0; i <= ROWS; i++) {
    const fwd = 64 * Math.pow(1.135, i);
    const row = [];
    for (let j = 0; j <= COLS; j++) {
      const right = (j / COLS - 0.5) * 2.9 * fwd;
      const wx = cam.camX + cam.fx * fwd + cam.rx * right;
      const wy = cam.camY + cam.fy * fwd + cam.ry * right;
      const h = terrainHeight(wx, wy);
      row.push({ p: cam.project(wx, wy, h), h, wx, wy });
    }
    grid.push(row);
  }
  // Painter: far rows first.
  for (let i = ROWS - 1; i >= 0; i--) {
    for (let j = 0; j < COLS; j++) {
      const a = grid[i][j], b = grid[i][j + 1];
      const c = grid[i + 1][j + 1], d = grid[i + 1][j];
      if (!a.p || !b.p || !c.p || !d.p) continue;
      if (Math.max(a.p.x, b.p.x, c.p.x, d.p.x) < -40) continue;
      if (Math.min(a.p.x, b.p.x, c.p.x, d.p.x) > SCENE_W + 40) continue;
      const avgH = (a.h + b.h + c.h + d.h) / 4;
      const slope = Math.abs(c.h - a.h) + Math.abs(d.h - b.h);
      const shade = Math.max(0.62, 1.06 - slope * 0.004) * (0.92 + ((i * 7 + j * 13) % 5) * 0.035);
      ctx.beginPath();
      ctx.moveTo(a.p.x, a.p.y);
      ctx.lineTo(b.p.x, b.p.y);
      ctx.lineTo(c.p.x, c.p.y);
      ctx.lineTo(d.p.x, d.p.y);
      ctx.closePath();
      ctx.fillStyle = bandColour(avgH, shade);
      ctx.fill();
      ctx.strokeStyle = 'rgba(16,34,40,0.34)';
      ctx.lineWidth = 1;
      ctx.stroke();
      // Contour tick: a darker line where the quad crosses a 100 m contour.
      if (Math.floor(avgH / 100) !== Math.floor(a.h / 100) && i < 26) {
        ctx.strokeStyle = 'rgba(20,40,44,0.55)';
        ctx.beginPath();
        ctx.moveTo(a.p.x, a.p.y);
        ctx.lineTo(b.p.x, b.p.y);
        ctx.stroke();
      }
    }
  }
}

function polyline(ctx, cam, pts, width, colour) {
  ctx.strokeStyle = colour;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  let prev = null;
  for (const pt of pts) {
    const p = cam.project(pt.x, pt.y, pt.h);
    if (p && prev && p.fwd < 7000) {
      ctx.lineWidth = Math.max(1, width * p.scale);
      ctx.beginPath();
      ctx.moveTo(prev.x, prev.y);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    }
    prev = p && p.fwd < 7000 ? p : null;
  }
}

function drawWaterAndRoads(ctx, cam) {
  // Lake Saffron: a still disc catching the last light.
  const lake = LANDMARKS[0];
  ctx.beginPath();
  let started = false;
  for (let i = 0; i <= 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    const x = lake.x + Math.cos(a) * 520;
    const y = lake.y + Math.sin(a) * 380;
    const p = cam.project(x, y, terrainHeight(x, y) + 6);
    if (!p) { started = false; continue; }
    if (!started) { ctx.moveTo(p.x, p.y); started = true; } else ctx.lineTo(p.x, p.y);
  }
  ctx.closePath();
  const lg = ctx.createLinearGradient(0, 240, 0, 620);
  lg.addColorStop(0, '#7fd4c9');
  lg.addColorStop(0.55, '#2e8f96');
  lg.addColorStop(1, '#f2b26b');
  ctx.fillStyle = lg;
  ctx.globalAlpha = 0.92;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = 'rgba(255,232,190,0.7)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  polyline(ctx, cam, RIVER, 30, 'rgba(64,178,184,0.85)');
  polyline(ctx, cam, RIVER, 12, 'rgba(168,240,232,0.8)');
  for (const road of ROADS) {
    const pts = road.map(([x, y]) => ({ x, y, h: terrainHeight(x, y) + 4 }));
    polyline(ctx, cam, pts, 9, 'rgba(232,214,178,0.55)');
  }
}

function drawForestAndRocks(ctx, cam) {
  for (const tree of FOREST) {
    const p = cam.project(tree.x, tree.y, tree.h);
    if (!p || p.fwd > 3200 || p.x < -20 || p.x > SCENE_W + 20) continue;
    const s = 17 * tree.s * p.scale;
    if (s < 2.2) continue;
    ctx.fillStyle = tree.tone < 0.5 ? '#123c33' : '#1a5240';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - s);
    ctx.lineTo(p.x - s * 0.34, p.y);
    ctx.lineTo(p.x + s * 0.34, p.y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(242,178,107,0.5)';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - s);
    ctx.lineTo(p.x + s * 0.34, p.y);
    ctx.lineTo(p.x, p.y);
    ctx.closePath();
    ctx.fill();
  }
  for (const rock of BOULDERS) {
    const p = cam.project(rock.x, rock.y, rock.h);
    if (!p || p.fwd > 3000 || p.x < -20 || p.x > SCENE_W + 20) continue;
    const s = 11 * rock.s * p.scale;
    if (s < 1.8) continue;
    ctx.fillStyle = rock.tone < 0.5 ? '#8a7a68' : '#a08a72';
    ctx.beginPath();
    ctx.moveTo(p.x - s, p.y);
    ctx.lineTo(p.x - s * 0.3, p.y - s * 0.8);
    ctx.lineTo(p.x + s * 0.55, p.y - s * 0.55);
    ctx.lineTo(p.x + s, p.y);
    ctx.closePath();
    ctx.fill();
  }
}

function drawHouses(ctx, cam) {
  const sorted = HOUSES
    .map((h) => ({ h, p: cam.project(h.x, h.y, h.h) }))
    .filter((e) => e.p && e.p.fwd < 3600 && e.p.x > -60 && e.p.x < SCENE_W + 60)
    .sort((a, b) => b.p.fwd - a.p.fwd);
  for (const { h, p } of sorted) {
    const w = h.w * p.scale;
    if (w < 2.4) continue;
    const wallH = w * 0.62;
    ctx.fillStyle = h.lit < 0.5 ? '#e8dcc4' : '#d9c8a8';
    ctx.fillRect(p.x - w / 2, p.y - wallH, w, wallH);
    ctx.fillStyle = h.lit < 0.4 ? '#a34a2e' : '#7c4a34';
    ctx.beginPath();
    ctx.moveTo(p.x - w * 0.62, p.y - wallH);
    ctx.lineTo(p.x, p.y - wallH - w * 0.42);
    ctx.lineTo(p.x + w * 0.62, p.y - wallH);
    ctx.closePath();
    ctx.fill();
    // Lit windows: the village is awake, watching you come home engineless.
    ctx.fillStyle = '#ffd98a';
    const wins = w > 14 ? 3 : 1;
    for (let i = 0; i < wins; i++) {
      ctx.fillRect(p.x - w * 0.3 + i * w * 0.28, p.y - wallH * 0.62, Math.max(1.4, w * 0.13), Math.max(1.4, w * 0.16));
    }
  }
}

function drawStructure(ctx, state, cam, lm) {
  const ground = terrainHeight(lm.x, lm.y);
  const p = cam.project(lm.x, lm.y, ground);
  if (!p || p.fwd > 5200 || p.x < -120 || p.x > SCENE_W + 120) return;
  const s = p.scale;
  const u = (metres) => metres * s;
  ctx.save();
  ctx.translate(p.x, p.y);
  const stone = '#cfc0a4';
  const dark = '#5a4a3a';
  switch (lm.kind) {
    case 'castle': {
      ctx.fillStyle = stone;
      ctx.fillRect(-u(46), -u(58), u(92), u(58));
      for (const tx of [-46, 30]) {
        ctx.fillRect(u(tx), -u(104), u(20), u(104));
        ctx.fillStyle = '#8c3f2a';
        ctx.beginPath();
        ctx.moveTo(u(tx - 4), -u(104));
        ctx.lineTo(u(tx + 10), -u(136));
        ctx.lineTo(u(tx + 24), -u(104));
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = stone;
      }
      ctx.fillStyle = '#ffd98a';
      for (let i = 0; i < 5; i++) ctx.fillRect(-u(34) + i * u(17), -u(44), u(5), u(9));
      break;
    }
    case 'observatory': {
      ctx.fillStyle = stone;
      ctx.fillRect(-u(30), -u(44), u(60), u(44));
      ctx.fillStyle = '#e8f2f2';
      ctx.beginPath();
      ctx.arc(0, -u(44), u(32), Math.PI, 0);
      ctx.fill();
      ctx.strokeStyle = dark;
      ctx.lineWidth = Math.max(1, u(3));
      ctx.beginPath();
      ctx.moveTo(0, -u(76));
      ctx.lineTo(u(38), -u(112));
      ctx.stroke();
      break;
    }
    case 'windfarm': {
      for (let i = 0; i < 4; i++) {
        const ox = u((i - 1.5) * 130);
        const oy = u((i % 2) * 26);
        ctx.strokeStyle = '#eef4f2';
        ctx.lineWidth = Math.max(1.2, u(4));
        ctx.beginPath();
        ctx.moveTo(ox, oy);
        ctx.lineTo(ox, oy - u(96));
        ctx.stroke();
        const spin = state.t * 1.7 + i * 1.3;
        ctx.lineWidth = Math.max(1, u(3));
        for (let b = 0; b < 3; b++) {
          const a = spin + b * (Math.PI * 2 / 3);
          ctx.beginPath();
          ctx.moveTo(ox, oy - u(96));
          ctx.lineTo(ox + Math.cos(a) * u(42), oy - u(96) + Math.sin(a) * u(42));
          ctx.stroke();
        }
      }
      break;
    }
    case 'mast': {
      ctx.strokeStyle = '#3c4654';
      ctx.lineWidth = Math.max(1, u(3));
      ctx.beginPath();
      ctx.moveTo(-u(20), 0); ctx.lineTo(0, -u(210)); ctx.lineTo(u(20), 0);
      ctx.moveTo(-u(13), -u(70)); ctx.lineTo(u(13), -u(70));
      ctx.moveTo(-u(7), -u(140)); ctx.lineTo(u(7), -u(140));
      ctx.stroke();
      const blink = Math.sin(state.t * 3.4) > 0;
      ctx.fillStyle = blink ? '#ff5a4a' : '#7c2a22';
      ctx.beginPath();
      ctx.arc(0, -u(214), Math.max(2, u(6)), 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'dam': {
      ctx.fillStyle = '#9aa4a8';
      ctx.beginPath();
      ctx.moveTo(-u(150), 0);
      ctx.quadraticCurveTo(0, -u(66), u(150), 0);
      ctx.lineTo(u(150), u(14));
      ctx.lineTo(-u(150), u(14));
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(190,240,238,0.85)';
      for (let i = -2; i <= 2; i++) ctx.fillRect(u(i * 46 - 4), -u(26), u(8), u(40));
      break;
    }
    case 'bridge': {
      ctx.strokeStyle = '#b8532f';
      ctx.lineWidth = Math.max(1.4, u(5));
      ctx.beginPath();
      ctx.moveTo(-u(170), -u(16));
      ctx.quadraticCurveTo(0, -u(74), u(170), -u(16));
      ctx.stroke();
      ctx.lineWidth = Math.max(1, u(2.4));
      for (let i = -4; i <= 4; i++) {
        ctx.beginPath();
        ctx.moveTo(u(i * 38), -u(16) - Math.cos(i / 4.6) * u(26));
        ctx.lineTo(u(i * 38), u(18));
        ctx.stroke();
      }
      break;
    }
    case 'mine': {
      ctx.strokeStyle = dark;
      ctx.lineWidth = Math.max(1.4, u(5));
      ctx.beginPath();
      ctx.moveTo(-u(34), 0); ctx.lineTo(0, -u(96)); ctx.lineTo(u(34), 0);
      ctx.moveTo(-u(34), 0); ctx.lineTo(u(34), 0);
      ctx.stroke();
      ctx.fillStyle = '#2e2a26';
      ctx.beginPath();
      ctx.arc(0, -u(96), Math.max(2.4, u(15)), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffd98a';
      ctx.fillRect(-u(52), -u(16), u(26), u(16));
      ctx.fillRect(u(28), -u(16), u(26), u(16));
      break;
    }
    case 'monastery': {
      ctx.fillStyle = '#e6d9bd';
      ctx.fillRect(-u(52), -u(40), u(104), u(40));
      ctx.fillStyle = '#6a4a34';
      ctx.beginPath();
      ctx.moveTo(-u(58), -u(40)); ctx.lineTo(0, -u(72)); ctx.lineTo(u(58), -u(40));
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e6d9bd';
      ctx.fillRect(u(34), -u(104), u(20), u(104));
      ctx.fillStyle = '#6a4a34';
      ctx.beginPath();
      ctx.moveTo(u(30), -u(104)); ctx.lineTo(u(44), -u(134)); ctx.lineTo(u(58), -u(104));
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffd98a';
      for (let i = 0; i < 4; i++) ctx.fillRect(-u(40) + i * u(24), -u(30), u(6), u(12));
      break;
    }
    case 'quarry': {
      for (let i = 0; i < 4; i++) {
        ctx.strokeStyle = i % 2 ? '#c9a86a' : '#a8885a';
        ctx.lineWidth = Math.max(1.2, u(7));
        ctx.beginPath();
        ctx.ellipse(0, -u(i * 9), u(120 - i * 24), u(30 - i * 5), 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      break;
    }
    case 'marsh': {
      ctx.strokeStyle = '#3f7a52';
      ctx.lineWidth = Math.max(1, u(2.4));
      for (let i = 0; i < 26; i++) {
        const ox = u(((i * 67) % 260) - 130);
        ctx.beginPath();
        ctx.moveTo(ox, 0);
        ctx.quadraticCurveTo(ox + u(5), -u(26), ox + u(11), -u(40));
        ctx.stroke();
      }
      break;
    }
    default:
      break;
  }
  ctx.restore();

  // Name plate: landmarks are how a dead-stick pilot navigates.
  if (p.fwd < 3400 && lm.kind !== 'lake') {
    ctx.font = '600 11px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    const w = ctx.measureText(lm.name).width + 12;
    ctx.fillStyle = 'rgba(14,22,34,0.66)';
    ctx.fillRect(p.x - w / 2, p.y + 6, w, 16);
    ctx.fillStyle = '#f4e8d8';
    ctx.fillText(lm.name, p.x, p.y + 18);
  }
}

function drawStrip(ctx, state, cam) {
  const valley = VALLEYS[state.valley];
  const [sx, sy] = valley.strip;
  const head = valley.stripHead * Math.PI / 180;
  const fx = Math.sin(head), fy = Math.cos(head);
  const rx = Math.cos(head), ry = -Math.sin(head);
  const ground = terrainHeight(sx, sy);
  const corner = (along, side) => cam.project(
    sx + fx * along + rx * side, sy + fy * along + ry * side, ground + 2);
  const a = corner(-330, -26), b = corner(-330, 26);
  const c = corner(330, 26), d = corner(330, -26);
  if (!a || !b || !c || !d) return;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y);
  ctx.closePath();
  ctx.fillStyle = '#2c3138';
  ctx.fill();
  ctx.strokeStyle = '#f4e8d8';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Threshold piano keys, centreline dashes, touchdown zone marks.
  ctx.fillStyle = '#f8f2e2';
  for (let i = -2; i <= 2; i++) {
    const p1 = corner(-318, i * 9 - 2.6);
    const p2 = corner(-282, i * 9 + 2.6);
    if (p1 && p2) ctx.fillRect(p1.x, Math.min(p1.y, p2.y), Math.max(1.6, Math.abs(p2.x - p1.x)), Math.max(1.6, Math.abs(p2.y - p1.y)));
  }
  for (let along = -240; along <= 280; along += 64) {
    const p1 = corner(along, 0);
    const p2 = corner(along + 34, 0);
    if (p1 && p2) {
      ctx.strokeStyle = 'rgba(248,242,226,0.9)';
      ctx.lineWidth = Math.max(1.2, 2.4 * p1.scale);
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
    }
  }
  // Edge lights and PAPI: two red, two white means you are on the glidepath.
  for (let along = -330; along <= 330; along += 55) {
    for (const side of [-30, 30]) {
      const p = corner(along, side);
      if (!p) continue;
      ctx.fillStyle = '#ffca6a';
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(1.3, 2.6 * p.scale), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  for (let i = 0; i < 4; i++) {
    const p = corner(-268, -44 - i * 9);
    if (!p) continue;
    ctx.fillStyle = i < 2 ? '#ffffff' : '#ff4a3a';
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(1.6, 3 * p.scale), 0, Math.PI * 2);
    ctx.fill();
  }
  // Runway designator and windsock.
  const numP = corner(-238, 0);
  if (numP && numP.fwd < 2600) {
    ctx.save();
    ctx.translate(numP.x, numP.y);
    ctx.font = `700 ${Math.max(11, 30 * numP.scale)}px Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(248,242,226,0.92)';
    ctx.fillText(String(Math.round(valley.stripHead / 10)).padStart(2, '0'), 0, 0);
    ctx.restore();
  }
  const sockBase = corner(-300, 64);
  if (sockBase && sockBase.fwd < 3000) {
    const s = sockBase.scale;
    ctx.strokeStyle = '#e8e2d2';
    ctx.lineWidth = Math.max(1, 2.4 * s);
    ctx.beginPath();
    ctx.moveTo(sockBase.x, sockBase.y);
    ctx.lineTo(sockBase.x, sockBase.y - 34 * s);
    ctx.stroke();
    const flap = Math.sin(state.t * 5) * 4 * s;
    ctx.fillStyle = '#f2762e';
    ctx.beginPath();
    ctx.moveTo(sockBase.x, sockBase.y - 34 * s);
    ctx.lineTo(sockBase.x + 40 * s, sockBase.y - 30 * s + flap);
    ctx.lineTo(sockBase.x, sockBase.y - 24 * s);
    ctx.closePath();
    ctx.fill();
  }
}

function drawThermals(ctx, state, cam) {
  const sorted = THERMALS
    .map((th) => ({ th, base: cam.project(th.x, th.y, terrainHeight(th.x, th.y)) }))
    .filter((e) => e.base && e.base.fwd < 6500)
    .sort((a, b) => b.base.fwd - a.base.fwd);
  for (const { th, base } of sorted) {
    // From inside a column you see motes and birds, not a wall of wash.
    if (Math.hypot(state.x - th.x, state.y - th.y) < th.r * 0.85) continue;
    const top = cam.project(th.x, th.y, 1950);
    if (!top) continue;
    const wBase = th.r * base.scale;
    const wTop = th.r * 1.25 * top.scale;
    if (base.x < -wBase * 2 || base.x > SCENE_W + wBase * 2) continue;
    const marked = state.flareMark === th.name;
    const grad = ctx.createLinearGradient(0, top.y, 0, base.y);
    grad.addColorStop(0, marked ? 'rgba(255,205,90,0.05)' : 'rgba(127,212,201,0.04)');
    grad.addColorStop(0.7, marked ? 'rgba(255,180,70,0.30)' : 'rgba(127,212,201,0.20)');
    grad.addColorStop(1, marked ? 'rgba(255,160,60,0.42)' : 'rgba(127,212,201,0.32)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(base.x - wBase, base.y);
    ctx.lineTo(top.x - wTop, top.y);
    ctx.lineTo(top.x + wTop, top.y);
    ctx.lineTo(base.x + wBase, base.y);
    ctx.closePath();
    ctx.fill();

    // Rising spiral motes so the column visibly breathes upward.
    ctx.fillStyle = marked ? 'rgba(255,220,140,0.95)' : 'rgba(190,245,236,0.9)';
    for (let i = 0; i < 22; i++) {
      const phase = (i / 22 + state.t * 0.055) % 1;
      const ang = phase * Math.PI * 5 + i * 1.7;
      const rad = (0.25 + phase * 0.6) * th.r;
      const wx = th.x + Math.cos(ang) * rad;
      const wy = th.y + Math.sin(ang) * rad;
      const alt = terrainHeight(th.x, th.y) + phase * 1500;
      const p = cam.project(wx, wy, alt);
      if (!p) continue;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(1.1, 3.2 * p.scale), 0, Math.PI * 2);
      ctx.fill();
    }
    // Ground ring where the column is rooted.
    ctx.strokeStyle = marked ? 'rgba(255,205,90,0.85)' : 'rgba(127,212,201,0.55)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(base.x, base.y, wBase, wBase * 0.24, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Shear rotors: ragged red-grey curls, visibly not your friend.
  for (const sh of SHEARS) {
    const p = cam.project(sh.x, sh.y, terrainHeight(sh.x, sh.y) + 420);
    if (!p || p.fwd > 5200) continue;
    const w = sh.r * p.scale;
    if (w < 12 || p.x < -w || p.x > SCENE_W + w) continue;
    ctx.strokeStyle = 'rgba(255,110,90,0.55)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const rr = w * (0.45 + i * 0.26);
      const a0 = state.t * (0.9 + i * 0.3) + i * 2.1;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, rr, rr * 0.36, 0, a0, a0 + Math.PI * 1.25);
      ctx.stroke();
    }
  }
}

function drawRings(ctx, state, cam) {
  const rings = valleyRings(state);
  const target = nextRing(state);
  const sorted = rings
    .map((ring) => ({ ring, p: cam.project(ring.x, ring.y, ring.alt) }))
    .filter((e) => e.p && e.p.fwd < 8000)
    .sort((a, b) => b.p.fwd - a.p.fwd);
  for (const { ring, p } of sorted) {
    const rPx = ring.r * p.scale;
    if (rPx < 3 || p.x < -rPx * 2 || p.x > SCENE_W + rPx * 2) continue;
    const isTarget = ring === target;
    const pulse = isTarget ? 1 + Math.sin(state.t * 4.2) * 0.05 : 1;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.shadowColor = ring.cleared ? '#7fd4c9' : '#ffb340';
    ctx.shadowBlur = isTarget ? 22 : 10;
    ctx.strokeStyle = ring.cleared ? 'rgba(127,212,201,0.75)' : (isTarget ? '#ffc14d' : 'rgba(255,178,64,0.72)');
    ctx.lineWidth = Math.max(2, rPx * 0.09);
    ctx.beginPath();
    ctx.ellipse(0, 0, rPx * pulse, rPx * 0.94 * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255,244,214,0.9)';
    ctx.lineWidth = Math.max(1, rPx * 0.03);
    ctx.beginPath();
    ctx.ellipse(0, 0, rPx * 0.88 * pulse, rPx * 0.83 * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();
    // Segment ticks around the hoop, like a real gate.
    ctx.strokeStyle = ring.cleared ? 'rgba(127,212,201,0.8)' : 'rgba(255,193,77,0.85)';
    ctx.lineWidth = Math.max(1.4, rPx * 0.05);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + state.t * (isTarget ? 0.35 : 0.08);
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * rPx * 1.02, Math.sin(a) * rPx * 0.96);
      ctx.lineTo(Math.cos(a) * rPx * 1.13, Math.sin(a) * rPx * 1.06);
      ctx.stroke();
    }
    if (ring.cleared) {
      ctx.strokeStyle = '#b8f2e8';
      ctx.lineWidth = Math.max(2, rPx * 0.08);
      ctx.beginPath();
      ctx.moveTo(-rPx * 0.34, 0);
      ctx.lineTo(-rPx * 0.1, rPx * 0.3);
      ctx.lineTo(rPx * 0.4, -rPx * 0.34);
      ctx.stroke();
    }
    ctx.restore();

    if (p.fwd < 3400) {
      ctx.font = '600 11px "Segoe UI", Arial, sans-serif';
      ctx.textAlign = 'center';
      const label = `${ring.index + 1} · ${ring.name}`;
      const w = ctx.measureText(label).width + 12;
      ctx.fillStyle = isTarget ? 'rgba(120,66,8,0.78)' : 'rgba(14,22,34,0.6)';
      ctx.fillRect(p.x - w / 2, p.y - rPx - 24, w, 16);
      ctx.fillStyle = '#ffe9c4';
      ctx.fillText(label, p.x, p.y - rPx - 12);
    }
  }
}

function drawBirds(ctx, state, cam) {
  ctx.strokeStyle = 'rgba(24,28,44,0.9)';
  ctx.lineWidth = 1.8;
  ctx.lineCap = 'round';
  for (const flock of FLOCKS) {
    const th = THERMALS[flock.thermal];
    for (let i = 0; i < flock.birds; i++) {
      const a = state.t * 0.32 + (i / flock.birds) * Math.PI * 2;
      const rad = th.r * (0.5 + (i % 3) * 0.14);
      const x = th.x + Math.cos(a) * rad;
      const y = th.y + Math.sin(a) * rad;
      const alt = 980 + Math.sin(state.t * 0.7 + i) * 60 + (i % 4) * 34;
      const p = cam.project(x, y, alt);
      if (!p || p.fwd > 4200 || p.x < -30 || p.x > SCENE_W + 30) continue;
      const s = Math.max(2.4, 9 * p.scale);
      const flap = Math.sin(state.t * 7 + i * 1.9) * s * 0.45;
      ctx.beginPath();
      ctx.moveTo(p.x - s, p.y + flap);
      ctx.quadraticCurveTo(p.x - s * 0.4, p.y - s * 0.4, p.x, p.y);
      ctx.quadraticCurveTo(p.x + s * 0.4, p.y - s * 0.4, p.x + s, p.y + flap);
      ctx.stroke();
    }
  }
}

function gauge(ctx, x, y, r, label, frac, colour, valueText) {
  ctx.fillStyle = '#131a26';
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#c9a86a';
  ctx.lineWidth = 2;
  ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    ctx.strokeStyle = i % 5 === 0 ? '#f4e8d8' : 'rgba(244,232,216,0.55)';
    ctx.lineWidth = i % 5 === 0 ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * 0.78, y + Math.sin(a) * r * 0.78);
    ctx.lineTo(x + Math.cos(a) * r * 0.92, y + Math.sin(a) * r * 0.92);
    ctx.stroke();
  }
  const a = Math.PI * 0.75 + Math.max(0, Math.min(1, frac)) * Math.PI * 1.5;
  ctx.strokeStyle = colour;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8);
  ctx.stroke();
  ctx.fillStyle = '#f4e8d8';
  ctx.beginPath();
  ctx.arc(x, y, 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = '700 9px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#c9a86a';
  ctx.fillText(label, x, y + r * 0.52);
  ctx.font = '700 11px Arial, sans-serif';
  ctx.fillStyle = '#ffe9c4';
  ctx.fillText(valueText, x, y - r * 0.34);
}

// The glider, large in the foreground: long cream wings, copper tips, glass
// canopy, and the lit instrument panel the pilot actually flies by.
export function drawGlider(ctx, state, cam) {
  // Shadow racing over the contours below.
  const ground = terrainHeight(state.x, state.y);
  const shadow = cam.project(state.x + 26, state.y - 18, ground + 2);
  if (shadow && shadow.fwd < 900) {
    const w = 15 * shadow.scale;
    ctx.fillStyle = 'rgba(10,18,26,0.34)';
    ctx.beginPath();
    ctx.ellipse(shadow.x, shadow.y, w, w * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(shadow.x, shadow.y, w * 0.16, w * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const gx = CX;
  const gy = 548 + Math.sin(state.t * 1.8) * 3 - state.pitch * 16;
  ctx.save();
  ctx.translate(gx, gy);
  ctx.rotate(state.bank * 0.82);

  // Speed streaks when she is really moving.
  if (state.speed > 36) {
    ctx.strokeStyle = 'rgba(255,240,214,0.4)';
    ctx.lineWidth = 2;
    const rng = mulberry32(Math.floor(state.t * 9) + 7);
    for (let i = 0; i < 16; i++) {
      const sx = (rng() - 0.5) * 860;
      const sy = (rng() - 0.5) * 300;
      const len = 26 + rng() * 60;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + Math.sign(sx || 1) * len, sy + len * 0.22);
      ctx.stroke();
    }
  }

  const wing = (side) => {
    ctx.beginPath();
    ctx.moveTo(side * 26, -6);
    ctx.lineTo(side * 330, -52);
    ctx.lineTo(side * 348, -40);
    ctx.lineTo(side * 330, -18);
    ctx.lineTo(side * 40, 26);
    ctx.closePath();
    const wg = ctx.createLinearGradient(0, -56, 0, 30);
    wg.addColorStop(0, '#fdf6e6');
    wg.addColorStop(0.55, '#f0dfbc');
    wg.addColorStop(1, '#cbb086');
    ctx.fillStyle = wg;
    ctx.fill();
    ctx.strokeStyle = 'rgba(90,64,40,0.65)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    // Copper tip and aileron hinge line.
    ctx.fillStyle = '#c96a32';
    ctx.beginPath();
    ctx.moveTo(side * 292, -46);
    ctx.lineTo(side * 330, -52);
    ctx.lineTo(side * 348, -40);
    ctx.lineTo(side * 330, -18);
    ctx.lineTo(side * 296, -22);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(90,64,40,0.5)';
    ctx.beginPath();
    ctx.moveTo(side * 120, -16);
    ctx.lineTo(side * 318, -34);
    ctx.stroke();
    // Spoiler panel pops up under braking.
    if (state.brakes) {
      ctx.fillStyle = '#8c4a2a';
      ctx.fillRect(side > 0 ? 128 : -196, -44, 68, 13);
      ctx.strokeRect(side > 0 ? 128 : -196, -44, 68, 13);
    }
    // Wingtip strobe.
    const strobe = Math.sin(state.t * 6) > 0.72;
    ctx.fillStyle = side < 0 ? '#ff5a4a' : '#4aff8a';
    ctx.shadowColor = ctx.fillStyle;
    ctx.shadowBlur = strobe ? 16 : 4;
    ctx.beginPath();
    ctx.arc(side * 342, -38, 4.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  };
  wing(-1);
  wing(1);

  // Registration on the right wing.
  ctx.save();
  ctx.translate(196, -14);
  ctx.rotate(-0.045);
  ctx.font = '700 17px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(90,52,30,0.8)';
  ctx.fillText('DS-36 · DEAD-STICK', 0, 0);
  ctx.restore();

  // Fuselage teardrop and tail feathers behind the canopy.
  const fg = ctx.createLinearGradient(-34, 0, 34, 0);
  fg.addColorStop(0, '#d9c39a');
  fg.addColorStop(0.5, '#fdf6e6');
  fg.addColorStop(1, '#c9a878');
  ctx.fillStyle = fg;
  ctx.beginPath();
  ctx.moveTo(0, -118);
  ctx.bezierCurveTo(30, -96, 36, -30, 26, 44);
  ctx.bezierCurveTo(18, 96, 8, 128, 0, 132);
  ctx.bezierCurveTo(-8, 128, -18, 96, -26, 44);
  ctx.bezierCurveTo(-36, -30, -30, -96, 0, -118);
  ctx.fill();
  ctx.strokeStyle = 'rgba(90,64,40,0.6)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // Tailplane + fin.
  ctx.fillStyle = '#f0dfbc';
  ctx.beginPath();
  ctx.moveTo(-8, 104); ctx.lineTo(-96, 82); ctx.lineTo(-100, 94); ctx.lineTo(-10, 122);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(8, 104); ctx.lineTo(96, 82); ctx.lineTo(100, 94); ctx.lineTo(10, 122);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#c96a32';
  ctx.beginPath();
  ctx.moveTo(0, 66); ctx.lineTo(9, 124); ctx.lineTo(-9, 124);
  ctx.closePath(); ctx.fill();

  // Canopy glass with the pilot inside, scarf streaming.
  const cg = ctx.createLinearGradient(0, -112, 0, -18);
  cg.addColorStop(0, 'rgba(168,232,230,0.92)');
  cg.addColorStop(0.5, 'rgba(64,140,150,0.88)');
  cg.addColorStop(1, 'rgba(28,70,86,0.94)');
  ctx.fillStyle = cg;
  ctx.beginPath();
  ctx.ellipse(0, -62, 25, 52, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(240,250,248,0.75)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = '#3a2c22';
  ctx.beginPath();
  ctx.arc(0, -66, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e8dcc4';
  ctx.beginPath();
  ctx.arc(0, -70, 11.5, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#c9402e';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(6, -58);
  ctx.quadraticCurveTo(30 + Math.sin(state.t * 9) * 6, -44, 52, -30 + Math.cos(state.t * 7) * 7);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.beginPath();
  ctx.ellipse(-9, -88, 6, 20, 0.35, 0, Math.PI * 2);
  ctx.fill();

  // Instrument panel: three lit gauges + warning lamps, readable in frame.
  ctx.fillStyle = 'rgba(18,24,36,0.94)';
  ctx.beginPath();
  ctx.moveTo(-118, 34);
  ctx.quadraticCurveTo(0, 2, 118, 34);
  ctx.lineTo(104, 92);
  ctx.quadraticCurveTo(0, 70, -104, 92);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#c9a86a';
  ctx.lineWidth = 2;
  ctx.stroke();
  gauge(ctx, -66, 52, 27, 'SPEED', state.speed / 60, '#7fd4c9', `${Math.round(state.speed * 3.6)}`);
  gauge(ctx, 0, 44, 30, 'VARIO', (state.vario + 5) / 10, state.vario >= 0 ? '#8aff9a' : '#ff9a6a',
    `${state.vario >= 0 ? '+' : ''}${state.vario.toFixed(1)}`);
  gauge(ctx, 66, 52, 27, 'ALT', (state.alt % 1000) / 1000, '#ffc14d', `${Math.round(state.alt)}`);
  // Lamps: stall, brakes, ballast, flare.
  const lamps = [
    ['STALL', state.stalled, '#ff4a3a'],
    ['BRAKE', state.brakes, '#ffc14d'],
    [`BAL ×${state.ballast}`, state.ballast > 0, '#7fd4c9'],
    [`FLR ×${state.flares}`, state.flares > 0, '#ffb340'],
  ];
  ctx.font = '700 8.5px Arial, sans-serif';
  ctx.textAlign = 'center';
  lamps.forEach(([label, on, colour], i) => {
    const lx = -72 + i * 48;
    ctx.fillStyle = on ? colour : 'rgba(120,120,130,0.4)';
    ctx.shadowColor = colour;
    ctx.shadowBlur = on ? 9 : 0;
    ctx.beginPath();
    ctx.arc(lx, 88, 4.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = on ? '#ffe9c4' : 'rgba(200,200,205,0.55)';
    ctx.fillText(label, lx, 102);
  });

  ctx.restore();
}

export function drawScene(ctx, state) {
  const cam = makeCamera(state);
  drawSky(ctx, state, cam);
  drawTerrain(ctx, state, cam);
  drawWaterAndRoads(ctx, cam);
  drawForestAndRocks(ctx, cam);
  drawHouses(ctx, cam);
  for (const lm of LANDMARKS) drawStructure(ctx, state, cam, lm);
  drawStrip(ctx, state, cam);
  drawThermals(ctx, state, cam);
  drawRings(ctx, state, cam);
  drawBirds(ctx, state, cam);
  drawGlider(ctx, state, cam);
  // Gentle vignette to seat the frame.
  const vg = ctx.createRadialGradient(CX, 360, 320, CX, 360, 760);
  vg.addColorStop(0, 'rgba(8,10,20,0)');
  vg.addColorStop(1, 'rgba(8,10,20,0.34)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, SCENE_W, VIEW_H);
  return cam;
}
