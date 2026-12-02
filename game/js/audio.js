// audio.js — synthesised sfx and ambience. No audio files: every sound is a
// WebAudio oscillator or a filtered noise buffer, built at run time. The
// context starts on the first user gesture (browsers block audio before it),
// and M toggles mute. Nothing here is needed for the game to play.

let ctx = null;
let muted = false;
try {
  muted = localStorage.getItem('teras-senja-muted') === '1';
} catch {
  muted = false;
}

export function isMuted() {
  return muted;
}

export function setMuted(value) {
  muted = value;
  try {
    localStorage.setItem('teras-senja-muted', value ? '1' : '0');
  } catch {
    // Storage unavailable: mute still applies for this session.
  }
}

function audio() {
  if (muted) return null;
  try {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(freq, dur, type, gain, when = 0, slideTo = null) {
  const ac = audio();
  if (!ac) return;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ac.currentTime + when);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + when + dur);
  amp.gain.setValueAtTime(gain, ac.currentTime + when);
  amp.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + when + dur);
  osc.connect(amp);
  amp.connect(ac.destination);
  osc.start(ac.currentTime + when);
  osc.stop(ac.currentTime + when + dur + 0.05);
}

function noise(dur, gain, filterFreq, when = 0) {
  const ac = audio();
  if (!ac) return;
  const len = Math.floor(ac.sampleRate * dur);
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
  const src = ac.createBufferSource();
  src.buffer = buf;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = filterFreq;
  const amp = ac.createGain();
  amp.gain.setValueAtTime(gain, ac.currentTime + when);
  amp.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + when + dur);
  src.connect(filter);
  filter.connect(amp);
  amp.connect(ac.destination);
  src.start(ac.currentTime + when);
}

/** A soft thud + high tick: a seed going into the soil. */
export function playPlant() {
  tone(220, 0.12, 'sine', 0.15, 0, 140);
  tone(880, 0.08, 'triangle', 0.06, 0.05);
}

/** Filtered noise falling in pitch: water leaving the can. */
export function playWater() {
  noise(0.45, 0.12, 900);
  tone(520, 0.3, 'sine', 0.05, 0.05, 300);
}

/** A bright three-note pop: a crop coming out of the bed. */
export function playHarvest() {
  tone(523, 0.1, 'triangle', 0.14);
  tone(659, 0.1, 'triangle', 0.14, 0.07);
  tone(784, 0.16, 'triangle', 0.14, 0.14);
}

/** Two coin ticks. */
export function playCoin() {
  tone(1320, 0.07, 'square', 0.05);
  tone(1760, 0.1, 'square', 0.05, 0.06);
}

/** A low evening chime when the day ends. */
export function playSleep() {
  tone(392, 0.35, 'sine', 0.1);
  tone(262, 0.5, 'sine', 0.1, 0.18);
}

/** A dull buzz for an action that cannot happen. */
export function playError() {
  tone(160, 0.15, 'sawtooth', 0.06, 0, 110);
}

/** A quiet click for buttons and tool switches. */
export function playClick() {
  tone(660, 0.05, 'triangle', 0.07);
}

/** A four-note fanfare: an order delivered, a feat unlocked. */
export function playQuest() {
  tone(523, 0.1, 'triangle', 0.13);
  tone(659, 0.1, 'triangle', 0.13, 0.09);
  tone(784, 0.1, 'triangle', 0.13, 0.18);
  tone(1047, 0.22, 'triangle', 0.13, 0.27);
}

/** A rising sweep: an upgrade bought. */
export function playUpgrade() {
  tone(300, 0.4, 'sine', 0.11, 0, 900);
  tone(1200, 0.15, 'triangle', 0.06, 0.22);
}

/** Soft patter when the rain starts. */
export function playRain() {
  noise(0.8, 0.05, 1200);
  tone(900, 0.08, 'sine', 0.03, 0.1);
  tone(750, 0.08, 'sine', 0.03, 0.25);
}

/** A quick blip when a plant pops to a new stage. */
export function playPop() {
  tone(700, 0.07, 'sine', 0.07, 0, 1100);
}

// Ambience: one scheduler, started once, that chirps by day and crickets by
// night. It skips itself when muted or the tab is hidden, so it can never
// double up or play behind the player's back.
let ambienceTimer = null;
let ambienceStarted = false;

/**
 * Start the ambience. `isNight` is read fresh on every tick, so the sounds
 * follow the day-night cycle. Safe to call twice: the second call is a no-op.
 */
export function startAmbience(isNight) {
  if (ambienceStarted) return;
  ambienceStarted = true;
  ambienceTimer = setInterval(() => {
    if (muted || document.hidden) return;
    if (isNight()) {
      // Crickets: three short high pulses.
      for (let i = 0; i < 3; i += 1) tone(4200, 0.03, 'sine', 0.018, i * 0.08);
    } else if (Math.random() < 0.55) {
      // A bird: two or three quick warbles, up and down.
      const base = 2200 + Math.random() * 900;
      tone(base, 0.09, 'sine', 0.03, 0, base * 1.4);
      tone(base * 1.2, 0.09, 'sine', 0.03, 0.12, base * 0.9);
      if (Math.random() < 0.5) tone(base * 1.4, 0.08, 'sine', 0.025, 0.24, base);
    }
  }, 4000);
}

export function stopAmbience() {
  if (ambienceTimer !== null) clearInterval(ambienceTimer);
  ambienceTimer = null;
  ambienceStarted = false;
}
