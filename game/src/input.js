// Keyboard and pointer input. Held keys steer the gardener; one-shot presses (use the tool,
// pause, buy a seed packet) are queued as bit flags and taken once by the loop, so a press
// between two frames is never lost and never counted twice. Pointer clicks are queued with their
// position in field coordinates, and the hover position is kept live for the plot highlight.

import { FIELD } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const MUTE = new Set(['KeyM']);
const BUY = new Set(['KeyQ']);
const SELECT = { Digit1: 'carrot', Digit2: 'tomato', Digit3: 'pumpkin' };

export function createInput(target) {
  let left = false;
  let right = false;
  let up = false;
  let down = false;
  let actions = 0;
  let buy = false;
  let select = null;
  let click = null;
  let hover = { x: FIELD.width / 2, y: 400 };

  /** Canvas CSS pixels to field coordinates (the canvas fills the window, centred). */
  function toField(clientX, clientY) {
    const rect = target.getBoundingClientRect();
    const scale = Math.min(rect.width / FIELD.width, rect.height / FIELD.height);
    const ox = (rect.width - FIELD.width * scale) / 2;
    const oy = (rect.height - FIELD.height * scale) / 2;
    return { x: (clientX - rect.left - ox) / scale, y: (clientY - rect.top - oy) / scale };
  }

  window.addEventListener('keydown', (event) => {
    if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (UP.has(event.code)) up = true;
    else if (DOWN.has(event.code)) down = true;
    else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (MUTE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else if (BUY.has(event.code)) {
      if (!event.repeat) buy = true;
    } else if (SELECT[event.code]) {
      select = SELECT[event.code];
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
    else if (UP.has(event.code)) up = false;
    else if (DOWN.has(event.code)) down = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    left = false;
    right = false;
    up = false;
    down = false;
  });
  target.addEventListener('pointermove', (event) => {
    hover = toField(event.clientX, event.clientY);
  });
  target.addEventListener('pointerdown', (event) => {
    // A click is queued with its position; it never also counts as a keyboard confirm, so one
    // click never acts twice (once where it lands, once nearest the gardener).
    const at = toField(event.clientX, event.clientY);
    hover = at;
    click = at;
  });

  return {
    /** -1..1 on each axis (normalised by the world). */
    move() {
      return { x: (right ? 1 : 0) - (left ? 1 : 0), y: (down ? 1 : 0) - (up ? 1 : 0) };
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The pointer click since the last call, in field coordinates, or null. */
    takeClick() {
      const taken = click;
      click = null;
      return taken;
    },
    /** A seed selection (1/2/3) since the last call, or null. */
    takeSelect() {
      const taken = select;
      select = null;
      return taken;
    },
    /** True when Q was pressed since the last call (buy a packet of the selected seed). */
    takeBuy() {
      const taken = buy;
      buy = false;
      return taken;
    },
    /** The pointer's current field position. */
    hover() {
      return hover;
    },
  };
}
