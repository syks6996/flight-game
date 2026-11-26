// SENJA AIR — Dusk Island Mail Run
// config.js — every tunable number in one place: flight model, world layout,
// strips, missions and scoring. Nothing here touches the DOM or three.js.

export const GAME_NAME = 'SENJA AIR';
export const GAME_SUBTITLE = 'Dusk Island Mail Run';
export const PLANE_NAME = 'Cenderawasih';
export const PLANE_CALLSIGN = 'Senja-7';

// World: metres, +x east, +z south, y up, sea level y = 0.
export const WORLD = {
  size: 4200,
  halfSize: 2100,
  seaLevel: 0,
  fogNear: 500,
  fogFar: 3600,
};

// Islands: gaussian hills. A strip flattens the hill it sits on.
export const ISLANDS = [
  { name: 'Pulau Senja', x: -950, z: -750, radius: 560, height: 95, kind: 'home' },
  { name: 'Pulau Api', x: 1050, z: -850, radius: 600, height: 210, kind: 'volcano' },
  { name: 'Pulau Palma', x: 850, z: 950, radius: 500, height: 75, kind: 'jungle' },
  { name: 'Pulau Karang', x: -850, z: 850, radius: 400, height: 62, kind: 'reef' },
  { name: 'Batu Kecil', x: 150, z: 250, radius: 170, height: 26, kind: 'islet' },
  { name: 'Batu Tengah', x: -150, z: -150, radius: 140, height: 20, kind: 'islet' },
  { name: 'Batu Barat', x: -1500, z: 150, radius: 150, height: 22, kind: 'islet' },
  { name: 'Batu Timur', x: 1600, z: 150, radius: 160, height: 24, kind: 'islet' },
];

// Short jungle airstrips. headingDeg: 0 = north (-z), 90 = east (+x).
export const STRIPS = [
  { id: 'senja', name: 'Senja Field', island: 'Pulau Senja', x: -950, z: -750, headingDeg: 90, length: 420, width: 26, elevation: 58 },
  { id: 'api', name: 'Api Strip', island: 'Pulau Api', x: 1050, z: -850, headingDeg: 270, length: 380, width: 24, elevation: 74 },
  { id: 'palma', name: 'Palma Field', island: 'Pulau Palma', x: 850, z: 950, headingDeg: 0, length: 400, width: 26, elevation: 48 },
];

// Supply drop zone on Pulau Karang (a beach clearing, no strip).
export const DROP_ZONE = { x: -850, z: 700, radius: 55, maxAlt: 120, maxSpeed: 52 };

// Beacon route: five lit rings from Senja Field across to Palma Field.
export const BEACONS = [
  { x: -620, z: -620, y: 150 },
  { x: -220, z: -380, y: 180 },
  { x: 180, z: -120, y: 200 },
  { x: 520, z: 280, y: 190 },
  { x: 760, z: 660, y: 160 },
];
export const BEACON_RADIUS = 30;

// Flight model tuning.
export const FLIGHT = {
  maxSpeed: 78, // m/s, Vne: overspeed burns fuel and stresses the engine
  cruiseSpeed: 52, // m/s at full throttle, level
  stallSpeed: 24, // m/s: below this the wing stops flying
  rotateSpeed: 30, // m/s: takeoff rotation speed on the strip
  landingMaxSpeed: 46, // m/s: faster than this on touchdown is a hard landing
  landingMaxSink: 4.5, // m/s down: harder than this on touchdown is damage
  accel: 9.0, // m/s^2 at full throttle on the ground
  climbBleed: 0.55, // speed lost per m/s of climb rate
  bankBleed: 0.35, // extra drag in a hard bank
  flapDrag: 6.0, // m/s^2 extra drag with flaps out
  rollRate: 1.9, // rad/s at full bank input
  pitchRate: 1.1, // rad/s at full pitch input
  maxRoll: 1.15, // rad, about 66 degrees
  maxPitch: 0.55, // rad
  fuelCapacity: 100, // units; a full tank is about 12 minutes of cruise
  fuelBurnCruise: 0.14, // units/s at cruise throttle
  fuelBurnOverspeed: 2.6, // multiplier above Vne
  fuelBurnFull: 1.9, // multiplier at full throttle
  damageOverspeed: 2.2, // damage units/s above Vne
  damageHardLanding: 18, // damage units per hard touchdown
  damageCrash: 100, // a terrain or water strike ends the flight
  gustStrength: 1.6, // m/s of wind shove at dusk
};

export const MISSIONS = [
  {
    id: 'mail',
    key: '1',
    name: 'MAIL RUN',
    short: 'Mail Run',
    from: 'senja',
    to: 'api',
    brief: 'Parcels loaded at Senja Field. Fly them to Api Strip and put the plane down gentle on the short strip.',
    reward: 1000,
  },
  {
    id: 'beacon',
    key: '2',
    name: 'BEACON ROUTE',
    short: 'Beacon Route',
    from: 'senja',
    to: 'palma',
    brief: 'Five beacons are lit over the dusk sea. Thread every ring in order, then land at Palma Field.',
    reward: 1200,
  },
  {
    id: 'supply',
    key: '3',
    name: 'SUPPLY DROP',
    short: 'Supply Drop',
    from: 'senja',
    to: 'senja',
    brief: 'A hiker is stranded on Pulau Karang. Drop the crate inside the marked zone, slow and low, then bring Senja-7 home to Senja Field.',
    reward: 1400,
  },
];

export const SCORE = {
  ringBonus: 150,
  dropBonus: 400,
  timeBonusPerSecond: 4, // under par time
  parTime: { mail: 240, beacon: 300, supply: 300 },
  fuelBonusPerUnit: 6,
  damagePenaltyPerUnit: 8,
  landingQualityMax: 500,
};

export const STEP = 1 / 60;
