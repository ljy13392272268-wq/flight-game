// All sound is synthesised with WebAudio: no audio files to ship, nothing to
// fetch. Engine hum follows the throttle, wind follows the speed, and rings,
// landings and crashes each get their own little phrase.
let ctx = null;
let master = null;
let engineOsc = null;
let engineOsc2 = null;
let engineGain = null;
let windGain = null;
let windFilter = null;
let muted = false;

export function isMuted() {
  return muted;
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.9;
  return muted;
}

export function ensureAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') void ctx.resume();
    return;
  }
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.9;
    master.connect(ctx.destination);

    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 55;
    engineOsc2 = ctx.createOscillator();
    engineOsc2.type = 'sine';
    engineOsc2.frequency.value = 110;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 420;
    engineOsc.connect(engineFilter);
    engineOsc2.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(master);
    engineOsc.start();
    engineOsc2.start();

    const noiseLength = ctx.sampleRate * 2;
    const noiseBuffer = ctx.createBuffer(1, noiseLength, ctx.sampleRate);
    const noiseData = noiseBuffer.getChannelData(0);
    for (let i = 0; i < noiseLength; i++) noiseData[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    noise.loop = true;
    windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 700;
    windFilter.Q.value = 0.6;
    windGain = ctx.createGain();
    windGain.gain.value = 0;
    noise.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(master);
    noise.start();
  } catch {
    ctx = null;
  }
}

// Called every frame while flying: throttle in 0..1, speed in m/s.
export function updateEngineSound(throttle, speed) {
  if (!ctx || !engineOsc) return;
  const t = ctx.currentTime;
  engineOsc.frequency.setTargetAtTime(48 + throttle * 70, t, 0.1);
  engineOsc2.frequency.setTargetAtTime(96 + throttle * 140, t, 0.1);
  engineGain.gain.setTargetAtTime(0.02 + throttle * 0.05, t, 0.1);
  windGain.gain.setTargetAtTime(Math.min(0.09, speed * 0.0009), t, 0.15);
  windFilter.frequency.setTargetAtTime(500 + speed * 8, t, 0.2);
}

function tone(freq, startAt, duration, type, volume) {
  if (!ctx || !master) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type || 'sine';
  osc.frequency.value = freq;
  const t0 = ctx.currentTime + startAt;
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(volume || 0.16, t0 + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(gain);
  gain.connect(master);
  osc.start(t0);
  osc.stop(t0 + duration + 0.05);
}

export function playRing() {
  tone(880, 0, 0.25, 'sine', 0.18);
  tone(1318.5, 0.08, 0.35, 'sine', 0.16);
}

export function playLanding() {
  tone(523.25, 0, 0.22, 'triangle', 0.18);
  tone(659.25, 0.12, 0.22, 'triangle', 0.18);
  tone(783.99, 0.24, 0.4, 'triangle', 0.2);
}

export function playCrash() {
  if (!ctx || !master) return;
  const length = ctx.sampleRate * 0.5;
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 300;
  const gain = ctx.createGain();
  gain.gain.value = 0.5;
  source.connect(filter);
  filter.connect(gain);
  gain.connect(master);
  source.start();
  tone(110, 0, 0.5, 'sawtooth', 0.2);
}

export function playClick() {
  tone(660, 0, 0.08, 'square', 0.06);
}

export function playWarning() {
  tone(440, 0, 0.12, 'square', 0.07);
  tone(440, 0.18, 0.12, 'square', 0.07);
}
