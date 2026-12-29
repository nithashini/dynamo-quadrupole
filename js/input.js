window.DQ = window.DQ || {};

/**
 * Unified keyboard & pointer input controller.
 * Separates raw browser events from game loop logic.
 */
DQ.Input = (function createInput() {
  const keys = new Set();
  let flipQueued = false;
  let pauseQueued = false;
  let muteQueued = false;
  let pointerAngle = null;
  let usePointerAim = false;
  let pointerAimAllowed = true;
  let boundCanvas = null;

  function updatePointerAngle(event) {
    if (!boundCanvas || !pointerAimAllowed) return;
    const rect = boundCanvas.getBoundingClientRect();
    const scaleX = DQ.CONFIG.WORLD_WIDTH / rect.width;
    const scaleY = DQ.CONFIG.WORLD_HEIGHT / rect.height;
    const x = (event.clientX - rect.left) * scaleX;
    const y = (event.clientY - rect.top) * scaleY;
    pointerAngle = Math.atan2(y - DQ.CONFIG.CENTER_Y, x - DQ.CONFIG.CENTER_X);
    usePointerAim = true;
  }

  function onKeyDown(event) {
    const code = event.code;
    if (["ArrowLeft", "ArrowRight", "Space"].includes(code)) {
      event.preventDefault();
    }

    if (code === "KeyA" || code === "ArrowLeft" || code === "KeyD" || code === "ArrowRight") {
      usePointerAim = false;
    }

    if (!event.repeat) {
      if (code === "Space" || code === "ShiftLeft" || code === "ShiftRight") {
        flipQueued = true;
      } else if (code === "KeyP" || code === "Escape") {
        pauseQueued = true;
      } else if (code === "KeyM") {
        muteQueued = true;
      }
    }

    keys.add(code);
  }

  function onKeyUp(event) {
    keys.delete(event.code);
  }

  function onPointerMove(event) {
    if (event.pointerType === "mouse" || event.buttons > 0) {
      updatePointerAngle(event);
    }
  }

  function onPointerDown(event) {
    if (event.target !== boundCanvas) return;
    updatePointerAngle(event);
    flipQueued = true;
  }

  function onBlur() {
    keys.clear();
  }

  return {
    init(canvas) {
      boundCanvas = canvas;
      window.addEventListener("keydown", onKeyDown, { passive: false });
      window.addEventListener("keyup", onKeyUp);
      window.addEventListener("blur", onBlur);
      canvas.addEventListener("pointermove", onPointerMove);
      canvas.addEventListener("pointerdown", onPointerDown);
    },

    getRotateAxis() {
      const left = keys.has("KeyA") || keys.has("ArrowLeft");
      const right = keys.has("KeyD") || keys.has("ArrowRight");
      return (right ? 1 : 0) - (left ? 1 : 0);
    },

    getPointerTargetAngle() {
      return pointerAimAllowed && usePointerAim ? pointerAngle : null;
    },

    setPointerAimAllowed(allowed) {
      pointerAimAllowed = Boolean(allowed);
      if (!pointerAimAllowed) {
        usePointerAim = false;
        pointerAngle = null;
      }
    },

    consumeFlip() {
      const value = flipQueued;
      flipQueued = false;
      return value;
    },

    consumePause() {
      const value = pauseQueued;
      pauseQueued = false;
      return value;
    },

    consumeMute() {
      const value = muteQueued;
      muteQueued = false;
      return value;
    },

    clearActions() {
      flipQueued = false;
      pauseQueued = false;
    }
  };
})();
