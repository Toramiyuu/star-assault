import { GAME, WORLD } from '../config/constants.js';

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

/** Procedural fallback texture size — power-of-two for WebGL GL_REPEAT. */
const TEX_SIZE = 512;

/**
 * Large nebula placement config — scattered across the 19200x10800 world
 * as dramatic background features between the far and mid tile layers.
 */
const NEBULA_PLACEMENT = {
  COUNT: 7,           // 6-8 large nebulae across the world
  SCALE_MIN: 4.0,     // minimum scale — larger to overlap and hide edges
  SCALE_MAX: 6.5,     // maximum scale → generous overlap between neighbors
  ALPHA_MIN: 0.15,    // low alpha so ADDITIVE blend fades edges into black
  ALPHA_MAX: 0.3,     // still visible but soft-edged
  DEPTH: -3.5,        // between far (-4) and mid (-3) layers
  SCROLL_FACTOR: 0.1, // slow parallax — they're distant
};

/**
 * ParallaxBackground — 3-layer space background using Ludo-generated art
 * (tileable starfield, nebula, and dust layers) with procedural fallback.
 *
 * Additionally places large nebula images as world-space objects for
 * dramatic visual depth, plus ambient debris, ships, and shooting stars.
 */
export class ParallaxBackground {
  /**
   * @param {Phaser.Scene} scene — the owning scene (GameScene or SandboxScene)
   */
  constructor(scene) {
    this._scene = scene;

    // Detect whether Ludo background textures are available
    this._useLudoBg = scene.textures.exists('ludo_bg_far');

    // Generate procedural textures only if Ludo art is missing (fallback)
    if (!this._useLudoBg) {
      this._generateTextures(scene);
    }

    // Create three viewport-sized TileSprites, pinned to camera
    this._createTileLayers(scene);

    // Large nebula sprites scattered across the world
    this._spawnNebulae(scene);

    // Craftpix 2D planet scenes — dramatic full-image background features
    this._spawnPlanetScenes(scene);

    // Craftpix floating meteors — mid-layer decorative rocks
    this._spawnFloatingMeteors(scene);

    // Ambient drifting sprites — non-interactive, purely visual atmosphere
    this._spawnDebris(scene);

    // Ambient world movement — neutral formation ships and shooting stars
    this._spawnAmbientShips(scene);
    this._shootingStars = [];
    this._nextShootingStarTime = 10000 + Math.random() * 10000; // 10-20s initial delay
    this._shootingStarTimer = 0;
  }

  // ── Tile layer creation ──────────────────────────────────────────────────

  /**
   * Create the 3 TileSprite layers. Uses Ludo art if available, otherwise
   * falls back to procedural canvas textures ('stars_far/mid/near').
   *
   * Mid layer is semi-transparent so the far starfield shows through.
   * Near layer is low alpha so stars and nebulae layer nicely together.
   */
  _createTileLayers(scene) {
    const cx = GAME.WIDTH / 2;
    const cy = GAME.HEIGHT / 2;

    // Texture keys — Ludo art or procedural fallback
    const farKey = this._useLudoBg ? 'ludo_bg_far' : 'stars_far';
    const midKey = this._useLudoBg ? 'ludo_bg_mid' : 'stars_mid';
    const nearKey = this._useLudoBg ? 'ludo_bg_near' : 'stars_near';

    this._far = scene.add.tileSprite(cx, cy, GAME.WIDTH, GAME.HEIGHT, farKey)
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTHS.FAR);

    this._mid = scene.add.tileSprite(cx, cy, GAME.WIDTH, GAME.HEIGHT, midKey)
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTHS.MID);

    this._near = scene.add.tileSprite(cx, cy, GAME.WIDTH, GAME.HEIGHT, nearKey)
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTHS.NEAR);

    // When using Ludo art, composite layers with blend modes + alpha:
    // - Far layer: fully opaque NORMAL base starfield
    // - Mid layer: ADDITIVE blend so it glows over the far layer (hides tile seams)
    // - Near layer: ADDITIVE blend at low alpha — dust/detail layer blends softly
    if (this._useLudoBg) {
      this._mid.setBlendMode(Phaser.BlendModes.ADD);
      this._mid.setAlpha(0.4);
      this._near.setBlendMode(Phaser.BlendModes.ADD);
      this._near.setAlpha(0.25);
    }
  }

  // ── Texture generation (procedural fallback) ─────────────────────────────

  /**
   * Generate three 512x512 procedural canvas textures: far, mid, near.
   * Only called when Ludo background art is not available.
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

    ctx.fillStyle = '#000011';
    ctx.fillRect(0, 0, TEX_SIZE, TEX_SIZE);

    const count = 80 + Math.floor(Math.random() * 41);
    for (let i = 0; i < count; i++) {
      const x = Math.random() * TEX_SIZE;
      const y = Math.random() * TEX_SIZE;
      const radius = 0.5 + Math.random() * 1.0;
      const alpha = 0.3 + Math.random() * 0.2;
      const brightness = 200 + Math.floor(Math.random() * 56);

      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${brightness},${brightness},${Math.min(255, brightness + 20)},${alpha})`;
      ctx.fill();
    }

    tex.refresh();
  }

  /**
   * Mid layer: 40-60 medium stars with color tints (pale blue, warm white, pale yellow).
   */
  _generateMidLayer(scene) {
    const tex = scene.textures.createCanvas('stars_mid', TEX_SIZE, TEX_SIZE);
    const ctx = tex.getContext();

    ctx.fillStyle = '#000011';
    ctx.fillRect(0, 0, TEX_SIZE, TEX_SIZE);

    const colors = [
      'rgba(150,180,255,0.6)',
      'rgba(255,240,200,0.6)',
      'rgba(255,255,180,0.5)',
    ];

    const count = 40 + Math.floor(Math.random() * 21);
    for (let i = 0; i < count; i++) {
      const x = Math.random() * TEX_SIZE;
      const y = Math.random() * TEX_SIZE;
      const radius = 1 + Math.random() * 2;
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
   */
  _generateNearLayer(scene) {
    const tex = scene.textures.createCanvas('stars_near', TEX_SIZE, TEX_SIZE);
    const ctx = tex.getContext();

    ctx.fillStyle = '#000011';
    ctx.fillRect(0, 0, TEX_SIZE, TEX_SIZE);

    const starCount = 15 + Math.floor(Math.random() * 11);
    for (let i = 0; i < starCount; i++) {
      const x = Math.random() * TEX_SIZE;
      const y = Math.random() * TEX_SIZE;
      const radius = 2 + Math.random() * 2;
      const alpha = 0.7 + Math.random() * 0.2;

      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255,255,255,${alpha})`;
      ctx.fill();
    }

    const nebulaCount = 2 + Math.floor(Math.random() * 2);
    const nebulaColors = [
      { r: 120, g: 80, b: 200 },
      { r: 80, g: 120, b: 220 },
      { r: 140, g: 60, b: 180 },
    ];

    for (let i = 0; i < nebulaCount; i++) {
      const nx = Math.random() * TEX_SIZE;
      const ny = Math.random() * TEX_SIZE;
      const nRadius = 40 + Math.random() * 20;
      const { r, g, b } = nebulaColors[i % nebulaColors.length];

      const grad = ctx.createRadialGradient(nx, ny, 0, nx, ny, nRadius);
      grad.addColorStop(0, `rgba(${r},${g},${b},0.07)`);
      grad.addColorStop(1, `rgba(${r},${g},${b},0)`);

      ctx.beginPath();
      ctx.arc(nx, ny, nRadius, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();
    }

    tex.refresh();
  }

  // ── Ambient sprite spawning (private) ─────────────────────────────────────

  /**
   * Spawn large nebula images scattered across the world as dramatic
   * background features. Uses ludo_bg_nebula_1/2/3 if available, otherwise
   * falls back to the smaller ludo_nebula or procedural nebula_ambient.
   *
   * Placed between far and mid tile layers with slow parallax and
   * NORMAL blend mode (these are solid painted nebulae, not glow effects).
   */
  _spawnNebulae(scene) {
    /** @type {Phaser.GameObjects.Image[]} */
    this._nebulae = [];

    // Check for large Ludo nebula backgrounds
    const largeNebulaKeys = ['ludo_bg_nebula_1', 'ludo_bg_nebula_2', 'ludo_bg_nebula_3']
      .filter(key => scene.textures.exists(key));

    if (largeNebulaKeys.length > 0) {
      // Use large Ludo nebula art — scattered as world-space features
      this._spawnLargeNebulae(scene, largeNebulaKeys);
    } else {
      // Fallback: use small nebula textures (ludo_nebula or procedural)
      this._spawnFallbackNebulae(scene);
    }
  }

  /**
   * Place 6-8 large nebula images across the world. Randomly picks from
   * the 3 variants, applies random rotation for variety, and uses NORMAL
   * blend mode since these are solid painted nebulae.
   */
  _spawnLargeNebulae(scene, nebulaKeys) {
    const { COUNT, SCALE_MIN, SCALE_MAX, ALPHA_MIN, ALPHA_MAX, DEPTH, SCROLL_FACTOR } = NEBULA_PLACEMENT;

    for (let i = 0; i < COUNT; i++) {
      const key = nebulaKeys[i % nebulaKeys.length];
      const nx = Math.random() * WORLD.WIDTH;
      const ny = Math.random() * WORLD.HEIGHT;
      const scale = SCALE_MIN + Math.random() * (SCALE_MAX - SCALE_MIN);
      const alpha = ALPHA_MIN + Math.random() * (ALPHA_MAX - ALPHA_MIN);

      const nebula = scene.add.image(nx, ny, key)
        .setDepth(DEPTH)
        .setAlpha(alpha)
        .setScale(scale)
        .setScrollFactor(SCROLL_FACTOR)
        .setBlendMode(Phaser.BlendModes.ADD) // ADDITIVE: edges fade into dark bg instead of hard boundaries
        .setRotation(Math.random() * Math.PI * 2); // random rotation for variety

      // Slow drift velocity (px/sec) — cosmetic only
      nebula.setData('driftX', (Math.random() - 0.5) * 2);
      nebula.setData('driftY', (Math.random() - 0.5) * 1.5);
      nebula.setData('rotSpeed', (Math.random() - 0.5) * 0.0003);
      this._nebulae.push(nebula);
    }
  }

  /**
   * Fallback nebula spawning — uses ludo_nebula (768px cloud) or
   * procedural nebula_ambient (128px) when large nebula art is unavailable.
   */
  _spawnFallbackNebulae(scene) {
    const nebulaKey = scene.textures.exists('ludo_nebula') ? 'ludo_nebula' : 'nebula_ambient';
    const isLudoNebula = (nebulaKey === 'ludo_nebula');

    const NEBULA_COUNT = 15;
    for (let i = 0; i < NEBULA_COUNT; i++) {
      const nx = Math.random() * WORLD.WIDTH;
      const ny = Math.random() * WORLD.HEIGHT;
      const baseScale = isLudoNebula
        ? (0.7 + Math.random() * 0.8)
        : (4 + Math.random() * 5);
      const useAdditive = i % 3 === 0;
      const nebula = scene.add.image(nx, ny, nebulaKey)
        .setDepth(DEPTHS.FAR + 0.5)
        .setAlpha(useAdditive ? 0.35 + Math.random() * 0.2 : 0.15 + Math.random() * 0.1)
        .setScale(baseScale)
        .setScrollFactor(PARALLAX.MID)
        .setBlendMode(useAdditive ? Phaser.BlendModes.ADD : Phaser.BlendModes.NORMAL)
        .setTint(useAdditive ? 0xffffff : [0x4422aa, 0x224488, 0x882244, 0x226644][i % 4]);

      nebula.setData('driftX', (Math.random() - 0.5) * 4);
      nebula.setData('driftY', (Math.random() - 0.5) * 3);
      nebula.setData('rotSpeed', (Math.random() - 0.5) * 0.0005);
      this._nebulae.push(nebula);
    }
  }

  // ── Craftpix planet scenes (background decoration) ────────────────────────

  /**
   * Place 3-4 of the craftpix 2D planet scene images (1080x1920) across the
   * world as dramatic background features. These are full-scene illustrations
   * with multiple planets, placed at low alpha between far and large nebulae.
   */
  _spawnPlanetScenes(scene) {
    /** @type {Phaser.GameObjects.Image[]} */
    this._planetScenes = [];

    // Gather available planet scene keys (cp_bg_planets_1 through cp_bg_planets_4)
    const planetKeys = [];
    for (let i = 1; i <= 4; i++) {
      const key = `cp_bg_planets_${i}`;
      if (scene.textures.exists(key)) planetKeys.push(key);
    }
    if (planetKeys.length === 0) return;

    const PLANET_COUNT = 3 + Math.floor(Math.random() * 2); // 3-4 scenes
    const DEPTH = -3.8;         // between far (-4) and large nebulae (-3.5)
    const SCROLL_FACTOR = 0.08; // very slow parallax — they're distant
    const ALPHA_MIN = 0.25;
    const ALPHA_MAX = 0.4;
    const SCALE_MIN = 1.0;
    const SCALE_MAX = 1.5;

    for (let i = 0; i < PLANET_COUNT; i++) {
      const key = planetKeys[i % planetKeys.length];
      const px = Math.random() * WORLD.WIDTH;
      const py = Math.random() * WORLD.HEIGHT;
      const scale = SCALE_MIN + Math.random() * (SCALE_MAX - SCALE_MIN);
      const alpha = ALPHA_MIN + Math.random() * (ALPHA_MAX - ALPHA_MIN);

      const planet = scene.add.image(px, py, key)
        .setDepth(DEPTH)
        .setAlpha(alpha)
        .setScale(scale)
        .setScrollFactor(SCROLL_FACTOR)
        .setBlendMode(Phaser.BlendModes.NORMAL);

      this._planetScenes.push(planet);
    }
  }

  // ── Craftpix floating meteors (mid-layer decoration) ─────────────────────

  /**
   * Place 15-20 craftpix meteor sprites floating in the world at mid-depth.
   * Random variants from cp_meteor_1 through cp_meteor_10, with slow
   * rotation drift updated each frame.
   */
  _spawnFloatingMeteors(scene) {
    /** @type {Phaser.GameObjects.Image[]} */
    this._floatingMeteors = [];

    // Gather available meteor keys
    const meteorKeys = [];
    for (let i = 1; i <= 10; i++) {
      const key = `cp_meteor_${i}`;
      if (scene.textures.exists(key)) meteorKeys.push(key);
    }
    if (meteorKeys.length === 0) return;

    const METEOR_COUNT = 15 + Math.floor(Math.random() * 6); // 15-20
    const DEPTH = -2.5;         // between mid (-3) and near (-2)
    const SCROLL_FACTOR = 0.3;  // mid-speed parallax
    const ALPHA_MIN = 0.3;
    const ALPHA_MAX = 0.5;
    const SCALE_MIN = 0.15;
    const SCALE_MAX = 0.4;

    for (let i = 0; i < METEOR_COUNT; i++) {
      const key = meteorKeys[Math.floor(Math.random() * meteorKeys.length)];
      const mx = Math.random() * WORLD.WIDTH;
      const my = Math.random() * WORLD.HEIGHT;
      const scale = SCALE_MIN + Math.random() * (SCALE_MAX - SCALE_MIN);
      const alpha = ALPHA_MIN + Math.random() * (ALPHA_MAX - ALPHA_MIN);

      const meteor = scene.add.image(mx, my, key)
        .setDepth(DEPTH)
        .setAlpha(alpha)
        .setScale(scale)
        .setScrollFactor(SCROLL_FACTOR)
        .setRotation(Math.random() * Math.PI * 2);

      // Slow rotation drift (radians per frame update)
      meteor.setData('rotSpeed', (Math.random() - 0.5) * 0.001);
      this._floatingMeteors.push(meteor);
    }
  }

  /**
   * Spawn 35 small debris pieces scattered across the world at mid parallax depth.
   * Slightly faster drift than nebulae to reinforce depth layering.
   */
  _spawnDebris(scene) {
    /** @type {Phaser.GameObjects.Image[]} */
    this._debris = [];

    const DEBRIS_COUNT = 35;
    for (let i = 0; i < DEBRIS_COUNT; i++) {
      const dx = Math.random() * WORLD.WIDTH;
      const dy = Math.random() * WORLD.HEIGHT;
      const piece = scene.add.image(dx, dy, 'debris_ambient')
        .setDepth(DEPTHS.MID + 0.5)
        .setAlpha(0.25 + Math.random() * 0.2)
        .setScale(1.5 + Math.random() * 2.0)
        .setRotation(Math.random() * Math.PI * 2)
        .setScrollFactor(PARALLAX.MID);

      piece.setData('driftX', (Math.random() - 0.5) * 8);
      piece.setData('driftY', (Math.random() - 0.5) * 6);
      piece.setData('rotSpeed', (Math.random() - 0.5) * 0.002);
      this._debris.push(piece);
    }
  }

  // ── Ambient Ships (private) ─────────────────────────────────────────────

  /**
   * Spawn 3-5 neutral formation ships that fly slowly across the world
   * in straight lines at the mid parallax layer. Uses existing CraftPix
   * enemy sprites with blue tint and low alpha for a distant, neutral feel.
   * When they exit world bounds, wrap to the opposite side.
   */
  _spawnAmbientShips(scene) {
    /** @type {Phaser.GameObjects.Image[]} */
    this._ambientShips = [];

    const shipKeys = ['cp_ufo_ship_01', 'cp_ufo_ship_02'];
    const SHIP_COUNT = 3 + Math.floor(Math.random() * 3);

    for (let i = 0; i < SHIP_COUNT; i++) {
      const key = shipKeys[Math.floor(Math.random() * shipKeys.length)];
      if (!scene.textures.exists(key)) continue;

      const sx = Math.random() * WORLD.WIDTH;
      const sy = Math.random() * WORLD.HEIGHT;
      const angle = Math.random() * Math.PI * 2;
      const speed = 15 + Math.random() * 25;

      const ship = scene.add.image(sx, sy, key)
        .setDepth(DEPTHS.MID + 0.8)
        .setAlpha(0.15)
        .setScale(0.04 + Math.random() * 0.02)
        .setScrollFactor(PARALLAX.MID)
        .setTint(0x4488ff)
        .setRotation(angle + Math.PI / 2);

      ship.setData('driftAngle', angle);
      ship.setData('driftSpeed', speed);

      this._ambientShips.push(ship);
    }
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

    // Ambient drift animation — approximate frame delta in seconds
    const dt = 1 / 60;

    // Nebulae: slow world-space drift with wrap-around
    for (const neb of this._nebulae) {
      neb.x += neb.getData('driftX') * dt;
      neb.y += neb.getData('driftY') * dt;
      neb.rotation += neb.getData('rotSpeed');
      if (neb.x < -200) neb.x = WORLD.WIDTH + 200;
      if (neb.x > WORLD.WIDTH + 200) neb.x = -200;
      if (neb.y < -200) neb.y = WORLD.HEIGHT + 200;
      if (neb.y > WORLD.HEIGHT + 200) neb.y = -200;
    }

    // Debris: slightly faster drift at mid parallax layer
    for (const deb of this._debris) {
      deb.x += deb.getData('driftX') * dt;
      deb.y += deb.getData('driftY') * dt;
      deb.rotation += deb.getData('rotSpeed');
      if (deb.x < -100) deb.x = WORLD.WIDTH + 100;
      if (deb.x > WORLD.WIDTH + 100) deb.x = -100;
      if (deb.y < -100) deb.y = WORLD.HEIGHT + 100;
      if (deb.y > WORLD.HEIGHT + 100) deb.y = -100;
    }

    // Floating meteors: slow rotation drift (no positional movement)
    if (this._floatingMeteors) {
      for (const met of this._floatingMeteors) {
        met.rotation += met.getData('rotSpeed');
      }
    }

    // Ambient ships: straight-line flight with world-edge wrapping
    if (this._ambientShips) {
      for (const ship of this._ambientShips) {
        const angle = ship.getData('driftAngle');
        const speed = ship.getData('driftSpeed');
        ship.x += Math.cos(angle) * speed * dt;
        ship.y += Math.sin(angle) * speed * dt;

        if (ship.x < -200) ship.x = WORLD.WIDTH + 200;
        if (ship.x > WORLD.WIDTH + 200) ship.x = -200;
        if (ship.y < -200) ship.y = WORLD.HEIGHT + 200;
        if (ship.y > WORLD.HEIGHT + 200) ship.y = -200;
      }
    }

    // Shooting stars: spawn periodically, update active ones
    this._updateShootingStars(dt);
  }

  // ── Shooting Stars ──────────────────────────────────────────────────────

  /**
   * Every 10-20s, spawn a bright white streak that zooms across the screen
   * at 2000px/s at a random angle. Lasts 0.5s then fades. "Living sky" feel.
   */
  _updateShootingStars(dt) {
    this._shootingStarTimer += dt * 1000;

    if (this._shootingStarTimer >= this._nextShootingStarTime) {
      this._shootingStarTimer = 0;
      this._nextShootingStarTime = 10000 + Math.random() * 10000;
      this._spawnShootingStar();
    }

    for (let i = this._shootingStars.length - 1; i >= 0; i--) {
      const star = this._shootingStars[i];
      star.age += dt;

      star.gfx.x += star.vx * dt;
      star.gfx.y += star.vy * dt;

      const alpha = Math.max(0, 1 - star.age / 0.5);
      star.gfx.setAlpha(alpha * 0.8);

      if (star.age >= 0.5) {
        star.gfx.destroy();
        this._shootingStars.splice(i, 1);
      }
    }
  }

  /**
   * Spawn a single shooting star as a bright white line streak
   * at a random position near the camera viewport.
   */
  _spawnShootingStar() {
    const cam = this._scene.cameras.main;
    const wv = cam.worldView;

    const sx = wv.x + Math.random() * wv.width;
    const sy = wv.y + Math.random() * wv.height * 0.5;

    const angle = (Math.PI / 6) + Math.random() * (Math.PI / 3);
    const speed = 2000;

    const gfx = this._scene.add.graphics();
    gfx.setDepth(DEPTHS.NEAR + 0.5);
    gfx.setScrollFactor(1);

    const len = 40 + Math.random() * 30;
    const dx = -Math.cos(angle) * len;
    const dy = -Math.sin(angle) * len;

    gfx.lineStyle(2, 0xffffff, 1.0);
    gfx.lineBetween(0, 0, dx, dy);
    gfx.lineStyle(4, 0xaaccff, 0.4);
    gfx.lineBetween(0, 0, dx * 0.7, dy * 0.7);

    gfx.setPosition(sx, sy);

    this._shootingStars.push({
      gfx,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      age: 0,
    });
  }

  // ── Compatibility stubs ──────────────────────────────────────────────────
  // WaveManager calls this.scene.bg?.setTheme?.(areaKey) at lines 198/322.
  // ParallaxBackground uses art textures — no theme swapping needed.

  /** @param {number|string} _areaKey — ignored, kept for WaveManager compat */
  setTheme(_areaKey) { /* no-op */ }

  /** @param {number|string} _areaKey — ignored, kept for WaveManager compat */
  setArea(_areaKey) { /* no-op */ }

  // ── Cleanup ──────────────────────────────────────────────────────────────

  /**
   * Destroy all TileSprites, ambient sprites, and remove procedural
   * textures from the texture manager to prevent leaks on scene restart.
   */
  destroy() {
    if (this._far) { this._far.destroy(); this._far = null; }
    if (this._mid) { this._mid.destroy(); this._mid = null; }
    if (this._near) { this._near.destroy(); this._near = null; }

    // Destroy ambient nebula, planet scenes, floating meteors, debris, and ship sprites
    this._nebulae?.forEach(n => n.destroy());
    this._planetScenes?.forEach(p => p.destroy());
    this._floatingMeteors?.forEach(m => m.destroy());
    this._debris?.forEach(d => d.destroy());
    this._ambientShips?.forEach(s => s.destroy());
    this._nebulae = [];
    this._planetScenes = [];
    this._floatingMeteors = [];
    this._debris = [];
    this._ambientShips = [];

    // Clean up shooting stars
    if (this._shootingStars) {
      for (const star of this._shootingStars) {
        if (star.gfx?.scene) star.gfx.destroy();
      }
      this._shootingStars = [];
    }

    // Clean up generated canvas textures (only exist in fallback mode)
    const texMgr = this._scene?.textures;
    if (texMgr) {
      if (texMgr.exists('stars_far'))  texMgr.remove('stars_far');
      if (texMgr.exists('stars_mid'))  texMgr.remove('stars_mid');
      if (texMgr.exists('stars_near')) texMgr.remove('stars_near');
    }

    this._scene = null;
  }
}
