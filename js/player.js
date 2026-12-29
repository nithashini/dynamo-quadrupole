window.DQ = window.DQ || {};

/**
 * Main Player Character: VOLT-4 (Hydro-Dynamo Magnetic Engineer Rig)
 * Moves smoothly along the turbine track with angular acceleration, damping,
 * inertial banking/lean, squash-and-stretch reactions, ion trail, and articulated limbs.
 */
DQ.Player = (function createPlayerModule() {
  const cfg = DQ.CONFIG;

  function normalizeAngle(angle) {
    while (angle > Math.PI) angle -= Math.PI * 2;
    while (angle < -Math.PI) angle += Math.PI * 2;
    return angle;
  }

  function create(startAngle) {
    const angle = typeof startAngle === "number" ? startAngle : -Math.PI / 4;
    return {
      angle,
      angularVel: 0,
      orbitRadius: cfg.PLAYER_ORBIT_RADIUS,
      radialVel: 0,
      health: 100,
      maxHealth: 100,
      bobPhase: 0,
      bobOffset: 0,
      tilt: 0,
      squashX: 1,
      squashY: 1,
      antennaAngle: 0,
      antennaVel: 0,
      flipAnim: 0,
      expression: "idle", // "idle" | "move" | "flip" | "charge" | "hurt" | "overload"
      expressionTimer: 0,
      blinkTimer: 2.6,
      isBlinking: false,
      trail: [],
      beam: null // { tx, ty, color, life, maxLife }
    };
  }

  function getPosition(player) {
    const r = player.orbitRadius + player.bobOffset;
    return {
      x: cfg.CENTER_X + Math.cos(player.angle) * r,
      y: cfg.CENTER_Y + Math.sin(player.angle) * r,
      angle: player.angle
    };
  }

  function getCollider(player) {
    const pos = getPosition(player);
    return {
      x: pos.x,
      y: pos.y,
      radius: cfg.PLAYER_RADIUS || 18
    };
  }

  function triggerFlip(player) {
    player.flipAnim = 1;
    player.squashX = 1.24;
    player.squashY = 0.78;
    player.expression = "flip";
    player.expressionTimer = 0.28;
    player.antennaVel += (player.angularVel >= 0 ? -1 : 1) * 5;
  }

  function triggerCharge(player, tx, ty, color) {
    player.squashX = 0.86;
    player.squashY = 1.18;
    player.expression = "charge";
    player.expressionTimer = 0.42;
    player.beam = { tx, ty, color, life: 0.24, maxLife: 0.24 };
  }

  function triggerHurt(player) {
    player.squashX = 1.3;
    player.squashY = 0.72;
    player.angularVel *= -0.45;
    player.expression = "hurt";
    player.expressionTimer = 0.55;
    player.antennaVel += (Math.random() < 0.5 ? -1 : 1) * 9;
  }

  function updateVisuals(player, state, dt) {
    // Gentle hover bobbing (faster when moving)
    const speedNorm = Math.min(1, Math.abs(player.angularVel) / cfg.ROTATE_SPEED);
    player.bobPhase += dt * (3.2 + speedNorm * 4.5);
    player.bobOffset = Math.sin(player.bobPhase) * (3.4 + speedNorm * 1.4);

    // Smooth inertial tilt/lean into the direction of motion
    const targetTilt = Math.max(-0.42, Math.min(0.42, player.angularVel * 0.13));
    player.tilt += (targetTilt - player.tilt) * Math.min(1, dt * 12);

    // Spring recovery for squash & stretch
    player.squashX += (1 - player.squashX) * Math.min(1, dt * 14);
    player.squashY += (1 - player.squashY) * Math.min(1, dt * 14);

    // Secondary spring physics on helmet antenna tip
    const targetAntenna = -player.angularVel * 0.22;
    const springForce = (targetAntenna - player.antennaAngle) * 55;
    player.antennaVel += springForce * dt;
    player.antennaVel *= Math.exp(-7.5 * dt);
    player.antennaAngle += player.antennaVel * dt;

    // Flip shockwave timer
    player.flipAnim = Math.max(0, player.flipAnim - dt * 3.1);

    // Blink animation
    if (player.isBlinking) {
      player.blinkTimer -= dt;
      if (player.blinkTimer <= 0) {
        player.isBlinking = false;
        player.blinkTimer = 2.4 + Math.random() * 2.8;
      }
    } else {
      player.blinkTimer -= dt;
      if (player.blinkTimer <= 0) {
        player.isBlinking = true;
        player.blinkTimer = 0.13;
      }
    }

    // Expression state machine
    if (state.mode === DQ.MODES.GAME_OVER) {
      player.expression = "overload";
    } else if (player.expressionTimer > 0) {
      player.expressionTimer -= dt;
      if (player.expressionTimer <= 0) {
        player.expression = speedNorm > 0.15 ? "move" : "idle";
      }
    } else {
      player.expression = speedNorm > 0.15 ? "move" : "idle";
    }

    // Update tether beam decay
    if (player.beam) {
      player.beam.life -= dt;
      if (player.beam.life <= 0) player.beam = null;
    }

    // Record ion exhaust trail positions
    const pos = getPosition(player);
    player.trail.push({
      x: pos.x,
      y: pos.y,
      speed: speedNorm,
      polarity: state.polaritySign
    });
    if (player.trail.length > cfg.PLAYER_TRAIL_LENGTH) {
      player.trail.shift();
    }
  }

  /**
   * Smoothly drives the character along the quadrupole orbit using acceleration & damping.
   */
  function update(player, state, dt, input) {
    const sensitivity = DQ.settings ? DQ.settings.rotateSensitivity : 1;
    const maxSpeed = cfg.ROTATE_SPEED * sensitivity;

    if (state.mode === DQ.MODES.TITLE) {
      // Gentle scenic patrol around the core on the home screen
      const targetVel = 0.32;
      player.angularVel += (targetVel - player.angularVel) * Math.min(1, dt * 4);
      player.angle = normalizeAngle(player.angle + player.angularVel * dt);
      player.orbitRadius += (cfg.PLAYER_ORBIT_RADIUS - player.orbitRadius) * Math.min(1, dt * 4);
      updateVisuals(player, state, dt);
      return;
    }

    if (state.mode === DQ.MODES.GAME_OVER) {
      // Spin down gently on overload
      player.angularVel *= Math.exp(-3.2 * dt);
      player.radialVel *= Math.exp(-5 * dt);
      player.angle = normalizeAngle(player.angle + player.angularVel * dt);
      updateVisuals(player, state, dt);
      return;
    }

    if (state.mode !== DQ.MODES.PLAYING || !input) {
      updateVisuals(player, state, dt);
      return;
    }

    // 1. Angular rotation (keyboard/touch buttons or smooth pointer steering)
    const axis = input.getRotateAxis();
    if (axis !== 0) {
      // Smooth acceleration up to max speed
      const accel = cfg.PLAYER_ACCEL * sensitivity;
      player.angularVel += axis * accel * dt;
      if (Math.abs(player.angularVel) > maxSpeed) {
        player.angularVel = Math.sign(player.angularVel) * maxSpeed;
      }
    } else {
      const pointerAngle = input.getPointerTargetAngle();
      if (pointerAngle !== null) {
        // Critically-damped smooth steering toward mouse / touch angle
        const diff = normalizeAngle(pointerAngle - player.angle);
        const desiredVel = Math.max(-maxSpeed * 1.45, Math.min(maxSpeed * 1.45, diff * cfg.PLAYER_POINTER_STIFFNESS * sensitivity));
        player.angularVel += (desiredVel - player.angularVel) * Math.min(1, dt * 14);
      } else {
        // Smooth inertial glide to a stop
        player.angularVel *= Math.exp(-cfg.PLAYER_DAMPING * dt);
        if (Math.abs(player.angularVel) < 0.01) player.angularVel = 0;
      }
    }

    // 2. Radial glide inward/outward (W/S, Up/Down, touch IN/OUT, or canvas touch drag)
    const radialAxis = typeof input.getRadialAxis === "function" ? input.getRadialAxis() : 0;
    const minR = cfg.PLAYER_MIN_ORBIT || 98;
    const maxR = cfg.PLAYER_MAX_ORBIT || 184;
    const maxRadial = (cfg.PLAYER_RADIAL_SPEED || 165) * sensitivity;

    if (radialAxis !== 0) {
      const targetRVel = radialAxis * maxRadial;
      player.radialVel += (targetRVel - player.radialVel) * Math.min(1, dt * 12);
    } else {
      const pointerR = typeof input.getPointerTargetRadius === "function" ? input.getPointerTargetRadius() : null;
      if (pointerR !== null) {
        const diffR = pointerR - player.orbitRadius;
        const desiredRVel = Math.max(-maxRadial * 1.25, Math.min(maxRadial * 1.25, diffR * 7.5));
        player.radialVel += (desiredRVel - player.radialVel) * Math.min(1, dt * 10);
      } else {
        player.radialVel *= Math.exp(-9 * dt);
        if (Math.abs(player.radialVel) < 0.5) player.radialVel = 0;
      }
    }

    player.angle = normalizeAngle(player.angle + player.angularVel * dt);
    player.orbitRadius = Math.max(minR, Math.min(maxR, player.orbitRadius + player.radialVel * dt));
    if (player.orbitRadius === minR || player.orbitRadius === maxR) {
      player.radialVel = 0;
    }

    // Accurate player collision resolution against environment platforms & deflector obstacles
    if (DQ.Collision && typeof DQ.Collision.resolveEnvironment === "function") {
      const col = getCollider(player);
      const hits = DQ.Collision.resolveEnvironment(col, null, null, 0.25, state.level);
      if (hits.length > 0) {
        const dx = col.x - cfg.CENTER_X;
        const dy = col.y - cfg.CENTER_Y;
        player.angle = Math.atan2(dy, dx);
        player.orbitRadius = Math.max(minR, Math.min(maxR, Math.hypot(dx, dy) - player.bobOffset));
        player.angularVel *= 0.65;
        player.radialVel = 0;
      }
    }

    updateVisuals(player, state, dt);
  }

  function drawTrail(ctx, player) {
    if (player.trail.length < 2) return;
    ctx.save();
    for (let i = 0; i < player.trail.length - 1; i += 1) {
      const pt = player.trail[i];
      const ratio = (i + 1) / player.trail.length;
      const color = pt.polarity > 0 ? cfg.COLORS.north : cfg.COLORS.south;
      const alpha = ratio * (0.16 + pt.speed * 0.34);
      const radius = 3 + ratio * (6 + pt.speed * 6);

      ctx.fillStyle = color;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawBeam(ctx, player, pos) {
    if (!player.beam) return;
    const alpha = Math.max(0, player.beam.life / player.beam.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = player.beam.color;
    ctx.shadowColor = player.beam.color;
    ctx.shadowBlur = 14;
    ctx.lineWidth = 4 * alpha + 1.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
    ctx.lineTo(player.beam.tx, player.beam.ty);
    ctx.stroke();

    // Inner bright filament
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.6 * alpha;
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
    ctx.lineTo(player.beam.tx, player.beam.ty);
    ctx.stroke();
    ctx.restore();
  }

  /**
   * Draws VOLT-4, its glowing orbit rail, thruster plume, articulated arms, visor & antenna.
   */
  function draw(ctx, player, state) {
    const pos = getPosition(player);
    const isNorth = state.polaritySign > 0;
    const primaryColor = player.expression === "hurt" || player.expression === "overload"
      ? cfg.COLORS.danger
      : (isNorth ? cfg.COLORS.north : cfg.COLORS.south);
    const speedNorm = Math.min(1, Math.abs(player.angularVel) / cfg.ROTATE_SPEED);

    // Subtle circular hover rail guiding the player around the Dynamo Core
    ctx.save();
    ctx.strokeStyle = isNorth ? "rgba(56, 189, 248, 0.14)" : "rgba(251, 113, 133, 0.14)";
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 7]);
    ctx.beginPath();
    ctx.arc(cfg.CENTER_X, cfg.CENTER_Y, player.orbitRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Energy tether beam & ion movement trail
    drawBeam(ctx, player, pos);
    drawTrail(ctx, player);

    // Main articulated character body
    ctx.save();
    ctx.translate(pos.x, pos.y);

    // Soft cast shadow onto the submerged turbine basin
    ctx.fillStyle = "rgba(0, 0, 0, 0.42)";
    ctx.beginPath();
    ctx.ellipse(2, 9, 17, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    // Expanding polarity flip shockwave ring
    if (player.flipAnim > 0) {
      const progress = 1 - player.flipAnim;
      ctx.save();
      ctx.strokeStyle = primaryColor;
      ctx.globalAlpha = player.flipAnim * 0.8;
      ctx.lineWidth = 3 * player.flipAnim;
      ctx.beginPath();
      ctx.arc(0, 0, 18 + progress * 34, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Rotate tangent to orbit + apply inertial bank/lean & squash-stretch
    ctx.rotate(pos.angle + Math.PI / 2 + player.tilt);
    ctx.scale(player.squashX, player.squashY);

    // Bottom hover thruster flame (pulses with motion & bob)
    const flameLen = 10 + speedNorm * 10 + Math.sin(state.ambientPhase * 28) * 3;
    const flameGrad = ctx.createLinearGradient(0, 10, 0, 10 + flameLen);
    flameGrad.addColorStop(0, "#ffffff");
    flameGrad.addColorStop(0.35, primaryColor);
    flameGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = flameGrad;
    ctx.beginPath();
    ctx.moveTo(-7, 10);
    ctx.lineTo(0, 10 + flameLen);
    ctx.lineTo(7, 10);
    ctx.closePath();
    ctx.fill();

    // Articulated side magnet gauntlet arms (spread outward on flip/charge)
    const armSpread = player.flipAnim * 5 + (player.expression === "charge" ? 3 : 0);
    const armSwing = Math.sin(player.bobPhase * 1.1) * (1.8 + speedNorm * 2.2);
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(side * (16 + armSpread), 1 + side * armSwing);
      ctx.rotate(side * (0.22 + player.flipAnim * 0.45));

      // Arm strut
      ctx.fillStyle = "#26384b";
      ctx.strokeStyle = "#7c95ad";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(-4.5, -7, 9, 14, 4);
      ctx.fill();
      ctx.stroke();

      // Glowing magnet emitter tip
      ctx.fillStyle = primaryColor;
      ctx.shadowColor = primaryColor;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(0, -8, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Spring-physics antenna on top of helmet
    ctx.save();
    ctx.translate(0, -14);
    ctx.rotate(player.antennaAngle);
    ctx.strokeStyle = "#94b0c9";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -10);
    ctx.stroke();

    ctx.fillStyle = player.expression === "charge" ? cfg.COLORS.gold : primaryColor;
    ctx.shadowColor = ctx.fillStyle;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(0, -11.5, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Rounded armored chassis torso / shoulder collar
    const bodyGrad = ctx.createLinearGradient(-12, -12, 12, 14);
    bodyGrad.addColorStop(0, "#e2ecf6");
    bodyGrad.addColorStop(0.45, "#94aec7");
    bodyGrad.addColorStop(1, "#33475b");
    ctx.fillStyle = bodyGrad;
    ctx.strokeStyle = "#0f1a26";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-13, -12, 26, 23, 10);
    ctx.fill();
    ctx.stroke();

    // Chest dynamo polarity badge
    ctx.fillStyle = primaryColor;
    ctx.beginPath();
    ctx.arc(0, 7.5, 3.2, 0, Math.PI * 2);
    ctx.fill();

    // Dark recessed helmet visor screen
    ctx.fillStyle = "#09131e";
    ctx.strokeStyle = "#486178";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(-10, -8.5, 20, 11.5, 5);
    ctx.fill();
    ctx.stroke();

    // Expressive glowing visor eyes (react to idle, flip, charge, hurt, overload)
    ctx.fillStyle = primaryColor;
    ctx.shadowColor = primaryColor;
    ctx.shadowBlur = 7;

    if (player.expression === "charge") {
      // Happy upward crescent arcs
      ctx.strokeStyle = cfg.COLORS.gold;
      ctx.lineWidth = 2.2;
      ctx.lineCap = "round";
      for (const side of [-4.5, 4.5]) {
        ctx.beginPath();
        ctx.arc(side, -2, 3, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
      }
    } else if (player.expression === "hurt" || player.expression === "overload") {
      // Warning X / cross eyes
      ctx.strokeStyle = cfg.COLORS.danger;
      ctx.lineWidth = 2;
      for (const side of [-4.5, 4.5]) {
        ctx.beginPath();
        ctx.moveTo(side - 2.3, -4.8);
        ctx.lineTo(side + 2.3, -0.2);
        ctx.moveTo(side + 2.3, -4.8);
        ctx.lineTo(side - 2.3, -0.2);
        ctx.stroke();
      }
    } else if (player.isBlinking) {
      // Crisp blink lines
      ctx.fillRect(-7, -3.2, 5, 1.5);
      ctx.fillRect(2, -3.2, 5, 1.5);
    } else {
      // Alert glowing visor eyes looking slightly forward
      const lookX = Math.max(-1.6, Math.min(1.6, player.angularVel * 0.45));
      ctx.beginPath();
      ctx.roundRect(-6.8 + lookX, -5.2, 4.6, 5.2, 2);
      ctx.roundRect(2.2 + lookX, -5.2, 4.6, 5.2, 2);
      ctx.fill();
    }

    ctx.restore();
  }

  return {
    create,
    getPosition,
    getCollider,
    triggerFlip,
    triggerCharge,
    triggerHurt,
    update,
    draw
  };
})();
