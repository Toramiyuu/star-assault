/**
 * LightningRenderer.js — Reusable jagged lightning bolt generator.
 *
 * Uses recursive midpoint displacement to create natural-looking
 * electrical arcs. Each bolt subdivides 4-5 times, with random
 * perpendicular offsets creating the characteristic jagged shape.
 *
 * Supports branching: at each subdivision level, there's a configurable
 * probability of spawning a secondary bolt that diverges from the main
 * path. Branches are shorter, thinner, and slightly more transparent.
 *
 * Usage:
 *   LightningRenderer.renderBolt(graphics, x1, y1, x2, y2, { color, alpha, thickness });
 *   LightningRenderer.renderChain(graphics, points, opts); // chain through multiple points
 */

export class LightningRenderer {
  /**
   * Render a single lightning bolt between two world-space points.
   *
   * @param {Phaser.GameObjects.Graphics} gfx — Graphics object to draw on
   * @param {number} x1 — start X
   * @param {number} y1 — start Y
   * @param {number} x2 — end X
   * @param {number} y2 — end Y
   * @param {Object} [opts] — rendering options
   * @param {number} [opts.color=0xffff44] — bolt colour
   * @param {number} [opts.alpha=0.9] — bolt alpha
   * @param {number} [opts.thickness=2.5] — line thickness
   * @param {number} [opts.subdivisions=5] — recursion depth (4-5 recommended)
   * @param {number} [opts.displacement=0.4] — max perpendicular offset as ratio of bolt length
   * @param {number} [opts.branchProb=0.3] — probability of branching at each midpoint
   * @param {number} [opts.branchScale=0.5] — branch length relative to remaining bolt
   * @returns {Array<{x: number, y: number}>} — generated bolt points (for re-rendering)
   */
  static renderBolt(gfx, x1, y1, x2, y2, opts = {}) {
    const {
      color = 0xffff44,
      alpha = 0.9,
      thickness = 2.5,
      subdivisions = 5,
      displacement = 0.4,
      branchProb = 0.3,
      branchScale = 0.5,
    } = opts;

    // Generate the main bolt path via midpoint displacement
    const points = LightningRenderer._subdivide(
      [{ x: x1, y: y1 }, { x: x2, y: y2 }],
      subdivisions,
      displacement,
    );

    // Draw the main bolt — bright core
    gfx.lineStyle(thickness, color, alpha);
    gfx.beginPath();
    gfx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) {
      gfx.lineTo(points[i].x, points[i].y);
    }
    gfx.strokePath();

    // Draw a wider outer glow behind the main bolt
    gfx.lineStyle(thickness * 2.5, color, alpha * 0.2);
    gfx.beginPath();
    gfx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) {
      gfx.lineTo(points[i].x, points[i].y);
    }
    gfx.strokePath();

    // Spawn branches at random midpoints
    for (let i = 1; i < points.length - 1; i++) {
      if (Math.random() < branchProb) {
        // Branch direction: perpendicular + forward from this midpoint
        const prev = points[i - 1];
        const curr = points[i];
        const next = points[i + 1];

        // Forward direction
        const fwd = { x: next.x - prev.x, y: next.y - prev.y };
        const fwdLen = Math.sqrt(fwd.x * fwd.x + fwd.y * fwd.y) || 1;

        // Perpendicular (random side)
        const side = Math.random() > 0.5 ? 1 : -1;
        const perp = { x: -fwd.y / fwdLen * side, y: fwd.x / fwdLen * side };

        // Branch endpoint — angled away from main bolt
        const branchLen = fwdLen * branchScale * (0.3 + Math.random() * 0.4);
        const bx = curr.x + (fwd.x / fwdLen * 0.5 + perp.x * 0.8) * branchLen;
        const by = curr.y + (fwd.y / fwdLen * 0.5 + perp.y * 0.8) * branchLen;

        // Recursive branch (fewer subdivisions, thinner)
        const branchPoints = LightningRenderer._subdivide(
          [{ x: curr.x, y: curr.y }, { x: bx, y: by }],
          Math.max(2, subdivisions - 2),
          displacement * 0.6,
        );

        gfx.lineStyle(thickness * 0.5, color, alpha * 0.6);
        gfx.beginPath();
        gfx.moveTo(branchPoints[0].x, branchPoints[0].y);
        for (let j = 1; j < branchPoints.length; j++) {
          gfx.lineTo(branchPoints[j].x, branchPoints[j].y);
        }
        gfx.strokePath();
      }
    }

    return points;
  }

  /**
   * Render a chain of lightning bolts through multiple world-space points.
   * Each segment gets its own jittered bolt.
   *
   * @param {Phaser.GameObjects.Graphics} gfx
   * @param {Array<{x: number, y: number}>} points — chain waypoints
   * @param {Object} [opts] — same options as renderBolt
   */
  static renderChain(gfx, points, opts = {}) {
    for (let i = 0; i < points.length - 1; i++) {
      LightningRenderer.renderBolt(
        gfx,
        points[i].x, points[i].y,
        points[i + 1].x, points[i + 1].y,
        opts,
      );
    }
  }

  /**
   * Render lightning bolts radiating outward from a center point.
   * Used for totem discharge and shockwave effects.
   *
   * @param {Phaser.GameObjects.Graphics} gfx
   * @param {number} cx — center X
   * @param {number} cy — center Y
   * @param {number} count — number of radial bolts
   * @param {number} radius — bolt length (pixels)
   * @param {Object} [opts] — same options as renderBolt
   */
  static renderRadial(gfx, cx, cy, count, radius, opts = {}) {
    const angleStep = (Math.PI * 2) / count;
    // Random offset so radial bolts don't always start at same angles
    const angleOffset = Math.random() * angleStep;

    for (let i = 0; i < count; i++) {
      const angle = angleOffset + i * angleStep;
      const ex = cx + Math.cos(angle) * radius;
      const ey = cy + Math.sin(angle) * radius;
      LightningRenderer.renderBolt(gfx, cx, cy, ex, ey, {
        ...opts,
        // Reduce subdivisions for radial bolts (many at once, perf)
        subdivisions: opts.subdivisions ?? 4,
        branchProb: opts.branchProb ?? 0.15,
      });
    }
  }

  // ── Internal: midpoint displacement algorithm ──────────────────────────────

  /**
   * Recursive midpoint displacement. Inserts a new point between each
   * pair of existing points with a random perpendicular offset.
   *
   * @param {Array<{x: number, y: number}>} points — current path
   * @param {number} depth — remaining subdivision levels
   * @param {number} dispFactor — offset magnitude as fraction of segment length
   * @returns {Array<{x: number, y: number}>}
   */
  static _subdivide(points, depth, dispFactor) {
    if (depth <= 0) return points;

    const result = [points[0]];

    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i];
      const b = points[i + 1];

      // Midpoint
      const mx = (a.x + b.x) * 0.5;
      const my = (a.y + b.y) * 0.5;

      // Segment length and perpendicular direction
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.sqrt(dx * dx + dy * dy) || 1;

      // Perpendicular unit vector
      const px = -dy / len;
      const py = dx / len;

      // Random offset along perpendicular
      const offset = (Math.random() - 0.5) * len * dispFactor;

      result.push({ x: mx + px * offset, y: my + py * offset });
      result.push(b);
    }

    // Recurse with reduced displacement
    return LightningRenderer._subdivide(result, depth - 1, dispFactor * 0.5);
  }
}
