window.DQ = window.DQ || {};

/**
 * Winding Conduit Tube & Drifting 3D Icosahedrons ("icos").
 * Builds a smooth arc-length-parameterized S-curve glass/copper tube across the
 * hydroelectric turbine chamber and simulates tumbling 3D icosahedron energy crystals
 * drifting through the pressurized stream.
 */
DQ.WindingTube = (function createWindingTubeModule() {
  const cfg = DQ.CONFIG;

  // --- Exact 3D Icosahedron geometry (golden ratio vertices, 20 triangular faces) ---
  const PHI = (1 + Math.sqrt(5)) / 2;
  const RAW_VERTS = [
    [-1, PHI, 0], [1, PHI, 0], [-1, -PHI, 0], [1, -PHI, 0],
    [0, -1, PHI], [0, 1, PHI], [0, -1, -PHI], [0, 1, -PHI],
    [PHI, 0, -1], [PHI, 0, 1], [-PHI, 0, -1], [-PHI, 0, 1]
  ];
  const VERTS = RAW_VERTS.map(([x, y, z]) => {
    const len = Math.hypot(x, y, z);
    return { x: x / len, y: y / len, z: z / len };
  });
  const FACES = [
    [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
    [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
    [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]
  ];

  // --- Winding S-curve control points across the hydroelectric chamber ---
  const CONTROL_POINTS = [
    { x: -36, y: 530 },
    { x: 118, y: 472 },
    { x: 158, y: 266 },
    { x: 300, y: 122 },
    { x: 475, y: 98 },
    { x: 642, y: 162 },
    { x: 742, y: 318 },
    { x: 752, y: 492 },
    { x: 936, y: 562 }
  ];

  const TUBE_RADIUS = 23;
  const SAMPLES = buildArcLengthSamples(CONTROL_POINTS, 180);
  const TOTAL_LENGTH = SAMPLES[SAMPLES.length - 1].s;

  function catmullRom(p0, p1, p2, p3, t) {
    const t2 = t * t;
    const t3 = t2 * t;
    return {
      x: 0.5 * (
        (2 * p1.x) +
        (-p0.x + p2.x) * t +
        (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
        (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3
      ),
      y: 0.5 * (
        (2 * p1.y) +
        (-p0.y + p2.y) * t +
        (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
        (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3
      )
    };
  }

  function buildArcLengthSamples(pts, totalSteps) {
    const segCount = pts.length - 1;
    const out = [];
    let dist = 0;
    let prev = null;

    for (let i = 0; i <= totalSteps; i += 1) {
      const u = (i / totalSteps) * segCount;
      const seg = Math.min(segCount - 1, Math.floor(u));
      const localT = u - seg;

      const p0 = pts[Math.max(0, seg - 1)];
      const p1 = pts[seg];
      const p2 = pts[Math.min(segCount, seg + 1)];
      const p3 = pts[Math.min(segCount, seg + 2)];
      const pos = catmullRom(p0, p1, p2, p3, localT);

      if (prev) dist += Math.hypot(pos.x - prev.x, pos.y - prev.y);
      out.push({ x: pos.x, y: pos.y, s: dist, nx: 0, ny: -1, tx: 1, ty: 0 });
      prev = pos;
    }

    // Compute smooth unit tangent and normal vectors
    for (let i = 0; i < out.length; i += 1) {
      const a = out[Math.max(0, i - 1)];
      const b = out[Math.min(out.length - 1, i + 1)];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      out[i].tx = dx / len;
      out[i].ty = dy / len;
      out[i].nx = -dy / len;
      out[i].ny = dx / len;
    }

    return out;
  }

  /**
   * Samples world position, tangent, and normal at normalized distance u in [0, 1].
   */
  function sampleAt(u) {
    const clamped = Math.max(0, Math.min(1, u));
    const targetS = clamped * TOTAL_LENGTH;

    // Binary search for segment
    let lo = 0;
    let hi = SAMPLES.length - 1;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (SAMPLES[mid].s < targetS) lo = mid;
      else hi = mid;
    }

    const a = SAMPLES[lo];
    const b = SAMPLES[hi];
    const span = b.s - a.s || 1;
    const f = (targetS - a.s) / span;

    return {
      x: a.x + (b.x - a.x) * f,
      y: a.y + (b.y - a.y) * f,
      tx: a.tx + (b.tx - a.tx) * f,
      ty: a.ty + (b.ty - a.ty) * f,
      nx: a.nx + (b.nx - a.nx) * f,
      ny: a.ny + (b.ny - a.ny) * f
    };
  }

  function makeIco(u) {
    const roll = Math.random();
    const kind = roll < 0.14 ? "gold" : (roll < 0.57 ? "north" : "south");
    return {
      u: typeof u === "number" ? u : 0,
      speed: 0.055 + Math.random() * 0.028, // fraction of tube / sec
      driftPhase: Math.random() * Math.PI * 2,
      driftAmp: 5 + Math.random() * 5,
      size: kind === "gold" ? 13 : 10 + Math.random() * 2.5,
      rotX: Math.random() * Math.PI * 2,
      rotY: Math.random() * Math.PI * 2,
      rotZ: Math.random() * Math.PI * 2,
      spinX: (Math.random() - 0.5) * 1.9 + 0.6,
      spinY: (Math.random() - 0.5) * 2.1 + 0.8,
      spinZ: (Math.random() - 0.5) * 1.1,
      kind, // "north" (+1) | "south" (-1) | "gold" (bonus)
      polarity: kind === "south" ? -1 : (kind === "north" ? 1 : 0),
      mode: "tube", // "tube" (drifting inside conduit) | "guided" (pulled free & steered by P1-P4)
      vx: 0,
      vy: 0,
      ageGuided: 0,
      harvested: false,
      lockGlow: 0,
      activeLinks: [], // [{ x, y, type: "pull" | "push", strength, color }]
      x: 0,
      y: 0
    };
  }

  function create() {
    // Seed 6 evenly spaced drifting icos so the winding tube is alive from frame 1
    const icos = [];
    for (let i = 0; i < 6; i += 1) {
      icos.push(makeIco((i + 0.35) / 6));
    }
    return {
      icos,
      spawnTimer: 1.5,
      flowOffset: 0
    };
  }

  function getIcoColor(ico) {
    if (ico.kind === "gold") return cfg.COLORS.gold;
    return ico.kind === "north" ? cfg.COLORS.north : cfg.COLORS.south;
  }

  /**
   * Advances drifting icos through the winding tube, lets the 4 magnetic poles
   * capture/pull/push them freely across the arena, and returns scoring events.
   */
  function update(tubeState, gameState, poles, dt) {
    if (!tubeState) return [];
    const guideCfg = cfg.ICO_GUIDE || {
      CAPTURE_RANGE: 138,
      FORCE_RANGE: 205,
      ATTRACT_FORCE: 340,
      REPEL_FORCE: 290,
      CORE_PULL: 95,
      DAMPING: 1.85,
      MAX_SPEED: 290
    };
    const rpmNorm = DQ.Flywheel && gameState.flywheel
      ? DQ.Flywheel.getNormalizedRpm(gameState.flywheel)
      : 0.25;
    const speedBoost = 1 + rpmNorm * 0.85;
    const fieldBoost = 1 + rpmNorm * 0.65;
    tubeState.flowOffset += dt * (45 + rpmNorm * 110);

    const events = [];

    for (let i = tubeState.icos.length - 1; i >= 0; i -= 1) {
      const ico = tubeState.icos[i];
      ico.driftPhase += dt * 2.4;
      ico.rotX += ico.spinX * dt;
      ico.rotY += ico.spinY * dt;
      ico.rotZ += ico.spinZ * dt;
      ico.activeLinks = [];

      // --- MODE A: Drifting inside the winding conduit tube ---
      if (ico.mode === "tube") {
        ico.u += ico.speed * speedBoost * dt;
        const sp = sampleAt(ico.u);
        const lat = Math.sin(ico.driftPhase) * ico.driftAmp;
        ico.x = sp.x + sp.nx * lat;
        ico.y = sp.y + sp.ny * lat;

        // Check if any matching magnetic pole is close enough to pull it free & steer it!
        let pullPole = null;
        let closestDist = Infinity;
        if (gameState.mode === DQ.MODES.PLAYING && poles) {
          for (let p = 0; p < poles.length; p += 1) {
            const pole = poles[p];
            const d = Math.hypot(ico.x - pole.x, ico.y - pole.y);
            const matches = ico.polarity === 0 || ico.polarity === pole.polarity;
            if (matches && d <= guideCfg.CAPTURE_RANGE && d < closestDist) {
              closestDist = d;
              pullPole = pole;
            }
          }
        }

        if (pullPole) {
          ico.lockGlow = Math.min(1, ico.lockGlow + dt * 6);
          const dx = pullPole.x - ico.x;
          const dy = pullPole.y - ico.y;
          const dist = Math.hypot(dx, dy) || 1;
          ico.activeLinks.push({
            x: pullPole.x,
            y: pullPole.y,
            type: "pull",
            strength: Math.max(0.25, 1 - dist / guideCfg.CAPTURE_RANGE),
            color: getIcoColor(ico)
          });

          // Release ico from the winding tube into full 4-pole magnetic steering!
          if (closestDist <= guideCfg.CAPTURE_RANGE * 0.88) {
            ico.mode = "guided";
            ico.ageGuided = 0;
            ico.vx = (dx / dist) * 90 + sp.tx * 28;
            ico.vy = (dy / dist) * 90 + sp.ty * 28;
            ico.spinX *= 1.6;
            ico.spinY *= 1.6;
            events.push({
              type: "release",
              x: ico.x,
              y: ico.y,
              poleX: pullPole.x,
              poleY: pullPole.y,
              poleIndex: pullPole.index,
              kind: ico.kind,
              color: getIcoColor(ico)
            });
          }
        } else {
          ico.lockGlow = Math.max(0, ico.lockGlow - dt * 3.5);
        }

        if (ico.u >= 1.02) {
          tubeState.icos.splice(i, 1);
        }
        continue;
      }

      // --- MODE B: Freed & actively steered by ALL FOUR magnetic poles (P1 - P4) ---
      ico.ageGuided += dt;
      ico.lockGlow = Math.min(1, ico.lockGlow + dt * 4);

      if (poles) {
        for (let p = 0; p < poles.length; p += 1) {
          const pole = poles[p];
          const dx = pole.x - ico.x;
          const dy = pole.y - ico.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 1 || dist > guideCfg.FORCE_RANGE) continue;

          const falloff = 1 - dist / guideCfg.FORCE_RANGE;
          const matches = ico.polarity === 0 || ico.polarity === pole.polarity;
          const force = (matches ? guideCfg.ATTRACT_FORCE : -guideCfg.REPEL_FORCE) * fieldBoost * falloff;
          ico.vx += (dx / dist) * force * dt;
          ico.vy += (dy / dist) * force * dt;

          // Tangential Lorentz swirl for curved orbital ion-routing
          if (ico.polarity !== 0) {
            const swirl = pole.polarity * ico.polarity * 95 * (0.35 + rpmNorm) * falloff;
            ico.vx += (-dy / dist) * swirl * dt;
            ico.vy += (dx / dist) * swirl * dt;
          }

          ico.activeLinks.push({
            x: pole.x,
            y: pole.y,
            type: matches ? "pull" : "push",
            strength: falloff,
            color: matches ? getIcoColor(ico) : cfg.COLORS.danger
          });
        }
      }

      // Gentle pull toward the Dynamo Core so players can guide icons cleanly into the center
      const dcx = cfg.CENTER_X - ico.x;
      const dcy = cfg.CENTER_Y - ico.y;
      const dcDist = Math.hypot(dcx, dcy) || 1;
      ico.vx += (dcx / dcDist) * guideCfg.CORE_PULL * dt;
      ico.vy += (dcy / dcDist) * guideCfg.CORE_PULL * dt;

      // Apply periodic wind gusts to lightweight free-flying icons
      if (DQ.Wind && gameState.wind) {
        const windForce = cfg.WIND ? cfg.WIND.FORCE_ICO : 125;
        DQ.Wind.applyToBody(gameState.wind, ico, windForce, dt);
      }

      // Fluid damping & speed clamp
      const drag = Math.exp(-guideCfg.DAMPING * dt);
      ico.vx *= drag;
      ico.vy *= drag;
      const spd = Math.hypot(ico.vx, ico.vy);
      if (spd > guideCfg.MAX_SPEED) {
        const ratio = guideCfg.MAX_SPEED / spd;
        ico.vx *= ratio;
        ico.vy *= ratio;
      }

      const prevX = ico.x;
      const prevY = ico.y;
      ico.x += ico.vx * dt;
      ico.y += ico.vy * dt;

      // Exact anti-tunneling collision detection against obstacles & rounded-rect platforms
      if (DQ.Collision && typeof DQ.Collision.resolveEnvironment === "function") {
        const body = { x: ico.x, y: ico.y, vx: ico.vx, vy: ico.vy, radius: ico.size };
        const hits = DQ.Collision.resolveEnvironment(body, prevX, prevY, 0.96, gameState.level);
        if (hits.length > 0) {
          ico.x = body.x;
          ico.y = body.y;
          ico.vx = body.vx;
          ico.vy = body.vy;
          for (let h = 0; h < hits.length; h += 1) {
            events.push({
              type: hits[h].target === "platform" ? "platform" : "bounce",
              x: hits[h].x,
              y: hits[h].y,
              kind: ico.kind,
              color: hits[h].target === "platform" ? "#94b0c9" : cfg.COLORS.hazard
            });
          }
        }
      } else if (DQ.Environment && typeof DQ.Environment.resolveObstacleCollisions === "function") {
        const tempOrb = { x: ico.x, y: ico.y, vx: ico.vx, vy: ico.vy, radius: ico.size };
        const hitObs = DQ.Environment.resolveObstacleCollisions(tempOrb);
        if (hitObs) {
          ico.x = tempOrb.x;
          ico.y = tempOrb.y;
          ico.vx = tempOrb.vx;
          ico.vy = tempOrb.vy;
          events.push({
            type: "bounce",
            x: hitObs.x,
            y: hitObs.y,
            kind: ico.kind,
            color: cfg.COLORS.hazard
          });
        }
      }

      if (ico.gateCooldown > 0) ico.gateCooldown = Math.max(0, ico.gateCooldown - dt);
      if (DQ.Hazards && gameState.hazards) {
        const hBody = { x: ico.x, y: ico.y, vx: ico.vx, vy: ico.vy, radius: ico.size, polarity: ico.polarity, gateCooldown: ico.gateCooldown || 0 };
        const hHits = DQ.Hazards.resolveCollisions(gameState.hazards, gameState, hBody, prevX, prevY);
        if (hHits.length > 0) {
          ico.x = hBody.x;
          ico.y = hBody.y;
          ico.vx = hBody.vx;
          ico.vy = hBody.vy;
          ico.polarity = hBody.polarity;
          if (ico.kind !== "gold") ico.kind = ico.polarity > 0 ? "north" : "south";
          ico.gateCooldown = hBody.gateCooldown;
          events.push({
            type: "bounce",
            x: hHits[0].x,
            y: hHits[0].y,
            kind: ico.kind,
            color: cfg.COLORS.danger
          });
        }
      }

      // Accurate player (VOLT-4) <-> guided icon collision & channel/shield bounce
      if (gameState.mode === DQ.MODES.PLAYING && DQ.Player && gameState.player && DQ.Collision) {
        const pCol = DQ.Player.getCollider(gameState.player);
        const pHit = DQ.Collision.circleVsCircle(ico.x, ico.y, ico.size, pCol.x, pCol.y, pCol.radius);
        if (pHit) {
          const push = pHit.depth + 1.5;
          ico.x += pHit.nx * push;
          ico.y += pHit.ny * push;
          const matchesPlayer = ico.polarity === 0 || ico.polarity === gameState.polaritySign;
          if (matchesPlayer) {
            // Matching VOLT-4 redirects the icon sharply inward toward the Dynamo Core!
            const toCoreX = cfg.CENTER_X - ico.x;
            const toCoreY = cfg.CENTER_Y - ico.y;
            const tcLen = Math.hypot(toCoreX, toCoreY) || 1;
            const boost = 235;
            ico.vx = (toCoreX / tcLen) * boost;
            ico.vy = (toCoreY / tcLen) * boost;
            if (!ico.playerPassCooldown || ico.playerPassCooldown <= 0) {
              ico.playerPassCooldown = 0.45;
              events.push({
                type: "playerPass",
                x: pHit.x,
                y: pHit.y,
                kind: ico.kind,
                color: getIcoColor(ico)
              });
            }
          } else {
            // Mismatched shield deflects icon elastically away
            const body = { x: ico.x, y: ico.y, vx: ico.vx, vy: ico.vy, radius: ico.size };
            DQ.Collision.resolveStatic(body, { ...pHit, depth: 0 }, 1.05, 165);
            ico.vx = body.vx;
            ico.vy = body.vy;
            events.push({
              type: "playerBounce",
              x: pHit.x,
              y: pHit.y,
              kind: ico.kind,
              color: cfg.COLORS.danger
            });
          }
        }
      }
      if (ico.playerPassCooldown > 0) ico.playerPassCooldown = Math.max(0, ico.playerPassCooldown - dt);

      // Check Dynamo Core entry (highest reward for guiding an icon all the way in!)
      const centerDist = Math.hypot(ico.x - cfg.CENTER_X, ico.y - cfg.CENTER_Y);
      if (centerDist <= cfg.CORE_RADIUS + ico.size) {
        events.push({
          type: "core",
          x: ico.x,
          y: ico.y,
          poleIndex: -1,
          kind: ico.kind,
          color: cfg.COLORS.gold
        });
        tubeState.icos.splice(i, 1);
        continue;
      }

      // Check collision with the 4 magnetic poles
      let consumed = false;
      if (poles) {
        for (let p = 0; p < poles.length; p += 1) {
          const pole = poles[p];
          const dx = ico.x - pole.x;
          const dy = ico.y - pole.y;
          const dist = Math.hypot(dx, dy);
          if (dist <= cfg.POLE_RADIUS + ico.size) {
            const matches = ico.polarity === 0 || ico.polarity === pole.polarity;
            if (matches) {
              events.push({
                type: "pole",
                x: ico.x,
                y: ico.y,
                poleX: pole.x,
                poleY: pole.y,
                poleIndex: pole.index,
                kind: ico.kind,
                color: getIcoColor(ico)
              });
              tubeState.icos.splice(i, 1);
              consumed = true;
              break;
            }
            // Mismatched pole repels/ricochets cleanly so players can flip & steer creatively!
            const nx = dx / (dist || 1);
            const ny = dy / (dist || 1);
            ico.x = pole.x + nx * (cfg.POLE_RADIUS + ico.size + 2);
            ico.y = pole.y + ny * (cfg.POLE_RADIUS + ico.size + 2);
            ico.vx = nx * 195;
            ico.vy = ny * 195;
            events.push({
              type: "repel",
              x: pole.x + nx * cfg.POLE_RADIUS,
              y: pole.y + ny * cfg.POLE_RADIUS,
              poleIndex: pole.index,
              kind: ico.kind,
              color: cfg.COLORS.danger
            });
          }
        }
      }
      if (consumed) continue;

      // Remove guided icos if pushed well outside the turbine chamber or expired
      if (centerDist > cfg.SPAWN_RADIUS + 140 || ico.ageGuided > 14) {
        tubeState.icos.splice(i, 1);
      }
    }

    // Accurate mutual icon-vs-icon elastic collisions among free-flying guided icons
    if (DQ.Collision && typeof DQ.Collision.resolveDynamicPair === "function") {
      for (let i = 0; i < tubeState.icos.length; i += 1) {
        const a = tubeState.icos[i];
        if (a.mode !== "guided") continue;
        for (let j = i + 1; j < tubeState.icos.length; j += 1) {
          const b = tubeState.icos[j];
          if (b.mode !== "guided") continue;
          const bodyA = { x: a.x, y: a.y, vx: a.vx, vy: a.vy, radius: a.size };
          const bodyB = { x: b.x, y: b.y, vx: b.vx, vy: b.vy, radius: b.size };
          const contact = DQ.Collision.resolveDynamicPair(bodyA, bodyB, 0.9);
          if (contact) {
            a.x = bodyA.x; a.y = bodyA.y; a.vx = bodyA.vx; a.vy = bodyA.vy;
            b.x = bodyB.x; b.y = bodyB.y; b.vx = bodyB.vx; b.vy = bodyB.vy;
          }
        }
      }
    }

    // Keep a steady stream of drifting icos moving through the tube
    tubeState.spawnTimer -= dt * speedBoost;
    if (tubeState.spawnTimer <= 0 && tubeState.icos.length < 8) {
      tubeState.icos.push(makeIco(0));
      tubeState.spawnTimer = 1.65 + Math.random() * 1.1;
    }

    return events;
  }

  /**
   * Projects and draws a rotating 3D faceted icosahedron with depth-sorted shading & wireframe edges.
   */
  function drawIcosahedron(ctx, x, y, radius, rotX, rotY, rotZ, color, lockGlow) {
    const cx = Math.cos(rotX), sx = Math.sin(rotX);
    const cy = Math.cos(rotY), sy = Math.sin(rotY);
    const cz = Math.cos(rotZ), sz = Math.sin(rotZ);

    // Rotate all 12 vertices
    const transformed = VERTS.map((v) => {
      // Rotate X
      let y1 = v.y * cx - v.z * sx;
      let z1 = v.y * sx + v.z * cx;
      let x1 = v.x;
      // Rotate Y
      let x2 = x1 * cy + z1 * sy;
      let z2 = -x1 * sy + z1 * cy;
      // Rotate Z
      let x3 = x2 * cz - y1 * sz;
      let y3 = x2 * sz + y1 * cz;
      // Mild perspective projection
      const persp = 2.8 / (2.8 - z2 * 0.45);
      return { x: x + x3 * radius * persp, y: y + y3 * radius * persp, z: z2 };
    });

    // Collect front-facing triangles and sort back-to-front
    const facesToDraw = [];
    for (let i = 0; i < FACES.length; i += 1) {
      const [ia, ib, ic] = FACES[i];
      const a = transformed[ia];
      const b = transformed[ib];
      const c = transformed[ic];
      // 2D cross product for simple back-face culling
      const cross = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
      if (cross > 0) continue;
      const avgZ = (a.z + b.z + c.z) / 3;
      facesToDraw.push({ a, b, c, avgZ });
    }
    facesToDraw.sort((f1, f2) => f1.avgZ - f2.avgZ);

    ctx.save();
    // Subtle outer crystal halo
    ctx.shadowColor = color;
    ctx.shadowBlur = 12 + lockGlow * 12;

    if (lockGlow > 0.08) {
      ctx.strokeStyle = cfg.COLORS.gold;
      ctx.globalAlpha = lockGlow * 0.8;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, radius + 7 + (1 - lockGlow) * 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    for (let i = 0; i < facesToDraw.length; i += 1) {
      const f = facesToDraw[i];
      const shade = Math.max(0.18, Math.min(0.82, 0.48 + f.avgZ * 0.36));

      ctx.beginPath();
      ctx.moveTo(f.a.x, f.a.y);
      ctx.lineTo(f.b.x, f.b.y);
      ctx.lineTo(f.c.x, f.c.y);
      ctx.closePath();

      ctx.fillStyle = color;
      ctx.globalAlpha = shade * 0.58;
      ctx.fill();

      ctx.strokeStyle = "#f8fafc";
      ctx.globalAlpha = 0.48 + shade * 0.45;
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }

    ctx.restore();
  }

  function strokeCenterline(ctx) {
    ctx.beginPath();
    ctx.moveTo(SAMPLES[0].x, SAMPLES[0].y);
    for (let i = 1; i < SAMPLES.length; i += 1) {
      ctx.lineTo(SAMPLES[i].x, SAMPLES[i].y);
    }
  }

  /**
   * Draws the translucent winding tube backdrop, pressurized stream, drifting icos,
   * glossy glass reflection, and copper flange collars.
   */
  function draw(ctx, tubeState) {
    if (!tubeState) return;

    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // 1. Soft cast shadow below the winding tube
    ctx.save();
    ctx.translate(0, 6);
    strokeCenterline(ctx);
    ctx.strokeStyle = "rgba(0, 0, 0, 0.36)";
    ctx.lineWidth = TUBE_RADIUS * 2 + 6;
    ctx.stroke();
    ctx.restore();

    // 2. Outer metallic/concrete conduit casing
    strokeCenterline(ctx);
    ctx.strokeStyle = "rgba(38, 56, 75, 0.72)";
    ctx.lineWidth = TUBE_RADIUS * 2 + 4;
    ctx.stroke();

    // 3. Dark pressurized inner fluid channel
    strokeCenterline(ctx);
    ctx.strokeStyle = "rgba(6, 30, 44, 0.88)";
    ctx.lineWidth = TUBE_RADIUS * 2 - 4;
    ctx.stroke();

    // 4. Animated flowing current dashes inside the tube
    ctx.save();
    strokeCenterline(ctx);
    ctx.strokeStyle = "rgba(125, 211, 252, 0.22)";
    ctx.lineWidth = TUBE_RADIUS * 0.6;
    ctx.setLineDash([18, 34]);
    ctx.lineDashOffset = -tubeState.flowOffset;
    ctx.stroke();

    ctx.strokeStyle = "rgba(186, 230, 253, 0.14)";
    ctx.lineWidth = 4;
    ctx.setLineDash([12, 26]);
    ctx.lineDashOffset = -tubeState.flowOffset * 1.35;
    ctx.stroke();
    ctx.restore();

    // 5. Render only tube-bound drifting icos *inside* the winding glass tube
    for (let i = 0; i < tubeState.icos.length; i += 1) {
      const ico = tubeState.icos[i];
      if (ico.mode === "guided") continue;
      if (!ico.x && !ico.y) {
        const sp = sampleAt(ico.u);
        ico.x = sp.x;
        ico.y = sp.y;
      }
      drawIcosahedron(
        ctx,
        ico.x,
        ico.y,
        ico.size,
        ico.rotX,
        ico.rotY,
        ico.rotZ,
        getIcoColor(ico),
        ico.lockGlow
      );
    }

    // 6. Glossy glass specular highlight ribbon running over the icos
    ctx.save();
    ctx.translate(0, -TUBE_RADIUS * 0.42);
    strokeCenterline(ctx);
    ctx.strokeStyle = "rgba(224, 242, 254, 0.18)";
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.restore();

    // 7. Copper/steel flange collars bolted periodically along the winding tube
    const collarCount = 10;
    for (let c = 1; c < collarCount; c += 1) {
      const u = c / collarCount;
      const sp = sampleAt(u);
      const angle = Math.atan2(sp.ty, sp.tx);

      ctx.save();
      ctx.translate(sp.x, sp.y);
      ctx.rotate(angle);

      ctx.fillStyle = c % 2 === 0 ? cfg.COLORS.copper : "#3e556b";
      ctx.strokeStyle = "#0e1824";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(-4.5, -TUBE_RADIUS - 3, 9, TUBE_RADIUS * 2 + 6, 3);
      ctx.fill();
      ctx.stroke();

      // Collar highlight & bolts
      ctx.fillStyle = "rgba(255, 255, 255, 0.25)";
      ctx.fillRect(-1.5, -TUBE_RADIUS + 2, 3, TUBE_RADIUS * 2 - 4);
      ctx.fillStyle = "#94b0c9";
      ctx.beginPath();
      ctx.arc(0, -TUBE_RADIUS + 1, 1.7, 0, Math.PI * 2);
      ctx.arc(0, TUBE_RADIUS - 1, 1.7, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    ctx.restore();
  }

  /**
   * Draws live four-pole tractor/repel beams and all free-flying guided icos above the tube.
   */
  function drawGuidedOverlay(ctx, tubeState) {
    if (!tubeState) return;
    const t = tubeState.flowOffset * 0.08;

    ctx.save();
    // 1. Draw live pull/push magnetic control beams from P1-P4 to affected icos
    for (let i = 0; i < tubeState.icos.length; i += 1) {
      const ico = tubeState.icos[i];
      if (!ico.activeLinks || ico.activeLinks.length === 0) continue;

      for (let l = 0; l < ico.activeLinks.length; l += 1) {
        const link = ico.activeLinks[l];
        const isPull = link.type === "pull";
        ctx.save();
        ctx.strokeStyle = link.color;
        ctx.shadowColor = link.color;
        ctx.shadowBlur = isPull ? 10 : 5;
        ctx.globalAlpha = Math.max(0.22, link.strength * (isPull ? 0.78 : 0.52));
        ctx.lineWidth = isPull ? 2.4 : 1.6;
        ctx.setLineDash(isPull ? [8, 7] : [4, 6]);
        ctx.lineDashOffset = isPull ? t * 18 : -t * 14;
        ctx.beginPath();
        ctx.moveTo(link.x, link.y);
        ctx.lineTo(ico.x, ico.y);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 2. Render guided (free-flying) 3D icosahedrons crisply above the glass conduit
    for (let i = 0; i < tubeState.icos.length; i += 1) {
      const ico = tubeState.icos[i];
      if (ico.mode !== "guided") continue;
      const color = getIcoColor(ico);

      // Subtle motion chevron ring indicating player control
      ctx.save();
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 5]);
      ctx.beginPath();
      ctx.arc(ico.x, ico.y, ico.size + 6, t, t + Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      drawIcosahedron(
        ctx,
        ico.x,
        ico.y,
        ico.size + 1.5,
        ico.rotX,
        ico.rotY,
        ico.rotZ,
        color,
        ico.lockGlow
      );
    }

    ctx.restore();
  }

  return {
    VERTS,
    FACES,
    TOTAL_LENGTH,
    sampleAt,
    create,
    update,
    draw,
    drawGuidedOverlay,
    drawIcosahedron
  };
})();
