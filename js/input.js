window.DQ = window.DQ || {};

/**
 * Unified keyboard, mouse, and multi-touch input controller.
 * Features:
 * - Opposing-key priority ("last pressed wins") for crisp keyboard movement.
 * - Full WASD + Arrow keys (Left/Right rotate, Up/Down shift radially).
 * - Multi-touch pointerId capture on mobile buttons (prevents stuck/dropped touches).
 * - Smart canvas touch: quick tap flips polarity; dragging smoothly steers & scales radius.
 */
DQ.Input = (function createInput() {
  const keys = new Set();
  const keyOrder = { rotate: [], radial: [] };
  const touchHold = {
    left: new Set(),
    right: new Set(),
    in: new Set(),
    out: new Set()
  };

  let flipQueued = false;
  let pauseQueued = false;
  let muteQueued = false;

  let pointerAngle = null;
  let pointerRadius = null;
  let usePointerAim = false;
  let pointerAimAllowed = true;
  let boundCanvas = null;

  // Active canvas touch tracking (distinguish tap-to-flip vs drag-to-move)
  let activeTouchId = null;
  let touchStartX = 0;
  let touchStartY = 0;
  let touchStartTime = 0;
  let touchDragged = false;

  const TAP_MAX_MS = 220;
  const TAP_MAX_DIST = 14;

  function haptic(ms) {
    if (navigator && typeof navigator.vibrate === "function") {
      try {
        navigator.vibrate(ms);
      } catch {
        // Ignore browsers blocking haptics.
      }
    }
  }

  function pushOrder(list, dir) {
    const idx = list.indexOf(dir);
    if (idx !== -1) list.splice(idx, 1);
    list.push(dir);
  }

  function removeOrder(list, dir) {
    const idx = list.indexOf(dir);
    if (idx !== -1) list.splice(idx, 1);
  }

  function updatePointerTarget(event) {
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

    const dx = world.x - DQ.CONFIG.CENTER_X;
    const dy = world.y - DQ.CONFIG.CENTER_Y;
    const dist = Math.hypot(dx, dy);
    if (dist > 12) {
      pointerAngle = Math.atan2(dy, dx);
      pointerRadius = Math.max(
        DQ.CONFIG.PLAYER_MIN_ORBIT,
        Math.min(DQ.CONFIG.PLAYER_MAX_ORBIT, dist)
      );
      usePointerAim = true;
    }
  }

  function onKeyDown(event) {
    const code = event.code;
    if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space"].includes(code)) {
      event.preventDefault();
    }

    if (code === "KeyA" || code === "ArrowLeft") {
      usePointerAim = false;
      pushOrder(keyOrder.rotate, -1);
    } else if (code === "KeyD" || code === "ArrowRight") {
      usePointerAim = false;
      pushOrder(keyOrder.rotate, 1);
    } else if (code === "KeyW" || code === "ArrowUp") {
      usePointerAim = false;
      pushOrder(keyOrder.radial, 1);
    } else if (code === "KeyS" || code === "ArrowDown") {
      usePointerAim = false;
      pushOrder(keyOrder.radial, -1);
    }

    if (!event.repeat) {
      if (code === "Space" || code === "ShiftLeft" || code === "ShiftRight" || code === "KeyE" || code === "KeyQ") {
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
    const code = event.code;
    keys.delete(code);

    if ((code === "KeyA" || code === "ArrowLeft") && !keys.has("KeyA") && !keys.has("ArrowLeft")) {
      removeOrder(keyOrder.rotate, -1);
    } else if ((code === "KeyD" || code === "ArrowRight") && !keys.has("KeyD") && !keys.has("ArrowRight")) {
      removeOrder(keyOrder.rotate, 1);
    } else if ((code === "KeyW" || code === "ArrowUp") && !keys.has("KeyW") && !keys.has("ArrowUp")) {
      removeOrder(keyOrder.radial, 1);
    } else if ((code === "KeyS" || code === "ArrowDown") && !keys.has("KeyS") && !keys.has("ArrowDown")) {
      removeOrder(keyOrder.radial, -1);
    }
  }

  function onPointerDown(event) {
    if (event.target !== boundCanvas) return;

    if (event.pointerType === "touch") {
      event.preventDefault();
      if (activeTouchId === null) {
        activeTouchId = event.pointerId;
        touchStartX = event.clientX;
        touchStartY = event.clientY;
        touchStartTime = performance.now();
        touchDragged = false;
        if (typeof boundCanvas.setPointerCapture === "function") {
          try {
            boundCanvas.setPointerCapture(event.pointerId);
          } catch {
            // Ignore capture errors on synthetic events.
          }
        }
      }
      return;
    }

    // Mouse / pen click flips polarity immediately while updating aim.
    updatePointerTarget(event);
    flipQueued = true;
  }

  function onPointerMove(event) {
    if (event.pointerType === "touch") {
      if (event.pointerId !== activeTouchId) return;
      const dist = Math.hypot(event.clientX - touchStartX, event.clientY - touchStartY);
      if (dist > TAP_MAX_DIST) {
        touchDragged = true;
      }
      if (touchDragged) {
        updatePointerTarget(event);
      }
      return;
    }

    if (event.pointerType === "mouse" || event.buttons > 0) {
      updatePointerTarget(event);
    }
  }

  function onPointerUp(event) {
    if (event.pointerType !== "touch" || event.pointerId !== activeTouchId) return;
    const elapsed = performance.now() - touchStartTime;
    const dist = Math.hypot(event.clientX - touchStartX, event.clientY - touchStartY);

    if (!touchDragged && elapsed <= TAP_MAX_MS && dist <= TAP_MAX_DIST) {
      flipQueued = true;
      haptic(12);
    }

    activeTouchId = null;
    touchDragged = false;
  }

  function onPointerCancel(event) {
    if (event.pointerId === activeTouchId) {
      activeTouchId = null;
      touchDragged = false;
    }
  }

  function clearAllHolds() {
    keys.clear();
    keyOrder.rotate.length = 0;
    keyOrder.radial.length = 0;
    touchHold.left.clear();
    touchHold.right.clear();
    touchHold.in.clear();
    touchHold.out.clear();
    activeTouchId = null;
    touchDragged = false;
  }

  function bindHoldButton(button, bucket) {
    if (!button) return;
    const activeSet = touchHold[bucket];

    const press = (e) => {
      e.preventDefault();
      e.stopPropagation();
      usePointerAim = false;
      activeSet.add(e.pointerId);
      button.classList.add("pressed");
      if (typeof button.setPointerCapture === "function") {
        try {
          button.setPointerCapture(e.pointerId);
        } catch {
          // Ignore capture errors on synthetic events.
        }
      }
    };

    const release = (e) => {
      activeSet.delete(e.pointerId);
      if (activeSet.size === 0) {
        button.classList.remove("pressed");
      }
    };

    button.addEventListener("pointerdown", press);
    button.addEventListener("pointerup", release);
    button.addEventListener("pointercancel", release);
    button.addEventListener("lostpointercapture", release);
  }

  function bindActionButton(button, onTrigger) {
    if (!button) return;
    const activeIds = new Set();

    button.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      activeIds.add(e.pointerId);
      button.classList.add("pressed");
      onTrigger();
      haptic(12);
      if (typeof button.setPointerCapture === "function") {
        try {
          button.setPointerCapture(e.pointerId);
        } catch {
          // Ignore capture errors.
        }
      }
    });

    const release = (e) => {
      activeIds.delete(e.pointerId);
      if (activeIds.size === 0) {
        button.classList.remove("pressed");
      }
    };

    button.addEventListener("pointerup", release);
    button.addEventListener("pointercancel", release);
    button.addEventListener("lostpointercapture", release);
  }

  return {
    init(canvas, touchButtons) {
      boundCanvas = canvas;
      window.addEventListener("keydown", onKeyDown, { passive: false });
      window.addEventListener("keyup", onKeyUp);
      window.addEventListener("blur", clearAllHolds);
      document.addEventListener("visibilitychange", () => {
        if (document.hidden) clearAllHolds();
      });

      canvas.addEventListener("pointerdown", onPointerDown);
      canvas.addEventListener("pointermove", onPointerMove, { passive: true });
      canvas.addEventListener("pointerup", onPointerUp);
      canvas.addEventListener("pointercancel", onPointerCancel);

      if (touchButtons) {
        bindHoldButton(touchButtons.left, "left");
        bindHoldButton(touchButtons.right, "right");
        bindHoldButton(touchButtons.in, "in");
        bindHoldButton(touchButtons.out, "out");
        bindActionButton(touchButtons.flip, () => {
          flipQueued = true;
        });
      }
    },

    getRotateAxis() {
      const touchLeft = touchHold.left.size > 0;
      const touchRight = touchHold.right.size > 0;
      if (touchLeft || touchRight) {
        return (touchRight ? 1 : 0) - (touchLeft ? 1 : 0);
      }
      if (keyOrder.rotate.length > 0) {
        return keyOrder.rotate[keyOrder.rotate.length - 1];
      }
      return 0;
    },

    getRadialAxis() {
      const touchIn = touchHold.in.size > 0;
      const touchOut = touchHold.out.size > 0;
      if (touchOut || touchIn) {
        return (touchOut ? 1 : 0) - (touchIn ? 1 : 0);
      }
      if (keyOrder.radial.length > 0) {
        return keyOrder.radial[keyOrder.radial.length - 1];
      }
      return 0;
    },

    getPointerTargetAngle() {
      return pointerAimAllowed && usePointerAim ? pointerAngle : null;
    },

    getPointerTargetRadius() {
      return pointerAimAllowed && usePointerAim ? pointerRadius : null;
    },

    setPointerAimAllowed(allowed) {
      pointerAimAllowed = Boolean(allowed);
      if (!pointerAimAllowed) {
        usePointerAim = false;
        pointerAngle = null;
        pointerRadius = null;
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
      touchHold.left.clear();
      touchHold.right.clear();
      touchHold.in.clear();
      touchHold.out.clear();
      activeTouchId = null;
      touchDragged = false;
    }
  };
})();
