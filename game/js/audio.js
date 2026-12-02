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
