// Keyboard and pointer input. Held keys give throttle, brake and steering;
// one-shot presses (confirm, pause, restart, boost is held) are queued as
// bit flags and taken once by the loop, so a press between two frames is
// never lost and never counted twice. Pointer taps are reported in logical
// 1280x720 coordinates so the menus can hit-test them.
import { FIELD } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_LEFT = 8;
export const ACTION_RIGHT = 16;
export const ACTION_MUTE = 32;
export const ACTION_UP = 64;
export const ACTION_DOWN = 128;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const RESTART = new Set(['KeyR']);
const MUTE = new Set(['KeyM']);

export function createInput(canvas) {
  let up = false;
  let down = false;
  let left = false;
  let right = false;
  let boost = false;
  let actions = 0;
  /** Queued pointer taps, in logical coordinates, oldest first. */
  const taps = [];

  function press(event) {
    // Arrow keys queue a one-shot menu step as well as holding their
    // direction, so a quick tap on the title screen is never lost between frames.
    if (UP.has(event.code)) {
      up = true;
      if (!event.repeat) actions |= ACTION_UP;
    } else if (DOWN.has(event.code)) {
      down = true;
      if (!event.repeat) actions |= ACTION_DOWN;
    } else if (LEFT.has(event.code)) {
      left = true;
      if (!event.repeat) actions |= ACTION_LEFT;
    } else if (RIGHT.has(event.code)) {
      right = true;
      if (!event.repeat) actions |= ACTION_RIGHT;
    } else if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') boost = true;
    else if (CONFIRM.has(event.code)) {
      // Space doubles as the boost key once the race is running.
      if (event.code === 'Space') boost = true;
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (RESTART.has(event.code)) {
      if (!event.repeat) actions |= ACTION_RESTART;
    } else if (MUTE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else return;
    event.preventDefault();
  }

  function release(event) {
    if (UP.has(event.code)) up = false;
    else if (DOWN.has(event.code)) down = false;
    else if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
    else if (event.code === 'Space') boost = false;
    else if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') boost = false;
  }

  window.addEventListener('keydown', press);
  window.addEventListener('keyup', release);
  // A key released while the tab is hidden never sends keyup: let go of
  // everything on blur.
  window.addEventListener('blur', () => {
    up = false;
    down = false;
    left = false;
    right = false;
    boost = false;
  });
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / FIELD.width, rect.height / FIELD.height);
    const x = (event.clientX - rect.left - (rect.width - FIELD.width * scale) / 2) / scale;
    const y = (event.clientY - rect.top - (rect.height - FIELD.height * scale) / 2) / scale;
    taps.push({ x, y });
    actions |= ACTION_CONFIRM;
  });

  return {
    /** The drive input for this frame: throttle, brake, steer, boost. */
    drive() {
      return {
        throttle: up ? 1 : 0,
        brake: down ? 1 : 0,
        steer: (right ? 1 : 0) - (left ? 1 : 0),
        boost,
      };
    },
    /** One-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** Pointer taps since the last call, in logical coordinates. */
    takeTaps() {
      return taps.splice(0, taps.length);
    },
  };
}
