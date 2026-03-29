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
 * - Polished expiry sequence: flicker warning, bubble pop shockwave, particles, speed boost
 * - Interior slow-drifting particles for atmosphere
 * - Particle effects on activation and expiry
 * - game-metrics.json session stats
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

    /** Session-wide counters for game-metrics.json */
    this._activationCount = 0;
    this._totalKillsAllFields = 0;
    this._totalXPAllFields = 0;

    /** Throttle for slow-drifting interior particles (ms since last emission) */
    this._lastSlowParticleTime = 0;

    /** Throttle for warning perimeter particles (ms since last pulse) */
    this._lastWarningPulseTime = 0;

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

    // Reset per-field tracking
    this._affectedEnemies.clear();
    this._totalKillsInField = 0;
    this._totalXPInField = 0;
    this._attractTimer = 0;
    this._lastSlowParticleTime = 0;
    this._lastWarningPulseTime = 0;

    // Increment session-wide activation counter
    this._activationCount++;

    // SFX: time slow field activation sound
    if (this.scene.sound?.get('time_slow')) {
      this.scene.sound.play('time_slow', { volume: 0.4 });
    }

    // Activation celebration: particle burst at field center
    this.scene.particles?.burst(x, y, {
      texture: 'particle_soft',
      count: 25,
      lifespan: 1000,
      speed: { min: 60, max: 200 },
      scale: { start: 0.5, end: 0 },
      alpha: { start: 1, end: 0 },
      tint: [0x6644ff, 0x8866ff, 0xffffff],
      depth: 20,
    });

    // Floating "TIME DILATION" text at field center with scale-bounce animation
    this._showActivationText(x, y);

    DebugLogger.instance?.log('TDIL',
      `[TimeDilation] Field activated at (${Math.round(x)}, ${Math.round(y)}), ` +
      `radius=${TIME_DILATION.FIELD_RADIUS}, duration=${TIME_DILATION.DURATION_MS}ms, ` +
      `activation #${this._activationCount}`);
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
    this._emitInteriorParticles(time);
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

  /**
   * Returns session-wide stats for game-metrics.json integration.
   * @returns {{ activations: number, totalKills: number, totalXP: number, avgEnemiesPerField: number }}
   */
  getSessionStats() {
    const avgEnemies = this._activationCount > 0
      ? Math.round(this._totalKillsAllFields / this._activationCount)
      : 0;
    return {
      activations: this._activationCount,
      totalKills: this._totalKillsAllFields,
      totalXP: this._totalXPAllFields,
      avgEnemiesPerField: avgEnemies,
    };
  }

  // ── Internal: Activation text ───────────────────────────────────────────

  /**
   * Show "TIME DILATION" floating text at field center with scale-bounce animation.
   * Gold-purple text, 28px, scale bounce 0->1.3->1.0, float up and fade over 1s.
   */
  _showActivationText(x, y) {
    const scene = this.scene;
    const text = scene.add.text(x, y - 80, 'TIME DILATION', {
      fontSize: '28px',
      fontFamily: 'Arial Black, Arial',
      color: '#6644ff',
      stroke: '#000000',
      strokeThickness: 4,
      align: 'center',
    });
    text.setOrigin(0.5);
    text.setDepth(25);
    text.setScrollFactor(1); // world-space
    text.setScale(0);

    // Scale bounce: 0 -> 1.3 (overshoot) -> 1.0 (settle)
    scene.tweens.add({
      targets: text,
      scale: 1.3,
      duration: 150,
      ease: 'Bounce.easeOut',
      onComplete: () => {
        scene.tweens.add({
          targets: text,
          scale: 1.0,
          duration: 100,
          ease: 'Sine.easeOut',
          onComplete: () => {
            // After 300ms hold, float up and fade out
            scene.time.delayedCall(300, () => {
              scene.tweens.add({
                targets: text,
                y: text.y - 60,
                alpha: 0,
                duration: 600,
                ease: 'Power2',
                onComplete: () => text.destroy(),
              });
            });
          },
        });
      },
    });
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

  // ── Internal: Interior slow-drifting particles ──────────────────────────

  /**
   * Emit 2-3 slow-drifting particles inside the active dome every 500ms.
   * These particles move very slowly (5-15 px/s) to visually reinforce
   * the "time is slow here" feeling. Capped at 20 active particles to
   * avoid budget strain. Only emits when field is NOT in warning state.
   */
  _emitInteriorParticles(time) {
    if (!this._activeField) return;

    // Skip interior particles during warning phase (warning has its own particles)
    const elapsed = time - this._activeField.startTime;
    const remaining = this._activeField.duration - elapsed;
    if (remaining <= TIME_DILATION.WARNING_TIME_MS) return;

    // Throttle to every 500ms
    if (time - this._lastSlowParticleTime < 500) return;
    this._lastSlowParticleTime = time;

    // Budget check — decorative particles, skip when particle budget strained
    if (this.scene.particles?.getBudgetState() === 'capped') return;

    const field = this._activeField;
    const count = 2 + Math.floor(Math.random() * 2); // 2-3 particles

    for (let i = 0; i < count; i++) {
      // Random position inside the dome radius
      const angle = Math.random() * Math.PI * 2;
      const dist = Math.random() * field.radius * 0.85; // keep away from edge
      const px = field.x + Math.cos(angle) * dist;
      const py = field.y + Math.sin(angle) * dist;

      this.scene.particles?.burst(px, py, {
        texture: 'particle_soft',
        count: 1,
        lifespan: 2500,
        speed: { min: 5, max: 15 },
        scale: { start: 0.3, end: 0.1 },
        alpha: { start: 0.3, end: 0 },
        tint: [0x6644ff, 0x4466ff],
        depth: 6,
      });
    }
  }

  // ── Internal: Field expiry ──────────────────────────────────────────────

  /**
   * Expire the active field with dramatic "bubble pop" sequence:
   * 1. Hitstop (80ms freeze)
   * 2. Shockwave from field center
   * 3. Purple camera flash
   * 4. Camera shake
   * 5. Particle explosion (dome shatter effect)
   * 6. Ring particles at dome boundary
   * 7. Restore enemy speeds and reset XP multiplier
   * 8. Player speed boost + "ESCAPE!" text + blue tint
   * 9. Accumulate session stats and log diagnostics
   */
  _expireField() {
    const scene = this.scene;
    const field = this._activeField;

    // ── Bubble pop VFX sequence ──────────────────────────────────────────

    // SFX: time dilation bubble pop on expiry
    if (scene.sound?.get('time_bubble_pop')) {
      scene.sound.play('time_bubble_pop', { volume: 0.6 });
    }

    // Hitstop: 80ms freeze for dramatic punch
    scene.cameraFX?.hitStop(80);

    // Shockwave: expanding ring from field center
    scene.cameraFX?.triggerShockwave(field.x, field.y);

    // Camera flash: purple-tinted flash (R=0.4, G=0.25, B=1.0 dominant)
    scene.cameraFX?.flash(200, 102, 64, 255);

    // Camera shake: moderate
    scene.cameraFX?.shake(400, 0.025);

    // Particle explosion: dome shatter spray outward
    scene.particles?.burst(field.x, field.y, {
      texture: 'particle_soft',
      count: 40,
      lifespan: 800,
      speed: { min: 150, max: 400 },
      scale: { start: 0.6, end: 0 },
      alpha: { start: 1, end: 0 },
      tint: [0x6644ff, 0xff4444, 0xffffff],
      depth: 20,
    });

    // Ring particles: 20 particles in a circle at dome boundary, moving outward
    const ringCount = 20;
    for (let i = 0; i < ringCount; i++) {
      const angle = (Math.PI * 2 / ringCount) * i;
      const ringX = field.x + Math.cos(angle) * field.radius;
      const ringY = field.y + Math.sin(angle) * field.radius;
      const angleDeg = angle * 180 / Math.PI;

      scene.particles?.burst(ringX, ringY, {
        texture: 'particle_soft',
        count: 1,
        lifespan: 600,
        speed: { min: 100, max: 200 },
        scale: { start: 0.4, end: 0 },
        alpha: { start: 1, end: 0 },
        tint: [0x8866ff],
        angle: { min: angleDeg - 15, max: angleDeg + 15 },
        depth: 20,
      });
    }

    // ── Restore enemy speeds ─────────────────────────────────────────────

    for (const enemy of this._affectedEnemies) {
      if (enemy.active) {
        enemy.setData('timeDilationFactor', 1.0);
      }
    }

    // Restore slowed enemy bullets to full speed
    this._restoreSlowedBullets();

    // Reset scene-level XP multiplier
    scene._timeDilationXPMultiplier = 1.0;

    // ── Player speed boost on expiry ─────────────────────────────────────

    const boost = scene.playerSpeed * TIME_DILATION.SPEED_BOOST_AMOUNT;
    scene.playerStats?.addFlat('playerSpeed', boost);
    scene.time.delayedCall(TIME_DILATION.SPEED_BOOST_DURATION, () => {
      scene.playerStats?.removeFlat('playerSpeed', boost);
    });

    // "ESCAPE!" floating text at player position
    const player = scene.player;
    if (player?.active) {
      this._showEscapeText(player.x, player.y);

      // Blue-white tint on player sprite for boost duration
      player.setTint(0x88ccff);
      scene.time.delayedCall(TIME_DILATION.SPEED_BOOST_DURATION, () => {
        player?.clearTint?.();
      });

      // Emit thrust trail at player position for escape visual
      scene.particles?.emitThrust?.(player.x, player.y);
    }

    // ── Accumulate session stats ─────────────────────────────────────────

    this._totalKillsAllFields += this._totalKillsInField;
    this._totalXPAllFields += this._totalXPInField;

    DebugLogger.instance?.log('TDIL',
      `[TimeDilation] Field expired. Kills inside: ${this._totalKillsInField}, ` +
      `XP earned: ${this._totalXPInField}, enemies affected: ${this._affectedEnemies.size}, ` +
      `session total: ${this._totalKillsAllFields} kills, ${this._totalXPAllFields} XP`);

    // Clear state
    this._activeField = null;
    this._affectedEnemies.clear();
    this._fieldGfx.clear();
  }

  /**
   * Show "ESCAPE!" floating text at player position with float-up-and-fade animation.
   * Yellow, 24px, floats up and fades over 800ms.
   */
  _showEscapeText(x, y) {
    const scene = this.scene;
    const text = scene.add.text(x, y - 60, 'ESCAPE!', {
      fontSize: '24px',
      fontFamily: 'Arial Black, Arial',
      color: '#ffdd00',
      stroke: '#000000',
      strokeThickness: 3,
      align: 'center',
    });
    text.setOrigin(0.5);
    text.setDepth(25);
    text.setScrollFactor(1); // world-space
    text.setScale(0);

    // Quick scale-in then float up and fade
    scene.tweens.add({
      targets: text,
      scale: 1.2,
      duration: 100,
      ease: 'Back.easeOut',
      onComplete: () => {
        scene.tweens.add({
          targets: text,
          scale: 1.0,
          y: text.y - 50,
          alpha: 0,
          duration: 700,
          ease: 'Power2',
          onComplete: () => text.destroy(),
        });
      },
    });
  }

  // ── Internal: Dome rendering ──────────────────────────────────────────

  /**
   * Draw the time dilation dome with layered shimmer rings, rotating perimeter
   * energy dots, and enhanced warning flicker with radius instability.
   *
   * Visual layers (bottom to top):
   * 1. Interior tint fill (very subtle)
   * 2. Dome fill (subtle purple)
   * 3. Concentric shimmer rings at 0.7x, 0.85x, 1.0x radius
   * 4. Rotating perimeter dots (energy boundary effect)
   * 5. Main stroke — pulsing boundary
   * 6. Warning flicker (last 3 seconds): accelerating frequency, red tint, radius oscillation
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

    // Warning state in last 3 seconds
    const isWarning = remaining <= TIME_DILATION.WARNING_TIME_MS;
    let displayRadius = radius;
    let flickerAlpha = 1.0;
    let strokeColor = TIME_DILATION.DOME_STROKE_COLOR;

    if (isWarning) {
      // urgency: 0 at start of warning, 1 at expiry
      const urgency = 1.0 - (remaining / TIME_DILATION.WARNING_TIME_MS);

      // Flicker frequency accelerates with urgency
      const flickerOn = Math.sin(time * (0.01 + urgency * 0.04)) > 0;
      flickerAlpha = flickerOn ? Math.min(1.5, 1.0 + urgency * 0.5) : 0.03;

      // Dome radius oscillates — appears to contract/expand as if about to pop
      displayRadius = radius * (1.0 - urgency * 0.05 * Math.sin(time * 0.03));

      // Stroke color lerps from purple (0x8866ff) to red (0xff4444) based on urgency
      strokeColor = this._lerpColor(TIME_DILATION.DOME_STROKE_COLOR, 0xff4444, urgency);

      // Warning perimeter particles: every 1000ms emit 5-8 red particles on dome edge
      if (time - this._lastWarningPulseTime >= 1000) {
        this._lastWarningPulseTime = time;
        this._emitWarningPulseParticles(x, y, displayRadius);
      }
    }

    // Layer 1: Interior tint fill — very subtle
    gfx.fillStyle(TIME_DILATION.TINT_COLOR, TIME_DILATION.TINT_ALPHA * Math.min(flickerAlpha, 1.0));
    gfx.fillCircle(x, y, displayRadius);

    // Layer 2: Dome main fill
    gfx.fillStyle(TIME_DILATION.DOME_COLOR, TIME_DILATION.DOME_ALPHA * Math.min(flickerAlpha, 1.0));
    gfx.fillCircle(x, y, displayRadius);

    // Layer 3: Concentric shimmer rings — 3 rings with staggered pulsing
    const ringRadii = [0.7, 0.85, 1.0];
    for (let r = 0; r < ringRadii.length; r++) {
      const ringRadius = displayRadius * ringRadii[r];
      const ringAlpha = (0.3 + 0.25 * Math.sin(time * 0.003 + r * 2)) * Math.min(flickerAlpha, 1.0);
      gfx.lineStyle(2, strokeColor, ringAlpha);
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
      const dotAlpha = (0.4 + 0.3 * Math.sin(time * 0.004 + d * 1.5)) * Math.min(flickerAlpha, 1.0);
      const dotColor = isWarning ? strokeColor : 0xaaaaff;
      gfx.fillStyle(dotColor, dotAlpha);
      gfx.fillCircle(dotX, dotY, 3);
    }

    // Layer 5: Main stroke — pulsing boundary (outermost, most visible)
    const shimmerAlpha = (0.6 + 0.3 * Math.sin(time * 0.005)) * Math.min(flickerAlpha, 1.0);
    gfx.lineStyle(TIME_DILATION.DOME_STROKE_WIDTH, strokeColor, shimmerAlpha);
    gfx.strokeCircle(x, y, displayRadius);
  }

  /**
   * Emit 5-8 red warning particles at random positions on the dome perimeter.
   * Called once per second during the warning phase.
   */
  _emitWarningPulseParticles(cx, cy, radius) {
    const count = 5 + Math.floor(Math.random() * 4); // 5-8 particles
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const px = cx + Math.cos(angle) * radius;
      const py = cy + Math.sin(angle) * radius;

      this.scene.particles?.burst(px, py, {
        texture: 'particle_soft',
        count: 1,
        lifespan: 500,
        speed: { min: 20, max: 60 },
        scale: { start: 0.3, end: 0 },
        alpha: { start: 0.8, end: 0 },
        tint: [0xff4444, 0xff6644],
        depth: 7,
      });
    }
  }

  /**
   * Linear interpolate between two hex colors.
   * @param {number} colorA - start color (hex int)
   * @param {number} colorB - end color (hex int)
   * @param {number} t - interpolation factor 0-1
   * @returns {number} interpolated color
   */
  _lerpColor(colorA, colorB, t) {
    const rA = (colorA >> 16) & 0xff;
    const gA = (colorA >> 8) & 0xff;
    const bA = colorA & 0xff;
    const rB = (colorB >> 16) & 0xff;
    const gB = (colorB >> 8) & 0xff;
    const bB = colorB & 0xff;
    const r = Math.round(rA + (rB - rA) * t);
    const g = Math.round(gA + (gB - gA) * t);
    const b = Math.round(bA + (bB - bA) * t);
    return (r << 16) | (g << 8) | b;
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
