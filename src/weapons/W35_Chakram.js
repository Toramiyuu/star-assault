/**
 * W35 Chakram — Survivor.io HoT Ring Blades
 *
 * Fires large spinning blades alternating left and right of the facing direction.
 * After 700ms the blade reverses back toward the player, then auto-destroys.
 *
 * L1: 1 blade, 1800ms, 1.5× dmg,  pierce 2 — single blade, soft
 * L2: 1 blade, 1600ms, 1.8× dmg,  pierce 3
 * L3: 1 blade, 1400ms, 2.2× dmg,  pierce 4 — clearly harder hitting
 * L4: 2 blades, 1100ms, 2.6× dmg, pierce 4 — fires BOTH left and right simultaneously!
 * L5: 2 blades,  800ms, 3.2× dmg, pierce 5 — twin rapid blades
 */

import { WeaponSubsystem } from './WeaponSubsystem.js';

const INTERVALS    = [1800, 1600, 1400, 1100, 800];
const DMG_FACTORS  = [1.5, 1.8, 2.2, 2.6, 3.2];
const PIERCE_VALS  = [2, 3, 4, 4, 5];
const DUAL         = [false, false, false, true, true]; // L4+ fires both sides at once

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

    const facing    = this.scene.facingAngle ?? -Math.PI / 2;
    const dmg       = (this.scene.playerDamage || 10) * (DMG_FACTORS[this.level - 1] ?? 1.5);
    const pierce    = PIERCE_VALS[this.level - 1] ?? 2;
    const dual      = DUAL[this.level - 1] ?? false;

    // Determine which sides to fire
    const sides = dual ? [1, -1] : [this._side];
    this._side = -this._side;

    for (const side of sides) {
      const perp = facing + side * Math.PI / 2;
      const speed = 600;
      const vx = Math.cos(perp) * speed;
      const vy = Math.sin(perp) * speed;

      const b = this.spawnBullet(player.x, player.y, vx, vy, {
        damage: dmg,
        pierce,
        textureKey: 'weapon_icon_W35',
        noRotation: true,
        scale: 0.22,
        angularVelocity: 600,
      });

      if (!b) continue;

      // After 700ms, reverse blade back toward player
      this.scene.time.delayedCall(700, () => {
        if (!b.active || !b.body) return;
        b.setVelocity(-vx * 0.8, -vy * 0.8);
        b.setData('pierceCount', 0); // fresh pierce on return trip
      });

      // Auto-destroy 600ms after reversal
      this.scene.time.delayedCall(1300, () => {
        if (b.active) {
          b.setActive(false).setVisible(false);
          if (b.body) b.body.enable = false;
        }
      });
    }
  }
}
