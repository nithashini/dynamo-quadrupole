window.DQ = window.DQ || {};

/**
 * First Guided Level ("Sector 01: Intake Calibration").
 * Walks new players through 3 bite-sized interactive objectives with gentle pacing,
 * simplified obstacles (2 outer guide pylons instead of 4), and live visual cues.
 */
DQ.Levels = (function createLevelsModule() {
  const cfg = DQ.CONFIG;

  const STEPS = Object.freeze([
    {
      id: "match",
      checkpoint: 1,
      checkpointName: "CP-1 \u00b7 INTAKE",
      title: "OBJECTIVE 1 / 3 \u00b7 ROTATE & MATCH",
      desc: "Rotate with A/D (or drag) to catch 2 orbs on matching poles.",
      target: 2
    },
    {
      id: "flip",
      checkpoint: 2,
      checkpointName: "CP-2 \u00b7 POLARITY",
      title: "OBJECTIVE 2 / 3 \u00b7 FLIP POLARITY",
      desc: "Press SPACE / Q / E or tap FLIP twice to swap N \u2194 S polarity.",
      target: 2
    },
    {
      id: "guide",
      checkpoint: 3,
      checkpointName: "CP-3 \u00b7 CORE GUIDE",
      title: "OBJECTIVE 3 / 3 \u00b7 GUIDE ICON TO CORE",
      desc: "Pull a drifting 3D icon from the tube and steer it into the Core.",
      target: 1
    }
  ]);

  // Simplified obstacle subset for Level 1 (2 diagonal guide bumpers, wider safe lanes)
  const LEVEL_1_OBSTACLE_IDS = Object.freeze(["baffle-nw", "baffle-se"]);

  function createGuidedLevel1() {
    return {
      active: true,
      id: 1,
      name: "SECTOR 01 \u00b7 INTAKE CALIBRATION",
      stepIndex: 0,
      progress: 0,
      checkpointIndex: 0,
      checkpointSnapshot: { score: 0, stability: cfg.MAX_STABILITY, health: 100, rpm: 18 },
      completed: false,
      stepFlash: 0,
      spawnCooldown: 0.9,
      introBannerTimer: 2.2,
      goldenIcoSpawned: false,
      activeObstacleIds: LEVEL_1_OBSTACLE_IDS
    };
  }

  function createEndlessMode() {
    return {
      active: false,
      id: 2,
      name: "ENDLESS TURBINE",
      stepIndex: STEPS.length,
      progress: 0,
      completed: true,
      stepFlash: 0,
      spawnCooldown: 0,
      introBannerTimer: 0,
      goldenIcoSpawned: false,
      activeObstacleIds: null // null = all 4 pylons active
    };
  }

  function getCurrentStep(level) {
    if (!level || !level.active || level.completed) return null;
    return STEPS[Math.min(level.stepIndex, STEPS.length - 1)] || null;
  }

  function isObstacleActive(level, obstacleId) {
    if (!level || !level.active || !level.activeObstacleIds) return true;
    return level.activeObstacleIds.includes(obstacleId);
  }

  function advanceProgress(level, amount) {
    if (!level || !level.active || level.completed) return { stepCompleted: false, levelCompleted: false };
    const step = getCurrentStep(level);
    if (!step) return { stepCompleted: false, levelCompleted: false };

    level.progress = Math.min(step.target, level.progress + (amount || 1));
    if (level.progress < step.target) {
      return { stepCompleted: false, levelCompleted: false };
    }

    level.stepFlash = 1;
    level.progress = 0;
    level.stepIndex += 1;
    level.checkpointIndex = Math.max(level.checkpointIndex, level.stepIndex);

    if (level.stepIndex >= STEPS.length) {
      level.completed = true;
      level.active = false;
      return { stepCompleted: true, levelCompleted: true };
    }

    return { stepCompleted: true, levelCompleted: false };
  }

  function saveCheckpoint(state) {
    const level = state.level;
    if (!level || !level.active) return;
    level.checkpointSnapshot = {
      score: state.score,
      stability: Math.max(55, state.stability),
      health: state.player ? Math.max(60, state.player.health) : 100,
      rpm: state.flywheel ? state.flywheel.rpm : 18
    };
  }

  function restoreCheckpoint(state) {
    const level = state.level;
    if (!level || !level.checkpointSnapshot) return false;
    const snap = level.checkpointSnapshot;
    state.score = snap.score;
    state.stability = snap.stability;
    if (state.player) {
      state.player.health = typeof snap.health === "number" ? snap.health : 100;
    }
    state.failureReason = null;
    state.combo = 1;
    state.orbs = [];
    if (state.flywheel) {
      state.flywheel.rpm = snap.rpm;
      state.flywheel.tier = DQ.Flywheel.getTierForRpm(snap.rpm);
    }
    level.progress = 0;
    level.stepIndex = Math.min(level.checkpointIndex, STEPS.length - 1);
    level.goldenIcoSpawned = false;
    state.mode = DQ.MODES.PLAYING;
    return true;
  }

  function recordEvent(state, eventType) {
    const level = state.level;
    if (!level || !level.active || level.completed) {
      return { stepCompleted: false, levelCompleted: false };
    }
    const step = getCurrentStep(level);
    if (!step) return { stepCompleted: false, levelCompleted: false };

    if (step.id === "match" && (eventType === "poleMatch" || eventType === "coreOrb")) {
      return advanceProgress(level, 1);
    }
    if (step.id === "flip" && eventType === "flip") {
      return advanceProgress(level, 1);
    }
    if (step.id === "guide" && (eventType === "icoCore" || eventType === "playerPass")) {
      return advanceProgress(level, 1);
    }
    return { stepCompleted: false, levelCompleted: false };
  }

  /**
   * Spawns a gentle golden calibration icon near the top bend of the winding tube
   * once the player reaches Step 3 so the objective is immediately clear & achievable.
   */
  function ensureCalibrationIco(state) {
    const level = state.level;
    if (!level || !level.active || level.goldenIcoSpawned) return;
    const step = getCurrentStep(level);
    if (!step || step.id !== "guide" || !DQ.WindingTube || !state.windingTube) return;

    const sp = DQ.WindingTube.sampleAt(0.42);
    state.windingTube.icos.push({
      u: 0.42,
      speed: 0.025, // slow & easy to grab
      driftPhase: 0,
      driftAmp: 2,
      size: 14,
      rotX: 0.4,
      rotY: 0.8,
      rotZ: 0,
      spinX: 1.4,
      spinY: 1.7,
      spinZ: 0.4,
      kind: "gold",
      polarity: 0,
      mode: "tube",
      vx: 0,
      vy: 0,
      ageGuided: 0,
      harvested: false,
      lockGlow: 0.6,
      activeLinks: [],
      x: sp.x,
      y: sp.y
    });
    level.goldenIcoSpawned = true;
  }

  function update(state, dt) {
    const level = state.level;
    if (!level) return;
    level.stepFlash = Math.max(0, level.stepFlash - dt * 2.2);
    level.introBannerTimer = Math.max(0, level.introBannerTimer - dt);
    if (state.mode === DQ.MODES.PLAYING && level.active) {
      ensureCalibrationIco(state);
    }
  }

  /**
   * Draws subtle diegetic target cues on the canvas during the guided level:
   * - Soft pulsing golden target halo around the Dynamo Core during Step 3.
   * - Gentle celebratory step flash ring when an objective completes.
   */
  function drawGuideCues(ctx, state) {
    const level = state.level;
    if (!level || !level.active) return;
    const step = getCurrentStep(level);
    const t = state.ambientPhase;

    if (step && step.id === "guide") {
      const pulse = 0.5 + 0.5 * Math.sin(t * 5);
      ctx.save();
      ctx.strokeStyle = cfg.COLORS.gold;
      ctx.globalAlpha = 0.28 + pulse * 0.4;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([7, 7]);
      ctx.lineDashOffset = -t * 28;
      ctx.beginPath();
      ctx.arc(cfg.CENTER_X, cfg.CENTER_Y, cfg.CORE_RADIUS + 18 + pulse * 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (level.stepFlash > 0.04) {
      const p = 1 - level.stepFlash;
      ctx.save();
      ctx.strokeStyle = cfg.COLORS.gold;
      ctx.globalAlpha = level.stepFlash * 0.85;
      ctx.lineWidth = 5 * level.stepFlash;
      ctx.beginPath();
      ctx.arc(cfg.CENTER_X, cfg.CENTER_Y, cfg.CORE_RADIUS + 20 + p * 210, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  return {
    STEPS,
    LEVEL_1_OBSTACLE_IDS,
    createGuidedLevel1,
    createEndlessMode,
    getCurrentStep,
    isObstacleActive,
    saveCheckpoint,
    restoreCheckpoint,
    recordEvent,
    update,
    drawGuideCues
  };
})();
