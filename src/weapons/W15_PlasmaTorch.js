/**
 * W15 PlasmaTorch — Dragon's Breath / Rapid-fire cone
 *
 * Fires a rapid stream of bullets in a tight cone around scene.facingAngle.
 * High fire rate, short range (bullets auto-destroyed after 500ms).
 * Each bullet has low individual damage but the sustained DPS is high.
 *
 * Levels:
 *   L1: 120ms interval, 500 speed, 8 base dmg
 *   L2: 100ms interval, 520 speed, 10 base dmg
 *   L3: 85ms interval, 540 speed, 13 base dmg
 *   L4: 70ms interval, 560 speed, 17 base dmg
 *   L5: 55ms interval, 600 speed, 22 base dmg
 */

import { WeaponSubsystem } from './WeaponSubsystem.js';

const INTERVALS = [120, 100, 85, 70, 55];
const SPEEDS    = [500, 520, 540, 560, 600];
const DAMAGES   = [8, 10, 13, 17, 22];

const CONE_HALF_ANGLE = 0.35; // ~20° half-angle

export class W15_PlasmaTorch extends WeaponSubsystem {
  getBaseInterval() {
    return INTERVALS[this.level - 1] ?? 120;
  }

  fire() {
    const player = this.scene.player;
    if (!player?.active) return;

    const angle  = this.scene.facingAngle ?? -Math.PI / 2;
    const offset = (Math.random() - 0.5) * CONE_HALF_ANGLE * 2;
    const finalAngle = angle + offset;
    const speed  = SPEEDS[this.level - 1] ?? 500;
    const dmg    = DAMAGES[this.level - 1] ?? 8;

    const vx = Math.cos(finalAngle) * speed;
    const vy = Math.sin(finalAngle) * speed;

    const bullet = this.spawnBullet(player.x, player.y, vx, vy, {
      textureKey: 'weapon_icon_W15',
      noRotation: true,
      scale: 0.10,
      damage: dmg,
    });

    // Short lifetime: destroy after 500ms so torch has limited range
    if (bullet) {
      this.scene.time.delayedCall(500, () => {
        if (bullet?.active) {
          bullet.setActive(false).setVisible(false);
          if (bullet.body) bullet.body.enable = false;
        }
      });
    }
  }
}
