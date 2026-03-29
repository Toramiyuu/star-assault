/**
 * BeaconManager.js -- Beacon Network placement and zone effects manager.
 *
 * Implements the first half of System 8 (phase-c-prompt.md):
 *   1. Level-gated placement: unlocks at level 5, earn 1 every 3 levels, max 9
 *   2. Zone effects: -30% spawn rate + +15% weapon damage inside 200px radius
 *   3. Procedural beacon visuals with pulsing radius circle and upward light beam
 *   4. Minimap integration via scene.beaconManager.getBeacons()
 *   5. DebugLogger integration for all placement events
 *
 * Phase 36 Plan 01 -- foundation for Plan 02's territory system (triangle
 * detection, energy beams, auto-turrets, HP regen, XP gen) and beacon combat
 * (health, enemy targeting, repair).
 */

import { BEACON, GAME } from '../config/constants.js';
import { DebugLogger } from './DebugLogger.js';

export class BeaconManager {
  /**
   * @param {Phaser.Scene} scene - The game scene
   * @param {Function} random - Seeded random function
   */
  constructor(scene, random) {
    this.scene = scene;
    this.random = random;

    // Beacon state
    this._beacons = [];          // array of placed beacon objects
    this._availableCount = 0;    // beacons available to place
    this._totalPlaced = 0;       // total placed this run
    this._lastLevelChecked = 0;  // track last level for earning beacons

    // Graphics layers -- zone radius circles below player, beacon sprites above
    this._gfx = scene.add.graphics().setDepth(6);        // pulsing radius + light beam
    this._beaconGfx = scene.add.graphics().setDepth(7);  // beacon body rendering

    // HUD notification state -- prevent spamming
    this._notificationShown = false;
  }

  /**
   * Generate procedural textures for beacons and turret placeholder.
   * Called once during GameScene.create() before instantiation.
   * @param {Phaser.Scene} scene
   */
  static createTextures(scene) {
    const size = BEACON.SPRITE_SIZE;

    // 24x24 procedural beacon texture: sci-fi pylon with glowing top node
    if (!scene.textures.exists('beacon_base')) {
      const g = scene.add.graphics();

      // Narrow base (dark metallic)
      g.fillStyle(0x336666, 1);
      g.fillRect(size * 0.35, size * 0.55, size * 0.30, size * 0.45);

      // Mid-section (lighter metallic)
      g.fillStyle(0x448888, 1);
      g.fillRect(size * 0.30, size * 0.35, size * 0.40, size * 0.25);

      // Top node glow (cyan core)
      g.fillStyle(0x00ccff, 1);
      g.fillCircle(size * 0.5, size * 0.25, size * 0.18);

      // Inner bright core
      g.fillStyle(0xaaffff, 1);
      g.fillCircle(size * 0.5, size * 0.25, size * 0.08);

      g.generateTexture('beacon_base', size, size);
      g.destroy();
    }

    // 8x8 turret placeholder for Plan 02
    if (!scene.textures.exists('beacon_turret')) {
      const g = scene.add.graphics();
      g.fillStyle(0x44aacc, 1);
      g.fillRect(1, 1, 6, 6);
      g.fillStyle(0x88ddff, 1);
      g.fillCircle(4, 4, 2);
      g.generateTexture('beacon_turret', 8, 8);
      g.destroy();
    }
  }

  /**
   * Main update loop -- check level milestones, draw visuals, apply zone effects.
   * @param {number} time - Current game time in ms
   * @param {number} _delta - Frame delta (unused, kept for API consistency)
   */
  update(time, _delta) {
    this._checkLevelMilestones();
    this._drawBeacons(time);
    this._updateZoneEffects();
  }

  /**
   * Check if player reached a new level milestone and award a beacon.
   * Unlock at level 5, then every EARN_INTERVAL levels (8, 11, 14, ...).
   */
  _checkLevelMilestones() {
    const currentLevel = this.scene.xpManager?.level ?? 0;
    if (currentLevel <= this._lastLevelChecked) return;

    // Process all levels we may have skipped (e.g., multi-level gain)
    for (let lvl = this._lastLevelChecked + 1; lvl <= currentLevel; lvl++) {
      if (lvl < BEACON.UNLOCK_LEVEL) continue;

      // Level 5 is the first unlock, then every EARN_INTERVAL levels after
      const levelsAfterUnlock = lvl - BEACON.UNLOCK_LEVEL;
      if (levelsAfterUnlock % BEACON.EARN_INTERVAL === 0) {
        // Earn a beacon if we haven't hit the cap
        const canEarn = BEACON.MAX_BEACONS - this._totalPlaced - this._availableCount;
        if (canEarn > 0) {
          this._availableCount++;
          this._showBeaconNotification();

          DebugLogger.instance?.log('GAME',
            `BEACON_EARNED | level=${lvl} available=${this._availableCount} ` +
            `totalPlaced=${this._totalPlaced}`);
        }
      }
    }

    this._lastLevelChecked = currentLevel;
  }

  /**
   * Show a brief floating notification when a beacon becomes available.
   * Uses V key since B is taken by dev tools (skip-to-boss).
   */
  _showBeaconNotification() {
    const cam = this.scene.cameras.main;
    const screenX = cam.worldView.x + GAME.WIDTH / 2;
    const screenY = cam.worldView.y + GAME.HEIGHT - 100;

    this.scene.showFloatingText(screenX, screenY, 'BEACON AVAILABLE (V)', '#00ccff');
  }

  /**
   * Place a beacon at the player's current position.
   * Called when player presses the placement key (V).
   */
  placeBeacon() {
    // Guard: no beacons available or at max capacity
    if (this._availableCount <= 0 || this._totalPlaced >= BEACON.MAX_BEACONS) return;

    const player = this.scene.player;
    if (!player?.active) return;

    const px = player.x;
    const py = player.y;

    // Guard: prevent stacking -- must be MIN_SPACING away from all existing beacons
    for (let i = 0; i < this._beacons.length; i++) {
      const b = this._beacons[i];
      if (b.isDestroyed) continue;
      const dx = px - b.x;
      const dy = py - b.y;
      if (dx * dx + dy * dy < BEACON.MIN_SPACING * BEACON.MIN_SPACING) return;
    }

    // Create beacon object
    const beacon = {
      x: px,
      y: py,
      hp: BEACON.BEACON_HP,
      maxHP: BEACON.BEACON_HP,
      sprite: this.scene.add.image(px, py, 'beacon_base').setDepth(7),
      placedAt: this.scene.time.now,
      isDestroyed: false,
    };

    this._beacons.push(beacon);
    this._availableCount--;
    this._totalPlaced++;

    // Camera flash (cyan, brief) to confirm placement
    this.scene.cameraFX?.flash(0x00ccff, 200, 0.15);

    DebugLogger.instance?.log('GAME',
      `BEACON_PLACED | pos=(${Math.round(px)},${Math.round(py)}) ` +
      `total=${this._totalPlaced} available=${this._availableCount}`);
  }

  /**
   * Draw all placed beacons with pulsing radius circles and light beams.
   * @param {number} time - Current game time for animation
   */
  _drawBeacons(time) {
    this._gfx.clear();
    this._beaconGfx.clear();

    for (let i = 0; i < this._beacons.length; i++) {
      const b = this._beacons[i];
      if (b.isDestroyed) continue;

      // Pulsing alpha for radius circle: oscillate between 0.08 and 0.15
      const pulseT = Math.sin(time * BEACON.PULSE_SPEED);
      const radiusAlpha = 0.08 + 0.035 * (1 + pulseT); // maps sin to 0.08-0.15

      // Draw pulsing radius circle
      this._gfx.fillStyle(0x00ccff, radiusAlpha);
      this._gfx.fillCircle(b.x, b.y, BEACON.ZONE_RADIUS);

      // Draw radius circle border (slightly brighter)
      this._gfx.lineStyle(1.5, 0x00ccff, radiusAlpha + 0.08);
      this._gfx.strokeCircle(b.x, b.y, BEACON.ZONE_RADIUS);

      // Draw upward light beam from beacon top
      const beamAlpha = 0.25 + 0.1 * pulseT;
      this._gfx.lineStyle(2, 0x00ccff, beamAlpha);
      this._gfx.beginPath();
      this._gfx.moveTo(b.x, b.y);
      this._gfx.lineTo(b.x, b.y - BEACON.LIGHT_BEAM_HEIGHT);
      this._gfx.strokePath();

      // Draw small glow at beacon top node (additive feel)
      const glowAlpha = 0.3 + 0.1 * pulseT;
      this._gfx.fillStyle(0x00ccff, glowAlpha);
      this._gfx.fillCircle(b.x, b.y - BEACON.LIGHT_BEAM_HEIGHT * 0.1, 6);

      // Brighter inner core
      this._gfx.fillStyle(0xaaffff, glowAlpha * 0.6);
      this._gfx.fillCircle(b.x, b.y - BEACON.LIGHT_BEAM_HEIGHT * 0.1, 3);
    }
  }

  /**
   * Apply zone effects based on player proximity to any active beacon.
   * Sets scene-level properties read by WeaponManager/WaveManager (zero coupling).
   */
  _updateZoneEffects() {
    const player = this.scene.player;
    if (!player?.active) {
      this.scene.beaconDamageBoost = 0;
      this.scene.beaconSpawnReduction = 0;
      return;
    }

    const px = player.x;
    const py = player.y;
    const r2 = BEACON.ZONE_RADIUS * BEACON.ZONE_RADIUS;
    let inZone = false;

    for (let i = 0; i < this._beacons.length; i++) {
      const b = this._beacons[i];
      if (b.isDestroyed) continue;
      const dx = px - b.x;
      const dy = py - b.y;
      if (dx * dx + dy * dy <= r2) {
        inZone = true;
        break;
      }
    }

    if (inZone) {
      this.scene.beaconDamageBoost = BEACON.DAMAGE_BOOST;
      this.scene.beaconSpawnReduction = BEACON.SPAWN_REDUCTION;
    } else {
      this.scene.beaconDamageBoost = 0;
      this.scene.beaconSpawnReduction = 0;
    }
  }

  /**
   * Return array of active (non-destroyed) beacons for minimap and Plan 02 territory.
   * @returns {Array} Active beacon objects with {x, y, hp, maxHP, isDestroyed}
   */
  getBeacons() {
    return this._beacons.filter(b => !b.isDestroyed);
  }

  /**
   * Return count of beacons available to place.
   * @returns {number}
   */
  getAvailableCount() {
    return this._availableCount;
  }

  /**
   * Check if the player is currently inside any beacon zone.
   * @returns {boolean}
   */
  isPlayerInAnyZone() {
    return (this.scene.beaconDamageBoost || 0) > 0;
  }

  /**
   * Get total placed beacon count.
   * @returns {number}
   */
  getTotalPlaced() {
    return this._totalPlaced;
  }

  /**
   * Clean up all beacon sprites, graphics objects, and reset scene properties.
   */
  destroy() {
    // Destroy all beacon sprites
    for (let i = 0; i < this._beacons.length; i++) {
      const b = this._beacons[i];
      if (b.sprite) {
        b.sprite.destroy();
        b.sprite = null;
      }
    }
    this._beacons = [];

    // Destroy graphics layers
    if (this._gfx) {
      this._gfx.destroy();
      this._gfx = null;
    }
    if (this._beaconGfx) {
      this._beaconGfx.destroy();
      this._beaconGfx = null;
    }

    // Reset scene-level zone effect properties
    if (this.scene) {
      this.scene.beaconDamageBoost = 0;
      this.scene.beaconSpawnReduction = 0;
    }
  }
}
