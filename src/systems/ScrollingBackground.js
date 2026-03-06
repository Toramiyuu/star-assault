import { GAME } from '../config/constants.js';

const CENTER_Y = GAME.HEIGHT / 2;  // 960 — image anchor for the two-copy scroll loop

/**
 * Area configuration — maps area keys to craftpix texture keys.
 *
 * Normal areas (waves 1-3=1, 5-7=2, 9-11=3) use distinct base maps.
 * Boss variants (boss_1/2/3) all use Map_04 base with different tints.
 */
const AREA_CONFIGS = {
  1: { // waves 1-3
    base: 'cp_map_1_base',
    overlay_bg: 'cp_vbg_1_bg',
    overlay_planets: 'cp_vbg_1_planets',
    overlay_stars: 'cp_vbg_1_stars',
    overlay_meteors: 'cp_vbg_1_meteors',
    baseTint: 0xFFFFFF,
  },
  2: { // waves 5-7
    base: 'cp_map_2_base',
    overlay_bg: 'cp_vbg_2_bg',
    overlay_planets: 'cp_vbg_2_planets',
    overlay_stars: 'cp_vbg_2_stars',
    overlay_meteors: 'cp_vbg_2_meteors',
    baseTint: 0xFFFFFF,
  },
  3: { // waves 7, 9
    base: 'cp_map_3_base',
    overlay_bg: 'cp_vbg_3_bg',
    overlay_planets: 'cp_vbg_3_planets',
    overlay_stars: 'cp_vbg_3_stars',
    overlay_meteors: 'cp_vbg_3_meteors',
    baseTint: 0xFFFFFF,
  },
  4: { // waves 10-11
    base: 'cp_map_4_base',
    overlay_bg: 'cp_vbg_4_bg',
    overlay_planets: 'cp_vbg_4_planets',
    overlay_stars: 'cp_vbg_4_stars',
    overlay_meteors: 'cp_vbg_4_meteors',
    baseTint: 0xFFFFFF,
  },
  'boss_1': { // wave 4
    base: 'cp_map_4_base',
    overlay_bg: 'cp_vbg_1_bg',
    overlay_planets: 'cp_vbg_1_planets',
    overlay_stars: 'cp_vbg_1_stars',
    overlay_meteors: 'cp_vbg_1_meteors',
    baseTint: 0xCCDDFF,
  },
  'boss_2': { // wave 8
    base: 'cp_map_4_base',
    overlay_bg: 'cp_vbg_2_bg',
    overlay_planets: 'cp_vbg_2_planets',
    overlay_stars: 'cp_vbg_2_stars',
    overlay_meteors: 'cp_vbg_2_meteors',
    baseTint: 0x8888FF,
  },
  'boss_3': { // wave 12 (Dreadnought) — uses VBG_04 (distinct fourth background set)
    base: 'cp_map_4_base',
    overlay_bg: 'cp_vbg_4_bg',
    overlay_planets: 'cp_vbg_4_planets',
    overlay_stars: 'cp_vbg_4_stars',
    overlay_meteors: 'cp_vbg_4_meteors',
    baseTint: 0xFF3300,
  },
};

// Scroll speeds in px per frame (at 60fps). Base layer slowest, meteors fastest.
const SCROLL_SPEEDS = [0.3, 0.6, 1.0, 1.5, 2.2];

// Negative depths keep all background layers behind game objects.
// Enemies default to depth 0, player is depth 10, HUD is depth 50+.
// Meteors at -0.5: in front of stars but still behind all game objects.
const DEPTHS = [-4, -3, -2, -1, -0.5];

export class ScrollingBackground {
  constructor(scene) {
    this.scene = scene;
    this._layers = [];       // active layer objects: { img1, img2, y1, y2, speed }
    this._nextLayers = [];   // incoming layers during crossfade
    this._currentArea = null;
    this._isCrossfading = false;

    this._create(1);
  }

  /**
   * Build a set of 4 layer objects for the given area.
   * Each layer has two images stacked vertically for seamless infinite scrolling.
   *
   * img1 starts at CENTER_Y (y=960), covering the visible canvas (0–1920).
   * img2 starts at CENTER_Y - GAME.HEIGHT (y=-960), one canvas-height above.
   * Both scroll downward; when one passes CENTER_Y + GAME.HEIGHT it jumps back up.
   *
   * @param {number|string} areaKey
   * @param {number} alpha  Initial alpha (0 for crossfade incoming layers)
   */
  _createLayers(areaKey, alpha = 1) {
    const config = AREA_CONFIGS[areaKey];
    const keys = [
      config.base,
      config.overlay_bg,
      config.overlay_planets,
      config.overlay_stars,
      config.overlay_meteors,
    ].filter(Boolean); // drop undefined entries (future-proofing)

    return keys.map((key, i) => {
      const make = (y) => {
        if (!this.scene.textures.exists(key)) {
          console.warn(`[ScrollingBackground] Texture not found: ${key}`);
        }
        const img = this.scene.add.image(GAME.WIDTH / 2, y, key)
          .setDisplaySize(GAME.WIDTH, GAME.HEIGHT)
          .setDepth(DEPTHS[i])
          .setAlpha(alpha)
          .setTint(i === 0 ? config.baseTint : 0xFFFFFF);
        return img;
      };

      return {
        img1: make(CENTER_Y),
        img2: make(CENTER_Y - GAME.HEIGHT),
        y1: CENTER_Y,
        y2: CENTER_Y - GAME.HEIGHT,
        speed: SCROLL_SPEEDS[i],
      };
    });
  }

  /**
   * Create initial layers for the given area with no crossfade.
   */
  _create(areaKey) {
    const config = AREA_CONFIGS[areaKey];
    if (!config) {
      console.warn(`[ScrollingBackground] Unknown areaKey: ${areaKey}`);
      return;
    }
    this._layers = this._createLayers(areaKey, 1);
    this._currentArea = areaKey;
  }

  /**
   * Per-frame scroll update. Both copies advance downward; when a copy scrolls
   * past the bottom of the canvas-height window it jumps back above the other.
   */
  update(delta) {
    const dt = delta / 16.67;
    const scrollSet = (layers) => {
      for (const layer of layers) {
        layer.y1 += layer.speed * dt;
        layer.y2 += layer.speed * dt;
        // Wrap point: once a copy's center passes one canvas-height below CENTER_Y,
        // teleport it one full canvas-height × 2 back above (seamless two-copy loop).
        if (layer.y1 > CENTER_Y + GAME.HEIGHT) layer.y1 -= GAME.HEIGHT * 2;
        if (layer.y2 > CENTER_Y + GAME.HEIGHT) layer.y2 -= GAME.HEIGHT * 2;
        layer.img1.y = layer.y1;
        layer.img2.y = layer.y2;
      }
    };
    scrollSet(this._layers);
    if (this._isCrossfading) scrollSet(this._nextLayers);
  }

  /**
   * Transition to a new area with a 1-second crossfade.
   * Compatible with WaveManager which calls both setTheme() and setArea().
   */
  setTheme(areaKey) {
    if (areaKey === this._currentArea || this._isCrossfading) return;
    if (!AREA_CONFIGS[areaKey]) {
      console.warn(`[ScrollingBackground] setTheme: unknown areaKey ${areaKey}`);
      return;
    }
    this._startCrossfade(areaKey);
  }

  /** Alias for setTheme. */
  setArea(areaKey) {
    this.setTheme(areaKey);
  }

  _startCrossfade(newAreaKey) {
    const config = AREA_CONFIGS[newAreaKey];
    if (!config) return;

    this._isCrossfading = true;

    // Create incoming layers at alpha=0
    this._nextLayers = this._createLayers(newAreaKey, 0);

    // Sync scroll positions so incoming layers don't jump
    this._nextLayers.forEach((nl, i) => {
      const cur = this._layers[i];
      if (cur) {
        nl.y1 = cur.y1;
        nl.y2 = cur.y2;
        nl.img1.y = nl.y1;
        nl.img2.y = nl.y2;
      }
    });

    // Fade out current
    this._layers.forEach(l => {
      this.scene.tweens.add({
        targets: [l.img1, l.img2],
        alpha: 0,
        duration: 1000,
        ease: 'Linear',
      });
    });

    // Fade in incoming
    this._nextLayers.forEach(l => {
      this.scene.tweens.add({
        targets: [l.img1, l.img2],
        alpha: 1,
        duration: 1000,
        ease: 'Linear',
      });
    });

    // Swap after fade completes
    this.scene.time.delayedCall(1000, () => {
      this._layers.forEach(l => {
        if (l.img1?.scene) l.img1.destroy();
        if (l.img2?.scene) l.img2.destroy();
      });
      this._layers = this._nextLayers;
      this._nextLayers = [];
      this._currentArea = newAreaKey;
      this._isCrossfading = false;
    });
  }
}
