/**
 * W17 SeekingDisk — Mega Bonk Bananarang / Auto-return disk
 *
 * Fires a projectile toward the nearest enemy at high speed.
 * After 800ms the disk reverses direction and flies back toward the player.
 * Destroyed after an additional 600ms if still active.
 * Pierce:2 so it can hit multiple enemies on both the outward and return legs.
 *
 * Levels:
 *   L1: 2000ms cooldown
 *   L2: 1800ms
 *   L3: 1500ms
 *   L4: 1200ms
 *   L5: 900ms — fires 2 disks simultaneously
 */

import { WeaponSubsystem } from './WeaponSubsystem.js';

const INTERVALS    = [2000, 1800, 1500, 1200, 900];
const DISK_SPEED   = 600;
const RETURN_DELAY = 800;
const DISK_LIFETIME = RETURN_DELAY + 600;

export class W17_SeekingDisk extends WeaponSubsystem {
  getBaseInterval() {
    return INTERVALS[this.level - 1] ?? 2000;
  }

  fire() {
    const player = this.scene.player;
    if (!player?.active) return;

    const count = this.level >= 5 ? 2 : 1;

    for (let n = 0; n < count; n++) {
      this._fireDisk(player, n);
    }
  }

  _fireDisk(player, offset) {
    const target = this.getClosestEnemy();
    let angle;

    if (target) {
      angle = Math.atan2(target.y - player.y, target.x - player.x);
    } else {
      // No enemies — fire upward with slight offset between multi-disk
      angle = -Math.PI / 2 + offset * 0.3;
    }

    const vx = Math.cos(angle) * DISK_SPEED;
    const vy = Math.sin(angle) * DISK_SPEED;

    const disk = this.spawnBullet(player.x, player.y, vx, vy, {
      textureKey: 'weapon_icon_W17',
      noRotation: true,
      scale: 0.16,
      pierce: 2,
      angularVelocity: 400,
    });

    if (!disk) return;

    // Override out-of-bounds destroy — disk must survive full lifetime
    disk.update = function () {
      // Intentionally empty — let return phase handle cleanup
    };

    // Return phase: after RETURN_DELAY, reverse velocity toward player
    this.scene.time.delayedCall(RETURN_DELAY, () => {
      if (!disk?.active) return;
      const px = this.scene.player?.x ?? player.x;
      const py = this.scene.player?.y ?? player.y;
      const rx = px - disk.x;
      const ry = py - disk.y;
      const len = Math.sqrt(rx * rx + ry * ry) || 1;
      disk.body?.setVelocity(
        (rx / len) * DISK_SPEED,
        (ry / len) * DISK_SPEED
      );
      disk.setRotation(Math.atan2(ry, rx) + Math.PI / 2);
    });

    // Final cleanup
    this.scene.time.delayedCall(DISK_LIFETIME, () => {
      if (disk?.active) {
        disk.setActive(false).setVisible(false);
        if (disk.body) disk.body.enable = false;
      }
    });
  }
}
