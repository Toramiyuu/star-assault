/**
 * GravityWellManager.js — Permanent gravity well map features with slingshot mechanic.
 *
 * Places 8-12 gravity wells across the 19200x10800 world map at fixed positions
 * determined by the seeded random function. Wells have animated distortion rings,
 * pulsing central glow, and ambient particles pulled inward.
 *
 * Detection zones (GRAV-02):
 *   400px — gravitational pull begins (curves player trajectory)
 *   150-250px — slingshot sweet spot (invulnerability + 3x damage + particle trail)
 *   80px — collision damage zone
 *
 * Slingshot state machine (GRAV-03, GRAV-04):
 *   IDLE -> APPROACHING (within 400px but outside sweet spot)
 *        -> SLINGSHOTTING (sweet spot 150-250px with sufficient speed)
 *        -> EXITING (left sweet spot, 2x tangent speed boost decaying over 2s)
 *        -> IDLE
 *
 * Phase 32 — System 1 from phase-c-prompt.md.
 */

import { WORLD, GRAVITY_WELL } from '../config/constants.js';
import { DebugLogger } from './DebugLogger.js';

// ── Collision damage cooldown — prevents instant-death from rapid re-entry ────
const COLLISION_COOLDOWN_MS = 500;

// ── Slingshot constants from GRAVITY_WELL.SLINGSHOT ──
const SLING = GRAVITY_WELL.SLINGSHOT;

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

    // Slingshot visual effects Graphics — energy arc from well to player
    this._slingshotGfx = scene.add.graphics();
    this._slingshotGfx.setDepth(GRAVITY_WELL.DEPTH + 2);
    this._slingshotGfx.setScrollFactor(1);

    // Ambient particle state per well (small dots pulled inward)
    this._particles = [];

    // Collision cooldown timer — prevents multiple damage ticks per contact
    this._collisionCooldown = 0;

    // ── Slingshot state machine ──────────────────────────────────────────────
    this._slingshotState = 'IDLE';    // IDLE | APPROACHING | SLINGSHOTTING | EXITING
    this._slingshotWell = null;       // reference to the active well object
    this._slingshotStartTime = 0;     // time when SLINGSHOTTING began
    this._slingshotDamageDealt = 0;   // accumulated damage during slingshot
    this._slingshotEntrySpeed = 0;    // player speed magnitude on entry
    this._exitBoostRemaining = 0;     // ms remaining for exit speed boost
    this._exitBoostTotal = 0;         // total ms of exit boost (for decay lerp)
    this._exitVelocity = { x: 0, y: 0 }; // additive exit velocity
    this._invulnGraceRemaining = 0;   // ms of post-exit invulnerability grace
    this._lastTrailEmitTime = 0;      // throttle for slingshot trail particles

    // Ludo planet sprites placed at each well center (if loaded)
    /** @type {Phaser.GameObjects.Image[]} */
    this._planetSprites = [];

    // Track whether gravity pull SFX is currently looping
    this._gravityPullPlaying = false;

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
   * Update visuals, particles, physics, and slingshot state each frame.
   * @param {number} time — Phaser scene time (ms)
   * @param {number} delta — ms since last frame
   */
  update(time, delta) {
    // Tick collision cooldown
    if (this._collisionCooldown > 0) {
      this._collisionCooldown -= delta;
    }

    // Tick invulnerability grace period after slingshot exit
    if (this._invulnGraceRemaining > 0) {
      this._invulnGraceRemaining -= delta;
      if (this._invulnGraceRemaining <= 0) {
        this.scene.isInvulnerable = false;
        this._invulnGraceRemaining = 0;
      }
    }

    this._drawRings(time);
    this._drawGlow(time);
    this._updateParticles(delta);
    this._checkPlayerProximity(time, delta);
    this._updateExitBoost(delta);
    this._drawSlingshotEffects(time);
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

    // Place animated Ludo planet sprites at each well center with full VFX treatment.
    // Priority: animated spritesheet > static image fallback
    const hasAnimPlanet = this.scene.textures.exists('ludo_gravity_planet_anim');
    const hasStaticPlanet = this.scene.textures.exists('ludo_gravity_planet_1');

    /** @type {Phaser.GameObjects.Particles.ParticleEmitter[]} */
    this._orbitEmitters = [];

    for (let i = 0; i < this.wells.length; i++) {
      const well = this.wells[i];
      let sprite;

      if (hasAnimPlanet) {
        sprite = this.scene.add.sprite(well.x, well.y, 'ludo_gravity_planet_anim', 0)
          .setDepth(GRAVITY_WELL.DEPTH - 1)
          .setDisplaySize(128, 128); // larger — gravity wells should feel massive
        if (this.scene.anims.exists('anim_gravity_planet')) {
          sprite.play('anim_gravity_planet');
        }
      } else if (hasStaticPlanet) {
        const key = (i % 2 === 0) ? 'ludo_gravity_planet_1' : 'ludo_gravity_planet_2';
        sprite = this.scene.add.image(well.x, well.y, key)
          .setDepth(GRAVITY_WELL.DEPTH - 1)
          .setDisplaySize(128, 128);
      }

      if (sprite) {
        // Slow rotation — planets feel alive
        this.scene.tweens.add({
          targets: sprite,
          angle: 360,
          duration: 20000 + Math.random() * 15000, // 20-35s per rotation
          repeat: -1,
          ease: 'Linear',
        });

        // preFX glow — purple-blue atmospheric haze around the planet
        if (sprite.preFX) {
          const glow = sprite.preFX.addGlow(
            GRAVITY_WELL.GLOW_COLOR, 4, 0, false, 0.15, 16,
          );
          // Pulsing glow strength
          this.scene.tweens.add({
            targets: glow,
            outerStrength: { from: 3, to: 6 },
            yoyo: true,
            repeat: -1,
            duration: 2000 + Math.random() * 1000,
            ease: 'Sine.easeInOut',
          });
        }

        this._planetSprites.push(sprite);
      }

      // ── Orbiting accretion disk — Phaser particle emitter with circular zone ──
      // Particles spawn in a ring and slowly spiral inward, creating a debris disk
      const particleKey = this.scene.textures.exists('particle_glow')
        ? 'particle_glow'
        : (this.scene.textures.exists('debris_ambient') ? 'debris_ambient' : null);

      if (particleKey) {
        try {
          const emitter = this.scene.add.particles(well.x, well.y, particleKey, {
            speed: { min: 8, max: 25 },
            scale: { start: 0.15, end: 0.02 },
            alpha: { start: 0.5, end: 0 },
            lifespan: { min: 3000, max: 5000 },
            frequency: 120,
            blendMode: Phaser.BlendModes.ADD,
            tint: [0x4488ff, 0x6644cc, 0x2266aa, 0x8866ff],
            emitZone: {
              type: 'edge',
              source: new Phaser.Geom.Circle(0, 0, 120), // ring at 120px radius
              quantity: 24,
            },
            // Radial acceleration inward — particles spiral toward center
            radial: true,
            rotate: { start: 0, end: 360 },
          });
          emitter.setDepth(GRAVITY_WELL.DEPTH - 2); // behind planet sprite
          this._orbitEmitters.push(emitter);
        } catch (_e) {
          // Particle creation may fail on low-end devices
        }
      }

      // ── PointLight at well center — coloured volumetric glow ──
      const wellLight = this.scene.lightManager?.addLight(
        well.x, well.y, 0x4466cc, 300, 0.35,
      );
      if (wellLight) {
        well._pointLight = wellLight;
        this.scene.tweens.add({
          targets: wellLight,
          intensity: { from: 0.25, to: 0.45 },
          yoyo: true,
          repeat: -1,
          duration: 2500,
          ease: 'Sine.easeInOut',
        });
      }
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
   * Update planet sprite tint during active slingshot — the Ludo sprite
   * IS the planet visual, no Graphics glow needed.
   *
   * During active slingshot, the active well's sprite pulses brighter.
   *
   * @param {number} time — Phaser scene time (ms)
   */
  _drawGlow(time) {
    // No more Graphics fillCircle — the Ludo planet sprite IS the visual.
    // Only update planet sprite tint to indicate slingshot state.
    this._glowGfx.clear();

    const isSlingshotting = this._slingshotState === 'SLINGSHOTTING';

    for (let i = 0; i < this.wells.length; i++) {
      const sprite = this._planetSprites[i];
      if (!sprite?.active) continue;

      const well = this.wells[i];
      const isActiveWell = isSlingshotting && well === this._slingshotWell;

      if (isActiveWell) {
        // Pulse the sprite brighter during slingshot (blue-white tint)
        const pulse = 0.5 + 0.5 * Math.sin(time * 0.005);
        sprite.setTint(Phaser.Display.Color.GetColor(
          Math.round(100 + 155 * pulse),
          Math.round(170 + 85 * pulse),
          255,
        ));
        // displaySize-safe scale boost — 128px base * 1.15
        sprite.setDisplaySize(148, 148);
        // Boost the PointLight during slingshot
        if (well._pointLight) well._pointLight.intensity = 0.7;
      } else {
        sprite.clearTint();
        sprite.setDisplaySize(128, 128);
        // Normal PointLight intensity (tween handles pulsing)
      }
    }
  }

  /**
   * Draw slingshot visual effects — energy arc from active well to player
   * during SLINGSHOTTING state.
   * @param {number} time — Phaser scene time (ms)
   */
  _drawSlingshotEffects(time) {
    this._slingshotGfx.clear();

    if (this._slingshotState !== 'SLINGSHOTTING' || !this._slingshotWell) return;

    const well = this._slingshotWell;
    const player = this.scene.player;
    if (!player?.active) return;

    // Faint connecting energy arc from well center toward player
    const pulse = 0.5 + 0.5 * Math.sin(time * 0.005);
    this._slingshotGfx.lineStyle(2, 0x66aaff, 0.1 + 0.05 * pulse);
    this._slingshotGfx.beginPath();
    this._slingshotGfx.moveTo(well.x, well.y);
    this._slingshotGfx.lineTo(player.x, player.y);
    this._slingshotGfx.strokePath();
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

  // ── Player proximity detection, gravity physics, and slingshot logic ────────

  /**
   * Check player distance to each well and apply gravitational pull, collision
   * damage, and slingshot state transitions.
   *
   * Pull physics: a perpendicular force that curves the player trajectory around
   * the well, rather than pulling straight toward center. The cross product of
   * the player-to-well vector and velocity vector determines curve direction.
   *
   * @param {number} time — Phaser scene time (ms)
   * @param {number} delta — ms since last frame
   */
  _checkPlayerProximity(time, delta) {
    const player = this.scene.player;
    if (!player?.active || this.scene.isGameOver) return;

    const dt = delta / 1000; // seconds

    // Get player speed magnitude for slingshot threshold check
    const vx = player.body?.velocity?.x || 0;
    const vy = player.body?.velocity?.y || 0;
    const playerSpeedMag = Math.sqrt(vx * vx + vy * vy);
    const baseSpeed = this.scene.playerSpeed || 300;

    // Track whether any well has the player in sweet spot this frame
    let inSweetSpot = false;
    let sweetSpotWell = null;
    let sweetSpotDist = 0;

    for (const well of this.wells) {
      const dx = well.x - player.x;
      const dy = well.y - player.y;
      const dist = Math.sqrt(dx * dx + dy * dy);

      // Outside detection radius — no effect
      if (dist > GRAVITY_WELL.DETECTION_RADIUS || dist < 1) continue;

      // ── Collision zone (80px) — deal damage ──
      if (dist <= GRAVITY_WELL.COLLISION_RADIUS) {
        // If slingshotting and player moved too close, cancel slingshot
        if (this._slingshotState === 'SLINGSHOTTING' && well === this._slingshotWell) {
          this._cancelSlingshot(time);
        }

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

      // ── Sweet spot check (150-250px) ──
      if (dist >= GRAVITY_WELL.SWEET_SPOT_MIN && dist <= GRAVITY_WELL.SWEET_SPOT_MAX) {
        inSweetSpot = true;
        sweetSpotWell = well;
        sweetSpotDist = dist;
      }

      // ── Gravitational pull (within 400px, outside collision) ──
      // SKIP gravity pull during slingshot exit — player is boosting away
      if (this._slingshotState === 'EXITING') continue;

      const pullT = 1 - (dist - GRAVITY_WELL.COLLISION_RADIUS) /
        (GRAVITY_WELL.DETECTION_RADIUS - GRAVITY_WELL.COLLISION_RADIUS);
      const strength = GRAVITY_WELL.PULL_STRENGTH +
        (GRAVITY_WELL.PULL_STRENGTH_MAX - GRAVITY_WELL.PULL_STRENGTH) * Math.max(0, pullT);

      // Direction from player to well center (normalized)
      const toWellX = dx / dist;
      const toWellY = dy / dist;

      if (playerSpeedMag > 10 && player.body) {
        // Cross product (2D) determines clockwise vs counter-clockwise orbit
        const cross = toWellX * vy - toWellY * vx;
        const sign = cross >= 0 ? 1 : -1;

        // Perpendicular direction — rotated 90 degrees from toWell vector
        const perpX = -toWellY * sign;
        const perpY = toWellX * sign;

        // Also add a small radial pull component (30%) to gradually draw player in
        const radialFraction = 0.3;
        const perpFraction = 1 - radialFraction;

        const forceX = (perpX * perpFraction + toWellX * radialFraction) * strength * dt;
        const forceY = (perpY * perpFraction + toWellY * radialFraction) * strength * dt;

        player.body.velocity.x += forceX;
        player.body.velocity.y += forceY;
        // Cap velocity to prevent runaway acceleration — reduced from 600 to 400
        // to stop gravity pull from pushing player to world corners
        const maxVel = 400;
        const velMag = Math.hypot(player.body.velocity.x, player.body.velocity.y);
        if (velMag > maxVel) {
          player.body.velocity.x = (player.body.velocity.x / velMag) * maxVel;
          player.body.velocity.y = (player.body.velocity.y / velMag) * maxVel;
        }
      } else if (player.body) {
        // Player barely moving — pull straight toward center to get them started
        player.body.velocity.x += toWellX * strength * dt;
        player.body.velocity.y += toWellY * strength * dt;
      }
    }

    // ── Gravity pull SFX: loop while player is within any well's detection radius ──
    const inAnyWell = this.wells.some(well => {
      const wdx = well.x - player.x;
      const wdy = well.y - player.y;
      return Math.sqrt(wdx * wdx + wdy * wdy) <= GRAVITY_WELL.DETECTION_RADIUS;
    });

    if (inAnyWell && !this._gravityPullPlaying) {
      if (this.scene.sound?.get('gravity_pull')) {
        this.scene.sound.play('gravity_pull', { volume: 0.3, loop: true });
        this._gravityPullPlaying = true;
      }
    } else if (!inAnyWell && this._gravityPullPlaying) {
      const pullSfx = this.scene.sound?.get('gravity_pull');
      if (pullSfx) pullSfx.stop();
      this._gravityPullPlaying = false;
    }

    // ── Slingshot state machine transitions ──────────────────────────────────
    this._updateSlingshotState(time, delta, inSweetSpot, sweetSpotWell, sweetSpotDist,
      playerSpeedMag, baseSpeed);
  }

  /**
   * Slingshot state machine — handles transitions between IDLE, APPROACHING,
   * SLINGSHOTTING, and EXITING states.
   *
   * @param {number} time — Phaser scene time (ms)
   * @param {number} delta — ms since last frame
   * @param {boolean} inSweetSpot — player is within 150-250px of some well
   * @param {object|null} sweetSpotWell — the well the player is in sweet spot of
   * @param {number} sweetSpotDist — distance to that well center
   * @param {number} playerSpeedMag — player speed magnitude
   * @param {number} baseSpeed — base player speed from scene
   */
  _updateSlingshotState(time, delta, inSweetSpot, sweetSpotWell, sweetSpotDist,
    playerSpeedMag, baseSpeed) {
    const scene = this.scene;
    const player = scene.player;
    if (!player?.active) return;

    switch (this._slingshotState) {
      case 'IDLE':
      case 'APPROACHING': {
        // Transition to SLINGSHOTTING when in sweet spot with sufficient speed
        const speedThreshold = baseSpeed * SLING.SPEED_THRESHOLD_PCT;
        if (inSweetSpot && playerSpeedMag >= speedThreshold) {
          this._slingshotState = 'SLINGSHOTTING';
          this._slingshotWell = sweetSpotWell;
          this._slingshotStartTime = time;
          this._slingshotDamageDealt = 0;
          this._slingshotEntrySpeed = playerSpeedMag;

          // Activate slingshot bonuses
          scene.isInvulnerable = true;
          scene.slingshotDamageMultiplier = SLING.DAMAGE_MULTIPLIER;
        } else if (inSweetSpot) {
          // In sweet spot but too slow — just approaching
          this._slingshotState = 'APPROACHING';
        }
        break;
      }

      case 'SLINGSHOTTING': {
        // Check if player has left sweet spot
        if (!inSweetSpot || sweetSpotWell !== this._slingshotWell) {
          const well = this._slingshotWell;
          const dx = well.x - player.x;
          const dy = well.y - player.y;
          const dist = Math.sqrt(dx * dx + dy * dy);

          if (dist > GRAVITY_WELL.SWEET_SPOT_MAX) {
            // Exited outward — trigger slingshot exit boost
            this._triggerSlingshotExit(time, player, well);
          } else if (dist < GRAVITY_WELL.SWEET_SPOT_MIN) {
            // Moved too close — collision zone handles damage, cancel slingshot
            this._cancelSlingshot(time);
          }
        } else {
          // Still in sweet spot — camera shake builds gradually
          scene.cameraFX?.shake(100, 0.002);

          // Emit slingshot trail particles (throttled to every 30ms)
          if (time - this._lastTrailEmitTime >= 30) {
            this._lastTrailEmitTime = time;
            this._emitSlingshotTrail(player, sweetSpotDist);
          }
        }
        break;
      }

      case 'EXITING': {
        // Exit boost is handled in _updateExitBoost()
        // Transition back to IDLE handled there when boost expires
        break;
      }
    }
  }

  /**
   * Trigger slingshot exit: calculate tangent direction, apply 2x speed boost,
   * and log metrics.
   *
   * @param {number} time — current time
   * @param {Phaser.GameObjects.Image} player — the player sprite
   * @param {{ x: number, y: number }} well — the gravity well being exited
   */
  _triggerSlingshotExit(time, player, well) {
    const scene = this.scene;
    const baseSpeed = scene.playerSpeed || 300;

    // Calculate tangent direction: perpendicular to the well-to-player vector
    // in the direction the player was orbiting
    const dx = player.x - well.x;
    const dy = player.y - well.y;
    const dist = Math.sqrt(dx * dx + dy * dy) || 1;

    // Normalized well-to-player direction
    const dirX = dx / dist;
    const dirY = dy / dist;

    // Use player velocity to determine orbit direction (same cross product as gravity)
    const vx = player.body?.velocity?.x || 0;
    const vy = player.body?.velocity?.y || 0;
    const cross = dirX * vy - dirY * vx;
    const sign = cross >= 0 ? 1 : -1;

    // Tangent direction: perpendicular to radial direction in orbit direction
    const tangentX = -dirY * sign;
    const tangentY = dirX * sign;

    // Apply 2x speed boost in tangent direction
    const exitSpeed = baseSpeed * SLING.EXIT_SPEED_MULTIPLIER;
    this._exitVelocity.x = tangentX * exitSpeed;
    this._exitVelocity.y = tangentY * exitSpeed;
    this._exitBoostRemaining = SLING.EXIT_BOOST_DURATION;
    this._exitBoostTotal = SLING.EXIT_BOOST_DURATION;

    // Transition to EXITING state
    this._slingshotState = 'EXITING';

    // Brief invulnerability grace period after exit
    this._invulnGraceRemaining = SLING.INVULN_GRACE_MS;
    // scene.isInvulnerable remains true during grace, turned off in update()

    // Reset damage multiplier
    scene.slingshotDamageMultiplier = 1.0;

    // Log slingshot completion to DebugLogger
    const durationMs = time - this._slingshotStartTime;
    const exitSpeedMag = Math.sqrt(
      this._exitVelocity.x * this._exitVelocity.x +
      this._exitVelocity.y * this._exitVelocity.y
    );

    DebugLogger.instance?.log('GAME', 'SLINGSHOT_COMPLETE', {
      entrySpeed: Math.round(this._slingshotEntrySpeed),
      exitSpeed: Math.round(exitSpeedMag),
      damageDealt: Math.round(this._slingshotDamageDealt),
      durationMs: Math.round(durationMs),
      wellX: Math.round(well.x),
      wellY: Math.round(well.y),
    });

    // SFX: whoosh on slingshot exit
    if (this.scene.sound?.get('slingshot_whoosh')) {
      this.scene.sound.play('slingshot_whoosh', { volume: 0.5 });
    }

    // Shield Surf synergy: slingshot exit auto-triggers ram mode (SHIELD-04)
    if (scene.shieldSurfManager?.isRamReady()) {
      scene.shieldSurfManager.triggerRamFromSlingshot(exitSpeedMag);
    }

    // Reset slingshot well reference
    this._slingshotWell = null;
  }

  /**
   * Cancel slingshot — player moved too close (collision zone).
   * Removes invulnerability and damage multiplier without exit boost.
   * @param {number} time — current time (unused, reserved for logging)
   */
  _cancelSlingshot(_time) {
    this._slingshotState = 'IDLE';
    this.scene.isInvulnerable = false;
    this.scene.slingshotDamageMultiplier = 1.0;
    this._slingshotWell = null;
  }

  /**
   * Update exit velocity boost — decays linearly over EXIT_BOOST_DURATION.
   * Drives the physics body velocity directly so Arcade Physics doesn't override it.
   * @param {number} delta — ms since last frame
   */
  _updateExitBoost(delta) {
    if (this._slingshotState !== 'EXITING' || this._exitBoostRemaining <= 0) return;

    const player = this.scene.player;
    if (!player?.active) return;

    // Linear decay factor: 1.0 at start, 0.0 at end of boost
    const decayFactor = this._exitBoostRemaining / this._exitBoostTotal;

    // Drive the physics body — setting position directly fights Arcade Physics and
    // leaves the player stationary relative to gravity when the boost ends.
    if (player.body) {
      player.body.velocity.x = this._exitVelocity.x * decayFactor;
      player.body.velocity.y = this._exitVelocity.y * decayFactor;
    }

    this._exitBoostRemaining -= delta;

    // Emit trail particles during exit (reduced rate: every 60ms)
    const time = this.scene.time?.now || 0;
    if (time - this._lastTrailEmitTime >= 60) {
      this._lastTrailEmitTime = time;
      // Exit trail: white-ish color shift
      this._emitExitTrail(player, decayFactor);
    }

    if (this._exitBoostRemaining <= 0) {
      this._slingshotState = 'IDLE';
      this._exitBoostRemaining = 0;
      // Don't zero velocity — decay brings it to near-zero naturally, and any
      // residual carries the player away from the well so gravity can't trap them.
      this._exitVelocity.x = 0;
      this._exitVelocity.y = 0;
    }
  }

  // ── Slingshot particle trail ───────────────────────────────────────────────

  /**
   * Emit orange/yellow slingshot trail particles behind the player
   * during active SLINGSHOTTING state.
   *
   * Uses ParticleManager.emitSlingshotTrail() for centralized particle management.
   * Intensifies closer to the center of the sweet spot (dist closer to 150px).
   *
   * @param {Phaser.GameObjects.Image} player — the player sprite
   * @param {number} sweetSpotDist — distance to well center
   */
  _emitSlingshotTrail(player, sweetSpotDist) {
    const pm = this.scene.particles;
    if (!pm?.emitSlingshotTrail) return;

    // Particle count scales with proximity to sweet-spot center
    // Center of sweet spot is at (150+250)/2 = 200px
    // Closer to 150px = more intense (3-4 particles vs 2)
    const sweetCenter = (GRAVITY_WELL.SWEET_SPOT_MIN + GRAVITY_WELL.SWEET_SPOT_MAX) / 2;
    const proximity = 1 - Math.abs(sweetSpotDist - sweetCenter) /
      ((GRAVITY_WELL.SWEET_SPOT_MAX - GRAVITY_WELL.SWEET_SPOT_MIN) / 2);
    const count = proximity > 0.5 ? 4 : 2;

    // Trail angle: opposite to player movement direction
    const vx = player.body?.velocity?.x || 0;
    const vy = player.body?.velocity?.y || 0;
    const speed = Math.sqrt(vx * vx + vy * vy);
    const moveAngleDeg = speed > 10
      ? Math.atan2(vy, vx) * (180 / Math.PI)
      : -90; // default: facing up

    pm.emitSlingshotTrail(player.x, player.y, moveAngleDeg, count);
  }

  /**
   * Emit exit trail particles — color shifts from orange to white as boost decays.
   * Uses ParticleManager.emitSlingshotTrail() with tint override for color shift.
   *
   * @param {Phaser.GameObjects.Image} player — the player sprite
   * @param {number} decayFactor — 1.0 = full boost, 0.0 = boost expired
   */
  _emitExitTrail(player, decayFactor) {
    const pm = this.scene.particles;
    if (!pm?.emitSlingshotTrail) return;

    // Color shift: orange at full boost, white near end
    const tints = decayFactor > 0.5
      ? [0xffaa00, 0xffcc44]
      : [0xffffff, 0xddddff];

    const vx = this._exitVelocity.x;
    const vy = this._exitVelocity.y;
    const speed = Math.sqrt(vx * vx + vy * vy);
    const moveAngleDeg = speed > 10
      ? Math.atan2(vy, vx) * (180 / Math.PI)
      : -90;

    pm.emitSlingshotTrail(player.x, player.y, moveAngleDeg, 2, tints);
  }

  // ── Public API for damage tracking during slingshot ────────────────────────

  /**
   * Track damage dealt during an active slingshot for metrics logging.
   * Called externally from damage pipeline.
   * @param {number} amount — damage dealt
   */
  trackSlingshotDamage(amount) {
    if (this._slingshotState === 'SLINGSHOTTING') {
      this._slingshotDamageDealt += amount;
    }
  }

  // ── Cleanup ────────────────────────────────────────────────────────────────

  /**
   * Destroy all graphics objects, particles, and state.
   */
  destroy() {
    // Stop looping gravity pull SFX
    if (this._gravityPullPlaying) {
      const pullSfx = this.scene?.sound?.get('gravity_pull');
      if (pullSfx) pullSfx.stop();
      this._gravityPullPlaying = false;
    }

    if (this._ringGfx) {
      this._ringGfx.destroy();
      this._ringGfx = null;
    }
    if (this._glowGfx) {
      this._glowGfx.destroy();
      this._glowGfx = null;
    }
    if (this._slingshotGfx) {
      this._slingshotGfx.destroy();
      this._slingshotGfx = null;
    }
    this._particles = [];

    // Destroy orbit particle emitters
    if (this._orbitEmitters) {
      for (const emitter of this._orbitEmitters) {
        if (emitter?.active) emitter.destroy();
      }
      this._orbitEmitters = [];
    }

    // Destroy well PointLights
    for (const well of this.wells) {
      if (well._pointLight) {
        this.scene.lightManager?._returnToPool(well._pointLight);
      }
    }

    this.wells = [];

    // Destroy Ludo planet sprites (kills rotation tweens automatically)
    for (const sprite of this._planetSprites) {
      if (sprite?.active) {
        this.scene.tweens.killTweensOf(sprite);
        sprite.destroy();
      }
    }
    this._planetSprites = [];
  }
}
