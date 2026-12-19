import { GAME } from '../config/constants.js';
import { DebugLogger } from './DebugLogger.js';
import { PauseReason } from './PauseManager.js';
import { isReducedMotion } from './AccessibilitySettings.js';

/**
 * Phase 24: Centralized camera postFX manager.
 *
 * Manages always-on vignette, health-responsive red tint (HP < 25%),
 * and event-driven bloom flashes (boss death, group kills).
 *
 * Uses Phaser built-in postFX (addVignette, addBloom, addColorMatrix) —
 * NOT rexrainbow. These work reliably on any WebGL renderer.
 *
 * Guard: all postFX calls check `this.camera.postFX` for Canvas fallback safety.
 */
export class CameraFXManager {

  // ═══════════════════════════════════════════════════════════════════════
  //  PHASE 26: Named presets for shake / flash / hitStop
  //  Tunable constants — adjust values here, all call sites use these.
  // ═══════════════════════════════════════════════════════════════════════

  /** Screen shake presets (duration in ms, intensity 0-1 fraction). */
  static SHAKE = {
    BULLET_HIT:     { duration: 60,  intensity: 0.003 },
    ENEMY_DEATH:    { duration: 80,  intensity: 0.005 },
    PLAYER_DAMAGE:  { duration: 120, intensity: 0.015 },
    MULTI_KILL:     { duration: 100, intensity: 0.010 },
    BOSS_HIT:       { duration: 100, intensity: 0.008 },
    BOSS_DEATH:     { duration: 300, intensity: 0.035 },
  };

  /** Camera flash presets (duration in ms, RGB 0-255). */
  static FLASH = {
    BOSS_DEATH:       { duration: 200, r: 255, g: 255, b: 255 },
    LEVEL_UP:         { duration: 150, r: 100, g: 200, b: 255 },
    TOTEM_ACTIVATION: { duration: 150, r: 100, g: 255, b: 100 },
  };

  /** HitStop (freeze-frame) presets — duration in ms. */
  static HITSTOP = {
    BOSS_KILL:         80,
    MULTI_KILL:        50,
    PLAYER_LETHAL:    120,
    TOTEM_ACTIVATION:  60,
  };

  /**
   * @param {Phaser.Scene} scene — the GameScene instance
   */
  constructor(scene) {
    this.scene = scene;
    this.camera = scene.cameras.main;
    this.reducedMotion = isReducedMotion(scene);

    // ── Always-on vignette (subtle darkened edges) ──────────────────────
    this.baseVignetteStrength = 0.3;
    this.vignette = null;
    if (this.camera.postFX) {
      // Params: x, y, radius, strength — 0.9 radius keeps effect at edges only
      this.vignette = this.camera.postFX.addVignette(0.5, 0.5, 0.9, this.baseVignetteStrength);
    }

    // ── Health-responsive red tint state ────────────────────────────────
    this._redTintActive = false;
    this._redTintFx = null;      // unused (replaced by overlay approach in Phaser 3.90)
    this._redTintOverlay = null; // screen-pinned red rectangle for low-HP tint
    this._vignetteTween = null;  // active tween for smooth transitions

    // ── Bloom flash state ───────────────────────────────────────────────
    this._bloomActive = false;

    // ── Group kill tracking (5+ kills in 500ms window) ──────────────────
    this._recentKillTimestamps = [];

    // ── HitStop freeze-frame state (Phase 26) ───────────────────────────
    this._hitStopping = false;

    DebugLogger.instance?.log('FX', 'CameraFXManager initialized — vignette active');
  }

  // ═══════════════════════════════════════════════════════════════════════
  //  HEALTH VIGNETTE — intensifies + red tint when HP drops below 25%
  // ═══════════════════════════════════════════════════════════════════════

  /**
   * Call after any HP change. Smoothly transitions vignette intensity
   * and toggles red color tint based on HP ratio.
   *
   * @param {number} currentHP
   * @param {number} maxHP
   */
  updateHealthVignette(currentHP, maxHP) {
    if (!this.camera.postFX || !this.vignette) return;

    const ratio = maxHP > 0 ? currentHP / maxHP : 1;
    const isLowHP = ratio < 0.25;

    // ── Vignette intensity ──────────────────────────────────────────────
    const targetStrength = isLowHP ? 0.6 : this.baseVignetteStrength;

    // Kill any running vignette tween to prevent overlap
    if (this._vignetteTween) {
      this._vignetteTween.stop();
      this._vignetteTween = null;
    }

    if (this.reducedMotion) {
      this.vignette.strength = targetStrength;
    } else {
      this._vignetteTween = this.scene.tweens.add({
        targets: this.vignette,
        strength: targetStrength,
        duration: 200,
        ease: 'Power2',
      });
    }

    // ── Red tint toggle ─────────────────────────────────────────────────
    // Phaser 3.90: ColorMatrix.matrix is undefined — use a screen-pinned red overlay instead
    if (isLowHP && !this._redTintActive) {
      if (!this._redTintOverlay) {
        this._redTintOverlay = this.scene.add.rectangle(
          GAME.WIDTH / 2, GAME.HEIGHT / 2,
          GAME.WIDTH, GAME.HEIGHT,
          0xff0000, 0.18,
        ).setScrollFactor(0).setDepth(999);
      }
      this._redTintOverlay.setVisible(true);
      this._redTintActive = true;
    } else if (!isLowHP && this._redTintActive) {
      this._redTintOverlay?.setVisible(false);
      this._redTintActive = false;
    }
  }

  // ═══════════════════════════════════════════════════════════════════════
  //  BLOOM FLASH — 250ms bright flash on boss death / group kills
  // ═══════════════════════════════════════════════════════════════════════

  /**
   * Trigger a brief bright bloom flash. Self-cleans after 250ms.
   * Guards against stacking: only one bloom active at a time.
   */
  triggerBloom() {
    if (this.reducedMotion) return;
    if (!this.camera.postFX || this._bloomActive) return;

    this._bloomActive = true;
    // Params: color, strength, blurX, blurY, steps
    const bloom = this.camera.postFX.addBloom(0xffffff, 1, 1, 1, 1.2);

    this.scene.time.delayedCall(250, () => {
      if (this.camera.postFX) {
        this.camera.postFX.remove(bloom);
      }
      this._bloomActive = false;
    });

    DebugLogger.instance?.log('FX', 'Camera bloom triggered');
  }

  // ═══════════════════════════════════════════════════════════════════════
  //  GROUP KILL TRACKING — 5+ kills within 500ms triggers bloom
  // ═══════════════════════════════════════════════════════════════════════

  /**
   * Record an enemy kill timestamp. If 5+ kills happen within a 500ms
   * window, triggers a bloom flash.
   */
  recordKill() {
    const now = Date.now();
    this._recentKillTimestamps.push(now);

    // Prune timestamps older than 500ms to keep array bounded
    const cutoff = now - 500;
    this._recentKillTimestamps = this._recentKillTimestamps.filter(t => t >= cutoff);

    if (this._recentKillTimestamps.length >= 5) {
      this.triggerBloom();
      // Clear timestamps after triggering to prevent re-triggering on the 6th, 7th, etc.
      this._recentKillTimestamps = [];
    }
  }

  // ═══════════════════════════════════════════════════════════════════════
  //  SHOCKWAVE — expanding ring distortion on boss death / totem activation
  // ═══════════════════════════════════════════════════════════════════════

  /**
   * Trigger an expanding shockwave ring distortion centered at a world position.
   * Uses rexShockwavePipeline applied to the main camera. The ring expands
   * from waveRadius 0→the larger of viewport width/height over 600ms,
   * then self-cleans the pipeline.
   *
   * Graceful degradation: if the plugin wasn't loaded (import failed in Plan 01),
   * logs a warning and returns silently.
   *
   * @param {number} worldX — world-space X of the event (boss position, totem position)
   * @param {number} worldY — world-space Y of the event
   */
  triggerShockwave(worldX, worldY) {
    if (this.reducedMotion) return;
    const plugin = this.scene.plugins.get('rexShockwavePipeline');
    if (!plugin) {
      DebugLogger.instance?.log('FX', 'Shockwave skipped — rexShockwavePipeline not available');
      return;
    }

    // Convert world position to screen-space (camera-relative pixel coordinates).
    // The shader expects pixel coords in renderer space, not normalized UV.
    const screenX = worldX - this.camera.worldView.x;
    const screenY = worldY - this.camera.worldView.y;

    // Add shockwave postFX pipeline to the camera
    const pipeline = plugin.add(this.camera, {
      center: { x: screenX, y: screenY },
      waveRadius: 0,
      waveWidth: 15,
      powBaseScale: 0.8,
      powExponent: 0.1,
    });

    // Tween waveRadius from 0 → max(viewport width, height) over 600ms
    // This creates the expanding ring effect
    const maxRadius = Math.max(this.camera.width, this.camera.height);
    this.scene.tweens.add({
      targets: pipeline,
      waveRadius: maxRadius,
      duration: 600,
      ease: 'Sine.easeOut',
      onComplete: () => {
        // Remove the pipeline from the camera to clean up GPU resources
        plugin.remove(this.camera);
      },
    });

    DebugLogger.instance?.log('FX', `Shockwave triggered at (${worldX}, ${worldY})`);
  }

  // ═══════════════════════════════════════════════════════════════════════
  //  SCREEN SHAKE — centralized wrapper with named presets (Phase 26)
  //  NOTE: Phaser's camera.shake() operates independently from camera.zoomTo(),
  //  so boss camera zoom (FEEL-06) is unaffected by shake calls.
  // ═══════════════════════════════════════════════════════════════════════

  /**
   * Trigger a camera shake with given duration and intensity.
   * Phaser's built-in camera.shake() replaces ongoing shakes, so calling
   * this during an active shake simply overrides it — no manual stacking guard needed.
   *
   * @param {number} duration  — ms
   * @param {number} intensity — fraction (0.003 = subtle, 0.035 = dramatic)
   */
  shake(duration, intensity) {
    if (!this.camera || this.reducedMotion) return;
    this.camera.shake(duration, intensity);
    DebugLogger.instance?.log('FX', `Shake: ${duration}ms @ ${intensity}`);
  }

  // ═══════════════════════════════════════════════════════════════════════
  //  CAMERA FLASH — centralized wrapper with named presets (Phase 26)
  //  NOTE: Phaser's camera.flash() operates independently from camera.zoomTo(),
  //  so boss camera zoom (FEEL-06) is unaffected by flash calls.
  // ═══════════════════════════════════════════════════════════════════════

  /**
   * Trigger a camera flash overlay (full-screen color wash that fades out).
   *
   * @param {number} duration — ms
   * @param {number} r — red channel 0-255
   * @param {number} g — green channel 0-255
   * @param {number} b — blue channel 0-255
   */
  flash(duration, r = 255, g = 255, b = 255) {
    if (!this.camera || this.reducedMotion) return;
    this.camera.flash(duration, r, g, b);
    DebugLogger.instance?.log('FX', `Flash: ${duration}ms rgb(${r},${g},${b})`);
  }

  // ═══════════════════════════════════════════════════════════════════════
  //  HITSTOP / FREEZE-FRAME — pause physics + tweens for N ms (Phase 26)
  // ═══════════════════════════════════════════════════════════════════════

  /**
   * Freeze all physics and tweens for a short duration, then resume.
   * Creates the "impact punch" feel on boss kills, multi-kills, and lethal damage.
   * Guards against stacking: if already in a hitStop, additional calls are ignored.
   *
   * @param {number} durationMs — how long to freeze (typically 50-120ms)
   */
  hitStop(durationMs) {
    if (this.reducedMotion || this._hitStopping || !this.scene?.pauseManager) return;
    this._hitStopping = true;
    this._hitStopToken = this.scene.pauseManager.acquire(PauseReason.HIT_STOP);
    const release = () => {
      if (!this.scene) return;
      this._hitStopToken?.release?.();
      this._hitStopToken = null;
      this._hitStopTimer = null;
      this._hitStopping = false;
    };
    this._hitStopTimer = this.scene.resources?.timeout?.(release, durationMs, 'ui') ?? null;
    if (!this._hitStopTimer) release();

    DebugLogger.instance?.log('FX', `HitStop: ${durationMs}ms`);
  }

  // ═══════════════════════════════════════════════════════════════════════
  //  CLEANUP
  // ═══════════════════════════════════════════════════════════════════════

  destroy() {
    this.scene?.resources?.cancel?.(this._hitStopTimer);
    this._hitStopTimer = null;
    this._hitStopToken?.release?.();
    this._hitStopToken = null;
    if (this._vignetteTween) {
      this._vignetteTween.stop();
      this._vignetteTween = null;
    }
    if (this.camera.postFX) {
      if (this.vignette) this.camera.postFX.remove(this.vignette);
    }
    this.vignette = null;
    if (this._redTintOverlay) { this._redTintOverlay.destroy(); this._redTintOverlay = null; }
    this._redTintFx = null;
    this._redTintActive = false;
    this._bloomActive = false;
    this._recentKillTimestamps = [];
    this._hitStopping = false;
  }
}
