// The aim reticle drawn over the game, one design per world (stage.sense.reticle).
// It is an inline SVG so each part can move on its own from CSS: the outer frame (.o) turns slowly,
// the inner ornament (.i) turns the other way, the centre (.c) pulses on the beat, and the eight
// pips (.p) around the edge fill in as targets lock, so you can count a volley without looking down.
// Plain strings and no DOM, so node can test that every kind builds.

const R = 25; // Radius of the pip ring; the frame sits inside it.

// n points evenly round a circle, starting at the top.
const around = (n, r, off = 0) => Array.from({ length: n }, (_, i) => { const a = (i / n + off) * Math.PI * 2; return [Math.sin(a) * r, -Math.cos(a) * r, a * 180 / Math.PI]; });
const f = v => +v.toFixed(2);
const poly = pts => pts.map(([x, y], i) => (i ? 'L' : 'M') + f(x) + ' ' + f(y)).join('') + 'Z';

// Each kind gives its frame, its ornament, its centre and the shape of one pip (drawn at 0,0).
const KINDS = {
  // The original look, kept for worlds without a sense: a diamond with four ticks.
  diamond: {
    o: `<path d="M0-17L17 0L0 17L-17 0Z"/>` + around(4, 17, 0.125).map(([x, y]) => `<path d="M${f(x * 1.15)} ${f(y * 1.15)}L${f(x * 1.4)} ${f(y * 1.4)}"/>`).join(''),
    i: `<path d="M0-8L8 0L0 8L-8 0Z" class="t"/>`,
    c: `<circle r="2"/>`,
    pip: `<path d="M0-2.6L2.6 0L0 2.6L-2.6 0Z"/>`,
  },
  // Tidal: a soap bubble with a bright crescent of light on it, and small bubbles rising round it.
  bubble: {
    o: `<circle r="17"/><path d="M-11-11A15.5 15.5 0 0 1 4-15.3" class="w"/>` + around(3, 20, 0.08).map(([x, y], k) => `<circle cx="${f(x)}" cy="${f(y)}" r="${2.2 - k * 0.5}" class="t"/>`).join(''),
    i: `<circle r="9" class="t" stroke-dasharray="4 3"/>`,
    c: `<circle r="2.4"/>`,
    pip: `<circle r="2.4"/>`,
  },
  // Verdant: a wreath of six leaves pointing out from a vine ring, each with its midrib.
  leaf: {
    o: `<circle r="13" class="t" stroke-dasharray="1 3"/>` + around(6, 15).map(([x, y, a]) => `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(a)})"><path d="M0 2Q4.5-3 0-9Q-4.5-3 0 2Z" class="s"/><path d="M0 1L0-7" class="t"/></g>`).join(''),
    i: around(3, 7, 1 / 6).map(([x, y, a]) => `<path transform="translate(${f(x)} ${f(y)}) rotate(${f(a)})" d="M0 3Q3 0 0-3Q-3 0 0 3Z"/>`).join(''),
    c: `<circle r="2"/>`,
    pip: `<path d="M0 3Q2.6 0 0-3Q-2.6 0 0 3Z"/>`,
  },
  // Frost: a cut-glass snowflake, six branched arms inside a thin hexagon.
  flake: {
    o: `<path d="${poly(around(6, 19, 1 / 12))}" class="t"/>` + around(6, 1).map(([, , a]) => `<g transform="rotate(${f(a)})"><path d="M0-6L0-17M0-11L-4-15M0-11L4-15M0-14.5L-2.5-17M0-14.5L2.5-17"/></g>`).join(''),
    i: `<path d="${poly(around(6, 5))}" class="t"/>`,
    c: `<circle r="1.6"/>`,
    pip: `<path d="M0-3L1 0L0 3L-1 0Z M-3 0L0 1L3 0L0-1Z"/>`,
  },
  // Orbit: a tilted orbit with a little moon riding it, round a four-point sparkle.
  star: {
    o: `<ellipse rx="19" ry="8" transform="rotate(-20)" class="t"/><circle r="15" stroke-dasharray="2 4"/><circle cx="17.8" cy="-6.5" r="2.6" class="s"/>`,
    i: `<path d="M0-9Q1 -1 9 0Q1 1 0 9Q-1 1-9 0Q-1-1 0-9Z" class="s"/>`,
    c: `<circle r="1.4"/>`,
    pip: `<path d="M0-3.2L.9-.9L3.2 0L.9 .9L0 3.2L-.9 .9L-3.2 0L-.9-.9Z"/>`,
  },
  // Neon: a paper lantern, ribbed, with a cap, a knot and a tassel.
  lantern: {
    o: `<ellipse rx="13" ry="16"/><path d="M-6-15.6Q-9 0-6 15.6M6-15.6Q9 0 6 15.6M0-16L0 16" class="t"/><path d="M-6-19H6M-6 19H6"/><path d="M0 19V22M-1.6 22L0 23.6L1.6 22" class="t"/>`,
    i: `<path d="M0-5L5 0L0 5L-5 0Z" class="t"/>`,
    c: `<circle r="1.8"/>`,
    pip: `<rect x="-2" y="-2.8" width="4" height="5.6" rx="1.6"/>`,
  },
  // Ember: a sun of eight flame tongues round a hot core.
  flame: {
    o: `<circle r="11"/>` + around(8, 1).map(([, , a], k) => `<path transform="rotate(${f(a)})" d="M-3.4-12Q-4-${k % 2 ? 16 : 18}-0-${k % 2 ? 19 : 22}Q-1-17 3.4-12" class="s"/>`).join(''),
    i: `<circle r="6" class="t" stroke-dasharray="3 2"/>`,
    c: `<path d="M0-3.5Q2.6 0 0 2.5Q-2.6 0 0-3.5Z"/>`,
    pip: `<path d="M0-3.4Q2.6 0 0 2.6Q-2.6 0 0-3.4Z"/>`,
  },
  // Opal: a soft blob of goo with a highlight, dripping a bead from the bottom.
  drop: {
    o: `<path d="M0-16C9-16 17-10 16-1C15 8 10 15 4 15C2 15 1 17 0 20C-1 17-2 15-4 15C-10 15-16 8-16-1C-17-10-9-16 0-16Z"/><path d="M-10-7Q-8-12-2-13" class="w"/><circle cx="0" cy="22.8" r="1.3" class="s"/>`,
    i: `<circle r="7" class="t"/>`,
    c: `<circle r="2.2"/>`,
    pip: `<circle r="2.6"/>`,
  },
  // Cipher: corner brackets, a split crosshair, and a second copy offset in another colour like a
  // signal that has slipped.
  glitch: {
    o: `<path d="M-17-9V-17H-9M9-17H17V-9M17 9V17H9M-9 17H-17V9"/><path d="M-15-11V-15H-11M11 15H15V11" class="x"/>`,
    i: `<path d="M0-12V-5M0 5V12M-12 0H-5M5 0H12"/>`,
    c: `<rect x="-1.6" y="-1.6" width="3.2" height="3.2"/>`,
    pip: `<rect x="-2.2" y="-2.2" width="4.4" height="4.4"/>`,
  },
};

export const RETICLE_KINDS = Object.keys(KINDS);

// The whole SVG for one world's reticle. Pips sit just outside the frame, one per possible lock.
export function reticleSVG(kind, pips = 8) {
  const k = KINDS[kind] || KINDS.diamond;
  const ring = around(pips, R + 4).map(([x, y]) => `<g class="p" transform="translate(${f(x)} ${f(y)})">${k.pip}</g>`).join('');
  return `<svg viewBox="-32 -32 64 64" aria-hidden="true"><g class="o">${k.o}</g><g class="i">${k.i}</g><g class="c">${k.c}</g><g class="ps">${ring}</g></svg>`;
}
