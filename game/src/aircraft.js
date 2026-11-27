// aircraft.js — the "Cenderawasih" twin-prop mail plane: the model built from
// primitives, and the flight model that makes throttle, bank, stall, fuel and
// damage matter. Units: metres, seconds, radians.

// three.min.js is loaded by index.html as a classic script and sets window.THREE.
const THREE = window.THREE;
import { FLIGHT, STRIPS } from './config.js';
import { apronAt, stripAt, stripOffset, terrainHeight } from './world.js';

function liveryTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#f2e3c6';
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = '#e86a2c';
  ctx.fillRect(0, 78, 512, 50);
  ctx.fillStyle = '#2a1e52';
  ctx.font = 'bold 44px sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('SENJA AIR', 24, 40);
  ctx.font = 'bold 30px sans-serif';
  ctx.fillStyle = '#f2e3c6';
  ctx.fillText('SENJA-7', 330, 104);
  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 4;
  return texture;
}

// Wing-top marking: big "SENJA AIR" lettering on the upper wing, readable
// from the chase camera behind and above the plane — the V2 screenshot hook.
// (BoxGeometry +y face maps canvas-x onto the wing span, so the text is
// drawn horizontally as usual; a 90° rotation was tried and smeared it.)
function wingTopTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#f2e3c6';
  ctx.fillRect(0, 0, 1024, 160);
  ctx.fillStyle = '#e86a2c';
  ctx.fillRect(0, 118, 1024, 42);
  ctx.fillStyle = '#2a1e52';
  ctx.font = 'bold 96px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SENJA AIR', 512, 62);
  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 4;
  return texture;
}

/** Build the plane mesh. Returns { group, propLeft, propRight, smoke }. */
export function buildPlaneMesh() {
  const group = new THREE.Group();
  const cream = new THREE.MeshLambertMaterial({ color: 0xf2e3c6 });
  const orange = new THREE.MeshLambertMaterial({ color: 0xe86a2c });
  const dark = new THREE.MeshLambertMaterial({ color: 0x2a1e52 });
  const glass = new THREE.MeshPhongMaterial({ color: 0x1a2a4a, shininess: 120, specular: 0x99bbff });

  const fuselage = new THREE.Mesh(
    new THREE.CylinderGeometry(1.5, 1.1, 9.5, 12),
    new THREE.MeshLambertMaterial({ map: liveryTexture() }),
  );
  fuselage.rotation.x = Math.PI / 2;
  group.add(fuselage);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(1.5, 2.2, 12), orange);
  nose.rotation.x = -Math.PI / 2;
  nose.position.z = -5.8;
  group.add(nose);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.1, 3.4), glass);
  cabin.position.set(0, 1.1, -1.2);
  group.add(cabin);

  const wing = new THREE.Mesh(
    new THREE.BoxGeometry(17, 0.35, 2.6),
    // Box material order: +x, -x, +y (top), -y, +z, -z — the top face
    // carries the wing-top "SENJA AIR" marking.
    [cream, cream, new THREE.MeshLambertMaterial({ map: wingTopTexture() }), cream, cream, cream],
  );
  wing.position.set(0, -0.15, -0.6);
  group.add(wing);
  const wingTipL = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.5, 2.6), orange);
  wingTipL.position.set(-8.3, -0.15, -0.6);
  group.add(wingTipL);
  const wingTipR = wingTipL.clone();
  wingTipR.position.x = 8.3;
  group.add(wingTipR);

  const tailH = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.3, 1.8), cream);
  tailH.position.set(0, 0.5, 4.4);
  group.add(tailH);
  const tailV = new THREE.Mesh(new THREE.BoxGeometry(0.3, 3.2, 2.2), orange);
  tailV.position.set(0, 1.6, 4.4);
  group.add(tailV);

  // Twin engine nacelles with spinning props.
  const props = [];
  for (const side of [-1, 1]) {
    const nacelle = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 2.6, 10), dark);
    nacelle.rotation.x = Math.PI / 2;
    nacelle.position.set(side * 3.4, -0.2, -1.4);
    group.add(nacelle);
    const prop = new THREE.Group();
    const bladeMat = new THREE.MeshBasicMaterial({ color: 0x222222, transparent: true, opacity: 0.75, side: THREE.DoubleSide });
    for (let b = 0; b < 2; b += 1) {
      const blade = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 4.6), bladeMat);
      blade.rotation.z = (b * Math.PI) / 2;
      prop.add(blade);
    }
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(2.3, 24),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.07, side: THREE.DoubleSide }),
    );
    prop.add(disc);
    prop.position.set(side * 3.4, -0.2, -2.9);
    group.add(prop);
    props.push(prop);
  }

  // Fixed gear: three small wheels.
  const wheelGeo = new THREE.CylinderGeometry(0.55, 0.55, 0.4, 10);
  const wheelMat = new THREE.MeshLambertMaterial({ color: 0x1a1a1a });
  for (const [x, z] of [[-1.4, -1.0], [1.4, -1.0], [0, 3.6]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.4, 6), dark);
    leg.position.set(x, -1.6, z);
    group.add(leg);
    const wheel = new THREE.Mesh(wheelGeo, wheelMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(x, -2.3, z);
    group.add(wheel);
  }

  // Exhaust smoke puffs (shown when the engine is stressed or damaged).
  const smoke = [];
  const smokeGeo = new THREE.SphereGeometry(0.9, 8, 6);
  const smokeMat = new THREE.MeshBasicMaterial({ color: 0x555560, transparent: true, opacity: 0.55 });
  for (let i = 0; i < 10; i += 1) {
    const puff = new THREE.Mesh(smokeGeo, smokeMat.clone());
    puff.visible = false;
    group.add(puff);
    smoke.push(puff);
  }

  return { group, propLeft: props[0], propRight: props[1], smoke };
}

// ---------------------------------------------------------------- flight model
export function createAircraft(startStrip) {
  const mesh = buildPlaneMesh();
  const state = {
    pos: new THREE.Vector3(startStrip.x, startStrip.elevation + 2.4, startStrip.z),
    heading: (startStrip.headingDeg * Math.PI) / 180,
    pitch: 0,
    roll: 0,
    speed: 0,
    verticalSpeed: 0,
    throttle: 0,
    flaps: false,
    onGround: true,
    fuel: FLIGHT.fuelCapacity,
    damage: 0,
    engineStress: 0,
    stalled: false,
    overspeed: false,
    airborne: false,
    time: 0,
  };
  const events = { landed: null, crashed: null, bounced: false, rough: false };

  function forwardVector() {
    return new THREE.Vector3(
      Math.sin(state.heading) * Math.cos(state.pitch),
      Math.sin(state.pitch),
      -Math.cos(state.heading) * Math.cos(state.pitch),
    );
  }

  function reset(strip) {
    state.pos.set(strip.x, strip.elevation + 2.4, strip.z);
    state.heading = (strip.headingDeg * Math.PI) / 180;
    state.pitch = 0;
    state.roll = 0;
    state.speed = 0;
    state.verticalSpeed = 0;
    state.throttle = 0;
    state.flaps = false;
    state.onGround = true;
    state.fuel = FLIGHT.fuelCapacity;
    state.damage = 0;
    state.engineStress = 0;
    state.stalled = false;
    state.overspeed = false;
    state.airborne = false;
    state.time = 0;
    events.landed = null;
    events.crashed = null;
    events.bounced = false;
    events.rough = false;
  }

  function step(dt, input, time) {
    state.time = time;
    events.landed = null;
    events.crashed = null;
    events.bounced = false;
    events.rough = false;

    const damageFactor = 1 - state.damage * 0.006; // damage saps power and authority
    const maxThrottle = state.fuel <= 0 ? 0 : Math.min(1, damageFactor + 0.25);

    // Throttle: W/S, clamped; flaps: Space toggles (handled by caller as held).
    state.throttle = Math.max(0, Math.min(maxThrottle, state.throttle + input.throttle * dt * 0.55));
    state.flaps = input.flaps;

    // Dusk gusts: slow swell plus a faster chop, stronger near the volcano.
    const gust = Math.sin(time * 0.31) * 0.7 + Math.sin(time * 1.13 + 2.0) * 0.5;
    const gustSide = Math.sin(time * 0.47 + 1.0) * FLIGHT.gustStrength;

    if (state.onGround) {
      const ground = terrainHeight(state.pos.x, state.pos.z);
      if (ground <= 1) {
        // Rolled (or taxied) into the sea: the flight ends.
        events.crashed = { reason: 'ditched in the sea', strip: null };
        state.damage = 100;
      }
      const accel = state.throttle * FLIGHT.accel * damageFactor - state.speed * 0.08 - 1.5 - (state.flaps ? 1.2 : 0);
      state.speed = Math.max(0, state.speed + accel * dt);
      // Ground steering: the rudder only bites with speed.
      state.heading += input.bank * Math.min(1, state.speed / 40) * 0.6 * dt;
      if (state.speed > FLIGHT.rotateSpeed && input.pitch > 0) {
        state.onGround = false;
        state.airborne = true;
        state.pitch = 0.12;
      }
      state.pos.addScaledVector(forwardVector(), state.speed * dt);
      state.pos.y = terrainHeight(state.pos.x, state.pos.z) + 2.4;
      state.verticalSpeed = 0;
    } else {
      // Air: pitch and roll answer the stick, softer when slow or damaged.
      const authority = Math.min(1, state.speed / 40) * damageFactor;
      state.roll = Math.max(-FLIGHT.maxRoll, Math.min(FLIGHT.maxRoll, state.roll + input.bank * FLIGHT.rollRate * authority * dt));
      state.roll *= Math.pow(0.35, dt); // the plane settles level hands-off
      state.pitch = Math.max(-FLIGHT.maxPitch, Math.min(FLIGHT.maxPitch, state.pitch + input.pitch * FLIGHT.pitchRate * authority * dt));
      state.pitch *= Math.pow(0.6, dt);

      // Turn: bank turns the heading; a hard bank bleeds speed.
      const turnRate = (9.81 * Math.tan(state.roll)) / Math.max(state.speed, 12);
      state.heading += turnRate * dt;
      state.heading += (gustSide * 0.0004) * dt;

      // Speed: throttle pulls toward cruise, climb and drag pull back.
      const targetSpeed = state.throttle * FLIGHT.cruiseSpeed * (1 + 0.35 * state.throttle);
      let accel = (targetSpeed - state.speed) * 0.25;
      accel -= state.verticalSpeed * FLIGHT.climbBleed * 0.4;
      accel -= Math.abs(state.roll) * FLIGHT.bankBleed * state.speed * 0.02;
      if (state.flaps) accel -= FLIGHT.flapDrag * 0.12;
      state.speed = Math.max(0, state.speed + accel * dt);

      // Lift: below stall speed the wing gives up and the plane sinks.
      state.stalled = state.speed < FLIGHT.stallSpeed;
      const climbRate = state.stalled
        ? -6 - (FLIGHT.stallSpeed - state.speed) * 0.35
        : state.speed * Math.sin(state.pitch) - (state.flaps ? 1.2 : 0);
      state.verticalSpeed = climbRate + gust * 0.4;
      state.pos.addScaledVector(forwardVector(), state.speed * dt);
      state.pos.y += state.verticalSpeed * dt;

      // Fuel: throttle-squared burn; overspeed drinks it.
      let burn = FLIGHT.fuelBurnCruise * (0.25 + state.throttle * state.throttle * FLIGHT.fuelBurnFull);
      state.overspeed = state.speed > FLIGHT.maxSpeed;
      if (state.overspeed) {
        burn *= FLIGHT.fuelBurnOverspeed;
        state.engineStress += dt;
        state.damage = Math.min(100, state.damage + FLIGHT.damageOverspeed * dt);
      } else {
        state.engineStress = Math.max(0, state.engineStress - dt * 0.5);
      }
      state.fuel = Math.max(0, state.fuel - burn * dt);

      // Ground contact.
      const ground = terrainHeight(state.pos.x, state.pos.z);
      if (state.pos.y <= ground + 2.4) {
        const strip = stripAt(state.pos.x, state.pos.z);
        const sink = -state.verticalSpeed;
        const onStrip = strip !== null;
        const gentle = sink <= FLIGHT.landingMaxSink && state.speed <= FLIGHT.landingMaxSpeed && Math.abs(state.roll) < 0.35;
        if (onStrip && gentle) {
          state.onGround = true;
          state.pos.y = ground + 2.4;
          state.pitch = 0;
          state.roll *= 0.4;
          state.verticalSpeed = 0;
          events.landed = { strip, sink, speed: state.speed, offset: stripOffset(strip, state.pos.x, state.pos.z) };
        } else if (onStrip && sink <= FLIGHT.landingMaxSink * 2.2 && state.speed <= FLIGHT.landingMaxSpeed * 1.3) {
          // Hard touchdown: bounce, take damage, stay flying low.
          state.damage = Math.min(100, state.damage + FLIGHT.damageHardLanding);
          state.verticalSpeed = 3.5;
          state.pos.y = ground + 6;
          state.speed *= 0.82;
          events.bounced = true;
        } else if (!onStrip && gentle && apronAt(state.pos.x, state.pos.z)) {
          // Gentle touchdown on the flat grass beside a strip: a rough
          // landing, not a crash. The plane is rattled but flyable, and
          // the sortie stays open — take off and try the strip itself.
          state.onGround = true;
          state.pos.y = ground + 2.4;
          state.pitch = 0;
          state.roll *= 0.4;
          state.verticalSpeed = 0;
          state.damage = Math.min(100, state.damage + 12);
          events.rough = true;
        } else {
          // Terrain, water or a strip struck too hard: the flight ends.
          events.crashed = {
            reason: ground <= 1 ? 'ditched in the sea' : onStrip ? 'struck the strip too hard' : 'flew into the island',
            strip,
          };
          state.damage = 100;
        }
      }
    }

    if (state.damage >= 100 && !events.crashed) {
      events.crashed = { reason: 'the engine gave up', strip: null };
    }

    // Keep the plane inside the world.
    const half = 2050;
    state.pos.x = Math.max(-half, Math.min(half, state.pos.x));
    state.pos.z = Math.max(-half, Math.min(half, state.pos.z));
    if (state.pos.y > 900) state.pos.y = 900;

    // Sync the mesh. Note the minus: three.js rotateY turns -z toward -x as the
    // angle grows, while the flight model's heading turns it toward +x.
    mesh.group.position.copy(state.pos);
    mesh.group.rotation.set(0, 0, 0);
    mesh.group.rotateY(-state.heading);
    mesh.group.rotateX(state.pitch);
    mesh.group.rotateZ(-state.roll);
    const propSpeed = 4 + state.throttle * 42;
    mesh.propLeft.rotation.z += propSpeed * dt;
    mesh.propRight.rotation.z += propSpeed * dt;

    // Smoke when damaged or stressed.
    const smoking = state.damage > 35 || state.engineStress > 1.5;
    mesh.smoke.forEach((puff, i) => {
      puff.visible = smoking && state.time * 3 + i < 30;
      if (puff.visible) {
        const t = ((state.time * 2 + i * 0.7) % 3) / 3;
        puff.position.set(-1.5 + Math.sin(i * 2.1) * 0.5, 0.5 + t * 3, 4.5 + t * 6);
        puff.scale.setScalar(0.6 + t * 2.2);
        puff.material.opacity = 0.55 * (1 - t);
      }
    });

    return events;
  }

  return { mesh, state, reset, step, forwardVector };
}
