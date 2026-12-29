window.DQ = window.DQ || {};

/**
 * Game state constants and centralized state factory.
 */
DQ.MODES = Object.freeze({
  TITLE: "title",
  PLAYING: "playing",
  PAUSED: "paused",
  LEVEL_COMPLETE: "level_complete",
  GAME_OVER: "game_over"
});

DQ.DEFAULT_SETTINGS = Object.freeze({
  soundEnabled: true,
  screenShake: true,
  controlMode: "both", // "both" | "keyboard"
  touchControls: "auto", // "auto" | "on" | "off"
  rotateSensitivity: 1.0
});

DQ.loadSettings = function loadSettings() {
  const defaults = DQ.DEFAULT_SETTINGS;
  try {
    const raw = localStorage.getItem(DQ.CONFIG.SETTINGS_KEY);
    if (!raw) return { ...defaults };
    const parsed = JSON.parse(raw);
    const sens = Number(parsed.rotateSensitivity);
    const touchMode = ["auto", "on", "off"].includes(parsed.touchControls)
      ? parsed.touchControls
      : defaults.touchControls;
    return {
      soundEnabled: typeof parsed.soundEnabled === "boolean" ? parsed.soundEnabled : defaults.soundEnabled,
      screenShake: typeof parsed.screenShake === "boolean" ? parsed.screenShake : defaults.screenShake,
      controlMode: parsed.controlMode === "keyboard" ? "keyboard" : "both",
      touchControls: touchMode,
      rotateSensitivity: Number.isFinite(sens) ? Math.min(1.6, Math.max(0.6, sens)) : defaults.rotateSensitivity
    };
  } catch {
    return { ...defaults };
  }
};

DQ.saveSettings = function saveSettings(settings) {
  try {
    localStorage.setItem(DQ.CONFIG.SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors (e.g. private browsing restrictions).
  }
};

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

DQ.createInitialState = function createInitialState(bestScore, opts) {
  const cfg = DQ.CONFIG;
  const startEndless = Boolean(opts && opts.endless);
  return {
    mode: DQ.MODES.TITLE,
    elapsed: 0,
    score: 0,
    bestScore: typeof bestScore === "number" ? bestScore : DQ.loadBestScore(),
    combo: 1,
    stability: cfg.MAX_STABILITY,

    // Active level / guided onboarding state
    level: DQ.Levels
      ? (startEndless ? DQ.Levels.createEndlessMode() : DQ.Levels.createGuidedLevel1())
      : null,

    // Quadrupole ring orientation & polarity (+1 = N/S/N/S, -1 = S/N/S/N)
    ringAngle: -Math.PI / 4,
    polaritySign: 1,
    flipCooldown: 0,
    flipFlash: 0,

    // Main player character (VOLT-4 magnetic containment rig)
    player: DQ.Player ? DQ.Player.create(-Math.PI / 4) : null,

    // Central Flywheel-Coil Quadrupole system
    flywheel: DQ.Flywheel ? DQ.Flywheel.create() : null,

    // Pressurized winding conduit tube with drifting 3D icosahedrons
    windingTube: DQ.WindingTube ? DQ.WindingTube.create() : null,

    // Periodic wind gusts affecting lightweight tokens
    wind: DQ.Wind ? DQ.Wind.create() : null,

    // Dynamic hazards (moving platforms, danger zones, orbiting obstacles)
    hazards: DQ.Hazards ? DQ.Hazards.create() : null,

    // Points, collected tokens, achievements & level completion bonuses
    progression: DQ.Progression ? DQ.Progression.create() : null,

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
