window.DQ = window.DQ || {};

/**
 * Periodic Wind Gusts for Dynamo Quadrupole.
 * Sweeps pressurized air currents across the hydroelectric turbine chamber,
 * pushing lightweight tokens (plasma orbs and free-flying guided 3D icons).
 */
DQ.Wind = (function createWindModule() {
  const cfg = DQ.CONFIG;
  const wCfg = cfg.WIND || {
    INTERVAL_MIN: 7.5,
    INTERVAL_MAX: 12.0,
    WARN_DURATION: 0.9,
    GUST_DURATION: 3.4,
    FORCE_ORB: 145,
    FORCE_ICO: 125
  };

  function randomInterval() {
    return wCfg.INTERVAL_MIN + Math.random() * (wCfg.INTERVAL_MAX - wCfg.INTERVAL_MIN);
  }

  function makeStreaks(count) {
    const streaks = [];
    for (let i = 0; i < count; i += 1) {
      streaks.push({
        u: Math.random(),
        v: (Math.random() - 0.5) * 620,
        len: 46 + Math.random() * 74,
        speed: 0.55 + Math.random() * 0.55,
        alpha: 0.25 + Math.random() * 0.4
      });
    }
    return streaks;
  }

  function create() {
    return {
      phase: "calm", // "calm" | "warning" | "gust"
      timer: randomInterval() * 0.65,
      duration: wCfg.GUST_DURATION,
      angle: 0,
      strength: 0, // 0..1 smooth envelope
      streaks: makeStreaks(18)
    };
  }

  function triggerGust(wind, angle) {
    wind.phase = "warning";
    wind.timer = wCfg.WARN_DURATION;
    wind.angle = typeof angle === "number" ? angle : Math.random() * Math.PI * 2;
    wind.strength = 0;
  }

  function update(wind, state, dt) {
    if (!wind) return;
    if (state.mode !== DQ.MODES.PLAYING) {
      wind.strength = Math.max(0, wind.strength - dt * 2);
      return;
    }

    wind.timer -= dt;

    if (wind.phase === "calm") {
      wind.strength = Math.max(0, wind.strength - dt * 2);
      if (wind.timer <= 0) {
        triggerGust(wind);
      }
      return;
    }

    if (wind.phase === "warning") {
      const warnProgress = 1 - Math.max(0, wind.timer / wCfg.WARN_DURATION);
      wind.strength = warnProgress * 0.2;
      if (wind.timer <= 0) {
        wind.phase = "gust";
        wind.timer = wCfg.GUST_DURATION;
        wind.duration = wCfg.GUST_DURATION;
      }
    } else if (wind.phase === "gust") {
      const progress = 1 - Math.max(0, wind.timer / wind.duration);
      // Smooth bell-curve gust envelope
      wind.strength = Math.sin(progress * Math.PI);
      if (wind.timer <= 0) {
        wind.phase = "calm";
        wind.timer = randomInterval();
        wind.strength = 0;
      }
    }

    // Advance visual wind streaks along gust direction
    for (let i = 0; i < wind.streaks.length; i += 1) {
      const s = wind.streaks[i];
      s.u += s.speed * (0.4 + wind.strength * 1.3) * dt;
      if (s.u > 1.15) {
        s.u = -0.15;
        s.v = (Math.random() - 0.5) * 620;
      }
    }
  }

  /**
   * Applies wind gust acceleration to a lightweight token (orb or guided ico).
   */
  function applyToBody(wind, body, baseForce, dt) {
    if (!wind || wind.phase !== "gust" || wind.strength <= 0.01) return;
    const accel = baseForce * wind.strength;
    body.vx += Math.cos(wind.angle) * accel * dt;
    body.vy += Math.sin(wind.angle) * accel * dt;
  }

  /**
   * Draws animated wind streaks across the chamber and a subtle directional gust indicator.
   */
  function draw(ctx, wind) {
    if (!wind || wind.strength <= 0.02) return;

    const cx = cfg.CENTER_X;
    const cy = cfg.CENTER_Y;
    const cos = Math.cos(wind.angle);
    const sin = Math.sin(wind.angle);
    const nx = -sin;
    const ny = cos;

    ctx.save();
    ctx.lineCap = "round";

    for (let i = 0; i < wind.streaks.length; i += 1) {
      const s = wind.streaks[i];
      const along = (s.u - 0.5) * 760;
      const x1 = cx + cos * along + nx * s.v;
      const y1 = cy + sin * along + ny * s.v;
      const x2 = x1 + cos * s.len;
      const y2 = y1 + sin * s.len;

      ctx.strokeStyle = wind.phase === "warning"
        ? "rgba(250, 204, 21, 0.35)"
        : "rgba(186, 230, 253, 0.55)";
      ctx.globalAlpha = s.alpha * wind.strength;
      ctx.lineWidth = wind.phase === "warning" ? 1.5 : 2.2;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }

    // Subtle directional wind chevron badge near top-center of chamber
    ctx.globalAlpha = Math.min(0.85, wind.strength * 1.1);
    ctx.translate(cx, cy - 292);
    ctx.fillStyle = "rgba(8, 15, 28, 0.78)";
    ctx.strokeStyle = wind.phase === "warning" ? cfg.COLORS.gold : "rgba(186, 230, 253, 0.55)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(-52, -11, 104, 22, 11);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = wind.phase === "warning" ? cfg.COLORS.gold : "#bae6fd";
    ctx.font = "800 9px 'Segoe UI', system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(wind.phase === "warning" ? "GUST INCOMING" : "WIND GUST", -42, 0.5);

    // Mini directional arrow
    ctx.save();
    ctx.translate(36, 0);
    ctx.rotate(wind.angle);
    ctx.strokeStyle = "#bae6fd";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-6, 0);
    ctx.lineTo(5, 0);
    ctx.moveTo(1, -4);
    ctx.lineTo(5, 0);
    ctx.lineTo(1, 4);
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  return {
    create,
    triggerGust,
    update,
    applyToBody,
    draw
  };
})();
