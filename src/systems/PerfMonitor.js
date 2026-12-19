/**
 * PerfMonitor.js — Lightweight FPS + draw call tracker for visual engine verification.
 *
 * Reads game.loop.actualFps each frame, tracks rolling 60-frame average,
 * counts active PointLights, particles, enemies, and Graphics objects.
 *
 * Displays as a dev-mode overlay in the top-right corner when toggled.
 * Warns at < 50 FPS, critical at < 30 FPS. Logs to DebugLogger.
 *
 * Toggle: press 'P' in dev mode.
 */

import { GAME } from '../config/constants.js';
import { DebugLogger } from './DebugLogger.js';

const ROLLING_WINDOW = 60;  // frames for FPS average
const WARN_FPS = 50;
const CRITICAL_FPS = 30;
const LOG_INTERVAL = 10000; // ms between periodic perf logs

export class PerfMonitor {
  /**
   * @param {Phaser.Scene} scene
   */
  constructor(scene) {
    this.scene = scene;

    /** Rolling FPS samples */
    this._fpsSamples = new Float32Array(ROLLING_WINDOW);
    this._sampleIndex = 0;
    this._sampleCount = 0;

    /** Last periodic log time */
    this._lastLogTime = 0;

    /** Current average FPS */
    this.avgFps = 60;

    /** Whether the overlay is visible */
    this._visible = false;

    /** Text overlay for on-screen display */
    this._text = null;

    // Input toggle (P key) — only in dev mode
    scene.input.keyboard?.on('keydown-P', () => {
      if (scene.devMode) this.toggle();
    });

  }

  // ── Toggle overlay ────────────────────────────────────────────────────────

  toggle() {
    this._visible = !this._visible;
    if (this._visible && !this._text) {
      this._text = this.scene.add.text(GAME.WIDTH - 20, 20, '', {
        fontFamily: 'monospace',
        fontSize: '14px',
        color: '#00ff00',
        backgroundColor: '#000000aa',
        padding: { x: 8, y: 6 },
      })
        .setOrigin(1, 0)
        .setScrollFactor(0)
        .setDepth(999);
    }
    if (this._text) {
      this._text.setVisible(this._visible);
    }
  }

  // ── Per-frame update ────────────────────────────────────────────────────────

  /**
   * @param {number} time — Phaser scene time
   * @param {number} _delta — ms since last frame
   */
  update(time, _delta) {
    // Sample current FPS
    const fps = this.scene.game.loop.actualFps;
    this._fpsSamples[this._sampleIndex] = fps;
    this._sampleIndex = (this._sampleIndex + 1) % ROLLING_WINDOW;
    if (this._sampleCount < ROLLING_WINDOW) this._sampleCount++;

    // Compute rolling average
    let sum = 0;
    for (let i = 0; i < this._sampleCount; i++) {
      sum += this._fpsSamples[i];
    }
    this.avgFps = sum / this._sampleCount;

    // Update overlay text
    if (this._visible && this._text?.active) {
      this._text.setText(this._buildOverlayText());
    }

    // Periodic log with perf data
    if (time - this._lastLogTime >= LOG_INTERVAL) {
      this._lastLogTime = time;
      this._logPerf();
    }
  }

  // ── Data collection ────────────────────────────────────────────────────────

  /**
   * Collect current performance metrics from the scene.
   * @returns {Object}
   */
  _collectMetrics() {
    const scene = this.scene;
    return {
      fps: Math.round(this.avgFps),
      enemies: scene.enemies?.getLength?.() ?? 0,
      lights: scene.lightManager?.activeCount ?? 0,
      particles: scene.particles?._activeParticleCount ?? 0,
      bullets: (scene.playerBullets?.getLength?.() ?? 0) +
               (scene.enemyBullets?.getLength?.() ?? 0),
    };
  }

  /**
   * Build the overlay text string.
   * @returns {string}
   */
  _buildOverlayText() {
    const m = this._collectMetrics();
    const fpsColor = m.fps < CRITICAL_FPS ? '#ff0000' :
                     m.fps < WARN_FPS ? '#ffaa00' : '#00ff00';

    return [
      `FPS: ${m.fps}`,
      `Enemies: ${m.enemies}`,
      `Lights: ${m.lights}`,
      `Bullets: ${m.bullets}`,
    ].join('\n');
  }

  /**
   * Log performance data to DebugLogger.
   */
  _logPerf() {
    const m = this._collectMetrics();

    if (m.fps < CRITICAL_FPS) {
      DebugLogger.instance?.log('PERF', `CRITICAL FPS: ${m.fps}`, m);
    } else if (m.fps < WARN_FPS) {
      DebugLogger.instance?.log('PERF', `LOW FPS: ${m.fps}`, m);
    }
  }

  // ── Public API ──────────────────────────────────────────────────────────────

  /**
   * Get current FPS (for external monitoring).
   * @returns {number}
   */
  getFps() {
    return Math.round(this.avgFps);
  }

  // ── Cleanup ────────────────────────────────────────────────────────────────

  destroy() {
    if (this._text) {
      this._text.destroy();
      this._text = null;
    }
  }
}
