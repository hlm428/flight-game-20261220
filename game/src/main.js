// Boot and fixed-timestep 60Hz loop for ASHFALL SCOOP.
// Supports ?shot=cover|scoop|release|phone&seed=7 paused deterministic screenshot scenes
// (paints 2 frames then sets window.__shotReady = true) and full keyboard+mouse+touch gameplay.

import { BEST_KEY, STEP } from './config.js';
import { createAudio } from './audio.js';
import { ACT_CONFIRM, ACT_MUTE, ACT_PAUSE, ACT_RESTART, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';
import { computeReadout, createWorld, STATUS_LOSE, STATUS_PLAY, STATUS_WIN } from './world.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : 7;

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');

const forcePortrait = shot === 'phone';
if (forcePortrait) {
  document.documentElement.dataset.layout = 'portrait';
}

const world = createWorld(seed);
const renderer = createRenderer(canvas, { forcePortrait });

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(val) {
  try {
    window.localStorage.setItem(BEST_KEY, String(val));
  } catch {
    // Ignore storage restriction in private/offline frames.
  }
}

function announce(msg) {
  if (statusEl) statusEl.textContent = msg;
}

function runShot(shotName) {
  const scene = stageShot(shotName, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, 61, scene.inputVisual);
    painted += 1;
    if (painted < 2) {
      requestAnimationFrame(paint);
    } else {
      window.__shotReady = true;
    }
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const audio = createAudio();
  const input = createInput(canvas, renderer, () => audio.unlock());
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Stage an inviting live flyover on the title screen
  stageShot('cover', world);
  world.state.shotMode = null;
  world.state.showCoverTitle = false;

  function startMission() {
    world.reset(seed);
    world.state.showCoverTitle = false;
    world.state.shotMode = null;
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Mission started. Skim Mirror Lake under 30 feet at 90 to 130 knots to scoop water. Douse 12 fires.');
  }

  function finishMission() {
    screen = SCREEN_OVER;
    const r = computeReadout(world.state);
    if (world.state.status === STATUS_WIN && r.standingHouses > best) {
      best = r.standingHouses;
      saveBest(best);
    }
    if (world.state.status === STATUS_WIN) {
      announce(`Victory! All 12 fires doused with ${r.standingHouses} of 73 houses saved.`);
    } else {
      announce(`Mission failed. ${world.state.loseReason}`);
    }
  }

  function handleActions() {
    const act = input.takeActions();
    if (act & ACT_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Audio muted.' : 'Audio enabled.');
    }
    if ((act & ACT_CONFIRM) && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      startMission();
    } else if ((act & ACT_RESTART) && screen !== SCREEN_TITLE) {
      startMission();
    } else if ((act & ACT_PAUSE) && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if ((act & (ACT_PAUSE | ACT_CONFIRM)) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Resumed.');
    }
  }

  function stepFixed() {
    if (screen === SCREEN_TITLE) {
      // Gentle scenic circling cruise over the alpine valley during Title screen
      world.step(STEP, { roll: 0.14, pitch: 0, throttleDelta: 0, release: false }, true);
      return;
    }
    const ctrl = input.sample(world.state.plane.throttle);
    const wasDropping = world.state.water.dropping;
    world.step(STEP, ctrl, false);
    if (!wasDropping && world.state.water.dropping) {
      audio.playReleaseWhoosh();
    }
    if (world.state.status === STATUS_WIN || world.state.status === STATUS_LOSE) {
      finishMission();
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    accumulator += dt;

    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        stepFixed();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }

    audio.update(world.state, screen === SCREEN_PLAY && world.state.status === STATUS_PLAY, dt);
    renderer.draw(world.state, screen, best, input.getVisual());
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('ASHFALL SCOOP. Press Space or tap to fly.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
