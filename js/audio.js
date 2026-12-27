/**
 * Mirror Sean: 370-Day Island — Procedural Cozy Web Audio
 * Zero external audio assets; gentle ocean surf + sparse cozy pentatonic kalimba chimes.
 */
(function (global) {
  'use strict';

  const MirrorIsland = (global.MirrorIsland = global.MirrorIsland || {});

  let ctx = null;
  let masterGain = null;
  let surfGain = null;
  let surfLfo = null;
  let isEnabled = false;
  let chimeTimer = null;
  let isNight = false;

  // Cozy pentatonic frequencies (C major / A minor pentatonic)
  const DAY_NOTES = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33];
  const NIGHT_NOTES = [220.0, 261.63, 293.66, 329.63, 392.0, 440.0];

  function initContext() {
    if (ctx) return;
    const AudioCtx = global.AudioContext || global.webkitAudioContext;
    if (!AudioCtx) return;

    ctx = new AudioCtx();
    masterGain = ctx.createGain();
    masterGain.gain.value = 0.0001;
    masterGain.connect(ctx.destination);

    // Gentle filtered brown/pink noise for ocean surf
    const bufferSize = ctx.sampleRate * 3;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    let lastOut = 0.0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.03 * white) / 1.03;
      lastOut = data[i];
      data[i] *= 2.4;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    noise.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    filter.Q.value = 0.7;

    surfGain = ctx.createGain();
    surfGain.gain.value = 0.14;

    // Slow wave swell LFO
    surfLfo = ctx.createOscillator();
    surfLfo.type = 'sine';
    surfLfo.frequency.value = 0.13; // ~7.7s ocean swell
    const lfoDepth = ctx.createGain();
    lfoDepth.gain.value = 0.08;
    surfLfo.connect(lfoDepth);
    lfoDepth.connect(surfGain.gain);

    noise.connect(filter);
    filter.connect(surfGain);
    surfGain.connect(masterGain);

    noise.start();
    surfLfo.start();
  }

  function playNote(freq, volume, duration) {
    if (!ctx || !isEnabled) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);

    // Gentle warm lowpass so it sounds like a cozy marimba / kalimba
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.frequency.exponentialRampToValueAtTime(420, now + duration);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);

    osc.start(now);
    osc.stop(now + duration + 0.05);
  }

  function scheduleAmbientChime() {
    if (!isEnabled) return;
    const delayMs = 3400 + Math.random() * 4800;
    chimeTimer = setTimeout(function () {
      if (!isEnabled) return;
      const scale = isNight ? NIGHT_NOTES : DAY_NOTES;
      const note = scale[Math.floor(Math.random() * scale.length)];
      playNote(note, 0.065, 1.8);
      if (Math.random() < 0.35) {
        const second = scale[Math.floor(Math.random() * scale.length)];
        setTimeout(function () {
          if (isEnabled) playNote(second, 0.045, 1.5);
        }, 320);
      }
      scheduleAmbientChime();
    }, delayMs);
  }

  function setEnabled(enable) {
    isEnabled = Boolean(enable);
    if (isEnabled) {
      initContext();
      if (!ctx) return false;
      if (ctx.state === 'suspended') {
        ctx.resume();
      }
      masterGain.gain.cancelScheduledValues(ctx.currentTime);
      masterGain.gain.setTargetAtTime(0.55, ctx.currentTime, 0.35);
      playUiChime('on');
      clearTimeout(chimeTimer);
      scheduleAmbientChime();
    } else {
      clearTimeout(chimeTimer);
      if (ctx && masterGain) {
        masterGain.gain.cancelScheduledValues(ctx.currentTime);
        masterGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.2);
      }
    }
    return isEnabled;
  }

  function playUiChime(kind) {
    if (!isEnabled || !ctx) return;
    if (kind === 'log') {
      playNote(392.0, 0.11, 0.45);
      setTimeout(function () {
        playNote(523.25, 0.11, 0.65);
      }, 90);
    } else if (kind === 'tap') {
      playNote(440.0, 0.07, 0.3);
    } else if (kind === 'on') {
      playNote(329.63, 0.08, 0.4);
      setTimeout(function () {
        playNote(392.0, 0.08, 0.5);
      }, 110);
    }
  }

  function setNightMood(night) {
    isNight = Boolean(night);
  }

  MirrorIsland.Audio = {
    toggle: function () {
      return setEnabled(!isEnabled);
    },
    isEnabled: function () {
      return isEnabled;
    },
    playUiChime: playUiChime,
    setNightMood: setNightMood
  };
})(window);
