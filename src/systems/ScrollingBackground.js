import { GAME } from '../config/constants.js';

/**
 * Area configuration — maps area keys to craftpix texture keys.
 *
 * Normal areas (waves 1-3=1, 5-7=2, 9-11=3) use distinct base maps.
 * Boss variants (boss_1/2/3) all use Map_04 base with different tints.
 * Overlay layers scroll at independent speeds for parallax depth.
 */
const AREA_CONFIGS = {
  1: { // waves 1-3
    base: 'cp_map_1_base',
    overlay_bg: 'cp_vbg_1_bg',
    overlay_planets: 'cp_vbg_1_planets',
    overlay_stars: 'cp_vbg_1_stars',
    baseTint: 0xFFFFFF,   // natural colors
  },
  2: { // waves 5-7
    base: 'cp_map_2_base',
    overlay_bg: 'cp_vbg_2_bg',
    overlay_planets: 'cp_vbg_2_planets',
    overlay_stars: 'cp_vbg_2_stars',
    baseTint: 0xFFFFFF,
  },
  3: { // waves 9-11
    base: 'cp_map_3_base',
    overlay_bg: 'cp_vbg_3_bg',
    overlay_planets: 'cp_vbg_3_planets',
    overlay_stars: 'cp_vbg_3_stars',
    baseTint: 0xFFFFFF,
  },
  // Boss wave variants — all use Map_04 base, distinguished by tint
  'boss_1': { // wave 4
    base: 'cp_map_4_base',
    overlay_bg: 'cp_vbg_1_bg',
    overlay_planets: 'cp_vbg_1_planets',
    overlay_stars: 'cp_vbg_1_stars',
    baseTint: 0xCCDDFF,   // cold blue-grey
  },
  'boss_2': { // wave 8
    base: 'cp_map_4_base',
    overlay_bg: 'cp_vbg_2_bg',
    overlay_planets: 'cp_vbg_2_planets',
    overlay_stars: 'cp_vbg_2_stars',
    baseTint: 0x8888FF,   // blue-shifted cold
  },
  'boss_3': { // wave 12 (Alex)
    base: 'cp_map_4_base',
    overlay_bg: 'cp_vbg_3_bg',
    overlay_planets: 'cp_vbg_3_planets',
    overlay_stars: 'cp_vbg_3_stars',
    baseTint: 0xFF3300,   // dark red — Alex's arena
  },
};

// Scroll speeds in px per frame (at 60fps) per layer index [base, bg, planets, stars]
const SCROLL_SPEEDS = [0.3, 0.6, 1.0, 1.5];

// Craftpix map images are 1080x3000 — wrap at this height
const MAP_HEIGHT = 3000;

export class ScrollingBackground {
  constructor(scene) {
    this.scene = scene;
    this._layers = [];       // active layer objects: { img, y, speed }
    this._nextLayers = [];   // incoming layers during crossfade
    this._currentArea = null;
    this._isCrossfading = false;

    // Start with area 1 immediately
    this._create(1);
  }

  /**
   * Create the initial set of layers for an area (no crossfade).
   * @param {number|string} areaKey
   */
  _create(areaKey) {
    const config = AREA_CONFIGS[areaKey];
    if (!config) {
      console.warn(`[ScrollingBackground] Unknown areaKey: ${areaKey}`);
      return;
    }

    const keys = [
      config.base,
      config.overlay_bg,
      config.overlay_planets,
      config.overlay_stars,
    ];

    this._layers = keys.map((key, i) => {
      // Check texture exists — gracefully skip if not loaded
      if (!this.scene.textures.exists(key)) {
        console.warn(`[ScrollingBackground] Texture not found: ${key}`);
      }
      const img = this.scene.add.image(GAME.WIDTH / 2, 0, key)
        .setOrigin(0.5, 0)
        .setDepth(i)
        .setAlpha(1);
      // Scale to fit game width — craftpix images are 1080px wide so scale = 1 normally
      const tw = this.scene.textures.exists(key)
        ? this.scene.textures.get(key).source[0].width
        : GAME.WIDTH;
      if (tw > 0 && tw !== GAME.WIDTH) {
        img.setScale(GAME.WIDTH / tw);
      }
      // Apply tint to base layer only
      if (i === 0) img.setTint(config.baseTint);
      return { img, y: 0, speed: SCROLL_SPEEDS[i] };
    });

    this._currentArea = areaKey;
  }

  /**
   * Per-frame update — scroll all active layers downward (camera moving up = content moving down).
   * @param {number} delta  Frame delta in ms from Phaser update()
   */
  update(delta) {
    const dt = delta / 16.67; // normalize to 60fps
    for (const layer of this._layers) {
      layer.y += layer.speed * dt;
      if (layer.y > MAP_HEIGHT) layer.y -= MAP_HEIGHT;
      layer.img.y = layer.y;
    }
    // Also scroll incoming layers during crossfade so they don't jump
    for (const layer of this._nextLayers) {
      layer.y += layer.speed * dt;
      if (layer.y > MAP_HEIGHT) layer.y -= MAP_HEIGHT;
      layer.img.y = layer.y;
    }
  }

  /**
   * Transition to a new area with a 1-second crossfade.
   * Compatible with WaveManager which calls setTheme(areaKey).
   *
   * @param {number|string} areaKey  1, 2, 3, 'boss_1', 'boss_2', 'boss_3'
   */
  setTheme(areaKey) {
    if (areaKey === this._currentArea || this._isCrossfading) return;
    if (!AREA_CONFIGS[areaKey]) {
      console.warn(`[ScrollingBackground] setTheme: unknown areaKey ${areaKey}`);
      return;
    }
    this._startCrossfade(areaKey);
  }

  /**
   * Alias for setTheme — use this for future code if preferred.
   */
  setArea(areaKey) {
    this.setTheme(areaKey);
  }

  /**
   * Start a 1-second crossfade to the new area.
   * Creates incoming layers at alpha=0, fades them in while fading out current layers.
   * @param {string|number} newAreaKey
   */
  _startCrossfade(newAreaKey) {
    const config = AREA_CONFIGS[newAreaKey];
    if (!config) return;

    this._isCrossfading = true;

    const keys = [
      config.base,
      config.overlay_bg,
      config.overlay_planets,
      config.overlay_stars,
    ];

    // Create incoming layers at alpha=0, same depth as outgoing
    this._nextLayers = keys.map((key, i) => {
      const img = this.scene.add.image(GAME.WIDTH / 2, 0, key)
        .setOrigin(0.5, 0)
        .setDepth(i)
        .setAlpha(0);
      const tw = this.scene.textures.exists(key)
        ? this.scene.textures.get(key).source[0].width
        : GAME.WIDTH;
      if (tw > 0 && tw !== GAME.WIDTH) {
        img.setScale(GAME.WIDTH / tw);
      }
      if (i === 0) img.setTint(config.baseTint);
      // Sync scroll position with outgoing layer
      const y = this._layers[i]?.y ?? 0;
      return { img, y, speed: SCROLL_SPEEDS[i] };
    });

    // Fade out current layers
    this._layers.forEach(layer => {
      this.scene.tweens.add({
        targets: layer.img,
        alpha: 0,
        duration: 1000,
        ease: 'Linear',
      });
    });

    // Fade in next layers
    this._nextLayers.forEach(layer => {
      this.scene.tweens.add({
        targets: layer.img,
        alpha: 1,
        duration: 1000,
        ease: 'Linear',
      });
    });

    // After 1000ms: destroy outgoing, promote incoming to current
    this.scene.time.delayedCall(1000, () => {
      this._layers.forEach(l => {
        if (l.img?.scene) l.img.destroy();
      });
      this._layers = this._nextLayers;
      this._nextLayers = [];
      this._currentArea = newAreaKey;
      this._isCrossfading = false;
    });
  }
}
