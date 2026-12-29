window.DQ = window.DQ || {};

/**
 * Core simulation engine for Dynamo Quadrupole.
 * Pure game state updates (no direct DOM manipulation).
 */
DQ.Engine = (function createEngine() {
  const cfg = DQ.CONFIG;

  function normalizeAngle(angle) {
    while (angle > Math.PI) angle -= Math.PI * 2;
    while (angle < -Math.PI) angle += Math.PI * 2;
    return angle;
  }

  /**
   * Returns the 4 quadrupole magnet positions and polarities for the current state.
   * Polarity: +1 = North (Cyan), -1 = South (Coral)
   */
  function getPoles(state) {
    const poles = [];
    const step = (Math.PI * 2) / cfg.POLE_COUNT;
    for (let i = 0; i < cfg.POLE_COUNT; i += 1) {
      const angle = state.ringAngle + i * step;
      const polarity = (i % 2 === 0 ? 1 : -1) * state.polaritySign;
      poles.push({
        index: i,
        angle,
        x: cfg.CENTER_X + Math.cos(angle) * cfg.RING_RADIUS,
        y: cfg.CENTER_Y + Math.sin(angle) * cfg.RING_RADIUS,
        polarity
      });
    }
    return poles;
  }

  function addParticles(state, x, y, color, count, speedMin, speedMax) {
    if (state.particles.length > 120) {
      state.particles.splice(0, state.particles.length - 120);
    }
    for (let i = 0; i < count; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const spd = speedMin + Math.random() * (speedMax - speedMin);
      const life = 0.28 + Math.random() * 0.34;
      state.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        radius: 2 + Math.random() * 3.5,
        color,
        life,
        maxLife: life
      });
    }
  }

  function addFloatingText(state, x, y, text, color) {
    state.floatingTexts.push({
      x,
      y,
      vy: -42,
      text,
      color,
      life: 0.72,
      maxLife: 0.72
    });
  }

  function triggerShake(state, power, duration) {
    if (DQ.settings && !DQ.settings.screenShake) return;
    state.shakePower = Math.max(state.shakePower, power);
    state.shakeTime = Math.max(state.shakeTime, duration);
  }

  function awardScore(state, amount, x, y, color, healAmount, labelOverride) {
    const fwMult = DQ.Flywheel && state.flywheel ? DQ.Flywheel.getMultiplier(state.flywheel) : 1;
    const points = Math.round(amount * state.combo * fwMult);
    state.score += points;
    if (state.score > state.bestScore) {
      state.bestScore = state.score;
      DQ.saveBestScore(state.bestScore);
    }
    state.combo = Math.min(cfg.MAX_COMBO, state.combo + 1);
    if (healAmount > 0) {
      state.stability = Math.min(cfg.MAX_STABILITY, state.stability + healAmount);
    }
    addFloatingText(state, x, y, labelOverride || ("+" + points), color);
  }

  function damageCore(state, amount, x, y, label) {
    state.stability = Math.max(0, state.stability - amount);
    state.combo = 1;
    triggerShake(state, 9, 0.25);
    addFloatingText(state, x, y, label || "-" + amount, cfg.COLORS.danger);
    DQ.Audio.hit();
  }

  function recordLevelEvent(state, eventType) {
    if (!DQ.Levels || !state.level || !state.level.active) return;
    const res = DQ.Levels.recordEvent(state, eventType);
    if (res.stepCompleted && !res.levelCompleted) {
      DQ.Levels.saveCheckpoint(state);
      addFloatingText(state, cfg.CENTER_X, cfg.CENTER_Y - 82, "CHECKPOINT SAVED!", cfg.COLORS.gold);
      addParticles(state, cfg.CENTER_X, cfg.CENTER_Y, cfg.COLORS.gold, 22, 80, 230);
      DQ.Audio.score(state.combo + 3);
    } else if (res.levelCompleted) {
      state.mode = DQ.MODES.LEVEL_COMPLETE;
      if (DQ.Progression) {
        DQ.Progression.computeLevelCompletion(state);
      }
      addParticles(state, cfg.CENTER_X, cfg.CENTER_Y, cfg.COLORS.gold, 34, 95, 290);
      DQ.Audio.score(10);
    }
  }

  function spawnOrb(state) {
    const isGuided = Boolean(state.level && state.level.active);
    const spawnAngle = Math.random() * Math.PI * 2;
    const x = cfg.CENTER_X + Math.cos(spawnAngle) * cfg.SPAWN_RADIUS;
    const y = cfg.CENTER_Y + Math.sin(spawnAngle) * cfg.SPAWN_RADIUS;

    // Aim cleanly during Guided Level 1; slight variance in endless play.
    const aimOffset = isGuided ? (Math.random() - 0.5) * 0.14 : (Math.random() - 0.5) * 0.34;
    const targetAngle = Math.atan2(cfg.CENTER_Y - y, cfg.CENTER_X - x) + aimOffset;
    const speed = isGuided
      ? 72 + Math.random() * 14
      : Math.min(
        cfg.MAX_ORB_SPEED,
        cfg.BASE_SPAWN_INTERVAL > 0
          ? cfg.BASE_ORB_SPEED + state.elapsed * cfg.SPEED_RAMP_PER_SEC + Math.random() * 24
          : cfg.BASE_ORB_SPEED
      );

    const polarity = Math.random() < 0.5 ? 1 : -1;
    state.orbs.push({
      x,
      y,
      vx: Math.cos(targetAngle) * speed,
      vy: Math.sin(targetAngle) * speed,
      radius: cfg.ORB_RADIUS,
      polarity,
      age: 0,
      trail: []
    });
  }

  function updateEffects(state, dt) {
    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const p = state.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        state.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.96;
      p.vy *= 0.96;
    }

    for (let i = state.floatingTexts.length - 1; i >= 0; i -= 1) {
      const ft = state.floatingTexts[i];
      ft.life -= dt;
      if (ft.life <= 0) {
        state.floatingTexts.splice(i, 1);
        continue;
      }
      ft.y += ft.vy * dt;
      ft.vy *= 0.95;
    }

    if (state.shakeTime > 0) {
      state.shakeTime = Math.max(0, state.shakeTime - dt);
      if (state.shakeTime === 0) state.shakePower = 0;
    }
    state.corePulse = Math.max(0, state.corePulse - dt * 2.8);
    state.flipFlash = Math.max(0, state.flipFlash - dt * 3.2);
  }

  function emitTunnelMist(state, dt) {
    if (!DQ.Environment || Math.random() > dt * 9) return;
    const tunnels = DQ.Environment.TUNNELS;
    const tun = tunnels[Math.floor(Math.random() * tunnels.length)];
    if (tun.flowDir <= 0) return;

    const spread = (Math.random() - 0.5) * (tun.width * 0.72);
    const cos = Math.cos(tun.angle);
    const sin = Math.sin(tun.angle);
    const px = cfg.CENTER_X + cos * (tun.innerDist - 4) - sin * spread;
    const py = cfg.CENTER_Y + sin * (tun.innerDist - 4) + cos * spread;
    const spd = 28 + Math.random() * 44;
    const life = 0.55 + Math.random() * 0.5;

    state.particles.push({
      x: px,
      y: py,
      vx: -cos * spd + (Math.random() - 0.5) * 14,
      vy: -sin * spd + (Math.random() - 0.5) * 14,
      radius: 1.6 + Math.random() * 2.4,
      color: "rgba(186, 230, 253, 0.75)",
      life,
      maxLife: life
    });

    // Ambient magnetic plasma motes drifting around the chamber
    if (Math.random() < 0.35) {
      const a = Math.random() * Math.PI * 2;
      const r = 80 + Math.random() * 200;
      const moteColor = state.polaritySign > 0 ? cfg.COLORS.north : cfg.COLORS.south;
      state.particles.push({
        x: cfg.CENTER_X + Math.cos(a) * r,
        y: cfg.CENTER_Y + Math.sin(a) * r,
        vx: -Math.sin(a) * 18,
        vy: Math.cos(a) * 18 - 10,
        radius: 1.4 + Math.random() * 1.8,
        color: moteColor,
        life: 0.9,
        maxLife: 0.9
      });
    }
  }

  function updateIdle(state, dt) {
    // Gentle background ring rotation, VOLT-4 patrol, flywheel hum, and tunnel mist.
    state.ambientPhase += dt;
    if (DQ.Player && state.player) {
      DQ.Player.update(state.player, state, dt, null);
      state.ringAngle = state.player.angle;
    } else {
      state.ringAngle += dt * 0.32;
    }
    if (DQ.Flywheel && state.flywheel) {
      DQ.Flywheel.update(state.flywheel, state, dt);
    }
    if (DQ.WindingTube && state.windingTube) {
      DQ.WindingTube.update(state.windingTube, state, getPoles(state), dt);
    }
    emitTunnelMist(state, dt);
    updateEffects(state, dt);
  }

  function updatePlaying(state, dt, input) {
    state.elapsed += dt;
    state.ambientPhase += dt;
    state.flipCooldown = Math.max(0, state.flipCooldown - dt);

    // 1. Smoothly move VOLT-4 and sync quadrupole ring rotation to its angle.
    if (DQ.Player && state.player) {
      DQ.Player.update(state.player, state, dt, input);
      state.ringAngle = state.player.angle;
      const moveSpeed = Math.min(1, Math.abs(state.player.angularVel) / cfg.ROTATE_SPEED);
      if (DQ.Audio && typeof DQ.Audio.moveHum === "function") {
        DQ.Audio.moveHum(moveSpeed);
      }
    } else {
      const sensitivity = DQ.settings ? DQ.settings.rotateSensitivity : 1;
      const axis = input.getRotateAxis();
      if (axis !== 0) {
        state.ringAngle += axis * cfg.ROTATE_SPEED * sensitivity * dt;
      } else {
        const pointerAngle = input.getPointerTargetAngle();
        if (pointerAngle !== null) {
          const diff = normalizeAngle(pointerAngle - state.ringAngle);
          state.ringAngle += diff * Math.min(1, dt * 11 * sensitivity);
        }
      }
    }

    // 2. Flip quadrupole polarity (emits Flux Pulse when flywheel RPM >= threshold).
    if (input.consumeFlip() && state.flipCooldown <= 0) {
      state.polaritySign *= -1;
      state.flipCooldown = cfg.FLIP_COOLDOWN;
      state.flipFlash = 1;
      if (DQ.Player && state.player) {
        DQ.Player.triggerFlip(state.player);
      }
      if (DQ.Flywheel && state.flywheel) {
        const pulseRes = DQ.Flywheel.onPolarityFlip(state.flywheel, state.polaritySign, state.orbs);
        if (pulseRes.empowered) {
          const pulseColor = state.polaritySign > 0 ? cfg.COLORS.north : cfg.COLORS.south;
          addParticles(state, cfg.CENTER_X, cfg.CENTER_Y, pulseColor, 18, 120, 280);
          if (pulseRes.alignedCount > 0) {
            addFloatingText(
              state,
              cfg.CENTER_X,
              cfg.CENTER_Y - 76,
              "FLUX SYNC x" + pulseRes.alignedCount,
              cfg.COLORS.gold
            );
          }
        }
      }
      recordLevelEvent(state, "flip");
      DQ.Audio.flip(state.polaritySign);
    }

    // 2b. Update flywheel angular energy, coils, resonance state & guided level objectives.
    if (DQ.Flywheel && state.flywheel) {
      const fwRes = DQ.Flywheel.update(state.flywheel, state, dt);
      if (DQ.Progression && state.progression && state.flywheel.rpm >= 90) {
        DQ.Progression.unlock(state.progression, "overdrive");
      }
      if (fwRes && fwRes.backspin) {
        addFloatingText(state, cfg.CENTER_X, cfg.CENTER_Y - 96, "BACKSPIN TORQUE!", cfg.COLORS.hazard);
        addParticles(state, cfg.CENTER_X, cfg.CENTER_Y, cfg.COLORS.hazard, 16, 80, 210);
        triggerShake(state, 5, 0.18);
        DQ.Audio.deflect();
      }
    }
    if (DQ.Levels) {
      DQ.Levels.update(state, dt);
    }
    if (DQ.Wind && state.wind) {
      DQ.Wind.update(state.wind, state, dt);
    }
    if (DQ.Hazards && state.hazards) {
      const hRes = DQ.Hazards.update(state.hazards, state, dt);
      if (hRes.playerShocked) {
        const pPos = DQ.Player ? DQ.Player.getPosition(state.player) : { x: cfg.CENTER_X, y: cfg.CENTER_Y };
        damageCore(state, 10, pPos.x, pPos.y - 16, "ARC SHOCK!");
        if (state.player) {
          state.player.health = Math.max(0, state.player.health - 22);
        }
        addParticles(state, pPos.x, pPos.y, cfg.COLORS.danger, 14, 70, 190);
        if (DQ.Player && state.player) DQ.Player.triggerHurt(state.player);
      }
    }

    // 3. Spawn charged plasma orbs (slower, forgiving cadence during Guided Level 1).
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      spawnOrb(state);
      const isGuided = Boolean(state.level && state.level.active);
      const nextInterval = isGuided
        ? 2.25
        : Math.max(
          cfg.MIN_SPAWN_INTERVAL,
          cfg.BASE_SPAWN_INTERVAL - state.elapsed * cfg.SPAWN_ACCEL_PER_SEC
        );
      state.spawnTimer = nextInterval * (0.88 + Math.random() * 0.24);
    }

    const poles = getPoles(state);

    // 3b. Advance drifting 3D icosahedrons through the winding tube & handle 4-pole steering events.
    if (DQ.WindingTube && state.windingTube) {
      const guideCfg = cfg.ICO_GUIDE || { POLE_SCORE: 75, CORE_SCORE: 200, GOLD_MULTIPLIER: 2 };
      const icoEvents = DQ.WindingTube.update(state.windingTube, state, poles, dt);
      for (let h = 0; h < icoEvents.length; h += 1) {
        const ev = icoEvents[h];
        const isGold = ev.kind === "gold";
        const mult = isGold ? guideCfg.GOLD_MULTIPLIER : 1;

        if (ev.type === "release") {
          addParticles(state, ev.x, ev.y, ev.color, 8, 45, 130);
          addFloatingText(state, ev.x, ev.y - 16, "CAPTURED", ev.color);
          DQ.Audio.deflect();
        } else if (ev.type === "bounce") {
          addParticles(state, ev.x, ev.y, cfg.COLORS.hazard, 7, 45, 140);
          if (DQ.Audio.collideObstacle) DQ.Audio.collideObstacle();
          else DQ.Audio.deflect();
        } else if (ev.type === "platform") {
          addParticles(state, ev.x, ev.y, "#cbd5e1", 6, 35, 110);
          if (DQ.Audio.collidePlatform) DQ.Audio.collidePlatform();
          else DQ.Audio.deflect();
        } else if (ev.type === "playerPass") {
          awardScore(state, 50 * mult, ev.x, ev.y - 14, ev.color, 2, "VOLT PASS!");
          if (state.player) {
            state.player.health = Math.min(state.player.maxHealth, state.player.health + 6);
          }
          addParticles(state, ev.x, ev.y, ev.color, 12, 65, 190);
          if (DQ.Player && state.player) {
            DQ.Player.triggerCharge(state.player, ev.x, ev.y, ev.color);
          }
          recordLevelEvent(state, "playerPass");
          DQ.Audio.score(state.combo);
        } else if (ev.type === "playerBounce") {
          if (state.player) {
            state.player.health = Math.max(0, state.player.health - 12);
          }
          addParticles(state, ev.x, ev.y, cfg.COLORS.danger, 8, 60, 165);
          DQ.Audio.deflect();
        } else if (ev.type === "repel") {
          addParticles(state, ev.x, ev.y, cfg.COLORS.danger, 9, 60, 175);
          if (DQ.Flywheel && state.flywheel) {
            DQ.Flywheel.addRpm(state.flywheel, -4);
          }
          DQ.Audio.deflect();
        } else if (ev.type === "core") {
          const scoreBase = guideCfg.CORE_SCORE * mult;
          awardScore(
            state,
            scoreBase,
            cfg.CENTER_X,
            cfg.CENTER_Y - 40,
            cfg.COLORS.gold,
            isGold ? 14 : 9,
            isGold ? "GOLD GUIDE!" : "CORE GUIDE!"
          );
          addParticles(state, ev.x, ev.y, cfg.COLORS.gold, 22, 85, 250);
          state.corePulse = 1;
          if (DQ.Flywheel && state.flywheel) {
            DQ.Flywheel.onCoreSurge(state.flywheel);
          }
          if (DQ.Player && state.player) {
            DQ.Player.triggerCharge(state.player, ev.x, ev.y, cfg.COLORS.gold);
          }
          if (DQ.Progression && state.progression) {
            DQ.Progression.recordToken(state.progression, isGold ? "gold" : "ico");
            DQ.Progression.unlock(state.progression, "core_guide");
          }
          recordLevelEvent(state, "icoCore");
          DQ.Audio.score(state.combo + 2);
        } else if (ev.type === "pole") {
          const scoreBase = guideCfg.POLE_SCORE * mult;
          awardScore(
            state,
            scoreBase,
            ev.x,
            ev.y - 14,
            ev.color,
            isGold ? 8 : 3,
            isGold ? "ICO SURGE!" : undefined
          );
          if (DQ.Progression && state.progression) {
            DQ.Progression.recordToken(state.progression, isGold ? "gold" : "ico");
          }
          addParticles(state, ev.x, ev.y, ev.color, isGold ? 18 : 11, 60, 200);
          if (DQ.Flywheel && state.flywheel) {
            DQ.Flywheel.addRpm(state.flywheel, isGold ? 14 : 7);
            const coil = state.flywheel.coils[ev.poleIndex];
            if (coil) {
              coil.charge = Math.min(1, coil.charge + (isGold ? 0.35 : 0.18));
              coil.flash = 1;
            }
          }
          if (DQ.Player && state.player) {
            DQ.Player.triggerCharge(state.player, ev.x, ev.y, ev.color);
          }
          DQ.Audio.score(state.combo + (isGold ? 2 : 0));
        }
      }
    }

    // 4. Update orbs, magnetic field forces, and collisions.
    for (let i = state.orbs.length - 1; i >= 0; i -= 1) {
      const orb = state.orbs[i];
      orb.age += dt;
      orb.trail.push({ x: orb.x, y: orb.y });
      if (orb.trail.length > 9) orb.trail.shift();

      // Magnetic bending from nearby quadrupole coils (scales with flywheel RPM!).
      const rpmNorm = DQ.Flywheel && state.flywheel ? DQ.Flywheel.getNormalizedRpm(state.flywheel) : 0;
      const fieldBoost = 1 + rpmNorm * 0.65;
      for (let j = 0; j < poles.length; j += 1) {
        const pole = poles[j];
        const dx = pole.x - orb.x;
        const dy = pole.y - orb.y;
        const distSq = dx * dx + dy * dy;
        const maxDist = cfg.POLE_FORCE_RANGE;

        if (distSq > 25 && distSq < maxDist * maxDist) {
          const dist = Math.sqrt(distSq);
          const falloff = 1 - dist / maxDist;
          // Matching polarity gently funnels toward the pole; mismatched slightly pushes away.
          const sign = pole.polarity === orb.polarity ? 1 : -0.45;
          const accel = sign * cfg.POLE_FORCE_STRENGTH * fieldBoost * falloff * falloff;
          orb.vx += (dx / dist) * accel * dt;
          orb.vy += (dy / dist) * accel * dt;

          // Tangential Lorentz swirl force (curves ion trajectories around poles at higher RPM)
          const swirl = pole.polarity * orb.polarity * 115 * rpmNorm * falloff;
          orb.vx += (-dy / dist) * swirl * dt;
          orb.vy += (dx / dist) * swirl * dt;
        }
      }

      // Clamp orb speed to prevent runaway velocities.
      if (DQ.Wind && state.wind) {
        const windForce = cfg.WIND ? cfg.WIND.FORCE_ORB : 145;
        DQ.Wind.applyToBody(state.wind, orb, windForce, dt);
      }
      const spd = Math.hypot(orb.vx, orb.vy);
      if (spd > cfg.MAX_ORB_SPEED * 1.4) {
        const ratio = (cfg.MAX_ORB_SPEED * 1.4) / spd;
        orb.vx *= ratio;
        orb.vy *= ratio;
      }

      const prevX = orb.x;
      const prevY = orb.y;
      orb.x += orb.vx * dt;
      orb.y += orb.vy * dt;

      // Exact anti-tunneling collision against deflector pylons & rounded-rect platforms.
      if (DQ.Collision && typeof DQ.Collision.resolveEnvironment === "function") {
        const envHits = DQ.Collision.resolveEnvironment(orb, prevX, prevY, 0.96, state.level);
        for (let eh = 0; eh < envHits.length; eh += 1) {
          const hitColor = envHits[eh].target === "platform" ? "#cbd5e1" : cfg.COLORS.hazard;
          addParticles(state, envHits[eh].x, envHits[eh].y, hitColor, 8, 50, 150);
          DQ.Audio.deflect();
        }
      } else if (DQ.Environment && typeof DQ.Environment.resolveObstacleCollisions === "function") {
        const hit = DQ.Environment.resolveObstacleCollisions(orb);
        if (hit) {
          addParticles(state, hit.x, hit.y, cfg.COLORS.hazard, 9, 55, 160);
          DQ.Audio.deflect();
        }
      }
      if (orb.gateCooldown > 0) orb.gateCooldown = Math.max(0, orb.gateCooldown - dt);
      if (DQ.Hazards && state.hazards) {
        const hHits = DQ.Hazards.resolveCollisions(state.hazards, state, orb, prevX, prevY);
        for (let hh = 0; hh < hHits.length; hh += 1) {
          addParticles(state, hHits[hh].x, hHits[hh].y, cfg.COLORS.danger, 7, 45, 140);
          DQ.Audio.deflect();
        }
      }

      const orbColor = orb.polarity > 0 ? cfg.COLORS.north : cfg.COLORS.south;

      // Check pole collisions first.
      let consumed = false;
      for (let j = 0; j < poles.length; j += 1) {
        const pole = poles[j];
        const dist = Math.hypot(orb.x - pole.x, orb.y - pole.y);
        if (dist <= orb.radius + cfg.POLE_RADIUS) {
          if (pole.polarity === orb.polarity) {
            awardScore(state, cfg.POLE_MATCH_SCORE, pole.x, pole.y - 16, orbColor, cfg.STABILITY_HEAL);
            addParticles(state, orb.x, orb.y, orbColor, 14, 55, 190);
            state.corePulse = Math.max(state.corePulse, 0.55);
            if (DQ.Progression && state.progression) {
              DQ.Progression.recordToken(state.progression, "orb");
            }
            if (DQ.Flywheel && state.flywheel) {
              const res = DQ.Flywheel.onCoilMatch(state.flywheel, pole.index);
              if (res.quadLocked) {
                if (DQ.Progression && state.progression) {
                  DQ.Progression.unlock(state.progression, "quad_lock");
                }
                awardScore(state, cfg.QUAD_LOCK_SCORE, cfg.CENTER_X, cfg.CENTER_Y - 58, cfg.COLORS.gold, 10, "QUAD-LOCK!");
                triggerShake(state, 7, 0.22);
                state.corePulse = 1;
                for (let k = 0; k < poles.length; k += 1) {
                  addParticles(state, poles[k].x, poles[k].y, cfg.COLORS.gold, 12, 80, 220);
                }
              }
            }
            if (DQ.Player && state.player) {
              DQ.Player.triggerCharge(state.player, pole.x, pole.y, orbColor);
            }
            recordLevelEvent(state, "poleMatch");
            DQ.Audio.score(state.combo);
          } else {
            const isGuided = Boolean(state.level && state.level.active);
            damageCore(state, isGuided ? Math.round(cfg.MISMATCH_DAMAGE * 0.45) : cfg.MISMATCH_DAMAGE, pole.x, pole.y - 16);
            addParticles(state, orb.x, orb.y, cfg.COLORS.danger, 18, 80, 230);
            if (DQ.Flywheel && state.flywheel) {
              DQ.Flywheel.onCoilMismatch(state.flywheel, pole.index);
            }
            if (DQ.Player && state.player) {
              DQ.Player.triggerHurt(state.player);
            }
          }
          state.orbs.splice(i, 1);
          consumed = true;
          break;
        }
      }
      if (consumed) continue;

      // Check Dynamo Core entry (threaded cleanly between poles = bonus!).
      const distCenter = Math.hypot(orb.x - cfg.CENTER_X, orb.y - cfg.CENTER_Y);
      if (distCenter <= orb.radius + cfg.CORE_RADIUS) {
        awardScore(state, cfg.CORE_MATCH_SCORE, cfg.CENTER_X, cfg.CENTER_Y - 26, cfg.COLORS.gold, cfg.STABILITY_HEAL * 1.25);
        addParticles(state, orb.x, orb.y, cfg.COLORS.gold, 18, 70, 220);
        state.corePulse = 1;
        if (DQ.Flywheel && state.flywheel) {
          DQ.Flywheel.onCoreSurge(state.flywheel);
        }
        if (DQ.Player && state.player) {
          DQ.Player.triggerCharge(state.player, cfg.CENTER_X, cfg.CENTER_Y, cfg.COLORS.gold);
        }
        if (DQ.Progression && state.progression) {
          DQ.Progression.recordToken(state.progression, "orb");
        }
        recordLevelEvent(state, "coreOrb");
        DQ.Audio.score(state.combo + 1);
        state.orbs.splice(i, 1);
        continue;
      }

      // Remove orbs that escape well outside the arena.
      if (distCenter > cfg.SPAWN_RADIUS + 110 && orb.age > 0.6) {
        state.orbs.splice(i, 1);
      }
    }

    emitTunnelMist(state, dt);
    updateEffects(state, dt);

    // 5. Check Failure Conditions (Core Stability <= 0 OR Player Health <= 0).
    const playerDown = Boolean(state.player && state.player.health <= 0);
    if (state.stability <= 0 || playerDown) {
      state.mode = DQ.MODES.GAME_OVER;
      state.failureReason = playerDown ? "RIG DESTROYED" : "CORE OVERLOAD";
      if (DQ.Player && state.player) {
        DQ.Player.triggerHurt(state.player);
        state.player.expression = "overload";
      }
      addParticles(state, cfg.CENTER_X, cfg.CENTER_Y, cfg.COLORS.danger, 36, 90, 320);
      triggerShake(state, 14, 0.45);
      DQ.Audio.gameOver();
    }
  }

  return {
    getPoles,
    updateIdle,
    updatePlaying,
    updateEffects
  };
})();
