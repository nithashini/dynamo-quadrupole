window.DQ = window.DQ || {};

/**
 * Lightweight Web Audio synthesizer for crisp arcade feedback.
 * No external audio files required; unlocks automatically on user gesture.
 */
DQ.Audio = (function createAudio() {
  let ctx = null;
  let enabled = true;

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

  function playTone(freqStart, freqEnd, duration, type, volume) {
    const audio = ensureContext();
    if (!audio) return;

    const now = audio.currentTime;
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

  return {
    isEnabled() {
      return enabled;
    },
    setEnabled(value) {
      enabled = Boolean(value);
      return enabled;
    },
    toggle() {
      enabled = !enabled;
      return enabled;
    },
    unlock() {
      ensureContext();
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
    hit() {
      playTone(170, 62, 0.22, "sawtooth", 0.09);
    },
    gameOver() {
      playTone(240, 72, 0.45, "sawtooth", 0.1);
    },
    click() {
      playTone(420, 620, 0.05, "sine", 0.05);
    }
  };
})();
