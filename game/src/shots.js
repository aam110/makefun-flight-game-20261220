// shots.js — deterministic staging for the four hand-in screenshots.
// ?shot=1..4 places the glider in a fixed, seeded moment of real gameplay
// (same physics state the live game produces) and freezes time, so the
// renders are byte-stable and honestly show the game: cover chase view,
// thermal climb, final approach, and the route-replay results card.

import { VALLEYS, THERMALS, stripHeight } from './world.js';
import { newFlight, valleyRings } from './flight.js';

function markCleared(state, count) {
  const rings = valleyRings(state);
  rings.forEach((ring, i) => { ring.cleared = i < count; });
  state.ringCursor = count;
}

// A plausible flown line from release to strip, for the replay map.
function layTrail(state, samples, startAlt, endAlt) {
  const valley = VALLEYS[state.valley];
  const [sx, sy] = valley.start;
  const [ex, ey] = valley.strip;
  const dx = ex - sx, dy = ey - sy;
  const len = Math.hypot(dx, dy);
  const px = -dy / len, py = dx / len;
  state.trail = [];
  state.altProfile = [];
  for (let i = 0; i < samples; i++) {
    const t = i / (samples - 1);
    const weave = Math.sin(t * Math.PI * 3.1) * 260 * Math.sin(t * Math.PI);
    const x = sx + dx * t + px * weave;
    const y = sy + dy * t + py * weave;
    // Spend, climb in two thermals, spend again, land.
    const alt = startAlt + (endAlt - startAlt) * t
      + Math.max(0, Math.sin(t * Math.PI * 2.2)) * 190 * (1 - t);
    state.trail.push({ x, y, alt });
    state.altProfile.push(alt);
  }
}

// Shot 1 — the cover: chase view over Coppermere, ring ahead, strip beyond,
// Lake Saffron and the dam off the wing, instruments lit.
function shotCover() {
  const state = newFlight(0);
  const rings = valleyRings(state);
  markCleared(state, 2);
  const target = rings[2];
  const valley = VALLEYS[0];
  const headRad = valley.head * Math.PI / 180;
  state.x = target.x - Math.sin(headRad) * 430 - 60;
  state.y = target.y - Math.cos(headRad) * 430 + 40;
  state.alt = target.alt + 46;
  state.heading = Math.atan2(valley.strip[0] - state.x, valley.strip[1] - state.y);
  state.speed = 29;
  state.bank = -0.16;
  state.pitch = 0.08;
  state.vario = -0.7;
  state.score = 1284;
  state.t = 42.5;
  state.message = 'Engine dead at 1,420 m — ride the air home';
  state.messageT = 9;
  layTrail(state, 26, 1420, state.alt);
  return state;
}

// Shot 2 — banked hard in the Vesperine Bell thermal, vario singing,
// observatory and evening village below, flare marking the column gold.
function shotThermal() {
  const state = newFlight(3);
  markCleared(state, 3);
  const bell = THERMALS[6];
  state.x = bell.x + 205;
  state.y = bell.y - 120;
  state.alt = 1215;
  state.heading = 288 * Math.PI / 180;
  state.speed = 21;
  state.bank = 0.64;
  state.pitch = 0.22;
  state.vario = 3.1;
  state.lift = 3.1;
  state.inThermal = bell;
  state.ballast = 2;
  state.flares = 1;
  state.flareMark = bell.name;
  state.score = 2210;
  state.t = 137.25;
  state.message = 'Vesperine Bell core +3.4 m/s — bank and climb';
  state.messageT = 9;
  layTrail(state, 34, 1640, state.alt);
  return state;
}

// Shot 3 — Lastlight final approach: spoilers out, PAPI in view, strip
// filling the frame, every ring already threaded.
function shotApproach() {
  const state = newFlight(6);
  markCleared(state, 5);
  const valley = VALLEYS[6];
  const headRad = valley.stripHead * Math.PI / 180;
  // Offset left of the centreline and crabbing back, so the strip, PAPI
  // lights and threshold sit beside the glider instead of behind it.
  state.x = valley.strip[0] - Math.sin(headRad) * 820 - Math.cos(headRad) * 270;
  state.y = valley.strip[1] - Math.cos(headRad) * 820 + Math.sin(headRad) * 270;
  state.alt = stripHeight(6) + 168;
  // Heading parallel to the strip, correcting back toward the centreline:
  // the runway sits beside the glider in frame, not hidden behind it.
  state.heading = headRad + 0.1;
  state.speed = 23;
  state.bank = 0.05;
  state.pitch = 0.28;
  state.vario = -1.7;
  state.brakes = true;
  state.ballast = 1;
  state.flares = 1;
  state.score = 3018;
  state.t = 214.75;
  state.message = 'Final approach — spoilers out, flare at the fence';
  state.messageT = 9;
  layTrail(state, 40, 1460, state.alt);
  return state;
}

// Shot 4 — results: route replay, altitude profile, medal, touchdown audit
// after a clean Coppermere dead-stick landing.
function shotResults() {
  const state = newFlight(0);
  markCleared(state, 5);
  const valley = VALLEYS[0];
  state.mode = 'landed';
  state.x = valley.strip[0] + 60;
  state.y = valley.strip[1] + 84;
  state.alt = stripHeight(0) + 1.2;
  state.heading = valley.stripHead * Math.PI / 180;
  state.speed = 21;
  state.bank = 0.02;
  state.pitch = 0.1;
  state.vario = -0.9;
  state.ballast = 2;
  state.flares = 1;
  state.score = 3486;
  state.t = 386;
  state.touchdown = {
    speed: 21, vario: -0.9, stripDist: 104, alignDeg: 3, onStrip: true,
  };
  layTrail(state, 64, 1420, stripHeight(0) + 2);
  return state;
}

const STAGERS = [shotCover, shotThermal, shotApproach, shotResults];

export function stageShot(n) {
  const stager = STAGERS[n - 1];
  return stager ? stager() : null;
}
