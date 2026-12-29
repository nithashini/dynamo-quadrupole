window.DQ = window.DQ || {};

/**
 * Game state constants and centralized state factory.
 */
DQ.MODES = Object.freeze({
  TITLE: "title",
  PLAYING: "playing",
  PAUSED: "paused",
  GAME_OVER: "game_over"
});

DQ.loadBestScore = function loadBestScore() {
  try {
    const raw = localStorage.getItem(DQ.CONFIG.STORAGE_KEY);
    const parsed = parseInt(raw, 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
};

DQ.saveBestScore = function saveBestScore(score) {
  try {
    localStorage.setItem(DQ.CONFIG.STORAGE_KEY, String(Math.floor(score)));
  } catch {
    // Ignore storage errors (e.g. private browsing restrictions).
  }
};

DQ.createInitialState = function createInitialState(bestScore) {
  const cfg = DQ.CONFIG;
  return {
    mode: DQ.MODES.TITLE,
    elapsed: 0,
    score: 0,
    bestScore: typeof bestScore === "number" ? bestScore : DQ.loadBestScore(),
    combo: 1,
    stability: cfg.MAX_STABILITY,

    // Quadrupole ring orientation & polarity (+1 = N/S/N/S, -1 = S/N/S/N)
    ringAngle: -Math.PI / 4,
    polaritySign: 1,
    flipCooldown: 0,
    flipFlash: 0,

    // Spawner & active entities
    spawnTimer: 0.6,
    orbs: [],
    particles: [],
    floatingTexts: [],

    // Subtle camera juice
    shakeTime: 0,
    shakePower: 0,
    corePulse: 0,
    ambientPhase: 0
  };
};
