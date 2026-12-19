/**
 * AsteroidStorm.js — Asteroid storm environmental hazard.
 *
 * Lifecycle: WARNING (3s countdown) -> ACTIVE (10s spawning) -> COMPLETE
 *
 * Spawns 8-15 asteroids over 10 seconds from random directions outside
 * the camera viewport. Asteroids damage both player and enemies on contact
 * and leave debris fragments at death position (stubs for Phase 33).
 *
 * Entity cap: max 15 asteroids simultaneously (HAZARDS.ASTEROID.MAX_COUNT).
 *
 * Phase 31 — System 7b from phase-c-prompt.md.
 */

import { GAME } from '../../config/constants.js';
import { HAZARDS } from '../../config/constants.js';
import { killEnemy } from '../../utils/CombatUtils.js';
import { DebugLogger } from '../DebugLogger.js';
import { getRunStream } from '../RunRngService.js';

// ── State machine phases ─────────────────────────────────────────────────────
const PHASE_WARNING  = 'WARNING';
const PHASE_ACTIVE   = 'ACTIVE';
const PHASE_COMPLETE = 'COMPLETE';

// ── Warning phase duration ───────────────────────────────────────────────────
const WARNING_DURATION = 3000; // 3 seconds

// ── Out-of-bounds cleanup distance beyond camera viewport ────────────────────
const OOB_PADDING = 1000; // px

// ── Player collision radius estimate ─────────────────────────────────────────
const PLAYER_RADIUS = 30;

export class AsteroidStorm {
  /**
   * @param {Phaser.Scene} scene — the GameScene instance
   * @param {Function} random — seeded random function
   */
  constructor(scene, random) {
    this.scene = scene;
    this.random = random;
    this.cosmeticRandom = getRunStream(scene, 'hazards/asteroid/cosmetic');
    this.type = 'asteroid_storm';

    // State machine
    this._phase = PHASE_WARNING;
    this._elapsed = 0;

    // Asteroid tracking
    /** @type {Phaser.GameObjects.Sprite[]} */
    this._asteroids = [];
    this._totalToSpawn = Math.floor(
      HAZARDS.ASTEROID.SPAWN_COUNT[0] +
      random() * (HAZARDS.ASTEROID.SPAWN_COUNT[1] - HAZARDS.ASTEROID.SPAWN_COUNT[0] + 1)
    );
    this._spawned = 0;
    this._spawnInterval = HAZARDS.ASTEROID.STORM_DURATION / this._totalToSpawn;
    this._spawnAccum = 0;

    // Stats for logging
    this._destroyedByPlayer = 0;
    this._destroyedByEnemy = 0;
    this._debrisCreated = 0;

    // Warning visuals
    this._warningText = null;
    this._warningCountdown = null;

    // Tracks which asteroids already hit something (prevents double-hit)
    this._hitAsteroids = new Set();

    // Start the warning phase
    this._createWarning();
  }

  // ── WARNING PHASE — 3s countdown ───────────────────────────────────────────

  _createWarning() {
    const scene = this.scene;

    this._warningText = scene.add.text(GAME.WIDTH / 2, GAME.HEIGHT / 2 - 30, 'INCOMING ASTEROIDS', {
      fontFamily: 'Arial',
      fontSize: '36px',
      color: '#ff4444',
      fontStyle: 'bold',
      stroke: '#000000',
      strokeThickness: 4,
    }).setOrigin(0.5).setScrollFactor(0).setDepth(200);

    this._warningCountdown = scene.add.text(GAME.WIDTH / 2, GAME.HEIGHT / 2 + 20, '3', {
      fontFamily: 'Arial',
      fontSize: '48px',
      color: '#ffcc00',
      fontStyle: 'bold',
      stroke: '#000000',
      strokeThickness: 4,
    }).setOrigin(0.5).setScrollFactor(0).setDepth(200);
  }

  // ── ASTEROID SPAWNING ──────────────────────────────────────────────────────

  /**
   * Spawn a single asteroid outside the camera viewport aimed roughly
   * toward the viewport center with random spread.
   */
  _spawnAsteroid() {
    const scene = this.scene;

    // Enforce entity cap
    if (this._asteroids.length >= HAZARDS.ASTEROID.MAX_COUNT) return;

    const cam = scene.cameras.main;
    const wv = cam.worldView;

    // Pick a random edge and position along that edge (outside viewport)
    const edge = Math.floor(this.random() * 4); // 0=top, 1=bottom, 2=left, 3=right
    const offset = 200 + this.random() * 300; // 200-500px outside viewport
    let x, y;

    switch (edge) {
      case 0: // top
        x = wv.x + this.random() * wv.width;
        y = wv.y - offset;
        break;
      case 1: // bottom
        x = wv.x + this.random() * wv.width;
        y = wv.y + wv.height + offset;
        break;
      case 2: // left
        x = wv.x - offset;
        y = wv.y + this.random() * wv.height;
        break;
      case 3: // right
        x = wv.x + wv.width + offset;
        y = wv.y + this.random() * wv.height;
        break;
    }

    // Aim roughly toward viewport center with up to 30 degrees spread
    const centerX = wv.x + wv.width / 2;
    const centerY = wv.y + wv.height / 2;
    const baseAngle = Math.atan2(centerY - y, centerX - x);
    const spread = (this.random() - 0.5) * (Math.PI / 6); // +/- 15 degrees = 30 total
    const aimAngle = baseAngle + spread;

    // Speed: 250-500 px/s (faster = more threatening, harder to dodge)
    const speed = 250 + this.random() * 250;
    const vx = Math.cos(aimAngle) * speed;
    const vy = Math.sin(aimAngle) * speed;

    // Pick texture: prefer craftpix meteors (10 variants) over procedural fallback
    const useCraftpix = scene.textures.exists('cp_meteor_1');
    const textureKey = useCraftpix
      ? `cp_meteor_${1 + Math.floor(this.cosmeticRandom() * 10)}`
      : `hazard_asteroid_${Math.floor(this.cosmeticRandom() * 4)}`;

    // Create physics sprite — craftpix meteors are large PNGs, scale to ~40-60px display
    const asteroid = scene.physics.add.sprite(x, y, textureKey)
      .setDepth(12)
      .setAngularVelocity(50 + this.cosmeticRandom() * 150);

    if (useCraftpix) {
      // Scale craftpix meteor to 50-80px display (bigger = more visible threat)
      const targetSize = 50 + this.cosmeticRandom() * 30;
      const maxDim = Math.max(asteroid.width, asteroid.height) || 128;
      asteroid.setScale(targetSize / maxDim);
    } else {
      asteroid.setScale(1.0 + this.cosmeticRandom() * 0.8);
    }

    asteroid.setVelocity(vx, vy);
    asteroid.body.setAllowGravity(false);

    // Store metadata on sprite for collision tracking
    asteroid.setData('hazardAsteroid', true);

    this._asteroids.push(asteroid);
    this._spawned++;
  }

  // ── COLLISION DETECTION ────────────────────────────────────────────────────

  /**
   * Check distance-based overlap between asteroids and entities.
   * Uses circle-to-circle distance checks (cheaper than full physics overlap).
   */
  _checkCollisions() {
    const scene = this.scene;

    for (let i = this._asteroids.length - 1; i >= 0; i--) {
      const asteroid = this._asteroids[i];
      if (!asteroid.active) continue;
      if (this._hitAsteroids.has(asteroid)) continue;

      const ax = asteroid.x;
      const ay = asteroid.y;
      // Use displayWidth for accurate collision — raw width * scaleX may be wrong
      // for craftpix sprites where texture is large but display is scaled down
      const aRadius = (asteroid.displayWidth || 40) / 2;

      // ── Player overlap ──
      if (scene.player?.active) {
        const dx = ax - scene.player.x;
        const dy = ay - scene.player.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < aRadius + PLAYER_RADIUS) {
          this._hitAsteroids.add(asteroid);
          scene.damagePlayer(HAZARDS.ASTEROID.DAMAGE, 'asteroid');
          this._destroyAsteroid(asteroid, i, true);
          this._destroyedByPlayer++;
          continue;
        }
      }

      // ── Enemy overlap (distance check, not full O(n*m)) ──
      // Only check enemies near the asteroid's position for performance
      const enemies = scene.enemies?.getChildren();
      if (enemies) {
        let hitEnemy = false;
        for (const enemy of enemies) {
          if (!enemy.active) continue;
          const edx = ax - enemy.x;
          const edy = ay - enemy.y;
          const eDist = Math.sqrt(edx * edx + edy * edy);
          const eRadius = (enemy.displayWidth || 32) / 2;

          if (eDist < aRadius + eRadius) {
            // Apply damage to enemy
            const hp = enemy.getData('hp') || 0;
            const newHP = hp - HAZARDS.ASTEROID.DAMAGE * 10;
            enemy.setData('hp', newHP);
            if (newHP <= 0) {
              killEnemy(scene, enemy);
            }
            this._hitAsteroids.add(asteroid);
            this._destroyAsteroid(asteroid, i, true);
            this._destroyedByEnemy++;
            hitEnemy = true;
            break;
          }
        }
        if (hitEnemy) continue;
      }
    }
  }

  // ── ASTEROID DESTRUCTION + DEBRIS ──────────────────────────────────────────

  /**
   * Destroy an asteroid with visual feedback and spawn debris stub.
   *
   * @param {Phaser.GameObjects.Sprite} asteroid — the asteroid to destroy
   * @param {number} index — index in _asteroids array
   * @param {boolean} withDebris — whether to create debris at death position
   */
  _destroyAsteroid(asteroid, index, withDebris) {
    const scene = this.scene;
    const x = asteroid.x;
    const y = asteroid.y;

    // SFX: asteroid impact sound on destruction
    if (scene.sound?.get('asteroid_impact')) {
      scene.sound.play('asteroid_impact', { volume: 0.3 });
    }

    // Visual feedback: particle burst (brown/grey rock fragments)
    if (scene.particles) {
      scene.particles.burst(x, y, {
        texture: 'particle_circle',
        count: 4 + Math.floor(this.cosmeticRandom() * 3),
        lifespan: { min: 200, max: 400 },
        speed: { min: 40, max: 120 },
        scale: { start: 0.3, end: 0 },
        alpha: { start: 0.8, end: 0 },
        tint: [0x888888, 0x666666, 0x996644],
        angle: { min: 0, max: 360 },
      });
    }

    // Brief camera shake on asteroid destruction
    scene.cameraFX?.shake(80, 0.004);

    // Spawn debris stub at death position (feeds into Phase 33 crafting)
    if (withDebris) {
      this._spawnDebris(x, y);
    }

    // Remove from tracking
    asteroid.destroy();
    this._asteroids.splice(index, 1);
  }

  /**
   * Spawn a crafting debris fragment via DebrisManager at the given position.
   * Phase 33: replaces the old raw asteroidDebris stub array with the
   * centralized DebrisManager lifecycle (spawn, persist, magnet, inventory).
   *
   * @param {number} x — world X position
   * @param {number} y — world Y position
   */
  _spawnDebris(x, y) {
    const scene = this.scene;
    // Route through DebrisManager for full crafting integration
    scene.debrisManager?.trySpawnDebris(x, y, 'asteroid');
    this._debrisCreated++;
  }

  // ── OUT-OF-BOUNDS CLEANUP ──────────────────────────────────────────────────

  /**
   * Remove asteroids that have traveled far beyond the camera viewport.
   */
  _cleanupOutOfBounds() {
    const cam = this.scene.cameras.main;
    const wv = cam.worldView;

    for (let i = this._asteroids.length - 1; i >= 0; i--) {
      const asteroid = this._asteroids[i];
      if (!asteroid.active) {
        this._asteroids.splice(i, 1);
        continue;
      }

      const ax = asteroid.x;
      const ay = asteroid.y;

      if (ax < wv.x - OOB_PADDING ||
          ax > wv.x + wv.width + OOB_PADDING ||
          ay < wv.y - OOB_PADDING ||
          ay > wv.y + wv.height + OOB_PADDING) {
        asteroid.destroy();
        this._asteroids.splice(i, 1);
      }
    }
  }

  // ── UPDATE (called by HazardManager each frame) ────────────────────────────

  /**
   * Drive the state machine: WARNING -> ACTIVE -> COMPLETE.
   * @param {number} time — Phaser scene time
   * @param {number} delta — ms since last frame
   */
  update(time, delta) {
    if (this._phase === PHASE_COMPLETE) return;

    this._elapsed += delta;

    if (this._phase === PHASE_WARNING) {
      // Slight camera shake buildup during warning
      if (this._elapsed > 1000 && Math.floor(this._elapsed / 500) !== Math.floor((this._elapsed - delta) / 500)) {
        this.scene.cameraFX?.shake(60, 0.003);
      }

      // Update countdown text
      if (this._warningCountdown) {
        const remaining = Math.ceil((WARNING_DURATION - this._elapsed) / 1000);
        this._warningCountdown.setText(String(Math.max(0, remaining)));
      }

      // Transition to ACTIVE
      if (this._elapsed >= WARNING_DURATION) {
        this._phase = PHASE_ACTIVE;
        this._elapsed = 0;
        this._destroyWarningVisuals();
      }
    } else if (this._phase === PHASE_ACTIVE) {
      // Spawn asteroids at evenly distributed intervals
      if (this._spawned < this._totalToSpawn) {
        this._spawnAccum += delta;
        while (this._spawnAccum >= this._spawnInterval && this._spawned < this._totalToSpawn) {
          this._spawnAccum -= this._spawnInterval;
          this._spawnAsteroid();
        }
      }

      // Check collisions every frame
      this._checkCollisions();

      // Cleanup out-of-bounds asteroids
      this._cleanupOutOfBounds();

      // Complete after storm duration AND all asteroids are gone
      if (this._elapsed >= HAZARDS.ASTEROID.STORM_DURATION && this._asteroids.length === 0) {
        this._phase = PHASE_COMPLETE;
        this._logCompletion();
      }
    }
  }

  // ── COMPLETION LOGGING ─────────────────────────────────────────────────────

  _logCompletion() {
    DebugLogger.instance?.log('GAME',
      `HAZARD_COMPLETE: asteroid_storm — total_spawned: ${this._spawned}, ` +
      `destroyed_by_player: ${this._destroyedByPlayer}, ` +
      `destroyed_by_enemy: ${this._destroyedByEnemy}, ` +
      `debris_created: ${this._debrisCreated}`
    );
  }

  // ── COMPLETION CHECK ───────────────────────────────────────────────────────

  /**
   * Returns true when the storm has finished and all asteroids are cleaned up.
   * @returns {boolean}
   */
  isComplete() {
    return this._phase === PHASE_COMPLETE;
  }

  // ── CLEANUP ────────────────────────────────────────────────────────────────

  _destroyWarningVisuals() {
    if (this._warningText) { this._warningText.destroy(); this._warningText = null; }
    if (this._warningCountdown) { this._warningCountdown.destroy(); this._warningCountdown = null; }
  }

  /**
   * Full cleanup — removes all asteroids, warning visuals, and state.
   */
  destroy() {
    this._destroyWarningVisuals();

    for (const asteroid of this._asteroids) {
      if (asteroid.active) asteroid.destroy();
    }
    this._asteroids = [];
    this._hitAsteroids.clear();

    this._phase = PHASE_COMPLETE;
  }
}
