window.DQ = window.DQ || {};

/**
 * Canvas 2D renderer for Dynamo Quadrupole.
 * Scales cleanly to the logical 900x700 coordinate space with HiDPI support.
 */
DQ.Renderer = (function createRenderer() {
  const cfg = DQ.CONFIG;

  function resizeCanvas(canvas) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.round(cfg.WORLD_WIDTH * dpr);
    const targetH = Math.round(cfg.WORLD_HEIGHT * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    return dpr;
  }

  function drawBackground(ctx, state) {
    ctx.fillStyle = cfg.COLORS.bg;
    ctx.fillRect(0, 0, cfg.WORLD_WIDTH, cfg.WORLD_HEIGHT);

    // Soft radial reactor glow behind the core
    const bgGlow = ctx.createRadialGradient(
      cfg.CENTER_X, cfg.CENTER_Y, 20,
      cfg.CENTER_X, cfg.CENTER_Y, cfg.RING_RADIUS + 140
    );
    const coreTint = state.polaritySign > 0
      ? "rgba(56, 189, 248, 0.11)"
      : "rgba(251, 113, 133, 0.11)";
    bgGlow.addColorStop(0, coreTint);
    bgGlow.addColorStop(0.55, "rgba(15, 23, 42, 0.25)");
    bgGlow.addColorStop(1, "rgba(8, 13, 24, 0)");
    ctx.fillStyle = bgGlow;
    ctx.fillRect(0, 0, cfg.WORLD_WIDTH, cfg.WORLD_HEIGHT);

    // Subtle blueprint grid
    ctx.strokeStyle = cfg.COLORS.grid;
    ctx.lineWidth = 1;
    const step = 45;
    ctx.beginPath();
    for (let x = 0; x <= cfg.WORLD_WIDTH; x += step) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, cfg.WORLD_HEIGHT);
    }
    for (let y = 0; y <= cfg.WORLD_HEIGHT; y += step) {
      ctx.moveTo(0, y);
      ctx.lineTo(cfg.WORLD_WIDTH, y);
    }
    ctx.stroke();

    // Outer dashed boundary reference ring
    ctx.save();
    ctx.strokeStyle = "rgba(148, 163, 184, 0.12)";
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
    const dpr = resizeCanvas(canvas);
    const poles = DQ.Engine.getPoles(state);

    ctx.save();
    ctx.scale(dpr, dpr);

    // Apply subtle impact screen shake
    if (state.shakeTime > 0) {
      const sx = (Math.random() - 0.5) * 2 * state.shakePower;
      const sy = (Math.random() - 0.5) * 2 * state.shakePower;
      ctx.translate(sx, sy);
    }

    drawBackground(ctx, state);
    drawFieldArcs(ctx, poles, state);
    drawRing(ctx, poles, state);
    drawCore(ctx, state);
    drawOrbs(ctx, state.orbs);
    drawPoles(ctx, poles, state);
    drawParticles(ctx, state.particles);
    drawFloatingTexts(ctx, state.floatingTexts);

    ctx.restore();
  }

  return { render };
})();
