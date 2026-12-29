/**
 * Application entry point for Dynamo Quadrupole.
 * Connects DOM overlays/HUD, modals, settings, input controller, simulation, and renderer.
 */
(function bootstrap() {
  const canvas = document.getElementById("gameCanvas");

  const ui = {
    hud: document.getElementById("hud"),
    scoreValue: document.getElementById("scoreValue"),
    bestValue: document.getElementById("bestValue"),
    comboValue: document.getElementById("comboValue"),
    tokensValue: document.getElementById("tokensValue"),
    stabilityText: document.getElementById("stabilityText"),
    stabilityFill: document.getElementById("stabilityFill"),
    playerHpText: document.getElementById("playerHpText"),
    playerHpFill: document.getElementById("playerHpFill"),
    flywheelTier: document.getElementById("flywheelTier"),
    flywheelText: document.getElementById("flywheelText"),
    flywheelFill: document.getElementById("flywheelFill"),
    poleDots: [
      document.getElementById("poleDot0"),
      document.getElementById("poleDot1"),
      document.getElementById("poleDot2"),
      document.getElementById("poleDot3")
    ],
    muteBtn: document.getElementById("muteBtn"),
    pauseBtn: document.getElementById("pauseBtn"),

    // Touch Controls (visible on touch devices or when enabled in Settings)
    touchControls: document.getElementById("touchControls"),
    touchLeftBtn: document.getElementById("touchLeftBtn"),
    touchRightBtn: document.getElementById("touchRightBtn"),
    touchOutBtn: document.getElementById("touchOutBtn"),
    touchInBtn: document.getElementById("touchInBtn"),
    touchFlipBtn: document.getElementById("touchFlipBtn"),

    // Home Screen
    titleScreen: document.getElementById("titleScreen"),
    titleBest: document.getElementById("titleBest"),
    startBtn: document.getElementById("startBtn"),
    instructionsBtn: document.getElementById("instructionsBtn"),
    settingsBtn: document.getElementById("settingsBtn"),

    // Instructions Modal
    instructionsScreen: document.getElementById("instructionsScreen"),
    closeInstructionsBtn: document.getElementById("closeInstructionsBtn"),
    instructionsBackBtn: document.getElementById("instructionsBackBtn"),

    // Settings Modal
    settingsScreen: document.getElementById("settingsScreen"),
    closeSettingsBtn: document.getElementById("closeSettingsBtn"),
    settingsDoneBtn: document.getElementById("settingsDoneBtn"),
    settingSound: document.getElementById("settingSound"),
    settingShake: document.getElementById("settingShake"),
    modeBothBtn: document.getElementById("modeBothBtn"),
    modeKeyboardBtn: document.getElementById("modeKeyboardBtn"),
    touchAutoBtn: document.getElementById("touchAutoBtn"),
    touchOnBtn: document.getElementById("touchOnBtn"),
    touchOffBtn: document.getElementById("touchOffBtn"),
    settingSensitivity: document.getElementById("settingSensitivity"),
    sensitivityValue: document.getElementById("sensitivityValue"),
    settingsBestValue: document.getElementById("settingsBestValue"),
    resetBestBtn: document.getElementById("resetBestBtn"),

    // Pause Overlay
    pauseScreen: document.getElementById("pauseScreen"),
    resumeBtn: document.getElementById("resumeBtn"),
    pauseSettingsBtn: document.getElementById("pauseSettingsBtn"),
    restartBtn: document.getElementById("restartBtn"),
    menuBtn: document.getElementById("menuBtn"),

    // Guided Level 1 Banner & Completion Overlay
    levelBanner: document.getElementById("levelBanner"),
    levelStepTitle: document.getElementById("levelStepTitle"),
    levelStepCount: document.getElementById("levelStepCount"),
    levelStepDesc: document.getElementById("levelStepDesc"),
    levelProgressFill: document.getElementById("levelProgressFill"),
    cpDots: [
      document.getElementById("cpDot0"),
      document.getElementById("cpDot1"),
      document.getElementById("cpDot2")
    ],
    skipGuideBtn: document.getElementById("skipGuideBtn"),

    levelCompleteScreen: document.getElementById("levelCompleteScreen"),
    clearScore: document.getElementById("clearScore"),
    clearBonus: document.getElementById("clearBonus"),
    clearStability: document.getElementById("clearStability"),
    clearAchievements: document.getElementById("clearAchievements"),
    continueEndlessBtn: document.getElementById("continueEndlessBtn"),

    achievementToast: document.getElementById("achievementToast"),
    achTitle: document.getElementById("achTitle"),
    achDesc: document.getElementById("achDesc"),
    replayGuideBtn: document.getElementById("replayGuideBtn"),
    clearMenuBtn: document.getElementById("clearMenuBtn"),

    // Game Over Overlay
    gameOverScreen: document.getElementById("gameOverScreen"),
    gameOverTitle: document.getElementById("gameOverTitle"),
    finalScore: document.getElementById("finalScore"),
    finalBest: document.getElementById("finalBest"),
    retryCheckpointBtn: document.getElementById("retryCheckpointBtn"),
    retryBtn: document.getElementById("retryBtn"),
    overMenuBtn: document.getElementById("overMenuBtn")
  };

  DQ.settings = DQ.loadSettings();
  let state = DQ.createInitialState();
  let activeModal = null; // null | "instructions" | "settings"
  let resetConfirmTimer = null;
  let toastTimer = null;
  let lastTime = 0;

  function applySettings() {
    DQ.Audio.setEnabled(DQ.settings.soundEnabled);
    DQ.Input.setPointerAimAllowed(DQ.settings.controlMode === "both");
    ui.touchControls.classList.toggle("force-show", DQ.settings.touchControls === "on");
    ui.touchControls.classList.toggle("force-hide", DQ.settings.touchControls === "off");
    syncSettingsUi();
    syncHud();
  }

  function updateSetting(patch) {
    DQ.settings = { ...DQ.settings, ...patch };
    DQ.saveSettings(DQ.settings);
    applySettings();
  }

  function syncSettingsUi() {
    ui.settingSound.checked = DQ.settings.soundEnabled;
    ui.settingShake.checked = DQ.settings.screenShake;
    ui.modeBothBtn.classList.toggle("active", DQ.settings.controlMode === "both");
    ui.modeKeyboardBtn.classList.toggle("active", DQ.settings.controlMode === "keyboard");
    ui.touchAutoBtn.classList.toggle("active", DQ.settings.touchControls === "auto");
    ui.touchOnBtn.classList.toggle("active", DQ.settings.touchControls === "on");
    ui.touchOffBtn.classList.toggle("active", DQ.settings.touchControls === "off");
    ui.settingSensitivity.value = String(DQ.settings.rotateSensitivity);
    ui.sensitivityValue.textContent = DQ.settings.rotateSensitivity.toFixed(1) + "\u00d7";
    ui.settingsBestValue.textContent = state.bestScore;
  }

  function clearResetConfirm() {
    if (resetConfirmTimer) {
      clearTimeout(resetConfirmTimer);
      resetConfirmTimer = null;
    }
    ui.resetBestBtn.classList.remove("confirming");
    ui.resetBestBtn.textContent = "RESET";
  }

  function syncOverlays() {
    const mode = state.mode;
    ui.titleScreen.classList.toggle("hidden", mode !== DQ.MODES.TITLE || activeModal !== null);
    ui.instructionsScreen.classList.toggle("hidden", activeModal !== "instructions");
    ui.settingsScreen.classList.toggle("hidden", activeModal !== "settings");
    ui.pauseScreen.classList.toggle("hidden", mode !== DQ.MODES.PAUSED || activeModal !== null);
    ui.levelCompleteScreen.classList.toggle("hidden", mode !== DQ.MODES.LEVEL_COMPLETE);
    ui.gameOverScreen.classList.toggle("hidden", mode !== DQ.MODES.GAME_OVER);
    ui.hud.classList.toggle("hidden", mode === DQ.MODES.TITLE);
    ui.touchControls.classList.toggle("hidden", mode !== DQ.MODES.PLAYING || activeModal !== null);

    ui.titleBest.textContent = state.bestScore;
    ui.settingsBestValue.textContent = state.bestScore;
    ui.finalScore.textContent = state.score;
    ui.finalBest.textContent = state.bestScore;
    if (ui.gameOverTitle) {
      ui.gameOverTitle.textContent = state.failureReason || "CORE OVERLOAD";
    }
    ui.clearScore.textContent = state.score;
    ui.clearStability.textContent = Math.max(0, Math.round((state.stability / DQ.CONFIG.MAX_STABILITY) * 100)) + "%";
    if (state.progression) {
      ui.clearBonus.textContent = "+" + state.progression.levelBonus.total;
      ui.clearAchievements.textContent = state.progression.unlocked.length + " / " + DQ.Progression.ACHIEVEMENTS.length;
    }
    const canRetryCheckpoint = Boolean(state.level && state.level.active && state.level.checkpointIndex > 0);
    ui.retryCheckpointBtn.classList.toggle("hidden", !canRetryCheckpoint);
  }

  function syncHud() {
    ui.scoreValue.textContent = state.score;
    ui.bestValue.textContent = state.bestScore;
    ui.comboValue.textContent = "x" + state.combo;
    ui.tokensValue.textContent = state.progression ? state.progression.tokens.total : 0;

    if (state.progression && state.progression.toastQueue.length > 0 && !toastTimer) {
      const ach = state.progression.toastQueue.shift();
      ui.achTitle.textContent = ach.title;
      ui.achDesc.textContent = ach.desc;
      ui.achievementToast.classList.remove("hidden");
      if (DQ.Audio && typeof DQ.Audio.achievement === "function") {
        DQ.Audio.achievement();
      }
      toastTimer = setTimeout(() => {
        ui.achievementToast.classList.add("hidden");
        toastTimer = null;
      }, 2800);
    }

    const pct = Math.max(0, Math.round((state.stability / DQ.CONFIG.MAX_STABILITY) * 100));
    ui.stabilityText.textContent = pct + "%";
    ui.stabilityFill.style.width = pct + "%";
    ui.stabilityFill.classList.toggle("low", pct <= 30);

    if (state.player && ui.playerHpText && ui.playerHpFill) {
      const hpPct = Math.max(0, Math.round((state.player.health / state.player.maxHealth) * 100));
      ui.playerHpText.textContent = hpPct + "%";
      ui.playerHpFill.style.width = hpPct + "%";
      ui.playerHpFill.classList.toggle("low", hpPct <= 30);
    }

    if (DQ.Flywheel && state.flywheel) {
      const rpmPct = Math.round(DQ.Flywheel.getNormalizedRpm(state.flywheel) * 100);
      const tier = state.flywheel.tier;
      ui.flywheelTier.textContent = tier.label;
      ui.flywheelTier.style.color = tier.color;
      ui.flywheelText.textContent = rpmPct + "% (\u00d7" + tier.mult.toFixed(1) + ")";
      ui.flywheelFill.style.width = rpmPct + "%";
      ui.flywheelFill.classList.toggle("overdrive", rpmPct >= 90);
    }

    const poles = DQ.Engine.getPoles(state);
    const readyThreshold = DQ.CONFIG.FLYWHEEL ? DQ.CONFIG.FLYWHEEL.QUAD_LOCK_THRESHOLD : 0.35;
    for (let i = 0; i < ui.poleDots.length; i += 1) {
      const dot = ui.poleDots[i];
      const p = poles[i];
      const coil = state.flywheel && state.flywheel.coils ? state.flywheel.coils[i] : null;
      if (!dot || !p) continue;
      const isNorth = p.polarity > 0;
      dot.textContent = "P" + (i + 1) + "\u00b7" + (isNorth ? "N" : "S");
      dot.classList.toggle("north", isNorth);
      dot.classList.toggle("south", !isNorth);
      dot.classList.toggle("ready", Boolean(coil && coil.charge >= readyThreshold));
      dot.classList.toggle("fault", Boolean(coil && coil.fault > 0.15));
    }

    ui.muteBtn.textContent = DQ.Audio.isEnabled() ? "SFX ON" : "SFX OFF";

    const step = DQ.Levels && state.level && state.level.active
      ? DQ.Levels.getCurrentStep(state.level)
      : null;
    const showBanner = state.mode === DQ.MODES.PLAYING && Boolean(step) && activeModal === null;
    ui.levelBanner.classList.toggle("hidden", !showBanner);
    if (showBanner) {
      ui.levelStepTitle.textContent = step.title;
      ui.levelStepCount.textContent = state.level.progress + " / " + step.target;
      ui.levelStepDesc.textContent = step.desc;
      if (ui.levelProgressFill) {
        const progPct = Math.min(100, Math.round((state.level.progress / step.target) * 100));
        ui.levelProgressFill.style.width = progPct + "%";
      }
      for (let i = 0; i < ui.cpDots.length; i += 1) {
        const dot = ui.cpDots[i];
        if (!dot) continue;
        dot.classList.toggle("done", i < state.level.stepIndex);
        dot.classList.toggle("active", i === state.level.stepIndex);
      }
    }
  }

  function openModal(modalName) {
    DQ.Audio.unlock();
    DQ.Audio.click();
    activeModal = modalName;
    clearResetConfirm();
    syncSettingsUi();
    syncOverlays();
  }

  function closeModal() {
    if (!activeModal) return;
    DQ.Audio.click();
    activeModal = null;
    clearResetConfirm();
    DQ.Input.clearActions();
    syncOverlays();
  }

  function startGame(opts) {
    DQ.Audio.unlock();
    DQ.Audio.click();
    activeModal = null;
    clearResetConfirm();
    state = DQ.createInitialState(state.bestScore, opts);
    state.mode = DQ.MODES.PLAYING;
    DQ.Input.clearActions();
    syncOverlays();
    syncHud();
  }

  function skipToEndless() {
    DQ.Audio.click();
    if (DQ.Levels) {
      state.level = DQ.Levels.createEndlessMode();
    }
    syncOverlays();
    syncHud();
  }

  function continueEndless() {
    DQ.Audio.click();
    if (DQ.Levels) {
      state.level = DQ.Levels.createEndlessMode();
    }
    state.mode = DQ.MODES.PLAYING;
    DQ.Input.clearActions();
    syncOverlays();
    syncHud();
  }

  function togglePause() {
    if (activeModal) {
      closeModal();
      return;
    }
    if (state.mode === DQ.MODES.PLAYING) {
      state.mode = DQ.MODES.PAUSED;
      DQ.Audio.click();
    } else if (state.mode === DQ.MODES.PAUSED) {
      state.mode = DQ.MODES.PLAYING;
      DQ.Audio.click();
    }
    DQ.Input.clearActions();
    syncOverlays();
  }

  function returnToMenu() {
    DQ.Audio.click();
    activeModal = null;
    clearResetConfirm();
    state = DQ.createInitialState(state.bestScore);
    state.mode = DQ.MODES.TITLE;
    DQ.Input.clearActions();
    syncOverlays();
    syncHud();
  }

  function toggleAudio() {
    updateSetting({ soundEnabled: !DQ.settings.soundEnabled });
  }

  function handleResetBest() {
    if (!ui.resetBestBtn.classList.contains("confirming")) {
      ui.resetBestBtn.classList.add("confirming");
      ui.resetBestBtn.textContent = "CONFIRM?";
      resetConfirmTimer = setTimeout(clearResetConfirm, 3000);
      return;
    }
    state.bestScore = 0;
    DQ.saveBestScore(0);
    clearResetConfirm();
    DQ.Audio.click();
    syncOverlays();
    syncHud();
  }

  function onGlobalKeyDown(event) {
    if (event.code === "Escape" && activeModal) {
      event.preventDefault();
      DQ.Input.consumePause();
      closeModal();
      return;
    }
    if (event.code === "Enter" && state.mode === DQ.MODES.TITLE && !activeModal) {
      event.preventDefault();
      startGame();
    }
  }

  function frame(timestamp) {
    if (!lastTime) lastTime = timestamp;
    const rawDt = (timestamp - lastTime) / 1000;
    lastTime = timestamp;
    const dt = Math.min(rawDt, 0.05);

    if (DQ.Input.consumeMute()) {
      toggleAudio();
    }

    if (DQ.Input.consumePause()) {
      togglePause();
    }

    const prevMode = state.mode;
    if (state.mode === DQ.MODES.PLAYING) {
      DQ.Engine.updatePlaying(state, dt, DQ.Input);
    } else if (state.mode === DQ.MODES.TITLE) {
      DQ.Engine.updateIdle(state, dt);
    } else {
      if (state.mode === DQ.MODES.GAME_OVER && DQ.Player && state.player) {
        DQ.Player.update(state.player, state, dt, null);
      }
      if (state.mode === DQ.MODES.GAME_OVER && DQ.Flywheel && state.flywheel) {
        DQ.Flywheel.update(state.flywheel, state, dt);
      }
      DQ.Engine.updateEffects(state, dt);
    }

    if (state.mode !== prevMode) {
      syncOverlays();
    }

    syncHud();
    DQ.Renderer.render(canvas, state);
    requestAnimationFrame(frame);
  }

  function retryFromCheckpoint() {
    DQ.Audio.click();
    if (DQ.Levels && DQ.Levels.restoreCheckpoint(state)) {
      DQ.Input.clearActions();
      syncOverlays();
      syncHud();
    } else {
      startGame();
    }
  }

  // Bind Home Screen buttons
  ui.startBtn.addEventListener("click", () => startGame());
  ui.instructionsBtn.addEventListener("click", () => openModal("instructions"));
  ui.settingsBtn.addEventListener("click", () => openModal("settings"));

  // Bind Instructions modal
  ui.closeInstructionsBtn.addEventListener("click", closeModal);
  ui.instructionsBackBtn.addEventListener("click", closeModal);
  ui.instructionsScreen.addEventListener("click", (e) => {
    if (e.target === ui.instructionsScreen) closeModal();
  });

  // Bind Settings modal
  ui.closeSettingsBtn.addEventListener("click", closeModal);
  ui.settingsDoneBtn.addEventListener("click", closeModal);
  ui.settingsScreen.addEventListener("click", (e) => {
    if (e.target === ui.settingsScreen) closeModal();
  });
  ui.settingSound.addEventListener("change", (e) => {
    updateSetting({ soundEnabled: e.target.checked });
    if (e.target.checked) DQ.Audio.click();
  });
  ui.settingShake.addEventListener("change", (e) => {
    updateSetting({ screenShake: e.target.checked });
    DQ.Audio.click();
  });
  ui.modeBothBtn.addEventListener("click", () => {
    updateSetting({ controlMode: "both" });
    DQ.Audio.click();
  });
  ui.modeKeyboardBtn.addEventListener("click", () => {
    updateSetting({ controlMode: "keyboard" });
    DQ.Audio.click();
  });
  ui.touchAutoBtn.addEventListener("click", () => {
    updateSetting({ touchControls: "auto" });
    DQ.Audio.click();
  });
  ui.touchOnBtn.addEventListener("click", () => {
    updateSetting({ touchControls: "on" });
    DQ.Audio.click();
  });
  ui.touchOffBtn.addEventListener("click", () => {
    updateSetting({ touchControls: "off" });
    DQ.Audio.click();
  });
  ui.settingSensitivity.addEventListener("input", (e) => {
    updateSetting({ rotateSensitivity: parseFloat(e.target.value) });
  });
  ui.resetBestBtn.addEventListener("click", handleResetBest);

  // Bind HUD, Pause, Level Complete & Game Over controls
  ui.skipGuideBtn.addEventListener("click", skipToEndless);
  ui.continueEndlessBtn.addEventListener("click", continueEndless);
  ui.replayGuideBtn.addEventListener("click", () => startGame());
  ui.clearMenuBtn.addEventListener("click", returnToMenu);
  ui.resumeBtn.addEventListener("click", togglePause);
  ui.pauseSettingsBtn.addEventListener("click", () => openModal("settings"));
  ui.restartBtn.addEventListener("click", () => startGame());
  ui.menuBtn.addEventListener("click", returnToMenu);
  ui.retryCheckpointBtn.addEventListener("click", retryFromCheckpoint);
  ui.retryBtn.addEventListener("click", () => startGame());
  ui.overMenuBtn.addEventListener("click", returnToMenu);
  ui.pauseBtn.addEventListener("click", togglePause);
  ui.muteBtn.addEventListener("click", toggleAudio);
  window.addEventListener("keydown", onGlobalKeyDown);

  function handleResize() {
    DQ.Renderer.render(canvas, state);
  }

  // Initialize input, settings, UI, responsive resize observers, and main loop
  DQ.Input.init(canvas, {
    left: ui.touchLeftBtn,
    right: ui.touchRightBtn,
    in: ui.touchInBtn,
    out: ui.touchOutBtn,
    flip: ui.touchFlipBtn
  });
  window.addEventListener("resize", handleResize);
  window.addEventListener("orientationchange", handleResize);
  if (typeof ResizeObserver === "function") {
    const observer = new ResizeObserver(handleResize);
    observer.observe(canvas);
  }

  applySettings();
  syncOverlays();
  handleResize();
  requestAnimationFrame(frame);
})();
