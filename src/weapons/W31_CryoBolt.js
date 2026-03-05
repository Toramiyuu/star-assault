/**
 * W31 CryoBolt — Survivor.io DRG Cold
 *
 * Fires a piercing freeze bolt toward the nearest enemy.
 * Sets a 'freeze' data key on the bullet — GameSceneCollisions
 * reads this and immobilizes the target for 1500ms.
 *
 * Levels:
 *   L1: 2200ms, pierce 3, dmg 18, speed 650
 *   L2: 1900ms, pierce 3, dmg 24
 *   L3: 1600ms, pierce 3, dmg 31
 *   L4: 1300ms, pierce 3, dmg 40
 *   L5: 1000ms, pierce 3, dmg 52
 */

import { WeaponSubsystem } from './WeaponSubsystem.js';

const INTERVALS = [2200, 1900, 1600, 1300, 1000];
const DAMAGES   = [18, 24, 31, 40, 52];

export class W31_CryoBolt extends WeaponSubsystem {
  getBaseInterval() {
    return INTERVALS[this.level - 1] ?? 2200;
  }

  fire() {
    const player = this.scene.player;
    if (!player?.active) return;

    const target = this.getClosestEnemy();
    let angle = -Math.PI / 2; // default: shoot up
    if (target) {
      angle = Math.atan2(target.y - player.y, target.x - player.x);
    }

    const speed = 650;
    const vx = Math.cos(angle) * speed;
    const vy = Math.sin(angle) * speed;
    const dmg = (DAMAGES[this.level - 1] ?? 18) * (this.scene.playerDamage / 10);

    const b = this.spawnBullet(player.x, player.y, vx, vy, {
      damage: dmg,
      pierce: 3,
      textureKey: 'weapon_icon_W31',
      noRotation: true,
      scale: 0.12,
    });

    if (b) {
      b.setData('freeze', 1500);
    }
  }
}
