/**
 * TwinklingStars — a viewport-pinned field of softly twinkling star dots.
 * Uses Phaser Circle shapes with alpha tweens for zero per-frame CPU cost.
 * Works in MenuScene and GameScene (ParallaxBackground).
 *
 * Stars are pinned to the camera (scrollFactor 0) — they represent
 * infinitely distant stars that don't parallax with camera movement.
 */

/** Number of twinkling stars to scatter across the viewport. */
const STAR_COUNT = 90;

/** Star colour palette — white, pale blue, pale yellow, icy blue. */
const STAR_COLORS = [0xffffff, 0xaaccff, 0xffffd0, 0xccddff, 0xe8f0ff];

export class TwinklingStars {
  /**
   * @param {Phaser.Scene} scene — the owning scene
   * @param {number} [depth=-3.5] — render depth (behind game objects, in front of tile layers)
   */
  constructor(scene, depth = -3.5) {
    this._scene = scene;
    /** @type {Phaser.GameObjects.Arc[]} */
    this._stars = [];
    this._spawn(scene, depth);
  }

  /**
   * Spawn all stars and attach independent alpha tweens so they
   * twinkle asynchronously without any update() overhead.
   */
  _spawn(scene, depth) {
    const W = scene.scale.width;
    const H = scene.scale.height;
    const globalReduced = typeof window !== 'undefined' ? window.__SA_REDUCED_MOTION : false;
    const reducedMotion = !!(scene.reducedMotion ?? scene.registry?.get?.('reducedMotion') ?? globalReduced);
    const starCount = reducedMotion ? Math.min(STAR_COUNT, 30) : STAR_COUNT;

    for (let i = 0; i < starCount; i++) {
      const x = Math.random() * W;
      const y = Math.random() * H;
      // Most stars tiny (0.5–1.5 px), a few slightly brighter (up to 2.5 px)
      const radius = Math.random() < 0.85
        ? 0.5 + Math.random() * 1.0
        : 1.5 + Math.random() * 1.0;
      const color = STAR_COLORS[Math.floor(Math.random() * STAR_COLORS.length)];

      const star = scene.add.circle(x, y, radius, color)
        .setScrollFactor(0)
        .setDepth(depth);

      // Random twinkle: oscillate between dim and bright continuously
      const peakAlpha  = 0.4 + Math.random() * 0.55;  // 0.4 – 0.95
      const troughAlpha = 0.02 + Math.random() * 0.12; // 0.02 – 0.14
      const duration   = 700 + Math.random() * 2200;   // 0.7 – 2.9 s half-period
      const delay      = Math.random() * 3000;          // stagger start phase

      star.setAlpha(peakAlpha);

      if (!reducedMotion) {
        scene.tweens.add({
          targets: star,
          alpha: { from: peakAlpha, to: troughAlpha },
          duration,
          delay,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        });
      }

      this._stars.push(star);
    }
  }

  /**
   * Destroy all star objects. Call this in scene shutdown or
   * when ParallaxBackground.destroy() runs to avoid leaks.
   */
  destroy() {
    for (const star of this._stars) {
      if (star?.scene) star.destroy();
    }
    this._stars = [];
    this._scene = null;
  }
}
