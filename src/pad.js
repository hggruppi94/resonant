// Controller and keyboard input. Browsers have no gamepad events for buttons or sticks, so
// the game reads every pad once per frame from its own loop (the same approach as
// gamecontroller.js and joypad.js, without the extra dependency). The pure helpers at the
// top have no DOM in them so node can test them.

// Below this much stick tilt the reading is treated as zero, because worn sticks never
// quite centre.
export const DEADZONE = 0.16;
// How far the reticle travels each second at full tilt, as a share of the screen's width.
export const AIM_SPEED = 1.15;
// Over a lockable target the reticle slows to this share of its speed, so a sweep across a
// row of targets lingers long enough to lock each one.
export const ASSIST = 0.55;
// A trigger counts as held past this much pull.
export const TRIGGER = 0.35;

// Standard-layout button numbers, which every browser uses for the common pads.
export const BTN = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, BACK: 8, START: 9, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };

// Radial deadzone, then a curve so small tilts give fine control and full tilt is still fast.
export function stick(x, y, dead = DEADZONE) {
  const m = Math.hypot(x, y);
  if (m <= dead) return { x: 0, y: 0 };
  const k = Math.min(1, (m - dead) / (1 - dead)), c = k ** 1.7 / m;
  return { x: x * c, y: y * c };
}

// The stick with the bigger tilt wins, so either one can aim.
export function aimOf(axes) {
  const l = stick(axes[0] || 0, axes[1] || 0), r = stick(axes[2] || 0, axes[3] || 0);
  return Math.hypot(r.x, r.y) > Math.hypot(l.x, l.y) ? r : l;
}

// Reads one pad into plain values: aim, whether lock is held, and which buttons are down.
export function readPad(p) {
  const b = i => { const x = p.buttons[i]; return !!x && (x.pressed || x.value > TRIGGER); };
  return {
    aim: aimOf(p.axes),
    // Soft play walks with the left stick and turns the camera with the right one.
    move: stick(p.axes[0] || 0, p.axes[1] || 0), look: stick(p.axes[2] || 0, p.axes[3] || 0),
    lock: b(BTN.A) || b(BTN.RT) || b(BTN.RB) || b(BTN.LT),
    power: b(BTN.X) || b(BTN.Y) || b(BTN.LB),
    ok: b(BTN.A), back: b(BTN.B), start: b(BTN.START) || b(BTN.BACK),
    up: b(BTN.UP) || p.axes[1] < -0.6, down: b(BTN.DOWN) || p.axes[1] > 0.6,
    left: b(BTN.LEFT) || p.axes[0] < -0.6, right: b(BTN.RIGHT) || p.axes[0] > 0.6,
  };
}

// Keyboard play reads the same way: arrows or WASD aim, Space or J holds the lock.
const KEYS = { up: ['ArrowUp', 'KeyW'], down: ['ArrowDown', 'KeyS'], left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'], lock: ['Space', 'KeyJ'], power: ['KeyF', 'ShiftLeft', 'ShiftRight'], turnL: ['KeyQ'], turnR: ['KeyE'] };

export class Pad {
  constructor() {
    this.held = new Set(); this.prev = {}; this.active = false; this.kbd = false; this.connected = 0; this.onConnect = null;
    addEventListener('gamepadconnected', e => { this.connected++; this.onConnect?.(e.gamepad, true); });
    addEventListener('gamepaddisconnected', e => { this.connected = Math.max(0, this.connected - 1); this.onConnect?.(e.gamepad, false); });
    addEventListener('keydown', e => { if (!e.repeat) this.held.add(e.code); });
    addEventListener('keyup', e => this.held.delete(e.code));
    addEventListener('blur', () => this.held.clear());
  }
  pads() {
    // A page whose permissions policy blocks gamepads throws here; treat that as no pads.
    try { return [...(navigator.getGamepads?.() || [])].filter(Boolean); } catch { return []; }
  }
  // Merges every pad and the keyboard into one reading, and marks which buttons were just pressed.
  poll() {
    const s = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, look: { x: 0, y: 0 }, lock: false, power: false, ok: false, back: false, start: false, up: false, down: false, left: false, right: false };
    let pad = false;
    for (const p of this.pads()) {
      const r = readPad(p);
      for (const a of ['aim', 'move', 'look']) if (Math.hypot(r[a].x, r[a].y) > Math.hypot(s[a].x, s[a].y)) s[a] = r[a];
      for (const k in r) if (!['aim', 'move', 'look'].includes(k) && r[k]) { s[k] = true; pad = true; }
      if (r.aim.x || r.aim.y) pad = true;
    }
    const k = n => KEYS[n].some(c => this.held.has(c));
    const kx = (k('right') ? 1 : 0) - (k('left') ? 1 : 0), ky = (k('down') ? 1 : 0) - (k('up') ? 1 : 0);
    if (kx || ky || k('lock')) {
      this.kbd = true; const m = Math.hypot(kx, ky) || 1;
      if (kx || ky) { s.aim = { x: kx / m * 0.8, y: ky / m * 0.8 }; s.move = { x: kx / m, y: ky / m }; }
      s.lock ||= k('lock'); s.up ||= ky < 0; s.down ||= ky > 0; s.left ||= kx < 0; s.right ||= kx > 0;
    }
    s.power ||= k('power');
    const kt = (k('turnR') ? 1 : 0) - (k('turnL') ? 1 : 0); if (kt) s.look = { x: kt, y: 0 };
    if (pad) this.active = true;
    s.pressed = {};
    for (const n of ['lock', 'power', 'ok', 'back', 'start', 'up', 'down', 'left', 'right']) { s.pressed[n] = s[n] && !this.prev[n]; this.prev[n] = s[n]; }
    return s;
  }
  // A short rumble on whichever pads support it; silently does nothing on the rest.
  rumble(strong, weak, ms) {
    for (const p of this.pads()) p.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak }).catch?.(() => {});
  }
}
