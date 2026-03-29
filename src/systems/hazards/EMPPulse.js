/**
 * EMPPulse.js — EMP weapon-disable environmental hazard.
 *
 * Lifecycle: WARNING (2s) -> ACTIVE (3s) -> COMPLETE
 *
 * Disables ALL weapons (player and enemy) for 3 seconds:
 *   - Player weapons: scene.weaponsDisabled flag checked in GameScene.update()
 *   - Enemy weapons: scene._empEnemyDisabled flag checked in WaveManager firing logic
 *   - Player movement remains fully functional
 *
 * Visual: blue electrical crackle during warning, blue static overlay during active.
 *
 * Phase 31 — System 7c from phase-c-prompt.md.
 */

import { GAME } from '../../config/constants.js';
import { HAZARDS } from '../../config/constants.js';
import { DebugLogger } from '../DebugLogger.js';

// ── State machine phases ─────────────────────────────────────────────────────
const PHASE_WARNING  = 'WARNING';
const PHASE_ACTIVE   = 'ACTIVE';
const PHASE_COMPLETE = 'COMPLETE';

// ── Visual constants ─────────────────────────────────────────────────────────
const CRACKLE_LINE_COUNT = 7;       // random jagged lines per redraw cycle
const CRACKLE_INTERVAL   = 200;     // ms between crackle redraws
const CRACKLE_COLOR      = 0x4488ff;
const STATIC_LINE_COUNT  = 18;      // horizontal static lines per redraw
const STATIC_INTERVAL    = 100;     // ms between static redraws

export class EMPPulse {
  /**
   * @param {Phaser.Scene} scene — the GameScene instance
   * @param {Function} random — seeded random function
   */
  constructor(scene, random) {
    this.scene = scene;
    this.random = random;
    this.type = 'emp_pulse';

    // State machine
    this._phase = PHASE_WARNING;
    this._elapsed = 0;

    // Visual elements
    this._warningText = null;
    this._crackleGfx = null;
    this._crackleTimer = null;
    this._staticGfx = null;
    this._staticTimer = null;
    this._overlayGfx = null;

    // Stats for logging
    this._enemiesAliveDuring = 0;

    // Start the warning phase
    this._createWarning();
  }

  // ── WARNING PHASE — 2s countdown with blue edge crackle ────────────────────

  _createWarning() {
    const scene = this.scene;

    // "EMP PULSE INCOMING" centered text
    this._warningText = scene.add.text(GAME.WIDTH / 2, GAME.HEIGHT / 2, 'EMP PULSE INCOMING', {
      fontFamily: 'Arial',
      fontSize: '32px',
      color: '#44ccff',
      fontStyle: 'bold',
      stroke: '#000000',
      strokeThickness: 4,
    }).setOrigin(0.5).setScrollFactor(0).setDepth(200);

    // Graphics object for edge crackle lightning lines
    this._crackleGfx = scene.add.graphics()
      .setScrollFactor(0)
      .setDepth(400);

    // Timer to redraw crackle lines periodically
    this._crackleAccum = 0;
    this._crackleAlphaFlip = false; // alternates 0.4 / 0.8 each redraw
  }

  /**
   * Draw random jagged lightning lines from screen edges inward.
   * Called every CRACKLE_INTERVAL ms during WARNING phase.
   */
  _redrawCrackle() {
    const gfx = this._crackleGfx;
    if (!gfx) return;
    gfx.clear();

    // Alternate alpha for flicker effect
    this._crackleAlphaFlip = !this._crackleAlphaFlip;
    const alpha = this._crackleAlphaFlip ? 0.8 : 0.4;

    gfx.lineStyle(2, CRACKLE_COLOR, alpha);

    const w = GAME.WIDTH;
    const h = GAME.HEIGHT;
    const rand = this.random;

    for (let i = 0; i < CRACKLE_LINE_COUNT; i++) {
      // Pick a random edge point
      const edge = Math.floor(rand() * 4);
      let startX, startY;

      switch (edge) {
        case 0: startX = rand() * w; startY = 0; break;           // top
        case 1: startX = rand() * w; startY = h; break;           // bottom
        case 2: startX = 0; startY = rand() * h; break;           // left
        case 3: startX = w; startY = rand() * h; break;           // right
      }

      // Direction toward center, with jagged segments
      const centerX = w / 2;
      const centerY = h / 2;
      const angle = Math.atan2(centerY - startY, centerX - startX);
      const lineLen = 50 + rand() * 100; // 50-150px long
      const segments = 3 + Math.floor(rand() * 3); // 3-5 jagged segments
      const segLen = lineLen / segments;

      gfx.beginPath();
      gfx.moveTo(startX, startY);

      let cx = startX;
      let cy = startY;
      for (let s = 0; s < segments; s++) {
        // Add some perpendicular jag
        const jag = (rand() - 0.5) * 30;
        cx += Math.cos(angle) * segLen + Math.sin(angle) * jag;
        cy += Math.sin(angle) * segLen - Math.cos(angle) * jag;
        gfx.lineTo(cx, cy);
      }
      gfx.strokePath();
    }
  }

  // ── ACTIVE PHASE — weapon disable + blue static overlay ────────────────────

  _startActive() {
    const scene = this.scene;

    // Clean up warning visuals
    this._destroyWarningVisuals();

    // Count enemies alive at EMP start for logging
    this._enemiesAliveDuring = scene.enemies?.getChildren().filter(e => e.active).length || 0;

    // SFX: EMP pulse activation sound
    if (scene.sound?.get('emp_pulse')) {
      scene.sound.play('emp_pulse', { volume: 0.5 });
    }

    // ── Disable weapons ──
    scene.weaponsDisabled = true;
    scene._empEnemyDisabled = true;

    // Grey-out weapon icons if HUD supports it
    scene.hud?.setWeaponIconsGreyed?.(true);

    // ── Static overlay ── EMP static sprite if available, fallback to blue tint rect
    if (scene.textures.exists('ludo_emp_static')) {
      this._overlayGfx = scene.add.image(GAME.WIDTH / 2, GAME.HEIGHT / 2, 'ludo_emp_static')
        .setScrollFactor(0)
        .setDepth(398)
        .setDisplaySize(GAME.WIDTH, GAME.HEIGHT)
        .setAlpha(0.18); // semi-transparent overlay
    } else {
      this._overlayGfx = scene.add.graphics()
        .setScrollFactor(0)
        .setDepth(398);
      this._overlayGfx.fillStyle(0x2244ff, 0.12);
      this._overlayGfx.fillRect(0, 0, GAME.WIDTH, GAME.HEIGHT);
    }

    // Graphics for animated static lines (drawn on top of overlay)
    this._staticGfx = scene.add.graphics()
      .setScrollFactor(0)
      .setDepth(399);

    this._staticAccum = 0;
  }

  /**
   * Draw random horizontal static lines across the screen (TV static effect).
   * Called every STATIC_INTERVAL ms during ACTIVE phase.
   */
  _redrawStatic() {
    const gfx = this._staticGfx;
    if (!gfx) return;
    gfx.clear();

    const w = GAME.WIDTH;
    const h = GAME.HEIGHT;
    const rand = this.random;

    for (let i = 0; i < STATIC_LINE_COUNT; i++) {
      const y = rand() * h;
      const startX = rand() * w * 0.3;           // random start offset
      const lineW = 80 + rand() * 300;            // 80-380px wide
      const alpha = 0.15 + rand() * 0.10;         // 0.15-0.25

      gfx.fillStyle(0xffffff, alpha);
      gfx.fillRect(startX, y, lineW, 1);          // 1px tall horizontal line
    }
  }

  // ── RESTORE — clean up EMP effects ─────────────────────────────────────────

  _restoreWeapons() {
    const scene = this.scene;

    // Re-enable weapons
    scene.weaponsDisabled = false;
    scene._empEnemyDisabled = false;

    // Restore HUD weapon icon tints
    scene.hud?.setWeaponIconsGreyed?.(false);

    // Blue flash — systems coming back online
    scene.cameras.main.flash(150, 40, 80, 255, true);

    this._logCompletion();
  }

  // ── COMPLETION LOGGING ─────────────────────────────────────────────────────

  _logCompletion() {
    DebugLogger.instance?.log('GAME',
      `HAZARD_COMPLETE: emp_pulse — duration: ${HAZARDS.EMP.DISABLE_DURATION}ms, ` +
      `enemies_alive_during: ${this._enemiesAliveDuring}`
    );
  }

  // ── UPDATE (called by HazardManager each frame) ────────────────────────────

  /**
   * Drive the state machine: WARNING -> ACTIVE -> COMPLETE.
   * @param {number} time — Phaser scene time
   * @param {number} delta — ms since last frame
   */
  update(time, delta) {
    if (this._phase === PHASE_COMPLETE) return;

    this._elapsed += delta;

    if (this._phase === PHASE_WARNING) {
      // Redraw crackle lines periodically
      this._crackleAccum += delta;
      if (this._crackleAccum >= CRACKLE_INTERVAL) {
        this._crackleAccum -= CRACKLE_INTERVAL;
        this._redrawCrackle();
      }

      // Pulse warning text alpha
      if (this._warningText) {
        const pulse = 0.7 + 0.3 * Math.sin(this._elapsed * 0.008);
        this._warningText.setAlpha(pulse);
      }

      // Transition to ACTIVE after warning duration
      if (this._elapsed >= HAZARDS.EMP.WARNING_DURATION) {
        this._phase = PHASE_ACTIVE;
        this._elapsed = 0;
        this._startActive();
      }
    } else if (this._phase === PHASE_ACTIVE) {
      // Redraw static lines periodically
      this._staticAccum += delta;
      if (this._staticAccum >= STATIC_INTERVAL) {
        this._staticAccum -= STATIC_INTERVAL;
        this._redrawStatic();
      }

      // Complete after disable duration
      if (this._elapsed >= HAZARDS.EMP.DISABLE_DURATION) {
        this._phase = PHASE_COMPLETE;
        this._restoreWeapons();
      }
    }
  }

  // ── COMPLETION CHECK ───────────────────────────────────────────────────────

  /**
   * Returns true when the EMP pulse has finished.
   * @returns {boolean}
   */
  isComplete() {
    return this._phase === PHASE_COMPLETE;
  }

  // ── CLEANUP ────────────────────────────────────────────────────────────────

  _destroyWarningVisuals() {
    if (this._warningText) { this._warningText.destroy(); this._warningText = null; }
    if (this._crackleGfx) { this._crackleGfx.destroy(); this._crackleGfx = null; }
  }

  /**
   * Full cleanup — removes all visuals, restores weapon state if interrupted.
   */
  destroy() {
    this._destroyWarningVisuals();

    if (this._overlayGfx) { this._overlayGfx.destroy(); this._overlayGfx = null; }
    if (this._staticGfx) { this._staticGfx.destroy(); this._staticGfx = null; }

    // Safety: always restore weapon state on destroy (in case of early cleanup)
    if (this.scene.weaponsDisabled) this.scene.weaponsDisabled = false;
    if (this.scene._empEnemyDisabled) this.scene._empEnemyDisabled = false;
    this.scene.hud?.setWeaponIconsGreyed?.(false);

    this._phase = PHASE_COMPLETE;
  }
}
