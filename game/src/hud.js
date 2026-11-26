// hud.js — the lit instruments: DOM gauges over the 3D view, an artificial
// horizon canvas, mission card, message banner and the title / end overlays.

import { GAME_NAME, GAME_SUBTITLE, MISSIONS, PLANE_CALLSIGN, PLANE_NAME } from './config.js';

function el(tag, cls, parent) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (parent) parent.appendChild(node);
  return node;
}

export function createHud(root) {
  const hud = el('div', 'hud', root);

  const left = el('div', 'panel instruments', hud);
  const speedEl = gauge(left, 'AIRSPEED', 'kt');
  const altEl = gauge(left, 'ALTITUDE', 'ft');
  const hdgEl = gauge(left, 'HEADING', 'deg');
  const vsiEl = gauge(left, 'CLIMB', 'ft/min');

  const horizonWrap = el('div', 'panel horizon-panel', hud);
  el('div', 'panel-label', horizonWrap).textContent = 'ATTITUDE';
  const horizon = document.createElement('canvas');
  horizon.width = 132;
  horizon.height = 132;
  horizon.className = 'horizon';
  horizonWrap.appendChild(horizon);

  const right = el('div', 'panel systems', hud);
  const fuelEl = bar(right, 'FUEL');
  const damageEl = bar(right, 'DAMAGE');
  const throttleEl = bar(right, 'THROTTLE');
  const engineEl = el('div', 'engine-line', right);

  const missionCard = el('div', 'panel mission', hud);
  const missionTitle = el('div', 'mission-title', missionCard);
  const missionObjective = el('div', 'mission-objective', missionCard);
  const missionProgress = el('div', 'mission-progress', missionCard);

  const banner = el('div', 'banner', hud);
  const warn = el('div', 'warn', hud);
  const hint = el('div', 'hint', hud);
  hint.textContent = 'W/S throttle · A/D bank · ↑/↓ pitch · Space flaps · B drop · P pause · R reset';

  const scoreLine = el('div', 'score-line', hud);

  // Title overlay.
  const title = el('div', 'overlay title-overlay', root);
  const titleInner = el('div', 'overlay-inner', title);
  el('div', 'game-kicker', titleInner).textContent = 'KEPULAUAN SENJA · DUSK ISLES';
  el('h1', 'game-title', titleInner).textContent = GAME_NAME;
  el('div', 'game-subtitle', titleInner).textContent = `${GAME_SUBTITLE} — fly the ${PLANE_NAME}, callsign ${PLANE_CALLSIGN}`;
  el('div', 'game-blurb', titleInner).textContent =
    'A twin-prop mail plane, three short jungle strips, one low sun. Mind your throttle, mind your fuel, and put her down gentle — the strips are short and the sea is not a runway.';
  const missionList = el('div', 'mission-list', titleInner);
  const missionButtons = MISSIONS.map((mission, i) => {
    const button = el('button', 'mission-button', missionList);
    button.type = 'button';
    button.innerHTML = `<span class="mission-key">${i + 1}</span><span class="mission-name">${mission.name}</span><span class="mission-brief">${mission.brief}</span>`;
    return button;
  });
  el('div', 'game-controls', titleInner).textContent =
    'W/S throttle · A/D or ←/→ bank · ↑/↓ pitch · mouse steers · Space flaps/brake · B drop crate · P pause · R restart';
  const titleBest = el('div', 'title-best', titleInner);

  // End overlay (mission complete / crashed / out of fuel).
  const end = el('div', 'overlay end-overlay', root);
  const endInner = el('div', 'overlay-inner', end);
  const endTitle = el('h2', 'end-title', endInner);
  const endText = el('div', 'end-text', endInner);
  const endScore = el('div', 'end-score', endInner);
  const endHint = el('div', 'end-hint', endInner);
  endHint.textContent = 'Press Enter or click to fly again · 1/2/3 picks another mission';

  const horizonCtx = horizon.getContext('2d');
  let bannerTimer = 0;
  let warnText = '';

  function gauge(parent, label, unit) {
    const wrap = el('div', 'gauge', parent);
    el('div', 'gauge-label', wrap).textContent = label;
    const value = el('div', 'gauge-value', wrap);
    const textNode = document.createTextNode('0');
    value.appendChild(textNode);
    const unitEl = el('span', 'gauge-unit', value);
    unitEl.textContent = unit;
    return { set(text) { textNode.textContent = text; } };
  }

  function bar(parent, label) {
    const wrap = el('div', 'bar-row', parent);
    el('div', 'bar-label', wrap).textContent = label;
    const track = el('div', 'bar-track', wrap);
    const fill = el('div', 'bar-fill', track);
    const value = el('div', 'bar-value', wrap);
    return {
      set(fraction, text, tone) {
        fill.style.width = `${Math.max(0, Math.min(100, fraction * 100))}%`;
        fill.className = `bar-fill${tone ? ` ${tone}` : ''}`;
        value.textContent = text;
      },
    };
  }

  function drawHorizon(pitch, roll) {
    const ctx = horizonCtx;
    const s = 132;
    const cx = s / 2;
    const cy = s / 2;
    ctx.clearRect(0, 0, s, s);
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, 62, 0, Math.PI * 2);
    ctx.clip();
    ctx.translate(cx, cy);
    ctx.rotate(-roll);
    const pitchPx = pitch * 90;
    ctx.fillStyle = '#ff9a4d';
    ctx.fillRect(-70, -70 - pitchPx, 140, 70 + pitchPx);
    ctx.fillStyle = '#2a1e52';
    ctx.fillRect(-70, -pitchPx, 140, 70 + pitchPx);
    ctx.strokeStyle = '#f2e3c6';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-70, -pitchPx);
    ctx.lineTo(70, -pitchPx);
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = '#f2e3c6';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - 18, cy);
    ctx.lineTo(cx - 5, cy);
    ctx.moveTo(cx + 5, cy);
    ctx.lineTo(cx + 18, cy);
    ctx.moveTo(cx, cy - 4);
    ctx.lineTo(cx, cy + 4);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 62, 0, Math.PI * 2);
    ctx.strokeStyle = '#e86a2c';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  return {
    missionButtons,
    setTitleBest(text) {
      titleBest.textContent = text;
    },
    showTitle() {
      title.classList.add('visible');
      end.classList.remove('visible');
      hud.classList.remove('visible');
    },
    showPlay() {
      title.classList.remove('visible');
      end.classList.remove('visible');
      hud.classList.add('visible');
    },
    showEnd(heading, text, scoreText) {
      endTitle.textContent = heading;
      endText.textContent = text;
      endScore.textContent = scoreText;
      end.classList.add('visible');
    },
    hideEnd() {
      end.classList.remove('visible');
    },
    setMission(mission) {
      missionTitle.textContent = `${mission.name} · ${PLANE_CALLSIGN}`;
      missionObjective.textContent = mission.brief;
    },
    setMissionProgress(text) {
      missionProgress.textContent = text;
    },
    setScore(text) {
      scoreLine.textContent = text;
    },
    showBanner(text, seconds = 3.5) {
      banner.textContent = text;
      banner.classList.add('visible');
      bannerTimer = seconds;
    },
    setWarning(text) {
      warnText = text;
      warn.textContent = text;
      warn.classList.toggle('visible', text.length > 0);
    },
    update(state, missionState, dt) {
      speedEl.set(String(Math.round(state.speed * 1.944)));
      altEl.set(String(Math.round(Math.max(0, state.pos.y - 2.4) * 3.281)));
      const hdg = ((state.heading * 180) / Math.PI % 360 + 360) % 360;
      hdgEl.set(String(Math.round(hdg)).padStart(3, '0'));
      vsiEl.set(String(Math.round(state.verticalSpeed * 196.85)));
      drawHorizon(state.pitch, state.roll);
      fuelEl.set(state.fuel / 100, `${Math.round(state.fuel)}%`, state.fuel < 25 ? 'low' : '');
      damageEl.set(state.damage / 100, `${Math.round(state.damage)}%`, state.damage > 50 ? 'bad' : state.damage > 20 ? 'warn' : '');
      throttleEl.set(state.throttle, `${Math.round(state.throttle * 100)}%`, '');
      engineEl.textContent = state.stalled
        ? 'STALL — nose down, throttle up'
        : state.overspeed
          ? 'OVERSPEED — engine stress!'
          : state.fuel <= 0
            ? 'FUEL EMPTY — gliding'
            : state.onGround
              ? 'ON GROUND'
              : 'ENGINE OK';
      engineEl.className = `engine-line${state.stalled || state.overspeed || state.fuel <= 0 ? ' alert' : ''}`;
      if (bannerTimer > 0) {
        bannerTimer -= dt;
        if (bannerTimer <= 0) banner.classList.remove('visible');
      }
      if (warnText) warn.classList.add('visible');
    },
  };
}
