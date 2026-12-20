// input.js — keyboard and mouse-drag steering. The pilot can fly with
// arrows/WASD, or hold the mouse and drag: sideways banks, up/down pitches.
// One-shot keys (ballast, flare, valley select, restart, pause, mute) are
// reported through a callback so main.js owns every state change.

export function createInput(canvas, onCommand) {
  const keys = new Set();
  const drag = { active: false, startX: 0, startY: 0, dx: 0, dy: 0 };

  const STEER_KEYS = ['arrowup', 'arrowdown', 'arrowleft', 'arrowright',
    'w', 'a', 's', 'd', ' '];

  window.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if (STEER_KEYS.includes(key)) event.preventDefault();
    if (event.repeat) return;
    keys.add(key);
    if (key >= '1' && key <= '7') onCommand('valley', Number(key) - 1);
    else if (key === 'r') onCommand('restart');
    else if (key === 'p') onCommand('pause');
    else if (key === 'm') onCommand('mute');
    else if (key === 'b') onCommand('ballast');
    else if (key === 'f') onCommand('flare');
    else if (key === 'enter') onCommand('confirm');
  });

  window.addEventListener('keyup', (event) => {
    keys.delete(event.key.toLowerCase());
  });

  window.addEventListener('blur', () => {
    keys.clear();
    drag.active = false;
    drag.dx = 0;
    drag.dy = 0;
  });

  canvas.addEventListener('pointerdown', (event) => {
    drag.active = true;
    drag.startX = event.clientX;
    drag.startY = event.clientY;
    drag.dx = 0;
    drag.dy = 0;
    canvas.setPointerCapture(event.pointerId);
  });

  canvas.addEventListener('pointermove', (event) => {
    if (!drag.active) return;
    drag.dx = event.clientX - drag.startX;
    drag.dy = event.clientY - drag.startY;
  });

  const endDrag = () => {
    drag.active = false;
    drag.dx = 0;
    drag.dy = 0;
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  function clamp(v) {
    return Math.max(-1, Math.min(1, v));
  }

  // Current stick position, keyboard and mouse blended.
  function read() {
    let pitch = 0;
    let roll = 0;
    if (keys.has('arrowup') || keys.has('w')) pitch -= 1;   // push: dive
    if (keys.has('arrowdown') || keys.has('s')) pitch += 1; // pull: climb
    if (keys.has('arrowleft') || keys.has('a')) roll -= 1;
    if (keys.has('arrowright') || keys.has('d')) roll += 1;
    if (drag.active) {
      roll += clamp(drag.dx / 130);
      pitch += clamp(-drag.dy / 130);
    }
    return {
      pitch: clamp(pitch),
      roll: clamp(roll),
      brakes: keys.has(' '),
    };
  }

  return { read };
}
