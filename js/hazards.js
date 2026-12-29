window.DQ = window.DQ || {};

/**
 * Dynamic Hazards for Dynamo Quadrupole (active in Full Turbine / Endless mode):
 * 1. Moving Platforms: motorized steel shuttle decks sliding along chamber rails.
 * 2. Dangerous Zones: pulsing High-Voltage Arc Zones that damage stability on contact.
 * 3. Challenging Obstacles: orbiting heavy rotor bumpers in the outer turbine corridor.
 */
DQ.Hazards = (function createHazardsModule() {
  const cfg = DQ.CONFIG;
  const cx = cfg.CENTER_X;
  const cy = cfg.CENTER_Y;

  function create() {
    return {
      phase: 0,
      movingPlatforms: [
        {
          id: "shuttle-top",
          x: cx - 55,
          y: 118,
          w: 110,
          h: 22,
          baseX: cx - 55,
          ampX: 115,
          speed: 1.05,
          dir: 1
        },
        {
          id: "shuttle-bot",
          x: cx - 55,
          y: 590,
          w: 110,
          h: 22,
          baseX: cx - 55,
          ampX: 115,
          speed: 1.05,
          dir: -1
        }
      ],
      dangerZones: [
        {
          id: "arc-west",
          x: 205,
          y: cy,
          r: 36,
          cycleOffset: 0,
          active: false,
          charge: 0
        },
        {
          id: "arc-east",
          x: 695,
          y: cy,
          r: 36,
          cycleOffset: Math.PI,
          active: false,
          charge: 0
        }
      ],
      orbitObstacles: [
        {
          id: "rotor-1",
          orbitR: 302,
          angle: 0.4,
          angularSpeed: 0.65,
          x: cx + Math.cos(0.4) * 302,
          y: cy + Math.sin(0.4) * 302,
          r: 17
        },
        {
          id: "rotor-2",
          orbitR: 302,
          angle: 0.4 + Math.PI,
          angularSpeed: 0.65,
          x: cx + Math.cos(0.4 + Math.PI) * 302,
          y: cy + Math.sin(0.4 + Math.PI) * 302,
          r: 17
        }
      ],
      inverterGates: [
        { id: "gate-top", x: cx, y: cy - 178, r: 22 },
        { id: "gate-bot", x: cx, y: cy + 178, r: 22 }
      ],
      playerDamageCooldown: 0
    };
  }

  function isEnabled(state) {
    // Keep Guided Level 1 approachable; activate full hazards in Endless / Sector 02+
    return !(state && state.level && state.level.active);
  }

  function update(hazards, state, dt) {
    if (!hazards) return { playerShocked: false };
    if (!isEnabled(state) || state.mode !== DQ.MODES.PLAYING) {
      return { playerShocked: false };
    }

    hazards.phase += dt;
    hazards.playerDamageCooldown = Math.max(0, hazards.playerDamageCooldown - dt);

    // 1. Update moving platforms
    for (let i = 0; i < hazards.movingPlatforms.length; i += 1) {
      const mp = hazards.movingPlatforms[i];
      mp.x = mp.baseX + Math.sin(hazards.phase * mp.speed) * mp.ampX * mp.dir;
    }

    // 2. Update pulsing dangerous zones (cycle: dormant -> charging -> active)
    for (let i = 0; i < hazards.dangerZones.length; i += 1) {
      const dz = hazards.dangerZones[i];
      const wave = 0.5 + 0.5 * Math.sin(hazards.phase * 1.15 + dz.cycleOffset);
      dz.charge = wave;
      dz.active = wave >= 0.72;
    }

    // 3. Update orbiting challenging obstacles
    for (let i = 0; i < hazards.orbitObstacles.length; i += 1) {
      const ob = hazards.orbitObstacles[i];
      ob.angle += ob.angularSpeed * dt;
      ob.x = cx + Math.cos(ob.angle) * ob.orbitR;
      ob.y = cy + Math.sin(ob.angle) * ob.orbitR;
    }

    // 4. Check VOLT-4 player inside active dangerous zone
    let playerShocked = false;
    if (DQ.Player && state.player && DQ.Collision && hazards.playerDamageCooldown <= 0) {
      const pCol = DQ.Player.getCollider(state.player);
      for (let i = 0; i < hazards.dangerZones.length; i += 1) {
        const dz = hazards.dangerZones[i];
        if (!dz.active) continue;
        const hit = DQ.Collision.circleVsCircle(pCol.x, pCol.y, pCol.radius, dz.x, dz.y, dz.r);
        if (hit) {
          hazards.playerDamageCooldown = 0.65;
          playerShocked = true;
          break;
        }
      }
    }

    return { playerShocked };
  }

  /**
   * Resolves collisions between a dynamic circle (orb or guided ico) and
   * moving platforms + orbiting rotor obstacles.
   */
  function resolveCollisions(hazards, state, body, prevX, prevY) {
    const hits = [];
    if (!hazards || !isEnabled(state) || !DQ.Collision) return hits;

    // Moving platforms
    for (let i = 0; i < hazards.movingPlatforms.length; i += 1) {
      const mp = hazards.movingPlatforms[i];
      const hit = DQ.Collision.circleVsRoundedRect(body.x, body.y, body.radius, mp, 6);
      if (hit) {
        DQ.Collision.resolveStatic(body, hit, 0.92, 35);
        hits.push({ target: "movingPlatform", x: hit.x, y: hit.y });
      }
    }

    // Orbiting rotor obstacles
    for (let i = 0; i < hazards.orbitObstacles.length; i += 1) {
      const ob = hazards.orbitObstacles[i];
      const hit = typeof prevX === "number" && typeof prevY === "number"
        ? DQ.Collision.sweptCircleVsCircle(prevX, prevY, body.x, body.y, body.radius, ob.x, ob.y, ob.r)
        : DQ.Collision.circleVsCircle(body.x, body.y, body.radius, ob.x, ob.y, ob.r);
      if (hit) {
        DQ.Collision.resolveStatic(body, hit, 1.05, 55);
        hits.push({ target: "orbitObstacle", x: hit.x, y: hit.y });
      }
    }

    // Polarity-Inverter Gates (flip orb/ico polarity on pass-through)
    if (hazards.inverterGates && (!body.gateCooldown || body.gateCooldown <= 0)) {
      for (let i = 0; i < hazards.inverterGates.length; i += 1) {
        const g = hazards.inverterGates[i];
        const hit = DQ.Collision.circleVsCircle(body.x, body.y, body.radius, g.x, g.y, g.r);
        if (hit && typeof body.polarity === "number" && body.polarity !== 0) {
          body.polarity *= -1;
          body.gateCooldown = 0.7;
          hits.push({ target: "inverterGate", x: g.x, y: g.y });
          break;
        }
      }
    }

    return hits;
  }

  function draw(ctx, hazards, state) {
    if (!hazards || !isEnabled(state)) return;

    ctx.save();

    // 1. Dangerous Zones (high-voltage arc pads)
    for (let i = 0; i < hazards.dangerZones.length; i += 1) {
      const dz = hazards.dangerZones[i];
      ctx.save();
      ctx.translate(dz.x, dz.y);

      const color = dz.active ? cfg.COLORS.danger : cfg.COLORS.hazard;
      ctx.fillStyle = dz.active ? "rgba(244, 63, 94, 0.22)" : "rgba(245, 158, 11, 0.08)";
      ctx.strokeStyle = color;
      ctx.lineWidth = dz.active ? 2.6 : 1.5;
      ctx.setLineDash(dz.active ? [] : [5, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, dz.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Inner charge ring
      ctx.setLineDash([]);
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.4 + dz.charge * 0.5;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, dz.r * 0.55, -Math.PI / 2, -Math.PI / 2 + dz.charge * Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = dz.active ? "#fecdd3" : "#fde68a";
      ctx.font = "800 8.5px 'Segoe UI', system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(dz.active ? "HAZARD" : "CHARGING", 0, 0);
      ctx.restore();
    }

    // 2. Moving Platforms + guide rails
    for (let i = 0; i < hazards.movingPlatforms.length; i += 1) {
      const mp = hazards.movingPlatforms[i];
      // Rail track
      ctx.strokeStyle = "rgba(148, 179, 204, 0.22)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(mp.baseX - mp.ampX, mp.y + mp.h * 0.5);
      ctx.lineTo(mp.baseX + mp.w + mp.ampX, mp.y + mp.h * 0.5);
      ctx.stroke();

      // Shuttle deck
      ctx.fillStyle = "#223344";
      ctx.strokeStyle = "#64829e";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(mp.x, mp.y, mp.w, mp.h, 6);
      ctx.fill();
      ctx.stroke();

      // Amber edge lights
      ctx.fillStyle = cfg.COLORS.hazard;
      ctx.fillRect(mp.x + 8, mp.y + 4, 8, mp.h - 8);
      ctx.fillRect(mp.x + mp.w - 16, mp.y + 4, 8, mp.h - 8);
    }

    // 3. Orbiting Challenging Obstacles (spinning rotor bumpers)
    for (let i = 0; i < hazards.orbitObstacles.length; i += 1) {
      const ob = hazards.orbitObstacles[i];
      ctx.save();
      ctx.translate(ob.x, ob.y);
      ctx.rotate(hazards.phase * 3.5);

      ctx.fillStyle = "#182433";
      ctx.strokeStyle = cfg.COLORS.danger;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      for (let s = 0; s < 6; s += 1) {
        const a = (s / 6) * Math.PI * 2;
        const px = Math.cos(a) * ob.r;
        const py = Math.sin(a) * ob.r;
        if (s === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = cfg.COLORS.danger;
      ctx.beginPath();
      ctx.arc(0, 0, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 4. Polarity-Inverter Gates
    if (hazards.inverterGates) {
      for (let i = 0; i < hazards.inverterGates.length; i += 1) {
        const g = hazards.inverterGates[i];
        ctx.save();
        ctx.translate(g.x, g.y);
        ctx.strokeStyle = "#c084fc";
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(0, 0, g.r, hazards.phase * 2, hazards.phase * 2 + Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = "#e9d5ff";
        ctx.font = "800 8px 'Segoe UI', system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("N\u2194S", 0, 0);
        ctx.restore();
      }
    }

    ctx.restore();
  }

  return {
    create,
    isEnabled,
    update,
    resolveCollisions,
    draw
  };
})();
