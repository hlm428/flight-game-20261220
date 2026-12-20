// Projected 3D world props and dynamic effects:
// pine trees, 3 villages (73 houses), downwind warm-grey smoke columns,
// multi-tongue wildfires, falling water curtains, billowing white steam, and scoop spray.

import { PALETTE, WORLD } from './config.js';
import { projectPoint } from './render3d.js';

export function drawVillagesAndTrees(ctx, cam, state) {
  const drawList = [];

  for (const t of state.terrain.trees) {
    const p = projectPoint(cam, t.x, 2, t.z);
    if (!p || p.depth > 1850 || p.x < -80 || p.x > cam.W + 80) continue;
    drawList.push({ kind: 'tree', depth: p.depth, p, obj: t });
  }

  for (const h of state.houses) {
    const p = projectPoint(cam, h.x, 2, h.z);
    if (!p || p.depth > 2100 || p.x < -80 || p.x > cam.W + 80) continue;
    drawList.push({ kind: 'house', depth: p.depth, p, obj: h });
  }

  drawList.sort((a, b) => b.depth - a.depth);

  for (const item of drawList) {
    const { p, obj } = item;
    if (item.kind === 'tree') {
      const h = obj.size * p.scale * 1.15;
      if (h < 2.2) continue;
      const w = h * 0.56;
      ctx.fillStyle = 'rgba(18, 42, 26, 0.26)';
      ctx.beginPath();
      ctx.ellipse(p.x + w * 0.25, p.y + 1, w * 0.58, Math.max(1.2, w * 0.18), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.pineLit;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - h);
      ctx.lineTo(p.x - w * 0.5, p.y - h * 0.12);
      ctx.lineTo(p.x, p.y - h * 0.08);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = PALETTE.pineShade;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - h);
      ctx.lineTo(p.x + w * 0.5, p.y - h * 0.12);
      ctx.lineTo(p.x, p.y - h * 0.08);
      ctx.closePath();
      ctx.fill();
    } else {
      const w = Math.max(3, obj.w * p.scale * 1.15);
      const h = Math.max(2.5, obj.h * p.scale * 1.1);
      if (obj.status === 'burned') {
        ctx.fillStyle = PALETTE.houseBurned;
        ctx.fillRect(p.x - w * 0.48, p.y - h * 0.35, w * 0.96, h * 0.38);
      } else {
        ctx.fillStyle = PALETTE.houseWall;
        ctx.fillRect(p.x - w * 0.5, p.y - h, w * 0.68, h);
        ctx.fillStyle = PALETTE.houseShade;
        ctx.fillRect(p.x + w * 0.18, p.y - h, w * 0.32, h);
        ctx.fillStyle = obj.roofAlt ? PALETTE.houseRoofAlt : PALETTE.houseRoof;
        ctx.beginPath();
        ctx.moveTo(p.x - w * 0.58, p.y - h);
        ctx.lineTo(p.x - w * 0.06, p.y - h * 1.62);
        ctx.lineTo(p.x + w * 0.58, p.y - h);
        ctx.closePath();
        ctx.fill();

        if (obj.status === 'burning') {
          ctx.fillStyle = PALETTE.fireMid;
          ctx.beginPath();
          ctx.arc(p.x, p.y - h * 1.35, Math.max(2, w * 0.36), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }
}

export function drawSmokeColumns(ctx, cam, state) {
  // Warm-grey volumetric smoke drifting strictly along wind vector, drawn BEFORE aircraft.
  const wind = state.wind;
  const wNorm = Math.max(1, Math.hypot(wind.vx, wind.vz));
  const wux = wind.vx / wNorm;
  const wuz = wind.vz / wNorm;

  const activeFires = state.fires
    .filter((f) => f.active)
    .map((f) => ({ f, p: projectPoint(cam, f.frontX, 10, f.frontZ) }))
    .filter((e) => e.p && e.p.depth < 2300)
    .sort((a, b) => b.p.depth - a.p.depth);

  for (const { f } of activeFires) {
    const puffCount = f.kind === 'crown' ? 8 : f.kind === 'pine' ? 6 : 5;
    for (let i = puffCount; i >= 1; i -= 1) {
      const t = i / puffCount;
      const altY = t * f.smokeHeight * WORLD.ftToWorldY * 0.85;
      const drift = t * (85 + wind.speedKt * 5.2);
      const sway = Math.sin(f.phase * 0.45 + i * 1.1) * 14 * t;
      const wx = f.frontX + wux * drift - wuz * sway;
      const wz = f.frontZ + wuz * drift + wux * sway;
      const pp = projectPoint(cam, wx, altY, wz);
      if (!pp || pp.depth < 95) continue;

      const rad = (26 + t * 52) * pp.scale * (f.kind === 'crown' ? 1.25 : 1.0);
      if (rad < 3) continue;
      const alpha = (0.38 - t * 0.18) * (0.65 + 0.35 * f.intensity);
      ctx.fillStyle = `rgba(148, 142, 138, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(pp.x, pp.y, rad, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = `rgba(216, 210, 204, ${(alpha * 0.65).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(pp.x - rad * 0.22, pp.y - rad * 0.26, rad * 0.62, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export function drawFires(ctx, cam, state) {
  const sorted = state.fires
    .filter((f) => f.active)
    .map((f) => ({ f, p: projectPoint(cam, f.frontX, 6, f.frontZ) }))
    .filter((e) => e.p && e.p.depth < 2300)
    .sort((a, b) => b.p.depth - a.p.depth);

  for (const { f, p } of sorted) {
    const r = Math.max(4, f.spreadRadius * p.scale * 1.1);
    const flameH = r * (f.kind === 'crown' ? 1.45 : f.kind === 'pine' ? 1.1 : 0.78) * (0.55 + 0.45 * f.intensity);

    const glow = ctx.createRadialGradient(p.x, p.y, r * 0.1, p.x, p.y, r * 1.65);
    glow.addColorStop(0, 'rgba(255, 198, 72, 0.78)');
    glow.addColorStop(0.5, 'rgba(235, 74, 20, 0.46)');
    glow.addColorStop(1, 'rgba(227, 59, 20, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, r * 1.65, r * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();

    const tongues = f.kind === 'crown' ? 7 : 5;
    for (let i = 0; i < tongues; i += 1) {
      const frac = tongues === 1 ? 0 : (i / (tongues - 1) - 0.5) * 1.45;
      const sway = Math.sin(f.phase + i * 1.7) * r * 0.12;
      const fx = p.x + frac * r;
      const fh = flameH * (0.72 + 0.34 * Math.abs(Math.cos(f.phase * 0.8 + i * 2.1)));
      const fw = r * 0.36;

      ctx.fillStyle = PALETTE.fireOuter;
      ctx.beginPath();
      ctx.moveTo(fx - fw, p.y + r * 0.12);
      ctx.quadraticCurveTo(fx - fw * 0.4, p.y - fh * 0.65, fx + sway, p.y - fh);
      ctx.quadraticCurveTo(fx + fw * 0.4, p.y - fh * 0.65, fx + fw, p.y + r * 0.12);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = PALETTE.fireMid;
      ctx.beginPath();
      ctx.moveTo(fx - fw * 0.62, p.y + r * 0.08);
      ctx.quadraticCurveTo(fx - fw * 0.2, p.y - fh * 0.48, fx + sway * 0.6, p.y - fh * 0.76);
      ctx.quadraticCurveTo(fx + fw * 0.2, p.y - fh * 0.48, fx + fw * 0.62, p.y + r * 0.08);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = PALETTE.fireCore;
      ctx.beginPath();
      ctx.ellipse(fx, p.y - fh * 0.18, fw * 0.32, fh * 0.24, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    if (f.waterApplied > 0 && p.depth < 1450) {
      const bw = Math.max(28, r * 1.1);
      const bh = 6;
      const bx = p.x - bw * 0.5;
      const by = p.y - flameH - 14;
      ctx.fillStyle = 'rgba(14, 22, 31, 0.78)';
      ctx.fillRect(bx, by, bw, bh);
      ctx.fillStyle = PALETTE.hudCyan;
      ctx.fillRect(bx + 1, by + 1, (bw - 2) * (f.waterApplied / f.waterRequired), bh - 2);
    }
  }
}

export function drawWaterEffects(ctx, cam, state) {
  const { drops, steamPuffs, sprayPuffs } = state.water;

  // Low, translucent trailing wake spray behind/below floats (~45% smaller radius, ~0.55 combined opacity).
  for (const s of sprayPuffs) {
    const p = projectPoint(cam, s.x, 0, s.z);
    if (!p) continue;
    const t = s.age / s.life;
    const r = Math.max(2.5, Math.min(28, s.size * p.scale * 0.44 * (0.60 + t * 0.60)));
    const py = p.y + 34 + r * 0.45;
    const alpha = Math.max(0, (1 - t) * 0.22);
    const grad = ctx.createRadialGradient(p.x, py, r * 0.1, p.x, py, r);
    grad.addColorStop(0, `rgba(232, 250, 255, ${alpha.toFixed(3)})`);
    grad.addColorStop(0.6, `rgba(176, 234, 255, ${(alpha * 0.65).toFixed(3)})`);
    grad.addColorStop(1, 'rgba(176, 234, 255, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(p.x, py, r * 1.15, r * 0.56, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Translucent rising steam (~40% smaller radius, ~0.5 opacity) drawn BEFORE blue water stream.
  for (const st of steamPuffs) {
    const p = projectPoint(cam, st.x, st.alt * WORLD.ftToWorldY, st.z);
    if (!p) continue;
    const t = st.age / st.life;
    const r = Math.max(5, Math.min(54, st.size * p.scale * 0.58 * (0.80 + t * 0.48)));
    const alpha = Math.max(0, (1 - t * 0.72) * 0.52);
    const grad = ctx.createRadialGradient(p.x - r * 0.14, p.y - r * 0.14, r * 0.14, p.x, p.y, r);
    grad.addColorStop(0, `rgba(248, 253, 255, ${alpha.toFixed(3)})`);
    grad.addColorStop(0.55, `rgba(222, 242, 252, ${(alpha * 0.78).toFixed(3)})`);
    grad.addColorStop(1, 'rgba(222, 242, 252, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Clearly visible BLUE falling water stream from belly to fire!
  for (const d of drops) {
    const p = projectPoint(cam, d.x, d.alt * WORLD.ftToWorldY, d.z);
    if (!p) continue;
    const r = Math.max(5, Math.min(26, d.radius * p.scale * 0.62));
    const tailY = r * 1.35;

    const grad = ctx.createLinearGradient(p.x, p.y - tailY, p.x, p.y + r * 0.65);
    grad.addColorStop(0, 'rgba(75, 227, 255, 0.24)');
    grad.addColorStop(0.45, 'rgba(30, 162, 242, 0.86)');
    grad.addColorStop(0.82, 'rgba(75, 227, 255, 0.92)');
    grad.addColorStop(1, 'rgba(210, 246, 255, 0.88)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y - tailY * 0.12, r * 0.95, tailY * 0.68, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(220, 248, 255, 0.80)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + r * 0.12, r * 0.62, r * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}
