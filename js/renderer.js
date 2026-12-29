window.DQ = window.DQ || {};

/**
 * Responsive HiDPI Canvas 2D renderer for Dynamo Quadrupole.
 * Fills 100% of any viewport (mobile portrait, tablet, desktop ultrawide)
 * with a seamless background and uniformly scaled circular playfield.
 */
DQ.Renderer = (function createRenderer() {
  const cfg = DQ.CONFIG;
  let lastViewport = {
    cssWidth: cfg.WORLD_WIDTH,
    cssHeight: cfg.WORLD_HEIGHT,
    dpr: 1,
    scale: 1,
    offsetX: 0,
    offsetY: 0,
    isPortrait: false
  };

  /**
   * Computes the current CSS viewport size, uniform arena scale, and centering offset.
   * Portrait screens fit the circular playfield tightly so mobile stays large and readable.
   */
  function getViewport(canvas) {
    const rect = canvas.getBoundingClientRect();
    const cssWidth = Math.max(1, Math.round(rect.width || canvas.clientWidth || cfg.WORLD_WIDTH));
    const cssHeight = Math.max(1, Math.round(rect.height || canvas.clientHeight || cfg.WORLD_HEIGHT));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const isPortrait = cssHeight > cssWidth;

    // Logical safe bounds that keep the ring, poles, and HUD/touch zones clear.
    const safeW = isPortrait ? 680 : cfg.WORLD_WIDTH;
    const safeH = isPortrait ? 800 : cfg.WORLD_HEIGHT;
    const scale = Math.min(cssWidth / safeW, cssHeight / safeH);

    // Center the arena center (CENTER_X, CENTER_Y) inside the viewport.
    // On portrait phones, nudge slightly upward to leave comfortable thumb space below.
    const targetCenterY = isPortrait ? cssHeight * 0.48 : cssHeight * 0.52;
    const offsetX = cssWidth * 0.5 - cfg.CENTER_X * scale;
    const offsetY = targetCenterY - cfg.CENTER_Y * scale;

    lastViewport = {
      cssWidth,
      cssHeight,
      dpr,
      scale,
      offsetX,
      offsetY,
      isPortrait
    };
    return lastViewport;
  }

  function resizeCanvas(canvas) {
    const vp = getViewport(canvas);
    const targetW = Math.round(vp.cssWidth * vp.dpr);
    const targetH = Math.round(vp.cssHeight * vp.dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    return vp;
  }

  /**
   * Converts a viewport clientX/clientY coordinate into logical world coordinates.
   */
  function screenToWorld(canvas, clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const vp = lastViewport;
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    return {
      x: (sx - vp.offsetX) / vp.scale,
      y: (sy - vp.offsetY) / vp.scale
    };
  }

  function drawFullScreenBackdrop(ctx, vp, state) {
    const { cssWidth, cssHeight, scale, offsetX, offsetY } = vp;
    const cx = offsetX + cfg.CENTER_X * scale;
    const cy = offsetY + cfg.CENTER_Y * scale;

    // Seamless full-bleed base fill
    ctx.fillStyle = cfg.COLORS.bg;
    ctx.fillRect(0, 0, cssWidth, cssHeight);

    // Soft radial reactor glow aligned with the world core
    const maxGlowR = Math.max(cssWidth, cssHeight) * 0.62;
    const bgGlow = ctx.createRadialGradient(cx, cy, 12 * scale, cx, cy, maxGlowR);
    const coreTint = state.polaritySign > 0
      ? "rgba(56, 189, 248, 0.13)"
      : "rgba(251, 113, 133, 0.13)";
    bgGlow.addColorStop(0, coreTint);
    bgGlow.addColorStop(0.45, "rgba(15, 23, 42, 0.28)");
    bgGlow.addColorStop(1, "rgba(6, 10, 19, 0)");
    ctx.fillStyle = bgGlow;
    ctx.fillRect(0, 0, cssWidth, cssHeight);

    // World-locked blueprint grid spanning edge to edge
    const step = Math.max(24, 45 * scale);
    const startX = ((cx % step) + step) % step;
    const startY = ((cy % step) + step) % step;

    ctx.strokeStyle = cfg.COLORS.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = startX; x <= cssWidth; x += step) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, cssHeight);
    }
    for (let y = startY; y <= cssHeight; y += step) {
      ctx.moveTo(0, y);
      ctx.lineTo(cssWidth, y);
    }
    ctx.stroke();

    // Subtle edge vignette for depth on wide desktop and tall mobile displays
    const vig = ctx.createRadialGradient(
      cssWidth * 0.5, cssHeight * 0.5, Math.min(cssWidth, cssHeight) * 0.34,
      cssWidth * 0.5, cssHeight * 0.5, Math.hypot(cssWidth, cssHeight) * 0.62
    );
    vig.addColorStop(0, "rgba(0, 0, 0, 0)");
    vig.addColorStop(1, "rgba(3, 6, 12, 0.52)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, cssWidth, cssHeight);
  }

  function drawArenaBoundary(ctx) {
    ctx.save();
    ctx.strokeStyle = "rgba(148, 163, 184, 0.14)";
    ctx.setLineDash([6, 10]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cfg.CENTER_X, cfg.CENTER_Y, cfg.RING_RADIUS + 62, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawFieldArcs(ctx, poles, state) {
    ctx.save();
    ctx.lineWidth = 2;
    const pulseAlpha = 0.2 + 0.08 * Math.sin(state.ambientPhase * 4) + state.flipFlash * 0.28;

    for (let i = 0; i < poles.length; i += 1) {
      const a = poles[i];
      const b = poles[(i + 1) % poles.length];
      const pullRadius = cfg.RING_RADIUS * 0.56;
      const ctrlX = cfg.CENTER_X + Math.cos(a.angle + Math.PI / 4) * pullRadius;
      const ctrlY = cfg.CENTER_Y + Math.sin(a.angle + Math.PI / 4) * pullRadius;

      const grad = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
      grad.addColorStop(0, a.polarity > 0 ? cfg.COLORS.north : cfg.COLORS.south);
      grad.addColorStop(1, b.polarity > 0 ? cfg.COLORS.north : cfg.COLORS.south);

      ctx.strokeStyle = grad;
      ctx.globalAlpha = Math.min(0.75, pulseAlpha);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo(ctrlX, ctrlY, b.x, b.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawRing(ctx, poles, state) {
    ctx.save();
    ctx.strokeStyle = state.flipFlash > 0.1
      ? `rgba(255, 255, 255, ${0.25 + state.flipFlash * 0.35})`
      : cfg.COLORS.ring;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cfg.CENTER_X, cfg.CENTER_Y, cfg.RING_RADIUS, 0, Math.PI * 2);
    ctx.stroke();

    // Support struts from core to poles
    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(148, 163, 184, 0.16)";
    for (let i = 0; i < poles.length; i += 1) {
      const p = poles[i];
      ctx.beginPath();
      ctx.moveTo(cfg.CENTER_X, cfg.CENTER_Y);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawCore(ctx, state) {
    const r = cfg.CORE_RADIUS + state.corePulse * 10;
    const stabilityRatio = state.stability / cfg.MAX_STABILITY;

    ctx.save();
    // Outer halo
    const halo = ctx.createRadialGradient(
      cfg.CENTER_X, cfg.CENTER_Y, r * 0.35,
      cfg.CENTER_X, cfg.CENTER_Y, r * 2.1
    );
    halo.addColorStop(0, "rgba(250, 204, 21, 0.36)");
    halo.addColorStop(0.6, "rgba(56, 189, 248, 0.08)");
    halo.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cfg.CENTER_X, cfg.CENTER_Y, r * 2.1, 0, Math.PI * 2);
    ctx.fill();

    // Core shell
    const coreGrad = ctx.createRadialGradient(
      cfg.CENTER_X - 8, cfg.CENTER_Y - 8, 4,
      cfg.CENTER_X, cfg.CENTER_Y, r
    );
    coreGrad.addColorStop(0, "#ffffff");
    coreGrad.addColorStop(0.45, "#fde68a");
    coreGrad.addColorStop(1, stabilityRatio < 0.3 ? cfg.COLORS.danger : "#38bdf8");
    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.arc(cfg.CENTER_X, cfg.CENTER_Y, r, 0, Math.PI * 2);
    ctx.fill();

    // Rotating dynamo arc around core
    ctx.strokeStyle = "rgba(255, 255, 255, 0.72)";
    ctx.lineWidth = 3;
    const spin = state.ambientPhase * 1.8 * state.polaritySign;
    ctx.beginPath();
    ctx.arc(cfg.CENTER_X, cfg.CENTER_Y, r + 9, spin, spin + Math.PI * 0.7);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cfg.CENTER_X, cfg.CENTER_Y, r + 9, spin + Math.PI, spin + Math.PI * 1.7);
    ctx.stroke();

    // Expanding magnetic harmonic pulse wave
    const waveCycle = (state.ambientPhase * 0.55) % 1;
    ctx.strokeStyle = state.polaritySign > 0 ? cfg.COLORS.north : cfg.COLORS.south;
    ctx.globalAlpha = (1 - waveCycle) * 0.28;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cfg.CENTER_X, cfg.CENTER_Y, r + 14 + waveCycle * 95, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Inner emblem
    ctx.fillStyle = "#081224";
    ctx.font = "800 13px 'Segoe UI', system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("CORE", cfg.CENTER_X, cfg.CENTER_Y);
    ctx.restore();
  }

  function drawPoles(ctx, poles, state) {
    ctx.save();
    for (let i = 0; i < poles.length; i += 1) {
      const p = poles[i];
      const isNorth = p.polarity > 0;
      const color = isNorth ? cfg.COLORS.north : cfg.COLORS.south;
      const glow = isNorth ? cfg.COLORS.northGlow : cfg.COLORS.southGlow;
      const r = cfg.POLE_RADIUS + state.flipFlash * 4;

      // Magnetic aura
      const aura = ctx.createRadialGradient(p.x, p.y, r * 0.4, p.x, p.y, r * 2.1);
      aura.addColorStop(0, glow);
      aura.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r * 2.1, 0, Math.PI * 2);
      ctx.fill();

      // Coil housing
      ctx.fillStyle = "#0e172a";
      ctx.strokeStyle = color;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Inner polarity disk
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.22;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r - 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;

      // N / S label
      ctx.fillStyle = "#f8fafc";
      ctx.font = "900 18px 'Segoe UI', system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(isNorth ? "N" : "S", p.x, p.y + 1);
    }
    ctx.restore();
  }

  function drawOrbs(ctx, orbs) {
    ctx.save();
    for (let i = 0; i < orbs.length; i += 1) {
      const orb = orbs[i];
      const color = orb.polarity > 0 ? cfg.COLORS.north : cfg.COLORS.south;

      // Trail
      if (orb.trail.length > 1) {
        for (let t = 0; t < orb.trail.length; t += 1) {
          const pt = orb.trail[t];
          const alpha = ((t + 1) / orb.trail.length) * 0.34;
          const r = orb.radius * ((t + 1) / orb.trail.length) * 0.85;
          ctx.fillStyle = color;
          ctx.globalAlpha = alpha;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }

      // Orb glow
      ctx.shadowColor = color;
      ctx.shadowBlur = 16;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(orb.x, orb.y, orb.radius, 0, Math.PI * 2);
      ctx.fill();

      // Specular core
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#f8fafc";
      ctx.beginPath();
      ctx.arc(orb.x - 3, orb.y - 3, orb.radius * 0.36, 0, Math.PI * 2);
      ctx.fill();

      // Sign glyph for instant accessibility
      ctx.fillStyle = "#081224";
      ctx.font = "900 13px 'Segoe UI', system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(orb.polarity > 0 ? "+" : "-", orb.x, orb.y + 0.5);
    }
    ctx.restore();
  }

  function drawParticles(ctx, particles) {
    ctx.save();
    for (let i = 0; i < particles.length; i += 1) {
      const p = particles[i];
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawFloatingTexts(ctx, texts) {
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "800 18px 'Segoe UI', system-ui, sans-serif";
    for (let i = 0; i < texts.length; i += 1) {
      const ft = texts[i];
      ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.restore();
  }

  function render(canvas, state) {
    const ctx = canvas.getContext("2d");
    const vp = resizeCanvas(canvas);
    const poles = DQ.Engine.getPoles(state);

    ctx.save();
    ctx.setTransform(vp.dpr, 0, 0, vp.dpr, 0, 0);

    // 1. Full-viewport hydroelectric cavern backdrop (seamless across any aspect ratio)
    if (DQ.Environment) {
      DQ.Environment.drawBackdrop(ctx, vp, state);
    } else {
      drawFullScreenBackdrop(ctx, vp, state);
    }

    // 2. Transform into centered virtual world coordinates
    ctx.translate(vp.offsetX, vp.offsetY);
    ctx.scale(vp.scale, vp.scale);

    // Subtle impact screen shake in world units
    if (state.shakeTime > 0) {
      const sx = (Math.random() - 0.5) * 2 * state.shakePower;
      const sy = (Math.random() - 0.5) * 2 * state.shakePower;
      ctx.translate(sx, sy);
    }

    // 3. Hydroelectric turbine environment layers
    if (DQ.Environment) {
      DQ.Environment.drawTunnels(ctx, state);
      DQ.Environment.drawTurbineWell(ctx, state);
      DQ.Environment.drawPlatforms(ctx);
      DQ.Environment.drawMachinery(ctx, state);
      if (typeof DQ.Environment.drawHydroNodes === "function") {
        DQ.Environment.drawHydroNodes(ctx, state);
      }
      if (DQ.WindingTube && state.windingTube) {
        DQ.WindingTube.draw(ctx, state.windingTube);
      }
      DQ.Environment.drawObstacles(ctx, state);
      if (DQ.Hazards && state.hazards) {
        DQ.Hazards.draw(ctx, state.hazards, state);
      }
    } else {
      drawArenaBoundary(ctx);
      if (DQ.WindingTube && state.windingTube) {
        DQ.WindingTube.draw(ctx, state.windingTube);
      }
    }

    // 4. Flywheel-coil quadrupole overlays, core, VOLT-4 player, orbs & coils
    if (DQ.Flywheel && state.flywheel) {
      DQ.Flywheel.drawRingOverlay(ctx, state.flywheel, poles, state);
    }
    drawFieldArcs(ctx, poles, state);
    drawRing(ctx, poles, state);
    drawCore(ctx, state);
    if (DQ.Levels) {
      DQ.Levels.drawGuideCues(ctx, state);
    }
    if (DQ.Player && state.player) {
      DQ.Player.draw(ctx, state.player, state);
    }
    drawOrbs(ctx, state.orbs);
    if (DQ.WindingTube && state.windingTube && typeof DQ.WindingTube.drawGuidedOverlay === "function") {
      DQ.WindingTube.drawGuidedOverlay(ctx, state.windingTube);
    }
    if (DQ.Poles) {
      DQ.Poles.drawAll(ctx, poles, state);
    } else {
      drawPoles(ctx, poles, state);
    }
    if (DQ.Flywheel && state.flywheel) {
      DQ.Flywheel.drawCoilGauges(ctx, state.flywheel, poles);
    }
    drawParticles(ctx, state.particles);
    if (DQ.Wind && state.wind) {
      DQ.Wind.draw(ctx, state.wind);
    }
    drawFloatingTexts(ctx, state.floatingTexts);

    ctx.restore();
  }

  return {
    getViewport,
    resizeCanvas,
    screenToWorld,
    render
  };
})();
