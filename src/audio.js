// The song. Everything is synthesised with Web Audio, scheduled a little ahead of the
// clock so the beat never drifts, and every shot is a note on that same clock.
import { degToMidi, sixteenth, chordForBar, swung } from './rules.js';

const mf = m => 440 * 2 ** ((m - 69) / 12);

export class Music {
  constructor() { this.clock = null; this.offline = 0; this.ac = null; this.timer = null; this.beats = []; this.lastBeat = 0; this.layer = 0; this.chord = 0; this.stage = null; this.power = false; }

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
  // A kalimba-like pluck: a pure tone with a quick, bright overtone that dies first, like a struck tine.
  pluck(m, t, dur, vol, wet = true) {
    this.tone(m, t, dur, 'sine', vol, wet);
    this.tone(m + 29, t, dur * 0.12, 'sine', vol * 0.22, wet);
  }
  // A bubble: a sine that rises in pitch as it pops. Underwater, this is the drum kit.
  bubble(m, t, vol, dur = 0.1, rise = 12) {
    const ac = this.ac, o = ac.createOscillator(), v = ac.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(mf(m), t); o.frequency.exponentialRampToValueAtTime(mf(m + rise), t + dur);
    o.connect(v); v.connect(this.master); v.connect(this.send);
    v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(vol, t + 0.006); v.gain.exponentialRampToValueAtTime(1e-4, t + dur);
    o.start(t); o.stop(t + dur + 0.05);
  }
  // A slow, soft pad (or, with m1, a long glide like a whale's call): it fades in instead of
  // starting with a strike, and is filtered dark, as sound is under water.
  pad(m, t, dur, vol, m1 = m, lp = 900) {
    const ac = this.ac, o = ac.createOscillator(), f = ac.createBiquadFilter(), v = ac.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(mf(m), t); if (m1 !== m) o.frequency.exponentialRampToValueAtTime(mf(m1), t + dur * 0.8);
    f.type = 'lowpass'; f.frequency.value = lp; o.connect(f); f.connect(v); v.connect(this.master); v.connect(this.send);
    v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(vol, t + dur * 0.35); v.gain.linearRampToValueAtTime(0, t + dur);
    o.start(t); o.stop(t + dur + 0.05);
  }
  // The sea itself: filtered noise that swells in and out over a bar.
  swell(t, dur, vol) {
    const ac = this.ac, s = ac.createBufferSource(), f = ac.createBiquadFilter(), v = ac.createGain();
    s.buffer = this.noise; s.loop = true; f.type = 'lowpass'; f.frequency.value = 420; s.connect(f); f.connect(v); v.connect(this.master);
    v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(vol, t + dur * 0.5); v.gain.linearRampToValueAtTime(0, t + dur);
    s.start(t); s.stop(t + dur + 0.05);
  }
  // A wood block or a hollow log: a short, high, quickly damped knock.
  knock(m, t, vol) {
    this.tone(m, t, 0.06, 'triangle', vol, false, 2600);
    this.hiss(t, vol * 0.5, 0.012, 'bandpass', 3200);
  }
  // A bird's chirp: a pure tone that swoops up and falls back, twice, quickly.
  chirp(m, t, vol) {
    const ac = this.ac, o = ac.createOscillator(), v = ac.createGain(), f = mf(m);
    o.type = 'sine'; o.frequency.setValueAtTime(f, t);
    [0, 0.09].forEach(d => { o.frequency.exponentialRampToValueAtTime(f * 1.6, t + d + 0.035); o.frequency.exponentialRampToValueAtTime(f * 1.05, t + d + 0.08); });
    o.connect(v); v.connect(this.master); v.connect(this.send);
    v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(vol, t + 0.01); v.gain.setValueAtTime(vol, t + 0.15); v.gain.exponentialRampToValueAtTime(1e-4, t + 0.2);
    o.start(t); o.stop(t + 0.25);
  }
  // A frame drum: a soft, low thump, much rounder than the electronic kick.
  thump(t, vol) {
    const ac = this.ac, o = ac.createOscillator(), v = ac.createGain();
    o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(55, t + 0.12);
    v.gain.setValueAtTime(vol, t); v.gain.exponentialRampToValueAtTime(1e-3, t + 0.22);
    o.connect(v); v.connect(this.master); o.start(t); o.stop(t + 0.25);
  }
  // A struck glass bell or celesta: a pure tone with the inharmonic overtones of a bell, each dying faster.
  bell(m, t, dur, vol) {
    [[0, 1, 1], [17.6, 0.35, 0.45], [29.2, 0.18, 0.2]].forEach(([st, v, d]) => this.tone(m + st, t, dur * d, 'sine', vol * v, true));
  }
  // An upright bass: a round, plucked low note, dark and quick to fade, with the thump of the finger first.
  upright(m, t, dur, vol) {
    this.tone(m, t, dur, 'triangle', vol, false, 420);
    this.tone(m + 12, t, dur * 0.25, 'sine', vol * 0.25, false);
  }
  // Brushes on a snare: a soft swish of noise, longer on the backbeat and only a tap in between.
  brush(t, vol, dur = 0.12) { this.hiss(t, vol, dur, 'bandpass', 2200); }
  // A ride cymbal: a short, bright ping over a hiss that hangs on.
  ride(t, vol) { this.hiss(t, vol, 0.35, 'highpass', 6500); this.tone(91, t, 0.25, 'sine', vol * 0.12, false); }
  // An electric piano: a warm sine with a soft bell-like strike an octave and a fifth up, wobbling slowly.
  epiano(m, t, dur, vol) {
    const ac = this.ac, o = ac.createOscillator(), v = ac.createGain(), lfo = ac.createOscillator(), lg = ac.createGain();
    o.type = 'sine'; o.frequency.value = mf(m); lfo.frequency.value = 5; lg.gain.value = vol * 0.25;
    lfo.connect(lg); lg.connect(v.gain); o.connect(v); v.connect(this.master); v.connect(this.send);
    v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(vol, t + 0.01); v.gain.exponentialRampToValueAtTime(1e-4, t + dur);
    o.start(t); o.stop(t + dur + 0.05); lfo.start(t); lfo.stop(t + dur + 0.05);
    this.tone(m + 19, t, dur * 0.15, 'sine', vol * 0.2, true);
  }
  // A vibraphone: a pure bar tone with its fourth-octave overtone dying fast, and the motor's slow shimmer.
  vibes(m, t, dur, vol) {
    this.epiano(m, t, dur, vol);
    this.tone(m + 24, t, dur * 0.08, 'sine', vol * 0.3, true);
  }
  // Rain: bright filtered noise that comes and goes over a bar, under everything.
  rain(t, dur, vol) {
    const ac = this.ac, s = ac.createBufferSource(), f = ac.createBiquadFilter(), v = ac.createGain();
    s.buffer = this.noise; s.loop = true; f.type = 'bandpass'; f.frequency.value = 3800; f.Q.value = 0.6; s.connect(f); f.connect(v); v.connect(this.master);
    v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(vol, t + dur * 0.3); v.gain.linearRampToValueAtTime(vol * 0.7, t + dur * 0.8); v.gain.linearRampToValueAtTime(0, t + dur);
    s.start(t); s.stop(t + dur + 0.05);
  }
  // A taiko: a big, deep drum. A low tone that drops as it rings, and the slap of the stick on the skin.
  taiko(t, vol, low = 1) {
    const ac = this.ac, o = ac.createOscillator(), v = ac.createGain();
    o.frequency.setValueAtTime(110 * low, t); o.frequency.exponentialRampToValueAtTime(48 * low, t + 0.25);
    v.gain.setValueAtTime(vol, t); v.gain.exponentialRampToValueAtTime(1e-3, t + 0.6);
    o.connect(v); v.connect(this.master); o.start(t); o.stop(t + 0.65);
    this.hiss(t, vol * 0.35, 0.05, 'lowpass', 1800);
  }
  // Low brass: a dark, buzzy note that swells in like a horn section and is filtered warm.
  brass(m, t, dur, vol) {
    const ac = this.ac, o = ac.createOscillator(), f = ac.createBiquadFilter(), v = ac.createGain();
    o.type = 'sawtooth'; o.frequency.value = mf(m); f.type = 'lowpass';
    f.frequency.setValueAtTime(300, t); f.frequency.linearRampToValueAtTime(1100, t + dur * 0.3); f.frequency.linearRampToValueAtTime(500, t + dur);
    o.connect(f); f.connect(v); v.connect(this.master); v.connect(this.send);
    v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(vol, t + dur * 0.2); v.gain.linearRampToValueAtTime(0, t + dur);
    o.start(t); o.stop(t + dur + 0.05);
  }
  // The mountain's rumble: very low filtered noise that rolls in and out under everything.
  rumble(t, dur, vol) {
    const ac = this.ac, s = ac.createBufferSource(), f = ac.createBiquadFilter(), v = ac.createGain();
    s.buffer = this.noise; s.loop = true; f.type = 'lowpass'; f.frequency.value = 110; s.connect(f); f.connect(v); v.connect(this.master);
    v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(vol, t + dur * 0.4); v.gain.linearRampToValueAtTime(0, t + dur);
    s.start(t); s.stop(t + dur + 0.05);
  }
  // An anvil: a hard, bright clang with closely clashing metal overtones that die fast.
  anvil(m, t, dur, vol) {
    [[0, 1, 1], [11.3, 0.5, 0.5], [19.7, 0.35, 0.3], [27.1, 0.2, 0.15]].forEach(([st, v, d]) => this.tone(m + st, t, dur * d, 'triangle', vol * v, true));
    this.hiss(t, vol * 0.6, 0.02, 'highpass', 5000);
  }
  // A gong: a low, long, shimmering note whose overtones bloom slowly.
  gong(m, t, dur, vol) {
    [[0, 1, 1], [7.4, 0.4, 0.8], [15.9, 0.25, 0.6]].forEach(([st, v, d]) => this.pad(m + st, t, dur * d, vol * v, m + st - 0.3, 2400));
    this.tone(m, t, dur * 0.3, 'sine', vol * 1.2, true);
  }
  // A rubbery bass: a round note that starts a little sharp and bounces down onto its pitch, like a boing.
  boing(m, t, dur, vol) {
    const ac = this.ac, o = ac.createOscillator(), v = ac.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(mf(m + 7), t); o.frequency.exponentialRampToValueAtTime(mf(m), t + 0.07);
    o.frequency.setValueAtTime(mf(m), t + dur * 0.6); o.frequency.exponentialRampToValueAtTime(mf(m - 1), t + dur);
    o.connect(v); v.connect(this.master);
    v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(vol, t + 0.01); v.gain.exponentialRampToValueAtTime(1e-4, t + dur);
    o.start(t); o.stop(t + dur + 0.05);
    this.tone(m + 12, t, dur * 0.4, 'triangle', vol * 0.2, false, 900);
  }
  // The bit crusher: squares every sound sent through it down to a few steps, like an old game chip.
  // Built once, the first time a chip sound needs it.
  get crush() {
    if (!this._crush) {
      const w = this.ac.createWaveShaper(), n = 1024, c = new Float32Array(n);
      for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; c[i] = Math.round(x * 6) / 6; }
      w.curve = c; w.connect(this.master); this._crush = w;
    }
    return this._crush;
  }
  // A chip note: a square wave through the crusher, short and buzzy.
  chip(m, t, dur, vol, type = 'square') {
    const ac = this.ac, o = ac.createOscillator(), v = ac.createGain();
    o.type = type; o.frequency.value = mf(m); o.connect(v); v.connect(this.crush); v.connect(this.send);
    v.gain.setValueAtTime(vol, t); v.gain.setValueAtTime(vol, t + dur * 0.7); v.gain.linearRampToValueAtTime(0, t + dur);
    o.start(t); o.stop(t + dur + 0.02);
  }
  // A heavy sub bass: a deep sine pushed into the crusher so it growls.
  sub(m, t, dur, vol) {
    const ac = this.ac, o = ac.createOscillator(), v = ac.createGain();
    o.type = 'sine'; o.frequency.value = mf(m); o.connect(v); v.connect(this.crush);
    v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(vol, t + 0.01); v.gain.setValueAtTime(vol, t + dur * 0.8); v.gain.linearRampToValueAtTime(0, t + dur);
    o.start(t); o.stop(t + dur + 0.02);
  }
  kick(t) {
    const ac = this.ac, o = ac.createOscillator(), v = ac.createGain();
    o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
    v.gain.setValueAtTime(0.85, t); v.gain.exponentialRampToValueAtTime(1e-3, t + 0.32);
    o.connect(v); v.connect(this.master); o.start(t); o.stop(t + 0.35);
  }
  deg(d) { return degToMidi(this.stage, d); }

  // Each world plays its own band (BANDS below), picked by stage.sense.band. The clock, the key
  // and the chords are shared, so every band stays in time with the shots whatever it sounds like.
  get band() { return BANDS[this.stage?.sense?.band] || BANDS.synth; }
  step(s, t) {
    if (s === 0) this.chord = chordForBar(this.bar);
    if (s % 4 === 0) this.beats.push(t);
    // A swinging band (Neon) plays every second sixteenth late; the beat itself stays put.
    const q = sixteenth(this.stage.bpm);
    this.band.step.call(this, s, s % 2 ? t + (this.stage.sense?.swing || 0) * q : t, this.layer, this.chord, q);
    if (this.power) this.drive(s, s % 2 ? t + (this.stage.sense?.swing || 0) * q : t);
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

  blip(n) { if (this.ac) this.band.blip.call(this, this.deg(this.chord + n * 2) + 24, this.now); }
  note(d, t) { this.band.note.call(this, this.deg(d) + 12, t); }
  // A full lock of eight: a band can mark it with one extra sound (Ember's gong).
  full(t) { this.band.full?.call(this, this.deg(this.chord) + 12, t); }
  // The weight under a kill: a short, round sub note in the key, dropping an octave. It has no timbre of its
  // own, so it sits under every world's instruments. Each shot of a volley lands a little harder than the last.
  hit(d, t, vol) {
    const ac = this.ac, m = this.deg(d) - 12, o = ac.createOscillator(), v = ac.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(mf(m + 12), t); o.frequency.exponentialRampToValueAtTime(mf(m), t + 0.07);
    v.gain.setValueAtTime(vol, t); v.gain.exponentialRampToValueAtTime(1e-3, t + 0.2);
    o.connect(v); v.connect(this.master); o.start(t); o.stop(t + 0.22);
  }
  // Crescendo opens and closes with a run up the chord on the world's own instrument over a deep drop.
  surge(t, q, end = false) {
    if (!this.ac) return;
    this.boom(); this.hit(this.chord, t, 0.6);
    for (let i = 0; i < 8; i++) this.note(this.chord + (end ? 14 - i * 2 : i * 2), t + i * q / 2);
  }
  // While it lasts, the world's own instrument runs up the chord in sixteenths over a drum on every beat.
  drive(s, t) {
    if (s % 4 === 0) this.thump(t, 0.6);
    this.band.blip.call(this, this.deg(this.chord + [0, 2, 4, 7, 9, 7, 4, 2][s % 8]) + 12, t);
    if (s % 4 === 2) this.hiss(t, 0.05, 0.05, 'highpass', 7000);
  }
  hurt() { if (this.ac) this.hiss(this.now, 0.35, 0.4, 'lowpass', 1400); }
  boom() { if (this.ac) this.hiss(this.now, 0.4, 1.4, 'lowpass', 3000); }
}

// The bands. Each is called with the Music as `this`, on every sixteenth: s is the step in the bar
// (0-15), L the music layer (0-3, rising with the combo), c the bar's chord root as a scale degree
// and q the length of a sixteenth. note() is a shot landing and blip() a new lock, so every world's
// shots sound like its own instruments.
const BANDS = {
  // The original electronic band: kick, hi-hats, saw bass, sine pad and a triangle arpeggio.
  // Cipher keeps it; the other worlds move to their own bands one at a time.
  synth: {
    step(s, t, L, c, q) {
      if (s % 4 === 0 && (L >= 1 || s % 8 === 0)) this.kick(t);
      if (L >= 1 && s % 4 === 2) this.hiss(t, 0.12, 0.05, 'highpass', 7000);
      if (L >= 2 && s % 2 === 1) this.hiss(t, 0.04, 0.03, 'highpass', 9000);
      if (s === 0 || s === 6 || s === 10) this.tone(this.deg(c) - 12, t, q * (s === 0 ? 5 : 3), 'sawtooth', 0.1, false, 520);
      if (s === 0) (L >= 2 ? [0, 2, 4] : [0, 4]).forEach(k => this.tone(this.deg(c + k), t, q * 16, 'sine', 0.045, true));
      if (L >= 3 && s % 2 === 1) this.tone(this.deg(c + [0, 2, 4, 7][(s >> 1) % 4]) + 12, t, q * 0.9, 'triangle', 0.03, true);
    },
    note(m, t) { this.tone(m, t, 0.5, 'triangle', 0.15, true); this.tone(m + 12, t, 0.3, 'sine', 0.04, true); },
    blip(m, t) { this.tone(m, t, 0.09, 'sine', 0.05); },
  },
  // Tidal, the deep dive: no drum kit at all. The sea swells under a dark pad, a soft round bass
  // breathes on the bar, bubbles keep the time, a kalimba picks out the chord and a muffled
  // marimba answers it; now and then a whale calls far off. Shots pop like bubbles and ring like tines.
  reef: {
    step(s, t, L, c, q) {
      if (s === 0) {
        this.swell(t, q * 16, 0.07);
        (L >= 2 ? [0, 2, 4] : [0, 4]).forEach(k => this.pad(this.deg(c + k), t, q * 18, 0.04));
        // Every fourth bar a whale calls: one long glide down, far away in the echo.
        if (this.bar % 4 === 3) this.pad(this.deg(c + 7) + 12, t + q * 4, q * 14, 0.025, this.deg(c + 4) + 12, 1400);
      }
      if (s === 0 || s === 10) this.tone(this.deg(c) - 12, t, q * 6, 'sine', 0.13, false, 300);
      if (L >= 1 && (s === 4 || s === 12)) this.bubble(this.deg(c) + 12, t, 0.05, 0.07, 7);
      if (L >= 1 && s % 4 === 2) this.hiss(t, 0.025, 0.08, 'bandpass', 2400);
      if (L >= 2 && s % 2 === 0) this.pluck(this.deg(c + [0, 2, 4, 7, 4, 2, 0, 4][(s >> 1) % 8]) + 12, t, q * 3, 0.045);
      if (L >= 3 && s % 4 === 3) this.tone(this.deg(c + [4, 7, 9, 11][(s >> 2) % 4]) + 12, t, q * 2, 'triangle', 0.04, true, 1800);
    },
    note(m, t) { this.bubble(m - 5, t, 0.09, 0.08, 5); this.pluck(m, t + 0.02, 0.6, 0.12); },
    blip(m, t) { this.bubble(m - 12, t, 0.04, 0.06, 9); },
  },
  // Verdant, the living forest: all acoustic. A frame drum, wood blocks and a shaker keep the time, a
  // plucked harp (with its bright overtone softened) walks the chord, a low wooden flute holds the root,
  // and birds call in the canopy. Shots are harp notes with a bird answering each one.
  grove: {
    step(s, t, L, c, q) {
      if (s === 0) this.pad(this.deg(c) - 12, t, q * 16, 0.05, this.deg(c) - 12, 1300);
      if (s === 0 || s === 8 || (L >= 1 && (s === 4 || s === 12))) this.thump(t, s % 8 === 0 ? 0.5 : 0.3);
      if (L >= 1 && (s === 3 || s === 6 || s === 11 || s === 14)) this.knock(this.deg(c + (s === 6 || s === 14 ? 4 : 7)) + 12, t, 0.05);
      if (L >= 1 && s % 2 === 1) this.hiss(t, L >= 2 ? 0.035 : 0.02, 0.03, 'bandpass', 6500);
      if (s % 4 === 0 || (L >= 2 && s % 2 === 0)) this.pluck(this.deg(c + [0, 2, 4, 2, 7, 4, 2, 4][(s >> 1) % 8]), t, q * 6, 0.05);
      if (L >= 3 && (s === 5 || s === 13) && (this.bar + s) % 3 === 0) this.chirp(this.deg(c + 7) + 24, t, 0.025);
    },
    note(m, t) { this.pluck(m, t, 0.8, 0.12); this.chirp(m + 24, t + 0.03, 0.018); },
    blip(m, t) { this.knock(m - 12, t, 0.06); },
  },
  // Frost, the ice cathedral: almost no drums. A soft choir holds the chord, bowed crystal sings above it, a
  // celesta picks out the notes, glass ticks and ice crackles keep the time, and a deep, round bell marks
  // each bar. Shots ring like struck glass bells.
  glass: {
    step(s, t, L, c, q) {
      if (s === 0) {
        (L >= 2 ? [0, 2, 4] : [0, 4]).forEach(k => this.pad(this.deg(c + k), t, q * 18, 0.035, this.deg(c + k), 1400));
        this.pad(this.deg(c + 7) + 12, t + q * 2, q * 14, 0.014, this.deg(c + 7) + 12, 3000);
        if (L >= 1) this.bell(this.deg(c) - 12, t, 2.4, 0.08);
      }
      if (L >= 1 && (s === 4 || s === 12)) this.bell(this.deg(c + 4) + 24, t, 0.25, 0.03);
      if (L >= 1 && s % 4 === 2) this.hiss(t, 0.03, 0.02, 'highpass', 8500);
      if (s % 4 === 0 || (L >= 2 && s % 2 === 0)) this.bell(this.deg(c + [0, 4, 2, 7, 4, 9, 7, 4][(s >> 1) % 8]) + 12, t, 0.9, 0.035);
      if (L >= 3 && s % 2 === 1) this.bell(this.deg(c + [7, 9, 11, 14][(s >> 1) % 4]) + 24, t, 0.3, 0.016);
    },
    note(m, t) { this.bell(m, t, 1.6, 0.13); },
    blip(m, t) { this.bell(m, t, 0.12, 0.03); },
  },
  // Orbit, the storybook night: a lullaby. A hushed choir holds the chord, a music box plays the tune, a
  // harp rolls underneath, a soft drum beats like a slow heart, and tiny bells twinkle at the top layer.
  // Shots are music-box notes.
  lullaby: {
    step(s, t, L, c, q) {
      if (s === 0) (L >= 2 ? [0, 2, 4] : [0, 4]).forEach(k => this.pad(this.deg(c + k), t, q * 18, 0.035, this.deg(c + k), 1100));
      if (L >= 1 && (s === 0 || s === 3)) this.thump(t, s ? 0.18 : 0.3);
      if (L >= 1 && s % 4 === 2) this.pluck(this.deg(c + [0, 2, 4, 2][(s >> 2) % 4]) - 12, t, q * 8, 0.05);
      if (s % 4 === 0 || (L >= 2 && s % 4 === 2)) this.bell(this.deg(c + [4, 2, 0, 2, 4, 4, 7, 4][(s >> 1) % 8]) + 24, t, 0.7, 0.03);
      if (L >= 3 && s % 2 === 1 && (s + this.bar) % 3 === 0) this.bell(this.deg(c + 9) + 36, t, 0.2, 0.012);
    },
    note(m, t) { this.bell(m + 12, t, 1.2, 0.1); this.pluck(m, t, 0.5, 0.05); },
    blip(m, t) { this.bell(m + 12, t, 0.1, 0.025); },
  },
  // Neon, the rainy night market: late-night jazz under the rain. An upright bass walks the chord on every
  // beat, brushes swish on the backbeat, a ride cymbal keeps the swung time, an electric piano comps, and
  // the rain never stops. The whole band swings (stage.sense.swing), and so do the shots, which are vibes.
  jazz: {
    step(s, t, L, c, q) {
      if (s === 0) this.rain(t, q * 17, 0.035);
      if (s % 4 === 0) this.upright(this.deg(c + [0, 2, 4, 5][s >> 2]) - 12, t, q * 4, 0.16);
      if (L >= 1 && (s === 4 || s === 12)) this.brush(t, 0.07, 0.22);
      if (L >= 1 && s % 2 === 1) this.brush(t, 0.018, 0.05);
      if (L >= 1 && (s % 4 === 0 || s % 8 === 7)) this.ride(t, 0.028);
      if (s === 0 || (L >= 2 && s === 6) || (L >= 2 && s === 11)) (L >= 2 ? [2, 4, 6] : [2, 4]).forEach(k => this.epiano(this.deg(c + k), t, q * (s ? 4 : 7), 0.032));
      if (L >= 3 && s % 2 === 1 && (s + this.bar) % 4 === 1) this.vibes(this.deg(c + [4, 6, 7, 9][(s >> 2) % 4]) + 12, t, 0.5, 0.025);
    },
    note(m, t) { this.vibes(m + 12, t, 1.1, 0.12); },
    blip(m, t) { this.brush(t, 0.04, 0.05); this.vibes(m + 12, t, 0.12, 0.02); },
  },
  // Ember, inside the volcano: huge and heavy. Taiko drums pound out the beat, low brass swells on the chord,
  // a choir holds above it and the mountain rumbles underneath. Shots clang like anvils on the forge, and a
  // full lock of eight rings out a gong.
  taiko: {
    step(s, t, L, c, q) {
      if (s === 0) {
        this.rumble(t, q * 16, 0.12);
        (L >= 2 ? [0, 2, 4] : [0, 4]).forEach(k => this.pad(this.deg(c + k), t, q * 17, 0.03, this.deg(c + k), 1600));
        this.brass(this.deg(c) - 12, t, q * 7, 0.07);
      }
      if (s === 8) this.brass(this.deg(c + 4) - 12, t, q * 7, L >= 1 ? 0.06 : 0.04);
      if (s === 0 || s === 8 || (L >= 1 && (s === 6 || s === 14))) this.taiko(t, s % 8 === 0 ? 0.7 : 0.45);
      if (L >= 1 && (s === 4 || s === 12)) this.taiko(t, 0.35, 1.8);
      if (L >= 2 && s % 2 === 0) this.hiss(t, 0.03, 0.03, 'bandpass', 3400);
      if (L >= 2 && (s === 3 || s === 11)) this.taiko(t, 0.25, 2.4);
      if (L >= 3 && s % 4 === 2) this.anvil(this.deg(c + [0, 4, 2, 7][(s >> 2) % 4]) + 12, t, 0.3, 0.03);
    },
    note(m, t) { this.anvil(m + 12, t, 0.7, 0.07); this.taiko(t, 0.18, 2); },
    blip(m, t) { this.anvil(m + 24, t, 0.08, 0.02); },
    // Called once for a full lock: the gong under the volley.
    full(m, t) { this.gong(m - 12, t, 3, 0.06); },
  },
  // Opal, the melting candy sky: bubbly and squishy. A rubbery bass bounces under the chord, bubbles pop
  // in place of hi-hats, a soft thump keeps the beat, plucky bells skip about, and a pad wobbles out of tune
  // and back as if it were made of jelly. Shots ring a bell with a bubble popping under it.
  jelly: {
    step(s, t, L, c, q) {
      if (s === 0) (L >= 2 ? [0, 2, 4] : [0, 4]).forEach((k, i) => this.pad(this.deg(c + k), t, q * 16, 0.03, this.deg(c + k) + (i % 2 ? 0.4 : -0.4), 1800));
      if (s === 0 || s === 6 || s === 10) this.boing(this.deg(c) - 12, t, q * (s === 0 ? 5 : 3), 0.14);
      if (s % 4 === 0 && (L >= 1 || s % 8 === 0)) this.thump(t, 0.35);
      if (L >= 1 && s % 2 === 1) this.bubble(this.deg(c + 4) + 24 + (s % 4) * 2, t, 0.035, 0.05, 10);
      if (L >= 2 && s % 4 === 2) this.bubble(this.deg(c) + 12, t, 0.05, 0.09, 14);
      if (L >= 2 && s % 2 === 0) this.pluck(this.deg(c + [0, 4, 2, 7, 4, 9, 7, 4][(s >> 1) % 8]) + 12, t, q * 2.5, 0.04);
      if (L >= 3 && s % 4 === 3) this.bell(this.deg(c + [7, 9, 11, 14][(s >> 2) % 4]) + 24, t, 0.3, 0.018);
    },
    note(m, t) { this.bell(m + 12, t, 0.9, 0.1); this.bubble(m, t + 0.015, 0.08, 0.08, 12); },
    blip(m, t) { this.bubble(m, t, 0.05, 0.05, 12); },
  },
  // Cipher, the machine city, leans into the technology the other worlds dropped: a hard kick, crushed
  // noise for hats and snare, a growling sub bass, square-wave chip arpeggios and, now and then, a glitch
  // where a note stutters. Shots are crushed chip notes with a stutter.
  chip: {
    step(s, t, L, c, q) {
      if (s % 4 === 0 && (L >= 1 || s % 8 === 0)) this.kick(t);
      if (s === 0 || s === 6 || s === 10 || (L >= 2 && s === 14)) this.sub(this.deg(c) - 24, t, q * (s === 0 ? 5 : 3), 0.16);
      if (L >= 1 && (s === 4 || s === 12)) this.hiss(t, 0.14, 0.09, 'bandpass', 2500);
      if (L >= 1 && s % 2 === 1) this.hiss(t, 0.035, 0.02, 'highpass', 9000);
      if (s === 0) (L >= 2 ? [0, 2, 4] : [0, 4]).forEach(k => this.tone(this.deg(c + k), t, q * 16, 'sawtooth', 0.018, true, 1400));
      if (L >= 2 && s % 2 === 0) this.chip(this.deg(c + [0, 2, 4, 7][(s >> 1) % 4]) + 12, t, q * 0.8, 0.025);
      // A glitch: once a bar or so at the top layer, a note repeats in a fast stutter.
      if (L >= 3 && s === 13 && this.bar % 2) for (let k = 0; k < 4; k++) this.chip(this.deg(c + 7) + 24, t + k * q / 4, q / 5, 0.02);
    },
    note(m, t) { this.chip(m, t, 0.12, 0.06); this.chip(m + 12, t + 0.05, 0.06, 0.03); this.tone(m, t, 0.3, 'triangle', 0.06, true); },
    blip(m, t) { this.chip(m, t, 0.04, 0.025); },
  },
};
