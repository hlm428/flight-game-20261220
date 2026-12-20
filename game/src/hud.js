// Flown-instrument HUD for desktop (1280x720) and true phone portrait (720x1280).
// Giant ALT/SPD/HDG digits (>=9% frame height), readable secondary TANK/FIRES/HOUSES/CLOCK/WIND,
// cover-only one-line top title, and real portrait touch controls (steer pad, throttle slider, RELEASE).

import { FONTS, PALETTE, WATER } from './config.js';
import {
  drawAltimeterDial,
  drawBanner,
  drawCompassDial,
  drawGlassGlare,
  drawSpeedDial,
  drawWindArrow,
  roundRect,
} from './gauges.js';
import { computeGrade, computeReadout, STATUS_WIN } from './world.js';

export function formatClock(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem < 10 ? '0' : ''}${rem}`;
}

export function padHeading(deg) {
  const d = ((Math.round(deg) % 360) + 360) % 360;
  return String(d).padStart(3, '0');
}

// Shared layout geometry so portrait touch rendering and touch hit-testing stay 100% aligned.
export function getPortraitControlsLayout(W, H) {
  return {
    steer: { cx: 148, cy: H - 172, r: 108 },
    release: { x: 294, y: H - 238, w: 234, h: 136 },
    throttle: { x: W - 134, y: H - 294, w: 98, h: 248 },
    pause: { x: W - 82, y: 20, w: 62, h: 42 },
  };
}

function drawDesktopHud(ctx, state, r, W, H) {
  // 1. One-line cover title band ONLY on cover shot
  const topOffset = state.showCoverTitle ? 50 : 8;
  if (state.showCoverTitle) {
    ctx.fillStyle = 'rgba(12, 21, 32, 0.90)';
    ctx.fillRect(0, 0, W, 46);
    ctx.fillStyle = PALETTE.planeYellow;
    ctx.fillRect(0, 44, W, 3);
    ctx.font = `900 32px ${FONTS.display}`;
    ctx.fillStyle = PALETTE.hudText;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ASHFALL SCOOP', W * 0.5, 23);
  }

  // 2. Secondary Mission Strip (high-contrast, readable at 256x144 & 320x180)
  const yTop = topOffset;
  const cardH = 62;

  // TANK card (left)
  const tankX = 16;
  const tankW = state.shotMode === 'scoop' || r.scooping ? 360 : 300;
  roundRect(ctx, tankX, yTop, tankW, cardH, 10);
  ctx.fillStyle = PALETTE.hudPanel;
  ctx.fill();
  ctx.strokeStyle = r.scooping ? PALETTE.hudCyan : PALETTE.hudBezelLit;
  ctx.lineWidth = r.scooping ? 3 : 2;
  ctx.stroke();
  drawGlassGlare(ctx, tankX, yTop, tankW, cardH, 10);

  const tankStr = r.scooping || state.shotMode === 'scoop'
    ? `TANK ${r.tankGal}/${r.tankCap}  ${r.tankPct.toFixed(1)}%`
    : state.shotMode === 'release' || r.tankGal === 0
      ? `TANK ${r.tankGal}/${r.tankCap}`
      : `TANK ${r.tankGal} GAL`;
  ctx.font = `900 ${r.scooping || state.shotMode === 'scoop' ? 27 : 31}px ${FONTS.display}`;
  ctx.fillStyle = PALETTE.hudCyan;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(tankStr, tankX + 14, yTop + 6);

  const barX = tankX + 14;
  const barY = yTop + 43;
  const barW = tankW - 28;
  ctx.fillStyle = '#0c1520';
  roundRect(ctx, barX, barY, barW, 11, 5);
  ctx.fill();
  if (r.tankGal > 0) {
    ctx.fillStyle = r.scooping ? '#6ff0ff' : PALETTE.hudCyan;
    roundRect(ctx, barX, barY, Math.max(8, barW * (r.tankGal / r.tankCap)), 11, 5);
    ctx.fill();
  }

  // CLOCK + WIND card (center)
  const cwW = 356;
  const cwX = (W - cwW) * 0.5 - 10;
  roundRect(ctx, cwX, yTop, cwW, cardH, 10);
  ctx.fillStyle = PALETTE.hudPanel;
  ctx.fill();
  ctx.strokeStyle = PALETTE.hudBezelLit;
  ctx.lineWidth = 2;
  ctx.stroke();
  drawGlassGlare(ctx, cwX, yTop, cwW, cardH, 10);

  ctx.font = `900 34px ${FONTS.display}`;
  ctx.fillStyle = r.timeLeftSec <= 45 ? PALETTE.hudRed : PALETTE.hudText;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(formatClock(r.timeLeftSec), cwX + 16, yTop + cardH * 0.52);

  ctx.fillStyle = PALETTE.hudBezelLit;
  ctx.fillRect(cwX + 114, yTop + 11, 2, cardH - 22);

  ctx.font = `900 28px ${FONTS.display}`;
  ctx.fillStyle = PALETTE.hudAmber;
  ctx.fillText(`WIND ${r.windKt}KT`, cwX + 126, yTop + 23);
  drawWindArrow(ctx, cwX + cwW - 30, yTop + 31, 18, r.windDirDeg, PALETTE.hudAmber);

  if (r.nextWindIn > 0 && !state.showCoverTitle) {
    ctx.font = `700 15px ${FONTS.mono}`;
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.fillText(`NEXT ${formatClock(r.nextWindIn)} ${r.nextWindKt}KT`, cwX + 126, yTop + 49);
  } else if (state.showCoverTitle) {
    ctx.font = `700 15px ${FONTS.mono}`;
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.fillText(`SHIFT ${formatClock(r.nextWindIn)}`, cwX + 126, yTop + 49);
  }

  // FIRES n/12 + HOUSES n/73 cards (right)
  const houseW = 228;
  const fireW = 206;
  const houseX = W - 16 - houseW;
  const fireX = houseX - 10 - fireW;

  roundRect(ctx, fireX, yTop, fireW, cardH, 10);
  ctx.fillStyle = PALETTE.hudPanel;
  ctx.fill();
  ctx.strokeStyle = PALETTE.fireMid;
  ctx.lineWidth = 2.2;
  ctx.stroke();
  drawGlassGlare(ctx, fireX, yTop, fireW, cardH, 10);
  ctx.font = `900 32px ${FONTS.display}`;
  ctx.fillStyle = PALETTE.fireMid;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`FIRES ${r.activeFires}/${r.totalFires}`, fireX + fireW * 0.5, yTop + cardH * 0.53);

  roundRect(ctx, houseX, yTop, houseW, cardH, 10);
  ctx.fillStyle = PALETTE.hudPanel;
  ctx.fill();
  ctx.strokeStyle = PALETTE.hudGreen;
  ctx.lineWidth = 2.2;
  ctx.stroke();
  drawGlassGlare(ctx, houseX, yTop, houseW, cardH, 10);
  ctx.font = `900 31px ${FONTS.display}`;
  ctx.fillStyle = PALETTE.hudGreen;
  ctx.fillText(`HOUSES ${r.standingHouses}/${r.totalHouses}`, houseX + houseW * 0.5, yTop + cardH * 0.53);

  // 3. Contextual Action Banner
  const bannerY = yTop + cardH + 14;
  if (state.banner) {
    drawBanner(ctx, state.banner.text, state.banner.tone, W * 0.5, bannerY, 1.0);
  } else if (r.scooping) {
    drawBanner(ctx, 'SCOOP ACTIVE', 'cyan', W * 0.5, bannerY, 1.0);
  } else if (r.stalling) {
    drawBanner(ctx, 'STALL — NOSE DOWN', 'red', W * 0.5, bannerY, 0.92);
  } else if (r.hullHeat > 70) {
    drawBanner(ctx, `HULL HEAT ${r.hullHeat}%`, 'red', W * 0.5, bannerY, 0.92);
  } else if (state.plane.refueling) {
    drawBanner(ctx, 'STRIP REFUELING', 'green', W * 0.5, bannerY, 0.9);
  }

  // 4. Bottom Lit Flown Avionics Strip (giant 72px = 10% frame height digits + analog dials + glare)
  const panelH = 126;
  const panelY = H - panelH;
  const panelGrad = ctx.createLinearGradient(0, panelY, 0, H);
  panelGrad.addColorStop(0, 'rgba(20, 31, 44, 0.94)');
  panelGrad.addColorStop(1, 'rgba(10, 16, 24, 0.98)');
  ctx.fillStyle = panelGrad;
  ctx.fillRect(0, panelY, W, panelH);
  ctx.fillStyle = PALETTE.hudBezelLit;
  ctx.fillRect(0, panelY, W, 3);

  // SPD instrument
  drawSpeedDial(ctx, 74, panelY + 64, 48, r.spdKt);
  roundRect(ctx, 132, panelY + 14, 240, 98, 10);
  ctx.fillStyle = '#0c151f';
  ctx.fill();
  ctx.strokeStyle = r.stalling ? PALETTE.hudRed : PALETTE.hudBezelLit;
  ctx.lineWidth = 2;
  ctx.stroke();
  drawGlassGlare(ctx, 132, panelY + 14, 240, 98, 10);

  ctx.font = `900 20px ${FONTS.mono}`;
  ctx.fillStyle = PALETTE.hudMuted;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('SPD', 144, panelY + 20);
  ctx.textAlign = 'right';
  ctx.fillText('KT', 360, panelY + 20);
  ctx.font = `900 72px ${FONTS.display}`;
  ctx.fillStyle = r.stalling ? PALETTE.hudRed : PALETTE.hudText;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(String(r.spdKt), 252, panelY + 102);

  // HDG instrument
  drawCompassDial(ctx, 470, panelY + 64, 48, r.hdgDeg, state);
  roundRect(ctx, 528, panelY + 14, 226, 98, 10);
  ctx.fillStyle = '#0c151f';
  ctx.fill();
  ctx.strokeStyle = PALETTE.hudBezelLit;
  ctx.lineWidth = 2;
  ctx.stroke();
  drawGlassGlare(ctx, 528, panelY + 14, 226, 98, 10);

  ctx.font = `900 20px ${FONTS.mono}`;
  ctx.fillStyle = PALETTE.hudCyan;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('HDG', 540, panelY + 20);
  ctx.textAlign = 'right';
  ctx.fillText('DEG', 742, panelY + 20);
  ctx.font = `900 72px ${FONTS.display}`;
  ctx.fillStyle = PALETTE.hudCyan;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(padHeading(r.hdgDeg), 641, panelY + 102);

  // ALT instrument
  drawAltimeterDial(ctx, 846, panelY + 64, 48, r.altFt);
  roundRect(ctx, 904, panelY + 14, 248, 98, 10);
  ctx.fillStyle = '#0c151f';
  ctx.fill();
  ctx.strokeStyle = r.altFt < WATER.scoopAltMax && state.plane.overLake ? PALETTE.hudCyan : PALETTE.hudBezelLit;
  ctx.lineWidth = 2;
  ctx.stroke();
  drawGlassGlare(ctx, 904, panelY + 14, 248, 98, 10);

  ctx.font = `900 20px ${FONTS.mono}`;
  ctx.fillStyle = PALETTE.hudAmber;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('ALT', 916, panelY + 20);
  ctx.textAlign = 'right';
  ctx.fillText('FT', 1140, panelY + 20);
  ctx.font = `900 72px ${FONTS.display}`;
  ctx.fillStyle = PALETTE.planeYellow;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(String(r.altFt), 1028, panelY + 102);

  // FUEL & HEAT meters
  const meters = [
    { label: 'FUEL', val: r.fuelPct, color: r.fuelPct < 20 ? PALETTE.hudRed : PALETTE.hudGreen, x: 1170 },
    { label: 'HEAT', val: r.hullHeat, color: r.hullHeat > 70 ? PALETTE.hudRed : r.hullHeat > 40 ? PALETTE.hudAmber : PALETTE.hudCyan, x: 1222 },
  ];
  for (const m of meters) {
    ctx.fillStyle = '#0c151f';
    roundRect(ctx, m.x, panelY + 16, 40, 74, 6);
    ctx.fill();
    ctx.strokeStyle = PALETTE.hudBezelLit;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    const fh = Math.max(0, Math.min(1, m.val / 100)) * 66;
    if (fh > 1) {
      ctx.fillStyle = m.color;
      roundRect(ctx, m.x + 4, panelY + 86 - fh, 32, fh, 4);
      ctx.fill();
    }
    ctx.font = `900 13px ${FONTS.mono}`;
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(m.label, m.x + 20, panelY + 95);
  }
}

function drawPortraitHud(ctx, state, r, W, H, inputVisual) {
  const pad = 16;
  const topY = 18;
  const colW = (W - pad * 4) / 3;

  // Row 1: Stacked giant primary flight strip (ALT / SPD / HDG)
  const primaryCards = [
    { label: 'ALT', unit: 'FT',  val: String(r.altFt),      color: PALETTE.planeYellow },
    { label: 'SPD', unit: 'KT',  val: String(r.spdKt),      color: r.stalling ? PALETTE.hudRed : PALETTE.hudText },
    { label: 'HDG', unit: 'DEG', val: padHeading(r.hdgDeg), color: PALETTE.hudCyan },
  ];
  for (let i = 0; i < 3; i += 1) {
    const c = primaryCards[i];
    const x = pad + i * (colW + pad);
    roundRect(ctx, x, topY, colW, 114, 14);
    ctx.fillStyle = PALETTE.hudPanel;
    ctx.fill();
    ctx.strokeStyle = PALETTE.hudBezelLit;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    drawGlassGlare(ctx, x, topY, colW, 114, 14);

    ctx.font = `900 20px ${FONTS.mono}`;
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(c.label, x + 12, topY + 10);
    ctx.textAlign = 'right';
    ctx.fillText(c.unit, x + colW - 12, topY + 10);

    ctx.font = `900 66px ${FONTS.display}`;
    ctx.fillStyle = c.color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(c.val, x + colW * 0.5, topY + 100);
  }

  // Row 2: Mission counters
  const row2Y = topY + 126;
  const secCards = [
    { text: `TANK ${r.tankGal}`, color: PALETTE.hudCyan },
    { text: `FIRES ${r.activeFires}/${r.totalFires}`, color: PALETTE.fireMid },
    { text: `HOUSES ${r.standingHouses}/${r.totalHouses}`, color: PALETTE.hudGreen },
  ];
  for (let i = 0; i < 3; i += 1) {
    const c = secCards[i];
    const x = pad + i * (colW + pad);
    roundRect(ctx, x, row2Y, colW, 66, 12);
    ctx.fillStyle = PALETTE.hudPanel;
    ctx.fill();
    ctx.strokeStyle = c.color;
    ctx.lineWidth = 2;
    ctx.stroke();
    drawGlassGlare(ctx, x, row2Y, colW, 66, 12);

    ctx.font = `900 26px ${FONTS.display}`;
    ctx.fillStyle = c.color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(c.text, x + colW * 0.5, row2Y + 34);
  }

  // Row 3: Clock + Wind arrow + Fuel/Heat
  const row3Y = row2Y + 76;
  roundRect(ctx, pad, row3Y, W - pad * 2, 52, 12);
  ctx.fillStyle = PALETTE.hudPanel;
  ctx.fill();
  ctx.strokeStyle = PALETTE.hudBezelLit;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.font = `900 28px ${FONTS.display}`;
  ctx.fillStyle = PALETTE.hudText;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(formatClock(r.timeLeftSec), pad + 18, row3Y + 27);

  ctx.fillStyle = PALETTE.hudAmber;
  ctx.fillText(`WIND ${r.windKt}KT`, pad + 145, row3Y + 27);
  drawWindArrow(ctx, pad + 324, row3Y + 26, 15, r.windDirDeg, PALETTE.hudAmber);

  ctx.font = `900 21px ${FONTS.mono}`;
  ctx.fillStyle = PALETTE.hudGreen;
  ctx.fillText(`FUEL ${r.fuelPct}%`, pad + 382, row3Y + 27);
  ctx.fillStyle = r.hullHeat > 70 ? PALETTE.hudRed : PALETTE.hudCyan;
  ctx.fillText(`HEAT ${r.hullHeat}%`, pad + 530, row3Y + 27);

  if (state.banner) {
    drawBanner(ctx, state.banner.text, state.banner.tone, W * 0.5, row3Y + 64, 0.92);
  } else if (r.scooping) {
    drawBanner(ctx, 'SCOOP ACTIVE', 'cyan', W * 0.5, row3Y + 64, 0.92);
  }

  // Bottom Ergonomic Touch Control Deck
  const deckY = H - 332;
  const deckGrad = ctx.createLinearGradient(0, deckY, 0, H);
  deckGrad.addColorStop(0, 'rgba(14, 22, 32, 0.88)');
  deckGrad.addColorStop(1, 'rgba(8, 13, 20, 0.97)');
  ctx.fillStyle = deckGrad;
  ctx.fillRect(0, deckY, W, 332);
  ctx.fillStyle = PALETTE.hudBezelLit;
  ctx.fillRect(0, deckY, W, 3);

  const layout = getPortraitControlsLayout(W, H);

  // Virtual Steer Pad
  const st = layout.steer;
  ctx.save();
  ctx.fillStyle = 'rgba(20, 34, 48, 0.92)';
  ctx.beginPath();
  ctx.arc(st.cx, st.cy, st.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PALETTE.hudCyan;
  ctx.lineWidth = 3.5;
  ctx.stroke();

  ctx.strokeStyle = 'rgba(160, 210, 235, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(st.cx - st.r + 18, st.cy);
  ctx.lineTo(st.cx + st.r - 18, st.cy);
  ctx.moveTo(st.cx, st.cy - st.r + 18);
  ctx.lineTo(st.cx, st.cy + st.r - 18);
  ctx.stroke();

  ctx.fillStyle = PALETTE.hudMuted;
  ctx.font = `900 18px ${FONTS.mono}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('CLIMB', st.cx, st.cy - st.r + 24);
  ctx.fillText('DIVE', st.cx, st.cy + st.r - 22);
  ctx.fillText('L', st.cx - st.r + 22, st.cy);
  ctx.fillText('R', st.cx + st.r - 22, st.cy);

  const puckX = st.cx + (inputVisual?.roll ?? 0) * (st.r * 0.48);
  const puckY = st.cy - (inputVisual?.pitch ?? 0) * (st.r * 0.48);
  ctx.fillStyle = PALETTE.planeYellow;
  ctx.beginPath();
  ctx.arc(puckX, puckY, 32, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#14202c';
  ctx.font = `900 15px ${FONTS.display}`;
  ctx.fillText('STEER', puckX, puckY + 1);
  ctx.restore();

  // Big RELEASE Button
  const rel = layout.release;
  const canDrop = r.tankGal > 0;
  roundRect(ctx, rel.x, rel.y, rel.w, rel.h, 24);
  const relGrad = ctx.createLinearGradient(rel.x, rel.y, rel.x, rel.y + rel.h);
  if (r.dropping) {
    relGrad.addColorStop(0, '#49e5ff');
    relGrad.addColorStop(1, '#0d88b8');
  } else if (canDrop) {
    relGrad.addColorStop(0, '#ff8d24');
    relGrad.addColorStop(1, '#d93818');
  } else {
    relGrad.addColorStop(0, '#364452');
    relGrad.addColorStop(1, '#202b36');
  }
  ctx.fillStyle = relGrad;
  ctx.fill();
  ctx.strokeStyle = canDrop ? '#fff2cc' : PALETTE.hudBezelLit;
  ctx.lineWidth = 4;
  ctx.stroke();
  drawGlassGlare(ctx, rel.x, rel.y, rel.w, rel.h, 24);

  ctx.fillStyle = '#ffffff';
  ctx.font = `900 38px ${FONTS.display}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('RELEASE', rel.x + rel.w * 0.5, rel.y + rel.h * 0.40);
  ctx.font = `900 22px ${FONTS.mono}`;
  ctx.fillStyle = canDrop ? '#fff6d8' : PALETTE.hudMuted;
  ctx.fillText(`${r.tankGal} / ${r.tankCap} GAL`, rel.x + rel.w * 0.5, rel.y + rel.h * 0.74);

  // Vertical Throttle Slider
  const thr = layout.throttle;
  roundRect(ctx, thr.x, thr.y, thr.w, thr.h, 16);
  ctx.fillStyle = '#0e1824';
  ctx.fill();
  ctx.strokeStyle = PALETTE.hudBezelLit;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  const slotX = thr.x + thr.w * 0.5;
  const slotTop = thr.y + 34;
  const slotBot = thr.y + thr.h - 36;
  ctx.strokeStyle = '#2c4054';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(slotX, slotTop);
  ctx.lineTo(slotX, slotBot);
  ctx.stroke();

  const thrVal = state.plane.throttle;
  const handleY = slotBot - thrVal * (slotBot - slotTop);
  ctx.strokeStyle = PALETTE.hudGreen;
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(slotX, slotBot);
  ctx.lineTo(slotX, handleY);
  ctx.stroke();

  roundRect(ctx, thr.x + 12, handleY - 18, thr.w - 24, 36, 10);
  ctx.fillStyle = PALETTE.planeYellow;
  ctx.fill();
  ctx.strokeStyle = PALETTE.planeRed;
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.font = `900 15px ${FONTS.mono}`;
  ctx.fillStyle = PALETTE.hudText;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText('THR', slotX, thr.y + 8);
  ctx.textBaseline = 'bottom';
  ctx.fillStyle = PALETTE.hudAmber;
  ctx.fillText(`${Math.round(thrVal * 100)}%`, slotX, thr.y + thr.h - 8);
}

function drawOverlay(ctx, screen, state, best, W, H, portrait) {
  if (screen === 'play') return;
  const r = computeReadout(state);

  if (screen === 'title') {
    const pw = portrait ? W - 64 : 620;
    const ph = portrait ? 320 : 250;
    const x = (W - pw) * 0.5;
    const y = portrait ? H * 0.34 : H * 0.27;
    roundRect(ctx, x, y, pw, ph, 18);
    ctx.fillStyle = 'rgba(12, 21, 32, 0.88)';
    ctx.fill();
    ctx.strokeStyle = PALETTE.planeYellow;
    ctx.lineWidth = 3;
    ctx.stroke();
    drawGlassGlare(ctx, x, y, pw, ph, 18);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = `900 ${portrait ? 48 : 54}px ${FONTS.display}`;
    ctx.fillStyle = PALETTE.planeYellow;
    ctx.fillText('ASHFALL SCOOP', W * 0.5, y + 24);

    ctx.font = `700 ${portrait ? 20 : 21}px ${FONTS.mono}`;
    ctx.fillStyle = PALETTE.hudText;
    ctx.fillText('SKIM LAKE <30FT (90-130KT) TO SCOOP 400 GAL', W * 0.5, y + 94);
    ctx.fillText('DOUSE 12 FIRES BEFORE 6:00 • PROTECT 73 HOUSES', W * 0.5, y + 124);

    ctx.font = `700 ${portrait ? 17 : 18}px ${FONTS.mono}`;
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.fillText('WASD / ARROWS: FLY  •  Q/E: THROTTLE  •  SPACE: RELEASE', W * 0.5, y + 162);

    const bw = 320;
    const bh = 48;
    roundRect(ctx, W * 0.5 - bw * 0.5, y + ph - 66, bw, bh, 12);
    ctx.fillStyle = PALETTE.planeYellow;
    ctx.fill();
    ctx.font = `900 24px ${FONTS.display}`;
    ctx.fillStyle = '#121b26';
    ctx.textBaseline = 'middle';
    ctx.fillText('SPACE / TAP TO FLY', W * 0.5, y + ph - 42);
    return;
  }

  ctx.fillStyle = 'rgba(8, 14, 22, 0.62)';
  ctx.fillRect(0, 0, W, H);

  const pw = portrait ? W - 64 : 600;
  const ph = screen === 'paused' ? 210 : 340;
  const x = (W - pw) * 0.5;
  const y = (H - ph) * 0.5;
  roundRect(ctx, x, y, pw, ph, 18);
  ctx.fillStyle = 'rgba(14, 22, 32, 0.94)';
  ctx.fill();
  const accent = screen === 'paused'
    ? PALETTE.hudCyan
    : state.status === STATUS_WIN
      ? PALETTE.hudGreen
      : PALETTE.hudRed;
  ctx.strokeStyle = accent;
  ctx.lineWidth = 3.5;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';

  if (screen === 'paused') {
    ctx.font = `900 44px ${FONTS.display}`;
    ctx.fillStyle = PALETTE.hudCyan;
    ctx.fillText('PAUSED', W * 0.5, y + 30);
    ctx.font = `700 20px ${FONTS.mono}`;
    ctx.fillStyle = PALETTE.hudText;
    ctx.fillText('PRESS P / SPACE TO RESUME  •  R TO RESTART', W * 0.5, y + 116);
    return;
  }

  const isWin = state.status === STATUS_WIN;
  const gradeInfo = computeGrade(state);
  ctx.font = `900 46px ${FONTS.display}`;
  ctx.fillStyle = isWin ? PALETTE.hudGreen : PALETTE.hudRed;
  ctx.fillText(isWin ? `MISSION COMPLETE — GRADE ${gradeInfo.grade}` : 'MISSION FAILED', W * 0.5, y + 26);

  ctx.font = `700 22px ${FONTS.mono}`;
  ctx.fillStyle = PALETTE.hudText;
  if (!isWin && state.loseReason) {
    ctx.fillStyle = PALETTE.hudAmber;
    ctx.fillText(state.loseReason, W * 0.5, y + 92);
    ctx.fillStyle = PALETTE.hudText;
  }

  const lines = [
    `FIRES DOUSED: ${r.dousedFires} / ${r.totalFires}`,
    `HOUSES SAVED: ${r.standingHouses} / ${r.totalHouses}`,
    `DROP ACCURACY: ${r.accuracyPct}%   •   TIME LEFT: ${formatClock(r.timeLeftSec)}`,
    `BEST HOUSES SAVED: ${best} / ${r.totalHouses}`,
  ];
  let ly = isWin ? y + 98 : y + 132;
  for (const line of lines) {
    ctx.fillText(line, W * 0.5, ly);
    ly += 34;
  }

  roundRect(ctx, W * 0.5 - 165, y + ph - 66, 330, 48, 12);
  ctx.fillStyle = PALETTE.planeYellow;
  ctx.fill();
  ctx.font = `900 24px ${FONTS.display}`;
  ctx.fillStyle = '#121b26';
  ctx.textBaseline = 'middle';
  ctx.fillText('SPACE / TAP TO FLY AGAIN', W * 0.5, y + ph - 42);
}

export function drawHud(ctx, state, screen, best, W, H, portrait, inputVisual) {
  const r = computeReadout(state);
  if (portrait) {
    drawPortraitHud(ctx, state, r, W, H, inputVisual);
  } else {
    drawDesktopHud(ctx, state, r, W, H);
  }
  drawOverlay(ctx, screen, state, best, W, H, portrait);
}
