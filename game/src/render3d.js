// Pseudo-3D camera projection and environment renderer:
// sky > mountains > terrain > lakes (+ airstrip & water-drop reticle).
// Focal 450, horizon 35% height, bright midday palette with Monument Valley faceted ridges.

import { PALETTE, VIEW, WORLD } from './config.js';
import { predictDropPoint } from './water.js';

export function buildCamera(state, W, H, portrait) {
  const plane = state.plane;
  const hdgRad = (plane.camHeading * Math.PI) / 180;
  const fx = Math.sin(hdgRad);
  const fz = Math.cos(hdgRad);
  const rx = Math.cos(hdgRad);
  const rz = -Math.sin(hdgRad);

  const camBack = plane.camAlt < 70 ? 118 : 162;
  const camX = plane.x - fx * camBack;
  const camZ = plane.z - fz * camBack;
  const camY = Math.max(20, plane.camAlt * WORLD.ftToWorldY + 25);

  const focal = portrait ? 380 : VIEW.focal;
  const horizonBase = H * (portrait ? 0.34 : VIEW.horizonRatio);
  const horizonY = horizonBase + plane.camPitch * (portrait ? 3.2 : 4.1);
  const rollRad = (-plane.camBank * 0.34 * Math.PI) / 180;

  return { W, H, cx: W * 0.5, horizonY, focal, rollRad, hdgRad, fx, fz, rx, rz, camX, camY, camZ, portrait };
}

export function projectPoint(cam, wx, wy, wz) {
  const dx = wx - cam.camX;
  const dz = wz - cam.camZ;
  const depth = dx * cam.fx + dz * cam.fz;
  if (depth <= 14) return null;
  const side = dx * cam.rx + dz * cam.rz;
  const scale = cam.focal / depth;
  return {
    x: cam.cx + side * scale,
    y: cam.horizonY + (cam.camY - wy) * scale,
    scale,
    depth,
  };
}

function projectPolygon(cam, pts, wy = 0) {
  const near = 24;
  const camPts = pts.map((p) => {
    const dx = p.x - cam.camX;
    const dz = p.z - cam.camZ;
    return {
      depth: dx * cam.fx + dz * cam.fz,
      side: dx * cam.rx + dz * cam.rz,
      wy: p.wy !== undefined ? p.wy : wy,
    };
  });

  const clipped = [];
  const n = camPts.length;
  for (let i = 0; i < n; i += 1) {
    const a = camPts[i];
    const b = camPts[(i + 1) % n];
    const aIn = a.depth >= near;
    const bIn = b.depth >= near;
    if (aIn && bIn) {
      clipped.push(b);
    } else if (aIn && !bIn) {
      const t = (near - a.depth) / (b.depth - a.depth);
      clipped.push({ depth: near, side: a.side + (b.side - a.side) * t, wy: a.wy + (b.wy - a.wy) * t });
    } else if (!aIn && bIn) {
      const t = (near - a.depth) / (b.depth - a.depth);
      clipped.push({ depth: near, side: a.side + (b.side - a.side) * t, wy: a.wy + (b.wy - a.wy) * t });
      clipped.push(b);
    }
  }

  if (clipped.length < 3) return null;
  return clipped.map((p) => {
    const scale = cam.focal / p.depth;
    return { x: cam.cx + p.side * scale, y: cam.horizonY + (cam.camY - p.wy) * scale };
  });
}

function tracePoly(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
}

export function drawSky(ctx, cam, state) {
  const { W, H, horizonY } = cam;
  const pad = Math.max(W, H) * 0.5;
  const skyGrad = ctx.createLinearGradient(0, -pad * 0.6, 0, horizonY + 18);
  skyGrad.addColorStop(0, PALETTE.skyTop);
  skyGrad.addColorStop(0.55, PALETTE.skyMid);
  skyGrad.addColorStop(1, PALETTE.skyHorizon);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(-pad, -pad, W + pad * 2, horizonY + pad + 26);

  // Midday sun
  let sunRel = 0.55 - cam.hdgRad;
  while (sunRel > Math.PI) sunRel -= Math.PI * 2;
  while (sunRel < -Math.PI) sunRel += Math.PI * 2;
  if (Math.abs(sunRel) < 1.35) {
    const sunX = cam.cx + Math.tan(sunRel) * cam.focal * 0.85;
    const sunY = horizonY - (cam.portrait ? 225 : 152);
    const glow = ctx.createRadialGradient(sunX, sunY, 12, sunX, sunY, 130);
    glow.addColorStop(0, PALETTE.sunCore);
    glow.addColorStop(0.26, PALETTE.sunGlow);
    glow.addColorStop(1, 'rgba(255, 250, 220, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 130, 0, Math.PI * 2);
    ctx.fill();
  }

  // Midday cumulus clouds
  for (const c of state.terrain.clouds) {
    let rel = c.angle - cam.hdgRad;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    if (Math.abs(rel) > 1.25) continue;
    const sx = cam.cx + rel * cam.focal * 1.15;
    const sy = horizonY - c.elev * (cam.portrait ? 540 : 420);
    ctx.fillStyle = PALETTE.cloudShade;
    ctx.beginPath();
    ctx.ellipse(sx, sy + 6, c.width * 0.52, c.height * 0.44, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.cloudLit;
    ctx.beginPath();
    ctx.ellipse(sx - c.width * 0.14, sy, c.width * 0.34, c.height * 0.48, 0, 0, Math.PI * 2);
    ctx.ellipse(sx + c.width * 0.16, sy + 2, c.width * 0.28, c.height * 0.42, 0, 0, Math.PI * 2);
    ctx.ellipse(sx, sy - c.height * 0.16, c.width * 0.26, c.height * 0.44, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawMountains(ctx, cam, state) {
  const { W, horizonY } = cam;
  const layers = state.terrain.mountains;
  const styles = [
    { lit: PALETTE.mtnFarLit,  shade: PALETTE.mtnFarShade,  haze: 'rgba(185, 233, 249, 0.26)' },
    { lit: PALETTE.mtnMidLit,  shade: PALETTE.mtnMidShade,  haze: 'rgba(170, 224, 240, 0.16)' },
    { lit: PALETTE.mtnNearLit, shade: PALETTE.mtnNearShade, haze: null },
  ];

  const span = W * 1.5;
  for (let li = 0; li < layers.length; li += 1) {
    const peaks = layers[li];
    const st = styles[li];
    const scaleH = cam.portrait ? 1.15 : 1.0;

    for (let i = 0; i < peaks.length; i += 1) {
      const p = peaks[i];
      let rel = p.angle - cam.hdgRad;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      if (Math.abs(rel) > 1.45) continue;

      const px = cam.cx + rel * cam.focal * 1.25;
      const ph = p.height * scaleH;
      const halfW = (li === 0 ? 155 : li === 1 ? 132 : 115) * (cam.portrait ? 0.9 : 1.0);
      const baseY = horizonY + 8;
      const topY = baseY - ph;

      ctx.fillStyle = st.lit;
      ctx.beginPath();
      ctx.moveTo(px - halfW, baseY);
      ctx.lineTo(px, topY);
      ctx.lineTo(px + halfW * 0.14, baseY);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = st.shade;
      ctx.beginPath();
      ctx.moveTo(px, topY);
      ctx.lineTo(px + halfW, baseY);
      ctx.lineTo(px + halfW * 0.14, baseY);
      ctx.closePath();
      ctx.fill();

      if (p.snow && ph > 138) {
        ctx.fillStyle = 'rgba(242, 250, 255, 0.78)';
        ctx.beginPath();
        ctx.moveTo(px, topY);
        ctx.lineTo(px - halfW * 0.22, topY + ph * 0.24);
        ctx.lineTo(px + halfW * 0.04, topY + ph * 0.2);
        ctx.closePath();
        ctx.fill();
      }
    }

    if (st.haze) {
      const hazeGrad = ctx.createLinearGradient(0, horizonY - 42, 0, horizonY + 12);
      hazeGrad.addColorStop(0, 'rgba(185, 233, 249, 0)');
      hazeGrad.addColorStop(1, st.haze);
      ctx.fillStyle = hazeGrad;
      ctx.fillRect(-span * 0.3, horizonY - 42, span, 56);
    }
  }
}

export function drawTerrain(ctx, cam, state) {
  const { W, H, horizonY } = cam;
  const pad = Math.max(W, H) * 0.5;

  const gGrad = ctx.createLinearGradient(0, horizonY, 0, H + pad * 0.4);
  gGrad.addColorStop(0, '#699e6b');
  gGrad.addColorStop(0.16, PALETTE.terrainLight);
  gGrad.addColorStop(0.55, PALETTE.terrainBase);
  gGrad.addColorStop(1, PALETTE.terrainShadow);
  ctx.fillStyle = gGrad;
  ctx.fillRect(-pad, horizonY, W + pad * 2, H - horizonY + pad);

  // Projected faceted contour meadows & pine valley facets
  const tile = 320;
  const gx0 = Math.floor(cam.camX / tile);
  const gz0 = Math.floor(cam.camZ / tile);
  for (let dz = -5; dz <= 6; dz += 1) {
    for (let dx = -5; dx <= 6; dx += 1) {
      const ix = gx0 + dx;
      const iz = gz0 + dz;
      const wx = ix * tile;
      const wz = iz * tile;
      const relD = (wx + tile * 0.5 - cam.camX) * cam.fx + (wz + tile * 0.5 - cam.camZ) * cam.fz;
      if (relD < -180 || relD > 2150) continue;

      const checker = (ix * 7 + iz * 13) & 3;
      if (checker === 0) continue;
      const poly = projectPolygon(cam, [
        { x: wx, z: wz },
        { x: wx + tile, z: wz },
        { x: wx + tile, z: wz + tile },
        { x: wx, z: wz + tile },
      ], 0);
      if (!poly) continue;
      tracePoly(ctx, poly);
      ctx.fillStyle = checker === 1
        ? 'rgba(138, 186, 102, 0.24)'
        : checker === 2
          ? 'rgba(42, 92, 58, 0.22)'
          : 'rgba(104, 154, 82, 0.16)';
      ctx.fill();
    }
  }

  // Winding creek feeding Mirror Lake
  const creek = [
    { x: -1200, z: 1200 },
    { x: -780,  z: 740 },
    { x: -460,  z: 240 },
    { x: -340,  z: 40 },
  ];
  ctx.strokeStyle = PALETTE.lakeShallow;
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  let started = false;
  ctx.beginPath();
  for (const pt of creek) {
    const p = projectPoint(cam, pt.x, 1, pt.z);
    if (!p) continue;
    if (!started) { ctx.moveTo(p.x, p.y); started = true; }
    else ctx.lineTo(p.x, p.y);
  }
  if (started) ctx.stroke();

  // Charred ground rings under fires
  for (const f of state.fires) {
    const p = projectPoint(cam, f.frontX, 2, f.frontZ);
    if (!p || p.depth > 2100) continue;
    const rx = f.spreadRadius * p.scale * 1.18;
    const ry = rx * 0.34;
    if (rx < 2) continue;
    ctx.fillStyle = f.active ? 'rgba(56, 36, 26, 0.72)' : 'rgba(54, 52, 50, 0.62)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawLakesAndLandmarks(ctx, cam, state) {
  const { lake, airstrip } = state.terrain;

  // Saturated alpine Mirror Lake with sandy rim & specular shimmer
  const shorePts = lake.points.map((pt) => ({
    x: lake.cx + (pt.x - lake.cx) * 1.07,
    z: lake.cz + (pt.z - lake.cz) * 1.07,
  }));
  const shorePoly = projectPolygon(cam, shorePts, 0);
  if (shorePoly) {
    tracePoly(ctx, shorePoly);
    ctx.fillStyle = PALETTE.lakeShore;
    ctx.fill();
  }

  const lakePoly = projectPolygon(cam, lake.points, 0);
  if (lakePoly) {
    tracePoly(ctx, lakePoly);
    const lGrad = ctx.createLinearGradient(0, cam.horizonY, 0, cam.H);
    lGrad.addColorStop(0, PALETTE.lakeShallow);
    lGrad.addColorStop(0.28, PALETTE.lakeMid);
    lGrad.addColorStop(1, PALETTE.lakeDeep);
    ctx.fillStyle = lGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(130, 232, 255, 0.55)';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.save();
    tracePoly(ctx, lakePoly);
    ctx.clip();
    for (let i = -5; i <= 5; i += 1) {
      for (let j = -2; j <= 2; j += 1) {
        const wx = lake.cx + i * 95 + Math.sin(state.elapsed * 1.4 + j * 2.1 + i) * 14;
        const wz = lake.cz + j * 64;
        const p = projectPoint(cam, wx, 0, wz);
        if (!p || p.depth > 1600) continue;
        const gw = Math.max(4, 34 * p.scale);
        const gh = Math.max(1.2, 3.2 * p.scale);
        ctx.fillStyle = PALETTE.lakeGlint;
        ctx.fillRect(p.x - gw * 0.5, p.y, gw, gh);
      }
    }
    ctx.restore();
  }

  // Scoop-lane buoys
  for (const b of lake.buoys) {
    const p = projectPoint(cam, b.x, 1, b.z);
    if (!p || p.depth > 1400) continue;
    const r = Math.max(2, Math.min(13, 7.5 * p.scale));
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + r * 0.4, r * 1.7, r * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff6a1a';
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(p.x - r * 0.25, p.y - r * 0.25, r * 0.35, 0, Math.PI * 2);
    ctx.fill();
  }

  // Ashfall Field Airstrip runway & hangar
  const rad = (airstrip.headingDeg * Math.PI) / 180;
  const fx = Math.sin(rad);
  const fz = Math.cos(rad);
  const rx = Math.cos(rad);
  const rz = -Math.sin(rad);
  const hl = airstrip.length * 0.5;
  const hw = airstrip.width * 0.5;

  const stripPoly = projectPolygon(cam, [
    { x: airstrip.x - fx * hl - rx * hw, z: airstrip.z - fz * hl - rz * hw },
    { x: airstrip.x - fx * hl + rx * hw, z: airstrip.z - fz * hl + rz * hw },
    { x: airstrip.x + fx * hl + rx * hw, z: airstrip.z + fz * hl + rz * hw },
    { x: airstrip.x + fx * hl - rx * hw, z: airstrip.z + fz * hl - rz * hw },
  ], 2);

  if (stripPoly) {
    tracePoly(ctx, stripPoly);
    ctx.fillStyle = PALETTE.runwayAsphalt;
    ctx.fill();
    ctx.strokeStyle = 'rgba(235, 240, 244, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.strokeStyle = PALETTE.runwayLine;
    for (let s = -0.82; s <= 0.82; s += 0.22) {
      const a = projectPoint(cam, airstrip.x + fx * hl * s, 2.5, airstrip.z + fz * hl * s);
      const b = projectPoint(cam, airstrip.x + fx * hl * (s + 0.11), 2.5, airstrip.z + fz * hl * (s + 0.11));
      if (!a || !b) continue;
      ctx.lineWidth = Math.max(1.2, 3.2 * a.scale);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    for (const end of [-0.92, 0.92]) {
      const l = projectPoint(cam, airstrip.x + fx * hl * end - rx * hw * 0.65, 2.5, airstrip.z + fz * hl * end - rz * hw * 0.65);
      const r = projectPoint(cam, airstrip.x + fx * hl * end + rx * hw * 0.65, 2.5, airstrip.z + fz * hl * end + rz * hw * 0.65);
      if (l && r) {
        ctx.lineWidth = Math.max(2, 5.5 * l.scale);
        ctx.beginPath();
        ctx.moveTo(l.x, l.y);
        ctx.lineTo(r.x, r.y);
        ctx.stroke();
      }
    }
  }

  const hp = projectPoint(cam, airstrip.hangarX, 2, airstrip.hangarZ);
  if (hp && hp.depth < 1900) {
    const hwPx = Math.max(6, 42 * hp.scale);
    const hhPx = Math.max(4, 22 * hp.scale);
    ctx.fillStyle = PALETTE.hangarWall;
    ctx.fillRect(hp.x - hwPx * 0.5, hp.y - hhPx, hwPx, hhPx);
    ctx.fillStyle = PALETTE.hangarRoof;
    ctx.beginPath();
    ctx.moveTo(hp.x - hwPx * 0.58, hp.y - hhPx);
    ctx.lineTo(hp.x, hp.y - hhPx * 1.55);
    ctx.lineTo(hp.x + hwPx * 0.58, hp.y - hhPx);
    ctx.closePath();
    ctx.fill();
  }

  // Ballistic water-drop target reticle during live play when carrying water
  if (state.water.tank > 15 && !state.water.scooping && !state.shotMode) {
    const pred = predictDropPoint(state.plane, state.terrain);
    const dp = projectPoint(cam, pred.x, pred.elev * WORLD.ftToWorldY + 2, pred.z);
    if (dp && dp.depth < 1400) {
      const rr = Math.max(10, 75 * dp.scale);
      ctx.save();
      ctx.strokeStyle = 'rgba(75, 227, 255, 0.78)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.ellipse(dp.x, dp.y, rr, rr * 0.36, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }
}
