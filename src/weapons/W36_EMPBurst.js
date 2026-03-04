/**
 * W36 EMPBurst — Survivor.io DRG EMP
 *
 * Disables ALL active enemy bullets for a duration.
 * NO damage dealt — purely defensive utility weapon.
 * Disabled bullets are hidden/deactivated then restored.
 *
 * Levels:
 *   L1: 8000ms cooldown, 3000ms disable
 *   L2: 7000ms cooldown, 3200ms disable
 *   L3: 6000ms cooldown, 3400ms disable
 *   L4: 5000ms cooldown, 3600ms disable
 *   L5: 4000ms cooldown, 4000ms disable
 */

import { WeaponSubsystem } from './WeaponSubsystem.js';

const COOLDOWNS      = [8000, 7000, 6000, 5000, 4000];
const DISABLE_DURATIONS = [3000, 3200, 3400, 3600, 4000];

export class W36_EMPBurst extends WeaponSubsystem {
  getBaseInterval() {
    return COOLDOWNS[this.level - 1] ?? 8000;
  }

  fire() {
    const scene = this.scene;
    if (!scene.enemyBullets) return;

    const disableDuration = DISABLE_DURATIONS[this.level - 1] ?? 3000;

    // Disable all currently active enemy bullets
    const activeBullets = scene.enemyBullets.getChildren().filter(b => b.active);

    for (const b of activeBullets) {
      b.setActive(false).setVisible(false);
      if (b.body) b.body.enable = false;

      // Brief blue flash at bullet position to show EMP hit
      const flash = scene.add.circle(b.x, b.y, 6, 0x4488ff, 0.8).setDepth(20);
      scene.tweens.add({
        targets: flash,
        alpha: 0,
        scaleX: 3,
        scaleY: 3,
        duration: 200,
        ease: 'Quad.easeOut',
        onComplete: () => flash.destroy(),
      });

      // Restore after disable duration
      scene.time.delayedCall(disableDuration, () => {
        if (b && b.scene && !b.active) {
          // Only restore if the bullet hasn't been recycled by the pool
          b.setActive(true).setVisible(true);
          if (b.body) b.body.enable = true;
        }
      });
    }

    // EMP visual — blue ring burst from player
    const player = scene.player;
    if (player?.active) {
      const ring = scene.add.circle(player.x, player.y, 30, 0x4488ff, 0.4).setDepth(20);
      scene.tweens.add({
        targets: ring,
        scaleX: 10,
        scaleY: 10,
        alpha: 0,
        duration: 400,
        ease: 'Quad.easeOut',
        onComplete: () => ring.destroy(),
      });

      // EMP text
      const txt = scene.add.text(player.x, player.y - 60, 'EMP!', {
        fontSize: '28px',
        fontFamily: 'Arial',
        color: '#4488ff',
        stroke: '#000000',
        strokeThickness: 3,
      }).setOrigin(0.5).setDepth(30);
      scene.tweens.add({
        targets: txt,
        y: txt.y - 50,
        alpha: 0,
        duration: 1000,
        ease: 'Quad.easeOut',
        onComplete: () => txt.destroy(),
      });
    }
  }
}
