// The song. Everything is synthesised with Web Audio, scheduled a little ahead of the
// clock so the beat never drifts, and every shot is a note on that same clock.
import { degToMidi, sixteenth, chordForBar } from './rules.js';

const mf = m => 440 * 2 ** ((m - 69) / 12);

export class Music {
  constructor() { this.clock = null; this.offline = 0; this.ac = null; this.timer = null; this.beats = []; this.lastBeat = 0; this.layer = 0; this.chord = 0; this.stage = null; }

  // Must run inside a click: browsers only allow audio to start from a gesture.
  init() {
    if (this.ac) return;
    // A recording renders the song offline instead of playing it, so it stays in time with
    // frames that take far longer than real time to draw.
    const ac = this.ac = this.offline ? new OfflineAudioContext(2, Math.ceil(this.offline * 48000), 48000)
      : new (window.AudioContext || window.webkitAudioContext)();
    const comp = ac.createDynamicsCompressor(); comp.connect(ac.destination);
    this.master = ac.createGain(); this.master.gain.value = 0.6; this.master.connect(comp);
    this.delay = ac.createDelay(1); const fb = ac.createGain(); fb.gain.value = 0.33;
    this.send = ac.createGain(); this.send.gain.value = 0.3;
    this.send.connect(this.delay); this.delay.connect(fb); fb.connect(this.delay); this.delay.connect(comp);
    this.noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  get now() { return this.clock ? this.clock() : this.ac ? this.ac.currentTime : performance.now() / 1000; }
  get running() { return !!this.timer; }

  tone(m, t, dur, type, vol, wet = false, lp = 0) {
    const ac = this.ac, o = ac.createOscillator(), v = ac.createGain();
    o.type = type; o.frequency.value = mf(m);
    let n = o;
    if (lp) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; o.connect(f); n = f; }
    n.connect(v); v.connect(this.master); if (wet) v.connect(this.send);
    v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(vol, t + 0.012); v.gain.exponentialRampToValueAtTime(1e-4, t + dur);
    o.start(t); o.stop(t + dur + 0.05);
  }
  hiss(t, vol, dur, type, freq) {
    const ac = this.ac, s = ac.createBufferSource(), f = ac.createBiquadFilter(), v = ac.createGain();
    s.buffer = this.noise; f.type = type; f.frequency.value = freq; s.connect(f); f.connect(v); v.connect(this.master);
    v.gain.setValueAtTime(vol, t); v.gain.exponentialRampToValueAtTime(1e-4, t + dur); s.start(t); s.stop(t + dur + 0.05);
  }
  kick(t) {
    const ac = this.ac, o = ac.createOscillator(), v = ac.createGain();
    o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
    v.gain.setValueAtTime(0.85, t); v.gain.exponentialRampToValueAtTime(1e-3, t + 0.32);
    o.connect(v); v.connect(this.master); o.start(t); o.stop(t + 0.35);
  }
  deg(d) { return degToMidi(this.stage, d); }

  step(s, t) {
    const q = sixteenth(this.stage.bpm), L = this.layer;
    if (s === 0) this.chord = chordForBar(this.bar);
    const c = this.chord;
    if (s % 4 === 0) this.beats.push(t);
    if (s % 4 === 0 && (L >= 1 || s % 8 === 0)) this.kick(t);
    if (L >= 1 && s % 4 === 2) this.hiss(t, 0.12, 0.05, 'highpass', 7000);
    if (L >= 2 && s % 2 === 1) this.hiss(t, 0.04, 0.03, 'highpass', 9000);
    if (s === 0 || s === 6 || s === 10) this.tone(this.deg(c) - 12, t, q * (s === 0 ? 5 : 3), 'sawtooth', 0.1, false, 520);
    if (s === 0) (L >= 2 ? [0, 2, 4] : [0, 4]).forEach(k => this.tone(this.deg(c + k), t, q * 16, 'sine', 0.045, true));
    if (L >= 3 && s % 2 === 1) this.tone(this.deg(c + [0, 2, 4, 7][(s >> 1) % 4]) + 12, t, q * 0.9, 'triangle', 0.03, true);
    // Soft play's creative stones are scheduled from here, so they loop on the song's own clock.
    this.onStep?.(s, t);
  }
  tick() {
    while (this.next < this.now + 0.12) {
      this.step(this.s, this.next);
      this.next += sixteenth(this.stage.bpm);
      this.s = (this.s + 1) % 16; if (this.s === 0) this.bar++;
    }
  }
  start(stage) {
    this.stop(); this.stage = stage;
    this.delay.delayTime.setValueAtTime(Math.min(0.95, Math.max(0.05, sixteenth(stage.bpm) * 3)), this.now);
    this.next = this.now + 0.08; this.s = 0; this.bar = 0; this.beats = []; this.lastBeat = this.next;
    this.timer = setInterval(() => this.tick(), 25);
  }
  stop() { if (this.timer) clearInterval(this.timer); this.timer = null; }

  // Called every frame: moves lastBeat up to the newest beat that has actually sounded.
  update() { const t = this.now; while (this.beats.length && this.beats[0] <= t) this.lastBeat = this.beats.shift(); }
  // 0 right on a beat, rising to 1 just before the next. Visuals pulse on (1 - phase)^3.
  phase() {
    const bd = 60 / this.stage.bpm;
    if (!this.running) return (performance.now() / 1000 / bd) % 1;
    return Math.min(1, Math.max(0, (this.now - this.lastBeat) / bd));
  }

  blip(n) { if (this.ac) this.tone(this.deg(this.chord + n * 2) + 24, this.now, 0.09, 'sine', 0.05); }
  note(d, t) { const m = this.deg(d) + 12; this.tone(m, t, 0.5, 'triangle', 0.15, true); this.tone(m + 12, t, 0.3, 'sine', 0.04, true); }
  hurt() { if (this.ac) this.hiss(this.now, 0.35, 0.4, 'lowpass', 1400); }
  boom() { if (this.ac) this.hiss(this.now, 0.4, 1.4, 'lowpass', 3000); }
}
