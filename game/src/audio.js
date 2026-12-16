// RETURN TO SENDER — synthesized paper-and-machine sounds. No audio files:
// every cue is a short WebAudio envelope. Sound is decoration only; every
// state it marks (suspicion, fold, caught, delivered) is also shown on
// screen, so the game reads fully muted.

let actx = null;
let muted = false;

function setMuted(m) { muted = m; }
function isMuted() { return muted; }

function ensure() {
  if (!actx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) actx = new AC();
  }
  if (actx && actx.state === 'suspended') actx.resume();
  return actx;
}

function tone(freq, dur, type = 'sine', gain = 0.08, slideTo = null, delay = 0) {
  if (muted || !ensure()) return;
  const t0 = actx.currentTime + delay;
  const osc = actx.createOscillator();
  const g = actx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(actx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function rustle(dur = 0.22, gain = 0.05) {
  if (muted || !ensure()) return;
  const n = Math.floor(actx.sampleRate * dur);
  const buf = actx.createBuffer(1, n, actx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const src = actx.createBufferSource();
  src.buffer = buf;
  const filter = actx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 2400;
  const g = actx.createGain();
  g.gain.value = gain;
  src.connect(filter).connect(g).connect(actx.destination);
  src.start();
}

const sfx = {
  step: () => rustle(0.05, 0.012),
  fold: () => { rustle(0.34, 0.07); tone(320, 0.3, 'triangle', 0.04, 150); },
  pad: () => tone(660, 0.09, 'triangle', 0.05),
  tick: (level) => tone(520 + level * 520, 0.06, 'square', 0.025),
  caught: () => { tone(180, 0.32, 'square', 0.09, 70); rustle(0.18, 0.08); },
  delivered: () => { tone(587, 0.16, 'triangle', 0.07); tone(880, 0.24, 'triangle', 0.07, null, 0.13); },
  start: () => tone(440, 0.12, 'triangle', 0.05, 660),
};
