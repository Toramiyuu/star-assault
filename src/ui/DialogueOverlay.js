// src/ui/DialogueOverlay.js
// Reusable JRPG-style portrait + name + dialogue box overlay.
//
// Usage:
//   scene.dialogueOverlay = new DialogueOverlay(scene);
//   scene.dialogueOverlay.show({
//     portrait: 'boss01_flight_0',  // texture key (warns+falls back if missing)
//     name:     'INTERCEPTOR',
//     lines:    ["No matter. I don't need them."],
//     onDismiss: () => { ... }
//   });
//
// Player taps anywhere after a 500ms grace period → dismiss() called → onDismiss fires.
// Slide-in animation on show; all objects destroyed on dismiss.

import { GAME } from '../config/constants.js';

// Per-sheet display sizes — exact ratios from measured frame dims (187x333, 139x333, 191x333)
const DIALOGUE_SIZES = {
  figgykun_beforehelmet:    { w: 179, h: 320 },
  figgykun_helmeton:        { w: 134, h: 320 },
  figgykun_helmettalking1:  { w: 183, h: 320 },
  figgykun_helmettalking2:  { w: 183, h: 320 },
};
export const DIALOGUE_OVERLAY_UI_DELAYS = Object.freeze({ INPUT_GRACE: 800, AUTO_DISMISS: 60000 });

export class DialogueOverlay {
  constructor(scene) {
    this.scene = scene;
    this._objects = [];
    this._visible = false;
    this._ownerToken = null;
    this._dismissHandler = null;
  }

  /**
   * Show the dialogue overlay.
   * @param {object} opts
   * @param {string} opts.portrait - texture key for portrait image
   * @param {string} opts.name - character name label
   * @param {string|string[]} opts.lines - dialogue line(s)
   * @param {function} [opts.onDismiss] - called after player dismisses
   * @param {object|symbol} [opts.ownerToken] - identity for ownership-safe cancellation
   */
  show({ portrait, name, lines, onDismiss, ownerToken } = {}) {
    if (this._visible) {
      this.dismiss();
    }
    const identity = ownerToken ?? Symbol('dialogue-overlay');
    this._ownerToken = identity;
    this._visible = true;

    // Layout constants
    const BOX_H = 340;
    const BOX_W = GAME.WIDTH - 80;
    const BOX_X = 40;
    const BOX_Y = GAME.HEIGHT - BOX_H - 40;
    const DEPTH = 300;

    const scene = this.scene;

    // ── Backdrop ──────────────────────────────────────────────────────────────
    const backdrop = scene.add.rectangle(
      GAME.WIDTH / 2,
      BOX_Y + BOX_H / 2,
      BOX_W,
      BOX_H,
      0x000022,
      0.88
    )
      .setDepth(DEPTH)
      .setScrollFactor(0)
      .setStrokeStyle(2, 0x4444ff);

    this._objects.push(backdrop);

    // ── Portrait ──────────────────────────────────────────────────────────────
    let portraitObj;
    if (portrait && scene.textures.exists(portrait)) {
      portraitObj = scene.add.image(BOX_X + 90, BOX_Y + BOX_H / 2, portrait);
      const pds = DIALOGUE_SIZES[portrait];
      if (pds) {
        portraitObj.setDisplaySize(pds.w, pds.h);
      } else {
        // Scale to fit 160x160 while preserving aspect ratio
        const frame = portraitObj.frame;
        const srcW = frame.width;
        const srcH = frame.height;
        const scale = Math.min(160 / srcW, 160 / srcH);
        portraitObj.setDisplaySize(srcW * scale, srcH * scale);
      }
      portraitObj.setDepth(DEPTH + 1)
        .setScrollFactor(0);
    } else {
      // Fallback: plain rectangle placeholder
      portraitObj = scene.add.rectangle(
        BOX_X + 90,
        BOX_Y + BOX_H / 2,
        160,
        160,
        0x223366
      )
        .setDepth(DEPTH + 1)
        .setScrollFactor(0);
    }
    this._objects.push(portraitObj);

    // ── Name label ────────────────────────────────────────────────────────────
    const nameLabel = scene.add.text(
      BOX_X + 200,
      BOX_Y + 30,
      name || '',
      {
        fontFamily: 'Arial Black, Arial',
        fontSize: '28px',
        color: '#ffcc00',
        stroke: '#000',
        strokeThickness: 4,
      }
    )
      .setDepth(DEPTH + 1)
      .setScrollFactor(0);
    this._objects.push(nameLabel);

    // ── Dialogue text ─────────────────────────────────────────────────────────
    const lineText = Array.isArray(lines) ? lines.join('\n') : (lines || '');
    const dialogueText = scene.add.text(
      BOX_X + 200,
      BOX_Y + 80,
      lineText,
      {
        fontFamily: 'Arial',
        fontSize: '26px',
        color: '#ffffff',
        stroke: '#000',
        strokeThickness: 2,
        wordWrap: { width: BOX_W - 240 },
      }
    )
      .setDepth(DEPTH + 1)
      .setScrollFactor(0);
    this._objects.push(dialogueText);

    // ── Tap hint ──────────────────────────────────────────────────────────────
    const tapHint = scene.add.text(
      BOX_X + BOX_W - 10,
      BOX_Y + BOX_H - 20,
      'TAP TO CONTINUE',
      {
        fontFamily: 'Arial Black, Arial',
        fontSize: '22px',
        color: '#ffcc00',
        stroke: '#000',
        strokeThickness: 3,
      }
    )
      .setOrigin(1, 1)
      .setDepth(DEPTH + 1)
      .setScrollFactor(0);
    this._objects.push(tapHint);

    // Pulse the hint so it's clearly interactive
    tapHint.setAlpha?.(1);

    // ── Slide-in animation ────────────────────────────────────────────────────
    // Shift all objects down by 80px, then tween back up

    // ── Dismiss input (800ms grace period) ───────────────────────────────────
    // In a mobile shooter the player is often holding the screen, so we ONLY
    // listen for a fresh pointerdown (not pointerup — that fires immediately
    // when the held finger lifts). The UI-scoped native timer stays live while
    // Phaser scene time is frozen and remains registry-owned for shutdown.
    this._graceTimer = this._setUiTimeout(() => {
      if (!this._visible || this._ownerToken !== identity) return;
      this._dismissHandler = () => this.dismissIfOwned(identity, onDismiss);
      scene.input.once('pointerdown', this._dismissHandler);
      // Keyboard dismiss — any key press
      this._keyDismissHandler = () => this.dismissIfOwned(identity, onDismiss);
      scene.input.keyboard.once('keydown', this._keyDismissHandler);
    }, DIALOGUE_OVERLAY_UI_DELAYS.INPUT_GRACE);

    // ── Auto-dismiss safety net (60s) ────────────────────────────────────────
    // Very long fallback so the game can never be permanently soft-locked,
    // but the player always has time to read.
    this._autoDismissTimer = this._setUiTimeout(() => {
      if (this._visible && this._ownerToken === identity) {
        this.dismissIfOwned(identity, onDismiss);
      }
    }, DIALOGUE_OVERLAY_UI_DELAYS.AUTO_DISMISS);
    return {
      ownerToken: identity,
      cancel: () => this.cancelIfOwned(identity),
      isActive: () => this._visible && this._ownerToken === identity,
    };
  }

  dismissIfOwned(ownerToken, onDismiss) {
    if (!this._visible || this._ownerToken !== ownerToken) return false;
    this.dismiss(onDismiss);
    return true;
  }

  cancelIfOwned(ownerToken) {
    return this.dismissIfOwned(ownerToken);
  }

  _setUiTimeout(callback, delay) {
    const owned = this.scene?.resources?.timeout?.(callback, delay, 'ui');
    if (owned) return owned;
    const id = setTimeout(callback, delay);
    return { remove: () => clearTimeout(id) };
  }

  /**
   * Dismiss the overlay and call onDismiss if provided.
   * @param {function} [onDismiss]
   */
  dismiss(onDismiss) {
    const wasVisible = this._visible;
    this._visible = false;
    this._ownerToken = null;

    // Safety cleanup for dismiss handlers
    if (this._dismissHandler) {
      this.scene.input.off('pointerdown', this._dismissHandler);
      this._dismissHandler = null;
    }
    if (this._keyDismissHandler) {
      this.scene.input.keyboard.off('keydown', this._keyDismissHandler);
      this._keyDismissHandler = null;
    }
    // Cancel Phaser timers (remove(false) prevents callback from firing)
    if (this._graceTimer) { this._graceTimer.remove?.(false); this._graceTimer = null; }
    if (this._autoDismissTimer) { this._autoDismissTimer.remove?.(false); this._autoDismissTimer = null; }

    // Destroy all overlay objects
    for (const obj of this._objects) {
      obj?.destroy();
    }
    this._objects = [];

    // Fire callback
    if (wasVisible && typeof onDismiss === 'function') {
      onDismiss();
    }
    return wasVisible;
  }

  destroy() {
    this.dismiss();
    this._objects = [];
    this._ownerToken = null;
  }

  /**
   * Returns true if the overlay is currently visible.
   */
  isVisible() {
    return this._visible;
  }
}
