/**
 * W37 PoisonMist — Survivor.io DMD Poison
 *
 * Places a poison cloud at the nearest enemy cluster center (or player
 * position as fallback). Cloud persists 5 seconds, dealing DoT every 500ms.
 * Stacks naturally — enemies in overlapping clouds take double ticks.
 *
 * Levels:
 *   L1: 4000ms, radius 110, dotDmg  6
 *   L2: 3500ms, radius 120, dotDmg  8
 *   L3: 3000ms, radius 130, dotDmg 11
 *   L4: 2500ms, radius 145, dotDmg 14
 *   L5: 2000ms, radius 160, dotDmg 18
 */

import { WeaponSubsystem } from './WeaponSubsystem.js';

const INTERVALS   = [4000, 3500, 3000, 2500, 2000];
const RADII       = [110, 120, 130, 145, 160];
const DOT_DAMAGES = [6, 8, 11, 14, 18];
const CLOUD_DURATION = 5000;
const TICK_MS        = 500;

export class W37_PoisonMist extends WeaponSubsystem {
  getBaseInterval() {
    return INTERVALS[this.level - 1] ?? 4000;
  }

  fire() {
    const player = this.scene.player;
    if (!player?.active) return;

    const lvIdx    = this.level - 1;
    const radius   = RADII[lvIdx] ?? 110;
    const dotDmg   = DOT_DAMAGES[lvIdx] ?? 6;

    // Find cluster center — centroid of enemies within 300px of player
    let cx = player.x;
    let cy = player.y;
    const nearby = this.getEnemiesInRadius(player.x, player.y, 300);
    if (nearby.length > 0) {
      cx = nearby.reduce((sum, e) => sum + e.x, 0) / nearby.length;
      cy = nearby.reduce((sum, e) => sum + e.y, 0) / nearby.length;
    }

    // Poison cloud visual
    const cloud = this.scene.add.circle(cx, cy, radius, 0x88ff00, 0.28).setDepth(10);

    // Gentle pulsing alpha
    this.scene.tweens.add({
      targets: cloud,
      alpha: { from: 0.28, to: 0.15 },
      yoyo: true,
      duration: 300,
      repeat: Math.floor(CLOUD_DURATION / 600),
    });

    // Periodic DoT ticks
    let elapsed = 0;
    const ticker = this.scene.time.addEvent({
      delay: TICK_MS,
      callback: () => {
        elapsed += TICK_MS;
        if (elapsed >= CLOUD_DURATION) {
          ticker.remove();
          return;
        }
        if (!cloud.active) {
          ticker.remove();
          return;
        }
        this.manager.damageEnemiesInRadius(cx, cy, radius, dotDmg);
      },
      loop: true,
    });

    // Destroy after duration
    this.scene.time.delayedCall(CLOUD_DURATION, () => {
      ticker.remove();
      if (cloud.active) cloud.destroy();
    });
  }
}
