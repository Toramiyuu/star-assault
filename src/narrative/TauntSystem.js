// src/narrative/TauntSystem.js
// Mid-combat speech bubble above boss sprite. Game does NOT pause.
// Max 1 taunt every 8 seconds. Visible 3 seconds then fade.

import { GAME } from '../config/constants.js';
import { getRunStream } from '../systems/RunRngService.js';

const TAUNT_COOLDOWN = 8000; // ms between taunts
const TAUNT_DURATION = 3000; // ms visible
const DEPTH = 250;

export class TauntSystem {
  constructor(scene) {
    this.scene = scene;
    this._lastTauntTime = -TAUNT_COOLDOWN;
    this._bubbleObjects = [];
    this.random = getRunStream(scene, 'narrative/taunts');
    this._visible = false;
  }

  /**
   * Show a taunt bubble above the boss.
   * @param {string} text - taunt text
   * @param {object} [bossSprite] - sprite to anchor above (defaults to scene.boss)
   */
  showTaunt(text, bossSprite) {
    const now = this.scene.time.now;
    if (now - this._lastTauntTime < TAUNT_COOLDOWN) return;
    if (this._visible) return;

    this._lastTauntTime = now;
    this._visible = true;

    // Find boss sprite
    const sprite = bossSprite
      || this.scene.boss?._activeAreaBoss?.sprite
      || this.scene.boss?.aaxBoss?.face
      || this.scene.boss?.sprite;

    const x = sprite?.x ?? GAME.WIDTH / 2;
    const y = (sprite?.y ?? 200) - 80;

    const scene = this.scene;

    // Speech bubble background
    const padding = 12;
    const textObj = scene.add.text(x, y, text, {
      fontFamily: 'Arial',
      fontSize: '18px',
      color: '#FFFFFF',
      stroke: '#000',
      strokeThickness: 2,
      wordWrap: { width: 400 },
      align: 'center',
    }).setOrigin(0.5, 1).setDepth(DEPTH + 1).setScrollFactor(0).setAlpha(0);

    const tw = textObj.width + padding * 2;
    const th = textObj.height + padding * 2;

    const bg = scene.add.graphics().setDepth(DEPTH).setScrollFactor(0).setAlpha(0);
    bg.fillStyle(0x000000, 0.75);
    bg.fillRoundedRect(x - tw / 2, y - th, tw, th, 8);
    // Small triangle pointer
    bg.fillTriangle(x - 8, y, x + 8, y, x, y + 10);

    this._bubbleObjects = [bg, textObj];

    // Fade in
    scene.tweens.add({ targets: [bg, textObj], alpha: 1, duration: 200 });

    // Fade out after duration
    scene.time.delayedCall(TAUNT_DURATION, () => {
      scene.tweens.add({
        targets: [bg, textObj],
        alpha: 0,
        duration: 300,
        onComplete: () => {
          bg.destroy();
          textObj.destroy();
          this._bubbleObjects = [];
          this._visible = false;
        },
      });
    });
  }

  /**
   * Pick a random taunt from a pool using seeded RNG and display it.
   * @param {string[]} pool - taunt text array
   * @param {object} [bossSprite]
   */
  showRandomTaunt(pool, bossSprite) {
    if (!pool || pool.length === 0) return;
    const idx = Math.floor(this.random() * pool.length);
    this.showTaunt(pool[idx], bossSprite);
  }

  destroy() {
    for (const obj of this._bubbleObjects) obj?.destroy?.();
    this._bubbleObjects = [];
    this._visible = false;
  }
}
