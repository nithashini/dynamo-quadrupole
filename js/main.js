/**
 * Application entry point for Dynamo Quadrupole.
 * Connects DOM overlays/HUD, input controller, simulation loop, and renderer.
 */
(function bootstrap() {
  const canvas = document.getElementById("gameCanvas");

  const ui = {
    hud: document.getElementById("hud"),
    scoreValue: document.getElementById("scoreValue"),
    bestValue: document.getElementById("bestValue"),
    comboValue: document.getElementById("comboValue"),
    stabilityText: document.getElementById("stabilityText"),
    stabilityFill: document.getElementById("stabilityFill"),
    muteBtn: document.getElementById("muteBtn"),
    pauseBtn: document.getElementById("pauseBtn"),

    titleScreen: document.getElementById("titleScreen"),
    titleBest: document.getElementById("titleBest"),
    startBtn: document.getElementById("startBtn"),

    pauseScreen: document.getElementById("pauseScreen"),
    resumeBtn: document.getElementById("resumeBtn"),
    restartBtn: document.getElementById("restartBtn"),
    menuBtn: document.getElementById("menuBtn"),

    gameOverScreen: document.getElementById("gameOverScreen"),
    finalScore: document.getElementById("finalScore"),
    finalBest: document.getElementById("finalBest"),
    retryBtn: document.getElementById("retryBtn"),
    overMenuBtn: document.getElementById("overMenuBtn")
  };

  let state = DQ.createInitialState();
  let lastTime = 0;

  function syncOverlays() {
    const mode = state.mode;
    ui.titleScreen.classList.toggle("hidden", mode !== DQ.MODES.TITLE);
    ui.pauseScreen.classList.toggle("hidden", mode !== DQ.MODES.PAUSED);
    ui.gameOverScreen.classList.toggle("hidden", mode !== DQ.MODES.GAME_OVER);
    ui.hud.classList.toggle("hidden", mode === DQ.MODES.TITLE);

    ui.titleBest.textContent = state.bestScore;
    ui.finalScore.textContent = state.score;
    ui.finalBest.textContent = state.bestScore;
  }

  function syncHud() {
    ui.scoreValue.textContent = state.score;
    ui.bestValue.textContent = state.bestScore;
    ui.comboValue.textContent = "x" + state.combo;

    const pct = Math.max(0, Math.round((state.stability / DQ.CONFIG.MAX_STABILITY) * 100));
    ui.stabilityText.textContent = pct + "%";
    ui.stabilityFill.style.width = pct + "%";
    ui.stabilityFill.classList.toggle("low", pct <= 30);
    ui.muteBtn.textContent = DQ.Audio.isEnabled() ? "SFX ON" : "SFX OFF";
  }

  function startGame() {
    DQ.Audio.unlock();
    DQ.Audio.click();
    state = DQ.createInitialState(state.bestScore);
    state.mode = DQ.MODES.PLAYING;
    DQ.Input.clearActions();
    syncOverlays();
    syncHud();
  }

  function togglePause() {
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
    state = DQ.createInitialState(state.bestScore);
    state.mode = DQ.MODES.TITLE;
    DQ.Input.clearActions();
    syncOverlays();
    syncHud();
  }

  function toggleAudio() {
    DQ.Audio.toggle();
    syncHud();
  }

  function frame(timestamp) {
    if (!lastTime) lastTime = timestamp;
    const rawDt = (timestamp - lastTime) / 1000;
    lastTime = timestamp;
    const dt = Math.min(rawDt, 0.05); // Clamp dt to keep physics stable across tab switches.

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
      DQ.Engine.updateEffects(state, dt);
    }

    if (state.mode !== prevMode) {
      syncOverlays();
    }

    syncHud();
    DQ.Renderer.render(canvas, state);
    requestAnimationFrame(frame);
  }

  // Bind UI controls
  ui.startBtn.addEventListener("click", startGame);
  ui.resumeBtn.addEventListener("click", togglePause);
  ui.restartBtn.addEventListener("click", startGame);
  ui.menuBtn.addEventListener("click", returnToMenu);
  ui.retryBtn.addEventListener("click", startGame);
  ui.overMenuBtn.addEventListener("click", returnToMenu);
  ui.pauseBtn.addEventListener("click", togglePause);
  ui.muteBtn.addEventListener("click", toggleAudio);

  // Initialize input, UI, and main loop
  DQ.Input.init(canvas);
  syncOverlays();
  syncHud();
  requestAnimationFrame(frame);
})();
