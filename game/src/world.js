// world.js — the Kepulauan Senja: dusk sky, sea, islands, strips, palms,
// volcano, clouds and beacon rings. Owns terrainHeight(x, z), the one source
// of truth the flight model and the mesh both use.

// three.min.js is loaded by index.html as a classic script and sets window.THREE.
const THREE = window.THREE;
import { BEACONS, BEACON_RADIUS, DROP_ZONE, ISLANDS, STRIPS, WORLD } from './config.js';

// ---------------------------------------------------------------- terrain
function gauss(x, z, cx, cz, radius, height) {
  const dx = (x - cx) / radius;
  const dz = (z - cz) / radius;
  const d2 = dx * dx + dz * dz;
  if (d2 > 9) return 0;
  return height * Math.exp(-d2 * 1.6);
}

function stripLocal(strip, x, z) {
  const heading = (strip.headingDeg * Math.PI) / 180;
  const dx = x - strip.x;
  const dz = z - strip.z;
  // Along-strip axis: heading 0 = north (-z), 90 = east (+x).
  const along = dx * Math.sin(heading) - dz * Math.cos(heading);
  const across = dx * Math.cos(heading) + dz * Math.sin(heading);
  return { along, across };
}

/** Ground height in metres at (x, z). Sea is 0; strips are flat plateaus. */
export function terrainHeight(x, z) {
  let h = 0;
  for (const island of ISLANDS) h += gauss(x, z, island.x, island.z, island.radius, island.height);
  // Volcano crater: a dip at the top of Pulau Api.
  const api = ISLANDS[1];
  const crater = gauss(x, z, api.x, api.z, 130, 55);
  h -= crater;
  for (const strip of STRIPS) {
    const { along, across } = stripLocal(strip, x, z);
    // A wide flat mesa along the strip axis: the approach corridor stays
    // near strip elevation instead of climbing the island's flank. The bowl
    // is wide across the strip too, so a low turn after takeoff clears it.
    const halfL = strip.length / 2 + 300;
    const halfW = strip.width / 2 + 200;
    if (Math.abs(along) < halfL && Math.abs(across) < halfW) {
      const edge = Math.max(Math.abs(along) / halfL, Math.abs(across) / halfW);
      const blend = Math.max(0, Math.min(1, (edge - 0.55) / 0.45));
      const flat = strip.elevation;
      h = flat * (1 - blend) + h * blend;
    }
  }
  return Math.max(h, -6);
}

/** The strip whose rectangle contains (x, z), or null. */
export function stripAt(x, z) {
  for (const strip of STRIPS) {
    const { along, across } = stripLocal(strip, x, z);
    if (Math.abs(along) <= strip.length / 2 && Math.abs(across) <= strip.width / 2) return strip;
  }
  return null;
}

/** The strip whose apron (flat grass just beside it) contains (x, z). */
export function apronAt(x, z) {
  for (const strip of STRIPS) {
    const { along, across } = stripLocal(strip, x, z);
    if (Math.abs(along) <= strip.length / 2 + 60 && Math.abs(across) <= strip.width / 2 + 30) return strip;
  }
  return null;
}

/** Distance across the strip centreline, for landing-quality scoring. */
export function stripOffset(strip, x, z) {
  return stripLocal(strip, x, z).across;
}

// ---------------------------------------------------------------- helpers
function canvasTexture(size, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  draw(canvas.getContext('2d'), size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 4;
  return texture;
}

function terrainColor(h, x, z) {
  // Sand ring, jungle green, rock, dark volcanic ash near Pulau Api.
  const api = ISLANDS[1];
  const dApi = Math.hypot(x - api.x, z - api.z);
  if (h < 4) return [0.85, 0.75, 0.55];
  if (h < 10) return [0.68, 0.62, 0.38];
  if (dApi < 420 && h > 60) return [0.32, 0.27, 0.28];
  if (h > 120) return [0.52, 0.48, 0.46];
  if (h > 55) return [0.22, 0.42, 0.22];
  return [0.2, 0.48, 0.22];
}

// ---------------------------------------------------------------- build
export function createWorld(scene) {
  const group = new THREE.Group();
  scene.add(group);

  // Dusk sky dome: orange horizon, purple mid, deep blue top.
  const skyGeo = new THREE.SphereGeometry(5200, 24, 16);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new THREE.Color(0x1b1440) },
      mid: { value: new THREE.Color(0x7b4a8f) },
      low: { value: new THREE.Color(0xff6a26) },
    },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vP; uniform vec3 top; uniform vec3 mid; uniform vec3 low;
      void main(){ float t = clamp(normalize(vP).y, -0.05, 1.0);
      vec3 c = t < 0.18 ? mix(low, mid, t / 0.18) : mix(mid, top, (t - 0.18) / 0.82);
      gl_FragColor = vec4(c, 1.0); }`,
  });
  group.add(new THREE.Mesh(skyGeo, skyMat));

  // Low sun: a glowing disc and a halo sprite, low over the sea to the
  // east-south-east, ahead of the mail routes so it reads in the chase view.
  // V2: the disc is half as big again and the halo wider — the sun is the
  // visual anchor of the dusk, not a pale coin lost behind a cloud.
  const sun = new THREE.Mesh(
    new THREE.CircleGeometry(230, 32),
    new THREE.MeshBasicMaterial({ color: 0xffd9a0, fog: false }),
  );
  sun.position.set(3800, 300, 2400);
  sun.lookAt(0, 300, 0);
  group.add(sun);
  const haloTex = canvasTexture(256, (ctx, s) => {
    const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(255, 190, 110, 0.85)');
    g.addColorStop(0.4, 'rgba(255, 130, 70, 0.35)');
    g.addColorStop(1, 'rgba(255, 110, 60, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  });
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, fog: false, depthWrite: false, transparent: true }));
  halo.position.copy(sun.position);
  halo.scale.set(2200, 2200, 1);
  group.add(halo);

  // Sun road: a warm additive glint path on the sea, running from the
  // island chain toward the low sun — the dusk light reads on the water too.
  const roadGeo = new THREE.PlaneGeometry(340, 2600);
  roadGeo.rotateX(-Math.PI / 2);
  const road = new THREE.Mesh(roadGeo, new THREE.MeshBasicMaterial({
    color: 0xff8a3d, transparent: true, opacity: 0.16,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  road.rotation.y = 1.01; // along the sun azimuth (0.845, 0.534)
  road.position.set(1500, 0.8, 950);
  group.add(road);

  // Sea: dark purple water with a warm sun glint.
  const sea = new THREE.Mesh(
    new THREE.PlaneGeometry(WORLD.size * 3, WORLD.size * 3, 1, 1),
    new THREE.MeshPhongMaterial({ color: 0x241a4d, specular: 0xcc7744, shininess: 60 }),
  );
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = WORLD.seaLevel;
  group.add(sea);

  // Terrain: one displaced plane, vertex-coloured by height and island.
  const segments = 150;
  const terrainGeo = new THREE.PlaneGeometry(WORLD.size, WORLD.size, segments, segments);
  terrainGeo.rotateX(-Math.PI / 2);
  const pos = terrainGeo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = terrainHeight(x, z);
    pos.setY(i, h);
    const [r, g, b] = terrainColor(h, x, z);
    const shade = 0.92 + 0.08 * Math.sin(x * 0.05 + z * 0.043);
    colors[i * 3] = r * shade;
    colors[i * 3 + 1] = g * shade;
    colors[i * 3 + 2] = b * shade;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();
  const terrain = new THREE.Mesh(
    terrainGeo,
    new THREE.MeshLambertMaterial({ vertexColors: true }),
  );
  group.add(terrain);

  // Lights: warm low sun + purple ambient dusk.
  const sunLight = new THREE.DirectionalLight(0xffb36b, 1.5);
  sunLight.position.set(1800, 420, 1200);
  scene.add(sunLight);
  scene.add(new THREE.AmbientLight(0x8a5fa8, 1.25));
  const hemi = new THREE.HemisphereLight(0x9a6bb0, 0x2a1e3a, 0.7);
  scene.add(hemi);

  // Strips: sandy dirt pads with a warm centreline and amber edge lights.
  const stripMeshes = [];
  for (const strip of STRIPS) {
    const heading = (strip.headingDeg * Math.PI) / 180;
    // Bake the flat orientation into the geometry, then yaw about world Y:
    // rotation.y = PI/2 - heading maps the long axis onto the strip direction
    // (sin h, 0, -cos h). (Euler XYZ on the mesh does not do this.)
    const padGeo = new THREE.PlaneGeometry(strip.length, strip.width);
    padGeo.rotateX(-Math.PI / 2);
    const pad = new THREE.Mesh(padGeo, new THREE.MeshLambertMaterial({ color: 0xc9a06a }));
    pad.rotation.y = Math.PI / 2 - heading;
    pad.position.set(strip.x, strip.elevation + 0.6, strip.z);
    group.add(pad);
    const lineGeo = new THREE.PlaneGeometry(strip.length * 0.92, 1.6);
    lineGeo.rotateX(-Math.PI / 2);
    const line = new THREE.Mesh(lineGeo, new THREE.MeshBasicMaterial({ color: 0xffd9a0 }));
    line.rotation.y = Math.PI / 2 - heading;
    line.position.set(strip.x, strip.elevation + 0.8, strip.z);
    group.add(line);
    // Edge lights: small glowing amber spheres down both sides.
    const lightGeo = new THREE.SphereGeometry(1.4, 8, 6);
    const lightMat = new THREE.MeshBasicMaterial({ color: 0xffb347 });
    for (let d = -strip.length / 2 + 10; d <= strip.length / 2; d += 42) {
      for (const side of [-1, 1]) {
        const dot = new THREE.Mesh(lightGeo, lightMat);
        const ax = Math.sin(heading) * d + Math.cos(heading) * side * (strip.width / 2 + 2);
        const az = -Math.cos(heading) * d + Math.sin(heading) * side * (strip.width / 2 + 2);
        dot.position.set(strip.x + ax, strip.elevation + 1.6, strip.z + az);
        group.add(dot);
      }
    }
    stripMeshes.push(pad);
  }

  // Palms: a trunk and three frond cones, clustered near strips and beaches.
  const palmTrunk = new THREE.CylinderGeometry(0.5, 0.8, 9, 6);
  const palmFrond = new THREE.ConeGeometry(4.2, 3.2, 6);
  const trunkMat = new THREE.MeshLambertMaterial({ color: 0x5a4028 });
  const frondMat = new THREE.MeshLambertMaterial({ color: 0x1e5c26 });
  let seed = 1234567;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  for (const strip of STRIPS) {
    for (let i = 0; i < 16; i += 1) {
      const angle = rand() * Math.PI * 2;
      const dist = strip.width / 2 + 14 + rand() * 55;
      const x = strip.x + Math.cos(angle) * dist;
      const z = strip.z + Math.sin(angle) * dist * 0.7;
      const h = terrainHeight(x, z);
      if (h < 3 || h > strip.elevation + 25) continue;
      const palm = new THREE.Group();
      const trunk = new THREE.Mesh(palmTrunk, trunkMat);
      trunk.position.y = 4.5;
      trunk.rotation.z = (rand() - 0.5) * 0.22;
      palm.add(trunk);
      for (let f = 0; f < 3; f += 1) {
        const frond = new THREE.Mesh(palmFrond, frondMat);
        frond.position.y = 9.6 + f * 0.9;
        frond.rotation.z = 0.9 + f * 0.25;
        frond.rotation.y = (f * Math.PI * 2) / 3;
        palm.add(frond);
      }
      palm.position.set(x, h, z);
      palm.rotation.y = rand() * Math.PI * 2;
      const s = 0.8 + rand() * 0.6;
      palm.scale.set(s, s, s);
      group.add(palm);
    }
  }

  // Volcano smoke: a slow grey column over Pulau Api's crater.
  const smokeTex = canvasTexture(128, (ctx, s) => {
    const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(200, 190, 200, 0.55)');
    g.addColorStop(1, 'rgba(200, 190, 200, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  });
  const smokePuffs = [];
  for (let i = 0; i < 7; i += 1) {
    const puff = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, transparent: true, opacity: 0.5, depthWrite: false }));
    puff.position.set(ISLANDS[1].x + (i - 3) * 14, 235 + i * 26, ISLANDS[1].z);
    puff.scale.set(70 + i * 22, 46 + i * 12, 1);
    group.add(puff);
    smokePuffs.push(puff);
  }

  // Dusk clouds: flattened pink ellipsoids drifting slowly.
  const cloudMat = new THREE.MeshLambertMaterial({ color: 0xd98a9e, transparent: true, opacity: 0.75 });
  const clouds = [];
  for (let i = 0; i < 14; i += 1) {
    const cloud = new THREE.Group();
    const puffs = 3 + Math.floor(rand() * 3);
    for (let p = 0; p < puffs; p += 1) {
      const ball = new THREE.Mesh(new THREE.SphereGeometry(26 + rand() * 26, 10, 8), cloudMat);
      ball.position.set(p * 34 - puffs * 17, rand() * 10, rand() * 20 - 10);
      ball.scale.y = 0.42;
      cloud.add(ball);
    }
    cloud.position.set((rand() - 0.5) * 3800, 320 + rand() * 260, (rand() - 0.5) * 3800);
    group.add(cloud);
    clouds.push(cloud);
  }

  // Beacon rings: glowing orange tori, vertical, facing the route.
  const ringGeo = new THREE.TorusGeometry(BEACON_RADIUS, 1.6, 10, 40);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xffa63d });
  const ringMatDone = new THREE.MeshBasicMaterial({ color: 0x7dff9a });
  const rings = BEACONS.map((b, i) => {
    const ring = new THREE.Mesh(ringGeo, ringMat.clone());
    ring.position.set(b.x, b.y, b.z);
    const next = BEACONS[i + 1] ?? { x: 850, z: 950 };
    ring.lookAt(next.x, b.y, next.z);
    group.add(ring);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: haloTex, color: 0xffa63d, transparent: true, opacity: 0.35, depthWrite: false,
    }));
    glow.position.copy(ring.position);
    glow.scale.set(120, 120, 1);
    group.add(glow);
    return { mesh: ring, glow, passed: false, mat: ringMat, matDone: ringMatDone };
  });

  // Supply drop zone: a pulsing amber ring on the Karang beach.
  const dropRing = new THREE.Mesh(
    new THREE.RingGeometry(DROP_ZONE.radius - 3, DROP_ZONE.radius, 40),
    new THREE.MeshBasicMaterial({ color: 0xffc44d, side: THREE.DoubleSide, transparent: true, opacity: 0.85 }),
  );
  dropRing.rotation.x = -Math.PI / 2;
  dropRing.position.set(DROP_ZONE.x, terrainHeight(DROP_ZONE.x, DROP_ZONE.z) + 1.2, DROP_ZONE.z);
  group.add(dropRing);

  // A dropped crate (hidden until the player drops one).
  const crate = new THREE.Group();
  const crateBox = new THREE.Mesh(new THREE.BoxGeometry(5, 5, 5), new THREE.MeshLambertMaterial({ color: 0xb07a3a }));
  crate.add(crateBox);
  const crateEdge = new THREE.Mesh(new THREE.BoxGeometry(5.4, 1, 5.4), new THREE.MeshLambertMaterial({ color: 0x6b4a1e }));
  crate.add(crateEdge);
  crate.visible = false;
  group.add(crate);

  return {
    group, rings, dropRing, crate, clouds, smokePuffs,
    setRingPassed(index) {
      rings[index].passed = true;
      rings[index].mesh.material = rings[index].matDone;
      rings[index].glow.material.color.set(0x7dff9a);
    },
    resetRings() {
      for (const ring of rings) {
        ring.passed = false;
        ring.mesh.material = ring.mat;
        ring.glow.material.color.set(0xffa63d);
      }
    },
    update(dt, time) {
      for (const cloud of clouds) {
        cloud.position.x += dt * 2.2;
        if (cloud.position.x > WORLD.halfSize + 300) cloud.position.x = -WORLD.halfSize - 300;
      }
      for (let i = 0; i < smokePuffs.length; i += 1) {
        smokePuffs[i].position.y += dt * 3;
        smokePuffs[i].material.opacity = 0.5 - (i * 0.05);
        if (smokePuffs[i].position.y > 420) smokePuffs[i].position.y = 235;
      }
      const pulse = 0.6 + 0.3 * Math.sin(time * 2.4);
      dropRing.material.opacity = pulse;
      for (const ring of rings) {
        if (!ring.passed) ring.mesh.rotation.z += dt * 0.25;
      }
    },
  };
}
