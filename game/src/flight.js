// Chase-view amphibious water-bomber flight physics:
// 65-180 kt (stall at 65), bank max 45 deg, turn 18-28 deg/s, +15% turn drag at full bank,
// climb up to 1200 fpm (20 ft/s), descent up to 1500 fpm (25 ft/s), fuel & eased chase camera.

import { FLIGHT, WATER, WORLD } from './config.js';
import { isOverAirstrip, isOverLake, terrainElevation } from './terrain.js';

export function createPlane() {
  return {
    x: -540,
    z: -660,
    alt: 620,         // feet ASL
    agl: 600,         // feet above ground/water
    speed: 118,       // knots
    throttle: 0.62,   // 0..1
    heading: 42,      // degrees 0=N, 90=E
    bank: 0,          // degrees -45..+45 (+right)
    pitch: 0,         // degrees -24..+22 (+up)
    vsiFpm: 0,        // vertical speed in feet per minute
    fuel: 100,        // 0..100 %
    hullHeat: 0,      // 0..100 %
    stalling: false,
    overLake: false,
    overStrip: false,
    inSmoke: false,
    refueling: false,
    crashed: false,
    propAngle: 0,
    // Eased chase camera state
    camHeading: 42,
    camBank: 0,
    camPitch: 0,
    camAlt: 620,
    visualRoll: 0,
    visualPitch: 0,
  };
}

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function lerpAngle(a, b, t) {
  const diff = ((b - a + 540) % 360) - 180;
  return (a + diff * t + 360) % 360;
}

export function stepFlight(plane, controls, terrain, tankGal, dt) {
  // 1. Throttle adjustment (supports incremental delta or direct slider target)
  if (typeof controls.throttleTarget === 'number') {
    plane.throttle = clamp(controls.throttleTarget, 0, 1);
  } else if (controls.throttleDelta) {
    plane.throttle = clamp(plane.throttle + controls.throttleDelta * 0.55 * dt, 0, 1);
  }

  // 2. Bank input (-1 left, +1 right) with gentle self-leveling when neutral
  const targetBank = controls.roll * FLIGHT.maxBank;
  const bankLerp = controls.roll !== 0 ? FLIGHT.bankRate : FLIGHT.bankRate * 0.65;
  const bankDiff = targetBank - plane.bank;
  const maxStep = bankLerp * dt;
  plane.bank += clamp(bankDiff, -maxStep, maxStep);
  plane.bank = clamp(plane.bank, -FLIGHT.maxBank, FLIGHT.maxBank);

  // 3. Pitch input (-1 nose down, +1 nose up) with trim-return toward level
  const targetPitch = controls.pitch > 0
    ? controls.pitch * FLIGHT.maxPitchUp
    : controls.pitch * Math.abs(FLIGHT.maxPitchDown);
  const pitchSpeed = controls.pitch !== 0 ? FLIGHT.pitchRate : FLIGHT.pitchRate * 0.5;
  const pitchDiff = targetPitch - plane.pitch;
  plane.pitch += clamp(pitchDiff, -pitchSpeed * dt, pitchSpeed * dt);
  plane.pitch = clamp(plane.pitch, FLIGHT.maxPitchDown, FLIGHT.maxPitchUp);

  // 4. Airspeed: throttle thrust vs induced turn drag (+15% at full 45° bank), pitch gravity, water weight
  const bankNorm = Math.abs(plane.bank) / FLIGHT.maxBank;
  const turnDragMult = 1 + FLIGHT.turnDragFactor * bankNorm * bankNorm; // +15% at full bank
  const loadWeight = 1 + (tankGal / WATER.tankCapacity) * 0.08;
  const pitchAccel = -Math.sin((plane.pitch * Math.PI) / 180) * 34;

  // Target equilibrium speed for current throttle before bank drag
  const baseTargetSpd = (FLIGHT.minSpeed - 6) + plane.throttle * (FLIGHT.maxSpeed - (FLIGHT.minSpeed - 6));
  const effectiveTarget = plane.fuel > 0 ? baseTargetSpd / turnDragMult : 52;
  const accelRate = (plane.fuel > 0 ? 0.55 : 0.35) / loadWeight;
  plane.speed += (effectiveTarget - plane.speed) * accelRate * dt + pitchAccel * dt;

  // Lake water drag while skimming lightly settles airspeed into scoop envelope
  const groundElev = terrainElevation(terrain, plane.x, plane.z);
  plane.overLake = isOverLake(terrain.lake, plane.x, plane.z, 0);
  plane.overStrip = isOverAirstrip(terrain.airstrip, plane.x, plane.z, 12);

  if (plane.overLake && plane.alt < WATER.scoopAltMax) {
    plane.speed -= 4.2 * dt;
  }

  plane.speed = clamp(plane.speed, 50, FLIGHT.maxSpeed);
  plane.stalling = plane.speed <= FLIGHT.stallSpeed;

  // 5. Turn rate: 18-28 deg/s at full bank depending on corner airspeed
  const speedOptimal = 1 - Math.min(1, Math.abs(plane.speed - 112) / 68);
  const maxTurnRate = FLIGHT.turnRateMin + (FLIGHT.turnRateMax - FLIGHT.turnRateMin) * speedOptimal;
  const turnRate = (plane.bank / FLIGHT.maxBank) * maxTurnRate;
  plane.heading = (plane.heading + turnRate * dt + 360) % 360;

  // 6. Climb / Descent (max climb 1200 fpm = 20 ft/s, max descent 1500 fpm = 25 ft/s)
  let climbFpm = 0;
  if (plane.stalling) {
    // Stall drops the nose and forces descent
    plane.pitch = Math.max(FLIGHT.maxPitchDown, plane.pitch - 28 * dt);
    climbFpm = -1150;
  } else if (plane.pitch >= 0) {
    const powerFactor = clamp((plane.speed - FLIGHT.stallSpeed) / 48, 0.25, 1.0) / loadWeight;
    climbFpm = (plane.pitch / FLIGHT.maxPitchUp) * FLIGHT.maxClimbFpm * powerFactor;
  } else {
    climbFpm = (plane.pitch / Math.abs(FLIGHT.maxPitchDown)) * FLIGHT.maxDescentFpm;
  }

  // Gentle banking sink unless back-pressure applied
  climbFpm -= bankNorm * 140;
  plane.vsiFpm = clamp(climbFpm, -FLIGHT.maxDescentFpm, FLIGHT.maxClimbFpm);
  plane.alt = clamp(plane.alt + (plane.vsiFpm / 60) * dt, 0, WORLD.maxAlt);

  // 7. Horizontal motion
  const rad = (plane.heading * Math.PI) / 180;
  const worldSpeed = plane.speed * WORLD.speedToWorld;
  plane.x += Math.sin(rad) * worldSpeed * dt;
  plane.z += Math.cos(rad) * worldSpeed * dt;

  // Soft boundary turnback near outer mountain ring
  const bound = WORLD.halfSize - 180;
  if (Math.abs(plane.x) > bound || Math.abs(plane.z) > bound) {
    const toCenter = (Math.atan2(-plane.x, -plane.z) * 180) / Math.PI;
    plane.heading = lerpAngle(plane.heading, (toCenter + 360) % 360, Math.min(1, dt * 1.4));
    plane.x = clamp(plane.x, -WORLD.halfSize, WORLD.halfSize);
    plane.z = clamp(plane.z, -WORLD.halfSize, WORLD.halfSize);
  }

  // 8. Ground / Lake / Airstrip contact
  const newGround = terrainElevation(terrain, plane.x, plane.z);
  plane.overLake = isOverLake(terrain.lake, plane.x, plane.z, 0);
  plane.overStrip = isOverAirstrip(terrain.airstrip, plane.x, plane.z, 14);
  plane.agl = Math.max(0, plane.alt - newGround);

  if (plane.overLake && plane.alt < 12) {
    // Amphibious hull skims smoothly on the lake surface
    plane.alt = 12;
    plane.agl = 12;
    if (plane.pitch < 0) plane.pitch *= 0.7;
  } else if (plane.overStrip && plane.alt <= newGround + 10) {
    // Safe touch-and-go / runway roll
    plane.alt = newGround + 8;
    plane.agl = 8;
    if (plane.pitch < 0) plane.pitch *= 0.6;
  } else if (!plane.overLake && !plane.overStrip && plane.alt <= newGround + 2) {
    if (plane.vsiFpm < -850) {
      plane.crashed = true;
    } else {
      // Tree-top brush pushes bomber back up with hull heat bump
      plane.alt = newGround + 12;
      plane.agl = 12;
      plane.hullHeat = Math.min(100, plane.hullHeat + 14 * dt);
    }
  }

  // 9. Fuel burn & airstrip refuel
  plane.refueling = plane.overStrip && plane.agl < 26;
  if (plane.refueling) {
    plane.fuel = Math.min(100, plane.fuel + FLIGHT.stripRefuelRate * dt);
  } else {
    const burn = FLIGHT.fuelBurnBase + plane.throttle * FLIGHT.fuelBurnThrottle;
    plane.fuel = Math.max(0, plane.fuel - burn * dt);
  }

  // 10. Propellers & damped chase camera lag
  plane.propAngle = (plane.propAngle + (18 + plane.throttle * 26) * dt) % (Math.PI * 2);
  const camLag = Math.min(1, dt * 6.5);
  plane.camHeading = lerpAngle(plane.camHeading, plane.heading, camLag);
  plane.camBank += (plane.bank - plane.camBank) * Math.min(1, dt * 5.2);
  plane.camPitch += (plane.pitch - plane.camPitch) * Math.min(1, dt * 5.8);
  plane.camAlt += (plane.alt - plane.camAlt) * Math.min(1, dt * 7.5);
  plane.visualRoll += (plane.bank - plane.visualRoll) * Math.min(1, dt * 9.0);
  plane.visualPitch += (plane.pitch - plane.visualPitch) * Math.min(1, dt * 8.5);
}

export function snapCamera(plane) {
  plane.camHeading = plane.heading;
  plane.camBank = plane.bank;
  plane.camPitch = plane.pitch;
  plane.camAlt = plane.alt;
  plane.visualRoll = plane.bank;
  plane.visualPitch = plane.pitch;
}
