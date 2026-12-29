window.DQ = window.DQ || {};

/**
 * Hydroelectric Turbine Environment for Dynamo Quadrupole.
 * Renders layered platforms, penstock water tunnels, industrial machinery,
 * spinning submerged turbine runner, and interactive deflector obstacles.
 */
DQ.Environment = (function createEnvironment() {
  const cfg = DQ.CONFIG;
  const cx = cfg.CENTER_X;
  const cy = cfg.CENTER_Y;

  // Penstock intake & discharge tunnels feeding the central turbine well
  const TUNNELS = Object.freeze([
    { id: "west-intake", angle: Math.PI, width: 112, innerDist: 288, length: 195, flowDir: 1, label: "INTAKE 01" },
    { id: "east-discharge", angle: 0, width: 112, innerDist: 288, length: 195, flowDir: -1, label: "OUTFLOW 02" },
    { id: "north-spillway", angle: -Math.PI / 2, width: 88, innerDist: 294, length: 145, flowDir: 1, label: "PENSTOCK N" },
    { id: "south-drain", angle: Math.PI / 2, width: 88, innerDist: 294, length: 145, flowDir: -1, label: "DRAFT S" }
  ]);

  // Concrete & steel generator maintenance platforms framing the turbine pit
  const PLATFORMS = Object.freeze([
    // Upper-left turbine control deck
    { x: 18, y: 120, w: 170, h: 112, hazardSide: "bottom", label: "DECK A-1" },
    // Upper-right auxiliary generator deck
    { x: 712, y: 120, w: 170, h: 112, hazardSide: "bottom", label: "DECK B-2" },
    // Lower-left hydraulic pump deck
    { x: 18, y: 498, w: 170, h: 112, hazardSide: "top", label: "PUMP 03" },
    // Lower-right transformer & coolant deck
    { x: 712, y: 498, w: 170, h: 112, hazardSide: "top", label: "GEN 04" }
  ]);

  // Industrial machinery props anchored onto the platforms
  const GAUGES = Object.freeze([
    { x: 64, y: 172, r: 16, phase: 0.4 },
    { x: 122, y: 172, r: 16, phase: 2.1 },
    { x: 786, y: 552, r: 16, phase: 1.3 }
  ]);

  const FANS = Object.freeze([
    { x: 800, y: 174, r: 28, speed: 3.1 },
    { x: 102, y: 554, r: 28, speed: -2.6 }
  ]);

  const BEACONS = Object.freeze([
    { x: 176, y: 132, phase: 0 },
    { x: 724, y: 132, phase: 1.6 },
    { x: 176, y: 598, phase: 3.2 },
    { x: 724, y: 598, phase: 4.8 }
  ]);

  // Multi-node hydroelectric power distribution nodes around the turbine collar
  const HYDRO_NODES = Object.freeze([
    { id: "N-01", x: 224, y: 214, r: 20, label: "NODE NW", phase: 0.0 },
    { id: "N-02", x: 676, y: 214, r: 20, label: "NODE NE", phase: 1.5 },
    { id: "N-03", x: 224, y: 516, r: 20, label: "NODE SW", phase: 3.0 },
    { id: "N-04", x: 676, y: 516, r: 20, label: "NODE SE", phase: 4.5 }
  ]);

  const NODE_LINKS = Object.freeze([
    [0, 1], [1, 3], [3, 2], [2, 0]
  ]);

  // Interactive deflector obstacles placed cleanly outside the rotating quadrupole ring
  // Ring radius = 245, pole radius = 30 -> safe outer edge = 275.
  // Pylons sit at radius ~308 on diagonals so poles rotate freely inside.
  const OBSTACLES = Object.freeze([
    { id: "baffle-nw", x: cx + Math.cos(-Math.PI * 0.72) * 314, y: cy + Math.sin(-Math.PI * 0.72) * 314, r: 19, kind: "pylon" },
    { id: "baffle-ne", x: cx + Math.cos(-Math.PI * 0.28) * 314, y: cy + Math.sin(-Math.PI * 0.28) * 314, r: 19, kind: "pylon" },
    { id: "baffle-sw", x: cx + Math.cos(Math.PI * 0.72) * 314, y: cy + Math.sin(Math.PI * 0.72) * 314, r: 19, kind: "pylon" },
    { id: "baffle-se", x: cx + Math.cos(Math.PI * 0.28) * 314, y: cy + Math.sin(Math.PI * 0.28) * 314, r: 19, kind: "pylon" }
  ]);

  /**
   * Subtle diagonal hazard striping helper for platform edges and baffles.
   */
  function drawHazardStrip(ctx, x, y, w, h) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();

    ctx.fillStyle = "#18181b";
    ctx.fillRect(x, y, w, h);

    ctx.fillStyle = cfg.COLORS.hazard;
    const stripeW = 10;
    for (let sx = x - h; sx < x + w + h; sx += stripeW * 2) {
      ctx.beginPath();
      ctx.moveTo(sx, y + h);
      ctx.lineTo(sx + stripeW, y + h);
      ctx.lineTo(sx + stripeW + h, y);
      ctx.lineTo(sx + h, y);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  /**
   * Full-viewport hydroelectric cavern backdrop (seamless on mobile, tablet, desktop).
   */
  function drawBackdrop(ctx, vp, state) {
    const { cssWidth, cssHeight, scale, offsetX, offsetY } = vp;
    const wcx = offsetX + cx * scale;
    const wcy = offsetY + cy * scale;

    // Deep slate cavern base
    const baseGrad = ctx.createRadialGradient(
      wcx, wcy, 20 * scale,
      wcx, wcy, Math.max(cssWidth, cssHeight) * 0.75
    );
    baseGrad.addColorStop(0, "#0c2b3d");
    baseGrad.addColorStop(0.5, "#081724");
    baseGrad.addColorStop(1, "#050b12");
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, cssWidth, cssHeight);

    // Concrete wall panel grid filling edge to edge
    const panelSize = Math.max(36, 72 * scale);
    const startX = ((wcx % panelSize) + panelSize) % panelSize;
    const startY = ((wcy % panelSize) + panelSize) % panelSize;

    ctx.strokeStyle = "rgba(125, 165, 198, 0.05)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = startX; x <= cssWidth; x += panelSize) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, cssHeight);
    }
    for (let y = startY; y <= cssHeight; y += panelSize) {
      ctx.moveTo(0, y);
      ctx.lineTo(cssWidth, y);
    }
    ctx.stroke();

    // Subtle structural steel diagonal truss shadows in corners
    ctx.save();
    ctx.strokeStyle = "rgba(15, 32, 48, 0.55)";
    ctx.lineWidth = Math.max(4, 9 * scale);
    ctx.beginPath();
    ctx.moveTo(0, cssHeight * 0.16);
    ctx.lineTo(cssWidth * 0.24, 0);
    ctx.moveTo(cssWidth, cssHeight * 0.16);
    ctx.lineTo(cssWidth * 0.76, 0);
    ctx.moveTo(0, cssHeight * 0.84);
    ctx.lineTo(cssWidth * 0.24, cssHeight);
    ctx.moveTo(cssWidth, cssHeight * 0.84);
    ctx.lineTo(cssWidth * 0.76, cssHeight);
    ctx.stroke();
    ctx.restore();

    // Subtle polarity-tinted ambient mist over the basin
    const mist = ctx.createRadialGradient(wcx, wcy, 10 * scale, wcx, wcy, 360 * scale);
    mist.addColorStop(0, state.polaritySign > 0 ? "rgba(56, 189, 248, 0.12)" : "rgba(251, 113, 133, 0.11)");
    mist.addColorStop(0.55, "rgba(14, 79, 104, 0.09)");
    mist.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = mist;
    ctx.fillRect(0, 0, cssWidth, cssHeight);

    // Edge vignette for depth
    const vig = ctx.createRadialGradient(
      cssWidth * 0.5, cssHeight * 0.5, Math.min(cssWidth, cssHeight) * 0.32,
      cssWidth * 0.5, cssHeight * 0.5, Math.hypot(cssWidth, cssHeight) * 0.62
    );
    vig.addColorStop(0, "rgba(0, 0, 0, 0)");
    vig.addColorStop(1, "rgba(2, 6, 12, 0.56)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, cssWidth, cssHeight);
  }

  /**
   * Draws the concrete turbine well pit, submerged water basin, and spinning runner blades.
   */
  function drawTurbineWell(ctx, state) {
    const wellOuter = 304;
    const wellInner = 282;

    ctx.save();
    // Outer concrete collar shadow
    ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
    ctx.beginPath();
    ctx.arc(cx, cy + 5, wellOuter + 8, 0, Math.PI * 2);
    ctx.fill();

    // Outer reinforced concrete bezel
    const bezelGrad = ctx.createLinearGradient(cx - wellOuter, cy - wellOuter, cx + wellOuter, cy + wellOuter);
    bezelGrad.addColorStop(0, "#33475b");
    bezelGrad.addColorStop(0.5, "#1d2a38");
    bezelGrad.addColorStop(1, "#111a24");
    ctx.fillStyle = bezelGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, wellOuter, 0, Math.PI * 2);
    ctx.fill();

    // Bolt ring around the concrete collar
    ctx.fillStyle = "#52687e";
    for (let i = 0; i < 24; i += 1) {
      const a = (i / 24) * Math.PI * 2;
      const bx = cx + Math.cos(a) * (wellOuter - 10);
      const by = cy + Math.sin(a) * (wellOuter - 10);
      ctx.beginPath();
      ctx.arc(bx, by, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Recessed pressurized water basin
    const waterGrad = ctx.createRadialGradient(cx, cy, 35, cx, cy, wellInner);
    waterGrad.addColorStop(0, "#0b4661");
    waterGrad.addColorStop(0.55, "#072e42");
    waterGrad.addColorStop(1, "#041621");
    ctx.fillStyle = waterGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, wellInner, 0, Math.PI * 2);
    ctx.fill();

    // Clip animated water & turbine machinery cleanly inside the pit
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, wellInner, 0, Math.PI * 2);
    ctx.clip();

    // Animated caustic water swirl rings
    const t = state.ambientPhase;
    ctx.strokeStyle = "rgba(125, 211, 252, 0.09)";
    ctx.lineWidth = 3;
    for (let r = 90; r <= 265; r += 42) {
      const start = t * (0.45 * (r % 2 === 0 ? 1 : -1)) + r * 0.03;
      ctx.beginPath();
      ctx.arc(cx, cy, r, start, start + Math.PI * 1.15);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, r, start + Math.PI * 1.35, start + Math.PI * 1.85);
      ctx.stroke();
    }

    // Giant submerged spinning hydroelectric turbine runner (synced to flywheel RPM!)
    const bladeCount = 8;
    const runnerAngle = state.flywheel
      ? state.flywheel.phase * 0.85
      : t * 0.9 * state.polaritySign;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(runnerAngle);

    for (let i = 0; i < bladeCount; i += 1) {
      ctx.save();
      ctx.rotate((i / bladeCount) * Math.PI * 2);

      // Shadow behind blade
      ctx.fillStyle = "rgba(2, 10, 18, 0.42)";
      ctx.beginPath();
      ctx.moveTo(28, -10);
      ctx.quadraticCurveTo(135, -52, 232, -8);
      ctx.quadraticCurveTo(148, 8, 30, 16);
      ctx.closePath();
      ctx.fill();

      // Metallic curved turbine blade
      const bladeGrad = ctx.createLinearGradient(30, -30, 230, 14);
      bladeGrad.addColorStop(0, "#2c4154");
      bladeGrad.addColorStop(0.55, "#425f78");
      bladeGrad.addColorStop(1, "#1c2d3d");
      ctx.fillStyle = bladeGrad;
      ctx.strokeStyle = "rgba(125, 211, 252, 0.16)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(28, -14);
      ctx.quadraticCurveTo(135, -58, 234, -14);
      ctx.quadraticCurveTo(150, 2, 30, 12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Subtle cavitation foam edge on leading blade curve
      ctx.strokeStyle = "rgba(186, 230, 253, 0.24)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(64, -27);
      ctx.quadraticCurveTo(145, -45, 218, -16);
      ctx.stroke();

      ctx.restore();
    }

    // Submerged stator crown ring
    ctx.strokeStyle = "rgba(148, 179, 204, 0.18)";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(0, 0, 176, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();

    // Inner pit depth rim shadow
    const innerShadow = ctx.createRadialGradient(cx, cy, wellInner - 32, cx, cy, wellInner);
    innerShadow.addColorStop(0, "rgba(0, 0, 0, 0)");
    innerShadow.addColorStop(1, "rgba(0, 0, 0, 0.58)");
    ctx.fillStyle = innerShadow;
    ctx.fillRect(cx - wellInner, cy - wellInner, wellInner * 2, wellInner * 2);

    ctx.restore();

    // Steel lip trim around the pit
    ctx.strokeStyle = "#486178";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, wellInner, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  /**
   * Draws pressurized penstock intake and outflow tunnels with animated flowing water & grates.
   */
  function drawTunnels(ctx, state) {
    const t = state.ambientPhase;

    for (let i = 0; i < TUNNELS.length; i += 1) {
      const tun = TUNNELS[i];
      const hw = tun.width / 2;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(tun.angle);

      // Tunnel exterior concrete casing
      const xStart = tun.innerDist - 12;
      const len = tun.length + 20;
      ctx.fillStyle = "rgba(0, 0, 0, 0.42)";
      ctx.fillRect(xStart, -hw - 8, len, tun.width + 20);

      const casingGrad = ctx.createLinearGradient(xStart, -hw - 10, xStart, hw + 10);
      casingGrad.addColorStop(0, "#3b4f63");
      casingGrad.addColorStop(0.5, "#223142");
      casingGrad.addColorStop(1, "#141e29");
      ctx.fillStyle = casingGrad;
      ctx.fillRect(xStart, -hw - 10, len, tun.width + 20);

      // Recessed dark water conduit channel
      const chanGrad = ctx.createLinearGradient(xStart, -hw, xStart, hw);
      chanGrad.addColorStop(0, "#051924");
      chanGrad.addColorStop(0.5, "#0d4a66");
      chanGrad.addColorStop(1, "#051924");
      ctx.fillStyle = chanGrad;
      ctx.fillRect(xStart - 2, -hw, len, tun.width);

      // Clip animated rushing water streaks inside tunnel
      ctx.save();
      ctx.beginPath();
      ctx.rect(xStart - 2, -hw, len, tun.width);
      ctx.clip();

      const streakCount = 7;
      for (let s = 0; s < streakCount; s += 1) {
        const laneY = -hw + 12 + (s / (streakCount - 1)) * (tun.width - 24);
        const speed = 95 + (s % 3) * 28;
        const travel = ((t * speed + s * 41) % (len + 60));
        const sx = tun.flowDir > 0
          ? xStart + len - travel
          : xStart - 40 + travel;

        ctx.strokeStyle = s % 2 === 0
          ? "rgba(125, 211, 252, 0.36)"
          : "rgba(186, 230, 253, 0.18)";
        ctx.lineWidth = s % 2 === 0 ? 3 : 2;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(sx, laneY);
        ctx.lineTo(sx + 34, laneY);
        ctx.stroke();
      }

      // Whitewater foam crest pouring at tunnel mouth
      const foamAlpha = 0.22 + 0.1 * Math.sin(t * 6 + i);
      const foamGrad = ctx.createLinearGradient(xStart - 2, 0, xStart + 28, 0);
      foamGrad.addColorStop(0, `rgba(186, 230, 253, ${foamAlpha})`);
      foamGrad.addColorStop(1, "rgba(186, 230, 253, 0)");
      ctx.fillStyle = foamGrad;
      ctx.fillRect(xStart - 2, -hw, 30, tun.width);

      ctx.restore();

      // Iron sluice grate bars across the tunnel mouth
      ctx.fillStyle = "#162230";
      ctx.strokeStyle = "#4c637a";
      ctx.lineWidth = 1;
      for (let g = -hw + 16; g < hw; g += 18) {
        ctx.fillRect(xStart + 26, g - 2.5, 6, 5);
      }
      ctx.fillRect(xStart + 27, -hw, 4, tun.width);

      // Arched concrete flange collar framing the tunnel entrance
      ctx.fillStyle = "#2b3d4f";
      ctx.strokeStyle = "#56708a";
      ctx.lineWidth = 1.5;
      ctx.fillRect(xStart - 2, -hw - 12, 14, tun.width + 24);
      ctx.strokeRect(xStart - 2, -hw - 12, 14, tun.width + 24);

      // Subtle directional flow chevrons painted on tunnel casing
      ctx.fillStyle = tun.flowDir > 0 ? "rgba(56, 189, 248, 0.55)" : "rgba(245, 158, 11, 0.55)";
      const arrowBase = xStart + 58;
      ctx.beginPath();
      if (tun.flowDir > 0) {
        ctx.moveTo(arrowBase - 7, -hw - 5);
        ctx.lineTo(arrowBase + 3, -hw - 9);
        ctx.lineTo(arrowBase + 3, -hw - 1);
      } else {
        ctx.moveTo(arrowBase + 7, -hw - 5);
        ctx.lineTo(arrowBase - 3, -hw - 9);
        ctx.lineTo(arrowBase - 3, -hw - 1);
      }
      ctx.closePath();
      ctx.fill();

      // Stenciled tunnel label
      ctx.fillStyle = "rgba(191, 219, 254, 0.5)";
      ctx.font = "800 8px 'Segoe UI', system-ui, sans-serif";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(tun.label, xStart + 70, -hw - 5);

      ctx.restore();
    }
  }

  /**
   * Draws concrete & grated steel maintenance platforms with hazard striping and railings.
   */
  function drawPlatforms(ctx) {
    for (let i = 0; i < PLATFORMS.length; i += 1) {
      const p = PLATFORMS[i];

      ctx.save();
      // Drop shadow onto cavern floor
      ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
      ctx.beginPath();
      ctx.roundRect(p.x + 5, p.y + 7, p.w, p.h, 8);
      ctx.fill();

      // Platform base deck
      const deckGrad = ctx.createLinearGradient(p.x, p.y, p.x, p.y + p.h);
      deckGrad.addColorStop(0, "#263647");
      deckGrad.addColorStop(1, "#16212d");
      ctx.fillStyle = deckGrad;
      ctx.strokeStyle = "#486077";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(p.x, p.y, p.w, p.h, 8);
      ctx.fill();
      ctx.stroke();

      // Steel grating lines
      ctx.strokeStyle = "rgba(148, 179, 204, 0.1)";
      ctx.lineWidth = 1;
      for (let gx = p.x + 14; gx < p.x + p.w - 8; gx += 14) {
        ctx.beginPath();
        ctx.moveTo(gx, p.y + 10);
        ctx.lineTo(gx, p.y + p.h - 10);
        ctx.stroke();
      }
      for (let gy = p.y + 14; gy < p.y + p.h - 8; gy += 14) {
        ctx.beginPath();
        ctx.moveTo(p.x + 10, gy);
        ctx.lineTo(p.x + p.w - 10, gy);
        ctx.stroke();
      }

      // Hazard stripe edge
      if (p.hazardSide === "bottom") {
        drawHazardStrip(ctx, p.x + 6, p.y + p.h - 11, p.w - 12, 7);
      } else {
        drawHazardStrip(ctx, p.x + 6, p.y + 4, p.w - 12, 7);
      }

      // Steel handrails / posts on inner edge facing the turbine
      const facingRight = p.x < cx;
      const railX = facingRight ? p.x + p.w - 3 : p.x + 3;
      ctx.strokeStyle = "#6c869e";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(railX, p.y + 12);
      ctx.lineTo(railX, p.y + p.h - 12);
      ctx.stroke();

      // Corner rivets
      ctx.fillStyle = "#7a93ab";
      const inset = 9;
      for (const rx of [p.x + inset, p.x + p.w - inset]) {
        for (const ry of [p.y + inset + (p.hazardSide === "top" ? 6 : 0), p.y + p.h - inset - (p.hazardSide === "bottom" ? 6 : 0)]) {
          ctx.beginPath();
          ctx.arc(rx, ry, 2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Stenciled deck ID
      ctx.fillStyle = "rgba(226, 232, 240, 0.42)";
      ctx.font = "800 9px 'Segoe UI', system-ui, sans-serif";
      ctx.textAlign = facingRight ? "left" : "right";
      ctx.textBaseline = "middle";
      const labelY = p.hazardSide === "bottom" ? p.y + 18 : p.y + p.h - 18;
      ctx.fillText(p.label, facingRight ? p.x + 14 : p.x + p.w - 14, labelY);

      ctx.restore();
    }
  }

  /**
   * Draws copper busbars, pressure conduits, cooling fans, analog gauges, and amber beacons.
   */
  function drawMachinery(ctx, state) {
    const t = state.ambientPhase;

    ctx.save();
    // Copper & steel conduit pipes bridging platforms toward the turbine collar
    const pipePairs = [
      { x1: 188, y1: 196, x2: 266, y2: 222 },
      { x1: 712, y1: 196, x2: 634, y2: 222 },
      { x1: 188, y1: 534, x2: 266, y2: 508 },
      { x1: 712, y1: 534, x2: 634, y2: 508 }
    ];
    for (let i = 0; i < pipePairs.length; i += 1) {
      const pp = pipePairs[i];
      // Pipe shadow
      ctx.strokeStyle = "rgba(0, 0, 0, 0.4)";
      ctx.lineWidth = 11;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(pp.x1, pp.y1 + 3);
      ctx.lineTo(pp.x2, pp.y2 + 3);
      ctx.stroke();

      // Main metallic pipe
      ctx.strokeStyle = i % 2 === 0 ? cfg.COLORS.copper : "#566e85";
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(pp.x1, pp.y1);
      ctx.lineTo(pp.x2, pp.y2);
      ctx.stroke();

      // Top specular highlight
      ctx.strokeStyle = "rgba(255, 255, 255, 0.25)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(pp.x1, pp.y1 - 2);
      ctx.lineTo(pp.x2, pp.y2 - 2);
      ctx.stroke();
    }

    // Auxiliary cooling exhaust fans
    for (let i = 0; i < FANS.length; i += 1) {
      const f = FANS[i];
      ctx.save();
      ctx.translate(f.x, f.y);

      ctx.fillStyle = "#0e1824";
      ctx.strokeStyle = "#4c637a";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, f.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Spinning fan blades
      ctx.save();
      ctx.rotate(t * f.speed);
      ctx.fillStyle = "#526c84";
      for (let b = 0; b < 5; b += 1) {
        ctx.rotate((Math.PI * 2) / 5);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(f.r * 0.65, -7, f.r - 5, 0);
        ctx.quadraticCurveTo(f.r * 0.55, 9, 0, 0);
        ctx.fill();
      }
      ctx.restore();

      // Fan center hub
      ctx.fillStyle = "#1e2e40";
      ctx.strokeStyle = "#8aa3ba";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Analog pressure gauges with twitching needles
    for (let i = 0; i < GAUGES.length; i += 1) {
      const g = GAUGES[i];
      ctx.save();
      ctx.translate(g.x, g.y);

      ctx.fillStyle = "#0f1926";
      ctx.strokeStyle = "#6c849c";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, g.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Dial redline arc
      ctx.strokeStyle = "rgba(244, 63, 94, 0.7)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, g.r - 4, -Math.PI * 0.15, Math.PI * 0.25);
      ctx.stroke();

      // Oscillating pressure needle
      const needleAngle = -Math.PI * 0.8 + (0.55 + 0.35 * Math.sin(t * 2.2 + g.phase)) * Math.PI * 1.1;
      ctx.strokeStyle = "#f8fafc";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(needleAngle) * (g.r - 4), Math.sin(needleAngle) * (g.r - 4));
      ctx.stroke();

      ctx.fillStyle = cfg.COLORS.hazard;
      ctx.beginPath();
      ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Pulsing amber industrial warning beacons
    for (let i = 0; i < BEACONS.length; i += 1) {
      const b = BEACONS[i];
      const glow = 0.45 + 0.55 * Math.max(0, Math.sin(t * 3.4 + b.phase));

      const halo = ctx.createRadialGradient(b.x, b.y, 1, b.x, b.y, 18);
      halo.addColorStop(0, `rgba(245, 158, 11, ${glow * 0.75})`);
      halo.addColorStop(1, "rgba(245, 158, 11, 0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(b.x, b.y, 18, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = glow > 0.7 ? "#fde68a" : "#b45309";
      ctx.beginPath();
      ctx.arc(b.x, b.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Small transformer coil block on bottom-right deck
    ctx.fillStyle = "#192634";
    ctx.strokeStyle = "#486077";
    ctx.lineWidth = 1.5;
    ctx.fillRect(822, 522, 42, 60);
    ctx.strokeRect(822, 522, 42, 60);
    ctx.fillStyle = cfg.COLORS.copper;
    for (let fy = 530; fy <= 570; fy += 10) {
      ctx.fillRect(826, fy, 34, 4);
    }

    ctx.restore();
  }

  /**
   * Draws the multi-node hydroelectric power grid: interconnected nodes,
   * animated busbar energy pulses, micro-impellers, and live load rings.
   */
  function drawHydroNodes(ctx, state) {
    const t = state.ambientPhase;
    const fw = state.flywheel;
    const rpmNorm = DQ.Flywheel && fw ? DQ.Flywheel.getNormalizedRpm(fw) : 0.3;
    const linkColor = state.polaritySign > 0 ? cfg.COLORS.north : cfg.COLORS.south;

    ctx.save();

    // 1. Inter-node high-voltage busbars with traveling energy packets
    for (let i = 0; i < NODE_LINKS.length; i += 1) {
      const [ia, ib] = NODE_LINKS[i];
      const a = HYDRO_NODES[ia];
      const b = HYDRO_NODES[ib];

      ctx.strokeStyle = "rgba(56, 189, 248, 0.16)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();

      // Traveling energy packet along each busbar
      const frac = (t * (0.35 + rpmNorm * 0.7) + i * 0.25) % 1;
      const px = a.x + (b.x - a.x) * frac;
      const py = a.y + (b.y - a.y) * frac;
      ctx.fillStyle = linkColor;
      ctx.shadowColor = linkColor;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(px, py, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }

    // 2. Render each hydroelectric node housing
    for (let i = 0; i < HYDRO_NODES.length; i += 1) {
      const n = HYDRO_NODES[i];
      const coil = fw && fw.coils ? fw.coils[i] : null;
      const load = coil ? Math.max(0.18, coil.charge) : (0.25 + 0.25 * Math.sin(t * 2 + n.phase));

      ctx.save();
      ctx.translate(n.x, n.y);

      // Node base housing
      ctx.fillStyle = "#101b28";
      ctx.strokeStyle = "#4c6680";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, n.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Live load arc
      ctx.strokeStyle = load >= 0.45 ? cfg.COLORS.gold : linkColor;
      ctx.lineWidth = 3;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(0, 0, n.r - 4, -Math.PI / 2, -Math.PI / 2 + load * Math.PI * 2);
      ctx.stroke();

      // Spinning micro-impeller inside node
      ctx.save();
      ctx.rotate(t * (2.2 + rpmNorm * 4.5) * (i % 2 === 0 ? 1 : -1));
      ctx.strokeStyle = "#8aa6c1";
      ctx.lineWidth = 1.8;
      for (let b = 0; b < 3; b += 1) {
        ctx.rotate((Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(n.r - 8, 0);
        ctx.stroke();
      }
      ctx.restore();

      // Center core LED
      ctx.fillStyle = load >= 0.45 ? cfg.COLORS.gold : linkColor;
      ctx.beginPath();
      ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
      ctx.fill();

      // Node ID tag
      ctx.fillStyle = "rgba(226, 232, 240, 0.72)";
      ctx.font = "800 7.5px 'Segoe UI', system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(n.id, 0, n.r + 9);

      ctx.restore();
    }

    ctx.restore();
  }

  /**
   * Draws interactive industrial deflector pylon obstacles anchored on the outer turbine rim.
   */
  function drawObstacles(ctx, state) {
    for (let i = 0; i < OBSTACLES.length; i += 1) {
      const o = OBSTACLES[i];
      const active = !(DQ.Levels && state && state.level && !DQ.Levels.isObstacleActive(state.level, o.id));
      const pulse = 0.5 + 0.5 * Math.sin(state.ambientPhase * 4 + i * 1.4);

      ctx.save();
      ctx.translate(o.x, o.y);

      if (!active) {
        // Recessed inactive pylon socket during Guided Level 1
        ctx.fillStyle = "rgba(10, 19, 30, 0.55)";
        ctx.strokeStyle = "rgba(100, 126, 152, 0.25)";
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(0, 0, o.r - 1, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
        continue;
      }

      // Ground shadow
      ctx.fillStyle = "rgba(0, 0, 0, 0.48)";
      ctx.beginPath();
      ctx.arc(2, 4, o.r + 3, 0, Math.PI * 2);
      ctx.fill();

      // Octagonal hazard bumper housing
      ctx.fillStyle = "#1d2c3b";
      ctx.strokeStyle = cfg.COLORS.hazard;
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let s = 0; s < 8; s += 1) {
        const a = (s / 8) * Math.PI * 2 + Math.PI / 8;
        const px = Math.cos(a) * o.r;
        const py = Math.sin(a) * o.r;
        if (s === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Brushed inner steel cap
      ctx.fillStyle = "#33475b";
      ctx.beginPath();
      ctx.arc(0, 0, o.r * 0.62, 0, Math.PI * 2);
      ctx.fill();

      // Glowing amber deflector status core
      ctx.fillStyle = pulse > 0.6 ? "#fde68a" : cfg.COLORS.hazard;
      ctx.shadowColor = cfg.COLORS.hazard;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  /**
   * Resolves elastic bounce collisions between an orb and environmental deflector obstacles.
   * Returns an impact info object if a collision occurred, or null otherwise.
   */
  function resolveObstacleCollisions(orb) {
    for (let i = 0; i < OBSTACLES.length; i += 1) {
      const o = OBSTACLES[i];
      const dx = orb.x - o.x;
      const dy = orb.y - o.y;
      const minDist = orb.radius + o.r;
      const distSq = dx * dx + dy * dy;

      if (distSq > 0.0001 && distSq < minDist * minDist) {
        const dist = Math.sqrt(distSq);
        const nx = dx / dist;
        const ny = dy / dist;

        // Push orb cleanly outside the pylon
        orb.x = o.x + nx * (minDist + 0.5);
        orb.y = o.y + ny * (minDist + 0.5);

        // Reflect velocity across the surface normal
        const dot = orb.vx * nx + orb.vy * ny;
        if (dot < 0) {
          orb.vx = (orb.vx - 2 * dot * nx) * 1.02;
          orb.vy = (orb.vy - 2 * dot * ny) * 1.02;
        }
        return { x: o.x + nx * o.r, y: o.y + ny * o.r, obstacle: o };
      }
    }
    return null;
  }

  return {
    TUNNELS,
    PLATFORMS,
    OBSTACLES,
    HYDRO_NODES,
    drawBackdrop,
    drawTunnels,
    drawTurbineWell,
    drawPlatforms,
    drawMachinery,
    drawHydroNodes,
    drawObstacles,
    resolveObstacleCollisions
  };
})();
