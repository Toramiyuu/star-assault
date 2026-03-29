/**
 * HazardManager.js — Central scheduler for environmental hazards.
 *
 * Manages hazard pacing, concurrency caps, and lifecycle for all
 * environmental hazard types (asteroid storms, solar flares, EMP pulses,
 * black holes). Each hazard type activates on a timed schedule once the
 * run has elapsed past its minimum activation time.
 *
 * Phase 31 — System 7 from phase-c-prompt.md.
 */

import { DebugLogger } from './DebugLogger.js';
import { SolarFlare } from './hazards/SolarFlare.js';
import { AsteroidStorm } from './hazards/AsteroidStorm.js';
import { EMPPulse } from './hazards/EMPPulse.js';
import { BlackHole } from './hazards/BlackHole.js';

// ── Hazard type identifiers ──────────────────────────────────────────────────
const HAZARD_TYPES = ['asteroid_storm', 'solar_flare', 'emp_pulse', 'black_hole'];

// ── Maximum concurrent active hazards ────────────────────────────────────────
const MAX_CONCURRENT = 2;

// ── Pacing timeline per hazard type ──────────────────────────────────────────
// minTime  = earliest run elapsed (ms) before this hazard can first spawn
// interval = [min, max] cooldown range (ms) between consecutive spawns
const PACING = {
  asteroid_storm: { minTime: 180000, interval: [120000, 180000] },  // 3min start, every 2-3min
  solar_flare:    { minTime: 300000, interval: [90000, 120000] },   // 5min start, every 90-120s
  emp_pulse:      { minTime: 420000, interval: [180000, 240000] },  // 7min start, every 3-4min
  black_hole:     { minTime: 900000, interval: [240000, 300000] },  // 15min start, every 4-5min
};

// ── Spawn probability per eligible check (per frame) ─────────────────────────
// Low probability prevents deterministic spawn patterns; checked every ~500ms
const SPAWN_CHECK_INTERVAL = 500; // ms between spawn-eligibility checks
const SPAWN_CHANCE = 0.6;         // 60% chance when all conditions met

export class HazardManager {
  /**
   * @param {Phaser.Scene} scene — the GameScene instance
   * @param {Function} random — seeded random from SeededRandom.js
   */
  constructor(scene, random) {
    this.scene = scene;
    this.random = random;

    /** @type {Array} Currently active hazard instances (max MAX_CONCURRENT) */
    this._activeHazards = [];

    /** @type {Object<string, number>} Next eligible spawn time (ms) per hazard type */
    this._cooldowns = {};

    /** @type {boolean} Becomes true once any hazard's minTime has been reached */
    this._enabled = false;

    /** @type {number} Accumulator for spawn-check throttle */
    this._spawnCheckAccum = 0;

    // Initialize cooldowns to minTime for each hazard type
    for (const type of HAZARD_TYPES) {
      this._cooldowns[type] = PACING[type].minTime;
    }

    /** @type {number} Dev tools cycle index for H key */
    this._devCycleIndex = 0;

    // Initialize cooldowns to minTime for each hazard type
    // (moved from above for clarity — cooldowns are set in the for-loop above)

    // Generate placeholder textures once
    HazardManager.createTextures(scene);

    // Cleanup on scene shutdown to prevent orphaned timers/sprites
    scene.events.on('shutdown', () => this.destroy());

    DebugLogger.instance?.log('GAME', 'HazardManager initialized — pacing timeline active');
  }

  // ── Placeholder texture generation ─────────────────────────────────────────

  /**
   * Generate placeholder textures using Phaser Graphics API.
   * Called once in constructor. Each texture has a TODO comment for
   * future Ludo AI replacement.
   *
   * @param {Phaser.Scene} scene
   */
  static createTextures(scene) {
    // Guard: only generate once per game instance
    if (scene.textures.exists('hazard_flare_wall')) return;

    // ── Solar flare wall ────────────────────────────────────────────────────
    // Ludo texture ludo_solar_flare is a 768x768 flare image.
    // SolarFlare.js uses 'hazard_flare_wall' as a TileSprite (1920x200),
    // so we keep the procedural tile-able texture but could alias for a
    // standalone sprite. For tile-compatibility, always generate procedural.
    const flareGfx = scene.add.graphics();
    for (let x = 0; x < 1920; x += 4) {
      const t = x / 1920;
      const r = Math.floor(255 * (0.8 + 0.2 * Math.sin(t * Math.PI * 6)));
      const g = Math.floor(180 * (0.5 + 0.5 * Math.sin(t * Math.PI * 4)));
      const b = Math.floor(40 * Math.sin(t * Math.PI * 8));
      flareGfx.fillStyle(Phaser.Display.Color.GetColor(r, g, b), 0.9);
      flareGfx.fillRect(x, 0, 4, 200);
    }
    flareGfx.generateTexture('hazard_flare_wall', 1920, 200);
    flareGfx.destroy();

    // ── Asteroid sprites ────────────────────────────────────────────────────
    // Use ludo_asteroid_1/2 if loaded; alias them to hazard_asteroid_0..3
    // (two Ludo variants alternated across four slots).
    const hasLudoAst = scene.textures.exists('ludo_asteroid_1');
    if (hasLudoAst) {
      for (let i = 0; i < 4; i++) {
        const ludoKey = (i % 2 === 0) ? 'ludo_asteroid_1' : 'ludo_asteroid_2';
        const targetKey = `hazard_asteroid_${i}`;
        if (!scene.textures.exists(targetKey)) {
          scene.textures.addImage(
            targetKey,
            scene.textures.get(ludoKey).source[0].image,
          );
        }
      }
    } else {
      // Procedural fallback — 32x32 rocky gray circles
      for (let i = 0; i < 4; i++) {
        const astGfx = scene.add.graphics();
        const baseGrey = 100 + i * 20;
        astGfx.fillStyle(Phaser.Display.Color.GetColor(baseGrey, baseGrey - 10, baseGrey - 20), 1);
        astGfx.fillCircle(16, 16, 14);
        astGfx.fillStyle(Phaser.Display.Color.GetColor(baseGrey - 40, baseGrey - 50, baseGrey - 50), 0.8);
        astGfx.fillCircle(10 + i * 3, 12, 4);
        astGfx.fillCircle(20 - i * 2, 20, 3);
        astGfx.generateTexture(`hazard_asteroid_${i}`, 32, 32);
        astGfx.destroy();
      }
    }

    // ── EMP overlay ─────────────────────────────────────────────────────────
    // ludo_emp_overlay is a 768x768 image. EMPPulse uses 'hazard_emp_overlay'
    // as a full-screen overlay (1920x1080), so we keep procedural for sizing.
    if (scene.textures.exists('ludo_emp_overlay')) {
      scene.textures.addImage(
        'hazard_emp_overlay',
        scene.textures.get('ludo_emp_overlay').source[0].image,
      );
    } else {
      const empGfx = scene.add.graphics();
      empGfx.fillStyle(0x2244ff, 0.15);
      empGfx.fillRect(0, 0, 1920, 1080);
      empGfx.generateTexture('hazard_emp_overlay', 1920, 1080);
      empGfx.destroy();
    }

    // ── Black hole ──────────────────────────────────────────────────────────
    // ludo_black_hole → alias to 'hazard_blackhole' (96x96 usage)
    if (scene.textures.exists('ludo_black_hole')) {
      scene.textures.addImage(
        'hazard_blackhole',
        scene.textures.get('ludo_black_hole').source[0].image,
      );
    } else {
      const bhGfx = scene.add.graphics();
      bhGfx.fillStyle(0x220044, 0.6);
      bhGfx.fillCircle(48, 48, 40);
      bhGfx.lineStyle(4, 0x8844ff, 0.8);
      bhGfx.strokeCircle(48, 48, 36);
      bhGfx.lineStyle(2, 0x4488ff, 0.5);
      bhGfx.strokeCircle(48, 48, 44);
      bhGfx.fillStyle(0x000000, 1);
      bhGfx.fillCircle(48, 48, 16);
      bhGfx.generateTexture('hazard_blackhole', 96, 96);
      bhGfx.destroy();
    }

    // ── Warning arrow ───────────────────────────────────────────────────────
    // No Ludo replacement for the warning arrow — keep procedural
    const arrowGfx = scene.add.graphics();
    arrowGfx.fillStyle(0xff8800, 1);
    arrowGfx.fillTriangle(24, 4, 4, 44, 44, 44);
    arrowGfx.generateTexture('hazard_warning_arrow', 48, 48);
    arrowGfx.destroy();
  }

  // ── Update loop (called from GameScene.update) ─────────────────────────────

  /**
   * Main update — checks pacing, spawns eligible hazards, updates active ones.
   *
   * @param {number} time — Phaser scene time
   * @param {number} delta — ms since last frame
   */
  update(time, delta) {
    if (!this.scene.gameStarted) return;

    const runElapsed = this.scene.runElapsed || 0;

    // Enable scheduler once any hazard's minTime has been reached
    if (!this._enabled) {
      for (const type of HAZARD_TYPES) {
        if (runElapsed >= PACING[type].minTime) {
          this._enabled = true;
          break;
        }
      }
      if (!this._enabled) return;
    }

    // Throttle spawn checks to SPAWN_CHECK_INTERVAL to avoid per-frame overhead
    this._spawnCheckAccum += delta;
    if (this._spawnCheckAccum >= SPAWN_CHECK_INTERVAL) {
      this._spawnCheckAccum -= SPAWN_CHECK_INTERVAL;
      this._checkSpawns(runElapsed);
    }

    // Update all active hazards and remove completed ones
    for (let i = this._activeHazards.length - 1; i >= 0; i--) {
      const hazard = this._activeHazards[i];
      hazard.update(time, delta);

      if (hazard.isComplete()) {
        this._onHazardComplete(hazard);
        this._activeHazards.splice(i, 1);
      }
    }
  }

  // ── Spawn eligibility checks ───────────────────────────────────────────────

  /**
   * Check each hazard type for spawn eligibility and attempt spawn.
   * @param {number} runElapsed — total run time in ms
   */
  _checkSpawns(runElapsed) {
    // Only check types that are currently implemented
    const implementedTypes = ['asteroid_storm', 'solar_flare', 'emp_pulse', 'black_hole'];

    for (const type of implementedTypes) {
      const pacing = PACING[type];
      if (runElapsed < pacing.minTime) continue;
      if (runElapsed < this._cooldowns[type]) continue;
      if (this._activeHazards.length >= MAX_CONCURRENT) break;

      // Spawn chance roll using seeded random
      if (this.random() < SPAWN_CHANCE) {
        this._spawnHazard(type, runElapsed);
      } else {
        // If roll fails, push cooldown slightly forward to avoid checking every tick
        this._cooldowns[type] = runElapsed + 2000;
      }
    }
  }

  // ── Hazard factory ─────────────────────────────────────────────────────────

  /**
   * Create and activate a hazard instance of the given type.
   *
   * @param {string} type — hazard type identifier
   * @param {number} runElapsed — current run time for logging
   */
  _spawnHazard(type, runElapsed) {
    // Enforce concurrency cap
    if (this._activeHazards.length >= MAX_CONCURRENT) {
      DebugLogger.instance?.log('GAME',
        `HAZARD_BLOCKED: ${type} — max concurrent reached (${this._activeHazards.length}/${MAX_CONCURRENT})`
      );
      return;
    }

    let hazard;

    switch (type) {
      case 'solar_flare':
        hazard = new SolarFlare(this.scene, this.random);
        break;
      case 'asteroid_storm':
        hazard = new AsteroidStorm(this.scene, this.random);
        break;
      case 'emp_pulse':
        hazard = new EMPPulse(this.scene, this.random);
        break;
      case 'black_hole':
        hazard = new BlackHole(this.scene, this.random);
        break;
      default:
        return;
    }

    this._activeHazards.push(hazard);

    // Set next cooldown for this type using seeded random within interval range
    const pacing = PACING[type];
    const cooldownMs = pacing.interval[0] + this.random() * (pacing.interval[1] - pacing.interval[0]);
    this._cooldowns[type] = (this.scene.runElapsed || 0) + cooldownMs;

    DebugLogger.instance?.log('GAME', `HAZARD_SPAWN: ${type} at ${Math.round(runElapsed)}ms`);
  }

  // ── Hazard completion callback ─────────────────────────────────────────────

  /**
   * Called when a hazard instance reports completion.
   * Logs stats and cleans up the hazard.
   *
   * @param {object} hazard — the completed hazard instance
   */
  _onHazardComplete(hazard) {
    hazard.destroy();
    // Hazards log their own completion stats internally
  }

  // ── Public query methods ───────────────────────────────────────────────────

  /**
   * Check if a specific hazard type is currently active.
   * @param {string} type — hazard type identifier
   * @returns {boolean}
   */
  isHazardActive(type) {
    return this._activeHazards.some(h => h.type === type);
  }

  /**
   * Get the number of currently active hazards.
   * @returns {number}
   */
  getActiveCount() {
    return this._activeHazards.length;
  }

  // ── Dev tools API ──────────────────────────────────────────────────────────

  /**
   * Force-spawn a hazard immediately, ignoring pacing/cooldown.
   * Used by dev tools (H key) for rapid testing.
   *
   * @param {string} type — hazard type identifier
   */
  forceSpawn(type) {
    const runElapsed = this.scene.runElapsed || 0;
    this._spawnHazard(type, runElapsed);
  }

  /**
   * Get current hazard system status for debug display.
   * Used by dev tools (Shift+H key).
   *
   * @returns {{ activeCount: number, activeTypes: string[], cooldowns: Object, runElapsed: number }}
   */
  getStatus() {
    return {
      activeCount: this._activeHazards.length,
      activeTypes: this._activeHazards.map(h => h.type),
      cooldowns: { ...this._cooldowns },
      runElapsed: this.scene.runElapsed || 0,
    };
  }

  // ── Cleanup ────────────────────────────────────────────────────────────────

  /**
   * Destroy all active hazards and clean up state.
   */
  destroy() {
    for (const hazard of this._activeHazards) {
      hazard.destroy();
    }
    this._activeHazards = [];
    this._cooldowns = {};
    this._enabled = false;
  }
}
