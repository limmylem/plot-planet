// Tiny WebAudio blips so actions feel responsive. No asset files needed.
let ctx = null;
export let muted = false;
export function setMuted(m) { muted = m; }
function ac() {
  if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; } }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
function tone(freq, dur, type = 'square', vol = 0.06, slide = 0, delay = 0) {
  const a = ac(); if (!a || muted) return;
  const t = a.currentTime + delay;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur);
}
const SOUNDS = {
  chop: () => tone(180, 0.08, 'square', 0.05, -80),
  mine: () => { tone(900, 0.05, 'triangle', 0.05); tone(600, 0.06, 'square', 0.03, 0, 0.03); },
  hit: () => tone(220, 0.1, 'sawtooth', 0.05, -120),
  hurt: () => tone(140, 0.2, 'sawtooth', 0.07, -60),
  pickup: () => tone(660, 0.08, 'triangle', 0.05, 300),
  coin: () => { tone(988, 0.07, 'square', 0.04); tone(1319, 0.12, 'square', 0.04, 0, 0.07); },
  place: () => tone(320, 0.08, 'triangle', 0.07, 120),
  remove: () => tone(300, 0.12, 'triangle', 0.06, -150),
  plant: () => tone(500, 0.1, 'sine', 0.07, 200),
  harvest: () => { tone(523, 0.08, 'triangle', 0.06); tone(784, 0.12, 'triangle', 0.06, 0, 0.08); },
  level: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.15, 'triangle', 0.06, 0, i * 0.1)),
  quest: () => [659, 784, 988].forEach((f, i) => tone(f, 0.14, 'square', 0.04, 0, i * 0.09)),
  error: () => tone(160, 0.15, 'square', 0.04, -40),
  click: () => tone(700, 0.03, 'square', 0.03),
  swing: () => tone(400, 0.06, 'sine', 0.03, -250),
};
export function sfx(name) { try { SOUNDS[name]?.(); } catch { /* ignore */ } }
