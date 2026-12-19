/**
 * DroneManager.js -- Drone companion lifecycle manager.
 *
 * Handles the complete drone pipeline for Ship Debris Crafting (Phase 33 Plan 02):
 *   1. Assembly: droneThresholdReached event triggers a construction animation
 *   2. Orbit: drones orbit the player at 150px radius, evenly spaced
 *   3. Firing: autonomous targeting of nearest enemy every 1-2s
 *   4. Expiry: 60s lifespan with visual countdown (alpha fade in last 10s)
 *   5. Cap: maximum 3 active drones simultaneously
 *
 * Phase 33 -- System 2 from phase-c-prompt.md.
 */

import { DEBRIS } from '../config/constants.js';
import { ENEMY_TYPE_TINTS } from './DebrisManager.js';
import { DebugLogger } from './DebugLogger.js';
import { flashEnemy } from '../utils/CombatUtils.js';
import { registerPlayerAttack, resolvePlayerDamage } from './CombatResolver.js';
import { getRunStream } from './RunRngService.js';

const DEFAULT_TINT = 0xcccccc;

// Damage per drone bullet varies by source enemy type (bomber > diver > grunt)
const DRONE_DAMAGE_BY_TYPE = {
  grunt: 15,
  zigzagger: 18,
  diver: 20,
  formation_leader: 22,
  bomber: 25,
  asteroid: 15,
};
const DEFAULT_DRONE_DAMAGE = 15;

// Bullet physics constants
const BULLET_SPEED = 500;          // px/s
const BULLET_LIFETIME = 1500;      // ms before auto-destroy
const BULLET_HIT_RADIUS = 20;      // px distance check for hit detection
const MAX_BULLETS_PER_DRONE = 3;   // prevent particle explosion
const DRONE_FIRE_RANGE = 400;      // px max targeting distance

export class DroneManager {
  /**
   * @param {Phaser.Scene} scene -- the GameScene instance
   */
  constructor(scene) {
    this.scene = scene;
    this.random = getRunStream(scene, 'companions/drones');
    this.randomInt = this.random.int?.bind(this.random)
      || ((min, max) => min + Math.floor(this.random() * (max - min + 1)));

    /** @type {Object[]} Active drone companion objects */
    this.drones = [];

    /** @type {Object[]} Active drone bullet objects */
    this.bullets = [];

    // Listen for debris threshold event from DebrisManager
    this._onThreshold = (data) => this.assembleDrone(data.type);
    scene.events.on('droneThresholdReached', this._onThreshold);
  }

  // -- Procedural texture generation (call once in GameScene.create) ----------

  /**
   * Generate procedural textures for drone sprite and drone bullet.
   * Uses Graphics API -- no external assets needed.
   *
   * @param {Phaser.Scene} scene
   */
  static createTextures(scene) {
    // Drone sprite — prefer animated spritesheet > static Ludo > procedural
    // When animated spritesheet is available, 'drone_sprite' key is set to the
    // anim sheet so add.sprite() + play() works. Flag for consumers.
    if (!scene.textures.exists('drone_sprite')) {
      if (scene.textures.exists('ludo_drone_anim')) {
        // Use animated spritesheet directly — consumers create via add.sprite()
        scene._droneUseAnim = true;
      } else if (scene.textures.exists('ludo_drone')) {
        scene.textures.addImage(
          'drone_sprite',
          scene.textures.get('ludo_drone').source[0].image,
        );
      } else {
        const size = 24;
        const gfx = scene.add.graphics();

        // Outer glow (soft circle)
        gfx.fillStyle(0xffffff, 0.15);
        gfx.fillCircle(size / 2, size / 2, size / 2);

        // Hexagonal body (6-point shape)
        gfx.fillStyle(0xffffff, 0.8);
        gfx.beginPath();
        const cx = size / 2;
        const cy = size / 2;
        const r = 8;
        for (let i = 0; i < 6; i++) {
          const angle = (Math.PI / 3) * i - Math.PI / 2;
          const px = cx + r * Math.cos(angle);
          const py = cy + r * Math.sin(angle);
          if (i === 0) gfx.moveTo(px, py);
          else gfx.lineTo(px, py);
        }
        gfx.closePath();
        gfx.fillPath();

        // Bright center core
        gfx.fillStyle(0xffffff, 1);
        gfx.fillCircle(cx, cy, 3);

        gfx.generateTexture('drone_sprite', size, size);
        gfx.destroy();
      }
    }

    // 4x4 drone bullet -- small bright circle
    if (!scene.textures.exists('drone_bullet')) {
      const bSize = 4;
      const gfx = scene.add.graphics();
      gfx.fillStyle(0xffffff, 1);
      gfx.fillCircle(bSize / 2, bSize / 2, bSize / 2);
      gfx.generateTexture('drone_bullet', bSize, bSize);
      gfx.destroy();
    }
  }

  // -- Drone assembly ---------------------------------------------------------

  /**
   * Assemble a new drone companion from collected debris of the given type.
   * Plays a construction animation with camera flash, hitstop, particle burst,
   * scale tween, and floating text popup.
   *
   * @param {string} enemyType -- type of enemy debris that triggered assembly
   */
  assembleDrone(enemyType) {
    const scene = this.scene;

    // Enforce maximum drone cap
    if (this.drones.length >= DEBRIS.DRONE_MAX) {
      DebugLogger.instance?.log('GAME', `DRONE_MAX_REACHED: tried=${enemyType} active=${this.drones.length}`);
      return;
    }

    const player = scene.player;
    if (!player?.active) return;

    const tint = ENEMY_TYPE_TINTS[enemyType] || DEFAULT_TINT;
    const totalDrones = this.drones.length + 1;

    // Create the drone sprite at player position, starting at scale 0.
    // Use animated spritesheet when available, otherwise static image.
    const useAnim = scene._droneUseAnim && scene.anims.exists('anim_drone');
    const spriteKey = useAnim ? 'ludo_drone_anim' : 'drone_sprite';
    const sprite = useAnim
      ? scene.add.sprite(player.x, player.y, spriteKey, 0)
      : scene.add.image(player.x, player.y, spriteKey);
    sprite
      .setTint(tint)
      .setDepth(25)
      .setScale(0)
      .setBlendMode(Phaser.BlendModes.ADD);
    if (useAnim) {
      sprite.setDisplaySize(24, 24); // anim spritesheet frame -> 24px display
      sprite.play('anim_drone');
    }
    const droneBaseScale = useAnim
      ? sprite.scaleX // already set by setDisplaySize
      : (sprite.texture.key === '__MISSING')
        ? 1.0
        : Math.min(1.0, 24 / sprite.texture.source[0].width);

    // Build the drone data object
    const drone = {
      sprite,
      type: enemyType,
      orbitAngle: 0, // will be recalculated below
      orbitSpeed: 1.5, // radians/sec
      spawnTime: scene.time.now,
      lastFireTime: 0,
      fireInterval: this.randomInt(DEBRIS.DRONE_FIRE_INTERVAL_MIN, DEBRIS.DRONE_FIRE_INTERVAL_MAX),
      bulletCount: 0, // track active bullets for this drone
    };

    this.drones.push(drone);

    // Recalculate all drone orbit angles to be evenly spaced
    this._redistributeOrbits();

    // SFX: drone assembly sound
    if (scene.sound?.get('drone_assemble')) {
      scene.sound.play('drone_assemble', { volume: 0.4 });
    }

    // -- Construction animation sequence --

    // a. Camera flash (blue, 100ms)
    scene.cameraFX?.flash(100, 68, 136, 255);

    // b. Hitstop 40ms
    scene.cameraFX?.hitStop(40);

    // c. Particle burst at player position (10 particles, matching tint)
    if (scene.particles) {
      scene.particles.burst(player.x, player.y, {
        texture: 'particle_circle',
        count: 10,
        lifespan: { min: 250, max: 400 },
        speed: { min: 60, max: 150 },
        scale: { start: 0.4, end: 0 },
        alpha: { start: 1, end: 0 },
        tint: [tint],
        angle: { min: 0, max: 360 },
      });
    }

    // d. Tween drone sprite: scale 0 -> baseScale with Bounce.easeOut
    scene.tweens.add({
      targets: sprite,
      scaleX: droneBaseScale,
      scaleY: droneBaseScale,
      duration: 400,
      ease: 'Bounce.easeOut',
    });

    // e. Flash text "DRONE ASSEMBLED!" near player (tween up + fade, then destroy)
    const txt = scene.add.text(player.x, player.y - 40, 'DRONE ASSEMBLED!', {
      fontSize: '16px',
      fontFamily: 'monospace',
      color: '#' + tint.toString(16).padStart(6, '0'),
      stroke: '#000000',
      strokeThickness: 3,
    })
      .setOrigin(0.5)
      .setDepth(60);

    scene.tweens.add({
      targets: txt,
      y: txt.y - 50,
      alpha: 0,
      duration: 1000,
      ease: 'Power2',
      onComplete: () => txt.destroy(),
    });

    DebugLogger.instance?.log('GAME',
      `DRONE_ASSEMBLED: type=${enemyType} active=${totalDrones}`
    );
  }

  // -- Per-frame update -------------------------------------------------------

  /**
   * Update all active drones: orbital position, visual countdown, weapon firing.
   * Also updates drone bullets (movement + hit detection).
   *
   * @param {number} time -- Phaser scene time (ms)
   * @param {number} delta -- ms since last frame
   */
  update(time, delta) {
    const player = this.scene.player;
    if (!player?.active) return;

    const deltaSec = delta / 1000;

    // -- Update drones (reverse iteration for safe splice) --
    for (let i = this.drones.length - 1; i >= 0; i--) {
      const drone = this.drones[i];

      // Guard: sprite destroyed externally
      if (!drone.sprite?.active) {
        this.drones.splice(i, 1);
        this._redistributeOrbits();
        continue;
      }

      const age = time - drone.spawnTime;

      // Check expiry (60s lifespan)
      if (age >= DEBRIS.DRONE_DURATION) {
        this._expireDrone(drone, i);
        continue;
      }

      // Update orbit position
      drone.orbitAngle += drone.orbitSpeed * deltaSec;
      const targetX = player.x + Math.cos(drone.orbitAngle) * DEBRIS.DRONE_ORBIT_RADIUS;
      const targetY = player.y + Math.sin(drone.orbitAngle) * DEBRIS.DRONE_ORBIT_RADIUS;

      // Lerp for smooth following (avoids jitter from instant position snapping)
      drone.sprite.x += (targetX - drone.sprite.x) * 0.08;
      drone.sprite.y += (targetY - drone.sprite.y) * 0.08;

      // Visual countdown: alpha fade in last 10 seconds + pulse in last 5 seconds
      const remaining = DEBRIS.DRONE_DURATION - age;
      if (remaining < 5000) {
        // Last 5s: pulse between 0.3 and 0.7
        const pulse = 0.5 + 0.2 * Math.sin(time * 0.01);
        drone.sprite.setAlpha(pulse);
      } else if (remaining < 10000) {
        // Last 10s: linear fade from 1.0 to 0.3
        drone.sprite.setAlpha(0.3 + 0.7 * (remaining / 10000));
      } else {
        drone.sprite.setAlpha(1.0);
      }

      // Attempt to fire at nearest enemy
      if (time - drone.lastFireTime >= drone.fireInterval) {
        this._tryFire(drone, time);
      }
    }

    // -- Update drone bullets (movement + hit detection) --
    this._updateBullets(time, delta);
  }

  // -- Bullet management ------------------------------------------------------

  /**
   * Update all active drone bullets: move by velocity, check enemy collisions,
   * destroy on hit or timeout.
   *
   * @param {number} time
   * @param {number} delta
   * @private
   */
  _updateBullets(time, delta) {
    const deltaSec = delta / 1000;
    const enemies = this.scene.enemies?.getChildren?.() || [];

    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const bullet = this.bullets[i];

      // Guard: image destroyed externally
      if (!bullet.image?.active) {
        this._removeBullet(i, bullet);
        continue;
      }

      // Lifetime check
      if (time - bullet.spawnTime > BULLET_LIFETIME) {
        this._removeBullet(i, bullet);
        continue;
      }

      // Move bullet
      bullet.image.x += bullet.vx * deltaSec;
      bullet.image.y += bullet.vy * deltaSec;

      // Hit detection against active enemies (simple distance check)
      let hit = false;
      for (let j = 0; j < enemies.length; j++) {
        const enemy = enemies[j];
        if (!enemy.active) continue;

        const dx = bullet.image.x - enemy.x;
        const dy = bullet.image.y - enemy.y;
        const distSq = dx * dx + dy * dy;

        if (distSq < BULLET_HIT_RADIUS * BULLET_HIT_RADIUS) {
          // Apply damage
          const damage = DRONE_DAMAGE_BY_TYPE[bullet.droneType] || DEFAULT_DRONE_DAMAGE;
          const weaponId = `ALLY_DRONE_${bullet.droneType || 'UNKNOWN'}`;
          const result = resolvePlayerDamage(this.scene, enemy, {
            weaponId, source: 'drone-projectile', attackId: bullet.attackId,
            finalDamage: damage, critEligible: false, allowLifeSteal: false,
          });
          if (!result.killed) {
            // Only flash if still alive (killEnemy handles its own death VFX)
            flashEnemy(this.scene, enemy, bullet.tint, 50);
          }

          hit = true;
          break;
        }
      }

      if (hit) {
        this._removeBullet(i, bullet);
      }
    }
  }

  /**
   * Remove a bullet from the array and clean up.
   * @param {number} index
   * @param {Object} bullet
   * @private
   */
  _removeBullet(index, bullet) {
    if (bullet.image?.active) bullet.image.destroy();
    // Decrement the source drone's bullet count
    if (bullet.sourceDrone) bullet.sourceDrone.bulletCount--;
    this.bullets.splice(index, 1);
  }

  // -- Weapon firing ----------------------------------------------------------

  /**
   * Attempt to fire a bullet from the given drone at the nearest active enemy.
   * Respects per-drone bullet cap to prevent particle explosion.
   *
   * @param {Object} drone
   * @param {number} time
   * @private
   */
  _tryFire(drone, time) {
    const scene = this.scene;

    // Enforce per-drone bullet cap
    if (drone.bulletCount >= MAX_BULLETS_PER_DRONE) return;

    // Find nearest alive enemy within firing range
    const enemies = scene.enemies?.getChildren?.() || [];
    let nearest = null;
    let nearestDistSq = DRONE_FIRE_RANGE * DRONE_FIRE_RANGE;

    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.active) continue;

      const dx = e.x - drone.sprite.x;
      const dy = e.y - drone.sprite.y;
      const distSq = dx * dx + dy * dy;

      if (distSq < nearestDistSq) {
        nearestDistSq = distSq;
        nearest = e;
      }
    }

    // No target in range -- skip this fire cycle
    if (!nearest) return;

    // Calculate firing angle toward target
    const angle = Math.atan2(nearest.y - drone.sprite.y, nearest.x - drone.sprite.x);
    const tint = ENEMY_TYPE_TINTS[drone.type] || DEFAULT_TINT;

    // Create bullet image
    const img = scene.add.image(drone.sprite.x, drone.sprite.y, 'drone_bullet')
      .setTint(tint)
      .setDepth(22)
      .setBlendMode(Phaser.BlendModes.ADD);

    const bullet = {
      image: img,
      vx: Math.cos(angle) * BULLET_SPEED,
      vy: Math.sin(angle) * BULLET_SPEED,
      spawnTime: time,
      droneType: drone.type,
      tint,
      sourceDrone: drone,
      attackId: registerPlayerAttack(this.scene, `ALLY_DRONE_${drone.type || 'UNKNOWN'}`),
    };

    drone.bulletCount++;
    this.bullets.push(bullet);

    // Update fire timing (randomize next interval for organic feel)
    drone.lastFireTime = time;
    drone.fireInterval = this.randomInt(
      DEBRIS.DRONE_FIRE_INTERVAL_MIN,
      DEBRIS.DRONE_FIRE_INTERVAL_MAX
    );
  }

  // -- Drone expiry -----------------------------------------------------------

  /**
   * Expire a drone that has reached its 60s lifespan.
   * Plays a shrink/fade tween and particle puff, then removes from array.
   *
   * @param {Object} drone
   * @param {number} index -- position in this.drones array
   * @private
   */
  _expireDrone(drone, index) {
    const scene = this.scene;
    const { x, y } = drone.sprite;

    // Remove from array immediately to prevent double-processing
    this.drones.splice(index, 1);

    // Small particle puff at drone position (5 grey particles, fast fade)
    if (scene.particles) {
      scene.particles.burst(x, y, {
        texture: 'particle_circle',
        count: 5,
        lifespan: { min: 100, max: 200 },
        speed: { min: 30, max: 80 },
        scale: { start: 0.3, end: 0 },
        alpha: { start: 0.8, end: 0 },
        tint: [0x888888],
        angle: { min: 0, max: 360 },
      });
    }

    // Shrink + fade tween, then destroy sprite
    scene.tweens.add({
      targets: drone.sprite,
      scaleX: 0,
      scaleY: 0,
      alpha: 0,
      duration: 300,
      ease: 'Power2',
      onComplete: () => {
        if (drone.sprite?.active) drone.sprite.destroy();
      },
    });

    // Recalculate remaining drone orbit angles
    this._redistributeOrbits();

    DebugLogger.instance?.log('GAME',
      `DRONE_EXPIRED: type=${drone.type} remaining=${this.drones.length}`
    );
  }

  // -- Public: force-destroy a drone (boss attacks, etc.) ---------------------

  /**
   * Immediately destroy a drone (e.g. from boss attack).
   * Larger particle burst than natural expiry.
   *
   * @param {Object} drone
   */
  destroyDrone(drone) {
    const scene = this.scene;
    const idx = this.drones.indexOf(drone);
    if (idx < 0) return;

    const { x, y } = drone.sprite;
    this.drones.splice(idx, 1);

    // Larger particle burst (10 particles, red-orange for destruction feel)
    if (scene.particles) {
      scene.particles.burst(x, y, {
        texture: 'particle_circle',
        count: 10,
        lifespan: { min: 200, max: 400 },
        speed: { min: 60, max: 150 },
        scale: { start: 0.5, end: 0 },
        alpha: { start: 1, end: 0 },
        tint: [0xff4444, 0xff8800],
        angle: { min: 0, max: 360 },
      });
    }

    // Immediate destruction
    if (drone.sprite?.active) drone.sprite.destroy();

    this._redistributeOrbits();

    DebugLogger.instance?.log('GAME',
      `DRONE_DESTROYED: type=${drone.type} remaining=${this.drones.length}`
    );
  }

  // -- Reward drone spawn (Phase 38 Plan 02) -----------------------------------

  /**
   * Spawn a reward drone from blackbox decode with extended lifespan.
   * Public API for BlackboxManager to call directly.
   * Uses the same assembly path but with 'blackbox_reward' type and doubled lifespan.
   *
   * @param {number} [lifespanMs=120000] -- drone lifespan in ms (default 120s = 2x normal)
   */
  spawnRewardDrone(lifespanMs = 120000) {
    const scene = this.scene;
    const player = scene.player;
    if (!player?.active) return;

    // Enforce drone cap
    if (this.drones.length >= DEBRIS.DRONE_MAX) {
      DebugLogger.instance?.log('GAME',
        `REWARD_DRONE_CAP: active=${this.drones.length}`);
      return;
    }

    const tint = 0x44ffcc;
    const useAnim = scene._droneUseAnim && scene.anims.exists('anim_drone');
    const rSpriteKey = useAnim ? 'ludo_drone_anim' : 'drone_sprite';
    const sprite = useAnim
      ? scene.add.sprite(player.x, player.y, rSpriteKey, 0)
      : scene.add.image(player.x, player.y, rSpriteKey);
    sprite
      .setTint(tint)
      .setDepth(25)
      .setScale(0)
      .setBlendMode(Phaser.BlendModes.ADD);
    if (useAnim) {
      sprite.setDisplaySize(24, 24);
      sprite.play('anim_drone');
    }
    // Compute base scale for Ludo art (768px -> 24px display)
    const rewardBaseScale = useAnim
      ? sprite.scaleX
      : (sprite.texture.key === '__MISSING')
        ? 1.0
        : Math.min(1.0, 24 / sprite.texture.source[0].width);

    // Offset spawnTime into the future so age < DRONE_DURATION for the extended lifespan.
    // Normal lifespan = DEBRIS.DRONE_DURATION. Extended by shifting spawn time forward.
    const extension = lifespanMs - DEBRIS.DRONE_DURATION;
    const adjustedSpawn = scene.time.now + Math.max(0, extension);

    const drone = {
      sprite,
      type: 'blackbox_reward',
      orbitAngle: 0,
      orbitSpeed: 1.5,
      spawnTime: adjustedSpawn,
      lastFireTime: 0,
      fireInterval: this.randomInt(
        DEBRIS.DRONE_FIRE_INTERVAL_MIN,
        DEBRIS.DRONE_FIRE_INTERVAL_MAX,
      ),
      bulletCount: 0,
    };

    this.drones.push(drone);
    this._redistributeOrbits();

    // Pop-in animation (scale to computed base, not 1.0)
    scene.tweens.add({
      targets: sprite,
      scaleX: rewardBaseScale,
      scaleY: rewardBaseScale,
      duration: 400,
      ease: 'Bounce.easeOut',
    });

    scene.cameraFX?.flash(80, 68, 200, 255);

    DebugLogger.instance?.log('GAME',
      `REWARD_DRONE_SPAWNED: active=${this.drones.length} lifespan=${lifespanMs}ms`);
  }

  // -- Query API --------------------------------------------------------------

  /** @returns {number} Current count of active drones */
  getDroneCount() {
    return this.drones.length;
  }

  /** @returns {Object[]} Copy of active drones array for external inspection */
  getActiveDrones() {
    return [...this.drones];
  }

  // -- Internal helpers -------------------------------------------------------

  /**
   * Redistribute all drone orbit angles to be evenly spaced around 360 degrees.
   * Called after any drone is added or removed.
   * @private
   */
  _redistributeOrbits() {
    const count = this.drones.length;
    if (count === 0) return;

    const step = (Math.PI * 2) / count;
    for (let i = 0; i < count; i++) {
      this.drones[i].orbitAngle = step * i;
    }
  }

  // -- Cleanup ----------------------------------------------------------------

  /**
   * Destroy all drones, bullets, and remove event listeners.
   * Called on GameScene shutdown.
   */
  destroy() {
    // Destroy all drone sprites
    for (const drone of this.drones) {
      if (drone.sprite?.active) drone.sprite.destroy();
    }
    this.drones = [];

    // Destroy all active bullets
    for (const bullet of this.bullets) {
      if (bullet.image?.active) bullet.image.destroy();
    }
    this.bullets = [];

    // Remove event listener
    this.scene.events.off('droneThresholdReached', this._onThreshold);
  }
}
