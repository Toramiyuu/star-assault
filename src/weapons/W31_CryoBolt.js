/**
 * W31 CryoBolt — Survivor.io DRG Cold
 *
 * Fires a piercing freeze bolt toward the nearest enemy.
 * Sets a 'freeze' data key on the bullet — GameSceneCollisions
 * reads this and immobilizes the target.
 *
 * Levels:
 *   L1: 2200ms, pierce 1, dmg 18, freeze 800ms  — single-pierce quick freeze
 *   L2: 1900ms, pierce 2, dmg 24, freeze 1100ms
 *   L3: 1600ms, pierce 2, dmg 31, freeze 1400ms — clearly more freeze time
 *   L4: 1300ms, pierce 3, dmg 40, freeze 1800ms
 *   L5: 1000ms, pierce 3, dmg 52, freeze 2400ms — long freeze, 3-pierce
 */

import { WeaponSubsystem } from './WeaponSubsystem.js';

const INTERVALS      = [2200, 1900, 1600, 1300, 1000];
const DAMAGES        = [18, 24, 31, 40, 52];
const PIERCES        = [1, 2, 2, 3, 3];
const FREEZE_DURATIONS = [800, 1100, 1400, 1800, 2400]; // ms

export class W31_CryoBolt extends WeaponSubsystem {
  getBaseInterval() {
    return INTERVALS[this.level - 1] ?? 2200;
  }

  fire() {
    const player = this.scene.player;
    if (!player?.active) return;

    const target = this.getClosestEnemy();
    let angle = -Math.PI / 2;
    if (target) {
      angle = Math.atan2(target.y - player.y, target.x - player.x);
    }

    const speed  = 650;
    const vx     = Math.cos(angle) * speed;
    const vy     = Math.sin(angle) * speed;
    const dmg    = (DAMAGES[this.level - 1] ?? 18) * (this.scene.playerDamage / 10);
    const pierce = PIERCES[this.level - 1] ?? 1;
    const freeze = FREEZE_DURATIONS[this.level - 1] ?? 800;

    const b = this.spawnBullet(player.x, player.y, vx, vy, {
      damage: dmg,
      pierce,
      textureKey: 'weapon_icon_W31',
      scale: 0.12,
    });

    if (b) {
      b.setData('freeze', freeze);
    }
  }
}
