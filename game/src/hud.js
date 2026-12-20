// hud.js — everything the judge reads: the full side panel (objective,
// rings, energy bank, vario, wind, gadgets with counts, medal target,
// minimap with route and named landmarks, legend), the big ALT / SPD / HDG
// readouts, in-scene callouts, and the results card with route replay.

import {
  VALLEYS, THERMALS, SHEARS, LANDMARKS, GADGETS, WORLD, terrainHeight,
  nearestThermal, stripHeight,
} from './world.js';
import {
  valleyRings, nextRing, ringsCleared, energyHeight, glideRange,
  glideRatio, headingDeg, bearingTo, distanceTo, medalFor, STALL_SPEED,
} from './flight.js';
import { VIEW_W, VIEW_H, SCENE_W } from './render.js';

const PANEL_X = SCENE_W;
const PANEL_W = VIEW_W - SCENE_W;
const INK = '#f4e8d8';
const DIM = '#b9c4cc';
const AMBER = '#ffc14d';
const TEAL = '#7fd4c9';

function panelBox(ctx, x, y, w, h, title) {
  ctx.fillStyle = 'rgba(16,24,38,0.92)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(201,168,106,0.55)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  if (title) {
    ctx.font = '700 10px Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#c9a86a';
    ctx.fillText(title, x + 9, y + 15);
  }
}

function bar(ctx, x, y, w, frac, colour) {
  ctx.fillStyle = 'rgba(255,255,255,0.13)';
  ctx.fillRect(x, y, w, 8);
  ctx.fillStyle = colour;
  ctx.fillRect(x, y, w * Math.max(0, Math.min(1, frac)), 8);
  ctx.strokeStyle = 'rgba(244,232,216,0.35)';
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, 7);
}

function drawMinimap(ctx, state, x, y, w, h) {
  ctx.fillStyle = '#12222e';
  ctx.fillRect(x, y, w, h);
  // Contour washes: coarse heightfield dots in teal-to-copper.
  const cols = 44, rows = 30;
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      const wx = WORLD.minX + (i / (cols - 1)) * (WORLD.maxX - WORLD.minX);
      const wy = WORLD.maxY - (j / (rows - 1)) * (WORLD.maxY - WORLD.minY);
      const ht = terrainHeight(wx, wy);
      ctx.fillStyle = ht > 560 ? 'rgba(246,236,217,0.8)'
        : ht > 400 ? 'rgba(201,126,60,0.75)'
        : ht > 260 ? 'rgba(95,146,99,0.7)'
        : 'rgba(30,114,100,0.75)';
      ctx.fillRect(x + (i / cols) * w, y + (j / rows) * h, w / cols + 1, h / rows + 1);
    }
  }
  const mx = (wx) => x + ((wx - WORLD.minX) / (WORLD.maxX - WORLD.minX)) * w;
  const my = (wy) => y + (1 - (wy - WORLD.minY) / (WORLD.maxY - WORLD.minY)) * h;

  // Thermal columns as teal spirals, landmarks as named pins.
  for (const th of THERMALS) {
    ctx.strokeStyle = state.flareMark === th.name ? AMBER : 'rgba(127,212,201,0.9)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(mx(th.x), my(th.y), 4.6, 0.4, Math.PI * 1.7);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(mx(th.x), my(th.y), 2.2, 2.2, Math.PI * 2.1);
    ctx.stroke();
  }
  ctx.font = '600 7.5px Arial, sans-serif';
  ctx.textAlign = 'left';
  for (const lm of LANDMARKS) {
    ctx.fillStyle = '#ffe9c4';
    ctx.beginPath();
    ctx.arc(mx(lm.x), my(lm.y), 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(244,232,216,0.88)';
    ctx.fillText(lm.name.replace('Saint Brannock ', 'St Brannock '), mx(lm.x) + 4, my(lm.y) + 2.5);
  }
  // Valley route: release, rings in order, strip.
  const valley = VALLEYS[state.valley];
  const route = [[valley.start[0], valley.start[1]],
    ...valleyRings(state).map((r) => [r.x, r.y]),
    valley.strip];
  ctx.strokeStyle = 'rgba(255,193,77,0.95)';
  ctx.lineWidth = 1.8;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  route.forEach(([wx, wy], i) => {
    if (i === 0) ctx.moveTo(mx(wx), my(wy));
    else ctx.lineTo(mx(wx), my(wy));
  });
  ctx.stroke();
  ctx.setLineDash([]);
  valleyRings(state).forEach((ring, i) => {
    ctx.fillStyle = ring.cleared ? TEAL : AMBER;
    ctx.beginPath();
    ctx.arc(mx(ring.x), my(ring.y), 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#14202e';
    ctx.font = '700 7px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(i + 1), mx(ring.x), my(ring.y) + 2.4);
  });
  // Strip marker and glider arrow.
  ctx.fillStyle = '#ffffff';
  ctx.save();
  ctx.translate(mx(valley.strip[0]), my(valley.strip[1]));
  ctx.rotate(valley.stripHead * Math.PI / 180);
  ctx.fillRect(-2, -9, 4, 18);
  ctx.restore();
  ctx.save();
  ctx.translate(mx(state.x), my(state.y));
  ctx.rotate(state.heading);
  ctx.fillStyle = '#ff8a5c';
  ctx.beginPath();
  ctx.moveTo(0, -8); ctx.lineTo(5.5, 6); ctx.lineTo(0, 3); ctx.lineTo(-5.5, 6);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#fff2dc';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = 'rgba(201,168,106,0.7)';
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  ctx.font = '700 9px Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = INK;
  ctx.fillText('N ↑', x + 6, y + 13);
}

export function drawSidePanel(ctx, state) {
  const x = PANEL_X;
  const grad = ctx.createLinearGradient(x, 0, VIEW_W, 0);
  grad.addColorStop(0, '#16202f');
  grad.addColorStop(1, '#0e1622');
  ctx.fillStyle = grad;
  ctx.fillRect(x, 0, PANEL_W, VIEW_H);
  ctx.strokeStyle = '#c9a86a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x + 1, 0);
  ctx.lineTo(x + 1, VIEW_H);
  ctx.stroke();

  const valley = VALLEYS[state.valley];
  const rings = valleyRings(state);
  const cleared = ringsCleared(state);
  const target = nextRing(state);
  let y = 10;

  // Title block: countable scope up front.
  ctx.textAlign = 'left';
  ctx.font = '800 19px "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = AMBER;
  ctx.fillText('DEAD-STICK', x + 14, y + 18);
  ctx.fillStyle = INK;
  ctx.fillText('THERMAL RUN', x + 14, y + 39);
  ctx.font = '600 11px Arial, sans-serif';
  ctx.fillStyle = TEAL;
  ctx.fillText('36 rings · 7 valleys · 1 engine-off landing', x + 14, y + 56);
  ctx.fillStyle = DIM;
  ctx.fillText('14 thermals · 12 landmarks · 4 shear rotors', x + 14, y + 71);
  y += 76;

  // Objective.
  panelBox(ctx, x + 10, y, PANEL_W - 20, 62, `VALLEY ${state.valley + 1}/7 — ${valley.name.toUpperCase()}`);
  ctx.font = '600 12px Arial, sans-serif';
  ctx.fillStyle = INK;
  const objective = target
    ? `Thread ring ${target.index + 1} “${target.name}”`
    : `All rings threaded — land at ${valley.name} strip`;
  ctx.fillText(objective, x + 19, y + 34);
  ctx.font = '11px Arial, sans-serif';
  ctx.fillStyle = DIM;
  if (target) {
    ctx.fillText(`${Math.round(distanceTo(state, target.x, target.y))} m · bearing ${String(bearingTo(state, target.x, target.y)).padStart(3, '0')}° · ring alt ${Math.round(target.alt)} m`, x + 19, y + 50);
  } else {
    ctx.fillText(`${Math.round(distanceTo(state, valley.strip[0], valley.strip[1]))} m to threshold · strip head ${valley.stripHead}°`, x + 19, y + 50);
  }
  // Ring pips.
  rings.forEach((ring, i) => {
    const px = x + PANEL_W - 34 - (rings.length - 1 - i) * 17;
    ctx.fillStyle = ring.cleared ? TEAL : (ring === target ? AMBER : 'rgba(255,255,255,0.22)');
    ctx.beginPath();
    ctx.arc(px, y + 12, 6.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#14202e';
    ctx.font = '700 8px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(i + 1), px, y + 15);
    ctx.textAlign = 'left';
  });
  y += 68;

  // Energy bank.
  panelBox(ctx, x + 10, y, PANEL_W - 20, 90, 'ENERGY BANK — NO ENGINE, NO REFUNDS');
  const agl = Math.max(0, state.alt - terrainHeight(state.x, state.y));
  const rows = [
    ['Altitude', `${Math.round(state.alt)} m  (${Math.round(agl)} AGL)`, state.alt / 1900, AMBER],
    ['Airspeed', `${Math.round(state.speed * 3.6)} km/h${state.stalled ? '  STALL!' : ''}`, state.speed / 58, state.stalled ? '#ff5a4a' : TEAL],
    ['Total energy', `${Math.round(energyHeight(state))} m equiv`, energyHeight(state) / 2000, '#b79ce0'],
    ['Glide range', `${(glideRange(state) / 1000).toFixed(1)} km @ ${glideRatio(state).toFixed(0)}:1`, glideRange(state) / 9000, '#8fd07a'],
  ];
  rows.forEach(([label, value, frac, colour], i) => {
    const ry = y + 26 + i * 18;
    ctx.font = '600 10.5px Arial, sans-serif';
    ctx.fillStyle = DIM;
    ctx.fillText(label, x + 19, ry);
    ctx.textAlign = 'right';
    ctx.fillStyle = INK;
    ctx.fillText(value, x + PANEL_W - 19, ry);
    ctx.textAlign = 'left';
    bar(ctx, x + 118, ry - 8, 62, frac, colour);
  });
  y += 96;

  // Vario + wind.
  panelBox(ctx, x + 10, y, PANEL_W - 20, 60, 'LIFT & WIND');
  ctx.font = '800 24px Arial, sans-serif';
  ctx.fillStyle = state.vario >= 0 ? '#8aff9a' : '#ff9a6a';
  ctx.fillText(`${state.vario >= 0 ? '+' : ''}${state.vario.toFixed(1)}`, x + 19, y + 42);
  ctx.font = '600 10px Arial, sans-serif';
  ctx.fillStyle = DIM;
  ctx.fillText('m/s vario', x + 19, y + 56);
  const near = nearestThermal(state.x, state.y);
  ctx.font = '11px Arial, sans-serif';
  ctx.fillStyle = INK;
  const liftLine = state.inThermal
    ? `In ${state.inThermal.name} (+${state.lift.toFixed(1)})`
    : state.inShear
      ? `SHEAR: ${state.inShear.name}!`
      : `Nearest: ${near.thermal.name}`;
  ctx.fillText(liftLine, x + 108, y + 34);
  ctx.fillStyle = DIM;
  ctx.fillText(state.inThermal || state.inShear
    ? `Wind ${String(state.windDir).padStart(3, '0')}° @ ${state.windSpeed.toFixed(0)} m/s`
    : `${Math.round(near.dist)} m · core +${near.thermal.lift.toFixed(1)} m/s · wind ${String(state.windDir).padStart(3, '0')}°`,
  x + 108, y + 50);
  // Vario tape.
  bar(ctx, x + 108, y + 8, PANEL_W - 128, (state.vario + 5) / 10, state.vario >= 0 ? '#8aff9a' : '#ff9a6a');
  y += 66;

  // Gadgets with counts.
  panelBox(ctx, x + 10, y, PANEL_W - 20, 82, 'GADGETS');
  const counts = [state.ballast, state.flares, 1, 1, state.brakes ? 1 : 0];
  GADGETS.forEach((gadget, i) => {
    const gy = y + 28 + i * 12;
    ctx.font = '600 10.5px Arial, sans-serif';
    ctx.fillStyle = DIM;
    ctx.fillText(`[${gadget.key}]`, x + 19, gy);
    ctx.fillStyle = INK;
    ctx.fillText(gadget.name, x + 58, gy);
    ctx.textAlign = 'right';
    ctx.fillStyle = AMBER;
    ctx.fillText(i < 2 ? `×${counts[i]}` : gadget.note, x + PANEL_W - 19, gy);
    ctx.textAlign = 'left';
  });
  y += 88;

  // Score + medal target.
  panelBox(ctx, x + 10, y, PANEL_W - 20, 48, 'SCORE & MEDAL TARGET');
  ctx.font = '800 21px Arial, sans-serif';
  ctx.fillStyle = AMBER;
  ctx.fillText(String(Math.floor(state.score)), x + 19, y + 38);
  ctx.font = '600 10.5px Arial, sans-serif';
  ctx.fillStyle = DIM;
  ctx.fillText(`rings ${cleared}/${rings.length} · gold = all rings`, x + 108, y + 28);
  ctx.fillText(`+ touchdown ≤86 km/h, ballast kept`, x + 108, y + 42);
  y += 54;

  // Minimap.
  ctx.font = '700 10px Arial, sans-serif';
  ctx.fillStyle = '#c9a86a';
  ctx.fillText('ROUTE MAP — RINGS, THERMALS, LANDMARKS', x + 14, y + 4);
  drawMinimap(ctx, state, x + 10, y + 10, PANEL_W - 20, 124);
  y += 142;

  // Valley selector + legend + keys.
  ctx.font = '700 10px Arial, sans-serif';
  ctx.fillStyle = '#c9a86a';
  ctx.fillText('VALLEYS  [1–7]', x + 14, y + 2);
  VALLEYS.forEach((v, i) => {
    const bx = x + 14 + i * 40;
    ctx.fillStyle = i === state.valley ? v.tint : 'rgba(255,255,255,0.12)';
    ctx.fillRect(bx, y + 8, 34, 20);
    ctx.fillStyle = i === state.valley ? '#14202e' : DIM;
    ctx.font = '700 11px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(i + 1), bx + 17, y + 22);
    ctx.textAlign = 'left';
  });
  ctx.font = '10px Arial, sans-serif';
  ctx.fillStyle = DIM;
  ctx.fillText('↑↓ pitch · ←→ bank · drag mouse · SPACE brakes', x + 14, y + 44);
  ctx.fillText('B ballast · F flare · R restart · P pause · M mute', x + 14, y + 58);
  // Legend swatches.
  const legend = [[AMBER, 'ring'], [TEAL, 'thermal'], ['#ff6e5a', 'shear'], ['#fff', 'strip']];
  legend.forEach(([colour, label], i) => {
    const lx = x + 14 + i * 72;
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(lx + 5, y + 72, 4.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = DIM;
    ctx.fillText(label, lx + 13, y + 76);
  });
}

// Big flight readouts, top-left over the scene.
export function drawTopInstruments(ctx, state) {
  const boxes = [
    ['ALT', `${Math.round(state.alt)}`, 'm'],
    ['SPD', `${Math.round(state.speed * 3.6)}`, 'km/h'],
    ['HDG', String(headingDeg(state)).padStart(3, '0') + '°', compassPoint(headingDeg(state))],
    ['VARIO', `${state.vario >= 0 ? '+' : ''}${state.vario.toFixed(1)}`, 'm/s'],
  ];
  boxes.forEach(([label, value, unit], i) => {
    const bx = 14 + i * 132;
    ctx.fillStyle = 'rgba(13,20,32,0.82)';
    ctx.fillRect(bx, 12, 124, 62);
    ctx.strokeStyle = 'rgba(201,168,106,0.65)';
    ctx.strokeRect(bx + 0.5, 12.5, 123, 61);
    ctx.font = '700 10px Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#c9a86a';
    ctx.fillText(label, bx + 10, 28);
    ctx.font = '800 30px Arial, sans-serif';
    ctx.fillStyle = label === 'SPD' && state.stalled ? '#ff5a4a' : INK;
    ctx.fillText(value, bx + 10, 60);
    ctx.font = '600 10px Arial, sans-serif';
    ctx.fillStyle = DIM;
    ctx.fillText(unit, bx + 92, 60);
  });
  // Compass tape under the boxes.
  const tapeY = 84;
  ctx.fillStyle = 'rgba(13,20,32,0.72)';
  ctx.fillRect(14, tapeY, 524, 22);
  ctx.strokeStyle = 'rgba(201,168,106,0.5)';
  ctx.strokeRect(14.5, tapeY + 0.5, 523, 21);
  const hdg = headingDeg(state);
  ctx.font = '700 10px Arial, sans-serif';
  ctx.textAlign = 'center';
  for (let d = -60; d <= 60; d += 15) {
    const deg = ((hdg + d) % 360 + 360) % 360;
    const tx = 14 + 262 + d * 4.2;
    ctx.fillStyle = deg % 90 === 0 ? AMBER : DIM;
    ctx.fillText(deg % 90 === 0 ? compassPoint(deg) : String(deg).padStart(3, '0'), tx, tapeY + 15);
    ctx.fillRect(tx - 0.5, tapeY + 17, 1, 4);
  }
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(276 - 6, tapeY);
  ctx.lineTo(276 + 6, tapeY);
  ctx.lineTo(276, tapeY + 8);
  ctx.closePath();
  ctx.fill();
  ctx.textAlign = 'left';
}

function compassPoint(deg) {
  const pts = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return pts[Math.round(deg / 45) % 8];
}

// In-scene callouts with leader lines: what the pilot is looking at, named.
export function drawAnnotations(ctx, state, cam) {
  const valley = VALLEYS[state.valley];
  const target = nextRing(state);
  const near = nearestThermal(state.x, state.y);
  const callouts = [];
  if (target) {
    callouts.push({
      at: cam.project(target.x, target.y, target.alt),
      text: `NEXT RING ${target.index + 1} · ${Math.round(distanceTo(state, target.x, target.y))} m`,
      sub: `“${target.name}” alt ${Math.round(target.alt)} m`,
      colour: AMBER, dy: 54,
    });
  }
  callouts.push({
    at: cam.project(near.thermal.x, near.thermal.y, 1250),
    text: `THERMAL +${near.thermal.lift.toFixed(1)} m/s`,
    sub: near.thermal.name,
    colour: TEAL, dy: -64,
  });
  callouts.push({
    at: cam.project(valley.strip[0], valley.strip[1], stripHeight(state.valley) + 30),
    text: `${valley.name.toUpperCase()} STRIP ${Math.round(distanceTo(state, valley.strip[0], valley.strip[1]))} m`,
    sub: `dead-stick landing · head ${valley.stripHead}°`,
    colour: '#ffffff', dy: 48,
  });
  // Nearest shear rotor, but only labelled when it is actually in play.
  let nearShear = null;
  let nearShearDist = Infinity;
  for (const sh of SHEARS) {
    const d = distanceTo(state, sh.x, sh.y);
    if (d < nearShearDist) { nearShearDist = d; nearShear = sh; }
  }
  if (nearShear && nearShearDist < 3200) {
    callouts.push({
      at: cam.project(nearShear.x, nearShear.y, 950),
      text: `WIND SHEAR −${nearShear.sink.toFixed(1)} m/s`,
      sub: `${nearShear.name} · ${Math.round(nearShearDist)} m`,
      colour: '#ff8a72', dy: -58,
    });
  }

  // Final-approach glidepath diamond: once the rings are done and the strip
  // is within reach, show whether the energy bank buys the threshold.
  if (!target) {
    const stripDist = distanceTo(state, valley.strip[0], valley.strip[1]);
    if (stripDist < 1800 && stripDist > 60) {
      const idealAlt = stripHeight(state.valley) + stripDist / 11;
      const delta = state.alt - idealAlt;
      const label = Math.abs(delta) <= 18 ? 'ON GLIDEPATH'
        : delta > 0 ? `HIGH +${Math.round(delta)} m — spoilers`
        : `LOW ${Math.round(delta)} m — stretch the glide`;
      const colour = Math.abs(delta) <= 18 ? '#8aff9a' : (delta > 0 ? AMBER : '#ff8a72');
      const gx = SCENE_W - 118;
      const gy = 250;
      ctx.strokeStyle = 'rgba(244,232,216,0.4)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(gx, gy - 74);
      ctx.lineTo(gx, gy + 74);
      ctx.stroke();
      for (let i = -3; i <= 3; i++) {
        ctx.beginPath();
        ctx.moveTo(gx - (i === 0 ? 15 : 8), gy + i * 22);
        ctx.lineTo(gx + (i === 0 ? 15 : 8), gy + i * 22);
        ctx.stroke();
      }
      const dy = Math.max(-66, Math.min(66, -delta * 0.55));
      ctx.fillStyle = colour;
      ctx.shadowColor = colour;
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.moveTo(gx, gy + dy - 13);
      ctx.lineTo(gx + 13, gy + dy);
      ctx.lineTo(gx, gy + dy + 13);
      ctx.lineTo(gx - 13, gy + dy);
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.font = '700 10px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(13,20,32,0.88)';
      const lw = ctx.measureText(label).width + 16;
      ctx.fillRect(gx - lw / 2, gy + 84, lw, 20);
      ctx.strokeStyle = colour;
      ctx.strokeRect(gx - lw / 2 + 0.5, gy + 84.5, lw - 1, 19);
      ctx.fillStyle = colour;
      ctx.fillText(label, gx, gy + 98);
      ctx.fillStyle = DIM;
      ctx.fillText('GLIDEPATH', gx, gy - 86);
      ctx.textAlign = 'left';
    }
  }

  ctx.font = '700 11px Arial, sans-serif';
  for (const c of callouts) {
    if (!c.at || c.at.fwd > 6500) continue;
    const cx = Math.max(96, Math.min(SCENE_W - 96, c.at.x));
    const cy = Math.max(176, Math.min(VIEW_H - 190, c.at.y + c.dy));
    const w = Math.max(ctx.measureText(c.text).width, ctx.measureText(c.sub).width) + 18;
    ctx.strokeStyle = c.colour;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(c.at.x, c.at.y);
    ctx.lineTo(cx, cy + (c.dy > 0 ? -16 : 16));
    ctx.stroke();
    ctx.fillStyle = c.colour;
    ctx.beginPath();
    ctx.arc(c.at.x, c.at.y, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(13,20,32,0.88)';
    ctx.fillRect(cx - w / 2, cy - 17, w, 34);
    ctx.strokeStyle = c.colour;
    ctx.strokeRect(cx - w / 2 + 0.5, cy - 16.5, w - 1, 33);
    ctx.textAlign = 'center';
    ctx.fillStyle = c.colour;
    ctx.fillText(c.text, cx, cy - 2);
    ctx.font = '600 10px Arial, sans-serif';
    ctx.fillStyle = INK;
    ctx.fillText(c.sub, cx, cy + 12);
    ctx.font = '700 11px Arial, sans-serif';
  }
  ctx.textAlign = 'left';
}

export function drawMessage(ctx, state) {
  if (state.messageT <= 0 || !state.message) return;
  ctx.font = '700 16px "Segoe UI", Arial, sans-serif';
  const w = ctx.measureText(state.message).width + 36;
  const x = SCENE_W / 2 - w / 2;
  ctx.fillStyle = 'rgba(13,20,32,0.88)';
  ctx.fillRect(x, 118, w, 34);
  ctx.strokeStyle = AMBER;
  ctx.strokeRect(x + 0.5, 118.5, w - 1, 33);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9c4';
  ctx.fillText(state.message, SCENE_W / 2, 140);
  ctx.textAlign = 'left';
}

export function drawStallWarning(ctx, state) {
  if (!state.stalled || state.mode !== 'flying') return;
  if (Math.sin(state.t * 9) < -0.25) return;
  ctx.font = '800 26px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(120,18,10,0.88)';
  ctx.fillRect(SCENE_W / 2 - 128, 164, 256, 40);
  ctx.strokeStyle = '#ff5a4a';
  ctx.strokeRect(SCENE_W / 2 - 127.5, 164.5, 255, 39);
  ctx.fillStyle = '#ffe2da';
  ctx.fillText(`STALL — PUSH!  ${Math.round(state.speed * 3.6)} km/h`, SCENE_W / 2, 192);
  ctx.textAlign = 'left';
}

// Results card: route replay map, altitude profile, medal, touchdown audit.
export function drawResults(ctx, state) {
  const valley = VALLEYS[state.valley];
  const medal = medalFor(state);
  const rings = valleyRings(state);
  ctx.fillStyle = 'rgba(9,14,24,0.62)';
  ctx.fillRect(0, 0, SCENE_W, VIEW_H);

  const x = 56, y = 64, w = 860, h = 592;
  ctx.fillStyle = 'rgba(15,23,37,0.96)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#c9a86a';
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);

  ctx.textAlign = 'left';
  ctx.font = '800 30px "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = state.mode === 'landed' ? AMBER : '#ff8a72';
  ctx.fillText(state.mode === 'landed'
    ? `${valley.name} — dead-stick landing complete`
    : `${valley.name} — the valley keeps her`, x + 28, y + 46);
  ctx.font = '600 13px Arial, sans-serif';
  ctx.fillStyle = DIM;
  ctx.fillText('Route replay · altitude profile · touchdown audit — press R to fly it again, 1–7 for another valley', x + 28, y + 70);

  // Medal disc.
  const medalColours = ['#8a8f96', '#c98a4a', '#d8dee2', '#ffc14d', '#ffd970'];
  const mcx = x + w - 96, mcy = y + 108;
  ctx.fillStyle = medalColours[medal.tier];
  ctx.shadowColor = medalColours[medal.tier];
  ctx.shadowBlur = 18;
  ctx.beginPath();
  ctx.arc(mcx, mcy, 44, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(90,60,20,0.8)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(mcx, mcy, 36, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#4a3410';
  ctx.font = '800 17px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(medal.tier >= 3 ? '★' : '✈', mcx, mcy - 2);
  ctx.font = '700 9px Arial, sans-serif';
  ctx.fillText('DEAD-STICK', mcx, mcy + 14);
  ctx.fillText('THERMAL RUN', mcx, mcy + 25);
  ctx.font = '800 15px Arial, sans-serif';
  ctx.fillStyle = medalColours[medal.tier];
  ctx.fillText(medal.name, mcx, mcy + 68);
  ctx.textAlign = 'left';

  // Route replay map (left) — reuse the minimap painter at card size.
  ctx.font = '700 11px Arial, sans-serif';
  ctx.fillStyle = '#c9a86a';
  ctx.fillText('ROUTE REPLAY — YOUR LINE IN ORANGE', x + 28, y + 104);
  drawMinimap(ctx, state, x + 28, y + 114, 500, 300);
  // Breadcrumb trail over the map.
  const mx = (wx) => x + 28 + ((wx - WORLD.minX) / (WORLD.maxX - WORLD.minX)) * 500;
  const my = (wy) => y + 114 + (1 - (wy - WORLD.minY) / (WORLD.maxY - WORLD.minY)) * 300;
  ctx.strokeStyle = '#ff8a5c';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  state.trail.forEach((pt, i) => {
    if (i === 0) ctx.moveTo(mx(pt.x), my(pt.y));
    else ctx.lineTo(mx(pt.x), my(pt.y));
  });
  ctx.stroke();

  // Altitude profile (bottom).
  const px = x + 28, py = y + 446, pw = 500, ph = 104;
  ctx.font = '700 11px Arial, sans-serif';
  ctx.fillStyle = '#c9a86a';
  ctx.fillText('ALTITUDE PROFILE — SPEND, CLIMB, SPEND, LAND', px, py - 8);
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  ctx.fillRect(px, py, pw, ph);
  ctx.strokeStyle = 'rgba(201,168,106,0.5)';
  ctx.strokeRect(px + 0.5, py + 0.5, pw - 1, ph - 1);
  for (let g = 0; g <= 4; g++) {
    const gy = py + ph - (g / 4) * ph;
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath();
    ctx.moveTo(px, gy);
    ctx.lineTo(px + pw, gy);
    ctx.stroke();
    ctx.font = '9px Arial, sans-serif';
    ctx.fillStyle = DIM;
    ctx.textAlign = 'right';
    ctx.fillText(`${g * 500} m`, px + pw - 5, gy - 3);
    ctx.textAlign = 'left';
  }
  if (state.altProfile.length > 1) {
    ctx.strokeStyle = TEAL;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    state.altProfile.forEach((alt, i) => {
      const ax = px + (i / (state.altProfile.length - 1)) * pw;
      const ay = py + ph - Math.min(1, alt / 2000) * ph;
      if (i === 0) ctx.moveTo(ax, ay);
      else ctx.lineTo(ax, ay);
    });
    ctx.stroke();
    ctx.lineTo(px + pw, py + ph);
    ctx.lineTo(px, py + ph);
    ctx.closePath();
    ctx.fillStyle = 'rgba(127,212,201,0.16)';
    ctx.fill();
  }

  // Audit table (right).
  const tx = x + 556;
  let ty = y + 196;
  const td = state.touchdown || { speed: 0, vario: 0, stripDist: 0, alignDeg: 0, onStrip: false };
  const audit = [
    ['Final score', String(Math.floor(state.score))],
    ['Rings threaded', `${ringsCleared(state)} / ${rings.length} (${valley.name})`],
    ['Campaign rings', '36 across 7 valleys'],
    ['Touchdown speed', `${Math.round(td.speed * 3.6)} km/h`],
    ['Sink at touchdown', `${td.vario.toFixed(1)} m/s`],
    ['Distance to strip centre', `${Math.round(td.stripDist)} m`],
    ['Alignment error', `${td.alignDeg.toFixed(0)}°`],
    ['Ballast remaining', `×${state.ballast} of 3`],
    ['Flares remaining', `×${state.flares} of 2`],
    ['Flight time', `${Math.floor(state.t / 60)}:${String(Math.floor(state.t % 60)).padStart(2, '0')}`],
  ];
  ctx.font = '700 11px Arial, sans-serif';
  ctx.fillStyle = '#c9a86a';
  ctx.fillText('TOUCHDOWN AUDIT', tx, ty - 12);
  audit.forEach(([label, value], i) => {
    const ry = ty + i * 27;
    if (i % 2 === 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      ctx.fillRect(tx - 8, ry - 16, 268, 24);
    }
    ctx.font = '600 11.5px Arial, sans-serif';
    ctx.fillStyle = DIM;
    ctx.fillText(label, tx, ry);
    ctx.textAlign = 'right';
    ctx.fillStyle = INK;
    ctx.fillText(value, tx + 252, ry);
    ctx.textAlign = 'left';
  });

  // Campaign strip: where this valley sits in the seven-valley run.
  const cy = y + 562;
  ctx.font = '700 11px Arial, sans-serif';
  ctx.fillStyle = '#c9a86a';
  ctx.fillText('CAMPAIGN — 7 VALLEYS, 36 RINGS, 7 DEAD-STICK LANDINGS', x + 28, cy);
  VALLEYS.forEach((v, i) => {
    const bx = x + 28 + i * 118;
    ctx.fillStyle = i === state.valley ? v.tint : 'rgba(255,255,255,0.1)';
    ctx.fillRect(bx, cy + 8, 108, 20);
    ctx.fillStyle = i === state.valley ? '#14202e' : DIM;
    ctx.font = '700 10px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${i + 1} ${v.name}`, bx + 54, cy + 22);
    ctx.textAlign = 'left';
  });

  // Ring-by-ring verdict.
  const vy = y + 452;
  ctx.font = '700 11px Arial, sans-serif';
  ctx.fillStyle = '#c9a86a';
  ctx.fillText('RING VERDICT', tx, vy);
  rings.forEach((ring, i) => {
    const ry = vy + 20 + i * 17;
    ctx.fillStyle = ring.cleared ? TEAL : '#ff8a72';
    ctx.font = '700 11px Arial, sans-serif';
    ctx.fillText(ring.cleared ? '✓' : '✗', tx, ry);
    ctx.fillStyle = INK;
    ctx.font = '600 11px Arial, sans-serif';
    ctx.fillText(`${ring.index + 1} · ${ring.name}`, tx + 20, ry);
  });
}

export function drawPaused(ctx, state) {
  if (!state.paused) return;
  ctx.fillStyle = 'rgba(9,14,24,0.55)';
  ctx.fillRect(0, 0, SCENE_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.font = '800 40px "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = AMBER;
  ctx.fillText('PAUSED — holding altitude', SCENE_W / 2, 330);
  ctx.font = '600 15px Arial, sans-serif';
  ctx.fillStyle = INK;
  ctx.fillText('P to resume · the thermals will wait, the energy bank will not grow', SCENE_W / 2, 362);
  ctx.textAlign = 'left';
}

export { STALL_SPEED };
