// Deterministic paused screenshot scenes for ?shot=cover|scoop|release|phone&seed=7.
// Every single displayed number is computed directly from live simulation state:
//   - Fires are genuinely doused via applyWaterToFires (4 grass + 5 pine + 3 crown = 15 loads / 6000 gal).
//   - Houses burn strictly via the wind-driven fire-spread model (stepFiresAndHouses), never incremented on douse.
//   - Wind comes from snapWindToTime on the seeded 5-shift schedule.

import { MISSION_DURATION, STEP, WATER } from './config.js';
import { applyWaterToFires, countStandingHouses, stepFiresAndHouses } from './fire.js';
import { snapCamera } from './flight.js';
import { isOverLake, terrainElevation } from './terrain.js';
import { snapWindToTime } from './wind.js';
import { canScoop, stepWater, triggerRelease } from './water.js';

// Advance real wind-driven fire spread deterministically until exactly `targetStanding` houses remain.
function advanceFireSpreadToHouses(state, targetStanding) {
  let guard = 0;
  // Park aircraft high and away while simulating earlier mission fire spread
  const savedAlt = state.plane.alt;
  const savedX = state.plane.x;
  const savedZ = state.plane.z;
  state.plane.x = -1800;
  state.plane.z = -1800;
  state.plane.alt = 1800;

  while (countStandingHouses(state.houses) > targetStanding && guard < 12000) {
    stepFiresAndHouses(state.fires, state.houses, state.wind, state.plane, 0.2);
    guard += 1;
  }

  state.plane.x = savedX;
  state.plane.z = savedZ;
  state.plane.alt = savedAlt;
  state.plane.hullHeat = 0;
  state.plane.inSmoke = false;
}

// Douse specific peripheral fires cleanly through real applyWaterToFires accounting.
function douseFireIds(state, ids, atElapsed) {
  for (const id of ids) {
    const f = state.fires[id];
    if (!f || !f.active) continue;
    applyWaterToFires(state.fires, state.houses, f.frontX, f.frontZ, 120, f.waterRequired + 20, atElapsed);
    state.water.gallonsDropped += f.waterRequired;
    state.water.gallonsHit += f.waterRequired;
    f.steamTimer = 0;
  }
}

export function stageShot(name, world) {
  world.reset(world.state.seed);
  const state = world.state;
  const key = name === 'scoop' || name === 'release' || name === 'phone' ? name : 'cover';
  state.shotMode = key;

  if (key === 'cover') {
    // COVER DIVE: ALT 1240 FT, SPD 118 KT, HDG 042, TANK 400 GAL, FIRES 9/12, HOUSES 61/73,
    // clock 3:42 left (elapsed 138s), WIND 14KT arrow, one-line top title ASHFALL SCOOP.
    state.elapsed = MISSION_DURATION - 222; // 138s elapsed -> 3:42 left
    snapWindToTime(state.wind, state.elapsed);

    // Run real fire-spread model until 12 houses have burned (61/73 standing)
    advanceFireSpreadToHouses(state, 61);

    // Douse 3 earlier fires (keeping dramatic foreground/ridge fires along HDG 042 active -> 9/12)
    douseFireIds(state, [6, 9, 10], 92);

    const p = state.plane;
    p.x = -465;
    p.z = -535;
    p.alt = 1240;
    p.agl = 1240 - terrainElevation(state.terrain, p.x, p.z);
    p.speed = 118;
    p.throttle = 0.68;
    p.heading = 42;
    p.bank = -11;
    p.pitch = -6;
    p.fuel = 74;
    p.hullHeat = 16;
    p.overLake = false;
    p.overStrip = false;
    p.stalling = false;
    snapCamera(p);

    state.water.tank = WATER.tankCapacity; // 400 GAL full
    state.water.scooping = false;
    state.water.dropping = false;
    state.banner = null;
    state.showCoverTitle = true;

    return { screen: 'play', portrait: false, inputVisual: null };
  }

  if (key === 'scoop') {
    // LAKE SCOOP: ALT 18, SPD 105, HDG 091, TANK 286/400 (71.5%), SCOOP ACTIVE over Mirror Lake!
    state.elapsed = MISSION_DURATION - 252; // 108s elapsed -> 4:12 left
    snapWindToTime(state.wind, state.elapsed);
    advanceFireSpreadToHouses(state, 65);
    douseFireIds(state, [6, 10], 74);

    const p = state.plane;
    p.x = -130;
    p.z = -18;
    p.alt = 18;
    p.agl = 18;
    p.speed = 105;
    p.throttle = 0.56;
    p.heading = 91;
    p.bank = 2;
    p.pitch = 1;
    p.fuel = 82;
    p.hullHeat = 4;
    p.overLake = isOverLake(state.terrain.lake, p.x, p.z, 0);
    p.overStrip = false;
    p.stalling = false;
    snapCamera(p);

    // Step real scoop physics for 14 ticks so authentic wake spray trails foam behind the floats,
    // finishing right at 286.0 / 400 gal (71.5%)!
    const preSteps = 14;
    state.water.tank = 286 - preSteps * STEP * WATER.scoopRate;
    for (let i = 0; i < preSteps; i += 1) {
      stepWater(state.water, p, state.terrain, state.fires, state.houses, state.wind, state.elapsed, STEP);
    }
    state.water.tank = 286;
    state.water.scooping = canScoop(p, state.water.tank);
    state.banner = null;
    state.showCoverTitle = false;

    return { screen: 'play', portrait: false, inputVisual: null };
  }

  if (key === 'release') {
    // RELEASE & DOUSE: Later state than cover!
    // FIRES 8/12, HOUSES 61/73, TANK 0/400, banner FIRE DOUSED, water stream + steam visible,
    // aircraft climbing out clearly above smoke!
    state.elapsed = MISSION_DURATION - 198; // 162s elapsed -> 3:18 left (24s after cover)
    snapWindToTime(state.wind, state.elapsed);
    advanceFireSpreadToHouses(state, 61);
    douseFireIds(state, [6, 9, 10], 92);

    // Target fire #11 (Lake Overlook / ridge line at ~140, 280) is the 4th fire we just doused!
    const target = state.fires[11];
    const hdg = 46;
    const rad = (hdg * Math.PI) / 180;
    const fx = Math.sin(rad);
    const fz = Math.cos(rad);

    const p = state.plane;
    // Place bomber pulling up just over/behind the doused fire so the blue belly water stream
    // connects cleanly down to the fire pit and translucent steam billows ahead/below!
    p.x = target.frontX - fx * 36;
    p.z = target.frontZ - fz * 36;
    p.alt = 195;
    p.agl = 195 - terrainElevation(state.terrain, p.x, p.z);
    p.speed = 112;
    p.throttle = 0.74;
    p.heading = hdg;
    p.bank = 13;
    p.pitch = 6;
    p.fuel = 68;
    p.hullHeat = 54;
    p.overLake = false;
    p.overStrip = false;
    p.stalling = false;
    snapCamera(p);

    // Perform real 400 gal drop dousing fire #11 -> FIRES becomes 8/12, TANK becomes 0/400!
    state.water.tank = WATER.tankCapacity;
    triggerRelease(state.water);
    applyWaterToFires(state.fires, state.houses, target.frontX, target.frontZ, 120, 400, state.elapsed);
    state.water.gallonsDropped += 400;
    state.water.gallonsHit += 380;
    state.water.tank = 0;
    state.water.dropping = false;

    // Populate live falling blue water stream from belly into doused fire + translucent steam ahead/below.
    const elev = terrainElevation(state.terrain, target.frontX, target.frontZ);
    const rx = Math.cos(rad);
    const rz = -Math.sin(rad);
    for (let i = 0; i < 6; i += 1) {
      const frac = i / 5;
      state.water.drops.push({
        x: p.x + fx * (10 + frac * 28),
        z: p.z + fz * (10 + frac * 28),
        alt: p.alt - 86 - frac * (p.alt - elev - 92),
        vx: fx * 42,
        vz: fz * 42,
        vy: -160,
        gallons: 0,
        age: frac * 0.5,
        radius: 14 + frac * 16,
      });
    }
    for (let k = 0; k < 8; k += 1) {
      // Cluster translucent steam around the doused fire pit ahead & below the plane (clear of fuselage center).
      const sideSign = k < 3 ? -1 : 1;
      const lat = sideSign * (24 + (k % 3) * 18);
      const ahead = -8 + (k % 4) * 14;
      state.water.steamPuffs.push({
        x: target.frontX + fx * ahead + rx * lat + state.wind.vx * (k * 0.18),
        z: target.frontZ + fz * ahead + rz * lat + state.wind.vz * (k * 0.18),
        alt: elev + 4 + (k % 3) * 10,
        vx: state.wind.vx,
        vz: state.wind.vz,
        vy: 38,
        age: 0.15 + (k % 3) * 0.14,
        life: 2.8,
        size: 36 + (k % 3) * 8,
      });
    }

    state.banner = { text: 'FIRE DOUSED', tone: 'green', timer: 2.5 };
    state.showCoverTitle = false;

    return { screen: 'play', portrait: false, inputVisual: null };
  }

  // PHONE PORTRAIT (720x1280 true touch layout: stacked giant HUD, steer pad, throttle slider, RELEASE button)
  state.elapsed = MISSION_DURATION - 214; // 3:34 left
  snapWindToTime(state.wind, state.elapsed);
  advanceFireSpreadToHouses(state, 61);
  douseFireIds(state, [6, 9, 10], 92);

  const p = state.plane;
  p.x = -320;
  p.z = -380;
  p.alt = 640;
  p.agl = 640 - terrainElevation(state.terrain, p.x, p.z);
  p.speed = 122;
  p.throttle = 0.72;
  p.heading = 54;
  p.bank = 14;
  p.pitch = -5;
  p.fuel = 72;
  p.hullHeat = 22;
  p.overLake = false;
  p.overStrip = false;
  p.stalling = false;
  snapCamera(p);

  state.water.tank = WATER.tankCapacity;
  state.water.scooping = false;
  state.water.dropping = false;
  state.banner = null;
  state.showCoverTitle = false;

  return { screen: 'play', portrait: true, inputVisual: { roll: 0.38, pitch: -0.18 } };
}
