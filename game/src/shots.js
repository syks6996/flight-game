// shots.js — deterministic screenshot scenes for ?shot=cover|takeoff|beacon|landing.
// Each one sets the real game state, flies the plane forward with a small
// autopilot for a fixed number of steps, freezes the frame and raises
// window.__shotReady. The frame is what a real short flight looks like.

import { BEACONS, MISSIONS, STEP, STRIPS } from './config.js';

const SAMPLE = STEP;

function missionById(id) {
  return MISSIONS.find((m) => m.id === id);
}

function stripById(id) {
  return STRIPS.find((s) => s.id === id);
}

let pathAnchor = null;
let pathAnchorTarget = null;

/** Steer toward a point: returns { throttle, bank, pitch, flaps }. Follows the
 * straight path from where the target was set to the target, aiming at a
 * lookahead point on that path, so the plane converges to the centreline
 * instead of chasing the point and drifting sideways. */
export function autopilotInput(aircraft, target, wantSpeed) {
  const s = aircraft.state;
  let aimX;
  let aimZ;
  const dist = Math.hypot(target.x - s.pos.x, target.z - s.pos.z);
  if (target.pathDir) {
    // Follow the line through the target along pathDir (a strip centreline):
    // aim ahead of the plane's projection on that line, shortening the
    // lookahead when far off the line so it turns onto it instead of drifting.
    // V2: the lookahead also shortens on short final (dist < 600), so a
    // plane that U-turned onto the line centres hard instead of weaving
    // ±20 m beside the strip and skimming the grass past its end.
    const dir = target.pathDir;
    const relX = s.pos.x - target.x;
    const relZ = s.pos.z - target.z;
    const t = relX * dir.x + relZ * dir.z;
    const cross = Math.hypot(relX - dir.x * t, relZ - dir.z * t);
    const lookAhead = cross > 25 ? 30 : Math.min(150, Math.max(40, dist * 0.25));
    aimX = target.x + dir.x * (t + lookAhead);
    aimZ = target.z + dir.z * (t + lookAhead);
  } else {
    if (!pathAnchorTarget || pathAnchorTarget.x !== target.x || pathAnchorTarget.z !== target.z) {
      pathAnchor = { x: s.pos.x, z: s.pos.z };
      pathAnchorTarget = { x: target.x, z: target.z };
    }
    const segX = target.x - pathAnchor.x;
    const segZ = target.z - pathAnchor.z;
    const segLen = Math.hypot(segX, segZ) || 1;
    let along = ((s.pos.x - pathAnchor.x) * segX + (s.pos.z - pathAnchor.z) * segZ) / (segLen * segLen);
    along = Math.max(0, Math.min(1, along));
    const projX = pathAnchor.x + segX * along;
    const projZ = pathAnchor.z + segZ * along;
    const cross = Math.hypot(s.pos.x - projX, s.pos.z - projZ);
    const lookAhead = cross > 25 ? 30 : 80;
    const look = Math.min(1, along + lookAhead / segLen);
    aimX = pathAnchor.x + segX * look;
    aimZ = pathAnchor.z + segZ * look;
  }
  const dx = aimX - s.pos.x;
  const dz = aimZ - s.pos.z;
  const wantHeading = Math.atan2(dx, -dz);
  let headingError = wantHeading - s.heading;
  while (headingError > Math.PI) headingError -= Math.PI * 2;
  while (headingError < -Math.PI) headingError += Math.PI * 2;
  // Slow down for a big turn: the turn radius shrinks with speed.
  const speedTarget = Math.abs(headingError) > 0.7 ? Math.min(wantSpeed, 34) : wantSpeed;
  const bank = Math.max(-1, Math.min(1, headingError * 1.4 - s.roll * 0.9));
  let pitch;
  if (s.onGround) {
    // Rotate once the wheels are fast enough.
    pitch = s.speed > 30 ? 1 : 0;
  } else {
    // Glide slope when the target says so: descend along a shallow slope
    // instead of diving at the point. On final (inside 300 m) the sink is a
    // fixed gentle rate with a flare, so the plane crosses the touchdown
    // altitude instead of levelling off above it.
    const wantAlt = target.glide ? target.y + dist * 0.07 : (target.y ?? 160);
    const altError = wantAlt - s.pos.y;
    let vsTarget;
    if (target.glide && dist < 300) {
      vsTarget = (s.pos.y - target.y) > 10 ? -3.5 : -1.2;
    } else {
      vsTarget = Math.max(-7, Math.min(7, altError * 0.25));
    }
    const pitchNeeded = Math.asin(Math.max(-0.5, Math.min(0.5, vsTarget / Math.max(20, s.speed))));
    pitch = Math.max(-1, Math.min(1, (pitchNeeded - s.pitch) * 2.5 + (s.stalled ? 1 : 0)));
  }
  const throttle = s.speed < speedTarget ? 1 : s.speed > speedTarget + 6 ? -1 : 0;
  return { throttle, bank, pitch, flaps: false };
}

function flyFor(aircraft, seconds, target, wantSpeed) {
  const steps = Math.round(seconds / SAMPLE);
  for (let i = 0; i < steps; i += 1) {
    const input = autopilotInput(aircraft, target, wantSpeed);
    aircraft.step(SAMPLE, input, i * SAMPLE);
    if (aircraft.state.damage >= 100) break;
  }
}

/**
 * Stage a scene. `game` is the object main.js builds: { aircraft, missions,
 * world }. Returns the screen to show.
 */
export function stageShot(name, game) {
  const { aircraft, missions, world } = game;
  if (name === 'takeoff') {
    missions.start(missionById('mail'), 0);
    const strip = stripById('senja');
    aircraft.reset(strip);
    aircraft.state.throttle = 0.95;
    // Roll east down Senja Field, rotate and lift off.
    flyFor(aircraft, 4.6, { x: strip.x + 900, z: strip.z, y: strip.elevation + 4 }, 36);
    return { screen: 'play', note: 'takeoff roll from Senja Field' };
  }
  if (name === 'beacon') {
    missions.start(missionById('beacon'), 0);
    world.setRingPassed(0);
    world.setRingPassed(1);
    missions.setRingsPassed(2);
    const ring = BEACONS[2];
    aircraft.reset(stripById('senja'));
    aircraft.state.onGround = false;
    aircraft.state.airborne = true;
    // V2: start ON the route axis into ring 3 (from ring 2), heading straight
    // at its centre, so the plane flies wings-level through the ring instead
    // of banking hard across the frame. The ring frames the plane, sun ahead.
    const prev = BEACONS[1];
    const axisX = ring.x - prev.x;
    const axisZ = ring.z - prev.z;
    const axisLen = Math.hypot(axisX, axisZ);
    const dirX = axisX / axisLen;
    const dirZ = axisZ / axisLen;
    aircraft.state.pos.set(ring.x - dirX * 190, ring.y + 4, ring.z - dirZ * 190);
    aircraft.state.heading = Math.atan2(dirX, -dirZ);
    aircraft.state.speed = 52;
    aircraft.state.throttle = 0.72;
    flyFor(aircraft, 3.0, { x: ring.x, y: ring.y, z: ring.z }, 52);
    const d = Math.hypot(
      aircraft.state.pos.x - ring.x,
      aircraft.state.pos.y - ring.y,
      aircraft.state.pos.z - ring.z,
    );
    if (d < 120) {
      world.setRingPassed(2);
      missions.setRingsPassed(3);
    }
    return { screen: 'play', note: 'threading beacon 3' };
  }
  if (name === 'landing') {
    missions.start(missionById('mail'), 0);
    const strip = stripById('api');
    aircraft.reset(stripById('senja'));
    aircraft.state.onGround = false;
    aircraft.state.airborne = true;
    // Api Strip faces west (270 deg): approach from the east, on the glide.
    // V2: start higher (+70) so the frozen frame shows more sky, the lit
    // strip and the palms instead of a wall of dark volcano flank.
    aircraft.state.pos.set(strip.x + 500, strip.elevation + 70, strip.z);
    aircraft.state.heading = (strip.headingDeg * Math.PI) / 180;
    aircraft.state.speed = 44;
    aircraft.state.throttle = 0.4;
    flyFor(aircraft, 5.5, { x: strip.x, y: strip.elevation + 2.4, z: strip.z, glide: true }, 40);
    return { screen: 'play', note: 'final approach to Api Strip' };
  }
  // cover: cruise over the dusk sea toward the next beacon, ring ahead.
  // V2: fly longer so the plane closes to ~130 m of ring 2 — the ring grows
  // big in the frame with the low sun burning right behind it, and the
  // closeup chase camera makes the plane read large instead of a speck.
  missions.start(missionById('beacon'), 0);
  world.setRingPassed(0);
  missions.setRingsPassed(1);
  const ring = BEACONS[1];
  aircraft.reset(stripById('senja'));
  aircraft.state.onGround = false;
  aircraft.state.airborne = true;
  aircraft.state.pos.set(-560, 175, -520);
  aircraft.state.heading = Math.atan2(ring.x - aircraft.state.pos.x, -(ring.z - aircraft.state.pos.z));
  aircraft.state.speed = 52;
  aircraft.state.throttle = 0.72;
  flyFor(aircraft, 4.6, { x: ring.x, y: ring.y, z: ring.z }, 52);
  return { screen: 'play', note: 'cover: cruise toward beacon 2' };
}
