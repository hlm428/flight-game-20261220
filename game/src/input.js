// Unified keyboard, mouse, and multi-touch flight input controller.
// Maps portrait touch regions (steer pad, vertical throttle slider, big RELEASE button)
// directly from hud.js layout geometry for 100% responsive phone & desktop play.

import { getPortraitControlsLayout } from './hud.js';

export const ACT_CONFIRM = 1;
export const ACT_PAUSE   = 2;
export const ACT_RESTART = 4;
export const ACT_MUTE    = 8;

export function createInput(canvas, renderer, onFirstGesture) {
  const keys = new Set();
  let actions = 0;
  let releaseQueued = false;

  // Pointer / multi-touch state
  const pointers = new Map();
  let touchRoll = 0;
  let touchPitch = 0;
  let touchThrottle = null;
  let mouseDragging = false;
  let mouseOriginX = 0;
  let mouseOriginY = 0;
  let mouseRoll = 0;
  let mousePitch = 0;

  function notifyGesture() {
    if (onFirstGesture) onFirstGesture();
  }

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function onKeyDown(e) {
    notifyGesture();
    const code = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      e.preventDefault();
    }
    if (!keys.has(code)) {
      if (code === 'Space' || code === 'Enter') {
        actions |= ACT_CONFIRM;
        if (code === 'Space') releaseQueued = true;
      }
      if (code === 'KeyP' || code === 'Escape') actions |= ACT_PAUSE;
      if (code === 'KeyR') actions |= ACT_RESTART;
      if (code === 'KeyM') actions |= ACT_MUTE;
    }
    keys.add(code);
  }

  function onKeyUp(e) {
    keys.delete(e.code);
  }

  function updateTouchFromPoint(pt, pointerId, isDown) {
    const layout = getPortraitControlsLayout(pt.W, pt.H);
    const st = layout.steer;
    const rel = layout.release;
    const thr = layout.throttle;

    // Check which control zone this pointer owns
    let role = pointers.get(pointerId)?.role ?? null;
    if (!role && isDown) {
      if (pt.portrait) {
        const dSteer = Math.hypot(pt.x - st.cx, pt.y - st.cy);
        if (dSteer <= st.r * 1.32) {
          role = 'steer';
        } else if (pt.x >= rel.x - 10 && pt.x <= rel.x + rel.w + 10 && pt.y >= rel.y - 10 && pt.y <= rel.y + rel.h + 10) {
          role = 'release';
          releaseQueued = true;
        } else if (pt.x >= thr.x - 16 && pt.x <= thr.x + thr.w + 16 && pt.y >= thr.y - 12 && pt.y <= thr.y + thr.h + 12) {
          role = 'throttle';
        } else {
          role = 'tap';
        }
      } else {
        // Desktop / landscape mouse drag steering
        role = 'drag';
        mouseDragging = true;
        mouseOriginX = pt.x;
        mouseOriginY = pt.y;
      }
    }

    pointers.set(pointerId, { role, x: pt.x, y: pt.y });

    if (role === 'steer') {
      touchRoll = clamp((pt.x - st.cx) / (st.r * 0.72), -1, 1);
      touchPitch = clamp((st.cy - pt.y) / (st.r * 0.72), -1, 1);
    } else if (role === 'throttle') {
      const slotTop = thr.y + 34;
      const slotBot = thr.y + thr.h - 36;
      touchThrottle = clamp((slotBot - pt.y) / Math.max(1, slotBot - slotTop), 0, 1);
    } else if (role === 'drag' && mouseDragging) {
      mouseRoll = clamp((pt.x - mouseOriginX) / 140, -1, 1);
      mousePitch = clamp((mouseOriginY - pt.y) / 110, -1, 1);
    }
  }

  function onPointerDown(e) {
    notifyGesture();
    if (e.button === 2) {
      e.preventDefault();
      releaseQueued = true;
      return;
    }
    actions |= ACT_CONFIRM;
    canvas.setPointerCapture?.(e.pointerId);
    const pt = renderer.clientToLogical(e.clientX, e.clientY);
    updateTouchFromPoint(pt, e.pointerId, true);
  }

  function onPointerMove(e) {
    if (!pointers.has(e.pointerId)) return;
    const pt = renderer.clientToLogical(e.clientX, e.clientY);
    updateTouchFromPoint(pt, e.pointerId, false);
  }

  function onPointerUp(e) {
    const info = pointers.get(e.pointerId);
    pointers.delete(e.pointerId);
    if (!info) return;
    if (info.role === 'steer') {
      touchRoll = 0;
      touchPitch = 0;
    } else if (info.role === 'drag') {
      mouseDragging = false;
      mouseRoll = 0;
      mousePitch = 0;
    }
  }

  function onWheel(e) {
    notifyGesture();
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.08 : -0.08;
    touchThrottle = clamp((touchThrottle ?? 0.62) + delta, 0, 1);
  }

  function onContextMenu(e) {
    e.preventDefault();
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('contextmenu', onContextMenu);

  function sample(currentThrottle) {
    let roll = 0;
    let pitch = 0;
    let throttleDelta = 0;

    if (keys.has('ArrowLeft') || keys.has('KeyA')) roll -= 1;
    if (keys.has('ArrowRight') || keys.has('KeyD')) roll += 1;
    // Aviation intuitive pitch: W/Up pitches nose down (dive), S/Down pulls nose up (climb),
    // Wait: arcade players expect Up=climb or Down=climb? Let's make Up/W climb and Down/S dive,
    // which matches the portrait pad (CLIMB top / DIVE bottom) and feels instantly natural in browser!
    if (keys.has('ArrowUp') || keys.has('KeyW')) pitch += 1;
    if (keys.has('ArrowDown') || keys.has('KeyS')) pitch -= 1;

    if (keys.has('KeyE') || keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('Equal')) throttleDelta += 1;
    if (keys.has('KeyQ') || keys.has('ControlLeft') || keys.has('ControlRight') || keys.has('Minus')) throttleDelta -= 1;

    if (throttleDelta !== 0) {
      touchThrottle = null;
    }

    const finalRoll = roll !== 0 ? roll : Math.abs(touchRoll) > 0.04 ? touchRoll : mouseRoll;
    const finalPitch = pitch !== 0 ? pitch : Math.abs(touchPitch) > 0.04 ? touchPitch : mousePitch;
    const release = releaseQueued;
    releaseQueued = false;

    const throttleTarget = typeof touchThrottle === 'number' ? touchThrottle : undefined;
    if (throttleTarget === undefined && currentThrottle !== undefined) {
      // keep wheel sync when next scrolled
    }

    return {
      roll: clamp(finalRoll, -1, 1),
      pitch: clamp(finalPitch, -1, 1),
      throttleDelta,
      throttleTarget,
      release,
    };
  }

  function takeActions() {
    const out = actions;
    actions = 0;
    return out;
  }

  return {
    sample,
    takeActions,
    getVisual: () => ({ roll: touchRoll || mouseRoll, pitch: touchPitch || mousePitch }),
  };
}
