// High-craft rear chase-view safety-yellow amphibious water-bomber (CL-415 silhouette):
// tail fin + cruciform stabilizer + tapered rear fuselage toward camera, forward-swept high wings,
// rear engine nacelles with prop discs seen from behind at wing leading edge, wingtip floats,
// altitude-scaled soft ground shadow, trailing scoop wake, and blue belly water-drop stream.

import { PALETTE } from './config.js';

function drawGroundShadow(ctx, cx, cy, rollRad, s, agl, portrait) {
  const altNorm = Math.min(1, Math.max(0, agl / 1250));
  // Shrink shadow with altitude and offset down-left with soft blur so altitude reads immediately.
  const shScale = s * (0.84 - altNorm * 0.50);
  const offX = -(14 + altNorm * (portrait ? 95 : 320));
  const offY = 20 + altNorm * (portrait ? 128 : 238);
  const alpha = 0.34 - altNorm * 0.04;
  const blurPx = 3 + altNorm * 4.5;

  ctx.save();
  ctx.translate(cx + offX, cy + offY);
  ctx.rotate(rollRad * 0.45);
  ctx.scale(1, 0.48);
  if ('filter' in ctx) ctx.filter = `blur(${blurPx.toFixed(1)}px)`;
  ctx.fillStyle = `rgba(12, 28, 22, ${alpha.toFixed(3)})`;

  // Swept wing shadow
  const hw = 224 * shScale;
  ctx.beginPath();
  ctx.moveTo(-hw, -26 * shScale);
  ctx.lineTo(-32 * shScale, -16 * shScale);
  ctx.lineTo(32 * shScale, -16 * shScale);
  ctx.lineTo(hw, -26 * shScale);
  ctx.lineTo(hw - 6 * shScale, -2 * shScale);
  ctx.lineTo(34 * shScale, 10 * shScale);
  ctx.lineTo(-34 * shScale, 10 * shScale);
  ctx.lineTo(-hw + 6 * shScale, -2 * shScale);
  ctx.closePath();
  ctx.fill();

  // Fuselage + cruciform tail shadow
  ctx.beginPath();
  ctx.ellipse(0, 10 * shScale, 22 * shScale, 62 * shScale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.rect(-74 * shScale, 42 * shScale, 148 * shScale, 16 * shScale);
  ctx.fill();
  ctx.restore();
}

export function drawAircraft(ctx, state, W, H, portrait) {
  const plane = state.plane;
  const water = state.water;

  // Wingspan ~36.5% desktop width (468px on 1280) and ~62% portrait width (446px on 720).
  const span = portrait ? W * 0.62 : W * 0.365;
  const s = span / 460;

  const agl = Math.max(0, plane.agl ?? plane.alt);
  const altNorm = Math.min(1, agl / 1250);

  const cx = W * 0.5 + plane.visualRoll * (portrait ? 0.8 : 1.15);
  // Altitude-coupled vertical framing: sits low near water when skimming, rises cleanly at high alt
  // so lake, fire line, and valley spread clearly below and ahead beyond the plane.
  const baseRatio = portrait
    ? 0.585 - altNorm * 0.055
    : 0.585 - altNorm * 0.245;
  const pitchOffset = -plane.visualPitch * (portrait ? 1.45 : 1.75);
  const cy = H * baseRatio + pitchOffset;
  const rollRad = (plane.visualRoll * 0.65 * Math.PI) / 180;

  // 0. Altitude-scaled soft ground shadow offset down-left (drawn beneath wakes & aircraft).
  if (agl > 4) {
    drawGroundShadow(ctx, cx, cy, rollRad, s, agl, portrait);
  }

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rollRad);

  // 1. Sleek trailing scoop wake behind & below twin floats and boat hull (translucent ~0.55).
  if (water.scooping) {
    for (const side of [-1, 1]) {
      const fx = side * 172 * s;
      const fy = 26 * s;
      const sprayGrad = ctx.createLinearGradient(fx, fy, fx + side * 22 * s, fy + 86 * s);
      sprayGrad.addColorStop(0, 'rgba(232, 250, 255, 0.56)');
      sprayGrad.addColorStop(0.5, 'rgba(154, 228, 255, 0.34)');
      sprayGrad.addColorStop(1, 'rgba(154, 228, 255, 0)');
      ctx.fillStyle = sprayGrad;
      ctx.beginPath();
      ctx.moveTo(fx - 7 * s, fy);
      ctx.lineTo(fx - 24 * s + side * 16 * s, fy + 86 * s);
      ctx.lineTo(fx + 24 * s + side * 16 * s, fy + 86 * s);
      ctx.lineTo(fx + 7 * s, fy);
      ctx.closePath();
      ctx.fill();

      // Delicate white foam streak from float stern
      ctx.strokeStyle = 'rgba(244, 253, 255, 0.48)';
      ctx.lineWidth = 2.6 * s;
      ctx.beginPath();
      ctx.moveTo(fx, fy + 2 * s);
      ctx.lineTo(fx + side * 14 * s, fy + 66 * s);
      ctx.stroke();
    }

    // Central boat-hull wake trailing behind & below keel
    const hullWake = ctx.createLinearGradient(0, 28 * s, 0, 126 * s);
    hullWake.addColorStop(0, 'rgba(226, 248, 255, 0.54)');
    hullWake.addColorStop(0.55, 'rgba(146, 224, 255, 0.30)');
    hullWake.addColorStop(1, 'rgba(146, 224, 255, 0)');
    ctx.fillStyle = hullWake;
    ctx.beginPath();
    ctx.moveTo(-16 * s, 28 * s);
    ctx.lineTo(-42 * s, 126 * s);
    ctx.lineTo(42 * s, 126 * s);
    ctx.lineTo(16 * s, 28 * s);
    ctx.closePath();
    ctx.fill();
  }

  // 2. Clearly visible BLUE water stream pouring from belly drop doors down into the fire!
  if (water.dropping || (water.drops.length > 0 && state.shotMode === 'release')) {
    const streamLen = state.shotMode === 'release' ? 112 * s : 175 * s;
    const dropGrad = ctx.createLinearGradient(0, 20 * s, 0, 20 * s + streamLen);
    dropGrad.addColorStop(0, 'rgba(56, 192, 255, 0.94)');
    dropGrad.addColorStop(0.45, 'rgba(26, 154, 240, 0.88)');
    dropGrad.addColorStop(0.82, 'rgba(75, 227, 255, 0.74)');
    dropGrad.addColorStop(1, 'rgba(165, 238, 255, 0.14)');
    ctx.fillStyle = dropGrad;
    ctx.beginPath();
    ctx.moveTo(-16 * s, 20 * s);
    ctx.quadraticCurveTo(-24 * s, 20 * s + streamLen * 0.55, -36 * s, 20 * s + streamLen);
    ctx.lineTo(36 * s, 20 * s + streamLen);
    ctx.quadraticCurveTo(24 * s, 20 * s + streamLen * 0.55, 16 * s, 20 * s);
    ctx.closePath();
    ctx.fill();

    // Rich cyan-blue inner jet + crisp specular foam ribbons
    const innerGrad = ctx.createLinearGradient(0, 22 * s, 0, 20 * s + streamLen * 0.92);
    innerGrad.addColorStop(0, 'rgba(195, 245, 255, 0.90)');
    innerGrad.addColorStop(0.55, 'rgba(75, 227, 255, 0.82)');
    innerGrad.addColorStop(1, 'rgba(40, 178, 248, 0.14)');
    ctx.fillStyle = innerGrad;
    ctx.beginPath();
    ctx.moveTo(-7.5 * s, 22 * s);
    ctx.lineTo(-18 * s, 20 * s + streamLen * 0.9);
    ctx.lineTo(18 * s, 20 * s + streamLen * 0.9);
    ctx.lineTo(7.5 * s, 22 * s);
    ctx.closePath();
    ctx.fill();

    // Crisp tumbling water-stream highlights
    ctx.strokeStyle = 'rgba(232, 250, 255, 0.76)';
    ctx.lineWidth = 2.2 * s;
    for (const off of [-8, 0, 8]) {
      ctx.beginPath();
      ctx.moveTo(off * s, 25 * s);
      ctx.lineTo(off * 2.0 * s, 20 * s + streamLen * 0.82);
      ctx.stroke();
    }

    // Impact splash ring where the blue stream meets the doused fire pit
    if (state.shotMode === 'release') {
      const sy = 20 * s + streamLen * 0.94;
      const spGrad = ctx.createRadialGradient(0, sy, 6 * s, 0, sy, 48 * s);
      spGrad.addColorStop(0, 'rgba(190, 244, 255, 0.68)');
      spGrad.addColorStop(0.55, 'rgba(75, 227, 255, 0.42)');
      spGrad.addColorStop(1, 'rgba(75, 227, 255, 0)');
      ctx.fillStyle = spGrad;
      ctx.beginPath();
      ctx.ellipse(0, sy, 48 * s, 16 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Subtle ambient shading (close contact shadow ONLY when skimming low over water/ground).
  ctx.save();
  if (agl < 65) {
    const lowFactor = 1 - agl / 65;
    ctx.shadowColor = `rgba(10, 22, 34, ${(0.24 * lowFactor).toFixed(3)})`;
    ctx.shadowBlur = 12 * s;
    ctx.shadowOffsetY = 8 * s * lowFactor;
  }

  // --- STRICT BACK-TO-FRONT CHASE ORDER (NOSE / LEADING EDGE FIRST -> TAIL LAST) ---

  // 3. Spinning propeller discs SEEN FROM BEHIND at wing leading edge (drawn BEFORE wing & nacelles!)
  for (const side of [-1, 1]) {
    const nx = side * 86 * s;
    const py = -25 * s; // ahead/above wing leading edge

    // Soft translucent prop blur disc (foreshortened slightly in rear chase view)
    const propGrad = ctx.createRadialGradient(nx, py, 6 * s, nx, py, 33 * s);
    propGrad.addColorStop(0, 'rgba(195, 224, 242, 0.14)');
    propGrad.addColorStop(0.68, 'rgba(225, 242, 252, 0.28)');
    propGrad.addColorStop(1, 'rgba(255, 255, 255, 0.04)');
    ctx.fillStyle = propGrad;
    ctx.beginPath();
    ctx.ellipse(nx, py, 33 * s, 29 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
    ctx.lineWidth = 1.4 * s;
    ctx.beginPath();
    ctx.ellipse(nx, py, 32 * s, 28 * s, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Motion-blurred blades seen behind leading edge (no forward nose spinner!)
    ctx.save();
    ctx.translate(nx, py);
    ctx.scale(1, 0.88);
    ctx.rotate(plane.propAngle * side);
    ctx.strokeStyle = 'rgba(32, 44, 56, 0.48)';
    ctx.lineWidth = 3.6 * s;
    for (let b = 0; b < 4; b += 1) {
      const a = (b * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 10 * s, Math.sin(a) * 10 * s);
      ctx.lineTo(Math.cos(a) * 31 * s, Math.sin(a) * 31 * s);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 4. Wingtip stabilizing floats (seen from rear, struts beneath outer wing)
  for (const side of [-1, 1]) {
    const sx = side * 172 * s;
    ctx.strokeStyle = PALETTE.planeNavy;
    ctx.lineWidth = 3.8 * s;
    ctx.beginPath();
    ctx.moveTo(sx, -16 * s);
    ctx.lineTo(sx, 19 * s);
    ctx.moveTo(sx - side * 14 * s, -14 * s);
    ctx.lineTo(sx, 13 * s);
    ctx.stroke();

    // Rear pontoon hull + transom cap
    ctx.fillStyle = PALETTE.planeRed;
    ctx.beginPath();
    ctx.ellipse(sx, 21 * s, 12 * s, 6.8 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.planeYellowLit;
    ctx.beginPath();
    ctx.ellipse(sx, 18 * s, 9.5 * s, 2.8 * s, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.planeRedShade;
    ctx.beginPath();
    ctx.ellipse(sx, 22 * s, 6.2 * s, 3.6 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 5. High main wing — swept SLIGHTLY FORWARD toward wingtips (full 460*s wingspan!)
  const halfSpan = 230 * s;
  const rootLeadY = -23 * s;
  const rootTrailY = -1 * s;
  const tipLeadY = -33 * s;
  const tipTrailY = -17 * s;

  // Main sunlit upper wing skin
  const wingGrad = ctx.createLinearGradient(0, tipLeadY, 0, rootTrailY + 3 * s);
  wingGrad.addColorStop(0, PALETTE.planeYellowLit);
  wingGrad.addColorStop(0.62, PALETTE.planeYellow);
  wingGrad.addColorStop(1, PALETTE.planeYellowShade);
  ctx.fillStyle = wingGrad;
  ctx.beginPath();
  ctx.moveTo(-halfSpan, tipTrailY);
  ctx.lineTo(-halfSpan + 8 * s, tipLeadY);
  ctx.lineTo(-38 * s, rootLeadY);
  ctx.lineTo(38 * s, rootLeadY);
  ctx.lineTo(halfSpan - 8 * s, tipLeadY);
  ctx.lineTo(halfSpan, tipTrailY);
  ctx.lineTo(38 * s, rootTrailY);
  ctx.lineTo(-38 * s, rootTrailY);
  ctx.closePath();
  ctx.fill();

  // Rear trailing-edge bevel facing camera (strong rear-view depth cue)
  ctx.fillStyle = PALETTE.planeYellowShade;
  ctx.beginPath();
  ctx.moveTo(-halfSpan, tipTrailY);
  ctx.lineTo(-38 * s, rootTrailY);
  ctx.lineTo(38 * s, rootTrailY);
  ctx.lineTo(halfSpan, tipTrailY);
  ctx.lineTo(halfSpan - 2 * s, tipTrailY + 4.5 * s);
  ctx.lineTo(38 * s, rootTrailY + 5.2 * s);
  ctx.lineTo(-38 * s, rootTrailY + 5.2 * s);
  ctx.lineTo(-halfSpan + 2 * s, tipTrailY + 4.5 * s);
  ctx.closePath();
  ctx.fill();

  // Flap & aileron trailing-edge control surface seams along back of wing
  ctx.strokeStyle = 'rgba(130, 86, 0, 0.55)';
  ctx.lineWidth = 1.6 * s;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 44 * s, rootTrailY - 3 * s);
    ctx.lineTo(side * 194 * s, tipTrailY - 2 * s);
    ctx.stroke();
    // Flap/aileron split line
    ctx.beginPath();
    ctx.moveTo(side * 134 * s, -12 * s);
    ctx.lineTo(side * 134 * s, -5 * s);
    ctx.stroke();
  }

  // Signature red safety wingtips & upturned winglets
  for (const side of [-1, 1]) {
    const innerX = side * (halfSpan - 34 * s);
    const tFrac = 34 / (halfSpan / s - 38);
    const innerLeadY = tipLeadY + (rootLeadY - tipLeadY) * tFrac;
    const innerTrailY = tipTrailY + (rootTrailY - tipTrailY) * tFrac;

    ctx.fillStyle = PALETTE.planeRed;
    ctx.beginPath();
    ctx.moveTo(innerX, innerLeadY);
    ctx.lineTo(side * (halfSpan - 8 * s), tipLeadY);
    ctx.lineTo(side * halfSpan, tipTrailY);
    ctx.lineTo(innerX, innerTrailY);
    ctx.closePath();
    ctx.fill();

    // Upturned red winglet
    ctx.fillStyle = PALETTE.planeRedShade;
    ctx.beginPath();
    ctx.moveTo(side * (halfSpan - 4 * s), tipTrailY + 2 * s);
    ctx.lineTo(side * (halfSpan + 6 * s), tipLeadY - 14 * s);
    ctx.lineTo(side * (halfSpan - 8 * s), tipLeadY + 2 * s);
    ctx.closePath();
    ctx.fill();

    // Wingtip nav strobe (red port / green starboard)
    ctx.fillStyle = side < 0 ? '#ff3b30' : '#30e860';
    ctx.beginPath();
    ctx.arc(side * (halfSpan + 2 * s), tipLeadY - 9 * s, 3.4 * s, 0, Math.PI * 2);
    ctx.fill();
  }

  // 6. Rear turboprop nacelles & dark exhaust fairings (drawn OVER wing & prop discs!)
  for (const side of [-1, 1]) {
    const nx = side * 86 * s;
    const ny = -15 * s;

    // Tapered rear engine cowling extending back over wing
    ctx.fillStyle = PALETTE.planeYellowShade;
    ctx.beginPath();
    ctx.moveTo(nx - 14 * s, ny - 10 * s);
    ctx.lineTo(nx + 14 * s, ny - 10 * s);
    ctx.lineTo(nx + 11 * s, ny + 14 * s);
    ctx.lineTo(nx - 11 * s, ny + 14 * s);
    ctx.closePath();
    ctx.fill();

    // Sunlit top nacelle fairing
    ctx.fillStyle = PALETTE.planeYellowLit;
    ctx.beginPath();
    ctx.ellipse(nx, ny - 4 * s, 12.5 * s, 9 * s, 0, Math.PI, Math.PI * 2);
    ctx.fill();

    // Red nacelle accent stripe
    ctx.fillStyle = PALETTE.planeRed;
    ctx.fillRect(nx - 12 * s, ny - 2 * s, 24 * s, 5 * s);

    // Rear tapered nacelle fairing & dark turbine exhaust louver (reads cleanly as rear of engine)
    ctx.fillStyle = PALETTE.planeRedShade;
    ctx.beginPath();
    ctx.moveTo(nx - 11 * s, ny + 4 * s);
    ctx.lineTo(nx + 11 * s, ny + 4 * s);
    ctx.lineTo(nx + 8 * s, ny + 14 * s);
    ctx.lineTo(nx - 8 * s, ny + 14 * s);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.planeNavy;
    ctx.beginPath();
    ctx.roundRect(nx - 7 * s, ny + 6.5 * s, 14 * s, 5.2 * s, 2.2 * s);
    ctx.fill();
    ctx.fillStyle = 'rgba(195, 210, 222, 0.45)';
    ctx.fillRect(nx - 5 * s, ny + 7.5 * s, 10 * s, 1.3 * s);
  }

  // 7. Rear fuselage, amphibious belly drop bay & tapered tailcone pointing toward camera
  // Mid-body amphibious boat-hull belly (angular flat-chine underside, NOT a smiling circle!)
  ctx.fillStyle = PALETTE.planeNavy;
  ctx.beginPath();
  ctx.moveTo(-26 * s, 6 * s);
  ctx.lineTo(26 * s, 6 * s);
  ctx.lineTo(18 * s, 26 * s);
  ctx.lineTo(-18 * s, 26 * s);
  ctx.closePath();
  ctx.fill();

  // Subtle twin belly water-drop door seams
  ctx.strokeStyle = 'rgba(130, 168, 198, 0.45)';
  ctx.lineWidth = 1.4 * s;
  ctx.beginPath();
  ctx.moveTo(0, 10 * s);
  ctx.lineTo(0, 25 * s);
  ctx.moveTo(-14 * s, 20 * s);
  ctx.lineTo(14 * s, 20 * s);
  ctx.stroke();

  // Mid-to-rear fuselage outer flanks (tapering cleanly from wing box back toward tailcone)
  // Left sunlit flank
  ctx.fillStyle = PALETTE.planeYellowLit;
  ctx.beginPath();
  ctx.moveTo(-29 * s, -14 * s);
  ctx.lineTo(0, -18 * s);
  ctx.lineTo(0, 21 * s);
  ctx.lineTo(-14 * s, 19 * s);
  ctx.lineTo(-27 * s, 7 * s);
  ctx.closePath();
  ctx.fill();

  // Right shaded flank
  ctx.fillStyle = PALETTE.planeYellow;
  ctx.beginPath();
  ctx.moveTo(0, -18 * s);
  ctx.lineTo(29 * s, -14 * s);
  ctx.lineTo(27 * s, 7 * s);
  ctx.lineTo(14 * s, 19 * s);
  ctx.lineTo(0, 21 * s);
  ctx.closePath();
  ctx.fill();

  // Lower rear fuselage bevel shading
  ctx.fillStyle = PALETTE.planeYellowShade;
  ctx.beginPath();
  ctx.moveTo(-27 * s, 7 * s);
  ctx.lineTo(27 * s, 7 * s);
  ctx.lineTo(17 * s, 18 * s);
  ctx.lineTo(-17 * s, 18 * s);
  ctx.closePath();
  ctx.fill();

  // Red fuselage side cheatline tapering aft toward tailcone
  ctx.fillStyle = PALETTE.planeRed;
  ctx.beginPath();
  ctx.moveTo(-28 * s, 1 * s);
  ctx.lineTo(-13 * s, 11 * s);
  ctx.lineTo(-13 * s, 16 * s);
  ctx.lineTo(-27 * s, 7 * s);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(28 * s, 1 * s);
  ctx.lineTo(13 * s, 11 * s);
  ctx.lineTo(13 * s, 16 * s);
  ctx.lineTo(27 * s, 7 * s);
  ctx.closePath();
  ctx.fill();

  // Narrow tapered rear tailcone cap pointing directly toward the chase camera
  ctx.fillStyle = PALETTE.planeRedShade;
  ctx.beginPath();
  ctx.moveTo(-12 * s, 9 * s);
  ctx.lineTo(0, 3 * s);
  ctx.lineTo(12 * s, 9 * s);
  ctx.lineTo(8 * s, 21 * s);
  ctx.lineTo(-8 * s, 21 * s);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = PALETTE.planeNavy;
  ctx.beginPath();
  ctx.ellipse(0, 15 * s, 5.2 * s, 4.4 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  // White rear tailcone navigation light
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, 15 * s, 2.2 * s, 0, Math.PI * 2);
  ctx.fill();

  // 8. Signature Cruciform Red Tail Assembly (CLOSEST to camera — bold rear focal anchor!)
  // Horizontal stabilizer & elevators (mounted partway up the fin)
  ctx.fillStyle = PALETTE.planeRed;
  ctx.beginPath();
  ctx.moveTo(-82 * s, -36 * s);
  ctx.lineTo(-10 * s, -41 * s);
  ctx.lineTo(10 * s, -41 * s);
  ctx.lineTo(82 * s, -36 * s);
  ctx.lineTo(78 * s, -27 * s);
  ctx.lineTo(-78 * s, -27 * s);
  ctx.closePath();
  ctx.fill();

  // Shaded rear elevator trailing edge facing viewer
  ctx.fillStyle = PALETTE.planeRedShade;
  ctx.beginPath();
  ctx.moveTo(-78 * s, -29 * s);
  ctx.lineTo(78 * s, -29 * s);
  ctx.lineTo(75 * s, -23 * s);
  ctx.lineTo(-75 * s, -23 * s);
  ctx.closePath();
  ctx.fill();

  // Elevator hinge line
  ctx.strokeStyle = 'rgba(92, 12, 10, 0.65)';
  ctx.lineWidth = 1.4 * s;
  ctx.beginPath();
  ctx.moveTo(-76 * s, -29 * s);
  ctx.lineTo(76 * s, -29 * s);
  ctx.stroke();

  // Tall vertical red tail fin & rudder (sunlit left + shaded right faces)
  ctx.fillStyle = PALETTE.planeRed;
  ctx.beginPath();
  ctx.moveTo(-10 * s, 12 * s);
  ctx.lineTo(-6.5 * s, -77 * s);
  ctx.lineTo(0, -82 * s);
  ctx.lineTo(0, 14 * s);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = PALETTE.planeRedShade;
  ctx.beginPath();
  ctx.moveTo(0, -82 * s);
  ctx.lineTo(6.5 * s, -77 * s);
  ctx.lineTo(10 * s, 12 * s);
  ctx.lineTo(0, 14 * s);
  ctx.closePath();
  ctx.fill();

  // Crisp white high-visibility tail band
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(-7.2 * s, -64 * s);
  ctx.lineTo(7.2 * s, -64 * s);
  ctx.lineTo(7.8 * s, -55 * s);
  ctx.lineTo(-7.8 * s, -55 * s);
  ctx.closePath();
  ctx.fill();

  // Rudder rear trailing-edge seam facing viewer
  ctx.strokeStyle = 'rgba(255, 225, 220, 0.35)';
  ctx.lineWidth = 1.5 * s;
  ctx.beginPath();
  ctx.moveTo(0, -76 * s);
  ctx.lineTo(0, 10 * s);
  ctx.stroke();

  // Top tail anti-collision beacon
  ctx.fillStyle = '#fff5c0';
  ctx.beginPath();
  ctx.arc(0, -82 * s, 3.6 * s, 0, Math.PI * 2);
  ctx.fill();

  // Subtle red heat glow along rear fuselage edges when hull heat > 55%
  if (plane.hullHeat > 55) {
    const heatAlpha = Math.min(0.65, (plane.hullHeat - 55) / 60);
    ctx.strokeStyle = `rgba(255, 85, 36, ${heatAlpha.toFixed(3)})`;
    ctx.lineWidth = 3.5 * s;
    ctx.beginPath();
    ctx.moveTo(-29 * s, -10 * s);
    ctx.lineTo(-14 * s, 20 * s);
    ctx.lineTo(14 * s, 20 * s);
    ctx.lineTo(29 * s, -10 * s);
    ctx.stroke();
  }

  ctx.restore();
  ctx.restore();
}
