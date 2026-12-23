// Edge steering, shared by every mode. Forward motion is always automatic and on the beat;
// the player only aims. When the aim is pushed out to the edge of the screen, the camera
// turns that way, so the player can look around without ever steering the ride itself.
// There is no three.js or DOM in here, so node can test it and any mode can import it.
//
// Conventions: the aim is in -1..1 from the screen's centre (x right, y down). The offset
// is { yaw, pitch } in radians, added on top of whatever the mode's camera already faces.
// Positive yaw turns right and positive pitch looks up, matching viewDir() in rules.js.
// A mode that follows three.js's own yaw (positive turns left) negates yaw.

// The outer part of the view that turns the camera: past 82% of the way to an edge (was 70%, which turned the
// camera while players chased enemies near the edge; Hayden, Dec 15).
export const EDGE = 0.82;
// Turn speed at the very edge, in radians a second (about 63 degrees a second).
export const TURN = 1.1;
// How far the camera may turn away from where the ride is facing, so a wave can always be
// found again: about 70 degrees left or right and 30 degrees up or down.
export const MAX_YAW = 1.2;
export const MAX_PITCH = 0.5;
// Once the aim leaves the edge, the camera waits this long and then eases back to face the
// ride again, at this rate a second. A player who looks away is never left lost.
export const HOLD = 0.8;
export const RETURN = 0.9;

// The slow drift that keeps the ride feeling afloat (Sofi, Dec 22: more camera drift). On Dec 15 Hayden found an
// earlier drift made enemies hard to follow, so this one only slides the camera's position: moveCamera keeps it
// looking at the same point PIVOT units ahead, out where the enemies are. The world glides past while they stay put.
export const DRIFT = { x: 2.2, y: 1.1, roll: 0.035, PIVOT: 42 };
// While you hold to lock, the drift runs at this share of its speed. It slows down rather than shrinking, because
// shrinking it would pull the view sideways just as you start to aim.
export const DRIFT_HELD = 0.2;
// The drift at a moment p (in seconds of drift time): one long figure of eight, about 28 seconds round, always the
// same, so it can be learned. It starts from the middle.
export function driftAt(p, k = 1) {
  const a = p * Math.PI * 2 / 28;
  return { x: Math.sin(a) * DRIFT.x * k, y: Math.sin(a * 2) * DRIFT.y * k, roll: -Math.sin(a) * DRIFT.roll * k };
}

// How hard one axis of the aim pushes on the edge: zero inside EDGE, rising to 1 at the edge.
export function edgePush(v) {
  const a = Math.abs(v);
  return a <= EDGE ? 0 : Math.sign(v) * Math.min(1, (a - EDGE) / (1 - EDGE));
}

// The aim from a screen position, in -1..1 from the centre.
export const aimFrom = (x, y, w, h) => ({ x: (x / w) * 2 - 1, y: (y / h) * 2 - 1 });

// One step of steering. off is { yaw, pitch, idle } and is returned updated; aim is the
// player's aim in -1..1, or null when there is no aim (pointer off the screen, menus).
export function steer(off, aim, dt, o = {}) {
  const turnK = o.turn ?? TURN, maxY = o.maxYaw ?? MAX_YAW, maxP = o.maxPitch ?? MAX_PITCH;
  const px = aim ? edgePush(aim.x) : 0, py = aim ? edgePush(aim.y) : 0;
  let { yaw = 0, pitch = 0, idle = 0 } = off;
  if (px || py) {
    // The push fades out over the last stretch before the limit, so the turn slows to a stop
    // instead of hitting a wall.
    const room = (v, dir, max) => Math.min(1, Math.max(0, (1 - dir * v / max) / 0.25));
    yaw += px * turnK * dt * room(yaw, Math.sign(px), maxY);
    pitch -= py * turnK * 0.7 * dt * room(pitch, -Math.sign(py), maxP);
    idle = 0;
  } else {
    idle += dt;
    if (idle > (o.hold ?? HOLD)) { const k = Math.min(1, dt * (o.ret ?? RETURN)); yaw -= yaw * k; pitch -= pitch * k; }
  }
  yaw = Math.max(-maxY, Math.min(maxY, yaw)); pitch = Math.max(-maxP, Math.min(maxP, pitch));
  return { yaw, pitch, idle };
}
