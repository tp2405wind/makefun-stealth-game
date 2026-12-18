// audio.js — tiny WebAudio cues, created on first input (autoplay
// rules). Splash for the water switch, a rising tick while a
// lamp-eye sees you, soft chimes for the garden and the catch.

export function createAudio() {
  let ctx = null;
  const ensure = () => {
    if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; } }
    if (ctx && ctx.state === 'suspended') ctx.resume();
    return ctx;
  };
  const tone = (freq, dur, type = 'sine', gain = 0.08, slideTo = null) => {
    const c = ensure(); if (!c) return;
    const osc = c.createOscillator(), g = c.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, c.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, c.currentTime + dur);
    g.gain.setValueAtTime(gain, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
    osc.connect(g).connect(c.destination);
    osc.start(); osc.stop(c.currentTime + dur);
  };
  return {
    unlock: ensure,
    splash(high) { tone(high ? 320 : 520, 0.45, 'sine', 0.1, high ? 640 : 240); },
    seenTick(level) { tone(700 + level * 500, 0.07, 'triangle', 0.05); },
    nearMiss() { tone(880, 0.18, 'triangle', 0.07, 660); },
    caught() { tone(220, 0.6, 'sawtooth', 0.06, 110); },
    delivered() { [523, 659, 784].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'sine', 0.09), i * 130)); },
  };
}
