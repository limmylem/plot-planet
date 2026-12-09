// Shared singleton that every system hangs off. Keeps wiring simple.
export class Emitter {
  constructor() { this.h = {}; }
  on(e, f) { (this.h[e] ||= []).push(f); return () => this.off(e, f); }
  off(e, f) { this.h[e] = (this.h[e] || []).filter((x) => x !== f); }
  emit(e, ...a) {
    for (const f of this.h[e] || []) f(...a);
    for (const f of this.h['*'] || []) f(e, ...a);
  }
}

export const game = {
  events: new Emitter(),
  scene: null,
  camera: null,
  renderer: null,
  state: null,
  time: 0,     // real seconds since start
  paused: false,
};
