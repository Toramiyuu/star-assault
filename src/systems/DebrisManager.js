/**
 * DebrisManager.js — Central debris fragment lifecycle manager.
 *
 * Handles the complete debris pipeline for Ship Debris Crafting (Phase 33):
 *   1. Spawn: 30% chance per enemy kill, creates a tinted fragment at death position
 *   2. Persist: fragments float in world-space for 60s, then fade out and despawn
 *   3. Collect: magnet-radius (100px) auto-collection with fly-to-player animation
 *   4. Inventory: per-type tracking, emits 'droneThresholdReached' at 15 same-type
 *   5. Cap: 200 max world fragments — oldest despawn first when exceeded
 *
 * Phase 33 — System 2 from phase-c-prompt.md.
 */

import { DEBRIS } from '../config/constants.js';
import { DebugLogger } from './DebugLogger.js';
import { getRunStream } from './RunRngService.js';

// ── Enemy type -> tint color mapping (exported for DroneManager) ─────────────
export const ENEMY_TYPE_TINTS = {
  grunt: 0xaaaaaa,            // grey metal
  zigzagger: 0x44ff44,        // green
  diver: 0xff4444,            // red
  formation_leader: 0xffaa00, // orange
  bomber: 0xff00ff,           // purple
  asteroid: 0x886644,         // brown (from asteroid storms)
};
const DEFAULT_TINT = 0xcccccc;

export class DebrisManager {
  /**
   * @param {Phaser.Scene} scene — the GameScene instance
   */
  constructor(scene) {
    this.scene = scene;
    this.random = getRunStream(scene, 'drops/debris');
    this.cosmeticRandom = getRunStream(scene, 'drops/debris/cosmetic');

    /** @type {Phaser.GameObjects.Image[]} Active debris fragments in the world */
    this.debris = [];

    /** @type {Object<string, number>} Per-enemy-type collected fragment counts */
    this.inventory = {};
  }

  // ── Procedural texture generation (call once in GameScene.create) ──────────

  /**
   * Generate 12x12 procedural debris fragment texture and a small glow circle.
   * Uses Graphics API — no external assets needed.
   *
   * @param {Phaser.Scene} scene
   */
  static createTextures(scene) {
    // Debris fragment — use Ludo texture if available, otherwise procedural
    if (!scene.textures.exists('debris_fragment')) {
      if (scene.textures.exists('ludo_debris_fragment')) {
        // Alias Ludo art to the key DebrisManager expects
        scene.textures.addImage(
          'debris_fragment',
          scene.textures.get('ludo_debris_fragment').source[0].image,
        );
      } else {
        const size = DEBRIS.SPRITE_SIZE;
        const gfx = scene.add.graphics();
        gfx.fillStyle(0xffffff, 1); // white base, tinted per-type at spawn
        // Irregular polygon (6 points) for a "broken metal shard" look
        gfx.beginPath();
        gfx.moveTo(2, 1);
        gfx.lineTo(8, 0);
        gfx.lineTo(11, 3);
        gfx.lineTo(10, 9);
        gfx.lineTo(5, 11);
        gfx.lineTo(1, 7);
        gfx.closePath();
        gfx.fillPath();
        // Small highlight for depth
        gfx.fillStyle(0xffffff, 0.4);
        gfx.fillRect(4, 3, 3, 2);
        gfx.generateTexture('debris_fragment', size, size);
        gfx.destroy();
      }
    }

    // Glow circle — used for magnet-attraction visual feedback
    if (!scene.textures.exists('debris_glow')) {
      const glowSize = 24;
      const gfx = scene.add.graphics();
      gfx.fillStyle(0xffffff, 0.3);
      gfx.fillCircle(glowSize / 2, glowSize / 2, glowSize / 2);
      gfx.fillStyle(0xffffff, 0.5);
      gfx.fillCircle(glowSize / 2, glowSize / 2, glowSize / 4);
      gfx.generateTexture('debris_glow', glowSize, glowSize);
      gfx.destroy();
    }
  }

  // ── Spawn methods ──────────────────────────────────────────────────────────

  /**
   * Attempt to spawn a debris fragment at the given position.
   * Rolls a 30% chance; on success creates a managed fragment.
   *
   * @param {number} x — world X position
   * @param {number} y — world Y position
   * @param {string} enemyType — type of the killed enemy
   */
  trySpawnDebris(x, y, enemyType) {
    if (this.random() >= DEBRIS.SPAWN_CHANCE) return;
    this._spawnFragment(x, y, enemyType);
  }

  /**
   * Force-spawn a debris fragment (bypasses chance roll).
   * Used by dev tools for testing.
   *
   * @param {number} x — world X position
   * @param {number} y — world Y position
   * @param {string} enemyType — type of the killed enemy
   */
  forceSpawnDebris(x, y, enemyType) {
    this._spawnFragment(x, y, enemyType);
  }

  /**
   * Internal: create a debris fragment Image at the given position.
   * Enforces WORLD_CAP by despawning the oldest fragment if needed.
   *
   * @param {number} x
   * @param {number} y
   * @param {string} enemyType
   * @private
   */
  _spawnFragment(x, y, enemyType) {
    const scene = this.scene;

    // Enforce world cap — remove oldest first
    if (this.debris.length >= DEBRIS.WORLD_CAP) {
      const oldest = this.debris[0];
      if (oldest?.active) oldest.destroy();
      this.debris.splice(0, 1);
    }

    // Create the fragment Image — scale Ludo art (768px source) to 16x16 display
    const useLudo = scene.textures.exists('ludo_debris_fragment');
    const fragment = scene.add.image(x, y, 'debris_fragment')
      .setDepth(15)  // below enemies (20), above background
      .setTint(ENEMY_TYPE_TINTS[enemyType] || DEFAULT_TINT)
      .setRotation(this.cosmeticRandom() * Math.PI * 2);
    if (useLudo) fragment.setDisplaySize(16, 16);

    // Store metadata for lifecycle management
    fragment.setData('enemyType', enemyType);
    fragment.setData('spawnTime', scene.time.now);
    fragment.setData('collected', false);
    fragment.setData('fading', false);

    // Subtle float tween — gentle y oscillation for "drifting in space" feel
    scene.tweens.add({
      targets: fragment,
      y: y + 4,
      duration: 2000,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    this.debris.push(fragment);

    DebugLogger.instance?.log('GAME',
      `DEBRIS_SPAWNED: type=${enemyType} total=${this.debris.length} pos=(${Math.round(x)},${Math.round(y)})`
    );
  }

  // ── Per-frame update ──────────────────────────────────────────────────────

  /**
   * Process debris lifecycle each frame: rotation, lifetime expiry, magnet collection.
   *
   * @param {number} time — Phaser scene time (ms)
   * @param {number} delta — ms since last frame
   */
  update(time, delta) {
    const player = this.scene.player;
    if (!player?.active) return;

    const px = player.x;
    const py = player.y;
    const magnetRadiusSq = DEBRIS.MAGNET_RADIUS * DEBRIS.MAGNET_RADIUS;
    const rotSpeed = DEBRIS.ROTATION_SPEED * (delta / 1000);

    // Iterate in reverse for safe splice removal
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const fragment = this.debris[i];

      // Guard: fragment destroyed externally
      if (!fragment?.active) {
        this.debris.splice(i, 1);
        continue;
      }

      // Skip collected fragments (being tweened toward player)
      if (fragment.getData('collected')) continue;

      // Gentle rotation
      fragment.rotation += rotSpeed;

      const age = time - fragment.getData('spawnTime');

      // Fade-out phase: start fading when within FADE_DURATION of expiry
      if (age > DEBRIS.PERSIST_TIME - DEBRIS.FADE_DURATION && !fragment.getData('fading')) {
        fragment.setData('fading', true);
        this.scene.tweens.add({
          targets: fragment,
          alpha: 0,
          duration: DEBRIS.FADE_DURATION,
        });
      }

      // Expired: destroy and remove
      if (age > DEBRIS.PERSIST_TIME) {
        fragment.destroy();
        this.debris.splice(i, 1);
        continue;
      }

      // Magnet radius collection check (squared distance for performance)
      const dx = px - fragment.x;
      const dy = py - fragment.y;
      const distSq = dx * dx + dy * dy;

      if (distSq < magnetRadiusSq) {
        this._collectDebris(fragment, i);
      }
    }
  }

  // ── Collection ────────────────────────────────────────────────────────────

  /**
   * Collect a debris fragment: tween it toward the player, update inventory,
   * emit events, and check drone threshold.
   *
   * @param {Phaser.GameObjects.Image} fragment
   * @param {number} index — index in this.debris array
   * @private
   */
  _collectDebris(fragment, index) {
    const scene = this.scene;
    const player = scene.player;
    const enemyType = fragment.getData('enemyType') || 'grunt';

    // Mark as collected to prevent double-collection
    fragment.setData('collected', true);

    // SFX: debris collect sound
    if (scene.sound?.get('debris_collect')) {
      scene.sound.play('debris_collect', { volume: 0.2 });
    }

    // Fly-to-player tween: 150ms with scale shrink
    scene.tweens.add({
      targets: fragment,
      x: player.x,
      y: player.y,
      scaleX: 0,
      scaleY: 0,
      duration: 150,
      ease: 'Quad.easeIn',
      onComplete: () => {
        // Update inventory
        if (!this.inventory[enemyType]) this.inventory[enemyType] = 0;
        this.inventory[enemyType]++;
        const count = this.inventory[enemyType];

        // Destroy fragment and remove from array
        if (fragment.active) fragment.destroy();
        const idx = this.debris.indexOf(fragment);
        if (idx >= 0) this.debris.splice(idx, 1);

        // Collection particle burst (3 particles, matching tint)
        if (scene.particles) {
          const tint = ENEMY_TYPE_TINTS[enemyType] || DEFAULT_TINT;
          scene.particles.burst(player.x, player.y, {
            texture: 'particle_circle',
            count: 3,
            lifespan: { min: 150, max: 250 },
            speed: { min: 30, max: 80 },
            scale: { start: 0.25, end: 0 },
            alpha: { start: 1, end: 0 },
            tint: [tint],
            angle: { min: 0, max: 360 },
          });
        }

        DebugLogger.instance?.log('GAME',
          `DEBRIS_COLLECTED: type=${enemyType} count=${count} total_debris=${this.debris.length}`
        );

        // Emit collection event for HUD/UI listeners
        scene.events.emit('debrisCollected', { type: enemyType, count });

        // Check drone threshold: if enough same-type fragments collected, emit build event
        if (count >= DEBRIS.DRONE_THRESHOLD) {
          this.inventory[enemyType] -= DEBRIS.DRONE_THRESHOLD;
          scene.events.emit('droneThresholdReached', { type: enemyType });

          DebugLogger.instance?.log('GAME',
            `DRONE_THRESHOLD_REACHED: type=${enemyType} remaining=${this.inventory[enemyType]}`
          );
        }
      },
    });
  }

  // ── Public query API ──────────────────────────────────────────────────────

  /**
   * @returns {Object<string, number>} Copy of the per-type inventory counts
   */
  getInventory() {
    return { ...this.inventory };
  }

  /**
   * @returns {number} Current count of active debris fragments in the world
   */
  getDebrisCount() {
    return this.debris.length;
  }

  // ── Cleanup ───────────────────────────────────────────────────────────────

  /**
   * Destroy all debris fragments and reset state.
   * Called on GameScene shutdown.
   */
  destroy() {
    for (const fragment of this.debris) {
      if (fragment?.active) fragment.destroy();
    }
    this.debris = [];
    this.inventory = {};
  }
}
