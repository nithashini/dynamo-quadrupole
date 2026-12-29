window.DQ = window.DQ || {};

/**
 * Flywheel-Coil Quadrupole central gameplay system.
 * Tracks flywheel angular energy (RPM), power tiers (IDLE -> SYNC -> RESONANCE -> OVERDRIVE),
 * individual charge/fault state on all 4 dynamo coils, Quad-Lock resonance bursts,
 * and high-RPM polarity Flux Pulses.
 */
DQ.Flywheel = (function createFlywheelModule() {
  const cfg = DQ.CONFIG;
  const fwCfg = cfg.FLYWHEEL;

  const TIERS = Object.freeze([
    { id: "idle", label: "IDLE", minRpm: 0, mult: 1.0, color: "#64748b" },
    { id: "sync", label: "SYNC", minRpm: 25, mult: 1.5, color: "#38bdf8" },
    { id: "resonance", label: "RESONANCE", minRpm: 60, mult: 2.0, color: "#facc15" },
    { id: "overdrive", label: "OVERDRIVE", minRpm: 90, mult: 3.0, color: "#fb923c" }
  ]);

  function create() {
    return {
      rpm: 18,            // 0..100 stored flywheel energy
      phase: 0,           // cumulative flywheel visual spin angle
      tier: TIERS[0],
      coils: [0, 1, 2, 3].map((i) => ({
        index: i,
        charge: 0,        // 0..1 coil charge level
        flash: 0,         // 0..1 positive pulse flash
        fault: 0          // 0..1 mismatch overheat flash
      })),
      quadLockCooldown: 0,
      quadLockFlash: 0,
      backspinTimer: 12.0,
      backspinFlash: 0,
      fluxPulse: null     // { radius, maxRadius, life, maxLife, color }
    };
  }

  function getTierForRpm(rpm) {
    let active = TIERS[0];
    for (let i = 0; i < TIERS.length; i += 1) {
      if (rpm >= TIERS[i].minRpm) active = TIERS[i];
    }
    return active;
  }

  function getNormalizedRpm(fw) {
    return fw ? Math.max(0, Math.min(1, fw.rpm / fwCfg.MAX_RPM)) : 0;
  }

  function getMultiplier(fw) {
    return fw && fw.tier ? fw.tier.mult : 1;
  }

  function addRpm(fw, amount) {
    fw.rpm = Math.max(0, Math.min(fwCfg.MAX_RPM, fw.rpm + amount));
    fw.tier = getTierForRpm(fw.rpm);
  }

  /**
   * Called when an orb matches one of the 4 quadrupole coils.
   * Returns { quadLocked: boolean } if charging this coil completes a 4-coil Quad-Lock.
   */
  function onCoilMatch(fw, coilIndex) {
    const coil = fw.coils[coilIndex];
    if (!coil) return { quadLocked: false };

    coil.charge = Math.min(1, coil.charge + fwCfg.COIL_MATCH_CHARGE);
    coil.flash = 1;
    coil.fault = 0;
    addRpm(fw, fwCfg.COIL_MATCH_TORQUE);

    // Check if all 4 coils are charged above threshold -> QUAD-LOCK RESONANCE!
    if (fw.quadLockCooldown <= 0) {
      const allCharged = fw.coils.every((c) => c.charge >= fwCfg.QUAD_LOCK_THRESHOLD);
      if (allCharged) {
        fw.quadLockCooldown = 1.1;
        fw.quadLockFlash = 1;
        addRpm(fw, fwCfg.QUAD_LOCK_TORQUE);
        for (let i = 0; i < fw.coils.length; i += 1) {
          fw.coils[i].charge = Math.max(0.08, fw.coils[i].charge - 0.3);
          fw.coils[i].flash = 1;
        }
        return { quadLocked: true };
      }
    }

    return { quadLocked: false };
  }

  /**
   * Called when an orb mismatches a coil -> magnetic brake & fault flash.
   */
  function onCoilMismatch(fw, coilIndex) {
    const coil = fw.coils[coilIndex];
    if (coil) {
      coil.charge = Math.max(0, coil.charge - 0.38);
      coil.fault = 1;
    }
    addRpm(fw, -fwCfg.MISMATCH_BRAKE);
  }

  /**
   * Called when an orb threads straight into the central Dynamo Core.
   * Boosts RPM strongly and nudges all 4 coils upward slightly.
   */
  function onCoreSurge(fw) {
    addRpm(fw, fwCfg.CORE_SURGE_TORQUE);
    for (let i = 0; i < fw.coils.length; i += 1) {
      fw.coils[i].charge = Math.min(1, fw.coils[i].charge + 0.14);
      fw.coils[i].flash = Math.max(fw.coils[i].flash, 0.65);
    }
  }

  /**
   * Called when player flips polarity. At SYNC+/RESONANCE+ RPM (>= FLUX_PULSE_MIN_RPM),
   * emits a Flux Pulse shockwave that aligns nearby mismatched orbs to the new field!
   */
  function onPolarityFlip(fw, polaritySign, orbs) {
    const canPulse = fw.rpm >= fwCfg.FLUX_PULSE_MIN_RPM;
    const maxRadius = canPulse
      ? fwCfg.FLUX_PULSE_RADIUS
      : cfg.RING_RADIUS * 0.72;
    const color = polaritySign > 0 ? cfg.COLORS.north : cfg.COLORS.south;

    fw.fluxPulse = {
      radius: cfg.CORE_RADIUS + 10,
      maxRadius,
      life: canPulse ? 0.38 : 0.2,
      maxLife: canPulse ? 0.38 : 0.2,
      color,
      empowered: canPulse
    };

    let alignedCount = 0;
    if (canPulse && Array.isArray(orbs)) {
      // Slight energy spend keeps Overdrive timing tactical
      addRpm(fw, -6);
      for (let i = 0; i < orbs.length; i += 1) {
        const orb = orbs[i];
        const dist = Math.hypot(orb.x - cfg.CENTER_X, orb.y - cfg.CENTER_Y);
        if (dist <= fwCfg.FLUX_PULSE_RADIUS && orb.polarity !== polaritySign) {
          // Harmonize orb polarity with the empowered wave!
          orb.polarity = polaritySign;
          alignedCount += 1;
        }
      }
    }

    return { empowered: canPulse, alignedCount };
  }

  function update(fw, state, dt) {
    if (!fw) return;

    const rpmNorm = getNormalizedRpm(fw);
    // Physical flywheel spin phase advances faster at higher RPM
    fw.phase += dt * (0.65 + rpmNorm * 4.8) * state.polaritySign;
    fw.quadLockCooldown = Math.max(0, fw.quadLockCooldown - dt);
    fw.quadLockFlash = Math.max(0, fw.quadLockFlash - dt * 1.9);
    fw.backspinFlash = Math.max(0, fw.backspinFlash - dt * 2.2);

    if (fw.fluxPulse) {
      fw.fluxPulse.life -= dt;
      const p = 1 - Math.max(0, fw.fluxPulse.life / fw.fluxPulse.maxLife);
      fw.fluxPulse.radius = (cfg.CORE_RADIUS + 10) + p * (fw.fluxPulse.maxRadius - cfg.CORE_RADIUS - 10);
      if (fw.fluxPulse.life <= 0) fw.fluxPulse = null;
    }

    // Decay coil visual pulses & slow charge bleed during play
    for (let i = 0; i < fw.coils.length; i += 1) {
      const c = fw.coils[i];
      c.flash = Math.max(0, c.flash - dt * 2.8);
      c.fault = Math.max(0, c.fault - dt * 2.2);
      if (state.mode === DQ.MODES.PLAYING) {
        c.charge = Math.max(0, c.charge - fwCfg.COIL_DECAY_PER_SEC * dt);
      }
    }

    if (state.mode === DQ.MODES.TITLE) {
      // Hold lively demonstration RPM (~42%) on the Home Screen
      fw.rpm += (42 - fw.rpm) * Math.min(1, dt * 2);
      fw.tier = getTierForRpm(fw.rpm);
      return;
    }

    if (state.mode !== DQ.MODES.PLAYING) {
      // Coast down slowly on Game Over
      if (state.mode === DQ.MODES.GAME_OVER) {
        addRpm(fw, -18 * dt);
      }
      return;
    }

    // Mechanical friction decay
    addRpm(fw, -fwCfg.DECAY_PER_SEC * dt);

    // Subtle coupling torque while VOLT-4 actively moves around the turbine
    if (state.player && Math.abs(state.player.angularVel) > 0.35) {
      addRpm(fw, fwCfg.MOVE_COUPLING * dt);
    }

    // Gentle stability trickle while sustaining RESONANCE or OVERDRIVE
    if (fw.rpm >= 60 && state.stability < cfg.MAX_STABILITY) {
      const healRate = fw.rpm >= 90 ? 1.8 : 0.85;
      state.stability = Math.min(cfg.MAX_STABILITY, state.stability + healRate * dt);
    }

    // Periodic Backspin Torque Event: kicks ring/player angular velocity, requiring repositioning
    fw.backspinTimer -= dt;
    if (fw.backspinTimer <= 0) {
      fw.backspinTimer = 14 + Math.random() * 6;
      fw.backspinFlash = 1;
      addRpm(fw, -10);
      const kickDir = Math.random() < 0.5 ? 1 : -1;
      if (state.player) {
        state.player.angularVel += kickDir * 2.8;
        state.player.antennaVel -= kickDir * 8;
      }
      return { backspin: true, dir: kickDir };
    }
    return { backspin: false };
  }

  /**
   * Draws the circular flywheel RPM ring, coil-to-coil arcs, Quad-Lock flash, and Flux Pulse.
   */
  function drawRingOverlay(ctx, fw, poles, state) {
    if (!fw) return;
    const cx = cfg.CENTER_X;
    const cy = cfg.CENTER_Y;
    const rpmNorm = getNormalizedRpm(fw);
    const tierColor = fw.tier.color;

    // 1. Expanding Polarity Flip Flux Pulse shockwave
    if (fw.fluxPulse) {
      const alpha = Math.max(0, fw.fluxPulse.life / fw.fluxPulse.maxLife);
      ctx.save();
      ctx.strokeStyle = fw.fluxPulse.color;
      ctx.shadowColor = fw.fluxPulse.color;
      ctx.shadowBlur = fw.fluxPulse.empowered ? 20 : 8;
      ctx.globalAlpha = alpha * (fw.fluxPulse.empowered ? 0.88 : 0.45);
      ctx.lineWidth = fw.fluxPulse.empowered ? 6 * alpha + 2 : 2.5 * alpha;
      ctx.beginPath();
      ctx.arc(cx, cy, fw.fluxPulse.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 2. Flywheel RPM Diegetic Arc Gauge hugging outside the main ring
    const gaugeR = cfg.RING_RADIUS + 42;
    ctx.save();
    ctx.strokeStyle = "rgba(148, 179, 204, 0.14)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, gaugeR, 0, Math.PI * 2);
    ctx.stroke();

    if (rpmNorm > 0.01) {
      const startA = -Math.PI / 2;
      const endA = startA + rpmNorm * Math.PI * 2;
      ctx.strokeStyle = tierColor;
      ctx.shadowColor = tierColor;
      ctx.shadowBlur = fw.rpm >= 60 ? 14 : 6;
      ctx.lineWidth = fw.rpm >= 90 ? 6 : 4.5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(cx, cy, gaugeR, startA, endA);
      ctx.stroke();
    }

    // Subtle tier tick marks at 25% (SYNC), 60% (RES), 90% (OVR)
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "rgba(226, 232, 240, 0.35)";
    ctx.lineWidth = 1.5;
    for (const mark of [0.25, 0.6, 0.9]) {
      const a = -Math.PI / 2 + mark * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (gaugeR - 5), cy + Math.sin(a) * (gaugeR - 5));
      ctx.lineTo(cx + Math.cos(a) * (gaugeR + 5), cy + Math.sin(a) * (gaugeR + 5));
      ctx.stroke();
    }
    ctx.restore();

    // 3. Flywheel rotating counter-weight spokes beneath the coils
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(fw.phase);
    ctx.strokeStyle = fw.rpm >= 60
      ? `rgba(250, 204, 21, ${0.18 + rpmNorm * 0.2})`
      : "rgba(148, 179, 204, 0.14)";
    ctx.lineWidth = 3;
    for (let i = 0; i < 4; i += 1) {
      const a = i * (Math.PI / 2) + Math.PI / 4;
      ctx.beginPath();
      ctx.arc(0, 0, cfg.RING_RADIUS - 34, a - 0.28, a + 0.28);
      ctx.stroke();
    }
    ctx.restore();

    // 4. Coil-to-coil electric cross-flux arcs during Resonance / Overdrive / Quad-Lock
    if (fw.rpm >= 55 || fw.quadLockFlash > 0.05) {
      const arcAlpha = Math.min(0.95, fw.quadLockFlash * 0.85 + Math.max(0, (rpmNorm - 0.5) * 0.9));
      ctx.save();
      ctx.strokeStyle = fw.quadLockFlash > 0.1 ? cfg.COLORS.gold : tierColor;
      ctx.shadowColor = ctx.strokeStyle;
      ctx.shadowBlur = 12;
      ctx.globalAlpha = arcAlpha;
      ctx.lineWidth = fw.quadLockFlash > 0.1 ? 3.5 : 2;

      for (let i = 0; i < poles.length; i += 1) {
        const a = poles[i];
        const b = poles[(i + 1) % poles.length];
        const steps = 5;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        for (let s = 1; s < steps; s += 1) {
          const frac = s / steps;
          const jitter = Math.sin(state.ambientPhase * 42 + i * 7 + s * 5.3) * (6 + fw.quadLockFlash * 10);
          const mx = a.x + (b.x - a.x) * frac;
          const my = a.y + (b.y - a.y) * frac;
          const nx = -(b.y - a.y) / (Math.hypot(b.x - a.x, b.y - a.y) || 1);
          const ny = (b.x - a.x) / (Math.hypot(b.x - a.x, b.y - a.y) || 1);
          ctx.lineTo(mx + nx * jitter, my + ny * jitter);
        }
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  /**
   * Draws individual coil charge gauge arcs & overheat fault halos around each pole housing.
   */
  function drawCoilGauges(ctx, fw, poles) {
    if (!fw) return;
    const r = cfg.POLE_RADIUS + 12;

    for (let i = 0; i < poles.length; i += 1) {
      const p = poles[i];
      const coil = fw.coils[i];
      if (!coil) continue;

      ctx.save();
      // Background coil gauge track
      ctx.strokeStyle = "rgba(148, 179, 204, 0.18)";
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.stroke();

      // Active charge arc
      if (coil.charge > 0.02) {
        const col = coil.fault > 0.15
          ? cfg.COLORS.danger
          : (coil.charge >= fwCfg.QUAD_LOCK_THRESHOLD ? cfg.COLORS.gold : (p.polarity > 0 ? cfg.COLORS.north : cfg.COLORS.south));
        ctx.strokeStyle = col;
        ctx.shadowColor = col;
        ctx.shadowBlur = coil.flash > 0.1 ? 16 : 8;
        ctx.lineWidth = 4 + coil.flash * 2;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, -Math.PI / 2, -Math.PI / 2 + coil.charge * Math.PI * 2);
        ctx.stroke();
      }

      // Overheat fault warning halo
      if (coil.fault > 0.05) {
        ctx.strokeStyle = cfg.COLORS.danger;
        ctx.globalAlpha = coil.fault * 0.85;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r + 5 + (1 - coil.fault) * 14, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  return {
    TIERS,
    create,
    getTierForRpm,
    getNormalizedRpm,
    getMultiplier,
    addRpm,
    onCoilMatch,
    onCoilMismatch,
    onCoreSurge,
    onPolarityFlip,
    update,
    drawRingOverlay,
    drawCoilGauges
  };
})();
