// main.js — boot, game loop, and command routing for Dead-Stick Thermal Run.
// Modes: flying, landed, crashed (results card), paused overlay. Valley
// select 1–7, R restart, B ballast, F flare, P pause, M mute, Enter also
// restarts from the results card. ?shot=1..4 stages a frozen screenshot
// state instead of starting the loop (see shots.js).

import { newFlight, stepFlight, dumpBallast, fireFlare, ringsCleared } from './flight.js';
import { drawScene } from './render.js';
import {
  drawSidePanel, drawTopInstruments, drawAnnotations, drawMessage,
  drawStallWarning, drawResults, drawPaused,
} from './hud.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('sky');
const ctx = canvas.getContext('2d');

// Surface any runtime error in the title so headless checks can see it.
window.addEventListener('error', (event) => {
  document.title = `JS-ERROR: ${event.message}`;
});

function render(state) {
  const cam = drawScene(ctx, state);
  if (state.mode === 'flying') drawAnnotations(ctx, state, cam);
  drawTopInstruments(ctx, state);
  drawSidePanel(ctx, state);
  drawMessage(ctx, state);
  drawStallWarning(ctx, state);
  if (state.mode === 'landed' || state.mode === 'crashed') drawResults(ctx, state);
  drawPaused(ctx, state);
}

const params = new URLSearchParams(window.location.search);
const shotParam = params.get('shot');

if (shotParam) {
  const staged = stageShot(Number(shotParam));
  if (staged) {
    render(staged);
    document.title = `Dead-Stick Thermal Run — shot ${shotParam} ready`;
  }
} else {
  const audio = createAudio();
  let state = newFlight(0);
  state.message = 'Engine dead at 1,420 m — thread the rings, land dead-stick';
  state.messageT = 5;
  let lastCleared = 0;
  let endSoundPlayed = false;
  let stallBeepAt = 0;

  function restart(valleyIndex) {
    const muted = state.muted;
    state = newFlight(valleyIndex);
    state.muted = muted;
    audio.setMuted(muted);
    lastCleared = 0;
    endSoundPlayed = false;
    state.message = `Valley ${valleyIndex + 1} — engine off, energy is everything`;
    state.messageT = 4;
  }

  const input = createInput(canvas, (command, arg) => {
    audio.start();
    if (command === 'valley') restart(arg);
    else if (command === 'restart') restart(state.valley);
    else if (command === 'confirm' && state.mode !== 'flying') restart(state.valley);
    else if (command === 'pause') state.paused = !state.paused;
    else if (command === 'mute') {
      state.muted = !state.muted;
      audio.setMuted(state.muted);
      state.message = state.muted ? 'Variometer muted' : 'Variometer singing again';
      state.messageT = 2;
    } else if (command === 'ballast') {
      dumpBallast(state);
      audio.ballast();
    } else if (command === 'flare') {
      fireFlare(state);
      audio.flare();
    }
  });
  canvas.addEventListener('pointerdown', () => audio.start());

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    stepFlight(state, input.read(), dt);

    const cleared = ringsCleared(state);
    if (cleared > lastCleared) {
      lastCleared = cleared;
      audio.ring();
    }
    if (state.mode !== 'flying' && !endSoundPlayed) {
      endSoundPlayed = true;
      if (state.mode === 'landed') audio.landed();
      else audio.crashed();
    }
    if (state.stalled && state.t - stallBeepAt > 0.7) {
      stallBeepAt = state.t;
      audio.stall();
    }
    audio.update(state, dt);
    render(state);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
