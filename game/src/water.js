// Water scooping (90-130 kt, <30 ft over lake, 100 gal/s up to 400 gal)
// and ballistic water release (400 gal over 2.0 s = 200 gal/s) with steam & spray particles.

import { WATER, WORLD } from './config.js';
import { applyWaterToFires } from './fire.js';
import { terrainElevation } from './terrain.js';

export function createWaterSystem() {
  return {
    tank: WATER.tankCapacity, // starts full for immediate action on launch
    scooping: false,
    dropping: false,
    dropTimer: 0,
    gallonsDropped: 0,
    gallonsHit: 0,
    drops: [],       // active falling water curtains / blobs
    steamPuffs: [],  // rising steam plumes from fire impacts
    sprayPuffs: [],  // white scoop rooster-tail droplets behind floats
  };
}

export function canScoop(plane, tank) {
  return (
    plane.overLake &&
    plane.alt < WATER.scoopAltMax &&
    plane.speed >= WATER.scoopSpeedMin &&
    plane.speed <= WATER.scoopSpeedMax &&
    Math.abs(plane.bank) <= WATER.scoopMaxBank &&
    tank < WATER.tankCapacity
  );
}

export function triggerRelease(water) {
  if (water.tank <= 1) return false;
  if (water.dropping) {
    // Allow player to close doors early if tapped again
    water.dropping = false;
    return false;
  }
  water.dropping = true;
  water.dropTimer = Math.min(WATER.dropDuration, water.tank / WATER.dropRate);
  return true;
}

export function predictDropPoint(plane, terrain) {
  const rad = (plane.heading * Math.PI) / 180;
  const fallTime = Math.sqrt(Math.max(0.08, plane.agl / 240));
  const lead = plane.speed * WORLD.speedToWorld * fallTime * 0.58;
  const x = plane.x + Math.sin(rad) * lead;
  const z = plane.z + Math.cos(rad) * lead;
  const elev = terrainElevation(terrain, x, z);
  return { x, z, elev, fallTime };
}

export function stepWater(water, plane, terrain, fires, houses, wind, elapsed, dt) {
  const events = { startedScoop: false, doused: [], hitFire: false };

  // 1. Lake Scoop: 90-130 kt, under 30 ft, over lake -> +100 gal/s
  const prevScoop = water.scooping;
  water.scooping = canScoop(plane, water.tank);
  if (water.scooping) {
    water.dropping = false;
    water.tank = Math.min(WATER.tankCapacity, water.tank + WATER.scoopRate * dt);
    if (!prevScoop) events.startedScoop = true;

    // Emit wake spray behind floats
    const rad = (plane.heading * Math.PI) / 180;
    const bx = plane.x - Math.sin(rad) * 24;
    const bz = plane.z - Math.cos(rad) * 24;
    const rx = Math.cos(rad);
    const rz = -Math.sin(rad);
    for (const side of [-1, 1]) {
      if (water.sprayPuffs.length < 48) {
        water.sprayPuffs.push({
          x: bx + rx * side * 14,
          z: bz + rz * side * 14,
          alt: 4,
          vx: -Math.sin(rad) * 18 + rx * side * 16,
          vz: -Math.cos(rad) * 18 + rz * side * 16,
          vy: 26,
          age: 0,
          life: 0.72,
          size: 16,
        });
      }
    }
  }

  // 2. Active Water Drop: 400 gal over 2.0 s = 200 gal/s
  if (water.dropping && water.tank > 0) {
    const released = Math.min(water.tank, WATER.dropRate * dt);
    water.tank = Math.max(0, water.tank - released);
    water.gallonsDropped += released;

    const rad = (plane.heading * Math.PI) / 180;
    const speedW = plane.speed * WORLD.speedToWorld;
    water.drops.push({
      x: plane.x,
      z: plane.z,
      alt: Math.max(10, plane.alt - 8),
      vx: Math.sin(rad) * speedW * 0.52 + wind.vx * 0.35,
      vz: Math.cos(rad) * speedW * 0.52 + wind.vz * 0.35,
      vy: -135,
      gallons: released,
      age: 0,
      radius: 26,
    });

    if (water.tank <= 0.05) {
      water.tank = 0;
      water.dropping = false;
    }
  } else if (water.tank <= 0) {
    water.dropping = false;
  }

  // 3. Advance falling water blobs and check terrain/fire impact
  for (let i = water.drops.length - 1; i >= 0; i -= 1) {
    const d = water.drops[i];
    d.age += dt;
    d.x += d.vx * dt;
    d.z += d.vz * dt;
    d.vy -= 260 * dt;
    d.alt += d.vy * dt;
    d.radius = Math.min(72, d.radius + 42 * dt);

    const elev = terrainElevation(terrain, d.x, d.z);
    if (d.alt <= elev + 4 || d.age > 3.2) {
      const res = applyWaterToFires(fires, houses, d.x, d.z, WATER.dropHitRadius, d.gallons, elapsed);
      if (res.hitGallons > 0) {
        water.gallonsHit += res.hitGallons;
        events.hitFire = true;
        if (water.steamPuffs.length < 56) {
          water.steamPuffs.push({
            x: d.x,
            z: d.z,
            alt: elev + 12,
            vx: wind.vx * 0.9,
            vz: wind.vz * 0.9,
            vy: 56,
            age: 0,
            life: 2.3,
            size: 48,
          });
        }
      }
      if (res.doused.length > 0) {
        events.doused.push(...res.doused);
        for (const f of res.doused) {
          for (let k = 0; k < 6; k += 1) {
            const ang = (k / 6) * Math.PI * 2;
            water.steamPuffs.push({
              x: f.frontX + Math.cos(ang) * 28,
              z: f.frontZ + Math.sin(ang) * 28,
              alt: elev + 20 + k * 14,
              vx: wind.vx * 1.05,
              vz: wind.vz * 1.05,
              vy: 64 + k * 8,
              age: 0,
              life: 2.8,
              size: 64 + k * 6,
            });
          }
        }
      }
      water.drops.splice(i, 1);
    }
  }

  // 4. Advance steam and spray particles
  for (let i = water.steamPuffs.length - 1; i >= 0; i -= 1) {
    const p = water.steamPuffs[i];
    p.age += dt;
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    p.alt += p.vy * dt;
    p.size += 22 * dt;
    if (p.age >= p.life) water.steamPuffs.splice(i, 1);
  }

  for (let i = water.sprayPuffs.length - 1; i >= 0; i -= 1) {
    const p = water.sprayPuffs[i];
    p.age += dt;
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    p.alt = Math.max(2, p.alt + p.vy * dt);
    p.vy -= 42 * dt;
    p.size += 18 * dt;
    if (p.age >= p.life) water.sprayPuffs.splice(i, 1);
  }

  return events;
}
