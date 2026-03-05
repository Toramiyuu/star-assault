/**
 * W35 Chakram — Survivor.io HoT Ring Blades
 *
 * Fires large spinning blades alternating left and right of the
 * facing direction. After 700ms the blade reverses toward the player,
 * then auto-destroys 600ms later.
 *
 * Levels:
 *   L1: 1800ms, pierce 4
 *   L2: 1600ms, pierce 4
 *   L3: 1400ms, pierce 4
 *   L4: 1100ms, pierce 4
 *   L5:  800ms, pierce 4
 */

import { WeaponSubsystem } from './WeaponSubsystem.js';

const INTERVALS = [1800, 1600, 1400, 1100, 800];

export class W35_Chakram extends WeaponSubsystem {
  constructor(scene, manager, id) {
    super(scene, manager, id);
    this._side = 1;
  }

  getBaseInterval() {
    return INTERVALS[this.level - 1] ?? 1800;
  }

  fire() {
    const player = this.scene.player;
    if (!player?.active) return;

    const facing = this.scene.facingAngle ?? -Math.PI / 2;
    const perp   = facing + this._side * Math.PI / 2;
    this._side   = -this._side;

    const speed = 600;
    const vx    = Math.cos(perp) * speed;
    const vy    = Math.sin(perp) * speed;
    const dmg   = (this.scene.playerDamage || 10) * 1.5;

    const b = this.spawnBullet(player.x, player.y, vx, vy, {
      damage: dmg,
      pierce: 4,
      textureKey: 'weapon_icon_W35',
      noRotation: true,
      scale: 0.22,
      angularVelocity: 600,
    });

    if (!b) return;

    // After 700ms, reverse bullet velocity toward player
    this.scene.time.delayedCall(700, () => {
      if (!b.active || !b.body) return;
      b.setVelocity(-vx * 0.8, -vy * 0.8);
      // Reset pierce count so it can hit enemies on the return trip
      b.setData('pierceCount', 0);
    });

    // Auto-destroy 600ms after reversal (1300ms total)
    this.scene.time.delayedCall(1300, () => {
      if (b.active) {
        b.setActive(false).setVisible(false);
        if (b.body) b.body.enable = false;
      }
    });
  }
}
