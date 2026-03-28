import { GAME } from '../config/constants.js';

/**
 * Parallax speed multipliers applied to camera scroll position.
 * Far layer barely moves, near layer moves at half-camera speed.
 * NOT using setScrollFactor(value) due to Phaser issue #6128.
 */
const PARALLAX = { FAR: 0.05, MID: 0.2, NEAR: 0.5 };

/**
 * Depth values — all negative so every background layer sits behind
 * game objects (enemies at 0, player at 10, HUD at 50+).
 */
const DEPTHS = { FAR: -4, MID: -3, NEAR: -2 };

/** Texture size — power-of-two for WebGL GL_REPEAT compatibility. */
const TEX_SIZE = 512;

/**
 * ParallaxBackground — 3-layer procedural starfield that scrolls via
 * camera position. Replaces the old portrait-only ScrollingBackground.
 *
 * Each layer uses a TileSprite pinned to the viewport (scrollFactor 0)
 * with tilePositionX/Y driven by camera.scrollX/Y * parallax multiplier.
 */
export class ParallaxBackground {
  /**
   * @param {Phaser.Scene} scene — the owning scene (GameScene or SandboxScene)
   */
  constructor(scene) {
    this._scene = scene;

    // Generate procedural star textures onto canvas textures
    this._generateTextures(scene);

    // Create three viewport-sized TileSprites, pinned to camera
    const cx = GAME.WIDTH / 2;
    const cy = GAME.HEIGHT / 2;

    this._far = scene.add.tileSprite(cx, cy, GAME.WIDTH, GAME.HEIGHT, 'stars_far')
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTHS.FAR);

    this._mid = scene.add.tileSprite(cx, cy, GAME.WIDTH, GAME.HEIGHT, 'stars_mid')
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTHS.MID);

    this._near = scene.add.tileSprite(cx, cy, GAME.WIDTH, GAME.HEIGHT, 'stars_near')
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTHS.NEAR);
  }

  // ── Texture generation (private) ─────────────────────────────────────────

  /**
   * Generate three 512x512 procedural canvas textures: far, mid, near.
   * Each is drawn with Canvas 2D API, then refreshed for WebGL upload.
   */
  _generateTextures(scene) {
    this._generateFarLayer(scene);
    this._generateMidLayer(scene);
    this._generateNearLayer(scene);
  }

  /**
   * Far layer: 80-120 tiny dim dots on a near-black background.
   * Creates a subtle, distant star field.
   */
  _generateFarLayer(scene) {
    const tex = scene.textures.createCanvas('stars_far', TEX_SIZE, TEX_SIZE);
    const ctx = tex.getContext();

    // Dark background
    ctx.fillStyle = '#000011';
    ctx.fillRect(0, 0, TEX_SIZE, TEX_SIZE);

    // 80-120 tiny dim stars
    const count = 80 + Math.floor(Math.random() * 41);
    for (let i = 0; i < count; i++) {
      const x = Math.random() * TEX_SIZE;
      const y = Math.random() * TEX_SIZE;
      const radius = 0.5 + Math.random() * 1.0;          // 0.5–1.5px
      const alpha = 0.3 + Math.random() * 0.2;            // 0.3–0.5
      const brightness = 200 + Math.floor(Math.random() * 56); // 200–255

      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${brightness},${brightness},${Math.min(255, brightness + 20)},${alpha})`;
      ctx.fill();
    }

    // CRITICAL: refresh uploads canvas pixels to WebGL — blank texture without this
    tex.refresh();
  }

  /**
   * Mid layer: 40-60 medium stars with color tints (pale blue, warm white, pale yellow).
   */
  _generateMidLayer(scene) {
    const tex = scene.textures.createCanvas('stars_mid', TEX_SIZE, TEX_SIZE);
    const ctx = tex.getContext();

    // Same dark background (transparent edges would break tiling)
    ctx.fillStyle = '#000011';
    ctx.fillRect(0, 0, TEX_SIZE, TEX_SIZE);

    // Color palette for mid-layer stars
    const colors = [
      'rgba(150,180,255,0.6)',  // pale blue
      'rgba(255,240,200,0.6)',  // warm white
      'rgba(255,255,180,0.5)',  // pale yellow
    ];

    const count = 40 + Math.floor(Math.random() * 21);
    for (let i = 0; i < count; i++) {
      const x = Math.random() * TEX_SIZE;
      const y = Math.random() * TEX_SIZE;
      const radius = 1 + Math.random() * 2;               // 1–3px
      const color = colors[Math.floor(Math.random() * colors.length)];

      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
    }

    tex.refresh();
  }

  /**
   * Near layer: 15-25 bright stars plus 2-3 faint nebula patches.
   * Nebula uses radial gradients for a soft glow effect.
   */
  _generateNearLayer(scene) {
    const tex = scene.textures.createCanvas('stars_near', TEX_SIZE, TEX_SIZE);
    const ctx = tex.getContext();

    ctx.fillStyle = '#000011';
    ctx.fillRect(0, 0, TEX_SIZE, TEX_SIZE);

    // 15-25 bright stars
    const starCount = 15 + Math.floor(Math.random() * 11);
    for (let i = 0; i < starCount; i++) {
      const x = Math.random() * TEX_SIZE;
      const y = Math.random() * TEX_SIZE;
      const radius = 2 + Math.random() * 2;               // 2–4px
      const alpha = 0.7 + Math.random() * 0.2;            // 0.7–0.9

      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255,255,255,${alpha})`;
      ctx.fill();
    }

    // 2-3 faint nebula patches using radial gradients
    const nebulaCount = 2 + Math.floor(Math.random() * 2);
    const nebulaColors = [
      { r: 120, g: 80, b: 200 },   // purple
      { r: 80, g: 120, b: 220 },   // blue
      { r: 140, g: 60, b: 180 },   // deep purple
    ];

    for (let i = 0; i < nebulaCount; i++) {
      const nx = Math.random() * TEX_SIZE;
      const ny = Math.random() * TEX_SIZE;
      const nRadius = 40 + Math.random() * 20;            // 40–60px
      const { r, g, b } = nebulaColors[i % nebulaColors.length];

      const grad = ctx.createRadialGradient(nx, ny, 0, nx, ny, nRadius);
      grad.addColorStop(0, `rgba(${r},${g},${b},0.07)`);  // center: very low alpha
      grad.addColorStop(1, `rgba(${r},${g},${b},0)`);     // edge: fully transparent

      ctx.beginPath();
      ctx.arc(nx, ny, nRadius, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();
    }

    tex.refresh();
  }

  // ── Update (camera-driven) ───────────────────────────────────────────────

  /**
   * Drive tile position from camera scroll. No parameters needed —
   * reads scene.cameras.main directly for camera-locked parallax.
   */
  update() {
    const cam = this._scene.cameras.main;

    this._far.tilePositionX = cam.scrollX * PARALLAX.FAR;
    this._far.tilePositionY = cam.scrollY * PARALLAX.FAR;

    this._mid.tilePositionX = cam.scrollX * PARALLAX.MID;
    this._mid.tilePositionY = cam.scrollY * PARALLAX.MID;

    this._near.tilePositionX = cam.scrollX * PARALLAX.NEAR;
    this._near.tilePositionY = cam.scrollY * PARALLAX.NEAR;
  }

  // ── Compatibility stubs ──────────────────────────────────────────────────
  // WaveManager calls this.scene.bg?.setTheme?.(areaKey) at lines 198/322.
  // ParallaxBackground uses procedural textures — no theme swapping needed.

  /** @param {number|string} _areaKey — ignored, kept for WaveManager compat */
  setTheme(_areaKey) { /* no-op */ }

  /** @param {number|string} _areaKey — ignored, kept for WaveManager compat */
  setArea(_areaKey) { /* no-op */ }

  // ── Cleanup ──────────────────────────────────────────────────────────────

  /**
   * Destroy all TileSprites and remove procedural textures from
   * the texture manager to prevent leaks on scene restart.
   */
  destroy() {
    if (this._far) { this._far.destroy(); this._far = null; }
    if (this._mid) { this._mid.destroy(); this._mid = null; }
    if (this._near) { this._near.destroy(); this._near = null; }

    // Clean up generated canvas textures so they don't persist across restarts
    const texMgr = this._scene?.textures;
    if (texMgr) {
      if (texMgr.exists('stars_far'))  texMgr.remove('stars_far');
      if (texMgr.exists('stars_mid'))  texMgr.remove('stars_mid');
      if (texMgr.exists('stars_near')) texMgr.remove('stars_near');
    }

    this._scene = null;
  }
}
