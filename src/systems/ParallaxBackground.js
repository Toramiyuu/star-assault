import { GAME, WORLD } from '../config/constants.js';
import { createNebulaShader } from '../shaders/NebulaShader.js';
import { TwinklingStars } from './TwinklingStars.js';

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
    this._suppressed = false;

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
    this._nextShootingStarTime = 3000 + Math.random() * 3000; // first one within 3-6s
    this._shootingStarTimer = 0;

    // Phase 43 — Atmosphere Pass: comet streaks, ion storm flashes
    // Aurora removed — looked like a bad band across the top of the screen
    this._auroras          = [];
    this._comets           = [];
    this._cometTimer       = 0;
    this._nextCometTime    = 8000 + Math.random() * 12000;  // first comet 8-20s in
    this._ionFlashes       = [];
    this._ionStormTimer    = 0;
    this._nextIonStormTime = 45000 + Math.random() * 45000; // first storm 45-90s in

    // Twinkling individual star dots — viewport-pinned, depth between far and mid layers
    this._twinklingStars = new TwinklingStars(scene, DEPTHS.FAR + 0.3);

    // GPU-driven animated nebula shader — deep atmospheric gas clouds
    this._nebulaShader = null;
    try {
      this._nebulaShader = createNebulaShader(scene);
    } catch (_e) {
      // Shader creation may fail on Canvas fallback — non-critical
    }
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

    // Oversize tiles to account for camera zoom-out (boss fight zooms to 0.85x,
    // making the viewport ~18% wider than GAME.WIDTH). Using 1.3x ensures full
    // coverage at any zoom level the game uses, with a comfortable margin.
    const tileW = Math.ceil(GAME.WIDTH * 1.3);
    const tileH = Math.ceil(GAME.HEIGHT * 1.3);

    // Texture keys — Ludo art or procedural fallback
    const farKey = this._useLudoBg ? 'ludo_bg_far' : 'stars_far';
    const midKey = this._useLudoBg ? 'ludo_bg_mid' : 'stars_mid';
    const nearKey = this._useLudoBg ? 'ludo_bg_near' : 'stars_near';

    this._far = scene.add.tileSprite(cx, cy, tileW, tileH, farKey)
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTHS.FAR);

    this._mid = scene.add.tileSprite(cx, cy, tileW, tileH, midKey)
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTHS.MID);

    this._near = scene.add.tileSprite(cx, cy, tileW, tileH, nearKey)
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTHS.NEAR);

    // Ludo art: now using properly seamless tileable textures (image_type=tile).
    // Far layer renders at full opacity NORMAL blend (base starfield).
    // Mid and near layers use ADDITIVE blend to composite over the far layer
    // with reduced alpha for depth layering.
    if (this._useLudoBg) {
      // Far: bright base starfield — boost so stars are clearly visible
      this._far.setAlpha(1.0);
      this._far.setTint(0x667799); // brighten the dark starfield with a blue-grey lift
      // Mid: additive nebula gas overlay — visible colour
      this._mid.setBlendMode(Phaser.BlendModes.ADD);
      this._mid.setAlpha(0.8);
      // Near: additive bright dust overlay
      this._near.setBlendMode(Phaser.BlendModes.ADD);
      this._near.setAlpha(0.5);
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
      nebula.setData('baseAlpha', nebula.alpha);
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

      planet.setData('baseAlpha', alpha);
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
      meteor.setData('baseAlpha', alpha);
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
      piece.setData('baseAlpha', piece.alpha);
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
      ship.setData('baseAlpha', ship.alpha);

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

    if (this._suppressed) {
      if (this._nebulaShader) {
        this._nebulaShader.update(cam);
      }
      return;
    }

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

    // Phase 43 atmosphere effects
    this._updateAurora(dt);
    this._updateComets(dt);
    this._updateIonStorm(dt);

    // Update nebula shader with camera position for parallax offset
    if (this._nebulaShader) {
      this._nebulaShader.update(cam);
    }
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
      this._nextShootingStarTime = 4000 + Math.random() * 4000;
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

  // ── Atmosphere Pass (Phase 43) ───────────────────────────────────────────

  /**
   * Spawn 2 viewport-pinned aurora ribbon images at the top of the screen.
   * They drift slowly sideways and pulse alpha for a "living sky" effect.
   */
  _spawnAurora(scene) {
    this._auroras = [];
    if (!scene.textures.exists('ludo_aurora')) return;

    const cx = GAME.WIDTH / 2;
    for (let i = 0; i < 2; i++) {
      const y         = GAME.HEIGHT * (0.07 + i * 0.10);
      const baseAlpha = 0.09 - i * 0.025;
      const speed     = i === 0 ? 5 : -4; // drift in opposite directions

      const aurora = scene.add.image(cx, y, 'ludo_aurora')
        .setScrollFactor(0)
        .setDepth(DEPTHS.NEAR - 0.3)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setAlpha(baseAlpha)
        // Stretch to cover full viewport width, squash height for ribbon look
        .setScale((GAME.WIDTH * 1.1) / 512, 0.45)
        .setTint(i === 0 ? 0xaaffdd : 0x88aaff);

      aurora.setData('speed',     speed);
      aurora.setData('baseAlpha', baseAlpha);
      aurora.setData('phase',     Math.random() * Math.PI * 2);
      this._auroras.push(aurora);
    }
  }

  _updateAurora(dt) {
    if (!this._auroras?.length) return;
    for (const aurora of this._auroras) {
      // Slow horizontal drift in viewport space
      aurora.x += aurora.getData('speed') * dt;
      if (aurora.x > GAME.WIDTH + 500)  aurora.x = -500;
      if (aurora.x < -500)              aurora.x = GAME.WIDTH + 500;

      // Gentle alpha breath — ±30% of base
      const phase = aurora.getData('phase') + dt * 0.35;
      aurora.setData('phase', phase);
      const base = aurora.getData('baseAlpha');
      aurora.setAlpha(base + Math.sin(phase) * base * 0.3);
    }
  }

  _updateComets(dt) {
    this._cometTimer += dt * 1000;
    if (this._cometTimer >= this._nextCometTime) {
      this._cometTimer    = 0;
      this._nextCometTime = 12000 + Math.random() * 18000;
      if (this._scene.textures.exists('ludo_comet')) this._spawnComet();
    }

    for (let i = this._comets.length - 1; i >= 0; i--) {
      const c = this._comets[i];
      c.img.x += c.vx * dt;
      c.img.y += c.vy * dt;
      c.age   += dt;

      // Fade in over first 10%, fade out over remainder
      const t     = c.age / c.life;
      const alpha = t < 0.1 ? t / 0.1 : 1 - (t - 0.1) / 0.9;
      c.img.setAlpha(Math.max(0, alpha) * 0.8);

      if (c.age >= c.life) {
        c.img.destroy();
        this._comets.splice(i, 1);
      }
    }
  }

  _spawnComet() {
    const cam      = this._scene.cameras.main;
    const wv       = cam.worldView;
    const fromLeft = Math.random() < 0.6;

    // Start off the left or top edge, fly diagonally toward bottom-right
    const x     = fromLeft ? wv.x - 80 : wv.x + Math.random() * wv.width  * 0.4;
    const y     = fromLeft ? wv.y + Math.random() * wv.height * 0.5 : wv.y - 80;
    const angle = 0.25 + Math.random() * 0.45; // 14–26° below horizontal
    const speed = 380 + Math.random() * 240;
    const life  = (wv.width * 1.5) / speed;

    const img = this._scene.add.image(x, y, 'ludo_comet')
      .setScale(0.065 + Math.random() * 0.045)
      .setDepth(DEPTHS.NEAR + 0.3)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(0)
      .setRotation(angle);

    this._comets.push({ img, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, age: 0, life });
  }

  _updateIonStorm(dt) {
    this._ionStormTimer += dt * 1000;
    if (this._ionStormTimer >= this._nextIonStormTime) {
      this._ionStormTimer    = 0;
      this._nextIonStormTime = 50000 + Math.random() * 50000;
      if (this._scene.textures.exists('ludo_ion_lightning')) this._triggerIonStorm();
    }
  }

  /**
   * Burst of 3-5 lightning images around the viewport edges over ~3s.
   * Each flash tweens in quickly and out slowly. First bolt also adds a
   * subtle violet camera flash.
   */
  _triggerIonStorm() {
    const scene = this._scene;
    const cam   = scene.cameras.main;
    const count = 3 + Math.floor(Math.random() * 3);

    for (let i = 0; i < count; i++) {
      scene.time.delayedCall(i * 550 + Math.random() * 250, () => {
        const wv   = cam.worldView;
        const side = Math.floor(Math.random() * 3); // 0=left edge, 1=right edge, 2=top edge
        const x    = side === 0 ? wv.x + wv.width  * (0.05 + Math.random() * 0.12)
                   : side === 1 ? wv.x + wv.width  * (0.83 + Math.random() * 0.12)
                   :              wv.x + Math.random() * wv.width;
        const y    = side === 2 ? wv.y + wv.height * (0.05 + Math.random() * 0.12)
                   :              wv.y + Math.random() * wv.height;

        const flash = scene.add.image(x, y, 'ludo_ion_lightning')
          .setScale(0.055 + Math.random() * 0.04)
          .setDepth(DEPTHS.NEAR + 0.4)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setAlpha(0)
          .setRotation(Math.random() * Math.PI);

        this._ionFlashes.push(flash);

        // Flash in fast, hold briefly, fade out
        scene.tweens.add({
          targets: flash,
          alpha: { from: 0, to: 0.65 },
          duration: 80,
          ease: 'Power2',
          yoyo: false,
          onComplete: () => {
            scene.tweens.add({
              targets: flash,
              alpha: 0,
              duration: 300,
              delay: 100,
              ease: 'Power2',
              onComplete: () => {
                flash.destroy();
                const idx = this._ionFlashes.indexOf(flash);
                if (idx !== -1) this._ionFlashes.splice(idx, 1);
              },
            });
          },
        });

        // Subtle violet camera flash on first bolt only
        if (i === 0) scene.cameras.main.flash(130, 55, 40, 90, false);
      });
    }
  }

  // ── Compatibility stubs ──────────────────────────────────────────────────
  // WaveManager calls this.scene.bg?.setTheme?.(areaKey) at lines 198/322.
  // ParallaxBackground uses art textures — no theme swapping needed.

  /** @param {number|string} _areaKey — ignored, kept for WaveManager compat */
  setTheme(_areaKey) { /* no-op */ }

  setSuppressed(suppressed) {
    if (this._suppressed === suppressed) return;
    this._suppressed = suppressed;
    const farAlpha = suppressed ? 0.35 : 1.0;
    const midAlpha = suppressed ? 0.22 : 0.8;
    const nearAlpha = suppressed ? 0.12 : 0.5;
    this._far?.setAlpha(farAlpha);
    this._mid?.setAlpha(midAlpha);
    this._near?.setAlpha(nearAlpha);
    for (const neb of this._nebulae || []) neb.setAlpha(suppressed ? 0.05 : (neb.getData('baseAlpha') ?? neb.alpha));
    for (const p of this._planetScenes || []) p.setAlpha(suppressed ? 0.04 : (p.getData('baseAlpha') ?? p.alpha));
    for (const m of this._floatingMeteors || []) m.setAlpha(suppressed ? 0.08 : (m.getData('baseAlpha') ?? m.alpha));
    for (const d of this._debris || []) d.setAlpha(suppressed ? 0.05 : (d.getData('baseAlpha') ?? d.alpha));
    for (const s of this._ambientShips || []) s.setAlpha(suppressed ? 0.03 : (s.getData('baseAlpha') ?? 0.15));
    for (const a of this._auroras || []) a.setAlpha(suppressed ? 0.02 : (a.getData?.('baseAlpha') || 0.08));
  }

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

    // Clean up atmosphere effects (Phase 43)
    this._auroras?.forEach(a => a.destroy());
    this._auroras = [];
    for (const c of (this._comets ?? [])) c.img?.destroy();
    this._comets = [];
    for (const f of (this._ionFlashes ?? [])) { if (f?.active) f.destroy(); }
    this._ionFlashes = [];

    // Clean up twinkling stars
    this._twinklingStars?.destroy();
    this._twinklingStars = null;

    // Clean up shooting stars
    if (this._shootingStars) {
      for (const star of this._shootingStars) {
        if (star.gfx?.scene) star.gfx.destroy();
      }
      this._shootingStars = [];
    }

    // Clean up nebula shader
    if (this._nebulaShader) {
      this._nebulaShader.shader?.destroy();
      this._nebulaShader = null;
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
