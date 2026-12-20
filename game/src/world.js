// Master simulation state uniting terrain, wind, flight, fires, water, win/lose rules,
// mission grading, and strictly recomputable HUD readouts.

import { MISSION_COUNTS, MISSION_DURATION, SMOKE, WATER } from './config.js';
import { createRandom } from './random.js';
import { buildTerrain } from './terrain.js';
import { createWind, updateWind } from './wind.js';
import { createPlane, snapCamera, stepFlight } from './flight.js';
import {
  countActiveFires,
  countStandingHouses,
  countVillagesLost,
  createFires,
  stepFiresAndHouses,
} from './fire.js';
import { createWaterSystem, stepWater, triggerRelease } from './water.js';

export const STATUS_PLAY = 'play';
export const STATUS_WIN = 'win';
export const STATUS_LOSE = 'lose';

export function computeReadout(state) {
  const activeFires = countActiveFires(state.fires);
  const standingHouses = countStandingHouses(state.houses);
  const timeLeft = Math.max(0, MISSION_DURATION - state.elapsed);
  const tankGal = Math.round(state.water.tank);
  const tankPct = Number(((state.water.tank / WATER.tankCapacity) * 100).toFixed(1));
  const accuracyPct = state.water.gallonsDropped > 1
    ? Math.min(100, Math.round((state.water.gallonsHit / state.water.gallonsDropped) * 100))
    : 100;

  return {
    altFt: Math.round(state.plane.alt),
    spdKt: Math.round(state.plane.speed),
    hdgDeg: Math.round(state.plane.heading) % 360,
    tankGal,
    tankCap: WATER.tankCapacity,
    tankPct,
    activeFires,
    totalFires: state.fires.length,
    dousedFires: state.fires.length - activeFires,
    standingHouses,
    totalHouses: state.houses.length,
    timeLeftSec: Math.ceil(timeLeft),
    windKt: Math.round(state.wind.speedKt),
    windDirDeg: Math.round(state.wind.dirDeg) % 360,
    nextWindIn: Math.ceil(state.wind.nextShiftIn),
    nextWindDirDeg: Math.round(state.wind.nextDirDeg) % 360,
    nextWindKt: Math.round(state.wind.nextSpeedKt),
    fuelPct: Math.round(state.plane.fuel),
    hullHeat: Math.round(state.plane.hullHeat),
    scooping: state.water.scooping,
    dropping: state.water.dropping,
    stalling: state.plane.stalling,
    accuracyPct,
  };
}

export function computeGrade(state) {
  const r = computeReadout(state);
  const houseRatio = r.standingHouses / MISSION_COUNTS.totalHouses;
  const score = Math.round(houseRatio * 70 + (r.accuracyPct / 100) * 20 + (r.timeLeftSec / MISSION_DURATION) * 10);
  if (houseRatio >= 0.88 && r.accuracyPct >= 70) return { grade: 'S', score };
  if (houseRatio >= 0.72 && r.accuracyPct >= 55) return { grade: 'A', score };
  if (houseRatio >= 0.50) return { grade: 'B', score };
  return { grade: 'C', score };
}

export function createWorld(seed = 7) {
  let currentSeed = seed;
  let state = null;

  function reset(nextSeed = currentSeed) {
    currentSeed = nextSeed;
    const rng = createRandom(currentSeed);
    const terrain = buildTerrain(rng);
    const wind = createWind(rng);
    const fires = createFires(rng);
    const plane = createPlane();
    const water = createWaterSystem();
    snapCamera(plane);

    state = {
      seed: currentSeed,
      elapsed: 0,
      status: STATUS_PLAY,
      loseReason: '',
      terrain,
      villages: terrain.villages,
      houses: terrain.houses,
      wind,
      fires,
      plane,
      water,
      banner: null,       // { text, tone, timer }
      shakeAmount: 0,
      showCoverTitle: false,
      shotMode: null,
      lastEvents: { doused: 0, windShift: false, hitFire: false, scoop: false },
    };
    return state;
  }

  function setBanner(text, tone = 'cyan', duration = 2.6) {
    state.banner = { text, tone, timer: duration };
  }

  function step(dt, controls, demoMode = false) {
    state.lastEvents = { doused: 0, windShift: false, hitFire: false, scoop: false };
    if (state.status !== STATUS_PLAY && !demoMode) return state.lastEvents;

    if (controls.release && !demoMode) {
      triggerRelease(state.water);
    }

    if (!demoMode) {
      state.elapsed = Math.min(MISSION_DURATION, state.elapsed + dt);
    }

    // Wind shifts every 1:00
    const shifted = updateWind(state.wind, state.elapsed, dt);
    if (shifted && !demoMode) {
      state.lastEvents.windShift = true;
      setBanner(`WIND SHIFT ${Math.round(state.wind.speedKt)} KT`, 'amber', 2.4);
    }

    // Flight physics
    stepFlight(state.plane, controls, state.terrain, state.water.tank, dt);

    // Water scooping & ballistic drop
    const wEvents = stepWater(
      state.water,
      state.plane,
      state.terrain,
      state.fires,
      state.houses,
      state.wind,
      state.elapsed,
      dt,
    );
    state.lastEvents.hitFire = wEvents.hitFire;
    state.lastEvents.scoop = state.water.scooping;
    if (wEvents.doused.length > 0) {
      state.lastEvents.doused = wEvents.doused.length;
      setBanner('FIRE DOUSED', 'green', 2.8);
    }

    // Fire spread & smoke heat (in demo mode keep fires animated without burning down map)
    if (!demoMode) {
      stepFiresAndHouses(state.fires, state.houses, state.wind, state.plane, dt);
    } else {
      for (const f of state.fires) if (f.active) f.phase += dt * 4.5;
    }

    // Screenshake above 70 hull heat (plus slight turbulence in smoke)
    if (state.plane.hullHeat > SMOKE.shakeThreshold) {
      state.shakeAmount = ((state.plane.hullHeat - SMOKE.shakeThreshold) / (100 - SMOKE.shakeThreshold)) * 10 + 2;
    } else if (state.plane.inSmoke) {
      state.shakeAmount = 1.6;
    } else {
      state.shakeAmount = 0;
    }

    // Banner countdown
    if (state.banner) {
      state.banner.timer -= dt;
      if (state.banner.timer <= 0) state.banner = null;
    }

    if (demoMode) return state.lastEvents;

    // Win / Lose checks (100% state-driven)
    const activeFires = countActiveFires(state.fires);
    const villagesLost = countVillagesLost(state.villages, state.houses);

    if (activeFires === 0) {
      state.status = STATUS_WIN;
      setBanner('ALL FIRES DOUSED', 'green', 10);
    } else if (villagesLost >= MISSION_COUNTS.villages) {
      state.status = STATUS_LOSE;
      state.loseReason = 'ALL 3 VILLAGES LOST TO WILDFIRE';
    } else if (state.plane.hullHeat >= SMOKE.damageThreshold) {
      state.status = STATUS_LOSE;
      state.loseReason = 'HULL OVERHEAT AT 100%';
    } else if (state.plane.fuel <= 0 && !state.plane.overStrip) {
      state.status = STATUS_LOSE;
      state.loseReason = 'FUEL EXHAUSTED OFF-STRIP';
    } else if (state.plane.crashed) {
      state.status = STATUS_LOSE;
      state.loseReason = 'TERRAIN IMPACT';
    } else if (state.elapsed >= MISSION_DURATION) {
      state.status = STATUS_LOSE;
      state.loseReason = `TIME EXPIRED (${activeFires} FIRES ACTIVE)`;
    }

    return state.lastEvents;
  }

  reset(seed);

  return {
    get state() { return state; },
    reset,
    step,
    setBanner,
  };
}
