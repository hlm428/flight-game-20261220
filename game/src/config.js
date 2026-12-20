// Static configuration, physics constants, mission accounting, and midday palette for ASHFALL SCOOP.

export const STEP = 1 / 60;
export const MISSION_DURATION = 360; // 6:00 in seconds
export const BEST_KEY = 'ashfall_scoop_best_v1';

export const VIEW = {
  desktopWidth: 1280,
  desktopHeight: 720,
  phoneWidth: 720,
  phoneHeight: 1280,
  focal: 450,
  horizonRatio: 0.35, // horizon at 35% of frame height
};

export const WORLD = {
  halfSize: 2400,
  speedToWorld: 0.85, // converts knots -> world units/s for brisk valley traversal
  ftToWorldY: 0.28,   // vertical projection scale
  maxAlt: 2400,
  minSafeAlt: 8,
};

export const FLIGHT = {
  minSpeed: 65,
  stallSpeed: 65,
  stallWarnSpeed: 72,
  maxSpeed: 180,
  cruiseSpeed: 118,
  maxBank: 45,          // degrees
  turnRateMin: 18,      // deg/s at high speed / full bank baseline
  turnRateMax: 28,      // deg/s at optimal corner speed
  bankRate: 88,         // deg/s roll responsiveness
  turnDragFactor: 0.15, // +15% drag at full 45 deg bank
  maxClimbFpm: 1200,    // 20 ft/s
  maxDescentFpm: 1500,  // 25 ft/s
  pitchRate: 36,        // deg/s
  maxPitchUp: 22,
  maxPitchDown: -24,
  fuelBurnBase: 0.14,   // %/sec idle-cruise
  fuelBurnThrottle: 0.22, // additional %/sec at full throttle
  stripRefuelRate: 26,  // %/sec when skimming/rolling on airstrip
};

export const WATER = {
  tankCapacity: 400,    // gallons
  scoopAltMax: 30,      // ft
  scoopSpeedMin: 90,    // kt
  scoopSpeedMax: 130,   // kt
  scoopMaxBank: 22,     // deg
  scoopRate: 100,       // gal/s
  dropDuration: 2.0,    // seconds for full 400 gal
  dropRate: 200,        // gal/s
  dropHitRadius: 115,   // world units footprint on terrain
};

export const FIRE_TYPES = {
  grass: { label: 'GRASS', loads: 1, waterRequired: 400, baseRadius: 56, spreadSpeed: 1.45, smokeHeight: 280 },
  pine:  { label: 'PINE',  loads: 1, waterRequired: 400, baseRadius: 68, spreadSpeed: 1.15, smokeHeight: 420 },
  crown: { label: 'CROWN', loads: 2, waterRequired: 800, baseRadius: 82, spreadSpeed: 1.65, smokeHeight: 560 },
};

export const MISSION_COUNTS = {
  grass: 4,
  pine: 5,
  crown: 3,
  totalFires: 12,
  totalLoads: 15,      // 4*1 + 5*1 + 3*2
  totalGallons: 6000,  // 15 * 400
  villages: 3,
  totalHouses: 73,     // 26 + 25 + 22
};

export const SMOKE = {
  heatRate: 12,        // +12 hull heat / sec inside smoke column
  coolRateAir: 6,      // -6 / sec in clear air
  coolRateWater: 18,   // -18 / sec while skimming lake or on strip
  shakeThreshold: 70,  // screenshake above 70 hull heat
  damageThreshold: 100,// hull loss at 100 heat
  columnRadius: 95,
};

export const WIND = {
  shiftInterval: 60,   // wind shifts every 1:00
  shiftCount: 5,       // 5 wind shifts over 6:00
  minSpeedKt: 10,
  maxSpeedKt: 22,
};

// Max 2 font families, zero external fonts.
export const FONTS = {
  display: '"Arial Black", "Impact", "Trebuchet MS", system-ui, sans-serif',
  mono: '"Consolas", "DejaVu Sans Mono", "Courier New", monospace',
};

// Bright midday alpine palette (Alto's Odyssey layered gradients + Monument Valley flat-shaded discipline).
export const PALETTE = {
  skyTop: '#0d7cc4',
  skyMid: '#37a9e0',
  skyHorizon: '#b9e9f9',
  sunCore: '#fffef2',
  sunGlow: 'rgba(255, 249, 214, 0.42)',
  cloudLit: '#f6fcff',
  cloudShade: '#c7e5f3',

  mtnFarLit: '#6c9ec0',
  mtnFarShade: '#4f7ea2',
  mtnMidLit: '#487e8a',
  mtnMidShade: '#315c6d',
  mtnNearLit: '#3a7a5c',
  mtnNearShade: '#265846',

  terrainBase: '#5b8f54',
  terrainLight: '#77ab61',
  terrainShadow: '#3e6e44',
  terrainRidge: '#89b46c',
  terrainChar: '#3a3533',

  lakeDeep: '#0c68b8',
  lakeMid: '#1888d8',
  lakeShallow: '#3cb4e8',
  lakeShore: '#d9cca4',
  lakeGlint: 'rgba(232, 250, 255, 0.72)',

  runwayAsphalt: '#4a545d',
  runwayLine: '#f2f5f7',
  hangarWall: '#e9eef0',
  hangarRoof: '#c74232',

  pineLit: '#2e6f46',
  pineShade: '#1d4c33',
  pineTrunk: '#593d2b',

  houseWall: '#f5efe2',
  houseShade: '#d8ceb8',
  houseRoof: '#c85038',
  houseRoofAlt: '#516a7c',
  houseBurned: '#2d2928',

  fireCore: '#fff6b5',
  fireMid: '#ff961c',
  fireOuter: '#e33b14',
  smokeLight: 'rgba(190, 184, 178, 0.56)',
  smokeDark: 'rgba(116, 111, 108, 0.52)',

  waterStream: '#bfefff',
  waterCore: '#e8faff',
  steam: 'rgba(246, 252, 255, 0.82)',
  spray: 'rgba(234, 249, 255, 0.88)',

  planeYellow: '#ffd018',
  planeYellowLit: '#ffe766',
  planeYellowShade: '#d49a00',
  planeRed: '#dc2b22',
  planeRedShade: '#9e1914',
  planeNavy: '#1e2c3d',
  planeGlass: '#5dc2f0',
  planeMetal: '#cfd8df',

  hudPanel: 'rgba(14, 22, 31, 0.88)',
  hudBezel: '#273545',
  hudBezelLit: '#465d75',
  hudText: '#f7fbff',
  hudMuted: '#9db4c8',
  hudCyan: '#4be3ff',
  hudAmber: '#ffbf36',
  hudGreen: '#4ce07a',
  hudRed: '#ff4b3e',
};
