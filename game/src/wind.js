// Wind shift system: 5 scheduled shifts (every 1:00 over 6:00 mission) with smooth transitions
// and next-wind preview so players can prioritize threatened villages.

import { MISSION_DURATION, WIND } from './config.js';
import { randInt } from './random.js';

export function createWind(rng) {
  // Segment 0 is initial wind (0:00-1:00 elapsed), followed by 5 shifts (segments 1..5).
  // Directions chosen so fires genuinely push toward the 3 villages across the mission.
  const baseAngles = [62, 118, 35, 325, 88, 18];
  const segments = [];
  for (let i = 0; i <= WIND.shiftCount; i += 1) {
    const jitter = randInt(rng, -16, 16);
    const dirDeg = (baseAngles[i] + jitter + 360) % 360;
    const speedKt = i === 2 ? 14 : randInt(rng, WIND.minSpeedKt, WIND.maxSpeedKt);
    segments.push({ dirDeg, speedKt });
  }

  return {
    segments,
    shiftIndex: 0,
    dirDeg: segments[0].dirDeg,
    speedKt: segments[0].speedKt,
    vx: Math.sin((segments[0].dirDeg * Math.PI) / 180) * segments[0].speedKt,
    vz: Math.cos((segments[0].dirDeg * Math.PI) / 180) * segments[0].speedKt,
    nextShiftIn: WIND.shiftInterval,
    nextDirDeg: segments[1].dirDeg,
    nextSpeedKt: segments[1].speedKt,
  };
}

function lerpAngleDeg(a, b, t) {
  let diff = ((b - a + 540) % 360) - 180;
  return (a + diff * t + 360) % 360;
}

export function updateWind(wind, elapsed, dt) {
  const clamped = Math.max(0, Math.min(MISSION_DURATION, elapsed));
  const segIndex = Math.min(WIND.shiftCount, Math.floor(clamped / WIND.shiftInterval));
  const shifted = segIndex > wind.shiftIndex;
  wind.shiftIndex = segIndex;

  const target = wind.segments[segIndex];
  const blend = Math.min(1, dt * 1.4);
  wind.dirDeg = lerpAngleDeg(wind.dirDeg, target.dirDeg, blend);
  wind.speedKt += (target.speedKt - wind.speedKt) * blend;

  const rad = (wind.dirDeg * Math.PI) / 180;
  wind.vx = Math.sin(rad) * wind.speedKt;
  wind.vz = Math.cos(rad) * wind.speedKt;

  if (segIndex < WIND.shiftCount) {
    const nextTime = (segIndex + 1) * WIND.shiftInterval;
    wind.nextShiftIn = Math.max(0, nextTime - clamped);
    wind.nextDirDeg = wind.segments[segIndex + 1].dirDeg;
    wind.nextSpeedKt = wind.segments[segIndex + 1].speedKt;
  } else {
    wind.nextShiftIn = 0;
    wind.nextDirDeg = target.dirDeg;
    wind.nextSpeedKt = target.speedKt;
  }

  return shifted;
}

export function snapWindToTime(wind, elapsed) {
  const segIndex = Math.min(WIND.shiftCount, Math.floor(Math.max(0, elapsed) / WIND.shiftInterval));
  wind.shiftIndex = segIndex;
  const cur = wind.segments[segIndex];
  wind.dirDeg = cur.dirDeg;
  wind.speedKt = cur.speedKt;
  const rad = (wind.dirDeg * Math.PI) / 180;
  wind.vx = Math.sin(rad) * wind.speedKt;
  wind.vz = Math.cos(rad) * wind.speedKt;
  if (segIndex < WIND.shiftCount) {
    wind.nextShiftIn = Math.max(0, (segIndex + 1) * WIND.shiftInterval - elapsed);
    wind.nextDirDeg = wind.segments[segIndex + 1].dirDeg;
    wind.nextSpeedKt = wind.segments[segIndex + 1].speedKt;
  } else {
    wind.nextShiftIn = 0;
    wind.nextDirDeg = cur.dirDeg;
    wind.nextSpeedKt = cur.speedKt;
  }
}
