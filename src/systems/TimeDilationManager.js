import { TIME_DILATION } from '../config/constants.js';
import { DebugLogger } from './DebugLogger.js';

/**
 * TimeDilationManager — Phase 40 System 10 (phase-c-prompt.md)
 *
 * Manages the time dilation field lifecycle:
 * - Field activation from totem completion (600px radius, 20s duration)
 * - Enemy speed/fire-rate modifiers (50% inside field via per-enemy data key)
 * - Enemy attraction from 3000px toward field center
 * - 2x XP multiplier for kills inside field (scene-level property)
 * - 100-enemy cap on affected enemies (PERF-03)
 * - Expiry: shockwave + player speed boost + enemy speed restore
 * - Diagnostic logging to DebugLogger
 */
export class TimeDilationManager {
  constructor(scene) {
    this.scene = scene;

    /** Active field descriptor or null when no field is active */
    this._activeField = null;  // { x, y, startTime, duration, radius }

    /** Set of enemies currently inside the field (capped at MAX_AFFECTED_ENEMIES) */
    this._affectedEnemies = new Set();

    /** Throttle timer for attraction force checks (ms accumulator) */
    this._attractTimer = 0;

    /** Diagnostic counters — reported on field expiry */
    this._totalKillsInField = 0;
    this._totalXPInField = 0;

    /** World-space graphics for dome rendering */
    this._fieldGfx = scene.add.graphics();
    this._fieldGfx.setDepth(5);
    this._fieldGfx.setScrollFactor(1); // world-space
  }

  // ── Public API ──────────────────────────────────────────────────────────

  /**
   * Activate a time dilation field centered at (x, y).
   * Only one field can be active at a time.
   */
  activateField(x, y) {
    if (this._activeField) return; // one field at a time

    this._activeField = {
      x, y,
      startTime: this.scene.time.now,
      duration: TIME_DILATION.DURATION_MS,
      radius: TIME_DILATION.FIELD_RADIUS,
    };

    // Set scene-level XP multiplier (read by XPManager.addXP)
    this.scene._timeDilationXPMultiplier = TIME_DILATION.XP_MULTIPLIER;

    // Reset tracking
    this._affectedEnemies.clear();
    this._totalKillsInField = 0;
    this._totalXPInField = 0;
    this._attractTimer = 0;

    DebugLogger.instance?.log('TDIL',
      `[TimeDilation] Field activated at (${Math.round(x)}, ${Math.round(y)}), ` +
      `radius=${TIME_DILATION.FIELD_RADIUS}, duration=${TIME_DILATION.DURATION_MS}ms`);
  }

  /**
   * Per-frame update — called from GameScene.update().
   * Handles enemy modifiers, attraction, dome rendering, and expiry.
   */
  update(time, delta) {
    if (!this._activeField) {
      this._fieldGfx.clear();
      return;
    }

    const elapsed = time - this._activeField.startTime;

    // Check expiry
    if (elapsed >= this._activeField.duration) {
      this._expireField();
      return;
    }

    // Core field logic
    this._updateEnemyModifiers(time, delta);
    this._attractEnemies(time, delta);
    this._updateEnemyBullets(time, delta);
    this._drawDome(time, elapsed);
  }

  /**
   * Record a kill inside the field — called from CombatUtils.killEnemy.
   * @param {number} xpValue - XP earned from this kill
   */
  incrementKillStats(xpValue) {
    this._totalKillsInField++;
    this._totalXPInField += xpValue;
  }

  /**
   * Check if a world position is inside the active field.
   * @param {number} x - world X
   * @param {number} y - world Y
   * @returns {boolean}
   */
  isInsideField(x, y) {
    if (!this._activeField) return false;
    return Math.hypot(x - this._activeField.x, y - this._activeField.y) <= this._activeField.radius;
  }

  /** @returns {boolean} true if a field is currently active */
  isActive() {
    return this._activeField !== null;
  }

  // ── Internal: Enemy speed modifiers ──────────────────────────────────────

  /**
   * Set timeDilationFactor data key on enemies inside the field.
   * Capped at MAX_AFFECTED_ENEMIES (PERF-03).
   * Enemies that leave the field have their factor restored to 1.0.
   */
  _updateEnemyModifiers(_time, _delta) {
    const enemies = this.scene.enemies?.getChildren();
    if (!enemies) return;

    const field = this._activeField;
    const maxAffected = TIME_DILATION.MAX_AFFECTED_ENEMIES;
    const factor = TIME_DILATION.ENEMY_SPEED_FACTOR;

    // Rebuild affected set each frame (cheap — iterate once, cap at 100)
    const prevAffected = this._affectedEnemies;
    this._affectedEnemies = new Set();
    let count = 0;

    for (let i = 0; i < enemies.length; i++) {
      const enemy = enemies[i];
      if (!enemy.active) continue;

      const dist = Math.hypot(enemy.x - field.x, enemy.y - field.y);

      if (dist <= field.radius && count < maxAffected) {
        enemy.setData('timeDilationFactor', factor);
        this._affectedEnemies.add(enemy);
        count++;
      } else if (prevAffected.has(enemy)) {
        // Enemy left the field or exceeded cap — restore speed
        enemy.setData('timeDilationFactor', 1.0);
      }
    }
  }

  // ── Internal: Enemy bullet deceleration ──────────────────────────────────

  /**
   * Decelerate enemy bullets crossing into the dome boundary.
   * Bullets inside the field are slowed to 50% speed and tinted purple.
   * Bullets exiting the field are restored to full speed.
   * Player bullets are NOT affected (player fires at full speed inside dome).
   * Zero overhead when no field active (caller guards with _activeField check).
   */
  _updateEnemyBullets(_time, _delta) {
    const bullets = this.scene.enemyBullets?.getChildren();
    if (!bullets) return;

    const field = this._activeField;
    const radius = field.radius;

    for (let i = 0; i < bullets.length; i++) {
      const bullet = bullets[i];
      if (!bullet.active || !bullet.body) continue;

      const dist = Math.hypot(bullet.x - field.x, bullet.y - field.y);

      if (dist <= radius) {
        // Inside field — apply 50% speed if not already slowed
        if (!bullet.getData('_tdSlowed')) {
          bullet.body.velocity.x *= TIME_DILATION.ENEMY_SPEED_FACTOR;
          bullet.body.velocity.y *= TIME_DILATION.ENEMY_SPEED_FACTOR;
          bullet.setData('_tdSlowed', true);
          // Visual indicator: purple/blue tint on slowed bullets
          bullet.setTint(TIME_DILATION.DOME_COLOR);
        }
      } else if (bullet.getData('_tdSlowed')) {
        // Exited field — restore to full speed
        const restoreFactor = 1.0 / TIME_DILATION.ENEMY_SPEED_FACTOR;
        bullet.body.velocity.x *= restoreFactor;
        bullet.body.velocity.y *= restoreFactor;
        bullet.setData('_tdSlowed', false);
        bullet.clearTint();
      }
    }
  }

  // ── Internal: Enemy attraction ──────────────────────────────────────────

  /**
   * Apply attraction force pulling enemies within ATTRACT_RADIUS toward the field.
   * Throttled to ATTRACT_CHECK_INTERVAL ms for performance.
   * Velocity addition capped at 600 px/s to prevent teleporting (same as black hole).
   */
  _attractEnemies(time, delta) {
    this._attractTimer += delta;
    if (this._attractTimer < TIME_DILATION.ATTRACT_CHECK_INTERVAL) return;
    this._attractTimer = 0;

    const enemies = this.scene.enemies?.getChildren();
    if (!enemies) return;

    const field = this._activeField;
    const attractRadius = TIME_DILATION.ATTRACT_RADIUS;
    const fieldRadius = field.radius;
    const force = TIME_DILATION.ATTRACT_FORCE;
    // Use the actual interval duration for velocity scaling (not delta, since throttled)
    const dtSec = TIME_DILATION.ATTRACT_CHECK_INTERVAL / 1000;
    const maxVelAdd = 600; // px/s cap — same as black hole gravity

    for (let i = 0; i < enemies.length; i++) {
      const enemy = enemies[i];
      if (!enemy.active || !enemy.body) continue;

      const dx = field.x - enemy.x;
      const dy = field.y - enemy.y;
      const dist = Math.hypot(dx, dy);

      // Only attract enemies between field edge and attract radius
      if (dist <= attractRadius && dist > fieldRadius) {
        const angle = Math.atan2(dy, dx);
        const addX = Math.cos(angle) * force * dtSec;
        const addY = Math.sin(angle) * force * dtSec;

        // Cap total velocity addition to prevent teleporting
        const newVx = enemy.body.velocity.x + addX;
        const newVy = enemy.body.velocity.y + addY;
        const totalVel = Math.hypot(newVx, newVy);

        if (totalVel > maxVelAdd) {
          const scale = maxVelAdd / totalVel;
          enemy.body.velocity.x = newVx * scale;
          enemy.body.velocity.y = newVy * scale;
        } else {
          enemy.body.velocity.x = newVx;
          enemy.body.velocity.y = newVy;
        }
      }
    }
  }

  /**
   * Restore all slowed enemy bullets to full speed and clear tint.
   * Called on field expiry to ensure no orphaned slow bullets remain.
   */
  _restoreSlowedBullets() {
    const bullets = this.scene.enemyBullets?.getChildren();
    if (!bullets) return;

    const restoreFactor = 1.0 / TIME_DILATION.ENEMY_SPEED_FACTOR;
    for (let i = 0; i < bullets.length; i++) {
      const bullet = bullets[i];
      if (bullet.active && bullet.getData('_tdSlowed')) {
        bullet.body.velocity.x *= restoreFactor;
        bullet.body.velocity.y *= restoreFactor;
        bullet.setData('_tdSlowed', false);
        bullet.clearTint();
      }
    }
  }

  // ── Internal: Field expiry ──────────────────────────────────────────────

  /**
   * Expire the active field: restore enemy speeds, reset XP multiplier,
   * grant player speed boost, fire shockwave, log stats.
   */
  _expireField() {
    const scene = this.scene;

    // Restore all affected enemies to full speed
    for (const enemy of this._affectedEnemies) {
      if (enemy.active) {
        enemy.setData('timeDilationFactor', 1.0);
      }
    }

    // Restore slowed enemy bullets to full speed
    this._restoreSlowedBullets();

    // Reset scene-level XP multiplier
    scene._timeDilationXPMultiplier = 1.0;

    // Player speed boost on expiry (escape the converging horde)
    const boost = scene.playerSpeed * TIME_DILATION.SPEED_BOOST_AMOUNT;
    scene.playerStats?.addFlat('playerSpeed', boost);
    scene.time.delayedCall(TIME_DILATION.SPEED_BOOST_DURATION, () => {
      scene.playerStats?.removeFlat('playerSpeed', boost);
    });

    // Shockwave + camera shake at field center
    scene.cameraFX?.triggerShockwave(this._activeField.x, this._activeField.y);
    scene.cameraFX?.shake(300, 0.02);

    DebugLogger.instance?.log('TDIL',
      `[TimeDilation] Field expired. Kills inside: ${this._totalKillsInField}, ` +
      `XP earned: ${this._totalXPInField}, enemies affected: ${this._affectedEnemies.size}`);

    // Clear state
    this._activeField = null;
    this._affectedEnemies.clear();
    this._fieldGfx.clear();
  }

  // ── Internal: Dome rendering ──────────────────────────────────────────

  /**
   * Draw the time dilation dome with layered shimmer rings, rotating perimeter
   * energy dots, and warning flicker with radius instability.
   *
   * Visual layers (bottom to top):
   * 1. Interior tint fill (very subtle)
   * 2. Dome fill (subtle purple)
   * 3. Concentric shimmer rings at 0.7x, 0.85x, 1.0x radius
   * 4. Rotating perimeter dots (energy boundary effect)
   * 5. Warning flicker (last 3 seconds)
   *
   * @param {number} time    - current game time
   * @param {number} elapsed - ms since field activation
   */
  _drawDome(time, elapsed) {
    const gfx = this._fieldGfx;
    gfx.clear();

    const field = this._activeField;
    const { x, y, radius, duration } = field;
    const remaining = duration - elapsed;

    // Warning flicker in last 3 seconds — rapid on/off + slight radius instability
    let displayRadius = radius;
    let flickerAlpha = 1.0;
    if (remaining <= TIME_DILATION.WARNING_TIME_MS) {
      const urgency = 1.0 - (remaining / TIME_DILATION.WARNING_TIME_MS);
      const flickerSpeed = 0.01 + urgency * 0.02;
      flickerAlpha = Math.sin(time * flickerSpeed) > 0 ? 1 : 0.3;
      // Dome radius instability — appears unstable near expiry
      displayRadius = radius * (0.95 + 0.05 * Math.sin(time * 0.03));
    }

    // Layer 1: Interior tint fill — very subtle
    gfx.fillStyle(TIME_DILATION.TINT_COLOR, TIME_DILATION.TINT_ALPHA * flickerAlpha);
    gfx.fillCircle(x, y, displayRadius);

    // Layer 2: Dome main fill
    gfx.fillStyle(TIME_DILATION.DOME_COLOR, TIME_DILATION.DOME_ALPHA * flickerAlpha);
    gfx.fillCircle(x, y, displayRadius);

    // Layer 3: Concentric shimmer rings — 3 rings with staggered pulsing
    const ringRadii = [0.7, 0.85, 1.0];
    for (let r = 0; r < ringRadii.length; r++) {
      const ringRadius = displayRadius * ringRadii[r];
      const ringAlpha = (0.3 + 0.25 * Math.sin(time * 0.003 + r * 2)) * flickerAlpha;
      gfx.lineStyle(2, TIME_DILATION.DOME_STROKE_COLOR, ringAlpha);
      gfx.strokeCircle(x, y, ringRadius);
    }

    // Layer 4: Rotating perimeter dots — energy boundary visual
    const dotCount = 10;
    const rotationOffset = time * 0.001; // slow rotation
    for (let d = 0; d < dotCount; d++) {
      const dotAngle = (Math.PI * 2 / dotCount) * d + rotationOffset;
      const dotX = x + Math.cos(dotAngle) * displayRadius;
      const dotY = y + Math.sin(dotAngle) * displayRadius;
      // Each dot pulses independently for organic feel
      const dotAlpha = (0.4 + 0.3 * Math.sin(time * 0.004 + d * 1.5)) * flickerAlpha;
      gfx.fillStyle(0xaaaaff, dotAlpha);
      gfx.fillCircle(dotX, dotY, 3);
    }

    // Layer 5: Main stroke — pulsing boundary (outermost, most visible)
    const shimmerAlpha = (0.6 + 0.3 * Math.sin(time * 0.005)) * flickerAlpha;
    gfx.lineStyle(TIME_DILATION.DOME_STROKE_WIDTH, TIME_DILATION.DOME_STROKE_COLOR, shimmerAlpha);
    gfx.strokeCircle(x, y, displayRadius);
  }

  // ── Cleanup ──────────────────────────────────────────────────────────────

  /**
   * Clean up all resources when the scene shuts down.
   * Restores enemy speeds and XP multiplier if a field was active.
   */
  destroy() {
    if (this._activeField) {
      // Restore all affected enemies
      for (const enemy of this._affectedEnemies) {
        if (enemy.active) {
          enemy.setData('timeDilationFactor', 1.0);
        }
      }
      // Restore slowed bullets
      this._restoreSlowedBullets();
      this.scene._timeDilationXPMultiplier = 1.0;
    }

    if (this._fieldGfx?.scene) {
      this._fieldGfx.destroy();
    }
    this._fieldGfx = null;
    this._activeField = null;
    this._affectedEnemies.clear();
  }
}
