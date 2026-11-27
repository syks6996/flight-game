// main.js — boot and the one loop. Screens: title, play, paused, done.
// Fixed 1/60 s steps, a chase camera, HUD, missions, sound and the ?shot=
// screenshot mode (stage the scene, paint twice, raise window.__shotReady).

// three.min.js is loaded by index.html as a classic script and sets window.THREE.
const THREE = window.THREE;
import { MISSIONS, STEP, STRIPS } from './config.js';
import { createWorld } from './world.js';
import { createAircraft } from './aircraft.js';
import { createInput, ACTION_CONFIRM, ACTION_DROP, ACTION_MISSION_1, ACTION_MISSION_2, ACTION_MISSION_3, ACTION_PAUSE, ACTION_RESET } from './input.js';
import { createHud } from './hud.js';
import { createMissions } from './missions.js';
import { createAudio } from './audio.js';
import { createCamera } from './camera.js';
import { stageShot, autopilotInput } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');

const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setClearColor(0x1b1440, 1);
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x7a4a72, 500, 3600);
const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.5, 9000);

const world = createWorld(scene);
const aircraft = createAircraft(STRIPS[0]);
scene.add(aircraft.mesh.group);
const chase = createCamera(camera);
const missions = createMissions(world);
const hud = createHud(document.body);
const audio = createAudio();
const input = createInput(canvas, () => audio.start());

let screen = 'title';
let missionIndex = 0;
let bestScore = 0;
let elapsed = 0;
let shotFrozen = false;
// Test hook only: when set, the loop steers with the shot autopilot instead
// of the keyboard (used by the headless play-test to fly a real landing).
let autoTarget = null;
let autoSpeed = 45;

function currentMission() {
  return MISSIONS[missionIndex];
}

function startMission(index, now) {
  missionIndex = index;
  aircraft.reset(STRIPS.find((s) => s.id === currentMission().from));
  missions.start(currentMission(), now);
  chase.snap(aircraft.state.pos, aircraft.state.heading, 0);
  hud.setMission(currentMission());
  hud.setMissionProgress(missions.progressText());
  hud.setScore('SCORE 0');
  hud.showPlay();
  hud.showBanner(`${currentMission().name} — ${currentMission().brief}`, 5);
  screen = 'play';
}

function endFlight(heading, text, scoreText) {
  screen = 'done';
  hud.showEnd(heading, text, scoreText);
  hud.setTitleBest(bestScore > 0 ? `Best score this visit: ${bestScore}` : '');
}

function onMissionEvent(kind, detail) {
  if (kind === 'ring') {
    hud.showBanner(`Beacon ${detail.ringsPassed}/${detail.total} — nice flying!`);
    hud.setMissionProgress(missions.progressText());
    audio.ring();
  } else if (kind === 'drop-ok') {
    hud.showBanner('Crate on target! Now bring her home to Senja Field.');
    hud.setMissionProgress(missions.progressText());
    audio.drop();
  } else if (kind === 'drop-miss') {
    hud.showBanner(`Crate missed the zone (${detail.dist} m out, ${detail.alt} m up). One crate only — fly home and try again next sortie.`);
    audio.drop();
  } else if (kind === 'complete') {
    audio.complete();
    const score = detail.score;
    bestScore = Math.max(bestScore, score);
    hud.setScore(`SCORE ${score}`);
    endFlight(
      'MISSION COMPLETE',
      `${currentMission().short} flown. Landing quality ${detail.landingQuality}/500.`,
      `Score ${score} · Best ${bestScore}`,
    );
  } else if (kind === 'wrong-strip') {
    const score = detail.score;
    bestScore = Math.max(bestScore, score);
    endFlight(
      'WRONG STRIP',
      `You landed at ${detail.strip}, but the parcels were for ${detail.target}.`,
      `Score ${score} · Best ${bestScore}`,
    );
  } else if (kind === 'landed-early') {
    hud.showBanner(detail.ringsLeft > 0
      ? `Landed early — ${detail.ringsLeft} beacon${detail.ringsLeft > 1 ? 's' : ''} still unflown. Take off and finish the route.`
      : 'Landed early — the crate never reached the hiker. Take off and try the drop again.');
    audio.land();
  }
}

function handleActions() {
  const actions = input.takeActions();
  if (actions & ACTION_MISSION_1) { if (screen === 'title' || screen === 'done') startMission(0, elapsed); }
  if (actions & ACTION_MISSION_2) { if (screen === 'title' || screen === 'done') startMission(1, elapsed); }
  if (actions & ACTION_MISSION_3) { if (screen === 'title' || screen === 'done') startMission(2, elapsed); }
  if (actions & ACTION_CONFIRM) {
    if (screen === 'title') startMission(missionIndex, elapsed);
    else if (screen === 'done') startMission(missionIndex, elapsed);
  }
  if (actions & ACTION_PAUSE) {
    if (screen === 'play') { screen = 'paused'; hud.showBanner('Paused — P to resume', 999); }
    else if (screen === 'paused') { screen = 'play'; hud.showBanner('Flying', 1); }
  }
  if (actions & ACTION_RESET) {
    if (screen === 'play' || screen === 'paused' || screen === 'done') startMission(missionIndex, elapsed);
  }
  if (actions & ACTION_DROP) {
    if (screen === 'play') missions.tryDrop(aircraft, onMissionEvent);
  }
}

// Mission buttons on the title overlay.
hud.missionButtons.forEach((button, i) => {
  button.addEventListener('click', () => {
    audio.start();
    startMission(i, elapsed);
  });
});

function stepWorld(dt) {
  elapsed += dt;
  const flightInput = autoTarget ? autopilotInput(aircraft, autoTarget, autoSpeed) : input.flight();
  const events = aircraft.step(dt, flightInput, elapsed);
  missions.update(dt, aircraft, elapsed, onMissionEvent);
  if (events.landed) {
    audio.land();
    const result = missions.onLanded(events.landed, aircraft, onMissionEvent);
    if (result && result.completed) {
      // onMissionEvent('complete') already ended the flight.
    } else if (missions.stage === 'flying') {
      hud.setMissionProgress(missions.progressText());
    }
  }
  if (events.bounced) {
    hud.showBanner('Hard touchdown! The plane bounced — ease her down slower next time.');
    audio.land();
  }
  if (events.rough) {
    hud.showBanner('Rough landing on the grass beside the strip — she is rattled but flyable. Take off and put her on the strip itself.');
    audio.land();
  }
  if (events.crashed) {
    audio.crash();
    const score = missions.onCrashed(aircraft, events.crashed.reason);
    bestScore = Math.max(bestScore, score);
    endFlight('CRASHED', `Senja-7 ${events.crashed.reason}. The mail is soaked, the plane is scrap.`, `Score ${score} · Best ${bestScore}`);
  }
  if (aircraft.state.fuel <= 0 && aircraft.state.onGround && screen === 'play' && missions.stage === 'flying') {
    hud.setWarning('OUT OF FUEL — refuel only happens on the ground at a strip. This sortie is over.');
  } else {
    hud.setWarning(
      aircraft.state.stalled ? 'STALL!' : aircraft.state.overspeed ? 'OVERSPEED!' : '',
    );
  }
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - last) / 1000, MAX_FRAME);
  last = now;
  handleActions();
  if (screen === 'play') {
    let acc = dt;
    while (acc >= STEP) {
      stepWorld(STEP);
      acc -= STEP;
      if (screen !== 'play') break;
    }
  }
  world.update(dt, elapsed);
  const s = aircraft.state;
  chase.update(dt, s.pos, s.heading, s.pitch, s.roll, s.speed, input.mouseLook());
  renderer.render(scene, camera);
  if (screen === 'play' || screen === 'paused' || screen === 'done') {
    hud.update(s, missions, dt);
    hud.setMissionProgress(missions.progressText(s.pos));
    hud.setScore(`SCORE ${missions.scoreFlight(aircraft, missions.stage === 'done')}`);
  }
  audio.update(s);
}

let last = performance.now();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Test / screenshot hook: live state for the play-test driver.
window.__senja = {
  get screen() { return screen; },
  get mission() { return missions.mission.id; },
  get missionStage() { return missions.stage; },
  get rings() { return missions.ringsPassed; },
  get dropOk() { return missions.dropOk; },
  get elapsed() { return elapsed; },
  get best() { return bestScore; },
  plane() {
    const s = aircraft.state;
    return {
      x: s.pos.x, y: s.pos.y, z: s.pos.z,
      heading: s.heading, pitch: s.pitch, roll: s.roll,
      speed: s.speed, throttle: s.throttle, fuel: s.fuel,
      damage: s.damage, onGround: s.onGround, stalled: s.stalled,
    };
  },
  startMission(i) { startMission(i, elapsed); },
  flyTo(x, y, z, speed, glide, pathDir) {
    if (x === null) { autoTarget = null; return; }
    autoTarget = { x, y, z, glide: Boolean(glide), pathDir: pathDir ?? null };
    autoSpeed = speed ?? 45;
  },
  key(code, down) {
    window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, bubbles: true }));
  },
};

if (shot) {
  // Screenshot mode: stage the scene, paint it, freeze, signal ready.
  // Pull the chase camera in close so the plane reads big in the frame.
  chase.setCloseup(true);
  const staged = stageShot(shot, { aircraft, missions, world });
  screen = staged.screen;
  hud.showPlay();
  hud.setMission(missions.mission);
  hud.setMissionProgress(missions.progressText(aircraft.state.pos));
  hud.setScore('SCORE 0');
  chase.snap(aircraft.state.pos, aircraft.state.heading, 0);
  chase.update(0.016, aircraft.state.pos, aircraft.state.heading, aircraft.state.pitch, aircraft.state.roll, aircraft.state.speed, null);
  world.update(0.016, 1);
  hud.update(aircraft.state, missions, 0.016);
  let painted = 0;
  (function paint() {
    renderer.render(scene, camera);
    painted += 1;
    if (painted < 3) requestAnimationFrame(paint);
    else {
      shotFrozen = true;
      window.__shotReady = true;
    }
  })();
  void shotFrozen;
} else {
  hud.showTitle();
  hud.setTitleBest('');
  requestAnimationFrame(frame);
}
