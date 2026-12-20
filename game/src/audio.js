// audio.js — a singing variometer and small cockpit sounds, all synthesised
// with WebAudio. No audio files, no network. The vario beeps faster and
// higher as lift builds, exactly like the real instrument; sink is a low
// steady tone. Audio only starts after the first pilot input, per browser
// autoplay rules, and M mutes it.

export function createAudio() {
  let ctx = null;
  let varioOsc = null;
  let varioGain = null;
  let windGain = null;
  let muted = false;
  let beepPhase = 0;

  function ensureStarted() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();

    varioOsc = ctx.createOscillator();
    varioOsc.type = 'sine';
    varioOsc.frequency.value = 620;
    varioGain = ctx.createGain();
    varioGain.gain.value = 0;
    varioOsc.connect(varioGain).connect(ctx.destination);
    varioOsc.start();

    // Wind rush: filtered noise whose volume follows airspeed.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let seed = 1234567;
    for (let i = 0; i < len; i++) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      data[i] = (seed / 0x3fffffff - 1) * 0.5;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 900;
    filter.Q.value = 0.6;
    windGain = ctx.createGain();
    windGain.gain.value = 0;
    noise.connect(filter).connect(windGain).connect(ctx.destination);
    noise.start();
  }

  function blip(freq, dur, vol, type) {
    if (!ctx || muted) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || 'triangle';
    osc.frequency.value = freq;
    const now = ctx.currentTime;
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  return {
    start: ensureStarted,
    setMuted(value) { muted = value; },
    isMuted() { return muted; },

    // Called every frame with the flight state.
    update(state, dt) {
      if (!ctx) return;
      const lift = state.vario;
      if (muted || state.mode !== 'flying' || state.paused) {
        varioGain.gain.value = 0;
        windGain.gain.value = 0;
        return;
      }
      if (lift > 0.15) {
        // Beeping climb tone: rate and pitch rise with lift.
        beepPhase += dt * (2.2 + lift * 1.5);
        const on = (beepPhase % 1) < 0.55;
        varioOsc.frequency.value = 640 + lift * 130;
        varioGain.gain.value = on ? 0.045 : 0.0;
      } else if (lift < -1.6) {
        varioOsc.frequency.value = 340;
        varioGain.gain.value = 0.028;
      } else {
        varioGain.gain.value = 0;
      }
      windGain.gain.value = Math.min(0.09, Math.max(0, (state.speed - 16) * 0.0022));
    },

    ring() { blip(880, 0.16, 0.07); setTimeout(() => blip(1320, 0.22, 0.06), 90); },
    ballast() { blip(300, 0.25, 0.06, 'sine'); },
    flare() { blip(1560, 0.3, 0.05, 'sawtooth'); },
    landed() { blip(523, 0.3, 0.07); setTimeout(() => blip(784, 0.45, 0.07), 160); },
    crashed() { blip(130, 0.6, 0.1, 'sawtooth'); },
    stall() { blip(440, 0.12, 0.04, 'square'); },
  };
}
