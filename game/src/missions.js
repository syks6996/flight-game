// missions.js — the three sorties. Tracks objectives, ring passes, the supply
// drop and the landing, and scores the flight when it ends.

import { BEACONS, BEACON_RADIUS, DROP_ZONE, MISSIONS, SCORE, STRIPS } from './config.js';

function stripById(id) {
  return STRIPS.find((s) => s.id === id);
}

export function createMissions(world) {
  let mission = MISSIONS[0];
  let stage = 'idle'; // idle | flying | done | failed
  let ringsPassed = 0;
  let dropped = false;
  let dropOk = false;
  let startTime = 0;
  let elapsed = 0;
  let landing = null;
  let endReason = '';

  function start(missionDef, now) {
    mission = missionDef;
    stage = 'flying';
    ringsPassed = 0;
    dropped = false;
    dropOk = false;
    startTime = now;
    elapsed = 0;
    landing = null;
    endReason = '';
    world.resetRings();
    world.crate.visible = false;
    return mission;
  }

  function landingQuality(landingInfo) {
    // 500 max: gentle sink, slow touchdown, on the centreline.
    const sinkScore = Math.max(0, 1 - landingInfo.sink / 4.5);
    const speedScore = Math.max(0, 1 - Math.max(0, landingInfo.speed - 30) / 20);
    const lineScore = Math.max(0, 1 - Math.abs(landingInfo.offset) / 12);
    return Math.round(SCORE.landingQualityMax * (sinkScore * 0.5 + speedScore * 0.25 + lineScore * 0.25));
  }

  function scoreFlight(aircraft, completed) {
    let score = completed ? mission.reward : 0;
    score += ringsPassed * SCORE.ringBonus;
    if (dropOk) score += SCORE.dropBonus;
    if (landing) score += landingQuality(landing);
    const par = SCORE.parTime[mission.id] ?? 300;
    if (completed && elapsed < par) score += Math.round((par - elapsed) * SCORE.timeBonusPerSecond);
    score += Math.round(aircraft.state.fuel * SCORE.fuelBonusPerUnit * 0.1);
    score -= Math.round(aircraft.state.damage * SCORE.damagePenaltyPerUnit * 0.1);
    return Math.max(0, score);
  }

  function update(dt, aircraft, now, onEvent) {
    if (stage !== 'flying') return;
    elapsed = now - startTime;
    const pos = aircraft.state.pos;
    const speed = aircraft.state.speed;

    if (mission.id === 'beacon' && ringsPassed < BEACONS.length) {
      const ring = BEACONS[ringsPassed];
      const dx = pos.x - ring.x;
      const dy = pos.y - ring.y;
      const dz = pos.z - ring.z;
      if (Math.sqrt(dx * dx + dy * dy + dz * dz) < BEACON_RADIUS) {
        world.setRingPassed(ringsPassed);
        ringsPassed += 1;
        onEvent('ring', { ringsPassed, total: BEACONS.length });
      }
    }
    return { ringsPassed, dropped, dropOk, stage, elapsed, mission };
  }

  /** The pilot pressed B: try to drop the crate. */
  function tryDrop(aircraft, onEvent) {
    if (mission.id !== 'supply' || stage !== 'flying' || dropped) return false;
    dropped = true;
    const pos = aircraft.state.pos;
    const dist = Math.hypot(pos.x - DROP_ZONE.x, pos.z - DROP_ZONE.z);
    const alt = pos.y - 2.4;
    const ok = dist <= DROP_ZONE.radius && alt <= DROP_ZONE.maxAlt && aircraft.state.speed <= DROP_ZONE.maxSpeed;
    dropOk = ok;
    if (ok) {
      world.crate.visible = true;
      world.crate.position.set(pos.x, 8, pos.z);
      onEvent('drop-ok', {});
    } else {
      onEvent('drop-miss', { dist: Math.round(dist), alt: Math.round(alt) });
    }
    return true;
  }

  /** Called by the loop when the aircraft lands or crashes. */
  function onLanded(landingInfo, aircraft, onEvent) {
    if (stage !== 'flying') return null;
    landing = landingInfo;
    const target = stripById(mission.to);
    const atTarget = landingInfo.strip.id === target.id;
    const needsRings = mission.id === 'beacon' && ringsPassed < BEACONS.length;
    const needsDrop = mission.id === 'supply' && !dropOk;
    if (atTarget && !needsRings && !needsDrop) {
      stage = 'done';
      endReason = 'landed';
      const score = scoreFlight(aircraft, true);
      onEvent('complete', { score, landingQuality: landingQuality(landingInfo) });
      return { completed: true, score };
    }
    if (atTarget && needsRings) {
      onEvent('landed-early', { ringsLeft: BEACONS.length - ringsPassed });
      return { completed: false, score: 0 };
    }
    if (atTarget && needsDrop) {
      onEvent('landed-early', { ringsLeft: 0 });
      return { completed: false, score: 0 };
    }
    // Landed on the wrong strip: the sortie is over, but not complete.
    stage = 'failed';
    endReason = `landed at ${landingInfo.strip.name} instead of ${target.name}`;
    const score = scoreFlight(aircraft, false);
    onEvent('wrong-strip', { score, strip: landingInfo.strip.name, target: target.name });
    return { completed: false, score };
  }

  function onCrashed(aircraft, reason) {
    if (stage !== 'flying') return 0;
    stage = 'failed';
    endReason = reason;
    return scoreFlight(aircraft, false);
  }

  function progressText(pos) {
    const target = stripById(mission.to);
    const dist = (x, z) => (pos ? Math.round(Math.hypot(pos.x - x, pos.z - z)) : null);
    if (mission.id === 'beacon') {
      const next = BEACONS[ringsPassed];
      const d = next ? dist(next.x, next.z) : null;
      return d === null
        ? `Rings ${ringsPassed}/${BEACONS.length} · then land at ${target.name}`
        : `Rings ${ringsPassed}/${BEACONS.length} · next ring ${d} m · land at ${target.name}`;
    }
    if (mission.id === 'supply') {
      if (!dropOk) {
        const d = dist(DROP_ZONE.x, DROP_ZONE.z);
        return d === null
          ? `Drop the crate on Pulau Karang · then land at ${target.name}`
          : `Drop the crate on Pulau Karang · zone ${d} m · land at ${target.name}`;
      }
      const d = dist(target.x, target.z);
      return d === null ? `Crate away · land at ${target.name}` : `Crate away · ${d} m to ${target.name}`;
    }
    const d = dist(target.x, target.z);
    return d === null
      ? `Deliver the parcels · land at ${target.name}`
      : `Deliver the parcels · ${d} m to ${target.name}`;
  }

  return {
    get mission() { return mission; },
    get stage() { return stage; },
    get ringsPassed() { return ringsPassed; },
    get dropOk() { return dropOk; },
    // Staging hook for ?shot= scenes, which pre-pass rings in the world.
    setRingsPassed(n) { ringsPassed = n; },
    get elapsed() { return elapsed; },
    get endReason() { return endReason; },
    start, update, tryDrop, onLanded, onCrashed, progressText, scoreFlight,
  };
}
