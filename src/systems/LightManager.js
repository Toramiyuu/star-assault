/**
 * LightManager.js — Centralized point light manager with object pooling.
 *
 * Uses Phaser's PointLight game objects (volumetric light quads) to add
 * dynamic lighting WITHOUT requiring the Light2D pipeline. This avoids
 * conflicts with preFX (addGlow, addShine) which are used extensively.
 *
 * PointLights render as standalone additive-blend radial gradient quads.
 * They don't illuminate other sprites (no Light2D pipeline needed) but
 * create convincing pools of coloured light in the scene.
 *
 * Budget: 100 max active lights. Camera-distance culling destroys lights
 * beyond 2000px from viewport. Explosion/bullet lights auto-return to pool.
 */

const MAX_LIGHTS = 100;
const CULL_DISTANCE = 2000; // px beyond camera viewport edge
const CULL_CHECK_INTERVAL = 500; // ms between cull sweeps

export class LightManager {
  /**
   * @param {Phaser.Scene} scene — the owning scene
   */
  constructor(scene) {
    this.scene = scene;

    /** @type {Phaser.GameObjects.PointLight[]} Active lights */
    this._active = [];

    /** @type {Phaser.GameObjects.PointLight[]} Recycled pool */
    this._pool = [];

    /** Persistent player light reference */
    this._playerLight = null;

    /** Persistent boss light reference */
    this._bossLight = null;

    /** Cull sweep timer */
    this._cullTimer = 0;

  }

  // ── Persistent lights (created once, follow targets) ─────────────────────

  /**
   * Create the player's persistent point light. Follows player each frame.
   * @param {number} color — hex colour (default cyan 0x4488ff)
   * @param {number} radius — light radius in pixels
   * @param {number} intensity — 0.0-1.0
   */
  createPlayerLight(color = 0x4488ff, radius = 120, intensity = 0.12) {
    if (this._playerLight) return;
    const player = this.scene.player;
    if (!player?.active) return;

    this._playerLight = this.scene.add.pointlight(player.x, player.y, color, radius, intensity);
    this._playerLight.setDepth(8); // below player (10)
    this._active.push(this._playerLight);
  }

  /**
   * Create the boss's persistent point light. Follows boss each frame.
   * @param {number} color
   * @param {number} radius
   * @param {number} intensity
   */
  createBossLight(color = 0xff4444, radius = 400, intensity = 0.5) {
    if (this._bossLight) return;
    this._bossLight = this.scene.add.pointlight(0, 0, color, radius, intensity);
    this._bossLight.setDepth(8);
    this._bossLight.setVisible(false);
    this._active.push(this._bossLight);
  }

  // ── Transient lights (pooled, auto-destroy) ──────────────────────────────

  /**
   * Spawn a transient point light (explosion flash, bullet glow, etc.).
   * Returns to pool after duration, or on manual release.
   *
   * @param {number} x — world X
   * @param {number} y — world Y
   * @param {number} color — hex colour
   * @param {number} radius — light radius
   * @param {number} intensity — 0.0-1.0
   * @param {number} [duration=0] — ms before auto-fade. 0 = persistent until released
   * @returns {Phaser.GameObjects.PointLight|null} — the light, or null if budget exceeded
   */
  addLight(x, y, color, radius, intensity, duration = 0) {
    if (this._active.length >= MAX_LIGHTS) return null;

    let light;
    if (this._pool.length > 0) {
      light = this._pool.pop();
      light.setPosition(x, y);
      light.color.setFromRGB(Phaser.Display.Color.IntegerToRGB(color));
      light.radius = radius;
      light.intensity = intensity;
      light.setVisible(true);
      light.setActive(true);
    } else {
      light = this.scene.add.pointlight(x, y, color, radius, intensity);
      light.setDepth(8);
    }

    this._active.push(light);

    // Auto-fade and return to pool after duration
    if (duration > 0) {
      this.scene.tweens.add({
        targets: light,
        intensity: 0,
        duration,
        ease: 'Quad.easeOut',
        onComplete: () => this._returnToPool(light),
      });
    }

    return light;
  }

  /**
   * Create a brief explosion flash at the given position.
   * Bright white light that fades over 300ms.
   * Throttled: only creates a flash if budget allows (prevents mass-kill floods).
   *
   * @param {number} x
   * @param {number} y
   */
  explosionFlash(x, y) {
    // Aggressive throttle: skip if too many active lights or too many flashes this frame
    if (this._active.length >= MAX_LIGHTS * 0.5) return;
    this._flashCount = (this._flashCount || 0) + 1;
    if (this._flashCount > 5) return; // max 5 explosion flashes per frame
    this.addLight(x, y, 0xffffff, 120, 0.4, 200);
  }

  /**
   * Return a light to the pool for reuse.
   * @param {Phaser.GameObjects.PointLight} light
   */
  _returnToPool(light) {
    if (!light) return;
    light.setVisible(false);
    light.setActive(false);
    light.intensity = 0;

    const idx = this._active.indexOf(light);
    if (idx !== -1) this._active.splice(idx, 1);
    this._pool.push(light);
  }

  // ── Per-frame update ───────────────────────────────────────────────────────

  /**
   * Update persistent light positions and run periodic camera-distance culling.
   * @param {number} _time — Phaser scene time
   * @param {number} delta — ms since last frame
   */
  update(_time, delta) {
    // Reset per-frame flash counter
    this._flashCount = 0;

    // Follow player
    if (this._playerLight?.active) {
      const player = this.scene.player;
      if (player?.active) {
        this._playerLight.setPosition(player.x, player.y);
      }
    }

    // Follow boss
    if (this._bossLight) {
      const areaBoss = this.scene.boss?._activeAreaBoss;
      const aaxBoss = this.scene.boss?.aaxBoss;
      if (areaBoss?.sprite?.active) {
        this._bossLight.setPosition(areaBoss.sprite.x, areaBoss.sprite.y);
        this._bossLight.setVisible(true);
      } else if (aaxBoss?.sprite?.active) {
        this._bossLight.setPosition(aaxBoss.sprite.x, aaxBoss.sprite.y);
        this._bossLight.setVisible(true);
      } else {
        this._bossLight.setVisible(false);
      }
    }

    // Periodic cull of distant lights
    this._cullTimer += delta;
    if (this._cullTimer >= CULL_CHECK_INTERVAL) {
      this._cullTimer -= CULL_CHECK_INTERVAL;
      this._cullDistantLights();
    }
  }

  /**
   * Destroy lights that are far from the camera viewport.
   * Excludes persistent lights (player, boss).
   */
  _cullDistantLights() {
    const cam = this.scene.cameras.main;
    if (!cam) return;
    const wv = cam.worldView;
    const minX = wv.x - CULL_DISTANCE;
    const maxX = wv.x + wv.width + CULL_DISTANCE;
    const minY = wv.y - CULL_DISTANCE;
    const maxY = wv.y + wv.height + CULL_DISTANCE;

    for (let i = this._active.length - 1; i >= 0; i--) {
      const light = this._active[i];
      // Skip persistent lights
      if (light === this._playerLight || light === this._bossLight) continue;
      if (!light?.active) {
        this._active.splice(i, 1);
        continue;
      }
      if (light.x < minX || light.x > maxX || light.y < minY || light.y > maxY) {
        this._returnToPool(light);
      }
    }
  }

  // ── Cleanup ────────────────────────────────────────────────────────────────

  destroy() {
    for (const light of this._active) {
      if (light?.active) light.destroy();
    }
    for (const light of this._pool) {
      if (light?.active) light.destroy();
    }
    this._active = [];
    this._pool = [];
    this._playerLight = null;
    this._bossLight = null;
  }

  /** Current active light count (for PerfMonitor). */
  get activeCount() {
    return this._active.length;
  }
}
