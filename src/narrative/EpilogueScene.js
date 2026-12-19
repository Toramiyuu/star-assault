// src/narrative/EpilogueScene.js
// Same format as prologue — text lines fade in, then transition to Results.

import { Scene } from 'phaser';
import { GAME } from '../config/constants.js';
import { STORY } from '../config/story.js';
import { SceneTransitionManager } from '../systems/SceneTransitionManager.js';
import { getReducedMotion } from '../systems/AccessibilitySettings.js';

const LINE_DELAY = 1200;
const LINE_FADE = 800;

export class EpilogueScene extends Scene {
  constructor() {
    super('Epilogue');
  }

  create(data) {
    this._passthrough = data || {};
    this.reducedMotion = getReducedMotion();
    this.cameras.main.setBackgroundColor('#000000');

    // "EPILOGUE" header — percentage-based for landscape
    this.add.text(GAME.WIDTH / 2, GAME.HEIGHT * 0.10, 'EPILOGUE', {
      fontFamily: 'Georgia, serif',
      fontSize: '36px',
      color: '#666666',
      fontStyle: 'italic',
    }).setOrigin(0.5).setAlpha(0.6);

    const lines = STORY.epilogue;
    const startY = GAME.HEIGHT * 0.22;
    const lineH = GAME.HEIGHT * 0.10;

    for (let i = 0; i < lines.length; i++) {
      const t = this.add.text(GAME.WIDTH / 2, startY + i * lineH, lines[i], {
        fontFamily: 'Georgia, serif',
        fontSize: '24px',
        color: '#CCCCCC',
        stroke: '#000',
        strokeThickness: 1,
        align: 'center',
        lineSpacing: 6,
      }).setOrigin(0.5, 0).setAlpha(0);

      if (this.reducedMotion) t.setAlpha(1);
      else this.tweens.add({
          targets: t,
          alpha: 1,
          duration: LINE_FADE,
          delay: i * LINE_DELAY,
        });
    }

    const totalDelay = this.reducedMotion ? 0 : lines.length * LINE_DELAY + 1000;

    // "YOUR FINAL SCORE" + tap prompt
    const prompt = this.add.text(GAME.WIDTH / 2, GAME.HEIGHT - 160, 'TAP TO SEE YOUR SCORE', {
      fontFamily: 'Arial',
      fontSize: '24px',
      color: '#666666',
    }).setOrigin(0.5).setAlpha(0);

    this.time.delayedCall(totalDelay, () => {
      prompt.setAlpha(1);
      if (!this.reducedMotion) this.tweens.add({
          targets: prompt,
          alpha: 0.3,
          duration: 800,
          yoyo: true,
          repeat: -1,
        });
      this._ready = true;
    });

    // Auto-advance after all text + 5s
    this.time.delayedCall(totalDelay + 5000, () => {
      if (!this._advanced) this._advance();
    });

    this.input.on('pointerdown', () => {
      if (this._ready) this._advance();
    });
    this.input.keyboard.on('keydown', () => {
      if (this._ready) this._advance();
    });

    this._advanced = false;
  }

  _advance() {
    if (this._advanced) return;
    this._advanced = true;
    if (!this.reducedMotion) this.cameras.main.fadeOut(400, 0, 0, 0);
    this.time.delayedCall(this.reducedMotion ? 0 : 450, () => {
      SceneTransitionManager.dissolveToScene(this, 'Results', this._passthrough);
    });
  }
}
