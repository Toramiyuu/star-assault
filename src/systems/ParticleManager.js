import Phaser from 'phaser';
import { isReducedMotion } from './AccessibilitySettings.js';

/**
 * ParticleManager — centralized particle system with emitter pooling,
 * counting, and performance budget enforcement (PART-08).
 *
 * Singleton-per-scene: GameScene instantiates as `this.particles`.
 * All downstream particle effects (death bursts, hit sparks, thrust trail,
 * bullet trails, totem ambient, boss warning) go through this manager
 * so total particle count is tracked and capped.
 *
 * Budget thresholds:
 *   - 1000 active particles → warn (logged via DebugLogger)
 *   - 2000 active particles → alert
 *   - 3000 active particles → hard cap (new emitters blocked)
 */

// Performance budget thresholds
const BUDGET_WARN  = 1000;
const BUDGET_ALERT = 2000;
const BUDGET_CAP   = 3000;

// Minimum interval between budget state-change log messages (ms)
const BUDGET_LOG_COOLDOWN = 2000;

export class ParticleManager {
  /**
   * @param {Phaser.Scene} scene — the owning scene (typically GameScene)
   */
  constructor(scene) {
    this.scene = scene;
    this.reducedMotion = isReducedMotion(scene);

    /** @type {Phaser.GameObjects.Particles.ParticleEmitter[]} */
    this._emitters = [];

    /** Cached total alive particle count, refreshed every frame */
    this._particleCount = 0;

    /** Current budget state: 'ok' | 'warn' | 'alert' | 'capped' */
    this._budgetState = 'ok';

    /** Timestamp of last budget log message (throttle spam) */
    this._lastBudgetLog = 0;
  }

  // ── Emitter creation: one-shot burst ───────────────────────────────────────

  /**
   * Create a one-shot burst emitter that auto-destroys after its lifespan.
   *
   * Uses Phaser 3.90 pattern: scene.add.particles(x, y, texture, config)
   * with emitting: false + .explode(count).
   *
   * @param {number} x — world X position
   * @param {number} y — world Y position
   * @param {object} config — particle config overrides
   * @param {string} config.texture — texture key (e.g. 'particle_circle')
   * @param {number} [config.count=10] — number of particles to emit
   * @param {number} [config.lifespan=600] — particle lifespan in ms
   * @param {object} [config.speed] — speed range { min, max }
   * @param {object} [config.scale] — scale tween { start, end }
   * @param {object} [config.alpha] — alpha tween { start, end }
   * @param {number|number[]} [config.tint] — tint color(s)
   * @param {number} [config.blendMode] — Phaser blend mode (defaults to ADD)
   * @param {object} [config.angle] — emission angle range { min, max }
   * @param {number} [config.gravityY] — vertical gravity on particles
   * @param {number} [config.depth] — display depth
   * @returns {Phaser.GameObjects.Particles.ParticleEmitter|null} — null if budget capped
   */
  burst(x, y, config = {}) {
    // Graceful degradation: skip emitter creation when budget is hard-capped
    if (this._budgetState === 'capped') {
      return null;
    }

    const {
      texture = 'particle_circle',
      count = 10,
      lifespan = 600,
      speed = { min: 50, max: 150 },
      scale = { start: 0.5, end: 0 },
      alpha = { start: 1, end: 0 },
      tint,
      blendMode = Phaser.BlendModes.ADD,
      angle,
      gravityY = 0,
      depth,
      frame,
    } = config;

    // Build the emitter config object
    const emitterCfg = {
      speed,
      scale,
      alpha,
      lifespan,
      gravityY,
      emitting: false,
      blendMode,
    };

    if (tint !== undefined) emitterCfg.tint = tint;
    if (angle !== undefined) emitterCfg.angle = angle;
    if (frame !== undefined) emitterCfg.frame = frame;

    const emitter = this.scene.add.particles(x, y, texture, emitterCfg);

    if (depth !== undefined) emitter.setDepth(depth);
    emitter.explode(this.reducedMotion ? Math.min(count, 3) : count);

    // Track the emitter for particle counting
    this._emitters.push(emitter);

    // Auto-destroy after lifespan + buffer so all particles have fully faded
    const destroyDelay = lifespan + 100;
    this.scene.time.delayedCall(destroyDelay, () => {
      if (emitter.scene) emitter.destroy();
      this._untrack(emitter);
    });

    return emitter;
  }

  // ── Emitter creation: continuous stream ────────────────────────────────────

  /**
   * Create a continuous emitter (for thrust trail, totem ambient, etc.).
   * Caller is responsible for managing position and calling .destroy()
   * or stop() when no longer needed.
   *
   * @param {number} x — initial world X
   * @param {number} y — initial world Y
   * @param {object} config — particle config overrides
   * @param {string} config.texture — texture key
   * @param {number} [config.frequency=50] — ms between particle emissions
   * @param {number} [config.lifespan=400] — particle lifespan in ms
   * @param {object} [config.speed] — speed range
   * @param {object} [config.scale] — scale tween
   * @param {object} [config.alpha] — alpha tween
   * @param {number|number[]} [config.tint] — tint color(s)
   * @param {number} [config.blendMode] — blend mode (defaults to ADD)
   * @param {number} [config.depth] — display depth
   * @returns {Phaser.GameObjects.Particles.ParticleEmitter|null}
   */
  continuous(x, y, config = {}) {
    // Soft degradation: if capped, still create but with reduced frequency
    const isCapped = this._budgetState === 'capped';

    const {
      texture = 'particle_soft',
      frequency = 50,
      lifespan = 400,
      speed = { min: 20, max: 60 },
      scale = { start: 0.3, end: 0 },
      alpha = { start: 0.6, end: 0 },
      tint,
      blendMode = Phaser.BlendModes.ADD,
      depth,
      frame,
      quantity,
      gravityY = 0,
      angle,
      maxParticles,
    } = config;

    const emitterCfg = {
      speed,
      scale,
      alpha,
      lifespan,
      gravityY,
      frequency: (isCapped || this.reducedMotion) ? frequency * 3 : frequency, // reduce rate when budget strained or motion is reduced
      emitting: true,
      blendMode,
    };

    if (tint !== undefined) emitterCfg.tint = tint;
    if (angle !== undefined) emitterCfg.angle = angle;
    if (frame !== undefined) emitterCfg.frame = frame;
    if (quantity !== undefined) emitterCfg.quantity = quantity;
    if (maxParticles !== undefined) emitterCfg.maxParticles = maxParticles;

    const emitter = this.scene.add.particles(x, y, texture, emitterCfg);

    if (depth !== undefined) emitter.setDepth(depth);

    this._emitters.push(emitter);
    return emitter;
  }

  // ── Tracking helpers ───────────────────────────────────────────────────────

  /**
   * Remove an emitter from the internal tracking array.
   * Called automatically by burst auto-destroy; continuous callers
   * should call this when they destroy their emitter.
   * @param {Phaser.GameObjects.Particles.ParticleEmitter} emitter
   */
  _untrack(emitter) {
    const idx = this._emitters.indexOf(emitter);
    if (idx !== -1) this._emitters.splice(idx, 1);
  }

  // ── Performance budget (PART-08) ──────────────────────────────────────────

  /**
   * Called every frame from GameScene.update().
   * Counts alive particles across all tracked emitters, prunes destroyed
   * emitters, and enforces 3-tier performance budget via DebugLogger.
   */
  update() {
    let total = 0;

    // Iterate backwards so we can safely splice destroyed emitters
    for (let i = this._emitters.length - 1; i >= 0; i--) {
      const e = this._emitters[i];

      // Prune emitters whose scene reference is gone (already destroyed)
      if (!e.scene) {
        this._emitters.splice(i, 1);
        continue;
      }

      total += e.getAliveParticleCount();
    }

    this._particleCount = total;

    // Budget state transitions with log throttling
    const now = Date.now();
    const canLog = (now - this._lastBudgetLog) >= BUDGET_LOG_COOLDOWN;

    if (total >= BUDGET_CAP) {
      if (this._budgetState !== 'capped' && canLog) {
        this._budgetState = 'capped';
        this._lastBudgetLog = now;
        window.debugLog?.error('PERF', `Particle cap reached: ${total}/${BUDGET_CAP} — new emitters blocked`);
      } else if (this._budgetState !== 'capped') {
        this._budgetState = 'capped';
      }
    } else if (total >= BUDGET_ALERT) {
      if (this._budgetState !== 'alert' && canLog) {
        this._budgetState = 'alert';
        this._lastBudgetLog = now;
        window.debugLog?.warn('PERF', `Particle alert: ${total}/${BUDGET_CAP}`);
      } else if (this._budgetState !== 'alert') {
        this._budgetState = 'alert';
      }
    } else if (total >= BUDGET_WARN) {
      if (this._budgetState !== 'warn' && canLog) {
        this._budgetState = 'warn';
        this._lastBudgetLog = now;
        window.debugLog?.log('PERF', `Particle warning: ${total}/${BUDGET_CAP}`);
      } else if (this._budgetState !== 'warn') {
        this._budgetState = 'warn';
      }
    } else {
      this._budgetState = 'ok';
    }
  }

  // ── Slingshot trail particles (Phase 32 — GRAV-03) ──────────────────────────

  /**
   * Emit orange/yellow elongated energy streak particles trailing behind the
   * player during an active gravitational slingshot maneuver.
   *
   * Cap: max 20 slingshot trail particles active at once (short-lived, 400ms).
   *
   * @param {number} x — player world X
   * @param {number} y — player world Y
   * @param {number} angle — movement angle in degrees (particles emit opposite)
   * @param {number} [count=2] — particles per burst (2 default, 3-4 at sweet-spot center)
   * @param {number[]|null} [tintOverride=null] — optional tint override for exit color shift
   * @returns {Phaser.GameObjects.Particles.ParticleEmitter|null}
   */
  emitSlingshotTrail(x, y, angle, count = 2, tintOverride = null) {
    // Budget check — slingshot trail is decorative, skip when particle budget strained
    if (this._budgetState === 'capped') return null;

    const trailAngle = angle + 180; // opposite to movement direction
    const tints = tintOverride || [0xffaa00, 0xffcc22, 0xffff44];

    return this.burst(x, y, {
      texture: 'particle_soft',
      count: Math.min(count, 4), // cap per-burst
      lifespan: 400,
      speed: { min: 60, max: 100 },
      scale: { start: 0.4, end: 0 },
      alpha: { start: 0.9, end: 0 },
      tint: tints,
      blendMode: Phaser.BlendModes.ADD,
      angle: { min: trailAngle - 20, max: trailAngle + 20 },
      depth: 9,
    });
  }

  // ── Ram trail particles (Phase 34 — SHIELD-02) ──────────────────────────

  /**
   * Emit white-core-to-orange/red trail particles behind the player during
   * active shield ram mode. Throttled by caller to every 30ms.
   *
   * 2-3 particles emitted opposite to player movement direction.
   * Budget-aware: skips emission when particle cap is reached.
   *
   * @param {number} x — player world X
   * @param {number} y — player world Y
   * @param {number} angle — player facing angle in radians
   * @returns {Phaser.GameObjects.Particles.ParticleEmitter|null}
   */
  emitRamTrail(x, y, angle) {
    if (this._budgetState === 'capped') return null;

    // Trail emits opposite to facing direction
    const trailAngleDeg = (angle * 180 / Math.PI) + 180;

    return this.burst(x, y, {
      texture: 'particle_soft',
      count: 3,
      lifespan: 300,
      speed: { min: 60, max: 120 },
      scale: { start: 0.2, end: 0 },
      alpha: { start: 0.9, end: 0 },
      tint: [0xffffff, 0xffcc44, 0xff6622],
      blendMode: Phaser.BlendModes.ADD,
      angle: { min: trailAngleDeg - 15, max: trailAngleDeg + 15 },
      depth: 9,
    });
  }

  // ── Ram impact particles (Phase 34 — SHIELD-02) ────────────────────────

  /**
   * Emit directional impact burst at enemy death position during ram.
   * 8-12 orange-yellow particles spray in the player's movement direction
   * (not radial) for a directional debris look.
   *
   * Budget-aware: skips emission when nearing particle cap.
   *
   * @param {number} x — enemy world X (death position)
   * @param {number} y — enemy world Y (death position)
   * @returns {Phaser.GameObjects.Particles.ParticleEmitter|null}
   */
  emitRamImpact(x, y) {
    // Skip if approaching cap (alert or capped state)
    if (this._budgetState === 'capped' || this._budgetState === 'alert') return null;

    // Get player facing angle for directional spray
    const facing = this.scene.facingAngle ?? -Math.PI / 2;
    const facingDeg = facing * 180 / Math.PI;

    return this.burst(x, y, {
      texture: 'particle_soft',
      count: 10,
      lifespan: 400,
      speed: { min: 80, max: 180 },
      scale: { start: 0.15, end: 0 },
      alpha: { start: 1, end: 0 },
      tint: [0xffaa00, 0xffcc44, 0xff8822],
      blendMode: Phaser.BlendModes.ADD,
      angle: { min: facingDeg - 30, max: facingDeg + 30 }, // directional, not radial
      depth: 10,
    });
  }

  // ── Public API ─────────────────────────────────────────────────────────────

  /**
   * Current total alive particle count across all tracked emitters.
   * Used by DebugLogger for performance snapshots.
   * @returns {number}
   */
  getParticleCount() {
    return this._particleCount;
  }

  /**
   * Current budget state for external consumers that want to adapt behavior.
   * @returns {'ok'|'warn'|'alert'|'capped'}
   */
  getBudgetState() {
    return this._budgetState;
  }

  // ── Cleanup ────────────────────────────────────────────────────────────────

  /**
   * Destroy all tracked emitters. Called on scene shutdown.
   */
  destroy() {
    for (const e of this._emitters) {
      if (e.scene) e.destroy();
    }
    this._emitters.length = 0;
    this._particleCount = 0;
    this._budgetState = 'ok';
  }
}
