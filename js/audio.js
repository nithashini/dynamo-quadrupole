window.DQ = window.DQ || {};

/**
 * Lightweight Web Audio synthesizer for Dynamo Quadrupole.
 * Provides procedural background music, movement thruster hum, collision impacts,
 * polarity flips, and achievement fanfare chimes without external audio files.
 */
DQ.Audio = (function createAudio() {
  let ctx = null;
  let enabled = true;
  let musicTimer = null;
  let musicStep = 0;
  let lastMoveSfx = 0;

  const MUSIC_NOTES = [130.81, 164.81, 196.0, 246.94, 196.0, 164.81, 146.83, 196.0];

  function ensureContext() {
    if (!enabled) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
    }
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function playTone(freqStart, freqEnd, duration, type, volume, delaySec) {
    const audio = ensureContext();
    if (!audio) return;

    const now = audio.currentTime + (delaySec || 0);
    const osc = audio.createOscillator();
    const gain = audio.createGain();

    osc.type = type || "sine";
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), now + duration);

    gain.gain.setValueAtTime(volume || 0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function startMusic() {
    if (musicTimer || !enabled) return;
    ensureContext();
    musicTimer = setInterval(() => {
      if (!enabled || !ctx || ctx.state !== "running") return;
      const note = MUSIC_NOTES[musicStep % MUSIC_NOTES.length];
      playTone(note, note * 0.995, 0.36, "triangle", 0.022, 0);
      if (musicStep % 4 === 0) {
        playTone(note * 0.5, note * 0.5, 0.55, "sine", 0.028, 0);
      }
      musicStep += 1;
    }, 420);
  }

  function stopMusic() {
    if (musicTimer) {
      clearInterval(musicTimer);
      musicTimer = null;
    }
  }

  return {
    isEnabled() {
      return enabled;
    },
    setEnabled(value) {
      enabled = Boolean(value);
      if (!enabled) stopMusic();
      else startMusic();
      return enabled;
    },
    toggle() {
      enabled = !enabled;
      if (!enabled) stopMusic();
      else startMusic();
      return enabled;
    },
    unlock() {
      ensureContext();
      startMusic();
    },
    startMusic,
    stopMusic,
    moveHum(speedNorm) {
      if (!enabled || speedNorm < 0.2) return;
      const nowMs = Date.now();
      if (nowMs - lastMoveSfx < 150) return;
      lastMoveSfx = nowMs;
      const freq = 95 + speedNorm * 65;
      playTone(freq, freq * 1.08, 0.08, "sine", 0.018);
    },
    flip(polaritySign) {
      if (polaritySign > 0) {
        playTone(260, 520, 0.09, "triangle", 0.07);
      } else {
        playTone(500, 240, 0.09, "triangle", 0.07);
      }
    },
    score(combo) {
      const base = 360 + Math.min(combo, 10) * 42;
      playTone(base, base * 1.45, 0.12, "sine", 0.08);
    },
    deflect() {
      playTone(280, 460, 0.075, "triangle", 0.05);
    },
    collidePlatform() {
      playTone(155, 110, 0.065, "square", 0.035);
    },
    collideObstacle() {
      playTone(320, 190, 0.08, "triangle", 0.055);
    },
    hit() {
      playTone(170, 62, 0.22, "sawtooth", 0.09);
    },
    achievement() {
      playTone(523.25, 523.25, 0.12, "triangle", 0.065, 0.0);
      playTone(659.25, 659.25, 0.12, "triangle", 0.065, 0.09);
      playTone(783.99, 783.99, 0.14, "triangle", 0.07, 0.18);
      playTone(1046.5, 1046.5, 0.26, "sine", 0.08, 0.27);
    },
    gameOver() {
      playTone(240, 72, 0.45, "sawtooth", 0.1);
    },
    click() {
      playTone(420, 620, 0.05, "sine", 0.05);
    }
  };
})();
