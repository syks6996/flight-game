// input.js — keyboard + mouse. W/S throttle, A/D or arrows bank, Up/Down
// pitch, Space flaps, B drop, P pause, R reset, Enter confirm, 1/2/3 mission.
// Mouse: moving it steers (bank assist); holding the left button looks around.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESET = 4;
export const ACTION_DROP = 8;
export const ACTION_MISSION_1 = 16;
export const ACTION_MISSION_2 = 32;
export const ACTION_MISSION_3 = 64;

const GAME_KEYS = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'Space', 'KeyB', 'KeyP', 'KeyR', 'Enter', 'Digit1', 'Digit2', 'Digit3',
]);

export function createInput(canvas, onFirstGesture) {
  const keys = new Set();
  let actions = 0;
  let mouseX = 0;
  let mouseY = 0;
  let mouseDown = false;
  let gestureFired = false;

  function fireGesture() {
    if (!gestureFired) {
      gestureFired = true;
      onFirstGesture();
    }
  }

  function onKeyDown(event) {
    if (!GAME_KEYS.has(event.code)) return;
    event.preventDefault();
    fireGesture();
    if (event.repeat) return;
    keys.add(event.code);
    if (event.code === 'Enter' || event.code === 'Space') actions |= ACTION_CONFIRM;
    if (event.code === 'KeyP') actions |= ACTION_PAUSE;
    if (event.code === 'KeyR') actions |= ACTION_RESET;
    if (event.code === 'KeyB') actions |= ACTION_DROP;
    if (event.code === 'Digit1') actions |= ACTION_MISSION_1;
    if (event.code === 'Digit2') actions |= ACTION_MISSION_2;
    if (event.code === 'Digit3') actions |= ACTION_MISSION_3;
  }

  function onKeyUp(event) {
    keys.delete(event.code);
  }

  function onMouseMove(event) {
    const rect = canvas.getBoundingClientRect();
    mouseX = (event.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
    mouseY = (event.clientY - rect.top) / Math.max(1, rect.height) - 0.5;
    fireGesture();
  }

  function onMouseDown(event) {
    mouseDown = true;
    fireGesture();
    if (event.button === 0) actions |= ACTION_CONFIRM;
  }

  function onMouseUp() {
    mouseDown = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);

  return {
    /** Analog flight input for this frame. pitch +1 = pull up. */
    flight() {
      const throttle = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0);
      let bank = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0)
        - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
      // Mouse steer assist: the plane leans toward where the pointer sits.
      if (Math.abs(mouseX) > 0.12 && !mouseDown) bank += Math.max(-1, Math.min(1, mouseX * 1.6));
      const pitch = (keys.has('ArrowUp') ? 1 : 0) - (keys.has('ArrowDown') ? 1 : 0);
      return {
        throttle,
        bank: Math.max(-1, Math.min(1, bank)),
        pitch,
        flaps: keys.has('Space'),
      };
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    mouseLook() {
      return mouseDown ? { x: mouseX, y: mouseY } : null;
    },
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      canvas.removeEventListener('mousemove', onMouseMove);
      canvas.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
    },
  };
}
