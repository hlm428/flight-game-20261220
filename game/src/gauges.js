// Flown-instrument analog needle gauges, wind vector arrow, glass glare, and action banners.

import { FLIGHT, FONTS, PALETTE, WATER } from './config.js';

export function roundRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

export function drawGlassGlare(ctx, x, y, w, h, r = 10) {
  ctx.save();
  roundRect(ctx, x, y, w, h, r);
  ctx.clip();
  const glare = ctx.createLinearGradient(x, y, x + w * 0.65, y + h * 0.9);
  glare.addColorStop(0, 'rgba(255, 255, 255, 0.14)');
  glare.addColorStop(0.38, 'rgba(255, 255, 255, 0.04)');
  glare.addColorStop(0.4, 'rgba(255, 255, 255, 0)');
  glare.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = glare;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}

function drawDialBase(ctx, cx, cy, r) {
  ctx.save();
  ctx.fillStyle = '#182330';
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PALETTE.hudBezelLit;
  ctx.lineWidth = 3;
  ctx.stroke();

  const face = ctx.createRadialGradient(cx - r * 0.25, cy - r * 0.25, r * 0.1, cx, cy, r);
  face.addColorStop(0, '#1e2f40');
  face.addColorStop(1, '#0c131c');
  ctx.fillStyle = face;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawDialGlare(ctx, cx, cy, r) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r - 3, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.11)';
  ctx.beginPath();
  ctx.ellipse(cx - r * 0.28, cy - r * 0.36, r * 0.72, r * 0.36, -0.42, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawSpeedDial(ctx, cx, cy, r, spdKt) {
  drawDialBase(ctx, cx, cy, r);
  const startA = Math.PI * 0.75;
  const sweep = Math.PI * 1.5;
  const toAngle = (kt) => startA + ((Math.max(40, Math.min(185, kt)) - 40) / 145) * sweep;

  // Red stall zone (40-65 kt)
  ctx.strokeStyle = PALETTE.hudRed;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 10, toAngle(40), toAngle(FLIGHT.stallSpeed));
  ctx.stroke();

  // Green scoop zone (90-130 kt)
  ctx.strokeStyle = PALETTE.hudGreen;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 10, toAngle(WATER.scoopSpeedMin), toAngle(WATER.scoopSpeedMax));
  ctx.stroke();

  // High speed amber band
  ctx.strokeStyle = PALETTE.hudAmber;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 10, toAngle(155), toAngle(185));
  ctx.stroke();

  // Tick marks
  ctx.strokeStyle = 'rgba(235, 246, 255, 0.75)';
  ctx.lineWidth = 2;
  for (let kt = 50; kt <= 180; kt += 15) {
    const a = toAngle(kt);
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (r - 17), cy + Math.sin(a) * (r - 17));
    ctx.lineTo(cx + Math.cos(a) * (r - 6), cy + Math.sin(a) * (r - 6));
    ctx.stroke();
  }

  // Lit analog needle
  const na = toAngle(spdKt);
  ctx.strokeStyle = '#ffdf6b';
  ctx.lineWidth = 3.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(na) * 8, cy - Math.sin(na) * 8);
  ctx.lineTo(cx + Math.cos(na) * (r - 11), cy + Math.sin(na) * (r - 11));
  ctx.stroke();

  ctx.fillStyle = '#dfe8f0';
  ctx.beginPath();
  ctx.arc(cx, cy, 5, 0, Math.PI * 2);
  ctx.fill();
  drawDialGlare(ctx, cx, cy, r);
}

export function drawCompassDial(ctx, cx, cy, r, hdgDeg, state) {
  drawDialBase(ctx, cx, cy, r);
  const hRad = (hdgDeg * Math.PI) / 180;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-hRad);

  for (let d = 0; d < 360; d += 15) {
    const a = ((d - 90) * Math.PI) / 180;
    const major = d % 90 === 0;
    const inner = major ? r - 18 : r - 12;
    ctx.strokeStyle = major ? PALETTE.hudCyan : 'rgba(220, 236, 250, 0.55)';
    ctx.lineWidth = major ? 2.5 : 1.5;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
    ctx.lineTo(Math.cos(a) * (r - 5), Math.sin(a) * (r - 5));
    ctx.stroke();
  }

  // Nearest active fire bug (orange) & lake bug (cyan)
  let nearest = null;
  let bestD = Infinity;
  for (const f of state.fires) {
    if (!f.active) continue;
    const dist = Math.hypot(f.frontX - state.plane.x, f.frontZ - state.plane.z);
    if (dist < bestD) { bestD = dist; nearest = f; }
  }
  if (nearest) {
    const ba = Math.atan2(nearest.frontX - state.plane.x, nearest.frontZ - state.plane.z) - Math.PI * 0.5;
    ctx.fillStyle = PALETTE.fireMid;
    ctx.beginPath();
    ctx.arc(Math.cos(ba) * (r - 12), Math.sin(ba) * (r - 12), 5, 0, Math.PI * 2);
    ctx.fill();
  }

  const lakeA = Math.atan2(state.terrain.lake.cx - state.plane.x, state.terrain.lake.cz - state.plane.z) - Math.PI * 0.5;
  ctx.fillStyle = PALETTE.hudCyan;
  ctx.beginPath();
  ctx.arc(Math.cos(lakeA) * (r - 12), Math.sin(lakeA) * (r - 12), 4.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  // Lubber mark & miniature aircraft silhouette
  ctx.fillStyle = PALETTE.planeYellow;
  ctx.beginPath();
  ctx.moveTo(cx, cy - r + 4);
  ctx.lineTo(cx - 5, cy - r + 13);
  ctx.lineTo(cx + 5, cy - r + 13);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = PALETTE.planeYellow;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 11);
  ctx.lineTo(cx, cy + 10);
  ctx.moveTo(cx - 12, cy - 1);
  ctx.lineTo(cx + 12, cy - 1);
  ctx.moveTo(cx - 5, cy + 8);
  ctx.lineTo(cx + 5, cy + 8);
  ctx.stroke();

  drawDialGlare(ctx, cx, cy, r);
}

export function drawAltimeterDial(ctx, cx, cy, r, altFt) {
  drawDialBase(ctx, cx, cy, r);
  const startA = -Math.PI * 0.5;

  // Cyan scoop altitude zone (<30 ft)
  ctx.strokeStyle = PALETTE.hudCyan;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 10, startA, startA + 0.36);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(235, 246, 255, 0.75)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 10; i += 1) {
    const a = startA + (i / 10) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (r - 16), cy + Math.sin(a) * (r - 16));
    ctx.lineTo(cx + Math.cos(a) * (r - 6), cy + Math.sin(a) * (r - 6));
    ctx.stroke();
  }

  const thouA = startA + ((altFt % 10000) / 10000) * Math.PI * 2;
  const hundA = startA + ((altFt % 1000) / 1000) * Math.PI * 2;

  ctx.strokeStyle = PALETTE.hudAmber;
  ctx.lineWidth = 4.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(thouA) * (r - 22), cy + Math.sin(thouA) * (r - 22));
  ctx.stroke();

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(hundA) * 7, cy - Math.sin(hundA) * 7);
  ctx.lineTo(cx + Math.cos(hundA) * (r - 10), cy + Math.sin(hundA) * (r - 10));
  ctx.stroke();

  ctx.fillStyle = '#dfe8f0';
  ctx.beginPath();
  ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
  ctx.fill();
  drawDialGlare(ctx, cx, cy, r);
}

export function drawWindArrow(ctx, cx, cy, r, dirDeg, color) {
  const rad = (dirDeg * Math.PI) / 180;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rad);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, r * 0.72);
  ctx.lineTo(0, -r * 0.45);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.88);
  ctx.lineTo(-r * 0.46, -r * 0.22);
  ctx.lineTo(r * 0.46, -r * 0.22);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function drawBanner(ctx, text, tone, cx, y, scale = 1) {
  const palette = {
    cyan:  { bg: 'rgba(10, 62, 92, 0.92)',  border: PALETTE.hudCyan,  fg: '#e8fbff' },
    green: { bg: 'rgba(18, 76, 44, 0.94)',  border: PALETTE.hudGreen, fg: '#e8fff0' },
    amber: { bg: 'rgba(92, 54, 12, 0.92)',  border: PALETTE.hudAmber, fg: '#fff5d6' },
    red:   { bg: 'rgba(108, 22, 18, 0.94)', border: PALETTE.hudRed,   fg: '#ffeceb' },
  }[tone] || { bg: 'rgba(14, 22, 31, 0.92)', border: PALETTE.hudCyan, fg: '#ffffff' };

  ctx.save();
  ctx.font = `900 ${Math.round(32 * scale)}px ${FONTS.display}`;
  const tw = ctx.measureText(text).width;
  const pw = tw + 56 * scale;
  const ph = 52 * scale;
  const x = cx - pw * 0.5;

  ctx.shadowColor = 'rgba(0, 0, 0, 0.42)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 4;
  roundRect(ctx, x, y, pw, ph, 12 * scale);
  ctx.fillStyle = palette.bg;
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 3;
  ctx.stroke();
  drawGlassGlare(ctx, x, y, pw, ph, 12 * scale);

  ctx.fillStyle = palette.fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, cx, y + ph * 0.52);
  ctx.restore();
}
