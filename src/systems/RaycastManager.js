/**
 * RaycastManager.js — Manual raycasting system using Phaser geometry.
 *
 * Provides ray-casting against game objects (enemies, obstacles) using
 * Phaser.Geom.Line and Phaser.Geom.Intersects. No external dependencies.
 *
 * Features:
 *   - castRay(): single ray from origin in direction, returns first hit
 *   - castFan(): multiple rays in a fan pattern (for cone attacks)
 *   - Enemy LOS checks (throttled to every 500ms per enemy)
 *
 * Spatial optimisation: only tests targets within camera viewport + padding.
 * At 150 enemies and 2-3 rays/frame, this is ~500 intersection tests — trivial.
 */

export class RaycastManager {
  /**
   * @param {Phaser.Scene} scene
   */
  constructor(scene) {
    this.scene = scene;

    /** Reusable Phaser.Geom.Line for intersection tests */
    this._ray = new Phaser.Geom.Line();

    /** Reusable Phaser.Geom.Rectangle for target bounds */
    this._rect = new Phaser.Geom.Rectangle();

    /** Reusable intersection output point */
    this._hitPoint = new Phaser.Geom.Point();

  }

  // ── Core raycasting ────────────────────────────────────────────────────────

  /**
   * Cast a single ray from origin in a direction. Returns the first hit.
   *
   * @param {number} originX — start X
   * @param {number} originY — start Y
   * @param {number} angle — direction in radians
   * @param {number} maxDist — maximum ray length in pixels
   * @param {Phaser.GameObjects.Group|Array} targets — enemies or other objects to test
   * @param {Set} [exclude] — set of objects to skip
   * @returns {{ hit: boolean, point: {x: number, y: number}, target: Phaser.GameObjects.Sprite|null, distance: number }}
   */
  castRay(originX, originY, angle, maxDist, targets, exclude = null) {
    const endX = originX + Math.cos(angle) * maxDist;
    const endY = originY + Math.sin(angle) * maxDist;

    this._ray.setTo(originX, originY, endX, endY);

    let closestDist = maxDist;
    let closestTarget = null;
    let closestPoint = { x: endX, y: endY };

    // Get the iterable array of targets
    const children = targets.getChildren ? targets.getChildren() : targets;

    // Camera-based spatial filter
    const cam = this.scene.cameras.main;
    const wv = cam.worldView;
    const pad = 500;
    const filterMinX = wv.x - pad;
    const filterMaxX = wv.x + wv.width + pad;
    const filterMinY = wv.y - pad;
    const filterMaxY = wv.y + wv.height + pad;

    for (let i = 0; i < children.length; i++) {
      const target = children[i];
      if (!target?.active) continue;
      if (exclude?.has(target)) continue;

      // Spatial filter — skip targets far from camera
      if (target.x < filterMinX || target.x > filterMaxX ||
          target.y < filterMinY || target.y > filterMaxY) {
        continue;
      }

      // Build target bounds rectangle
      const halfW = (target.displayWidth || 32) * 0.5;
      const halfH = (target.displayHeight || 32) * 0.5;
      this._rect.setTo(target.x - halfW, target.y - halfH, halfW * 2, halfH * 2);

      // Test intersection
      if (Phaser.Geom.Intersects.LineToRectangle(this._ray, this._rect)) {
        // Calculate distance from origin to target center
        const dx = target.x - originX;
        const dy = target.y - originY;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist < closestDist) {
          closestDist = dist;
          closestTarget = target;
          closestPoint = { x: target.x, y: target.y };
        }
      }
    }

    return {
      hit: closestTarget !== null,
      point: closestPoint,
      target: closestTarget,
      distance: closestDist,
    };
  }

  /**
   * Cast a fan of rays in a spread pattern. Returns all unique hits.
   *
   * @param {number} originX
   * @param {number} originY
   * @param {number} centerAngle — centre direction of the fan
   * @param {number} spreadAngle — total spread in radians
   * @param {number} rayCount — number of rays in the fan
   * @param {number} maxDist — max ray length
   * @param {Phaser.GameObjects.Group|Array} targets
   * @returns {Array<{ target: Phaser.GameObjects.Sprite, point: {x: number, y: number}, distance: number }>}
   */
  castFan(originX, originY, centerAngle, spreadAngle, rayCount, maxDist, targets) {
    const hits = new Map(); // target -> result (deduplicate)
    const halfSpread = spreadAngle / 2;
    const step = rayCount > 1 ? spreadAngle / (rayCount - 1) : 0;

    for (let i = 0; i < rayCount; i++) {
      const angle = centerAngle - halfSpread + step * i;
      const result = this.castRay(originX, originY, angle, maxDist, targets);
      if (result.hit && !hits.has(result.target)) {
        hits.set(result.target, {
          target: result.target,
          point: result.point,
          distance: result.distance,
        });
      }
    }

    return Array.from(hits.values());
  }

  // ── Enemy LOS utility ──────────────────────────────────────────────────────

  /**
   * Check if a firing enemy has clear line of sight to the player.
   * Tests whether any other enemy (friendly fire blocker) is between
   * the firing enemy and the player.
   *
   * Should be throttled to every 500ms per enemy for performance.
   *
   * @param {Phaser.GameObjects.Sprite} enemy — the enemy that wants to fire
   * @param {Phaser.GameObjects.Sprite} player — the player target
   * @param {Phaser.GameObjects.Group} enemies — all enemies (potential blockers)
   * @returns {boolean} true if LOS is clear (no enemy blocking)
   */
  hasLineOfSight(enemy, player, enemies) {
    if (!enemy?.active || !player?.active) return false;

    const dx = player.x - enemy.x;
    const dy = player.y - enemy.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const angle = Math.atan2(dy, dx);

    // Cast ray from enemy toward player
    const exclude = new Set([enemy]);
    const result = this.castRay(enemy.x, enemy.y, angle, dist, enemies, exclude);

    // LOS is clear if we didn't hit any enemy before reaching the player
    // (if we hit something, it's a blocker — unless it's the player's distance)
    return !result.hit || result.distance >= dist * 0.9;
  }

  // ── Beam weapon rendering utility ──────────────────────────────────────────

  /**
   * Render a laser beam from origin toward angle, stopping at the first hit.
   * Draws the beam as a bright line with a glow effect on the provided Graphics.
   *
   * @param {Phaser.GameObjects.Graphics} gfx — Graphics to draw on
   * @param {number} originX
   * @param {number} originY
   * @param {number} angle
   * @param {number} maxDist
   * @param {Phaser.GameObjects.Group} targets
   * @param {Object} [opts]
   * @param {number} [opts.color=0xff4444]
   * @param {number} [opts.thickness=3]
   * @param {number} [opts.glowThickness=12]
   * @param {number} [opts.glowAlpha=0.2]
   * @returns {{ hit: boolean, target: Phaser.GameObjects.Sprite|null, endX: number, endY: number }}
   */
  renderBeam(gfx, originX, originY, angle, maxDist, targets, opts = {}) {
    const {
      color = 0xff4444,
      thickness = 3,
      glowThickness = 12,
      glowAlpha = 0.2,
    } = opts;

    const result = this.castRay(originX, originY, angle, maxDist, targets);
    const endX = result.hit ? result.point.x : originX + Math.cos(angle) * maxDist;
    const endY = result.hit ? result.point.y : originY + Math.sin(angle) * maxDist;

    // Outer glow
    gfx.lineStyle(glowThickness, color, glowAlpha);
    gfx.lineBetween(originX, originY, endX, endY);

    // Bright core
    gfx.lineStyle(thickness, 0xffffff, 0.9);
    gfx.lineBetween(originX, originY, endX, endY);

    // Inner colour
    gfx.lineStyle(thickness * 0.6, color, 0.7);
    gfx.lineBetween(originX, originY, endX, endY);

    return {
      hit: result.hit,
      target: result.target,
      endX,
      endY,
    };
  }

  // ── Cleanup ────────────────────────────────────────────────────────────────

  destroy() {
    this._ray = null;
    this._rect = null;
    this._hitPoint = null;
  }
}
