/**
 * GravityWellManager.js — Permanent gravity well map features.
 *
 * Places 8-12 gravity wells across the 19200x10800 world map at fixed positions
 * determined by the seeded random function. Wells have animated distortion rings,
 * pulsing central glow, and ambient particles pulled inward.
 *
 * Detection zones (GRAV-02):
 *   400px — gravitational pull begins (curves player trajectory)
 *   150-250px — slingshot sweet spot (Plan 02 builds on this)
 *   80px — collision damage zone
 *
 * The gravitational pull applies a perpendicular force to the player's velocity,
 * curving their trajectory around the well rather than pulling straight in.
 *
 * Phase 32 — System 1 from phase-c-prompt.md.
 */

import { WORLD, GRAVITY_WELL } from '../config/constants.js';
import { DebugLogger } from './DebugLogger.js';

// ── Collision damage cooldown — prevents instant-death from rapid re-entry ────
const COLLISION_COOLDOWN_MS = 500;

export class GravityWellManager {
  /**
   * @param {Phaser.Scene} scene — the GameScene instance
   * @param {Function} random — seeded random from SeededRandom.js
   */
  constructor(scene, random) {
    this.scene = scene;
    this.random = random;

    /** @type {Array<{ x: number, y: number, pulsePhase: number }>} */
    this.wells = [];

    // World-space Graphics for distortion rings — cleared and redrawn each frame
    this._ringGfx = scene.add.graphics();
    this._ringGfx.setDepth(GRAVITY_WELL.DEPTH);
    this._ringGfx.setScrollFactor(1); // world-space

    // Central glow Graphics — separate layer for alpha control
    this._glowGfx = scene.add.graphics();
    this._glowGfx.setDepth(GRAVITY_WELL.DEPTH + 1);
    this._glowGfx.setScrollFactor(1);

    // Ambient particle state per well (small dots pulled inward)
    this._particles = [];

    // Collision cooldown timer — prevents multiple damage ticks per contact
    this._collisionCooldown = 0;

    // Clean up on scene shutdown
    scene.events.on('shutdown', () => this.destroy());
  }

  // ── Initialization ──────────────────────────────────────────────────────────

  init() {
    this._placeWells();
    this._initParticles();
  }

  // ── Per-frame update ────────────────────────────────────────────────────────

  /**
   * Update visuals, particles, and physics each frame.
   * @param {number} time — Phaser scene time (ms)
   * @param {number} delta — ms since last frame
   */
  update(time, delta) {
    // Tick collision cooldown
    if (this._collisionCooldown > 0) {
      this._collisionCooldown -= delta;
    }

    this._drawRings(time);
    this._drawGlow(time);
    this._updateParticles(delta);
    this._checkPlayerProximity(delta);
  }

  // ── Placement (seeded rejection sampling) ──────────────────────────────────

  /**
   * Place 8-12 gravity wells via seeded random + rejection sampling.
   * Wells must be spaced apart from each other and from totems.
   */
  _placeWells() {
    const count = GRAVITY_WELL.COUNT_MIN +
      Math.floor(this.random() * (GRAVITY_WELL.COUNT_MAX - GRAVITY_WELL.COUNT_MIN + 1));

    for (let i = 0; i < count; i++) {
      let x, y;
      let placed = false;

      for (let attempt = 0; attempt < GRAVITY_WELL.PLACEMENT_ATTEMPTS; attempt++) {
        x = GRAVITY_WELL.MARGIN + this.random() * (WORLD.WIDTH - 2 * GRAVITY_WELL.MARGIN);
        y = GRAVITY_WELL.MARGIN + this.random() * (WORLD.HEIGHT - 2 * GRAVITY_WELL.MARGIN);

        if (!this._tooClose(x, y)) {
          placed = true;
          break;
        }
      }

      // Use last sampled position if all attempts exhausted
      // (19200x10800 world is large enough that overlap is unlikely)
      this.wells.push({
        x, y,
        pulsePhase: this.random() * Math.PI * 2,
      });
    }

    // Log placement to DebugLogger
    const positions = this.wells.map(w => `(${Math.round(w.x)},${Math.round(w.y)})`).join(', ');
    DebugLogger.instance?.log('GAME',
      `GravityWellManager: placed ${this.wells.length} wells at [${positions}]`
    );
  }

  /**
   * Check if (x, y) is too close to any existing well or any totem.
   * @param {number} x — candidate x position
   * @param {number} y — candidate y position
   * @returns {boolean}
   */
  _tooClose(x, y) {
    // Check against existing wells
    for (const w of this.wells) {
      if (Math.hypot(w.x - x, w.y - y) < GRAVITY_WELL.MIN_SPACING) return true;
    }

    // Check against totems from TotemManager
    const totems = this.scene.totemManager?.totems;
    if (totems) {
      for (const t of totems) {
        if (Math.hypot(t.x - x, t.y - y) < GRAVITY_WELL.MIN_TOTEM_SPACING) return true;
      }
    }

    return false;
  }

  // ── Ambient particle initialization ─────────────────────────────────────────

  /**
   * Create ambient particle state for each well.
   * Particles are small dots that drift inward toward the center,
   * respawning at the outer ring when they reach the glow radius.
   */
  _initParticles() {
    for (const well of this.wells) {
      const particles = [];
      for (let i = 0; i < GRAVITY_WELL.PARTICLE_COUNT; i++) {
        particles.push(this._spawnParticle(well));
      }
      this._particles.push(particles);
    }
  }

  /**
   * Create a single ambient particle at a random position within the ring area.
   * @param {{ x: number, y: number }} well
   * @returns {{ x: number, y: number, dist: number, angle: number }}
   */
  _spawnParticle(well) {
    const angle = this.random() * Math.PI * 2;
    const dist = GRAVITY_WELL.GLOW_RADIUS +
      this.random() * (GRAVITY_WELL.RING_MAX_RADIUS - GRAVITY_WELL.GLOW_RADIUS);
    return {
      x: well.x + Math.cos(angle) * dist,
      y: well.y + Math.sin(angle) * dist,
      dist,
      angle,
    };
  }

  // ── Visual rendering ────────────────────────────────────────────────────────

  /**
   * Draw concentric distortion rings that pulse over time for each well.
   * @param {number} time — Phaser scene time (ms)
   */
  _drawRings(time) {
    this._ringGfx.clear();

    for (const well of this.wells) {
      const { x, y, pulsePhase } = well;

      for (let r = 0; r < GRAVITY_WELL.RING_COUNT; r++) {
        // Interpolate ring radius between min and max
        const t = r / (GRAVITY_WELL.RING_COUNT - 1); // 0 = innermost, 1 = outermost
        const baseRadius = GRAVITY_WELL.RING_MIN_RADIUS +
          t * (GRAVITY_WELL.RING_MAX_RADIUS - GRAVITY_WELL.RING_MIN_RADIUS);

        // Pulse radius using sin wave with per-well phase offset
        const pulseMod = Math.sin(time * GRAVITY_WELL.RING_SPEED + pulsePhase + r * 1.2);
        const radius = baseRadius + pulseMod * 15;

        // Outermost rings are more transparent, inner rings more visible
        const alpha = 0.12 + (1 - t) * 0.18 + pulseMod * 0.04;

        this._ringGfx.lineStyle(1.5, GRAVITY_WELL.RING_COLOR, alpha);
        this._ringGfx.strokeCircle(x, y, radius);
      }
    }
  }

  /**
   * Draw central pulsing glow for each well using layered filled circles
   * with decreasing alpha for a radial gradient appearance.
   * @param {number} time — Phaser scene time (ms)
   */
  _drawGlow(time) {
    this._glowGfx.clear();

    for (const well of this.wells) {
      const { x, y, pulsePhase } = well;
      const pulse = 0.5 + 0.5 * Math.sin(time * GRAVITY_WELL.RING_SPEED * 1.5 + pulsePhase);

      // Outer glow layer — large and soft
      this._glowGfx.fillStyle(GRAVITY_WELL.GLOW_COLOR, 0.06 + 0.03 * pulse);
      this._glowGfx.fillCircle(x, y, GRAVITY_WELL.GLOW_RADIUS * 2);

      // Mid glow layer
      this._glowGfx.fillStyle(GRAVITY_WELL.GLOW_COLOR, 0.12 + 0.06 * pulse);
      this._glowGfx.fillCircle(x, y, GRAVITY_WELL.GLOW_RADIUS);

      // Core — bright center
      this._glowGfx.fillStyle(GRAVITY_WELL.GLOW_COLOR, 0.35 + 0.15 * pulse);
      this._glowGfx.fillCircle(x, y, GRAVITY_WELL.GLOW_RADIUS * 0.4);

      // Hot center dot — white-ish
      this._glowGfx.fillStyle(0xaaccff, 0.6 + 0.2 * pulse);
      this._glowGfx.fillCircle(x, y, 8);
    }
  }

  // ── Ambient particle animation ──────────────────────────────────────────────

  /**
   * Update ambient particles — pull them inward, respawn when they reach glow radius.
   * Draw particles directly onto the ring Graphics for efficiency.
   * @param {number} delta — ms since last frame
   */
  _updateParticles(delta) {
    const dt = delta / 1000;

    for (let wi = 0; wi < this.wells.length; wi++) {
      const well = this.wells[wi];
      const particles = this._particles[wi];
      if (!particles) continue;

      for (let pi = 0; pi < particles.length; pi++) {
        const p = particles[pi];

        // Calculate direction toward well center
        const dx = well.x - p.x;
        const dy = well.y - p.y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist < GRAVITY_WELL.GLOW_RADIUS || dist < 1) {
          // Respawn at outer ring edge
          particles[pi] = this._spawnParticle(well);
          continue;
        }

        // Move inward toward center
        const dirX = dx / dist;
        const dirY = dy / dist;
        p.x += dirX * GRAVITY_WELL.PARTICLE_SPEED * dt;
        p.y += dirY * GRAVITY_WELL.PARTICLE_SPEED * dt;
        p.dist = dist;

        // Draw particle as a small cyan dot
        const alpha = 0.3 + 0.4 * (1 - dist / GRAVITY_WELL.RING_MAX_RADIUS);
        this._ringGfx.fillStyle(GRAVITY_WELL.GLOW_COLOR, alpha);
        this._ringGfx.fillCircle(p.x, p.y, 2);
      }
    }
  }

  // ── Player proximity detection and gravity physics ──────────────────────────

  /**
   * Check player distance to each well and apply gravitational pull or collision damage.
   *
   * Pull physics: a perpendicular force that curves the player trajectory around
   * the well, rather than pulling straight toward center. The cross product of
   * the player-to-well vector and velocity vector determines curve direction.
   *
   * @param {number} delta — ms since last frame
   */
  _checkPlayerProximity(delta) {
    const player = this.scene.player;
    if (!player?.active || this.scene.isGameOver) return;

    const dt = delta / 1000; // seconds

    for (const well of this.wells) {
      const dx = well.x - player.x;
      const dy = well.y - player.y;
      const dist = Math.sqrt(dx * dx + dy * dy);

      // Outside detection radius — no effect
      if (dist > GRAVITY_WELL.DETECTION_RADIUS || dist < 1) continue;

      // ── Collision zone (80px) — deal damage ──
      if (dist <= GRAVITY_WELL.COLLISION_RADIUS) {
        if (this._collisionCooldown <= 0) {
          this.scene.damagePlayer(GRAVITY_WELL.COLLISION_DAMAGE, 'gravity_well');
          this._collisionCooldown = COLLISION_COOLDOWN_MS;

          DebugLogger.instance?.log('GAME', 'GRAVITY_WELL_COLLISION', {
            wellX: Math.round(well.x),
            wellY: Math.round(well.y),
            playerDist: Math.round(dist),
          });
        }
      }

      // ── Gravitational pull (within 400px, outside collision) ──
      // Strength interpolates between PULL_STRENGTH and PULL_STRENGTH_MAX
      // based on how close the player is (closer = stronger)
      const pullT = 1 - (dist - GRAVITY_WELL.COLLISION_RADIUS) /
        (GRAVITY_WELL.DETECTION_RADIUS - GRAVITY_WELL.COLLISION_RADIUS);
      const strength = GRAVITY_WELL.PULL_STRENGTH +
        (GRAVITY_WELL.PULL_STRENGTH_MAX - GRAVITY_WELL.PULL_STRENGTH) * Math.max(0, pullT);

      // Direction from player to well center (normalized)
      const toWellX = dx / dist;
      const toWellY = dy / dist;

      // Get player's current velocity
      const vx = player.body?.velocity?.x || 0;
      const vy = player.body?.velocity?.y || 0;
      const speed = Math.sqrt(vx * vx + vy * vy);

      if (speed > 10 && player.body) {
        // Cross product (2D) determines clockwise vs counter-clockwise orbit
        // cross = toWellX * vy - toWellY * vx
        const cross = toWellX * vy - toWellY * vx;
        const sign = cross >= 0 ? 1 : -1;

        // Perpendicular direction — rotated 90 degrees from toWell vector
        // This curves the trajectory rather than pulling straight in
        const perpX = -toWellY * sign;
        const perpY = toWellX * sign;

        // Also add a small radial pull component (30%) to gradually draw player in
        const radialFraction = 0.3;
        const perpFraction = 1 - radialFraction;

        const forceX = (perpX * perpFraction + toWellX * radialFraction) * strength * dt;
        const forceY = (perpY * perpFraction + toWellY * radialFraction) * strength * dt;

        player.body.velocity.x += forceX;
        player.body.velocity.y += forceY;
      } else if (player.body) {
        // Player barely moving — pull straight toward center to get them started
        player.body.velocity.x += toWellX * strength * dt;
        player.body.velocity.y += toWellY * strength * dt;
      }
    }
  }

  // ── Cleanup ────────────────────────────────────────────────────────────────

  /**
   * Destroy all graphics objects, particles, and state.
   */
  destroy() {
    if (this._ringGfx) {
      this._ringGfx.destroy();
      this._ringGfx = null;
    }
    if (this._glowGfx) {
      this._glowGfx.destroy();
      this._glowGfx = null;
    }
    this._particles = [];
    this.wells = [];
  }
}
