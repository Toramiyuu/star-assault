/**
 * WarpRiftManager.js -- Warp rift portal lifecycle manager.
 *
 * Implements the first half of System 3 (phase-c-prompt.md):
 *   1. Schedule: first rift at 2:30, every 2-3 minutes thereafter
 *   2. Spawn: purple swirling portal at random world position 1500-3000px from player
 *   3. Visual: rotating, pulsing portal with particle emitter + glow ring
 *   4. Shrink: portal shrinks in last 5s, flickers in last 3s, closes after 30s
 *   5. Entry: player within 80px triggers dissolve to PocketDimensionScene
 *   6. Minimap: purple pulsing dot via getRifts() API
 *   7. Edge indicator: purple arrow at screen edge when rift is off-screen
 *
 * Phase 37 Plan 01 — foundation for Plan 02's pocket dimension combat.
 */

import { WORLD, GAME } from '../config/constants.js';
import { DebugLogger } from './DebugLogger.js';
import { SceneTransitionManager } from './SceneTransitionManager.js';

// ── Pacing constants ────────────────────────────────────────────────────────
const FIRST_RIFT_TIME = 150000;          // 2:30 into run
const RIFT_INTERVAL = [120000, 180000];  // every 2-3 minutes
const RIFT_ACTIVE_DURATION = 30000;      // 30 seconds before closing
const LATE_GAME_THRESHOLD = 900000;      // 15 minutes — 2 concurrent rifts allowed
const MAX_CONCURRENT_EARLY = 1;
const MAX_CONCURRENT_LATE = 2;
const SPAWN_CHECK_INTERVAL = 500;        // ms between spawn checks (matches HazardManager)
const SPAWN_CHANCE = 0.6;               // 60% when eligible

// ── Visual constants ────────────────────────────────────────────────────────
const PORTAL_SIZE = 64;
const ENTRY_RADIUS = 80;                 // player collision radius for rift entry
const SPAWN_MIN_DIST = 1500;
const SPAWN_MAX_DIST = 3000;
const SHRINK_START = 5000;               // ms remaining when shrink begins
const FLICKER_START = 3000;              // ms remaining when alpha flicker begins

// ── Edge indicator constants ────────────────────────────────────────────────
const EDGE_MARGIN = 35;
const EDGE_ARROW_SIZE = 14;
const EDGE_COLOR = 0x8844ff;
const EDGE_ALPHA = 0.85;

export class WarpRiftManager {
  /**
   * @param {Phaser.Scene} scene -- the GameScene instance
   * @param {Function} random -- seeded random function (0-1)
   */
  constructor(scene, random) {
    this.scene = scene;
    this.random = random;

    /** @type {Array<Object>} Active rift instances */
    this._rifts = [];

    /** @type {number} Phaser time of last spawn */
    this._lastSpawnTime = 0;

    /** @type {number} Accumulator for spawn-check throttle */
    this._spawnCheckTimer = 0;

    /** @type {number|null} Current spawn interval (computed after each spawn) */
    this._nextInterval = null;

    // Graphics object for screen-edge indicators (pinned to camera)
    this._edgeGfx = scene.add.graphics().setScrollFactor(0).setDepth(99);

    // Generate procedural textures once
    WarpRiftManager.createTextures(scene);

    // Dev tools cycle index
    this._devCycleIndex = 0;

    // Cleanup on scene shutdown
    scene.events.on('shutdown', () => this.shutdown());

    DebugLogger.instance?.log('GAME', '[WarpRift] Manager initialized — first rift at 2:30');
  }

  // ── Procedural texture generation ───────────────────────────────────────────

  /**
   * Generate procedural portal and particle textures using Graphics API.
   * Called once per game instance — guard prevents duplicate generation.
   *
   * @param {Phaser.Scene} scene
   */
  static createTextures(scene) {
    if (scene.textures.exists('warprift_portal')) return;

    // Use Ludo warp portal art if available, otherwise procedural
    if (scene.textures.exists('ludo_warp_portal')) {
      scene.textures.addImage(
        'warprift_portal',
        scene.textures.get('ludo_warp_portal').source[0].image,
      );
    } else {
      // 64x64 purple/blue swirling concentric rings with additive glow
      const portalGfx = scene.add.graphics();
      const cx = PORTAL_SIZE / 2;
      const cy = PORTAL_SIZE / 2;

      // Outer glow
      portalGfx.fillStyle(0x4400aa, 0.3);
      portalGfx.fillCircle(cx, cy, 30);

      // Concentric rings — alternating purple/blue with decreasing alpha
      const ringColors = [0x8844ff, 0x4466ff, 0xaa44ff, 0x6644cc, 0xcc66ff];
      for (let i = 0; i < ringColors.length; i++) {
        const radius = 26 - i * 5;
        if (radius <= 0) continue;
        portalGfx.lineStyle(2, ringColors[i], 0.7 - i * 0.1);
        portalGfx.strokeCircle(cx, cy, radius);
      }

      // Bright center
      portalGfx.fillStyle(0xcc88ff, 0.9);
      portalGfx.fillCircle(cx, cy, 5);

      portalGfx.generateTexture('warprift_portal', PORTAL_SIZE, PORTAL_SIZE);
      portalGfx.destroy();
    }

    // 8x8 purple particle dot for emitter
    const particleGfx = scene.add.graphics();
    particleGfx.fillStyle(0xaa66ff, 1);
    particleGfx.fillCircle(4, 4, 3);
    particleGfx.generateTexture('warprift_particle', 8, 8);
    particleGfx.destroy();
  }

  // ── Update loop ─────────────────────────────────────────────────────────────

  /**
   * Main update — checks pacing, updates active rifts, draws edge indicators.
   *
   * @param {number} time -- Phaser scene time
   * @param {number} delta -- ms since last frame
   */
  update(time, delta) {
    if (!this.scene.gameStarted) return;

    const runElapsed = this.scene.runElapsed || 0;

    // Throttle spawn checks to SPAWN_CHECK_INTERVAL
    this._spawnCheckTimer += delta;
    if (this._spawnCheckTimer >= SPAWN_CHECK_INTERVAL) {
      this._spawnCheckTimer -= SPAWN_CHECK_INTERVAL;
      this._checkSpawn(time, runElapsed);
    }

    // Update all active rifts (countdown, shrink, cleanup)
    for (let i = this._rifts.length - 1; i >= 0; i--) {
      this._updateRift(this._rifts[i], time, delta);
      if (!this._rifts[i].isActive) {
        this._rifts.splice(i, 1);
      }
    }

    // Draw edge indicators for off-screen rifts
    this._drawEdgeIndicators();
  }

  // ── Spawn eligibility ───────────────────────────────────────────────────────

  /**
   * Check if a new rift should spawn based on pacing rules.
   *
   * @param {number} time -- Phaser scene time
   * @param {number} runElapsed -- total run time in ms
   */
  _checkSpawn(time, runElapsed) {
    // Not eligible before FIRST_RIFT_TIME
    if (runElapsed < FIRST_RIFT_TIME) return;

    // Check max concurrent cap (1 early, 2 late game)
    const maxConcurrent = runElapsed >= LATE_GAME_THRESHOLD
      ? MAX_CONCURRENT_LATE
      : MAX_CONCURRENT_EARLY;
    if (this._rifts.length >= maxConcurrent) return;

    // Check cooldown interval since last spawn
    if (this._nextInterval === null) {
      // First rift — eligible immediately after FIRST_RIFT_TIME
      this._nextInterval = 0;
    }
    if (time - this._lastSpawnTime < this._nextInterval) return;

    // Probabilistic spawn (60% chance per eligible check)
    if (this.random() < SPAWN_CHANCE) {
      this._spawnRift(time);
    }
  }

  // ── Rift spawning ───────────────────────────────────────────────────────────

  /**
   * Spawn a new warp rift at a random world position near the player.
   *
   * @param {number} time -- Phaser scene time
   */
  _spawnRift(time) {
    const player = this.scene.player;
    if (!player?.active) return;

    // Pick random world position 1500-3000px from player, clamped to world bounds
    const angle = this.random() * Math.PI * 2;
    const dist = SPAWN_MIN_DIST + this.random() * (SPAWN_MAX_DIST - SPAWN_MIN_DIST);
    let x = player.x + Math.cos(angle) * dist;
    let y = player.y + Math.sin(angle) * dist;

    // Clamp to world bounds with margin
    const margin = 200;
    x = Math.max(margin, Math.min(WORLD.WIDTH - margin, x));
    y = Math.max(margin, Math.min(WORLD.HEIGHT - margin, y));

    // Create portal sprite — use animated spritesheet if available, else static
    const useAnim = this.scene.anims.exists('anim_warp_portal');
    const portalKey = useAnim ? 'ludo_warp_portal_anim' : 'warprift_portal';
    const sprite = this.scene.add.sprite(x, y, portalKey, 0);
    sprite.setBlendMode(Phaser.BlendModes.ADD);
    sprite.setDepth(10);

    // Compute scale so display is ~96px regardless of source frame size
    const texW = useAnim ? 128 : (sprite.texture.source[0]?.width || PORTAL_SIZE);
    const portalBase = (96 / texW);  // 96px display target
    sprite.setScale(portalBase);

    // Play looping portal animation if available
    if (useAnim) {
      sprite.play('anim_warp_portal');
    }

    // Pulsing scale tween (0.9x to 1.1x of base scale)
    this.scene.tweens.add({
      targets: sprite,
      scaleX: { from: portalBase * 0.9, to: portalBase * 1.1 },
      scaleY: { from: portalBase * 0.9, to: portalBase * 1.1 },
      yoyo: true,
      repeat: -1,
      duration: 800,
      ease: 'Sine.easeInOut',
    });

    // Slow rotation tween
    this.scene.tweens.add({
      targets: sprite,
      angle: 360,
      repeat: -1,
      duration: 3000,
      ease: 'Linear',
    });

    // Purple particle emitter around portal (slow inward drift)
    let particles = null;
    try {
      particles = this.scene.add.particles(x, y, 'warprift_particle', {
        speed: { min: 10, max: 40 },
        scale: { start: 0.8, end: 0 },
        alpha: { start: 0.7, end: 0 },
        lifespan: 1500,
        frequency: 100,
        blendMode: Phaser.BlendModes.ADD,
        tint: [0x8844ff, 0xaa66ff, 0x6644cc],
        emitZone: {
          type: 'random',
          source: new Phaser.Geom.Circle(0, 0, 50),
        },
      });
      particles.setDepth(9);
    } catch (_e) {
      // Particle creation may fail on low-end devices — non-critical
    }

    // Glow ring using Graphics API — concentric circles with alpha gradient
    const gfx = this.scene.add.graphics();
    gfx.setDepth(9);
    for (let r = 60; r >= 20; r -= 8) {
      const alpha = 0.1 + (60 - r) * 0.005;
      gfx.lineStyle(2, 0x8844ff, alpha);
      gfx.strokeCircle(x, y, r);
    }

    // Build rift record
    const rift = {
      x, y,
      sprite,
      particles,
      gfx,
      spawnTime: time,
      duration: RIFT_ACTIVE_DURATION,
      isActive: true,
      _baseScale: portalBase,
    };

    this._rifts.push(rift);
    this._lastSpawnTime = time;

    // SFX: warp rift opening sound
    if (this.scene.sound?.get('warp_open')) {
      this.scene.sound.play('warp_open', { volume: 0.4 });
    }

    // Compute next spawn interval
    this._nextInterval = RIFT_INTERVAL[0] +
      this.random() * (RIFT_INTERVAL[1] - RIFT_INTERVAL[0]);

    DebugLogger.instance?.log('GAME',
      `[WarpRift] Rift opened at (${Math.round(x)}, ${Math.round(y)})`);
  }

  // ── Per-rift update ─────────────────────────────────────────────────────────

  /**
   * Update a single rift: countdown, shrink animation, flicker, close.
   *
   * @param {Object} rift -- rift data object
   * @param {number} time -- Phaser scene time
   * @param {number} delta -- ms since last frame
   */
  _updateRift(rift, time, _delta) {
    if (!rift.isActive) return;

    const elapsed = time - rift.spawnTime;
    const remaining = rift.duration - elapsed;

    // Rift expired — close it
    if (remaining <= 0) {
      this._closeRift(rift);
      return;
    }

    // Shrink portal in last 5 seconds: scale from base down to 0
    if (remaining <= SHRINK_START) {
      const shrinkRatio = remaining / SHRINK_START; // 1.0 -> 0.0
      const targetScale = rift._baseScale * shrinkRatio;
      // Override the pulsing tween by setting scale directly (tween still runs but we overwrite)
      if (rift.sprite?.active) {
        rift.sprite.setScale(targetScale);
      }
    }

    // Flicker alpha in last 3 seconds
    if (remaining <= FLICKER_START) {
      const flicker = 0.4 + 0.6 * Math.abs(Math.sin(time * 0.015));
      if (rift.sprite?.active) {
        rift.sprite.setAlpha(flicker);
      }
    }
  }

  // ── Close rift ──────────────────────────────────────────────────────────────

  /**
   * Destroy rift visuals and mark as inactive.
   *
   * @param {Object} rift -- rift data object
   */
  _closeRift(rift) {
    if (!rift.isActive) return;
    rift.isActive = false;

    // Remove all tweens targeting this sprite before destroying
    if (rift.sprite) {
      this.scene.tweens.killTweensOf(rift.sprite);
      rift.sprite.destroy();
      rift.sprite = null;
    }
    if (rift.particles) {
      rift.particles.destroy();
      rift.particles = null;
    }
    if (rift.gfx) {
      rift.gfx.destroy();
      rift.gfx = null;
    }

    DebugLogger.instance?.log('GAME', '[WarpRift] Rift closed (no entry)');
  }

  // ── Player entry detection ──────────────────────────────────────────────────

  /**
   * Check if the player is close enough to enter any active rift.
   * Called from GameScene.update() — returns true if player enters a rift.
   *
   * @param {number} playerX
   * @param {number} playerY
   * @returns {boolean} true if player entered a rift
   */
  checkPlayerEntry(playerX, playerY) {
    for (let i = 0; i < this._rifts.length; i++) {
      const rift = this._rifts[i];
      if (!rift.isActive) continue;

      const dx = playerX - rift.x;
      const dy = playerY - rift.y;
      if (dx * dx + dy * dy < ENTRY_RADIUS * ENTRY_RADIUS) {
        this._enterRift(rift);
        return true;
      }
    }
    return false;
  }

  /**
   * Player has entered a rift — store return data, clean up rifts, transition.
   *
   * @param {Object} rift -- the rift being entered
   */
  _enterRift(rift) {
    const scene = this.scene;

    // Store return position on scene for GameScene re-entry
    scene._riftReturnX = rift.x;
    scene._riftReturnY = rift.y;
    scene._riftRunElapsed = scene.runElapsed;

    DebugLogger.instance?.log('GAME',
      `[WarpRift] Player entered rift at (${Math.round(rift.x)}, ${Math.round(rift.y)})`);

    // Close all active rifts (entering one closes all)
    for (let i = this._rifts.length - 1; i >= 0; i--) {
      this._closeRift(this._rifts[i]);
    }
    this._rifts = [];

    // Clear edge indicator graphics before transition
    this._edgeGfx.clear();

    // Build transition data payload — preserve run state for round-trip
    const transitionData = {
      returnX: rift.x,
      returnY: rift.y,
      runElapsed: scene.runElapsed,
      score: scene.score,
      totalKills: scene.totalKills,
      credits: scene.credits || 0,
      playerHP: scene.hp,
      playerMaxHP: scene.playerMaxHP,
      playerShield: scene.playerShieldCurrent,
      playerMaxShield: scene.playerShield,
      seed: scene.random._seed || 'starassault-default',
      starterWeaponId: scene.weaponManager?._starterWeaponId,
      devMode: scene.devMode,
      // Phase 37 Plan 02: preserve wave state so WaveManager resumes correctly
      currentWave: scene.waveManager?.currentWave ?? 1,
    };

    // Dissolve transition to pocket dimension
    SceneTransitionManager.dissolveToScene(scene, 'PocketDimension', transitionData);
  }

  // ── Edge indicators ─────────────────────────────────────────────────────────

  /**
   * Draw purple triangular arrows at screen edge for each off-screen rift.
   * Reuses the same ray-casting pattern as DistressManager._drawEdgeIndicator().
   */
  _drawEdgeIndicators() {
    this._edgeGfx.clear();

    if (this._rifts.length === 0) return;

    const cam = this.scene.cameras.main;
    const view = cam.worldView;
    const cx = view.width / 2;
    const cy = view.height / 2;

    for (let i = 0; i < this._rifts.length; i++) {
      const rift = this._rifts[i];
      if (!rift.isActive) continue;

      // Skip if rift is on-screen
      if (rift.x >= view.x && rift.x <= view.x + view.width &&
          rift.y >= view.y && rift.y <= view.y + view.height) {
        continue;
      }

      // Rift position in screen space
      const screenX = rift.x - view.x;
      const screenY = rift.y - view.y;
      const angle = Math.atan2(screenY - cy, screenX - cx);

      // Ray cast to screen edge
      const dx = Math.cos(angle);
      const dy = Math.sin(angle);
      let t = Infinity;

      if (dx !== 0) {
        const tRight = (view.width - EDGE_MARGIN - cx) / dx;
        const tLeft = (EDGE_MARGIN - cx) / dx;
        if (tRight > 0) t = Math.min(t, tRight);
        if (tLeft > 0) t = Math.min(t, tLeft);
      }
      if (dy !== 0) {
        const tBottom = (view.height - EDGE_MARGIN - cy) / dy;
        const tTop = (EDGE_MARGIN - cy) / dy;
        if (tBottom > 0) t = Math.min(t, tBottom);
        if (tTop > 0) t = Math.min(t, tTop);
      }

      const ix = cx + dx * t;
      const iy = cy + dy * t;

      // Purple triangle pointing toward the rift
      this._edgeGfx.fillStyle(EDGE_COLOR, EDGE_ALPHA);
      const tipX = ix + Math.cos(angle) * EDGE_ARROW_SIZE;
      const tipY = iy + Math.sin(angle) * EDGE_ARROW_SIZE;
      const baseAngle1 = angle + Math.PI * 0.75;
      const baseAngle2 = angle - Math.PI * 0.75;
      const b1x = ix + Math.cos(baseAngle1) * EDGE_ARROW_SIZE * 0.6;
      const b1y = iy + Math.sin(baseAngle1) * EDGE_ARROW_SIZE * 0.6;
      const b2x = ix + Math.cos(baseAngle2) * EDGE_ARROW_SIZE * 0.6;
      const b2y = iy + Math.sin(baseAngle2) * EDGE_ARROW_SIZE * 0.6;
      this._edgeGfx.fillTriangle(tipX, tipY, b1x, b1y, b2x, b2y);
    }
  }

  // ── Public API ──────────────────────────────────────────────────────────────

  /**
   * Return active rifts array for minimap rendering.
   * @returns {Array<Object>} array of { x, y, isActive } rift records
   */
  getRifts() {
    return this._rifts;
  }

  // ── Dev tools ───────────────────────────────────────────────────────────────

  /**
   * Force-spawn a warp rift 500px from the player (ignores pacing/cooldown).
   * Used by dev tools (W key).
   */
  forceSpawn() {
    const player = this.scene.player;
    if (!player?.active) return;

    // Temporarily override random to place rift near player
    const savedRandom = this.random;
    const angle = Math.random() * Math.PI * 2;
    // Override _spawnRift positioning by temporarily adjusting spawn constants
    const origMin = SPAWN_MIN_DIST;
    const origMax = SPAWN_MAX_DIST;

    // Direct spawn at 500px from player
    const x = Math.max(200, Math.min(WORLD.WIDTH - 200,
      player.x + Math.cos(angle) * 500));
    const y = Math.max(200, Math.min(WORLD.HEIGHT - 200,
      player.y + Math.sin(angle) * 500));

    // Create portal sprite — use animated spritesheet if available, else static
    const devUseAnim = this.scene.anims.exists('anim_warp_portal');
    const devPortalKey = devUseAnim ? 'ludo_warp_portal_anim' : 'warprift_portal';
    const sprite = this.scene.add.sprite(x, y, devPortalKey, 0);
    sprite.setBlendMode(Phaser.BlendModes.ADD);
    sprite.setDepth(10);
    const devTexW = devUseAnim ? 128 : (sprite.texture.source[0]?.width || PORTAL_SIZE);
    const devBase = (96 / devTexW);
    sprite.setScale(devBase);

    // Play looping portal animation if available
    if (devUseAnim) {
      sprite.play('anim_warp_portal');
    }

    this.scene.tweens.add({
      targets: sprite,
      scaleX: { from: devBase * 0.9, to: devBase * 1.1 },
      scaleY: { from: devBase * 0.9, to: devBase * 1.1 },
      yoyo: true, repeat: -1, duration: 800,
      ease: 'Sine.easeInOut',
    });

    this.scene.tweens.add({
      targets: sprite,
      angle: 360,
      repeat: -1, duration: 3000,
      ease: 'Linear',
    });

    let particles = null;
    try {
      particles = this.scene.add.particles(x, y, 'warprift_particle', {
        speed: { min: 10, max: 40 },
        scale: { start: 0.8, end: 0 },
        alpha: { start: 0.7, end: 0 },
        lifespan: 1500,
        frequency: 100,
        blendMode: Phaser.BlendModes.ADD,
        tint: [0x8844ff, 0xaa66ff, 0x6644cc],
        emitZone: {
          type: 'random',
          source: new Phaser.Geom.Circle(0, 0, 50),
        },
      });
      particles.setDepth(9);
    } catch (_e) { /* non-critical */ }

    const gfx = this.scene.add.graphics();
    gfx.setDepth(9);
    for (let r = 60; r >= 20; r -= 8) {
      const alpha = 0.1 + (60 - r) * 0.005;
      gfx.lineStyle(2, 0x8844ff, alpha);
      gfx.strokeCircle(x, y, r);
    }

    const rift = {
      x, y, sprite, particles, gfx,
      spawnTime: this.scene.time.now,
      duration: RIFT_ACTIVE_DURATION,
      isActive: true,
      _baseScale: devBase,
    };

    this._rifts.push(rift);

    DebugLogger.instance?.log('GAME',
      `[WarpRift] DEV: Force-spawned rift at (${Math.round(x)}, ${Math.round(y)})`);
  }

  /**
   * Get current rift system status for debug display.
   *
   * @returns {{ activeCount: number, positions: string[], remaining: number[] }}
   */
  getStatus() {
    const now = this.scene.time.now;
    return {
      activeCount: this._rifts.length,
      positions: this._rifts.map(r =>
        `(${Math.round(r.x)},${Math.round(r.y)})`),
      remaining: this._rifts.map(r =>
        Math.max(0, Math.round((r.duration - (now - r.spawnTime)) / 1000))),
      runElapsed: Math.round((this.scene.runElapsed || 0) / 1000),
    };
  }

  // ── Cleanup ─────────────────────────────────────────────────────────────────

  /**
   * Destroy all active rifts and clean up graphics objects.
   */
  shutdown() {
    for (let i = this._rifts.length - 1; i >= 0; i--) {
      this._closeRift(this._rifts[i]);
    }
    this._rifts = [];

    if (this._edgeGfx) {
      this._edgeGfx.destroy();
      this._edgeGfx = null;
    }
  }

  /**
   * Alias for shutdown — matches other manager destroy() convention.
   */
  destroy() {
    this.shutdown();
  }
}
