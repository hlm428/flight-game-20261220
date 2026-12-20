// Deterministic alpine valley terrain: Mirror Lake, Ashfall Airstrip, 3 villages (73 houses),
// pine forest clusters, and layered mountain ridges.

import { randRange } from './random.js';

export function buildTerrain(rng) {
  // Saturated alpine lake oriented East-West for dramatic low-pass scooping (HDG 091 across center).
  const lake = {
    name: 'MIRROR LAKE',
    cx: 120,
    cz: -20,
    rx: 560,
    rz: 205,
    // Organic shoreline polygon points (world x, z)
    points: [],
    buoys: [],
  };

  const shoreCount = 28;
  for (let i = 0; i < shoreCount; i += 1) {
    const a = (i / shoreCount) * Math.PI * 2;
    const wobble = 1 + 0.11 * Math.sin(a * 3 + 0.5) + 0.06 * Math.cos(a * 5 - 0.8);
    lake.points.push({
      x: lake.cx + Math.cos(a) * lake.rx * wobble,
      z: lake.cz + Math.sin(a) * lake.rz * wobble,
    });
  }

  // Floating scoop-lane buoys running along the center east-west axis.
  for (let i = -3; i <= 3; i += 1) {
    lake.buoys.push({ x: lake.cx + i * 135, z: lake.cz - 46 });
    lake.buoys.push({ x: lake.cx + i * 135, z: lake.cz + 46 });
  }

  // Valley Airstrip (visible ahead-left on cover dive along HDG 042, functional for refueling/cooling).
  const airstrip = {
    name: 'ASHFALL FIELD',
    x: -170,
    z: 360,
    headingDeg: 42,
    length: 420,
    width: 48,
    hangarX: -245,
    hangarZ: 395,
  };

  // Three villages with exactly 26 + 25 + 22 = 73 houses.
  const villageSpecs = [
    { id: 0, name: 'PINECREST',    cx: 540,  cz: 660, count: 26, spreadX: 165, spreadZ: 120 },
    { id: 1, name: 'CEDAR HOLLOW', cx: 880,  cz: 90,  count: 25, spreadX: 150, spreadZ: 140 },
    { id: 2, name: 'ASHFORD MILL', cx: -210, cz: 860, count: 22, spreadX: 155, spreadZ: 110 },
  ];

  const villages = [];
  const houses = [];
  let houseId = 0;

  for (const spec of villageSpecs) {
    const vHouses = [];
    const cols = Math.ceil(Math.sqrt(spec.count * 1.25));
    const rows = Math.ceil(spec.count / cols);
    for (let i = 0; i < spec.count; i += 1) {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const gx = (col / Math.max(1, cols - 1) - 0.5) * 2 * spec.spreadX;
      const gz = (row / Math.max(1, rows - 1) - 0.5) * 2 * spec.spreadZ;
      const hx = spec.cx + gx + randRange(rng, -18, 18);
      const hz = spec.cz + gz + randRange(rng, -16, 16);
      const house = {
        id: houseId++,
        villageId: spec.id,
        x: hx,
        z: hz,
        w: randRange(rng, 18, 26),
        h: randRange(rng, 13, 19),
        roofAlt: rng() > 0.72,
        status: 'intact', // 'intact' | 'burning' | 'burned'
        heat: 0,
      };
      houses.push(house);
      vHouses.push(house.id);
    }
    villages.push({
      id: spec.id,
      name: spec.name,
      cx: spec.cx,
      cz: spec.cz,
      totalHouses: spec.count,
      houseIds: vHouses,
    });
  }

  // Deterministic pine tree clusters around ridges, shorelines, and valleys (kept clear of lake/strip/villages).
  const trees = [];
  let attempts = 0;
  while (trees.length < 320 && attempts < 1400) {
    attempts += 1;
    const x = randRange(rng, -1750, 1750);
    const z = randRange(rng, -1550, 1750);
    if (isOverLake(lake, x, z, 55)) continue;
    if (isOverAirstrip(airstrip, x, z, 65)) continue;
    let nearVillage = false;
    for (const v of villages) {
      if (Math.hypot(x - v.cx, z - v.cz) < 175) {
        nearVillage = true;
        break;
      }
    }
    if (nearVillage) continue;
    trees.push({
      x,
      z,
      size: randRange(rng, 22, 42),
      shade: rng(),
    });
  }

  // Layered faceted mountain silhouette profiles (360-degree azimuth wrap for Monument Valley depth).
  const mountains = [0, 1, 2].map((layer) => {
    const peaks = [];
    const count = layer === 0 ? 28 : layer === 1 ? 34 : 40;
    for (let i = 0; i < count; i += 1) {
      const ang = (i / count) * Math.PI * 2;
      const baseH = layer === 0 ? 115 : layer === 1 ? 76 : 44;
      const amp = layer === 0 ? 75 : layer === 1 ? 48 : 30;
      peaks.push({
        angle: ang,
        height: baseH + randRange(rng, 0.15, 1) * amp,
        snow: layer === 0 && rng() > 0.35,
      });
    }
    return peaks;
  });

  // Midday cumulus cloud puffs around the sky dome.
  const clouds = [];
  for (let i = 0; i < 24; i += 1) {
    clouds.push({
      angle: (i / 24) * Math.PI * 2 + randRange(rng, -0.08, 0.08),
      elev: randRange(rng, 0.11, 0.32),
      width: randRange(rng, 90, 195),
      height: randRange(rng, 24, 48),
    });
  }

  return { lake, airstrip, villages, houses, trees, mountains, clouds };
}

export function isOverLake(lake, x, z, pad = 0) {
  const dx = x - lake.cx;
  const dz = z - lake.cz;
  const a = Math.atan2(dz, dx);
  const wobble = 1 + 0.11 * Math.sin(a * 3 + 0.5) + 0.06 * Math.cos(a * 5 - 0.8);
  const rx = lake.rx * wobble + pad;
  const rz = lake.rz * wobble + pad;
  return (dx * dx) / (rx * rx) + (dz * dz) / (rz * rz) <= 1;
}

export function isOverAirstrip(strip, x, z, pad = 0) {
  const rad = (strip.headingDeg * Math.PI) / 180;
  const fx = Math.sin(rad);
  const fz = Math.cos(rad);
  const rx = Math.cos(rad);
  const rz = -Math.sin(rad);
  const dx = x - strip.x;
  const dz = z - strip.z;
  const along = dx * fx + dz * fz;
  const across = dx * rx + dz * rz;
  return Math.abs(along) <= strip.length * 0.5 + pad && Math.abs(across) <= strip.width * 0.5 + pad;
}

export function terrainElevation(terrain, x, z) {
  if (isOverLake(terrain.lake, x, z, 10)) return 0;
  if (isOverAirstrip(terrain.airstrip, x, z, 30)) return 4;
  // Gentle scenic alpine valley undulations (kept low enough so flying altitude stays intuitive).
  const distFromCenter = Math.hypot(x - 100, z - 120);
  const ridge = Math.max(0, (distFromCenter - 780) * 0.045);
  const wave = Math.sin(x * 0.0028) * Math.cos(z * 0.0026) * 24 + Math.sin((x + z) * 0.0017) * 16;
  return Math.max(0, Math.min(260, ridge + wave + 14));
}
