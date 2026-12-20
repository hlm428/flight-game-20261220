// Procedural WebAudio synthesizer (zero external assets, muted until first user gesture).
// Synthesizes twin-propeller engine drone, airspeed wind rush, lake scoop spray,
// water drop rush + steam hiss, fire doused chime, wind shift tone, and stall/heat warnings.

export function createAudio() {
  let ctx = null;
  let unlocked = false;
  let muted = false;
  let engineOsc = null;
  let engineSub = null;
  let engineGain = null;
  let noiseGain = null;
  let noiseFilter = null;
  let scoopGain = null;
  let warnTimer = 0;

  function createNoiseBuffer(audioCtx) {
    const len = audioCtx.sampleRate * 2;
    const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  function unlock() {
    if (unlocked) {
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    try {
      ctx = new AudioCtx();
      unlocked = true;

      // Twin-propeller harmonic drone
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 68;

      engineSub = ctx.createOscillator();
      engineSub.type = 'triangle';
      engineSub.frequency.value = 34;

      const engFilter = ctx.createBiquadFilter();
      engFilter.type = 'lowpass';
      engFilter.frequency.value = 220;

      engineGain = ctx.createGain();
      engineGain.gain.value = 0;

      engineOsc.connect(engFilter);
      engineSub.connect(engFilter);
      engFilter.connect(engineGain);
      engineGain.connect(ctx.destination);
      engineOsc.start();
      engineSub.start();

      // Continuous noise source for wind rush & water scoop spray
      const noiseBuf = createNoiseBuffer(ctx);
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = noiseBuf;
      windSrc.loop = true;

      noiseFilter = ctx.createBiquadFilter();
      noiseFilter.type = 'bandpass';
      noiseFilter.frequency.value = 420;
      noiseFilter.Q.value = 0.8;

      noiseGain = ctx.createGain();
      noiseGain.gain.value = 0;

      windSrc.connect(noiseFilter);
      noiseFilter.connect(noiseGain);
      noiseGain.connect(ctx.destination);
      windSrc.start();

      const scoopSrc = ctx.createBufferSource();
      scoopSrc.buffer = noiseBuf;
      scoopSrc.loop = true;
      const scoopFilter = ctx.createBiquadFilter();
      scoopFilter.type = 'highpass';
      scoopFilter.frequency.value = 1100;
      scoopGain = ctx.createGain();
      scoopGain.gain.value = 0;
      scoopSrc.connect(scoopFilter);
      scoopFilter.connect(scoopGain);
      scoopGain.connect(ctx.destination);
      scoopSrc.start();
    } catch {
      unlocked = false;
    }
  }

  function playTone(freq, endFreq, duration, type = 'sine', volume = 0.14) {
    if (!unlocked || muted || !ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function playDousedChime() {
    if (!unlocked || muted || !ctx) return;
    playTone(523.25, 659.25, 0.18, 'triangle', 0.16);
    setTimeout(() => playTone(659.25, 783.99, 0.24, 'triangle', 0.15), 110);
    setTimeout(() => playTone(783.99, 1046.5, 0.34, 'sine', 0.14), 220);
  }

  function playWindShift() {
    playTone(340, 220, 0.38, 'sine', 0.11);
  }

  function playReleaseWhoosh() {
    if (!unlocked || muted || !ctx) return;
    playTone(280, 110, 0.45, 'sawtooth', 0.07);
  }

  function update(state, active, dt) {
    if (!unlocked || !ctx || !engineGain) return;
    const now = ctx.currentTime;
    if (muted || !active) {
      engineGain.gain.setTargetAtTime(0, now, 0.08);
      noiseGain.gain.setTargetAtTime(0, now, 0.08);
      scoopGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }

    const p = state.plane;
    const thr = p.fuel > 0 ? p.throttle : 0;
    const baseHz = 54 + thr * 62 + (p.speed - 65) * 0.18;
    engineOsc.frequency.setTargetAtTime(baseHz, now, 0.06);
    engineSub.frequency.setTargetAtTime(baseHz * 0.5, now, 0.06);
    engineGain.gain.setTargetAtTime(p.fuel > 0 ? 0.045 + thr * 0.055 : 0.008, now, 0.08);

    const windVol = Math.min(0.085, Math.max(0.01, (p.speed - 55) / 1600));
    noiseFilter.frequency.setTargetAtTime(300 + p.speed * 4.5, now, 0.08);
    noiseGain.gain.setTargetAtTime(state.water.dropping ? windVol + 0.08 : windVol, now, 0.08);

    scoopGain.gain.setTargetAtTime(state.water.scooping ? 0.11 : 0, now, 0.06);

    // Cockpit stall or critical heat warning beep
    warnTimer = Math.max(0, warnTimer - dt);
    if (warnTimer <= 0 && (p.stalling || p.hullHeat > 70)) {
      playTone(p.hullHeat > 70 ? 920 : 640, p.hullHeat > 70 ? 840 : 540, 0.11, 'square', 0.06);
      warnTimer = 0.42;
    }

    if (state.lastEvents.doused > 0) playDousedChime();
    if (state.lastEvents.windShift) playWindShift();
  }

  function toggleMute() {
    muted = !muted;
    return muted;
  }

  return {
    unlock,
    update,
    toggleMute,
    playReleaseWhoosh,
    get muted() { return muted; },
  };
}
