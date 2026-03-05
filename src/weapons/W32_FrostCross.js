/**
 * W32 FrostCross — Survivor.io HoT Frost Avalanche
 *
 * Fires 4 diagonal frost shots simultaneously (L1-L3).
 * At L4+, fires 8 bullets adding the cardinal directions too.
 *
 * Levels:
 *   L1: 2000ms, 4 bullets, pierce 2
 *   L2: 1750ms, 4 bullets, pierce 2
 *   L3: 1500ms, 4 bullets, pierce 2
 *   L4: 1200ms, 8 bullets, pierce 2
 *   L5:  900ms, 8 bullets, pierce 2
 */

import { WeaponSubsystem } from './WeaponSubsystem.js';

const INTERVALS = [2000, 1750, 1500, 1200, 900];

export class W32_FrostCross extends WeaponSubsystem {
  getBaseInterval() {
    return INTERVALS[this.level - 1] ?? 2000;
  }

  fire() {
    const player = this.scene.player;
    if (!player?.active) return;

    const speed = 550;
    const dmg = this.scene.playerDamage || 10;

    // L4+: 8 directions (4 diagonal + 4 cardinal)
    const angles = this.level >= 4
      ? [0, Math.PI / 4, Math.PI / 2, 3 * Math.PI / 4,
         Math.PI, 5 * Math.PI / 4, 3 * Math.PI / 2, 7 * Math.PI / 4]
      : [Math.PI / 4, 3 * Math.PI / 4, 5 * Math.PI / 4, 7 * Math.PI / 4];

    for (const angle of angles) {
      const vx = Math.cos(angle) * speed;
      const vy = Math.sin(angle) * speed;
      this.spawnBullet(player.x, player.y, vx, vy, {
        damage: dmg,
        pierce: 2,
        textureKey: 'weapon_icon_W32',
        noRotation: true,
        scale: 0.12,
      });
    }
  }
}
