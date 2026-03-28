import { DebugLogger } from './DebugLogger.js';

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
  /**
   * @param {Phaser.Scene} scene — the GameScene instance
   */
  constructor(scene) {
    this.scene = scene;
    this.camera = scene.cameras.main;

    // ── Always-on vignette (subtle darkened edges) ──────────────────────
    this.baseVignetteStrength = 0.3;
    this.vignette = null;
    if (this.camera.postFX) {
      // Params: x, y, radius, strength — 0.9 radius keeps effect at edges only
      this.vignette = this.camera.postFX.addVignette(0.5, 0.5, 0.9, this.baseVignetteStrength);
    }

    // ── Health-responsive red tint state ────────────────────────────────
    this._redTintActive = false;
    this._redTintFx = null;      // ColorMatrix reference for cleanup
    this._vignetteTween = null;  // active tween for smooth transitions

    // ── Bloom flash state ───────────────────────────────────────────────
    this._bloomActive = false;

    // ── Group kill tracking (5+ kills in 500ms window) ──────────────────
    this._recentKillTimestamps = [];

    DebugLogger.log('FX', 'CameraFXManager initialized — vignette active');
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

    this._vignetteTween = this.scene.tweens.add({
      targets: this.vignette,
      strength: targetStrength,
      duration: 200,
      ease: 'Power2',
    });

    // ── Red tint toggle ─────────────────────────────────────────────────
    if (isLowHP && !this._redTintActive) {
      // Add red color matrix tint — 15% opacity keeps it atmospheric, not overwhelming
      this._redTintFx = this.camera.postFX.addColorMatrix();
      // tint() applies a multiplicative color shift; second param is intensity 0-1
      this._redTintFx.tint(0xff0000, 0.15);
      this._redTintActive = true;
    } else if (!isLowHP && this._redTintActive) {
      // Remove red tint when HP recovers above 25%
      if (this._redTintFx) {
        this.camera.postFX.remove(this._redTintFx);
        this._redTintFx = null;
      }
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

    DebugLogger.log('FX', 'Camera bloom triggered');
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
    const plugin = this.scene.plugins.get('rexShockwavePipeline');
    if (!plugin) {
      DebugLogger.log('FX', 'Shockwave skipped — rexShockwavePipeline not available');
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

    DebugLogger.log('FX', `Shockwave triggered at (${worldX}, ${worldY})`);
  }

  // ═══════════════════════════════════════════════════════════════════════
  //  CLEANUP
  // ═══════════════════════════════════════════════════════════════════════

  destroy() {
    if (this._vignetteTween) {
      this._vignetteTween.stop();
      this._vignetteTween = null;
    }
    if (this.camera.postFX) {
      if (this.vignette) this.camera.postFX.remove(this.vignette);
      if (this._redTintFx) this.camera.postFX.remove(this._redTintFx);
    }
    this.vignette = null;
    this._redTintFx = null;
    this._redTintActive = false;
    this._bloomActive = false;
    this._recentKillTimestamps = [];
  }
}
