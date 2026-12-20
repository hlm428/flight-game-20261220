// Wildfire simulation: 12 fires (4 grass / 5 pine / 3 crown = 15 loads = 6000 gal),
// wind-driven fire-spread advancing toward 3 villages (73 houses), and smoke-column hull heat.

import { FIRE_TYPES, SMOKE } from './config.js';
import { randRange } from './random.js';

// Fixed strategic anchor layout (12 fires: 4 grass, 5 pine, 3 crown) positioned between Mirror Lake
// and the 3 villages so every wind shift changes which village faces immediate threat.
const FIRE_SPECS = [
  // Near Pinecrest (NE village: 540, 660)
  { kind: 'crown', x: 350,  z: 410,  zone: 'PINECREST RIDGE' },
  { kind: 'pine',  x: 495,  z: 510,  zone: 'PINECREST SOUTH' },
  { kind: 'grass', x: 245,  z: 530,  zone: 'UPPER MEADOW' },
  { kind: 'pine',  x: 615,  z: 495,  zone: 'EAST TIMBER' },

  // Near Cedar Hollow (E village: 880, 90)
  { kind: 'crown', x: 655,  z: 105,  zone: 'CEDAR PASS' },
  { kind: 'pine',  x: 750,  z: 20,   zone: 'HOLLOW CREEK' },
  { kind: 'grass', x: 560,  z: -145, zone: 'SOUTH SHORE' },
  { kind: 'pine',  x: 775,  z: 235,  zone: 'CEDAR NORTH' },

  // Near Ashford Mill (N village: -210, 860)
  { kind: 'crown', x: -120, z: 620,  zone: 'ASHFORD GORGE' },
  { kind: 'pine',  x: -285, z: 695,  zone: 'MILL TIMBER' },
  { kind: 'grass', x: -20,  z: 710,  zone: 'MILL MEADOW' },
  { kind: 'grass', x: 140,  z: 280,  zone: 'LAKE OVERLOOK' },
];

export function createFires(rng) {
  return FIRE_SPECS.map((spec, id) => {
    const def = FIRE_TYPES[spec.kind];
    const jx = randRange(rng, -18, 18);
    const jz = randRange(rng, -18, 18);
    const x = spec.x + jx;
    const z = spec.z + jz;
    return {
      id,
      kind: spec.kind,
      label: def.label,
      zone: spec.zone,
      x,
      z,
      frontX: x,
      frontZ: z,
      baseRadius: def.baseRadius,
      spreadRadius: def.baseRadius,
      spreadSpeed: def.spreadSpeed,
      smokeHeight: def.smokeHeight,
      waterRequired: def.waterRequired,
      waterApplied: 0,
      active: true,
      intensity: 1,
      dousedAt: null,
      steamTimer: 0,
      phase: randRange(rng, 0, Math.PI * 2),
    };
  });
}

export function applyWaterToFires(fires, houses, dropX, dropZ, radius, gallons, elapsed) {
  let hitGallons = 0;
  const doused = [];

  // Select the closest active fire within drop footprint so targeted drops always hit intended fire.
  let bestFire = null;
  let bestDist = Infinity;
  let bestRange = 0;
  for (const fire of fires) {
    if (!fire.active) continue;
    const dCore = Math.hypot(dropX - fire.x, dropZ - fire.z);
    const dFront = Math.hypot(dropX - fire.frontX, dropZ - fire.frontZ);
    const dist = Math.min(dCore, dFront);
    const hitRange = radius + fire.spreadRadius * 0.72;
    if (dist <= hitRange && dist < bestDist) {
      bestDist = dist;
      bestRange = hitRange;
      bestFire = fire;
    }
  }

  if (bestFire) {
    const fire = bestFire;
    const effectiveness = bestDist < bestRange * 0.65 ? 1.0 : 0.72;
    const applied = gallons * effectiveness;
    fire.waterApplied = Math.min(fire.waterRequired, fire.waterApplied + applied);
    fire.intensity = Math.max(0.18, 1 - fire.waterApplied / fire.waterRequired);
    fire.steamTimer = Math.max(fire.steamTimer, 2.4);
    hitGallons += applied;

    if (fire.waterApplied >= fire.waterRequired - 0.5) {
      fire.waterApplied = fire.waterRequired;
      fire.active = false;
      fire.intensity = 0;
      fire.dousedAt = elapsed;
      fire.steamTimer = 5.5;
      doused.push(fire);

      // Saving nearby burning houses: stops heating them and cools burning ones back to intact
      // (never resurrects already burned houses!).
      for (const h of houses) {
        if (h.status === 'burning') {
          const dh = Math.min(Math.hypot(h.x - fire.x, h.z - fire.z), Math.hypot(h.x - fire.frontX, h.z - fire.frontZ));
          if (dh < fire.spreadRadius + 155) {
            h.heat = Math.max(0, h.heat - 45);
            if (h.heat < 40) h.status = 'intact';
          }
        }
      }
    }
  }

  return { hitGallons, doused };
}

export function stepFiresAndHouses(fires, houses, wind, plane, dt) {
  const windNorm = Math.max(1, Math.hypot(wind.vx, wind.vz));
  const wux = wind.vx / windNorm;
  const wuz = wind.vz / windNorm;
  const windPush = 0.5 + (wind.speedKt / 20) * 0.85;

  let planeInSmoke = false;

  for (const fire of fires) {
    if (fire.steamTimer > 0) {
      fire.steamTimer = Math.max(0, fire.steamTimer - dt);
    }
    if (!fire.active) continue;

    fire.phase += dt * 4.5;

    // Wind advances the fire front gradually downwind (clamped so it stays realistic over 6:00).
    const advance = fire.spreadSpeed * windPush * fire.intensity * dt;
    const maxDrift = 260;
    const nextFx = fire.frontX + wux * advance;
    const nextFz = fire.frontZ + wuz * advance;
    if (Math.hypot(nextFx - fire.x, nextFz - fire.z) < maxDrift) {
      fire.frontX = nextFx;
      fire.frontZ = nextFz;
    }
    fire.spreadRadius = Math.min(fire.baseRadius * 2.15, fire.spreadRadius + 0.55 * fire.intensity * dt);

    // Check if aircraft is flying through this fire's downwind smoke column
    if (plane.alt < fire.smokeHeight + 90) {
      const smokeShift = (plane.alt / Math.max(120, fire.smokeHeight)) * 125;
      const sx = fire.frontX + wux * smokeShift;
      const sz = fire.frontZ + wuz * smokeShift;
      const distToSmoke = Math.hypot(plane.x - sx, plane.z - sz);
      if (distToSmoke < SMOKE.columnRadius + fire.spreadRadius * 0.35) {
        planeInSmoke = true;
      }
    }

    // Spread radiant heat & windborne embers to village houses
    const emberX = fire.frontX + wux * (48 + wind.speedKt * 2.4);
    const emberZ = fire.frontZ + wuz * (48 + wind.speedKt * 2.4);
    const threatRadius = fire.spreadRadius + 135;

    for (const h of houses) {
      if (h.status === 'burned') continue;
      const d = Math.hypot(h.x - emberX, h.z - emberZ);
      if (d < threatRadius) {
        const proximity = 1 - d / threatRadius;
        h.heat = Math.min(100, h.heat + (2.4 + proximity * 5.2) * fire.intensity * dt);
        if (h.heat >= 100) {
          h.status = 'burned';
        } else if (h.heat >= 40) {
          h.status = 'burning';
        }
      }
    }
  }

  // Burning houses slowly continue burning unless cooled by dousing nearby fires
  for (const h of houses) {
    if (h.status === 'burning') {
      h.heat = Math.min(100, h.heat + 1.2 * dt);
      if (h.heat >= 100) h.status = 'burned';
    }
  }

  // Hull heat from smoke columns (+12/s in smoke, cools outside or faster on water/strip)
  plane.inSmoke = planeInSmoke;
  if (planeInSmoke) {
    plane.hullHeat = Math.min(SMOKE.damageThreshold, plane.hullHeat + SMOKE.heatRate * dt);
  } else {
    const cool = (plane.overLake && plane.alt < 35) || plane.refueling
      ? SMOKE.coolRateWater
      : SMOKE.coolRateAir;
    plane.hullHeat = Math.max(0, plane.hullHeat - cool * dt);
  }
}

export function countActiveFires(fires) {
  let n = 0;
  for (const f of fires) if (f.active) n += 1;
  return n;
}

export function countStandingHouses(houses) {
  let n = 0;
  for (const h of houses) if (h.status !== 'burned') n += 1;
  return n;
}

export function countVillagesLost(villages, houses) {
  let lost = 0;
  for (const v of villages) {
    let standing = 0;
    for (const hid of v.houseIds) {
      if (houses[hid].status !== 'burned') standing += 1;
    }
    if (standing === 0) lost += 1;
  }
  return lost;
}

export function totalGallonsRequired(fires) {
  let sum = 0;
  for (const f of fires) sum += f.waterRequired;
  return sum;
}
