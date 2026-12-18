// Keyboard, mouse AND touch input, translated into game actions — one
// Pointer Events path for mouse + touch, so a finger and a mouse behave
// the same. The canvas keeps a live list of clickable card rectangles
// from the renderer; a press on a card starts a drag: the card lifts and
// follows the pointer live, and releasing it over the player's table slot
// (or clearly above the hand) plays it. A quick tap plays at once. A
// drag released back in the hand snaps the card home and plays nothing.
// Tapping anywhere else confirms/starts (title, game over). Keys 1-5
// play a hand card, Enter or Space confirms/starts, R restarts, M mutes,
// P pauses.
//
// Why Pointer Events and not touch events: one code path covers mouse,
// pen and touch, and `touch-action: none` on the canvas (in the page
// CSS) stops the browser stealing a touch for scroll or zoom.
import { FIELD } from './config.js';
import { isOverPlayerSlot } from './render.js';

export const ACTION_CONFIRM = 'confirm';
export const ACTION_RESTART = 'restart';
export const ACTION_MUTE = 'mute';
export const ACTION_PAUSE = 'pause';

/** How far the pointer must travel before a press counts as a drag. */
const TAP_SLOP = 12;

export function createInput(canvas, hooks) {
  const hitZones = [];
  let hoverIndex = -1;
  // The drag in progress, or null: { index, pointerId, x, y, startX, startY, moved }
  let drag = null;

  // Belt and braces next to the CSS: the browser must never hijack a
  // touch on this canvas for scrolling or pinch-zoom.
  canvas.style.touchAction = 'none';

  // CSS pixels -> logical table pixels. The canvas backing store is
  // FIELD * devicePixelRatio (the renderer scales by dpr), so the
  // mapping must use the FIELD size, NOT canvas.width: on a phone with
  // dpr 2 every touch would otherwise land at twice its true position
  // and no card could ever be hit.
  function toLocal(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * (FIELD.width / rect.width),
      y: (event.clientY - rect.top) * (FIELD.height / rect.height),
    };
  }

  function pick(x, y) {
    for (let i = hitZones.length - 1; i >= 0; i -= 1) {
      const z = hitZones[i];
      if (x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h) return z.index;
    }
    return -1;
  }

  /** The card under the pointer starts following it. */
  canvas.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    const p = toLocal(event);
    const index = pick(p.x, p.y);
    if (index < 0 || drag) return;
    drag = { index, pointerId: event.pointerId, x: p.x, y: p.y, startX: p.x, startY: p.y, moved: false };
    hoverIndex = index;
    if (hooks.onHover) hooks.onHover(index);
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      // Capture is a nicety (keeps the drag alive off-canvas); the drag
      // still works without it while the pointer stays over the canvas.
    }
  });

  canvas.addEventListener('pointermove', (event) => {
    const p = toLocal(event);
    if (drag) {
      if (event.pointerId !== drag.pointerId) return;
      drag.x = p.x;
      drag.y = p.y;
      if (!drag.moved && Math.hypot(p.x - drag.startX, p.y - drag.startY) > TAP_SLOP) drag.moved = true;
      return;
    }
    const index = pick(p.x, p.y);
    if (index !== hoverIndex) {
      hoverIndex = index;
      if (hooks.onHover) hooks.onHover(index);
    }
  });

  // One pointerup handler for everything, so a tap can never fire the
  // action twice (the old code had a `click` listener too).
  canvas.addEventListener('pointerup', (event) => {
    const p = toLocal(event);
    if (drag) {
      if (event.pointerId !== drag.pointerId) return;
      const { index, moved } = drag;
      drag = null;
      hoverIndex = -1;
      if (hooks.onHover) hooks.onHover(-1);
      if (!moved) {
        // A quick tap: play at once, exactly like the old click.
        if (hooks.onPlayCard) hooks.onPlayCard(index);
      } else if (isOverPlayerSlot(p.x, p.y)) {
        // A real drag released on the table slot: play it.
        if (hooks.onPlayCard) hooks.onPlayCard(index);
      }
      // Otherwise the drag ended back in the hand: the card snaps home,
      // nothing is played.
      return;
    }
    // No drag in progress: a plain tap. Card → play, empty space → confirm
    // (start on the title screen, duel again on the game-over screen).
    const index = pick(p.x, p.y);
    if (index >= 0) {
      if (hooks.onPlayCard) hooks.onPlayCard(index);
    } else if (hooks.onConfirm) {
      hooks.onConfirm();
    }
  });

  canvas.addEventListener('pointercancel', (event) => {
    if (drag && event.pointerId === drag.pointerId) {
      drag = null;
      hoverIndex = -1;
      if (hooks.onHover) hooks.onHover(-1);
    }
  });

  canvas.addEventListener('pointerleave', () => {
    if (drag) return;
    hoverIndex = -1;
    if (hooks.onHover) hooks.onHover(-1);
  });

  // Long-press on a phone must not pop the browser's context menu.
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    const key = event.key;
    if (key >= '1' && key <= '9') {
      const index = Number.parseInt(key, 10) - 1;
      if (hooks.onPlayCard) hooks.onPlayCard(index);
      return;
    }
    if (key === 'Enter' || key === ' ') {
      event.preventDefault();
      if (hooks.onConfirm) hooks.onConfirm();
    } else if (key === 'r' || key === 'R') {
      if (hooks.onRestart) hooks.onRestart();
    } else if (key === 'm' || key === 'M') {
      if (hooks.onMute) hooks.onMute();
    } else if (key === 'p' || key === 'P' || key === 'Escape') {
      if (hooks.onPause) hooks.onPause();
    }
  });

  return {
    /** The renderer replaces this each frame with the player's hand zones. */
    setHitZones(zones) {
      hitZones.length = 0;
      for (const z of zones) hitZones.push(z);
    },
    get hoverIndex() { return hoverIndex; },
    /** The drag in progress for the renderer: { index, x, y } or null. */
    get drag() {
      return drag ? { index: drag.index, x: drag.x, y: drag.y } : null;
    },
  };
}
