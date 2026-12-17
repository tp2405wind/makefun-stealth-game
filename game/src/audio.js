// audio.js — small synthesized soundscape, no files, starts on first
// input (browser policy). Pump roar is filtered noise; steps, bolt clink
// and the alarm are short oscillator/noise envelopes.

export function makeAudio() {
  let ctx = null, pumpGain = null, master = null;
  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch { return false; }
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
    // pump: looped brown-ish noise through a lowpass, gain follows state
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf; src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 320;
    pumpGain = ctx.createGain(); pumpGain.gain.value = 0;
    src.connect(filter).connect(pumpGain).connect(master);
    src.start();
    return true;
  }
  function blip(freq, dur, type = 'sine', vol = 0.18, slideTo = null) {
    if (!ensure()) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g).connect(master);
    osc.start(t); osc.stop(t + dur + 0.02);
  }
  return {
    unlock() { ensure(); },
    setPump(on) {
      if (!ctx || !pumpGain) return;
      pumpGain.gain.linearRampToValueAtTime(on ? 0.34 : 0, ctx.currentTime + 0.8);
    },
    step(masked, steel) { if (!masked) blip(steel ? 210 : 120, 0.07, 'triangle', steel ? 0.10 : 0.05, 70); },
    guardStep(vol) { blip(88, 0.09, 'triangle', 0.02 + vol * 0.07, 55); },
    bolt() { blip(1900, 0.16, 'square', 0.06, 900); blip(2600, 0.1, 'sine', 0.08, 1500); },
    tape() { blip(660, 0.14, 'sine', 0.16); setTimeout(() => blip(990, 0.2, 'sine', 0.16), 110); },
    alarm() { blip(880, 0.32, 'sawtooth', 0.14, 620); },
    splash() { blip(300, 0.18, 'triangle', 0.08, 140); },
    escaped() { [523, 659, 784].forEach((f, i) => setTimeout(() => blip(f, 0.26, 'sine', 0.15), i * 130)); },
  };
}
