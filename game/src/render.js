// Top-level renderer enforcing strict painter's draw order:
//   sky > mountains > terrain > lakes > trees > smoke > fire > water > aircraft > HUD
// Supports 1280x720 desktop scaled to viewport and forced 720x1280 portrait layout for phone mode.

import { VIEW } from './config.js';
import {
  buildCamera,
  drawLakesAndLandmarks,
  drawMountains,
  drawSky,
  drawTerrain,
} from './render3d.js';
import {
  drawFires,
  drawSmokeColumns,
  drawVillagesAndTrees,
  drawWaterEffects,
} from './effects3d.js';
import { drawAircraft } from './aircraft.js';
import { drawHud } from './hud.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

export function createRenderer(canvas, { forcePortrait = false } = {}) {
  const ctx = canvas.getContext('2d');
  const view = {
    logicalW: forcePortrait ? VIEW.phoneWidth : VIEW.desktopWidth,
    logicalH: forcePortrait ? VIEW.phoneHeight : VIEW.desktopHeight,
    portrait: forcePortrait,
    scale: 1,
    offsetX: 0,
    offsetY: 0,
  };

  function resize() {
    const dpr = window.devicePixelRatio || 1;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    canvas.width = Math.max(1, Math.round(vw * dpr));
    canvas.height = Math.max(1, Math.round(vh * dpr));

    const portrait = forcePortrait || vh > vw * 1.05;
    view.portrait = portrait;
    view.logicalW = portrait ? VIEW.phoneWidth : VIEW.desktopWidth;
    view.logicalH = portrait ? VIEW.phoneHeight : VIEW.desktopHeight;

    view.scale = Math.min(canvas.width / view.logicalW, canvas.height / view.logicalH);
    view.offsetX = (canvas.width - view.logicalW * view.scale) * 0.5;
    view.offsetY = (canvas.height - view.logicalH * view.scale) * 0.5;
  }

  function clientToLogical(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const dpr = canvas.width / Math.max(1, rect.width);
    const px = (clientX - rect.left) * dpr;
    const py = (clientY - rect.top) * dpr;
    return {
      x: (px - view.offsetX) / view.scale,
      y: (py - view.offsetY) / view.scale,
      portrait: view.portrait,
      W: view.logicalW,
      H: view.logicalH,
    };
  }

  function draw(state, screen, best, inputVisual = null) {
    const { logicalW: W, logicalH: H, portrait } = view;

    // Clear full viewport backdrop
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#09111a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Transform into logical design space (1280x720 desktop or 720x1280 portrait)
    ctx.save();
    ctx.setTransform(view.scale, 0, 0, view.scale, view.offsetX, view.offsetY);
    ctx.beginPath();
    ctx.rect(0, 0, W, H);
    ctx.clip();

    // Deterministic screenshake when hull heat > 70 or inside smoke
    let shakeX = 0;
    let shakeY = 0;
    if (state.shakeAmount > 0 && !state.shotMode) {
      const t = state.elapsed * 42;
      shakeX = Math.sin(t * 1.7) * state.shakeAmount;
      shakeY = Math.cos(t * 2.3) * state.shakeAmount * 0.7;
    }

    const cam = buildCamera(state, W, H, portrait);

    // World pass with gentle damped horizon bank roll around (cx, horizonY)
    ctx.save();
    ctx.translate(cam.cx + shakeX, cam.horizonY + shakeY);
    ctx.rotate(cam.rollRad);
    ctx.translate(-cam.cx, -cam.horizonY);

    // Strict draw order: sky > mountains > terrain > lakes > trees/villages > smoke > fire > water
    drawSky(ctx, cam, state);
    drawMountains(ctx, cam, state);
    drawTerrain(ctx, cam, state);
    drawLakesAndLandmarks(ctx, cam, state);
    drawVillagesAndTrees(ctx, cam, state);
    drawSmokeColumns(ctx, cam, state);
    drawFires(ctx, cam, state);
    drawWaterEffects(ctx, cam, state);

    ctx.restore();

    // Aircraft drawn cleanly in foreground ABOVE smoke so smoke never hides the bomber!
    ctx.save();
    ctx.translate(shakeX * 0.5, shakeY * 0.5);
    drawAircraft(ctx, state, W, H, portrait);
    ctx.restore();

    // Flown instrument HUD & overlays
    drawHud(ctx, state, screen, best, W, H, portrait, inputVisual);

    ctx.restore();
  }

  resize();
  window.addEventListener('resize', resize);

  return {
    draw,
    resize,
    clientToLogical,
    get view() { return view; },
  };
}
