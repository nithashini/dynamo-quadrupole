window.DQ = window.DQ || {};

/**
 * Exact 2D collision detection & resolution module for Dynamo Quadrupole.
 * Covers circle-circle, circle-rounded-rect (platforms), swept anti-tunneling
 * checks (fast icons/orbs vs obstacles), and dynamic elastic bounce responses.
 */
DQ.Collision = (function createCollisionModule() {
  const EPS = 1e-6;

  function clamp(val, min, max) {
    return val < min ? min : (val > max ? max : val);
  }

  /**
   * Exact circle-vs-circle overlap test.
   * Returns { nx, ny, depth, x, y } pointing from B to A, or null if separated.
   */
  function circleVsCircle(ax, ay, ar, bx, by, br) {
    const dx = ax - bx;
    const dy = ay - by;
    const minDist = ar + br;
    const distSq = dx * dx + dy * dy;

    if (distSq >= minDist * minDist) return null;

    if (distSq < EPS) {
      return { nx: 1, ny: 0, depth: minDist, x: bx + br, y: by };
    }

    const dist = Math.sqrt(distSq);
    const nx = dx / dist;
    const ny = dy / dist;
    return {
      nx,
      ny,
      depth: minDist - dist,
      x: bx + nx * br,
      y: by + ny * br
    };
  }

  /**
   * Continuous swept circle-vs-circle check (prevents fast projectiles tunneling through pylons).
   * Tests the closest point on movement segment [prev -> curr] to static circle (bx, by, br).
   */
  function sweptCircleVsCircle(prevX, prevY, currX, currY, ar, bx, by, br) {
    const direct = circleVsCircle(currX, currY, ar, bx, by, br);
    if (direct) return direct;

    const segX = currX - prevX;
    const segY = currY - prevY;
    const segLenSq = segX * segX + segY * segY;
    if (segLenSq < EPS) return null;

    const t = clamp(((bx - prevX) * segX + (by - prevY) * segY) / segLenSq, 0, 1);
    const closestX = prevX + segX * t;
    const closestY = prevY + segY * t;
    const hit = circleVsCircle(closestX, closestY, ar, bx, by, br);
    if (!hit) return null;

    // Return contact pushed out from the impact position along the true surface normal
    return {
      nx: hit.nx,
      ny: hit.ny,
      depth: hit.depth + Math.hypot(currX - closestX, currY - closestY),
      x: hit.x,
      y: hit.y
    };
  }

  /**
   * Exact circle-vs-rounded-rectangle collision matching Canvas roundRect(x, y, w, h, cornerR).
   * Handles exterior faces, rounded corners, and interior center fallback accurately.
   */
  function circleVsRoundedRect(cx, cy, cr, rect, cornerR) {
    const r = Math.min(cornerR || 0, rect.w * 0.5, rect.h * 0.5);
    const innerMinX = rect.x + r;
    const innerMaxX = rect.x + rect.w - r;
    const innerMinY = rect.y + r;
    const innerMaxY = rect.y + rect.h - r;

    const clampedX = clamp(cx, innerMinX, innerMaxX);
    const clampedY = clamp(cy, innerMinY, innerMaxY);

    const dx = cx - clampedX;
    const dy = cy - clampedY;
    const distSq = dx * dx + dy * dy;
    const totalR = cr + r;

    if (distSq >= totalR * totalR) return null;

    if (distSq > EPS) {
      const dist = Math.sqrt(distSq);
      const nx = dx / dist;
      const ny = dy / dist;
      return {
        nx,
        ny,
        depth: totalR - dist,
        x: clampedX + nx * r,
        y: clampedY + ny * r
      };
    }

    // Center is inside the inner rectangle: push out toward the nearest edge.
    const distLeft = cx - rect.x;
    const distRight = rect.x + rect.w - cx;
    const distTop = cy - rect.y;
    const distBottom = rect.y + rect.h - cy;
    const minEdge = Math.min(distLeft, distRight, distTop, distBottom);

    if (minEdge === distLeft) return { nx: -1, ny: 0, depth: distLeft + cr, x: rect.x, y: cy };
    if (minEdge === distRight) return { nx: 1, ny: 0, depth: distRight + cr, x: rect.x + rect.w, y: cy };
    if (minEdge === distTop) return { nx: 0, ny: -1, depth: distTop + cr, x: cx, y: rect.y };
    return { nx: 0, ny: 1, depth: distBottom + cr, x: cx, y: rect.y + rect.h };
  }

  /**
   * Resolves a moving circle body against a static contact normal with positional correction
   * and elastic velocity reflection.
   */
  function resolveStatic(body, contact, restitution, minBounceSpeed) {
    const push = contact.depth + 0.5;
    body.x += contact.nx * push;
    body.y += contact.ny * push;

    if (typeof body.vx === "number" && typeof body.vy === "number") {
      const vn = body.vx * contact.nx + body.vy * contact.ny;
      if (vn < 0) {
        const e = typeof restitution === "number" ? restitution : 0.92;
        body.vx -= (1 + e) * vn * contact.nx;
        body.vy -= (1 + e) * vn * contact.ny;

        if (minBounceSpeed) {
          const outVn = body.vx * contact.nx + body.vy * contact.ny;
          if (outVn < minBounceSpeed) {
            body.vx += (minBounceSpeed - outVn) * contact.nx;
            body.vy += (minBounceSpeed - outVn) * contact.ny;
          }
        }
      }
    }
    return contact;
  }

  /**
   * Resolves mutual elastic collision between two dynamic circles of equal mass.
   */
  function resolveDynamicPair(a, b, restitution) {
    const contact = circleVsCircle(a.x, a.y, a.radius, b.x, b.y, b.radius);
    if (!contact) return null;

    const halfPush = (contact.depth + 0.4) * 0.5;
    a.x += contact.nx * halfPush;
    a.y += contact.ny * halfPush;
    b.x -= contact.nx * halfPush;
    b.y -= contact.ny * halfPush;

    const rvx = a.vx - b.vx;
    const rvy = a.vy - b.vy;
    const velAlongNormal = rvx * contact.nx + rvy * contact.ny;

    if (velAlongNormal < 0) {
      const e = typeof restitution === "number" ? restitution : 0.88;
      const impulse = (-(1 + e) * velAlongNormal) * 0.5;
      a.vx += impulse * contact.nx;
      a.vy += impulse * contact.ny;
      b.vx -= impulse * contact.nx;
      b.vy -= impulse * contact.ny;
    }

    return contact;
  }

  /**
   * Tests and resolves a dynamic circle against all environment obstacles (circles)
   * and generator platforms (rounded rectangles with corner radius 8).
   * Returns an array of { target: "obstacle"|"platform", x, y, nx, ny } impacts.
   */
  function resolveEnvironment(body, prevX, prevY, restitution, level) {
    const hits = [];
    if (!DQ.Environment) return hits;

    const obstacles = DQ.Environment.OBSTACLES || [];
    for (let i = 0; i < obstacles.length; i += 1) {
      const o = obstacles[i];
      if (DQ.Levels && level && !DQ.Levels.isObstacleActive(level, o.id)) {
        continue;
      }
      const hit = typeof prevX === "number" && typeof prevY === "number"
        ? sweptCircleVsCircle(prevX, prevY, body.x, body.y, body.radius, o.x, o.y, o.r)
        : circleVsCircle(body.x, body.y, body.radius, o.x, o.y, o.r);

      if (hit) {
        resolveStatic(body, hit, restitution || 0.96, 35);
        hits.push({ target: "obstacle", id: o.id, x: hit.x, y: hit.y, nx: hit.nx, ny: hit.ny });
      }
    }

    const platforms = DQ.Environment.PLATFORMS || [];
    for (let i = 0; i < platforms.length; i += 1) {
      const p = platforms[i];
      const hit = circleVsRoundedRect(body.x, body.y, body.radius, p, 8);
      if (hit) {
        resolveStatic(body, hit, restitution || 0.86, 28);
        hits.push({ target: "platform", id: p.label, x: hit.x, y: hit.y, nx: hit.nx, ny: hit.ny });
      }
    }

    return hits;
  }

  return {
    circleVsCircle,
    sweptCircleVsCircle,
    circleVsRoundedRect,
    resolveStatic,
    resolveDynamicPair,
    resolveEnvironment
  };
})();
