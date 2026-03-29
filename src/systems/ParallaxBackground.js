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

    // Ambient drifting sprites — non-interactive, purely visual atmosphere
    this._spawnNebulae(scene);
    this._spawnDebris(scene);

    // Ambient world movement — neutral formation ships and shooting stars
    this._spawnAmbientShips(scene);
    this._shootingStars = [];
    this._nextShootingStarTime = 10000 + Math.random() * 10000; // 10-20s initial delay
    this._shootingStarTimer = 0;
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

  // ── Ambient sprite spawning (private) ─────────────────────────────────────

  /**
   * Spawn 5 semi-transparent nebula sprites scattered across the world.
   * Placed at the far parallax depth with additive blending for a luminous look.
   * Each stores drift velocity and rotation speed as custom data.
   */
  _spawnNebulae(scene) {
    /** @type {Phaser.GameObjects.Image[]} */
    this._nebulae = [];

    // Use Ludo nebula art if available (768px), otherwise procedural (128px)
    const nebulaKey = scene.textures.exists('ludo_nebula') ? 'ludo_nebula' : 'nebula_ambient';
    // Adjust base scale: ludo_nebula is ~768px, nebula_ambient is 128px.
    // Target display range is 512–1152px, so for 768px source use smaller scale.
    const isLudoNebula = (nebulaKey === 'ludo_nebula');

    const NEBULA_COUNT = 15;  // increased for denser atmosphere between encounters
    for (let i = 0; i < NEBULA_COUNT; i++) {
      const nx = Math.random() * WORLD.WIDTH;
      const ny = Math.random() * WORLD.HEIGHT;
      const baseScale = isLudoNebula
        ? (0.7 + Math.random() * 0.8)   // 768px * 0.7–1.5 = 538–1152px display
        : (4 + Math.random() * 5);       // 128px * 4–9 = 512–1152px display
      // Alternate between additive (glowing) and normal (solid color cloud) blend
      const useAdditive = i % 3 === 0;
      const nebula = scene.add.image(nx, ny, nebulaKey)
        .setDepth(DEPTHS.FAR + 0.5)
        .setAlpha(useAdditive ? 0.35 + Math.random() * 0.2 : 0.15 + Math.random() * 0.1)
        .setScale(baseScale)
        .setScrollFactor(PARALLAX.MID)
        .setBlendMode(useAdditive ? Phaser.BlendModes.ADD : Phaser.BlendModes.NORMAL)
        .setTint(useAdditive ? 0xffffff : [0x4422aa, 0x224488, 0x882244, 0x226644][i % 4]);

      // Slow drift velocity (px/sec) — cosmetic only
      nebula.setData('driftX', (Math.random() - 0.5) * 4);   // -2 to +2
      nebula.setData('driftY', (Math.random() - 0.5) * 3);   // -1.5 to +1.5
      nebula.setData('rotSpeed', (Math.random() - 0.5) * 0.0005); // very slow spin
      this._nebulae.push(nebula);
    }
  }

  /**
   * Spawn 12 small debris pieces scattered across the world at mid parallax depth.
   * Slightly faster drift than nebulae to reinforce depth layering.
   */
  _spawnDebris(scene) {
    /** @type {Phaser.GameObjects.Image[]} */
    this._debris = [];

    const DEBRIS_COUNT = 35;   // increased to fill space between encounters
    for (let i = 0; i < DEBRIS_COUNT; i++) {
      const dx = Math.random() * WORLD.WIDTH;
      const dy = Math.random() * WORLD.HEIGHT;
      const piece = scene.add.image(dx, dy, 'debris_ambient')
        .setDepth(DEPTHS.MID + 0.5)
        .setAlpha(0.25 + Math.random() * 0.2)    // 0.25–0.45 alpha — more visible
        .setScale(1.5 + Math.random() * 2.0)     // bigger pieces
        .setRotation(Math.random() * Math.PI * 2)
        .setScrollFactor(PARALLAX.MID);           // Move at mid parallax rate

      // Slightly faster drift than nebulae (px/sec)
      piece.setData('driftX', (Math.random() - 0.5) * 8);    // -4 to +4
      piece.setData('driftY', (Math.random() - 0.5) * 6);    // -3 to +3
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

    // Use CraftPix enemy sprites for neutral ships
    const shipKeys = ['cp_ufo_ship_01', 'cp_ufo_ship_02'];
    const SHIP_COUNT = 3 + Math.floor(Math.random() * 3); // 3-5 ships

    for (let i = 0; i < SHIP_COUNT; i++) {
      const key = shipKeys[Math.floor(Math.random() * shipKeys.length)];
      // Only use if the texture is loaded
      if (!scene.textures.exists(key)) continue;

      const sx = Math.random() * WORLD.WIDTH;
      const sy = Math.random() * WORLD.HEIGHT;

      // Random direction angle for straight-line flight
      const angle = Math.random() * Math.PI * 2;
      const speed = 15 + Math.random() * 25; // 15-40 px/s — very slow, ambient

      const ship = scene.add.image(sx, sy, key)
        .setDepth(DEPTHS.MID + 0.8)   // slightly above mid debris
        .setAlpha(0.15)                // ghostly/distant
        .setScale(0.04 + Math.random() * 0.02) // small, background scale
        .setScrollFactor(PARALLAX.MID)
        .setTint(0x4488ff)             // blue neutral tint
        .setRotation(angle + Math.PI / 2); // face movement direction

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
      // Wrap around world bounds to prevent drift-away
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

    // Ambient ships: straight-line flight with world-edge wrapping
    if (this._ambientShips) {
      for (const ship of this._ambientShips) {
        const angle = ship.getData('driftAngle');
        const speed = ship.getData('driftSpeed');
        ship.x += Math.cos(angle) * speed * dt;
        ship.y += Math.sin(angle) * speed * dt;

        // Wrap around world bounds when exiting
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
    // Accumulate time for next spawn
    this._shootingStarTimer += dt * 1000; // convert to ms

    if (this._shootingStarTimer >= this._nextShootingStarTime) {
      this._shootingStarTimer = 0;
      this._nextShootingStarTime = 10000 + Math.random() * 10000; // 10-20s
      this._spawnShootingStar();
    }

    // Update active shooting stars
    for (let i = this._shootingStars.length - 1; i >= 0; i--) {
      const star = this._shootingStars[i];
      star.age += dt;

      // Move at high speed
      star.gfx.x += star.vx * dt;
      star.gfx.y += star.vy * dt;

      // Fade out over 0.5s lifetime
      const alpha = Math.max(0, 1 - star.age / 0.5);
      star.gfx.setAlpha(alpha * 0.8);

      // Remove when expired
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

    // Spawn near the current viewport for visibility
    const sx = wv.x + Math.random() * wv.width;
    const sy = wv.y + Math.random() * wv.height * 0.5; // upper half of screen

    // Random angle (mostly diagonal, like a real meteor)
    const angle = (Math.PI / 6) + Math.random() * (Math.PI / 3); // 30-90 degrees
    const speed = 2000; // 2000 px/s

    // Create a bright streak using Graphics
    const gfx = this._scene.add.graphics();
    gfx.setDepth(DEPTHS.NEAR + 0.5);
    gfx.setScrollFactor(1); // world-space

    // Draw a bright line with glow
    const len = 40 + Math.random() * 30; // 40-70px trail length
    const dx = -Math.cos(angle) * len;
    const dy = -Math.sin(angle) * len;

    // Bright core
    gfx.lineStyle(2, 0xffffff, 1.0);
    gfx.lineBetween(0, 0, dx, dy);
    // Outer glow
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

    // Destroy ambient nebula, debris, and ship sprites
    this._nebulae?.forEach(n => n.destroy());
    this._debris?.forEach(d => d.destroy());
    this._ambientShips?.forEach(s => s.destroy());
    this._nebulae = [];
    this._debris = [];
    this._ambientShips = [];

    // Clean up shooting stars
    if (this._shootingStars) {
      for (const star of this._shootingStars) {
        if (star.gfx?.scene) star.gfx.destroy();
      }
      this._shootingStars = [];
    }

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
