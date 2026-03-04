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

export class DialogueOverlay {
  constructor(scene) {
    this.scene = scene;
    this._objects = [];
    this._visible = false;
    this._dismissHandler = null;
  }

  /**
   * Show the dialogue overlay.
   * @param {object} opts
   * @param {string} opts.portrait - texture key for portrait image
   * @param {string} opts.name - character name label
   * @param {string|string[]} opts.lines - dialogue line(s)
   * @param {function} [opts.onDismiss] - called after player dismisses
   */
  show({ portrait, name, lines, onDismiss } = {}) {
    if (this._visible) {
      this.dismiss();
    }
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
      portraitObj = scene.add.image(BOX_X + 90, BOX_Y + BOX_H / 2, portrait)
        .setDisplaySize(160, 160)
        .setDepth(DEPTH + 1)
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
        fontFamily: 'Arial',
        fontSize: '20px',
        color: '#888888',
      }
    )
      .setOrigin(1, 1)
      .setDepth(DEPTH + 1)
      .setScrollFactor(0);
    this._objects.push(tapHint);

    // ── Slide-in animation ────────────────────────────────────────────────────
    // Shift all objects down by 80px, then tween back up
    for (const obj of this._objects) {
      obj.y += 80;
    }
    for (const obj of this._objects) {
      scene.tweens.add({
        targets: obj,
        y: obj.y - 80,
        duration: 300,
        ease: 'Back.easeOut',
      });
    }

    // ── Dismiss input (500ms grace period) ───────────────────────────────────
    scene.time.delayedCall(500, () => {
      if (!this._visible) return; // dismissed during grace period (edge case)
      this._dismissHandler = () => this.dismiss(onDismiss);
      scene.input.once('pointerdown', this._dismissHandler);
    });
  }

  /**
   * Dismiss the overlay and call onDismiss if provided.
   * @param {function} [onDismiss]
   */
  dismiss(onDismiss) {
    if (!this._visible) return;
    this._visible = false;

    // Safety cleanup for dismiss handler
    if (this._dismissHandler) {
      this.scene.input.off('pointerdown', this._dismissHandler);
      this._dismissHandler = null;
    }

    // Destroy all overlay objects
    for (const obj of this._objects) {
      obj?.destroy();
    }
    this._objects = [];

    // Fire callback
    if (typeof onDismiss === 'function') {
      onDismiss();
    }
  }

  /**
   * Returns true if the overlay is currently visible.
   */
  isVisible() {
    return this._visible;
  }
}
