// flight.js — dead-stick energy physics. There is no engine: altitude and
// airspeed are one bank account, pitch moves money between the two, drag
// and sink are the fees, and thermals are the only income. Everything is a
// pure function of state + input + dt, so staged screenshots and replays
// are deterministic.

import {
  VALLEYS, GADGETS, buildRings, terrainHeight, stripHeight,
  thermalLiftAt, shearAt,
} from './world.js';

export const STALL_SPEED = 15;      // m/s — below this the wing quits
export const BEST_GLIDE = 24;       // m/s — flattest glide
export const MAX_SPEED = 58;        // m/s — redline, buffet and drag
export const TOUCHDOWN_MAX = 31;    // m/s — faster than this breaks things

export function newFlight(valleyIndex) {
  const valley = VALLEYS[valleyIndex];
  const rings = buildRings();
  return {
    mode: 'flying',            // flying | landed | crashed | results
    valley: valleyIndex,
    t: 0,
    x: valley.start[0],
    y: valley.start[1],
    alt: valley.releaseAlt,
    heading: valley.head * Math.PI / 180,
    speed: 27,
    pitch: 0,                  // -1 dive .. +1 climb (pilot demand)
    bank: 0,                   // radians, + right wing down
    vario: 0,
    lift: 0,
    inThermal: null,
    inShear: null,
    stalled: false,
    brakes: false,
    ballast: GADGETS[0].count,
    flares: GADGETS[1].count,
    flareMark: null,           // thermal index lit gold by a flare
    rings,
    ringCursor: 0,             // next ring index within this valley
    score: 0,
    message: '',
    messageT: 0,
    trail: [],                 // breadcrumb route for the replay map
    altProfile: [],
    touchdown: null,
    paused: false,
    muted: false,
    windDir: (valleyIndex * 47 + 215) % 360,
    windSpeed: 3 + valleyIndex * 0.7,
  };
}

export function valleyRings(state) {
  return state.rings.filter((r) => r.valley === state.valley);
}

export function nextRing(state) {
  const list = valleyRings(state);
  return state.ringCursor < list.length ? list[state.ringCursor] : null;
}

export function ringsCleared(state) {
  return valleyRings(state).filter((r) => r.cleared).length;
}

export function energyHeight(state) {
  // Total energy expressed as height: the only number that matters dead-stick.
  return state.alt + (state.speed * state.speed) / (2 * 9.81);
}

export function glideRange(state) {
  const ground = stripHeight(state.valley);
  return Math.max(0, (state.alt - ground)) * glideRatio(state);
}

export function glideRatio(state) {
  const polar = sinkRate(state);
  return polar > 0.05 ? state.speed / polar : 0;
}

export function sinkRate(state) {
  // A simple polar: minimum sink near 19 m/s, worse slow, much worse fast,
  // worse again in a steep bank, lighter after dumping ballast.
  const v = state.speed;
  let sink = 0.62 + 0.0016 * (v - 19) * (v - 19) + 240 / (v * v + 60);
  sink *= 1 + Math.abs(Math.sin(state.bank)) * 0.85;
  sink *= 1 - (GADGETS[0].count - state.ballast) * 0.07;
  if (state.brakes) sink += 1.9;
  if (state.stalled) sink += 3.4;
  return sink;
}

function say(state, text) {
  state.message = text;
  state.messageT = 3.2;
}

export function dumpBallast(state) {
  if (state.ballast <= 0 || state.mode !== 'flying') return;
  state.ballast -= 1;
  state.score += 15;
  say(state, `Ballast away — ${state.ballast} tank${state.ballast === 1 ? '' : 's'} left, climb improves`);
}

export function fireFlare(state) {
  if (state.flares <= 0 || state.mode !== 'flying') return;
  state.flares -= 1;
  const { thermal } = thermalLiftAt(state.x, state.y, state.alt);
  state.flareMark = thermal ? thermal.name : null;
  say(state, thermal
    ? `Flare marks ${thermal.name} gold — core +${thermal.lift.toFixed(1)} m/s`
    : 'Flare away — no column under you, it falls through empty air');
}

function checkRing(state) {
  const ring = nextRing(state);
  if (!ring) return;
  const dx = state.x - ring.x;
  const dy = state.y - ring.y;
  const dz = state.alt - ring.alt;
  const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (dist < ring.r) {
    ring.cleared = true;
    state.ringCursor += 1;
    const centred = Math.max(0, 1 - dist / ring.r);
    const points = Math.round(120 + centred * 180);
    state.score += points;
    const left = valleyRings(state).length - state.ringCursor;
    say(state, left > 0
      ? `Ring ${ring.name} threaded +${points} — ${left} to go`
      : `Ring ${ring.name} threaded +${points} — now land her dead-stick`);
  }
}

function judgeLanding(state, ground) {
  const valley = VALLEYS[state.valley];
  const stripDist = Math.hypot(state.x - valley.strip[0], state.y - valley.strip[1]);
  const stripRad = valley.stripHead * Math.PI / 180;
  let align = Math.abs(((state.heading - stripRad) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI);
  align = Math.min(align, Math.PI - align);
  const onStrip = stripDist < 330;
  const gentle = state.speed <= TOUCHDOWN_MAX && state.vario > -4.2;
  state.touchdown = {
    speed: state.speed, vario: state.vario, stripDist,
    alignDeg: align * 180 / Math.PI, onStrip,
  };
  if (onStrip && gentle && align < 0.5) {
    state.mode = 'landed';
    const ringBonus = ringsCleared(state) * 60;
    const style = Math.round(Math.max(0, (TOUCHDOWN_MAX - state.speed)) * 14
      + Math.max(0, 90 - stripDist * 0.18) + Math.max(0, 60 - align * 120));
    state.score += 400 + ringBonus + style;
    say(state, 'Dead-stick landing — she rolls to a stop on stored energy alone');
  } else if (onStrip && state.speed > TOUCHDOWN_MAX) {
    state.mode = 'crashed';
    say(state, `Arrived at ${Math.round(state.speed * 3.6)} km/h — the strip ran out before the speed did`);
  } else if (onStrip) {
    state.mode = 'crashed';
    say(state, 'Touched down crossed-up or dropping like a lift — gear folded');
  } else {
    state.mode = 'crashed';
    say(state, `Put her down ${Math.round(stripDist)} m from the ${valley.name} strip — the valley keeps her`);
  }
  state.alt = ground;
}

export function medalFor(state) {
  const total = valleyRings(state).length;
  const cleared = ringsCleared(state);
  if (state.mode !== 'landed') return { name: 'No medal', tier: 0 };
  if (cleared === total && state.touchdown.speed <= 24 && state.ballast >= 1) {
    return { name: 'DEAD-STICK GOLD', tier: 4 };
  }
  if (cleared === total) return { name: 'Gold', tier: 3 };
  if (cleared >= total - 1) return { name: 'Silver', tier: 2 };
  if (cleared >= Math.ceil(total / 2)) return { name: 'Bronze', tier: 1 };
  return { name: 'Survivor', tier: 0 };
}

// One physics step. input: {pitch -1..1, roll -1..1, brakes bool}
export function stepFlight(state, input, dt) {
  if (state.mode !== 'flying' || state.paused) return;
  state.t += dt;
  if (state.messageT > 0) state.messageT -= dt;

  // Controls: pitch demand eases toward the stick, bank follows roll.
  state.pitch += (input.pitch - state.pitch) * Math.min(1, dt * 3.2);
  const targetBank = input.roll * 0.92;
  state.bank += (targetBank - state.bank) * Math.min(1, dt * 2.6);
  state.brakes = input.brakes;

  // Stall: too slow and the nose drops whether the pilot likes it or not.
  state.stalled = state.speed < STALL_SPEED;
  const pitchEffect = state.stalled ? -0.85 : state.pitch;

  // Energy exchange: climbing spends speed, diving buys it back, drag taxes
  // both ends of the polar, brakes tax everything.
  const gravityAlongPath = -pitchEffect * 6.4;
  const drag = 0.028 * (state.speed - BEST_GLIDE) + (state.brakes ? 1.3 : 0);
  state.speed += (gravityAlongPath - drag) * dt;
  state.speed = Math.max(8, Math.min(MAX_SPEED + 6, state.speed));

  // Turn rate from bank, slower when fast, ragged in a stall.
  const turn = Math.tan(state.bank) * 9.81 / Math.max(12, state.speed);
  state.heading += turn * dt * (state.stalled ? 0.45 : 1);

  // Wind drift plus shear shove.
  const windRad = state.windDir * Math.PI / 180;
  const { shear, strength } = shearAt(state.x, state.y);
  state.inShear = shear;
  if (shear) {
    state.heading += Math.sin(state.t * 2.7) * 0.11 * strength * dt * 4;
  }

  const vx = Math.sin(state.heading) * state.speed - Math.sin(windRad) * state.windSpeed;
  const vy = Math.cos(state.heading) * state.speed - Math.cos(windRad) * state.windSpeed;
  state.x += vx * dt;
  state.y += vy * dt;

  // Vertical: pitch climb, polar sink, thermal income, shear theft.
  const { lift, thermal } = thermalLiftAt(state.x, state.y, state.alt);
  state.lift = lift;
  state.inThermal = thermal;
  const pitchClimb = pitchEffect * state.speed * 0.34;
  const shearSink = shear ? shear.sink * strength : 0;
  state.vario = pitchClimb - sinkRate(state) + lift - shearSink;
  state.alt += state.vario * dt;

  // Score the quiet arts: climbing in lift, threading the line.
  if (lift > 0.4) state.score += lift * dt * 2.2;

  checkRing(state);

  // Breadcrumbs for the route-replay results card.
  const last = state.trail[state.trail.length - 1];
  if (!last || Math.hypot(state.x - last.x, state.y - last.y) > 90) {
    state.trail.push({ x: state.x, y: state.y, alt: state.alt });
    state.altProfile.push(state.alt);
  }

  const ground = terrainHeight(state.x, state.y);
  if (state.alt <= ground + 1.2) {
    judgeLanding(state, ground + 1.2);
  }
}

export function headingDeg(state) {
  return Math.round(((state.heading * 180 / Math.PI) % 360 + 360) % 360);
}

export function bearingTo(state, x, y) {
  const deg = Math.atan2(x - state.x, y - state.y) * 180 / Math.PI;
  return Math.round((deg + 360) % 360);
}

export function distanceTo(state, x, y) {
  return Math.hypot(x - state.x, y - state.y);
}
