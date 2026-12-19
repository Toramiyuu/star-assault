// src/narrative/PrologueScene.js
// Full-screen black, text lines fade in 800ms apart, accumulate on screen.
// "PRESS ANY KEY" pulses at bottom after all lines shown.
// On repeat plays same session: auto-skip after 2s.

import { Scene } from 'phaser';
import { GAME } from '../config/constants.js';
import { STORY } from '../config/story.js';
import { SceneTransitionManager } from '../systems/SceneTransitionManager.js';
import { getReducedMotion } from '../systems/AccessibilitySettings.js';

const LINE_DELAY = 800;  // ms between lines
const LINE_FADE = 600;   // ms fade-in per line
const DEPTH = 10;

export class PrologueScene extends Scene {
  constructor() {
    super('Prologue');
  }

  create(data) {
    this._passthrough = data || {}; // forward to StarterSelectScene
    this.reducedMotion = getReducedMotion();
    this.cameras.main.setBackgroundColor('#000000');

    const lines = STORY.prologue;
    const lineObjects = [];

    // Check if already seen this session
    const seen = window.__prologueSeen || false;

    // ── Pre-measure total content height so we can vertically centre ────────
    const tempTexts = [];
    let totalH = 0;
    const GAP = 18;
    for (let i = 0; i < lines.length; i++) {
      const t = this.add.text(0, 0, lines[i], {
        fontFamily: 'Georgia, serif',
        fontSize: '24px',
        color: '#FFFFFF',
        stroke: '#000',
        strokeThickness: 3,
        align: 'center',
        lineSpacing: 5,
        wordWrap: { width: GAME.WIDTH - 120 },
      }).setOrigin(0.5, 0).setVisible(false);
      tempTexts.push(t);
      totalH += t.height + (i < lines.length - 1 ? GAP : 0);
    }
    // Clean up temp texts
    tempTexts.forEach(t => t.destroy());

    // Centre vertically with some top bias (40% from top)
    const startY = Math.max(80, (GAME.HEIGHT - totalH) * 0.4);

    let curY = startY;
    for (let i = 0; i < lines.length; i++) {
      const t = this.add.text(GAME.WIDTH / 2, curY, lines[i], {
        fontFamily: 'Georgia, serif',
        fontSize: '24px',
        color: '#FFFFFF',
        stroke: '#000',
        strokeThickness: 3,
        align: 'center',
        lineSpacing: 5,
        wordWrap: { width: GAME.WIDTH - 120 },
      }).setOrigin(0.5, 0).setDepth(DEPTH).setAlpha(0);
      lineObjects.push(t);
      curY += t.height + GAP;

      if (!seen && !this.reducedMotion) {
        this.tweens.add({
          targets: t,
          alpha: 1,
          duration: LINE_FADE,
          delay: i * LINE_DELAY,
        });
      }
    }

    // "PRESS ANY KEY" prompt — positioned below the last story line
    const totalDelay = this.reducedMotion ? 0 : (seen ? 500 : lines.length * LINE_DELAY + 500);
    const promptY = Math.min(curY + 40, GAME.HEIGHT - 60); // below last line, clamped to screen
    const prompt = this.add.text(GAME.WIDTH / 2, promptY, 'PRESS ANY KEY TO CONTINUE', {
      fontFamily: 'Arial Black, Arial',
      fontSize: '22px',
      color: '#FFD700',
      stroke: '#000',
      strokeThickness: 3,
    }).setOrigin(0.5).setDepth(DEPTH).setAlpha(0);

    if (seen || this.reducedMotion) {
      // Show all lines immediately
      for (const t of lineObjects) t.setAlpha(0.6);
      this._allRevealed = true;
    }

    this.time.delayedCall(totalDelay, () => {
      prompt.setAlpha(1);
      if (!this.reducedMotion) {
        this.tweens.add({
          targets: prompt,
          alpha: 0.3,
          duration: 800,
          yoyo: true,
          repeat: -1,
        });
      }

      // Enable skip input
      this._skipReady = true;
    });

    // Auto-skip on repeat plays after 2s
    if (seen) {
      this.time.delayedCall(2000, () => {
        if (!this._skipped) this._advance();
      });
    }

    // Input handlers — two-stage: first tap reveals all text, second tap advances
    this.input.on('pointerdown', () => this._handleInput());
    this.input.keyboard.on('keydown', (e) => {
      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape') this._handleInput();
    });

    this._skipped = false;
    this._allRevealed = seen || this.reducedMotion;
    this._lineObjects = lineObjects;
    this._prompt = prompt;
    this._totalDelay = totalDelay;
    window.__prologueSeen = true;
  }

  _handleInput() {
    if (this._skipped) return;

    if (!this._allRevealed) {
      // First press: instantly reveal all text + show prompt
      this._allRevealed = true;
      this.tweens.killAll();
      for (const t of this._lineObjects) t.setAlpha(1);
      this._prompt.setAlpha(1);
      this._skipReady = true;
      // Re-add pulse on prompt
      this.tweens.add({
        targets: this._prompt,
        alpha: 0.3,
        duration: 800,
        yoyo: true,
        repeat: -1,
      });
      return;
    }

    if (this._skipReady) this._advance();
  }

  _advance() {
    if (this._skipped) return;
    this._skipped = true;
    if (!this.reducedMotion) this.cameras.main.fadeOut(400, 0, 0, 0);
    this.time.delayedCall(this.reducedMotion ? 0 : 450, () => {
      SceneTransitionManager.dissolveToScene(this, 'StarterSelectScene', this._passthrough);
    });
  }
}
