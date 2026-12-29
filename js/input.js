window.DQ = window.DQ || {};

/**
 * Unified keyboard, mouse, and touch input controller.
 * Uses DQ.Renderer.screenToWorld so aiming is accurate across any screen size or orientation.
 */
DQ.Input = (function createInput() {
  const keys = new Set();
  const touchHold = { left: false, right: false };
  let flipQueued = false;
  let pauseQueued = false;
  let muteQueued = false;
  let pointerAngle = null;
  let usePointerAim = false;
  let pointerAimAllowed = true;
  let boundCanvas = null;

  function updatePointerAngle(event) {
    if (!boundCanvas || !pointerAimAllowed) return;
    const world = DQ.Renderer && typeof DQ.Renderer.screenToWorld === "function"
      ? DQ.Renderer.screenToWorld(boundCanvas, event.clientX, event.clientY)
      : (() => {
        const rect = boundCanvas.getBoundingClientRect();
        return {
          x: (event.clientX - rect.left) * (DQ.CONFIG.WORLD_WIDTH / rect.width),
          y: (event.clientY - rect.top) * (DQ.CONFIG.WORLD_HEIGHT / rect.height)
        };
      })();
    pointerAngle = Math.atan2(world.y - DQ.CONFIG.CENTER_Y, world.x - DQ.CONFIG.CENTER_X);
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
    if (event.pointerType === "touch") {
      event.preventDefault();
    }
    updatePointerAngle(event);
    flipQueued = true;
  }

  function onBlur() {
    keys.clear();
    touchHold.left = false;
    touchHold.right = false;
  }

  function bindHoldButton(button, dir) {
    if (!button) return;
    const press = (e) => {
      e.preventDefault();
      usePointerAim = false;
      touchHold[dir] = true;
      button.classList.add("pressed");
    };
    const release = () => {
      touchHold[dir] = false;
      button.classList.remove("pressed");
    };
    button.addEventListener("pointerdown", press);
    button.addEventListener("pointerup", release);
    button.addEventListener("pointercancel", release);
    button.addEventListener("pointerleave", release);
  }

  return {
    init(canvas, touchButtons) {
      boundCanvas = canvas;
      window.addEventListener("keydown", onKeyDown, { passive: false });
      window.addEventListener("keyup", onKeyUp);
      window.addEventListener("blur", onBlur);
      canvas.addEventListener("pointermove", onPointerMove, { passive: true });
      canvas.addEventListener("pointerdown", onPointerDown);

      if (touchButtons) {
        bindHoldButton(touchButtons.left, "left");
        bindHoldButton(touchButtons.right, "right");
        if (touchButtons.flip) {
          touchButtons.flip.addEventListener("pointerdown", (e) => {
            e.preventDefault();
            flipQueued = true;
            touchButtons.flip.classList.add("pressed");
          });
          const releaseFlip = () => touchButtons.flip.classList.remove("pressed");
          touchButtons.flip.addEventListener("pointerup", releaseFlip);
          touchButtons.flip.addEventListener("pointercancel", releaseFlip);
          touchButtons.flip.addEventListener("pointerleave", releaseFlip);
        }
      }
    },

    getRotateAxis() {
      const left = keys.has("KeyA") || keys.has("ArrowLeft") || touchHold.left;
      const right = keys.has("KeyD") || keys.has("ArrowRight") || touchHold.right;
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
      touchHold.left = false;
      touchHold.right = false;
    }
  };
})();
