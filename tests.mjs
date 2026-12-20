// Automated Node tests for ASHFALL SCOOP simulation logic, accounting, fire spread,
// wind shifts, water scooping/release, deterministic ?shot= states, and file constraints.

import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { FLIGHT, MISSION_COUNTS, MISSION_DURATION, SMOKE, STEP, WATER, WIND } from './game/src/config.js';
import { applyWaterToFires, countActiveFires, countStandingHouses, totalGallonsRequired } from './game/src/fire.js';
import { canScoop, triggerRelease } from './game/src/water.js';
import { computeGrade, computeReadout, createWorld, STATUS_LOSE, STATUS_WIN } from './game/src/world.js';
import { stageShot } from './game/src/shots.js';

const root = fileURLToPath(new URL('.', import.meta.url));
let passed = 0;

function test(name, fn) {
  fn();
  passed += 1;
  console.log(`PASS: ${name}`);
}

// 1. Mission accounting: 4 grass + 5 pine + 3 crown = 12 fires, 15 loads, 6000 gal, 3 villages, 73 houses
test('Mission accounting (4 grass / 5 pine / 3 crown = 15 loads = 6000 gal, 3 villages = 73 houses)', () => {
  const world = createWorld(7);
  const s = world.state;
  const counts = { grass: 0, pine: 0, crown: 0 };
  for (const f of s.fires) counts[f.kind] += 1;

  assert.equal(counts.grass, 4);
  assert.equal(counts.pine, 5);
  assert.equal(counts.crown, 3);
  assert.equal(s.fires.length, MISSION_COUNTS.totalFires);
  assert.equal(totalGallonsRequired(s.fires), 6000);
  assert.equal(totalGallonsRequired(s.fires) / WATER.tankCapacity, 15);
  assert.equal(s.villages.length, 3);
  assert.equal(s.houses.length, 73);
  assert.equal(countStandingHouses(s.houses), 73);
});

// 2. Flight physics: speed envelope 65-180 kt, stall at 65, bank max 45 deg, turn drag +15% at full bank
test('Flight envelope, stall, bank limit 45 deg, turn rate 18-28 deg/s, and +15% turn drag', () => {
  const wLevel = createWorld(7);
  const wBank = createWorld(7);
  wLevel.state.plane.throttle = 0.7;
  wLevel.state.plane.speed = 130;
  wBank.state.plane.throttle = 0.7;
  wBank.state.plane.speed = 130;

  const hdgStart = wBank.state.plane.heading;
  for (let i = 0; i < 120; i += 1) {
    wLevel.step(STEP, { roll: 0, pitch: 0, throttleDelta: 0, release: false }, false);
    wBank.step(STEP, { roll: 1, pitch: 0, throttleDelta: 0, release: false }, false);
  }
  assert.ok(Math.abs(wBank.state.plane.bank - FLIGHT.maxBank) < 0.01, 'Bank must clamp at 45 deg');
  assert.ok(wBank.state.plane.speed < wLevel.state.plane.speed - 3, 'Full bank must induce extra drag reducing speed');

  // Verify turn rate at steady full bank is within 18-28 deg/s
  const hdgA = wBank.state.plane.heading;
  wBank.step(1.0, { roll: 1, pitch: 0, throttleDelta: 0, release: false }, false);
  const deltaHdg = ((wBank.state.plane.heading - hdgA) + 360) % 360;
  assert.ok(deltaHdg >= 18 && deltaHdg <= 28.5, `Turn rate ${deltaHdg} deg/s out of 18-28 range`);

  // Verify stall at <= 65 kt
  const wStall = createWorld(7);
  wStall.state.plane.throttle = 0;
  wStall.state.plane.speed = 63;
  wStall.step(STEP, { roll: 0, pitch: 0, throttleDelta: 0, release: false }, false);
  assert.equal(wStall.state.plane.stalling, true);
  assert.ok(wStall.state.plane.vsiFpm < 0, 'Stall must induce descent');
});

// 3. Lake scoop (90-130 kt, <30 ft over lake -> 100 gal/s up to 400 gal)
test('Lake scoop fills at 100 gal/s only within 90-130 kt and <30 ft over lake', () => {
  const world = createWorld(7);
  const s = world.state;
  s.plane.x = s.terrain.lake.cx;
  s.plane.z = s.terrain.lake.cz;
  s.plane.alt = 18;
  s.plane.speed = 105;
  s.plane.bank = 0;
  s.plane.overLake = true;
  s.water.tank = 100;

  assert.equal(canScoop(s.plane, s.water.tank), true);
  for (let i = 0; i < 60; i += 1) {
    s.plane.x = s.terrain.lake.cx;
    s.plane.z = s.terrain.lake.cz;
    s.plane.alt = 18;
    s.plane.speed = 105;
    world.step(STEP, { roll: 0, pitch: 0, throttleDelta: 0, release: false }, false);
  }
  assert.ok(Math.abs(s.water.tank - 200) < 3, `Expected ~200 gal after 1s scoop, got ${s.water.tank}`);

  // Too high (>= 30 ft) or too slow (< 90 kt) cannot scoop
  s.plane.alt = 35;
  assert.equal(canScoop(s.plane, s.water.tank), false);
  s.plane.alt = 18;
  s.plane.speed = 82;
  assert.equal(canScoop(s.plane, s.water.tank), false);
});

// 4. Water drop: 400 gal over 2.0 s (200 gal/s), crown needs 2 loads, dousing never increments houses
test('Water release drops 400 gal over 2s, crown fire requires 2 loads, douse never increments houses', () => {
  const world = createWorld(7);
  const s = world.state;
  s.water.tank = 400;
  assert.equal(triggerRelease(s.water), true);

  for (let i = 0; i < 60; i += 1) {
    world.step(STEP, { roll: 0, pitch: 0, throttleDelta: 0, release: false }, false);
  }
  assert.ok(Math.abs(s.water.tank - 200) < 5, `Expected ~200 gal after 1s drop, got ${s.water.tank}`);
  for (let i = 0; i < 65; i += 1) {
    world.step(STEP, { roll: 0, pitch: 0, throttleDelta: 0, release: false }, false);
  }
  assert.equal(s.water.tank, 0);
  assert.equal(s.water.dropping, false);

  // Crown fire needs 800 gal (2 full 400-gal loads)
  const crown = s.fires.find((f) => f.kind === 'crown');
  assert.equal(crown.waterRequired, 800);
  applyWaterToFires(s.fires, s.houses, crown.frontX, crown.frontZ, 115, 400, 10);
  assert.equal(crown.active, true, 'Crown fire must remain active after 1 load');

  // Burn 5 houses, then douse crown with second load -> houses standing must NOT increment
  for (let i = 0; i < 5; i += 1) s.houses[i].status = 'burned';
  const beforeStanding = countStandingHouses(s.houses);
  applyWaterToFires(s.fires, s.houses, crown.frontX, crown.frontZ, 115, 400, 20);
  assert.equal(crown.active, false, 'Crown fire must douse after 2nd load');
  assert.equal(countStandingHouses(s.houses), beforeStanding, 'Dousing must never increment burned houses');
});

// 5. Smoke hull heat (+12/s, shake >70, fail at 100)
test('Smoke columns add +12/s hull heat, trigger shake >70, and lose at 100', () => {
  const world = createWorld(7);
  const s = world.state;
  const f = s.fires[0];
  s.plane.x = f.frontX;
  s.plane.z = f.frontZ;
  s.plane.alt = 80;
  s.plane.hullHeat = 65;

  // Step 1 second inside smoke
  for (let i = 0; i < 60; i += 1) {
    s.plane.x = f.frontX;
    s.plane.z = f.frontZ;
    s.plane.alt = 80;
    world.step(STEP, { roll: 0, pitch: 0, throttleDelta: 0, release: false }, false);
  }
  assert.ok(s.plane.hullHeat > 74 && s.plane.hullHeat < 80, `Expected ~77 heat after 1s in smoke, got ${s.plane.hullHeat}`);
  assert.ok(s.shakeAmount > 0, 'Hull heat > 70 must trigger screenshake');

  // Push to 100 -> lose
  s.plane.hullHeat = 99.5;
  s.plane.x = f.frontX;
  s.plane.z = f.frontZ;
  s.plane.alt = 80;
  world.step(0.2, { roll: 0, pitch: 0, throttleDelta: 0, release: false }, false);
  assert.equal(s.status, STATUS_LOSE);
});

// 6. Wind shifts every 1:00 (5 shifts over 6:00)
test('Wind shifts deterministically 5 times (every 1:00 over 6:00)', () => {
  const world = createWorld(7);
  // Keep 1 active fire far from villages so mission runs the full 6:00 while checking wind shifts
  for (let i = 1; i < world.state.fires.length; i += 1) world.state.fires[i].active = false;
  world.state.fires[0].x = -1200;
  world.state.fires[0].z = -1200;
  world.state.fires[0].frontX = -1200;
  world.state.fires[0].frontZ = -1200;

  let shifts = 0;
  for (let sec = 0; sec < MISSION_DURATION; sec += 1) {
    world.state.plane.fuel = 100;
    world.state.plane.alt = 1200;
    world.state.plane.hullHeat = 0;
    const ev = world.step(1.0, { roll: 0, pitch: 0, throttleDelta: 0, release: false }, false);
    if (ev.windShift) shifts += 1;
  }
  assert.equal(shifts, WIND.shiftCount);
});

// 7. Win & Grade + Lose on off-strip fuel depletion
test('Win condition on 12/12 doused with grade & lose on fuel empty off-strip', () => {
  const wWin = createWorld(7);
  for (const f of wWin.state.fires) {
    applyWaterToFires(wWin.state.fires, wWin.state.houses, f.frontX, f.frontZ, 120, f.waterRequired, 100);
  }
  wWin.step(STEP, { roll: 0, pitch: 0, throttleDelta: 0, release: false }, false);
  assert.equal(wWin.state.status, STATUS_WIN);
  const g = computeGrade(wWin.state);
  assert.equal(g.grade, 'S');

  const wFuel = createWorld(7);
  wFuel.state.plane.x = 1200;
  wFuel.state.plane.z = -1200;
  wFuel.state.plane.alt = 600;
  wFuel.state.plane.fuel = 0;
  wFuel.step(STEP, { roll: 0, pitch: 0, throttleDelta: 0, release: false }, false);
  assert.equal(wFuel.state.status, STATUS_LOSE);
});

// 8. Deterministic shot states (cover, scoop, release, phone) & exact SLOT A / SLOT B readouts
test('Deterministic ?shot=cover|scoop|release|phone&seed=7 exact readouts and double-run identity', () => {
  const w1 = createWorld(7);
  const w2 = createWorld(7);

  // Cover
  stageShot('cover', w1);
  stageShot('cover', w2);
  const c1 = computeReadout(w1.state);
  const c2 = computeReadout(w2.state);
  assert.deepEqual(c1, c2, 'Double-run cover readout must be identical');
  assert.equal(c1.altFt, 1240);
  assert.equal(c1.spdKt, 118);
  assert.equal(c1.hdgDeg, 42);
  assert.equal(c1.tankGal, 400);
  assert.equal(c1.activeFires, 9);
  assert.equal(c1.totalFires, 12);
  assert.equal(c1.standingHouses, 61);
  assert.equal(c1.totalHouses, 73);
  assert.equal(c1.timeLeftSec, 222); // 3:42
  assert.equal(c1.windKt, 14);
  assert.equal(w1.state.showCoverTitle, true);

  // Scoop
  stageShot('scoop', w1);
  const sc = computeReadout(w1.state);
  assert.equal(sc.altFt, 18);
  assert.equal(sc.spdKt, 105);
  assert.equal(sc.hdgDeg, 91);
  assert.equal(sc.tankGal, 286);
  assert.equal(sc.tankPct, 71.5);
  assert.equal(sc.scooping, true);
  assert.equal(w1.state.showCoverTitle, false);

  // Release (later state than cover!)
  stageShot('release', w1);
  const rel = computeReadout(w1.state);
  assert.ok(rel.timeLeftSec < c1.timeLeftSec, 'Release shot must be later than cover');
  assert.equal(rel.activeFires, 8);
  assert.equal(rel.standingHouses, 61);
  assert.equal(rel.tankGal, 0);
  assert.equal(w1.state.banner?.text, 'FIRE DOUSED');
  assert.ok(w1.state.water.drops.length > 0, 'Water stream must be visible');
  assert.ok(w1.state.water.steamPuffs.length > 0, 'Steam must be visible');
  assert.equal(w1.state.showCoverTitle, false);

  // Phone portrait
  const phoneScene = stageShot('phone', w1);
  assert.equal(phoneScene.portrait, true);
  assert.equal(w1.state.showCoverTitle, false);
});

// 9. Static constraints: zero external URLs in game/ and every source file <= 25KB
test('Zero external URLs in game/ and every source file <= 25KB', () => {
  const files = ['game/index.html'];
  for (const name of readdirSync(join(root, 'game/src'))) {
    files.push(`game/src/${name}`);
  }
  for (const rel of files) {
    const full = join(root, rel);
    const bytes = statSync(full).size;
    assert.ok(bytes <= 25600, `${rel} is ${bytes} bytes (> 25KB)`);
    const content = readFileSync(full, 'utf8');
    assert.ok(!/https?:\/\//i.test(content), `External URL found in ${rel}`);
  }
});

console.log(`\nALL ${passed} TESTS PASSED.`);
