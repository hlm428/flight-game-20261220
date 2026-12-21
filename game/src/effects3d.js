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
  // Compact dark smoke column rising mostly straight up from each fire (drawn BEFORE
  // aircraft, so it can never hide the bomber). Narrower, darker and far less
  // wind-drifted than the old warm-grey puffs, so at thumbnail size each cluster
  // reads as ground fire + smoke instead of an orange cone, without spreading
  // over the lake, runway or plane.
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
    for (let i = puffCount; i >= 0; i -= 1) {
      const t = i / puffCount;
      const altY = t * f.smokeHeight * WORLD.ftToWorldY * 0.7;
      const drift = t * (26 + wind.speedKt * 1.7);
      const sway = Math.sin(f.phase * 0.45 + i * 1.1) * 6 * t;
      const wx = f.frontX + wux * drift - wuz * sway;
      const wz = f.frontZ + wuz * drift + wux * sway;
      const pp = projectPoint(cam, wx, altY, wz);
      if (!pp || pp.depth < 95) continue;

      const rad = (14 + t * 21) * pp.scale * (f.kind === 'crown' ? 1.18 : 1.0);
      if (rad < 3) continue;
      const alpha = (0.54 - t * 0.24) * (0.65 + 0.35 * f.intensity);
      ctx.fillStyle = `rgba(54, 49, 46, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(pp.x, pp.y, rad, rad * 0.84, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = `rgba(112, 104, 98, ${(alpha * 0.5).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(pp.x - rad * 0.18, pp.y - rad * 0.22, rad * 0.55, rad * 0.46, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// Deterministic 0..1 hash so each fire keeps its own irregular silhouette
// frame to frame (no Math.random flicker, screenshots stay reproducible).
function flameHash(id, i, salt) {
  const v = Math.sin((id + 1) * 12.9898 + i * 78.233 + salt * 37.719) * 43758.5453;
  return v - Math.floor(v);
}

export function drawFires(ctx, cam, state) {
  const sorted = state.fires
    .filter((f) => f.active)
    .map((f) => ({ f, p: projectPoint(cam, f.frontX, 6, f.frontZ) }))
    .filter((e) => e.p && e.p.depth < 2300)
    .sort((a, b) => b.p.depth - a.p.depth);

  for (const { f, p } of sorted) {
    const r = Math.max(4, f.spreadRadius * p.scale * 1.1);
    // Ground-hugging: roughly two-thirds of the old cone height, same footprint.
    const flameH = r * (f.kind === 'crown' ? 0.98 : f.kind === 'pine' ? 0.84 : 0.6) * (0.55 + 0.45 * f.intensity);

    // Charred base so the flames sit on burnt ground, inside the old footprint.
    ctx.fillStyle = 'rgba(40, 28, 21, 0.58)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + r * 0.1, r * 1.06, r * 0.32, 0, 0, Math.PI * 2);
    ctx.fill();

    // Red-orange base glow, same ellipse footprint as before, hotter at the core.
    const glow = ctx.createRadialGradient(p.x, p.y, r * 0.08, p.x, p.y, r * 1.65);
    glow.addColorStop(0, 'rgba(255, 176, 44, 0.86)');
    glow.addColorStop(0.45, 'rgba(242, 72, 18, 0.62)');
    glow.addColorStop(0.78, 'rgba(198, 32, 10, 0.32)');
    glow.addColorStop(1, 'rgba(198, 32, 10, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, r * 1.65, r * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();

    // Irregular faceted tongues: varied height/width/lean per tongue, jagged
    // notched edges instead of smooth symmetric cones. Same cluster count and
    // horizontal span as before; only the silhouette changes.
    const tongues = f.kind === 'crown' ? 9 : f.kind === 'pine' ? 7 : 6;
    const outerShades = [PALETTE.fireOuter, '#c92a10', '#f04a16'];
    for (let i = 0; i < tongues; i += 1) {
      const frac = (i / (tongues - 1) - 0.5) * 1.5;
      const jitter = (flameHash(f.id, i, 1) - 0.5) * 0.16;
      const fx = p.x + (frac + jitter) * r;
      const hVar = 0.42 + flameHash(f.id, i, 2) * 0.73;
      const flicker = 0.94 + 0.1 * Math.sin(f.phase * 1.3 + i * 2.3);
      const fh = Math.max(r * 0.22, flameH * hVar * flicker);
      const fw = r * (0.24 + flameHash(f.id, i, 3) * 0.17);
      const lean = (flameHash(f.id, i, 4) - 0.5) * r * 0.44
        + Math.sin(f.phase + i * 1.7) * r * 0.05;
      const baseY = p.y + r * 0.14;

      ctx.fillStyle = outerShades[Math.floor(flameHash(f.id, i, 5) * 3) % 3];
      ctx.beginPath();
      ctx.moveTo(fx - fw, baseY);
      ctx.lineTo(fx - fw * 0.52, baseY - fh * 0.36);
      ctx.lineTo(fx - fw * 0.8, baseY - fh * 0.57);
      ctx.lineTo(fx + lean, baseY - fh);
      ctx.lineTo(fx + fw * 0.28, baseY - fh * 0.64);
      ctx.lineTo(fx + fw * 0.74, baseY - fh * 0.4);
      ctx.lineTo(fx + fw, baseY);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = PALETTE.fireMid;
      ctx.beginPath();
      ctx.moveTo(fx - fw * 0.58, baseY);
      ctx.lineTo(fx - fw * 0.3, baseY - fh * 0.3);
      ctx.lineTo(fx - fw * 0.44, baseY - fh * 0.46);
      ctx.lineTo(fx + lean * 0.6, baseY - fh * 0.72);
      ctx.lineTo(fx + fw * 0.18, baseY - fh * 0.44);
      ctx.lineTo(fx + fw * 0.44, baseY - fh * 0.26);
      ctx.lineTo(fx + fw * 0.58, baseY);
      ctx.closePath();
      ctx.fill();

      // Bright core hugging the ground line.
      ctx.fillStyle = PALETTE.fireCore;
      ctx.beginPath();
      ctx.ellipse(fx, baseY - fh * 0.13, fw * 0.3, Math.max(1.2, fh * 0.17), 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Two ember specks per fire, inside the existing footprint.
    ctx.fillStyle = 'rgba(255, 214, 92, 0.92)';
    for (let i = 0; i < 2; i += 1) {
      const ex = p.x + (flameHash(f.id, i, 6) - 0.5) * r * 1.3;
      const ey = p.y - flameH * (0.55 + flameHash(f.id, i, 7) * 0.55);
      ctx.beginPath();
      ctx.arc(ex, ey, Math.max(1, r * 0.045), 0, Math.PI * 2);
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
