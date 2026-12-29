window.DQ = window.DQ || {};

/**
 * Four distinct magnetic pole assemblies (P1 - P4) for Dynamo Quadrupole.
 * Gives every pole its own industrial silhouette, nameplate tag, flux direction
 * chevrons, copper coil windings, polarity glyph (N+ / S-), and live LED status.
 */
DQ.Poles = (function createPolesModule() {
  const cfg = DQ.CONFIG;

  const DEFINITIONS = Object.freeze([
    {
      index: 0,
      id: "P1",
      symbol: "\u03b1", // alpha
      name: "ALPHA",
      style: "hex",     // hexagonal magnetic frame
      accent: "#7dd3fc",
      offsetRad: 0
    },
    {
      index: 1,
      id: "P2",
      symbol: "\u03b2", // beta
      name: "BETA",
      style: "diamond", // chamfered diamond collar
      accent: "#fda4af",
      offsetRad: Math.PI / 2
    },
    {
      index: 2,
      id: "P3",
      symbol: "\u03b3", // gamma
      name: "GAMMA",
      style: "rotor",   // slotted triple-lug rotor housing
      accent: "#67e8f9",
      offsetRad: Math.PI
    },
    {
      index: 3,
      id: "P4",
      symbol: "\u03b4", // delta
      name: "DELTA",
      style: "twinfin", // twin-fin capacitor shroud
      accent: "#f9a8d4",
      offsetRad: (Math.PI * 3) / 2
    }
  ]);

  function drawSilhouette(ctx, style, r) {
    ctx.beginPath();
    if (style === "hex") {
      for (let s = 0; s < 6; s += 1) {
        const a = (s / 6) * Math.PI * 2;
        const x = Math.cos(a) * (r + 3);
        const y = Math.sin(a) * (r + 3);
        if (s === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
    } else if (style === "diamond") {
      const outer = r + 5;
      const notch = r - 2;
      for (let s = 0; s < 8; s += 1) {
        const a = (s / 8) * Math.PI * 2;
        const rad = s % 2 === 0 ? outer : notch;
        const x = Math.cos(a) * rad;
        const y = Math.sin(a) * rad;
        if (s === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
    } else if (style === "rotor") {
      const lugs = 12;
      for (let s = 0; s < lugs; s += 1) {
        const a = (s / lugs) * Math.PI * 2;
        const rad = s % 3 === 0 ? r + 4.5 : r - 0.5;
        const x = Math.cos(a) * rad;
        const y = Math.sin(a) * rad;
        if (s === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
    } else {
      // twinfin: rounded core with extended side cooling fins
      ctx.arc(0, 0, r + 1.5, 0, Math.PI * 2);
    }
  }

  /**
   * Draws directional magnetic field cone and animated flux chevrons outside a pole.
   * N (+) shows outward cyan field chevrons; S (-) shows inward coral field chevrons.
   */
  function drawFluxCone(ctx, pole, isNorth, state, charge) {
    const color = isNorth ? cfg.COLORS.north : cfg.COLORS.south;
    const t = state.ambientPhase;

    ctx.save();
    ctx.translate(pole.x, pole.y);
    ctx.rotate(pole.angle);

    // Subtle directional magnetic influence fan pointing outward toward incoming orbs
    const fanR = 54 + charge * 26;
    const fanGrad = ctx.createRadialGradient(0, 0, cfg.POLE_RADIUS * 0.8, 0, 0, fanR);
    fanGrad.addColorStop(0, isNorth ? "rgba(56, 189, 248, 0.24)" : "rgba(251, 113, 133, 0.24)");
    fanGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = fanGrad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, fanR, -0.58, 0.58);
    ctx.closePath();
    ctx.fill();

    // Animated directional chevrons: outward for N, inward for S
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (let c = 0; c < 2; c += 1) {
      const cycle = (t * 1.45 + c * 0.5) % 1;
      const dist = isNorth
        ? cfg.POLE_RADIUS + 14 + cycle * 28
        : cfg.POLE_RADIUS + 42 - cycle * 28;
      const alpha = Math.sin(cycle * Math.PI) * (0.45 + charge * 0.45);
      const dir = isNorth ? 1 : -1;

      ctx.globalAlpha = Math.max(0, alpha);
      ctx.beginPath();
      ctx.moveTo(dist - dir * 5.5, -7);
      ctx.lineTo(dist + dir * 2.5, 0);
      ctx.lineTo(dist - dir * 5.5, 7);
      ctx.stroke();
    }

    ctx.restore();
  }

  /**
   * Renders all 4 distinct magnetic poles with copper coil fins, polarity glyphs,
   * P1-P4 nameplates, charge-ready LEDs, and directional flux indicators.
   */
  function drawAll(ctx, poles, state) {
    const fw = state.flywheel;
    const readyThreshold = cfg.FLYWHEEL ? cfg.FLYWHEEL.QUAD_LOCK_THRESHOLD : 0.35;

    for (let i = 0; i < poles.length; i += 1) {
      const p = poles[i];
      const def = DEFINITIONS[i] || DEFINITIONS[0];
      const coil = fw && fw.coils ? fw.coils[i] : null;
      const charge = coil ? coil.charge : 0;
      const fault = coil ? coil.fault : 0;
      const flash = coil ? coil.flash : 0;
      const isReady = charge >= readyThreshold;
      const isNorth = p.polarity > 0;
      const color = fault > 0.2 ? cfg.COLORS.danger : (isNorth ? cfg.COLORS.north : cfg.COLORS.south);
      const glow = fault > 0.2 ? "rgba(244, 63, 94, 0.55)" : (isNorth ? cfg.COLORS.northGlow : cfg.COLORS.southGlow);
      const r = cfg.POLE_RADIUS + state.flipFlash * 4 + flash * 3;

      // 1. Directional magnetic flux cone & animated N/S chevrons
      drawFluxCone(ctx, p, isNorth, state, charge);

      ctx.save();
      ctx.translate(p.x, p.y);

      // 2. Soft magnetic aura
      const aura = ctx.createRadialGradient(0, 0, r * 0.35, 0, 0, r * 2.2);
      aura.addColorStop(0, glow);
      aura.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, r * 2.2, 0, Math.PI * 2);
      ctx.fill();

      // 3. Unique industrial silhouette rotated along radial axis
      ctx.save();
      ctx.rotate(p.angle);

      // Twin-fin capacitor wings for P4
      if (def.style === "twinfin") {
        ctx.fillStyle = "#1c2c3c";
        ctx.strokeStyle = isReady ? cfg.COLORS.gold : color;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.roundRect(-10, -r - 6, 20, 9, 3);
        ctx.roundRect(-10, r - 3, 20, 9, 3);
        ctx.fill();
        ctx.stroke();
      }

      // Outer distinct metallic housing
      ctx.fillStyle = "#0e1726";
      ctx.strokeStyle = isReady ? cfg.COLORS.gold : "#5e7891";
      ctx.lineWidth = 2.6;
      drawSilhouette(ctx, def.style, r);
      ctx.fill();
      ctx.stroke();

      // Copper electromagnetic winding bars flanking the coil
      ctx.fillStyle = charge > 0.15 ? "#f59e0b" : cfg.COLORS.copper;
      ctx.fillRect(-r + 2, -5, 5, 10);
      ctx.fillRect(r - 7, -5, 5, 10);

      ctx.restore();

      // 4. Main polarity-colored coil bezel ring
      ctx.fillStyle = "#0d1624";
      ctx.strokeStyle = color;
      ctx.lineWidth = 3.8;
      ctx.beginPath();
      ctx.arc(0, 0, r - 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Inner polarity fill glow
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.2 + charge * 0.22 + flash * 0.28;
      ctx.beginPath();
      ctx.arc(0, 0, r - 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;

      // 5. High-contrast upright polarity letter (N / S)
      ctx.fillStyle = "#f8fafc";
      ctx.font = "900 18px 'Segoe UI', system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(isNorth ? "N" : "S", 0, -1);

      // Accessible secondary polarity symbol badge (+ / -) at bottom rim
      ctx.fillStyle = color;
      ctx.strokeStyle = "#081224";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(16, -15, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#06101d";
      ctx.font = "900 11px 'Segoe UI', system-ui, sans-serif";
      ctx.fillText(isNorth ? "+" : "\u2212", 16, -14.5);

      // 6. Status Beacon LED (bottom-left rim: slate idle -> color charging -> gold ready -> red fault)
      const ledColor = fault > 0.15
        ? cfg.COLORS.danger
        : (isReady ? cfg.COLORS.gold : (charge > 0.08 ? color : "#475569"));
      ctx.fillStyle = ledColor;
      ctx.shadowColor = ledColor;
      ctx.shadowBlur = isReady || fault > 0.15 ? 10 : 0;
      ctx.beginPath();
      ctx.arc(-16, 15, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;

      // 7. Distinct nameplate badge (P1 / P2 / P3 / P4) anchored toward inner strut
      const tagDist = r + 17;
      const tagX = -Math.cos(p.angle) * tagDist;
      const tagY = -Math.sin(p.angle) * tagDist;
      ctx.fillStyle = "rgba(8, 15, 26, 0.92)";
      ctx.strokeStyle = isReady ? cfg.COLORS.gold : color;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.roundRect(tagX - 13, tagY - 7.5, 26, 15, 5);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = isReady ? cfg.COLORS.gold : "#e2e8f0";
      ctx.font = "800 8.5px 'Segoe UI', system-ui, sans-serif";
      ctx.fillText(def.id, tagX, tagY + 0.5);

      ctx.restore();
    }
  }

  return {
    DEFINITIONS,
    drawAll
  };
})();
