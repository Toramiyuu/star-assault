/**
 * W32 FrostCross — Survivor.io HoT Frost Avalanche
 *
 * Fires 4 diagonal frost shots simultaneously (all levels).
 *
 * Levels:
 *   L1: 2000ms, 4 bullets, 40 dmg, slow 30%
 *   L2: 1600ms, 4 bullets, 64 dmg, slow 40%
 *   L3: 1200ms, 4 bullets, 95 dmg, freeze 1.5s
 */

import { WeaponSubsystem } from './WeaponSubsystem.js';

const INTERVALS = [2000, 1600, 1200];
const DAMAGES   = [40, 64, 95];

export class W32_FrostCross extends WeaponSubsystem {
  getBaseInterval() {
    return INTERVALS[this.level - 1] ?? 2000;
  }

  fire() {
    const player = this.scene.player;
    if (!player?.active) return;

    const speed = 550;
    const dmg   = DAMAGES[this.level - 1] ?? 40;

    // Always 4 diagonal directions
    const angles = [Math.PI / 4, 3 * Math.PI / 4, 5 * Math.PI / 4, 7 * Math.PI / 4];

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
